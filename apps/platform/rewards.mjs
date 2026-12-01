import {streak} from './social.mjs';

// Chính sách mặc định giữ nguyên số điểm đã có; thưởng chuỗi ngày chỉ hoạt động khi Admin cấu hình.
export const defaultRewards=Object.freeze({checkin:10,quest:5,streakEvery:7,streakBonus:0});
export function rewardPolicy({db,get,all,run,tx,fail,integer,day,date,audit,balance,grant}){
 db.exec('CREATE TABLE IF NOT EXISTS reward_revisions(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL REFERENCES users(id),value TEXT NOT NULL,created TEXT NOT NULL)');
 function current(){const r=get('SELECT id,value FROM reward_revisions ORDER BY id DESC LIMIT 1');return r?{id:r.id,value:JSON.parse(r.value)}:{id:0,value:{...defaultRewards}}}
 function save(id,b){const next={checkin:integer(b.checkin,1,100000),quest:integer(b.quest,1,100000),streakEvery:integer(b.streakEvery,2,365),streakBonus:integer(b.streakBonus,0,100000)};
  return tx(()=>{const before=current();if(integer(b.base,0,1e12)!==before.id)fail(409,'Cấu hình điểm đã thay đổi; hãy tải lại.');const key=run('INSERT INTO reward_revisions(actor,value,created) VALUES(?,?,?)',id,JSON.stringify(next),date()).lastInsertRowid;audit(id,'rewards.publish',key);return current()});
 }
 function claim(kind,id,b){
  return tx(()=>{
   const policy=current(),today=day();
   if(b.base!==undefined&&integer(b.base,0,1e12)!==policy.id)fail(409,'Phần thưởng đã thay đổi; tải lại để xem mức điểm hiện tại.');
   const checked=!!get("SELECT id FROM ledger WHERE user_id=? AND reason='checkin' AND ref=?",id,today);
   if(kind==='checkin'){
    if(checked)fail(409,'Hôm nay đã điểm danh.');
    grant(id,policy.value.checkin,'checkin',today);
    const days=all("SELECT ref FROM ledger WHERE user_id=? AND reason='checkin'",id).map(x=>x.ref);
    const count=streak(days,today).current;
    const bonus=policy.value.streakBonus>0&&count%policy.value.streakEvery===0?policy.value.streakBonus:0;
    if(bonus)grant(id,bonus,'streak_bonus',today);
    return {points:balance(id),bonus};
   }
   if(kind!=='quest')fail(400,'Loại phần thưởng không hợp lệ.');
   if(!checked)fail(409,'Cần điểm danh trước.');
   if(get("SELECT id FROM ledger WHERE user_id=? AND reason='quest' AND ref=?",id,today))fail(409,'Đã nhận nhiệm vụ.');
   grant(id,policy.value.quest,'quest',today);return {points:balance(id)};
  });
 }
 return {current,save,claim};
}
