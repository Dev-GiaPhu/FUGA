/** FG&UA V18 — hourly.js */
import { readSnapshot } from "../catalog.js";
import { CONFIG } from "../config.js";
import { gasOffers } from "../gas.js";
import { scanEpicFree } from "../sources/epic.js";
import { scanFabAssets } from "../sources/fab.js";
import { scanGogFree } from "../sources/gog.js";
import { scanItchAssets } from "../sources/itch.js";
import { scanSteamFree } from "../sources/steam.js";
import { cachedSecondary, isFreeText, json, timestamp, uniqueOffers, validDiscountPair, validStoreURL } from "../utils.js";
import { publishOffer, prepareFacebookOffer } from "./publisher.js";
import { adultMetadata } from "./moderation.js";

export function freeForHourlyPage(offer) {
  if (!offer || !["FREE", "ASSET"].includes(offer.category)) return false;
  if (adultMetadata(offer)) return false;
  if (offer.freePermanent) return false;
  if (offer.category === "ASSET" && !["FREE","SALE100"].includes(offer.dealType)) return false;
  if (offer.confidence !== "HIGH" || !validStoreURL(offer.url, offer.source)) return false;
  if (/\b(demo|casino|betting|gambling|poker|adult only|nsfw|porn)\b/i
    .test(offer.title + " " + offer.kind)) return false;
  if (offer.endsAt && timestamp(offer.endsAt) <= Date.now()) return false;
  const price = String(offer.price || "").trim().toLowerCase();
  const actuallyFree = /^(miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(price);
  return actuallyFree || offer.discount === 100;
}

export async function hourlyHash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(n => n.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

export async function allGASFreeOffers(env) {
  const shops = ["ALL", "STEAM", "EPIC", "GOG", "ITCH", "UNITY", "FAB"];
  const responses = await Promise.allSettled(
    shops.map(shop => gasOffers(env, shop, 1000)));
  const products = [];
  for (const response of responses) {
    if (response.status === "fulfilled") products.push(...response.value.offers);
  }
  const fab = await cachedSecondary("fab-assets-free-v13", () => scanFabAssets("FREE"), null, 1200)
    .catch(() => []);
  const itchAssets = await cachedSecondary("itch-assets-free-v13", () => scanItchAssets("FREE"), null, 1800)
    .catch(() => []);
  products.push(...fab, ...itchAssets);
  const otherFree = await Promise.allSettled([
    cachedSecondary("steam-ftk-v13",scanSteamFree,null,900),
    cachedSecondary("epic-free-v13",scanEpicFree,null,1200),
    cachedSecondary("gog-free-v13",scanGogFree,null,1200)
  ]);
  for (const result of otherFree) if (result.status==="fulfilled") products.push(...result.value);
  if (!responses.some(r => r.status === "fulfilled") && !fab.length && !itchAssets.length) {
    throw new Error("Chưa tải được danh sách game và asset miễn phí");
  }
  return uniqueOffers(products.filter(x=>!adultMetadata(x))).filter(freeForHourlyPage);
}

export async function recentPageOfferURLs(env) {
  const links = new Set();
  let cursor = "";
  for (let page = 0; page < 3; page++) {
    const url = new URL(CONFIG.GRAPH + "/" + CONFIG.PAGE_ID + "/published_posts");
    url.searchParams.set("fields", "id,message,created_time");
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("after", cursor);
    try {
      const response = await fetch(url.href, {
        headers: {Authorization: "Bearer " + env.PAGE_ACCESS_TOKEN},
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) break;
      const body = await response.json();
      for (const post of body.data || []) {
        const urls = String(post.message || "").match(/https:\/\/[^\s<]+/g) || [];
        for (const candidate of urls) {
          try {
            const value = new URL(candidate.replace(/[),.;]+$/, ""));
            links.add(value.origin + value.pathname.replace(/\/$/, ""));
          } catch {}
        }
      }
      const after = body.paging?.cursors?.after;
      if (!after || after === cursor || !(body.data || []).length) break;
      cursor = after;
    } catch {
      break;
    }
  }
  return links;
}

export function localCalendarParts(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  return {year:local.getUTCFullYear(),month:local.getUTCMonth()+1,
    day:local.getUTCDate(),weekday:local.getUTCDay(),hour:local.getUTCHours()};
}

export function weekKey(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  const monday=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  return monday.toISOString().slice(0,10);
}

export function canonicalOfferURL(url){
  const parsed=new URL(url);
  return parsed.origin+parsed.pathname.replace(/\/$/,"");
}

export function pageOfferPriority(offer){
  if(!offer||offer.confidence!=="HIGH"||!validStoreURL(offer.url,offer.source))return -1;
  if(adultMetadata(offer))return -1;
  if(offer.endsAt&&timestamp(offer.endsAt)<=Date.now())return -1;
  if(!["SALE100","SALE","COUPON","FREE"].includes(offer.dealType))return -1;
  if(offer.dealType==="FREE"&&!isFreeText(offer.price))return -1;
  if(offer.dealType==="COUPON" && (!offer.coupon || !/miễn phí với mã/i.test(offer.price)))return -1;
  if(["SALE100","SALE"].includes(offer.dealType)&&
    !validDiscountPair(offer.price,offer.oldPrice,offer.discount))return -1;
  const current=timestamp(offer.checkedAt||offer.verifiedAt);
  // Sale with an unknown expiry date must be verified recently before Facebook posts it.
  if(offer.dealType==="SALE"&&(!current||Date.now()-current>36*3600000))return -1;
  if(offer.dealType==="SALE100"&&(!current||Date.now()-current>36*3600000))return -1;
  return offer.dealType==="SALE100"?4:offer.dealType==="COUPON"?3:
    offer.dealType==="SALE"?2:1;
}

export async function allPagePostCandidates(env){
  const snapshots=await Promise.all(CONFIG.SOURCES.map(x=>readSnapshot(env,x)));
  return uniqueOffers(snapshots.flatMap(x=>x?.offers||[]).filter(x=>!adultMetadata(x))).filter(x=>pageOfferPriority(x)>=0)
    .sort((a,b)=>pageOfferPriority(b)-pageOfferPriority(a) ||
      (timestamp(a.endsAt)||Infinity)-(timestamp(b.endsAt)||Infinity) ||
      (timestamp(a.firstSeen)||0)-(timestamp(b.firstSeen)||0));
}

export async function postLog(env,type,data){
  const kv=env.FG_POSTS;if(!kv)return;
  try{await kv.put("log:"+new Date().toISOString()+":"+type,JSON.stringify(data),
    {expirationTtl:90*86400})}catch(e){console.warn("Post log:",e.message)}
}

export async function publishedOfferIds(env){
  const links=await recentPageOfferURLs(env);
  return links;
}

export async function publishNextFreeHourly(env,ctx){
  if(env.ENABLE_PAGE_POSTS!=="true")return {posted:false,reason:"disabled"};
  if(!env.FG_POSTS)throw new Error("Thiếu binding KV FG_POSTS");
  if(!env.PAGE_ACCESS_TOKEN)throw new Error("Thiếu PAGE_ACCESS_TOKEN");
  const hour="hour:"+new Date().toISOString().slice(0,13);
  if(await env.FG_POSTS.get(hour))return {posted:false,reason:"already-processed-this-hour"};
  const candidates=await allPagePostCandidates(env);
  const oldPageURLs=await publishedOfferIds(env);
  for(const offer of candidates){
    const productURL=canonicalOfferURL(offer.url);
    // Maintain the V15 key format, so already published offers remain deduplicated.
    const hash=await hourlyHash(offer.category+"|"+offer.url.split("?")[0]);
    const offerKey="offer:"+hash;
    const newKey="posted:v16:"+await hourlyHash(productURL);
    if(await env.FG_POSTS.get(offerKey)||await env.FG_POSTS.get(newKey))continue;
    if(oldPageURLs.has(productURL)){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"POSTED_EXISTING",at:new Date().toISOString()}));
      continue;
    }
    // Never reserve an hourly post or invent a summary for a product without
    // verified product-specific Vietnamese information.
    let skipReason="missing-verified-vietnamese-description";
    const prepared=await prepareFacebookOffer(offer,env,{onSkip:reason=>{skipReason=reason;}});
    if(!prepared){
      await postLog(env,skipReason==="missing-verified-vietnamese-description"?"description-pending":"moderation-skipped",
        {title:offer.title,source:offer.source,reason:skipReason});
      continue;
    }
    // Facebook status is uncertain on network failure. Do not retry blindly.
    await env.FG_POSTS.put(hour,"SENDING",{expirationTtl:90*86400});
    await env.FG_POSTS.put(newKey,JSON.stringify({status:"SENDING",at:new Date().toISOString(),title:offer.title}));
    const result=await publishOffer(prepared,env,{published:true,prepared:true});
    if(!result.posted){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"REVIEW",error:result.error||"Unknown",at:new Date().toISOString(),title:offer.title}));
      await postLog(env,"error",{title:offer.title,result});
      return {posted:false,reason:"needs-review",error:result.error||"Facebook rejected post"};
    }
    const record={status:"POSTED",title:offer.title,dealType:offer.dealType,
      category:offer.category,postId:result.postId||result.photoId||"",at:new Date().toISOString()};
    await env.FG_POSTS.put(newKey,JSON.stringify(record));
    await env.FG_POSTS.put(offerKey,JSON.stringify(record));
    await env.FG_POSTS.put(hour,JSON.stringify(record),{expirationTtl:90*86400});
    await postLog(env,"hourly",record);
    return {posted:true,...record};
  }
  await postLog(env,"queue-empty",{eligible:candidates.length});
  return {posted:false,reason:"queue-empty",eligible:candidates.length};
}
