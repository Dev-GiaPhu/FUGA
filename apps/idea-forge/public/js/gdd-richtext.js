/* Rich text for IdeaForge GDD: safe, editable HTML beside plain-text AI data.
 * Only document formatting is persisted. Scripts, links and unsafe CSS are stripped.
 */
export const GDD_FONT_FAMILIES=[
 "Be Vietnam Pro","Arial","Times New Roman","Georgia","Verdana",
 "Tahoma","Courier New","Inter"
];
export const GDD_FONT_SIZES=[10,12,14,16,18,20,24,28,32,36,48];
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
 if(/^\d+(?:\.\d+)?(?:px|pt)$/.test(size)&&parseFloat(size)>=8&&parseFloat(size)<=72)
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
 let savedRange=null,savedEditor=null;
 const findEditor=()=>{
  const candidate=typeof editorSource==="function"?editorSource():editorSource;
  return candidate?.isConnected?candidate:null;
 };
 const updateRange=()=>{
  const sel=window.getSelection();
  const editor=findEditor();
  if(sel?.rangeCount&&editor&&editor.contains(sel.anchorNode)){
   savedRange=sel.getRangeAt(0).cloneRange();
   savedEditor=editor;
  }
 };
 document.addEventListener("selectionchange",updateRange);
 const restore=()=>{
  const editor=savedEditor?.isConnected?savedEditor:findEditor();
  if(!editor)return null;
  editor.focus({preventScroll:true});
  if(savedRange&&editor.contains(savedRange.commonAncestorContainer)){
   try{const sel=window.getSelection();sel.removeAllRanges();sel.addRange(savedRange);}
   catch{/* Editor may have been paginated; keep its current insertion point. */}
  }
  return editor;
 };
 const changed=()=>{
  updateRange();
  const editor=restore();
  if(editor)onChange?.(editor);
 };
 toolbar.querySelectorAll("button[data-command]").forEach(button=>{
  button.addEventListener("mousedown",e=>e.preventDefault());
  button.addEventListener("click",()=>{
   const editor=restore();
   if(!editor)return;
   if(typeof document.execCommand==="function")
    document.execCommand(button.dataset.command,false,null);
   changed();
  });
 });
 toolbar.querySelectorAll("select[data-rich]").forEach(select=>{
  select.addEventListener("pointerdown",updateRange);
  select.addEventListener("change",()=>{
   const editor=restore();
   if(!editor)return;
   if(select.dataset.rich==="font")document.execCommand("fontName",false,select.value);
   else if(select.dataset.rich==="size"){
    // Browser fontSize operates on selected text, not the whole page.
    document.execCommand("fontSize",false,"7");
    for(const font of editor.querySelectorAll('font[size="7"]')){
     font.removeAttribute("size");font.style.fontSize=select.value+"px";
    }
   }
   changed();
  });
 });
 toolbar.querySelectorAll('input[type="color"][data-rich]').forEach(input=>{
  input.addEventListener("pointerdown",updateRange);
  input.addEventListener("input",()=>{
   const editor=restore();
   if(!editor)return;
   document.execCommand(input.dataset.rich==="highlight"?"hiliteColor":"foreColor",false,input.value);
   changed();
  });
 });
 toolbar.addEventListener("mousedown",updateRange,true);
}
