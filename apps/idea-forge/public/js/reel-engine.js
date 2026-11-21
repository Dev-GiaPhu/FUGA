/* IdeaForge V1.6 — Vertical Flow reel
 * Each keyword card physically moves through the viewing window.
 * No cylindrical rotation and no text swapping during the spin.
 * The selected result is fixed before animation begins.
 */

const $reel=index=>document.querySelector('.reel[data-index="'+index+'"]');
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export function isValidLanding(start,target,length){
 return Number.isInteger(start)&&Number.isInteger(target)
  &&Number.isInteger(length)&&length>0
  &&start>=0&&start<length&&target>=0&&target<length;
}

export function buildScrollSequence(items,start,target,order=0,random=Math.random){
 if(!Array.isArray(items)||!isValidLanding(start,target,items.length))
  throw new Error("Invalid reel selection.");
 const length=items.length;
 const hops=30+Math.min(4,Math.max(0,order))*6;
 const indices=[(start+length-1)%length,start];
 let previous=start;
 for(let i=0;i<hops;i++){
  let next=Math.floor(Math.min(.999999,Math.max(0,random()))*length);
  if(next===previous&&length>1)next=(next+1)%length;
  indices.push(next);
  previous=next;
 }
 // Tail cards remain visible below the winning row.
 indices.push(target,(target+1)%length,(target+2)%length);
 return {indices,startIndex:1,landingIndex:indices.length-3,resultIndex:target};
}

export function scrollOffsets(rowHeight,viewportHeight,startIndex,landingIndex){
 if(![rowHeight,viewportHeight,startIndex,landingIndex].every(Number.isFinite)
    ||rowHeight<=0||viewportHeight<=0||landingIndex<=startIndex)
  throw new Error("Invalid vertical scroll geometry.");
 // A card's midpoint is always centered on the selection rule.
 const position=i=>viewportHeight/2-(i+.5)*rowHeight;
 const start=position(startIndex);
 const end=position(landingIndex);
 return {start,end,distance:end-start};
}

function create(tag,cls){
 const element=document.createElement(tag);
 element.className=cls;
 return element;
}

function mount(index){
 const reel=$reel(index);
 if(!reel)return null;
 const windowEl=reel.querySelector(".reel-window");
 if(!windowEl)return null;
 let viewport=windowEl.querySelector(".if-scroll-viewport");
 if(!viewport){
  viewport=create("div","if-scroll-viewport");
  viewport.setAttribute("aria-hidden","true");
  const track=create("div","if-scroll-track");
  viewport.appendChild(track);
  const scale=create("div","if-scroll-scale");
  scale.setAttribute("aria-hidden","true");
  const shimmer=create("div","if-scroll-shimmer");
  shimmer.setAttribute("aria-hidden","true");
  const stage=create("span","if-reel-stage");
  stage.textContent="READY";
  windowEl.append(viewport,scale,shimmer,stage);
 }
 return {reel,viewport,track:viewport.querySelector(".if-scroll-track")};
}

function buildCards(track,items,indices,landingIndex,staticMode=false){
 const fragment=document.createDocumentFragment();
 for(let i=0;i<indices.length;i++){
  const item=items[indices[i]];
  const card=create("div","if-scroll-card");
  card.dataset.keywordIndex=String(indices[i]);
  if(i===landingIndex)card.classList.add("is-winner");
  if(staticMode&&i===1)card.classList.add("is-winner");
  const counter=create("span","if-scroll-count");
  counter.textContent=String((indices[i]+1)).padStart(3,"0");
  const text=create("span","if-scroll-text");
  const english=create("strong","if-scroll-english");
  english.textContent=String(item[0]||"");
  const vietnamese=create("small","if-scroll-vietnamese");
  vietnamese.textContent=String(item[1]||"");
  text.append(english,vietnamese);
  card.append(counter,text);
  fragment.appendChild(card);
 }
 track.replaceChildren(fragment);
}

function geometry(viewport,startIndex,landingIndex){
 const raw=getComputedStyle(viewport).getPropertyValue("--if-row-height");
 const rowHeight=Number.parseFloat(raw)||78;
 const height=viewport.clientHeight||viewport.parentElement?.clientHeight||210;
 return scrollOffsets(rowHeight,height,startIndex,landingIndex);
}

function setStage(reel,phase,label){
 reel.dataset.reelPhase=phase;
 const tag=reel.querySelector(".if-reel-stage");
 if(tag)tag.textContent=label;
}

export function resetRotor(index,items,activeIndex,force=false){
 if(!Array.isArray(items)||!isValidLanding(activeIndex,activeIndex,items.length))return;
 const mounted=mount(index);
 if(!mounted||mounted.reel.classList.contains("is-spinning"))return;
 // Keep a successfully landed track visible, unless resizing needs new geometry.
 if(!force&&mounted.reel.dataset.selection===String(activeIndex)&&mounted.reel.classList.contains("is-landed")){
  setStage(mounted.reel,mounted.reel.classList.contains("locked")?"locked":"selected",
   mounted.reel.classList.contains("locked")?"LOCKED":"KEYWORD SELECTED");
  return;
 }
 const count=items.length;
 const indices=[
  (activeIndex+count-1)%count,
  activeIndex,
  (activeIndex+1)%count,
  (activeIndex+2)%count
 ];
 buildCards(mounted.track,items,indices,1,true);
 const offset=geometry(mounted.viewport,1,2).start;
 mounted.track.style.transform="translate3d(0,"+offset+"px,0)";
 mounted.track.style.filter="none";
 mounted.viewport.classList.remove("is-landing");
 mounted.reel.classList.remove("is-landed");
 mounted.reel.dataset.selection=String(activeIndex);
 setStage(mounted.reel,mounted.reel.classList.contains("locked")?"locked":"ready",
  mounted.reel.classList.contains("locked")?"LOCKED":"READY");
}

function keyframes(start,end,distance){
 // translateY() values physically move every card upward through the viewport.
 // Acceleration occupies the first moments, followed by a readable slowdown.
 const value=v=>"translate3d(0,"+v.toFixed(3)+"px,0)";
 return [
  {offset:0,transform:value(start),easing:"cubic-bezier(.5,0,.8,.6)"},
  {offset:.12,transform:value(start+distance*.06),easing:"linear"},
  {offset:.60,transform:value(start+distance*.81),easing:"cubic-bezier(.2,.2,.3,1)"},
  {offset:.85,transform:value(start+distance*.963),easing:"cubic-bezier(.16,.8,.3,1)"},
  {offset:.954,transform:value(end-11),easing:"ease-out"},
  {offset:.985,transform:value(end+4),easing:"ease-out"},
  {offset:1,transform:value(end)}
 ];
}

export function verticalKeyframes(start,end){
 if(!Number.isFinite(start)||!Number.isFinite(end)||end>=start)
  throw new Error("Reel must scroll upward.");
 return keyframes(start,end,end-start);
}

export async function spinRotor(index,items,startIndex,resultIndex,order=0,reduced=false){
 if(!Array.isArray(items)||!isValidLanding(startIndex,resultIndex,items.length))
  throw new Error("Invalid vertical reel selection.");
 const mounted=mount(index);
 if(!mounted)return;
 const {reel,viewport,track}=mounted;
 const sequence=buildScrollSequence(items,startIndex,resultIndex,order);
 buildCards(track,items,sequence.indices,sequence.landingIndex);
 const {start,end}=geometry(viewport,sequence.startIndex,sequence.landingIndex);
 track.style.transform="translate3d(0,"+start+"px,0)";
 track.style.filter="none";
 viewport.classList.remove("is-landing");
 reel.classList.remove("is-landed");
 reel.classList.add("is-spinning");
 setStage(reel,"engaged","STARTING");
 const duration=reduced?75:3000+Math.max(0,Math.min(order,3))*550;
 let animation=null;
 let accelTimer=null,brakeTimer=null;
 try{
  if(reduced||typeof track.animate!=="function"){
   await pause(duration);
  }else{
   // The browser animates the entire pre-rendered strip; no card spins in place.
   void track.offsetHeight;
   animation=track.animate(verticalKeyframes(start,end),{duration,fill:"both"});
   accelTimer=setTimeout(()=>setStage(reel,"tracking","SCANNING"),Math.floor(duration*.12));
   brakeTimer=setTimeout(()=>setStage(reel,"resolving","SLOWING DOWN"),Math.floor(duration*.72));
   await Promise.race([animation.finished.catch(()=>{}),pause(duration+200)]);
  }
 }finally{
  clearTimeout(accelTimer);
  clearTimeout(brakeTimer);
  track.style.transform="translate3d(0,"+end+"px,0)";
  animation?.cancel();
  reel.classList.remove("is-spinning");
  reel.classList.add("is-landed");
  reel.dataset.selection=String(resultIndex);
  viewport.classList.add("is-landing");
  setStage(reel,"selected","KEYWORD SELECTED");
 }
 await pause(reduced?0:230);
}
