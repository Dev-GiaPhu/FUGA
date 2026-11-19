/** Optional UI motion, not a data loader. Seasonal cursor is untouched. */
const TAP_SELECTOR=".tab,.filter-item,.filter-chip,.pagination-button,.buy,.hero-cta,.reset";
const reduced=()=>typeof matchMedia==="function"&&
 matchMedia("(prefers-reduced-motion: reduce)").matches;

export function initMicroInteractions(){
 const top=document.getElementById("fg-back-top");
 if(top){
  let pending=false;
  const update=()=>{
   pending=false;
   const visible=window.scrollY>Math.max(620,window.innerHeight*.8);
   top.classList.toggle("is-visible",visible);
   top.setAttribute("aria-hidden",String(!visible));
   top.tabIndex=visible?0:-1;
  };
  const onScroll=()=>{
   if(pending)return;
   pending=true;
   requestAnimationFrame(update);
  };
  window.addEventListener("scroll",onScroll,{passive:true});
  window.addEventListener("resize",onScroll,{passive:true});
  top.addEventListener("click",()=>window.scrollTo({
   top:0,behavior:reduced()?"auto":"smooth"
  }));
  update();
 }
 // Delegation works for buttons recreated by each filter or page request.
 document.addEventListener("pointerdown",event=>{
  if(event.button!==0||reduced())return;
  const control=event.target?.closest?.(TAP_SELECTOR);
  if(!control||control.matches(":disabled,[aria-disabled='true']"))return;
  const r=control.getBoundingClientRect();
  if(!r.width||!r.height)return;
  const wave=document.createElement("span");
  wave.className="fg-tap-wave";
  wave.setAttribute("aria-hidden","true");
  wave.style.setProperty("--fg-tap-x",(event.clientX-r.left)+"px");
  wave.style.setProperty("--fg-tap-y",(event.clientY-r.top)+"px");
  wave.style.setProperty("--fg-tap-size",(Math.max(r.width,r.height)*1.85)+"px");
  control.appendChild(wave);
  wave.addEventListener("animationend",()=>wave.remove(),{once:true});
  setTimeout(()=>wave.remove(),650);
 },{passive:true});
}
