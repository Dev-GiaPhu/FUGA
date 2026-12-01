import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeApp} from '../server.mjs';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('arcade timers, replay protection, owner scope and zero wallet impact',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'fg-activities-')),origin='http://127.0.0.1:18795';let now=10000;
 const app=makeApp({path:':memory:',secure:false,origin,storageDirectory:dir,activityClock:()=>now,provider:null});
 async function call(path,data,cookie){const r=await fetch(origin+'/api/'+path,{method:data===undefined?'GET':'POST',headers:{...(cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{Origin:origin,'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]}}
 try{await new Promise(r=>app.server.listen(18795,'127.0.0.1',r));const a=(await call('register',{email:'a@arcade.test',name:'A',password:'strong-password-a'})).cookie,b=(await call('register',{email:'b@arcade.test',name:'B',password:'strong-password-b'})).cookie;
 const play=(kind,action,cookie=a)=>call('activities/play',{kind,action,score:9999,now:999999},cookie);
 assert.equal((await call('activities')).status,401);assert.equal((await play('fish','cast')).data.phase,'reel');assert.equal((await play('fish','reel')).status,409);assert.equal((await play('fish','reel',b)).status,409);now+=3000;assert.equal((await play('fish','reel')).data.score,1);assert.equal((await play('fish','reel')).status,409);
 await play('fish','cast');now+=9000;assert.equal((await play('fish','reel')).status,409);assert.equal((await play('fish','cast')).status,200);
 assert.equal((await play('mine','strike')).data.phase,'collect');now+=2000;assert.equal((await play('mine','collect')).data.score,1);
 assert.equal((await play('farm','plant')).data.phase,'water');now+=2000;assert.equal((await play('farm','water')).data.phase,'harvest');assert.equal((await play('farm','harvest')).status,409);now+=3000;assert.equal((await play('farm','harvest')).data.score,1);
 assert.equal((await call('me',undefined,a)).data.me.points,0);assert.equal((await call('activities',undefined,b)).data.every(x=>x.score===0),true);
 }finally{if(app.server.listening)await new Promise(r=>app.server.close(r));app.close();rmSync(dir,{recursive:true,force:true})}
});
