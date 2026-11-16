/** Epic Games Store public catalog: only validated, currently available offers.
 * The Epic Store GraphQL /browse path currently returns 403 from automated hosts.
 * We do not try to evade access restrictions, impersonate browsers, or guess prices.
 */
import {timestamp,imageHostAllowed,priceAsText,hasRealPrice,validDiscountPair,uniqueOffers,textOnly} from "../utils.js";

const PUBLIC_PROMOTION_HOSTS=[
  "https://store-site-backend-static.ak.epicgames.com",
  "https://store-site-backend-static-ipv4.ak.epicgames.com"
];
const PATH="/freeGamesPromotions?locale=en-US&country=US&allowCountries=US";

export function epicProductSlug(product) {
  const paths=[
    ...(Array.isArray(product?.offerMappings)?product.offerMappings:[]).map(x=>x?.pageSlug),
    ...(Array.isArray(product?.catalogNs?.mappings)?product.catalogNs.mappings:[]).map(x=>x?.pageSlug),
    product?.productSlug,product?.urlSlug
  ];
  for(const raw of paths){
    if(!raw||typeof raw!=="string"||raw.includes("://"))continue;
    const candidate=raw.split("?")[0].split("/").filter(Boolean).pop()||"";
    if(/^[a-z0-9][a-z0-9-]*$/i.test(candidate))return candidate;
  }
  return "";
}

export function epicOfferImage(game) {
  const pictures=Array.isArray(game?.keyImages)?game.keyImages:[];
  const image=pictures.find(x=>/OfferImageWide|DieselStoreFrontWide|Thumbnail/i.test(x.type||""))?.url||
    pictures.find(x=>/OfferImage|Diesel|KeyArt/i.test(x.type||""))?.url||
    pictures[0]?.url||"";
  return imageHostAllowed(image,"EPIC")?image:"";
}

export function epicFormattedPrice(number,formatted,currency,decimals=2) {
  if(formatted&&hasRealPrice(formatted))return formatted;
  if(!Number.isFinite(Number(number)))return "";
  return priceAsText(Number(number)/Math.pow(10,decimals),currency||"USD");
}

export function epicActivePromotions(game,now=Date.now()) {
  const offers=(Array.isArray(game?.promotions?.promotionalOffers)?
    game.promotions.promotionalOffers:[]).flatMap(x=>
      Array.isArray(x?.promotionalOffers)?x.promotionalOffers:[]);
  return offers.filter(offer=>{
    const begin=timestamp(offer.startDate),end=timestamp(offer.endDate);
    return Number.isFinite(begin)&&Number.isFinite(end)&&begin<=now&&end>now;
  });
}

export function parseEpicPromotionCatalog(elements,now=Date.now()) {
  if(!Array.isArray(elements))throw new Error("Epic promotions invalid format");
  const free=[],sale=[];
  for(const game of elements){
    // Don't advertise add-ons or hidden/upcoming product listings as standalone games.
    if(!game||!game.title||(game.offerType&&game.offerType!=="BASE_GAME"))continue;
    if(game.effectiveDate&&timestamp(game.effectiveDate)>now)continue;
    const slug=epicProductSlug(game);
    if(!slug)continue;
    const p=game.price?.totalPrice||{};
    const original=Number(p.originalPrice),current=Number(p.discountPrice);
    if(!Number.isFinite(original)||!Number.isFinite(current)||original<0||current<0)continue;
    const active=epicActivePromotions(game,now);
    const giveaway=active.find(x=>Number(x.discountSetting?.discountPercentage)===0);
    const permanent=original===0&&current===0;
    const decimals=Number.isInteger(p.currencyInfo?.decimals)?p.currencyInfo.decimals:2;
    const oldPrice=epicFormattedPrice(original,p.fmtPrice?.originalPrice,p.currencyCode,decimals);
    const price=epicFormattedPrice(current,p.fmtPrice?.discountPrice,p.currencyCode,decimals);
    const common={
      source:"EPIC",kind:"Game",title:game.title,
      url:"https://store.epicgames.com/en-US/p/"+slug,
      image:epicOfferImage(game),
      description:textOnly(game.description||"").slice(0,440),
      checkedAt:new Date(now).toISOString(),verifiedAt:new Date(now).toISOString(),
      confidence:"HIGH"
    };
    if(permanent){
      free.push({...common,id:"EPIC_FREE_"+(game.id||slug),category:"FREE",
        price:"Miễn phí",discount:0,freePermanent:true});
    }else if(giveaway && current===0 && original>0 &&
      validDiscountPair("Miễn phí",oldPrice,100)){
      free.push({...common,id:"EPIC_GIVEAWAY_"+(game.id||slug),category:"FREE",
        dealType:"SALE100",oldPrice,price:"Miễn phí",discount:100,
        endsAt:giveaway.endDate,freePermanent:false});
    }else if(original>current&&current>0){
      const discount=Math.round(100*(1-current/original));
      if(discount>=1&&discount<=99&&validDiscountPair(price,oldPrice,discount)){
        sale.push({...common,id:"EPIC_SALE_"+(game.id||slug),category:"SALE",
          oldPrice,price,discount});
      }
    }
  }
  return {free:uniqueOffers(free),sale:uniqueOffers(sale)};
}

/** Fetch only published public Epic promotions, once per refresh cycle.
 * Hosts are Epic's own regional variants, never a public third-party proxy.
 */
export async function scanEpicPublicCatalog(){
  let lastError=null;
  for(const host of PUBLIC_PROMOTION_HOSTS){
    try{
      const response=await fetch(host+PATH,{
        signal:AbortSignal.timeout(10000),
        headers:{Accept:"application/json"}
      });
      if(!response.ok)throw new Error("Epic promotions HTTP "+response.status);
      const payload=await response.json();
      const elements=payload?.data?.Catalog?.searchStore?.elements;
      if(!Array.isArray(elements))throw new Error("Epic promotions payload unavailable");
      const parsed=parseEpicPromotionCatalog(elements);
      return parsed;
    }catch(error){
      lastError=error;
      console.warn("Epic public promotions temporarily unavailable:",String(error?.message||error).slice(0,90));
    }
  }
  throw new Error("Epic public promotions unavailable: "+String(lastError?.message||"connection error").slice(0,80));
}

export async function scanEpicFree(){
  return (await scanEpicPublicCatalog()).free;
}
export async function scanEpicSalePromotions(){
  return (await scanEpicPublicCatalog()).sale;
}
/** The publicly accessible promotions feed covers a subset of the Sale catalog;
 * do not claim that it contains every Epic discounted game.
 */
export async function scanEpicSales(){
  return (await scanEpicPublicCatalog()).sale;
}
