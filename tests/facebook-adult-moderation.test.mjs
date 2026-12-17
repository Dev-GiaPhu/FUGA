import test from "node:test";
import assert from "node:assert/strict";
import { CONFIG } from "../src/config.js";
import worker from "../src/index.js";
import { messengerHandle } from "../src/messenger/handlers.js";
import { adultMetadata, adultText, facebookPageEvidence, facebookRecordEvidence } from "../src/facebook/moderation.js";
import { officialDetails } from "../src/images/details.js";
import { prepareFacebookOffer, publishOffer } from "../src/facebook/publisher.js";
import { publishNextFreeHourly } from "../src/facebook/hourly.js";
import { publishWeeklyAutomatic, weeklyDigest } from "../src/facebook/weekly.js";
import { normalizeOffer } from "../src/utils.js";

class KV {
  data = new Map();
  async get(key, type) { const value=this.data.get(key); return type==="json"&&value?JSON.parse(value):value??null; }
  async put(key, value) {this.data.set(key,String(value));}
}
const description="Một trò chơi giải đố nhẹ nhàng trong khu vườn yên bình, nơi người chơi khám phá các khu vực mới và giải những câu đố thú vị.";
const url=id=>"https://store.steampowered.com/app/"+id+"/";
const cover=id=>"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg";
const screenshot=(id,n)=>"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/ss_"+n+".jpg";
function offer(id, extra={}) {
  return {id:String(id),source:"STEAM",category:"FREE",dealType:"FREE",
    title:"Meadow Puzzle "+id,url:url(id),price:"Miễn phí",confidence:"HIGH",
    description,checkedAt:new Date().toISOString(),firstSeen:new Date(1700000000000+id*1000).toISOString(),...extra};
}
function asset(id,extra={}) {
  return {...offer(id),source:"UNITY",category:"ASSET",asset:true,dealType:"SALE100",oldPrice:"$20",
    price:"Miễn phí",discount:100,url:"https://assetstore.unity.com/packages/3d/green-garden-"+id,...extra};
}
function setup(t,{records={},html={},adultImages=[],text="SAFE",imageUnknown=false,missingAI=false}={}) {
  const env={ENABLE_PAGE_POSTS:"true",PAGE_ACCESS_TOKEN:"MOCK_ONLY",FG_POSTS:new KV(),FG_CATALOG:new KV()};
  const graph=[],moderatedImages=[],moderatedText=[];
  if(!missingAI)env.AI={run:async(model,args)=>{
    if(model.includes("moondream")){
      moderatedImages.push(args.image);
      return {answer:imageUnknown?"UNKNOWN":adultImages.includes(args.image)?"ADULT":"SAFE"};
    }
    if(args.messages?.[0]?.content?.includes("Classify for a public")){
      moderatedText.push(args.messages[1].content);return {response:text};
    }
    return {response:""};
  }};
  const previous=globalThis.fetch,previousCaches=globalThis.caches;
  globalThis.caches={default:{match:async()=>null,put:async()=>{}}};
  globalThis.fetch=async(input,opts={})=>{
    const link=String(input);
    if(link.includes("graph.facebook.com")){
      if(link.includes("published_posts"))return Response.json({data:[]});
      graph.push({link,form:new URLSearchParams(opts.body),body:opts.body});
      return Response.json({id:String(900+graph.length),post_id:CONFIG.PAGE_ID+"_42"});
    }
    if(link.includes("api/appdetails")){
      const id=Number(new URL(link).searchParams.get("appids"));
      const data=Object.hasOwn(records,id)?records[id]:{name:"Meadow Puzzle "+id,required_age:0,short_description:description,header_image:cover(id),screenshots:[]};
      return Response.json({[id]:{success:!!data,data}});
    }
    const page=html[link]??'<html><meta property="og:description" content="'+description+'"></html>';
    return new Response(page,{headers:{"content-type":"text/html"}});
  };
  t.after(()=>{globalThis.fetch=previous;globalThis.caches=previousCaches;});
  return {env,graph,moderatedImages,moderatedText};
}
async function seed(env,items) {
  for(const source of CONFIG.SOURCES)await env.FG_CATALOG.put("catalog:v16:"+source,JSON.stringify({
    source,offers:items.filter(x=>x.source===source),schemaVersion:2,feeds:{},errors:[],state:"ok",
    checkedAt:new Date().toISOString(),lastSuccessAt:new Date().toISOString()
  }));
}
const hour=()=>"hour:"+new Date().toISOString().slice(0,13);
const throttle="facebook:last-create-attempt:v1";

test("nhận diện 18+, tiếng Việt, tag NSFW, phân loại tuổi; không nhầm giá 18, model 18 hoặc điểm 95",()=>{
  for(const value of ["Game 18+","NSFW Game","Nội dung người lớn","Nhân vật khỏa thân","PEGI 18","Hentai art","Sexual content","Graphic violence"])
    assert.equal(adultText(value),true,value);
  for(const value of ["Model 18","Mature trees","Puzzle adventure","18 textures","Moonlight"])
    assert.equal(adultText(value),false,value);
  assert.equal(adultMetadata({ageRating:"ESRB M"}),true);
  assert.equal(adultMetadata({required_age:18}),true);
  assert.equal(adultMetadata({isMatureContent:true}),true);
  assert.equal(adultMetadata({customAttributes:[{key:"ageRating",value:"18+"}]}),true);
  assert.equal(adultMetadata({ageRating:"PEGI 12",nsfw:false,mature:false,price:18,rating:95}),false);
  assert.equal(facebookRecordEvidence({content_descriptors:{ids:[3]},short_description:description},"STEAM").adult,true);
  assert.equal(facebookRecordEvidence({content_descriptors:{ids:[]},short_description:description},"STEAM").adult,false);
});
test("metadata HTML chính thức chặn age-gate và adult tag, không chặn footer chung hoặc cờ false",()=>{
  const link="https://studio.itch.io/garden";
  const base='<meta property="og:description" content="'+description+'">';
  for(const adult of ['<meta name="rating" content="adult">','<script>{"isMatureContent":true}</script>',
    '<a href="/games/tag-adult">Adult</a>','<div class="adult_content_warning">Warning</div>',
    '<div class="formatted_description">Includes graphic gore and sexual content.</div>'])
    assert.equal(facebookPageEvidence(base+adult,link,"ITCH").adult,true,adult);
  const safe=facebookPageEvidence(base+'<script>{"isMatureContent":false}</script><footer>Report mature content</footer>',link,"ITCH");
  assert.equal(safe.verified,true);assert.equal(safe.adult,false);
});
test("không đổi schema officialDetails công khai; bản kiểm duyệt đọc cảnh báo Steam trước khi dịch",async t=>{
  const {env,graph,moderatedText}=setup(t,{records:{1:{name:"Meadow Puzzle 1",required_age:"18",short_description:description,header_image:cover(1)}}});
  const publicDetails=await officialDetails(offer(1));
  assert.equal("facebookSafety" in publicDetails,false);
  const result=await publishOffer(offer(1),env);
  assert.equal(result.posted,false);assert.equal(result.reason,"adult-content");
  assert.equal(graph.length,0);assert.equal(moderatedText.length,0);
  assert.equal(await env.FG_POSTS.get(throttle),null);
});
test("cờ force/test/prepared và ảnh xem thử unpublished không bỏ qua lọc 18+",async t=>{
  const {env,graph}=setup(t);
  const result=await publishOffer(offer(2,{title:"Meadow 18+"}),env,{force:true,test:true,prepared:true,published:false});
  assert.equal(result.reason,"adult-content");
  assert.equal(graph.length,0);
  assert.equal(await env.FG_POSTS.get(throttle),null);
});
test("ảnh bìa bị chặn ngay cả khi ngoài 4 ảnh gallery; không upload ảnh nháp trước khi kiểm duyệt",async t=>{
  const images=[1,2,3,4,5].map(n=>({path_full:screenshot(3,n)}));
  const {env,graph,moderatedImages}=setup(t,{records:{3:{short_description:description,header_image:cover(3),screenshots:images}},adultImages:[cover(3)]});
  const result=await publishOffer(offer(3),env);
  assert.equal(result.reason,"adult-image");
  assert.ok(moderatedImages.includes(cover(3)));
  assert.equal(graph.length,0);
  assert.equal(await env.FG_POSTS.get(throttle),null);
});
test("AI phát hiện nội dung dù không có từ khóa; AI lỗi/không chắc chắn không được đăng",async t=>{
  const {env,graph}=setup(t,{text:"ADULT"});
  assert.equal((await publishOffer(offer(4),env)).reason,"adult-content");
  env.AI.run=async()=>{throw new Error("quota exhausted")};
  assert.equal((await publishOffer(offer(5),env)).reason,"content-review-unavailable");
  env.AI=undefined;
  assert.equal((await publishOffer(offer(6),env)).reason,"content-review-unavailable");
  assert.equal(graph.length,0);
});
test("không chắc chắn về ảnh và lỗi dữ liệu chi tiết không tạo bài",async t=>{
  const {env,graph}=setup(t,{records:{8:null},imageUnknown:true});
  assert.equal((await publishOffer(offer(7),env)).reason,"image-review-unavailable");
  assert.equal((await publishOffer(offer(8),env)).reason,"content-review-unavailable");
  assert.equal(graph.length,0);
});
test("lịch theo giờ bỏ qua sản phẩm bị chặn, tiếp tục đăng sản phẩm sạch, vẫn chống trùng",async t=>{
  const {env,graph}=setup(t,{records:{9:{required_age:18,short_description:description,header_image:cover(9)}}});
  await seed(env,[offer(9),offer(10)]);
  const result=await publishNextFreeHourly(env,{});
  assert.equal(result.posted,true);assert.equal(result.title,"Meadow Puzzle 10");
  assert.equal(graph.length,1);
  assert.ok(graph[0].form.get("caption").includes("Meadow Puzzle 10"));
  assert.equal((await publishNextFreeHourly(env,{})).posted,false);
  assert.ok([...env.FG_POSTS.data.values()].some(x=>x.includes("adult-content")));
  assert.ok(await env.FG_POSTS.get(hour()));
});
test("cả hàng đợi bị chặn thì không giữ lượt đăng giờ, không tạo khóa throttle",async t=>{
  const {env,graph}=setup(t,{adultImages:[cover(11)]});
  await seed(env,[offer(11)]);
  assert.equal((await publishNextFreeHourly(env,{})).posted,false);
  assert.equal(await env.FG_POSTS.get(hour()),null);
  assert.equal(await env.FG_POSTS.get(throttle),null);
  assert.equal(graph.length,0);
});
test("tổng hợp tuần tự động loại toàn bộ sản phẩm 18+, giữ sản phẩm sạch và website không bị lọc thêm",async t=>{
  const {env,graph}=setup(t,{html:{
    [asset(12).url]:'<meta name="rating" content="adult"><meta property="og:description" content="'+description+'">'
  }});
  await seed(env,[asset(12),asset(13)]);
  const result=await publishWeeklyAutomatic(env,"asset");
  assert.equal(result.posted,true);
  assert.equal(graph.length,1);
  const message=graph[0].form.get("message");
  assert.ok(message.includes("Meadow Puzzle 13"));assert.ok(!message.includes("Meadow Puzzle 12"));
  assert.ok(normalizeOffer(asset(12,{description:description+" Nội dung 18+"})));
  assert.equal((await publishWeeklyAutomatic(env,"asset")).posted,false);
});
test("tổng hợp tuần thủ công không đưa thông tin hoặc ảnh sản phẩm 18+ vào bài",async t=>{
  const {env,graph}=setup(t,{adultImages:[cover(14)]});
  await seed(env,[]);
  const result=await weeklyDigest({offers:[offer(14),offer(15)]},env);
  assert.equal(result.posted,true);
  assert.equal(graph.length,1);
  assert.ok(graph[0].form.get("caption").includes("Meadow Puzzle 15"));
  assert.ok(!graph[0].form.get("caption").includes("Meadow Puzzle 14"));
  assert.equal(graph[0].form.get("url"),cover(15));
});
test("sản phẩm an toàn giữ ảnh đa ảnh và chỉ tạo một feed công khai",async t=>{
  const {env,graph}=setup(t,{records:{16:{short_description:description,header_image:cover(16),screenshots:[{path_full:screenshot(16,1)},{path_full:screenshot(16,2)}]}}});
  const reviewed=await prepareFacebookOffer(offer(16),env);assert.ok(reviewed);
  const result=await publishOffer(reviewed,env,{prepared:true});
  assert.equal(result.posted,true);assert.equal(result.mediaCount,3);
  assert.equal(graph.length,4);
  assert.ok(graph.slice(0,3).every(x=>x.form.get("published")==="false"));
  assert.equal(graph.at(-1).form.get("published"),"true");
  assert.ok(graph.at(-1).form.get("message").includes(description));
});

test("API nội bộ manual=true chặn nội dung 18+, không thay đổi HTTP authentication và auto compatibility",async t=>{
  const {env,graph}=setup(t,{records:{17:{required_age:18,short_description:description}}});
  env.BRIDGE_SECRET="MOCK_BRIDGE";
  const request=(body,auth="Bearer MOCK_BRIDGE")=>new Request("https://fgua.test/internal/page-post",{
    method:"POST",headers:{Authorization:auth,"Content-Type":"application/json"},body:JSON.stringify(body)
  });
  const unauth=await worker.fetch(request({manual:true,offer:offer(17)},"Bearer invalid"),env,{});
  assert.equal(unauth.status,401);
  const automatic=await worker.fetch(request({offer:offer(17)}),env,{});
  assert.equal((await automatic.json()).reason,"hourly-queue");
  const manual=await worker.fetch(request({manual:true,offer:offer(17)}),env,{});
  const result=await manual.json();
  assert.equal(result.posted,false);assert.equal(result.reason,"adult-content");
  assert.equal(graph.length,0);
});
test("lệnh quản trị Messenger POST_SALE chặn sản phẩm 18+ và giải thích lý do",async t=>{
  const {env,graph}=setup(t,{records:{18:{required_age:18,short_description:description}}});
  env.ADMIN_PSID="123456789";
  await seed(env,[offer(18,{category:"SALE",dealType:"SALE",oldPrice:"$20",price:"$10",discount:50})]);
  await messengerHandle(env.ADMIN_PSID,"POST_SALE","mock-event",env);
  assert.equal(graph.length,1);
  assert.ok(graph[0].link.endsWith("/messages"));
  assert.match(JSON.parse(graph[0].body).message.text,/18\+/);
  assert.equal(await env.FG_POSTS.get(throttle),null);
});
test("chỉ tiêu đề hoặc trang chặn tuổi thiếu mô tả không đủ để cho phép đăng",()=>{
  assert.equal(facebookRecordEvidence({name:"Perfect Garden"},"STEAM").verified,false);
  assert.equal(facebookPageEvidence('<meta property="og:title" content="Perfect Garden">',"https://studio.itch.io/garden","ITCH").verified,false);
});
