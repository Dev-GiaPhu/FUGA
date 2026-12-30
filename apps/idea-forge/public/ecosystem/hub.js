import {SITES} from "./sites.js?v=2.4.8";

/* FG Assets Hub — minimal, accessible directory. Add sites in sites.js. */
const get=id=>document.getElementById(id);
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

 const details=node("span","site-info");
 const metadata=node("span","site-meta");
 metadata.append(node("span","site-number",site.index),node("span","site-type",site.eyebrow));
 details.append(metadata,node("strong","site-name",site.name),node("p","site-description",site.description),node("span","site-host",site.host));

 const showcase=node("span","site-showcase");
 showcase.setAttribute("aria-hidden","true");
 const outbound=node("span","site-arrow");
 outbound.innerHTML=arrow;
 outbound.setAttribute("aria-hidden","true");
 // Keep each cover on this site so it loads independently from the destination website.
 const isLocalCover=typeof site.cover==="string"&&/^\/ecosystem\/covers\/[a-z0-9_-]+\.(png|jpe?g|webp|avif)$/i.test(site.cover);
 if(isLocalCover){
  const image=node("img","site-cover-image");
  image.src=site.cover;
  image.alt="";
  image.loading="eager";
  image.decoding="async";
  if(site.index==="01")image.fetchPriority="high";
  image.addEventListener("load",()=>showcase.classList.add("has-image"),{once:true});
  image.addEventListener("error",()=>{image.remove();showcase.classList.add("cover-missing");},{once:true});
  showcase.append(image);
 }
 card.append(showcase,details,outbound);
 return card;
}

function render(){
 const list=get("siteGrid");
 if(!list)return;
 const cards=SITES.map(createCard).filter(Boolean);
 list.replaceChildren(...cards);
 const count=get("siteCount");
 if(count)count.textContent=String(cards.length).padStart(2,"0")+" TRANG WEB";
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
