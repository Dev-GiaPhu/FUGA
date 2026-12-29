import {SITES} from "./sites.js?v=2.4.5";

/* FG Assets Hub — minimal, accessible directory. Add sites in sites.js. */
const get=id=>document.getElementById(id);
const GLYPHS={
 freegames: '<path d="M6 8.5h12a4 4 0 0 1 3.9 3.2l1.1 5.1a3 3 0 0 1-4.6 3.1l-3.2-2.3H8.8l-3.2 2.3A3 3 0 0 1 1 16.8l1.1-5.1A4 4 0 0 1 6 8.5Z"/><path d="M7 11v5m-2.5-2.5h5m7-.5h.01m2 2h.01"/>',
 ideaforge: '<path d="m12 2 2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3L12 2Z"/><path d="m20 18 .8 2.2L23 21l-2.2.8L20 24l-.8-2.2L17 21l2.2-.8L20 18Z"/><path d="M3 2 4 4l2 1-2 1-1 2-1-2-2-1 2-1 1-2Z"/>',
 assets: '<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Z"/><path d="m3 7 9 5 9-5M12 12v10"/>',
 default: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
};
const SVG_START='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
const svg=inner=>SVG_START+inner+"</svg>";
const arrow=svg('<path d="M7 17 17 7M8 7h9v9"/>');

function node(tag,className,text){
 const element=document.createElement(tag);
 if(className)element.className=className;
 if(text!==undefined)element.textContent=String(text);
 return element;
}

function createCard(site){
 const card=node("a","website-card");
 let url;
 try{url=new URL(site.url);}catch{return null;}
 if(url.protocol!=="https:")return null;
 card.href=url.href;
 card.target="_blank";
 card.rel="noopener noreferrer";
 card.setAttribute("aria-label","Mở website "+site.name+" (mở trong tab mới)");

 const visual=node("span","site-emblem"+(site.id==="ideaforge"?" forge":""));
 visual.innerHTML=svg(GLYPHS[site.id]||GLYPHS.default);

 const details=node("span","site-info");
 const metadata=node("span","site-meta");
 metadata.append(node("span","site-number",site.index),node("span","site-type",site.eyebrow));
 details.append(metadata,node("strong","site-name",site.name),node("p","site-description",site.description),node("span","site-host",site.host));

 const showcase=node("span","site-showcase "+(site.id==="freegames"?"showcase-game":"showcase-idea"));
 showcase.setAttribute("aria-hidden","true");
 if(site.id==="freegames"){
   const glyphs=["◇","✦","⬡"];
   for(let i=0;i<3;i++){
    const mini=node("span","showcase-game-tile tile-"+i);
    mini.append(node("i","game-glyph",glyphs[i]),node("b","game-percent",i===1?"-100%":"FREE"));
    showcase.append(mini);
   }
 }else if(site.id==="ideaforge"){
   const labels=["GENRE","MECHANIC","TWIST"];
   for(let i=0;i<3;i++){
    const mini=node("span","showcase-reel reel-"+i);
    mini.append(node("small","showcase-reel-label",labels[i]),node("strong","showcase-reel-icon",i===0?"◆":i===1?"✳":"✦"));
    showcase.append(mini);
   }
 }else if(site.id==="assets"){
   const labels=["2D","3D","VFX"];
   const symbols=["◇","⬡","✦"];
   for(let i=0;i<labels.length;i++){
    const mini=node("span","showcase-reel reel-"+i);
    mini.append(node("small","showcase-reel-label",labels[i]),node("strong","showcase-reel-icon",symbols[i]));
    showcase.append(mini);
   }
 }else{
   showcase.append(node("span","showcase-generic",site.index));
 }
 const outbound=node("span","site-arrow");
 outbound.innerHTML=arrow;
 outbound.setAttribute("aria-hidden","true");
 // The card uses a fixed 4:3 image slot defined in sites.js.
 // Upload PNG files at the listed paths: no additional code edits required.
 // Missing/unavailable files fall back to the existing illustrative tiles.
 const isLocalCover=typeof site.cover==="string"&&/^\/ecosystem\/covers\/[a-z0-9_-]+\.(png|jpe?g|webp|avif)$/i.test(site.cover);
 const isAssetLibraryCover=site.cover==="https://assets.fgassets.id.vn/game-assets-hero.webp";
 if(isLocalCover||isAssetLibraryCover){
  const image=node("img","site-cover-image");
  image.src=site.cover;
  image.alt="";
  image.loading="lazy";
  image.decoding="async";
  if(site.id==="assets")image.style.objectPosition="82% center";
  image.addEventListener("load",()=>showcase.classList.add("has-image"),{once:true});
  image.addEventListener("error",()=>image.remove(),{once:true});
  showcase.append(image);
 }
 showcase.append(visual);
 card.append(showcase,details,outbound);
 return card;
}

function render(){
 const list=get("siteGrid");
 if(!list)return;
 const cards=SITES.map(createCard).filter(Boolean);
 list.replaceChildren(...cards);
 const count=get("siteCount");
 if(count)count.textContent=String(cards.length).padStart(2,"0")+" WEBSITES";
}

function setTheme(requested,save=true){
 const theme=requested==="dark"?"dark":"light";
 document.documentElement.dataset.theme=theme;
 const toggle=get("themeToggle");
 toggle?.setAttribute("aria-pressed",String(theme==="dark"));
 const label=get("themeLabel");
 if(label)label.textContent=theme==="dark"?"Giao diện tối":"Giao diện sáng";
 const aria=theme==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối";
 toggle?.setAttribute("aria-label",aria);
 toggle?.setAttribute("title",aria);
 const meta=document.querySelector('meta[name="theme-color"]');
 meta?.setAttribute("content",theme==="dark"?"#101114":"#f5f2ef");
 if(save){try{localStorage.setItem("fg-hub-theme",theme);}catch(_){}
  window.FGEcosystemTheme?.save(theme);
 }
}

const toggle=get("themeToggle");
toggle?.addEventListener("click",()=>setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark"));
setTheme(document.documentElement.dataset.theme,false);
get("footerYear").textContent=String(new Date().getFullYear());
render();
