import test from "node:test";
import assert from "node:assert/strict";
import {refreshStore} from "../src/catalog.js";
import {readFileSync} from "node:fs";

class KV{
 constructor(){this.data=new Map()}
 async get(key,mode){const raw=this.data.get(key);return mode==="json"&&raw?JSON.parse(raw):raw??null}
 async put(key,value){this.data.set(key,String(value))}
}
const pageURL=page=>(page===1?"":"?page="+page);
const card=(base,page,i)=>'<div class="game_cell"><a href="https://studio.itch.io/'+base+'-'+page+'-'+i+'">Game</a><div class="game_title">Puzzle Adventure '+base+' '+page+' '+i+'</div><span class="sale_tag">-50%</span></div>';

test("full itch.io refresh stays below Cloudflare Free's 50 external subrequest ceiling",async()=>{
 const original=globalThis.fetch;
 let calls=0;
 const urls=[];
 globalThis.fetch=async input=>{
  const url=new URL(input);
  urls.push(url.href);calls++;
  assert.ok(calls<=50,"Exceeded Cloudflare Free per-request external fetch limit");
  if(url.hostname==="studio.itch.io"){
   return new Response('<h1>Puzzle Adventure</h1><div>On Sale! 50% Off $10.00 $5.00</div>',
     {status:200,headers:{"Content-Type":"text/html"}});
  }
  const page=Number(url.searchParams.get("page")||1);
  const base=url.pathname.includes("game-assets")?"asset":url.pathname.includes("on-sale")?"sale":"free";
  const html=Array.from({length:10},(_,i)=>card(base,page,i)).join("");
  return new Response(html,{status:200,headers:{"Content-Type":"text/html"}});
 };
 try{
  const result=await refreshStore({FG_CATALOG:new KV()},"ITCH",{force:true});
  assert.ok(result.offers.length>0,"Refresh should keep valid listings");
  assert.ok(calls<=50,"External requests per source must be capped at Free plan limit");
  assert.ok(urls.some(url=>url.includes("page=5")),"Additional listing pages were not scanned");
 }finally{globalThis.fetch=original}
});
test("Fab and itch detail verification budgets are explicitly bounded",()=>{
 const itch=readFileSync(new URL("../src/sources/itch.js",import.meta.url),"utf8");
 const fab=readFileSync(new URL("../src/sources/fab.js",import.meta.url),"utf8");
 const catalog=readFileSync(new URL("../src/catalog.js",import.meta.url),"utf8");
 assert.match(itch,/\.values\(\)\]\.slice\(0,7\)/);
 assert.match(fab,/dealType==="FREE"\?12:14/);
 assert.match(fab,/fabListingLinks\(html\)\.slice\(0,Math\.min\(9,maxDetails\)\)/);
 assert.match(catalog,/store==="ITCH"\?3:store==="FAB"\?1:12/);
});
