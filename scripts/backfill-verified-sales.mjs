/**
 * One-time, explicitly scoped promotion backfill.
 * - Runs only in a GitHub Actions job on ops/backfill-verified-sales-20261116.
 * - Never writes FG_POSTS or invokes Messenger/Facebook.
 * - Keeps all unaffected KV feed keys and previously verified offers.
 * - Requires positive, price-verified Sale results before any KV update.
 */
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scanUnitySales,scanUnityFree} from "../src/sources/unity.js";
import {scanItchCatalog,scanItchAssets} from "../src/sources/itch.js";
import {scanFabAssets} from "../src/sources/fab.js";
import {uniqueOffers,normalizedSource,validDiscountPair} from "../src/utils.js";

const config=JSON.parse(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"));
const ns=config.kv_namespaces.find(item=>item.binding==="FG_CATALOG")?.id;
const account=process.env.CLOUDFLARE_ACCOUNT_ID;
const token=process.env.CLOUDFLARE_API_TOKEN;
assert.ok(ns&&account&&token,"Missing account, token or FG_CATALOG KV binding");

function valueURL(key){
  return "https://api.cloudflare.com/client/v4/accounts/"+encodeURIComponent(account)+
    "/storage/kv/namespaces/"+encodeURIComponent(ns)+"/values/"+encodeURIComponent(key);
}
async function kvRead(key){
  const r=await fetch(valueURL(key),{
    headers:{"Authorization":"Bearer "+token,"Accept":"application/json"},
    signal:AbortSignal.timeout(12000)
  });
  if(r.status===404)return null;
  if(!r.ok)throw new Error("KV read "+key+" HTTP "+r.status+" "+(await r.text()).slice(0,160));
  return r.json();
}
async function kvWrite(key,record){
  const payload=JSON.stringify(record);
  const r=await fetch(valueURL(key),{
    method:"PUT",
    headers:{"Authorization":"Bearer "+token,"Content-Type":"application/json"},
    body:payload,
    signal:AbortSignal.timeout(25000)
  });
  const data=await r.json().catch(()=>null);
  if(!r.ok||data?.success!==true)
    throw new Error("KV write "+key+" HTTP "+r.status+" "+JSON.stringify(data?.errors||[]).slice(0,200));
  console.log("KV_UPDATED",key,"bytes",payload.length);
}
const jobs={
  ITCH:[
    ["game-sale",()=>scanItchCatalog("SALE"),"SALE"],
    ["asset-sale",()=>scanItchAssets("SALE"),"SALE"]
  ],
  UNITY:[
    ["asset-sale",scanUnitySales,"SALE"],
    ["asset-free",scanUnityFree,"FREE"]
  ],
  FAB:[["asset-sale",()=>scanFabAssets("SALE"),"SALE"]]
};

async function prepare(source){
  const key="catalog:v16:"+source;
  const record=await kvRead(key);
  assert.ok(record&&record.source===source&&Array.isArray(record.offers),
    "Existing KV snapshot missing: "+source);
  const nextFeeds={...record.feeds};
  const updated=new Set();
  for(const [name,scan,expected] of jobs[source]){
    try{
      const scanResult=await scan();
      const validated=uniqueOffers(scanResult).filter(item=>normalizedSource(item.source)===source &&
        item.dealType===expected && (expected!=="SALE"||
          (item.discount>0&&item.discount<100&&
           validDiscountPair(item.price,item.oldPrice,item.discount))));
      if(!validated.length)throw new Error("No verified "+expected+" items");
      nextFeeds[name]={offers:validated,checkedAt:new Date().toISOString()};
      updated.add(name);
      console.log("SOURCE_VERIFIED",source,name,validated.length,
        JSON.stringify(validated.slice(0,2).map(x=>({title:x.title,oldPrice:x.oldPrice,price:x.price,discount:x.discount}))));
    }catch(error){
      if(expected==="SALE")throw new Error(source+" "+name+": "+String(error.message||error));
      console.log("OPTIONAL_FEED_RETAINED",source,name,String(error.message||error).slice(0,120));
    }
  }
  const collected=Object.values(nextFeeds).flatMap(feed=>feed?.offers||[]);
  const offers=uniqueOffers(collected).filter(item=>normalizedSource(item.source)===source);
  const totalSale=offers.filter(x=>x.dealType==="SALE").length;
  assert.ok(totalSale>0,"No verified Sale products in merged "+source+" snapshot");
  const now=new Date().toISOString();
  const errors=(record.errors||[]).filter(error=>!updated.has(error.feed));
  const next={...record,schemaVersion:2,source,feeds:nextFeeds,offers,
    updatedAt:now,checkedAt:now,lastSuccessAt:now,errors,state:errors.length?"partial":"ok"};
  console.log("SNAPSHOT_PREPARED",source,"sale",totalSale,"total",offers.length,"updatedFeeds",[...updated].join(","));
  return {key,next};
}

// Do not partially replace any KV snapshot until ALL required Sale feeds are verified.
const prepared=[];
for(const source of ["ITCH","UNITY","FAB"])prepared.push(await prepare(source));
for(const {key,next} of prepared)await kvWrite(key,next);
console.log("BACKFILL_COMPLETE",
  JSON.stringify(prepared.map(x=>({source:x.next.source,total:x.next.offers.length,
    sale:x.next.offers.filter(y=>y.dealType==="SALE").length}))));
