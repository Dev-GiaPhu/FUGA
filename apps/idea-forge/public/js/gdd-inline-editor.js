/* IdeaForge's document itself is the editor. There is no parallel input panel.
 * Bind rich-text editing to every A4 paper sheet while preserving print DOM.
 */
import {sanitizeRichHTML} from "./gdd-richtext.js?v=2.4.0";

export function bindGddInlinePages(root,{onChapterFocus,onChapterInput,onChapterBlur,onCoverInput,onCoverBlur,onTitleInput,onTitleBlur,onLogoClick,onPageDecorInput,onPageDecorBlur}={}){
 if(!root)return;
 for(const sheet of root.querySelectorAll(".gdd-content-sheet[data-chapter-index]")){
  const index=Number(sheet.dataset.chapterIndex);
  const body=sheet.querySelector(".gdd-sheet-body");
  if(!body)continue;
  const title=body.querySelector(".gdd-chapter-name");
  if(title){
   title.contentEditable="true";
   title.spellcheck=true;
   title.setAttribute("role","textbox");
   title.setAttribute("aria-label","Tên chương GDD. Chỉnh sửa trực tiếp trên trang A4.");
   title.addEventListener("focus",()=>onChapterFocus?.(index,title));
   title.addEventListener("input",()=>onTitleInput?.(index,title.textContent||"",title));
   title.addEventListener("blur",()=>onTitleBlur?.(index,title));
  }
  const text=body.ownerDocument.createElement("div");
  text.className="gdd-page-editor";
  text.dataset.chapterIndex=String(index);
  text.contentEditable="true";
  text.spellcheck=true;
  text.setAttribute("role","textbox");
  text.setAttribute("aria-multiline","true");
  text.setAttribute("aria-label","Soạn nội dung chương trực tiếp trên trang A4");
  text.setAttribute("data-placeholder","Nhấp để viết nội dung chương...");
  for(const item of [...body.children]){
   if(item!==title?.parentElement)text.appendChild(item);
  }
  body.appendChild(text);
  text.addEventListener("focus",()=>onChapterFocus?.(index,text));
  text.addEventListener("input",()=>onChapterInput?.(index,text));
  text.addEventListener("blur",()=>onChapterBlur?.(index,text));
 }
 // Header, footer and displayed page numbers are editable too. The page counter
 // remains automatic unless the author explicitly changes a particular number.
 for(const el of root.querySelectorAll("[data-gdd-header],[data-gdd-footer],[data-gdd-page-number]")){
  const key=el.hasAttribute("data-gdd-header")?"header":el.hasAttribute("data-gdd-footer")?"footer":"pageNumber";
  el.contentEditable="true";el.spellcheck=true;el.setAttribute("role","textbox");
  el.setAttribute("aria-label",key==="pageNumber"?"Số trang có thể thay đổi":key==="header"?"Header tài liệu":"Footer tài liệu");
  el.addEventListener("input",()=>onPageDecorInput?.(key,el.textContent||"",el));
  el.addEventListener("blur",()=>onPageDecorBlur?.(key,el));
 }
 // Tab inserts an actual indentation in any editable part of the A4 paper,
 // including cover labels, running headers, chapter headings and body text.
 // Range insertion works in browsers where execCommand('insertText') is disabled.
 root.onkeydown=event=>{
  if(event.key!=="Tab"||event.altKey||event.ctrlKey||event.metaKey)return;
  const editor=event.target?.closest?.('[contenteditable="true"]');
  if(!editor||!root.contains(editor))return;
  event.preventDefault();
  event.stopPropagation();
  const win=root.ownerDocument.defaultView,sel=win?.getSelection();
  if(!sel?.rangeCount)return;
  const range=sel.getRangeAt(0);
  if(!editor.contains(range.commonAncestorContainer))return;
  const indentation="\u00a0\u00a0\u00a0\u00a0";
  if(event.shiftKey){
   // Shift+Tab removes one indentation unit at the current line when present.
   const textNode=range.startContainer;
   const previous=textNode?.nodeType===3?textNode.nodeValue||"":"";
   const offset=range.startOffset;
   const prefix=previous.slice(Math.max(0,offset-4),offset);
   if(prefix===indentation){
    textNode.deleteData(offset-4,4);
    range.setStart(textNode,offset-4);range.collapse(true);
   }
  }else{
   range.deleteContents();
   const node=root.ownerDocument.createTextNode(indentation);
   range.insertNode(node);
   range.setStart(node,node.length);range.collapse(true);
  }
  sel.removeAllRanges();sel.addRange(range);
  editor.dispatchEvent(new Event("input",{bubbles:true}));
 };
 const cover=root.querySelector(".gdd-cover-sheet");
 if(!cover)return;
 const coverTitle=cover.querySelector("[data-gdd-title]");
 if(coverTitle){
  coverTitle.contentEditable="true";
  coverTitle.spellcheck=true;
  coverTitle.setAttribute("role","textbox");
  coverTitle.setAttribute("aria-label","Tên game trên trang bìa");
  coverTitle.addEventListener("input",()=>onTitleInput?.(-1,coverTitle.textContent||"",coverTitle));
  coverTitle.addEventListener("blur",()=>onTitleBlur?.(-1,coverTitle));
 }
 for(const field of cover.querySelectorAll("[data-gdd-cover],[data-gdd-cover-label]")){
  const key=field.hasAttribute("data-gdd-cover-label")?"label:"+field.dataset.gddCoverLabel:field.dataset.gddCover;
  field.contentEditable="true";
  field.spellcheck=true;
  field.setAttribute("role","textbox");
  field.setAttribute("aria-label","Thông tin trang bìa: "+key);
  field.setAttribute("data-placeholder",key==="members"?"Tên các thành viên":key==="credit"?"Dòng giới thiệu":key==="documentLabel"?"Tiêu đề tài liệu":"Nhấp để điền");
  field.addEventListener("input",()=>onCoverInput?.(key,field.innerText||field.textContent||"",field));
  field.addEventListener("blur",()=>onCoverBlur?.(key,field));
 }
 const logo=cover.querySelector(".gdd-cover-logo");
 if(logo){
  logo.tabIndex=0;
  logo.setAttribute("role","button");
  logo.setAttribute("aria-label","Nhấp để thay logo game trên trang bìa");
  logo.title="Nhấp để thay logo game";
  logo.addEventListener("click",()=>onLogoClick?.());
  logo.addEventListener("keydown",event=>{
   if(event.key==="Enter"||event.key===" "){event.preventDefault();onLogoClick?.();}
  });
 }
}
export function collectGddPageContent(root,chapterIndex){
 const editors=[...root.querySelectorAll('.gdd-page-editor[data-chapter-index="'+chapterIndex+'"]')];
 const doc=root.ownerDocument;
 const raw=editors.map(editor=>editor.innerHTML).join("\n");
 const html=sanitizeRichHTML(raw,doc).slice(0,160000);
 const text=editors.map(editor=>editor.innerText||editor.textContent||"").join("\n").replace(/\u00a0/g," ").slice(0,14000);
 return {html,content:text};
}
export function captureGddCaret(root){
 const sel=root.ownerDocument.defaultView?.getSelection();
 if(!sel?.rangeCount)return null;
 const el=sel.anchorNode?.nodeType===1?sel.anchorNode:sel.anchorNode?.parentElement;
 const editor=el?.closest?.(".gdd-page-editor");
 if(!editor||!root.contains(editor))return null;
 const index=Number(editor.dataset.chapterIndex);
 const editors=[...root.querySelectorAll('.gdd-page-editor[data-chapter-index="'+index+'"]')];
 const preceding=editors.slice(0,editors.indexOf(editor)).reduce((total,item)=>total+(item.textContent||"").length,0);
 const range=sel.getRangeAt(0).cloneRange();
 range.selectNodeContents(editor);
 try{range.setEnd(sel.anchorNode,sel.anchorOffset);}catch{return null}
 const offset=preceding+range.toString().length;
 return {index,offset};
}
export function restoreGddCaret(root,bookmark){
 if(!bookmark)return false;
 const editors=[...root.querySelectorAll('.gdd-page-editor[data-chapter-index="'+bookmark.index+'"]')];
 if(!editors.length)return false;
 let offset=bookmark.offset;
 let editor=editors.at(-1);
 for(const item of editors){
  const size=(item.textContent||"").length;
  editor=item;
  if(offset<=size)break;
  offset-=size;
 }
 const doc=root.ownerDocument;
 const walker=doc.createTreeWalker(editor,4);
 let node=walker.nextNode();
 while(node){
  const len=node.textContent.length;
  if(offset<=len)break;
  offset-=len;
  node=walker.nextNode();
 }
 editor.focus({preventScroll:true});
 const range=doc.createRange();
 if(node)range.setStart(node,Math.min(offset,node.textContent.length));
 else range.selectNodeContents(editor);
 range.collapse(true);
 const selection=doc.defaultView?.getSelection();
 if(!selection)return false;
 selection.removeAllRanges();
 selection.addRange(range);
 return true;
}
