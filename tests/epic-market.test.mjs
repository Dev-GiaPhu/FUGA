import test from "node:test";
import assert from "node:assert/strict";
import {parseEgdataEpicSale,scanEpicMarketSales,egdataCanonicalSlug} from "../src/sources/epic-market.js";

function fixture(id,now,overrides={}){
 return {
  id,offerType:"BASE_GAME",title:"Example Epic "+id,
  offerMappings:[{pageSlug:"example-epic-"+id,pageType:"productHome"}],
  description:"An original game with exploration and strategy.",
  keyImages:[],
  price:{
   country:"VN",updatedAt:new Date(now-3600000).toISOString(),
   price:{currencyCode:"VND",originalPrice:209000,discountPrice:188100},
   appliedRules:[{
     promotionStatus:"ACTIVE",
     startDate:new Date(now-3600000).toISOString(),
     endDate:new Date(now+3600000).toISOString(),
     discountSetting:{discountPercentage:90}
   }]
  },
  ...overrides
 };
}
test("EGData Epic Sale requires active regional price and canonical store link",()=>{
 const now=Date.now();
 const records=[
  fixture("active",now),
  fixture("expired",now,{price:{...fixture("expired",now).price,
    appliedRules:[{promotionStatus:"ACTIVE",startDate:new Date(now-7200000).toISOString(),
      endDate:new Date(now-1000).toISOString()}]}}),
  fixture("stale",now,{price:{...fixture("stale",now).price,
    updatedAt:new Date(now-5*86400000).toISOString()}}),
  fixture("future",now,{effectiveDate:new Date(now+7200000).toISOString()}),
  fixture("wrong-region",now,{price:{...fixture("wrong-region",now).price,country:"US"}}),
  fixture("no-mapping",now,{offerMappings:[]}),
  fixture("extra",now,{offerType:"DLC"}),
  fixture("free",now,{price:{...fixture("free",now).price,
    price:{currencyCode:"VND",originalPrice:209000,discountPrice:0}}}),
  fixture("mismatch",now,{price:{...fixture("mismatch",now).price,
    price:{currencyCode:"USD",originalPrice:2000,discountPrice:1999}}}),
  fixture("no-price",now,{price:{country:"VN",updatedAt:new Date(now).toISOString()}})
 ];
 const offers=parseEgdataEpicSale(records,now);
 assert.deepEqual(offers.map(x=>x.title),["Example Epic active"]);
 assert.equal(offers[0].oldPrice.includes("₫"),true);
 assert.equal(offers[0].discount,10);
 assert.equal(offers[0].confidence,"REVIEW"); // independent provider
 assert.equal(offers[0].url,"https://store.epicgames.com/en-US/p/example-epic-active");
 assert.equal(new Date(offers[0].endsAt).getTime(),now+3600000);
 assert.equal(egdataCanonicalSlug({offerMappings:[]}),"");
});
test("EGData searches Vietnam Sale pages with published pagination and no credentials",async()=>{
 const oldFetch=globalThis.fetch;const calls=[];
 const now=Date.now();
 globalThis.fetch=async url=>{
  const parsed=new URL(url);
  calls.push(parsed);
  assert.equal(parsed.hostname,"api.egdata.app");
  assert.equal(parsed.searchParams.get("country"),"VN");
  assert.equal(parsed.searchParams.get("onSale"),"true");
  assert.equal(parsed.searchParams.get("offerType"),"BASE_GAME");
  const page=Number(parsed.searchParams.get("page"));
  const offers=page===1
    ? Array.from({length:100},(_,i)=>fixture("item-"+i,now))
    :[fixture("last",now)];
  return new Response(JSON.stringify({total:101,offers,page,limit:100}),
    {status:200,headers:{"Content-Type":"application/json"}});
 };
 try{
  const offers=await scanEpicMarketSales();
  assert.equal(offers.length,101);
  assert.equal(calls.length,2);
  assert.equal(calls[1].searchParams.get("page"),"2");
  assert.ok(offers.every(x=>x.dealType==="SALE"&&x.discount===10));
 }finally{globalThis.fetch=oldFetch}
});
test("EGData failure does not fabricate Epic products",async()=>{
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async()=>new Response(JSON.stringify({error:"Service unavailable"}),
   {status:503});
 try{await assert.rejects(()=>scanEpicMarketSales(),/HTTP 503/)}
 finally{globalThis.fetch=oldFetch}
});
