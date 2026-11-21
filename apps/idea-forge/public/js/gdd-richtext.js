/* Rich text for IdeaForge GDD: safe, editable HTML beside plain-text AI data.
 * Only document formatting is persisted. Scripts, links and unsafe CSS are stripped.
 */
export const GDD_FONT_FAMILIES=[
 "Be Vietnam Pro","Arial","Times New Roman","Georgia","Verdana",
 "Tahoma","Courier New","Inter"
];
export const GDD_FONT_SIZES=[10,12,14,16,18,20,24,28,32,36,48,56,64,72,96,120];
const SAFE_TAGS=new Set(["p","div","span","strong","b","em","i","u","s","strike","br","h2","h3","ul","ol","li"]);
const BLOCKS=new Set(["p","div","h2","h3","ul","ol","li"]);
const VALID_COLOR=/^(?:#[0-9a-f]{3,8}|rgba?\(\s*[\d.%,\s]+\))$/i;
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
export function plainToRichHTML(text){
 return String(text||"").replace(/\r/g,"").split("\n").filter(s=>s.trim()).map(line=>{
  const v=line.trim();
  if(/^#{1,3}\s/.test(v))return "<h3>"+esc(v.replace(/^#{1,3}\s+/,""))+"</h3>";
  return "<p>"+esc(v)+"</p>";
 }).join("");
}
function cleanStyle(node,out){
 const src=node.style;
 const values=[];
 let face=src.fontFamily||node.getAttribute("face")||"";
 face=face.replace(/["']/g,"").trim();
 if(GDD_FONT_FAMILIES.some(x=>x.toLowerCase()===face.toLowerCase()))
  values.push("font-family:"+GDD_FONT_FAMILIES.find(x=>x.toLowerCase()===face.toLowerCase()));
 let size=src.fontSize||"";
 if(!size&&node.hasAttribute("size")){
  const px=[0,10,13,16,18,24,32,48][Number(node.getAttribute("size"))]||0;
  if(px)size=px+"px";
 }
 if(/^\d+(?:\.\d+)?(?:px|pt)$/.test(size)&&parseFloat(size)>=8&&parseFloat(size)<=144)
  values.push("font-size:"+size);
 for(const [name,value] of [["color",src.color||node.getAttribute("color")],["background-color",src.backgroundColor]]){
  if(value&&VALID_COLOR.test(value.trim()))values.push(name+":"+value.trim());
 }
 if(["left","right","center","justify"].includes(src.textAlign))values.push("text-align:"+src.textAlign);
 if(["bold","bolder","600","700","800","900"].includes(src.fontWeight))values.push("font-weight:"+src.fontWeight);
 if(src.fontStyle==="italic")values.push("font-style:italic");
 if(/underline|line-through/.test(src.textDecorationLine||src.textDecoration)){
  const d=src.textDecorationLine||src.textDecoration;
  values.push("text-decoration:"+(d.includes("underline")?"underline ":"")+(d.includes("line-through")?"line-through":""));
 }
 if(values.length)out.setAttribute("style",values.join(";"));
}
export function sanitizeRichHTML(source,doc=typeof document!=="undefined"?document:null){
 if(!doc||typeof source!=="string")return "";
 const root=doc.createElement("template");
 root.innerHTML=source.slice(0,160000);
 const output=doc.createElement("div");
 const copy=(node,parent)=>{
  if(node.nodeType===3){parent.appendChild(doc.createTextNode(node.nodeValue||""));return}
  if(node.nodeType!==1)return;
  const raw=node.tagName.toLowerCase();
  if(["script","style","iframe","object","svg","img","video","audio","form"].includes(raw))return;
  const tag=raw==="font"?"span":raw;
  const dest=SAFE_TAGS.has(tag)?doc.createElement(tag):parent;
  if(dest!==parent){
   cleanStyle(node,dest);
   parent.appendChild(dest);
  }
  for(const child of node.childNodes)copy(child,dest);
 };
 for(const child of root.content.childNodes)copy(child,output);
 return output.innerHTML;
}
function command(editor,name,value=null){
 editor.focus();
 if(typeof document.execCommand==="function")
  document.execCommand(name,false,value);
}
export function initGddRichToolbar(toolbar,editorSource,onChange){
 if(!toolbar)return;
 const SELECTOR='.gdd-page-editor,[data-gdd-title],[data-gdd-cover],[data-gdd-cover-label],.gdd-chapter-name,[data-gdd-header],[data-gdd-footer],[data-gdd-page-number]';
 let savedRange=null,savedEditor=null,settingControls=false;
 const getSelection=()=>window.getSelection();
 const nearestEditable=node=>{
  const el=node?.nodeType===1?node:node?.parentElement;
  return el?.closest?.(SELECTOR)||null;
 };
 const currentEditable=()=>{
  const sel=getSelection();
  const focused=nearestEditable(sel?.anchorNode);
  if(focused&&focused.isConnected&&focused.contentEditable==="true")return focused;
  const fallback=typeof editorSource==="function"?editorSource():editorSource;
  return savedEditor?.isConnected?savedEditor:fallback?.isConnected?fallback:null;
 };
 const rgbToHex=value=>{
  if(/^#[0-9a-f]{6}$/i.test(value||""))return value;
  const match=String(value||"").match(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  return match?"#"+[match[1],match[2],match[3]].map(x=>Math.min(255,+x).toString(16).padStart(2,"0")).join(""):null;
 };
 const ensureSizeOption=(select,size)=>{
  const value=String(size);
  if(![...select.options].some(option=>option.value===value)){
   const option=document.createElement("option");
   option.value=value;option.textContent=value;
   option.dataset.dynamic="true";select.appendChild(option);
  }
  select.value=value;
 };
 const sync=()=>{
  if(settingControls)return;
  const sel=getSelection();
  const selectionNode=sel?.focusNode||sel?.anchorNode;
  const editor=nearestEditable(selectionNode)||savedEditor;
  if(!editor?.isConnected||!editor.closest(".gdd-document-editor"))return;
  // Prefer the leaf containing the caret/end of selection, not the A4 sheet.
  const leaf=selectionNode?.nodeType===1?selectionNode:selectionNode?.parentElement;
  const element=leaf&&editor.contains(leaf)?leaf:editor;
  const style=window.getComputedStyle(element);
  const status=toolbar.querySelector("#gddSelectionStatus");
  if(status){
   const name=editor.matches("[data-gdd-title]")?"Tên game":
    editor.matches("[data-gdd-cover],[data-gdd-cover-label]")?"Trang bìa":
    editor.matches(".gdd-chapter-name")?"Tên chương":
    editor.matches("[data-gdd-header]")?"Đầu trang":
    editor.matches("[data-gdd-footer]")?"Cuối trang":
    editor.matches("[data-gdd-page-number]")?"Số trang":"Nội dung chương";
   status.textContent=name+" · "+Math.round(parseFloat(style.fontSize)||14)+" px";
  }
  settingControls=true;
  const font=toolbar.querySelector('select[data-rich="font"]');
  if(font){
   const family=style.fontFamily.replace(/["']/g,"").split(",")[0].trim().toLowerCase();
   const match=[...font.options].find(option=>option.value.toLowerCase()===family);
   if(match)font.value=match.value;
   else if(family){
    const dynamic=font.querySelector('option[data-dynamic="true"]');
    dynamic?.remove();
    const option=document.createElement("option");
    option.value=style.fontFamily.replace(/["']/g,"").split(",")[0].trim();
    option.textContent=option.value;
    option.dataset.dynamic="true";
    font.append(option);font.value=option.value;
   }
  }
  const size=toolbar.querySelector('select[data-rich="size"]');
  if(size)ensureSizeOption(size,Math.round(parseFloat(style.fontSize)||14));
  const fg=toolbar.querySelector('input[data-rich="color"]');
  const bg=toolbar.querySelector('input[data-rich="highlight"]');
  if(fg){const value=rgbToHex(style.color);if(value)fg.value=value;}
  if(bg){
   let background=style.backgroundColor;
   if(background==="rgba(0, 0, 0, 0)"||background==="transparent")background="#fff4a5";
   const value=rgbToHex(background);if(value)bg.value=value;
  }
  const isBold=Number(style.fontWeight)>=600||["bold","bolder"].includes(style.fontWeight);
  for(const button of toolbar.querySelectorAll('button[data-command]')){
   const command=button.dataset.command;
   let active=false;
   if(command==="bold")active=isBold;
   if(command==="italic")active=style.fontStyle==="italic";
   if(command==="underline")active=style.textDecorationLine.includes("underline");
   if(command==="strikeThrough")active=style.textDecorationLine.includes("line-through");
   if(command==="justifyCenter")active=style.textAlign==="center";
   if(command==="justifyLeft")active=style.textAlign==="left"||style.textAlign==="start";
   if(command==="justifyRight")active=style.textAlign==="right";
   if(command==="justifyFull")active=style.textAlign==="justify";
   button.classList.toggle("is-active",active);
   if(["bold","italic","underline","strikeThrough","justifyLeft","justifyCenter","justifyRight","justifyFull"].includes(command))
    button.setAttribute("aria-pressed",String(active));
  }
  settingControls=false;
 };
 const updateRange=()=>{
  const sel=getSelection();
  const editor=nearestEditable(sel?.anchorNode);
  if(sel?.rangeCount&&editor&&editor.contentEditable==="true"&&editor.closest(".gdd-document-editor")){
   savedRange=sel.getRangeAt(0).cloneRange();
   savedEditor=editor;
   sync();
  }
 };
 document.addEventListener("selectionchange",updateRange);
 document.addEventListener("keyup",updateRange);
 document.addEventListener("mouseup",updateRange);
 const restore=()=>{
  const editor=savedEditor?.isConnected?savedEditor:currentEditable();
  if(!editor)return null;
  editor.focus({preventScroll:true});
  if(savedRange&&editor.contains(savedRange.commonAncestorContainer)){
   try{const sel=getSelection();sel.removeAllRanges();sel.addRange(savedRange);}catch{}
  }
  return editor;
 };
 const changed=editor=>{
  if(editor)onChange?.(editor);
  const sel=getSelection();
  if(sel?.rangeCount&&editor?.contains(sel.anchorNode)){
   savedRange=sel.getRangeAt(0).cloneRange();savedEditor=editor;
  }
  requestAnimationFrame(sync);
 };
 const wholeElement=editor=>{
  const selected=getSelection();
  const block=editor.matches('[data-gdd-title],[data-gdd-cover],[data-gdd-cover-label],.gdd-chapter-name,[data-gdd-header],[data-gdd-footer],[data-gdd-page-number]');
  return block&&(!selected||selected.isCollapsed||selected.toString().trim()===editor.textContent.trim());
 };
 const formattingRoot=(editor,property,value)=>{
  editor.style[property]=value;
  changed(editor);
 };
 toolbar.querySelectorAll("button[data-command]").forEach(button=>{
  button.addEventListener("mousedown",event=>event.preventDefault());
  button.addEventListener("click",()=>{
   const editor=restore();if(!editor)return;
   const cmd=button.dataset.command;
   if(["justifyLeft","justifyCenter","justifyRight","justifyFull"].includes(cmd)&&wholeElement(editor)){
    const align={justifyLeft:"left",justifyCenter:"center",justifyRight:"right",justifyFull:"justify"}[cmd];
    formattingRoot(editor,"textAlign",align);
    return;
   }
   if(typeof document.execCommand==="function")document.execCommand(cmd,false,null);
   changed(editor);
  });
 });
 toolbar.querySelectorAll("select[data-rich]").forEach(select=>{
  select.addEventListener("pointerdown",updateRange);
  select.addEventListener("focus",()=>{if(!savedEditor)updateRange();});
  select.addEventListener("change",()=>{
   const editor=restore();if(!editor)return;
   if(select.dataset.rich==="font"){
    if(wholeElement(editor))return formattingRoot(editor,"fontFamily",select.value);
    document.execCommand("fontName",false,select.value);
   }else if(select.dataset.rich==="size"){
    if(wholeElement(editor))return formattingRoot(editor,"fontSize",select.value+"px");
    document.execCommand("fontSize",false,"7");
    for(const font of editor.querySelectorAll('font[size="7"]')){
     font.removeAttribute("size");font.style.fontSize=select.value+"px";
    }
   }
   changed(editor);
  });
 });
 toolbar.querySelectorAll('input[type="color"][data-rich]').forEach(input=>{
  input.addEventListener("pointerdown",updateRange);
  input.addEventListener("input",()=>{
   const editor=restore();if(!editor)return;
   if(input.dataset.rich==="color"&&wholeElement(editor)){
    return formattingRoot(editor,"color",input.value);
   }
   document.execCommand(input.dataset.rich==="highlight"?"hiliteColor":"foreColor",false,input.value);
   changed(editor);
  });
 });
 toolbar.addEventListener("mousedown",updateRange,true);
 sync();
}
