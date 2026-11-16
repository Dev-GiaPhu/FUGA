import {unityListingEntries,unityProductLinks,unitySalePrices} from "../src/sources/unity.js";
import {textOnly} from "../src/utils.js";

function inspect(name,html){
  const escaped=html.replace(/\\u002f/gi,"/").replace(/\\\//g,"/");
  const pkg=[...escaped.matchAll(/\\/packages\\/[^"\\s<>\\]+/g)];
  const slugs=[...escaped.matchAll(/\\/(?:en-US\\/)?p\\/[a-zA-Z0-9-]+/g)];
  const amount=(html.match(/\\$\\s*\\d+(?:\\.\\d{2})?/g)||[]).length;
  console.log("MARKUP",JSON.stringify({name,bytes:html.length,packageURLs:pkg.length,epicURLs:slugs.length,dollarPrices:amount,
    nextdata:html.includes("__NEXT_DATA__"),redux:html.includes("window.__"),
    sampleUrl:pkg[0]?.[0]||slugs[0]?.[0]||"",
    sampleContext:pkg[0]?textOnly(escaped.slice(Math.max(0,pkg[0].index-400),pkg[0].index+1500)).slice(0,600):
      slugs[0]?textOnly(escaped.slice(Math.max(0,slugs[0].index-200),slugs[0].index+1200)).slice(0,600):""
  }));
  if(name.startsWith("Unity")){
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
