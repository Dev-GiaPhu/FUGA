/** Post-deploy one-off Epic catalog schema bootstrap.
 * Executes only in CI, using its existing Cloudflare token. Never exposes any
 * secret to the website or changes the regular Cron / Facebook schedules.
 */
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {scanEpicPublicCatalog} from "../src/sources/epic.js";
import {scanEpicMarketSales} from "../src/sources/epic-market.js";
import {CATALOG_PREFIX,catalogSchemaFor} from "../src/catalog.js";
import {uniqueOffers} from "../src/utils.js";

const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
const namespace=config.kv_namespaces.find(k=>k.binding==="FG_CATALOG")?.id;
const key=CATALOG_PREFIX+"EPIC";

export function buildEpicSnapshot(official,market,old=null,now=new Date().toISOString()){
  const feeds={
    free:{offers:uniqueOffers(official.free||[]),checkedAt:now},
    sale:{offers:uniqueOffers(official.sale||[]),checkedAt:now},
    "sale-market":{offers:uniqueOffers(market||[]),checkedAt:now}
  };
  const offers=uniqueOffers(Object.values(feeds).flatMap(feed=>feed.offers));
  return {
    schemaVersion:catalogSchemaFor("EPIC"),source:"EPIC",
    offers,feeds,errors:[],state:"ok",
    checkedAt:now,lastSuccessAt:now,updatedAt:now,
    manualRefreshAt:old?.manualRefreshAt||"",
    lastScheduledAt:old?.lastScheduledAt||""
  };
}

export async function main(){
  const account=process.env.CLOUDFLARE_ACCOUNT_ID;
  const token=process.env.CLOUDFLARE_API_TOKEN;
  if(!account||!token||!namespace)throw Error("KV bootstrap requires existing Cloudflare deploy credentials and namespace");
  const url="https://api.cloudflare.com/client/v4/accounts/"+
    encodeURIComponent(account)+"/storage/kv/namespaces/"+
    encodeURIComponent(namespace)+"/values/"+encodeURIComponent(key);
  const headers={Authorization:"Bearer "+token};
  const existing=await fetch(url,{headers,signal:AbortSignal.timeout(12000)});
  let old=null;
  if(existing.ok){
    old=await existing.json().catch(()=>null);
    if(old?.schemaVersion===catalogSchemaFor("EPIC") &&
      (old.feeds?.["sale-market"]?.offers?.length||0)>0){
      console.log("EPIC_KV_BOOTSTRAP_SKIPPED",old.offers?.length||0);
      return;
    }
  }else{
    console.warn("EPIC_KV_BOOTSTRAP_READ_UNAVAILABLE",existing.status);
    await existing.body?.cancel().catch(()=>{});
  }
  const [official,market]=await Promise.all([scanEpicPublicCatalog(),scanEpicMarketSales()]);
  if(!market.length)throw Error("Independent Epic paid Sale feed is empty; keeping existing KV snapshot");
  const record=buildEpicSnapshot(official,market,old);
  const result=await fetch(url,{
    method:"PUT",
    headers:{...headers,"Content-Type":"application/octet-stream"},
    body:JSON.stringify(record),
    signal:AbortSignal.timeout(20000)
  });
  const outcome=await result.json().catch(()=>null);
  if(!result.ok||outcome?.success!==true)
    throw Error("Cloudflare KV Epic bootstrap write failed: HTTP "+result.status);
  console.log("EPIC_KV_BOOTSTRAP_OK",JSON.stringify({
    total:record.offers.length,
    free:feedsCount(record,"free"),
    officialSale:feedsCount(record,"sale"),
    vietnamSale:feedsCount(record,"sale-market"),
    schemaVersion:record.schemaVersion
  }));
}
function feedsCount(record,key){return record.feeds[key]?.offers?.length||0}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  await main();
}
