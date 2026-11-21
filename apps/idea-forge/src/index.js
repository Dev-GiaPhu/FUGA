const HEAD={"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"};
const SYSTEM="Bạn là senior game designer và technical designer. Viết bằng tiếng Việt rõ ràng, chuyên nghiệp. Mọi cơ chế phải gắn với core loop và kết hợp 3 từ khóa thành MỘT game thống nhất. Chỉ trả JSON theo yêu cầu, không markdown. Nêu giả định, phạm vi khả thi, MVP và rủi ro; không bịa kết quả playtest.";
const CHAPTERS=[["overview","Tổng quan","Tầm nhìn, đối tượng, thể loại, mục tiêu thiết kế"],["gameplay","Gameplay cốt lõi","Core loop, thao tác theo từng khoảnh khắc"],["mechanics","Cơ chế gameplay","Quy tắc, input, hệ thống và tương tác"],["progression","Tiến trình","Mở khóa, thử thách, cân bằng"],["world","Thế giới và cốt truyện","Bối cảnh, quy luật, câu chuyện"],["levels","Thiết kế màn chơi","Cấu trúc, onboarding, độ khó"],["art","Định hướng hình ảnh & UI","Art, camera, giao diện"],["audio","Âm thanh","Music, SFX và phản hồi"],["technical","Kỹ thuật","Engine, architecture, dữ liệu"],["production","Kế hoạch sản xuất","MVP, vertical slice, milestones, risks"],["testing","Kiểm thử","Giả thuyết, test case và tiêu chí"]];
const output=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:HEAD});
const str=(v,n=1500)=>String(v??"").trim().slice(0,n);
function keywords(data){if(!Array.isArray(data?.keywords)||data.keywords.length!==3)throw Error("Cần đúng 3 từ khóa.");return data.keywords.map((v,i)=>({type:["genre","mechanic","twist"][i],en:str(v.en,100),vi:str(v.vi,100)})).map(v=>{if(!v.en||!v.vi)throw Error("Thiếu nội dung từ khóa.");return v;});}
function chapters(data){return Array.isArray(data)?data.slice(0,22).map(v=>({id:str(v.id,60),title:str(v.title,100),content:str(v.content,9500)})):[];}
function prompt(type,data){
 if(type==="idea")return "Dựa trên đúng 3 từ khóa "+JSON.stringify(keywords(data))+" hãy tạo game indie nguyên bản cho nhóm 2-5 người. Phân tích quan hệ, cơ chế bổ trợ, giải quyết mâu thuẫn, core loop tuần tự cụ thể, chi phí MVP. Trả JSON object chỉ với các trường title(string),tagline(string),pitch(string 80-120 từ),keywordAnalysis(string),coreLoop(string 4-6 bước),mechanics(array 4-6 string mô tả quy tắc),uniqueHook(string),progression(string),mvp(string vertical slice 2-4 tuần),risks(array 3-4 string),scope(string). Biến tấu phải có tác động trực tiếp đến gameplay.";
 if(type==="gdd")return "Tạo GDD chi tiết cho nhóm indie, thống nhất xuyên các chương, từ keywords "+JSON.stringify(keywords(data))+" và concept "+JSON.stringify(data.concept||{}).slice(0,14000)+". Nếu có chương cũ tham khảo "+JSON.stringify(chapters(data.sections)).slice(0,13000)+". Trả JSON object title(string),summary(string),sections(array chính xác 11 phần theo id/title/hướng dẫn "+JSON.stringify(CHAPTERS)+"). Mỗi phần có id,title,content là string nhiều đoạn có tiểu mục và bullet dùng dấu gạch ngang. Mỗi chương khoảng 90-150 từ, viết quy tắc, số liệu giả định, ví dụ, edge cases, MVP và cách test; không nói chung chung.";
 if(type==="refine"){if(!str(data.title))throw Error("Chưa chọn chương.");return "Viết lại chương GDD tên "+JSON.stringify(str(data.title,100))+" thuộc dự án "+JSON.stringify(str(data.projectTitle,100))+" từ nội dung "+JSON.stringify(str(data.content,9000))+". Hướng dẫn "+JSON.stringify(str(data.instructions,800)||"Nâng cấp chất lượng, độ rõ và khả năng triển khai, giữ các quyết định hiện có.")+". Trả JSON object content(string hoàn chỉnh thay thế),note(string tóm tắt thay đổi).";}
 if(type==="review"){const s=chapters(data.sections);if(!s.length)throw Error("GDD trống.");return "Review GDD "+JSON.stringify({title:str(data.title,100),sections:s}).slice(0,28500)+". Nhận diện mâu thuẫn gameplay, thiếu quy tắc, phạm vi quá lớn, khả năng test. Trả JSON object summary(string), strengths(array 3-5 string), issues(array 3-6 string nêu mức ưu tiên), recommendations(array 3-6 string hành động cụ thể). Không khẳng định đã test game.";}
 throw Error("Endpoint không tồn tại.");
}
function normalize(type,x){if(!x||Array.isArray(x)||typeof x!=="object")throw Error("AI trả JSON không hợp lệ.");
 if(type==="idea"){if(!x.title||!x.pitch||!x.coreLoop)throw Error("AI trả thiếu concept.");return {title:str(x.title,160),tagline:str(x.tagline,250),pitch:str(x.pitch,3500),keywordAnalysis:str(x.keywordAnalysis,3500),coreLoop:str(x.coreLoop,4000),mechanics:Array.isArray(x.mechanics)?x.mechanics.slice(0,9).map(v=>str(v,1300)):[],uniqueHook:str(x.uniqueHook,1800),progression:str(x.progression,2000),mvp:str(x.mvp,2500),risks:Array.isArray(x.risks)?x.risks.slice(0,8).map(v=>str(v,900)):[],scope:str(x.scope,1500)};}
 if(type==="gdd"){const s=chapters(x.sections);if(!s.length)throw Error("AI không tạo chương GDD.");return {title:str(x.title,160),summary:str(x.summary,1500),sections:s};}
 if(type==="refine"){if(!x.content)throw Error("AI chưa trả chương mới.");return {content:str(x.content,9500),note:str(x.note,700)};}
 if(type==="review")return {summary:str(x.summary,2500),strengths:Array.isArray(x.strengths)?x.strengths.slice(0,9).map(v=>str(v,1000)):[],issues:Array.isArray(x.issues)?x.issues.slice(0,10).map(v=>str(v,1000)):[],recommendations:Array.isArray(x.recommendations)?x.recommendations.slice(0,10).map(v=>str(v,1000)):[]};
}
async function gemini(type,data,env){
 const model=String(type==="idea"?(env.GEMINI_IDEA_MODEL||"gemini-3.5-flash-lite"):(env.GEMINI_MODEL||"gemini-3.8-flash")).trim();
 if(!/^[A-Za-z0-9._-]+$/.test(model))throw Error("Tên model AI không hợp lệ.");
 // Use the already-configured lightweight concept model as a last-resort
 // alternative for longer GDD/review tasks when the main model is overloaded.
 // The idea model does not silently upgrade to a more expensive model.
 const defaultBackup=type==="idea"?"":"gemini-3.5-flash-lite";
 const backup=String(env.GEMINI_BACKUP_MODEL||defaultBackup).trim();
 if(backup&&!/^[A-Za-z0-9._-]+$/.test(backup))throw Error("Tên model dự phòng không hợp lệ.");
 let useBackup=false;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),type==="idea"?33000:55000);
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 let result=null,success=false;
 try{
  for(let attempt=0;attempt<3;attempt++){
   if(controller.signal.aborted)throw Object.assign(Error("Quá thời gian yêu cầu AI."),{status:504});
   if(attempt>0)await wait(attempt===1?1100+Math.floor(Math.random()*400):3100+Math.floor(Math.random()*700));
   const candidate=useBackup?backup:model;
   let res;
   try{
    res=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+candidate+":generateContent",{
     method:"POST",signal:controller.signal,
     headers:{"content-type":"application/json","x-goog-api-key":env.GEMINI_API_KEY},
     body:JSON.stringify({
      systemInstruction:{parts:[{text:SYSTEM}]},
      contents:[{role:"user",parts:[{text:prompt(type,data)}]}],
      generationConfig:{
       temperature:type==="idea"?0.8:0.6,
       responseMimeType:"application/json",
       thinkingConfig:{thinkingLevel:type==="idea"?"low":"medium"},
       maxOutputTokens:type==="gdd"?10000:type==="idea"?3500:5000
      }
     })
    });
   }catch(e){
    if(e.name==="AbortError")throw e;
    if(attempt<2)continue;
    throw Object.assign(Error("Không thể kết nối dịch vụ Gemini. Hãy thử lại sau."),{status:502});
   }
   const body=await res.json().catch(()=>null);
   if(res.ok){result=body;success=true;break;}
   if(res.status===503||res.status===429){
    if(res.status===503&&backup&&backup!==model)useBackup=true;
    if(attempt<2)continue;
    throw Object.assign(Error(res.status===503
      ?"Gemini đang quá tải (503) sau nhiều lần thử tự động. Bản phác thảo của bạn vẫn có thể lưu; vui lòng thử lại khi dịch vụ ổn định."
      :"Gemini đã hết hạn mức hoặc giới hạn tốc độ (429). Hãy kiểm tra quota và thử lại sau."),{status:res.status});
   }
   if(res.status===401||res.status===403)throw Object.assign(Error("API key Gemini không hợp lệ hoặc không có quyền truy cập model."),{status:502});
   if(res.status===404)throw Object.assign(Error("Model "+candidate+" không khả dụng. Kiểm tra GEMINI_MODEL hoặc GEMINI_IDEA_MODEL tại Cloudflare."),{status:502});
   throw Object.assign(Error("Gemini trả lỗi "+res.status+": "+str(body?.error?.message||"Không rõ nguyên nhân.",190)),{status:502});
  }
 }catch(e){
  if(e.name==="AbortError")throw Object.assign(Error("Gemini phản hồi quá lâu. Bản phác thảo vẫn có thể dùng mà không cần AI."),{status:504});
  throw e;
 }finally{clearTimeout(timeout);}
 if(!success)throw Object.assign(Error("Gemini chưa trả kết quả. Vui lòng thử lại."),{status:503});
 const text=(result?.candidates?.[0]?.content?.parts||[]).filter(part=>!part.thought).map(part=>part.text||"").join("").trim();
 if(!text)throw Object.assign(Error("Gemini không tạo được nội dung. Hãy thử một tổ hợp khác."),{status:502});
 let parsed;try{parsed=JSON.parse(text);}catch{throw Object.assign(Error("Gemini trả dữ liệu chưa đầy đủ. Hãy thử lại sau."),{status:502});}
 return normalize(type,parsed);
}
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname==="/api/status")return output({ok:true,version:"2.0.0",aiConfigured:!!env.GEMINI_API_KEY,model:String(env.GEMINI_MODEL||"gemini-3.8-flash"),ideaModel:String(env.GEMINI_IDEA_MODEL||"gemini-3.5-flash-lite"),backupModel:String(env.GEMINI_BACKUP_MODEL||"gemini-3.5-flash-lite"),storage:"local browser"});
 if(!url.pathname.startsWith("/api/"))return env.ASSETS.fetch(request);
 if(request.method!=="POST")return output({error:"Method not allowed"},405);
 const origin=request.headers.get("origin");if(origin&&origin!==url.origin)return output({error:"Nguồn yêu cầu bị từ chối."},403);
 const type=url.pathname.slice(5);if(!["idea","gdd","refine","review"].includes(type))return output({error:"Endpoint không tồn tại."},404);
 if(!env.GEMINI_API_KEY)return output({error:"Chưa có GEMINI_API_KEY. Hãy cài Secret trong Cloudflare (xem README)."},503);
 if(Number(request.headers.get("content-length")||0)>45000)return output({error:"Yêu cầu quá lớn."},413);
 if(env.AI_LIMITER){const key=(request.headers.get("cf-connecting-ip")||"anonymous").slice(0,128);const r=await env.AI_LIMITER.limit({key,delta:type==="gdd"?3:1});if(!r.success)return output({error:"Đã vượt lượt AI mỗi phút. Hãy thử lại sau."},429);}
 try{const raw=await request.text();if(raw.length>45000)return output({error:"Yêu cầu quá lớn."},413);const data=JSON.parse(raw);if(!data||Array.isArray(data)||typeof data!=="object")return output({error:"JSON không hợp lệ."},400);prompt(type,data);return output({ok:true,result:await gemini(type,data,env)});}
 catch(e){const bad=/Cần đúng|Thiếu nội dung|Chưa chọn|GDD trống|Endpoint/.test(e.message);return output({error:str(e.message,300)},e.status||(bad?400:502));}
 }};
export {prompt,normalize,CHAPTERS};