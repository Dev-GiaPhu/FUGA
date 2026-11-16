/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { tidy, timestamp, validStoreURL, imageHostAllowed, validDiscountPair, cleanProductTitle, uniqueOffers, attr, textOnly, metaImage, fetchStorePage } from "../utils.js";
import { unityProductLink } from "../images.js";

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

export function unityListingEntries(html) {
  const cleaned=String(html||"").replace(/\\u002F/gi,"/").replace(/\\\//g,"/")
    .replace(/&amp;/g,"&");
  const expression=/(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/(?:[a-z\d._~%\-]+\/){0,6}[a-z\d._~%\-]*-\d{4,9}(?=[?\s"'<]|$)/gi;
  const seen=new Map();
  const found=[...cleaned.matchAll(expression)];
  for (let i=0;i<found.length;i++) {
    let url=found[i][0];
    if (url.startsWith("/"))url="https://assetstore.unity.com"+url;
    if (!validStoreURL(url,"UNITY"))continue;
    const canonical=new URL(url);url=canonical.origin+canonical.pathname.replace(/\/$/,"");
    // Một sản phẩm có nhiều link trùng. Giới hạn cửa sổ tại link sản phẩm kế tiếp.
    const next=found.slice(i+1).find(x=>x[0]!==found[i][0]);
    const stop=Math.min(cleaned.length,found[i].index+4800,next?next.index:cleaned.length);
    const piece=cleaned.slice(Math.max(0,found[i].index-200),stop);
    const visible=textOnly(piece);
    if (/Sale starts\s+\d/i.test(visible.slice(0,200)) && !/Sale ends/i.test(visible)) continue;
    let title="";
    const anchors=[...piece.matchAll(/<a\b[^>]*>([\s\S]{0,500}?)<\/a>/gi)];
    for (const a of anchors) {
      if (!a[0].includes(url.split("/").pop()))continue;
      const t=textOnly(a[1]);if (t.length>3 && t.length<160 && !/^(free|sale|view|learn more)$/i.test(t)) {title=t;break}
    }
    if (!title) {
      const img=piece.match(/<img\b[^>]*>/i)?.[0]||"";
      title=tidy(attr(img,"alt"),160);
    }
    if (!title)title=unityProductTitle("",url);
    const price=unitySalePrices(cleaned.slice(found[i].index,stop));
    const old=seen.get(url);
    if (!old || (!old.price && price)) seen.set(url,{url,title,price});
  }
  return [...seen.values()];
}

export async function scanUnitySales() {
  const listings=await Promise.allSettled(UNITY_SALE_LISTINGS.map(async link=>{
    const r=await fetch(link,{redirect:"follow",headers:{Accept:"text/html"},signal:AbortSignal.timeout(9000)});
    if (!r.ok||!String(r.headers.get("content-type")||"").includes("html"))throw new Error("Unity Sale HTTP "+r.status);
    return (await r.text()).slice(0,4500000);
  }));
  if (listings.every(item=>item.status==="rejected"))throw new Error("Không lấy được 3 danh mục Sale Unity");
  const candidates=new Map();
  for (const listing of listings) {
    if (listing.status!=="fulfilled")continue;
    for (const item of unityListingEntries(listing.value)) {
      const old=candidates.get(item.url);
      if (!old || (!old.price && item.price))candidates.set(item.url,item);
    }
  }
  if (!candidates.size) throw new Error("Unity Sale không trả về liên kết sản phẩm");
  const all=[...candidates.values()].slice(0,120);
  const verified=[];
  let cursor=0;
  async function worker(){while(cursor<all.length){
    const item=all[cursor++];
    // Khi dữ liệu giá đã ở danh sách chính thức, không cần truy vấn lại từng trang.
    let price=item.price;
    let page=null;
    if (!price) {
      // Một phần sản phẩm chỉ xuất hiện giá trên trang chi tiết.
      // Giới hạn 30 request bổ sung để tránh quá tải.
      if (cursor>30) continue;
      try{page=await fetchStorePage({source:"UNITY",url:item.url});
        price=unitySalePrices(page.html)}catch{}
    }
    if (!price || !validDiscountPair(price.price,price.oldPrice,price.discount))continue;
    const image=page?.html?metaImage(page.html,page.url):"";
    verified.push({id:"UNITY_SALE_"+item.url.split("/").pop(),source:"UNITY",
      category:"ASSET",dealType:"SALE",asset:true,platform:"Unity",kind:"Unity Asset Sale",
      title:item.title,url:item.url,image:imageHostAllowed(image,"UNITY")?image:"",
      oldPrice:price.oldPrice,price:price.price,discount:price.discount,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }}
  await Promise.all(Array.from({length:5},worker));
  return uniqueOffers(verified);
}

export async function scanUnityFree() {
  const listings=[
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0",
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0&sortCriteria=%40first_published_at+descending"
  ];
  const responses=await Promise.allSettled(listings.map(async link=>{
    const r=await fetch(link,{signal:AbortSignal.timeout(9500),headers:{Accept:"text/html"}});
    if(!r.ok)throw new Error("Unity Free HTTP "+r.status);
    return (await r.text()).slice(0,4500000);
  }));
  if (responses.every(r=>r.status==="rejected"))throw new Error("Unity Free chưa trả được danh mục");
  const items=new Map();
  for(const response of responses){
    if(response.status!=="fulfilled")continue;
    for(const item of unityListingEntries(response.value).slice(0,96)){
      items.set(item.url,{id:"UNITY_FREE_"+item.url.split("/").pop(),source:"UNITY",
        category:"ASSET",dealType:"FREE",asset:true,freePermanent:true,platform:"Unity",
        kind:"Game Asset",title:item.title,url:item.url,image:"",oldPrice:"",
        price:"Miễn phí",discount:0,checkedAt:new Date().toISOString(),confidence:"HIGH"});
    }
  }
  if(!items.size)throw new Error("Unity Free không tìm thấy liên kết sản phẩm");
  const values=[...items.values()];
  let cursor=0;
  async function coverWorker(){while(cursor<Math.min(values.length,18)){
    const offer=values[cursor++];
    try{
      const page=await fetchStorePage(offer);
      if(!page.html)continue;
      const image=metaImage(page.html,page.url);
      if(imageHostAllowed(image,"UNITY"))offer.image=image;
      const title=unityProductTitle(page.html,page.url);
      if(cleanProductTitle(title))offer.title=title;
    }catch{}
  }}
  await Promise.all(Array.from({length:3},coverWorker));
  return uniqueOffers(values);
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
