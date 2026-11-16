/** Epic Games paid Sale discovery from EGData's public, read-only catalog.
 * This is an independent aggregator, NOT an Epic-operated price API.
 * Search results are bounded, rate-limited and never used without validated
 * country, active promotion dates and an internally consistent price pair.
 */
import {priceAsText,validDiscountPair,uniqueOffers,timestamp,tidy} from "../utils.js";
import {epicOfferImage} from "./epic.js";

const BASE="https://api.egdata.app/search/v2/search";
const COUNTRY="VN";
const PAGES=5;
const PAGE_LIMIT=100;
const MAX_PRICE_AGE_MS=4*24*60*60*1000;

function money(minor,currency){
  const decimals=["VND","JPY","KRW","CLP"].includes(currency)?0:2;
  return priceAsText(minor/Math.pow(10,decimals),currency);
}
export function egdataCanonicalSlug(product){
  const mappings=Array.isArray(product?.offerMappings)?product.offerMappings:[];
  const mapping=mappings.find(x=>x?.pageType==="productHome"&&x.pageSlug)||
    mappings.find(x=>x?.pageSlug);
  const slug=String(mapping?.pageSlug||"").split("/").filter(Boolean).pop();
  if(!slug||!/^[a-z0-9][a-z0-9-]*$/i.test(slug))return "";
  return slug;
}
export function parseEgdataEpicSale(offers,now=Date.now()){
  const result=[];
  for(const item of Array.isArray(offers)?offers:[]){
    if(!item?.title||item.offerType!=="BASE_GAME"||item.isCodeRedemptionOnly)continue;
    if(item.effectiveDate&&timestamp(item.effectiveDate)>now)continue;
    if(item.viewableDate&&timestamp(item.viewableDate)>now)continue;
    const slug=egdataCanonicalSlug(item);
    if(!slug)continue;
    const record=item.price||{};
    if(record.country && record.country!==COUNTRY)continue;
    const p=record.price||{};
    const original=Number(p.originalPrice),current=Number(p.discountPrice);
    if(!Number.isSafeInteger(original)||!Number.isSafeInteger(current)||
       original<=current||current<=0)continue;
    const currency=String(p.currencyCode||"");
    if(!/^[A-Z]{3}$/.test(currency))continue;
    const updated=timestamp(record.updatedAt);
    if(!updated||updated>now+300000||now-updated>MAX_PRICE_AGE_MS)continue;
    const rules=(Array.isArray(record.appliedRules)?record.appliedRules:[]).filter(rule=>{
      if(rule?.promotionStatus&&rule.promotionStatus!=="ACTIVE")return false;
      return timestamp(rule?.startDate)<=now&&timestamp(rule?.endDate)>now;
    });
    // Price fields alone are insufficient: cached marketplace sale records
    // must still carry a live publisher promotion interval.
    if(!rules.length)continue;
    const discount=Math.round(100*(1-current/original));
    if(discount<1||discount>99)continue;
    const oldPrice=money(original,currency),price=money(current,currency);
    if(!validDiscountPair(price,oldPrice,discount))continue;
    const endsAt=new Date(Math.min(...rules.map(rule=>timestamp(rule.endDate)))).toISOString();
    result.push({
      id:"EGDATA_EPIC_"+item.id,source:"EPIC",category:"SALE",kind:"Game",
      title:item.title,url:"https://store.epicgames.com/en-US/p/"+slug,
      description:tidy(item.description,440),image:epicOfferImage(item),
      oldPrice,price,discount,endsAt,
      checkedAt:new Date(now).toISOString(),
      // Independent regional snapshot, not directly confirmed by Epic.
      confidence:"REVIEW"
    });
  }
  return uniqueOffers(result);
}
export async function scanEpicMarketSales(){
  const collected=[];
  let total=Infinity;
  for(let page=1;page<=PAGES&&(page-1)*PAGE_LIMIT<total;page++){
    const u=new URL(BASE);
    for(const [k,v] of Object.entries({
      country:COUNTRY,locale:"en-US",offerType:"BASE_GAME",onSale:"true",
      sortBy:"discountPercent",sortDir:"desc",facets:"none",
      limit:String(PAGE_LIMIT),page:String(page)
    }))u.searchParams.set(k,v);
    const response=await fetch(u.href,{
      headers:{Accept:"application/json"},
      signal:AbortSignal.timeout(12500)
    });
    if(!response.ok)throw new Error("Epic independent catalog HTTP "+response.status);
    const body=await response.json();
    if(!Array.isArray(body?.offers)||!Number.isFinite(Number(body?.total)))
      throw new Error("Epic independent catalog format changed");
    total=Number(body.total);
    collected.push(...body.offers);
    if(body.offers.length<PAGE_LIMIT)break;
  }
  return parseEgdataEpicSale(collected);
}
