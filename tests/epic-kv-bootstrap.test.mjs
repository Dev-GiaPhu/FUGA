import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEpicSnapshot} from "../scripts/bootstrap-epic-kv.mjs";

const free={id:"EPIC_GIVEAWAY_demo",source:"EPIC",title:"Sample Free Game",
 url:"https://store.epicgames.com/en-US/p/sample-free-game",
 category:"FREE",dealType:"SALE100",price:"Miễn phí",
 oldPrice:"$19.99",discount:100,endsAt:"2027-01-01T00:00:00Z",confidence:"HIGH"};
const market={id:"EGDATA_EPIC_demo",source:"EPIC",title:"Sample Sale Game",
 url:"https://store.epicgames.com/en-US/p/sample-sale-game",
 category:"SALE",oldPrice:"₫209,000",price:"₫188,100",
 discount:10,endsAt:"2027-01-01T00:00:00Z",confidence:"REVIEW"};
test("one-time Epic snapshot bootstrap preserves timestamps and independent price provenance",()=>{
 const old={schemaVersion:3,manualRefreshAt:"2026-11-16T10:00:00Z",
   lastScheduledAt:"2026-11-16T17:00:00Z"};
 const snapshot=buildEpicSnapshot({free:[free],sale:[]},[market],old,"2026-11-17T02:00:00Z");
 assert.equal(snapshot.schemaVersion,5);
 assert.equal(snapshot.source,"EPIC");
 assert.deepEqual(snapshot.errors,[]);
 assert.equal(snapshot.offers.length,2);
 assert.equal(snapshot.feeds["sale-market"].offers.length,1);
 assert.equal(snapshot.feeds.free.offers.length,1);
 assert.equal(snapshot.offers.find(x=>x.dealType==="SALE").confidence,"REVIEW");
 assert.equal(snapshot.manualRefreshAt,old.manualRefreshAt);
 assert.equal(snapshot.lastScheduledAt,old.lastScheduledAt);
 assert.equal(snapshot.checkedAt,"2026-11-17T02:00:00Z");
});
test("bootstrap is guarded by existing Cloudflare deployment credentials and never alters Facebook",()=>{
 const action=readFileSync(new URL("../.github/workflows/deploy-cloudflare.yml",import.meta.url),"utf8");
 const source=readFileSync(new URL("../scripts/bootstrap-epic-kv.mjs",import.meta.url),"utf8");
 assert.ok(action.includes("node scripts/bootstrap-epic-kv.mjs"));
 assert.ok(action.includes("continue-on-error: true"));
 assert.ok(source.includes("CLOUDFLARE_API_TOKEN"));
 assert.ok(source.includes("CATALOG_PREFIX+\"EPIC\""));
 assert.ok(!source.includes("publishNextFreeHourly"));
 assert.ok(!source.includes("publishWeeklyAutomatic"));
});
