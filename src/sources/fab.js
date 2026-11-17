/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { tidy, timestamp, validStoreURL, imageHostAllowed, cleanProductTitle, uniqueOffers, textOnly, metaImage, fetchStorePage } from "../utils.js";
import { readStorefrontPages } from "./pagination.js";
import {scanFabPublicListings} from "./fab-api.js";

export function fabOfferDeadline(html) {
  const heading = textOnly(html).match(
    /Limited-Time Free\s*\(Until\s+([A-Za-z]+)\s+(\d{1,2})\s+at\s+(\d{1,2}):(\d{2})\s*(AM|PM)\s*ET/i
  );
  if (!heading) return "";
  const months = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const month = months.indexOf(heading[1].toLowerCase());
  if (month < 0) return "";
  const day = Number(heading[2]);
  const hh = Number(heading[3])%12 + (heading[5].toUpperCase()==="PM" ? 12 : 0);
  const mm = Number(heading[4]);
  const current = new Date();
  let year=current.getUTCFullYear();
  const dateUTC=(y)=>Date.UTC(y,month,day,hh,mm);
  if (dateUTC(year)<Date.now()-7*86400000) year++;
  // ET is Eastern US local time. Derive its daylight-saving offset.
  const guessed = new Date(dateUTC(year));
  const name = new Intl.DateTimeFormat("en-US",{
    timeZone:"America/New_York",timeZoneName:"shortOffset",hour:"2-digit"
  }).formatToParts(guessed).find(x=>x.type==="timeZoneName")?.value || "";
  const offset = Number(name.match(/GMT(-?\d+)/)?.[1]);
  if (!Number.isFinite(offset)) return "";
  return new Date(dateUTC(year)-offset*3600000).toISOString();
}

export const FAB_OFFICIAL_PAGES = {
  FREE: "https://www.fab.com/limited-time-free",
  SALE: "https://www.fab.com/search?min_discount_percentage=1"
};

export function fabListingLinks(html) {
  const seen = new Set();
  const result = [];
  const text = String(html || "")
    .replace(/\\u002f/gi,"/")
    .replace(/\\\//g,"/")
    .replace(/&amp;/g,"&");
  const regex = /(?:https?:\/\/www\.fab\.com)?\/listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  for (const match of text.matchAll(regex)) {
    const url = match[0].startsWith("/") ? "https://www.fab.com" + match[0] : match[0];
    if (!validStoreURL(url,"FAB") || seen.has(url)) continue;
    seen.add(url);
    result.push({url, position: match.index});
  }
  return result;
}

export function fabSalePrice(text) {
  const value = textOnly(text);
  // Fab sale cards show: -50% $99.99 $199.99
  const regexes = [
    /-\s*(\d{1,3})\s*%[\s\S]{0,150}?(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,150}?(?:US\$|\$)\s*([\d,.]+)/i,
    /(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,80}?(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,80}?-\s*(\d{1,3})\s*%/i
  ];
  for (let i=0;i<regexes.length;i++) {
    const m=value.match(regexes[i]);
    if (!m) continue;
    const discount=Number(i===0 ? m[1] : m[3]);
    const current=Number((i===0 ? m[2] : m[1]).replace(/,/g,""));
    const original=Number((i===0 ? m[3] : m[2]).replace(/,/g,""));
    if (!(original>current && current>0 && discount>0 && discount<100)) continue;
    if (Math.abs(100*(1-current/original)-discount)>3) continue;
    return {price:"$"+current.toFixed(2),oldPrice:"$"+original.toFixed(2),discount};
  }
  return null;
}

export async function scanFabAssets(dealType,{maxDetails,pagesOverride}={}) {
  const pages=await readStorefrontPages(FAB_OFFICIAL_PAGES[dealType],{
    pages:pagesOverride|| (dealType==="SALE"?3:2),maxChars:1400000,timeout:8500
  });
  const allLinks=[];
  for(const page of pages){
    for(const link of fabListingLinks(page.html)){
      allLinks.push({...link,html:page.html,pageNumber:page.page});
    }
  }
  const links=[...new Map(allLinks.map(link=>[link.url,link])).values()]
    .slice(0,Math.min(maxDetails|| (dealType==="FREE"?12:14),dealType==="FREE"?12:14));
  if(!links.length)throw new Error("Fab chưa trả về liên kết ưu đãi");
  const freeDeadline=dealType==="FREE"?fabOfferDeadline(pages[0].html):"";
  if(freeDeadline&&timestamp(freeDeadline)<=Date.now())return [];
  const offers=[];
  let cursor=0;
  async function worker(){while(cursor<links.length){
    const current=links[cursor++];
    try{
      const product=await fetchStorePage({source:"FAB",url:current.url});
      if(!product.html)continue;
      const title=tidy(
        textOnly(product.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]||
          (product.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"").replace(/\s*\|\s*Fab.*$/i,"")),160);
      if(!title||/\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|knifes|pistols?)\b/i.test(title))continue;
      const image=metaImage(product.html,product.url);
      const nextLink=allLinks.find(link=>link.pageNumber===current.pageNumber&&link.position>current.position);
      const stop=Math.min(current.html.length,current.position+2200,nextLink?nextLink.position:current.html.length);
      const segment=current.html.slice(current.position,stop);
      const prices=dealType==="SALE"
        ?fabSalePrice(segment)||fabSalePrice(product.html.slice(0,8000))
        :null;
      if(dealType==="SALE"&&!prices)continue;
      offers.push({
        id:"FAB_ASSET_"+dealType+"_"+current.url.split("/").pop(),
        source:"FAB",category:"ASSET",dealType,asset:true,
        platform:/Included formats[\s\S]{0,600}Unreal Engine/i.test(textOnly(product.html))
          ?"Unreal Engine":"Fab",
        kind:"Fab Game Asset",title,url:current.url,
        image:imageHostAllowed(image,"FAB")?image:"",
        oldPrice:prices?.oldPrice||"",
        price:dealType==="FREE"?"Miễn phí":prices.price,
        discount:prices?.discount||0,
        freePermanent:false,endsAt:freeDeadline,
        checkedAt:new Date().toISOString(),
        verifiedAt:new Date().toISOString(),confidence:"HIGH"
      });
    }catch{}
  }}
  await Promise.all(Array.from({length:5},worker));
  if(dealType==="SALE"&&!offers.length)
    throw new Error("Fab Sale chưa xác minh được giá từ các trang đã đọc");
  return uniqueOffers(offers);
}

export async function scanFabPermanentFree({maxDetails=9}={}) {
  const listingURL="https://www.fab.com/search?is_free=1";
  const response=await fetch(listingURL,{
    signal:AbortSignal.timeout(9000),headers:{Accept:"text/html"}
  });
  if(!response.ok)throw new Error("Fab Free HTTP "+response.status);
  const html=(await response.text()).slice(0,1300000);
  const links=fabListingLinks(html).slice(0,Math.min(9,maxDetails));
  const offers=[];
  let cursor=0;
  async function worker(){while(cursor<links.length){
    const item=links[cursor++];
    try{
      const page=await fetchStorePage({source:"FAB",url:item.url});
      if(!page.html)continue;
      const heading=page.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "";
      const title=cleanProductTitle(textOnly(heading) ||
        textOnly(page.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"")
          .replace(/\s*\|\s*Fab.*$/i,""));
      if(!title)continue;
      // No unverified HTML snippets or guessed discounts.
      const image=metaImage(page.html,item.url);
      const visible=textOnly(page.html.slice(0,100000));
      const isFree=/\bFree\b/i.test(visible.slice(0,1800)) ||
        /(?:\$|USD\s*)0(?:\.00)?\b/.test(visible.slice(0,2500));
      if(!isFree)continue;
      offers.push({id:"FAB_FREE_"+item.url.split("/").pop(),source:"FAB",category:"ASSET",
        asset:true,dealType:"FREE",freePermanent:true,platform:"Fab",kind:"Game Asset",
        title,url:item.url,image:imageHostAllowed(image,"FAB")?image:"",
        price:"Miễn phí",discount:0,checkedAt:new Date().toISOString(),confidence:"REVIEW"});
    }catch{}
  }}
  await Promise.all(Array.from({length:3},worker));
  return uniqueOffers(offers);
}

/** Cursor scan of current Fab FREE products. Unlike HTML page=N, this follows
 * the genuine public API's cursors and excludes promoted paid results even
 * when the API's is_free=1 filter returns them.
 */
export async function scanFabCatalogFree({cursor="",pages=8}={}){
 const data=await scanFabPublicListings("FREE",{cursor,pages});
 const now=new Date().toISOString();
 const offers=data.listings.map(item=>({
   id:"FAB_SEARCH_FREE_"+item.id,source:"FAB",category:"ASSET",dealType:"FREE",
   asset:true,platform:"Fab",kind:"Fab Free Asset",title:item.title,url:item.url,
   image:item.image,price:"Miễn phí",oldPrice:"",discount:0,
   freePermanent:false,checkedAt:now,verifiedAt:now,confidence:"HIGH"
 }));
 return {offers:uniqueOffers(offers),nextCursor:data.nextCursor};
}

/** Price validation stays on the official individual Fab product page.
 * isDiscounted alone is NOT proof of the sale amount or original price.
 */
export async function scanFabCatalogSales({cursor="",pages=5,maxDetails=8}={}){
 const data=await scanFabPublicListings("SALE",{cursor,pages});
 const eligible=data.listings.slice(0,Math.min(32,Math.max(1,Number(maxDetails)||8)));
 const offers=[];let pos=0;
 async function worker(){
   while(pos<eligible.length){
     const item=eligible[pos++];
     try{
       const page=await fetchStorePage({source:"FAB",url:item.url});
       if(!page?.html)continue;
       const verified=fabSalePrice(page.html.slice(0,100000));
       if(!verified)continue;
       const pageImage=metaImage(page.html,item.url);
       offers.push({
         id:"FAB_SEARCH_SALE_"+item.id,source:"FAB",category:"ASSET",dealType:"SALE",
         asset:true,platform:"Fab",kind:"Fab Game Asset",
         title:item.title,url:item.url,image:item.image||
           (imageHostAllowed(pageImage,"FAB")?pageImage:""),
         price:verified.price,oldPrice:verified.oldPrice,discount:verified.discount,
         checkedAt:new Date().toISOString(),verifiedAt:new Date().toISOString(),
         confidence:"HIGH"
       });
     }catch(error){
       console.warn("Fab public sale detail unavailable:",String(error?.message||error).slice(0,90));
     }
   }
 }
 await Promise.all(Array.from({length:3},worker));
 return {offers:uniqueOffers(offers),nextCursor:data.nextCursor};
}

/** Pair the larger public catalog with verified HTML listing fallback. */
export async function scanFabVerifiedSales(options={}){
 const results=await Promise.allSettled([
   scanFabCatalogSales(options),
   scanFabAssets("SALE",{maxDetails:7,pagesOverride:2})
 ]);
 if(results.every(item=>item.status==="rejected"))
   throw new Error("Fab sale sources temporarily unavailable");
 const api=results[0].status==="fulfilled"?results[0].value:null;
 const html=results[1].status==="fulfilled"?results[1].value:[];
 const offers=uniqueOffers([...(api?.offers||[]),...html]);
 // On an upstream API outage, preserve the last known cursor rather than
 // restarting the catalog sweep from page one each time.
 return api?{offers,nextCursor:api.nextCursor}:{offers};
}
