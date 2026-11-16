/** Temporary read-only validation of Epic's public storefront, never write catalog. */
const roots=[
  "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US",
  "https://store-site-backend-static-ipv4.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US",
  "https://store.epicgames.com/en-US/free-games",
  "https://store.epicgames.com/en-US/browse?sortBy=releaseDate&sortDir=DESC&priceTier=tierFree"
];
for(const url of roots){
 try{
   const response=await fetch(url,{signal:AbortSignal.timeout(12000),
     headers:{Accept:"application/json,text/html;q=0.9"}});
   const text=await response.text();
   const info={host:new URL(url).hostname,path:new URL(url).pathname,status:response.status,
     type:response.headers.get("content-type"),size:text.length};
   if(text.trim().startsWith("{")){
    try{
      const payload=JSON.parse(text);
      const elements=payload?.data?.Catalog?.searchStore?.elements||[];
      const promotionOffers=elements.flatMap(item=>(item.promotions?.promotionalOffers||[])
        .flatMap(section=>section.promotionalOffers||[]));
      Object.assign(info,{rows:elements.length,withSlug:elements.filter(x=>x.productSlug||
        x.offerMappings?.length||x.catalogNs?.mappings?.length).length,
       withZeroPrice:elements.filter(x=>x.price?.totalPrice?.discountPrice===0).length,
       activePromos:promotionOffers.filter(x=>x.startDate&&x.endDate&&
         Date.parse(x.startDate)<=Date.now()&&Date.parse(x.endDate)>Date.now()).length,
       freePromos:promotionOffers.filter(x=>Number(x.discountSetting?.discountPercentage)===0).length,
       fields:elements[0]?Object.keys(elements[0]).slice(0,35):[],
       priceFields:elements[0]?.price?.totalPrice?Object.keys(elements[0].price.totalPrice):[],
       promoFields:elements[0]?.promotions?Object.keys(elements[0].promotions):[],
       activeSummaries:elements.map(item=>{
         const promos=(item.promotions?.promotionalOffers||[]).flatMap(x=>x.promotionalOffers||[])
           .filter(x=>Date.parse(x.startDate)<=Date.now()&&Date.parse(x.endDate)>Date.now());
         if(!promos.length && item.price?.totalPrice?.discountPrice!==0)return null;
         const p=item.price?.totalPrice||{};
         return {id:String(item.id||"").slice(0,12),slug:!!(item.productSlug||item.urlSlug||item.offerMappings?.length),
           original:p.originalPrice,final:p.discountPrice,offerType:item.offerType,
           promotions:promos.map(x=>({percentage:x.discountSetting?.discountPercentage,
            endDate:x.endDate})),categoryTags:item.categories?.map(x=>x.path).slice(0,4)};
       }).filter(Boolean).slice(0,8),
       errors:payload.errors?.map(x=>x.message?.slice(0,100))});
    }catch(error){info.parseError=String(error.message).slice(0,100)}
   } else if(text.includes("<html")){
     info.itemLinks=[...text.matchAll(/href=[\"']([^\"']*\/p\/[^\"']+)[\"']/gi)].length;
     info.hasNextData=text.includes("__NEXT_DATA__");
     info.hasJsonLd=text.includes("application/ld+json");
     info.containsFree=text.includes("Free Games");
   }
   console.log("EPIC_PUBLIC_PROBE",JSON.stringify(info));
 }catch(error){console.log("EPIC_PUBLIC_PROBE",JSON.stringify({host:new URL(url).hostname,path:new URL(url).pathname,error:String(error?.message||error).slice(0,130)}))}
}

console.log("EPIC_SCANNER_PROBE_START");
try{
 const {scanEpicFree,scanEpicSales}=await import("../src/sources/epic.js");
 for(const [type,scan] of [["free",scanEpicFree],["sale",scanEpicSales]]){
  try{
   const data=await scan();
   console.log("EPIC_SCANNER_RESULT",JSON.stringify({type,offers:data.length,
    classes:data.reduce((m,x)=>(m[x.dealType]=(m[x.dealType]||0)+1,m),{}),
    linksValid:data.filter(x=>x.url?.startsWith("https://store.epicgames.com/en-US/p/")).length}));
  }catch(error){console.log("EPIC_SCANNER_RESULT",JSON.stringify({type,error:String(error.message).slice(0,120)}))}
 }
}catch(error){console.log("EPIC_SCANNER_IMPORT",String(error.message))}

/* Compare the public Worker result without any admin token. */
for(const url of [
 "https://freegames.fgassets.id.vn/api/catalog-status",
 "https://freegames.fgassets.id.vn/api/catalog-page?source=EPIC&category=ALL",
 "https://store-content.ak.epicgames.com/api/en-US/content/store",
 "https://store-content.ak.epicgames.com/api/en-US/content/free-games"
]){
 try{
  const r=await fetch(url,{signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
  const text=await r.text();
  let summary={host:new URL(url).hostname,path:new URL(url).pathname,status:r.status,
   size:text.length,contentType:r.headers.get("content-type")};
  if(text.startsWith("{")){
   const data=JSON.parse(text);
   if(data.sources)summary.epic=data.sources.find(x=>x.source==="EPIC");
   if(Array.isArray(data.offers))summary.epicCatalog={total:data.total,offers:data.offers.length,
     sourceCounts:data.sourceCounts};
   if(url.includes("store-content"))summary.rootKeys=Object.keys(data).slice(0,15);
  }
  console.log("EPIC_RUNTIME_PROBE",JSON.stringify(summary));
 }catch(error){console.log("EPIC_RUNTIME_PROBE",JSON.stringify({host:new URL(url).hostname,
    path:new URL(url).pathname,error:String(error.message).slice(0,120)}))}
}
