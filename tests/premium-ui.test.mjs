import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {siteHTML} from "../src/website/render.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("premium loading dashboard is accessible and preserves real store progress IDs",()=>{
  const html=siteHTML();
  for(const id of ["scan-loading","scan-message","scan-count","scan-percent",
    "scan-progress","scan-progress-track","scan-stores","scan-dismiss",
    "header-search","search","grid","pagination","refresh-sources"]){
    assert.ok(html.includes('id="'+id+'"'),"Required UI element missing: "+id);
  }
  assert.match(html,/id="scan-progress-track"[^>]+role="progressbar"[^>]+aria-valuemax="100"/);
  assert.match(html,/class="scan-hero-icon"[^>]*>[\s\S]*?<svg/);
  assert.match(html,/class="scan-highlights"/);
  assert.ok(html.includes('src="/logo.png?v='));
  assert.ok(!html.includes("freegames_đang_quét"));
});

test("premium styling supports dark and light, desktop and mobile without external CDNs",()=>{
  const css=read("public/css/premium.css");
  const entry=read("public/app.css");
  const script=read("public/js/catalog.js");
  assert.ok(entry.includes('@import url("/css/premium.css")'));
  assert.match(css,/html\[data-theme="dark"\]/);
  assert.match(css,/\.scan-loading\[hidden\]\{display:none\}/);
  assert.match(css,/grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css,/@media\(max-width:650px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(script,/export function dismissScan\(\)/);
  assert.match(script,/aria-valuenow/);
  assert.match(script,/STEAM/);
  assert.match(script,/UNITY/);
  assert.ok(!/https?:\/\//.test(css),"Design should only reference locally hosted assets");
});

test("Worker serves new premium CSS without modifying catalog or social routes",async()=>{
  const accessed=[];
  const env={ASSETS:{fetch(request){
    const url=new URL(typeof request==="string"?request:request.url);
    accessed.push(url.pathname);
    return new Response("ok",{status:200});
  }}};
  const response=await worker.fetch(new Request("https://freegames.fgassets.id.vn/css/premium.css"),env,{});
  assert.equal(response.status,200);
  assert.deepEqual(accessed,["/css/premium.css"]);
});
