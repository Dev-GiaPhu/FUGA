/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { json, timestamp, imageHostAllowed, priceAsText, hasRealPrice, validDiscountPair, uniqueOffers } from "../utils.js";

export function epicProductSlug(product) {
  const paths=[
    ...(product.offerMappings || []).map(x=>x.pageSlug),
    ...(product.catalogNs?.mappings || []).map(x=>x.pageSlug),
    product.productSlug, product.urlSlug
  ];
  return paths.filter(Boolean).map(x=>String(x).split("/").filter(Boolean).pop()).find(Boolean) || "";
}

export function epicOfferImage(product) {
  const image=product.keyImages?.find(x=>/OfferImageWide|DieselStoreFrontWide/i.test(x.type))?.url ||
    product.keyImages?.[0]?.url || "";
  return imageHostAllowed(image,"EPIC")?image:"";
}

export function epicFormattedPrice(number, fmt, currency, decimals=2) {
  if (fmt && hasRealPrice(fmt)) return fmt;
  if (!Number.isFinite(Number(number))) return "";
  return priceAsText(Number(number)/Math.pow(10,decimals),currency || "USD");
}

export async function scanEpicSales() {
  const result=[];
  const query=`query {
    Catalog {searchStore(country:"US",locale:"en-US",start:0,count:100,onSale:true) {
      elements {
        id title productSlug urlSlug offerMappings {pageSlug}
        keyImages {type url}
        price(country:"US") {totalPrice {
          originalPrice discountPrice currencyCode currencyInfo {decimals}
          fmtPrice(locale:"en-US") {originalPrice discountPrice}
        }}
      }
    }}
  }`;
  const url="https://www.epicgames.com/graphql?query="+encodeURIComponent(query);
  const response=await fetch(url,{signal:AbortSignal.timeout(9500),headers:{Accept:"application/json"}});
  if (!response.ok) throw new Error("Epic Games HTTP "+response.status);
  const payload=await response.json();
  if (payload.errors?.length) throw new Error("Epic Games không trả về bộ lọc Sale hợp lệ");
  const products=payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(products)) throw new Error("Epic Games chưa cung cấp danh sách Sale");
  for (const game of products) {
    const p=game.price?.totalPrice || {};
    const old=Number(p.originalPrice), now=Number(p.discountPrice);
    const slug=epicProductSlug(game);
    const decimals=Number.isInteger(p.currencyInfo?.decimals)?p.currencyInfo.decimals:2;
    if (!game.title||!slug||!(old>now&&now>0)) continue;
    const discount=Math.round(100*(1-now/old));
    if (!(discount>0 && discount<100)) continue;
    const original=epicFormattedPrice(old,p.fmtPrice?.originalPrice,p.currencyCode,decimals);
    const current=epicFormattedPrice(now,p.fmtPrice?.discountPrice,p.currencyCode,decimals);
    if (!validDiscountPair(current,original,discount)) continue;
    result.push({id:"EPIC_SALE_"+game.id,source:"EPIC",category:"SALE",kind:"Game",
      title:game.title,url:"https://store.epicgames.com/en-US/p/"+slug,
      image:epicOfferImage(game),oldPrice:original,price:current,discount,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(result);
}

export async function scanEpicFree() {
  const url="https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US";
  const response=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{Accept:"application/json"}});
  if (!response.ok) throw new Error("Epic free HTTP "+response.status);
  const payload=await response.json();
  const products=payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(products)) throw new Error("Epic free promotions chưa sẵn sàng");
  const offers=[];
  for (const game of products) {
    const slug=epicProductSlug(game);
    const p=game.price?.totalPrice || {};
    if (!slug||!game.title||Number(p.discountPrice)!==0) continue;
    const promotions=(game.promotions?.promotionalOffers||[]).flatMap(x=>x.promotionalOffers||[]);
    const active=promotions.find(x=>Number(x.discountSetting?.discountPercentage)===0 &&
      timestamp(x.startDate)<=Date.now() && timestamp(x.endDate)>Date.now());
    const permanent=Number(p.originalPrice)===0 && Number(p.discountPrice)===0;
    if (!active && !permanent) continue;
    const decimals=Number.isInteger(p.currencyInfo?.decimals)?p.currencyInfo.decimals:2;
    const original=permanent ? "" : epicFormattedPrice(p.originalPrice,p.fmtPrice?.originalPrice,p.currencyCode,decimals);
    if (!permanent && !validDiscountPair("0",original,100)) continue;
    offers.push({id:"EPIC_FREE_"+game.id,source:"EPIC",category:"FREE",kind:"Game",
      title:game.title,url:"https://store.epicgames.com/en-US/p/"+slug,
      image:epicOfferImage(game),oldPrice:original,price:"Miễn phí",discount:permanent?0:100,
      freePermanent:permanent,endsAt:active?.endDate||"",checkedAt:new Date().toISOString(),verifiedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}
