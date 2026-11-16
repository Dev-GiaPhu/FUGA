/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { json, priceNumber, priceAsText, validDiscountPair, uniqueOffers } from "../utils.js";

export function moneyText(amount, currency = "USD") {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return "";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD"
    }).format(value);
  } catch { return ""; }
}

export function amountValue(value) {
  if (value && typeof value === "object") {
    return Number(value.amount ?? value.value ?? NaN);
  }
  return Number(value);
}

export async function scanGogCatalog(kind = "SALE") {
  const pages=kind === "SALE" ? [1,2,3,4] : [1,2];
  const all=await Promise.allSettled(pages.map(async page=>{
    const url=new URL("https://catalog.gog.com/v1/catalog");
    const query={limit:"48",page:String(page),countryCode:"US",locale:"en-US",
      currencyCode:"USD",productType:"in:game,pack",order:kind==="SALE"?"desc:discountPercentage":"asc:price"};
    if (kind==="SALE") query.discounted="eq:true";
    else query.price="between:0,0"; // Không dùng discounted=true vì bỏ mất game vốn miễn phí.
    Object.entries(query).forEach(([k,v])=>url.searchParams.set(k,v));
    const response=await fetch(url.href,{signal:AbortSignal.timeout(9500),headers:{Accept:"application/json"}});
    if (!response.ok) throw new Error("GOG HTTP "+response.status);
    const data=await response.json();
    if (!Array.isArray(data.products)) throw new Error("GOG catalog chưa có danh sách products");
    return data.products;
  }));
  if (!all.some(x=>x.status==="fulfilled")) throw new Error("GOG không phản hồi danh mục "+kind);
  const offers=[];
  for (const page of all) {
    if (page.status!=="fulfilled") continue;
    for (const product of page.value) {
      if (!product.title || !product.slug) continue;
      const price=product.price||{};
      const old=priceNumber(price.baseMoney?.amount ?? price.baseMoney ?? price.base);
      const current=priceNumber(price.finalMoney?.amount ?? price.finalMoney ?? price.final);
      if (!Number.isFinite(current)) continue;
      const originalText=old>0 ? priceAsText(price.base||old,price.baseMoney?.currency||"USD") : "";
      const currentText=current===0?"Miễn phí":priceAsText(price.final||current,price.finalMoney?.currency||"USD");
      const percent=old>0?Math.round(100*(1-current/old)):0;
      const sale=old>current&&current>0&&percent>0&&percent<100&&
        validDiscountPair(currentText,originalText,percent);
      const promotion=old>0&&current===0&&validDiscountPair("Miễn phí",originalText,100);
      if (kind==="SALE"&&!sale) continue;
      if (kind==="FREE"&&current!==0) continue;
      offers.push({id:"GOG_"+kind+"_"+product.id,source:"GOG",category:kind==="SALE"?"SALE":"FREE",
        kind:"Game",title:product.title,url:"https://www.gog.com/en/game/"+product.slug,
        image:product.coverHorizontal||product.cover?.horizontal||"",oldPrice:originalText,
        price:currentText,discount:promotion?100:sale?percent:0,
        freePermanent:current===0&&!promotion,
        checkedAt:new Date().toISOString(),confidence:"HIGH"});
    }
  }
  return uniqueOffers(offers);
}

export async function scanGogSales() {return scanGogCatalog("SALE")}

export async function scanGogFree() {return scanGogCatalog("FREE")}
