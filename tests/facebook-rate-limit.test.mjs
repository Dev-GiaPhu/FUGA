import test from "node:test";
import assert from "node:assert/strict";
import {graphPost} from "../src/facebook/publisher.js";
import {pagePostStatus} from "../src/facebook/status.js";
import worker from "../src/index.js";

class KV {
  constructor(){this.data=new Map()}
  async get(k){return this.data.get(k)??null}
  async put(k,v){this.data.set(k,String(v))}
}
test("new Facebook posts are globally limited to one per 60 minutes even across different endpoints",async()=>{
 const store=new KV(),env={FG_POSTS:store,PAGE_ACCESS_TOKEN:"TEST"};
 let count=0;
 const original=globalThis.fetch;
 globalThis.fetch=async()=>{count++;return new Response(JSON.stringify({id:"posted_123"}),{status:200})};
 try {
   await graphPost("/123/feed",{message:"one",published:"true"},env);
   await assert.rejects(()=>graphPost("/123/photos",{caption:"two",url:"https://example.test/image.jpg",published:"true"},env),/60 phút/);
   assert.equal(count,1);
   const status=await pagePostStatus(env);
   assert.equal(status.ok,true);
   assert.equal(typeof status.weeklyAsset, "object"); // null is an object before first weekly publish
   assert.ok(status.lastPublishAttempt);
   assert.deepEqual(status.weeklySchedule,["Chủ nhật 18:05 VN","Chủ nhật 19:05 VN"]);
 }finally{globalThis.fetch=original}
});
test("deployment has no automatic Facebook publishing route",async()=>{
 const routes=[new Request("https://fgua.test/health")];
 const env={FG_POSTS:new KV(),FG_CATALOG:new KV()};
 for(const request of routes){
   const response=await worker.fetch(request,env,{});
   assert.equal(response.status,200);
 }
 assert.equal(await env.FG_POSTS.get("facebook:last-create-attempt:v1"),null);
});
