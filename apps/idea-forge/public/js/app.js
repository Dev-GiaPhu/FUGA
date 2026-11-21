import {GROUPS,diversePick,validSelection,getKeywords} from "./keywords.js";
import {generateOfflineConcept,generateOfflineGdd} from "./offline-engine.js";
import {createDocx} from "./docx.js";
import {icon,applyIcons} from "./icons.js";
import {resetRotor,spinRotor} from "./reel-engine.js";
const $=id=>document.getElementById(id);
const escapeHTML=value=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
const STORE="fg-idea-forge-projects-v1";
const CHAPTERS=[["overview","Tổng quan","Ý tưởng tổng quát, tầm nhìn, đối tượng người chơi."],["gameplay","Gameplay cốt lõi","Core loop, thao tác và cảm giác chơi."],["mechanics","Cơ chế gameplay","Quy tắc, điều khiển, các hệ thống tương tác."],["progression","Tiến trình","Khó dần, nâng cấp và phần thưởng."],["world","Thế giới & cốt truyện","Bối cảnh, sự kiện, nhân vật."],["levels","Thiết kế màn chơi","Cấu trúc và nhịp trải nghiệm."],["art","Hình ảnh & giao diện","Art direction, camera, UI, UX."],["audio","Âm thanh","Nhạc nền, SFX và phản hồi."],["technical","Kỹ thuật","Nền tảng, engine và hệ thống."],["production","Kế hoạch sản xuất","MVP, milestone, phạm vi và rủi ro."],["testing","Kiểm thử","Test, tiêu chí chấp nhận và playtest."]];
const state={selection:[0,1,2],locks:[false,false,false],recentPicks:[[],[],[]],lastAiError:"",spinCount:0,spinning:false,concept:null,ideaProjectId:null,projectId:null,chapterIndex:0,projects:[],toastTimer:null,saveTimer:null,modalAction:null,modalResolver:null,operationTimer:null,operationStart:0,operationHidden:false,aiReady:false,working:false,ideaRevision:0,activeIdeaController:null};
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
function translate(){const keywords=getKeywords(state.selection);$("translations").innerHTML=keywords.map((v,i)=>'<div class="translation-card"><small>'+String(i+1).padStart(2,"0")+' / '+escapeHTML(v.label)+'</small><strong>'+escapeHTML(v.en)+'</strong><span>'+escapeHTML(v.vi)+'</span></div>').join("");$("translationPanel").hidden=false;}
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
 const timeout=setTimeout(()=>controller.abort(),type==="idea"?39000:69000);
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
function renderAnalysis(){const c=state.concept;if(!c){$("analysisPanel").hidden=true;return;}const k=getKeywords(state.selection);$("analysisPanel").hidden=false;$("analysisState").textContent=c.source==="offline"?"Bản phác thảo từ bộ quy tắc, chưa phải phân tích AI.":"Ý tưởng được AI phát triển từ ba từ khóa.";let html='<div class="concept-cover"><div class="tag">'+(c.source==="offline"?"RULE-BASED DRAFT / NO AI":"AI GAME CONCEPT / IDEAFORGE")+'</div><h3>'+escapeHTML(c.title||"Untitled Concept")+'</h3><p>'+escapeHTML(c.pitch||"")+'</p><div class="concept-pills">'+k.map(v=>"<span>"+escapeHTML(v.en)+"</span>").join("")+"</div></div>";html+='<div class="analysis-grid">'+analysisCard("01 / ANALYSIS","Phân tích từ khóa",c.keywordAnalysis,true)+analysisCard("02 / CORE LOOP","Vòng lặp gameplay",c.coreLoop)+analysisCard("03 / GAME SYSTEMS","Cơ chế gameplay",c.mechanics)+analysisCard("04 / THE HOOK","Điểm khác biệt",c.uniqueHook)+analysisCard("05 / PROGRESSION","Tiến trình",c.progression)+analysisCard("06 / VERTICAL SLICE","Bản thử nghiệm MVP",c.mvp)+analysisCard("07 / PRODUCTION RISKS","Rủi ro phát triển",c.risks)+analysisCard("08 / SCOPE","Đánh giá phạm vi",c.scope)+"</div>";$("analysisContent").innerHTML=html;}
function thoughtMarkup(){
 const waves=Array.from({length:17},()=>"<i></i>").join("");
 return '<div class="thinking-panel"><div class="thinking-head"><div class="thinking-orbit" aria-hidden="true"><span class="thinking-core">'+icon("brain-circuit")+'</span></div><div><div class="thinking-header"><span class="thinking-kicker">IDEAFORGE · ANALYSIS ENGINE</span><span class="thinking-phase">ĐANG XỬ LÝ</span></div><strong>Đang phát triển ý tưởng game</strong><p id="thinkingMessage">Đã tạo bản nháp. Đang kết nối Gemini để phân tích chuyên sâu...</p></div></div><div class="thinking-stages"><div class="thinking-stage is-done">'+icon("check-circle")+' Chuẩn bị từ khóa</div><div class="thinking-stage is-active">'+icon("brain-circuit")+' Đợi AI phản hồi</div><div class="thinking-stage">'+icon("file-check-2")+' Kiểm tra kết quả</div></div><div class="thinking-bottom"><span class="thinking-wave" aria-hidden="true">'+waves+'</span><span class="thinking-time" id="thinkingElapsed">00:00 · ĐANG PHÂN TÍCH</span></div></div>';
}
async function analyze(button=$("analyzeButton")){
 if(state.spinning||state.working)return;
 const revision=state.ideaRevision;
 const keywords=getKeywords(state.selection);
 const existing=state.concept;
 // Preserve an existing manually saved concept during AI retries; otherwise show a fresh draft.
 if(!existing||existing.source!=="offline"){state.concept=generateOfflineConcept(keywords);state.ideaProjectId=null;}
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
  const result=await callAI("idea",{keywords},button);
  // Ignore responses for a keyword set the user has already spun away from.
  if(revision!==state.ideaRevision)return;
  if(result){
   state.concept={...result,source:"ai"};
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
function getOrCreateProject(requireConcept=false){if(requireConcept&&!state.concept){notify("Hãy phân tích ý tưởng trước.","error");return null;}let p=state.projects.find(v=>v.id===state.ideaProjectId);if(!p){p={id:uid(),title:state.concept?.title||"Untitled Game",createdAt:now(),updatedAt:now(),selection:state.selection.slice(),keywords:getKeywords(state.selection),concept:state.concept,gdd:null};state.projects.unshift(p);state.ideaProjectId=p.id;}else{p.title=state.concept?.title||p.title;p.selection=state.selection.slice();p.keywords=getKeywords(state.selection);p.concept=state.concept;p.updatedAt=now();}persist();return p;}
function saveIdea(){const p=getOrCreateProject(true);if(p)notify("Đã lưu vào Thư viện: "+p.title);}
function renderLibrary(){const search=$("librarySearch").value.toLocaleLowerCase("vi");const list=state.projects.filter(p=>(p.title+" "+(p.keywords||[]).map(w=>w.en+" "+w.vi).join(" ")).toLocaleLowerCase("vi").includes(search)).sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)));$("libraryEmpty").hidden=!!list.length;$("libraryList").innerHTML=list.map(p=>{const tags=(p.keywords||[]).map(v=>v.en).join(" / ");return '<article class="library-card"><div class="card-top"><span>'+(p.gdd?"GDD DOCUMENT":"IDEA CONCEPT")+'</span><span>'+escapeHTML(formatDate(p.updatedAt))+'</span></div><h3>'+escapeHTML(p.title)+'</h3><p>'+escapeHTML(tags||"Tài liệu mới")+'</p><div class="card-actions"><button data-open="'+escapeHTML(p.id)+'">'+icon("external-link")+' MỞ Ý TƯỞNG</button><button data-document="'+escapeHTML(p.id)+'">'+icon("file-text")+' GDD STUDIO</button><button class="danger" data-delete="'+escapeHTML(p.id)+'">'+icon("trash-2")+'</button></div></article>';}).join("");}
function openIdea(id){const p=state.projects.find(v=>v.id===id);if(!p)return;state.ideaProjectId=p.id;state.selection=validSelection(p.selection)?p.selection.slice():[0,1,2];state.locks=[false,false,false];state.concept=p.concept||null;syncReels();translate();renderAnalysis();$("analysisNotice").hidden=true;setView("forge");}
function removeProject(id){const p=state.projects.find(v=>v.id===id);if(!p)return;showModal("Xóa dự án?",'<p>Bạn sắp xóa <strong>'+escapeHTML(p.title)+'</strong> cùng GDD và lịch sử phiên bản. Hành động này không thể hoàn tác.</p>',()=>{state.projects=state.projects.filter(v=>v.id!==id);if(state.projectId===id)state.projectId=null;if(state.ideaProjectId===id)state.ideaProjectId=null;persist();renderLibrary();notify("Đã xóa dự án.");},"XÓA DỰ ÁN");}
function blankGdd(title){return {title:title||"Untitled Game Design",sections:CHAPTERS.map(s=>({id:s[0],title:s[1],content:""})),revisions:[]};}
function ensureGdd(p){if(!p.gdd)p.gdd=blankGdd(p.title);if(!Array.isArray(p.gdd.revisions))p.gdd.revisions=[];}
function newDocument(){const p={id:uid(),title:"Untitled Game Design",createdAt:now(),updatedAt:now(),selection:null,keywords:[],concept:null,gdd:blankGdd("Untitled Game Design")};state.projects.unshift(p);state.projectId=p.id;state.chapterIndex=0;persist();renderStudio();notify("Đã tạo GDD mới.");}
function openDocument(id){const p=state.projects.find(v=>v.id===id);if(!p)return;ensureGdd(p);state.projectId=id;state.chapterIndex=0;persist();setView("studio");}
function renderStudio(){const p=currentProject();$("studioEmpty").hidden=!!p;$("studioWorkspace").hidden=!p;if(!p)return;ensureGdd(p);const sections=p.gdd.sections;if(!sections.length)p.gdd.sections=blankGdd(p.title).sections;if(state.chapterIndex>=p.gdd.sections.length)state.chapterIndex=0;$("gddTitle").value=p.gdd.title||p.title;$("gddMeta").textContent="GAME DESIGN DOCUMENT / "+p.gdd.sections.length+" SECTIONS / "+p.gdd.revisions.length+" REVISIONS";renderChapters();renderChapter();}
function renderChapters(){const p=currentProject();if(!p)return;$("chapterList").innerHTML=p.gdd.sections.map((s,i)=>'<button class="chapter-link'+(i===state.chapterIndex?" active":"")+'" data-chapter="'+i+'"><span>'+String(i+1).padStart(2,"0")+'</span>'+escapeHTML(s.title)+'</button>').join("");}
function renderChapter(){const p=currentProject();if(!p)return;const section=p.gdd.sections[state.chapterIndex];if(!section)return;$("chapterTitle").textContent=section.title;$("chapterHint").textContent=CHAPTERS.find(c=>c[0]===section.id)?.[2]||"Chương tùy chỉnh";$("chapterEditor").textContent=section.content||"";updateWordCount();}
function updateWordCount(){const p=currentProject();if(!p)return;const text=p.gdd.sections.map(s=>s.content||"").join(" ");$("wordCount").textContent=(text.trim()?text.trim().split(/\s+/).length:0)+" TỪ";}
function saveChapter(){const p=currentProject();if(!p)return;const chapter=p.gdd.sections[state.chapterIndex];if(!chapter)return;chapter.content=$("chapterEditor").innerText.replace(/\u00a0/g," ");p.updatedAt=now();$("saveStatus").textContent="ĐANG LƯU...";clearTimeout(state.saveTimer);state.saveTimer=setTimeout(()=>{persist();updateWordCount();},420);}
function flushChapter(){clearTimeout(state.saveTimer);saveChapter();clearTimeout(state.saveTimer);persist();}
function switchChapter(i){const p=currentProject();if(!p||i<0||i>=p.gdd.sections.length)return;flushChapter();state.chapterIndex=i;renderChapters();renderChapter();}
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
function createRevision(){const p=currentProject();if(!p)return;flushChapter();p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,sections:JSON.parse(JSON.stringify(p.gdd.sections))});p.gdd.revisions=p.gdd.revisions.slice(-20);p.updatedAt=now();persist();renderStudio();notify("Đã lưu phiên bản GDD.");}
function showRevisions(){const p=currentProject();if(!p)return;const versions=p.gdd.revisions;if(!versions.length){showModal("Lịch sử phiên bản","<p>Chưa có phiên bản đã lưu. Chọn “LƯU PHIÊN BẢN” để tạo bản chụp tài liệu.</p>");return;}const html='<p>Chọn phiên bản để phục hồi. Nội dung hiện tại sẽ được sao lưu trước khi thay đổi.</p>'+versions.map((v,i)=>'<p><button class="secondary-btn compact" data-restore="'+i+'">PHIÊN BẢN '+(i+1)+' · '+escapeHTML(formatDate(v.date))+'</button></p>').join("");showModal("Lịch sử GDD",html);$("modalBody").querySelectorAll("[data-restore]").forEach(btn=>btn.addEventListener("click",()=>restoreRevision(Number(btn.dataset.restore))));}
function restoreRevision(index){const p=currentProject(),rev=p?.gdd?.revisions[index];if(!rev)return;flushChapter();p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,sections:JSON.parse(JSON.stringify(p.gdd.sections))});p.gdd.revisions=p.gdd.revisions.slice(-20);p.gdd.title=rev.title;p.gdd.sections=JSON.parse(JSON.stringify(rev.sections));state.chapterIndex=0;persist();closeModal();renderStudio();notify("Đã phục hồi phiên bản và giữ bản sao tài liệu cũ.");}
async function generateGdd(){
 if(state.working)return;
 let p=currentProject();
 if(!p)p=getOrCreateProject(false);
 if(!p)return;ensureGdd(p);
 state.projectId=p.id;
 const existing=p.gdd.sections.some(section=>section.content.trim());
 if(existing){
  const yes=await askConfirm("Tạo lại toàn bộ GDD?","AI sẽ viết lại các chương dựa trên ý tưởng hiện tại. IdeaForge sẽ tự lưu phiên bản tài liệu trước khi thay thế.","Lưu bản cũ và tiếp tục");
  if(!yes)return;
  p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,sections:JSON.parse(JSON.stringify(p.gdd.sections))});
  p.gdd.revisions=p.gdd.revisions.slice(-20);persist();
 }
 const result=await callAI("gdd",{keywords:p.keywords.length===3?p.keywords:getKeywords(state.selection),concept:p.concept||{},sections:existing?p.gdd.sections:[]},$("generateGdd"));
 if(!result){
  if(!existing){
   const keywords=p.keywords.length===3?p.keywords:getKeywords(state.selection);
   const seed=p.concept||generateOfflineConcept(keywords);
   const fallback=generateOfflineGdd(seed,keywords);
   p.gdd.title=fallback.title;p.gdd.sections=fallback.sections;p.updatedAt=now();
   persist();
   notify("Gemini chưa phản hồi. Đã tạo GDD nháp không-AI để bạn tiếp tục chỉnh sửa.","error");
  }else notify("GDD hiện tại được giữ nguyên vì AI chưa hoàn thành.","error");
  renderStudio();return;
 }
 p.gdd.title=result.title||p.title;
 p.gdd.sections=result.sections.map(section=>({id:String(section.id||uid()),title:String(section.title||"Chương"),content:String(section.content||"")}));
 p.updatedAt=now();state.chapterIndex=0;persist();renderStudio();notify("GDD mới đã hoàn tất.");
}
async function refineChapter(){
 const p=currentProject();if(!p||state.working)return;
 flushChapter();
 const chapter=p.gdd.sections[state.chapterIndex];
 const instructions=await askText("AI viết lại chương","Bạn muốn AI nâng cấp phần nào?", "",{
  multiline:true,placeholder:"Ví dụ: Hãy bổ sung các điều kiện thắng/thua, ví dụ gameplay, tình huống ngoại lệ và hướng dẫn cho Unity...",
  hint:"Bạn có thể viết hướng dẫn cụ thể hoặc chọn một gợi ý nhanh bên dưới. Nội dung chương hiện tại sẽ không bị thay đổi cho đến khi bạn xác nhận áp dụng.",
  presets:[
   "Làm rõ gameplay loop và các quy tắc tương tác.",
   "Bổ sung ví dụ thực tế, tình huống ngoại lệ và điều kiện thắng/thua.",
   "Tối ưu phạm vi cho một nhóm indie nhỏ, ưu tiên MVP.",
   "Viết chuyên nghiệp hơn, dễ hiểu và có khả năng triển khai."
  ],confirmText:"Bắt đầu biên soạn"
 });
 if(instructions===null)return;
 const result=await callAI("refine",{title:chapter.title,projectTitle:p.gdd.title,content:chapter.content,instructions},$("aiRefine"));
 if(!result)return;
 showModal("Xem trước nội dung AI",'<p>'+escapeHTML(result.note||"AI đã biên soạn lại chương.")+'</p><div class="form-preview"><strong>Nội dung đề xuất</strong><div style="white-space:pre-wrap;max-height:340px;overflow:auto">'+escapeHTML(result.content)+'</div></div><p class="form-hint">Nội dung hiện tại chưa bị thay đổi. Chọn Áp dụng để lưu bản cũ và thay thế.</p>',()=>{
   // Save snapshot but do not call createRevision(), which re-renders the editor.
   p.gdd.revisions.push({id:uid(),date:now(),title:p.gdd.title,sections:JSON.parse(JSON.stringify(p.gdd.sections))});
   p.gdd.revisions=p.gdd.revisions.slice(-20);
   chapter.content=result.content;p.updatedAt=now();persist();renderStudio();notify("Đã áp dụng nội dung mới vào GDD.");
 },"Áp dụng nội dung");
}
async function reviewGdd(){const p=currentProject();if(!p)return;flushChapter();const result=await callAI("review",{title:p.gdd.title,sections:p.gdd.sections},$("aiReview"));if(!result)return;const section=(name,items)=>'<h4>'+name+'</h4><ul>'+(items||[]).map(x=>'<li>'+escapeHTML(x)+'</li>').join("")+"</ul>";showModal("AI Review — Game Design Document","<p>"+escapeHTML(result.summary)+"</p>"+section("Điểm mạnh",result.strengths)+section("Vấn đề cần xử lý",result.issues)+section("Đề xuất",result.recommendations));}
function slug(s){return String(s||"game-design").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9-]+/g,"-").replace(/^-+|-+$/g,"").slice(0,55).toLowerCase()||"document";}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportMarkdown(p){return "# "+p.gdd.title+"\n\n> IdeaForge — Game Design Document\n\n"+p.gdd.sections.map((s,i)=>"## "+(i+1)+". "+s.title+"\n\n"+s.content).join("\n\n---\n\n");}
function printGdd(p){const windowRef=window.open("","_blank");if(!windowRef){notify("Trình duyệt chặn cửa sổ in. Hãy cho phép popup.","error");return;}const body=p.gdd.sections.map((s,i)=>'<section style="break-inside:avoid"><h2>'+(i+1)+'. '+escapeHTML(s.title)+'</h2><div style="white-space:pre-wrap;line-height:1.8">'+escapeHTML(s.content)+'</div></section>').join("");windowRef.document.write('<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>'+escapeHTML(p.gdd.title)+'</title><style>body{font:12pt/1.6 Arial,sans-serif;color:#252525;max-width:800px;margin:35px auto;padding:0 30px}h1{font-size:32pt}h2{font-size:18pt;margin-top:35px;border-bottom:1px solid #ddd;padding-bottom:10px}small{color:#888}@page{margin:18mm}section{page-break-inside:auto}</style></head><body><small>IDEAFORGE / GAME DESIGN DOCUMENT</small><h1>'+escapeHTML(p.gdd.title)+'</h1>'+body+'<script>window.onload=function(){window.print();};<\/script></body></html>');windowRef.document.close();}
function exportDocument(type){const p=currentProject();if(!p)return;flushChapter();const name=slug(p.gdd.title);if(type==="markdown")download(new Blob([exportMarkdown(p)],{type:"text/markdown;charset=utf-8"}),name+".md");else if(type==="json")download(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}),name+".json");else if(type==="docx")download(createDocx(p),name+".docx");else if(type==="pdf")printGdd(p);$("exportOptions").hidden=true;notify(type==="pdf"?"Chọn Lưu dưới dạng PDF trong hộp thoại in.":"Đã xuất tài liệu.");}
function backup(){download(new Blob([JSON.stringify({app:"fg-idea-forge",version:1,exportedAt:now(),projects:state.projects},null,2)],{type:"application/json"}),"fg-idea-forge-backup-"+new Date().toISOString().slice(0,10)+".json");notify("Đã tải bản sao lưu.");}
async function importBackup(file){if(!file)return;if(file.size>5_000_000){notify("Tệp sao lưu quá lớn (tối đa 5 MB).","error");return;}try{const data=JSON.parse(await file.text());if(data.app!=="fg-idea-forge"||!Array.isArray(data.projects))throw Error("Đây không phải bản sao lưu IdeaForge.");let added=0;for(const p of data.projects.slice(0,200)){if(!p||typeof p.id!=="string"||typeof p.title!=="string")continue;if(state.projects.some(v=>v.id===p.id))continue;const sections=Array.isArray(p.gdd?.sections)?p.gdd.sections.slice(0,22).map(s=>({id:String(s.id||uid()).slice(0,60),title:String(s.title||"Untitled").slice(0,100),content:String(s.content||"").slice(0,14000)})):null;state.projects.push({id:p.id,title:p.title.slice(0,160),createdAt:p.createdAt||now(),updatedAt:p.updatedAt||now(),selection:validSelection(p.selection)?p.selection:null,keywords:Array.isArray(p.keywords)?p.keywords.slice(0,3):[],concept:p.concept&&typeof p.concept==="object"?p.concept:null,gdd:sections?{title:String(p.gdd.title||p.title).slice(0,160),sections,revisions:[]}:null});added++;}persist();renderLibrary();notify("Đã nhập "+added+" dự án mới.");}catch(e){notify(e.message||"Không nhập được dữ liệu.","error");}finally{$("backupFile").value="";}}
function attachEvents(){
 document.querySelectorAll("[data-view]").forEach(btn=>btn.addEventListener("click",()=>setView(btn.dataset.view)));
 $("menuToggle").addEventListener("click",()=>{const opened=document.querySelector(".nav").classList.toggle("mobile-open");$("menuToggle").setAttribute("aria-expanded",String(opened));});
 document.querySelectorAll("[data-lock]").forEach(btn=>btn.addEventListener("click",()=>{const i=Number(btn.dataset.lock);state.locks[i]=!state.locks[i];syncReels();}));
 document.querySelectorAll("[data-reroll]").forEach(btn=>btn.addEventListener("click",()=>spin([Number(btn.dataset.reroll)])));
 $("spinButton").addEventListener("click",()=>spin());$("randomizeAll").addEventListener("click",()=>{state.locks=[false,false,false];syncReels();notify("Đã mở khóa cả ba ô.");});
 $("analyzeButton").addEventListener("click",()=>analyze($("analyzeButton")));$("retryAnalysis").addEventListener("click",()=>analyze($("retryAnalysis")));$("saveIdea").addEventListener("click",saveIdea);
 $("copyKeywords").addEventListener("click",async()=>{const k=getKeywords(state.selection);try{await navigator.clipboard.writeText(k.map(x=>x.en+" — "+x.vi).join("\n"));notify("Đã sao chép bộ từ khóa.");}catch{notify("Không thể truy cập clipboard.","error");}});
 $("createGdd").addEventListener("click",()=>{const p=getOrCreateProject(true);if(p){openDocument(p.id);generateGdd();}});
 $("librarySearch").addEventListener("input",renderLibrary);
 $("libraryList").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.dataset.open)openIdea(b.dataset.open);if(b.dataset.document)openDocument(b.dataset.document);if(b.dataset.delete)removeProject(b.dataset.delete);});
 $("backupExport").addEventListener("click",backup);$("backupImport").addEventListener("click",()=>$("backupFile").click());$("backupFile").addEventListener("change",e=>importBackup(e.target.files?.[0]));
 $("newGdd").addEventListener("click",newDocument);$("emptyNewGdd").addEventListener("click",newDocument);$("generateGdd").addEventListener("click",generateGdd);
 $("chapterList").addEventListener("click",e=>{const b=e.target.closest("[data-chapter]");if(b)switchChapter(Number(b.dataset.chapter));});
 $("chapterEditor").addEventListener("input",saveChapter);$("chapterEditor").addEventListener("blur",flushChapter);
 $("chapterEditor").addEventListener("paste",e=>{e.preventDefault();const t=e.clipboardData.getData("text/plain");document.execCommand("insertText",false,t);});
 $("gddTitle").addEventListener("input",e=>{const p=currentProject();if(!p)return;p.gdd.title=e.target.value.slice(0,160);p.title=p.gdd.title||"Untitled";p.updatedAt=now();persist();});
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
async function init(){state.projects=read();applyIcons(document);attachEvents();syncReels();
 let resizeFrame=0;
 window.addEventListener("resize",()=>{
  if(resizeFrame||state.spinning)return;
  resizeFrame=window.requestAnimationFrame(()=>{
   resizeFrame=0;if(state.spinning)return;
   for(let i=0;i<3;i++)resetRotor(i,GROUPS[i].items,state.selection[i],true);
  });
 },{passive:true});const copy=document.querySelector(".system-copy");try{const r=await fetch("/api/status");const data=await r.json();state.aiReady=!!data.aiConfigured;if(copy)copy.textContent=state.aiReady?"AI sẵn sàng":"AI chưa cấu hình";}catch{if(copy)copy.textContent="Chế độ cục bộ";}}
init();