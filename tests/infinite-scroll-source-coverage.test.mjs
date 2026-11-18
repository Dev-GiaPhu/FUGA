import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {scanSteam,STEAM_SEARCH_MAX_PAGES} from "../src/sources/steam.js";
import {scanGogSales} from "../src/sources/gog.js";
import {scanItchFreeGames} from "../src/sources/itch.js";
import {readStorefrontPages} from "../src/sources/pagination.js";
import {siteHTML} from "../src/website/render.js";
import {getCatalogPage} from "../src/catalog.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
function steamRow(id){
 return '<a class="search_result_row" href="https://store.steampowered.com/app/'+id+'/">'
   +'<span class="title">Indie Adventure '+id+'</span>'
   +'<span class="discount_original_price">$20.00</span>'
   +'<span class="discount_final_price">$10.00</span>'
   +'<span class="discount_pct">-50%</span></a>';
}
test("Steam crawls multiple real offsets instead of 50 offers maximum",async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{
  const u=new URL(url),start=Number(u.searchParams.get("start"));
  calls.push(start);
  const count=start===0?50:1;
  const rows=Array.from({length:count},(_,i)=>steamRow(10000+start+i)).join("");
  return new Response(JSON.stringify({results_html:rows,total_count:51}),
   {headers:{"Content-Type":"application/json"}});
 };
 try{
  const offers=await scanSteam("SALE");
  assert.equal(STEAM_SEARCH_MAX_PAGES,6);
  assert.deepEqual(calls,[0,50]);
  assert.equal(offers.length,51);
  assert.ok(offers.every(x=>x.discount===50&&x.source==="STEAM"));
 }finally{globalThis.fetch=original}
});
test("GOG fetches verified Sale catalog beyond its previous four-page ceiling",async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{
  const u=new URL(url),page=Number(u.searchParams.get("page"));
  calls.push(page);
  const count=page<=5?48:2;
  const products=Array.from({length:count},(_,i)=>({
   id:page*100+i,title:"GOG Game "+page+"-"+i,slug:"gog-game-"+page+"-"+i,
   price:{baseMoney:{amount:20,currency:"USD"},finalMoney:{amount:10,currency:"USD"},
     base:20,final:10}
  }));
  return new Response(JSON.stringify({products}),{headers:{"Content-Type":"application/json"}});
 };
 try{
  const result=await scanGogSales();
  assert.ok(calls.includes(5)&&calls.includes(6));
  assert.ok(result.length>4*48);
 }finally{globalThis.fetch=original}
});
test("itch.io free discovery reads subsequent store pages with no 48-item hard cap",async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{
  const u=new URL(url),page=Number(u.searchParams.get("page")||1);
  calls.push(page);
  const product=page===1?"first-story":"second-story";
  return new Response('<div class="game_cell"><a href="https://studio.itch.io/'+product+'">Play</a>'
   +'<div class="game_title">Game '+product+'</div></div>',
   {headers:{"Content-Type":"text/html"}});
 };
 try{
  const offers=await scanItchFreeGames();
  assert.deepEqual(calls,[1,2,3]);
  assert.deepEqual(offers.map(x=>x.title).sort(),["Game first-story","Game second-story"]);
 }finally{globalThis.fetch=original}
});
test("storefront page reader stops on duplicates beyond page one",async()=>{
 const original=globalThis.fetch,calls=[];
 globalThis.fetch=async url=>{
  const p=Number(new URL(url).searchParams.get("page")||1);
  calls.push(p);
  return new Response(p===1?"LIST A":"LIST B",{headers:{"Content-Type":"text/html"}});
 };
 try{
  const pages=await readStorefrontPages("https://itch.io/games/free",{pages:5});
  assert.deepEqual(pages.map(x=>x.page),[1,2]);
  assert.deepEqual(calls,[1,2,3]);
 }finally{globalThis.fetch=original}
});
test("catalog uses genuine 20-product pages and never automatically appends on scroll",()=>{
 const html=siteHTML(),client=read("public/js/catalog.js"),
  renderer=read("public/js/render.js"),app=read("public/app.js");
 for(const id of ["pagination","grid","stat-free","stat-sale","stat-demo","stat-asset"])
  assert.ok(html.includes('id="'+id+'"'),"Missing "+id);
 assert.ok(!html.includes('id="scroll-sentinel"'),"Remove infinite-scroll trigger");
 assert.ok(!client.includes("new IntersectionObserver("),"No automatic next-page downloads");
 assert.ok(!client.includes('window.addEventListener("scroll"'),"No eager scroll fetch");
 assert.ok(!client.includes("state.items.concat("),"Never append earlier pages");
 assert.ok(!app.includes("setupInfiniteScroll"),"App must not autoload next pages");
 assert.match(client,/state\.items=data\.offers;/);
 assert.match(client,/pageSize:"20"/);
 assert.match(client,/pageButton\("‹ Trước"/);
 assert.match(client,/pageButton\("Tiếp ›"/);
 assert.match(client,/loadPage\(page,\{navigate:true,trigger:button\}\)/);
 assert.match(client,/setPageURL\(state\.page\)/);
 assert.match(client,/scrollIntoView/);
 assert.match(renderer,/grid\.replaceChildren\(\)/);
 assert.match(renderer,/for \(const item of items\)/);
 assert.ok(!renderer.includes("items.slice(previousVisible)"));
 assert.ok(html.includes('aria-label="Chuyển trang sản phẩm"'));
});
