import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildFabSnapshot} from "../scripts/bootstrap-fab-kv.mjs";

const now="2026-11-17T10:00:00.000Z";
const saved=(id,deal,checkedAt=now)=>({
  id,source:"FAB",category:"ASSET",dealType:deal,asset:true,
  title:id,url:"https://www.fab.com/listings/11111111-2222-4333-8444-"+String(["old-sale","stale-sale","new-free","new-sale"].indexOf(id)+1).padStart(12,"0"),
  oldPrice:deal==="SALE"?"$20.00":"",price:deal==="SALE"?"$10.00":"Miễn phí",
  discount:deal==="SALE"?50:0,
  checkedAt,verifiedAt:checkedAt,confidence:"HIGH"
});
test("Fab bootstrap retains only recent verified products while preserving fixed scheduled timestamps",()=>{
 const recent=new Date(Date.parse(now)-2*3600000).toISOString();
 const stale=new Date(Date.parse(now)-60*3600000).toISOString();
 const old={
  source:"FAB",schemaVersion:2,manualRefreshAt:recent,lastScheduledAt:recent,
  offers:[saved("old-sale","SALE",recent),saved("stale-sale","SALE",stale)],
  feeds:{"asset-sale":{offers:[saved("old-sale","SALE",recent),saved("stale-sale","SALE",stale)],checkedAt:recent,cursor:"b2xk"}}
 };
 const record=buildFabSnapshot(old,
  {offers:[saved("new-free","FREE")],nextCursor:"ZnJlZQ=="},
  [],
  {offers:[saved("new-sale","SALE")],nextCursor:"c2FsZQ=="},now);
 assert.equal(record.source,"FAB");
 assert.equal(record.manualRefreshAt,recent);
 assert.equal(record.lastScheduledAt,recent);
 assert.equal(record.feeds["asset-permanent-free"].cursor,"ZnJlZQ==");
 assert.equal(record.feeds["asset-sale"].cursor,"c2FsZQ==");
 assert.ok(record.offers.some(x=>x.id==="new-free"));
 assert.ok(record.offers.some(x=>x.id==="new-sale"));
 assert.ok(record.offers.some(x=>x.id==="old-sale"));
 assert.ok(!record.offers.some(x=>x.id==="stale-sale"));
 assert.equal(record.fabBootstrapVersion,1);
});
test("Fab warmup is server-only and never changes Facebook or the fixed cron",()=>{
 const script=readFileSync(new URL("../scripts/bootstrap-fab-kv.mjs",import.meta.url),"utf8");
 const workflow=readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
 const wrangler=readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8");
 assert.match(script,/CLOUDFLARE_API_TOKEN/);
 assert.match(script,/CLOUDFLARE_ACCOUNT_ID/);
 assert.match(script,/FAB_KV_WARMUP_NO_GAIN/);
 assert.match(script,/record.offers.length<=\(old\?\.offers\?\.length\|\|0\)/);
 assert.ok(workflow.includes("node scripts/bootstrap-fab-kv.mjs"));
 assert.ok(workflow.includes("continue-on-error: true"));
 assert.ok(!script.includes("publishNextFreeHourly"));
 assert.ok(wrangler.includes("0,2,4,6,8,10 5,8,17,23 * * *"));
});
