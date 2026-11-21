/* Convert IdeaForge's safely formatted chapter HTML into editable Word runs. */
import {sanitizeRichHTML} from "./gdd-richtext.js?v=2.4.0";
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
function color(value){
 const v=String(value||"").trim();
 if(/^#[a-f0-9]{6}$/i.test(v))return v.slice(1).toUpperCase();
 if(/^#[a-f0-9]{3}$/i.test(v))return [...v.slice(1)].map(c=>c+c).join("").toUpperCase();
 const rgb=v.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
 return rgb?[rgb[1],rgb[2],rgb[3]].map(v=>Math.min(255,+v).toString(16).padStart(2,"0")).join("").toUpperCase():"";
}
function inline(node,flags={}){
 if(node.nodeType===3){
  if(!node.nodeValue)return "";
  // The w:rPr child order is prescribed by OOXML; Word can reject bad order.
  const pr=[];
  if(flags.font)pr.push('<w:rFonts w:ascii="'+esc(flags.font)+'" w:hAnsi="'+esc(flags.font)+'"/>');
  if(flags.bold)pr.push("<w:b/>");
  if(flags.italic)pr.push("<w:i/>");
  if(flags.strike)pr.push("<w:strike/>");
  if(flags.color)pr.push('<w:color w:val="'+flags.color+'"/>');
  if(flags.size)pr.push('<w:sz w:val="'+flags.size+'"/>');
  if(flags.underline)pr.push('<w:u w:val="single"/>');
  if(flags.background)pr.push('<w:shd w:val="clear" w:color="auto" w:fill="'+flags.background+'"/>');
  return '<w:r>'+(pr.length?"<w:rPr>"+pr.join("")+"</w:rPr>":"")+'<w:t xml:space="preserve">'+esc(node.nodeValue)+'</w:t></w:r>';
 }
 if(node.nodeType!==1)return "";
 if(node.tagName.toLowerCase()==="br")return "<w:r><w:br/></w:r>";
 const tag=node.tagName.toLowerCase(),style=node.style||{};
 const f={...flags};
 if(["strong","b"].includes(tag)||/^(bold|bolder|[6-9]00)$/.test(style.fontWeight))f.bold=true;
 if(["em","i"].includes(tag)||style.fontStyle==="italic")f.italic=true;
 if(tag==="u"||String(style.textDecoration).includes("underline"))f.underline=true;
 if(["s","strike"].includes(tag)||String(style.textDecoration).includes("line-through"))f.strike=true;
 if(style.fontFamily)f.font=style.fontFamily.replace(/["']/g,"").split(",")[0].trim();
 const sz=String(style.fontSize||"").match(/^(\d+(?:\.\d+)?)(px|pt)$/);
 if(sz){const pt=(+sz[1])*(sz[2]==="px"?.75:1);f.size=Math.round(pt*2);}
 if(style.color)f.color=color(style.color)||f.color;
 if(style.backgroundColor)f.background=color(style.backgroundColor)||f.background;
 return [...node.childNodes].map(c=>inline(c,f)).join("");
}
function paragraph(node,style="Normal",prefix=""){
 const align=String(node.style?.textAlign||"");
 const v=align==="justify"?"both":align;
 const wjc=["left","right","center","both"].includes(v)?'<w:jc w:val="'+v+'"/>':"";
 const head=prefix?'<w:r><w:t xml:space="preserve">'+esc(prefix)+'</w:t></w:r>':"";
 return '<w:p><w:pPr><w:pStyle w:val="'+style+'"/>'+wjc+'</w:pPr>'+head+[...node.childNodes].map(n=>inline(n)).join("")+'</w:p>';
}
export function richHtmlToWordXML(html,doc=typeof document!=="undefined"?document:null){
 if(!doc)return "";
 const host=doc.createElement("div");
 host.innerHTML=sanitizeRichHTML(html,doc);
 let result="";
 for(const node of host.childNodes){
  if(node.nodeType===3){if(node.nodeValue?.trim()){
   const holder=doc.createElement("p");holder.textContent=node.nodeValue;result+=paragraph(holder);
  }continue}
  if(node.nodeType!==1)continue;
  const tag=node.tagName.toLowerCase();
  if(["ul","ol"].includes(tag)){
   let n=0;
   for(const li of node.children)if(li.tagName.toLowerCase()==="li"){
    result+=paragraph(li,"ListParagraph",tag==="ul"?"• ":(++n)+". ");
   }
  }else result+=paragraph(node,["h2","h3"].includes(tag)?"Heading2":"Normal");
 }
 return result;
}
