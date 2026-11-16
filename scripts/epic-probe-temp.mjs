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
