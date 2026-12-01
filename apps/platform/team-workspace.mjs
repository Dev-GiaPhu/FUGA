// Không gian dự án riêng tư; quyền thành viên được kiểm lại trong mọi giao dịch.
export function teamWorkspace({db,get,all,run,tx,fail,str,integer,date,audit}){
 db.exec(`CREATE TABLE IF NOT EXISTS team_settings(team_id INTEGER PRIMARY KEY REFERENCES teams(id),revision INTEGER NOT NULL DEFAULT 0,recruiting INTEGER NOT NULL DEFAULT 1,roles TEXT NOT NULL DEFAULT '',engine TEXT NOT NULL DEFAULT '',project_url TEXT NOT NULL DEFAULT '');
 CREATE TABLE IF NOT EXISTS team_tasks(id INTEGER PRIMARY KEY,team_id INTEGER NOT NULL REFERENCES teams(id),title TEXT NOT NULL,description TEXT NOT NULL,state TEXT NOT NULL,assignee INTEGER REFERENCES users(id),due TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS team_updates(id INTEGER PRIMARY KEY,team_id INTEGER NOT NULL REFERENCES teams(id),author INTEGER NOT NULL REFERENCES users(id),body TEXT NOT NULL,created TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS team_tasks_team ON team_tasks(team_id,state,id);
 CREATE INDEX IF NOT EXISTS team_updates_team ON team_updates(team_id,id);`);
 const active=(team,id)=>!!get("SELECT 1 FROM team_members WHERE team_id=? AND user_id=? AND state='active'",team,id);
 const read=key=>{const t=get("SELECT t.*,u.name AS owner,COALESCE(s.revision,0) AS revision,COALESCE(s.recruiting,1) AS recruiting,COALESCE(s.roles,'') AS roles,COALESCE(s.engine,'') AS engine,COALESCE(s.project_url,'') AS project_url FROM teams t JOIN users u ON u.id=t.owner_id LEFT JOIN team_settings s ON s.team_id=t.id WHERE t.id=?",key);if(!t)fail(404,'Không tìm thấy đội.');return t};
 function directory(u,id){const q=str(u.searchParams.get('q')||'',100,0),mine=u.searchParams.get('mine')==='yes',offset=integer(Number(u.searchParams.get('offset')||0),0,1000000);
  const where=" WHERE instr(lower(t.name||' '||t.description||' '||COALESCE(s.roles,'')||' '||COALESCE(s.engine,'')),lower(?))>0"+(mine?" AND EXISTS(SELECT 1 FROM team_members m WHERE m.team_id=t.id AND m.user_id=?)":''),args=mine?[q,id]:[q],from=' FROM teams t JOIN users u ON u.id=t.owner_id LEFT JOIN team_settings s ON s.team_id=t.id';
  return {items:all("SELECT t.id,t.name,t.description,t.owner_id,u.name AS owner,COALESCE(s.recruiting,1) AS recruiting,COALESCE(s.roles,'') AS roles,COALESCE(s.engine,'') AS engine,(SELECT count(*) FROM team_members m WHERE m.team_id=t.id AND m.state='active') AS members,(SELECT state FROM team_members m WHERE m.team_id=t.id AND m.user_id=?) AS membership"+from+where+" ORDER BY t.id DESC LIMIT 20 OFFSET ?",id,...args,offset),total:get('SELECT count(*) n'+from+where,...args).n,limit:20,offset};
 }
 function detail(key,id){const t=read(key),owner=t.owner_id===id,member=active(key,id),membership=get('SELECT state FROM team_members WHERE team_id=? AND user_id=?',key,id)?.state||null;
  // Link nội bộ, roster, việc cần làm và nhật ký chỉ được trả cho thành viên đã duyệt.
  const {project_url,...publicInfo}=t;return {team:publicInfo,owner,member,membership,project_url:member?project_url:null,roster:member?all("SELECT u.id,u.name FROM team_members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.state='active' ORDER BY u.id",key):[],requests:owner?all("SELECT u.id,u.name FROM team_members m JOIN users u ON u.id=m.user_id WHERE m.team_id=? AND m.state='pending'",key):[],tasks:member?all("SELECT t.*,u.name AS assignee_name FROM team_tasks t LEFT JOIN users u ON u.id=t.assignee WHERE t.team_id=? ORDER BY t.id DESC LIMIT 200",key):[],updates:member?all("SELECT x.id,x.body,x.created,u.name AS author FROM team_updates x JOIN users u ON u.id=x.author WHERE x.team_id=? ORDER BY x.id DESC LIMIT 100",key):[]};
 }
 function mutate(id,b){const key=integer(b.team_id,1,1e12);return tx(()=>{const t=read(key),owner=t.owner_id===id;if(!active(key,id))fail(403,'Chỉ thành viên đã duyệt được dùng không gian đội.');
  if(b.action==='settings'){if(!owner)fail(403,'Chỉ chủ đội được chỉnh cài đặt.');if(integer(b.revision,0,1e12)!==t.revision)fail(409,'Cài đặt đã thay đổi.');
   let url=str(b.project_url||'',500,0);if(url){try{const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)throw Error();url=u.href}catch{fail(400,'Link dự án cần HTTPS hợp lệ.')}}
   if(typeof b.recruiting!=='boolean')fail(400,'Trạng thái tuyển dụng không hợp lệ.');
   run('UPDATE teams SET name=?,description=? WHERE id=?',str(b.name,80),str(b.description,1000),key);
   run('INSERT INTO team_settings VALUES(?,?,?,?,?,?) ON CONFLICT(team_id) DO UPDATE SET revision=excluded.revision,recruiting=excluded.recruiting,roles=excluded.roles,engine=excluded.engine,project_url=excluded.project_url',key,t.revision+1,b.recruiting?1:0,str(b.roles||'',300,0),str(b.engine||'',80,0),url);
  }else if(b.action==='remove_member'){if(!owner)fail(403,'Chỉ chủ đội được quản lý thành viên.');const uid=integer(b.user_id,1,1e12);if(uid===id)fail(409,'Không thể xóa chủ đội.');if(!run('DELETE FROM team_members WHERE team_id=? AND user_id=?',key,uid).changes)fail(404,'Không có thành viên.');run('UPDATE team_tasks SET assignee=NULL,revision=revision+1 WHERE team_id=? AND assignee=?',key,uid);
  }else if(b.action==='update'){if(get('SELECT count(*) n FROM team_updates WHERE team_id=?',key).n>=5000)fail(409,'Nhật ký đội đã đạt giới hạn lưu trữ.');run('INSERT INTO team_updates(team_id,author,body,created) VALUES(?,?,?,?)',key,id,str(b.body,2000),date());
  }else if(['task_create','task_edit','task_delete'].includes(b.action)){
   const item=b.action==='task_create'?null:get('SELECT * FROM team_tasks WHERE id=? AND team_id=?',integer(b.task_id,1,1e12),key);if(b.action!=='task_create'&&!item)fail(404,'Không tìm thấy công việc.');
   if(item&&integer(b.revision,0,1e12)!==item.revision)fail(409,'Công việc đã thay đổi.');
   if(b.action==='task_delete'){if(!owner)fail(403,'Chỉ chủ đội được xóa công việc.');run('DELETE FROM team_tasks WHERE id=?',item.id)}
   else{if(item&&!owner&&item.assignee!==id)fail(403,'Chỉ người phụ trách hoặc chủ đội được sửa.');const title=str(b.title,120),description=str(b.description||'',2000,0),status=b.state,due=str(b.due||'',10,0),assignee=b.assignee===null?null:integer(b.assignee,1,1e12);
    if(!['todo','doing','done'].includes(status)||due&&(!/^20\d{2}-\d{2}-\d{2}$/.test(due)||!Number.isFinite(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due))fail(400,'Trạng thái hoặc hạn không hợp lệ.');
    if(assignee!==null&&!active(key,assignee))fail(400,'Người phụ trách phải là thành viên.');if(!owner&&assignee!==id)fail(403,'Thành viên chỉ có thể tự nhận công việc.');
    if(item)run('UPDATE team_tasks SET title=?,description=?,state=?,assignee=?,due=?,revision=revision+1 WHERE id=?',title,description,status,assignee,due,item.id);
    else{if(get('SELECT count(*) n FROM team_tasks WHERE team_id=?',key).n>=200)fail(409,'Đội đã đạt 200 công việc.');run('INSERT INTO team_tasks(team_id,title,description,state,assignee,due,created) VALUES(?,?,?,?,?,?,?)',key,title,description,status,assignee,due,date())}
   }
  }else fail(400,'Thao tác đội không hợp lệ.');
  audit(id,'team.'+b.action,key);return {ok:true};
 })}
 return {directory,detail,mutate};
}
