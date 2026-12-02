// Nhiệm vụ xác minh bằng dữ liệu nghiệp vụ của server, không nhận điểm/tiến độ từ client.
const defaults={quiz:3,memory:2,profile:10};
const definitions=[{id:'quiz',label:'Hoàn thành một lượt FG Arcade',description:'Hoàn thành một lượt thử thách (không bỏ lượt hoặc hết hạn) hôm nay.',route:'arcade',daily:true},{id:'memory',label:'Đạt thành tích FG Arcade',description:'Hoàn thành thử thách và nhận thưởng từ máy chủ hôm nay.',route:'arcade',daily:true},{id:'profile',label:'Hoàn thiện hồ sơ nhà phát triển',description:'Xác minh email, có giới thiệu và kỹ năng.',route:'portfolio',daily:false}];
export function missions({db,get,all,run,tx,fail,integer,day,date,audit,balance,grant,verified,modernOnly=false}){
 db.exec('CREATE TABLE IF NOT EXISTS mission_revisions(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL REFERENCES users(id),value TEXT NOT NULL,created TEXT NOT NULL)');
 function policy(){const p=get('SELECT id,value FROM mission_revisions ORDER BY id DESC LIMIT 1');return p?{id:p.id,value:JSON.parse(p.value)}:{id:0,value:{...defaults}}}
 function complete(id,key,today){const start=Date.parse(today+'T00:00:00+07:00');
  if(key==='quiz')return !!get("SELECT 1 FROM skill_rounds WHERE user_id=? AND day=? AND state IN ('won','lost') AND NOT EXISTS(SELECT 1 FROM skill_practice_rounds p WHERE p.round_id=skill_rounds.id) LIMIT 1",id,today)||(!modernOnly&&!!get('SELECT 1 FROM arcade WHERE user_id=? AND day=?',id,today));
  if(key==='memory')return !!get("SELECT 1 FROM skill_rounds WHERE user_id=? AND day=? AND state='won' AND reward>0 AND NOT EXISTS(SELECT 1 FROM skill_practice_rounds p WHERE p.round_id=skill_rounds.id) LIMIT 1",id,today)||(!modernOnly&&!!get('SELECT 1 FROM memory_sessions WHERE user_id=? AND finished>=? AND finished<?',id,start,start+86400000));
  if(key==='profile'){const u=get('SELECT bio,skills FROM users WHERE id=?',id);return verified(id)&&u.bio.trim().length>=20&&u.skills.trim().length>=2}
  return false;
 }
 function status(id){const p=policy(),today=day();return {policy:p.id,today,items:definitions.map(d=>({...d,points:p.value[d.id],complete:complete(id,d.id,today),claimed:!!get('SELECT 1 FROM ledger WHERE user_id=? AND reason=? AND ref=?',id,'mission_'+d.id,d.daily?today:'lifetime')}))}}
 function claim(id,b){return tx(()=>{const p=policy(),d=definitions.find(x=>x.id===b.id);if(!d)fail(400,'Nhiệm vụ không hợp lệ.');if(integer(b.policy,0,1e12)!==p.id)fail(409,'Phần thưởng đã thay đổi. Tải lại.');
  const points=p.value[d.id],today=day(),ref=d.daily?today:'lifetime',reason='mission_'+d.id;if(!points)fail(409,'Nhiệm vụ này chưa bật thưởng điểm.');
  if(!complete(id,d.id,today))fail(409,'Chưa hoàn thành nhiệm vụ.');if(get('SELECT 1 FROM ledger WHERE user_id=? AND reason=? AND ref=?',id,reason,ref))fail(409,'Đã nhận phần thưởng.');
  grant(id,points,reason,ref);return {points:balance(id),earned:points};
 })}
 function save(actor,b){const value=Object.fromEntries(definitions.map(d=>[d.id,integer(b[d.id],0,1000)]));return tx(()=>{if(integer(b.base,0,1e12)!==policy().id)fail(409,'Chính sách nhiệm vụ đã thay đổi.');const n=run('INSERT INTO mission_revisions(actor,value,created) VALUES(?,?,?)',actor,JSON.stringify(value),date()).lastInsertRowid;audit(actor,'mission.policy',n);return policy()})}
 function calendar(id,u){const today=day(),month=u.searchParams.get('month')||today.slice(0,7);if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||month>today.slice(0,7))fail(400,'Tháng không hợp lệ.');
  const start=month+'-01',next=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),1)).toISOString().slice(0,10);
  const rows=all("SELECT ref AS day,amount FROM ledger WHERE user_id=? AND reason='checkin' AND ref>=? AND ref<? ORDER BY ref",id,start,next);
  const bonuses=all("SELECT ref AS day,amount FROM ledger WHERE user_id=? AND reason='streak_bonus' AND ref>=? AND ref<? ORDER BY ref",id,start,next);
  return {today,month,days:rows.map(r=>({...r,bonus:bonuses.find(b=>b.day===r.day)?.amount||0})),total:rows.reduce((s,r)=>s+r.amount,0)+bonuses.reduce((s,r)=>s+r.amount,0)};
 }
 return {policy,status,claim,save,calendar};
}
