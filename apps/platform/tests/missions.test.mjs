import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Nhiệm vụ xác minh server, nhận một lần, chính sách Admin và lịch tháng',async()=>{const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false});const uid=app.createUser('member@missions.test','Member','password-member-123');app.createUser('admin@missions.test','Admin','password-admin-123','admin');
 const call=(p,b,c)=>webHandle(app,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function login(email,password){const r=await call('login',{email,password});return r.headers.get('set-cookie').split(';')[0]}
 try{const member=await login('member@missions.test','password-member-123'),admin=await login('admin@missions.test','password-admin-123');
 assert.equal((await call('rewards/mission-claim',{id:'quiz',policy:0,points:999},member)).status,409);
 const settings={base:0,quiz:4,memory:0,profile:10};assert.equal((await call('admin/missions',settings,member)).status,403);assert.equal((await call('admin/missions',settings,admin)).status,200);
 assert.equal((await call('arcade',{answers:[0,0,0]},member)).status,200);assert.equal((await call('rewards/mission-claim',{id:'quiz',policy:0},member)).status,409);
 const claims=await Promise.all([call('rewards/mission-claim',{id:'quiz',policy:1,points:999},member),call('rewards/mission-claim',{id:'quiz',policy:1},member)]);assert.deepEqual(claims.map(r=>r.status).sort(),[200,409]);assert.equal((await (await call('me',undefined,member)).json()).me.points,4);
 assert.equal((await call('rewards/mission-claim',{id:'memory',policy:1},member)).status,409);
 assert.equal((await call('checkin',{},member)).status,200);const calendar=await (await call('rewards/calendar',undefined,member)).json();assert.equal(calendar.days.length,1);assert.equal(calendar.total,10);assert.equal(calendar.days[0].day,calendar.today);
 assert.equal((await call('rewards/calendar?month=2099-12',undefined,member)).status,400);
 assert.equal((await call('rewards/mission-claim',{id:'profile',policy:1},member)).status,409);
 db.prepare('UPDATE users SET bio=?,skills=? WHERE id=?').run('Tôi phát triển game với Unity','C#, Unity',uid);db.prepare('INSERT INTO verified_emails VALUES(?,?)').run(uid,Date.now());assert.equal((await call('rewards/mission-claim',{id:'profile',policy:1},member)).status,200);assert.equal((await call('rewards/mission-claim',{id:'profile',policy:1},member)).status,409);
 }finally{app.close()}
});