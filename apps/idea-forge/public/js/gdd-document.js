/* IdeaForge GDD pages. The same DOM is used for the on-screen preview and print/PDF. */
import {sanitizeRichHTML} from "./gdd-richtext.js?v=2.4.0";
export const GDD_FOOTER_URL="https://ideaforge.fgassets.id.vn";
export const DEFAULT_GAMEPAD_SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 170"><rect width="240" height="170" rx="24" fill="#241f23"/><path d="M56 62c-17 1-27 13-32 34l-8 33c-5 21 10 33 27 25l36-27h82l36 27c17 8 32-4 27-25l-8-33c-5-21-15-33-32-34H56Z" fill="#282327" stroke="#ec6935" stroke-width="8" stroke-linejoin="round"/><path d="M64 88v34M47 105h34" stroke="#f7e8dc" stroke-width="10" stroke-linecap="round"/><circle cx="166" cy="94" r="9" fill="#fa955f"/><circle cx="190" cy="116" r="9" fill="#fa955f"/><circle cx="115" cy="112" r="6" fill="#eec9ad"/></svg>';
export const DEFAULT_GAMEPAD_URI="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(DEFAULT_GAMEPAD_SVG);
export const EMPTY_COVER=Object.freeze({author:"",team:"",members:"",version:"1.0",date:"",contact:"",logoData:"",logoWidth:56,credit:"Trình soạn GDD bởi IdeaForge",documentLabel:"GAME DESIGN DOCUMENT"});
export function normalizeCover(raw){
 const x=raw&&typeof raw==="object"?raw:{};
 const clean=(k,n)=>String(x[k]||"").slice(0,n);
 const logo=clean("logoData",520000);
 return {author:clean("author",130),team:clean("team",130),members:clean("members",550),version:clean("version",40)||"1.0",date:clean("date",40),contact:clean("contact",160),credit:clean("credit",140)||EMPTY_COVER.credit,documentLabel:clean("documentLabel",110)||EMPTY_COVER.documentLabel,
  rich:normalizeRichEntries(x.rich),styles:normalizeEditorStyles(x.styles),
  labels:normalizeCoverLabels(x.labels),
  logoWidth:Number(x.logoWidth)>=25&&Number(x.logoWidth)<=85?Number(x.logoWidth):56,
  logoData:/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(logo)?logo:""};
}
const COVER_META_KEYS=["author","team","members","version","date","contact"];
const DEFAULT_COVER_LABELS=["Người thực hiện","Nhóm / Studio","Thành viên dự án","Phiên bản","Ngày","Liên hệ"];
const RICH_FIELDS=["title","credit","documentLabel",...COVER_META_KEYS,...COVER_META_KEYS.map(k=>"label:"+k)];
function normalizeCoverLabels(raw){
 const result={},src=raw&&typeof raw==="object"?raw:{};
 COVER_META_KEYS.forEach((key,i)=>result[key]=String(src[key]||DEFAULT_COVER_LABELS[i]).slice(0,65));
 return result;
}
function normalizeRichEntries(raw){
 const out={},src=raw&&typeof raw==="object"?raw:{};
 for(const key of RICH_FIELDS)if(typeof src[key]==="string")out[key]=src[key].slice(0,6000);
 return out;
}
function normalizeEditorStyles(raw){
 const out={},src=raw&&typeof raw==="object"?raw:{};
 for(const key of RICH_FIELDS){
  const v=src[key];if(!v||typeof v!=="object")continue;
  const x={};
  if(Number(v.fontSize)>=8&&Number(v.fontSize)<=144)x.fontSize=Number(v.fontSize);
  if(["left","right","center","justify"].includes(v.textAlign))x.textAlign=v.textAlign;
  if(/^#[0-9a-fA-F]{6}$/.test(v.color||""))x.color=v.color;
  if(typeof v.fontFamily==="string"&&/^[\w -]{2,42}$/.test(v.fontFamily))x.fontFamily=v.fontFamily;
  if(Object.keys(x).length)out[key]=x;
 }
 return out;
}
function populateRich(el,markup,plain){
 if(!markup)return;
 const html=sanitizeRichHTML(markup,el.ownerDocument);
 const check=el.ownerDocument.createElement("div");check.innerHTML=html;
 const canonical=x=>String(x||"").replace(/\s+/g," ").trim();
 if(html&&canonical(check.textContent)===canonical(plain))el.innerHTML=html;
}
function applyTextStyle(el,style){
 if(!style||typeof style!=="object")return;
 if(Number(style.fontSize)>=8&&Number(style.fontSize)<=144)el.style.fontSize=Number(style.fontSize)+"px";
 if(["left","right","center","justify"].includes(style.textAlign))el.style.textAlign=style.textAlign;
 if(/^#[0-9a-f]{6}$/i.test(style.color||""))el.style.color=style.color;
 if(typeof style.fontFamily==="string"&&/^[\w -]{2,42}$/.test(style.fontFamily))el.style.fontFamily=style.fontFamily;
}
export function coverRows(cover){
 const c=normalizeCover(cover);
 return COVER_META_KEYS.map(key=>[c.labels[key],c[key]]);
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
function makePage(host,title,number,decor={}){
 const doc=host.ownerDocument;
 const page=element(doc,"section","gdd-sheet gdd-content-sheet");
 page.dataset.page=String(number);
 const headerText=String(decor.header||"GAME DESIGN DOCUMENT - "+title);
 const header=element(doc,"header","gdd-sheet-header",headerText);
 header.dataset.gddHeader="true";
 populateRich(header,decor.rich?.header,headerText);
 applyTextStyle(header,decor.styles?.header);
 const content=element(doc,"div","gdd-sheet-body");
 const footer=element(doc,"footer","gdd-sheet-footer");
 const footerText=String(decor.footer||"IdeaForge - ideaforge.fgassets.id.vn");
 const brand=element(doc,"span","gdd-footer-brand",footerText);
 brand.dataset.gddFooter="true";
 populateRich(brand,decor.rich?.footer,footerText);
 applyTextStyle(brand,decor.styles?.footer);
 const pageNo=element(doc,"span","gdd-page-number",String(decor.pageNumbers?.[number]||String(number).padStart(2,"0")));
 pageNo.dataset.gddPageNumber=String(number);
 footer.append(brand,pageNo);
 page.append(header,content,footer);
 host.appendChild(page);
 return {node:page,body:content,number};
}
function overflow(body){
 // Use the *real* A4 content box. Hidden containers have no layout and must be
 // made visible temporarily by callers before calculating page breaks.
 return body.clientHeight>0&&body.scrollHeight>body.clientHeight+1;
}
export function buildCover(host,project){
 const doc=host.ownerDocument,cover=normalizeCover(project.gdd?.cover);
 const page=element(doc,"section","gdd-sheet gdd-cover-sheet");
 page.dataset.page="cover";
 const logo=element(doc,"img","gdd-cover-logo");
 logo.src=cover.logoData||DEFAULT_GAMEPAD_URI;
 logo.dataset.gddLogoWidth=String(cover.logoWidth);
 logo.style.width=cover.logoWidth+"mm";logo.style.height="auto";logo.style.maxHeight="55mm";
 logo.alt="Logo game — tay cầm console";
 const credit=element(doc,"div","gdd-cover-credit",cover.credit);
 populateRich(credit,cover.rich?.credit,cover.credit);applyTextStyle(credit,cover.styles?.credit);
 credit.dataset.gddCover="credit";
 const label=element(doc,"h2","gdd-cover-type",cover.documentLabel);
 populateRich(label,cover.rich?.documentLabel,cover.documentLabel);applyTextStyle(label,cover.styles?.documentLabel);
 label.dataset.gddCover="documentLabel";
 const name=project.gdd?.title||project.title||"Untitled Game";
 const title=element(doc,"h1","gdd-cover-title",name);
 populateRich(title,cover.rich?.title,name);applyTextStyle(title,cover.styles?.title);
 title.dataset.gddTitle="true";
 const details=element(doc,"dl","gdd-cover-details");
 for(const [index,[caption,value]] of coverRows(cover).entries()){
  const key=COVER_META_KEYS[index];
  const label=element(doc,"dt","",caption);
  label.dataset.gddCoverLabel=key;
  populateRich(label,cover.rich?.["label:"+key],caption);
  applyTextStyle(label,cover.styles?.["label:"+key]);
  const field=element(doc,"dd","",value);
  field.dataset.gddCover=key;
  populateRich(field,cover.rich?.[key],value);
  applyTextStyle(field,cover.styles?.[key]);
  details.append(label,field);
 }
 page.append(credit,logo,label,title,details);
 host.appendChild(page);
 return page;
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
/* Rich text pages preserve formatting when the document overflows to another
 * A4 sheet: clone DOM ranges, never flatten the selected spans into plain text.
 */
function richBlocks(html,doc){
 const wrapper=doc.createElement("div");
 wrapper.innerHTML=sanitizeRichHTML(html,doc);
 const nodes=[];
 for(const child of [...wrapper.childNodes]){
  let block;
  if(child.nodeType===3){
   if(!child.textContent.trim())continue;
   block=element(doc,"p","gdd-content-paragraph",child.textContent);
  }else if(child.nodeType===1){
   const tag=child.tagName.toLowerCase();
   if(["p","div","h3","ul","ol"].includes(tag))block=child.cloneNode(true);
   else if(tag==="h2"){
    block=element(doc,"h3","gdd-content-paragraph");
    block.innerHTML=child.innerHTML;
   }else{
    block=element(doc,"p","gdd-content-paragraph");
    block.appendChild(child.cloneNode(true));
   }
   block.classList.add("gdd-content-paragraph");
  }
  if(block)nodes.push(block);
 }
 return nodes;
}
function splitRich(block,characters){
 const doc=block.ownerDocument,all=block.textContent||"";
 const nodeTexts=[];
 const walker=doc.createTreeWalker(block,4);
 let textNode;
 while((textNode=walker.nextNode()))nodeTexts.push(textNode);
 if(!nodeTexts.length)return [block.cloneNode(true),null];
 const total=all.length;
 const at=Math.max(0,Math.min(total,characters));
 let pos=0,target=nodeTexts[nodeTexts.length-1],offset=target.textContent.length;
 for(const node of nodeTexts){
  const next=pos+node.textContent.length;
  if(at<=next){target=node;offset=at-pos;break}
  pos=next;
 }
 const first=doc.createRange(),last=doc.createRange();
 first.selectNodeContents(block);first.setEnd(target,offset);
 last.selectNodeContents(block);last.setStart(target,offset);
 const left=block.cloneNode(false),right=block.cloneNode(false);
 left.appendChild(first.cloneContents());
 right.appendChild(last.cloneContents());
 return [left,right];
}
function appendFittedRich(page,block,createContinuation){
 let candidate=block.cloneNode(true);
 page.body.appendChild(candidate);
 if(!overflow(page.body))return page;
 candidate.remove();
 const hasFlowingContent=[...page.body.children].some(child=>!child.classList.contains("gdd-content-heading"));
 if(hasFlowingContent){
  page=createContinuation();
  candidate=block.cloneNode(true);
  page.body.appendChild(candidate);
  if(!overflow(page.body))return page;
  candidate.remove();
 }
 let remaining=block.cloneNode(true),guard=0;
 while(remaining&&guard++<1000){
  const len=(remaining.textContent||"").length;
  if(!len){
   page.body.appendChild(remaining);
   return page;
  }
  let low=1,high=len,best=0;
  while(low<=high){
   const mid=(low+high)>>1;
   const [test]=splitRich(remaining,mid);
   page.body.appendChild(test);
   const fits=!overflow(page.body);
   test.remove();
   if(fits){best=mid;low=mid+1}
   else high=mid-1;
  }
  const count=Math.max(1,best);
  const [left,right]=splitRich(remaining,count);
  page.body.appendChild(left);
  if(count>=len)break;
  remaining=right;
  page=createContinuation();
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
 const make=()=>makePage(host,title,++pageNumber,project.gdd.pageDecor||{});
 for(let i=0;i<all.length;i++){
  const section=all[i];
  let page=make();
  page.node.dataset.chapterIndex=String(i);
  const heading=()=>{
   const h=element(host.ownerDocument,"h2","gdd-content-heading");
   h.append(element(host.ownerDocument,"span","gdd-chapter-prefix",String(i+1).padStart(2,"0")+" / "));
   const name=element(host.ownerDocument,"span","gdd-chapter-name",String(section.title||"Chương"));
   name.dataset.chapterTitle=String(i);
   populateRich(name,section.richTitle,section.title||"Chương");
   applyTextStyle(name,section.titleStyle);
   h.append(name);
   return h;
  };
  page.node.dataset.chapterStart="true";
  page.body.appendChild(heading());
  const continuation=()=>{
   const next=make();
   next.node.dataset.chapterIndex=String(i);
   next.node.dataset.chapterContinuation="true";
   // Like Word, a chapter heading appears only at the start of the chapter.
   // Continuation sheets begin with the next paragraph, list or split text.
   return next;
  };
  const rich=section.html?richBlocks(section.html,host.ownerDocument):[];
  const blocks=rich.length?rich:contentBlocks(section.content);
  if(!blocks.length)continue;
  for(const block of blocks){
   page=block.nodeType===1?appendFittedRich(page,block,continuation):appendFitted(page,block,continuation);
  }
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
  '<link rel="stylesheet" href="/gdd-pages.css"><link rel="stylesheet" href="/gdd-v21.css"><link rel="stylesheet" href="/gdd-richtext.css"></head><body class="gdd-print-root"><div class="gdd-print-pages">'+
  renderedHTML+"</div></body></html>";
}
