/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "./config.js";
import { json, tidy, norm, sourceName, normalizedSource, timestamp, uniqueOffers } from "./utils.js";
import { scanSteam, scanSteamFeaturedDeals, scanSteamPermanentFree, scanSteamFree } from "./sources/steam.js";
import { scanGogSales, scanGogFree } from "./sources/gog.js";
import { scanEpicPublicCatalog } from "./sources/epic.js";
import { scanEpicMarketSales } from "./sources/epic-market.js";
import { scanItchCatalog, scanItchFreeGames, scanItchAssets } from "./sources/itch.js";
import { scanUnitySales, scanUnityFree, scanUnityPublisherGiveaway } from "./sources/unity.js";
import { scanFabAssets, scanFabPermanentFree, scanFabCatalogFree, scanFabVerifiedSales } from "./sources/fab.js";
import { gasOffers } from "./gas.js";
import { officialDetails } from "./images/details.js";
import { priceNumber, validDiscountPair, validStoreURL } from "./utils.js";

export const CATALOG_PREFIX="catalog:v16:";

export const STORE_FEED_TTL_MS=6*60*60*1000;
export const EPIC_FEED_TTL_MS=60*60*1000;
export const CATALOG_SCHEMA_VERSION=2; // other storefronts remain unchanged
export function catalogSchemaFor(store){return store==="EPIC"?5:CATALOG_SCHEMA_VERSION}

export function catalogKV(env){
  for(const binding of [env.FG_CATALOG,env.FG_POSTS]){
    if(binding && typeof binding.get==="function" && typeof binding.put==="function") return binding;
  }
  return null;
}

export function snapshotKey(store){return CATALOG_PREFIX+store}

export const recentSnapshots=new Map();
// Prepared public catalog shared for a few seconds by pages and filter requests
// on the same Worker isolate. This avoids repeatedly normalizing thousands of
// already-stored offers on Cloudflare Free (and never calls storefronts).
const preparedPageCatalog=new WeakMap();

export function snapshotCacheRequest(store){
  const url=new URL("/api/_stored-catalog",CONFIG.SITE_URL);
  url.searchParams.set("store",store);
  return new Request(url.toString());
}

export async function readSnapshot(env,store){
  const kv=catalogKV(env);
  if(kv){
    try{
      const record=await kv.get(snapshotKey(store),"json");
      if(record && Array.isArray(record.offers)){
        recentSnapshots.set(store,record);
        return record;
      }
    }catch(error){console.error("Catalog KV read:",store,tidy(error.message))}
  }
  const local=recentSnapshots.get(store);
  if(local && Array.isArray(local.offers)) return local;
  try{
    const response=await caches.default.match(snapshotCacheRequest(store));
    if(response?.ok){
      const record=await response.json();
      if(record && Array.isArray(record.offers)){
        recentSnapshots.set(store,record);
        return record;
      }
    }
  }catch(error){console.warn("Catalog cache read:",store,tidy(error.message))}
  return null;
}

export async function writeSnapshot(env,store,value){
  recentSnapshots.set(store,value);
  const kv=catalogKV(env);
  if(kv){
    // Invalidate the isolate's prepared index as soon as any source changes.
    preparedPageCatalog.delete(kv);
    try{
      await kv.put(snapshotKey(store),JSON.stringify(value));
      return "KV";
    }catch(error){
      console.error("Catalog KV write:",store,tidy(error.message));
      // Keep the current scan on temporary cache if the KV is inaccessible.
    }
  }
  try{
    const response=new Response(JSON.stringify(value),{
      headers:{"Content-Type":"application/json; charset=utf-8",
        "Cache-Control":"public, max-age=21600"}
    });
    await caches.default.put(snapshotCacheRequest(store),response);
    return "TEMPORARY_CACHE";
  }catch(error){
    console.error("Catalog temporary cache:",store,tidy(error.message));
    return "MEMORY_ONLY";
  }
}

export function storeFeeds(store,env,previousSnapshot=null){
  const jobs=[];
  const add=(kind,load)=>jobs.push({kind,load});
  switch(store){
    case "STEAM":
      add("free-permanent",scanSteamPermanentFree);
      add("free-giveaway",scanSteamFree);
      add("sale",()=>scanSteam("SALE"));
      add("sale-featured",scanSteamFeaturedDeals);
      add("demo",()=>scanSteam("DEMO"));break;
    case "EPIC": {
      // Both product types are parsed from one official public JSON request.
      // Running duplicate requests increased the chance of temporary blocks.
      let shared;
      const load=()=>shared||(shared=scanEpicPublicCatalog());
      add("free",async()=>(await load()).free);
      add("sale",async()=>(await load()).sale);
      // A separate documented, read-only aggregator search covers paid Epic
      // discounts missing from Epic's small public weekly giveaway feed.
      add("sale-market",scanEpicMarketSales);
      break;
    }
    case "GOG":
      add("free",scanGogFree);add("sale",scanGogSales);break;
    case "ITCH":
      add("game-free",scanItchFreeGames);
      add("game-sale",()=>scanItchCatalog("SALE"));
      add("demo",()=>scanItchCatalog("DEMO"));
      add("asset-free",()=>scanItchAssets("FREE"));
      add("asset-sale",()=>scanItchAssets("SALE"));break;
    case "UNITY":
      add("asset-free",scanUnityFree);add("asset-sale",scanUnitySales);
      add("publisher-giveaway",scanUnityPublisherGiveaway);break;
    case "FAB":
      // Keep original limited-time giveaways and expand rotating Fab public
      // search. Persisted cursors let the fixed four daily scans cover more
      // catalog pages instead of revisiting the same first page every time.
      add("asset-free",()=>scanFabAssets("FREE",{maxDetails:7,pagesOverride:2}));
      add("asset-permanent-free",async()=>{
        try{return await scanFabCatalogFree({
          cursor:previousSnapshot?.feeds?.["asset-permanent-free"]?.cursor||"",
          pages:8
        })}
        catch(error){
          console.warn("Fab public free search unavailable; using verified HTML fallback");
          return scanFabPermanentFree({maxDetails:6});
        }
      });
      add("asset-sale",()=>scanFabVerifiedSales({
        cursor:previousSnapshot?.feeds?.["asset-sale"]?.cursor||"",
        pages:5,maxDetails:8
      }));break;
  }
  // The user's existing GAS API does not support source=FAB. Never call it that way.
  if(env.GAS_URL && store!=="FAB") add("nguồn tổng hợp", async()=>{
    const response=await gasOffers(env,store,800);
    // Preserve raw promotion evidence until the catalog can validate/repair original prices.
    return response.offers.filter(x=>normalizedSource(x.source)===store);
  });
  return jobs;
}

/**
 * A source may state "100% off" but omit its original price.
 * Reuse a still-valid prior verified price or read the official product detail
 * during the scheduled six-hour scan (never on page navigation).
 */
export async function enrichIncompletePromotions(items, previousOffers = [], maxDetails=12) {
  const result=items.map(x=>x&&typeof x==="object"?{...x}:x);
  const previous=new Map(previousOffers.filter(x=>x && priceNumber(x.oldPrice)>0 &&
    (!x.endsAt || timestamp(x.endsAt)>Date.now()))
    .map(x=>[x.source+"|"+x.url.split("?")[0],x]));
  let repaired=0;
  const pending=[];
  for(const item of result){
    if(!item||item.coupon||!validStoreURL(item.url,item.source))continue;
    const free=/^(?:free|miễn phí|0(?:[.,]0+)?(?:\s*(?:₫|đ|vnd))?)$/i.test(String(item.price||"").trim());
    const explicit=item.dealType==="SALE100"||Number(item.discount)>=100;
    if(!free||!explicit||priceNumber(item.oldPrice)>0)continue;
    const historical=previous.get(item.source+"|"+item.url.split("?")[0]);
    if(historical&&validDiscountPair("Miễn phí",historical.oldPrice,100)){
      item.oldPrice=historical.oldPrice;
      item.discount=100;
      item.dealType="SALE100";
      repaired++;
    }else pending.push(item);
  }
  // Cap detail requests per feed so a failed storefront never causes a scan storm.
  let offset=0;
  async function worker(){
    while(offset<Math.min(maxDetails,pending.length)){
      const item=pending[offset++];
      try{
        const detail=await officialDetails(item);
        if(validDiscountPair("Miễn phí",detail.oldPrice,100)){
          item.oldPrice=detail.oldPrice;
          item.discount=100;
          item.dealType="SALE100";
          item.verifiedAt=new Date().toISOString();
          if(detail.image&&!item.image)item.image=detail.image;
          if(detail.endsAt&&!item.endsAt)item.endsAt=detail.endsAt;
          repaired++;
        }
      }catch(error){console.warn("Original price lookup:",item.source,tidy(error.message,100))}
    }
  }
  await Promise.all(Array.from({length:3},worker));
  return {items:result,repaired,unverified:pending.filter(x=>!(priceNumber(x.oldPrice)>0)).length};
}

export async function refreshStore(env,store,{force=false,scheduled=false,slot=null}={}){
  if(!CONFIG.SOURCES.includes(store))throw new Error("Nguồn không hợp lệ");
  const old=await readSnapshot(env,store);
  const age=old?.checkedAt?Date.now()-timestamp(old.checkedAt):Infinity;
  const freshness=store==="EPIC"?EPIC_FEED_TTL_MS:STORE_FEED_TTL_MS;
  if(!force&&old?.schemaVersion===catalogSchemaFor(store)&&age<freshness)
    return {...old,skipped:"recent"};
  const jobs=storeFeeds(store,env,old),results=await Promise.allSettled(jobs.map(j=>j.load()));
  // Optional Steam "featured" is not the canonical Sale feed. A valid Steam
  // search result must not be marked unhealthy because merchandising is empty.
  const steamSaleIndex=jobs.findIndex(job=>job.kind==="sale");
  const steamSaleResult=steamSaleIndex<0?null:results[steamSaleIndex];
  const steamSaleVerified=store==="STEAM" && steamSaleResult?.status==="fulfilled" &&
    uniqueOffers(steamSaleResult.value||[]).some(item=>
      item.dealType==="SALE"||item.dealType==="SALE100");
  const feeds={...old?.feeds};const errors=[];let changed=false;
  for(let i=0;i<jobs.length;i++){
    const job=jobs[i],result=results[i];
    if(result.status==="fulfilled"){
      const items=Array.isArray(result.value)?result.value:(result.value?.offers||[]);
      if(!Array.isArray(items)){
        errors.push({source:store,feed:job.kind,message:"Định dạng dữ liệu không phù hợp"});
        continue;
      }
      const previous=feeds[job.kind]?.offers||[];
      const enriched=await enrichIncompletePromotions(items,
        [...previous,...(old?.offers||[])],store==="ITCH"?3:store==="FAB"?1:12);
      let current=uniqueOffers(enriched.items);
      if(store==="FAB"&&["asset-permanent-free","asset-sale"].includes(job.kind)){
        // Each cursor scan covers a different subset of Fab's public catalog.
        // Only retain previously verified items for a bounded freshness window:
        // Sale: 36 h; currently free products: 72 h.
        const retention=job.kind==="asset-sale"?36*3600000:72*3600000;
        const retained=previous.filter(item=>{
          const checked=timestamp(item.verifiedAt)||timestamp(item.checkedAt);
          return checked>0 && Date.now()-checked<retention &&
            (!item.endsAt||timestamp(item.endsAt)>Date.now());
        });
        current=uniqueOffers([...current,...retained]);
      }
      const saleFeed=/sale|featured/i.test(job.kind);
      if(saleFeed && !(store==="EPIC" && (job.kind==="sale"||job.kind==="sale-market")) &&
        !(job.kind==="sale-featured" && steamSaleVerified) &&
        !current.some(x=>x.dealType==="SALE"||x.dealType==="SALE100")){
        errors.push({source:store,feed:job.kind,
          message:"Không xác minh được ưu đãi Sale tại nguồn; giữ dữ liệu cũ nếu còn hiệu lực"});
      }
      if(enriched.unverified>0){
        errors.push({source:store,feed:job.kind,
          message:enriched.unverified+" sản phẩm giảm 100% thiếu giá gốc xác minh; không đưa vào Miễn phí"});
      }
      // Epic's successful public promotion snapshot is authoritative for current
      // giveaway/limited Sale items: remove vanished deals immediately. A stale
      // 36-hour retention made Epic appear to have outdated or missing offers.
      if(store!=="EPIC" && !current.length && previous.length &&
        (Date.now()-timestamp(feeds[job.kind]?.checkedAt))<36*3600000){
        errors.push({source:store,feed:job.kind,message:"Lần cập nhật này chưa có kết quả; đang giữ dữ liệu cũ còn hiệu lực"});
        // Even if a particular Fab cursor window has no matching verified
        // item, advance to the next window without losing prior fresh offers.
        if(store==="FAB"&&!Array.isArray(result.value) &&
          Object.prototype.hasOwnProperty.call(result.value||{},"nextCursor")){
          feeds[job.kind]={...feeds[job.kind],
            cursor:String(result.value.nextCursor||"").slice(0,256)};
        }
      }else{
        const nextCursor=(!Array.isArray(result.value) && result.value &&
          Object.prototype.hasOwnProperty.call(result.value,"nextCursor"))
          ? String(result.value.nextCursor||"").slice(0,256)
          : (feeds[job.kind]?.cursor||"");
        feeds[job.kind]={offers:current,checkedAt:new Date().toISOString(),cursor:nextCursor};
        changed=true;
      }
    }else{
      if(job.kind==="sale-featured" && steamSaleVerified){
        // Keep the verified primary Sale scan; report optional provider outages
        // to server logs only, never classify the whole storefront as down.
        console.warn("Optional Steam featured feed unavailable");
      }else{
        errors.push({source:store,feed:job.kind,message:tidy(result.reason?.message||result.reason,155)});
      }
    }
  }
  // Old Sale data without a verified expiry must not remain published indefinitely.
  for(const [name,feed] of Object.entries(feeds)){
    if(!/sale|featured/i.test(name)||!feed?.offers?.length)continue;
    if(Date.now()-timestamp(feed.checkedAt)>36*3600000){
      feeds[name]={offers:[],checkedAt:feed.checkedAt,stale:true};
      errors.push({source:store,feed:name,message:"Đã ẩn ưu đãi Sale quá 36 giờ chưa xác minh lại"});
    }
  }
  const collected=Object.values(feeds).flatMap(feed=>feed?.offers||[]);
  const offers=uniqueOffers(collected).filter(x=>normalizedSource(x.source)===store);
  const record={schemaVersion:catalogSchemaFor(store),source:store,offers,feeds,errors,updatedAt:new Date().toISOString(),
    checkedAt:new Date().toISOString(),lastSuccessAt:changed?new Date().toISOString():old?.lastSuccessAt||"",
    // The scheduled slot and actual finish time are separate timestamps.
    lastScheduledAt:scheduled?new Date().toISOString():old?.lastScheduledAt||"",
    lastScheduledSlot:scheduled&&changed&&Number.isFinite(timestamp(slot))?
      new Date(timestamp(slot)).toISOString():(old?.lastScheduledSlot||""),
    manualRefreshAt:old?.manualRefreshAt||"",
    state:errors.length?(changed?"partial":"stale"):"ok"};
  if(!changed&&!old){record.state="unavailable"}
  const storage=await writeSnapshot(env,store,record);
  record.storage=storage;
  return record;
}

export async function catalogStatus(env){
  const snapshots=await Promise.all(CONFIG.SOURCES.map(store=>readSnapshot(env,store)));
  const sources=CONFIG.SOURCES.map((store,i)=>({
    source:store,ready:!!snapshots[i],count:snapshots[i]?.offers?.length||0,
    state:snapshots[i]?.state||"pending",updatedAt:snapshots[i]?.lastSuccessAt||"",
    lastScheduledSlot:snapshots[i]?.lastScheduledSlot||"",
    deals:Object.fromEntries(["FREE","SALE100","SALE","COUPON","DEMO"].map(deal=>[
      deal,uniqueOffers(snapshots[i]?.offers||[]).filter(item=>
        deal==="SALE100" ? ["SALE100","COUPON"].includes(item.dealType) :
        item.dealType===deal).length])),
    warnings:(snapshots[i]?.errors||[]).map(x=>({feed:x.feed,message:tidy(x.message,150)})),
    checkedAt:snapshots[i]?.checkedAt||"",
    schemaVersion:snapshots[i]?.schemaVersion||1,
    feedCounts:Object.fromEntries(Object.entries(snapshots[i]?.feeds||{}).map(([name,feed])=>[
      name,feed?.offers?.length||0]))
  }));
  return {ok:true,version:CONFIG.VERSION,sources,readyStores:sources.filter(x=>x.ready).length,
    storage:{catalog:catalogKV(env)?"KV":"TEMPORARY_CACHE",
      persistent:!!catalogKV(env),
      facebookHistory:env.FG_POSTS&&typeof env.FG_POSTS.put==="function"?"KV":"MISSING",
      requiredBindings:["FG_CATALOG","FG_POSTS"],
      help:"Workers & Pages > free-games-messenger > Settings > Bindings: kết nối KV FG_CATALOG và FG_POSTS."}};
}

export async function getCatalog(env,{category="ALL",source="ALL",limit=900,ctx}={}){
  category=String(category).toUpperCase();source=String(source).toUpperCase();
  if(category==="COUPON")category="SALE100";
  const selectedStores=source==="ALL"?CONFIG.SOURCES:[source];
  const snapshots=await Promise.all(selectedStores.map(store=>readSnapshot(env,store)));
  const entries=[];const errors=[];const status=[];const dates=[];
  for(let i=0;i<selectedStores.length;i++){
    const store=selectedStores[i],snapshot=snapshots[i];
    if(!snapshot){status.push({source:store,feed:"danh mục",ok:false,count:0,state:"pending"});continue;}
    entries.push(...snapshot.offers);
    errors.push(...(snapshot.errors||[]));
    dates.push(timestamp(snapshot.lastSuccessAt));
    status.push({source:store,feed:"danh mục",ok:snapshot.state==="ok",count:snapshot.offers.length,state:snapshot.state});
  }
  let offers=uniqueOffers(entries).filter(item=>
    (source==="ALL"||normalizedSource(item.source)===source) &&
    (category==="ALL" ||
      (category==="ASSET"&&item.category==="ASSET") ||
      (category==="FREE"&&item.dealType==="FREE") ||
      (category==="SALE100"&&["SALE100","COUPON"].includes(item.dealType)) ||
      (category==="SALE"&&item.dealType==="SALE") ||
      (category==="COUPON"&&item.dealType==="COUPON") ||
      (category==="DEMO"&&item.dealType==="DEMO")));
  if(source==="ALL"){
    const buckets=new Map(CONFIG.SOURCES.map(x=>[x,[]]));
    for(const item of offers)buckets.get(normalizedSource(item.source))?.push(item);
    const balanced=[];let more=true;
    while(more){more=false;for(const store of CONFIG.SOURCES){
      const item=buckets.get(store)?.shift();if(item){balanced.push(item);more=true}
    }}offers=balanced;
  }
  return {offers:offers.slice(0,Math.max(1,Math.min(1500,limit))),
    updatedAt:dates.filter(Boolean).length?new Date(Math.max(...dates.filter(Boolean))).toISOString():"",
    errors,status,cached:true,readyStores:snapshots.filter(Boolean).length,
    pendingSources:selectedStores.filter((_,i)=>!snapshots[i])};
}


/**
 * Read-only catalog endpoint. One page = at most 20 product cards, not 20 raw offers.
 * Filtering and sorting happen across all saved records before pagination.
 * No storefront HTTP requests are made here.
 */
export async function getCatalogPage(env, options = {}) {
  const pageSize = Math.max(1, Math.min(20, Number(options.pageSize) || 20));
  const page = Math.max(1, Math.min(100000, Number(options.page) || 1));
  const requestedCategory = String(options.category || 'ALL').toUpperCase();
  const category = requestedCategory === 'COUPON' ? 'SALE100' : requestedCategory;
  const source = String(options.source || 'ALL').toUpperCase();
  const productType = String(options.productType || 'ALL').toUpperCase();
  const search = norm(String(options.search || '').slice(0, 120));
  const sort = String(options.sort || 'latest');
  const highOnly = options.highOnly === true;
  const endingOnly = options.endingOnly === true;
  // A page click/filter switch should not deserialize and revalidate the
  // complete six-store KV catalog on every request. Cache the prepared data
  // only per KV binding and for 12 seconds; source writes invalidate it.
  const binding=catalogKV(env);
  const previous=binding?preparedPageCatalog.get(binding):null;
  const reuse=!!(previous && previous.expires>Date.now());
  const snapshots=reuse?previous.snapshots:
    await Promise.all(CONFIG.SOURCES.map(store=>readSnapshot(env,store)));
  const records=reuse?previous.records:
    uniqueOffers(snapshots.flatMap(snapshot=>snapshot?.offers||[]));
  const today = Date.now();
  function qualifies(item, ignoreSource = false) {
    if (!ignoreSource && source !== 'ALL' && normalizedSource(item.source) !== source) return false;
    const asset = item.asset === true || item.category === 'ASSET' ||
      item.source === 'UNITY' || item.source === 'FAB';
    const demo = item.category === 'DEMO' || item.dealType === 'DEMO';
    if (productType === 'ASSET' && !asset) return false;
    if (productType === 'GAME' && (asset || demo)) return false;
    if (productType === 'DEMO' && !demo) return false;
    const deal = item.dealType || '';
    if (category === 'ASSET' && !asset) return false;
    if (category === 'FREE' && deal !== 'FREE') return false;
    if (category === 'SALE100' && !['SALE100','COUPON'].includes(deal)) return false;
    if (category === 'SALE' && deal !== 'SALE') return false;
    if (category === 'COUPON' && deal !== 'COUPON') return false;
    if (category === 'DEMO' && deal !== 'DEMO') return false;
    if (highOnly && item.confidence !== 'HIGH') return false;
    if (endingOnly && (!timestamp(item.endsAt) || timestamp(item.endsAt) <= today ||
      timestamp(item.endsAt) - today > 48 * 3600000)) return false;
    if (search && !norm(item.title + ' ' + sourceName(item.source)).includes(search)) return false;
    return true;
  }
  function group(items) {
    const map = new Map();
    for (const item of items) {
      const key = (item.asset === true || item.category === 'ASSET' ? 'ASSET' : 'GAME') + '|' +
        (item.dealType === 'COUPON' ? 'SALE100' : item.dealType) + '|' + norm(item.title);
      let product = map.get(key);
      if (!product) {
        product = { ...item, stores: [] };
        map.set(key, product);
      }
      if (!product.stores.some(other => normalizedSource(other.source) === normalizedSource(item.source))) {
        product.stores.push(item);
      }
      if (!product.image && item.image) product.image = item.image;
    }
    return [...map.values()];
  }
  const faceted = group(records.filter(item => qualifies(item, true)));
  const sourceCounts = Object.fromEntries(
    [['ALL', faceted.length], ...CONFIG.SOURCES.map(shop => [shop,
      faceted.filter(product => product.stores.some(item => normalizedSource(item.source) === shop)).length])]
  );
  const matching = group(records.filter(item => qualifies(item)));
  const earliest = product => Math.min(...product.stores.map(item => timestamp(item.endsAt) || Infinity));
  const discount = product => Math.max(...product.stores.map(item => Number(item.discount) || 0));
  const newest = product => Math.max(...product.stores.map(item =>
    timestamp(item.firstSeen) || timestamp(item.checkedAt) || 0));
  const titleCompare=(a,b)=>a.title.localeCompare(b.title,'vi');
  if(sort==='discount')matching.sort((a,b)=>discount(b)-discount(a)||titleCompare(a,b));
  else if(sort==='discount-asc')matching.sort((a,b)=>discount(a)-discount(b)||titleCompare(a,b));
  else if(sort==='ending'||sort==='ending-last'){
    const farthestFirst=sort==='ending-last';
    matching.sort((a,b)=>{
      const dateA=earliest(a),dateB=earliest(b);
      if(!Number.isFinite(dateA)&&!Number.isFinite(dateB))return titleCompare(a,b);
      if(!Number.isFinite(dateA))return 1; // Unknown deadline is not "farthest".
      if(!Number.isFinite(dateB))return -1;
      return (farthestFirst?dateB-dateA:dateA-dateB)||titleCompare(a,b);
    });
  }
  else if(sort==='name')matching.sort(titleCompare);
  else if(sort==='name-desc')matching.sort((a,b)=>titleCompare(b,a));
  else if(sort==='oldest')matching.sort((a,b)=>newest(a)-newest(b)||titleCompare(a,b));
  else matching.sort((a,b)=>newest(b)-newest(a)||titleCompare(a,b));
  const total = matching.length;
  const pages = Math.ceil(total / pageSize);
  const current = Math.min(page, Math.max(1, pages));
  const selected = matching.slice((current-1) * pageSize, current * pageSize);
  const summary = reuse && previous.summary ? previous.summary : (()=>{
    const summaryGroups=group(records);
    return {
      free:summaryGroups.filter(p=>p.dealType==='FREE'&&p.category!=='ASSET').length,
      sale:summaryGroups.filter(p=>['SALE','SALE100','COUPON'].includes(p.dealType)).length,
      demo:summaryGroups.filter(p=>p.dealType==='DEMO').length,
      asset:summaryGroups.filter(p=>p.asset===true||p.category==='ASSET').length
    };
  })();
  if(binding&&!reuse){
    preparedPageCatalog.set(binding,{snapshots,records,summary,expires:Date.now()+12000});
  }
  const validUpdated = snapshots.map(s => timestamp(s?.lastSuccessAt)).filter(Boolean);
  // Changes on any source invalidate a scrolling sequence, even if the
  // visible total or most recent overall timestamp stays the same.
  const revisions=snapshots.map(s=>s?.checkedAt||s?.updatedAt||"").join("|");
  // Opaque, non-secret revision identifier: do not expose six internal scan
  // timestamps directly to the browser's Network panel.
  let revisionHash=2166136261;
  for(let i=0;i<revisions.length;i++)
    revisionHash=Math.imul(revisionHash^revisions.charCodeAt(i),16777619);
  const catalogRevision=(revisionHash>>>0).toString(36);
  return {
    ok: true, page: current, pageSize, total, pages, catalogRevision,
    offers: selected.flatMap(p => p.stores),
    sourceCounts, summary,
    cached: true,
    readyStores: snapshots.filter(Boolean).length,
    updatedAt: validUpdated.length ? new Date(Math.max(...validUpdated)).toISOString() : '',
    warnings: snapshots.flatMap((s,i) => (s?.errors || []).map(x => ({...x,source:x.source||CONFIG.SOURCES[i]}))),
    sourcesStatus: CONFIG.SOURCES.map((shop,i) => ({source:shop, state:snapshots[i]?.state||'pending',
      count:snapshots[i]?.offers?.length||0, checkedAt:snapshots[i]?.checkedAt||''}))
  };
}
