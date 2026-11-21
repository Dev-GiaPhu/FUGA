import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import {CONFIG} from "../src/config.js";
import {scanEpicSales} from "../src/sources/epic.js";
import {scanSteamFeaturedDeals} from "../src/sources/steam.js";

class KV {
  constructor(){this.items=new Map()}
  async get(k,t){const value=this.items.get(k);return t==="json"&&value?JSON.parse(value):value??null}
  async put(k,v){this.items.set(k,String(v))}
}

test("public website and APIs do not disclose detailed crawlers or Worker secret flags",async()=>{
  const kv=new KV();
  for(const shop of CONFIG.SOURCES){
    await kv.put("catalog:v16:"+shop,JSON.stringify({
      schemaVersion:2,source:shop,offers:[],feeds:{},state:"partial",
      checkedAt:new Date().toISOString(),lastSuccessAt:new Date().toISOString(),
      errors:[{source:shop,feed:"sale",message:"Epic Games HTTP 403 and PRIVATE_INTERNAL_TRACE"}]
    }));
  }
  const env={FG_CATALOG:kv,FG_POSTS:new KV(),BRIDGE_SECRET:"secret-unit-test"};
  const root=await worker.fetch(new Request("https://fgua.test/"),env,{});
  assert.equal(root.status,200);
  const html=await root.text();
  assert.doesNotMatch(html,/source-health|Tình trạng cập nhật từng nguồn|PRIVATE_INTERNAL_TRACE/);
  assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>[\s\S]+?<\/script>/i);
  const csp=root.headers.get("content-security-policy");
  assert.match(csp,/script-src 'self';/);
  assert.match(csp,/style-src [^;]*https:\/\/fonts\.googleapis\.com;/);
  assert.match(csp,/font-src [^;]*https:\/\/fonts\.gstatic\.com;/);
  assert.doesNotMatch(csp,/script-src [^;]*'unsafe-inline'/);
  assert.equal(root.headers.get("X-Frame-Options"),"DENY");
  const health=await worker.fetch(new Request("https://fgua.test/health"),env,{});
  assert.deepEqual(Object.keys(await health.json()).sort(),["ok","service","version"]);
  for(const path of ["/api/catalog-page","/api/offers?limit=2","/api/catalog-status"]){
    const response=await worker.fetch(new Request("https://fgua.test"+path),env,{});
    assert.equal(response.status,200,path);
    const raw=await response.text();
    assert.ok(!raw.includes("PRIVATE_INTERNAL_TRACE")&&!raw.includes("Epic Games HTTP 403"),path);
    assert.equal(response.headers.get("Cache-Control"),"no-store",path);
    assert.equal(response.headers.get("X-Frame-Options"),"DENY",path);
  }
  const noAuth=await worker.fetch(new Request("https://fgua.test/internal/catalog-status",{
    method:"POST",headers:{"Content-Type":"application/json"},body:"{}"
  }),env,{});
  assert.equal(noAuth.status,401);
  const yesAuth=await worker.fetch(new Request("https://fgua.test/internal/catalog-status",{
    method:"POST",headers:{"Authorization":"Bearer secret-unit-test","Content-Type":"application/json"},body:"{}"
  }),env,{});
  assert.equal(yesAuth.status,200);
  assert.match(await yesAuth.text(),/PRIVATE_INTERNAL_TRACE/);
});

test("Epic uses one public publisher promotion request and verifies discounted prices",async()=>{
  const original=globalThis.fetch;
  const calls=[];
  globalThis.fetch=async url=>{
    calls.push(String(url));
    return new Response(JSON.stringify({data:{Catalog:{searchStore:{elements:[
      {id:"epic1",title:"Forest Quest",productSlug:"forest-quest",
       keyImages:[],price:{totalPrice:{originalPrice:1999,discountPrice:999,currencyCode:"USD",currencyInfo:{decimals:2},
         fmtPrice:{originalPrice:"$19.99",discountPrice:"$9.99"}}}},
      {id:"epic2",title:"Always Free",productSlug:"always-free",
       keyImages:[],price:{totalPrice:{originalPrice:0,discountPrice:0,currencyCode:"USD"}}}
    ]}}}}),{status:200,headers:{"Content-Type":"application/json"}});
  };
  try{
    const items=await scanEpicSales();
    assert.equal(items.length,1);
    assert.equal(items[0].title,"Forest Quest");
    assert.equal(items[0].dealType,"SALE");
    assert.equal(items[0].oldPrice,"$19.99");
    assert.equal(items[0].price,"$9.99");
    assert.equal(calls.length,1);
    assert.ok(calls[0].includes("freeGamesPromotions"));
    assert.ok(!calls[0].includes("/graphql"));
  }finally{globalThis.fetch=original}
});

test("empty Steam featured merchandise buckets are not treated as HTTP failures",async()=>{
  const original=globalThis.fetch;
  globalThis.fetch=async()=>new Response(JSON.stringify({specials:{items:[]},top_sellers:{items:[]},
    new_releases:{items:[]}}),{status:200});
  try{assert.deepEqual(await scanSteamFeaturedDeals(),[])}
  finally{globalThis.fetch=original}
});

test("image proxy rejects oversized streaming responses even without Content-Length",async()=>{
  const previousFetch=globalThis.fetch,previousCaches=globalThis.caches;
  globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
  globalThis.fetch=async()=>new Response(new Uint8Array(6000001),
    {status:200,headers:{"Content-Type":"image/png"}});
  try{
    const src="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/42/header.jpg";
    const response=await worker.fetch(new Request(
      "https://fgua.test/api/image?source=STEAM&url="+encodeURIComponent(src)),{},{});
    assert.equal(response.status,413);
  }finally{
    globalThis.fetch=previousFetch;
    globalThis.caches=previousCaches;
  }
});
