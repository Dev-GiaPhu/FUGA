/**
 * Shared draggable coffee button — Free Games, IdeaForge and FG Assets.
 * Preserve the compact square's position when a hovered, expanded button
 * is picked up. The pointer delta is applied to the compact position,
 * not to the bounding rect of an expanded button.
 */
export const DOCK_KEY="fg-coffee-dock-v4";
export const dockClamp=(value,min,max)=>Math.max(min,Math.min(max,value));
export function closestEdge(x,y,width,height,size=48,margin=12){
 const px=dockClamp(Number(x)||0,margin,Math.max(margin,width-size-margin));
 const py=dockClamp(Number(y)||0,margin,Math.max(margin,height-size-margin));
 const distances=[
  ["left",Math.abs(px-margin)],
  ["right",Math.abs(width-size-margin-px)],
  ["top",Math.abs(py-margin)],
  ["bottom",Math.abs(height-size-margin-py)]
 ];
 distances.sort((a,b)=>a[1]-b[1]);
 return distances[0][0];
}
export function dockLocation(edge,ratio,width,height,size=48,margin=12){
 const w=Math.max(size+margin*2,Number(width)||1000);
 const h=Math.max(size+margin*2,Number(height)||700);
 const m=Math.min(margin,(w-size)/2,(h-size)/2);
 const maxX=Math.max(m,w-size-m),maxY=Math.max(m,h-size-m);
 const value=dockClamp(Number(ratio)||0,0,1);
 let x=m,y=m;
 if(edge==="left"||edge==="right"){
  x=edge==="right"?maxX:m;
  y=m+(maxY-m)*value;
 }else if(edge==="top"||edge==="bottom"){
  x=m+(maxX-m)*value;
  y=edge==="bottom"?maxY:m;
 }else return dockLocation("right",.2,w,h,size,m);
 return {edge,x,y,align:x>w/2?"right":"left",margin:m};
}
export function storedDock(edge,x,y,width,height,size=48,margin=12){
 const maxX=Math.max(margin,width-size-margin),maxY=Math.max(margin,height-size-margin);
 return {
  edge,
  ratio:Math.round(dockClamp(
   edge==="left"||edge==="right"
    ?(y-margin)/Math.max(1,maxY-margin)
    :(x-margin)/Math.max(1,maxX-margin),
   0,1)*10000)/10000
 };
}
export function dragPosition(initialX,initialY,startPointerX,startPointerY,pointerX,pointerY,width,height,size,margin){
 const maxX=Math.max(margin,width-size-margin),maxY=Math.max(margin,height-size-margin);
 return {
  x:dockClamp(initialX+pointerX-startPointerX,margin,maxX),
  y:dockClamp(initialY+pointerY-startPointerY,margin,maxY)
 };
}
export function initCoffeeDock(){
 const button=document.getElementById("coffee-open");
 if(!button)return;
 let current={edge:"right",ratio:.19},drag=null,skipClickUntil=0,frame=0;
 const bounds=()=>({
  width:window.innerWidth,height:window.innerHeight,
  size:window.innerWidth<760?44:48,
  margin:window.innerWidth<760?11:14
 });
 const css=(k,v)=>button.style.setProperty(k,v);
 function place(record){
  const b=bounds();
  const position=dockLocation(record.edge,record.ratio,b.width,b.height,b.size,b.margin);
  current={edge:position.edge,ratio:dockClamp(Number(record.ratio)||0,0,1)};
  const right=position.align==="right";
  css("--coffee-dock-left",right?"auto":position.x+"px");
  css("--coffee-dock-right",right?Math.max(b.margin,b.width-position.x-b.size)+"px":"auto");
  css("--coffee-dock-top",position.y+"px");
  css("--coffee-dock-bottom","auto");
  button.dataset.coffeeEdge=position.edge;
  button.dataset.coffeeAlign=position.align;
 }
 try{
  const saved=JSON.parse(localStorage.getItem(DOCK_KEY)||"null");
  if(saved&&["top","bottom","left","right"].includes(saved.edge)
   &&Number.isFinite(saved.ratio))
   current={edge:saved.edge,ratio:dockClamp(saved.ratio,0,1)};
 }catch{}
 place(current);
 const save=()=>{try{localStorage.setItem(DOCK_KEY,JSON.stringify(current));}catch{}};
 function start(event){
  if(!event.isPrimary||event.button!==0)return;
  // Use the stored 44/48px square, not getBoundingClientRect(), which
  // expands to 161px on hover and caused the observed pointer jump.
  const b=bounds();
  const origin=dockLocation(current.edge,current.ratio,b.width,b.height,b.size,b.margin);
  drag={id:event.pointerId,originX:origin.x,originY:origin.y,
   initialX:event.clientX,initialY:event.clientY,x:origin.x,y:origin.y,moved:false};
  try{button.setPointerCapture(event.pointerId)}catch{}
 }
 function move(event){
  if(!drag||drag.id!==event.pointerId)return;
  if(!drag.moved&&Math.hypot(event.clientX-drag.initialX,event.clientY-drag.initialY)<7)return;
  drag.moved=true;
  button.dataset.coffeeDragging="true";
  const b=bounds();
  const position=dragPosition(drag.originX,drag.originY,drag.initialX,drag.initialY,
   event.clientX,event.clientY,b.width,b.height,b.size,b.margin);
  drag.x=position.x;
  drag.y=position.y;
  css("--coffee-dock-left",position.x+"px");
  css("--coffee-dock-right","auto");
  css("--coffee-dock-top",position.y+"px");
  css("--coffee-dock-bottom","auto");
  button.dataset.coffeeAlign="left";
  event.preventDefault();
 }
 function finish(event){
  if(!drag||drag.id!==event.pointerId)return;
  const data=drag;
  drag=null;
  try{if(button.hasPointerCapture?.(event.pointerId))button.releasePointerCapture(event.pointerId)}catch{}
  if(!data.moved){delete button.dataset.coffeeDragging;return}
  // The click may be delivered after pointerup. Suppress it only after dragging.
  skipClickUntil=Date.now()+600;
  const b=bounds();
  const edge=closestEdge(data.x,data.y,b.width,b.height,b.size,b.margin);
  place(storedDock(edge,data.x,data.y,b.width,b.height,b.size,b.margin));
  delete button.dataset.coffeeDragging;
  save();
 }
 button.addEventListener("pointerdown",start);
 button.addEventListener("pointermove",move);
 button.addEventListener("pointerup",finish);
 button.addEventListener("pointercancel",finish);
 button.addEventListener("lostpointercapture",finish);
 button.addEventListener("click",event=>{
  if(Date.now()<skipClickUntil){
   event.preventDefault();
   event.stopImmediatePropagation();
  }
 },true);
 button.addEventListener("keydown",event=>{
  if(!event.altKey||!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))return;
  event.preventDefault();
  const b=bounds();
  const p=dockLocation(current.edge,current.ratio,b.width,b.height,b.size,b.margin);
  const edge={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"top",ArrowDown:"bottom"}[event.key];
  place(storedDock(edge,p.x,p.y,b.width,b.height,b.size,b.margin));
  save();
 });
 window.addEventListener("resize",()=>{
  if(frame)return;
  frame=requestAnimationFrame(()=>{frame=0;if(!drag)place(current)});
 },{passive:true});
}
if(typeof window!=="undefined"&&typeof document!=="undefined"){
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initCoffeeDock,{once:true});
 else initCoffeeDock();
}
