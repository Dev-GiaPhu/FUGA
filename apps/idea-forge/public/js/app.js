import {GROUPS,diversePick,validSelection,getKeywords} from "./keywords.js";
import {manualKeywordsFromValues,validProjectKeywords,keywordValues,sameKeywordValues} from "./manual-keywords.js?v=2.4.2";
import {generateOfflineConcept,generateOfflineGdd} from "./offline-engine.js";
import {createDocx} from "./docx.js?v=2.4.2";
import {createGddPDF,ensureGddPdfLibraries} from "./gdd-pdf.js?v=2.4.2";
import {initGddRichToolbar,sanitizeRichHTML} from "./gdd-richtext.js?v=2.4.2";
import {bindGddInlinePages,collectGddPageContent,captureGddCaret,restoreGddCaret} from "./gdd-inline-editor.js?v=2.4.2";
import {runGddGeneration} from "./gdd-workflow.js?v=2.4.2";
import {renderGddPages,fullPrintHTML,normalizeCover,EMPTY_COVER,DEFAULT_GAMEPAD_URI,coverRows} from "./gdd-document.js?v=2.4.2";
import {icon,applyIcons} from "./icons.js";
import {resetRotor,spinRotor} from "./reel-engine.js";
const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const STORE="fg-idea-forge-projects-v1";
const CHAPTERS=[["overview","Tổng quan","Ý tưởng tổng quát, tầm nhìn, đối tượng người chơi."],["gameplay","Gameplay cốt lõi","Core loop, thao tác và cảm giác chơi."],["mechanics","Cơ chế gameplay","Quy tắc, điều khiển, các hệ thống tương tác."],["progression","Tiến trình","Khó dần, nâng cấp và phần thưởng."],["world","Thế giới & cốt truyện","Bối cảnh, sự kiện, nhân vật."],["levels","Thiết kế màn chơi","Cấu trúc và nhịp trải nghiệm."],["art","Hình ảnh & giao diện","Art direction, camera, UI, UX."],["audio","Âm thanh","Nhạc nền, SFX và phản hồi."],["technical","Kỹ thuật","Nền tảng, engine và hệ thống."],["production","Kế hoạch sản xuất","MVP, milestone, phạm vi và rủi ro."],["testing","Kiểm thử","Test, tiêu chí chấp nhận và playtest."]];
const state={selection:[0,1,2],keywordMode:"spin",manualKeywords:["","",""],studioKeywordsProjectId:null,locks:[false,false,false],recentPicks:[[],[],[]],lastAiError:"",spinCount:0,spinning:false,concept:null,ideaProjectId:null,projectId:null,chapterIndex:0,projects:[],toastTimer:null,saveTimer:null,modalAction:null,modalResolver:null,operationTimer:null,operationStart:0,operationHidden:false,aiReady:false,working:false,ideaRevision:0,activeIdeaController:null,gddJob:null,activeSheetEditor:null,dirtyChapters:new Set(),paginateTimer:null,gddPdfUrl:null,gddPdfBlob:null,gddPdfFilename:""};
function uid(){return typeof crypto!=="undefined"&&crypto.randomUUID?crypto.randomUUID():"fg-"+Date.now()+"-"+Math.floor(Math.random()*100000);}
function read(){try{const data=JSON.parse(localStorage.getItem(STORE)||"[]");return Array.isArray(data)?data.filter(v=>v&&typeof v==="object"&&typeof v.id==="string").slice(0,200):[];}catch{return []}}
function persist(){try{localStorage.setItem(STORE,JSON.stringify(state.projects));$("saveStatus").textContent="ĐÃ LƯU";return true;}catch{notify("Bộ nhớ trình duyệt đã đầy. Hãy xuất bản sao lưu ngay.","error");$("saveStatus").textContent="LỖI LƯU";return false;}}
function toastText(v){return String(v||"").slice(0,300);}
function notify(message,kind="ok"){const box=$("toast");box.textContent=toastText(message);box.className="toast"+(kind==="error"?" error":"");box.hidden=false;clearTimeout(state.toastTimer);state.toastTimer=setTimeout(()=>box.hidden=true,4600);}
function showModal(title,html,action=null,confirmText="Xác nhận"){
 state.modalAction=action;
 $("modalTitle").textContent=title;
 $("modalBody").innerHTML=html;
 $("modalConfirm").hidden=!action;
 $("modalConfirm").lastChild.textContent=confirmText;
 $("modal").hidden=false;
 document.body.classList.add("if-modal-open");
}
function closeModal(){
 $("modal").hidden=true;document.body.classList.remove("if-modal-open");
 state.modalAction=null;
 if(state.modalResolver){const callback=state.modalResolver;state.modalResolver=null;callback(null);}
}
function askText(title,label,value="",options={}){
 return new Promise(resolve=>{
  const multiline=!!options.multiline;
  const field=multiline?'<textarea id="ifModalField" class="form-textarea" rows="6" maxlength="1200" placeholder="'+escapeHTML(options.placeholder||"Nhập yêu cầu...")+'">'+escapeHTML(value)+'</textarea>':'<input id="ifModalField" class="form-input" maxlength="110" value="'+escapeHTML(value)+'" placeholder="'+escapeHTML(options.placeholder||"Nhập tên...")+'">';
  const presets=Array.isArray(options.presets)&&options.presets.length?'<div class="form-presets">'+options.presets.map((p,i)=>'<button type="button" class="form-preset" data-preset="'+i+'">'+escapeHTML(p)+'</button>').join("")+'</div>':"";
  const html='<label class="form-label" for="ifModalField">'+icon("pencil")+escapeHTML(label)+'</label>'+field+presets+'<p class="form-hint">'+escapeHTML(options.hint||"Nội dung của bạn chỉ được sử dụng cho thao tác này.")+'</p>';
  state.modalResolver=resolve;
  showModal(title,html,()=>{
   const text=$("ifModalField")?.value??"";
   const done=state.modalResolver;state.modalResolver=null;if(done)done(text);
  },options.confirmText||"Áp dụng");
  $("modalBody").querySelectorAll("[data-preset]").forEach(button=>button.addEventListener("click",()=>{
    const text=options.presets[Number(button.dataset.preset)]||"";
    const input=$("ifModalField");if(input){input.value=text;input.focus();}
  }));
  requestAnimationFrame(()=>$("ifModalField")?.focus());
 });
}
function askConfirm(title,message,confirmText="Tiếp tục"){
 return new Promise(resolve=>{
  state.modalResolver=resolve;
  showModal(title,'<div class="form-preview">'+icon("alert-circle")+escapeHTML(message)+'</div>',()=>{
    const done=state.modalResolver;state.modalResolver=null;if(done)done(true);
  },confirmText);
 });
}
function currentProject(){return state.projects.find(p=>p.id===state.projectId)||null;}
function now(){return new Date().toISOString();}
function formatDate(value){try{return new Intl.DateTimeFormat("vi-VN",{dateStyle:"medium"}).format(new Date(value));}catch{return "—";}}
function setView(view){for(const id of ["forge","library","studio"]){$(id+"View").classList.toggle("active",id===view);document.querySelectorAll('[data-view="'+id+'"]').forEach(b=>b.classList.toggle("active",b.classList.contains("nav-link")&&id===view));}document.querySelector(".nav").classList.remove("mobile-open");$("menuToggle").setAttribute("aria-expanded","false");if(view==="library")renderLibrary();if(view==="studio")renderStudio();window.scrollTo({top:0,behavior:"smooth"});}
function syncReels(){
 for(let i=0;i<3;i++){
  const g=GROUPS[i],index=state.selection[i],items=g.items;
  $("word"+i).textContent=items[index][0];
  $("prev"+i).textContent=items[(index-1+items.length)%items.length][0];
  $("next"+i).textContent=items[(index+1)%items.length][0];
  const reel=document.querySelector('.reel[data-index="'+i+'"]');
  reel.classList.toggle("locked",state.locks[i]);
  const lock=reel.querySelector(".lock-btn");
  lock.innerHTML=icon(state.locks[i]?"lock":"lock-open")+(state.locks[i]?"LOCKED":"LOCK");
  lock.setAttribute("aria-pressed",String(state.locks[i]));
 }
 $("spinCount").textContent="SPINS / "+String(state.spinCount).padStart(3,"0");
 for(let i=0;i<3;i++)resetRotor(i,GROUPS[i].items,state.selection[i]);
 if($("keywordCount"))$("keywordCount").textContent=GROUPS.reduce((sum,g)=>sum+g.items.length,0)+" TỪ KHÓA EN / VI";
}
function getManualFieldValues(){
 return [...document.querySelectorAll("[data-manual-keyword]")]
  .sort((a,b)=>Number(a.dataset.manualKeyword)-Number(b.dataset.manualKeyword))
  .map(field=>field.value);
}
function rawIdea(){return $("rawIdea").value.trim();}
function briefKeywords(values){return values.flatMap((value,i)=>{
 const term=String(value||"").replace(/\s+/g," ").trim();if(!term)return [];
 if(term.length>80)throw Error("Từ khóa không được quá 80 ký tự.");
 return [{group:["genre","mechanic","twist"][i],label:["Thể loại","Cơ chế","Biến tấu"][i],en:term,vi:term,source:"manual"}];
});}
function projectKeywordValues(keywords){return ["genre","mechanic","twist"].map((group,i)=>keywords?.find(k=>k.group===group)?.en||(validProjectKeywords(keywords)?keywords[i].en:""));}
function getActiveKeywords(){
 if(state.keywordMode!=="manual")return rawIdea()&&!state.spinCount&&!state.ideaProjectId?[]:getKeywords(state.selection);
 return rawIdea()?briefKeywords(getManualFieldValues()):manualKeywordsFromValues(getManualFieldValues());
}
function briefDraft(keywords,brief){
 if(!brief)return generateOfflineConcept(keywords);
 return {title:brief.split(/[\n.!?]/)[0].slice(0,120)||"Game Concept",pitch:brief,keywordAnalysis:"Ý tưởng gốc chưa được AI phân tích.",coreLoop:"Chưa xác định.",mechanics:[],uniqueHook:"Chưa xác định.",progression:"Chưa xác định.",mvp:"Xác định vòng lặp gameplay để kiểm thử.",risks:["Cần xác minh phạm vi và cơ chế."],scope:"Bản nháp ý tưởng, chưa phải concept AI.",source:"offline",rawIdea:brief};
}
function renderKeywordMode(){
 const manual=state.keywordMode==="manual";
 const shell=document.querySelector(".generator-shell");
 if(shell)shell.dataset.keywordMode=manual?"manual":"spin";
 $("manualKeywordsPanel").hidden=!manual;
 for(const [mode,id] of [["spin","keywordModeSpin"],["manual","keywordModeManual"]]){
  const button=$(id),selected=state.keywordMode===mode;
  button.classList.toggle("is-active",selected);
  button.setAttribute("aria-pressed",String(selected));
 }
 for(const field of document.querySelectorAll("[data-manual-keyword]")){
  const index=Number(field.dataset.manualKeyword);
  if(document.activeElement!==field)field.value=state.manualKeywords[index]||"";
 }
}
function setKeywordMode(mode){
 if(state.spinning||!["spin","manual"].includes(mode)||mode===state.keywordMode)return;
 if(state.activeIdeaController){
  state.activeIdeaController.cancelledBySpin=true;
  state.activeIdeaController.abort();
 }
 if(mode==="manual"&&state.keywordMode==="spin"&&(state.spinCount>0||state.ideaProjectId))state.manualKeywords=getKeywords(state.selection).map(k=>k.en);
 state.keywordMode=mode;
 invalidateConcept();
 $("translationPanel").hidden=true;
 renderKeywordMode();
 if(mode==="spin")syncReels();
}
function applyManualKeywordValues(){
 let keywords;
 try{keywords=getActiveKeywords();}
 catch(error){
  notify(error.message,"error");
  const fields=[...document.querySelectorAll("[data-manual-keyword]")];
  const missing=fields.find(field=>!field.value.trim());
  (missing||fields[0])?.focus();return false;
 }
 state.manualKeywords=getManualFieldValues();
 renderKeywordMode();
 translate();
 notify("Đã áp dụng 3 từ khóa tự nhập. Bạn có thể phân tích và chuyển thành GDD.");
 return true;
}
function translate(){
 let keywords;
 try{keywords=getActiveKeywords();}catch{$("translationPanel").hidden=true;return;}
 const isManual=state.keywordMode==="manual";
 $("translations").innerHTML=keywords.map((v,i)=>
  '<div class="translation-card"><small>'+String(i+1).padStart(2,"0")+' / '+escapeHTML(v.label)+'</small><strong>'+
  escapeHTML(v.en)+'</strong><span>'+escapeHTML(isManual?"TỪ KHÓA DO BẠN NHẬP":v.vi)+'</span></div>'
 ).join("");
 $("translationPanel").querySelector(".translation-title>span:last-child").textContent=isManual?"CUSTOM INPUT":"EN → VI";
 $("translationPanel").hidden=false;
}
function invalidateConcept(){state.ideaRevision++;state.concept=null;state.ideaProjectId=null;$("analysisPanel").hidden=true;$("analysisNotice").hidden=true;}
async function spin(indices=[0,1,2]){
 if(state.spinning)return;
 const enabled=indices.filter(i=>!state.locks[i]);
 if(!enabled.length){notify("Cả ba ô đang khóa. Hãy mở khóa ít nhất một ô.","error");return;}
 // Cancel only the stale concept request; GDD generation is allowed to continue.
 if(state.activeIdeaController){
  state.activeIdeaController.cancelledBySpin=true;
  state.activeIdeaController.abort();
 }
 state.spinning=true;$("spinButton").disabled=true;
 document.querySelectorAll(".reroll-btn,.lock-btn").forEach(b=>b.disabled=true);
 invalidateConcept();$("translationPanel").hidden=true;state.spinCount++;
 const previous=state.selection.slice(),next=previous.slice();
 enabled.forEach(i=>{
  next[i]=diversePick(i,previous[i],state.recentPicks[i]);
  state.recentPicks[i].push(next[i]);
  state.recentPicks[i]=state.recentPicks[i].slice(-18);
 });
 const telemetry=$("spinTelemetry"),phase=$("spinPhase"),progress=$("spinProgress");
 const reelCollection=document.querySelector(".reels");
 const total=enabled.length;let completed=0;
 telemetry?.classList.add("is-running");
 if(telemetry)telemetry.dataset.complete="0";
 reelCollection?.classList.add("is-running");
 if(phase)phase.textContent="ĐANG PHÂN TÁCH TỪ KHÓA";
 if(progress)progress.textContent="00 / "+String(total).padStart(2,"0");
 const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
 try{
  await Promise.all(enabled.map(async(i,order)=>{
   await spinRotor(i,GROUPS[i].items,previous[i],next[i],order,reduced);
   completed++;
   if(telemetry)telemetry.dataset.complete=String(Math.min(3,completed));
   if(progress)progress.textContent=String(completed).padStart(2,"0")+" / "+String(total).padStart(2,"0");
   if(phase)phase.textContent=completed===total?"Ý TƯỞNG ĐÃ SẴN SÀNG":"ĐÃ KHÓA "+completed+" / "+total+" TỪ KHÓA";
  }));
  state.selection=next;syncReels();translate();
  notify("Đã lựa chọn "+total+" từ khóa.");
 }catch(error){
  console.error("IdeaForge kinetic reel error:",error);
  state.selection=next;syncReels();translate();
  if(phase)phase.textContent="ĐÃ TẠO TỪ KHÓA";
  notify("Đã tạo kết quả; trình duyệt đã giảm hiệu ứng chuyển động.","error");
 }finally{
  telemetry?.classList.remove("is-running");
  reelCollection?.classList.remove("is-running");
  state.spinning=false;$("spinButton").disabled=false;
  document.querySelectorAll(".reroll-btn,.lock-btn").forEach(b=>b.disabled=false);
 }
}
function busy(button,enabled,label){
 if(!button)return;
 if(enabled){
  button.dataset.previous=button.innerHTML;
  button.disabled=true;button.innerHTML=icon("timer")+" <span>"+escapeHTML(label||"Đang xử lý...")+"</span>";
 }else{
  button.disabled=false;
  if(button.dataset.previous){button.innerHTML=button.dataset.previous;delete button.dataset.previous;}
 }
}
const taskNames={
 idea:["Phân tích gameplay","Đang phát triển concept từ ba từ khóa"],
 gdd:["Tạo Game Design Document","Đang xây dựng tài liệu theo từng chương"],
 refine:["Viết lại chương GDD","Đang biên soạn phiên bản nâng cấp"],
 "edit-gdd":["Chỉnh sửa GDD","Đang phân tích tác động trên toàn bộ tài liệu"],
 review:["Đánh giá GDD","Đang kiểm tra tính nhất quán và phạm vi thiết kế"]
};
let operationHideTimer=null;
function setOperationMinimized(minimized){
 const dock=$("operationPanel"),chip=$("operationChip");
 if(!dock||!chip)return;
 state.operationHidden=minimized;
 dock.hidden=minimized;chip.hidden=!minimized;
 chip.setAttribute("aria-expanded",String(!minimized));
 if(minimized){
  $("operationChipTitle").textContent=$("operationTitle").textContent;
  $("operationChipStatus").textContent=$("operationElapsed").textContent;
 }else clearTimeout(operationHideTimer);
}
function beginOperation(type){
 const dock=$("operationPanel"),chip=$("operationChip");if(!dock)return;
 clearTimeout(operationHideTimer);
 const [title,description]=taskNames[type]||["Xử lý AI","Đang thực hiện yêu cầu"];
 state.operationStart=Date.now();state.operationHidden=false;
 dock.hidden=false;chip.hidden=true;
 dock.className="operation-panel is-working";chip.className="operation-chip is-running";
 $("operationTitle").textContent=title;$("operationDescription").textContent=description;
 $("operationChipTitle").textContent=title;$("operationChipStatus").textContent="00:00 · Đang xử lý";
 for(let i=0;i<3;i++)$("opStep"+i).className="op-step"+(i===0?" is-done":i===1?" is-active":"");
 $("operationElapsed").textContent="00:00 · ĐANG CHỜ AI";
 clearInterval(state.operationTimer);
 state.operationTimer=setInterval(()=>{
  const seconds=Math.floor((Date.now()-state.operationStart)/1000);
  const clock=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
  $("operationElapsed").textContent=clock+" · ĐANG XỬ LÝ";
  $("operationChipStatus").textContent=clock+" · Đang xử lý";
  if(seconds>10)$("operationDescription").textContent="AI vẫn đang xử lý. Bạn có thể thu gọn và tiếp tục thao tác.";
 },1000);
}
function endOperation(ok,message){
 const dock=$("operationPanel"),chip=$("operationChip");if(!dock)return;
 clearInterval(state.operationTimer);
 dock.className="operation-panel "+(ok?"is-complete":"is-error");
 chip.className="operation-chip "+(ok?"is-complete":"is-error");
 $("operationTitle").textContent=ok?"Nội dung đã hoàn tất":"Không thể hoàn tất";
 $("operationDescription").textContent=message;
 $("opStep1").className="op-step"+(ok?" is-done":"");
 $("opStep2").className="op-step"+(ok?" is-done":"");
 $("operationElapsed").textContent=ok?"HOÀN THÀNH":"CÓ THỂ THỬ LẠI";
 $("operationChipTitle").textContent=ok?"Hoàn tất tác vụ AI":"Tác vụ AI cần chú ý";
 $("operationChipStatus").textContent=ok?"Nhấn để xem kết quả":"Nhấn để xem lỗi";
 // Preserve a restore point after completion instead of making the panel vanish.
 if(!state.operationHidden){
  operationHideTimer=setTimeout(()=>setOperationMinimized(true),ok?4500:9000);
 }
}

async function callAI(type,data,button){
 if(state.working){notify("Đang xử lý một yêu cầu AI khác.");return null;}
 state.working=true;state.lastAiError="";
 busy(button,true,type==="idea"?"AI đang phát triển concept...":(taskNames[type]?.[0]||"AI đang xử lý..."));
 if(type!=="idea")beginOperation(type);
 const controller=new AbortController();
 if(type==="idea")state.activeIdeaController=controller;
 const timeout=setTimeout(()=>controller.abort(),type==="idea"?36000:type==="edit-gdd"?125000:52000);
 try{
  const response=await fetch("/api/"+type,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data),signal:controller.signal});
  const body=await response.json().catch(()=>({error:"Phản hồi AI không đúng định dạng."}));
  if(!response.ok){
   const e=new Error(body.error||(response.status===503?"Dịch vụ AI đang quá tải, hãy thử lại sau.":"AI không xử lý được yêu cầu."));
   e.status=response.status;throw e;
  }
  if(!body.result)throw Error("AI chưa trả về nội dung hợp lệ.");
  if(type!=="idea")endOperation(true,"Kết quả đã được cập nhật trong không gian làm việc.");
  return body.result;
 }catch(error){
  // Spinning intentionally cancels the previous idea; this is not an API failure.
  if(type==="idea"&&controller.cancelledBySpin)return null;
  state.lastAiError=error.name==="AbortError"?"AI phản hồi quá lâu. Bản phác thảo hiện tại vẫn được giữ lại.":error.message||"Không thể kết nối AI.";
  if(type!=="idea")endOperation(false,state.lastAiError);
  notify(state.lastAiError,"error");return null;
 }finally{
  clearTimeout(timeout);
  if(type==="idea"&&state.activeIdeaController===controller)state.activeIdeaController=null;
  state.working=false;busy(button,false);
 }
}
function analysisCard(index,title,value,wide=false){
 if(!value)return "";
 const icons=["brain-circuit","refresh-cw","cog","sparkles","layers-3","file-text","alert-circle","check-circle"];
 const n=Math.max(0,Math.min(icons.length-1,(Number.parseInt(index,10)||1)-1));
 const content=Array.isArray(value)?'<ul>'+value.map(item=>"<li>"+escapeHTML(item)+"</li>").join("")+"</ul>":"<p>"+escapeHTML(value)+"</p>";
 return '<article class="analysis-card'+(wide?" wide":"")+'"><div class="card-index">'+icon(icons[n])+escapeHTML(index)+'</div><h4>'+escapeHTML(title)+'</h4>'+content+"</article>";
}
function renderAnalysis(){const c=state.concept;if(!c){$("analysisPanel").hidden=true;return;}const k=getActiveKeywords();$("analysisPanel").hidden=false;$("analysisState").textContent=c.source==="offline"?"Bản phác thảo từ bộ quy tắc, chưa phải phân tích AI.":"Ý tưởng được AI phát triển từ nội dung và từ khóa bạn cung cấp.";let html='<div class="concept-cover"><div class="tag">'+(c.source==="offline"?"RULE-BASED DRAFT / NO AI":"AI GAME CONCEPT / IDEAFORGE")+'</div><h3>'+escapeHTML(c.title||"Untitled Concept")+'</h3><p>'+escapeHTML(c.pitch||"")+'</p><div class="concept-pills">'+k.map(v=>"<span>"+escapeHTML(v.en)+"</span>").join("")+"</div></div>";html+='<div class="analysis-grid">'+analysisCard("01 / ANALYSIS","Phân tích từ khóa",c.keywordAnalysis,true)+analysisCard("02 / CORE LOOP","Vòng lặp gameplay",c.coreLoop)+analysisCard("03 / GAME SYSTEMS","Cơ chế gameplay",c.mechanics)+analysisCard("04 / THE HOOK","Điểm khác biệt",c.uniqueHook)+analysisCard("05 / PROGRESSION","Tiến trình",c.progression)+analysisCard("06 / VERTICAL SLICE","Bản thử nghiệm MVP",c.mvp)+analysisCard("07 / PRODUCTION RISKS","Rủi ro phát triển",c.risks)+analysisCard("08 / SCOPE","Đánh giá phạm vi",c.scope)+"</div>";$("analysisContent").innerHTML=html;}
function thoughtMarkup(){
 const waves=Array.from({length:17},()=>"<i></i>").join("");
 return '<div class="thinking-panel"><div class="thinking-head"><div class="thinking-orbit" aria-hidden="true"><span class="thinking-core">'+icon("brain-circuit")+'</span></div><div><div class="thinking-header"><span class="thinking-kicker">IDEAFORGE · ANALYSIS ENGINE</span><span class="thinking-phase">ĐANG XỬ LÝ</span></div><strong>Đang phát triển ý tưởng game</strong><p id="thinkingMessage">Đã tạo bản nháp. Đang kết nối Gemini để phân tích chuyên sâu...</p></div></div><div class="thinking-stages"><div class="thinking-stage is-done">'+icon("check-circle")+' Chuẩn bị từ khóa</div><div class="thinking-stage is-active">'+icon("brain-circuit")+' Đợi AI phản hồi</div><div class="thinking-stage">'+icon("file-check-2")+' Kiểm tra kết quả</div></div><div class="thinking-bottom"><span class="thinking-wave" aria-hidden="true">'+waves+'</span><span class="thinking-time" id="thinkingElapsed">00:00 · ĐANG PHÂN TÍCH</span></div></div>';
}
async function analyze(button=$("analyzeButton")){
 if(state.spinning||state.working)return;
 const revision=state.ideaRevision;
 let keywords;
 try{keywords=getActiveKeywords();}catch(error){notify(error.message,"error");return;}
 const brief=rawIdea();
 const existing=state.concept;
 // Preserve an existing manually saved concept during AI retries; otherwise show a fresh draft.
 if(!existing||existing.source!=="offline"){state.concept=briefDraft(keywords,brief);state.ideaProjectId=null;}
 renderAnalysis();
 const notice=$("analysisNotice");notice.hidden=false;notice.className="analysis-notice is-working";notice.innerHTML=thoughtMarkup();
 $("analysisPanel").scrollIntoView({behavior:"smooth",block:"start"});
 const started=Date.now();
 const ticker=setInterval(()=>{
  const seconds=Math.floor((Date.now()-started)/1000),label=$("thinkingElapsed"),message=$("thinkingMessage");
  if(label)label.textContent=String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0")+" · ĐANG PHÂN TÍCH";
  if(message)message.textContent=seconds<10?"Đang kết hợp thể loại, cơ chế và biến tấu..."
   :seconds<23?"Đang chờ mô hình phản hồi; bản nháp bên dưới vẫn có thể lưu."
   :"Đã chờ "+seconds+" giây. IdeaForge sẽ giữ bản nháp nếu dịch vụ gặp lỗi.";
 },1000);
 try{
  const result=await callAI("idea",{keywords,rawIdea:brief},button);
  // Ignore responses for a keyword set the user has already spun away from.
  if(revision!==state.ideaRevision)return;
  if(result){
   state.concept={...result,source:"ai",rawIdea:brief};
   if(state.ideaProjectId){
    const p=state.projects.find(v=>v.id===state.ideaProjectId);
    if(p){p.title=result.title||p.title;p.concept=state.concept;p.updatedAt=now();persist();}
   }
   renderAnalysis();
   notice.className="analysis-notice is-ready";
   notice.innerHTML='<div class="thinking-result is-ready">'+icon("check-circle")+'<div><strong>Phân tích đã hoàn tất</strong><p>IdeaForge đã nhận nội dung từ AI. Bạn có thể lưu ý tưởng hoặc chuyển thành GDD.</p></div></div>';
  }else{
   renderAnalysis();
   notice.className="analysis-notice is-warning";
   notice.innerHTML='<div class="thinking-result is-warning">'+icon("alert-circle")+'<div><strong>AI đang bận — bản nháp vẫn sẵn sàng</strong><p>'+escapeHTML(state.lastAiError)+' Bạn có thể lưu bản nháp hoặc thử lại phân tích sau.</p></div></div>';
  }
 }finally{clearInterval(ticker);}
}
function getOrCreateProject(requireConcept=false){
 if(requireConcept&&!state.concept){notify("Hãy phân tích ý tưởng trước.","error");return null;}
 let keywords;
 try{keywords=getActiveKeywords();}catch(error){notify(error.message,"error");return null;}
 const source=state.keywordMode==="manual"?"manual":"spin";
 const selection=source==="spin"?state.selection.slice():null;
 let p=state.projects.find(v=>v.id===state.ideaProjectId);
 if(!p){
  p={id:uid(),title:state.concept?.title||"Untitled Game",createdAt:now(),updatedAt:now(),
   selection,keywordSource:source,keywords,rawIdea:rawIdea(),concept:state.concept,gdd:null};
  state.projects.unshift(p);state.ideaProjectId=p.id;
 }else{
  p.title=state.concept?.title||p.title;
  p.selection=selection;p.keywordSource=source;p.keywords=keywords;p.rawIdea=rawIdea();
  p.concept=state.concept;p.updatedAt=now();
 }
 persist();return p;
}
function createDirectManualGdd(){
 if(state.spinning||state.gddJob||state.working)return;
 if(!applyManualKeywordValues())return;
 const keywords=getActiveKeywords();
 const concept=briefDraft(keywords,rawIdea());
 const title=String(concept.title||"Untitled Game Design").slice(0,160);
 const project={
  id:uid(),title,createdAt:now(),updatedAt:now(),
  selection:null,keywordSource:"manual",keywords,rawIdea:rawIdea(),
  concept,gdd:blankGdd(title)
 };
 state.projects.unshift(project);
 state.ideaProjectId=project.id;
 state.projectId=project.id;
 state.chapterIndex=0;
 state.concept=concept;
 persist();
 openDocument(project.id);
 generateGdd();
}
function saveIdea(){const p=getOrCreateProject(true);if(p)notify("Đã lưu vào Thư viện: "+p.title);}
function renderLibrary(){const search=$("librarySearch").value.toLocaleLowerCase("vi");const list=state.projects.filter(p=>(p.title+" "+(p.keywords||[]).map(w=>w.en+" "+w.vi).join(" ")).toLocaleLowerCase("vi").includes(search)).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));$("libraryEmpty").hidden=!!list.length;$("libraryList").innerHTML=list.map(p=>{const tags=(p.keywords||[]).map(v=>v.en).join(" / ");return '<article class="library-card"><div class="card-top"><span>'+(p.gdd?"GDD DOCUMENT":"IDEA CONCEPT")+'</span><span>'+escapeHTML(formatDate(p.updatedAt))+'</span></div><h3>'+escapeHTML(p.title)+'</h3><p>'+escapeHTML(tags||"Tài liệu mới")+'</p><div class="card-actions"><button data-open="'+escapeHTML(p.id)+'">'+icon("external-link")+' MỞ Ý TƯỞNG</button><button data-document="'+escapeHTML(p.id)+'">'+icon("file-text")+' GDD STUDIO</button><button class="danger" data-delete="'+escapeHTML(p.id)+'">'+icon("trash-2")+'</button></div></article>';}).join("");}
function openIdea(id){
 const p=state.projects.find(v=>v.id===id);if(!p)return;
 state.ideaProjectId=p.id;
 state.selection=validSelection(p.selection)?p.selection.slice():[0,1,2];
 state.keywordMode=p.keywordSource==="manual"||(!validSelection(p.selection)&&validProjectKeywords(p.keywords))?"manual":"spin";
 state.manualKeywords=projectKeywordValues(p.keywords);
 $("rawIdea").value=p.rawIdea||p.concept?.rawIdea||"";
 state.locks=[false,false,false];state.concept=p.concept||null;
 syncReels();renderKeywordMode();translate();renderAnalysis();
 $("analysisNotice").hidden=true;setView("forge");
}
function removeProject(id){const p=state.projects.find(v=>v.id===id);if(!p)return;showModal("Xóa dự án?",'<p>Bạn sắp xóa <strong>'+escapeHTML(p.title)+'</strong> cùng GDD và lịch sử phiên bản. Hành động này không thể hoàn tác.</p>',()=>{state.projects=state.projects.filter(v=>v.id!==id);if(state.projectId===id)state.projectId=null;if(state.ideaProjectId===id)state.ideaProjectId=null;persist();renderLibrary();notify("Đã xóa dự án.");},"XÓA DỰ ÁN");}
function blankGdd(title){return {title:title||"Untitled Game Design",sections:CHAPTERS.map(s=>({id:s[0],title:s[1],content:""})),revisions:[],cover:{...EMPTY_COVER}};}
function ensureGdd(p){if(!p.gdd)p.gdd=blankGdd(p.title);if(!Array.isArray(p.gdd.revisions))p.gdd.revisions=[];p.gdd.cover=normalizeCover(p.gdd.cover);}
function newDocument(){const p={id:uid(),title:"Untitled Game Design",createdAt:now(),updatedAt:now(),selection:null,keywordSource:"manual",keywords:[],concept:null,gdd:blankGdd("Untitled Game Design")};state.projects.unshift(p);state.projectId=p.id;state.chapterIndex=0;persist();renderStudio();notify("Đã tạo GDD mới.");}
function chooseGdd(){
 flushChapter();const projects=state.projects.filter(p=>p.gdd).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));
 if(!projects.length){notify("Chưa có GDD đã lưu. Hãy tạo GDD mới.");return;}
 showModal("Mở GDD",'<label class="form-label" for="gddOpenSelect">Chọn tài liệu đã lưu</label><select id="gddOpenSelect" class="form-input">'+projects.map(p=>'<option value="'+escapeHTML(p.id)+'">'+escapeHTML(p.gdd.title||p.title)+' · '+escapeHTML(formatDate(p.updatedAt))+'</option>').join("")+'</select>',()=>openDocument($("gddOpenSelect").value),"Mở tài liệu");
}
function openDocument(id){const p=state.projects.find(v=>v.id===id);if(!p)return;ensureGdd(p);state.projectId=id;state.chapterIndex=0;persist();setView("studio");}
function renderStudio(){const p=currentProject();$("studioEmpty").hidden=!!p;$("studioWorkspace").hidden=!p;if(!p)return;ensureGdd(p);syncGddKeywordSetup(p);const sections=p.gdd.sections;if(!sections.length)p.gdd.sections=blankGdd(p.title).sections;if(state.chapterIndex>=p.gdd.sections.length)state.chapterIndex=0;$("gddTitle").value=p.gdd.title||p.title;$("gddMeta").textContent="GAME DESIGN DOCUMENT / "+p.gdd.sections.length+" SECTIONS / "+p.gdd.revisions.length+" REVISIONS";renderChapters();updateWordCount();refreshGddPreview();}
function readGddKeywordValues(){
 return [...document.querySelectorAll("[data-gdd-keyword]")]
  .sort((a,b)=>Number(a.dataset.gddKeyword)-Number(b.dataset.gddKeyword))
  .map(field=>field.value);
}
function syncGddKeywordSetup(project,force=false){
 const setup=$("gddKeywordSetup"),valid=validProjectKeywords(project.keywords);
 if(force||state.studioKeywordsProjectId!==project.id){
  const values=projectKeywordValues(project.keywords);
  for(const field of document.querySelectorAll("[data-gdd-keyword]"))
   field.value=values[Number(field.dataset.gddKeyword)]||"";
  state.studioKeywordsProjectId=project.id;
  if(!valid)setup.open=true;
  else if(force)setup.open=false;
 }
 $("gddKeywordStatus").textContent=valid?
  project.keywords.map(keyword=>keyword.en).join(" / ")+
   (project.keywordSource==="manual"?" · TỰ NHẬP":" · VÒNG QUAY"):
  "Chưa có từ khóa — nhập 3 ý tưởng để tạo GDD";
}
function saveGddKeywordValues(project){
 let proposed;
 const values=readGddKeywordValues();
 if(sameKeywordValues(project.keywords,values)){syncGddKeywordSetup(project);return true;}
 try{proposed=manualKeywordsFromValues(values);}
 catch(error){
  $("gddKeywordSetup").open=true;notify(error.message,"error");
  [...document.querySelectorAll("[data-gdd-keyword]")].find(field=>!field.value.trim())?.focus();
  return false;
 }
 project.keywords=proposed;
 project.keywordSource="manual";project.selection=null;project.concept=null;
 project.updatedAt=now();persist();
 syncGddKeywordSetup(project,true);
 return true;
}
function syncCoverFields(project){
 const img=$("gddPagesPreview")?.querySelector(".gdd-cover-logo");
 if(img)img.src=normalizeCover(project.gdd.cover).logoData||DEFAULT_GAMEPAD_URI;
}
function styleForEditable(el){
 if(!el)return {};
 const style=el.style,out={};
 if(style.fontSize){const n=parseFloat(style.fontSize);if(n>=8&&n<=144)out.fontSize=n;}
 if(style.fontFamily)out.fontFamily=style.fontFamily.replace(/["']/g,"").slice(0,42);
 if(style.color){
  const direct=String(style.color).trim();
  const rgb=direct.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if(/^#[a-f\d]{6}$/i.test(direct))out.color=direct;
  else if(rgb)out.color="#"+rgb.slice(1,4).map(n=>Math.min(255,Number(n)).toString(16).padStart(2,"0")).join("");
 }
 if(["left","right","center","justify"].includes(style.textAlign))out.textAlign=style.textAlign;
 return out;
}
function updateCoverField(key,value,field){
 const p=currentProject();if(!p)return;
 const labelKey=key.startsWith("label:")?key.slice(6):null;
 if(labelKey){
  if(!["author","team","members","version","date","contact"].includes(labelKey))return;
  p.gdd.cover.labels||={};
  p.gdd.cover.labels[labelKey]=String(value).slice(0,65);
 }else{
  if(!Object.hasOwn(EMPTY_COVER,key))return;
  p.gdd.cover[key]=String(value).slice(0,key==="members"?550:key==="contact"?160:key==="credit"||key==="documentLabel"?140:130);
 }
 p.gdd.cover.rich||={};p.gdd.cover.styles||={};
 if(field){
  p.gdd.cover.rich[key]=sanitizeRichHTML(field.innerHTML,document).slice(0,6000);
  p.gdd.cover.styles[key]=styleForEditable(field);
 }
 p.updatedAt=now();persist();
}
function updatePageDecoration(key,value,field){
 const p=currentProject();if(!p)return;
 const decor=p.gdd.pageDecor||={};
 if(key==="pageNumber"){
  decor.pageNumbers||={};
  const n=String(field?.dataset.gddPageNumber||"");
  if(/^\d{1,4}$/.test(n))decor.pageNumbers[n]=String(value).slice(0,12);
 }else if(key==="header"||key==="footer"){
  decor[key]=String(value).slice(0,200);
  decor.rich||={};decor.styles||={};
  decor.rich[key]=sanitizeRichHTML(field.innerHTML,document).slice(0,5000);
  decor.styles[key]=styleForEditable(field);
 }
 p.updatedAt=now();persist();
}
async function loadCoverLogo(file){
 if(!file)return;
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>3_000_000){
  notify("Chọn ảnh PNG, JPG hoặc WebP tối đa 3 MB.","error");return;
 }
 try{
  const bitmap=await createImageBitmap(file);
  const max=420,scale=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));
  canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const ctx=canvas.getContext("2d");
  if(!ctx)throw Error("Trình duyệt không hỗ trợ xử lý ảnh.");
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
  bitmap.close?.();
  let encoded=canvas.toDataURL("image/png");
  if(encoded.length>500000){
   const small=document.createElement("canvas");
   const reduced=Math.min(1,280/Math.max(canvas.width,canvas.height));
   small.width=Math.max(1,Math.round(canvas.width*reduced));
   small.height=Math.max(1,Math.round(canvas.height*reduced));
   small.getContext("2d").drawImage(canvas,0,0,small.width,small.height);
   encoded=small.toDataURL("image/png");
  }
  if(encoded.length>500000)throw Error("Logo quá lớn để lưu cục bộ, hãy chọn ảnh đơn giản hơn.");
  const p=currentProject();if(!p)return;
  p.gdd.cover.logoData=encoded;
  p.updatedAt=now();persist();syncCoverFields(p);refreshGddPreview();
  notify("Đã cập nhật logo trên trang bìa và bản xuất.");
 }catch(e){notify(e.message||"Không đọc được ảnh logo.","error");}
 finally{$("gddCoverLogoFile").value="";}
}
function activePageEditor(){
 const root=$("gddPagesPreview");
 const active=document.activeElement;
 if(active&&root.contains(active)&&active.matches?.('.gdd-page-editor,.gdd-chapter-name,[data-gdd-title],[data-gdd-cover],[data-gdd-cover-label],[data-gdd-header],[data-gdd-footer],[data-gdd-page-number]'))
  return active;
 if(state.activeSheetEditor&&root.contains(state.activeSheetEditor))return state.activeSheetEditor;
 return root.querySelector('.gdd-page-editor[data-chapter-index="'+state.chapterIndex+'"]')
  ||root.querySelector(".gdd-page-editor");
}
function refreshGddPreview(bookmark=null){
 const p=currentProject(),target=$("gddPagesPreview");
 if(!p||!target)return;
 if(target.clientWidth===0){
  if($("studioView").classList.contains("active"))requestAnimationFrame(()=>{
   if(currentProject()?.id===p.id&&target.clientWidth>0)refreshGddPreview(bookmark);
  });
  return;
 }
 target.hidden=false;
 const result=renderGddPages(p,target);
 const logoSize=$("gddLogoSize");
 if(logoSize){logoSize.value=String(p.gdd.cover.logoWidth||56);$("gddLogoSizeValue").textContent=logoSize.value+" mm";}
 bindGddInlinePages(target,{
  onChapterFocus:(index,editor)=>{
   state.chapterIndex=index;
   state.activeSheetEditor=editor;
   renderChapters();
  },
  onChapterInput:(index)=>saveChapter(index),
  onChapterBlur:()=>schedulePageLayout(),
  onCoverInput:(key,value,el)=>updateCoverField(key,value,el),
  onCoverBlur:()=>{const page=currentProject();if(page)persist();},
  onPageDecorInput:(key,value,el)=>updatePageDecoration(key,value,el),
  onPageDecorBlur:()=>persist(),
  onTitleInput:(index,value,el)=>{
   const page=currentProject();if(!page)return;
   if(index===-1){
    page.gdd.title=value.slice(0,160);
    page.title=page.gdd.title||"Untitled";
    page.gdd.cover.rich||={};page.gdd.cover.styles||={};
    page.gdd.cover.rich.title=sanitizeRichHTML(el.innerHTML,document).slice(0,6000);
    page.gdd.cover.styles.title=styleForEditable(el);
    $("gddTitle").value=page.gdd.title;
   }else{
    const chapter=page.gdd.sections[index];
    chapter.title=value.slice(0,100);
    chapter.richTitle=sanitizeRichHTML(el.innerHTML,document).slice(0,6000);
    chapter.titleStyle=styleForEditable(el);
    state.chapterIndex=index;renderChapters();
   }
   page.updatedAt=now();persist();
  },
  onTitleBlur:()=>schedulePageLayout(),
  onLogoClick:()=>$("gddCoverLogoFile").click()
 });
 $("gddMeta").textContent="GAME DESIGN DOCUMENT / "+result.total+" TRANG / "+p.gdd.sections.length+" CHƯƠNG";
 if(bookmark)restoreGddCaret(target,bookmark);
}
function schedulePageLayout(){
 clearTimeout(state.paginateTimer);
 state.paginateTimer=setTimeout(()=>{
  if(!currentProject()||!$("studioView").classList.contains("active"))return;
  const target=$("gddPagesPreview");
  const focusing=!!document.activeElement?.closest?.(".gdd-page-editor");
  const overflowing=[...target.querySelectorAll(".gdd-content-sheet .gdd-sheet-body")]
   .some(body=>body.scrollHeight>body.clientHeight+2);
  if(!focusing||overflowing){
   const bookmark=captureGddCaret(target);
   refreshGddPreview(bookmark);
  }
 },900);
}
function renderChapters(){const p=currentProject();if(!p)return;$("chapterList").innerHTML=p.gdd.sections.map((s,i)=>'<button class="chapter-link'+(i===state.chapterIndex?" active":"")+'" data-chapter="'+i+'"><span>'+String(i+1).padStart(2,"0")+'</span>'+escapeHTML(s.title)+'</button>').join("");}
function renderChapter(){updateWordCount()}
function updateWordCount(){
 const p=currentProject();if(!p)return;
 const text=p.gdd.sections.map(s=>s.content||"").join(" ");
 $("wordCount").textContent=(text.trim()?text.trim().split(/\s+/).length:0)+" TỪ";
}
function saveChapter(index=state.chapterIndex){
 const p=currentProject(),target=$("gddPagesPreview");
 if(!p||!target||index<0||index>=p.gdd.sections.length)return;
 if(!target.querySelector('.gdd-page-editor[data-chapter-index="'+index+'"]'))return;
 const content=collectGddPageContent(target,index);
 const chapter=p.gdd.sections[index];
 chapter.html=content.html;
 chapter.content=content.content;
 p.updatedAt=now();
 $("saveStatus").textContent="ĐANG LƯU...";
 clearTimeout(state.saveTimer);
 state.saveTimer=setTimeout(()=>{
  persist();updateWordCount();schedulePageLayout();
 },520);
}
function flushChapter(){
 clearTimeout(state.saveTimer);
 const p=currentProject();
 if(!p)return;
 // Explicit saves never rebuild paper; therefore the active caret stays put.
 persist();
 updateWordCount();
}
let outlineFrame=0,outlineScrollUntil=0;
function syncOutlineToViewport(){
 if(outlineFrame)return;
 outlineFrame=requestAnimationFrame(()=>{
  outlineFrame=0;
  if(!$("studioView").classList.contains("active")||!currentProject()||Date.now()<outlineScrollUntil)return;
  const pages=[...$("gddPagesPreview").querySelectorAll(".gdd-content-sheet[data-chapter-index]")];
  const top=Math.max(document.querySelector(".topbar")?.getBoundingClientRect().bottom||0,$("gddFormatToolbar").getBoundingClientRect().bottom)+12;
  let best=null,score=0;
  for(const page of pages){const rect=page.getBoundingClientRect(),visible=Math.max(0,Math.min(rect.bottom,window.innerHeight)-Math.max(rect.top,top));if(visible>score){score=visible;best=page;}}
  if(!best)return;
  const i=Number(best.dataset.chapterIndex);
  if(!Number.isInteger(i)||i===state.chapterIndex)return;
  state.chapterIndex=i;
  $("chapterList").querySelectorAll("[data-chapter]").forEach(btn=>{const active=Number(btn.dataset.chapter)===i;btn.classList.toggle("active",active);btn.setAttribute("aria-current",active?"location":"false");});
 });
}
function switchChapter(i){
 const p=currentProject();if(!p||i<0||i>=p.gdd.sections.length)return;
 flushChapter();outlineScrollUntil=Date.now()+850;state.chapterIndex=i;renderChapters();setTimeout(syncOutlineToViewport,900);
 const target=$("gddPagesPreview").querySelector('.gdd-content-sheet[data-chapter-index="'+i+'"]');
 target?.scrollIntoView({behavior:"smooth",block:"start"});
 target?.querySelector(".gdd-page-editor")?.focus({preventScroll:true});
}
async function modifyChapter(action){
 const p=currentProject();if(!p)return;
 flushChapter();
 const list=p.gdd.sections;let i=state.chapterIndex;const id=p.id;
 if(action==="rename"){
  const name=await askText("Đổi tên chương","Tên chương GDD",list[i].title,{placeholder:"Nhập tên chương mới...",confirmText:"Lưu tên chương"});
  if(name===null)return;if(!name.trim()){notify("Tên chương không được để trống.","error");return;}
  if(currentProject()?.id!==id)return;
  list[i].title=name.trim().slice(0,100);
 }
 if(action==="up"){if(i===0){notify("Chương này đã ở trên cùng.");return;}[list[i-1],list[i]]=[list[i],list[i-1]];state.chapterIndex--;}
 if(action==="down"){if(i===list.length-1){notify("Chương này đã ở cuối.");return;}[list[i+1],list[i]]=[list[i],list[i+1]];state.chapterIndex++;}
 if(action==="delete"){
  if(list.length<2){notify("GDD phải có ít nhất một chương.","error");return;}
  const yes=await askConfirm("Xóa chương GDD?","Bạn sắp xóa “"+list[i].title+"”. Để giữ bản cũ, hãy lưu phiên bản GDD trước khi xóa.","Xóa chương");
  if(!yes||currentProject()?.id!==id)return;
  list.splice(i,1);state.chapterIndex=Math.min(i,list.length-1);
 }
 p.updatedAt=now();persist();renderStudio();
}
function createRevision(){const p=currentProject();if(!p)return;flushChapter();p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,keywords:structuredClone(p.keywords||[]),keywordSource:p.keywordSource||"spin",cover:structuredClone(p.gdd.cover),pageDecor:structuredClone(p.gdd.pageDecor||{}),sections:JSON.parse(JSON.stringify(p.gdd.sections))});p.gdd.revisions=p.gdd.revisions.slice(-20);p.updatedAt=now();persist();renderStudio();notify("Đã lưu phiên bản GDD.");}
function showRevisions(){const p=currentProject();if(!p)return;const versions=p.gdd.revisions;if(!versions.length){showModal("Lịch sử phiên bản","<p>Chưa có phiên bản đã lưu. Chọn “LƯU PHIÊN BẢN” để tạo bản chụp tài liệu.</p>");return;}const html='<p>Chọn phiên bản để phục hồi. Nội dung hiện tại sẽ được sao lưu trước khi thay đổi.</p>'+versions.map((v,i)=>'<p><button class="secondary-btn compact" data-restore="'+i+'">PHIÊN BẢN '+(i+1)+' · '+escapeHTML(formatDate(v.date))+'</button></p>').join("");showModal("Lịch sử GDD",html);$("modalBody").querySelectorAll("[data-restore]").forEach(btn=>btn.addEventListener("click",()=>restoreRevision(Number(btn.dataset.restore))));}
function restoreRevision(index){const p=currentProject(),rev=p?.gdd?.revisions[index];if(!rev)return;flushChapter();p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,keywords:structuredClone(p.keywords||[]),keywordSource:p.keywordSource||"spin",cover:structuredClone(p.gdd.cover),pageDecor:structuredClone(p.gdd.pageDecor||{}),sections:JSON.parse(JSON.stringify(p.gdd.sections))});p.gdd.revisions=p.gdd.revisions.slice(-20);p.gdd.title=rev.title;
 if(Array.isArray(rev.keywords)){p.keywords=structuredClone(rev.keywords);p.keywordSource=rev.keywordSource||"spin";}
 state.studioKeywordsProjectId=null;
 p.gdd.cover=normalizeCover(rev.cover||p.gdd.cover);p.gdd.pageDecor=structuredClone(rev.pageDecor||p.gdd.pageDecor||{});p.gdd.sections=JSON.parse(JSON.stringify(rev.sections));state.chapterIndex=0;persist();closeModal();renderStudio();notify("Đã phục hồi phiên bản và giữ bản sao tài liệu cũ.");}
async function generateGdd(){
 if(state.gddJob){notify("AI đang soạn GDD. Bạn vẫn có thể chuyển trang và làm việc khác.");return;}
 let p=currentProject();
 if(!p){
  newDocument();
  $("gddKeywordSetup").open=true;
  notify("Nhập 3 từ khóa để AI tạo GDD, hoặc chuyển một concept từ IdeaForge.","error");
  return;
 }
 ensureGdd(p);
 let pendingKeywords,changedKeywords=false;
 try{
  const values=readGddKeywordValues();
  changedKeywords=(p.rawIdea||p.concept?.rawIdea)?values.some((v,i)=>v.trim()!==projectKeywordValues(p.keywords)[i]):!sameKeywordValues(p.keywords,values);
  pendingKeywords=changedKeywords?((p.rawIdea||p.concept?.rawIdea)?briefKeywords(values):manualKeywordsFromValues(values)):p.keywords;
  if(!p.rawIdea&&!p.concept?.rawIdea&&!validProjectKeywords(pendingKeywords))throw Error("Hãy nhập 3 từ khóa trước khi tạo GDD.");
 }catch(error){
  $("gddKeywordSetup").open=true;
  notify(error.message,"error");
  [...document.querySelectorAll("[data-gdd-keyword]")].find(field=>!field.value.trim())?.focus();
  return;
 }
 const projectId=p.id;
 const existing=p.gdd.sections.some(s=>String(s.content||"").trim());
 if(existing){
  const yes=await askConfirm("Tạo lại toàn bộ GDD?",
   "AI sẽ biên soạn mọi chương theo từng nhóm. IdeaForge tự lưu phiên bản cũ trước khi thay thế; các chỉnh sửa bạn thực hiện trong lúc AI chạy sẽ được giữ lại.",
   "Lưu bản cũ và tiếp tục");
  if(!yes)return;
 }
 if(state.gddJob)return;
 if(existing){
  p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,keywords:structuredClone(p.keywords||[]),keywordSource:p.keywordSource||"spin",cover:structuredClone(p.gdd.cover),pageDecor:structuredClone(p.gdd.pageDecor||{}),sections:structuredClone(p.gdd.sections)});
  p.gdd.revisions=p.gdd.revisions.slice(-20);
  persist();
 }
 if(changedKeywords){
  p.keywords=pendingKeywords;p.keywordSource="manual";p.selection=null;p.concept=null;
  p.updatedAt=now();persist();syncGddKeywordSetup(p,true);
 }
 const initial=new Map(p.gdd.sections.map(s=>[String(s.id),String(s.content||"")]));
 const originalTitle=p.gdd.title;
 const button=$("generateGdd");
 const job={projectId,startedAt:Date.now()};
 state.gddJob=job;
 busy(button,true,"ĐANG SOẠN TOÀN BỘ GDD...");
 beginOperation("gdd");
 const keywords=p.keywords;
 const concept={...(p.concept||briefDraft(keywords,p.rawIdea||"")),rawIdea:p.rawIdea||p.concept?.rawIdea||""};
 let changedByAI=0;
 let skippedEdits=0;
 try{
  const outcome=await runGddGeneration({
   project:p,keywords,concept,
   onProgress:({done,total,group,groups,phase,error})=>{
    if(state.gddJob!==job)return;
    $("operationTitle").textContent="AI soạn GDD · "+done+"/"+total+" chương";
    $("operationChipTitle").textContent="GDD · "+done+"/"+total+" chương";
    $("operationDescription").textContent=phase==="error"
     ?"Một nhóm chương chưa hoàn thành; hệ thống đang xử lý các nhóm còn lại."
     :"Đang viết và lưu từng nhóm chương ("+group+"/"+groups+"). Bạn có thể chuyển trang, quay từ khóa hoặc chỉnh chương khác.";
   },
   onBatch:({sections,title})=>{
    if(!state.projects.some(v=>v.id===projectId))return;
    if(title&&/^(untitled|game design document)/i.test(originalTitle)&&p.gdd.title===originalTitle){
     p.gdd.title=String(title).slice(0,160);
     p.title=p.gdd.title;
    }
    for(const incoming of sections){
     const chapter=p.gdd.sections.find(item=>String(item.id)===String(incoming.id));
     if(!chapter)continue;
     // A user's edits made after the request started always win.
     if(String(chapter.content||"")!==initial.get(String(chapter.id))){
      skippedEdits++;continue;
     }
     chapter.content=incoming.content;
     chapter.html=""; // New AI text replaces the previous rich-text snapshot only when unedited.
     changedByAI++;
    }
    p.updatedAt=now();
    persist();
    if(currentProject()?.id===projectId&&$("studioView").classList.contains("active")){
     if(!document.activeElement?.closest?.(".gdd-page-editor,[data-gdd-cover],[data-gdd-title],[data-chapter-title]"))renderStudio();
     else updateWordCount();
    }
   }
  });
  if(changedByAI===0&&!existing&&outcome.failed.length){
   // Explicit offline fallback only when no AI section was completed.
   const fallback=generateOfflineGdd(concept,keywords);
   const replacements=new Map((fallback.sections||[]).map(x=>[String(x.id),x]));
   for(const chapter of p.gdd.sections){
    if(!String(chapter.content||"").trim()&&replacements.has(String(chapter.id)))
     {chapter.content=String(replacements.get(String(chapter.id)).content||"");chapter.html="";}
   }
   persist();
   endOperation(false,"Gemini chưa trả chương hoàn chỉnh. Đã giữ bản nháp không-AI, không xóa tài liệu.");
   notify("AI chưa hoàn thành. GDD nháp không-AI đã được giữ để chỉnh sửa.","error");
  }else if(outcome.failed.length||skippedEdits){
   endOperation(false,"Đã lưu "+changedByAI+" chương AI; còn "+outcome.failed.length+" chương chưa thành công. "+skippedEdits+" chương có sửa tay được giữ nguyên.");
   notify("Đã lưu "+changedByAI+" chương. "+outcome.failed.length+" chương cần tạo lại; các chỉnh sửa thủ công được bảo vệ.","error");
  }else{
   endOperation(true,"Đã viết và lưu đầy đủ "+outcome.done+"/"+outcome.total+" chương của GDD.");
   notify("AI đã soạn xong "+outcome.done+" chương. Bạn có thể xem toàn bộ theo trang A4.");
  }
 }catch(error){
  endOperation(false,error.message||"Không thể hoàn thành GDD.");
  notify(error.message||"Không thể tạo GDD.","error");
 }finally{
  if(state.gddJob===job)state.gddJob=null;
  busy(button,false);
  if(currentProject()?.id===projectId&&$("studioView").classList.contains("active")&&!document.activeElement?.closest?.(".gdd-page-editor,[data-gdd-cover],[data-gdd-title],[data-chapter-title]"))renderStudio();
 }
}
async function refineChapter(){
 const p=currentProject();if(!p||state.working||state.gddJob)return;
 flushChapter();
 const instructions=await askText("AI chỉnh sửa toàn bộ GDD","Bạn muốn thay đổi điều gì trong game?", "",{
  multiline:true,placeholder:"Ví dụ: Đổi sang co-op 4 người, cập nhật gameplay, kỹ thuật và kế hoạch sản xuất.",
  hint:"AI đọc các chương, đề xuất những chương cần sửa và giữ nguyên chương không liên quan. Bạn duyệt trước khi áp dụng.",
  presets:["Chuyển game thành co-op 4 người và đồng bộ các chương liên quan.","Thu gọn phạm vi MVP cho nhóm indie nhỏ.","Sửa mâu thuẫn giữa gameplay, progression và kỹ thuật."],confirmText:"Phân tích và đề xuất"
 });
 if(instructions===null||!instructions.trim())return;
 const original=JSON.stringify(p.gdd.sections);
 const sections=p.gdd.sections.map(s=>({id:String(s.id),title:s.title,content:String(s.content||"")}));
 const data={title:p.gdd.title,instructions,rawIdea:p.rawIdea||p.concept?.rawIdea||"",sections};
 if(JSON.stringify(data).length>180000){notify("GDD vượt giới hạn 180.000 ký tự mỗi yêu cầu. Hãy rút gọn tài liệu.","error");return;}
 const result=await callAI("edit-gdd",data,$("aiRefine"));
 if(!result)return;
 if(currentProject()?.id!==p.id||JSON.stringify(p.gdd.sections)!==original){notify("GDD đã thay đổi trong lúc AI xử lý. Hãy chạy lại.","error");return;}
 const changes=(result.changes||[]).filter(c=>sections.some(s=>s.id===c.id)&&c.content.trim()&&c.content!==sections.find(s=>s.id===c.id).content);
 if(!changes.length){notify(result.note||"AI không đề xuất thay đổi nào.");return;}
 showModal("Xem trước thay đổi toàn bộ GDD",'<p>'+escapeHTML(result.note||"")+'</p><div class="form-preview" style="max-height:50vh;overflow:auto">'+changes.map((c,i)=>'<details><summary><label><input type="checkbox" data-gdd-change="'+i+'" checked> '+escapeHTML(sections.find(s=>s.id===c.id).title)+'</label></summary><p>'+escapeHTML(c.reason||"")+'</p><div style="white-space:pre-wrap">'+escapeHTML(c.content)+'</div></details>').join("")+'</div><p class="form-hint">Bỏ chọn chương không muốn sửa. Phiên bản cũ được lưu trước khi áp dụng.</p>',()=>{
  if(currentProject()?.id!==p.id||JSON.stringify(p.gdd.sections)!==original){notify("GDD đã thay đổi. Không ghi đè nội dung.","error");return;}
  const selected=[...$("modalBody").querySelectorAll("[data-gdd-change]:checked")].map(el=>changes[Number(el.dataset.gddChange)]).filter(Boolean);
  if(!selected.length){notify("Không có chương nào được chọn.");return;}
  p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,keywords:structuredClone(p.keywords||[]),keywordSource:p.keywordSource||"spin",cover:structuredClone(p.gdd.cover),pageDecor:structuredClone(p.gdd.pageDecor||{}),sections:JSON.parse(original)});
  p.gdd.revisions=p.gdd.revisions.slice(-20);
  for(const change of selected){const chapter=p.gdd.sections.find(s=>String(s.id)===change.id);chapter.content=change.content;chapter.html="";}
  p.updatedAt=now();persist();renderStudio();notify("Đã cập nhật "+selected.length+" chương GDD.");
 },"Áp dụng các chương đã chọn");
}
async function reviewGdd(){
 const p=currentProject();if(!p)return;
 flushChapter();
 const projectId=p.id;
 const empty=!p.gdd.sections.some(s=>String(s.content||"").trim());
 const result=await callAI("review",{title:p.gdd.title,sections:p.gdd.sections.slice(0,22).map(s=>({id:s.id,title:s.title,content:String(s.content||"").slice(0,1000)}))},$("aiReview"));
 if(currentProject()?.id!==projectId||!$("studioView").classList.contains("active"))return;
 const format=(name,items)=>'<h4>'+name+'</h4><ul>'+(items||[]).map(x=>'<li>'+escapeHTML(x)+'</li>').join("")+"</ul>";
 if(!result){
  if(empty){
   showModal("Đánh giá bản GDD trống — không phải kết quả AI",
    '<p>Tài liệu chưa có nội dung. Gemini hiện chưa phản hồi; bạn vẫn có thể xây dựng tài liệu và thử AI Review lại khi dịch vụ khả dụng.</p>'+
    format("Các phần cần bắt đầu",[
     "Tổng quan: xác định mục tiêu, đối tượng và điểm khác biệt.",
     "Gameplay: mô tả core loop, đầu vào, điều kiện thắng/thua.",
     "Cơ chế: làm rõ quy tắc, giới hạn và tình huống ngoại lệ.",
     "Kỹ thuật & kiểm thử: chọn phạm vi MVP và cách đo kết quả."
    ]));
  }
  return;
 }
 showModal("AI Review — Game Design Document",
  '<p>'+escapeHTML(result.summary||"")+'</p>'+
  format("Điểm mạnh",result.strengths)+
  format("Vấn đề cần xử lý",result.issues)+
  format("Đề xuất",result.recommendations));
}
function slug(s){return String(s||"game-design").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,55).toLowerCase()||"document";}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportMarkdown(p){
 const cover=normalizeCover(p.gdd.cover);
 const fields=coverRows(cover).filter(([,value])=>value).map(([label,value])=>"- **"+label+":** "+value).join("\n");
 return "# GAME DESIGN DOCUMENT\n\n# "+p.gdd.title+"\n\n"+
  (fields?"## Trang bìa\n\n"+fields+"\n\n---\n\n":"")+
  p.gdd.sections.map((section,i)=>"## "+(i+1)+". "+section.title+"\n\n"+(section.content||"")).join("\n\n---\n\n")+
  "\n";
}
function hideGddPdfOverlay(revokePending=true){
 const overlay=$("gddExportOverlay");
 if(overlay){overlay.hidden=true;overlay.setAttribute("aria-hidden","true");overlay.classList.remove("is-ready");}
 if(revokePending&&state.gddPdfUrl){
  URL.revokeObjectURL(state.gddPdfUrl);
  state.gddPdfUrl=null;state.gddPdfBlob=null;state.gddPdfFilename="";
 }
}
function setGddPdfOverlay({title,message,page=0,total=0,ready=false,actions=false}){
 const overlay=$("gddExportOverlay");
 if(!overlay)return;
 overlay.hidden=false;overlay.setAttribute("aria-hidden","false");
 overlay.dataset.exportState=ready?"ready":"working";
 overlay.classList.toggle("is-ready",ready);
 overlay.querySelector(".gdd-export-dialog")?.setAttribute("aria-busy",String(!ready));
 $("gddExportTitle").textContent=title;
 $("gddExportMessage").textContent=message;
 const percent=total?Math.max(0,Math.min(100,Math.round(page/total*100))):ready?100:0;
 const progress=overlay.querySelector('[role="progressbar"]');
 progress?.setAttribute("aria-valuenow",String(percent));
 $("gddExportProgressBar").style.width=percent+"%";
 $("gddExportProgressText").textContent=total
  ?(ready?"ĐÃ HOÀN TẤT "+total+" / "+total+" TRANG":"ĐANG XUẤT TRANG "+page+" / "+total)
  :"ĐANG KHỞI TẠO...";
 $("gddExportSpinner").hidden=ready;
 $("gddExportOpen").hidden=!actions;
 $("gddExportDownload").hidden=!actions;
 $("gddExportClose").hidden=!actions;
}
function beginGddPdfExport(){
 hideGddPdfOverlay(true);
 setGddPdfOverlay({
  title:"ĐANG CHUẨN BỊ PDF",
  message:"Đang dựng tài liệu A4 và chuẩn bị các trang. Tệp chỉ mở sau khi xuất hoàn tất."
 });
}
function updateGddPdfProgress(page,total){
 setGddPdfOverlay({
  title:"ĐANG XUẤT PDF",
  message:"Đang kết xuất từng trang A4 chất lượng cao. Vui lòng giữ cửa sổ này mở.",
  page,total
 });
}
function showGddPdfReady(total){
 setGddPdfOverlay({
  title:"PDF ĐÃ SẴN SÀNG",
  message:"Tài liệu đã được kết xuất hoàn tất. Trình duyệt đang chặn tab tự mở; chọn cách mở hoặc tải PDF bên dưới.",
  page:total,total,ready:true,actions:true
 });
}
function retainOpenedPdfUrl(url){
 setTimeout(()=>URL.revokeObjectURL(url),10*60*1000);
}
function openPendingGddPdf(){
 if(!state.gddPdfUrl||!state.gddPdfBlob)return;
 let tab=null;
 try{tab=window.open(state.gddPdfUrl,"_blank");}catch{}
 if(tab){
  try{tab.opener=null;}catch{}
  retainOpenedPdfUrl(state.gddPdfUrl);
  state.gddPdfUrl=null;state.gddPdfBlob=null;state.gddPdfFilename="";
  hideGddPdfOverlay(false);
  notify("Đã mở PDF hoàn chỉnh trong tab mới.");
  return;
 }
 download(state.gddPdfBlob,state.gddPdfFilename||"GDD.pdf");
 hideGddPdfOverlay(true);
 notify("Trình duyệt tiếp tục chặn tab mới. PDF đã được tải về máy.");
}
function downloadPendingGddPdf(){
 if(!state.gddPdfBlob)return;
 download(state.gddPdfBlob,state.gddPdfFilename||"GDD.pdf");
 hideGddPdfOverlay(true);
 notify("Đã tải PDF hoàn chỉnh về máy.");
}
async function exportPDF(p,openForPrint=false){
 const target=$("gddPagesPreview");
 if(!target)throw Error("Không tìm thấy các trang GDD.");
 // Keep the current tab visible while the PDF is being prepared and rasterized.
 target.hidden=false;
 const restorePosition=window.scrollY;
 const savedCaret=captureGddCaret(target);
 const button=$("exportMenu");
 const label=button.textContent;
 button.disabled=true;
 button.textContent="ĐANG CHUẨN BỊ PDF...";
 beginGddPdfExport();
 try{
  // Give the browser a frame to paint the waiting screen before laying out A4.
  await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
  renderGddPages(p,target);
  await ensureGddPdfLibraries();
  const pdf=await createGddPDF(target,{
   onProgress:({page,total})=>{
    button.textContent="ĐANG XUẤT "+page+"/"+total+" TRANG";
    updateGddPdfProgress(page,total);
   }
  });
  const filename=slug(p.gdd.title)+".pdf";
  const pageTotal=target.querySelectorAll(".gdd-sheet").length;
  if(openForPrint){
   // The new tab is opened only after the last page has been rasterized.
   const url=URL.createObjectURL(pdf);
   setGddPdfOverlay({
    title:"PDF ĐÃ SẴN SÀNG",
    message:"Đã kết xuất xong toàn bộ "+target.querySelectorAll(".gdd-sheet").length+" trang A4. Đang mở tài liệu...",
    page:pageTotal,total:pageTotal,ready:true
   });
   let tab=null;
   try{tab=window.open(url,"_blank");}catch{}
   if(tab){
    try{tab.opener=null;}catch{}
    retainOpenedPdfUrl(url);
    hideGddPdfOverlay(false);
    notify("Đã mở PDF hoàn chỉnh trong tab mới. Chọn In trong trình đọc PDF.");
   }else{
    state.gddPdfUrl=url;state.gddPdfBlob=pdf;state.gddPdfFilename=filename;
    showGddPdfReady(pageTotal);
   }
  }else{
   setGddPdfOverlay({
    title:"PDF ĐÃ HOÀN TẤT",
    message:"Đã kết xuất xong toàn bộ "+target.querySelectorAll(".gdd-sheet").length+" trang A4. Đang lưu tệp về máy...",
    page:pageTotal,total:pageTotal,ready:true
   });
   download(pdf,filename);
   hideGddPdfOverlay(true);
   notify("Đã xuất PDF A4 từ chính tài liệu đang chỉnh sửa.");
  }
 }finally{
  button.disabled=false;button.textContent=label;
  // Restore the live editable pages after the PDF capture.
  if(currentProject()?.id===p.id){
   refreshGddPreview(savedCaret);
   window.scrollTo({top:restorePosition,behavior:"instant"});
  }
 }
}
async function exportDocument(type){
 const p=currentProject();if(!p)return;
 flushChapter();
 const name=slug(p.gdd.title);
 $("exportOptions").hidden=true;
 try{
  if(type==="markdown")download(new Blob([exportMarkdown(p)],{type:"text/markdown;charset=utf-8"}),name+".md");
  else if(type==="json")download(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}),name+".json");
  else if(type==="docx")download(createDocx(p),name+".docx");
  else if(type==="pdf"||type==="print"){await exportPDF(p,type==="print");return}
  if(type!=="pdf"&&type!=="print")notify("Đã xuất "+type.toUpperCase()+" với nội dung GDD hiện tại.");
 }catch(e){
  hideGddPdfOverlay(true);
  notify("Không thể xuất tài liệu: "+String(e.message||e),"error");
 }
}
function backup(){download(new Blob([JSON.stringify({app:"fg-idea-forge",version:1,exportedAt:now(),projects:state.projects},null,2)],{type:"application/json"}),"fg-idea-forge-backup-"+new Date().toISOString().slice(0,10)+".json");notify("Đã tải bản sao lưu.");}
async function importBackup(file){if(!file)return;if(file.size>5_000_000){notify("Tệp sao lưu quá lớn (tối đa 5 MB).","error");return;}try{const data=JSON.parse(await file.text());if(data.app!=="fg-idea-forge"||!Array.isArray(data.projects))throw Error("Đây không phải bản sao lưu IdeaForge.");let added=0;for(const p of data.projects.slice(0,200)){if(!p||typeof p.id!=="string"||typeof p.title!=="string")continue;if(state.projects.some(v=>v.id===p.id))continue;const sections=Array.isArray(p.gdd?.sections)?p.gdd.sections.slice(0,22).map(s=>({id:String(s.id||uid()).slice(0,60),title:String(s.title||"Untitled").slice(0,100),content:String(s.content||"").slice(0,14000),html:String(s.html||"").slice(0,160000),richTitle:String(s.richTitle||"").slice(0,6000),titleStyle:s.titleStyle&&typeof s.titleStyle==="object"?s.titleStyle:{}})):null;state.projects.push({id:p.id,title:p.title.slice(0,160),createdAt:p.createdAt||now(),updatedAt:p.updatedAt||now(),selection:validSelection(p.selection)?p.selection:null,keywordSource:p.keywordSource==="manual"||(!validSelection(p.selection)&&validProjectKeywords(p.keywords))?"manual":"spin",rawIdea:String(p.rawIdea||p.concept?.rawIdea||"").slice(0,4000),keywords:Array.isArray(p.keywords)?p.keywords.slice(0,3):[],concept:p.concept&&typeof p.concept==="object"?p.concept:null,gdd:sections?{title:String(p.gdd.title||p.title).slice(0,160),sections,cover:normalizeCover(p.gdd.cover),pageDecor:p.gdd.pageDecor&&typeof p.gdd.pageDecor==="object"?p.gdd.pageDecor:{},revisions:[]}:null});added++;}persist();renderLibrary();notify("Đã nhập "+added+" dự án mới.");}catch(e){notify(e.message||"Không nhập được dữ liệu.","error");}finally{$("backupFile").value="";}}
function attachEvents(){
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setView(btn.dataset.view)));
 $("menuToggle").addEventListener("click",()=>{const opened=document.querySelector(".nav").classList.toggle("mobile-open");$("menuToggle").setAttribute("aria-expanded",String(opened));});
 document.querySelectorAll("[data-lock]").forEach(btn=>btn.addEventListener("click",()=>{const i=Number(btn.dataset.lock);state.locks[i]=!state.locks[i];syncReels();}));
 document.querySelectorAll("[data-reroll]").forEach(btn=>btn.addEventListener("click",()=>spin([Number(btn.dataset.reroll)])));
 $("keywordModeSpin").addEventListener("click",()=>setKeywordMode("spin"));
 $("keywordModeManual").addEventListener("click",()=>setKeywordMode("manual"));
 $("generateRawConcept").addEventListener("click",()=>{if(rawIdea()&&state.keywordMode==="spin"&&!state.spinCount&&!state.ideaProjectId)setKeywordMode("manual");analyze($("generateRawConcept"));});
 $("rawIdea").addEventListener("input",()=>{if(state.activeIdeaController){state.activeIdeaController.cancelledBySpin=true;state.activeIdeaController.abort();}invalidateConcept();});
 document.querySelectorAll("[data-manual-keyword]").forEach(input=>input.addEventListener("input",()=>{
  const index=Number(input.dataset.manualKeyword);
  if(state.manualKeywords[index]===input.value)return;
  state.manualKeywords[index]=input.value;
  if(state.keywordMode==="manual"){
   if(state.activeIdeaController){
    state.activeIdeaController.cancelledBySpin=true;state.activeIdeaController.abort();
   }
   invalidateConcept();$("translationPanel").hidden=true;
  }
 }));
 $("applyManualKeywords").addEventListener("click",()=>{
  if(applyManualKeywordValues())analyze($("analyzeButton"));
 });
 $("manualCreateGdd").addEventListener("click",createDirectManualGdd);
 $("saveGddKeywords").addEventListener("click",()=>{
  const p=currentProject();if(!p)return;
  if(saveGddKeywordValues(p))notify("Đã lưu bộ 3 từ khóa của GDD.");
 });
 $("spinButton").addEventListener("click",()=>spin());$("randomizeAll").addEventListener("click",()=>{state.locks=[false,false,false];syncReels();notify("Đã mở khóa cả ba ô.");});
 $("analyzeButton").addEventListener("click",()=>analyze($("analyzeButton")));$("retryAnalysis").addEventListener("click",()=>analyze($("retryAnalysis")));$("saveIdea").addEventListener("click",saveIdea);
 $("copyKeywords").addEventListener("click",async()=>{const k=getActiveKeywords();try{await navigator.clipboard.writeText(k.map(x=>x.en+" — "+x.vi).join("\n"));notify("Đã sao chép bộ từ khóa.");}catch{notify("Không thể truy cập clipboard.","error");}});
 $("createGdd").addEventListener("click",()=>{const p=getOrCreateProject(true);if(p){openDocument(p.id);generateGdd();}});
 $("librarySearch").addEventListener("input",renderLibrary);
 $("libraryList").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.open)openIdea(b.dataset.open);if(b.dataset.document)openDocument(b.dataset.document);if(b.dataset.delete)removeProject(b.dataset.delete);});
 $("backupExport").addEventListener("click",backup);$("backupImport").addEventListener("click",()=>$("backupFile").click());$("backupFile").addEventListener("change",e=>importBackup(e.target.files?.[0]));
 $("newGdd").addEventListener("click",newDocument);$("openGdd").addEventListener("click",chooseGdd);$("emptyNewGdd").addEventListener("click",newDocument);$("generateGdd").addEventListener("click",generateGdd);
 $("chapterList").addEventListener("click",e=>{const b=e.target.closest("[data-chapter]");if(b)switchChapter(Number(b.dataset.chapter));});
 $("gddChooseLogo").addEventListener("click",()=>$("gddCoverLogoFile").click());
 $("gddResetLogo").addEventListener("click",()=>{
  const p=currentProject();if(!p)return;
  p.gdd.cover.logoData="";p.updatedAt=now();persist();refreshGddPreview();
  notify("Đã khôi phục logo tay cầm mặc định.");
 });
 $("gddCoverLogoFile").addEventListener("change",e=>loadCoverLogo(e.target.files?.[0]));
 $("gddLogoSize").addEventListener("input",e=>{
  const n=Number(e.target.value);
  $("gddLogoSizeValue").textContent=n+" mm";
  const logo=$("gddPagesPreview").querySelector(".gdd-cover-logo");
  if(logo){logo.style.width=n+"mm";logo.style.height="auto";logo.dataset.gddLogoWidth=String(n);}
 });
 $("gddLogoSize").addEventListener("change",e=>{
  const p=currentProject();if(!p)return;
  p.gdd.cover.logoWidth=Number(e.target.value);p.updatedAt=now();persist();schedulePageLayout();
 });
 $("gddExportOpen").addEventListener("click",openPendingGddPdf);
 $("gddExportDownload").addEventListener("click",downloadPendingGddPdf);
 $("gddExportClose").addEventListener("click",()=>hideGddPdfOverlay(true));
 window.addEventListener("scroll",syncOutlineToViewport,{passive:true});window.addEventListener("resize",syncOutlineToViewport,{passive:true});
 const formatToolbar=$("gddFormatToolbar");
 formatToolbar.addEventListener("wheel",e=>{if(e.shiftKey&&Math.abs(e.deltaY)>Math.abs(e.deltaX)){formatToolbar.scrollLeft+=e.deltaY;e.preventDefault();}},{passive:false});
 const siteHeader=document.querySelector(".topbar");
 const syncGddToolbarHeight=()=>{
  const headerHeight=Math.ceil(siteHeader?.getBoundingClientRect().height||80);
  document.documentElement.style.setProperty("--if-header-height",headerHeight+"px");
  document.documentElement.style.setProperty(
   "--gdd-toolbar-height",Math.ceil(formatToolbar.getBoundingClientRect().height)+"px");
 };
 if(typeof ResizeObserver!=="undefined"){
  const observer=new ResizeObserver(syncGddToolbarHeight);
  observer.observe(formatToolbar);
  if(siteHeader)observer.observe(siteHeader);
 }
 window.addEventListener("resize",syncGddToolbarHeight,{passive:true});
 requestAnimationFrame(syncGddToolbarHeight);
 initGddRichToolbar($("gddFormatToolbar"),activePageEditor,editor=>{
  // Formatting a selection modifies the actual printed paper and autosaves it.
  editor.dispatchEvent(new Event("input",{bubbles:true}));
 });
 $("gddPagesPreview").addEventListener("paste",event=>{
  const field=event.target.closest("[contenteditable=true]");
  if(!field)return;
  event.preventDefault();
  const html=event.clipboardData?.getData("text/html");
  if(field.classList.contains("gdd-page-editor")&&html)
   document.execCommand("insertHTML",false,sanitizeRichHTML(html,document));
  else
   document.execCommand("insertText",false,event.clipboardData?.getData("text/plain")||"");
 });
 let titlePreviewTimer=null;
 $("gddTitle").addEventListener("input",e=>{
  const p=currentProject();if(!p)return;
  p.gdd.title=e.target.value.slice(0,160);p.title=p.gdd.title||"Untitled";
  p.updatedAt=now();persist();
  clearTimeout(titlePreviewTimer);
  titlePreviewTimer=setTimeout(()=>{
   if(currentProject()?.id===p.id)refreshGddPreview();
  },180);
 });
 $("gddTitle").addEventListener("blur",()=>{
  clearTimeout(titlePreviewTimer);
  refreshGddPreview();
 });
 $("addChapter").addEventListener("click",async()=>{
 const p=currentProject();if(!p)return;flushChapter();
 const name=await askText("Thêm chương GDD","Tên chương mới","Ghi chú thiết kế",{placeholder:"Ví dụ: Hệ thống nhiệm vụ...",confirmText:"Tạo chương"});
 if(name===null)return;if(!name.trim()){notify("Tên chương không được để trống.","error");return;}
 if(currentProject()?.id!==p.id)return;
 p.gdd.sections.push({id:uid(),title:name.trim().slice(0,100),content:""});
 state.chapterIndex=p.gdd.sections.length-1;persist();renderStudio();
});
 $("renameChapter").addEventListener("click",()=>modifyChapter("rename"));$("moveChapterUp").addEventListener("click",()=>modifyChapter("up"));$("moveChapterDown").addEventListener("click",()=>modifyChapter("down"));$("deleteChapter").addEventListener("click",()=>modifyChapter("delete"));
 $("copyIdea").addEventListener("click",async()=>{if(!state.concept)return;const c=state.concept;const lines=["# "+c.title,"",c.pitch,"","## Core Loop",c.coreLoop,"","## Mechanics",...(c.mechanics||[]).map(v=>"- "+v),"","## MVP",c.mvp];try{await navigator.clipboard.writeText(lines.join("\n"));notify("Đã sao chép concept để chia sẻ.");}catch{notify("Không thể truy cập clipboard.","error");}});
 $("snapshotGdd").addEventListener("click",createRevision);$("restoreGdd").addEventListener("click",showRevisions);$("aiRefine").addEventListener("click",refineChapter);$("aiReview").addEventListener("click",reviewGdd);
 $("exportMenu").addEventListener("click",()=>$("exportOptions").hidden=!$("exportOptions").hidden);
 document.querySelectorAll("[data-export]").forEach(b=>b.addEventListener("click",()=>exportDocument(b.dataset.export)));
 document.addEventListener("click",e=>{if(!e.target.closest(".export-wrap"))$("exportOptions").hidden=true;});
 $("modalClose").addEventListener("click",closeModal);$("modalCancel").addEventListener("click",closeModal);$("modal").addEventListener("click",e=>{if(e.target===$("modal"))closeModal();});
 $("modalConfirm").addEventListener("click",()=>{const action=state.modalAction;state.modalAction=null;if(action)action();closeModal();});
 $("operationHide").addEventListener("click",()=>setOperationMinimized(true));
 $("operationChip").addEventListener("click",()=>setOperationMinimized(false));
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("modal").hidden)closeModal();if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="s"&&currentProject()&&$("studioView").classList.contains("active")){e.preventDefault();flushChapter();notify("Đã lưu GDD.");}});
}
async function init(){state.projects=read();applyIcons(document);attachEvents();syncReels();renderKeywordMode();
 let resizeFrame=0;
 window.addEventListener("resize",()=>{
  if(resizeFrame||state.spinning)return;
  resizeFrame=window.requestAnimationFrame(()=>{
   resizeFrame=0;if(state.spinning)return;
   for(let i=0;i<3;i++)resetRotor(i,GROUPS[i].items,state.selection[i],true);
  });
 },{passive:true});const copy=document.querySelector(".system-copy");try{const r=await fetch("/api/status");const data=await r.json();state.aiReady=!!data.aiConfigured;if(copy)copy.textContent=state.aiReady?"AI sẵn sàng":"AI chưa cấu hình";}catch{if(copy)copy.textContent="Chế độ cục bộ";}}
init();