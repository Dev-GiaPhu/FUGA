/** One-time read-only Fab listing verification and authorized KV warmup.
 * Runs in GitHub Actions after deploy using existing Cloudflare credentials.
 * No storefront auth, purchase, age-gate bypass, or browser secrets.
 */
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {scanFabCatalogFree,scanFabVerifiedSales,scanFabAssets} from "../src/sources/fab.js";
import {CATALOG_PREFIX,catalogSchemaFor} from "../src/catalog.js";
import {uniqueOffers,timestamp} from "../src/utils.js";

const wrangler=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
const namespace=wrangler.kv_namespaces.find(item=>item.binding==="FG_CATALOG")?.id;
const key=CATALOG_PREFIX+"FAB";
const HOUR=3600000;

function recentFab(items,now,age){
 const time=Date.parse(now);
 return (items||[]).filter(item=>{
  if(!item||item.source!=="FAB")return false;
  const checked=timestamp(item.verifiedAt)||timestamp(item.checkedAt);
  return checked>0&&time-checked>=0&&time-checked<age &&
    (!item.endsAt||timestamp(item.endsAt)>time);
 });
}
export function buildFabSnapshot(old,free,weekly,sale,now=new Date().toISOString()){
 const oldFeeds=old?.feeds||{};
 const validatedFree=uniqueOffers([
  ...free.offers,...recentFab(oldFeeds["asset-permanent-free"]?.offers,now,72*HOUR)
 ]);
 const validatedSale=uniqueOffers([
  ...sale.offers,...recentFab(oldFeeds["asset-sale"]?.offers,now,36*HOUR)
 ]);
 const limited=uniqueOffers([
  ...(weekly||[]),...recentFab(oldFeeds["asset-free"]?.offers,now,36*HOUR)
 ]);
 const feeds={
  ...oldFeeds,
  "asset-permanent-free":{
    offers:validatedFree,checkedAt:now,
    cursor:free.nextCursor??oldFeeds["asset-permanent-free"]?.cursor??""
  },
  "asset-sale":{
    offers:validatedSale,checkedAt:now,
    cursor:sale.nextCursor??oldFeeds["asset-sale"]?.cursor??""
  },
  "asset-free":{offers:limited,checkedAt:now}
 };
 const oldFresh=recentFab(old?.offers,now,72*HOUR).filter(item=>
   item.dealType!=="SALE"||
   recentFab([item],now,36*HOUR).length>0);
 const offers=uniqueOffers([...oldFresh,...validatedFree,...validatedSale,...limited]);
 return {
  ...old,
  source:"FAB",schemaVersion:catalogSchemaFor("FAB"),offers,feeds,
  errors:[],state:"ok",fabBootstrapVersion:1,
  updatedAt:now,checkedAt:now,lastSuccessAt:now,
  lastScheduledAt:old?.lastScheduledAt||"",
  manualRefreshAt:old?.manualRefreshAt||""
 };
}
async function cloudflareKV(url,headers,body){
 const response=await fetch(url,{
  ...(body?{method:"PUT",body:JSON.stringify(body),
    headers:{...headers,"Content-Type":"application/octet-stream"}}:{headers}),
  signal:AbortSignal.timeout(25000)
 });
 if(!response.ok)throw Error("Cloudflare catalog KV HTTP "+response.status);
 if(body){
  const result=await response.json().catch(()=>null);
  if(result?.success!==true)throw Error("Cloudflare catalog KV write was rejected");
  return null;
 }
 return response.json();
}
export async function main(){
 const account=process.env.CLOUDFLARE_ACCOUNT_ID;
 const token=process.env.CLOUDFLARE_API_TOKEN;
 if(!account||!token||!namespace)throw Error("Cloudflare KV credentials unavailable");
 const url="https://api.cloudflare.com/client/v4/accounts/"+
  encodeURIComponent(account)+"/storage/kv/namespaces/"+
  encodeURIComponent(namespace)+"/values/"+encodeURIComponent(key);
 const headers={Authorization:"Bearer "+token};
 const old=await cloudflareKV(url,headers);
 if(old?.fabBootstrapVersion===1 || (old?.offers?.length||0)>=75){
  console.log("FAB_KV_WARMUP_SKIPPED",old.offers?.length||0);
  return;
 }
 let cursor=old?.feeds?.["asset-permanent-free"]?.cursor||"";
 const freeOffers=[];const visited=new Set();
 for(let batch=0;batch<4;batch++){
  const data=await scanFabCatalogFree({cursor,pages:8});
  freeOffers.push(...data.offers);
  if(!data.nextCursor||visited.has(data.nextCursor)){cursor="";break}
  visited.add(data.nextCursor);
  cursor=data.nextCursor;
 }
 // Product-level Sale price confirmation remains mandatory. Github Actions
 // can check more product details than the 50-subrequest Cloudflare Free scan.
 const [saleResult,weeklyResult]=await Promise.allSettled([
  scanFabVerifiedSales({cursor:old?.feeds?.["asset-sale"]?.cursor||"",
    pages:8,maxDetails:24}),
  scanFabAssets("FREE",{pagesOverride:2,maxDetails:10})
 ]);
 const sale=saleResult.status==="fulfilled"?saleResult.value:{offers:[]};
 const weekly=weeklyResult.status==="fulfilled"?weeklyResult.value:[];
 const record=buildFabSnapshot(old,
  {offers:uniqueOffers(freeOffers),nextCursor:cursor},weekly,sale);
 if(record.offers.length<=(old?.offers?.length||0)){
  console.log("FAB_KV_WARMUP_NO_GAIN",JSON.stringify({
   previous:old?.offers?.length||0,
   verifiedFree:freeOffers.length,
   verifiedSale:sale.offers?.length||0
  }));
  return;
 }
 const serialized=JSON.stringify(record);
 if(serialized.length>8_000_000)throw Error("Fab snapshot too large");
 await cloudflareKV(url,headers,record);
 console.log("FAB_KV_WARMUP_OK",JSON.stringify({
  before:old?.offers?.length||0,after:record.offers.length,
  free:record.offers.filter(x=>x.dealType==="FREE").length,
  sale:record.offers.filter(x=>x.dealType==="SALE").length,
  nextFreeCursor:Boolean(cursor),nextSaleCursor:Boolean(sale.nextCursor)
 }));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)
 await main();
