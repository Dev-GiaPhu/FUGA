import test from "node:test";
import assert from "node:assert/strict";
import {CONFIG} from "../src/config.js";
import {officialGalleryImages,officialHTMLGallery} from "../src/facebook/gallery.js";
import {publishFacebookMediaPost} from "../src/facebook/publisher.js";
import {groundedEditorialCopy,vietnameseProductDescription} from "../src/facebook/descriptions.js";
class KV{
 constructor(){this.data=new Map()}
 async get(key,type){const raw=this.data.get(key);return type==="json"&&raw?JSON.parse(raw):raw??null}
 async put(key,value){this.data.set(key,String(value))}
}
const steam={
 source:"STEAM",title:"Meadow Lantern",category:"FREE",
 url:"https://store.steampowered.com/app/123456/meadow_lantern/",
 image:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123456/header.jpg"
};
const s1="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123456/ss_aa.1920x1080.jpg";
const s2="https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/123456/ss_bb.1920x1080.jpg";
test("gallery prefers verified screenshots, ignores duplicate or off-domain pictures",()=>{
 const images=officialGalleryImages(steam,{details:{images:[
  s1,s2,s1,"https://example.com/fake.jpg",
  "http://shared.fastly.steamstatic.com/bad.jpg",
  "https://shared.fastly.steamstatic.com/logo.svg"
 ]}});
 assert.deepEqual(images,[s1,s2,steam.image]);
 assert.equal(images.length,3);
});
test("official HTML galleries use screenshot/gallery tags, not unrelated sidebar images",()=>{
 const source='https://studio.itch.io/story';
 const html='<img class="game-screenshot" src="https://img.itch.zone/aW1hZ2Uv123/original.png">' +
  '<img class="game-screenshot" src="https://unknown.test/other.jpg">'+
  '<img class="sidebar-promo" src="https://img.itch.zone/aW1hZ2Uv999/not-ours.jpg">'+
  '<meta property="og:image" content="https://img.itch.zone/aW1hZ2Uv123/cover.png">';
 const images=officialHTMLGallery(html,source,"ITCH");
 assert.equal(images.length,2);
 assert.ok(images[0].endsWith("original.png"));
 assert.ok(images[1].endsWith("cover.png"));
});
test("multi-photo Page post uploads unpublished images then publishes ONE feed post",async()=>{
 const env={PAGE_ACCESS_TOKEN:"TEST_PAGE_TOKEN",FG_POSTS:new KV()};
 const calls=[],previous=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  const data=new URLSearchParams(options.body);
  calls.push({url:String(url),data});
  if(String(url).endsWith("/photos"))return new Response(JSON.stringify({id:String(100+calls.length)}));
  return new Response(JSON.stringify({id:CONFIG.PAGE_ID+"_987"}));
 };
 try{
  const result=await publishFacebookMediaPost("Giới thiệu đã xác minh",[
   s1,s2,steam.image
  ],env);
  assert.equal(result.mediaCount,3);
  assert.equal(calls.length,4);
  assert.ok(calls.slice(0,3).every(x=>x.url.endsWith("/photos")&&x.data.get("published")==="false"));
  const final=calls[3];
  assert.ok(final.url.endsWith("/feed"));
  assert.equal(final.data.get("message"),"Giới thiệu đã xác minh");
  assert.equal(final.data.get("attached_media[0]"),JSON.stringify({media_fbid:"101"}));
  assert.equal(final.data.get("attached_media[2]"),JSON.stringify({media_fbid:"103"}));
  const throttle=JSON.parse(await env.FG_POSTS.get("facebook:last-create-attempt:v1"));
  assert.equal(throttle.status,"POSTED");
  assert.equal(throttle.postId,CONFIG.PAGE_ID+"_987");
  await assert.rejects(()=>publishFacebookMediaPost("another",[s1],env),/60 phút/);
  assert.equal(calls.length,4);
 }finally{globalThis.fetch=previous}
});
test("if only one photo remains, publish it once and do not make a text-only duplicate",async()=>{
 const env={PAGE_ACCESS_TOKEN:"TEST",FG_POSTS:new KV()},calls=[];
 const previous=globalThis.fetch;
 globalThis.fetch=async(url,options)=>{
  const data=new URLSearchParams(options.body);calls.push({url:String(url),data});
  if(data.get("url")===s2)return new Response(JSON.stringify({error:{message:"Blocked"}}),{status:400});
  if(data.get("published")==="false")return new Response(JSON.stringify({id:"222"}));
  return new Response(JSON.stringify({id:"321",post_id:CONFIG.PAGE_ID+"_321"}));
 };
 try{
  const result=await publishFacebookMediaPost("Mô tả", [s1,s2],env);
  assert.equal(result.mediaCount,1);
  assert.equal(calls.length,3);
  assert.equal(calls.filter(x=>x.data.get("published")==="true").length,1);
  assert.equal(calls.filter(x=>x.data.get("published")==="false").length,2);
 }finally{globalThis.fetch=previous}
});
test("grounded editorial text rejects unsupported numbers and accepts factual Vietnamese edits",()=>{
 const source="Người chơi khám phá một ngôi làng hoang vắng và giải các câu đố để phục hồi khu vườn xưa.";
 assert.equal(groundedEditorialCopy(
  "Khám phá một ngôi làng hoang vắng trong chế độ 100 người chơi, giải các câu đố để phục hồi khu vườn xưa.",source),"");
 const text="Từng câu đố đưa người chơi tiến sâu vào ngôi làng hoang vắng, nơi những khu vườn xưa đang chờ được phục hồi. Hành trình khám phá được mở ra qua các thử thách mà trò chơi giới thiệu.";
 assert.equal(groundedEditorialCopy(text,source),text);
});
test("official Vietnamese description is translated, creatively rewritten and cached",async()=>{
 const kv=new KV(),calls=[];
 const original="A peaceful puzzle game set in an abandoned village where players solve environmental puzzles to restore old gardens.";
 const translated="Một trò chơi giải đố nhẹ nhàng lấy bối cảnh ngôi làng bị bỏ hoang, nơi người chơi giải những câu đố về môi trường để phục hồi những khu vườn cũ.";
 const rewritten="Giữa một ngôi làng bị bỏ hoang, bạn sẽ lần theo những câu đố gắn với môi trường để từng bước phục hồi khu vườn cũ. Trò chơi mang đến một hành trình giải đố nhẹ nhàng như chính câu chuyện mà cửa hàng giới thiệu.";
 const env={FG_CATALOG:kv,AI:{run:async(model,args)=>{
  calls.push({model,args});
  if(model==="@cf/meta/m2m100-1.2b")return {translated_text:translated};
  assert.equal(model,"@cf/meta/llama-3.1-8b-instruct");
  assert.ok(JSON.stringify(args.messages).includes(translated));
  return {response:rewritten};
 }}};
 const offer={...steam,description:""};
 const result=await vietnameseProductDescription(offer,env,{official:original,fetchDetails:false});
 assert.equal(result,rewritten);
 assert.equal(calls.length,2);
 env.AI.run=()=>{throw Error("Should reuse cached editorial copy")};
 assert.equal(await vietnameseProductDescription(offer,env,{official:original,fetchDetails:false}),result);
});
