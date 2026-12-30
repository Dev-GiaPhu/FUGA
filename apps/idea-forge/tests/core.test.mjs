import test from "node:test";
import assert from "node:assert/strict";
import {GROUPS,pickRandom,diversePick,validSelection,getKeywords} from "../public/js/keywords.js";
import {manualKeywordsFromValues,validProjectKeywords,keywordValues,sameKeywordValues} from "../public/js/manual-keywords.js";
import {generateOfflineConcept,generateOfflineGdd} from "../public/js/offline-engine.js";
import hubWorker,{resolveAssetPath} from "../src/ecosystem.js";
import {SITES} from "../public/ecosystem/sites.js";
import {createDocx} from "../public/js/docx.js";
import {createGddPDF} from "../public/js/gdd-pdf.js";
import {gddBatches,runGddGeneration} from "../public/js/gdd-workflow.js";
import {normalizeCover,coverRows,contentBlocks,fullPrintHTML,GDD_FOOTER_URL,DEFAULT_GAMEPAD_URI} from "../public/js/gdd-document.js";
import {documentXML,headerXML,footerXML} from "../public/js/docx.js";
import worker,{prompt,normalize,CHAPTERS} from "../src/index.js";
test("DOCX cover and running sections respect schema-sensitive OOXML element order",async()=>{
 const p={title:"Puzzle Adventure",gdd:{title:"Puzzle Adventure",cover:{
  author:"Nguyễn Gia Phú",members:"Nguyễn Gia Phú\nDr.Doom",
  styles:{title:{fontSize:64,fontFamily:"Arial",color:"#e45727"}}
 },sections:[{id:"overview",title:"Tổng quan",content:"Thiết kế game"}]}};
 const xml=documentXML(p);
 const section=xml.slice(xml.indexOf("<w:sectPr>"));
 const parts=["<w:pgSz","<w:pgMar","<w:pgNumType","<w:titlePg"];
 const positions=parts.map(part=>section.indexOf(part));
 assert.ok(positions.every((v,i)=>v>=0&&(i===0||v>positions[i-1])));
 assert.ok(xml.indexOf("<w:tblBorders")<xml.indexOf("<w:tblLayout"));
 assert.ok(xml.indexOf("<w:tblLayout")<xml.indexOf("<w:tblCellMar"));
 assert.match(xml,/<w:rFonts w:ascii="Arial"[^>]*\/><w:color w:val="E45727"\/><w:sz w:val="96"\/>/);
 assert.match(xml,/<w:br\/>/);
 const image=xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/);
 assert.ok(image);
 assert.ok(Math.abs(Number(image[1])/Number(image[2])-1.4)<.01);
 const blob=createDocx(p);
 assert.ok(blob.size>2500);
});
test("A4 toolbar reads selection settings and stays below measured header",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");
 const rich=readFileSync(new URL("../public/js/gdd-richtext.js",import.meta.url),"utf8");
 const editor=readFileSync(new URL("../public/js/gdd-inline-editor.js",import.meta.url),"utf8");
 assert.match(html,/id="gddSelectionStatus"/);
 assert.match(app,/--if-header-height/);
 assert.match(css,/top:calc\(var\(--if-header-height/);
 assert.match(css,/z-index:65/);
 assert.match(rich,/selectionNode=sel\?\.focusNode/);
 assert.match(rich,/getComputedStyle\(element\)/);
 assert.match(editor,/range\.insertNode\(node\)/);
 assert.match(editor,/event\.preventDefault\(\)/);
 assert.match(css,/footer>div:first-child>strong>span/);
});
test("AI groups for one GDD run with at most two concurrent requests",async()=>{
 const sections=CHAPTERS.map(([id,title])=>({id,title,content:""}));
 let active=0,peak=0,requests=0;
 const outcome=await runGddGeneration({
  project:{gdd:{sections}},keywords:getKeywords([0,1,2]),concept:{},
  fetcher:async (_url,init)=>{
   requests++;active++;peak=Math.max(peak,active);
   await Promise.resolve();
   active--;
   const targets=JSON.parse(init.body).targets;
   return new Response(JSON.stringify({result:{sections:targets.map(x=>({...x,content:"Chi tiết "+x.title}))}}),{status:200});
  }
 });
 assert.equal(requests,4);
 assert.equal(peak,2);
 assert.equal(outcome.done,11);
 assert.equal(outcome.failed.length,0);
 assert.deepEqual(outcome.completed.map(x=>x.id),CHAPTERS.map(x=>x[0]));
});
test("three large bilingual categories",()=>{
 assert.equal(GROUPS.length,3);
 for(const group of GROUPS){assert.ok(group.items.length>=45);assert.ok(group.items.every(pair=>pair[0]&&pair[1]));assert.equal(new Set(group.items.map(x=>x[0])).size,group.items.length);}
});
test("random picker avoids previous index and stays in bounds",()=>{for(let i=0;i<50;i++){const n=pickRandom(GROUPS[0].items,0);assert.ok(n>0&&n<GROUPS[0].items.length);}});
test("manual entry accepts three original keywords without roulette lookup or invented translations",()=>{
 const text=["Phiêu lưu giải đố","Tua ngược thời gian","Thế giới âm nhạc"];
 const k=manualKeywordsFromValues(text);
 assert.equal(k.length,3);
 assert.deepEqual(k.map(x=>x.group),["genre","mechanic","twist"]);
 assert.deepEqual(k.map(x=>x.en),text);
 assert.deepEqual(k.map(x=>x.vi),text);
 assert.ok(validProjectKeywords(k));
 assert.ok(sameKeywordValues(k,text));
 assert.deepEqual(keywordValues(k),text);
 assert.throws(()=>manualKeywordsFromValues(["Thiếu","Hai từ"]),/đúng 3/);
 assert.throws(()=>manualKeywordsFromValues(["Phiêu lưu","","Công nghệ"]),/Chưa nhập từ khóa 2/);
 assert.throws(()=>manualKeywordsFromValues(["A".repeat(81),"B","C"]),/80 ký tự/);
 assert.equal(validProjectKeywords([]),false);
 assert.deepEqual(keywordValues([]),["","",""]);
});
test("manual ideas feed exact user phrases into AI concept and GDD prompts",()=>{
 const terms=["Sinh tồn dưới đại dương","Âm thanh định hướng","Thế giới không có ánh sáng"];
 const keywords=manualKeywordsFromValues(terms);
 const conceptPrompt=prompt("idea",{keywords});
 const gddPrompt=prompt("gdd",{keywords,concept:{title:"Abyss Game"},targets:[{id:"overview",title:"Tổng quan"}]});
 for(const word of terms){
  assert.ok(conceptPrompt.includes(word),"Concept prompt lost a user keyword");
  assert.ok(gddPrompt.includes(word),"GDD prompt lost a user keyword");
 }
});
test("IdeaForge manual and random modes share a project-safe GDD creation workflow",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/manual-keywords.css",import.meta.url),"utf8");
 for(const id of ["keywordModeSpin","keywordModeManual","manualKeywordsPanel",
  "applyManualKeywords","manualCreateGdd","gddKeywordSetup","saveGddKeywords"]){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.equal((html.match(/data-manual-keyword="\d"/g)||[]).length,3);
 assert.equal((html.match(/data-gdd-keyword="\d"/g)||[]).length,3);
 assert.match(css,/data-keyword-mode="manual"/);
 assert.match(app,/getActiveKeywords\(\)/);
 assert.match(app,/state\.keywordMode==="manual"/);
 assert.match(app,/p\.keywordSource=source/);
 assert.match(app,/function createDirectManualGdd\(/);
 assert.match(app,/function saveGddKeywordValues\(/);
 assert.match(app,/const keywords=p\.keywords;/);
 assert.doesNotMatch(app,/p\.keywords\?\.length===3\?p\.keywords:getKeywords\(state\.selection\)/);
 assert.match(app,/selection:null,keywordSource:"manual",keywords:\[\]/);
 assert.match(app,/keywordSource:p\.keywordSource==="manual"/);
});
test("selections validation and translated keywords",()=>{assert.ok(validSelection([0,1,2]));assert.equal(validSelection([0,1,1000]),false);const k=getKeywords([0,1,2]);assert.equal(k.length,3);assert.ok(k.every(x=>x.en&&x.vi));});
test("server prompts validate and contain exact three keywords",()=>{const keywords=getKeywords([0,1,2]);const content=prompt("idea",{keywords});assert.ok(content.includes(keywords[0].en));assert.throws(()=>prompt("idea",{keywords:[]}));assert.equal(CHAPTERS.length,11);});
test("AI output normalization refuses missing concept",()=>{assert.throws(()=>normalize("idea",{title:"A"}));const p=normalize("idea",{title:"A",pitch:"B",coreLoop:"C",mechanics:["M"]});assert.equal(p.mechanics.length,1);});
test("missing Gemini secret is reported without leaking credentials",async()=>{const req=new Request("https://local.example/api/idea",{method:"POST",headers:{"origin":"https://local.example","content-type":"application/json"},body:JSON.stringify({keywords:getKeywords([0,1,2])})});const res=await worker.fetch(req,{ASSETS:{fetch:()=>new Response("ok")}});assert.equal(res.status,503);assert.match((await res.json()).error,/GEMINI_API_KEY/);});
test("status works without AI",async()=>{const res=await worker.fetch(new Request("https://local.example/api/status"),{});assert.equal(res.status,200);const state=await res.json();assert.equal(state.aiConfigured,false);assert.equal(state.model,"gemini-3.8-flash");});
test("DOCX exporter writes valid ZIP header and 4 files",async()=>{const doc=createDocx({title:"Test",gdd:{title:"Test",sections:[{title:"Tổng quan",content:"Xin chào\nMục tiêu"}]}});const bytes=new Uint8Array(await doc.arrayBuffer());assert.equal(String.fromCharCode(...bytes.slice(0,2)),"PK");const all=new TextDecoder().decode(bytes);assert.ok(all.includes("word/document.xml"));assert.ok(all.includes("[Content_Types].xml"));});

test("configured model is visible in status and can be overridden",async()=>{const res=await worker.fetch(new Request("https://local.example/api/status"),{GEMINI_MODEL:"gemini-3.5-flash-lite",GEMINI_API_KEY:"redacted-secret"});const result=await res.json();assert.equal(result.model,"gemini-3.5-flash-lite");assert.equal(result.aiConfigured,true);assert.equal(JSON.stringify(result).includes("redacted-secret"),false);});

import {readFileSync,statSync} from "node:fs";
import {createHash} from "node:crypto";
import {buildScrollSequence,scrollOffsets,verticalKeyframes,isValidLanding} from "../public/js/reel-engine.js";
test("FG Assets ecosystem theme integrated into all views",()=>{const page=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");const css=readFileSync(new URL("../public/ecosystem.css",import.meta.url),"utf8");assert.match(page,/href="\/ecosystem\.css"/);assert.match(page,/id="themeToggle"/);assert.match(page,/class="utility"/);assert.match(page,/class="hero hero-clean"/);assert.doesNotMatch(page,/hero-art-grid/);assert.match(page,/src="\/logo.png"/);assert.match(css,/#f5f2ef/);assert.match(css,/#ee6331/);assert.match(css,/html\[data-theme="dark"\]/);for(const view of ["forgeView","libraryView","studioView"])assert.ok(page.includes('id="'+view+'"'));});

test("expanded keyword library is diverse and preserves old ordering",()=>{
 assert.deepEqual(GROUPS.map(g=>g.items.length),[199,234,214]);
 for(const group of GROUPS){
  assert.equal(group.items.length,new Set(group.items.map(x=>x[0].toLocaleLowerCase("en"))).size);
  assert.ok(group.items.every(pair=>pair[0].trim()&&pair[1].trim()));
 }
 assert.equal(GROUPS[0].items[0][0],"Roguelite");
 assert.equal(GROUPS[1].items[0][0],"Time Rewind");
 assert.equal(GROUPS[2].items[0][0],"Living World");
});
test("diverse selection avoids recent entries",()=>{
 const previous=12,history=Array.from({length:18},(_,i)=>i+17);
 for(let i=0;i<100;i++){
  const next=diversePick(0,previous,history);
  assert.notEqual(next,previous);
  assert.ok(!history.includes(next));
 }
});
test("offline idea produces complete clearly labeled concept",()=>{
 const c=generateOfflineConcept(getKeywords([0,1,2]));
 for(const field of ["title","pitch","keywordAnalysis","coreLoop","mvp","uniqueHook","progression","scope"])assert.ok(c[field]);
 assert.equal(c.source,"offline");
 assert.ok(c.mechanics.length>=4);
 assert.ok(c.risks.length>0);
});
test("UI handles AI waiting and retains offline fallback",async()=>{
 const {readFileSync}=await import("node:fs");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.match(app,/generateOfflineConcept/);
 assert.match(app,/analysisNotice/);
 assert.match(app,/AbortController/);
 assert.match(html,/id="analysisNotice"/);
 assert.match(html,/id="keywordCount"/);
});

test("IdeaForge identity, editorial hero, and operation interface",()=>{
 const page=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const style=readFileSync(new URL("../public/studio-v13.css",import.meta.url),"utf8");
 assert.match(page,/Ideas are/);
 assert.match(page,/everywhere/);
 assert.match(page,/id="operationPanel"/);
 assert.match(page,/id="modal"/);
 assert.match(page,/id="prev0"/);
 assert.match(page,/id="next2"/);
 assert.doesNotMatch(page,/FG&UA|FGUA|FG ASSETS/);
 assert.match(style,/if-slot-land/);
 assert.match(style,/thinking-panel/);
});
test("native prompts replaced by IdeaForge modals",()=>{
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(app,/function askText/);
 assert.match(app,/function askConfirm/);
 assert.match(app,/function beginOperation/);
 assert.match(app,/function thoughtMarkup/);
 assert.doesNotMatch(app,/(?:window\.)?(?:prompt|confirm|alert)\s*\(/);
});
test("Gemini 503 retries automatically then returns a valid concept",async()=>{
 const fetchBefore=globalThis.fetch;
 let requests=0;
 globalThis.fetch=async()=>{requests++;return requests===1?
  new Response(JSON.stringify({error:{message:"overloaded"}}),{status:503,headers:{"content-type":"application/json"}}):
  new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({title:"Reef of Echoes",pitch:"An original game",coreLoop:"Observe, change, test",mechanics:["Mechanic"]})}]}}]}),{status:200,headers:{"content-type":"application/json"}});
 };
 try{
  const req=new Request("https://local.example/api/idea",{method:"POST",headers:{"origin":"https://local.example","content-type":"application/json"},body:JSON.stringify({keywords:getKeywords([0,1,2])})});
  const result=await worker.fetch(req,{GEMINI_API_KEY:"mock-not-a-real-key"});
  assert.equal(result.status,200);
  const body=await result.json();
  assert.equal(body.result.title,"Reef of Echoes");
  assert.equal(requests,2);
 }finally{globalThis.fetch=fetchBefore;}
});

test("Vertical Flow moves real stacked cards rather than rotating a cylinder",()=>{
 const engine=readFileSync(new URL("../public/js/reel-engine.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/reel-v4.css",import.meta.url),"utf8");
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(engine,/\.if-scroll-viewport/);
 assert.match(engine,/\.if-scroll-track/);
 assert.match(engine,/create\("div","if-scroll-card"\)/);
 assert.match(engine,/translate3d\(/);
 assert.doesNotMatch(engine,/rotateX\(|rotateY\(/);
 assert.match(css,/\.if-scroll-track/);
 assert.match(css,/\.if-scroll-card/);
 assert.match(css,/prefers-reduced-motion/);
 assert.match(html,/href="\/reel-v4\.css"/);
 assert.match(app,/spinRotor\(/);
 assert.match(app,/resetRotor\(/);
 assert.match(app,/window\.addEventListener\("resize"/);
});
test("AI progress minimizes to a clickable restore chip",()=>{
 const page=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(page,/id="operationChip"/);
 assert.match(page,/id="operationPanel"/);
 assert.match(app,/function setOperationMinimized/);
 assert.match(app,/\$\("operationChip"\)\.addEventListener\("click"/);
 assert.match(app,/\$\("operationHide"\)\.addEventListener\("click"/);
 assert.match(page,/href="https:\/\/fgassets\.id\.vn\/"/);
});
test("offline GDD fallback creates eleven editable chapters",()=>{
 const draft=generateOfflineGdd(generateOfflineConcept(getKeywords([0,1,2])),getKeywords([0,1,2]));
 assert.equal(draft.source,"offline");
 assert.equal(draft.sections.length,11);
 assert.ok(draft.sections.every(s=>s.id&&s.title&&s.content.length>90));
 assert.match(draft.sections[0].content,/CHƯA PHẢI KẾT QUẢ PHÂN TÍCH AI/);
});
test("ecosystem site registry links only to grounded projects",()=>{
 assert.deepEqual(SITES.map(s=>s.id),["freegames","ideaforge","assets"]);
 assert.equal(SITES[0].url,"https://freegames.fgassets.id.vn/");
 assert.equal(SITES[1].url,"https://ideaforge.fgassets.id.vn/");
  assert.equal(SITES[2].url,"https://assets.fgassets.id.vn/");
 const html=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 assert.match(html,/FG Assets/);
 assert.match(html,/siteGrid/);
 assert.match(html,/id="themeToggle"/);
 assert.match(html,/class="website-list"/);
 assert.doesNotMatch(html,/id="searchInput"/);
 assert.doesNotMatch(html,/id="menuToggle"/);
 assert.doesNotMatch(html,/class="hero"/);
});
test("ecosystem root worker serves homepage, not IdeaForge API",async()=>{
 const seen=[];
 const env={ASSETS:{fetch:async request=>{seen.push(new URL(request.url).pathname);return new Response("ok");}}};
 let result=await hubWorker.fetch(new Request("https://fgassets.id.vn/"),env);
 assert.equal(result.status,200);
 assert.equal(seen[0],"/ecosystem/index.html");
 result=await hubWorker.fetch(new Request("https://fgassets.id.vn/ecosystem/hub.css"),env);
 assert.equal(result.status,200);
 assert.equal(seen[1],"/ecosystem/hub.css");
 result=await hubWorker.fetch(new Request("https://fgassets.id.vn/api/status"),env);
 assert.equal(result.status,404);
});

test("hub resolves homepage aliases without 404",async()=>{
 assert.equal(resolveAssetPath("/"),"/ecosystem/index.html");
 assert.equal(resolveAssetPath("/ecosystem"),"/ecosystem/index.html");
 assert.equal(resolveAssetPath("/ecosystem/"),"/ecosystem/index.html");
 assert.equal(resolveAssetPath("/ecosystem/index.html"),"/ecosystem/index.html");
 assert.equal(resolveAssetPath("/index.html"),"/ecosystem/index.html");
 assert.equal(resolveAssetPath("/favicon.ico"),"/logo.png");
 assert.equal(resolveAssetPath("/ecosystem/hub.css"),"/ecosystem/hub.css");
 assert.equal(resolveAssetPath("/ecosystem/hub.js"),"/ecosystem/hub.js");
 assert.equal(resolveAssetPath("/api/status"),null);
 assert.equal(resolveAssetPath("/no-such-file"),null);
 const seen=[];
 const env={ASSETS:{fetch:async request=>{seen.push(new URL(request.url).pathname);return new Response("homepage",{status:200});}}};
 for(const url of ["/","/index.html","/ecosystem","/ecosystem/","/ecosystem/index.html"]){
  const res=await hubWorker.fetch(new Request("https://fgassets.id.vn"+url),env);
  assert.equal(res.status,200,"Should resolve "+url);
  assert.equal(await res.text(),"homepage");
 }
 assert.deepEqual(seen,Array.from({length:5},()=>"/ecosystem/index.html"));
 const config=JSON.parse(readFileSync(new URL("../wrangler.ecosystem.jsonc",import.meta.url),"utf8"));
 assert.equal(config.assets.html_handling,"none");
 assert.equal(config.name,"fg-assets-hub");
});


test("hub homepage uses a branded hero and a three-site directory",()=>{
 const html=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/ecosystem/hub.css",import.meta.url),"utf8");
 const js=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(html,/FG Assets — Game, tài nguyên và công cụ/);
 assert.doesNotMatch(html,/hệ sinh thái/i);
 assert.match(html,/class="hub-utility"/);
 assert.match(html,/class="landing-hero"/);
 assert.match(html,/class="landing-hero-art"/);
 assert.match(html,/class="landing-cta" href="#siteGrid"/);
 assert.match(html,/Sáng tạo game,/);
 assert.match(html,/id="siteGrid"/);
 assert.match(html,/id="themeToggle"/);
 assert.match(html,/Giao diện sáng/);
 assert.match(html,/href="\/ecosystem\/hub\.css(?:\?v=[\d.]+)?"/);
 assert.match(html,/src="\/ecosystem\/hub\.js(?:\?v=[\d.]+)?"/);
 assert.doesNotMatch(html,/class="hero"|id="about"|id="next"|class="filters"|id="searchInput"/);
 assert.doesNotMatch(html,/primary-nav|mobile-nav|menuToggle|class="hero-art"|section-intro/);
 assert.match(css,/:root\[data-theme="dark"\]/);
 assert.match(css,/--accent: #ee6331/);
 assert.match(css,/@media \(max-width: 470px\)/);
 assert.match(js,/SITES\.map\(createCard\)/);
 assert.match(js,/setTheme/);
 assert.doesNotMatch(js,/searchInput|data-filter|noResults|heroCount/);
 assert.equal(SITES.length,3);
});


test("other websites link to the FG Assets home page",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const top=html.slice(html.indexOf('<header class="topbar">'),html.indexOf('</header>')+9);
 assert.match(top,/Trang chủ/);
 assert.match(top,/https:\/\/fgassets\.id\.vn\//);
 assert.doesNotMatch(html,/href="https:\/\/freegames\.fgassets\.id\.vn\//);
 const hub=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(hub,/site-showcase/);
 assert.match(hub,/site-cover-image/);
 assert.doesNotMatch(hub,/showcase-reel|showcase-game-tile/);
 const css=readFileSync(new URL("../public/ecosystem/hub.css",import.meta.url),"utf8");
 assert.match(css,/\.site-showcase/);
 assert.match(css,/\.website-card:hover/);
});


test("Vertical Flow scrolls cards upward to the selected keyword without changing it",()=>{
 const items=GROUPS[0].items;
 const previous=2,selected=19;
 const first=buildScrollSequence(items,previous,selected,0,()=>.42);
 const third=buildScrollSequence(items,previous,selected,2,()=>.42);
 assert.equal(first.indices[first.startIndex],previous);
 assert.equal(first.indices[first.landingIndex],selected);
 assert.equal(third.indices[third.landingIndex],selected);
 assert.ok(third.landingIndex>first.landingIndex);
 assert.equal(first.indices[first.landingIndex+1],selected+1);
 assert.equal(isValidLanding(2,19,items.length),true);
 assert.equal(isValidLanding(2,items.length,items.length),false);
 const plan=scrollOffsets(78,210,first.startIndex,first.landingIndex);
 assert.ok(plan.end<plan.start);
 assert.ok(plan.distance<-1500);
 assert.equal(plan.start+(first.startIndex+.5)*78,105);
 assert.equal(plan.end+(first.landingIndex+.5)*78,105);
 const frames=verticalKeyframes(plan.start,plan.end);
 assert.equal(frames[0].offset,0);
 assert.equal(frames.at(-1).offset,1);
 assert.ok(frames.every(frame=>frame.transform.startsWith("translate3d(")));
 assert.equal(frames[0].transform,'translate3d(0,'+plan.start.toFixed(3)+'px,0)');
 assert.equal(frames.at(-1).transform,'translate3d(0,'+plan.end.toFixed(3)+'px,0)');
 assert.throws(()=>verticalKeyframes(0,10));
 const reducedCSS=readFileSync(new URL("../public/reel-v4.css",import.meta.url),"utf8");
 assert.match(reducedCSS,/@media\(prefers-reduced-motion:reduce\)/);
});
test("coffee QR and public config exactly match Free Games source Git blobs",()=>{
 const gitBlobSha=bytes=>createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex");
 const qr=readFileSync(new URL("../public/donate/qr.png",import.meta.url));
 const config=readFileSync(new URL("../public/donate/config.json",import.meta.url));
 assert.equal(gitBlobSha(qr),"2fd6f478b92cac7068f70cd6d28c04be2bbb647a");
 assert.equal(gitBlobSha(config),"e22e018e0da03f3f03bc705ccb73b6489b31f03f");
 const values=JSON.parse(config.toString("utf8"));
 assert.equal(values.enabled,true);
 assert.equal(values.qrImage,"/donate/qr.png");
 for(const key of ["bankName","accountHolder","accountNumber","message"])assert.ok(values[key]);
});

test("coffee UI works on both IdeaForge and the ecosystem homepage",()=>{
 for(const path of ["../public/index.html","../public/ecosystem/index.html"]){
  const html=readFileSync(new URL(path,import.meta.url),"utf8");
  assert.equal((html.match(/id="coffee-open"/g)||[]).length,1);
  assert.equal((html.match(/id="coffee-dialog"/g)||[]).length,1);
  assert.match(html,/id="coffee-details"/);
  assert.match(html,/href="\/donate\/coffee.css"/);
  assert.match(html,/src="\/js\/donate.js"/);
 }
 const js=readFileSync(new URL("../public/js/donate.js",import.meta.url),"utf8");
 assert.match(js,/fetch\("\/donate\/config\.json"/);
 assert.match(js,/navigator\.clipboard/);
 assert.match(js,/validImage/);
 const css=readFileSync(new URL("../public/donate/coffee.css",import.meta.url),"utf8");
 assert.match(css,/\.coffee-dialog/);
 assert.match(css,/\.coffee-qr/);
 assert.match(css,/\.coffee-float\.coffee-idea/);
});

test("hub worker explicitly serves original QR and donation code without exposing API",async()=>{
 const paths=["/donate/config.json","/donate/qr.png","/donate/coffee.css","/js/donate.js"];
 for(const p of paths)assert.equal(resolveAssetPath(p),p);
 assert.equal(resolveAssetPath("/donate/unknown.txt"),null);
 const calls=[];
 const env={ASSETS:{fetch:async request=>{calls.push(new URL(request.url).pathname);return new Response("ok");}}};
 for(const path of paths){
  const response=await hubWorker.fetch(new Request("https://fgassets.id.vn"+path),env);
  assert.equal(response.status,200);
 }
 assert.deepEqual(calls,paths);
});

test("coffee dock is compact and theme-matched in IdeaForge and FG Assets Hub",()=>{
 const widget=readFileSync(new URL("../public/donate/coffee-widget.css",import.meta.url),"utf8");
 const idea=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const original=readFileSync(new URL("../public/donate/coffee.css",import.meta.url),"utf8");
 for(const html of [idea,hub]){
  assert.match(html,/href="\/donate\/coffee\.css"/);
  assert.match(html,/href="\/donate\/coffee-widget\.css"/);
  assert.ok(html.indexOf("coffee-widget.css")>html.indexOf("coffee.css"));
  assert.match(html,/id="coffee-open"[^>]+aria-label="Mời cà phê"/);
  assert.match(html,/id="coffee-dialog"/);
  assert.match(html,/src="\/js\/donate\.js"/);
 }
 assert.match(widget,/:root\s*\{/);
 assert.match(widget,/html\[data-theme="dark"\]\s*\{/);
 assert.match(widget,/--coffee-panel-bg:#fffdfa/);
 assert.match(widget,/--coffee-panel-bg:#1d1e22/);
 assert.match(widget,/--coffee-panel-ink:#f2eee9/);
 assert.match(widget,/background:var\(--coffee-panel-bg\)/);
 assert.match(widget,/color:var\(--coffee-panel-ink\)/);
 assert.match(widget,/\.coffee-qr\s*\{/);
 assert.match(widget,/background:#fff/);
 assert.match(widget,/@media\(hover:hover\) and \(pointer:fine\)/);
 assert.match(widget,/@media\(hover:none\),\(pointer:coarse\)/);
 assert.match(widget,/\.coffee-float:hover\s*>\s*span/);
 assert.match(widget,/\.coffee-float:focus-visible/);
 assert.match(widget,/bottom:auto/);
 assert.match(widget,/top:clamp\(118px/);
 assert.match(widget,/\.coffee-float\.coffee-idea/);
 assert.match(original,/\.coffee-dialog/);
 const ideaTheme=readFileSync(new URL("../public/js/theme.js",import.meta.url),"utf8");
 const hubTheme=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(ideaTheme,/root\.dataset\.theme=theme/);
 assert.match(hubTheme,/document\.documentElement\.dataset\.theme=theme/);
});

test("coffee drag-to-edge and persistent snap works on all three websites",async()=>{
 const {closestEdge,dockLocation,storedDock,DOCK_KEY}=await import("../public/js/coffee-dock.js");
 assert.equal(DOCK_KEY,"fg-coffee-dock-v4");
 assert.equal(closestEdge(16,200,900,600),"left");
 assert.equal(closestEdge(852,200,900,600),"right");
 assert.equal(closestEdge(300,14,900,600),"top");
 assert.equal(closestEdge(300,545,900,600),"bottom");
 for(const edge of ["left","right","top","bottom"]){
  const p=dockLocation(edge,.44,900,600,48,12);
  const saved=storedDock(edge,p.x,p.y,900,600,48,12);
  const restored=dockLocation(saved.edge,saved.ratio,900,600,48,12);
  assert.ok(Math.abs(restored.x-p.x)<2);
  assert.ok(Math.abs(restored.y-p.y)<2);
 }
 for(const file of ["../public/index.html","../public/ecosystem/index.html"]){
  const html=readFileSync(new URL(file,import.meta.url),"utf8");
  assert.match(html,/src="\/js\/coffee-dock\.js"/);
  assert.match(html,/href="\/fg-design-system\.css"/);
 }
 const css=readFileSync(new URL("../public/donate/coffee-widget.css",import.meta.url),"utf8");
 assert.match(css,/--coffee-dock-left/);
 assert.match(css,/data-coffee-align="right"/);
 assert.match(css,/data-coffee-dragging="true"/);
});

test("same design language and three synchronized ecosystem cover images",()=>{
 const css=readFileSync(new URL("../public/fg-design-system.css",import.meta.url),"utf8");
 assert.match(css,/Be\+Vietnam\+Pro/);
 assert.match(css,/--fg-radius-card:12px/);
 assert.match(css,/--fg-radius-logo:0px/);
 assert.match(css,/font-style:italic/);
 assert.match(css,/html\[data-site="ideaforge"\]/);
 assert.match(css,/html\[data-site="hub"\]/);
 const idea=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 assert.match(idea,/data-site="ideaforge"/);
 assert.match(hub,/data-site="hub"/);
 const hubcss=readFileSync(new URL("../public/ecosystem/hub.css",import.meta.url),"utf8");
 assert.match(hubcss,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(hubcss,/aspect-ratio:4\/3/);
 assert.match(hubcss,/site-cover-image/);
 assert.match(hubcss,/grid-template-columns:minmax\(0,1fr\)/);
 const hubjs=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(hubjs,/site\.cover/);
 assert.match(hubjs,/card\.append\(showcase,details,outbound\)/);
 const sites=readFileSync(new URL("../public/ecosystem/sites.js",import.meta.url),"utf8");
 assert.match(sites,/cover:"\/ecosystem\/covers\/free-games\.webp"/);
 assert.match(sites,/cover:"\/ecosystem\/covers\/idea-forge\.webp"/);
 assert.match(sites,/cover:"\/ecosystem\/covers\/game-assets\.webp"/);
 assert.equal(SITES.length,3);
 for(const p of ["/fg-design-system.css","/js/coffee-dock.js"]){
  assert.equal(resolveAssetPath(p),p);
 }
});


test("AI generation can coexist with keyword spin and ignores stale concept results",()=>{
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const spinStart=app.indexOf("async function spin(");
 const spinEnd=app.indexOf("function busy(",spinStart);
 const spin=app.slice(spinStart,spinEnd);
 assert.match(spin,/if\(state\.spinning\)return/);
 assert.doesNotMatch(spin,/if\(state\.spinning\|\|state\.working\)return/);
 assert.match(spin,/state\.activeIdeaController\.abort\(\)/);
 assert.match(app,/state\.ideaRevision\+\+/);
 assert.match(app,/revision!==state\.ideaRevision/);
 assert.match(app,/controller\.cancelledBySpin/);
 assert.match(app,/if\(type==="idea"\)state\.activeIdeaController=controller/);
});

test("ecosystem theme buttons use identical live captions and gutters",()=>{
 const css=readFileSync(new URL("../public/fg-design-system.css",import.meta.url),"utf8");
 const idea=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const theme=readFileSync(new URL("../public/js/theme.js",import.meta.url),"utf8");
 const hubjs=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(idea,/class="theme-label">Giao diện sáng/);
 assert.match(hub,/id="themeLabel">Giao diện sáng/);
 assert.match(theme,/label\.textContent=theme==="dark"\?"Giao diện tối":"Giao diện sáng"/);
 assert.match(hubjs,/label\.textContent=theme==="dark"\?"Giao diện tối":"Giao diện sáng"/);
 assert.match(css,/font-style:normal!important/);
 assert.match(css,/--fg-layout-width:1350px/);
 assert.match(css,/--fg-layout-gutter:36px/);
 assert.match(css,/--fg-footer-bg:#111115/);
 assert.match(css,/\.footer\.frame/);
 assert.match(css,/\.topbar-inner,\.shell/);
});

test("coffee dragging starts from compact square, not hover-expanded rect",async()=>{
 const {dragPosition,DOCK_KEY}=await import("../public/js/coffee-dock.js");
 assert.equal(DOCK_KEY,"fg-coffee-dock-v4");
 const unchanged=dragPosition(838,200,750,215,750,215,1000,650,48,14);
 assert.equal(unchanged.x,838);
 const move=dragPosition(838,200,750,215,774,224,1000,650,48,14);
 assert.equal(move.x,862);
 assert.equal(move.y,209);
 const js=readFileSync(new URL("../public/js/coffee-dock.js",import.meta.url),"utf8");
 assert.doesNotMatch(js,/button\.getBoundingClientRect\(/);
 assert.match(js,/originX:origin\.x/);
});

test("GDD requests fall back from overloaded model to lower-cost model",async()=>{
 const original=globalThis.fetch;
 const calls=[];
 globalThis.fetch=async(url)=>{
  calls.push(String(url));
  if(calls.length===1)return new Response(JSON.stringify({error:{message:"overloaded"}}),{status:503});
  const doc={title:"Test GDD",summary:"GDD ready",sections:[{id:"overview",title:"Tổng quan",content:"Mô tả gameplay"}]};
  return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify(doc)}]}}]}),{status:200});
 };
 try{
  const request=new Request("https://local.example/api/gdd",{
   method:"POST",headers:{"origin":"https://local.example","content-type":"application/json"},
   body:JSON.stringify({keywords:getKeywords([0,1,2]),concept:{title:"Prototype"}})
  });
  const response=await worker.fetch(request,{GEMINI_API_KEY:"redacted-key",GEMINI_MODEL:"gemini-3.8-flash"});
  assert.equal(response.status,200);
  const body=await response.json();
  assert.equal(body.result.title,"Test GDD");
  assert.ok(calls[0].includes("/gemini-3.8-flash:generateContent"));
  assert.ok(calls[1].includes("/gemini-3.5-flash-lite:generateContent"));
 }finally{globalThis.fetch=original}
});


test("appearance preference is shared using an opt-in same-site theme cookie",()=>{
 const sync=readFileSync(new URL("../public/js/theme-sync.js",import.meta.url),"utf8");
 const idea=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const theme=readFileSync(new URL("../public/js/theme.js",import.meta.url),"utf8");
 const hubjs=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 assert.match(sync,/fg_ecosystem_theme/);
 assert.match(sync,/Domain=fgassets\.id\.vn/);
 assert.match(sync,/SameSite=Lax/);
 assert.match(sync,/window\.FGEcosystemTheme/);
 assert.match(idea,/src="\/js\/theme-sync\.js"/);
 assert.match(hub,/src="\/js\/theme-sync\.js"/);
 assert.ok(idea.indexOf('src="/js/theme-sync.js"')<idea.indexOf('src="/js/theme.js"'));
 const syncIndex=hub.search(/src="\/js\/theme-sync\.js(?:\?[^"]*)?"/);
 const hubIndex=hub.search(/src="\/ecosystem\/hub\.js(?:\?[^"]*)?"/);
 assert.ok(syncIndex>=0&&hubIndex>=0&&syncIndex<hubIndex);
 assert.match(theme,/FGEcosystemTheme\?\.save\(next\)/);
 assert.match(hubjs,/FGEcosystemTheme\?\.save\(theme\)/);
 assert.equal(resolveAssetPath("/js/theme-sync.js"),"/js/theme-sync.js");
});


test("hub footer uses a right-aligned version instead of an invented slogan",()=>{
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const idea=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 assert.doesNotMatch(hub,/ONE ECOSYSTEM\. DISTINCT IDEAS\./);
 assert.match(hub,/<span class="footer-version">FG&amp;UA <strong>V1\.9\.__FG_HUB_BUILD__<\/strong><\/span>/);
 assert.match(idea,/© IdeaForge · V2\.4\.__FG_IDEA_BUILD__/);
 const css=readFileSync(new URL("../public/fg-design-system.css",import.meta.url),"utf8");
 assert.match(css,/--fg-hero-display-font:"Be Vietnam Pro"/);
 assert.match(css,/html\[data-site="ideaforge"\] \.hero\.hero-clean h1/);
 assert.match(css,/html\[data-site="freegames"\] \.hero \.hero-copy h1/);
 assert.match(css,/font-weight:850/);
 assert.match(css,/font-style:italic!important/);
});


test("AI generation writes every GDD chapter across multiple small requests",async()=>{
 const sections=CHAPTERS.map(([id,title])=>({id,title,content:""}));
 const project={title:"Test Game",gdd:{title:"Test Game",sections}};
 assert.equal(gddBatches(sections).length,4);
 assert.deepEqual(gddBatches(sections).map(x=>x.length),[3,3,3,2]);
 const calls=[],saved=[],progress=[];
 const result=await runGddGeneration({
  project,keywords:getKeywords([0,1,2]),concept:{title:"Test Game"},
  fetcher:async(_url,init)=>{
   const data=JSON.parse(init.body);
   calls.push(data.targets);
   assert.ok(data.targets.length<=3);
   return new Response(JSON.stringify({result:{title:"Test Game",sections:data.targets.map(x=>({
    id:x.id,title:x.title,content:"## Mục tiêu\n- Gameplay quan trọng của "+x.title
   }))}}),{status:200});
  },
  onBatch:({sections:incoming})=>{
   saved.push(...incoming);
   for(const item of incoming){
    const original=project.gdd.sections.find(x=>x.id===item.id);
    original.content=item.content;
   }
  },
  onProgress:x=>progress.push(x)
 });
 assert.equal(calls.length,4);
 assert.equal(result.done,11);
 assert.equal(result.total,11);
 assert.equal(result.failed.length,0);
 assert.equal(saved.length,11);
 assert.ok(sections.every(x=>x.content.startsWith("## Mục tiêu")));
 assert.equal(progress.at(-1).done,11);
});

test("GDD background batches preserve successful chapters if a later batch fails",async()=>{
 const sections=CHAPTERS.map(([id,title])=>({id,title,content:""}));
 const result=await runGddGeneration({
  project:{gdd:{sections}},keywords:getKeywords([0,1,2]),concept:{},
  fetcher:async(_url,init)=>{
   const data=JSON.parse(init.body);
   if(data.targets[0]?.id===CHAPTERS[3][0])return new Response(JSON.stringify({error:"Gemini 503"}),{status:503});
   return new Response(JSON.stringify({result:{sections:data.targets.map(x=>({...x,content:"Nội dung "+x.title}))}}),{status:200});
  },
  onBatch:({sections:incoming})=>{
   for(const item of incoming)sections.find(x=>x.id===item.id).content=item.content;
  }
 });
 assert.equal(result.done,8);
 assert.equal(result.failed.length,3);
 assert.equal(sections.filter(x=>x.content).length,8);
});

test("blank GDD can be reviewed by AI as a planning checklist",()=>{
 const empty=CHAPTERS.map(([id,title])=>({id,title,content:""}));
 const text=prompt("review",{title:"Untitled",sections:empty});
 assert.match(text,/GDD TRỐNG/);
 assert.match(text,/quy tắc|cần điền/);
 assert.match(text,/recommendations/);
 const group=prompt("gdd",{keywords:getKeywords([0,1,2]),concept:{title:"Game"},
  targets:CHAPTERS.slice(0,3).map(([id,title,hint])=>({id,title,hint}))});
 assert.match(group,/CHỈ TẠO ĐÚNG 3 CHƯƠNG/);
 assert.match(group,/220-360 từ/);
 assert.ok(group.includes(CHAPTERS[0][0]));
});

test("GDD cover has editable metadata, default console icon and optional PNG upload",()=>{
 const normalized=normalizeCover({author:"Gia Phú",team:"Studio",version:"2.0",date:"2026-11-21",
  logoData:"data:image/png;base64,aGVsbG8="});
 assert.equal(normalized.author,"Gia Phú");
 assert.equal(normalized.version,"2.0");
 assert.ok(normalized.logoData.startsWith("data:image/png;base64,"));
 assert.equal(normalizeCover({logoData:"javascript:alert(1)"}).logoData,"");
 assert.equal(coverRows(normalized).length,6);
 assert.match(DEFAULT_GAMEPAD_URI,/gamepad|svg/);
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 for(const id of ["gddChooseLogo","gddResetLogo","gddCoverLogoFile","gddPagesPreview","gddFormatToolbar"]){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 const page=readFileSync(new URL("../public/js/gdd-document.js",import.meta.url),"utf8");
 assert.match(page,/gdd-cover-sheet/);
 assert.match(page,/gdd-sheet-header/);
 assert.match(page,/gdd-sheet-footer/);
 assert.match(page,/String\(number\)\.padStart\(2,"0"\)/);
 assert.match(page,/GAME DESIGN DOCUMENT - /);
 assert.equal(GDD_FOOTER_URL,"https://ideaforge.fgassets.id.vn");
});

test("print and in-app preview share A4 layout and keep all paragraphs",()=>{
 const css=readFileSync(new URL("../public/gdd-pages.css",import.meta.url),"utf8");
 assert.match(css,/width:210mm;height:297mm/);
 assert.match(css,/@page\{size:A4;margin:0\}/);
 assert.match(css,/\.gdd-cover-sheet/);
 assert.match(css,/\.gdd-sheet-footer/);
 const blocks=contentBlocks("## Hệ thống\n- Phần tử 1\n1. Bước đầu\nMô tả gameplay");
 assert.deepEqual(blocks.map(x=>x.tag),["h3","p","p","p"]);
 assert.equal(blocks[1].kind,"bullet");
 const printable=fullPrintHTML({title:"Demo",gdd:{title:"Demo"}},'<section class="gdd-sheet">Nội dung</section>');
 assert.match(printable,/gdd-pages\.css/);
 assert.match(printable,/Nội dung/);
 assert.doesNotMatch(printable,/<script>/);
 assert.match(printable,/gdd-print-pages/);
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.doesNotMatch(app,/windowRef\.addEventListener\("load"/);
 assert.match(app,/createGddPDF\(target/);
 assert.doesNotMatch(app,/(?:windowRef|printTab)\.print\(\)/);
 assert.match(printable,/Be\+Vietnam\+Pro/);
});

test("DOCX has cover, editable logo, running header/footer and page field",async()=>{
 const project={title:"Demo",gdd:{title:"Demo",cover:{author:"Tester",team:"Game team",version:"1.2"},
  sections:[{id:"overview",title:"Tổng quan",content:"## Loop\n- Nhiệm vụ đầu tiên"}]}};
 const doc=createDocx(project);
 const bytes=new Uint8Array(await doc.arrayBuffer());
 const all=new TextDecoder().decode(bytes);
 assert.match(all,/word\/header1\.xml/);
 assert.match(all,/word\/footer1\.xml/);
 assert.match(all,/word\/media\/cover\.png/);
 assert.match(all,/GAME DESIGN DOCUMENT - Demo/);
 assert.match(all,/IdeaForge - ideaforge\.fgassets\.id\.vn/);
 assert.match(all,/w:titlePg/);
 assert.match(all,/w:pgNumType w:start="0"/);
 assert.match(all,/w:fldSimple w:instr="PAGE"/);
 assert.match(all,/Game team/);
 assert.match(all,/Tổng quan/);
 assert.match(documentXML(project),/w:headerReference/);
 assert.match(headerXML(project),/GAME DESIGN DOCUMENT - Demo/);
 assert.match(footerXML(),/PAGE/);
});

test("GDD generation no longer locks other UI actions and print persists the cover",()=>{
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(app,/runGddGeneration\(\{/);
 assert.match(app,/state\.gddJob=job/);
 assert.match(app,/onBatch:/);
 assert.match(app,/onProgress:/);
 assert.match(app,/document\.activeElement\?\.closest/);
 assert.match(app,/createGddPDF\(target/);
 assert.match(app,/renderGddPages\(p,target\)/);
 assert.match(app,/cover:normalizeCover\(p\.gdd\.cover\)/);
 assert.match(app,/bindGddInlinePages/);
});


test("three ecosystem homepage cards ship their own local 4:3 WebP covers",async()=>{
 const [freegames,ideaforge,assets]=SITES;
 assert.deepEqual(SITES.map(x=>x.id),["freegames","ideaforge","assets"]);
 assert.equal(freegames.cover,"/ecosystem/covers/free-games.webp");
 assert.equal(ideaforge.cover,"/ecosystem/covers/idea-forge.webp");
 assert.equal(assets.cover,"/ecosystem/covers/game-assets.webp");
 const css=readFileSync(new URL("../public/ecosystem/hub.css",import.meta.url),"utf8");
 const js=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");
 const guide=readFileSync(new URL("../public/ecosystem/covers/README.md",import.meta.url),"utf8");
 assert.match(css,/aspect-ratio:4\/3/);
 assert.match(css,/\.site-cover-image\s*\{/);
 assert.match(css,/object-fit:cover/);
 assert.match(js,/image\.addEventListener\("error",\(\)=>\{image\.remove\(\);showcase\.classList\.add\("cover-missing"\);\}/);
 assert.match(js,/showcase\.classList\.add\("has-image"\)/);
 for(const file of ["free-games.webp","idea-forge.webp","game-assets.webp"]){
  const path="/ecosystem/covers/"+file;
  assert.equal(resolveAssetPath(path),path);
  assert.ok(guide.includes(file));
  assert.ok(statSync(new URL("../public"+path,import.meta.url)).size>1024,"Cover must exist: "+file);
  const requests=[];
  const env={ASSETS:{fetch:async request=>{requests.push(new URL(request.url).pathname);return new Response("WEBP",{status:200});}}};
  const response=await hubWorker.fetch(new Request("https://fgassets.id.vn"+path),env);
  assert.equal(response.status,200);
  assert.deepEqual(requests,[path]);
 }
 assert.equal(resolveAssetPath("/ecosystem/covers/README.md"),null);
});


test("three published IdeaForge banners load and crossfade automatically without an uploader",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const js=readFileSync(new URL("../public/js/idea-banners.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/idea-banners.css",import.meta.url),"utf8");
 assert.match(html,/id="ideaBannerLayer"/);
 assert.doesNotMatch(html,/ideaBannerManage|ideaBannerPanel|data-banner-slot|QUẢN LÝ BANNER/);
 for(const file of ["idea-01.png","idea-02.png","idea-03.png"]){
  assert.ok(js.includes("/banners/"+file));
  const path=new URL("../public/banners/"+file,import.meta.url);
  assert.ok(statSync(path).size>1024,"Public banner must exist: "+file);
 }
 assert.match(js,/Promise\.all\(BANNER_PATHS\.map\(imageReady\)\)/);
 assert.match(js,/setInterval/);
 assert.match(js,/7400/);
 assert.match(css,/\.idea-banner-frame\.is-visible/);
 assert.doesNotMatch(js,/indexedDB|ideaBannerPanel|ideaBannerManage/);
});

test("GDD Studio is one inline-editable A4 document, not a separate preview and input",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const body=html.slice(html.indexOf('id="studioView"'));
 const css=readFileSync(new URL("../public/gdd-v21.css",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.ok(body.indexOf('id="gddFormatToolbar"')<body.indexOf('id="gddPagesPreview"'));
 assert.doesNotMatch(body,/id="gddEditorPanel"|id="gddCoverSettings"|id="chapterEditor"|BẢN XEM TRƯỚC A4/);
 assert.match(body,/SOẠN TRỰC TIẾP TRÊN TRANG A4/);
 assert.match(body,/gdd-document-editor/);
 assert.match(body,/id="gddCoverLogoFile"/);
 assert.match(body,/id="gddChooseLogo"/);
 assert.match(body,/id="gddResetLogo"/);
 assert.doesNotMatch(body,/id="gddPagesPreview"[^>]*hidden/);
 assert.match(css,/gdd-cover-sheet/);
 assert.match(css,/text-align:center/);
 assert.match(app,/target\.hidden=false;\s*const result=renderGddPages/);
 assert.match(app,/bindGddInlinePages/);
});

test("print generation creates a real multipage PDF from the on-screen A4 sheets",async()=>{
 const calls=[];
 class MockPdf{
  constructor(opts){calls.push(["init",opts])}
  addPage(...args){calls.push(["addPage",...args])}
  addImage(...args){calls.push(["image",...args])}
  output(type){assert.equal(type,"arraybuffer");return new Uint8Array([37,80,68,70,45,49,46,55]).buffer}
 }
 const pages=Array.from({length:3},()=>({style:{zoom:".5"}}));
 const root={querySelectorAll:()=>pages,ownerDocument:{fonts:{ready:Promise.resolve()}}};
 const blob=await createGddPDF(root,{
  PDF:MockPdf,
  rasterize:async p=>{
   calls.push(["render",p.style.zoom]);
   return {toDataURL:()=>("data:image/jpeg;base64,aGVsbG8="),width:100,height:100};
  }
 });
 assert.equal(blob.type,"application/pdf");
 assert.equal(blob.size,8);
 assert.equal(calls.filter(x=>x[0]==="image").length,3);
 assert.equal(calls.filter(x=>x[0]==="addPage").length,2);
 assert.ok(calls.filter(x=>x[0]==="image").every(x=>x[3]===0&&x[4]===0&&x[5]===210&&x[6]===297));
 assert.deepEqual(pages.map(x=>x.style.zoom),[".5",".5",".5"]);
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(app,/window\.open\(url,"_blank"\)/);
 assert.match(app,/beginGddPdfExport\(\)/);
 assert.match(app,/updateGddPdfProgress\(page,total\)/);
 assert.doesNotMatch(app,/window\.open\("","_blank"\)/);
 assert.doesNotMatch(app,/windowRef\.document\.write\(/);
 assert.match(app,/download\(pdf,filename\)/);
 assert.match(app,/window\.URL|URL\.createObjectURL/);
});

test("chapter continuation behaves like Word and does not repeat the chapter heading",()=>{
 const page=readFileSync(new URL("../public/js/gdd-document.js",import.meta.url),"utf8");
 const start=page.indexOf("const continuation=()=>{");
 const end=page.indexOf("const rich=section.html",start);
 assert.ok(start>=0&&end>start);
 const continuation=page.slice(start,end);
 assert.match(continuation,/dataset\.chapterContinuation="true"/);
 assert.doesNotMatch(continuation,/heading\(/);
 assert.doesNotMatch(page,/gdd-chapter-continued|\(tiếp\)/);
 assert.match(page,/Like Word, a chapter heading appears only at the start of the chapter/);
});
test("FG Assets header logo and wordmark have no hover animation or color change",()=>{
 const css=readFileSync(new URL("../public/ecosystem/hub.css",import.meta.url),"utf8");
 assert.doesNotMatch(css,/\.brand:hover/);
 assert.doesNotMatch(css,/\.brand-logo\s*\{\s*transition:/);
});
test("GDD and ecosystem cache-bust the changed editor modules and styles",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const hub=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(html,/src="\/js\/app\.js\?v=2\.4\.2(?:&amp;rev=\d+)?"/);
 assert.match(html,/href="\/gdd-richtext\.css\?v=2\.4\.2(?:&amp;rev=\d+)?"/);
 assert.match(hub,/href="\/ecosystem\/hub\.css\?v=2\.4\.8"/);
 assert.match(app,/from "\.\/gdd-document\.js\?v=2\.4\.2"/);
});
test("PDF progress overlay exists and provides a popup-blocked fallback",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");
 for(const id of ["gddExportOverlay","gddExportTitle","gddExportMessage","gddExportProgressBar","gddExportProgressText","gddExportOpen","gddExportDownload","gddExportClose"])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(app,/setGddPdfOverlay/);
 assert.match(app,/openPendingGddPdf/);
 assert.match(app,/downloadPendingGddPdf/);
 assert.match(app,/Tài liệu đã được kết xuất hoàn tất/);
 assert.match(css,/\.gdd-export-overlay/);
 assert.match(css,/\.gdd-export-progress/);
});
test("cover: centered console logo, GAME DESIGN DOCUMENT then game name, project members; no running header/footer",()=>{
 const src=readFileSync(new URL("../public/js/gdd-document.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-v21.css",import.meta.url),"utf8");
 assert.match(src,/const label=element\(doc,"h2","gdd-cover-type",cover\.documentLabel\)/);
 assert.match(src,/const title=element\(doc,"h1","gdd-cover-title"/);
 assert.match(src,/page\.append\(credit,logo,label,title,details\)/);
 assert.match(src,/gamepad|Game controller|tay cầm console/i);
 assert.match(src,/Thành viên dự án/);
 assert.match(css,/align-items:center;text-align:center/);
 const start=src.indexOf("export function buildCover");
 const finish=src.indexOf("function addTextNode",start);
 const cover=src.slice(start,finish);
 assert.doesNotMatch(cover,/gdd-sheet-header|gdd-sheet-footer|gdd-page-number/);
 assert.doesNotMatch(cover,/gdd-cover-stamp|gdd-cover-eyebrow/);
 const footerStart=src.indexOf("function makePage");
 const footerEnd=src.indexOf("function overflow");
 const page=src.slice(footerStart,footerEnd);
 assert.match(page,/GAME DESIGN DOCUMENT - /);
 assert.match(page,/gdd-sheet-footer/);
 assert.match(page,/gdd-page-number/);
 assert.match(page,/IdeaForge - ideaforge\.fgassets\.id\.vn/);
 const word=readFileSync(new URL("../public/js/docx.js",import.meta.url),"utf8");
 assert.match(word,/w:titlePg/);
 assert.match(word,/Thành viên dự án/);
 assert.match(word,/w:jc w:val="center"/);
 assert.match(word,/IdeaForge - ideaforge\.fgassets/);
});



test("Word export has valid ZIP central headers, aligned cover metadata and aspect-preserving image",async()=>{
 const p={title:"Puzzle Adventure",gdd:{title:"Puzzle Adventure",
  cover:{author:"Gia Phú",members:"Gia Phú\nDr.Doom\nMr.Beast",
   labels:{author:"Chủ dự án",members:"Thành viên"},
   logoWidth:60,styles:{title:{fontSize:64,color:"#e45727"},members:{fontSize:22}}},
  pageDecor:{header:"Tiêu đề tùy chỉnh",footer:"Footer tùy chỉnh"},
  sections:[{id:"overview",title:"Tổng quan",content:"Game design document"}]}};
 const zip=new Uint8Array(await createDocx(p).arrayBuffer());
 const data=new DataView(zip.buffer);
 let central=0;
 for(let i=0;i<=zip.length-46;i++){
  if(data.getUint32(i,true)!==0x02014b50)continue;
  central++;
  assert.equal(data.getUint16(i+6,true),20,"ZIP version required must be 2.0");
  assert.equal(data.getUint16(i+8,true),0x800,"ZIP flags must be at offset 8");
  assert.equal(data.getUint16(i+10,true),0,"ZIP uses stored files");
 }
 assert.equal(central,8,"DOCX package should contain eight OOXML entries");
 const xml=documentXML(p);
 assert.match(xml,/<w:tbl>/);
 assert.match(xml,/Chủ dự án/);
 assert.match(xml,/Thành viên/);
 assert.match(xml,/<w:br\/>/);
 assert.match(xml,/<w:sz w:val="96"\/>/);
 const ext=xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/);
 assert.ok(ext,"Cover image must include a size");
 assert.ok(+ext[1]>0&&+ext[2]>0);
 assert.match(headerXML(p),/Tiêu đề tùy chỉnh/);
 assert.match(footerXML(p),/Footer tùy chỉnh/);
});
test("All GDD paper elements support editing and the toolbar stays below site header",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");
 const editor=readFileSync(new URL("../public/js/gdd-inline-editor.js",import.meta.url),"utf8");
 const toolbar=readFileSync(new URL("../public/js/gdd-richtext.js",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(css,/#gddFormatToolbar\s*\{[\s\S]*?top:80px/);
 assert.match(css,/\.gdd-ai-rail\s*\{/);
 assert.match(html,/id="gddLogoSize"/);
 assert.match(html,/id="aiRefine"/);
 assert.match(html,/id="aiReview"/);
 assert.match(editor,/data-gdd-header/);
 assert.match(editor,/data-gdd-footer/);
 assert.match(editor,/data-gdd-cover-label/);
 assert.match(editor,/event\.key!=="Tab"/);
 assert.match(toolbar,/getComputedStyle/);
 assert.match(toolbar,/selectionchange/);
 assert.match(toolbar,/formattingRoot\(editor,"fontSize"/);
 assert.match(app,/page\.gdd\.cover\.styles\.title/);
 assert.match(app,/updatePageDecoration/);
});
test("GDD AI diagnostics run on the Worker rather than being displayed in the editor",()=>{
 const worker=readFileSync(new URL("../src/index.js",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 assert.match(worker,/Cloudflare Worker logs|Cloudflare-only diagnostic/);
 assert.match(worker,/aiLog\("response"/);
 assert.doesNotMatch(app,/console\.log\("IdeaForge AI"/);
 assert.match(worker,/thinkingLevel:type==="gdd"\?"medium":"low"/);
});
test("GDD V2.2 has accessible rich text controls and matching Word/PDF typography",()=>{
 const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");
 const page=readFileSync(new URL("../public/js/gdd-document.js",import.meta.url),"utf8");
 const word=readFileSync(new URL("../public/js/docx-rich.js",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const toolbar=readFileSync(new URL("../public/js/gdd-richtext.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");
 assert.doesNotMatch(html,/DESIGNED FOR GAME MAKERS · V1\.7\.0/);
 assert.match(html,/id="gddFormatToolbar"/);
 for(const cmd of ["bold","italic","underline","strikeThrough","justifyLeft","justifyCenter","justifyRight","justifyFull","insertUnorderedList","insertOrderedList","removeFormat","undo","redo"])
  assert.match(html,new RegExp('data-command="'+cmd+'"'));
 for(const field of ["font","size","color","highlight"])assert.match(html,new RegExp('data-rich="'+field+'"'));
 assert.doesNotMatch(html,/aria-controls="gddEditorPanel"|id="toggleGddPreview"/);
 assert.match(app,/chapter\.html=content\.html/);
 assert.match(app,/initGddRichToolbar/);
 assert.match(app,/collectGddPageContent/);
 assert.match(page,/Trình soạn GDD bởi IdeaForge/);
 assert.match(page,/gdd-footer-brand/);
 assert.match(page,/IdeaForge - ideaforge\.fgassets\.id\.vn/);
 assert.match(word,/w:jc/);
 assert.match(word,/w:rPr/);
 assert.match(css,/gdd-rich-editor/);
 assert.match(toolbar,/sanitizeRichHTML/);
});
test("PDF exporter ships both required scripts with every Worker deploy",()=>{
 const workflow=readFileSync(new URL("../../../.github/workflows/deploy-ecosystem.yml",import.meta.url),"utf8");
 const oneOff=readFileSync(new URL("../../../.github/workflows/activate-ideaforge-v211.yml",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const pdf=readFileSync(new URL("../public/js/gdd-pdf.js",import.meta.url),"utf8");
 assert.match(workflow,/Bundle PDF libraries into deployed static assets/);
 assert.match(workflow,/run: npm run vendor/);
 assert.match(oneOff,/run: npm run vendor/);
 assert.match(oneOff,/PDF_LIBRARY_OK/);
 assert.match(pdf,/ensureGddPdfLibraries/);
 assert.match(app,/await ensureGddPdfLibraries\(\)/);
 assert.match(pdf,/html2canvas\.min\.js/);
 assert.match(pdf,/jspdf\.umd\.min\.js/);
});


test("each GDD page supports direct editing of cover metadata and every chapter",()=>{
 const body=readFileSync(new URL("../public/js/gdd-document.js",import.meta.url),"utf8");
 const edit=readFileSync(new URL("../public/js/gdd-inline-editor.js",import.meta.url),"utf8");
 const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");
 const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");
 assert.match(body,/page\.node\.dataset\.chapterIndex=String\(i\)/);
 assert.match(body,/title\.dataset\.gddTitle/);
 assert.match(body,/field\.dataset\.gddCover/);
 assert.match(body,/name\.dataset\.chapterTitle/);
 assert.match(edit,/text\.contentEditable="true"/);
 assert.match(edit,/coverTitle\.contentEditable="true"/);
 assert.match(edit,/field\.contentEditable="true"/);
 assert.match(edit,/title\.contentEditable="true"/);
 assert.match(edit,/captureGddCaret/);
 assert.match(edit,/restoreGddCaret/);
 assert.match(app,/saveChapter\(index\)/);
 assert.match(app,/switchChapter\(i\)/);
 assert.match(app,/scrollIntoView/);
 assert.doesNotMatch(app,/gddEditorPanel|gddPreview|toggleGddPreview|chapterEditor/);
 assert.match(css,/gdd-document-editor/);
});

test("free-form brief allows zero or partial keywords and reaches GDD",()=>{const rawIdea="Quán cà phê trên tàu vũ trụ";assert.ok(prompt("idea",{rawIdea,keywords:[]}).includes(rawIdea));assert.ok(prompt("idea",{rawIdea,keywords:[{group:"twist",en:"Zero gravity",vi:"Không trọng lực"}]}).includes("Zero gravity"));assert.ok(prompt("gdd",{keywords:[],concept:{title:"Cafe",rawIdea}}).includes(rawIdea));assert.throws(()=>prompt("idea",{rawIdea:" ",keywords:[]}));});

test("hub serves the canonical IdeaForge link and refreshes its registry",()=>{const html=readFileSync(new URL("../public/ecosystem/index.html",import.meta.url),"utf8");const js=readFileSync(new URL("../public/ecosystem/hub.js",import.meta.url),"utf8");assert.equal(SITES.find(s=>s.id==="ideaforge").url,"https://ideaforge.fgassets.id.vn/");assert.ok(html.includes('href="https://ideaforge.fgassets.id.vn/"'));assert.match(html,/hub\.js\?v=2\.4\.9/);assert.match(js,/sites\.js\?v=2\.4\.9/);});

test("one manual concept mode replaces duplicate free idea controls",()=>{const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");const app=readFileSync(new URL("../public/js/app.js",import.meta.url),"utf8");assert.doesNotMatch(html,/id="freeIdeaMode"|id="editSpinKeywords"/);assert.doesNotMatch(app,/\$\("freeIdeaMode"\)|\$\("editSpinKeywords"\)/);assert.match(html,/id="keywordModeManual"/);assert.match(html,/id="rawIdea"/);});
test("refine recovers from Gemini HTTP 400 with compatible config",async()=>{const original=globalThis.fetch;const calls=[];globalThis.fetch=async(url,opts)=>{calls.push(JSON.parse(opts.body));if(calls.length===1)return new Response(JSON.stringify({error:{status:"INVALID_ARGUMENT"}}),{status:400});return new Response(JSON.stringify({candidates:[{content:{parts:[{text:JSON.stringify({content:"Chương đã sửa",note:"Đã bổ sung"})}]}}]}),{status:200});};try{const request=new Request("https://local.example/api/refine",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({title:"Gameplay",projectTitle:"Game",content:"Nội dung gốc",instructions:"Sửa gameplay"})});const response=await worker.fetch(request,{GEMINI_API_KEY:"test-key"});assert.equal(response.status,200);assert.equal((await response.json()).result.content,"Chương đã sửa");assert.ok(calls[0].generationConfig.thinkingConfig);assert.equal(calls[1].generationConfig.thinkingConfig,undefined);}finally{globalThis.fetch=original;}});

test("GDD workspace opens saved documents and supports multi-chapter AI edits",()=>{const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8");assert.match(html,/id="openGdd"/);const sections=[{id:"a",title:"Gameplay",content:"single player"},{id:"b",title:"Technical",content:"offline"}];const request=prompt("edit-gdd",{title:"Game",instructions:"Co-op",sections});assert.ok(request.includes("single player")&&request.includes("offline"));const result=normalize("edit-gdd",{note:"Co-op",changes:[{id:"a",content:"Multiplayer"},{id:"b",content:"Networking"}]});assert.equal(result.changes.length,2);assert.throws(()=>normalize("edit-gdd",{changes:[{id:"a",content:"x"},{id:"a",content:"y"}]}));});

test("AI progress and minimized chip stack above GDD formatting, below confirmation dialogs",()=>{const css=readFileSync(new URL("../public/gdd-richtext.css",import.meta.url),"utf8");const layers=Object.fromEntries([...css.matchAll(/--gdd-layer-([a-z-]+):(\d+)/g)].map(m=>[m[1],Number(m[2])]));assert.ok(layers.toolbar<layers["ai-chip"]&&layers["ai-chip"]<layers["ai-progress"]&&layers["ai-progress"]<layers.dialog);assert.match(css,/#operationPanel\{z-index:var\(--gdd-layer-ai-progress\)/);assert.match(css,/#operationChip\{z-index:var\(--gdd-layer-ai-chip\)/);assert.match(css,/#gddFormatToolbar\{z-index:var\(--gdd-layer-toolbar\)/);});
