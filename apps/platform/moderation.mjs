// Khóa tài khoản thành viên không xóa dữ liệu, không sửa ledger hoặc đơn hàng; webhook vẫn đối soát độc lập.
export function moderation({db,get,all,run,tx,fail,str,integer,date,audit}){
 db.exec('CREATE TABLE IF NOT EXISTS user_suspensions(user_id INTEGER PRIMARY KEY REFERENCES users(id),actor INTEGER NOT NULL REFERENCES users(id),reason TEXT NOT NULL,created TEXT NOT NULL)');
 const blocked=id=>!!get('SELECT 1 FROM user_suspensions WHERE user_id=?',id);
 function list(u){const query=String(u.searchParams.get('q')||'').trim().toLowerCase().slice(0,100),raw=u.searchParams.get('before'),before=raw===null?1e12:integer(Number(raw),1,1e12);
  const rows=all("SELECT u.id,u.name,u.email,u.role,CASE WHEN s.user_id IS NULL THEN 0 ELSE 1 END AS suspended,s.reason,s.created FROM users u LEFT JOIN user_suspensions s ON s.user_id=u.id WHERE u.id<? AND (instr(lower(u.email),?)>0 OR instr(lower(u.name),?)>0) ORDER BY u.id DESC LIMIT 51",before,query,query);
  return {users:rows.slice(0,50),next:rows.length>50?rows[49].id:null};
 }
 function change(actor,b){const uid=integer(b.user_id,1,1e12);if(!['suspend','restore','revoke'].includes(b.action))fail(400,'Thao tác không hợp lệ.');
  const reason=str(b.reason,300);return tx(()=>{
   const user=get('SELECT id,role FROM users WHERE id=?',uid);if(!user)fail(404,'Không tìm thấy thành viên.');if(user.role!=='member'||uid===actor)fail(403,'Không thể khóa tài khoản quản trị.');
   if(b.action==='suspend'){if(blocked(uid))fail(409,'Tài khoản đã bị khóa.');run('INSERT INTO user_suspensions VALUES(?,?,?,?)',uid,actor,reason,date())}
   if(b.action==='restore'){if(!run('DELETE FROM user_suspensions WHERE user_id=?',uid).changes)fail(409,'Tài khoản không bị khóa.')}
   const revoked=run('DELETE FROM sessions WHERE user_id=?',uid).changes;
   run('DELETE FROM google_flows WHERE link_user=?',uid);audit(actor,'user.'+b.action,uid);
   // Lý do đầy đủ giữ trong sổ kiểm duyệt, không ghi email hay token vào audit log.
   run('INSERT INTO moderation_history(actor,user_id,action,reason,created) VALUES(?,?,?,?,?)',actor,uid,b.action,reason,date());
   return {suspended:blocked(uid),revoked};
  });
 }
 db.exec('CREATE TABLE IF NOT EXISTS moderation_history(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL REFERENCES users(id),user_id INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL)');
 return {blocked,list,change};
}
