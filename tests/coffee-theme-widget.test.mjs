import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {siteHTML} from "../src/website/render.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("coffee launcher is square, expands only on hover or keyboard focus",()=>{
 const html=siteHTML();
 const css=read("public/css/coffee-widget.css");
 const entry=read("public/app.css");
 assert.match(entry,/@import url\("\/css\/coffee-widget\.css"\)/);
 assert.ok(entry.indexOf("coffee-widget.css")>entry.indexOf("motion.css"));
 assert.match(html,/id="coffee-open"[^>]+aria-label="Mời cà phê"/);
 assert.match(html,/class="coffee-float"/);
 assert.match(html,/<span>Mời cà phê<\/span>/);
 assert.match(css,/width:48px/);
 assert.match(css,/height:48px/);
 assert.match(css,/\.coffee-float:hover/);
 assert.match(css,/width:161px/);
 assert.match(css,/\.coffee-float:focus-visible/);
 assert.match(css,/\.coffee-float\s*>\s*span/);
 assert.match(css,/@media\(hover:none\),\(pointer:coarse\)/);
 assert.match(css,/top:clamp\(118px/);
 assert.match(css,/bottom:auto/);
 assert.doesNotMatch(css,/position:absolute/);
});
test("coffee dialog follows Free Games light and dark appearance",()=>{
 const css=read("public/css/coffee-widget.css");
 const init=read("public/js/theme-init.js");
 const events=read("public/js/events.js");
 assert.match(css,/:root\s*\{/);
 assert.match(css,/html\[data-theme="dark"\]\s*\{/);
 assert.match(css,/--coffee-panel-bg:#fffdfa/);
 assert.match(css,/--coffee-panel-bg:#1d1e22/);
 assert.match(css,/--coffee-panel-ink:#f2eee9/);
 assert.match(css,/background:var\(--coffee-panel-bg\)/);
 assert.match(css,/color:var\(--coffee-panel-ink\)/);
 assert.match(css,/background:#fff/); // QR scan surface
 assert.match(css,/--coffee-panel-muted:#aaa6a7/);
 assert.match(init,/document\.documentElement\.dataset\.theme=dark\?/);
 assert.match(init,/meta\?\.setAttribute\("content",dark\?/);
 assert.match(events,/meta\[name="theme-color"\]/);
 assert.match(events,/aria-pressed/);
});
