/** Temporary read-only Fab site brand icon locator; no secrets or writes. */
const home="https://www.fab.com/";
try{
 const r=await fetch(home,{signal:AbortSignal.timeout(14000),headers:{Accept:"text/html"}});
 const html=await r.text();
 const links=[...html.matchAll(/<link\b[^>]*>/gi)].map(x=>x[0]).filter(x=>/icon|apple-touch|manifest|mask-icon/i.test(x)).slice(0,18);
 const meta=[...html.matchAll(/<meta\b[^>]*>/gi)].map(x=>x[0]).filter(x=>/og:image|twitter:image/i.test(x)).slice(0,5);
 console.log("FAB_OFFICIAL_HEAD",JSON.stringify({status:r.status,length:html.length,links,meta}));
}catch(error){console.log("FAB_OFFICIAL_HEAD_ERROR",String(error.message||error).slice(0,130))}
const targets=[
 "https://www.fab.com/favicon.ico","https://www.fab.com/favicon.svg",
 "https://www.fab.com/favicon-32x32.png","https://www.fab.com/favicon.png",
 "https://www.fab.com/icon.svg","https://www.fab.com/icon.png",
 "https://static-assets-prod.fab.com/favicon.svg"
];
for(const url of targets){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(9500)});
  const array=new Uint8Array(await response.arrayBuffer());
  const type=response.headers.get("content-type")||"";
  const svg=type.includes("svg")||String.fromCharCode(...array.slice(0,200)).includes("<svg");
  const png=array[0]===137&&array[1]===80&&array[2]===78&&array[3]===71;
  const ico=array[0]===0&&array[1]===0&&array[2]===1;
  console.log("FAB_OFFICIAL_ICON",JSON.stringify({url,status:response.status,type,size:array.length,svg,png,ico}));
  if(response.ok&&(svg||png)&&array.length>100&&array.length<45000)
    console.log("FAB_OFFICIAL_ICON_B64",JSON.stringify({url,base64:Buffer.from(array).toString("base64")}));
 }catch(error){console.log("FAB_OFFICIAL_ICON_ERROR",JSON.stringify({url,error:String(error.message||error).slice(0,120)}))}
}

const officialSvgBase="https://static.fab.com/static/builds/web/dist/frontend/assets/images/common/favicon/";
for(const [name,file] of Object.entries({
 light:"6da454a8eef5c53927249f8ad16eb5d7-v1.svg",
 dark:"0474bf3a774e077cf48b0c755890d7ed-v1.svg",
 mask:"6761450d93dd8e2dff2a370712cdc43d-v1.svg"
})){
 const url=officialSvgBase+file;
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(12000),headers:{Accept:"image/svg+xml"}});
  const svg=await response.text();
  console.log("FAB_OFFICIAL_CDN",JSON.stringify({name,status:response.status,type:response.headers.get("content-type"),length:svg.length,
    prefix:svg.slice(0,320),svg:svg.includes("<svg"),paths:(svg.match(/<path/g)||[]).length}));
  if(response.ok&&svg.includes("<svg")&&svg.length<12000)
    console.log("FAB_OFFICIAL_CDN_B64",JSON.stringify({name,base64:Buffer.from(svg).toString("base64")}));
 }catch(error){console.log("FAB_OFFICIAL_CDN_ERROR",JSON.stringify({name,error:String(error.message).slice(0,120)}))}
}
