/** Visible seasonal pointer for desktop browsers.
 *
 * CSS cursor images can be silently ignored by some OS/browser combinations.
 * Keep native CSS URLs as fallback and additionally show the owner's
 * optimized, transparent 48×48 PNG in a non-interactive overlay.
 *
 * Never change colors, layout, accessibility focus, or touch interactions.
 */
const MOUSE_QUERY="(hover: hover) and (pointer: fine)";
const LINK_SELECTOR=[
 "a","button","summary","select",
 "[role=button]","[role=link]","[role=tab]","[role=menuitem]",
 "input[type=button]","input[type=submit]","input[type=reset]",
 "input[type=checkbox]","input[type=radio]",
 "label"
].join(",");
const TEXT_SELECTOR=[
 "textarea","[contenteditable]","[role=textbox]",
 "input:not([type=button]):not([type=submit]):not([type=reset]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file])"
].join(",");
const VALID_SEASONS=new Set(["spring","summer","autumn","winter"]);

export function cursorImagePath(season,pointer=false){
 const safe=VALID_SEASONS.has(season)?season:"winter";
 return "/cursors/optimized/"+safe+(pointer?"-pointer":"")+".png";
}

function preload(url){
 return new Promise(resolve=>{
   const image=new Image();
   image.onload=()=>{
     resolve(image.naturalWidth===48&&image.naturalHeight===48?image:null);
   };
   image.onerror=()=>resolve(null);
   image.decoding="async";
   image.src=url;
 });
}

export function startVisibleSeasonalCursor(){
 if(typeof window==="undefined"||typeof document==="undefined")return;
 const root=document.documentElement;
 const media=window.matchMedia(MOUSE_QUERY);
 const contrast=window.matchMedia("(forced-colors: active)");
 if(!document.body||!media.matches||contrast.matches)return;

 const image=document.createElement("img");
 image.id="fgua-visible-cursor";
 image.className="fgua-visible-cursor";
 image.alt="";
 image.setAttribute("aria-hidden","true");
 image.draggable=false;
 image.decoding="async";
 image.style.visibility="hidden";
 document.body.appendChild(image);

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
     // Native cursor must remain usable in modal top-layer dialogs.
     suspend();return;
   }
   const element=target?.nodeType===1?target:null;
   if(element?.closest(TEXT_SELECTOR)||
      element?.closest("button:disabled,input:disabled,select:disabled")||
      element?.closest("[data-native-cursor]")){
     // Preserve native I-beam, not-allowed, drag, etc.
     image.style.visibility="hidden";
     return;
   }
   const interactive=Boolean(element?.closest(LINK_SELECTOR));
   const next=interactive&&hand?"hand":"arrow";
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
     preload(cursorImagePath(next)),
     preload(cursorImagePath(next,true))
   ]);
   if(current!==token||!isEligible())return;
   if(!normal)return;
   arrow=normal;hand=hover;
   if(hasPosition){
     activePointerAt(lastX,lastY,document.elementFromPoint(lastX,lastY));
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
   else{void updateAssets()}
 });
 window.addEventListener("focus",()=>{void updateAssets()});
 window.addEventListener("scroll",()=>{
   if(hasPosition)
     activePointerAt(lastX,lastY,document.elementFromPoint(lastX,lastY));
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
