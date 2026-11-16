/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { validStoreURL, priceNumber, validDiscountPair, uniqueOffers, attr, textOnly } from "../utils.js";
import { readStorefrontPages } from "./pagination.js";

export async function scanItchCatalog(category) {
  const url=category==="SALE"?"https://itch.io/games/on-sale":"https://itch.io/games/free/tag-demo";
  const pages=await readStorefrontPages(url,{pages:3,maxChars:900000});
  const result=[];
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
      const prices=row.match(/(?:US\$|\$|€|£)\s*\d+(?:[.,]\d{1,2})?/g)||[];
      if(discount>0&&discount<=100&&prices.length>=2){
        const sorted=prices.map(price=>({price,value:priceNumber(price)}))
          .filter(x=>Number.isFinite(x.value)).sort((a,b)=>a.value-b.value);
        const now=sorted[0],old=sorted[sorted.length-1];
        if(!now||!old||!validDiscountPair(now.price,old.price,discount))continue;
        result.push({id:"ITCH_SALE_"+productURL,source:"ITCH",category,
          kind:"Game Sale",title,url:productURL,image,
          oldPrice:old.price,price:now.price,discount,confidence:"HIGH",
          checkedAt:new Date().toISOString()});
      }
    }
  }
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
  const offers=pages.flatMap(page=>itchAssetCells(page.html)
    .map(row=>itchAssetItem(row,dealType)).filter(Boolean));
  if (dealType==="SALE"&&!offers.length)
    throw new Error("itch.io Asset Sale chưa xác minh được giá tại các trang đã đọc");
  return uniqueOffers(offers);
}
