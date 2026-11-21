import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HTML_TEMPLATE} from "../src/website/template.js";

test("Free Games header has one ecosystem navigation entry",()=>{
 const link='href="https://fgassets.id.vn/"';
 const matches=HTML_TEMPLATE.match(/href="https:\/\/fgassets\.id\.vn\/"/g)||[];
 assert.equal(matches.length,1);
 assert.match(HTML_TEMPLATE,/class="fg-ecosystem-link"/);
 assert.match(HTML_TEMPLATE,/Hệ sinh thái/);
 assert.match(HTML_TEMPLATE,/aria-label="Hệ sinh thái FG Assets"/);
 assert.ok(HTML_TEMPLATE.indexOf(link)>HTML_TEMPLATE.indexOf('class="header-actions"'));
 assert.ok(HTML_TEMPLATE.indexOf(link)<HTML_TEMPLATE.indexOf('</header>'));
 assert.doesNotMatch(HTML_TEMPLATE,/href="https:\/\/creator\.fgassets\.id\.vn\//);
});
test("single ecosystem navigation entry remains visible on mobile",()=>{
 const css=readFileSync(new URL("../public/css/premium.css",import.meta.url),"utf8");
 assert.match(css,/\.fg-ecosystem-link\s*\{/);
 assert.match(css,/\.fg-ecosystem-link svg/);
 assert.match(css,/@media\(max-width:640px\)\{\.fg-ecosystem-link/);
 const appcss=readFileSync(new URL("../public/app.css",import.meta.url),"utf8");
 assert.match(appcss,/@import url\("\/css\/premium\.css"\)/);
});
