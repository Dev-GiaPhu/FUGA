import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {siteHTML} from "../src/website/render.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("motion polish keeps original page and does not fetch data",()=>{
 const html=siteHTML(),css=read("public/css/motion.css"),
  js=read("public/js/motion.js"),entry=read("public/app.css"),app=read("public/app.js");
 for(const id of ["grid","pagination","fg-back-top","interaction-feedback","tabs"])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.includes('aria-label="Lên đầu trang"'));
 assert.match(entry,/@import url\("\/css\/motion\.css"\)/);
 assert.match(app,/initMicroInteractions\(\)/);
 assert.match(js,/addEventListener\("scroll",onScroll,\{passive:true\}\)/);
 assert.match(js,/pointerdown/);
 assert.ok(!/fetch\(|IntersectionObserver|loadNextPage/.test(js));
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/pointer:coarse/);
 assert.match(css,/var\(--orange\)/);
 assert.ok(!/https?:\/\//.test(css));
});
test("tabs, filters and new cards react instantly without changing 20-product pagination",()=>{
 const events=read("public/js/events.js"),filters=read("public/js/filters.js"),
  render=read("public/js/render.js"),catalog=read("public/js/catalog.js"),
  css=read("public/css/motion.css");
 assert.match(events,/Reflect selection on click/);
 assert.match(filters,/item\.setAttribute\("aria-pressed"/);
 assert.match(render,/classList\.add\("fg-card-enter"\)/);
 assert.match(render,/Math\.min\(revealIndex,7\)\*32/);
 assert.match(css,/\.tab\[aria-pressed="true"\]::before/);
 assert.match(css,/\.filter-item\[aria-pressed="true"\]::before/);
 assert.match(catalog,/pageSize:"20"/);
 assert.match(catalog,/state\.items=data\.offers;/);
 assert.ok(!catalog.includes("new IntersectionObserver("));
});
