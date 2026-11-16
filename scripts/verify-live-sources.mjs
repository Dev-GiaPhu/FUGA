import assert from "node:assert/strict";
const root="https://free-games-messenger.robloxphu113.workers.dev";
const important=["ITCH","UNITY","FAB"];
async function get(path){
 const r=await fetch(root+path,{signal:AbortSignal.timeout(14000),headers:{"Accept":"application/json","Cache-Control":"no-cache"}});
 if(!r.ok)throw new Error("Public API "+path+" HTTP "+r.status);
 return r.json();
}
const stat=await get("/api/catalog-status");
assert.equal(stat.ok,true);
for(const s of stat.sources||[]){
 console.log("SOURCE_STATUS",JSON.stringify({source:s.source,count:s.count,
  deals:s.deals,feedCounts:s.feedCounts,
  warnings:s.warnings,checkedAt:s.checkedAt,schemaVersion:s.schemaVersion}));
}
for(const source of important){
 const item=stat.sources.find(x=>x.source===source);
 assert.ok(item,"No catalog status for "+source);
 const page=await get("/api/catalog-page?category=SALE&source="+source+"&page=1");
 console.log("LIVE_SALE",source,JSON.stringify({total:page.total,offers:page.offers?.length,
  sourceCount:page.sourceCounts?.[source],ready:page.readyStores,
  sample:page.offers?.slice(0,2).map(o=>({title:o.title,oldPrice:o.oldPrice,price:o.price,discount:o.discount}))}));
 assert.equal(page.ok,true);
 assert.ok((page.total||0)>0,source+" Sale is still empty after KV update");
 assert.ok(page.offers.every(o=>o.source===source&&o.dealType==="SALE"),"Wrong source/deal on "+source);
}
const sale=await get("/api/catalog-page?category=SALE&page=1");
console.log("FULL_SALE_CATALOG",sale.total,JSON.stringify(sale.sourceCounts));
assert.ok(sale.total>=245,"Sale catalog unexpectedly small");
console.log("LIVE_VERIFICATION_COMPLETE");
