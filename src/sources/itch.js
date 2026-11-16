/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { validStoreURL, priceNumber, validDiscountPair, uniqueOffers, attr, textOnly, fetchStorePage, metaImage, imageHostAllowed } from "../utils.js";
import { readStorefrontPages } from "./pagination.js";

/** itch.io often shows only the discounted price on the browse card.
 * Verify both prices on the official product page instead of calculating an imagined original.
 */
export function itchPageSalePrices(html) {
  const visible=textOnly(html).slice(0,30000);
  const sale=/(?:On Sale!?)[\s:!]*(\d{1,3})\s*%\s*Off/i.exec(visible);
  if(!sale)return null;
  const discount=Number(sale[1]);
  if(!(discount>0&&discount<100))return null;
  const after=visible.slice(sale.index+sale[0].length,sale.index+sale[0].length+160);
  const money=/(?:US\$|\$|€|£)\s*\d+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?\s*(?:€|£)/g;
  const prices=after.match(money)||[];
  if(prices.length<2)return null;
  const original=prices[0].trim(),current=prices[1].trim();
  const symbol=x=>x.includes("€")?"EUR":x.includes("£")?"GBP":x.includes("$")?"USD":"";
  if(!symbol(original)||symbol(original)!==symbol(current))return null;
  if(!validDiscountPair(current,original,discount))return null;
  return {oldPrice:original,price:current,discount};
}

export async function verifyItchSaleCandidates(candidates,{asset=false}={}) {
  const unique=[...new Map(candidates.map(x=>[x.url,x])).values()].slice(0,36);
  const offers=[];
  let cursor=0;
  async function worker(){
    while(cursor<unique.length) {
      const item=unique[cursor++];
      try {
        const detail=await fetchStorePage({source:"ITCH",url:item.url});
        if(!detail.html)continue;
        const verified=itchPageSalePrices(detail.html);
        if(!verified)continue;
        const image=metaImage(detail.html,detail.url);
        offers.push({
          id:(asset?"ITCH_ASSET_SALE_":"ITCH_GAME_SALE_")+item.url,
          source:"ITCH",category:asset?"ASSET":"SALE",
          dealType:"SALE",asset,platform:asset?"Engine-agnostic":"itch.io",
          kind:asset?"Game Asset Sale":"Game Sale",
          title:item.title,url:item.url,
          image:item.image||(imageHostAllowed(image,"ITCH")?image:""),
          oldPrice:verified.oldPrice,price:verified.price,discount:verified.discount,
          checkedAt:new Date().toISOString(),confidence:"HIGH"
        });
      }catch{}
    }
  }
  await Promise.all(Array.from({length:4},worker));
  return offers;
}

export async function scanItchCatalog(category) {
  const url=category==="SALE"?"https://itch.io/games/on-sale":"https://itch.io/games/free/tag-demo";
  const pages=await readStorefrontPages(url,{pages:3,maxChars:900000});
  const result=[];
  const pending=[];
  for (const {html} of pages) {
    for (const row of itchAssetCells(html)) {
      const links=row.match(/<a\b[^>]*>/gi)||[];
      const productURL=links.map(tag=>attr(tag,"href")).find(href=>validStoreURL(href,"ITCH"));
      if (!productURL)continue;
      const title=textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
        row.match(/<a\b[^>]*class=["'][^"']*(?:title|game_link)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1] || "");
      if (!title || /\b(casino|gambling|betting|poker|adult only|nsfw|porn)\b/i.test(title))continue;
      const imageTag=row.match(/<img\b[^>]*>/i)?.[0]||"";
      const image=attr(imageTag,"data-lazy_src")||attr(imageTag,"src");
      if (category==="DEMO") {
        result.push({id:"ITCH_DEMO_"+productURL,source:"ITCH",category,
          kind:"Demo",title,url:productURL,image,price:"Chơi thử miễn phí",confidence:"REVIEW"});
        continue;
      }
      const discount=Number(row.match(/sale_tag[^>]*>[\s\S]{0,90}?(\d{1,3})\s*%/i)?.[1]||
        textOnly(row).match(/-\s*(\d{1,3})\s*%/)?.[1]||0);
      if(!(discount>0&&discount<100))continue;
      const prices=row.match(/(?:US\$|\$|€|£)\s*\d+(?:[.,]\d{1,2})?/g)||[];
      let accepted=false;
      if(prices.length>=2) {
        const sorted=prices.map(price=>({price,value:priceNumber(price)}))
          .filter(x=>Number.isFinite(x.value)).sort((a,b)=>a.value-b.value);
        const now=sorted[0],old=sorted[sorted.length-1];
        if(now&&old&&validDiscountPair(now.price,old.price,discount)) {
          result.push({id:"ITCH_SALE_"+productURL,source:"ITCH",category,
            kind:"Game Sale",title,url:productURL,image,
            oldPrice:old.price,price:now.price,discount,confidence:"HIGH",
            checkedAt:new Date().toISOString()});
          accepted=true;
        }
      }
      if(!accepted)pending.push({url:productURL,title,image});

    }
  }
  result.push(...await verifyItchSaleCandidates(pending,{asset:false}));
  if (category==="SALE"&&!result.length)
    throw new Error("itch.io Sale chưa xác minh được cặp giá từ danh mục");
  return uniqueOffers(result);
}

export async function scanItchFreeGames() {
  const response=await fetch("https://itch.io/games/free",{
    signal:AbortSignal.timeout(8500),headers:{Accept:"text/html"}
  });
  if (!response.ok) throw new Error("itch.io chưa cung cấp danh sách game miễn phí");
  const html=(await response.text()).slice(0,750000);
  const rows=html.match(/<div\b[^>]*class=["'][^"']*\bgame_cell\b[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*\bgame_cell\b|$)/gi)||[];
  const offers=[];
  for (const row of rows) {
    const links=row.match(/<a\b[^>]*>/gi)||[];
    const url=links.map(tag=>attr(tag,"href")).find(link=>validStoreURL(link,"ITCH"));
    const title=textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
    if (!url||!title||/\b(casino|gambling|betting|poker|adult only|nsfw|porn)\b/i.test(title)) continue;
    const imageTag=row.match(/<img\b[^>]*>/i)?.[0]||"";
    const image=attr(imageTag,"data-lazy_src")||attr(imageTag,"src");
    offers.push({id:"ITCH_GAME_FREE_"+url,source:"ITCH",category:"FREE",kind:"Game",
      title,url,image,price:"Miễn phí",oldPrice:"",discount:0,freePermanent:true,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers).slice(0,48);
}

export function itchAssetCells(html) {
  return String(html || "").match(
    /<div\b[^>]*class=["'][^"']*\bgame_cell\b[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*\bgame_cell\b|$)/gi
  ) || [];
}

export function itchAssetItem(row, dealType) {
  const links = row.match(/<a\b[^>]*>/gi) || [];
  const link = links.map(a => attr(a,"href"))
    .find(value => validStoreURL(value,"ITCH"));
  if (!link) return null;
  const title = textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    row.match(/<a\b[^>]*class=["'][^"']*(?:title|game_link)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1] || "");
  if (!title || /\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|knifes|pistols?)\b/i.test(title)) return null;
  const imgTag = row.match(/<img\b[^>]*>/i)?.[0] || "";
  const image = attr(imgTag,"data-lazy_src") || attr(imgTag,"src");
  const text = textOnly(row);
  const percentage = Number(text.match(/-\s*(\d{1,3})\s*%/)?.[1] || 0);
  const amounts = [...text.matchAll(/(?:US\$|\$|€|£)\s*\d[\d,.]*/g)].map(x=>x[0]);
  if (dealType === "SALE" && !(percentage > 0 && percentage < 100)) return null;
  const rankedPrices=amounts.map(price=>({price,n:priceNumber(price)}))
    .filter(x=>Number.isFinite(x.n)).sort((a,b)=>a.n-b.n);
  const low=rankedPrices[0];
  const high=rankedPrices[rankedPrices.length-1];
  if (dealType === "SALE" && (!low||!high||!validDiscountPair(low.price,high.price,percentage))) return null;
  if (dealType === "FREE" && /\b(?:paid|buy for)\s*(?:\$|€|£)\s*[1-9]/i.test(text)) return null;
  return {
    id: "ITCH_ASSET_" + dealType + "_" + link,
    source: "ITCH", category: "ASSET", dealType, asset: true,
    platform: "Engine-agnostic", kind: "Game Asset", freePermanent: dealType === "FREE",
    title, url: link,
    image,
    oldPrice: dealType === "SALE" ? high.price : "",
    price: dealType === "FREE" ? "Miễn phí" : low.price,
    discount: dealType === "SALE" ? percentage : 0,
    confidence: dealType === "FREE" ? "HIGH" : amounts.length ? "HIGH" : "REVIEW",
    checkedAt: new Date().toISOString()
  };
}

export async function scanItchAssets(dealType) {
  const link=dealType==="SALE"?"https://itch.io/game-assets/on-sale":"https://itch.io/game-assets/free";
  const pages=await readStorefrontPages(link,{pages:3,maxChars:900000});
  const rows=pages.flatMap(page=>itchAssetCells(page.html));
  const offers=rows.map(row=>itchAssetItem(row,dealType)).filter(Boolean);
  if(dealType==="SALE") {
    const found=new Set(offers.map(item=>item.url));
    const pending=[];
    for(const row of rows){
      const productURL=(row.match(/<a\b[^>]*>/gi)||[]).map(tag=>attr(tag,"href"))
        .find(url=>validStoreURL(url,"ITCH")&&!found.has(url));
      if(!productURL)continue;
      const text=textOnly(row);
      if(!/-\s*\d{1,3}\s*%/.test(text))continue;
      const title=textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]||
        row.match(/<a\b[^>]*class=["'][^"']*(?:title|game_link)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1]||"");
      if(!title||/\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|pistols?)\b/i.test(title))continue;
      const imageTag=row.match(/<img\b[^>]*>/i)?.[0]||"";
      const image=attr(imageTag,"data-lazy_src")||attr(imageTag,"src");
      pending.push({url:productURL,title,image});
    }
    offers.push(...await verifyItchSaleCandidates(pending,{asset:true}));
  }
  if(dealType==="SALE"&&!offers.length)
    throw new Error("itch.io Asset Sale chưa xác minh được cặp giá từ trang sản phẩm");
  return uniqueOffers(offers);
}
