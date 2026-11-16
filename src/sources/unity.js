/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { tidy, timestamp, validStoreURL, imageHostAllowed, validDiscountPair, cleanProductTitle, uniqueOffers, attr, textOnly, metaImage, fetchStorePage } from "../utils.js";
import { unityProductLink } from "../images.js";
import { readStorefrontPages } from "./pagination.js";

export const UNITY_SALE_LISTINGS = [
  "https://assetstore.unity.com/listing?f-ec_sale_filters=on_sale",
  "https://assetstore.unity.com/listing?f-ec_sale_filters=flash_deal",
  "https://assetstore.unity.com/listing?f-ec_sale_filters=new_release_discount",
  "https://assetstore.unity.com/publisher-sale"
];

export function unityProductLinks(html) {
  const cleaned = String(html || "")
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");
  const seen = new Set();
  const result = [];
  const expressions = [
    /(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/(?:[a-z\d._~%\-]+\/){0,6}[a-z\d._~%\-]*-\d{4,9}(?=[?\s"'<]|$)/gi,
    /(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/package\/\d{4,9}(?=[?\s"'<]|$)/gi
  ];
  for (const expression of expressions) {
    for (const match of cleaned.matchAll(expression)) {
      let url = match[0];
      if (url.startsWith("/")) url = "https://assetstore.unity.com" + url;
      url = url.replace(/&quot;.*$/, "");
      try {
        const object = new URL(url);
        if (!["assetstore.unity.com", "marketplace.unity.com"].includes(object.hostname)) continue;
        const canonical = object.origin + object.pathname.replace(/\/$/, "");
        if (seen.has(canonical)) continue;
        seen.add(canonical);
        result.push(canonical);
      } catch {}
    }
  }
  return result;
}

export function unitySalePrices(html) {
  const visible = textOnly(html).slice(0, 180000);
  // The Unity Store presents: current price, original price, discount.
  const regex = /(?:US\$|\$)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:US\$|\$)\s*([\d,]+(?:\.\d{1,2})?)\s*-\s*(\d{1,2})\s*%/gi;
  for (const match of visible.matchAll(regex)) {
    const current = Number(match[1].replace(/,/g, ""));
    const original = Number(match[2].replace(/,/g, ""));
    const discount = Number(match[3]);
    if (!Number.isFinite(current) || !Number.isFinite(original)) continue;
    if (!(current > 0 && original > current && discount > 0 && discount < 100)) continue;
    if (Math.abs((1-current/original)*100 - discount) > 2.5) continue;
    return {
      price: "$" + current.toFixed(2),
      oldPrice: "$" + original.toFixed(2),
      discount
    };
  }
  return null;
}

export function unityProductTitle(html, url) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const name = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    if (!["og:title", "twitter:title"].includes(name)) continue;
    const value = tidy(attr(tag, "content").replace(/\s*\|\s*Unity Asset Store.*$/i, ""), 160);
    if (value) return value;
  }
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (heading) {
    const title = tidy(textOnly(heading[1]), 160);
    if (title) return title;
  }
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
  return tidy(slug.replace(/-\d+$/, "").replace(/-/g, " "), 160);
}

/**
 * The official Unity listing renders actual products as:
 * <a href="/packages/package/ID" data-test="product-card-name">...</a>
 * <span data-test="product-card-current-price">...</span>
 * <span data-test="product-card-original-price">...</span>
 * Navigation links have no product-card-name and must never be used as products.
 */
export function unityListingEntries(html) {
  const cleaned=String(html||"").replace(/\\u002F/gi,"/").replace(/\\\//g,"/");
  const anchors=[...cleaned.matchAll(/<a\b(?=[^>]*data-test=["']product-card-name["'])[^>]*>[\s\S]*?<\/a>/gi)];
  const entries=[];
  const seen=new Set();
  for(let i=0;i<anchors.length;i++){
    const anchor=anchors[i][0];
    const href=attr(anchor.match(/^<a\b[^>]*>/i)?.[0]||"","href");
    let url;
    try{url=new URL(href,"https://assetstore.unity.com").href}catch{continue}
    if(!validStoreURL(url,"UNITY")||!new URL(url).pathname.startsWith("/packages/")||seen.has(url))continue;
    const title=cleanProductTitle(textOnly(anchor));
    if(!title)continue;
    const begin=anchors[i].index+anchor.length;
    const next=anchors[i+1]?.index ?? cleaned.length;
    const segment=cleaned.slice(begin,Math.min(next,begin+9500));
    const extract=test=>{
      const match=segment.match(new RegExp('<(?:span|div)\\b(?=[^>]*data-test=["\\\']'+test+'["\\\'])[^>]*>([\\s\\S]*?)<\\/(?:span|div)>','i'));
      return textOnly(match?.[1]||"").replace(/<!--.*?-->/g,"").replace(/\s+/g,"").trim();
    };
    const price=extract("product-card-current-price");
    const oldPrice=extract("product-card-original-price");
    const discountText=extract("product-card-discount");
    const discount=Number(discountText.match(/\d{1,3}/)?.[0]||0);
    const sale=discount>0&&discount<100&&validDiscountPair(price,oldPrice,discount)
      ?{price,oldPrice,discount}:null;
    seen.add(url);
    entries.push({url,title,price:sale,shownPrice:price,image:""});
  }
  return entries;
}

export async function scanUnitySales() {
  const listingResults=await Promise.allSettled(
    UNITY_SALE_LISTINGS.map(link=>readStorefrontPages(link,{pages:5,maxChars:4500000,timeout:10000}))
  );
  if(listingResults.every(r=>r.status==="rejected"))
    throw new Error("Không tải được danh sách Sale Unity");
  const candidates=new Map();
  for(const result of listingResults){
    if(result.status!=="fulfilled")continue;
    for(const page of result.value){
      for(const item of unityListingEntries(page.html)){
        if(item.price&&!candidates.has(item.url))candidates.set(item.url,item);
      }
    }
  }
  if(!candidates.size)
    throw new Error("Trang Unity Sale trả sản phẩm nhưng không có cặp giá đã xác minh");
  const offers=[...candidates.values()].map(item=>({
    id:"UNITY_SALE_"+item.url.split("/").pop(),
    source:"UNITY",category:"ASSET",dealType:"SALE",asset:true,
    platform:"Unity",kind:"Unity Asset Sale",title:item.title,url:item.url,image:item.image,
    oldPrice:item.price.oldPrice,price:item.price.price,discount:item.price.discount,
    checkedAt:new Date().toISOString(),confidence:"HIGH"
  }));
  return uniqueOffers(offers);
}

export async function scanUnityFree() {
  const listingURLs=[
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0",
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0&sortCriteria=%40first_published_at+descending"
  ];
  const results=await Promise.allSettled(
    listingURLs.map(url=>readStorefrontPages(url,{pages:5,maxChars:4500000,timeout:9500}))
  );
  if(results.every(r=>r.status==="rejected"))throw new Error("Unity Free chưa trả được danh mục");
  const offers=new Map();
  for(const result of results){
    if(result.status!=="fulfilled")continue;
    for(const page of result.value){
      for(const item of unityListingEntries(page.html)){
        // A listing filter alone is not sufficient. Verify the actual card price.
        if(!/^(?:free|miễn phí|0(?:[.,]0+)?(?:\s*(?:USD|VND|₫|đ))?|\$0(?:\.0+)?|€0(?:\.0+)?|£0(?:\.0+)?)$/i.test(item.shownPrice))continue;
        offers.set(item.url,{
          id:"UNITY_FREE_"+item.url.split("/").pop(),
          source:"UNITY",category:"ASSET",dealType:"FREE",asset:true,freePermanent:true,
          platform:"Unity",kind:"Game Asset",title:item.title,url:item.url,image:item.image,
          oldPrice:"",price:"Miễn phí",discount:0,
          checkedAt:new Date().toISOString(),confidence:"HIGH"
        });
      }
    }
  }
  if(!offers.size)throw new Error("Unity Free không có thẻ giá miễn phí đã xác minh");
  return uniqueOffers([...offers.values()]);
}

export function unityPacificDeadline(match) {
  try {
    const local = new Date(match[1] + " 12:00:00 GMT");
    if (!Number.isFinite(local.getTime())) return "";
    let hour = Number(match[2]) % 12 + (/pm/i.test(match[4]) ? 12 : 0);
    const minute = Number(match[3]);
    const preliminary = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12);
    const short = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles", timeZoneName: "shortOffset"
    }).formatToParts(new Date(preliminary)).find(x => x.type === "timeZoneName")?.value || "GMT-8";
    const zone = short.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?/);
    const offset = zone ? (zone[1] === "-" ? -1 : 1) *
      (Number(zone[2])*60 + Number(zone[3] || 0)) : -480;
    return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),
      local.getUTCDate(),hour,minute) - offset * 60000).toISOString();
  } catch { return ""; }
}

export function unityPublisherGiveawayFromHTML(html) {
  const visible = textOnly(html).replace(/\s+/g," ");
  const match = visible.match(
    /Publisher asset giveaway\s+(.{2,160}?)\s+Add this week['’]s featured asset to your cart, then enter the coupon code\s+([A-Z0-9_-]{4,40})\s+at checkout/i
  );
  if (!match) return [];
  const title = cleanProductTitle(match[1]);
  const coupon = match[2].toUpperCase();
  if (!title) return [];
  const expiryMatch = visible.match(
    /(?:sale and related free asset )?promotion ends?\s+([A-Za-z]+ \d{1,2}, \d{4})\s+at\s+(\d{1,2}):(\d{2})(am|pm)\s+PT/i
  );
  const endsAt = expiryMatch ? unityPacificDeadline(expiryMatch) : "";
  if (endsAt && timestamp(endsAt) <= Date.now()) return [];
  // Extract original price only from the very same named product in the visible publisher listing.
  // No real original price => 'COUPON', not an invented 'SALE100'.
  let oldPrice = "";
  for (const occurrence of visible.matchAll(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi"))) {
    const near = visible.slice(occurrence.index, occurrence.index + title.length + 95);
    const pair = near.match(/(?:US\$|\$)\s*([\d,.]+)\s*(?:US\$|\$)\s*([\d,.]+)\s*-\s*(\d{1,3})%/);
    if (!pair) continue;
    const current = "$"+pair[1], original = "$"+pair[2], discount = Number(pair[3]);
    if (validDiscountPair(current,original,discount)) {oldPrice=original;break;}
  }
  const product = unityProductLink(html,title);
  const item = {
    id: "UNITY_WEEKLY_"+coupon, source:"UNITY", category:"ASSET", asset:true,
    platform:"Unity",kind:"Unity Publisher Giveaway",title,
    url:"https://assetstore.unity.com/publisher-sale", productUrl:product,
    coupon, oldPrice, price:oldPrice ? "Miễn phí" : "Miễn phí với mã", priceAfterCoupon:0,
    dealType:oldPrice?"SALE100":"COUPON", discount:oldPrice?100:0,
    endsAt, checkedAt:new Date().toISOString(),
    confidence:endsAt?"HIGH":"REVIEW"
  };
  // Keep the coupon claim URL (where conditions/code are published), not a random search result.
  return uniqueOffers([item]);
}

export async function scanUnityPublisherGiveaway() {
  const page = await fetchStorePage({source:"UNITY",url:"https://assetstore.unity.com/publisher-sale"});
  if (!page.html) throw new Error("Unity Publisher Giveaway chưa phản hồi");
  const result = unityPublisherGiveawayFromHTML(page.html);
  if (!result.length) throw new Error("Unity chưa công bố mã giveaway đang có hiệu lực");
  return result;
}
