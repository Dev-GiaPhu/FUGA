import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeCore} from '../core.mjs';
import {webHandle} from '../worker-adapters.mjs';
test('Free workspace: compact bootstrap, admin-only ledger, current missions and imported assets',async()=>{
 const db=new DatabaseSync(':memory:'),origin='https://platform-preview.fgassets.id.vn';
 const app=makeCore({db,origin,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null,freeMode:true,syncEnabled:true,backupEnabled:true,requireAdminMfa:false,autoPublishSheet:true,sheetFetch:async()=>[{title:'Asset from sheet',category:'3D',url:'https://assetstore.unity.com/packages/model-123'}]});
 app.createUser('member@workspace.test','Member','password-member-123');const aid=app.createUser('admin@workspace.test','Admin','password-admin-123','admin');
 const call=(path,b,c)=>webHandle(app,new Request(origin+'/api/'+path,{...(b===undefined?{}:{method:'POST',body:JSON.stringify(b)}),headers:{...(b===undefined?{}:{Origin:origin,'Content-Type':'application/json'}),...(c?{Cookie:c}:{})}}));
 async function login(email,password){const r=await call('login',{email,password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 try{
 const member=await login('member@workspace.test','password-member-123'),admin=await login('admin@workspace.test','password-admin-123');
 const compact=await(await call('bootstrap?view=compact',undefined,member)).json();assert.equal(compact.freeMode,true);assert.equal(compact.commerceEnabled,false);assert.equal(compact.syncEnabled,true);assert.equal(compact.scannerAvailable,false);assert.ok(!Object.hasOwn(compact,'products')&&!Object.hasOwn(compact,'quiz'));assert.ok(Array.isArray((await(await call('bootstrap')).json()).products));
 assert.equal((await call('admin/ledger',undefined,member)).status,403);assert.equal((await call('admin/ledger')).status,401);
 await app.syncAssets(aid);const projects=(await(await call('me',undefined,admin)).json()).projects;assert.equal(projects[0].sheetImported,1);
 await call('checkin',{},member);const id='10000000-0000-4000-8000-000000000001';let v=await(await call('skill-arcade/start',{game:'overclock',id},member)).json();
 for(const chip of [4,7,10])v=await(await call('skill-arcade/move',{id,moves:v.round.moves,index:v.round.board.values.indexOf(chip)},member)).json();
 assert.equal(v.round.reward,12);const missions=await(await call('rewards/missions',undefined,member)).json();assert.ok(missions.items.find(x=>x.id==='quiz').complete);assert.ok(missions.items.find(x=>x.id==='memory').complete);
 const result=await(await call('admin/ledger?q=member&direction=debit',undefined,admin)).json();assert.equal(result.total,1);assert.equal(result.debited,5);assert.equal(result.items[0].reason,'arcade_entry');
 assert.equal((await call('admin/ledger?direction=bad',undefined,admin)).status,400);assert.equal((await call('notifications?filter=bad',undefined,member)).status,400);
 const notes=await(await call('notifications?filter=unread',undefined,member)).json();assert.equal(notes.unread,0);assert.deepEqual(notes.items,[]);assert.equal(notes.next,null);
 }finally{app.close()}
});
