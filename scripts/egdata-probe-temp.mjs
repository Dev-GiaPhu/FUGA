// Temporary read-only verification of a third-party public Epic catalog search.
// No authentication, no writes, no bypassing access limits.
const root="https://api.egdata.app";
const u=new URL("/search/v2/search",root);
for(const [key,value] of Object.entries({country:"US",locale:"en-US",offerType:"BASE_GAME",
 onSale:"true",sortBy:"discountPercent",sortDir:"desc",limit:"5",page:"1",facets:"none"}))
 u.searchParams.set(key,value);
try{
 const r=await fetch(u,{signal:AbortSignal.timeout(14000),
   headers:{Accept:"application/json","User-Agent":"FreeGames-FUGA/1.0 (read-only catalog validation)"}});
 const raw=await r.text();
 const data=(()=>{try{return JSON.parse(raw)}catch{return null}})();
 const arr=Array.isArray(data?.offers)?data.offers:Array.isArray(data?.data?.offers)?data.data.offers:
   Array.isArray(data?.data)?data.data:[];
 console.log("EGDATA_PROBE",JSON.stringify({
  status:r.status,type:r.headers.get("content-type"),size:raw.length,
  keys:data&&typeof data==="object"?Object.keys(data).slice(0,14):[],
  total:data?.total??data?.data?.total??null,page:data?.page??null,
  sample:arr.slice(0,2).map(x=>({
   id:x.id,title:String(x.title||"").slice(0,60),
   keys:Object.keys(x).slice(0,32),
   url:x.productSlug||x.urlSlug||x.slug||x.url||null,
   offerType:x.offerType,price:x.price||x.currentPrice||null,
   keyImages:Array.isArray(x.keyImages)?x.keyImages.slice(0,1):undefined
  })),
  error:data?.error||data?.message||null
 }));
 if(arr[0]?.id){
   console.log("EGDATA_SLUG_PROBE",JSON.stringify({
    offers:arr.slice(0,5).map(x=>({title:x.title,productSlug:x.productSlug,
     offerMappings:x.offerMappings,urlSlug:x.urlSlug,url:x.url,
     effectiveDate:x.effectiveDate,viewableDate:x.viewableDate,
     priceUpdatedAt:x.price?.updatedAt,hasDiscount:x.price?.price?.discount>0,
     price:x.price?.price,appliedRules:x.price?.appliedRules?.map(r=>({
       startDate:r.startDate,endDate:r.endDate,promotionStatus:r.promotionStatus
     })).slice(0,2)}))
   }));
   const p=new URL("/offers/"+encodeURIComponent(arr[0].id)+"/price",root);
   p.searchParams.set("country","US");
   const response=await fetch(p,{signal:AbortSignal.timeout(12000),headers:{Accept:"application/json"}});
   const ptext=await response.text();
   let info;try{info=JSON.parse(ptext)}catch{info=null}
   console.log("EGDATA_PRICE_PROBE",JSON.stringify({status:response.status,
     keys:info&&typeof info==="object"?Object.keys(info).slice(0,20):[],
     price:info?JSON.stringify(info).slice(0,1100):null
   }));
 }
}catch(e){console.log("EGDATA_PROBE",JSON.stringify({error:String(e?.message||e).slice(0,200)}))}

try{
 const u=new URL("/search/v2/search","https://api.egdata.app");
 for(const [k,v] of Object.entries({country:"VN",locale:"en-US",offerType:"BASE_GAME",onSale:"true",
  sortBy:"discountPercent",sortDir:"desc",limit:"2",page:"1",facets:"none"}))u.searchParams.set(k,v);
 const r=await fetch(u,{signal:AbortSignal.timeout(11000),headers:{Accept:"application/json"}});
 const body=await r.json().catch(()=>null);
 console.log("EGDATA_VN_PROBE",JSON.stringify({status:r.status,total:body?.total,
  count:body?.offers?.length,prices:body?.offers?.slice(0,2).map(x=>({country:x.price?.country,
    currency:x.price?.price?.currencyCode,discount:x.price?.price?.discountPrice,
    original:x.price?.price?.originalPrice,rule:x.price?.appliedRules?.[0]?.endDate}))}));
}catch(e){console.log("EGDATA_VN_PROBE",JSON.stringify({error:String(e.message).slice(0,120)}))}

try{
  const {scanEpicMarketSales}=await import("../src/sources/epic-market.js");
  const matches=await scanEpicMarketSales();
  const groups=matches.reduce((x,item)=>(x[item.dealType]=(x[item.dealType]||0)+1,x),{});
  console.log("EGDATA_LIVE_PARSER_RESULT",JSON.stringify({
    count:matches.length,groups,
    samples:matches.slice(0,3).map(x=>({title:x.title,url:x.url,
      oldPrice:x.oldPrice,price:x.price,discount:x.discount,endsAt:x.endsAt,confidence:x.confidence}))
  }));
}catch(error){
  console.log("EGDATA_LIVE_PARSER_RESULT",JSON.stringify({error:String(error.message).slice(0,180)}));
}
