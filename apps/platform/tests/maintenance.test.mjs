import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureMaintenanceAlarm,backupDue,runMaintenance} from '../maintenance.mjs';
import {configure} from '../scripts/configure-cloudflare.mjs';
const now=Date.parse('2026-12-02T00:00:00Z');
const clock=()=>now;
const env={FG_SYNC_ENABLED:'yes',FG_BACKUP_ENABLED:'yes'};
test('Không chiếm cron account; alarm chỉ đặt khi chưa có và khi bật tính năng',async()=>{
 let alarm=null,sets=0;
 const storage={getAlarm:async()=>alarm,setAlarm:async t=>{alarm=t;sets++}};
 await ensureMaintenanceAlarm(storage,{},clock);assert.equal(sets,0);
 await ensureMaintenanceAlarm(storage,env,clock);assert.equal(alarm,now+2000);
 await ensureMaintenanceAlarm(storage,env,clock);assert.equal(sets,1);
});
test('Alarm tự đặt lại, sync định kỳ; backup mỗi 24h, lỗi thử lại sau 1h',async()=>{
 let last,alarm;const db={prepare:()=>({get:()=>last})},calls=[],errors=[];
 const storage={setAlarm:async t=>{alarm=t}};
 const invoke=async path=>{calls.push(path);if(path.endsWith('sync'))throw Error('offline');return {ok:true}};
 await runMaintenance({storage,env,db,invoke,clock,log:x=>errors.push(x)});
 assert.equal(alarm,now+900000);assert.deepEqual(calls,['/internal/sync','/internal/backup']);assert.deepEqual(errors,['sync']);
 last={created:new Date(now-3599999).toISOString(),state:'failed'};assert.equal(backupDue(db,now),false);
 last.created=new Date(now-3600000).toISOString();assert.equal(backupDue(db,now),true);
 last.state='ok';assert.equal(backupDue(db,now),false);
 last.created=new Date(now-86400000).toISOString();assert.equal(backupDue(db,now),true);
 calls.length=0;last.created=new Date(now).toISOString();await runMaintenance({storage,env,db,invoke,clock});assert.deepEqual(calls,['/internal/sync']);
});
test('Free release luôn xóa cron trong config, kể cả base cũ',()=>{
 const data={domain:'platform-preview.fgassets.id.vn',secrets:{FG_BOOTSTRAP_KEY:'a'.repeat(64),FG_SUPABASE_URL:'https://example.supabase.co',FG_SUPABASE_SECRET_KEY:'sb_secret_test_only_1234567890',RESEND_API_KEY:'test',FG_MAIL_FROM:'test@example.test'}};
 const result=configure(data,{vars:{},triggers:{crons:['*/15 * * * *']}});
 assert.deepEqual(result.errors,[]);assert.deepEqual(result.config.triggers,{crons:[]});
});
