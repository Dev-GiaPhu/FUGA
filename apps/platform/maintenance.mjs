// Một alarm của SQLite Durable Object thay thế hai account Cron Trigger.
const INTERVAL=15*60*1000, DAY=24*60*60*1000, HOUR=60*60*1000;
const enabled=env=>env.FG_SYNC_ENABLED==='yes'||env.FG_BACKUP_ENABLED==='yes';
export async function ensureMaintenanceAlarm(storage,env,clock=Date.now){
 if(!enabled(env))return;
 if(await storage.getAlarm()===null)await storage.setAlarm(clock()+2000);
}
export function backupDue(db,now){
 const last=db.prepare('SELECT created,state FROM backup_runs ORDER BY id DESC LIMIT 1').get();
 if(!last)return true;
 const t=Date.parse(last.created);
 if(!Number.isFinite(t))return true;
 return now-t>=(last.state==='ok'?DAY:HOUR);
}
export async function runMaintenance({storage,env,db,invoke,clock=Date.now,log=()=>{}}){
 if(!enabled(env))return;
 // Schedule before I/O so a downstream failure cannot permanently stop the loop.
 await storage.setAlarm(clock()+INTERVAL);
 if(env.FG_SYNC_ENABLED==='yes'){try{const r=await invoke('/internal/sync');if(!r.ok)log('sync')}catch{log('sync')}}
 if(env.FG_BACKUP_ENABLED==='yes'){try{if(backupDue(db,clock())){const r=await invoke('/internal/backup');if(!r.ok)log('backup')}}catch{log('backup')}}
}
