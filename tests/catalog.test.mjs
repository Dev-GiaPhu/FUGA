import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import {normalizeOffer} from '../src/utils.js';
import { getCatalogPage, getCatalog, readSnapshot, refreshStore, writeSnapshot } from '../src/catalog.js';
import { publishNextFreeHourly, publishWeeklyAutomatic } from '../src/facebook.js';
import {siteHTML} from '../src/website/render.js';
import {state} from '../public/js/state.js';
import {filteredProducts} from '../public/js/products.js';

class FakeKV {
  constructor(){this.data=new Map()}
  async get(key,type){const v=this.data.get(key);return type==='json'&&v?JSON.parse(v):v??null}
  async put(key,v){this.data.set(key,String(v))}
  async list(){return {keys:[...this.data.keys()].map(name=>({name}))}}
}
const shops=['STEAM','EPIC','GOG','ITCH','UNITY','FAB'];
const productURL={
 STEAM:(n)=>`https://store.steampowered.com/app/${250000+n}/`,
 EPIC:(n)=>`https://store.epicgames.com/en-US/p/fg-demo-${n}`,
 GOG:(n)=>`https://www.gog.com/en/game/fg_demo_${n}`,
 ITCH:(n)=>`https://fg-demo.itch.io/game-${n}`,
 UNITY:(n)=>`https://assetstore.unity.com/packages/3d/fg-demo-${n}`,
 FAB:(n)=>`https://www.fab.com/listings/8a8981c4-bb94-4184-84b7-${String(n).padStart(12,'0')}`
};
const env=()=>({FG_CATALOG:new FakeKV(),FG_POSTS:new FakeKV(),
  PAGE_ACCESS_TOKEN:'TEST_TOKEN',ENABLE_PAGE_POSTS:'true',
  // Mô phỏng kiểm duyệt an toàn cho fixture cũ; không gọi dịch vụ AI thật.
  AI:{run:async(model,args)=>args.messages?.[0]?.content?.includes('Classify for a public')
    ? {response:'SAFE'} : model.includes('moondream') ? {answer:'SAFE'} : {response:''}}});
function offer(shop,n,mode){
  const base={id:`${shop}-${n}`,title:`FG Demo ${shop} ${n}`,source:shop,
    url:productURL[shop](n),asset:shop==='FAB'||shop==='UNITY',
    category:shop==='FAB'||shop==='UNITY'?'ASSET':'SALE',confidence:'HIGH',
    firstSeen:new Date(Date.now()-n*1000).toISOString(),
    checkedAt:new Date().toISOString()};
  if(mode==='SALE100')Object.assign(base,{oldPrice:'$20.00',price:'$0.00',discount:100});
  else if(mode==='SALE')Object.assign(base,{oldPrice:'$20.00',price:'$10.00',discount:50});
  else if(mode==='COUPON')Object.assign(base,{oldPrice:'',price:'Miễn phí với mã',coupon:'GIVEAWAY123'});
  else Object.assign(base,{category:shop==='UNITY'||shop==='FAB'?'ASSET':'FREE',price:'Miễn phí'});
  return normalizeOffer(base);
}
async function seed(e,items){
  for(const shop of shops){
    const stored=items.filter(item=>item?.source===shop);
    await e.FG_CATALOG.put('catalog:v16:'+shop,JSON.stringify({
      source:shop, offers:stored, feeds:{}, errors:[],state:'ok',schemaVersion:2,checkedAt:new Date().toISOString(),
      lastSuccessAt:new Date().toISOString()}));
  }
}

test('normalization distinguishes permanent free, sale100, sale1-99 and Unity coupon',()=>{
  assert.equal(offer('UNITY',10,'SALE100').dealType,'SALE100');
  assert.equal(offer('UNITY',11,'FREE').dealType,'FREE');
  assert.equal(offer('UNITY',12,'COUPON').dealType,'COUPON');
  assert.equal(offer('EPIC',13,'SALE').dealType,'SALE');
});

test('only 20 cards per page with search/filters applied to whole saved catalog; no external fetch',async()=>{
  const e=env();
  const all=Array.from({length:53},(_,i)=>offer(shops[i%shops.length],i+1,i%6===0?'SALE100':'SALE'));
  await seed(e,all);
  const old=globalThis.fetch;
  globalThis.fetch=async()=>{throw Error('a storefront call was triggered by page navigation')};
  try{
    const p1=await getCatalogPage(e,{page:1,pageSize:20});
    const p2=await getCatalogPage(e,{page:2,pageSize:20});
    const p3=await getCatalogPage(e,{page:3,pageSize:20});
    assert.equal(p1.total,53);assert.equal(p1.offers.length,20);
    assert.equal(p2.offers.length,20);assert.equal(p3.offers.length,13);
    assert.equal(p1.pages,3);assert.equal(p1.readyStores,6);
    const sale100=await getCatalogPage(e,{category:'SALE100',page:1});
    assert.equal(sale100.total,9);
    const assets=await getCatalogPage(e,{category:'SALE100',productType:'ASSET'});
    assert.ok(assets.offers.every(x=>x.asset));
    assert.ok(assets.offers.every(x=>x.dealType==='SALE100'));
    const fromGog=await getCatalogPage(e,{source:'GOG'});
    assert.ok(fromGog.offers.every(x=>x.source==='GOG'));
    assert.ok(p1.sourceCounts.ALL>=53);
    const result=await worker.fetch(new Request('https://free-games-messenger.robloxphu113.workers.dev/api/catalog-page?page=2'),e,{});
    assert.equal(result.status,200);assert.equal((await result.json()).offers.length,20);
  }finally{globalThis.fetch=old}
});

test('prepared catalog serves repeated page/filter queries without redundant KV reads',async()=>{
 const e=env();
 const items=Array.from({length:42},(_,i)=>offer(shops[i%shops.length],i+100,
  i%3===0?'FREE':'SALE'));
 await seed(e,items);
 const original=e.FG_CATALOG.get.bind(e.FG_CATALOG);
 let reads=0;
 e.FG_CATALOG.get=async(...args)=>{reads++;return original(...args)};
 const first=await getCatalogPage(e,{page:1});
 assert.equal(first.total,42);
 assert.equal(reads,6);
 const second=await getCatalogPage(e,{page:2});
 const onlyFree=await getCatalogPage(e,{category:'FREE'});
 assert.equal(reads,6,'Next page and filters should reuse prepared catalog');
 assert.equal(second.offers.length,20);
 assert.ok(onlyFree.offers.every(item=>item.dealType==='FREE'));
 // A source refresh must invalidate the prepared index immediately.
 await writeSnapshot(e,'STEAM',{source:'STEAM',offers:[],feeds:{},errors:[],
   checkedAt:new Date().toISOString(),lastSuccessAt:new Date().toISOString(),state:'ok'});
 const updated=await getCatalogPage(e,{page:1});
 assert.ok(reads>=12,'Updated catalog must reread all sources');
 assert.ok(updated.total<first.total);
});

test('refresh does not call any storefront during six-hour cache validity',async()=>{
  const e=env();await seed(e,[offer('STEAM',1,'SALE')]);
  const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('Unexpected live scan')};
  try {
    const data=await refreshStore(e,'STEAM',{force:false});
    assert.equal(data.skipped,'recent');assert.equal(data.offers.length,1);
  }finally{globalThis.fetch=old}
});

test('website has single filter group and pagination, footer version and static banners',()=>{
  const html=siteHTML();
  assert.match(html,/CẬP NHẬT NGUỒN/);
  assert.doesNotMatch(html,/id="deal-filters"/);
  assert.match(html,/id="pagination"/);
  assert.match(html,/V18\.\d{2,}/);
  assert.match(html,/banner\/1\.png/);
  assert.match(html,/class="brand-logo" src="\/logo\.png\?v=/);
  assert.match(html,/class="brand-mark">FG\.<\/span>/);
  assert.match(html,/<link rel="icon" type="image\/png" href="\/logo\.png\?v=/);
  assert.match(html,/data-category="SALE100"/);
  assert.doesNotMatch(html,/data-category="COUPON"/);
});

test('hourly Facebook prioritizes SALE100 and never posts twice in the same hour',async()=>{
  const e=env();await seed(e,[offer('STEAM',55,'SALE'),offer('UNITY',66,'SALE100')]);
  const posted=[];
  const oldFetch=globalThis.fetch, oldCaches=globalThis.caches;
  globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
  globalThis.fetch=async(url,opts={})=>{
    const value=String(url);
    if(value.includes('graph.facebook.com')&&value.includes('/published_posts'))
      return new Response(JSON.stringify({data:[]}),{headers:{'content-type':'application/json'}});
    if(value.includes('graph.facebook.com')&&opts.method==='POST'){
      const form=new URLSearchParams(opts.body);
      posted.push(form.get('message')||form.get('caption'));
      return new Response(JSON.stringify({id:'1432997069901301_999'}),{headers:{'content-type':'application/json'}});
    }
    return new Response('<html><head><meta property="og:description" content="Một bộ tài nguyên phát triển game cung cấp môi trường 3D, vật liệu đa dạng và các đối tượng trang trí cho cảnh trong trò chơi."></head><body>Asset</body></html>',{status:200,headers:{'content-type':'text/html'}});
  };
  try{
    const first=await publishNextFreeHourly(e,{});
    const second=await publishNextFreeHourly(e,{});
    assert.equal(first.posted,true);
    assert.equal(first.dealType,'SALE100');
    assert.equal(second.posted,false);
    assert.equal(posted.length,1);
  }finally{globalThis.fetch=oldFetch;globalThis.caches=oldCaches}
});

test('weekly Asset Sale digest is separate from hourly post slot and not repeated',async()=>{
  const e=env();await seed(e,[offer('UNITY',177,'SALE100'),offer('STEAM',188,'SALE')]);
  const oldFetch=globalThis.fetch, oldCaches=globalThis.caches;
  let graphCount=0;
  globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
  globalThis.fetch=async(url,opts={})=>{
    if(String(url).includes('graph.facebook.com') && opts.method==='POST') {
      graphCount++;
      return new Response(JSON.stringify({id:'1432997069901301_'+graphCount}),{headers:{'content-type':'application/json'}});
    }
    if(String(url).includes('graph.facebook.com'))return new Response(JSON.stringify({data:[]}),{headers:{'content-type':'application/json'}});
    return new Response('<html><head><meta property="og:description" content="Bộ mẫu mô hình và vật liệu đồ họa hỗ trợ xây dựng cảnh quan, thiết kế cấp độ và trang trí không gian ba chiều trong dự án game."></head><body>Product</body></html>',{headers:{'content-type':'text/html'}});
  };
  try {
    const one=await publishWeeklyAutomatic(e,'asset');
    const twice=await publishWeeklyAutomatic(e,'asset');
    assert.equal(one.posted,true);
    assert.equal(twice.posted,false);
    assert.equal(graphCount,1);
  } finally {globalThis.fetch=oldFetch;globalThis.caches=oldCaches}
});


test("Coupon promotions appear in unified 100% category without an invented original price",async()=>{
 const e=env();
 const coupon=offer("UNITY",400,"COUPON");
 assert.equal(coupon.dealType,"COUPON");
 assert.equal(coupon.oldPrice,"");
 assert.ok(coupon.coupon);
 const verified=offer("EPIC",401,"SALE100");
 const free=offer("STEAM",402,"FREE");
 await seed(e,[coupon,verified,free]);
 const unified=await getCatalogPage(e,{category:"SALE100",page:1});
 assert.equal(unified.total,2);
 assert.deepEqual(new Set(unified.offers.map(x=>x.dealType)),new Set(["COUPON","SALE100"]));
 assert.ok(unified.offers.some(x=>x.coupon==="GIVEAWAY123" && !x.oldPrice));
 const unity=await getCatalogPage(e,{category:"SALE100",source:"UNITY",productType:"ASSET"});
 assert.equal(unity.total,1);
 assert.equal(unity.offers[0].coupon,"GIVEAWAY123");
 const oldLink=await getCatalogPage(e,{category:"COUPON"});
 assert.equal(oldLink.total,2);
 const raw=await getCatalog(e,{category:"SALE100"});
 assert.ok(raw.offers.some(x=>x.coupon==="GIVEAWAY123"));
 const permanent=await getCatalogPage(e,{category:"FREE"});
 assert.equal(permanent.total,1);
 assert.ok(permanent.offers.every(x=>x.dealType==="FREE"));
 Object.assign(state,{items:unity.offers,category:"SALE100",source:"UNITY",productType:"ASSET",
   deal:"ALL",highOnly:false,endingOnly:false,query:""});
 assert.equal(filteredProducts().length,1);
});
