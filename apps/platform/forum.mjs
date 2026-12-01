// Diễn đàn: bài viết có permalink, phản hồi, theo dõi và thông báo riêng cho từng tài khoản.
const categories=['Showcase','Devlog','Hỏi đáp','Tuyển đội','Review','Tutorial'];
export function forum({db,get,all,run,tx,fail,integer,str,date,audit,video,attachMedia}){
 db.exec(`CREATE TABLE IF NOT EXISTS post_likes(post_id INTEGER NOT NULL REFERENCES posts(id),user_id INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(post_id,user_id));
 CREATE TABLE IF NOT EXISTS post_follows(post_id INTEGER NOT NULL REFERENCES posts(id),user_id INTEGER NOT NULL REFERENCES users(id),PRIMARY KEY(post_id,user_id));
 CREATE TABLE IF NOT EXISTS forum_notifications(id INTEGER PRIMARY KEY,recipient INTEGER NOT NULL REFERENCES users(id),actor INTEGER NOT NULL REFERENCES users(id),post_id INTEGER NOT NULL REFERENCES posts(id),comment_id INTEGER NOT NULL REFERENCES comments(id),created TEXT NOT NULL,seen INTEGER NOT NULL DEFAULT 0,UNIQUE(recipient,comment_id));
 CREATE TABLE IF NOT EXISTS post_revisions(post_id INTEGER PRIMARY KEY REFERENCES posts(id),revision INTEGER NOT NULL,updated TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS forum_notifications_recipient ON forum_notifications(recipient,seen,id);
 CREATE INDEX IF NOT EXISTS comments_post_visible ON comments(post_id,hidden,id);`);
 const query="SELECT p.*,u.name AS author,COALESCE(r.revision,0) AS revision,r.updated,(SELECT count(*) FROM comments c WHERE c.post_id=p.id AND c.hidden=0) AS commentCount,(SELECT count(*) FROM post_likes l WHERE l.post_id=p.id) AS likeCount FROM posts p JOIN users u ON u.id=p.user_id LEFT JOIN post_revisions r ON r.post_id=p.id WHERE p.hidden=0";
 const post=id=>{const row=get(query+' AND p.id=?',id);if(!row)fail(404,'Bài viết không tồn tại.');return row};
 const attach=(rows,id)=>attachMedia(rows.map(p=>({...p,liked:!!(id&&get('SELECT 1 FROM post_likes WHERE post_id=? AND user_id=?',p.id,id)),following:!!(id&&get('SELECT 1 FROM post_follows WHERE post_id=? AND user_id=?',p.id,id))})));
 const countUnread=id=>id?get("SELECT COUNT(*) n FROM forum_notifications n JOIN posts p ON p.id=n.post_id JOIN comments c ON c.id=n.comment_id WHERE n.recipient=? AND n.seen=0 AND p.hidden=0 AND c.hidden=0",id).n:0;
 function feed(u,id){const category=u.searchParams.get('category')||'',search=str(u.searchParams.get('q')||'',150,0),sort=u.searchParams.get('sort')||'',offset=integer(Number(u.searchParams.get('offset')||0),0,1000000),following=u.searchParams.get('following')==='yes';
  if(category&&!categories.includes(category)||!['','active','likes'].includes(sort))fail(400,'Bộ lọc không hợp lệ.');
  if(following&&!id)fail(401,'Cần đăng nhập.');
  const clauses=[],args=[];if(category){clauses.push('p.category=?');args.push(category)}if(search){clauses.push("instr(lower(p.title||' '||p.body||' '||u.name),lower(?))>0");args.push(search)}if(following){clauses.push('EXISTS(SELECT 1 FROM post_follows f WHERE f.post_id=p.id AND f.user_id=?)');args.push(id)}
  const where=clauses.length?' AND '+clauses.join(' AND '):'',order=sort==='likes'?'likeCount DESC,p.id DESC':sort==='active'?'commentCount DESC,p.id DESC':'p.id DESC';
  const total=get("SELECT COUNT(*) n FROM posts p JOIN users u ON u.id=p.user_id WHERE p.hidden=0"+where,...args).n;
  return {items:attach(all(query+where+' ORDER BY '+order+' LIMIT 20 OFFSET ?',...args,offset),id),total,limit:20,offset,categories:all('SELECT category,COUNT(*) AS count FROM posts WHERE hidden=0 GROUP BY category')};
 }
 function thread(u,id,viewer){const item=attach([post(id)],viewer)[0],offset=integer(Number(u.searchParams.get('offset')||0),0,1000000);
  return {post:item,comments:all('SELECT c.id,c.user_id,c.body,c.created,u.name AS author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND c.hidden=0 ORDER BY c.id LIMIT 50 OFFSET ?',id,offset),total:item.commentCount,offset,limit:50};
 }
 function comment(id,b){const pid=integer(b.post_id,1,1e12),message=str(b.body,1000);return tx(()=>{const item=post(pid),cid=Number(run('INSERT INTO comments(post_id,user_id,body,created) VALUES(?,?,?,?)',pid,id,message,date()).lastInsertRowid);
  // Thông báo cho tác giả và người theo dõi, không gửi cho chính người bình luận.
  const recipients=new Set([item.user_id,...all('SELECT user_id FROM post_follows WHERE post_id=?',pid).map(x=>x.user_id)]);recipients.delete(id);
  // Giới hạn số người theo dõi tại endpoint; không dùng email hay dữ liệu cá nhân ngoài tên hiển thị.
  for(const recipient of recipients)run('INSERT OR IGNORE INTO forum_notifications(recipient,actor,post_id,comment_id,created) VALUES(?,?,?,?,?)',recipient,id,pid,cid,date());
  return {ok:true,id:cid};
 })}
 function mutate(id,b){const pid=integer(b.post_id,1,1e12);return tx(()=>{const item=post(pid);
  if(['like','follow'].includes(b.action)){
   if(typeof b.enabled!=='boolean')fail(400,'Trạng thái không hợp lệ.');const table=b.action==='like'?'post_likes':'post_follows';
   if(b.enabled){if(b.action==='follow'&&!get('SELECT 1 FROM post_follows WHERE post_id=? AND user_id=?',pid,id)&&get('SELECT count(*) n FROM post_follows WHERE post_id=?',pid).n>=1000)fail(409,'Bài viết đã đạt giới hạn theo dõi.');run('INSERT OR IGNORE INTO '+table+' VALUES(?,?)',pid,id)}else run('DELETE FROM '+table+' WHERE post_id=? AND user_id=?',pid,id);return {ok:true};
  }
  if(item.user_id!==id)fail(403,'Chỉ tác giả có thể chỉnh sửa bài.');
  if(integer(b.revision,0,1e12)!==item.revision)fail(409,'Bài viết đã thay đổi.');
  if(b.action==='hide'){run('UPDATE posts SET hidden=1 WHERE id=?',pid);audit(id,'post.hide',pid);return {ok:true}}
  if(b.action!=='edit')fail(400,'Thao tác không hợp lệ.');
  const category=str(b.category,40);if(!categories.includes(category))fail(400,'Chuyên mục không hợp lệ.');
  run('UPDATE posts SET title=?,body=?,category=?,video=?,caption=? WHERE id=?',str(b.title,120),str(b.body,5000),category,video(b.video),str(b.caption||'',1000,0),pid);
  run('INSERT INTO post_revisions VALUES(?,?,?) ON CONFLICT(post_id) DO UPDATE SET revision=excluded.revision,updated=excluded.updated',pid,item.revision+1,date());return {ok:true};
 })}
 function notifications(id,u){const filter=u?.searchParams.get('filter')||'all',before=integer(Number(u?.searchParams.get('before')||0),0,1e12);if(!['all','unread'].includes(filter))fail(400,'Bộ lọc thông báo không hợp lệ.');const where=" FROM forum_notifications n JOIN users u ON u.id=n.actor JOIN posts p ON p.id=n.post_id JOIN comments c ON c.id=n.comment_id WHERE n.recipient=? AND p.hidden=0 AND c.hidden=0"+(filter==='unread'?' AND n.seen=0':'');const items=all('SELECT n.id,n.post_id,n.created,n.seen,u.name AS actor,p.title'+where+(before?' AND n.id<?':'')+' ORDER BY n.id DESC LIMIT 51',id,...(before?[before]:[]));const more=items.length>50;if(more)items.pop();return {unread:countUnread(id),items,next:more?items.at(-1).id:null}}
 function mark(id,b){return tx(()=>{if(b.all===true)run('UPDATE forum_notifications SET seen=1 WHERE recipient=? AND seen=0',id);else{const key=integer(b.id,1,1e12);if(!run('UPDATE forum_notifications SET seen=1 WHERE id=? AND recipient=?',key,id).changes)fail(404,'Không tìm thấy thông báo.')}return {unread:countUnread(id)}})}
 return {feed,thread,comment,mutate,notifications,mark,countUnread,attach};
}
