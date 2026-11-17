/** Read-only Fab public product-search response shape probe. Do not log user data or cookies. */
const cases=[["free","is_free=1&count=6"],["discount","is_discounted=1&count=6"]];
for(const [name,query] of cases){
 const url="https://www.fab.com/i/listings/search?"+query+"&currency=USD";
 try{
   const response=await fetch(url,{signal:AbortSignal.timeout(14000),
     headers:{Accept:"application/json"}});
   const text=await response.text();
   const data=JSON.parse(text);
   const first=Array.isArray(data?.results)?data.results[0]:null;
   const minimal={
     name,status:response.status,keys:Object.keys(data).slice(0,12),
     count:data.count,cursors:data.cursors,
     itemCount:data.results?.length,
     itemKeys:first?Object.keys(first).slice(0,35):[],
     uid:first?.uid,
     isFree:first?.isFree, isDiscounted:first?.isDiscounted,
     isMature:first?.isMature,startingPrice:first?.startingPrice,
     titleLength:String(first?.title||"").length,
     thumbnailType:typeof first?.thumbnail,
     imagesType:typeof first?.images
   };
   console.log("FAB_SEARCH_DIAG",JSON.stringify(minimal).slice(0,2300));
 }catch(err){console.log("FAB_SEARCH_DIAG",JSON.stringify({name,error:String(err.message).slice(0,180)}))}
}

try{
 const {scanFabPublicListings}=await import("../src/sources/fab-api.js");
 for(const mode of ["FREE","SALE"]){
   const result=await scanFabPublicListings(mode,{pages:8});
   console.log("FAB_CURSOR_COVERAGE",JSON.stringify({
     mode,validListings:result.listings.length,
     hasNextCursor:Boolean(result.nextCursor),exhausted:result.exhausted
   }));
 }
}catch(error){
 console.log("FAB_CURSOR_COVERAGE_ERROR",String(error?.message||error).slice(0,160));
}
