/**
 * FG Assets coffee dock, shared unchanged across Free Games, IdeaForge and Hub.
 * Drag using mouse, pen or touch; snap to closest of the four screen edges.
 * Position persists per origin using an edge and normalized distance.
 * Opening the donation dialog is a click, never the end of a drag.
 */
export const DOCK_KEY="fg-coffee-dock-v3";
export const dockClamp=(n,min,max)=>Math.max(min,Math.min(max,n));
export function closestEdge(x,y,width,height,size=48,margin=12){
 const pointX=dockClamp(Number(x)||0,margin,Math.max(margin,width-size-margin));
 const pointY=dockClamp(Number(y)||0,margin,Math.max(margin,height-size-margin));
 const distances=[
  ["left",Math.abs(pointX-margin)],
  ["right",Math.abs(width-margin-size-pointX)],
  ["top",Math.abs(pointY-margin)],
  ["bottom",Math.abs(height-margin-size-pointY)]
 ];
 distances.sort((a,b)=>a[1]-b[1]);
 return distances[0][0];
}
export function dockLocation(edge,ratio,width,height,size=48,margin=12){
 const w=Math.max(size+margin*2,Number(width)||window.innerWidth||1000);
 const h=Math.max(size+margin*2,Number(height)||window.innerHeight||700);
 const m=Math.min(margin,(w-size)/2,(h-size)/2);
 const maxX=Math.max(m,w-size-m),maxY=Math.max(m,h-size-m);
 const t=dockClamp(Number(ratio)||0,0,1);
 const p=from=>from;
 let x=m,y=m;
 if(edge==="left"||edge==="right"){
  x=edge==="right"?maxX:m;
  y=m+(maxY-m)*t;
 }else if(edge==="top"||edge==="bottom"){
  x=m+(maxX-m)*t;
  y=edge==="bottom"?maxY:m;
 }else return dockLocation("right",.2,w,h,size,m);
 return {edge,x,y,align:x>w/2?"right":"left",margin:m};
}
export function storedDock(edge,x,y,width,height,size=48,margin=12){
 const maxX=Math.max(margin,width-size-margin),maxY=Math.max(margin,height-size-margin);
 return {
  edge,
  ratio:Math.round(
   (edge==="left"||edge==="right"
     ?(y-margin)/Math.max(1,maxY-margin)
     :(x-margin)/Math.max(1,maxX-margin))*10000
  )/10000
 };
}
export function initCoffeeDock(){
 const button=document.getElementById("coffee-open");
 if(!button)return;
 let current={edge:"right",ratio:.19},drag=null,skipClickUntil=0,frame=0;
 const margin=()=>window.innerWidth<760?11:14;
 const size=()=>window.innerWidth<760?44:48;
 const screen=()=>({width:window.innerWidth,height:window.innerHeight,size:size(),margin:margin()});
 const setProperty=(name,value)=>button.style.setProperty(name,value);
 function place(record){
  const bounds=screen();
  const pos=dockLocation(record.edge,record.ratio,bounds.width,bounds.height,bounds.size,bounds.margin);
  current={edge:pos.edge,ratio:dockClamp(Number(record.ratio)||0,0,1)};
  const right=pos.align==="right";
  setProperty("--coffee-dock-left",right?"auto":pos.x+"px");
  setProperty("--coffee-dock-right",right?Math.max(bounds.margin,bounds.width-pos.x-bounds.size)+"px":"auto");
  setProperty("--coffee-dock-top",pos.y+"px");
  setProperty("--coffee-dock-bottom","auto");
  button.dataset.coffeeEdge=pos.edge;
  button.dataset.coffeeAlign=pos.align;
 }
 try{
  const saved=JSON.parse(localStorage.getItem(DOCK_KEY)||"null");
  if(saved&&["top","bottom","left","right"].includes(saved.edge)
    &&typeof saved.ratio==="number"&&Number.isFinite(saved.ratio))
   current={edge:saved.edge,ratio:dockClamp(saved.ratio,0,1)};
 }catch{}
 place(current);
 const save=()=>{try{localStorage.setItem(DOCK_KEY,JSON.stringify(current));}catch{}};
 function onPointerDown(event){
  if(!event.isPrimary||event.button!==0||event.target.closest?.("#coffee-open")!==button)return;
  const box=button.getBoundingClientRect();
  drag={id:event.pointerId,dx:event.clientX-box.left,dy:event.clientY-box.top,
    x:box.left,y:box.top,startX:event.clientX,startY:event.clientY,moved:false};
  try{button.setPointerCapture(event.pointerId)}catch{}
 }
 function onPointerMove(event){
  if(!drag||drag.id!==event.pointerId)return;
  if(!drag.moved&&Math.hypot(event.clientX-drag.startX,event.clientY-drag.startY)<7)return;
  drag.moved=true;
  button.dataset.coffeeDragging="true";
  const b=screen();
  drag.x=dockClamp(event.clientX-drag.dx,b.margin,Math.max(b.margin,b.width-b.size-b.margin));
  drag.y=dockClamp(event.clientY-drag.dy,b.margin,Math.max(b.margin,b.height-b.size-b.margin));
  setProperty("--coffee-dock-left",drag.x+"px");
  setProperty("--coffee-dock-right","auto");
  setProperty("--coffee-dock-top",drag.y+"px");
  setProperty("--coffee-dock-bottom","auto");
  button.dataset.coffeeAlign="left";
  event.preventDefault();
 }
 function finish(event,wasCancel=false){
  if(!drag||drag.id!==event.pointerId)return;
  const data=drag;
  drag=null;
  try{if(button.hasPointerCapture?.(event.pointerId))button.releasePointerCapture(event.pointerId)}catch{}
  if(!data.moved){delete button.dataset.coffeeDragging;return;}
  skipClickUntil=Date.now()+600;
  const b=screen();
  const edge=closestEdge(data.x,data.y,b.width,b.height,b.size,b.margin);
  const record=storedDock(edge,data.x,data.y,b.width,b.height,b.size,b.margin);
  place(record);save();
  delete button.dataset.coffeeDragging;
  // Pointer cancellation also persists the nearest edge (e.g. lost capture).
 }
 button.addEventListener("pointerdown",onPointerDown);
 button.addEventListener("pointermove",onPointerMove);
 button.addEventListener("pointerup",finish);
 button.addEventListener("pointercancel",event=>finish(event,true));
 button.addEventListener("lostpointercapture",event=>finish(event,true));
 button.addEventListener("click",event=>{
  if(Date.now()<skipClickUntil){
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
 // Keyboard reposition: Alt + arrow snaps to the corresponding edge.
 button.addEventListener("keydown",event=>{
  if(!event.altKey||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))return;
  event.preventDefault();
  const b=screen();
  const box=button.getBoundingClientRect();
  const edge={
   ArrowLeft:"left",ArrowRight:"right",ArrowUp:"top",ArrowDown:"bottom"
  }[event.key];
  place(storedDock(edge,box.left,box.top,b.width,b.height,b.size,b.margin));
  save();
 });
 window.addEventListener("resize",()=>{
  if(frame)return;
  frame=requestAnimationFrame(()=>{frame=0;if(!drag)place(current);});
 },{passive:true});
}
if(typeof document!=="undefined"&&typeof window!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initCoffeeDock,{once:true});
 else initCoffeeDock();
}
