
import test from "node:test";
import assert from "node:assert/strict";
import {normalizeOffer, priceNumber, validDiscountPair} from "../src/utils.js";
import {enrichIncompletePromotions,getCatalogPage} from "../src/catalog.js";
import {unityListingEntries,scanUnitySales,scanUnityFree} from "../src/sources/unity.js";
import {lookupRequestOffer} from "../src/images/details.js";
import {state} from "../public/js/state.js";
import {filteredProducts} from "../public/js/products.js";
import {offerDeal} from "../public/js/helpers.js";

const urls={
 STEAM:"https://store.steampowered.com/app/12345/",
 EPIC:"https://store.epicgames.com/en-US/p/sample-game",
 GOG:"https://www.gog.com/en/game/sample_game",
 ITCH:"https://studio.itch.io/asset-pack",
 UNITY:"https://assetstore.unity.com/packages/package/12345",
 FAB:"https://www.fab.com/listings/00000000-0000-4000-8000-000000000001"
};
function make(source,kind,mode,n=1){
 const asset=kind==="ASSET";
 const base={source,category:asset?"ASSET":"FREE",asset,
   id:source+"-"+mode+"-"+n,title:"Fixture "+source+" "+n,url:urls[source],
   checkedAt:new Date().toISOString(),confidence:"HIGH"};
 if(mode==="SALE")Object.assign(base,{dealType:"SALE",oldPrice:"$20.00",price:"$10.00",discount:50});
 else if(mode==="SALE100")Object.assign(base,{dealType:"SALE100",oldPrice:"$20.00",price:"Miễn phí",discount:100});
 else if(mode==="UNVERIFIED100")Object.assign(base,{dealType:"SALE100",oldPrice:"",price:"Miễn phí",discount:100});
 else if(mode==="COUPON100")Object.assign(base,{dealType:"COUPON",oldPrice:"$20.00",price:"Miễn phí với mã",priceAfterCoupon:0,coupon:"SAMPLECODE",discount:100});
 else Object.assign(base,{dealType:"FREE",price:"Miễn phí",freePermanent:true,discount:0});
 return base;
}
class FakeKV{
 constructor(){this.data=new Map()}
 async get(key,type){const val=this.data.get(key);return type==="json"&&val?JSON.parse(val):val??null}
 async put(key,val){this.data.set(key,String(val))}
}
async function seed(env,items){
 for(const source of Object.keys(urls)){
  await env.FG_CATALOG.put("catalog:v16:"+source,JSON.stringify({
   source,feeds:{},offers:items.filter(x=>x&&x.source===source),
   checkedAt:new Date().toISOString(),lastSuccessAt:new Date().toISOString(),
   state:"ok",schemaVersion:2,errors:[]
  }));
 }
}

test("Sale 100% without original price cannot fall into FREE",()=>{
 const incomplete=make("EPIC","GAME","UNVERIFIED100");
 assert.equal(normalizeOffer(incomplete),null);
 assert.equal(offerDeal({...incomplete}),"UNKNOWN");
 const verified=normalizeOffer(make("EPIC","GAME","SALE100"));
 assert.equal(verified.dealType,"SALE100");
 assert.equal(verified.oldPrice,"$20.00");
 assert.equal(offerDeal(verified),"SALE100");
 const permanent=normalizeOffer(make("GOG","GAME","FREE"));
 assert.equal(permanent.dealType,"FREE");
 assert.equal(offerDeal(permanent),"FREE");
});

test("Coupon with verified original price is not lost",()=>{
 const conditional=normalizeOffer(make("UNITY","ASSET","COUPON100"));
 assert.equal(conditional.dealType,"SALE100");
 assert.equal(conditional.oldPrice,"$20.00");
 assert.equal(conditional.price,"Miễn phí với mã");
 assert.equal(conditional.priceAfterCoupon,0);
 assert.equal(offerDeal(conditional),"SALE100");
});

test("Currency and percent validation prevents mismatched price pairs",()=>{
 assert.equal(priceNumber("170.000₫"),170000);
 assert.equal(priceNumber("136.000₫"),136000);
 assert.ok(validDiscountPair("136.000₫","170.000₫",20));
 assert.equal(validDiscountPair("$10.00","20.00€",50),false);
 assert.equal(normalizeOffer({...make("FAB","ASSET","SALE"),discount:0}).dealType,"SALE");
});

test("Previously verified original price repairs an incomplete 100% offer",async()=>{
 const pending=make("GOG","GAME","UNVERIFIED100");
 const previous=make("GOG","GAME","SALE100");
 const data=await enrichIncompletePromotions([pending],[previous]);
 assert.equal(data.items[0].oldPrice,"$20.00");
 assert.equal(data.items[0].dealType,"SALE100");
 assert.equal(data.unverified,0);
});

test("Backend and frontend agree on Sale, source and product type filters",async()=>{
 const env={FG_CATALOG:new FakeKV()};
 const data=[
   make("STEAM","GAME","SALE",1),
   make("GOG","GAME","SALE",2),
   make("ITCH","ASSET","SALE",3),
   make("UNITY","ASSET","SALE",4),
   make("FAB","ASSET","SALE",5),
   make("EPIC","GAME","SALE100",6),
   make("EPIC","GAME","FREE",7)
 ].map(x=>normalizeOffer(x));
 await seed(env,data);
 const allSale=await getCatalogPage(env,{category:"SALE"});
 assert.equal(allSale.total,5);
 assert.equal(allSale.sourceCounts.GOG,1);
 assert.equal(allSale.sourceCounts.UNITY,1);
 assert.equal(allSale.sourceCounts.EPIC,0);
 const unitySale=await getCatalogPage(env,{category:"SALE",source:"UNITY",productType:"ASSET"});
 assert.equal(unitySale.total,1);
 assert.deepEqual(unitySale.offers.map(x=>x.source),["UNITY"]);
 Object.assign(state,{items:unitySale.offers,category:"SALE",source:"UNITY",
   productType:"ASSET",deal:"ALL",highOnly:false,endingOnly:false,query:"",sort:"latest"});
 assert.equal(filteredProducts().length,1);
 const gogSale=await getCatalogPage(env,{category:"SALE",source:"GOG",productType:"GAME"});
 Object.assign(state,{items:gogSale.offers,source:"GOG",productType:"GAME"});
 assert.equal(filteredProducts().length,1);
 const free=await getCatalogPage(env,{category:"FREE"});
 assert.equal(free.total,1);
 assert.ok(free.offers.every(o=>o.dealType==="FREE"));
 const sale100=await getCatalogPage(env,{category:"SALE100"});
 assert.equal(sale100.total,1);
 assert.ok(sale100.offers.every(o=>o.oldPrice&&o.discount===100));
});

function card(id,title,current,old,percent){
 return '<div data-test="product-card">'+
 '<a href="/packages/package/'+id+'" data-test="product-card-name"><span>'+title+'</span></a>'+
 '<div data-test="search-results-price"><span data-test="product-card-current-price">'+current+'</span>'+
 (old?'<span data-test="product-card-original-price">'+old+'</span>':"")+
 (percent?'<span data-test="product-card-discount">-<!-- -->'+percent+'<!-- -->%</span>':"")+
 '</div></div>';
}
function page(html){
 return new Response("<html><body>"+html+"</body></html>",{status:200,
   headers:{"Content-Type":"text/html; charset=utf-8"}});
}
test("Unity uses product card data, not navigation or adjacent product price",()=>{
 const html='<a href="/packages/tools/navigation-item-999999">Navigation link</a>'+
   card("123451","Sale A","$10.00","$20.00",50)+
   card("123452","Sale B","$15.00","$20.00",25)+
   card("123453","Not Sale","$5.00","",0);
 const entries=unityListingEntries(html);
 assert.equal(entries.length,3);
 assert.equal(entries.filter(x=>x.price).length,2);
 assert.equal(entries[0].price.oldPrice,"$20.00");
 assert.equal(entries[1].price.discount,25);
 assert.equal(entries[2].price,null);
});

test("Unity Sale and Free listings return distinct verified categories",async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(input)=>{
  const url=new URL(input);
  const number=url.searchParams.get("page")==="2"?2:1;
  const free=url.searchParams.has("nf-ec_price_filter");
  return free ? page(card("98765"+number,"Free Asset "+number,"Free","",0)):
    page(card("12345"+number,"Sale Asset "+number,"$15.00","$30.00",50));
 };
 try{
  const sales=await scanUnitySales();
  assert.equal(sales.length,2);
  assert.ok(sales.every(x=>x.category==="ASSET"&&x.dealType==="SALE"&&x.oldPrice==="$30.00"));
  const free=await scanUnityFree();
  assert.equal(free.length,2);
  assert.ok(free.every(x=>x.dealType==="FREE"&&!x.oldPrice));
 }finally{globalThis.fetch=original}
});

test("Cover and details accept a valid store URL without a price",()=>{
 const req=new Request("https://fgua.test/api/details?source=UNITY&url="+
  encodeURIComponent("https://assetstore.unity.com/packages/package/123456")+
  "&title="+encodeURIComponent("Sample Asset"));
 const data=lookupRequestOffer(req);
 assert.equal(data.source,"UNITY");
 assert.equal(data.title,"Sample Asset");
 assert.equal(data.price,"");
 const invalid=new Request("https://fgua.test/api/details?source=UNITY&url="+
  encodeURIComponent("https://example.invalid/product")+"&title=Sample");
 assert.equal(lookupRequestOffer(invalid),null);
});

test("UI merges coupon and verified 100% offers into a single logical product",()=>{
 const original={...state};
 try{
  const coupon=normalizeOffer({...make("UNITY","ASSET","COUPON100",500),title:"Shared Asset",id:"coupon-test"});
  const hundred=normalizeOffer({...make("FAB","ASSET","SALE100",501),title:"Shared Asset",id:"full-test"});
  Object.assign(state,{items:[coupon,hundred],category:"SALE100",source:"ALL",
    productType:"ALL",deal:"ALL",highOnly:false,endingOnly:false,query:""});
  const products=filteredProducts();
  assert.equal(products.length,1);
  assert.equal(products[0].stores.length,2);
  assert.ok(products[0].stores.some(x=>x.coupon==="SAMPLECODE"));
 }finally{Object.assign(state,original)}
});
