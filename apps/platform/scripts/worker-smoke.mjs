import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// Chạy mô phỏng runtime Cloudflare thật trên máy CI, không deploy, không dùng secrets.
const directory=mkdtempSync(join(tmpdir(),'fg-workerd-'));
const origin='http://127.0.0.1:8789';
const child=spawn('node_modules/.bin/wrangler',['dev','--local','--ip','127.0.0.1','--port','8789','--persist-to',directory,'--var','FG_ORIGIN:'+origin],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
let exited=false;
child.on('exit',()=>{exited=true});
child.on('error',error=>{exited=true;console.error(error)});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try{
 let boot;
 for(let i=0;i<90;i++){
  if(exited)throw Error('Wrangler đã dừng trước khi Worker sẵn sàng.');
  try{const r=await fetch(origin+'/api/bootstrap',{signal:AbortSignal.timeout(2000)});if(r.ok){boot=await r.json();break}}catch{}
  await sleep(1000);
 }
 assert.ok(boot,'Worker không khởi động hoặc Durable Object không phản hồi.');
 assert.equal(boot.version,JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version);
 const call=(path,data,cookie)=>fetch(origin+'/api/'+path,data===undefined?{headers:cookie?{Cookie:cookie}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(data)});
 const register=await call('register',{name:'CI Worker',email:'ci-worker@example.test',password:'ci-test-password-123'});
 assert.equal(register.status,201,await register.clone().text());
 const cookie=register.headers.get('set-cookie')?.split(';')[0];
 assert.match(cookie||'',/^fg_session=/);
 assert.equal((await call('checkin',{},cookie)).status,200);
 assert.equal((await call('checkin',{},cookie)).status,409);
 assert.equal((await call('admin/dashboard',undefined,cookie)).status,403);
 assert.equal((await (await call('me',undefined,cookie)).json()).me.points,10);
 assert.equal((await fetch(origin+'/')).status,200);
 console.log('PASS: workerd, Durable Object SQLite, session, giao dịch điểm và RBAC.');
}finally{
 if(!exited){child.kill('SIGTERM');for(let i=0;i<10&&!exited;i++)await sleep(200);if(!exited)child.kill('SIGKILL')}
 rmSync(directory,{recursive:true,force:true});
}
