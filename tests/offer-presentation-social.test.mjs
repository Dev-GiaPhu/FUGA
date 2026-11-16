import test from "node:test";
import assert from "node:assert/strict";
import { normalizeOffer, uniqueOffers, metaDescription } from "../src/utils.js";
import { getCatalogPage } from "../src/catalog.js";
import { CONFIG } from "../src/config.js";
import { siteHTML } from "../src/website/render.js";
import { facebookCaption, graphPost } from "../src/facebook/publisher.js";
import { rewriteLegacyPost, migrateLegacyPagePosts } from "../src/facebook/legacy.js";
import { messengerOfferElement } from "../src/messenger/cards.js";
import { meaningfulDescription, vietnameseProductDescription } from "../src/facebook/descriptions.js";

class KV {
  constructor(){this.map=new Map()}
  async get(k,type){const v=this.map.get(k);return type==="json"&&v?JSON.parse(v):v??null}
  async put(k,v){this.map.set(k,String(v))}
}
const game=(title,mode,opts={})=>normalizeOffer({
  id:title+"-"+mode,source:"EPIC",category:"FREE",dealType:mode,title,
  url:"https://store.epicgames.com/en-US/p/"+title.toLowerCase().replace(/\s+/g,"-"),
  price:"Miễn phí",...(mode==="SALE100"?{oldPrice:"$14.99",discount:100}:{}),
  checkedAt:new Date().toISOString(),confidence:"HIGH",...opts
});
async function seeded(offers){
 const kv=new KV();
 for(const source of CONFIG.SOURCES){
  await kv.put("catalog:v16:"+source,JSON.stringify({
   source,offers:offers.filter(x=>x?.source===source),feeds:{},errors:[],
   state:"ok",schemaVersion:2,checkedAt:new Date().toISOString(),
   lastSuccessAt:new Date().toISOString()
  }));
 }
 return {FG_CATALOG:kv};
}
test("identical Epic game with verified 100% promotion is never also shown as permanent Free",async()=>{
 const free=game("Knightica","FREE");
 const discount=game("Knightica","SALE100",{oldPrice:"$14.99"});
 const result=uniqueOffers([free,discount]);
 assert.equal(result.length,1);
 assert.equal(result[0].dealType,"SALE100");
 assert.equal(result[0].oldPrice,"$14.99");
 const env=await seeded([free,discount]);
 const all=await getCatalogPage(env,{category:"ALL",search:"Knightica"});
 const freeCategory=await getCatalogPage(env,{category:"FREE",search:"Knightica"});
 const fullSale=await getCatalogPage(env,{category:"SALE100",search:"Knightica"});
 assert.equal(all.total,1);
 assert.equal(freeCategory.total,0);
 assert.equal(fullSale.total,1);
 assert.equal(fullSale.offers[0].oldPrice,"$14.99");
});

test("sorting supports both directions, before page slicing",async()=>{
 const fixed=["Alpha","Beta","Zeta"].map((title,i)=>normalizeOffer({
  source:"GOG",category:"SALE",dealType:"SALE",id:String(i),
  title,url:"https://www.gog.com/en/game/"+title.toLowerCase(),
  price:"$"+String(90-i*30)+".00",oldPrice:"$100.00",
  discount:10+i*30,firstSeen:"2026-0"+String(i+1)+"-01T00:00:00Z",
  endsAt:"2030-0"+String(i+1)+"-01T00:00:00Z",
  checkedAt:new Date().toISOString()
 }));
 const env=await seeded(fixed);
 const names=async sort=>(await getCatalogPage(env,{category:"SALE",sort})).offers.map(x=>x.title);
 assert.deepEqual(await names("name"),["Alpha","Beta","Zeta"]);
 assert.deepEqual(await names("name-desc"),["Zeta","Beta","Alpha"]);
 assert.deepEqual(await names("discount"),["Zeta","Beta","Alpha"]);
 assert.deepEqual(await names("discount-asc"),["Alpha","Beta","Zeta"]);
 assert.deepEqual(await names("latest"),["Zeta","Beta","Alpha"]);
 assert.deepEqual(await names("oldest"),["Alpha","Beta","Zeta"]);
 assert.deepEqual(await names("ending"),["Alpha","Beta","Zeta"]);
 assert.deepEqual(await names("ending-last"),["Zeta","Beta","Alpha"]);
 const sliced=await getCatalogPage(env,{category:"SALE",sort:"name-desc",pageSize:2,page:2});
 assert.equal(sliced.total,3);
 assert.deepEqual(sliced.offers.map(x=>x.title),["Alpha"]);
});

test("version and HTML declare the deployed release and all reverse sort labels",()=>{
 const html=siteHTML();
 assert.match(CONFIG.VERSION,/^18\.\d{2,}$/);
 assert.ok(html.includes("V"+CONFIG.VERSION));
 assert.ok(html.includes("/app.js?v="+CONFIG.VERSION));
 assert.ok(html.includes("/app.css?v="+CONFIG.VERSION));
 for(const key of ["latest","oldest","discount","discount-asc",
   "ending","ending-last","name","name-desc"]){
   assert.match(html,new RegExp('value="'+key+'"'));
 }
 assert.equal(CONFIG.SITE_URL,"https://freegames.fgassets.id.vn/");
 assert.match(html,/<title>FreeGames —/);
 assert.ok(html.includes("FREEGAMES • ƯU ĐÃI GAME"));
 assert.ok(html.includes('class="brand-name">Free<strong>Games</strong>'),"FreeGames wordmark should be a single line");
 assert.ok(!html.includes("FGASSETS • GAME DEALS & ASSETS"));
 assert.ok(!html.includes("Free Games &amp; Assets"));
 assert.ok(html.includes("footer-version") && html.includes("FG&amp;UA"));
});

test("Facebook and Messenger include new domain, verified product description",()=>{
 const offer=game("Knightica","SALE100",{description:"Người chơi khám phá một vương quốc giả tưởng, tham gia những trận chiến chiến thuật và tìm hiểu các khu vực mới."});
 const caption=facebookCaption(offer);
 assert.ok(caption.includes("📝 GIỚI THIỆU SẢN PHẨM"));
 assert.ok(caption.includes(offer.description));
 assert.ok(caption.indexOf("✨ Knightica") < caption.indexOf("📝 GIỚI THIỆU SẢN PHẨM"));
 assert.ok(caption.indexOf("📝 GIỚI THIỆU SẢN PHẨM") < caption.indexOf("🏬 Nền tảng:"));
 assert.ok(caption.indexOf("📝 GIỚI THIỆU SẢN PHẨM") < caption.indexOf("💰 Giá gốc:"));
 assert.ok(caption.includes(CONFIG.SITE_URL));
 assert.ok(!caption.includes("robloxphu113.workers.dev"));
 const card=messengerOfferElement(offer,"");
 assert.ok(card.buttons[1].url.startsWith(CONFIG.SITE_URL));
 assert.ok(card.buttons[1].url.includes("category=SALE100"));
 assert.ok(card.subtitle.includes("📝"));
 assert.equal(card.buttons[1].title,"Khám phá FreeGames");
 assert.throws(()=>facebookCaption(game("Knightica","SALE100",{
   description:"Knightica là trò chơi được giới thiệu trên STEAM. Thông tin chi tiết có tại cửa hàng chính thức."
 })),/Thiếu mô tả/);
 const extracted=metaDescription('<meta property="og:description" content="A verified official game summary providing context.">');
 assert.equal(extracted,"A verified official game summary providing context.");
});

test("only own old FG&UA Page posts are migrated, keeping unrelated Page posts intact",async()=>{
 const old="https://free-games-messenger.robloxphu113.workers.dev/";
 const raw="🎮 GAME GIẢM 100%\n✨ Knightica\n🏬 Nền tảng: Epic Games\n#FGUA\n"+old;
 const summary="Người chơi khám phá một vương quốc giả tưởng, tham gia những trận chiến chiến thuật và tìm hiểu các khu vực mới.";
 const verified=game("Knightica","SALE100",{description:summary});
 const rewritten=rewriteLegacyPost(raw,[verified]);
 assert.ok(rewritten.includes(CONFIG.SITE_URL));
 assert.ok(rewritten.includes("📝 GIỚI THIỆU SẢN PHẨM"));
 assert.ok(rewritten.indexOf("📝 GIỚI THIỆU SẢN PHẨM") < rewritten.indexOf("🏬 Nền tảng:"));
 const appended=raw+"\n\n📝 GIỚI THIỆU SẢN PHẨM\nA strategy game featuring tactical battles.";
 const reordered=rewriteLegacyPost(appended,[verified]);
 assert.ok(reordered.indexOf("📝 GIỚI THIỆU SẢN PHẨM") < reordered.indexOf("🏬 Nền tảng:"));
 assert.equal(reordered.match(/📝 GIỚI THIỆU SẢN PHẨM/g).length,1);
 assert.equal(rewriteLegacyPost(reordered,[]),null,"Moving the summary must be idempotent");
 assert.equal(rewriteLegacyPost("Other unrelated Page announcement "+old,[]),
  // Old domain is a project signature, and therefore it is considered an FG&UA post.
  "Other unrelated Page announcement "+CONFIG.SITE_URL);
 assert.equal(rewriteLegacyPost("Unrelated announcement",[]),null);
 assert.equal(rewriteLegacyPost(rewritten,[]),null);

 const env={FG_POSTS:new KV(),FG_CATALOG:new KV(),PAGE_ACCESS_TOKEN:"TEST",
  ENABLE_PAGE_POSTS:"true"};
 for(const store of CONFIG.SOURCES){
  await env.FG_CATALOG.put("catalog:v16:"+store,JSON.stringify({
   source:store,offers:store==="EPIC"?[verified]:[],
   feeds:{},errors:[],state:"ok"
  }));
 }
 const fetchBefore=globalThis.fetch;
 const requests=[];
 globalThis.fetch=async(input,opts={})=>{
  const url=String(input);
  requests.push({url,opts});
  if(url.includes("published_posts")){
   return new Response(JSON.stringify({data:[
      {id:CONFIG.PAGE_ID+"_111",message:raw},
      {id:CONFIG.PAGE_ID+"_112",message:"Unrelated Page update"}
     ],paging:{}}),{status:200,headers:{"Content-Type":"application/json"}});
  }
  return new Response(JSON.stringify({success:true}),{status:200,headers:{"Content-Type":"application/json"}});
 };
 try{
  const once=await migrateLegacyPagePosts(env);
  assert.equal(once.updated,1);
  assert.equal(once.failed,0);
  assert.equal(once.complete,true);
  assert.equal(requests.filter(x=>x.opts.method==="POST").length,1);
  const posted=requests.find(x=>x.opts.method==="POST");
  const newMessage=new URLSearchParams(posted.opts.body).get("message");
  assert.ok(newMessage.includes(CONFIG.SITE_URL));
  assert.ok(newMessage.includes("GIỚI THIỆU SẢN PHẨM"));
  assert.ok(newMessage.indexOf("GIỚI THIỆU SẢN PHẨM") < newMessage.indexOf("🏬 Nền tảng:"));
  assert.equal(await env.FG_POSTS.get("facebook:last-create-attempt:v1"),null,
    "Editing existing Page posts must not consume the new-post throttle");
  const second=await migrateLegacyPagePosts(env);
  assert.equal(second.updated,0);
 }finally{globalThis.fetch=fetchBefore}
});

test("Vietnamese description translates actual official content and never creates generic filler",async()=>{
  const src="A quiet puzzle adventure where players restore an abandoned village by solving environmental challenges.";
  const offer=game("Village Story","SALE100");
  const env={FG_CATALOG:new KV(),AI:{run:async(model,args)=>{
    assert.equal(model,"@cf/meta/m2m100-1.2b");
    assert.equal(args.target_lang,"vi");
    assert.equal(args.text,src);
    return {translated_text:"Một cuộc phiêu lưu giải đố nhẹ nhàng, nơi người chơi khôi phục ngôi làng bỏ hoang bằng cách vượt qua các thử thách môi trường."};
  }}};
  assert.equal(meaningfulDescription("Sản phẩm được giới thiệu trên STEAM. Thông tin chi tiết tại cửa hàng chính thức."),false);
  const translated=await vietnameseProductDescription(offer,env,{official:src,fetchDetails:false});
  assert.ok(translated.includes("ngôi làng"));
  env.AI.run=()=>{throw Error("Cached translation was not reused")};
  assert.equal(await vietnameseProductDescription(offer,env,{fetchDetails:false}),translated);
  const unavailable=await vietnameseProductDescription(game("Another Title","SALE100"),{},
    {official:src,fetchDetails:false});
  assert.equal(unavailable,"");
});
