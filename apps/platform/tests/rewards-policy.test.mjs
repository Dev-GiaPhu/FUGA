import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {makeApp} from '../server.mjs';
test('Chính sách điểm: RBAC, revision, thưởng chuỗi và sổ cái nguyên tử',async()=>{
 const origin='http://127.0.0.1:8788';
 const app=makeApp({path:':memory:',origin,secure:false,requireAdminMfa:false,provider:null,mailer:null,mediaProvider:null,settlementProvider:null});
 const adminId=app.createUser('reward-admin@example.test','Admin','reward-admin-pass-123','admin');
 const userId=app.createUser('reward-user@example.test','User','reward-user-pass-123');
 app.server.listen(0,'127.0.0.1');await once(app.server,'listening');
 const root='http://127.0.0.1:'+app.server.address().port;
 const call=(p,b,cookie)=>fetch(root+'/api/'+p,b===undefined?{headers:cookie?{Cookie:cookie}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(b)});
 async function login(email,password){const response=await call('login',{email,password});assert.equal(response.status,200);return response.headers.get('set-cookie').split(';')[0]}
 try{
  const admin=await login('reward-admin@example.test','reward-admin-pass-123'),user=await login('reward-user@example.test','reward-user-pass-123');
  const before=await (await call('me',undefined,user)).json();
  assert.deepEqual(before.rewardPolicy,{id:0,value:{checkin:10,quest:5,streakEvery:7,streakBonus:0}});
  const next={base:0,checkin:25,quest:7,streakEvery:2,streakBonus:3};
  assert.equal((await call('admin/rewards',next,user)).status,403);
  assert.equal((await call('admin/rewards',{...next,checkin:0},admin)).status,400);
  const changed=await call('admin/rewards',next,admin);assert.equal(changed.status,200);
  const policy=await changed.json();assert.equal(policy.id,1);
  assert.equal((await call('admin/rewards',next,admin)).status,409);
  assert.equal((await call('checkin',{base:0},user)).status,409);
  const yesterday=new Date(Date.parse(before.day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  app.db.prepare('INSERT INTO ledger(user_id,amount,reason,ref,created) VALUES(?,?,?,?,?)').run(userId,10,'checkin',yesterday,new Date().toISOString());
  const [a,b]=await Promise.all([call('checkin',{base:1,amount:999999},user),call('checkin',{base:1},user)]);
  assert.deepEqual([a.status,b.status].sort(),[200,409]);
  const received=await (a.status===200?a:b).json();assert.equal(received.points,38);assert.equal(received.bonus,3);
  assert.equal((await call('quest',{base:1},user)).status,200);
  assert.equal((await call('quest',{base:1},user)).status,409);
  const after=await (await call('me',undefined,user)).json();assert.equal(after.me.points,45);
  assert.equal(after.ledger.filter(x=>x.reason==='streak_bonus').length,1);
  assert.equal(app.db.prepare("SELECT count(*) n FROM audit WHERE actor=? AND action='rewards.publish'").get(adminId).n,1);
 }finally{await new Promise(resolve=>app.server.close(resolve));app.close()}
});
