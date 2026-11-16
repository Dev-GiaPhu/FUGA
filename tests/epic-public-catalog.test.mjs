import test from "node:test";
import assert from "node:assert/strict";
import {parseEpicPromotionCatalog,scanEpicFree,epicActivePromotions} from "../src/sources/epic.js";
import {storeFeeds,refreshStore,catalogSchemaFor,EPIC_FEED_TTL_MS} from "../src/catalog.js";

function storeGame(id,title,original,discounted,more={}){
  return {
    id,title,offerType:"BASE_GAME",productSlug:"fixture-"+id,
    description:"An independent game for verifying the Epic catalog scanner.",
    price:{totalPrice:{originalPrice:original,discountPrice:discounted,
      currencyCode:"USD",currencyInfo:{decimals:2},
      fmtPrice:{originalPrice:"$"+(original/100).toFixed(2),
        discountPrice:"$"+(discounted/100).toFixed(2)}}},
    ...more
  };
}
const dt=value=>new Date(value).toISOString();
function activePromotion(now,percentage=0){
  return {promotions:{promotionalOffers:[{promotionalOffers:[{
    startDate:dt(now-3600000),endDate:dt(now+3600000),
    discountSetting:{discountPercentage:percentage}
  }]}]}};
}
test("Epic promotion parser separates currently free, full-price zero, and verified paid Sale",()=>{
  const now=Date.now();
  const records=[
    storeGame("gift","Puzzle Story",1499,0,activePromotion(now,0)),
    storeGame("permanent","Always Free",0,0),
    storeGame("sale","Forest Puzzle",1999,999),
    storeGame("future","Upcoming Giveaway",1499,0,
      {promotions:{upcomingPromotionalOffers:[{promotionalOffers:[{
        startDate:dt(now+3600000),endDate:dt(now+7200000),
        discountSetting:{discountPercentage:0}
      }]}]}}),
    storeGame("not-free","Not a Giveaway",1499,0,activePromotion(now,50)),
    storeGame("dlc","Extra Pack",1499,0,
      {...activePromotion(now,0),offerType:"DLC"}),
    storeGame("bad-price","Invalid Price",0,300),
    storeGame("bad-link","Invalid Link",1499,0,
      {...activePromotion(now,0),productSlug:"https://wrong.example.invalid/foo",offerMappings:[]})
  ];
  const {free,sale}=parseEpicPromotionCatalog(records,now);
  assert.deepEqual(free.map(x=>x.title).sort(),["Always Free","Puzzle Story"]);
  assert.equal(free.find(x=>x.title==="Puzzle Story").dealType,"SALE100");
  assert.equal(free.find(x=>x.title==="Puzzle Story").discount,100);
  assert.equal(free.find(x=>x.title==="Puzzle Story").oldPrice,"$14.99");
  assert.ok(Date.parse(free.find(x=>x.title==="Puzzle Story").endsAt)>now);
  assert.equal(free.find(x=>x.title==="Always Free").dealType,"FREE");
  assert.deepEqual(sale.map(x=>x.title),["Forest Puzzle"]);
  assert.equal(sale[0].discount,50);
  assert.equal(sale[0].price,"$9.99");
  assert.ok(free.every(x=>x.url.startsWith("https://store.epicgames.com/en-US/p/")));
});
test("Epic free offer is not promoted before its date or without a zero-cost price",()=>{
  const now=Date.now();
  const item=storeGame("1","A Game",1499,0,activePromotion(now,0));
  assert.equal(epicActivePromotions(item,now).length,1);
  assert.equal(epicActivePromotions(item,now+2*3600000).length,0);
  assert.equal(parseEpicPromotionCatalog([item],now+2*3600000).free.length,0);
  const paid=storeGame("paid","Paid Game",1499,199,activePromotion(now,0));
  assert.equal(parseEpicPromotionCatalog([paid],now).free.length,0);
});
class KV{
  constructor(){this.items=new Map()}
  async get(key,type){const v=this.items.get(key);return type==="json"&&v?JSON.parse(v):v??null}
  async put(key,value){this.items.set(key,String(value))}
}
test("Epic store feeds and refresh call official promotions once for Free and Sale",async()=>{
  const old=globalThis.fetch;let count=0;
  const now=Date.now();
  globalThis.fetch=async input=>{
    count++;
    if(String(input).startsWith("https://api.egdata.app/"))
      return new Response(JSON.stringify({offers:[],total:0,page:1,limit:100}),
        {headers:{"Content-Type":"application/json"}});
    assert.ok(String(input).startsWith("https://store-site-backend-static.ak.epicgames.com/"));
    return new Response(JSON.stringify({data:{Catalog:{searchStore:{elements:[
      storeGame("gift","Puzzle Story",1499,0,activePromotion(now,0)),
      storeGame("sale","Forest Puzzle",1999,999)
    ]}}}}),{headers:{"Content-Type":"application/json"}});
  };
  try{
    const env={FG_CATALOG:new KV()};
    const feeds=storeFeeds("EPIC",env);
    assert.deepEqual(feeds.map(x=>x.kind),["free","sale","sale-market"]);
    const result=await Promise.all(feeds.map(x=>x.load()));
    assert.equal(result[0].length,1);
    assert.equal(result[1].length,1);
    assert.equal(result[2].length,0);
    assert.equal(count,2);
    const record=await refreshStore(env,"EPIC",{force:true});
    assert.equal(record.state,"ok");
    assert.equal(record.offers.length,2);
    assert.equal(record.schemaVersion,5);
    assert.equal(count,4); // two official feeds share one request; market search is separate
    assert.equal(catalogSchemaFor("STEAM"),2);
    assert.equal(catalogSchemaFor("EPIC"),5);
    assert.equal(EPIC_FEED_TTL_MS,3600000);
  }finally{globalThis.fetch=old}
});
test("Epic healthy giveaway with no paid Sale has no false sale-outage warning",async()=>{
  const old=globalThis.fetch;const now=Date.now();
  let count=0;
  globalThis.fetch=async input=>{
    count++;
    return new Response(JSON.stringify(String(input).startsWith("https://api.egdata.app/")
      ?{offers:[],total:0,page:1,limit:100}
      :{data:{Catalog:{searchStore:{elements:[
        storeGame("gift","Puzzle Story",1499,0,activePromotion(now,0))
      ]}}}}
    ),{headers:{"Content-Type":"application/json"}});
  };
  try{
    const env={FG_CATALOG:new KV()};
    const record=await refreshStore(env,"EPIC",{force:true});
    assert.equal(record.state,"ok");
    assert.equal(record.offers.length,1);
    assert.deepEqual(record.errors,[]);
    assert.equal(count,2);
    const again=await refreshStore(env,"EPIC",{force:false});
    assert.equal(again.skipped,"recent");
    assert.equal(count,2);
  }finally{globalThis.fetch=old}
});
