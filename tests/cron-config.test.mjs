import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {CONFIG} from "../src/config.js";

const root=new URL("../",import.meta.url);
const wrangler=JSON.parse(readFileSync(new URL("wrangler.jsonc",root),"utf8"));
const workerSource=readFileSync(new URL("src/index.js",root),"utf8");
const workflow=readFileSync(new URL(".github/workflows/deploy-cloudflare.yml",root),"utf8");
const cron="0 5,11,17,23 * * *";

test("four exact Vietnam-time refresh slots: 00 06 12 18 with no 2-minute drift",()=>{
 assert.deepEqual(wrangler.triggers.crons,[cron,"0 * * * *",
  "7,22,37,52 * * * *","5 11 * * 1","5 12 * * 1"]);
 assert.deepEqual(cron.split(" ")[1].split(",").map(n=>(Number(n)+7)%24)
  .sort((a,b)=>a-b),[0,6,12,18]);
 assert.equal(cron.split(" ")[0],"0");
 assert.ok(!workerSource.includes("minuteOffsets"));
 for(const expression of wrangler.triggers.crons){
  assert.equal(expression.split(" ").length,5);
  assert.notEqual(expression.split(" ")[4],"0");
  assert.ok(workerSource.includes("cron === '"+expression+"'"));
 }
});
test("queue processes stores independently under Cloudflare Free subrequest budget",()=>{
 assert.deepEqual(wrangler.queues.producers,[
  {binding:"FG_REFRESH_QUEUE",queue:"freegames-catalog-refresh"}]);
 assert.equal(wrangler.queues.consumers[0].queue,"freegames-catalog-refresh");
 assert.equal(wrangler.queues.consumers[0].max_batch_size,1);
 assert.equal(wrangler.queues.consumers[0].max_concurrency,6);
 assert.match(workerSource,/async queue\(batch, env, ctx\)/);
 assert.match(workerSource,/refreshStore\(env,source,\{force:true,scheduled:true,slot\}\)/);
 assert.match(workflow,/wrangler queues create freegames-catalog-refresh/);
});
test("one cron tick queues all 6 sources at identical scheduled instant",async()=>{
 const batches=[];
 const env={FG_REFRESH_QUEUE:{async sendBatch(messages){batches.push(messages)}}};
 await worker.scheduled({cron,scheduledTime:Date.parse("2026-11-18T17:00:00Z")},env,{});
 assert.equal(batches.length,1);
 assert.equal(batches[0].length,6);
 assert.deepEqual(batches[0].map(x=>x.body.source),CONFIG.SOURCES);
 assert.deepEqual(new Set(batches[0].map(x=>x.body.slot)),
  new Set(["2026-11-18T17:00:00.000Z"]));
});
test("invalid source and expired queue jobs never trigger a scan",async()=>{
 const acked=[],retried=[];
 const mk=body=>({body,ack(){acked.push(body)},retry(){retried.push(body)}});
 const messages=[
  mk({source:"UNKNOWN",slot:"2026-11-18T17:00:00.000Z"}),
  mk({source:"STEAM",slot:"2020-11-18T17:00:00.000Z"})
 ];
 await worker.queue({queue:"freegames-catalog-refresh",messages},{},{});
 assert.equal(acked.length,2);
 assert.equal(retried.length,0);
});
