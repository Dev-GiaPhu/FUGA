import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const wrangler = JSON.parse(readFileSync(new URL("wrangler.jsonc", root), "utf8"));
const workerSource = readFileSync(new URL("src/index.js", root), "utf8");

test("Cloudflare cron syntax uses valid Sunday weekday 1 (not 0)", () => {
  assert.deepEqual(wrangler.triggers.crons, [
    "0,2,4,6,8,10 5,8,17,23 * * *",
    "0 * * * *",
    "7,22,37,52 * * * *",
    "5 11 * * 1",
    "5 12 * * 1"
  ]);
  for (const expression of wrangler.triggers.crons) {
    const parts = expression.split(" ");
    assert.equal(parts.length, 5);
    assert.notEqual(parts[4], "0", "Cloudflare does not support Sunday as 0");
  }
});

test("scheduled handler cron strings match Wrangler exactly", () => {
  for (const expression of wrangler.triggers.crons) {
    assert.ok(workerSource.includes("cron === '"+expression+"'"),
      "Missing scheduled handler for " + expression);
  }
  assert.ok(!workerSource.includes("5 11 * * 0"));
  assert.ok(!workerSource.includes("5 12 * * 0"));
});

test("four fixed Vietnam-time catalog windows are independent of manual refresh",()=>{
 const cron="0,2,4,6,8,10 5,8,17,23 * * *";
 assert.ok(wrangler.triggers.crons.includes(cron));
 assert.ok(workerSource.includes("cron === '"+cron+"'"));
 assert.ok(workerSource.includes("refreshStore(env,source,{force:true,scheduled:true})"));
 const utcHours=[5,8,17,23];
 const vnHours=utcHours.map(hour=>(hour+7)%24).sort((a,b)=>a-b);
 assert.deepEqual(vnHours,[0,6,12,15]);
 // Each window uses six fixed per-store slots within its first 10 minutes.
 assert.ok(workerSource.includes('const minuteOffsets=[0,2,4,6,8,10]'));
 assert.ok(workerSource.includes('["EPIC","STEAM","GOG","ITCH","UNITY","FAB"]'));
 assert.ok(workerSource.includes("planned.getUTCMinutes()"));

 assert.ok(!workerSource.includes("getUTCHours() % CONFIG.SOURCES.length"));
 assert.ok(!workerSource.includes("Hourly Epic snapshot:"));
 assert.ok(!workerSource.includes("6h catalog refresh:"));
 // Facebook schedules are intentionally byte-identical to main.
 assert.deepEqual(wrangler.triggers.crons.filter(x=>x!==cron),
   ["0 * * * *","7,22,37,52 * * * *","5 11 * * 1","5 12 * * 1"]);
 for(const exp of ["0 * * * *","7,22,37,52 * * * *","5 11 * * 1","5 12 * * 1"]){
  assert.ok(workerSource.includes("cron === '"+exp+"'"));
 }
});
