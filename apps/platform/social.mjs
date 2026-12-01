// Tính năng cộng đồng: danh sách riêng tư và đội nhóm. Mọi quyền kiểm tra ở server.
const schema=`CREATE TABLE IF NOT EXISTS wishlists(user_id INTEGER NOT NULL REFERENCES users(id),product_id INTEGER NOT NULL REFERENCES products(id),PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS bookmarks(user_id INTEGER NOT NULL REFERENCES users(id),post_id INTEGER NOT NULL REFERENCES posts(id),PRIMARY KEY(user_id,post_id));
CREATE TABLE IF NOT EXISTS teams(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id),name TEXT NOT NULL,description TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS team_members(team_id INTEGER NOT NULL REFERENCES teams(id),user_id INTEGER NOT NULL REFERENCES users(id),state TEXT NOT NULL CHECK(state IN ('pending','active')),PRIMARY KEY(team_id,user_id));`;
// Tính chuỗi ngày theo ngày Việt Nam đã ghi trong ledger, không dựa vào giờ trình duyệt.
export function streak(days,today){
 const prev=d=>new Date(Date.parse(d+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const unique=new Set(days);let current=0,cursor=unique.has(today)?today:prev(today);
 while(unique.has(cursor)){current++;cursor=prev(cursor)}
 let best=0,count=0,last='';for(const d of [...unique].sort()){count=last&&prev(d)===last?count+1:1;best=Math.max(best,count);last=d}
 return {current,best,total:unique.size};
}
export function social({db,get,all,run,tx,fail,str,integer,date,day,requireProduct}){
 db.exec(schema);
 function stats(id){return streak(all("SELECT ref FROM ledger WHERE user_id=? AND reason='checkin'",id).map(x=>x.ref),day())}
 function team(id){const t=get('SELECT * FROM teams WHERE id=?',id);if(!t)fail(404,'Không tìm thấy đội.');return t}
 async function route({p,m,req,json,id,body}){
  if(m==='GET'&&p==='/api/social'){
   json({streak:stats(id),wishlist:all("SELECT w.product_id FROM wishlists w JOIN products p ON p.id=w.product_id WHERE w.user_id=? AND p.status='published'",id).map(x=>x.product_id),bookmarks:all('SELECT b.post_id FROM bookmarks b JOIN posts p ON p.id=b.post_id WHERE b.user_id=? AND p.hidden=0',id).map(x=>x.post_id),teams:all("SELECT t.id,t.name,t.description,u.name AS owner,t.owner_id,(SELECT count(*) FROM team_members WHERE team_id=t.id AND state='active') AS members,(SELECT state FROM team_members WHERE team_id=t.id AND user_id=?) AS membership FROM teams t JOIN users u ON u.id=t.owner_id ORDER BY t.id DESC LIMIT 100",id).map(t=>({...t,requests:t.owner_id===id?all("SELECT u.id,u.name FROM team_members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.state='pending'",t.id):[],roster:t.owner_id===id||t.membership==='active'?all("SELECT u.id,u.name FROM team_members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.state='active'",t.id):[]}))});return true;
  }
  if(m!=='POST'||!['/api/social/wishlist','/api/social/bookmark','/api/teams/create','/api/teams/request','/api/teams/review','/api/teams/leave'].includes(p))return false;
  const b=await body(req);
  if(p==='/api/social/wishlist'||p==='/api/social/bookmark'){
   const product=p.endsWith('wishlist'),key=integer(b.id,1,1e12);if(typeof b.saved!=='boolean')fail(400,'Trạng thái lưu không hợp lệ.');
   if(product)requireProduct(key);else if(!get('SELECT id FROM posts WHERE id=? AND hidden=0',key))fail(404,'Không tìm thấy bài viết.');
   // Tên bảng và cột chỉ lấy từ hằng số, không nhận từ người dùng. Lưu/bỏ lưu có tính idempotent.
   const table=product?'wishlists':'bookmarks',column=product?'product_id':'post_id';if(b.saved)run(`INSERT OR IGNORE INTO ${table}(user_id,${column}) VALUES(?,?)`,id,key);else run(`DELETE FROM ${table} WHERE user_id=? AND ${column}=?`,id,key);json({saved:b.saved});return true;
  }
  if(p==='/api/teams/create'){const result=tx(()=>{if(get('SELECT count(*) AS n FROM teams WHERE owner_id=?',id).n>=10)fail(409,'Đã đạt giới hạn 10 đội sở hữu.');const n=Number(run('INSERT INTO teams(owner_id,name,description,created) VALUES(?,?,?,?)',id,str(b.name,80),str(b.description,1000),date()).lastInsertRowid);run("INSERT INTO team_members VALUES(?,?,'active')",n,id);return n});json({id:result},201);return true}
  const t=team(integer(b.team_id,1,1e12));
  if(p==='/api/teams/request'){tx(()=>{if(t.owner_id===id)fail(409,'Bạn là chủ đội.');if(get('SELECT recruiting FROM team_settings WHERE team_id=?',t.id)?.recruiting===0)fail(409,'Đội đã đóng tuyển dụng.');if(get('SELECT 1 FROM team_members WHERE team_id=? AND user_id=?',t.id,id))fail(409,'Đã gửi yêu cầu hoặc là thành viên.');if(get('SELECT count(*) n FROM team_members WHERE team_id=?',t.id).n>=100)fail(409,'Đội đã đầy.');run("INSERT INTO team_members VALUES(?,?,'pending')",t.id,id)});json({ok:true},201);return true}
  if(p==='/api/teams/review'){if(t.owner_id!==id)fail(403,'Chỉ chủ đội được duyệt.');const member=integer(b.user_id,1,1e12);if(typeof b.accept!=='boolean')fail(400,'Quyết định không hợp lệ.');tx(()=>{if(!get("SELECT 1 FROM team_members WHERE team_id=? AND user_id=? AND state='pending'",t.id,member))fail(404,'Không có yêu cầu đang chờ.');if(b.accept)run("UPDATE team_members SET state='active' WHERE team_id=? AND user_id=?",t.id,member);else run('DELETE FROM team_members WHERE team_id=? AND user_id=?',t.id,member)});json({ok:true});return true}
  if(p==='/api/teams/leave'){if(t.owner_id===id)fail(409,'Chủ đội không thể rời đội.');tx(()=>{run('DELETE FROM team_members WHERE team_id=? AND user_id=?',t.id,id);run('UPDATE team_tasks SET assignee=NULL,revision=revision+1 WHERE team_id=? AND assignee=?',t.id,id)});json({ok:true});return true}
  return false;
 }
 return {route};
}
