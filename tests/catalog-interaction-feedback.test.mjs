import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {siteHTML} from "../src/website/render.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("slow catalog interactions have an accessible, nonblocking fixed feedback UI",()=>{
 const html=siteHTML();
 const css=read("public/css/feedback.css");
 const entry=read("public/app.css");
 for(const id of ["interaction-feedback","interaction-feedback-text",
  "interaction-feedback-retry","interaction-feedback-dismiss"])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.ok(html.includes('aria-live="polite"'));
 assert.match(entry,/@import url\("\/css\/feedback\.css"\)/);
 assert.match(css,/position:fixed/);
 assert.match(css,/z-index:900/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.match(css,/data-fgua-loading/);
 assert.match(css,/catalog-is-loading/);
 assert.ok(!css.includes("pointer-events:all"));
});

test("fetch workflow responds immediately, ignores superseded clicks and shows an error retry",()=>{
 const catalog=read("public/js/catalog.js");
 const feedback=read("public/js/feedback.js");
 assert.match(catalog,/beginCatalogFeedback\(message,trigger,/);
 assert.match(catalog,/finishCatalogFeedback\(feedbackToken/);
 assert.match(catalog,/activeFetchController\?\.abort\(\)/);
 assert.match(catalog,/signal:controller\.signal/);
 assert.match(catalog,/requestId!==activePageRequest/);
 assert.match(catalog,/pageSize:"20"/);
 assert.match(catalog,/state\.items=data\.offers/);
 assert.match(catalog,/clearTimeout\(debounceSearch\)/);
 assert.match(feedback,/token!==generation/);
 assert.match(feedback,/6500/);
 assert.match(feedback,/onRetry/);
 assert.match(feedback,/aria-busy/);
});

test("all major catalog selectors pass the clicked control into feedback",()=>{
 const events=read("public/js/events.js");
 const filters=read("public/js/filters.js");
 const catalog=read("public/js/catalog.js");
 assert.match(events,/loadPage\(1,\{trigger\}\)/);
 assert.match(events,/loadPage\(1,\{trigger:event\.target\}\)/);
 assert.match(events,/loadPage\(1,\{trigger:event\.currentTarget\}\)/);
 assert.match(filters,/loadPage\(1,\{trigger:button\}\)/);
 assert.match(filters,/loadPage\(1,\{trigger:chip\}\)/);
 assert.match(catalog,/loadPage\(page,\{navigate:true,trigger:button\}\)/);
 assert.ok(!catalog.includes("new IntersectionObserver("));
});
