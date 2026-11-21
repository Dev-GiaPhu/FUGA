/* Background, chapter-by-chapter GDD generation. No global UI lock.
 * Each request is intentionally <= 3 chapters to prevent a truncated
 * 11-chapter Gemini response. Existing/manual text is never silently lost.
 */
export function gddBatches(sections,size=3){
 const valid=Array.isArray(sections)?sections.filter(s=>s&&s.id&&s.title):[];
 const batches=[];
 for(let i=0;i<valid.length;i+=size)batches.push(valid.slice(i,i+size).map(s=>({
  id:String(s.id),title:String(s.title),hint:String(s.hint||"")
 })));
 return batches;
}
export async function runGddGeneration({project,keywords,concept,fetcher=fetch,onProgress=()=>{},onBatch=()=>{},signal}){
 const sections=project.gdd?.sections||[];
 const batches=gddBatches(sections);
 if(!batches.length)throw Error("GDD chưa có chương hợp lệ.");
 const total=batches.reduce((count,b)=>count+b.length,0);
 const failed=[],completed=[];
 let done=0,nextBatch=0;
 // Two groups in parallel reduce total waiting without creating a burst of
 // eleven individual requests. Each group is committed separately.
 async function processBatch(i){
  if(signal?.aborted)throw Object.assign(Error("Đã hủy soạn GDD."),{name:"AbortError"});
  const targets=batches[i];
  onProgress({done,total,group:i+1,groups:batches.length,phase:"request"});
  const controller=new AbortController();
  const relay=()=>controller.abort();
  signal?.addEventListener("abort",relay,{once:true});
  const timeout=setTimeout(()=>controller.abort(),52000);
  try{
   const response=await fetcher("/api/gdd",{
    method:"POST",headers:{"content-type":"application/json"},
    signal:controller.signal,
    body:JSON.stringify({
     keywords,concept,targets,
     sections:sections.map(s=>({id:s.id,title:s.title,content:String(s.content||"").slice(0,1200)}))
    })
   });
   const body=await response.json().catch(()=>({error:"Dữ liệu AI không hợp lệ."}));
   if(!response.ok)throw Object.assign(Error(body.error||"Không tạo được chương GDD."),{status:response.status});
   if(!Array.isArray(body.result?.sections))throw Error("AI chưa trả về danh sách chương.");
   const returned=new Map(body.result.sections.filter(x=>x?.id).map(x=>[String(x.id),x]));
   const accepted=[];
   for(const section of targets){
    const item=returned.get(section.id);
    if(!item||!String(item.content||"").trim()){
     failed.push({id:section.id,title:section.title,reason:"AI bỏ sót chương."});
     continue;
    }
    accepted.push({id:section.id,title:section.title,content:String(item.content).slice(0,14000)});
   }
   completed.push(...accepted);
   done+=accepted.length;
   onBatch({sections:accepted,title:body.result.title||"",batch:i+1});
   onProgress({done,total,group:i+1,groups:batches.length,phase:"saved"});
  }catch(e){
   if(signal?.aborted)throw e;
   for(const section of targets)failed.push({
    id:section.id,title:section.title,
    reason:e.name==="AbortError"?"Nhóm chương vượt thời gian phản hồi.":e.message||"Lỗi AI."
   });
   onProgress({done,total,group:i+1,groups:batches.length,phase:"error",error:e.message});
  }finally{
   clearTimeout(timeout);
   signal?.removeEventListener("abort",relay);
  }
 }
 async function worker(){
  while(nextBatch<batches.length){
   const index=nextBatch++;
   await processBatch(index);
  }
 }
 await Promise.all(Array.from({length:Math.min(2,batches.length)},()=>worker()));
 // Return results ordered by GDD outline rather than completion time.
 const positions=new Map(sections.map((section,i)=>[String(section.id),i]));
 completed.sort((a,b)=>(positions.get(a.id)??999)-(positions.get(b.id)??999));
 failed.sort((a,b)=>(positions.get(a.id)??999)-(positions.get(b.id)??999));
 return {done,total,failed,completed};
}
