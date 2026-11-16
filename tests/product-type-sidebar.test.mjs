import test from "node:test";
import assert from "node:assert/strict";
import { siteHTML } from "../src/website/render.js";
import worker from "../src/index.js";
import { normalizeOffer } from "../src/utils.js";
import { getCatalogPage } from "../src/catalog.js";
import { CATEGORIES, TYPES, state } from "../public/js/state.js";
import { filteredProducts } from "../public/js/products.js";

const tabs=["ALL","FREE","SALE100","SALE"];
const offers=[
  {id:"game-free",source:"STEAM",category:"FREE",dealType:"FREE",
   title:"Full Game Alpha",url:"https://store.steampowered.com/app/12345/",price:"Miễn phí"},
  {id:"game-sale",source:"GOG",category:"SALE",dealType:"SALE",
   title:"Full Game Beta",url:"https://www.gog.com/en/game/full_game_beta",
   price:"$10.00",oldPrice:"$20.00",discount:50},
  {id:"demo",source:"ITCH",category:"DEMO",dealType:"DEMO",
   title:"Demo Game Gamma",url:"https://studio.itch.io/demo-game-gamma",price:"Miễn phí"},
  {id:"asset-free",source:"UNITY",category:"ASSET",dealType:"FREE",
   title:"Asset Delta",url:"https://assetstore.unity.com/packages/package/123456",
   asset:true,price:"Miễn phí"},
  {id:"asset-sale",source:"FAB",category:"ASSET",dealType:"SALE",
   title:"Asset Epsilon",url:"https://www.fab.com/listings/00000000-0000-4000-8000-000000000001",
   asset:true,price:"$5.00",oldPrice:"$10.00",discount:50}
].map(normalizeOffer);

class KV {
 constructor(){this.data=new Map()}
 async get(key,type){const text=this.data.get(key);return type==="json"&&text?JSON.parse(text):text??null}
 async put(key,value){this.data.set(key,String(value))}
}
async function fixture(){
 const env={FG_CATALOG:new KV()};
 for(const source of ["STEAM","EPIC","GOG","ITCH","UNITY","FAB"]){
  await env.FG_CATALOG.put("catalog:v16:"+source,JSON.stringify({
   source,feeds:{},offers:offers.filter(x=>x?.source===source),schemaVersion:2,
   state:"ok",errors:[],lastSuccessAt:new Date().toISOString(),checkedAt:new Date().toISOString()
  }));
 }
 return env;
}

test("top offer navigation has exactly four tabs, while sidebar lists Game Demo Assets",()=>{
 assert.deepEqual(CATEGORIES,tabs);
 assert.deepEqual(TYPES.map(item=>item[0]),["ALL","GAME","DEMO","ASSET"]);
 const html=siteHTML();
 for(const selector of ['<div class="tabs" id="tabs">','<nav class="navigation">']){
  const start=html.indexOf(selector);
  assert.ok(start>=0);
  const end=html.indexOf("</div>",start);
  const block=selector.includes("tabs")?html.slice(start,end):html.slice(start,html.indexOf("</nav>",start));
  const categories=[...block.matchAll(/data-category="([A-Z0-9]+)"/g)].map(x=>x[1]);
  assert.deepEqual(categories,tabs);
 }
 assert.match(html,/id="kind-filters"/);
 assert.doesNotMatch(html,/data-category="DEMO"/);
 assert.doesNotMatch(html,/data-category="ASSET"/);
});

test("cached catalog filters full games, demo and assets independently",async()=>{
 const env=await fixture();
 const byType={GAME:2,DEMO:1,ASSET:2};
 for(const [kind,count] of Object.entries(byType)){
  const result=await getCatalogPage(env,{category:"ALL",productType:kind});
  assert.equal(result.total,count,kind);
  assert.equal(result.offers.length,count,kind);
 }
 const demo=await getCatalogPage(env,{category:"ALL",productType:"DEMO",source:"ITCH"});
 assert.equal(demo.total,1);
 assert.ok(demo.offers.every(x=>x.dealType==="DEMO"));
 const gameSale=await getCatalogPage(env,{category:"SALE",productType:"GAME"});
 assert.equal(gameSale.total,1);
 const assetSale=await getCatalogPage(env,{category:"SALE",productType:"ASSET"});
 assert.equal(assetSale.total,1);
 const assetFree=await getCatalogPage(env,{category:"FREE",productType:"ASSET"});
 assert.equal(assetFree.total,1);
});

test("public Worker catalog-page API accepts DEMO productType and rejects unknown kinds",async()=>{
 const env=await fixture();
 const req=path=>new Request("https://fgassets.test"+path);
 const good=await worker.fetch(req("/api/catalog-page?category=ALL&productType=DEMO&page=1"),env,{});
 assert.equal(good.status,200);
 const payload=await good.json();
 assert.equal(payload.total,1);
 assert.equal(payload.offers[0].dealType,"DEMO");
 const wrong=await worker.fetch(req("/api/catalog-page?productType=WRONG"),env,{});
 assert.equal(wrong.status,400);
});

test("frontend filters Demo separately from Game, and supports Asset Sale",()=>{
 const before={...state};
 try{
  Object.assign(state,{items:offers,category:"ALL",source:"ALL",productType:"DEMO",
   deal:"ALL",highOnly:false,endingOnly:false,query:""});
  assert.deepEqual(filteredProducts().map(x=>x.title),["Demo Game Gamma"]);
  state.productType="GAME";
  const games=filteredProducts().map(x=>x.title);
  assert.deepEqual(new Set(games),new Set(["Full Game Alpha","Full Game Beta"]));
  state.productType="ASSET";
  const assets=filteredProducts().map(x=>x.title);
  assert.deepEqual(new Set(assets),new Set(["Asset Delta","Asset Epsilon"]));
  state.category="SALE";
  assert.deepEqual(filteredProducts().map(x=>x.title),["Asset Epsilon"]);
 }finally{Object.assign(state,before)}
});
