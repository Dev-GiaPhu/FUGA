/* IdeaForge hero — three public GitHub banner slots and personal upload previews.
 * Personal image uploads stay in this browser's IndexedDB. Public site assets
 * are deployed from the repository's public/banners folder.
 */
const BANNER_PATHS=["/banners/idea-01.png","/banners/idea-02.png","/banners/idea-03.png"];
const DB_NAME="fg-idea-banners-v1";
function openStore(){
 return new Promise((resolve,reject)=>{
  if(!("indexedDB" in window)){reject(Error("Trình duyệt không hỗ trợ lưu ảnh."));return}
  const request=indexedDB.open(DB_NAME,1);
  request.onupgradeneeded=()=>request.result.createObjectStore("images");
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(request.error);
 });
}
async function storedImage(slot){
 const db=await openStore();
 return new Promise((resolve,reject)=>{
  const transaction=db.transaction("images","readonly");
  const request=transaction.objectStore("images").get(slot);
  request.onsuccess=()=>resolve(request.result||null);
  request.onerror=()=>reject(request.error);
  transaction.oncomplete=()=>db.close();
 });
}
async function saveImage(slot,blob){
 const db=await openStore();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("images","readwrite");
  if(blob)tx.objectStore("images").put(blob,slot);
  else tx.objectStore("images").delete(slot);
  tx.oncomplete=()=>{db.close();resolve()};
  tx.onerror=()=>{db.close();reject(tx.error)};
 });
}
function present(url){
 return new Promise(resolve=>{
  const image=new Image();
  image.onload=()=>resolve(true);
  image.onerror=()=>resolve(false);
  image.src=url;
 });
}
export function initIdeaBanners(){
 const hero=document.querySelector(".hero.hero-clean");
 const layer=document.getElementById("ideaBannerLayer");
 const panel=document.getElementById("ideaBannerPanel");
 const toggle=document.getElementById("ideaBannerManage");
 if(!hero||!layer||!panel||!toggle)return;
 const buttonClose=document.getElementById("ideaBannerClose");
 const slots=[...panel.querySelectorAll("[data-banner-slot]")];
 const active=[null,null,null];
 const owned=[];
 // Two independent layers enable genuine cross-fades for all three banners.
 const frames=[0,1].map(()=>{
  const pane=document.createElement("span");
  pane.className="idea-banner-frame";
  pane.setAttribute("aria-hidden","true");
  layer.appendChild(pane);
  return pane;
 });
 let frame=0,front=-1,currentUrl="";
 const setFrame=index=>{
  const available=active.filter(Boolean);
  if(!available.length){
   layer.classList.remove("has-banner");
   frames.forEach(pane=>pane.classList.remove("is-visible"));
   front=-1;currentUrl="";
   return;
  }
  const url=available[((index%available.length)+available.length)%available.length];
  if(url===currentUrl)return;
  const next=front===0?1:0;
  const pane=frames[next];
  pane.classList.remove("is-visible");
  pane.style.backgroundImage="linear-gradient(90deg,rgba(17,15,17,.97) 0%,rgba(17,15,17,.89) 36%,rgba(17,15,17,.12) 78%,rgba(17,15,17,.25) 100%),url("+JSON.stringify(url)+")";
  // Ensure the new layer starts transparent even when it has been reused.
  void pane.offsetWidth;
  pane.classList.add("is-visible");
  if(front>=0)frames[front].classList.remove("is-visible");
  front=next;currentUrl=url;
  layer.classList.add("has-banner");
 };
 const update=(i,url,kind)=>{
  active[i]=url;
  const section=slots[i];
  if(section){
   const img=section.querySelector("img");
   const status=section.querySelector("[data-banner-status]");
   if(img){img.src=url||"";img.hidden=!url}
   if(status)status.textContent=kind==="local"?"Đang dùng ảnh lưu trên trình duyệt này":kind==="github"?"Đã nhận ảnh từ GitHub":"Chưa tải ảnh";
  }
  setFrame(frame);
 };
 const toUrl=blob=>{
  const url=URL.createObjectURL(blob);
  owned.push(url);
  return url;
 };
 const load=async()=>{
  // Fetch all published sources first to avoid displaying partial rotations.
  const images=await Promise.all(BANNER_PATHS.map(async(url,i)=>{
   let local=null;
   try{local=await storedImage(i)}catch{}
   if(local)return {url:toUrl(local),kind:"local"};
   return await present(url)?{url,kind:"github"}:{url:null,kind:"empty"};
  }));
  images.forEach((item,i)=>{
   active[i]=item.url;
   const section=slots[i],img=section?.querySelector("img");
   if(img){img.src=item.url||"";img.hidden=!item.url}
   const status=section?.querySelector("[data-banner-status]");
   if(status)status.textContent=item.kind==="local"?"Đang dùng ảnh lưu trên trình duyệt này":item.kind==="github"?"Đã nhận ảnh từ GitHub":"Chưa tải ảnh";
  });
  setFrame(frame);
 };
 load();
 let timer=window.setInterval(()=>{frame++;setFrame(frame)},7400);
 const close=()=>{panel.hidden=true;toggle.setAttribute("aria-expanded","false")};
 toggle.addEventListener("click",()=>{
  panel.hidden=!panel.hidden;
  toggle.setAttribute("aria-expanded",String(!panel.hidden));
  if(!panel.hidden)panel.scrollIntoView({block:"nearest",behavior:"smooth"});
 });
 buttonClose?.addEventListener("click",close);
 for(let i=0;i<slots.length;i++){
  const file=slots[i].querySelector("input[type=file]");
  file?.addEventListener("change",async()=>{
   const image=file.files?.[0];
   if(!image)return;
   if(!["image/png","image/jpeg","image/webp"].includes(image.type)||image.size>4_000_000){
    const note=slots[i].querySelector("[data-banner-status]");
    if(note)note.textContent="Ảnh phải là PNG, JPG hoặc WebP tối đa 4 MB";
    file.value="";return;
   }
   try{await saveImage(i,image);update(i,toUrl(image),"local")}
   catch{
    const note=slots[i].querySelector("[data-banner-status]");
    if(note)note.textContent="Không lưu được ảnh. Hãy kiểm tra bộ nhớ trình duyệt.";
   }
   file.value="";
  });
  slots[i].querySelector("[data-banner-clear]")?.addEventListener("click",async()=>{
   try{await saveImage(i,null)}catch{}
   if(await present(BANNER_PATHS[i]))update(i,BANNER_PATHS[i],"github");
   else update(i,null,"empty");
  });
 }
 window.addEventListener("pagehide",()=>{window.clearInterval(timer);owned.forEach(URL.revokeObjectURL)},{once:true});
}
if(typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initIdeaBanners,{once:true});
 else initIdeaBanners();
}
