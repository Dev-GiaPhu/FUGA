import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {generateKeyPairSync} from 'node:crypto';
import sheetSeed from '../asset-seed.json' with {type:'json'};
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

// Chạy mô phỏng runtime Cloudflare thật trên máy CI, không deploy, không dùng secrets.
const directory=mkdtempSync(join(tmpdir(),'fg-workerd-'));
const origin='http://127.0.0.1:8789';
const testConfig='.wrangler-local-test-'+process.pid+'.json';
const conf=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8'));conf.vars={...conf.vars,FG_LOCAL_SHEET_FIXTURE:'yes',FG_SHEET_ID:'fixture-sheet-1234567890',FG_SHEETS_SERVICE_EMAIL:'fixture@example.test',FG_SHEETS_PRIVATE_KEY:generateKeyPairSync('rsa',{modulusLength:2048}).privateKey.export({format:'pem',type:'pkcs8'}).toString()};conf.r2_buckets=[{binding:'BUILDS',bucket_name:'test-builds'},{binding:'BACKUPS',bucket_name:'test-backups'}];writeFileSync(testConfig,JSON.stringify(conf),{flag:'wx'});
const child=spawn('node_modules/.bin/wrangler',['dev','--config',testConfig,'--local','--ip','127.0.0.1','--port','8789','--persist-to',directory,'--var','FG_ORIGIN:'+origin,'--var','FG_BACKUP_ENABLED:yes','--var','FG_BACKUP_KEY:'+'a'.repeat(64),'--var','FG_BOOTSTRAP_KEY:'+'b'.repeat(64)],{stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'}});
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
 // Bảo vệ endpoint backup, kiểm tra alarm thật trong workerd local qua Admin MFA.
 assert.equal((await fetch(origin+'/internal/backup',{method:'POST'})).status,404);
 const init=await fetch(origin+'/api/setup/admin',{method:'POST',headers:{Authorization:'Bearer '+'b'.repeat(64),'Content-Type':'application/json'},body:JSON.stringify({email:'backup-admin@example.test',password:'local-backup-admin-123'})});
 assert.equal(init.status,201,await init.clone().text());const keys=await init.json();
 const {totp}=await import('../mfa.mjs');
 const login=await call('login',{email:'backup-admin@example.test',password:'local-backup-admin-123',otp:totp(keys.secret,Math.floor(Date.now()/30000))});
 assert.equal(login.status,200,await login.clone().text());
 const adminCookie=login.headers.get('set-cookie').split(';')[0];
 const catalog=await (await call('catalog?kind=asset')).json();assert.equal(catalog.total,sheetSeed.items.length,'Seed Asset thật trong workerd');
 const sync=await call('admin/sync-assets',{},adminCookie);assert.equal(sync.status,200,await sync.clone().text());assert.equal((await sync.json()).unchanged,sheetSeed.items.length);const after=await (await call('catalog?kind=asset')).json();assert.equal(after.total,sheetSeed.items.length);
 let completed=false;
 for(let i=0;i<30;i++){const r=await call('admin/dashboard',undefined,adminCookie);assert.equal(r.status,200);const d=await r.json();if(d.backup.length){assert.equal(d.backup[0].state,'ok');completed=true;break}await sleep(250)}
 assert.ok(completed,'Durable Object alarm không lưu kết quả backup.');
 console.log('PASS: workerd, Durable Object SQLite, session, giao dịch điểm, RBAC, alarm backup mã hóa.');
}finally{
 if(!exited){child.kill('SIGTERM');for(let i=0;i<10&&!exited;i++)await sleep(200);if(!exited)child.kill('SIGKILL')}
 rmSync(directory,{recursive:true,force:true});rmSync(testConfig,{force:true});
}
