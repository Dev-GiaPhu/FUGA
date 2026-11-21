/* IdeaForge GDD pages. The same DOM is used for the on-screen preview and print/PDF. */
export const GDD_FOOTER_URL="https://ideaforge.fgassets.id.vn";
export const DEFAULT_GAMEPAD_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 170"><rect width="240" height="170" rx="24" fill="#241f23"/><path d="M56 62c-17 1-27 13-32 34l-8 33c-5 21 10 33 27 25l36-27h82l36 27c17 8 32-4 27-25l-8-33c-5-21-15-33-32-34H56Z" fill="#282327" stroke="#ec6935" stroke-width="8" stroke-linejoin="round"/><path d="M64 88v34M47 105h34" stroke="#f7e8dc" stroke-width="10" stroke-linecap="round"/><circle cx="166" cy="94" r="9" fill="#fa955f"/><circle cx="190" cy="116" r="9" fill="#fa955f"/><circle cx="115" cy="112" r="6" fill="#eec9ad"/></svg>';
export const DEFAULT_GAMEPAD_URI="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(DEFAULT_GAMEPAD_SVG);
export const EMPTY_COVER=Object.freeze({author:"",team:"",version:"1.0",date:"",contact:"",logoData:""});
export function normalizeCover(raw){
 const x=raw&&typeof raw==="object"?raw:{};
 const clean=(k,n)=>String(x[k]||"").slice(0,n);
 const logo=clean("logoData",520000);
 return {author:clean("author",130),team:clean("team",130),version:clean("version",40)||"1.0",date:clean("date",40),contact:clean("contact",160),
  logoData:/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)?logo:""};
}
export function coverRows(cover){
 const c=normalizeCover(cover);
 return [["Người thực hiện",c.author],["Nhóm / Studio",c.team],["Phiên bản",c.version],["Ngày",c.date],["Liên hệ",c.contact]];
}
export function contentBlocks(content){
 const result=[];
 for(const line of String(content||"").replace(/\r/g,"").split("\n")){
  const text=line.trim();
  if(!text)continue;
  if(/^#{1,3}\s/.test(text))result.push({tag:"h3",text:text.replace(/^#{1,3}\s+/,"")});
  else if(/^[-*]\s/.test(text))result.push({tag:"p",kind:"bullet",text:text.replace(/^[-*]\s+/,"")});
  else if(/^\d+[.)]\s/.test(text))result.push({tag:"p",kind:"numbered",text});
  else result.push({tag:"p",kind:"paragraph",text});
 }
 return result;
}
function element(doc,tag,cls,text){
 const n=doc.createElement(tag);
 if(cls)n.className=cls;
 if(text!=null)n.textContent=String(text);
 return n;
}
function makePage(host,title,number){
 const doc=host.ownerDocument;
 const page=element(doc,"section","gdd-sheet gdd-content-sheet");
 page.dataset.page=String(number);
 const header=element(doc,"header","gdd-sheet-header","GAME DESIGN DOCUMENT - "+title);
 const content=element(doc,"div","gdd-sheet-body");
 const footer=element(doc,"footer","gdd-sheet-footer");
 const link=element(doc,"a","gdd-footer-link","Idea Forge - ideaforge.fgassets.id.vn");
 link.href=GDD_FOOTER_URL;link.target="_blank";link.rel="noopener noreferrer";
 const pageNo=element(doc,"span","gdd-page-number",String(number).padStart(2,"0"));
 footer.append(link,pageNo);
 page.append(header,content,footer);
 host.appendChild(page);
 return {node:page,body:content,number};
}
function overflow(body){
 // Use the *real* A4 content box. Hidden containers have no layout and must be
 // made visible temporarily by callers before calculating page breaks.
 return body.clientHeight>0&&body.scrollHeight>body.clientHeight+1;
}
function buildCover(host,project){
 const doc=host.ownerDocument,cover=normalizeCover(project.gdd?.cover);
 const page=element(doc,"section","gdd-sheet gdd-cover-sheet");
 const branding=element(doc,"div","gdd-cover-eyebrow","IDEAFORGE  /  DESIGN DOCUMENT");
 const emblem=element(doc,"img","gdd-cover-logo");
 emblem.src=cover.logoData||DEFAULT_GAMEPAD_URI;
 emblem.alt="Logo dự án";
 const band=element(doc,"div","gdd-cover-rule");
 const label=element(doc,"p","gdd-cover-type","GAME DESIGN DOCUMENT");
 const title=element(doc,"h1","gdd-cover-title",project.gdd?.title||project.title||"Untitled Game");
 const details=element(doc,"dl","gdd-cover-details");
 for(const [caption,value] of coverRows(cover)){
  if(!value)continue;
  details.append(element(doc,"dt","",caption),element(doc,"dd","",value));
 }
 const stamp=element(doc,"p","gdd-cover-stamp","IDEA FORGE  /  GAME DESIGN WORKSPACE");
 page.append(branding,emblem,band,label,title,details,stamp);
 host.appendChild(page);
}
function addTextNode(page,block){
 const doc=page.body.ownerDocument;
 const n=element(doc,block.tag||"p","gdd-content-paragraph"+(block.kind?" is-"+block.kind:""),block.text);
 page.body.appendChild(n);
 return n;
}
function appendFitted(page,block,createContinuation){
 const node=addTextNode(page,block);
 if(!overflow(page.body))return page;
 node.remove();
 if(page.body.children.length){
  page=createContinuation();
  page.body.appendChild(node);
  if(!overflow(page.body))return page;
  node.remove();
 }
 // Exceptionally long paragraphs are split on word boundaries without dropping
 // text, and continued on further A4 pages with the same header/footer.
 const words=block.text.split(/\s+/);
 let rest=words;
 while(rest.length){
  let low=1,high=rest.length,best=0;
  while(low<=high){
   const mid=Math.floor((low+high)/2);
   const candidate=addTextNode(page,{...block,text:rest.slice(0,mid).join(" ")});
   const fits=!overflow(page.body);
   candidate.remove();
   if(fits){best=mid;low=mid+1}else high=mid-1;
  }
  if(best===0){
   // This can occur when a single extremely long token wraps awkwardly.
   // Let normal CSS wrapping keep all text, never discard it.
   best=1;
  }
  addTextNode(page,{...block,text:rest.slice(0,best).join(" ")});
  rest=rest.slice(best);
  if(rest.length)page=createContinuation();
 }
 return page;
}
export function renderGddPages(project,host){
 if(!project||!project.gdd||!host)throw Error("A GDD project and host are required.");
 host.replaceChildren();
 const title=String(project.gdd.title||project.title||"Untitled Game");
 buildCover(host,project);
 let pageNumber=0;
 const all=Array.isArray(project.gdd.sections)?project.gdd.sections:[];
 const make=()=>makePage(host,title,++pageNumber);
 for(let i=0;i<all.length;i++){
  const section=all[i];
  let page=make();
  const heading=(continued=false)=>element(host.ownerDocument,"h2","gdd-content-heading",
   String(i+1).padStart(2,"0")+" / "+String(section.title||"Chương")+(continued?" (tiếp)":""));
  page.body.appendChild(heading());
  const continuation=()=>{
   const next=make();
   next.body.appendChild(heading(true));
   return next;
  };
  const blocks=contentBlocks(section.content);
  if(!blocks.length){
   page.body.append(element(host.ownerDocument,"p","gdd-content-placeholder","Chương chưa có nội dung."));
   continue;
  }
  for(const block of blocks)page=appendFitted(page,block,continuation);
 }
 if(!all.length){
  const page=make();page.body.append(element(host.ownerDocument,"p","gdd-content-placeholder","Chưa có chương GDD."));
 }
 return {pages:pageNumber,cover:1,total:pageNumber+1};
}
export function fullPrintHTML(project,renderedHTML){
 const title=String(project.gdd?.title||project.title||"GDD");
 const escape=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
 return '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+
  escape(title)+" — GDD</title>"+
  '<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">'+
  '<link rel="stylesheet" href="/gdd-pages.css"></head><body class="gdd-print-root"><div class="gdd-print-pages">'+
  renderedHTML+"</div><script>window.addEventListener('load',()=>{Promise.resolve(document.fonts&&document.fonts.ready).then(()=>setTimeout(()=>window.print(),300))});<\/script></body></html>";
}
