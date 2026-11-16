/** Temporary public brand-asset fetch for review; removed before merge. */
const targets=[
  "https://upload.wikimedia.org/wikipedia/commons/4/48/Fab_wordmark.svg",
  "https://commons.wikimedia.org/wiki/Special:Redirect/file/Fab_wordmark.svg"
];
for(const target of targets){
 try{
  const r=await fetch(target,{headers:{Accept:"image/svg+xml",
    "User-Agent":"FreeGamesBrandAssetReview/1.0 (https://freegames.fgassets.id.vn; educational source attribution)"},
    signal:AbortSignal.timeout(12000)});
  const content=await r.text();
  console.log("FAB_ASSET_STATUS",JSON.stringify({status:r.status,type:r.headers.get("Content-Type"),length:content.length}));
  if(r.ok&&content.includes("<svg")&&content.length>500&&content.length<10000){
   console.log("FAB_ASSET_B64",Buffer.from(content).toString("base64"));
   break;
  }
 }catch(error){console.log("FAB_ASSET_ERROR",String(error.message).slice(0,120))}
}
