import {ensureMaintenanceAlarm,runMaintenance} from './maintenance.mjs';
import {storageSettings,supabaseBucket} from './supabase-storage.mjs';
import {r2MultipartStorage} from './multipart.mjs';
import {DurableObject} from 'cloudflare:workers';
import {timingSafeEqual} from 'node:crypto';
import {themeCss} from './ecosystem-theme.mjs';
import {makeCore} from './core.mjs';
import {r2Images} from './image-storage-r2.mjs';
import {googleProvider} from './google-auth.mjs';
import {snapshot,archiveSnapshot} from './backup.mjs';
import pkg from './package.json' with {type:'json'};
import sheetSeed from './asset-seed.json' with {type:'json'};
import {makeSheetFetch} from './sheets.mjs';
import {payosProvider} from './payment.mjs';
import {mailProvider} from './identity.mjs';
import {streamProvider} from './media.mjs';
import {payoutProvider} from './finance.mjs';
import {durableDatabase,webHandle,r2Storage,remoteScanner,workerUploadMax} from './worker-adapters.mjs';
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
// Fixture exclusively used by isolated local workerd integration test.
async function localSheetFixture(raw,options){const u=new URL(raw);if(u.hostname==='oauth2.googleapis.com'){if(!String(options.body).includes('assertion='))return Response.json({error:'bad assertion'},{status:400});return Response.json({access_token:'fixture',expires_in:3600});}
 const properties={title:'Assets Game',gridProperties:{rowCount:1013,columnCount:27}},ranges=u.searchParams.getAll('ranges');let data;
 if(ranges[0]==="'Assets Game'!1:1")data=[{rowData:[{values:['STT','Loại Asset','NGUỒN CHÍNH THỨC','','','HÌNH ẢNH','','','',''].map(formattedValue=>({formattedValue}))}]}];
 else if(ranges[0]==="'Assets Game'!F2:F2")data=[{rowData:[{values:[{userEnteredValue:{formulaValue:'=IMAGE(J2;1)'}}]}]}];
 else{const first=Number(ranges[0].match(/B(\d+)/)[1]);data=[1,2,9].map(startColumn=>({startColumn,startRow:first-1,rowData:first===2?sheetSeed.items.map(x=>({values:[startColumn===1?{formattedValue:x.category}:startColumn===2?{formattedValue:x.title,hyperlink:x.url}:{formattedValue:x.cover||''}]})):[]}));}
 return Response.json({sheets:[{properties,data}]});
}
// Một DO giữ các giao dịch toàn vẹn trong bản đầu. Không public bucket hoặc DO.
export class PlatformDatabase extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.env=env;const origin=env.FG_ORIGIN;const db=durableDatabase(ctx.storage.sql);const local=origin==='http://127.0.0.1:8789'&&!!env.BUILDS&&!!env.BACKUPS;const s=local?null:storageSettings(env);this.builds=local?env.BUILDS:supabaseBucket(s,s.builds);this.backups=local?env.BACKUPS:supabaseBucket(s,s.backups);this.core=makeCore({db,transaction:fn=>ctx.storage.transactionSync(fn),origin,secure:origin.startsWith('https:'),trustTunnel:true,requireAdminMfa:true,persistentRateLimits:true,maxBuildBytes:workerUploadMax,requireVerified:true,provider:payosProvider(env),mediaProvider:streamProvider(env),mediaMaxPerUser:Number(env.FG_STREAM_USER_LIMIT||5),mediaMaxTotal:Number(env.FG_STREAM_TOTAL_LIMIT||100),mailer:mailProvider(env),google:googleProvider(env),sheetFetch:makeSheetFetch(env,local&&env.FG_LOCAL_SHEET_FIXTURE==='yes'?localSheetFixture:fetch),autoPublishSheet:true,sheetSeed:local&&env.FG_LOCAL_SHEET_FIXTURE!=='yes'?null:sheetSeed,freeMode:!local,syncEnabled:env.FG_SYNC_ENABLED==='yes',backupEnabled:env.FG_BACKUP_ENABLED==='yes',scannerAvailable:!!(env.FG_SCANNER_URL&&env.FG_SCANNER_TOKEN),feeBps:env.FG_FEE_BPS===undefined?null:Number(env.FG_FEE_BPS),payoutEnabled:false,settlementProvider:payoutProvider(env),financeKey:env.FG_FINANCE_KEY,storageFactory:()=>r2Storage(this.builds),imageStorage:r2Images(this.builds),multipartStorage:local?r2MultipartStorage(this.builds):null,scanner:remoteScanner(this.builds,env),staticFile:()=>{throw Error('Static assets do Worker phục vụ.')}})}
 async alarm(){await runMaintenance({storage:this.ctx.storage,env:this.env,db:this.core.db,invoke:path=>this.fetch(new Request('https://internal.invalid'+path,{method:'POST'})),log:()=>console.error('Tác vụ định kỳ Platform chưa hoàn tất; sẽ thử lại.')})}
 async fetch(request){const path=new URL(request.url).pathname;
 if(!path.startsWith('/internal/')){try{await ensureMaintenanceAlarm(this.ctx.storage,this.env)}catch{console.error('Chưa đặt được alarm; thử lại khi có request.');}}
 if(path==='/internal/backup'){
 if(request.method!=='POST'||this.env.FG_BACKUP_ENABLED!=='yes'||!this.backups)return json({error:'Backup chưa bật.'},503);
 // Không có route public đến đây. Durable Object alarm gọi nội bộ.
 if(this.backingUp)return json({error:'Đang sao lưu.'},409);this.backingUp=true;
 const db=this.core.db;
 try{const data=snapshot(db,fn=>this.ctx.storage.transactionSync(fn),{origin:this.env.FG_ORIGIN,version:pkg.version});const result=await archiveSnapshot(data,{source:this.builds,target:this.backups,key:this.env.FG_BACKUP_KEY});db.prepare('INSERT INTO backup_runs(created,state,detail) VALUES(?,?,?)').run(new Date().toISOString(),'ok',JSON.stringify(result));return json({ok:true})}
 catch(e){db.prepare('INSERT INTO backup_runs(created,state,detail) VALUES(?,?,?)').run(new Date().toISOString(),'failed',JSON.stringify({message:'Sao lưu thất bại; kiểm tra kho, dung lượng và cấu hình.'}));console.error('Backup không hoàn tất.');return json({error:'Không thể sao lưu.'},503)}
 finally{this.backingUp=false}
}if(path==='/internal/sync'){if(request.method!=='POST'||this.env.FG_SYNC_ENABLED!=='yes')return json({error:'Đồng bộ chưa bật.'},503);const owner=this.core.db.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get();if(!owner)return json({skipped:true});await this.core.seedCatalog();return json(await this.core.syncAssets(owner.id))}if(path==='/api/setup/admin'){if(request.method!=='POST')return json({error:'Không hỗ trợ.'},405);const key=this.env.FG_BOOTSTRAP_KEY,header=request.headers.get('Authorization')||'';if(!/^[a-f0-9]{64}$/i.test(key||'')||!/^Bearer [a-f0-9]{64}$/i.test(header)||!timingSafeEqual(Buffer.from(header),Buffer.from('Bearer '+key)))return json({error:'Không có quyền.'},403);try{if(Number(request.headers.get('content-length')||0)>2048)return json({error:'Dữ liệu quá lớn.'},413);const reader=request.body?.getReader();if(!reader)return json({error:'Thiếu dữ liệu.'},400);let size=0;const chunks=[];try{while(true){const x=await reader.read();if(x.done)break;size+=x.value.byteLength;if(size>2048){await reader.cancel();return json({error:'Dữ liệu quá lớn.'},413)}chunks.push(x.value)}}finally{reader.releaseLock()}const raw=Buffer.concat(chunks).toString('utf8');if(raw.length>2048)return json({error:'Dữ liệu quá lớn.'},413);const b=JSON.parse(raw);return json(this.core.bootstrapAdmin(b.email,b.password),201)}catch(e){return json({error:e.status?e.message:'Không thể tạo admin.'},e.status||400)}}return webHandle(this.core,request)}
}
const stub=env=>env.PLATFORM.get(env.PLATFORM.idFromName('fg-platform-v1'));
export default {async fetch(request,env){const u=new URL(request.url);if(u.origin!==env.FG_ORIGIN)return json({error:'Tên miền không hợp lệ.'},421);if(u.pathname.startsWith('/internal/'))return json({error:'Không tìm thấy.'},404);if(u.pathname==='/ecosystem-theme.css'&&request.method==='GET'){const r=await stub(env).fetch(new Request(env.FG_ORIGIN+'/api/public-theme'));if(!r.ok)return new Response('',{status:503,headers:{'Cache-Control':'no-store'}});const t=await r.json();return new Response(t.id===0?'':themeCss(t.value),{headers:{'Content-Type':'text/css; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'public,max-age=60','Cross-Origin-Resource-Policy':'cross-origin'}})}if(u.pathname.startsWith('/api/'))return stub(env).fetch(request);if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Không hỗ trợ.'},405);if(u.pathname==='/')u.pathname='/index.html';const r=await env.ASSETS.fetch(new Request(u,request));const h=new Headers(r.headers);h.set('X-Content-Type-Options','nosniff');h.set('Referrer-Policy','no-referrer');h.set('X-Frame-Options','DENY');h.set('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://i.ytimg.com https://assetstorev1-prd-cdn.unity3d.com https://img.itch.zone; frame-src https://www.youtube-nocookie.com https://*.cloudflarestream.com; connect-src 'self' https://upload.videodelivery.net; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");return new Response(r.body,{status:r.status,headers:h})}};
