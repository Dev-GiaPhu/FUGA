import {unityListingEntries,unityProductLinks,unitySalePrices} from "../src/sources/unity.js";
import {textOnly} from "../src/utils.js";
function inspect(name,html){
  const escaped=html.replace(/\\u002f/gi,"/").replace(/\\\//g,"/");
  const pkg=[...escaped.matchAll(/\/packages\/[a-zA-Z0-9_/%.-]+/g)];
  const slugs=[...escaped.matchAll(/\/(?:en-US\/)?p\/[a-zA-Z0-9-]+/g)];
  const amount=(html.match(/\$\s*\d+(?:\.\d{2})?/g)||[]).length;
  console.log("MARKUP",JSON.stringify({name,bytes:html.length,packageURLs:pkg.length,epicURLs:slugs.length,dollarPrices:amount,
    nextdata:html.includes("__NEXT_DATA__"),redux:html.includes("window.__"),
    sampleUrl:pkg[0]?.[0]||slugs[0]?.[0]||"",
    sampleContext:pkg[0]?textOnly(escaped.slice(Math.max(0,pkg[0].index-400),pkg[0].index+1500)).slice(0,600):
      slugs[0]?textOnly(escaped.slice(Math.max(0,slugs[0].index-200),slugs[0].index+1200)).slice(0,600):""
  }));
  if(name.startsWith("Unity")){
    for(const needle of ["COZY: Stylized Weather 4","Global Snow","$40.00","$80.00"]){
      const position=html.indexOf(needle);
      if(position>=0) console.log("UNITY_WINDOW",JSON.stringify({
        name,needle,position,
        around:html.slice(Math.max(0,position-1100),position+1300).replace(/\s+/g," ").slice(0,2200)
      }));
    }
    const entries=unityListingEntries(html);
    console.log("UNITY_ENTRIES",JSON.stringify({count:entries.length,withPrice:entries.filter(x=>x.price).length,sample:entries.slice(0,3)}));
    const links=unityProductLinks(html);
    console.log("UNITY_LINKS",links.length,links.slice(0,3));
    console.log("UNITY_PRICE_TEST",JSON.stringify(unitySalePrices(html)));
  }
}
for(const [name,url] of [
 ["Unity new-release","https://assetstore.unity.com/listing?f-ec_sale_filters=new_release_discount"],
 ["Unity on-sale","https://assetstore.unity.com/listing?f-ec_sale_filters=on_sale"],
 ["Epic sales-and-specials","https://store.epicgames.com/sales-and-specials"],
 ["Epic savings","https://store.epicgames.com/sales-and-specials/epic-savings"]
]){
 try{
  const response=await fetch(url,{signal:AbortSignal.timeout(13000),headers:{Accept:"text/html"}});
  const html=(await response.text()).slice(0,4500000);
  console.log("HTTP",name,response.status,response.headers.get("content-type"),response.url);
  if(response.ok)inspect(name,html);
 }catch(error){console.log("INSPECT_ERROR",name,String(error.message||error))}
}

for(const domain of ["https://free-games-messenger.robloxphu113.workers.dev","https://freegames.fgassets.id.vn","https://fgassets.id.vn"]){
 for(const path of ["/api/catalog-status","/api/catalog-page?category=SALE&page=1","/api/catalog-page?category=SALE100&page=1"]){
  try{
    const resp=await fetch(domain+path,{signal:AbortSignal.timeout(10000),headers:{Accept:"application/json"}});
    const json=await resp.json();
    console.log("DEPLOYED",JSON.stringify({domain,path,status:resp.status,ready:json.readyStores,
      total:json.total,sourceCounts:json.sourceCounts,
      sources:json.sources?.map(s=>({source:s.source,count:s.count,state:s.state,deals:s.deals,feedCounts:s.feedCounts})),
      sample:json.offers?.slice(0,3).map(o=>({source:o.source,deal:o.dealType,price:o.price,oldPrice:o.oldPrice,discount:o.discount}))}));
  }catch(error){console.log("DEPLOYED_ERROR",domain,path,String(error.message||error))}
 }
}
