import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import worker from "../src/index.js";
import {siteHTML} from "../src/website/render.js";
import {SEASON_MONTHS,seasonForMonth,vietnamMonth,seasonAt,syncSeason} from "../public/js/seasons.js";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const seasons=["spring","summer","autumn","winter"];

test("Vietnam-season mapping covers every calendar month with winter Nov-Jan",()=>{
 for(const [name,months] of Object.entries(SEASON_MONTHS)){
   for(const month of months)assert.equal(seasonForMonth(month),name,month+" -> "+name);
 }
 assert.deepEqual(Object.values(SEASON_MONTHS).flat().sort((a,b)=>a-b),
   Array.from({length:12},(_,i)=>i+1));
 assert.throws(()=>seasonForMonth(0),RangeError);
 assert.throws(()=>seasonForMonth(13),RangeError);
 assert.equal(seasonAt(new Date("2026-11-17T09:00:00Z")),"winter");
});

test("real clock uses Vietnam UTC+7, not browser timezone, including 00:00 season changes",()=>{
 assert.equal(vietnamMonth(new Date("2026-10-31T16:59:59Z")),10);
 assert.equal(vietnamMonth(new Date("2026-10-31T17:00:00Z")),11);
 assert.equal(seasonAt(new Date("2026-10-31T16:59:59Z")),"autumn");
 assert.equal(seasonAt(new Date("2026-10-31T17:00:00Z")),"winter");
 assert.equal(seasonAt(new Date("2027-01-31T16:59:59Z")),"winter");
 assert.equal(seasonAt(new Date("2027-01-31T17:00:00Z")),"spring");
 assert.equal(seasonAt(new Date("2027-04-30T17:00:00Z")),"summer");
 assert.equal(seasonAt(new Date("2027-07-31T17:00:00Z")),"autumn");
});

test("season synchronization changes only the season attribute, preserving theme",()=>{
 const root={dataset:{theme:"light",season:"autumn"}};
 assert.equal(syncSeason(new Date("2026-11-17T00:00:00Z"),root),"winter");
 assert.deepEqual(root.dataset,{theme:"light",season:"winter"});
 assert.equal(syncSeason(new Date("2027-02-02T00:00:00Z"),root),"spring");
 assert.equal(root.dataset.theme,"light");
});

test("all eight custom cursors are self-hosted original SVG with distinct seasonal decoration",()=>{
 const styles=read("public/css/seasons.css");
 const paths=new Set();
 for(const season of seasons){
  const arrow=read("public/cursors/"+season+".svg");
  const hand=read("public/cursors/"+season+"-pointer.svg");
  for(const [kind,svg] of [["arrow",arrow],["pointer",hand]]){
   assert.match(svg,/<svg\b[^>]*width="48"[^>]*height="48"/);
   assert.match(svg,/<title>Con trỏ FreeGames mùa /);
   assert.match(svg,/<path\b/);
   assert.doesNotMatch(svg,/<script\b|<foreignObject\b|onload=|<image\b/i);
   assert.ok(svg.length<2500);
   assert.match(styles,new RegExp("/cursors/"+season+(kind==="pointer"?"-pointer":"")+"\\.svg"));
   paths.add("/cursors/"+season+(kind==="pointer"?"-pointer":"")+".svg");
  }
  assert.notEqual(arrow,hand,season+" arrow and interactive cursor must differ");
 }
 assert.equal(paths.size,8);
 const icons=seasons.map(x=>read("public/cursors/"+x+".svg"));
 assert.equal(new Set(icons).size,4);
 assert.ok(!/https?:\/\//.test(styles),"No third-party cursor/font CDN");
});

test("custom cursors are for fine mouse pointers, with native text/high-contrast fallback",()=>{
 const styles=read("public/css/seasons.css");
 const app=read("public/app.js");
 const setup=read("public/js/theme-init.js");
 const clock=read("public/js/seasons.js");
 assert.match(styles,/@media \(hover:hover\) and \(pointer:fine\)/);
 assert.match(styles,/@media \(forced-colors:active\)/);
 assert.match(styles,/cursor:text!important/);
 assert.match(styles,/cursor:var\(--fg-cursor-click\)!important/);
 assert.match(styles,/html\[data-theme="dark"\]\[data-season="winter"\]/);
 assert.match(styles,/html\[data-season="spring"\]/);
 assert.match(app,/startSeasonClock\(\)/);
 assert.match(setup,/Asia\/Ho_Chi_Minh/);
 assert.match(setup,/dataset\.season=season/);
 assert.match(clock,/setInterval\(refresh,60\*1000\)/);
 assert.ok(read("public/app.css").includes('@import url("/css/seasons.css")'));
 assert.ok(siteHTML().includes('/js/theme-init.js'));
});

test("Worker serves 8 seasonal cursor assets without exposing other file paths",async()=>{
 const visited=[];
 const env={ASSETS:{fetch:request=>{
  const path=new URL(request.url).pathname;
  visited.push(path);
  return new Response(read("public"+path),{
   status:200,headers:{"Content-Type":"image/svg+xml"}
  });
 }}};
 for(const season of seasons){
  for(const ending of ["","-pointer"]){
   const path="/cursors/"+season+ending+".svg";
   const response=await worker.fetch(new Request("https://freegames.fgassets.id.vn"+path),env,{});
   assert.equal(response.status,200,path);
   assert.match(response.headers.get("cache-control")||"",/no-cache/);
   assert.match(await response.text(),/<svg/);
  }
 }
 assert.equal(visited.length,8);
});
