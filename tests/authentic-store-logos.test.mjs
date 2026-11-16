import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {siteHTML} from "../src/website/render.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const STORE_FILES={
 STEAM:"steam.svg",EPIC:"epic.svg",GOG:"gog.svg",
 ITCH:"itch.svg",UNITY:"unity.svg",FAB:"fab.svg"
};
test("six storefront cards use genuine self-hosted SVG brand artwork, not hand-drawn glyphs",()=>{
  const js=read("public/js/catalog.js");
  assert.ok(!js.includes("STORE_VECTOR_MARKS"));
  assert.ok(!js.includes("scan-logo-letter"));
  assert.ok(!js.includes('innerHTML=STORE_VECTOR_MARKS'));
  const expectedTitles={steam:"Steam",epic:"Epic Games",gog:"GOG.com",itch:"Itch.io",unity:"Unity"};
  for(const [store,file] of Object.entries(STORE_FILES)){
    const url="/brands/"+file;
    assert.ok(js.includes(store+':"'+url+'"'),"Logo map missing "+store);
    const svg=read("public/brands/"+file);
    assert.match(svg,/<svg\b/);
    assert.match(svg,/<path\b/);
    assert.doesNotMatch(svg,/<script\b|<foreignObject\b|\bonload\s*=/i);
    assert.ok(svg.length>=300,"Too little brand art in "+store);
    if(store!=="FAB")assert.ok(svg.includes("<title>"+expectedTitles[file.split(".")[0]]+"</title>"),
      "Missing actual upstream Simple Icons brand name: "+store);
  }
  assert.match(js,/img\.src=url/);
  assert.match(js,/img\.setAttribute\("aria-hidden","true"\)/);
  assert.match(js,/img\.addEventListener\("error"/);
});

test("prominent magnifying/check icon has a balanced bold line weight and clean rings",()=>{
  const html=siteHTML();
  const block=html.match(/<div class="scan-hero-icon"[^>]*>([\s\S]*?)<\/div>/)?.[1]||"";
  assert.ok(block.includes('class="scan-search-symbol"'));
  assert.match(block,/<circle[^>]+stroke-width="7"/);
  assert.match(block,/<path[^>]+stroke-width="10"/);
  assert.match(block,/<path[^>]+stroke-width="7"/);
  assert.ok(!block.includes("scan-orbit"),"Extra spinning orbit should be removed");
  const css=read("public/css/premium.css");
  assert.match(css,/\.scan-store-logo\s*\{/);
  assert.match(css,/\.scan-loading \.scan-hero-icon svg\s*\{/);
  assert.match(css,/\.scan-store-logo\s*\{[^}]*filter:none;/s);
  assert.doesNotMatch(css,/\.scan-store-logo\s*\{[^}]*filter:\s*(?:brightness|invert|grayscale)/s);
  assert.ok(!css.includes(".scan-logo-letter"));
  assert.ok(!css.includes(".scan-orbit{"));
});

test("brand assets are served locally via Cloudflare ASSETS and never proxied from the browser",async()=>{
 const seen=[];
 const env={ASSETS:{fetch:async(request)=>{
   const path=new URL(request.url).pathname;
   seen.push(path);
   return new Response(read("public"+path),
     {status:200,headers:{"Content-Type":"image/svg+xml"}});
 }}};
 for(const [store,file] of Object.entries(STORE_FILES)){
   const path="/brands/"+file;
   const response=await worker.fetch(new Request("https://freegames.fgassets.id.vn"+path),env,{});
   assert.equal(response.status,200,store+" logo is not routed");
   assert.match(await response.text(),/<svg\b/);
 }
 assert.deepEqual(seen,Object.values(STORE_FILES).map(file=>"/brands/"+file));
});

test("SVG paint retains original transparent cutouts and Fab's black/white wordmark",()=>{
  const css=read("public/css/premium.css");
  for(const name of ["steam","epic","gog","itch","unity"]){
    const svg=read("public/brands/"+name+".svg");
    // White is set on the glyph itself. The original path shape remains intact.
    // Applying CSS brightness/invert to the rendered image can flatten Fab's
    // separately painted black and white elements into one white blob.
    assert.match(svg,/<svg[^>]*fill="#ffffff"/,name+" lacks an intrinsic white fill");
    assert.equal((svg.match(/<path\b/g)||[]).length,1,
      "Simple Icons' original geometry must remain intact: "+name);
  }
  const fab=read("public/brands/fab.svg");
  assert.match(fab,/fill:#000000/,"Fab's dark background silhouette must be retained");
  assert.match(fab,/fill:#ffffff/,"Fab's white letters must be retained");
  assert.match(fab,/<ellipse\b/,"Fab logo's background mark missing");
  assert.ok((fab.match(/<path\b/g)||[]).length>=3,
    "Fab wordmark letter paths must remain distinct");
  assert.match(css,/\.scan-store-badge\[data-source="FAB"\][^}]*background:/s);
  assert.match(css,/\.scan-store-logo\s*\{[^}]*filter:none;/s);
});
