/** Seasonal cursor: use the exact, full-quality PNGs uploaded in GitHub.
 * The optimized 48px copies remain fallback for native CSS and slow/missing
 * originals. This module can run independently from the catalog application.
 */
const MOUSE_QUERY="(hover: hover) and (pointer: fine)";
const LINK_SELECTOR=[
 "a","button","summary","select",
 "[role=button]","[role=link]","[role=tab]","[role=menuitem]",
 "input[type=button]","input[type=submit]","input[type=reset]",
 "input[type=checkbox]","input[type=radio]","label"
].join(",");
const TEXT_SELECTOR=[
 "textarea","[contenteditable]","[role=textbox]",
 "input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file])"
].join(",");
const VALID_SEASONS=new Set(["spring","summer","autumn","winter"]);
let started=false;

function filename(season,pointer=false){
 const safe=VALID_SEASONS.has(season)?season:"winter";
 return safe+(pointer?"-pointer":"")+".png";
}
export function cursorImagePath(season,pointer=false){
 return "/cursors/optimized/"+filename(season,pointer);
}
export function originalCursorPath(season,pointer=false){
 return "/cursors/"+filename(season,pointer);
}
function buildVersion(){
 // The independent script carries the same stamped version as the HTML.
 // New uploads cannot be stuck behind an old browser image cache.
 const source=document.querySelector?.('script[src^="/js/cursor-overlay.js"]')?.getAttribute("src")
   || document.querySelector?.('script[src^="/app.js"]')?.getAttribute("src") || "";
 const version=/[?&]v=([a-zA-Z0-9._-]+)/.exec(source)?.[1];
 return version?"?v="+version:"";
}
function preload(url){
 return new Promise(resolve=>{
   const image=new Image();
   image.onload=()=>{
     resolve(image.naturalWidth>0&&image.naturalHeight>0?image:null);
   };
   image.onerror=()=>resolve(null);
   image.decoding="async";
   image.src=url;
 });
}
async function loadVariant(season,pointer,version){
 // DOM images can display full-size PNGs even if CSS cursors reject them.
 // Keep the original illustration intact, including glass details.
 const original=await preload(originalCursorPath(season,pointer)+version);
 if(original)return original;
 return preload(cursorImagePath(season,pointer)+version);
}

export function startVisibleSeasonalCursor(){
 if(started||typeof window==="undefined"||typeof document==="undefined")return;
 if(!document.body)return;
 const root=document.documentElement;
 const media=window.matchMedia(MOUSE_QUERY);
 const contrast=window.matchMedia("(forced-colors: active)");
 if(!media.matches||contrast.matches)return;
 if(document.getElementById?.("fgua-visible-cursor"))return;
 started=true;

 const image=document.createElement("img");
 image.id="fgua-visible-cursor";
 image.className="fgua-visible-cursor";
 image.alt="";
 image.setAttribute("aria-hidden","true");
 image.draggable=false;
 image.decoding="async";
 image.style.visibility="hidden";
 document.body.appendChild(image);

 const version=buildVersion();
 let season="",arrow=null,hand=null,choice="",token=0;
 let lastX=-100,lastY=-100,hasPosition=false;

 function suspend(){
   root.classList.remove("fgua-cursor-active");
   image.style.visibility="hidden";
 }
 function isEligible(){
   return media.matches&&!contrast.matches&&!document.hidden;
 }
 function activePointerAt(x,y,target){
   if(!arrow||!isEligible()||document.querySelector?.("dialog[open]")){
     suspend();return;
   }
   const element=target?.nodeType===1?target:
     document.elementFromPoint?.(x,y);
   if(element?.closest?.(TEXT_SELECTOR)||
      element?.closest?.("button:disabled,input:disabled,select:disabled")||
      element?.closest?.("[data-native-cursor]")){
     // Restore the OS cursor instead of leaving cursor:none on ancestors.
     suspend();return;
   }
   const interactive=Boolean(element?.closest?.(LINK_SELECTOR));
   if(interactive&&!hand){
     // Native hand is preferable to displaying the arrow over a link.
     suspend();return;
   }
   const next=interactive?"hand":"arrow";
   if(choice!==next){
     choice=next;
     image.src=next==="hand"?hand.src:arrow.src;
   }
   const hotspot=next==="hand"?{x:10,y:2}:{x:2,y:2};
   image.style.transform="translate3d("+(x-hotspot.x)+"px,"+
     (y-hotspot.y)+"px,0)";
   image.style.visibility="visible";
   root.classList.add("fgua-cursor-active");
 }
 async function updateAssets(){
   const next=VALID_SEASONS.has(root.dataset.season)?
     root.dataset.season:"winter";
   if(next===season&&arrow)return;
   season=next;arrow=null;hand=null;choice="";
   suspend();
   const current=++token;
   const [normal,hover]=await Promise.all([
     loadVariant(next,false,version),
     loadVariant(next,true,version)
   ]);
   if(current!==token||!isEligible())return;
   if(!normal)return;
   arrow=normal;hand=hover;
   if(hasPosition){
     activePointerAt(lastX,lastY,document.elementFromPoint?.(lastX,lastY));
   }
 }

 window.addEventListener("pointermove",event=>{
   if(event.pointerType&&event.pointerType!=="mouse")return;
   lastX=event.clientX;lastY=event.clientY;hasPosition=true;
   activePointerAt(lastX,lastY,event.target);
 },{passive:true});
 window.addEventListener("pointerout",event=>{
   if(!event.relatedTarget)suspend();
 },{passive:true});
 window.addEventListener("blur",suspend);
 document.addEventListener("visibilitychange",()=>{
   if(document.hidden)suspend();
   else void updateAssets();
 });
 window.addEventListener("focus",()=>{
   void updateAssets();
   if(arrow&&hasPosition)activePointerAt(lastX,lastY,
     document.elementFromPoint?.(lastX,lastY));
 });
 window.addEventListener("scroll",()=>{
   if(hasPosition)activePointerAt(lastX,lastY,
     document.elementFromPoint?.(lastX,lastY));
 },{passive:true,capture:true});

 const observer=new MutationObserver(()=>{void updateAssets()});
 observer.observe(root,{attributes:true,attributeFilter:["data-season"]});
 const onMedia=()=>{
   if(!isEligible())suspend();
   else void updateAssets();
 };
 media.addEventListener?.("change",onMedia);
 contrast.addEventListener?.("change",onMedia);
 void updateAssets();
}

// This independent entrypoint still works if an unrelated app.js import fails.
// app.js may call startVisibleSeasonalCursor again; initialization is idempotent.
if(typeof document!=="undefined"){
 if(document.readyState==="loading")
   document.addEventListener("DOMContentLoaded",startVisibleSeasonalCursor,{once:true});
 else startVisibleSeasonalCursor();
}
