// Read-only production-source probes. No KV, Facebook, or Cloudflare mutations.
import { scanSteam, scanSteamFeaturedDeals } from "../src/sources/steam.js";
import { scanEpicSales } from "../src/sources/epic.js";
import { scanEpicMarketSales } from "../src/sources/epic-market.js";
import { scanGogSales } from "../src/sources/gog.js";
import { scanItchCatalog, scanItchAssets } from "../src/sources/itch.js";
import { scanUnitySales } from "../src/sources/unity.js";
import { scanFabAssets } from "../src/sources/fab.js";

const probes = {
  STEAM: [["sale",()=>scanSteam("SALE")],["featured",scanSteamFeaturedDeals]],
  EPIC: [["sale-official-promotion",scanEpicSales],["sale-market-VN",scanEpicMarketSales]],
  GOG: [["sale",scanGogSales]],
  ITCH: [["game-sale",()=>scanItchCatalog("SALE")],["asset-sale",()=>scanItchAssets("SALE")]],
  UNITY: [["asset-sale",scanUnitySales]],
  FAB: [["asset-sale",()=>scanFabAssets("SALE")]]
};
const selected=(process.argv[2]||"").toUpperCase();
if(!probes[selected])throw new Error("Unknown source");
console.log("SOURCE",selected);
for(const [name,load] of probes[selected]) {
  const started=Date.now();
  try {
    const offers=await load();
    const types={};
    for(const offer of offers)types[offer.dealType]=(types[offer.dealType]||0)+1;
    const sample=offers.slice(0,3).map(x=>({title:x.title,dealType:x.dealType,discount:x.discount,oldPrice:x.oldPrice,price:x.price,source:x.source}));
    console.log("RESULT",JSON.stringify({feed:name,valid:offers.length,types,sample,ms:Date.now()-started}));
  } catch(error) {
    console.log("ERROR",JSON.stringify({feed:name,message:String(error?.message||error),ms:Date.now()-started}));
  }
}
