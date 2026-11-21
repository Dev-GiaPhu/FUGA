import {richHtmlToWordXML} from "./docx-rich.js?v=2.4.2";
/* IdeaForge DOCX (Office Open XML): A4 cover, running header/footer, logo,
 * page number field, and full chapter text. Independent of external libraries.
 */
const encoder=new TextEncoder();
const esc=s=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const DEFAULT_LOGO="iVBORw0KGgoAAAANSUhEUgAAAIwAAABkCAYAAABU19jRAAACnElEQVR42u3cO24TURSAYXuUMhULsdIgFIkFwBrYQeosg9o7YA2wgEgRokFeCBW9qZB4zDh3knvua76/i7ESZ/hy7jw83p/P552U2mQTCBgBI2AEjICRgBEwAkbACBgBIwEjYASMgBEwAkYCRsAIGAEjYCRgBIyAETDqs6uWXsyPu9du9F7o1fHbvoXXsa99Mz4kfeGpAgaSfvFMsPRd6e1ZbMKAMsa0KQImFcubLz/9ry/09d11E2jCwTyFBZL8eCLRhIK5hAWUWDhRaCZY+u3SdozaZwyZMJFYvj9+Tnreze17kyZg0kyt/EWoj+2aHczSdIGlDprcS9MECzRNLUmwjLU8eXuD6oCZG3umSztTJteydGXz5ut0d/jr68PxNNzvCEwAlH8fHwlOliVpy8vREpa1z+llWWpmwqSewc39/bZ0RniYo6TcWEr97DWTo8aUcVgtYASMgNFcaw6XRzm0BkbAtDZlRjpx50xvRjQuDWy0h08f/3vs7Yf7TU0SYF6A5ffjKWhy1PKkamIfpubp+T9/9hKW1H/PAWXujPDS4zXKctdAyYuPUdeI1mCImDSpINZMm7m7CV56F4GjJJUHM6c29V5gxVzEjJguJswzlplSO75DT5itoNk6lqxgRlmWllD0hCVqOdrtnIdpAsfheAo5SupySbLzW3+6NAtmaexBk2dyPPWcpe2c8xMcin7cR46TeVt4c/dzLg2UwFIcTC40Sp/gXXw+zKUXaXnqF0voTi8042EJW5JSlydLVMyRULefopmKBp58h8vdf07vWjSK2Q3oDgw4fUMJ3+lt4ZeDZYAJY+L0/UdXHQw8fU3mpsCo/byBSsAIGAEjYASMBIyAETACRsAIGAkYASNgBIyAETASMAJGdfsFrrNKtJF/KXQAAAAASUVORK5CYII=";
const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const textRun=(s,format="")=>'<w:r>'+(format?'<w:rPr>'+format+'</w:rPr>':"")+'<w:t xml:space="preserve">'+esc(s)+'</w:t></w:r>';
function runProperties(style){
 if(!style||typeof style!=="object")return "";
 let result="";
 // OOXML w:rPr is sequence-sensitive. rFonts MUST precede color and sz.
 if(typeof style.fontFamily==="string"&&/^[\w -]{2,42}$/.test(style.fontFamily))
  result+='<w:rFonts w:ascii="'+esc(style.fontFamily)+'" w:hAnsi="'+esc(style.fontFamily)+'"/>';
 if(/^#[a-f0-9]{6}$/i.test(style.color||""))
  result+='<w:color w:val="'+style.color.slice(1).toUpperCase()+'"/>';
 if(Number(style.fontSize)>=8&&Number(style.fontSize)<=144)
  result+='<w:sz w:val="'+Math.round(Number(style.fontSize)*1.5)+'"/>';
 return result;
}
function styledParagraph(text,paragraphStyle,format={}){
 const aligned=["left","center","right","justify"].includes(format.textAlign)?
  '<w:jc w:val="'+(format.textAlign==="justify"?"both":format.textAlign)+'"/>':"";
 return '<w:p><w:pPr><w:pStyle w:val="'+esc(paragraphStyle)+'"/>'+aligned+'</w:pPr>'+
  textRun(text,runProperties(format))+'</w:p>';
}
function paragraph(s,style="Normal"){
 return '<w:p><w:pPr><w:pStyle w:val="'+esc(style)+'"/></w:pPr>'+textRun(s)+'</w:p>';
}
function imageParagraph(logoBytes,widthMM=56){
 // PNG IHDR supplies the actual dimensions. Fit inside the cover slot without stretching.
 const size=pngSize(logoBytes);
 const maxW=Math.round(Math.max(25,Math.min(85,Number(widthMM)||56))*36000),maxH=1980000;
 const scale=Math.min(maxW/size.width,maxH/size.height);
 const cx=Math.max(1,Math.round(size.width*scale));
 const cy=Math.max(1,Math.round(size.height*scale));
 return '<w:p><w:pPr><w:pStyle w:val="CoverImage"/></w:pPr><w:r><w:drawing>'+
  '<wp:inline xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">'+
  '<wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Game controller logo"/>'+
  '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'+
  '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
  '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
  '<pic:nvPicPr><pic:cNvPr id="0" name="cover.png"/><pic:cNvPicPr/></pic:nvPicPr>'+
  '<pic:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
  '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm>'+
  '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>'+
  '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}
function docSections(project){
 const g=project.gdd||{},content=Array.isArray(g.sections)?g.sections:[];
 let result="";
 content.forEach((s,i)=>{
  result+=paragraph(String(i+1).padStart(2,"0")+" / "+String(s.title||"Chương"),"Heading1");
  if(s.html&&typeof document!=="undefined"){
   result+=richHtmlToWordXML(s.html,document);
   return;
  }
  for(const line of String(s.content||"").replace(/\r/g,"").split("\n")){
   const t=line.trim();
   if(!t)continue;
   if(/^#{1,3}\s/.test(t))result+=paragraph(t.replace(/^#{1,3}\s+/,""),"Heading2");
   else if(/^[-*]\s/.test(t))result+=paragraph("• "+t.replace(/^[-*]\s+/,""),"ListParagraph");
   else if(/^\d+[.)]\s/.test(t))result+=paragraph(t,"ListParagraph");
   else result+=paragraph(t);
  }
  if(!String(s.content||"").trim())result+=paragraph("Chương chưa có nội dung.","Placeholder");
 });
 return result;
}
function coverMetaTable(cover){
 const rows=[["author","Người thực hiện",cover.author],["team","Nhóm / Studio",cover.team],
  ["members","Thành viên dự án",cover.members],["version","Phiên bản",cover.version||"1.0"],
  ["date","Ngày",cover.date],["contact","Liên hệ",cover.contact]];
 let table='<w:tbl><w:tblPr><w:tblW w:w="9200" w:type="dxa"/>'+
  '<w:tblInd w:w="0" w:type="dxa"/>'+
  '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/>'+
  '<w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders><w:tblLayout w:type="fixed"/>'+
  '<w:tblCellMar><w:top w:w="85" w:type="dxa"/><w:bottom w:w="85" w:type="dxa"/>'+
  '<w:left w:w="0" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>'+
  '<w:tblGrid><w:gridCol w:w="2500"/><w:gridCol w:w="6700"/></w:tblGrid>';
 for(const [key,fallback,value] of rows){
  if(!String(value||"").trim())continue;
  const caption=String(cover.labels?.[key]||fallback).slice(0,65);
  const txt=String(value).replace(/\r/g,"").slice(0,key==="members"?550:160).split("\n")
   .map(v=>esc(v)).join("</w:t><w:br/><w:t xml:space=\"preserve\">");
  table+='<w:tr><w:tc><w:tcPr><w:tcW w:w="2500" w:type="dxa"/></w:tcPr><w:p><w:pPr>'+
   '<w:pStyle w:val="CoverMeta"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="77716E"/></w:rPr>'+
   '<w:t>'+esc(caption)+'</w:t></w:r></w:p></w:tc>'+
   '<w:tc><w:tcPr><w:tcW w:w="6700" w:type="dxa"/></w:tcPr><w:p>'+
   '<w:pPr><w:pStyle w:val="CoverMeta"/></w:pPr>'+
   '<w:r>'+(runProperties(cover.styles?.[key])?'<w:rPr>'+runProperties(cover.styles?.[key])+'</w:rPr>':"")+
   '<w:t xml:space="preserve">'+txt+'</w:t></w:r></w:p></w:tc></w:tr>';
 }
 return table+'</w:tbl>';
}
function coverParagraphs(project,logoBytes){
 const g=project.gdd||{},c=g.cover&&typeof g.cover==="object"?g.cover:{};
 return styledParagraph(c.credit||"Trình soạn GDD bởi IdeaForge","CoverCredit",c.styles?.credit)+
  imageParagraph(logoBytes,c.logoWidth)+
  styledParagraph(c.documentLabel||"GAME DESIGN DOCUMENT","CoverType",c.styles?.documentLabel)+
  styledParagraph(g.title||project.title||"Untitled Game","Title",c.styles?.title)+
  coverMetaTable(c);
}
export function documentXML(project){
 const body=coverParagraphs(project,logo(project))+docSections(project);
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:document '+NS+' xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+
  body+'<w:sectPr>'+
  '<w:headerReference w:type="default" r:id="rId1"/>'+
  '<w:footerReference w:type="default" r:id="rId2"/>'+
  '<w:pgSz w:w="11906" w:h="16838"/>'+
  '<w:pgMar w:top="1701" w:right="1134" w:bottom="1417" w:left="1134" w:header="708" w:footer="708"/>'+ 
  '<w:pgNumType w:start="0"/><w:titlePg/>'+
  '</w:sectPr></w:body></w:document>';
}
export function headerXML(project){
 const title=String(project.gdd?.pageDecor?.header||"GAME DESIGN DOCUMENT - "+String(project.gdd?.title||project.title||"Untitled Game"));
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
 '<w:hdr '+NS+'><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:color="D8D1CA"/></w:pBdr></w:pPr>'+
 textRun(title,'<w:b/><w:color w:val="393338"/><w:sz w:val="16"/>')+
 '</w:p></w:hdr>';
}
export function footerXML(project={}){
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
  '<w:ftr '+NS+'><w:p><w:pPr><w:jc w:val="left"/>'+
  '<w:tabs><w:tab w:val="right" w:pos="9500"/></w:tabs>'+
  '<w:pBdr><w:top w:val="single" w:sz="4" w:color="D8D1CA"/></w:pBdr>'+
  '</w:pPr>'+
  textRun(String(project.gdd?.pageDecor?.footer||"IdeaForge - ideaforge.fgassets.id.vn"),'<w:color w:val="6B6460"/><w:sz w:val="16"/>')+
  '<w:r><w:tab/></w:r>'+
  '<w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:b/><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>';
}
const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles '+NS+'>'+
 '<w:style w:type="paragraph" w:styleId="Normal" w:default="1"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="140" w:line="360" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Be Vietnam Pro" w:hAnsi="Be Vietnam Pro" w:eastAsia="Arial"/><w:sz w:val="20"/><w:color w:val="252527"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverCredit"><w:name w:val="Cover Credit"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="150" w:after="200"/></w:pPr><w:rPr><w:color w:val="6F6865"/><w:sz w:val="19"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverLabel"><w:name w:val="Cover Label"/><w:rPr><w:b/><w:color w:val="8D7771"/><w:sz w:val="18"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverImage"><w:name w:val="Cover Image"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="1450" w:after="550"/></w:pPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverType"><w:name w:val="Cover Type"/><w:pPr><w:jc w:val="center"/><w:spacing w:before="400" w:after="270"/></w:pPr><w:rPr><w:b/><w:color w:val="272326"/><w:sz w:val="60"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:jc w:val="center"/><w:spacing w:after="1150"/></w:pPr><w:rPr><w:b/><w:color w:val="E45727"/><w:sz w:val="82"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverMeta"><w:name w:val="Cover Meta"/><w:pPr><w:spacing w:after="160"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="CoverStamp"><w:name w:val="Cover Stamp"/><w:pPr><w:spacing w:before="800"/></w:pPr><w:rPr><w:color w:val="9A8B85"/><w:sz w:val="16"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:keepWithNext/><w:pageBreakBefore/><w:spacing w:after="380"/></w:pPr><w:rPr><w:b/><w:color w:val="242227"/><w:sz w:val="42"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:pPr><w:keepWithNext/><w:spacing w:before="260" w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="B85228"/><w:sz w:val="26"/></w:rPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:pPr><w:ind w:left="420"/><w:spacing w:after="140"/></w:pPr></w:style>'+
 '<w:style w:type="paragraph" w:styleId="Placeholder"><w:name w:val="Placeholder"/><w:rPr><w:i/><w:color w:val="99938E"/></w:rPr></w:style>'+
 '</w:styles>';
const types='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
 '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
 '<Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+
 '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'+
 '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+
 '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'+
 '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'+
 '</Types>';
const rootRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const docRels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'+
 '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'+
 '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/cover.png"/>'+
 '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
 '</Relationships>';
function bytesFromBase64(base64){
 const raw=atob(base64),data=new Uint8Array(raw.length);
 for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
 return data;
}
function pngSize(bytes){
 if(bytes?.length>=24&&bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const width=v.getUint32(16),height=v.getUint32(20);
  if(width>0&&height>0&&width<20000&&height<20000)return {width,height};
 }
 return {width:140,height:100};
}
function logo(project){
 const uri=String(project.gdd?.cover?.logoData||"");
 if(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(uri)&&uri.length<520000){
  try{return bytesFromBase64(uri.split(",")[1])}catch{}
 }
 return bytesFromBase64(DEFAULT_LOGO);
}
function crc(bytes){
 let value=0xffffffff;
 for(const x of bytes){value^=x;for(let j=0;j<8;j++)value=(value>>>1)^(0xedb88320&-(value&1));}
 return(value^0xffffffff)>>>0;
}
function pack(files){
 const chunks=[],central=[];
 let offset=0;
 for(const [name,content] of files){
  const path=encoder.encode(name),data=content instanceof Uint8Array?content:encoder.encode(content);
  const checksum=crc(data);
  const local=new Uint8Array(30+path.length),v=new DataView(local.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);
  v.setUint32(14,checksum,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);
  v.setUint16(26,path.length,true);local.set(path,30);
  chunks.push(local,data);
  const item=new Uint8Array(46+path.length),c=new DataView(item.buffer);
  c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x800,true);
  c.setUint32(16,checksum,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);
  c.setUint16(28,path.length,true);c.setUint32(42,offset,true);item.set(path,46);central.push(item);
  offset+=local.length+data.length;
 }
 const size=central.reduce((sum,x)=>sum+x.length,0);
 const end=new Uint8Array(22),e=new DataView(end.buffer);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);
 e.setUint32(12,size,true);e.setUint32(16,offset,true);
 return new Blob([...chunks,...central,end],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
export function createDocx(project){
 return pack([
  ["[Content_Types].xml",types],["_rels/.rels",rootRels],
  ["word/document.xml",documentXML(project)],
  ["word/_rels/document.xml.rels",docRels],
  ["word/styles.xml",styles],["word/header1.xml",headerXML(project)],
  ["word/footer1.xml",footerXML(project)],["word/media/cover.png",logo(project)]
 ]);
}
