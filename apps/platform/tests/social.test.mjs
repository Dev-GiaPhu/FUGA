import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeApp} from '../server.mjs';
import {streak} from '../social.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('streak liên tục qua giao tháng và giữ chuỗi hôm qua',()=>{
 assert.deepEqual(streak(['2026-11-29','2026-11-30','2026-12-01','2026-12-01'],'2026-12-01'),{current:3,best:3,total:3});
 assert.deepEqual(streak(['2026-11-29','2026-11-30'],'2026-12-01'),{current:2,best:2,total:2});
 assert.deepEqual(streak(['2026-11-25','2026-11-26','2026-11-29'],'2026-12-01'),{current:0,best:2,total:3});
});
test('wishlist, bookmarks, team membership and privacy through HTTP',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fg-social-')),origin='http://127.0.0.1:18794';
 const app=makeApp({path:':memory:',secure:false,origin,storageDirectory:dir,provider:null});
 async function call(path,data,cookie){const r=await fetch(origin+'/api/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 try{
  app.createUser('admin@social.test','Admin','admin-strong-password','admin');
  await new Promise(r=>app.server.listen(18794,'127.0.0.1',r));
  const a=(await call('login',{email:'admin@social.test',password:'admin-strong-password'})).cookie;
  const owner=(await call('register',{email:'owner@social.test',name:'Owner',password:'owner-strong-password'})).cookie;
  const member=(await call('register',{email:'member@social.test',name:'Member',password:'member-strong-password'})).cookie;
  const other=(await call('register',{email:'other@social.test',name:'Other',password:'other-strong-password'})).cookie;
  assert.equal((await call('social')).status,401);
  const product=(await call('products',{kind:'game',title:'Test',description:'Test',category:'Puzzle',engine:'Unity',platform:'PC',version:'1',license:'Owned',url:'https://example.test/game',price:0,rights:true},owner)).data.id;
  assert.equal((await call('social/wishlist',{id:product,saved:true},member)).status,404);
  assert.equal((await call('admin/product',{id:product,status:'published'},a)).status,200);
  for(let i=0;i<2;i++)assert.equal((await call('social/wishlist',{id:product,saved:true},member)).status,200);
  assert.deepEqual((await call('social',undefined,member)).data.wishlist,[product]);
  assert.deepEqual((await call('social',undefined,owner)).data.wishlist,[]);
  assert.equal((await call('social/wishlist',{id:product,saved:false},member)).status,200);
  const post=(await call('posts',{title:'Devlog',body:'Text',category:'Devlog'},owner)).data.id;
  assert.equal((await call('social/bookmark',{id:post,saved:true},member)).status,200);
  assert.deepEqual((await call('social',undefined,member)).data.bookmarks,[post]);
  assert.deepEqual((await call('social',undefined,other)).data.bookmarks,[]);
  const team=(await call('teams/create',{name:'Team',description:'Game project'},owner)).data.id;
  const memberId=(await call('me',undefined,member)).data.me.id;
  assert.equal((await call('teams/request',{team_id:team},member)).status,201);
  assert.equal((await call('teams/request',{team_id:team},member)).status,409);
  assert.equal((await call('teams/review',{team_id:team,user_id:memberId,accept:true},other)).status,403);
  assert.deepEqual((await call('social',undefined,other)).data.teams[0].requests,[]);
  assert.equal((await call('social',undefined,owner)).data.teams[0].requests[0].id,memberId);
  assert.equal((await call('teams/review',{team_id:team,user_id:memberId,accept:true},owner)).status,200);
  assert.equal((await call('social',undefined,member)).data.teams[0].members,2);
  assert.equal((await call('social',undefined,member)).data.teams[0].membership,'active');
  assert.deepEqual((await call('social',undefined,other)).data.teams[0].roster,[]);
  assert.equal((await call('teams/leave',{team_id:team},owner)).status,409);
  assert.equal((await call('teams/leave',{team_id:team},member)).status,200);
  assert.equal((await call('social',undefined,owner)).data.teams[0].members,1);
  assert.equal((await call('checkin',{},member)).status,200);
  assert.deepEqual((await call('social',undefined,member)).data.streak,{current:1,best:1,total:1});
 }finally{if(app.server.listening)await new Promise(r=>app.server.close(r));app.close();rmSync(dir,{recursive:true,force:true})}
});
