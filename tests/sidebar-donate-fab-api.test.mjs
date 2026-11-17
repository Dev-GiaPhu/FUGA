import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {siteHTML} from "../src/website/render.js";
import {fabPublicCandidate,scanFabPublicListings} from "../src/sources/fab-api.js";
import {scanFabCatalogFree,scanFabCatalogSales} from "../src/sources/fab.js";
import {refreshStore} from "../src/catalog.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const ID1="11111111-2222-4333-8444-555555555555", ID2="22222222-3333-4444-8555-666666666666", ID3="33333333-4444-4555-8666-777777777777";
function row(id,title,{isFree=false,isDiscounted=false,isMature=false}={}){
 return {uid:id,title,isFree,isDiscounted,isMature,startingPrice:{price:isFree?0:19.99},thumbnails:[]};
}
function responseJSON(obj){return new Response(JSON.stringify(obj),{headers:{"Content-Type":"application/json"}})}
function mockFabFetch(calls){
 return async input=>{
  const url=new URL(input);calls.push(url);
  if(url.pathname==="/i/listings/search"){
   const free=url.searchParams.has("is_free");
   const cursor=url.searchParams.get("cursor");
   const results=free?[
      row(ID1,"Free Environment",{isFree:true}),
      row(ID2,"Promoted Paid Game",{isFree:false,isDiscounted:true})
    ]:[row(ID3,"Discounted Environment",{isDiscounted:true}),row(ID2,"Not On Sale")];
   return responseJSON({results,cursors:{next:cursor?null:"Yj0x"}});
  }
  if(url.pathname.startsWith("/listings/")){
   return new Response("<html><h1>Discounted Environment</h1><p>-50% $10.00 $20.00</p></html>",{headers:{"Content-Type":"text/html"}});
  }
  return new Response('<html><h1>Fab Asset</h1><a href="/listings/'+ID3+'">Discounted Environment</a><p>-50% $10.00 $20.00</p></html>',
    {headers:{"Content-Type":"text/html"}});
 };
}
test("Fab public API only accepts real free and discounted fields, not promoted unrelated products",()=>{
 assert.equal(fabPublicCandidate(row(ID1,"Free Environment",{isFree:true}),"FREE")?.id,ID1);
 assert.equal(fabPublicCandidate(row(ID2,"Paid Product"),"FREE"),null);
 assert.equal(fabPublicCandidate(row(ID3,"Sale Product",{isDiscounted:true}),"SALE")?.id,ID3);
 assert.equal(fabPublicCandidate(row(ID3,"Mature Product",{isDiscounted:true,isMature:true}),"SALE"),null);
 assert.equal(fabPublicCandidate({uid:"not-uuid",title:"Fake",isFree:true},"FREE"),null);
});
test("Fab API follows actual cursors across searches and never trusts is_free query alone",async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=mockFabFetch(calls);
 try{
  const {listings,nextCursor}=await scanFabPublicListings("FREE",{pages:4});
  assert.equal(listings.length,1);
  assert.equal(listings[0].title,"Free Environment");
  assert.equal(nextCursor,"");
  assert.ok(calls.some(x=>x.searchParams.get("cursor")==="Yj0x"));
  assert.ok(calls.every(x=>x.searchParams.get("count")==="24"));
 }finally{globalThis.fetch=original}
});
test("Fab free catalog and Sale detail require independently validated metadata",async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=mockFabFetch(calls);
 try{
  const free=await scanFabCatalogFree({pages:2});
  assert.equal(free.offers.length,1);
  assert.equal(free.offers[0].dealType,"FREE");
  const sale=await scanFabCatalogSales({pages:2,maxDetails:2});
  assert.ok(sale.offers.some(x=>x.oldPrice==="$20.00"&&x.price==="$10.00"&&x.discount===50));
  assert.ok(sale.offers.every(x=>x.url.startsWith("https://www.fab.com/listings/")));
 }finally{globalThis.fetch=original}
});
test("public Donate Coffee button opens accessible dialog, configurable via GitHub JSON",async()=>{
 const html=siteHTML(),css=read("public/css/premium.css"),js=read("public/js/donate.js");
 const config=JSON.parse(read("public/donate/config.json"));
 assert.ok(html.includes('id="coffee-open"'));
 assert.ok(html.includes('id="coffee-dialog"'));
 assert.ok(html.includes('aria-haspopup="dialog"'));
 assert.match(html,/aria-labelledby="coffee-title"/);
 assert.ok(js.includes('fetch("/donate/config.json",{cache:"no-store"})'));
 assert.ok(js.includes('config?.enabled!==true'));
 assert.ok(js.includes('value.trim().slice(0,160)'));
 assert.ok(js.includes('image.addEventListener("error"'));
 assert.ok(!html.includes("accountNumber"));
 // This file is owner-controlled on GitHub: either enabled state is valid.
 // Do not require the owner to remove genuine public donation details.
 assert.equal(typeof config.enabled,"boolean");
 assert.ok(!("password" in config)&&!("otp" in config)&&!("pin" in config));
 assert.match(config.qrImage,new RegExp("^/donate/[a-z0-9_-]+[.](?:png|jpe?g|webp)$","i"));
 assert.match(css,/\.coffee-dialog::backdrop/);
 const paths=[];
 const response=await worker.fetch(new Request("https://freegames.fgassets.id.vn/donate/config.json"),{
  ASSETS:{fetch:async request=>{paths.push(new URL(request.url).pathname);return new Response(read("public/donate/config.json"),{headers:{"Content-Type":"application/json"}})}}
 },{});
 assert.equal(response.status,200);
 assert.match(response.headers.get("cache-control")||"",/no-cache/);
 assert.deepEqual(paths,["/donate/config.json"]);
 assert.equal((await response.json()).enabled,config.enabled);
});
test("all filters remain scrollable and accessible on desktop and narrower screens",()=>{
 const css=read("public/css/premium.css");
 assert.match(css,/\.catalog \.aside-inner\{[^}]*max-height:calc\(100dvh - 125px\)[^}]*overflow-y:auto/s);
 assert.match(css,/@media \(max-width:960px\)\{[\s\S]*?\.catalog \.aside-inner\{[^}]*overflow-y:auto/s);
 assert.match(css,/scrollbar-color:var\(--orange\)/);
});

test("Fab cursor continuation starts from the previous saved position",async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=mockFabFetch(calls);
 try{
  const first=await scanFabPublicListings("SALE",{pages:1});
  assert.equal(first.nextCursor,"Yj0x");
  calls.length=0;
  await scanFabPublicListings("SALE",{cursor:first.nextCursor,pages:1});
  assert.equal(calls[0].searchParams.get("cursor"),"Yj0x");
 }finally{globalThis.fetch=original}
});
test("complete Fab source refresh stays below 50 Cloudflare external subrequests",async()=>{
 const original=globalThis.fetch,calls=[];globalThis.fetch=mockFabFetch(calls);
 class KV{
   constructor(){this.data=new Map()}
   async get(key,mode){const raw=this.data.get(key);return mode==="json"&&raw?JSON.parse(raw):raw||null}
   async put(key,val){this.data.set(key,String(val))}
 }
 try{
   const result=await refreshStore({FG_CATALOG:new KV()},"FAB",{force:true});
   assert.ok(result.offers.length>0,"Fab scan should retain independently verified offers");
   assert.ok(calls.length<50,"Per-source Fab scan must fit Workers Free external fetch budget");
   assert.ok(calls.some(x=>x.pathname==="/i/listings/search"));
   assert.ok(calls.some(x=>x.pathname.startsWith("/listings/")));
 }finally{globalThis.fetch=original}
});
