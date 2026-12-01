import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Admin khóa/mở và thu hồi session; bảo vệ admin, giữ dữ liệu và cấm người thường',async()=>{const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,secure:true,provider:null,google:null,mailer:null,requireAdminMfa:false,mediaProvider:null,settlementProvider:null});
 const owner=app.createUser('admin@example.test','Admin','password-admin-123','admin'),uid=app.createUser('member@example.test','Member','password-member-123');
 const call=(p,b,c)=>webHandle(app,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function login(email,password){const r=await call('login',{email,password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 try{const admin=await login('admin@example.test','password-admin-123'),user=await login('member@example.test','password-member-123');
 assert.equal((await call('checkin',{},user)).status,200);assert.equal((await call('admin/users',undefined,user)).status,403);
 const users=await (await call('admin/users?q=member',undefined,admin)).json();assert.equal(users.users.length,1);assert.equal(users.users[0].email,'member@example.test');assert.equal(users.users[0].password,undefined);
 const change={user_id:uid,action:'suspend',reason:'Test moderation'};
 assert.equal((await call('admin/users/moderate',change,user)).status,403);assert.equal((await call('admin/users/moderate',{...change,user_id:owner},admin)).status,403);
 assert.equal((await call('admin/users/moderate',change,admin)).status,200);assert.equal((await call('me',undefined,user)).status,401);
 assert.equal((await call('login',{email:'member@example.test',password:'password-member-123'})).status,403);
 assert.equal((await call('admin/users/moderate',{...change,action:'restore'},admin)).status,200);const newCookie=await login('member@example.test','password-member-123');assert.equal((await (await call('me',undefined,newCookie)).json()).me.points,10);assert.equal((await call('me',undefined,user)).status,401);
 assert.equal((await call('admin/users/moderate',{...change,action:'revoke'},admin)).status,200);assert.equal((await call('me',undefined,newCookie)).status,401);assert.equal(db.prepare('SELECT count(*) n FROM moderation_history').get().n,3);
 }finally{app.close()}});
