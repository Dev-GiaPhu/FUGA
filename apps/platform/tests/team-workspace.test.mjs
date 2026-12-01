import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Đội nhóm: dữ liệu riêng, tuyển dụng, phân công, revision và thu hồi quyền khi rời đội',async()=>{const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null});const owner=app.createUser('owner@team.test','Owner','password-owner-123'),member=app.createUser('member@team.test','Member','password-member-123');app.createUser('outside@team.test','Outside','password-outside-123');
 const call=(p,b,c)=>webHandle(app,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function login(email,password){return (await call('login',{email,password})).headers.get('set-cookie').split(';')[0]}
 try{const o=await login('owner@team.test','password-owner-123'),m=await login('member@team.test','password-member-123'),x=await login('outside@team.test','password-outside-123');
 const id=(await (await call('teams/create',{name:'Unity team',description:'Game indie'},o)).json()).id;const change=(b,c=o)=>call('teams/workspace',{team_id:id,...b},c);
 const settings={action:'settings',revision:0,name:'Unity team',description:'Game indie',roles:'C#',engine:'Unity',project_url:'https://example.test/private',recruiting:true};
 assert.equal((await change(settings)).status,200);assert.equal((await change(settings)).status,409);
 assert.equal((await call('teams/request',{team_id:id},m)).status,201);assert.equal((await (await call('teams/'+id,undefined,m)).json()).project_url,null);
 assert.equal((await call('teams/review',{team_id:id,user_id:member,accept:true},o)).status,200);
 assert.equal((await (await call('teams/'+id,undefined,m)).json()).project_url,'https://example.test/private');
 const task={action:'task_create',title:'Build',description:'Test',state:'todo',assignee:member,due:'2026-12-15'};assert.equal((await change(task,x)).status,403);assert.equal((await change(task)).status,200);
 let d=await (await call('teams/'+id,undefined,m)).json();const t=d.tasks[0];assert.equal((await change({...task,action:'task_edit',task_id:t.id,revision:0,state:'done'},m)).status,200);assert.equal((await change({...task,action:'task_edit',task_id:t.id,revision:0},m)).status,409);
 assert.equal((await change({action:'update',body:'Bản build đã xong'},m)).status,200);assert.deepEqual((await (await call('teams/'+id,undefined,x)).json()).tasks,[]);
 assert.equal((await change({...settings,revision:1,recruiting:false})).status,200);assert.equal((await call('teams/request',{team_id:id},x)).status,409);assert.equal((await call('teams/leave',{team_id:id},m)).status,200);assert.equal((await change({action:'update',body:'Không còn quyền'},m)).status,403);
 d=await (await call('teams/'+id,undefined,o)).json();assert.equal(d.tasks[0].assignee,null);assert.equal(d.tasks[0].state,'done');assert.equal(d.updates.length,1);assert.equal(d.team.owner_id,owner);
 }finally{app.close()}
});