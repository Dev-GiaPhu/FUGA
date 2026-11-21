/* IdeaForge hero: three published images rotate automatically, like Free Games.
 * Use the PNG files in public/banners. No uploader, management panel or storage.
 * Two layers crossfade without flashing between image loads.
 */
const BANNER_PATHS=[
 "/banners/idea-01.png",
 "/banners/idea-02.png",
 "/banners/idea-03.png"
];
function imageReady(url){
 return new Promise(resolve=>{
  const img=new Image();
  img.onload=()=>resolve(url);
  img.onerror=()=>resolve(null);
  img.src=url;
 });
}
export async function initIdeaBanners(){
 const layer=document.getElementById("ideaBannerLayer");
 if(!layer)return;
 if(layer.dataset.initialized==="true")return;
 layer.dataset.initialized="true";
 const panes=[0,1].map(()=>{
  const node=document.createElement("span");
  node.className="idea-banner-frame";
  node.setAttribute("aria-hidden","true");
  layer.appendChild(node);
  return node;
 });
 const available=(await Promise.all(BANNER_PATHS.map(imageReady))).filter(Boolean);
 if(!available.length){
  layer.classList.remove("has-banner");
  return;
 }
 let index=0,front=0;
 const paint=(pane,url)=>{
  pane.style.backgroundImage=
   "linear-gradient(90deg,rgba(17,15,17,.93) 0%,rgba(17,15,17,.77) 38%,rgba(17,15,17,.12) 78%,rgba(17,15,17,.25) 100%),url("+JSON.stringify(url)+")";
 };
 paint(panes[0],available[0]);
 panes[0].classList.add("is-visible");
 layer.classList.add("has-banner");
 if(available.length<2)return;
 const interval=window.setInterval(()=>{
  index=(index+1)%available.length;
  const next=1-front;
  paint(panes[next],available[index]);
  panes[next].classList.add("is-visible");
  panes[front].classList.remove("is-visible");
  front=next;
 },7400);
 window.addEventListener("pagehide",()=>window.clearInterval(interval),{once:true});
}
if(typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initIdeaBanners,{once:true});
 else initIdeaBanners();
}
