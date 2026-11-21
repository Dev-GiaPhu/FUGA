/* FG Idea Forge theme and hero navigation.
 * Mirrors FG Assets / Free Games light-dark appearance behavior.
 * No impact on API, local project storage or game-generation logic.
 */
(() => {
 const KEY="fg-idea-forge-theme";
 const root=document.documentElement;
 const toggle=document.getElementById("themeToggle");
 const meta=document.querySelector('meta[name="theme-color"]');
 function apply(value){
   const theme=value==="dark"?"dark":"light";
   root.dataset.theme=theme;
   if(toggle){
     toggle.setAttribute("aria-pressed",theme==="dark"?"true":"false");
     const label=toggle.querySelector(".theme-label");
     if(label)label.textContent=theme==="dark"?"Giao diện tối":"Giao diện sáng";
     toggle.setAttribute("aria-label",theme==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối");
     toggle.title=theme==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối";
   }
   if(meta)meta.setAttribute("content",theme==="dark"?"#101114":"#f5f2ef");
 }
 apply(root.dataset.theme);
 toggle?.addEventListener("click",()=>{
   const next=root.dataset.theme==="dark"?"light":"dark";
   apply(next);
   try{localStorage.setItem(KEY,next);}catch{}
   window.FGEcosystemTheme?.save(next);
 });
 document.querySelectorAll("[data-scroll]").forEach(button=>button.addEventListener("click",()=>{
   const target=document.getElementById(button.dataset.scroll||"");
   if(target)target.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});
 }));
})();
