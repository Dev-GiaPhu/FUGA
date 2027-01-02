import assert from "node:assert/strict";
import {priceNumber,validDiscountPair} from "../src/utils/pricing.js";

const base=(process.env.FGUA_SITE||"https://freegames.fgassets.id.vn").replace(/\/$/,"");

async function get(path){
 // Catalog KV reads can sporadically encounter a 503 while Cloudflare
 // propagates a Worker release. Retry transient server errors, but still
 // fail the smoke test if an endpoint stays unavailable.
 let response;
 for(let attempt=0;attempt<4;attempt++){
  response=await fetch(base+path,{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
  if(response.status===200)return response;
  if(![429,502,503,504].includes(response.status)||attempt===3)break;
  console.log("TRANSIENT_HTTP_RETRY",path,response.status,attempt+1);
  await new Promise(resolve=>setTimeout(resolve,1200*(attempt+1)));
 }
 assert.equal(response.status,200,path+" returned HTTP "+response.status);
 return response;
}
async function catalog(query){
 const response=await get("/api/catalog-page?"+query);
 const data=await response.json();
 assert.equal(data.ok,true,"Catalog API reported an error");
 assert.ok(Array.isArray(data.offers),"Catalog offers must be an array");
 assert.ok(data.offers.every(offer=>offer.source&&offer.url&&offer.title),"Invalid product fields");
 return data;
}
for(const path of ["/app.css","/css/base.css","/app.js","/js/state.js"]){
 const response=await get(path);
 const body=await response.text();
 assert.ok(body.length>(path==="/app.js"?35:100),"Static asset unexpectedly empty: "+path);
 assert.ok(!body.toLowerCase().includes("<!doctype html"),"HTML returned instead of "+path);
 console.log("ASSET_OK",path,body.length);
}
for(const brand of ["steam","epic","gog","itch","unity","fab-official"]){
 const path="/brands/"+brand+".svg";
 const response=await get(path);
 const mime=response.headers.get("content-type")||"";
 assert.match(mime,/image\/svg\+xml/i,"Brand logo is not served as SVG: "+path);
 const source=await response.text();
 assert.ok(source.includes("<svg")&&source.includes("<path"),
   "Real brand artwork missing or invalid: "+path);
 assert.ok(!source.toLowerCase().includes("<!doctype html"),"HTML instead of SVG: "+path);
}
const fabResult=await get("/brands/fab-official.svg");
const officialFab=await fabResult.text();
assert.match(officialFab,/<svg[^>]*viewBox="0 0 24 24"/);
assert.match(officialFab,/fill="#ffffff"/);
assert.equal((officialFab.match(/<path\b/g)||[]).length,3);
assert.doesNotMatch(officialFab,/<ellipse\b|<rect\b/);
console.log("BRAND_LOGOS_OK","STEAM EPIC GOG ITCH UNITY FAB-OFFICIAL");

let html=await(await get("/")).text();
// Require the current GitHub deploy version, not merely two matching old edge responses.
const expectedVersion=process.env.GITHUB_RUN_NUMBER
  ? "18."+String(Number(process.env.GITHUB_RUN_NUMBER)).padStart(2,"0") : null;
const expectedAccountVersion=process.env.GITHUB_RUN_NUMBER
  ? "1.0."+String(Number(process.env.GITHUB_RUN_NUMBER)) : null;
// Different Cloudflare edge instances can briefly return different versions after deployment.
let health=null,liveHTML=html,consistent=false;
for(let attempt=0;attempt<16;attempt++){
 health=await(await get("/health")).json();
 liveHTML=await(await get("/?verification="+attempt)).text();
 if(health.ok && (!expectedVersion||health.version===expectedVersion) &&
    liveHTML.includes("V"+health.version) &&
    liveHTML.includes("/app.js?v="+health.version) &&
    liveHTML.includes('id="coffee-open"') &&
    liveHTML.includes('id="coffee-dialog"')){
   consistent=true;
   break;
 }
 console.log("VERSION_PROPAGATING",attempt,health.version,
   (liveHTML.match(/footer-version[^]*?<strong>([^<]+)/)||[])[1]||"none");
 await new Promise(resolve=>setTimeout(resolve,2000));
}
assert.ok(consistent,"Cloudflare footer and health versions did not converge");
assert.match(health.version,/^18\.\d{2,}$/,"Version must change on new deployment");
console.log("DEPLOYED_VERSION_OK","V"+health.version);
const accountOrigin="https://accounts.fgassets.id.vn";
const accountPage=await fetch(accountOrigin+"/?versionCheck="+(expectedVersion||"live"),{
 signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}
});
assert.equal(accountPage.status,200,"FG account portal did not return HTTP 200");
const accountHTML=await accountPage.text();
assert.match(accountHTML,/id="account-version"/,"FG account footer version is missing");
if(expectedAccountVersion){
 assert.ok(accountHTML.includes('id="account-version">'+expectedAccountVersion+"</span>"),
   "FG account portal did not publish the current independent version");
}
console.log("ACCOUNT_PORTAL_OK",expectedAccountVersion||"version present");
assert.deepEqual(Object.keys(health).sort(),["ok","service","version"],"Health must not expose Worker environment settings");
console.log("HEALTH_OK",health.version,health.service);

html=liveHTML;

// Cloudflare may serve new HTML before the matching stylesheet and JS modules.
// Confirm the site's fixed original palette and cursor-only owner-upload paths.
async function freshSeasonalAsset(path,check){
 let last="not fetched";
 for(let attempt=0;attempt<24;attempt++){
  try{
   const response=await fetch(base+path+"?seasonalVerify="+attempt+"-"+(expectedVersion||"live"),{
    signal:AbortSignal.timeout(12000),
    headers:{"Cache-Control":"no-cache"}
   });
   const body=await response.text();
   if(response.ok&&check(body))return {response,body};
   last="HTTP "+response.status+"; content matched="+check(body);
  }catch(error){last=String(error.message||error).slice(0,100)}
  if(attempt<23)await new Promise(resolve=>setTimeout(resolve,1750));
 }
 throw Error("Fresh seasonal asset unavailable: "+path+" ("+last+")");
}
const {body:seasonalCSS}=await freshSeasonalAsset("/css/seasons.css",
  body=>body.includes('url("/cursors/optimized/winter.png")'));
assert.ok(seasonalCSS.includes("@media (hover:hover) and (pointer:fine)"),
  "Seasonal cursor must be mouse-only");
for(const season of ["spring","summer","autumn","winter"]){
 assert.ok(seasonalCSS.includes("/cursors/optimized/"+season+".png"),
   "Owner-uploaded cursor slot missing: "+season);
 assert.ok(seasonalCSS.includes("/cursors/optimized/"+season+"-pointer.png"),
   "Optional pointer slot missing: "+season);
}
for(const forbidden of ["--orange","--paper","--fg-glow","--fg-soft","background:","color:"]){
 assert.ok(!seasonalCSS.includes(forbidden),
   "Seasonal CSS unexpectedly changes website color: "+forbidden);
}
const {body:seasonalJS}=await freshSeasonalAsset("/js/seasons.js",
  body=>body.includes("Asia/Ho_Chi_Minh"));
assert.ok(seasonalJS.includes("setInterval(refresh,60*1000)"),
  "Automatic seasonal recheck missing");
await freshSeasonalAsset("/app.js",body=>body.includes("startSeasonClock()"));
await freshSeasonalAsset("/app.css",body=>body.includes("css/seasons.css"));
const premiumCSS=await(await get("/css/premium.css")).text();
assert.ok(premiumCSS.includes("--orange:#ee6331"),
  "Original FreeGames palette must be preserved");
// The browser rejects oversized cursor images even when an ordinary image
// URL loads. Validate the actual 48x48 PNG IHDR bytes, not only an HTTP 200.
for(const season of ["spring","summer","autumn","winter"]){
 for(const suffix of ["","-pointer"]){
  const path="/cursors/optimized/"+season+suffix+".png";
  let valid=false,last="not requested";
  for(let attempt=0;attempt<20;attempt++){
   const response=await fetch(base+path+"?cursorBuild="+attempt+"-"+(expectedVersion||"live"),{
     headers:{"Cache-Control":"no-cache"},signal:AbortSignal.timeout(12000)
   });
   if(response.ok){
     const png=Buffer.from(await response.arrayBuffer());
     if(png.length>=24&&png.readUInt32BE(16)===48&&png.readUInt32BE(20)===48&&
       png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))){
       valid=true;break;
     }
     last="invalid PNG dimensions or signature";
   }else{last="HTTP "+response.status}
   if(attempt<19)await new Promise(resolve=>setTimeout(resolve,1500));
  }
  assert.ok(valid,"Optimized seasonal cursor asset not ready: "+path+" ("+last+")");
 }
}
console.log("SEASONAL_CURSOR_PNG_OK","8 optimized transparent 48x48 PNG assets deployed");
const visibleCursorScript=await freshSeasonalAsset("/js/cursor-overlay.js",
  body=>body.includes("startVisibleSeasonalCursor") &&
    body.includes("fgua-visible-cursor"));
assert.ok(visibleCursorScript.body.includes("pointermove"),
  "Actual desktop cursor movement handler missing");
assert.ok(visibleCursorScript.body.includes("loadVariant(next,true,version)"),
  "Pointer hand image is not prepared");
const cursorEntry=await freshSeasonalAsset("/app.js",
  body=>body.includes("startVisibleSeasonalCursor()"));
assert.ok(cursorEntry.body.includes("cursor-overlay.js"),
  "Visible cursor module is not imported into the website");
assert.ok(seasonalCSS.includes("html[data-season].fgua-cursor-active body *"),
  "OS cursor must be hidden only when the visual image is displayed");
console.log("VISIBLE_CURSOR_MODULE_OK","real pointer-following overlay + native fallback");

console.log("SEASONAL_UPLOAD_SLOTS_OK","4 uploaded PNG paths + 4 optional pointer paths; original website colors preserved");

assert.match(html,/<title>FreeGames —/,"Website title must use FreeGames");
assert.ok(html.includes('class="brand-logo" src="/logo.png?v='),"Image logo HTML is missing");
assert.ok(html.includes('class="brand-mark">FG.</span>'),"Text logo fallback is missing");
assert.ok(html.includes("FREEGAMES • ƯU ĐÃI GAME"),"Top utility bar must use FreeGames");
assert.ok(!html.includes("FGASSETS • GAME DEALS & ASSETS"),"Old ecosystem label must be removed");
assert.ok(!html.includes("id=\"source-health\""),"Crawler diagnostics must not be rendered publicly");

assert.ok(html.includes('id="coffee-open"'),"Donate Coffee button missing");
assert.ok(html.includes('id="coffee-dialog"'),"Donate Coffee modal missing");
const donateConfigResponse=await get("/donate/config.json");
const donateConfig=await donateConfigResponse.json();
assert.equal(typeof donateConfig.enabled,"boolean","Public Donate config invalid");
assert.match(donateConfigResponse.headers.get("cache-control")||"",/no-cache/,
  "Donate config must revalidate after GitHub updates");
const donateModule=await(await get("/js/donate.js")).text();
assert.match(donateModule,/showModal/,"Accessible donate dialog JS missing");
assert.match(donateModule,/config\?\.enabled!==true/,"Disabled donate state must remain safe");
const filterCSS=await(await get("/css/premium.css")).text();
assert.match(filterCSS,/\.catalog \.aside-inner\{/,"Filter sidebar styling not deployed");
assert.match(filterCSS,/max-height:calc\(100dvh - 125px\)/,
  "Scrollable filter sidebar not deployed");
console.log("DONATE_SCROLL_FILTER_OK","config + modal + independent scrollbar");

assert.ok(html.includes('class="scan-orbit"'),
  "Restored HUD orbit element missing from scan screen");
assert.match(filterCSS,/@keyframes scan-orbit-spin/,
  "Rotating scan orbit animation not deployed");
assert.match(filterCSS,/\.scan-loading \.scan-hero-icon \.scan-orbit\s*\{/,
  "Inner segmented ring is missing");
assert.match(filterCSS,/repeating-conic-gradient\(/,
  "Outer rotating HUD ticks are missing");
console.log("SCAN_TECH_ORBIT_OK","inner and outer counter-rotating rings");

assert.ok(!html.includes('id="scroll-sentinel"'),
  "Old infinite-scroll observer sentinel must be removed");
assert.ok(html.includes('id="pagination"'),
  "Accessible 20-product pagination controls are missing");
const liveCatalogJS=await get("/js/catalog.js");
const liveCatalogSource=await liveCatalogJS.text();
assert.ok(!liveCatalogSource.includes("new IntersectionObserver("),
  "Automatic prefetch must never load all pages");
assert.ok(!liveCatalogSource.includes("state.items.concat("),
  "Loaded products must not accumulate across pages");
assert.match(liveCatalogSource,/state\.items=data\.offers;/,
  "Each page must replace the old product list");
assert.match(liveCatalogSource,/pageSize:"20"/,
  "Server-side page request must be limited to 20 products");
assert.match(liveCatalogSource,/pageButton\("Tiếp ›"/,
  "Next-page navigation is missing");
const liveRenderer=await(await get("/js/render.js")).text();
assert.match(liveRenderer,/grid\.replaceChildren\(\)/,
  "Grid must clear old page products when moving to the next page");
assert.match(liveRenderer,/\+"\\+"|format\(Math\.max/, 
  "Stat counters must retain current data");
assert.match(liveCatalogJS.headers.get("cache-control")||"",/no-cache/,
  "Imported JavaScript may remain stale in the browser");
console.log("CATALOG_PAGINATION_OK","20 products per page, explicit navigation, no auto-append");
const feedbackHTML=html;
assert.ok(feedbackHTML.includes('id="interaction-feedback"'),
  "Catalog click feedback popup is missing");
assert.ok(feedbackHTML.includes('id="interaction-feedback-retry"'),
  "Failed network requests need an explicit retry action");
const liveFeedback=await(await get("/js/feedback.js")).text();
assert.ok(liveFeedback.includes("beginCatalogFeedback") &&
  liveFeedback.includes("finishCatalogFeedback"),
  "Catalog interaction feedback module not deployed");
const feedbackCSS=await(await get("/css/feedback.css")).text();
assert.ok(feedbackCSS.includes(".interaction-feedback") &&
  feedbackCSS.includes("position:fixed"),
  "Visible non-blocking loading progress missing");
assert.ok(liveCatalogSource.includes("signal:controller.signal"),
  "Overlapping requests must not leave obsolete results on screen");
console.log("CATALOG_FEEDBACK_OK","instant click indicator, slow network message, retry, stale request cancellation");
const motionJS=await(await get("/js/motion.js")).text();
const motionCSS=await(await get("/css/motion.css")).text();
assert.ok(html.includes('id="fg-back-top"'),"Missing back-to-top in live HTML");
assert.ok(motionJS.includes("initMicroInteractions") &&
  motionJS.includes("pointerdown"),"Missing live interaction module");
assert.ok(motionCSS.includes("fg-card-enter") &&
  motionCSS.includes("prefers-reduced-motion:reduce"),"Missing accessible motion CSS");
console.log("UX_MOTION_OK","subtle card entry, active controls, tap feedback and back-to-top");

assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>[^<]+<\/script>/i.test(html),"All executable scripts must be external");
const secureHome=await get("/");
assert.match(secureHome.headers.get("content-security-policy")||"",/script-src 'self';/);
assert.doesNotMatch(secureHome.headers.get("content-security-policy")||"",/script-src [^;]*'unsafe-inline'/);
for(const path of ["/api/catalog-status","/api/catalog-page?category=ALL","/api/offers?limit=2"]){
 const response=await get(path);
 const data=await response.json();
 assert.ok(!("warnings" in data)&&!("storage" in data)&&!("errors" in data)&&!("sourcesStatus" in data),
   "Public API leaks diagnostics at "+path);
 assert.ok(!JSON.stringify(data).includes("Epic Games HTTP 403"),"Upstream errors leaked at "+path);
}


const tabMarkup=html.match(/<div class="tabs" id="tabs">([\s\S]*?)<\/div>/)?.[1]||"";
const tabCategories=[...tabMarkup.matchAll(/data-category="([A-Z0-9]+)"/g)].map(x=>x[1]);
assert.deepEqual(tabCategories,["ALL","FREE","SALE100","SALE"],
  "Top bar must contain exactly the four offer filters");
const navMarkup=html.match(/<nav class="navigation"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
const headerCategories=[...navMarkup.matchAll(/data-category="([A-Z0-9]+)"/g)].map(x=>x[1]);
assert.deepEqual(headerCategories,[],"Remove the duplicate offer filters from the header");
const kindScript=await(await get("/js/state.js")).text();
assert.match(kindScript,/\["DEMO",\s*"Demo"\]/,"Demo must be available in sidebar TYPES");
console.log("FILTER_LAYOUT_OK",JSON.stringify(tabCategories));
const assetOrigin="https://assets.fgassets.id.vn";
const assetHomeResponse=await fetch(assetOrigin+"/",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(assetHomeResponse.status,200,"Standalone asset library did not return HTTP 200");
const assetHTML=await assetHomeResponse.text();
assert.match(assetHTML,/<html lang="vi"/,"Asset library must be in Vietnamese");
assert.match(assetHTML,/id="theme-toggle"/,"Asset library is missing the ecosystem theme switch");
assert.match(assetHTML,/id="coffee-open"/,"Asset library is missing the coffee support button");
assert.match(assetHTML,/id="gallery-prev"/,"Asset detail is missing image navigation");
assert.match(assetHTML,/id="gallery-next"/,"Asset detail is missing image navigation");
assert.match(assetHTML,/id="account-link"/,"Asset library is missing the account entry point");
assert.match(assetHTML,/id="hero-login-link"|class="hero-secondary hero-login-link"/,"Hero must give signed-out visitors a clear route to account plans");
assert.match(assetHTML,/id="detail-tier"/,"Asset detail is missing the required tier");
assert.match(assetHTML,/id="detail-size"/,"Asset detail is missing the file size");
assert.match(assetHTML,/id="detail-plan"/,"Asset detail is missing its recommended package");
assert.match(assetHTML,/id="member-download"/,"Asset detail is missing its member download action");
assert.match(assetHTML,/class="download-box"/,"Asset detail is missing its member download panel");
assert.equal((assetHTML.match(/id="asset-search"/g)||[]).length,1,"Asset library must have one search field");
assert.equal((assetHTML.match(/class="download-flow-step"/g)||[]).length,3,"Asset download path must show three clear steps");
assert.match(assetHTML,/id="detail-request"/,"Asset detail must offer the free download request");
assert.match(assetHTML,/Gửi đơn xin tải miễn phí/,"Free request action must be clear");
assert.match(assetHTML,/id="request-form"/,"Free request form is missing");
assert.match(assetHTML,/id="open-request-download"/,"Approved requests need a code-entry action");
assert.match(assetHTML,/id="download-form"/,"One-time code form is missing");
assert.doesNotMatch(assetHTML,/href=["']\/quanli/,"Public page must not link to management");
const assetCSSResponse=await fetch(assetOrigin+"/app.css",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(assetCSSResponse.status,200,"Asset library stylesheet is unavailable");
const assetCSS=await assetCSSResponse.text();
assert.match(assetCSS,/@media\s*\(max-width:\s*700px\)/,"Responsive mobile header rules are missing");
assert.match(assetCSS,/\.asset-header #account-link span\s*\{[^}]*display:\s*block/s,
  "Login label must remain visible on phones");
const assetAppResponse=await fetch(assetOrigin+"/app.js",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(assetAppResponse.status,200,"Asset library interactions are unavailable");
const assetApp=await assetAppResponse.text();
assert.match(assetApp,/accessCatalogState\s*=\s*"unavailable"/,"Missing asset metadata must be reported");
assert.match(assetApp,/plansCatalogState\s*!==\s*"loaded"/,"Unavailable plan data must not be presented as no matching plan");
assert.match(assetApp,/requiredTier[\s\S]{0,300}sizeBytes[\s\S]{0,600}action:\s*"disabled"/,
  "Asset purchase must stay locked until tier and exact size are available");
console.log("ASSET_RESPONSIVE_AND_GATING_OK");
const assetCatalogResponse=await fetch(assetOrigin+"/api/game-assets/catalog",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(assetCatalogResponse.status,200,"Asset catalog API did not return HTTP 200");
const assetCatalog=await assetCatalogResponse.json();
assert.ok(Array.isArray(assetCatalog.assets)&&assetCatalog.assets.length>=51,"Asset catalog is missing listed packages");
const platformAssetResponse=await fetch(accountOrigin+"/api/platform/asset-catalog",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(platformAssetResponse.status,200,"Public asset access information is unavailable");
const platformAssetData=await platformAssetResponse.json();
assert.ok(platformAssetData.ok&&Array.isArray(platformAssetData.assets),"Public asset access data is invalid");
assert.ok(!JSON.stringify(platformAssetData).match(/driveLink|fileId|downloadUrl|serviceAccount|privateKey|accessToken/i),
  "Public asset access response must not expose private Drive metadata");
const readyAssetMetadata=platformAssetData.assets.filter(item=>
  Number.isInteger(Number(item.requiredTier))&&Number(item.requiredTier)>=1&&Number(item.requiredTier)<=4&&
  Number.isSafeInteger(Number(item.sizeBytes))&&Number(item.sizeBytes)>0).length;
console.log("ASSET_ACCESS_METADATA",readyAssetMetadata,"of",platformAssetData.assets.length,"assets have exact tier and size");
const canonicalSources=new Set(assetCatalog.assets.map(asset=>{
  const source=new URL(asset.sourceUrl);
  source.hostname=source.hostname.replace(/^www\./i,"");
  source.pathname=source.pathname.replace(/\/+$/,"");
  for(const key of [...source.searchParams.keys()]) if(/^utm_/i.test(key)) source.searchParams.delete(key);
  source.searchParams.sort();
  return source.hostname+source.pathname+source.search;
}));
assert.equal(canonicalSources.size,assetCatalog.assets.length,"Asset catalog must not repeat source pages");
const sourceAsset=assetCatalog.assets.find(asset=>asset.sourceUrl.includes("/gui-neon-38123"))||assetCatalog.assets[0];
const sourceImagesResponse=await fetch(assetOrigin+"/api/game-assets/source-images?assetId="+encodeURIComponent(sourceAsset.id),{signal:AbortSignal.timeout(15000),headers:{"Cache-Control":"no-cache"}});
assert.equal(sourceImagesResponse.status,200,"Source image refresh must fall back to the product cover when unavailable");
const sourceImages=await sourceImagesResponse.json();
assert.ok(sourceImages.ok&&Array.isArray(sourceImages.imageUrls)&&sourceImages.imageUrls.length>1,"Unity product detail must load its own gallery screenshots, not only the cover");
assert.ok(sourceImages.imageUrls.some(imageUrl=>new URL(imageUrl).pathname.includes("/package-screenshot/")),
  "Unity product gallery is missing source screenshots");
assert.ok(sourceImages.imageUrls.every(imageUrl=>{
  const media=new URL(imageUrl);
  return media.hostname==="assetstorev1-prd-cdn.unity3d.com"&&
    (/\/key-image\//.test(media.pathname)||/\/package-screenshot\//.test(media.pathname));
}),"Asset preview must only use images from the selected Unity product");
const assetAdminResponse=await fetch(assetOrigin+"/quanli",{signal:AbortSignal.timeout(12000),headers:{"Cache-Control":"no-cache"}});
assert.equal(assetAdminResponse.status,200,"Management page is unavailable");
assert.match(await assetAdminResponse.text(),/id="admin-login-form"/,"Management login form is missing");
console.log("ASSET_LIBRARY_OK",assetCatalog.assets.length,"unique items, source-matched gallery and member download flow");


// Regression for the exact duplicate shown in the FG&UA screenshot.
const knighticaAll=await catalog("category=ALL&q=Knightica&page=1");
const knighticaFree=await catalog("category=FREE&q=Knightica&page=1");
const knightica100=await catalog("category=SALE100&q=Knightica&page=1");
const key=offer=>offer.source+"|"+String(offer.title).toLowerCase().trim();
const allKeys=knighticaAll.offers.map(key);
assert.equal(new Set(allKeys).size,allKeys.length,"Knightica is duplicated across offer types");
const verified100=new Set(knightica100.offers.map(key));
assert.ok(knighticaFree.offers.every(offer=>!verified100.has(key(offer))),
 "A verified 100% product must not also be permanent FREE");
console.log("DUPLICATE_CLASSIFICATION_OK",knighticaAll.total,knightica100.total);

const sale=await catalog("category=SALE&page=1");
assert.ok(Number.isFinite(sale.total)&&sale.total>=0);
assert.ok(sale.offers.every(offer=>offer.dealType==="SALE"),"Sale page contains a non-Sale");
for(const offer of sale.offers){
 assert.ok(offer.discount>0&&offer.discount<100,"Sale percent invalid");
 assert.ok(validDiscountPair(offer.price,offer.oldPrice,offer.discount),"Sale price pair invalid");
}
console.log("SALE_OK",sale.total,JSON.stringify(sale.sourceCounts||{}));

// Epic must be visible through the regular public API when a valid offer is
// stored; do not make deployment fail just because the weekly event has ended.
const epicCatalog=await catalog("category=ALL&source=EPIC&page=1");
assert.ok(epicCatalog.offers.every(offer=>offer.source==="EPIC"),"Epic page has a wrong source");
assert.equal(epicCatalog.sourceCounts?.EPIC,epicCatalog.total,"Epic filter dropped available offers");
for(const offer of epicCatalog.offers){
 if(offer.dealType==="SALE100"||offer.dealType==="SALE"){
   assert.ok(validDiscountPair(offer.price,offer.oldPrice,offer.discount),
     "Epic discount must have publisher-backed original and final prices");
 }
}
console.log("EPIC_CATALOG_OK",JSON.stringify({total:epicCatalog.total,
  types:epicCatalog.offers.reduce((m,x)=>(m[x.dealType]=(m[x.dealType]||0)+1,m),{})}));

const hundred=await catalog("category=SALE100&page=1");
for(const offer of hundred.offers){
 assert.ok(["SALE100","COUPON"].includes(offer.dealType),"Unexpected deal in 100% tab");
 if(offer.dealType==="COUPON") {
   assert.ok(offer.coupon&&/mã|code|coupon/i.test(offer.price),
     "Coupon in merged Sale100 tab must show its redemption condition");
 }else {
   assert.ok(priceNumber(offer.oldPrice)>0,"Regular 100% sale missing verified original price");
   assert.equal(offer.discount,100);
 }
}
const oldCouponLink=await catalog("category=COUPON&page=1");
assert.equal(oldCouponLink.total,hundred.total,"Old coupon URLs must resolve to unified 100% results");
console.log("SALE100_OK",hundred.total);

const free=await catalog("category=FREE&page=1");
for(const offer of free.offers){
 assert.equal(offer.dealType,"FREE");
 assert.equal(offer.discount,0,"Permanent free page contains percentage discounts");
 assert.ok(!(priceNumber(offer.oldPrice)>0),"Free item contains an original paid price");
}
console.log("FREE_OK",free.total);

for(const source of ["STEAM","GOG","ITCH","UNITY","FAB","EPIC"]){
 const data=await catalog("category=SALE&source="+source+"&page=1");
 assert.ok(data.offers.every(offer=>offer.source===source),
   "Store filter leaked offers from a different platform: "+source);
 console.log("STORE_OK",source,data.total);
}
for(const [kind,expected] of [
 ["GAME",offer=>offer.category!=="ASSET"&&offer.category!=="DEMO"&&offer.dealType!=="DEMO"],
 ["DEMO",offer=>offer.category==="DEMO"||offer.dealType==="DEMO"],
 ["ASSET",offer=>offer.category==="ASSET"||offer.asset===true]
]){
 const results=await catalog("category=ALL&productType="+kind+"&page=1");
 assert.ok(results.offers.every(expected),"Incorrect kind filter: "+kind);
 console.log("PRODUCT_TYPE_OK",kind,results.total);
}
console.log("DEPLOYMENT_SMOKE_OK");
