/* Minimal dependency-free, valid Office Open XML .docx exporter. */
const encoder=new TextEncoder();
const xml=(s)=>String(s??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
function paragraph(s,style){const prop=style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':"";return '<w:p>'+prop+'<w:r><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r></w:p>';}
function makeDocument(project){
 let body=paragraph(project.gdd?.title||project.title||"Game Design Document","Title");
 body+=paragraph("IDEAFORGE — GAME DESIGN DOCUMENT","Subtitle");
 for(const section of project.gdd?.sections||[]){
  body+=paragraph(section.title||"Untitled","Heading1");
  for(const line of String(section.content||"").split(/\r?\n/)){
   const trim=line.trim();
   if(trim.startsWith("## "))body+=paragraph(trim.slice(3),"Heading2");
   else body+=paragraph(trim);
  }
 }
 return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1200" w:bottom="1440" w:left="1200"/></w:sectPr></w:body></w:document>';
}
const contentTypes='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>';
const rels='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
const styles='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:pPr><w:spacing w:after="320"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:rPr><w:color w:val="E45727"/><w:sz w:val="20"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:pPr><w:spacing w:before="400" w:after="160"/></w:pPr><w:rPr><w:b/><w:color w:val="292929"/><w:sz w:val="30"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style></w:styles>';
function crc(bytes){let v=0xffffffff;for(const b of bytes){v^=b;for(let j=0;j<8;j++)v=(v>>>1)^(0xedb88320&-(v&1));}return (v^0xffffffff)>>>0;}
function pack(files){
 const chunks=[],central=[];let offset=0;
 for(const [name,content] of files){
  const path=encoder.encode(name),data=encoder.encode(content),checksum=crc(data);
  const local=new Uint8Array(30+path.length),v=new DataView(local.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(8,0,true);
  v.setUint32(14,checksum,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);
  v.setUint16(26,path.length,true);local.set(path,30);
  chunks.push(local,data);
  const c=new Uint8Array(46+path.length),cv=new DataView(c.buffer);
  cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);
  cv.setUint32(16,checksum,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);
  cv.setUint16(28,path.length,true);cv.setUint32(42,offset,true);c.set(path,46);central.push(c);
  offset+=local.length+data.length;
 }
 const centralSize=central.reduce((a,b)=>a+b.length,0);
 const end=new Uint8Array(22),v=new DataView(end.buffer);
 v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);
 v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...chunks,...central,end],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
}
export function createDocx(project){return pack([["[Content_Types].xml",contentTypes],["_rels/.rels",rels],["word/document.xml",makeDocument(project)],["word/styles.xml",styles]]);}
