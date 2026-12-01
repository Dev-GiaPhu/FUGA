// Bản phát hành mới được lưu riêng; sản phẩm công khai và thư viện chỉ đổi khi Admin phê duyệt.
export function releases({db,get,all,run,tx,fail,str,integer,https,video,date,audit,approvedBuild}){
 db.exec(`CREATE TABLE IF NOT EXISTS release_proposals(id INTEGER PRIMARY KEY,product_id INTEGER NOT NULL REFERENCES products(id),revision INTEGER NOT NULL,value TEXT NOT NULL,state TEXT NOT NULL,reason TEXT NOT NULL,created TEXT NOT NULL,updated TEXT NOT NULL);
 CREATE UNIQUE INDEX IF NOT EXISTS release_pending_product ON release_proposals(product_id) WHERE state IN ('draft','pending','rejected');
 CREATE TABLE IF NOT EXISTS release_history(id INTEGER PRIMARY KEY,product_id INTEGER NOT NULL REFERENCES products(id),version TEXT NOT NULL,notes TEXT NOT NULL,created TEXT NOT NULL,proposal_id INTEGER UNIQUE REFERENCES release_proposals(id));`);
 const encode=r=>r?{...r,value:JSON.parse(r.value)}:null;
 const product=(pid,owner)=>{const p=get('SELECT * FROM products WHERE id=?',pid);if(!p||owner!==undefined&&p.owner_id!==owner)fail(404,'Không tìm thấy sản phẩm.');if(p.status!=='published'||get('SELECT 1 FROM sheet_assets WHERE product_id=?',pid))fail(409,'Chỉ cập nhật sản phẩm của Creator đã công bố.');return p};
 const active=pid=>encode(get("SELECT * FROM release_proposals WHERE product_id=? AND state IN ('draft','pending','rejected')",pid));
 const history=pid=>all('SELECT version,notes,created FROM release_history WHERE product_id=? ORDER BY id DESC LIMIT 50',pid);
 const ownerView=(id,pid)=>{product(pid,id);return {proposal:active(pid),history:history(pid)}};
 const pending=()=>all("SELECT r.*,p.title AS product_title,u.name AS creator FROM release_proposals r JOIN products p ON p.id=r.product_id JOIN users u ON u.id=p.owner_id WHERE r.state='pending' ORDER BY r.id").map(encode);
 function fields(b,p){if(b.rights!==true)fail(400,'Cần xác nhận quyền phân phối bản cập nhật.');const version=str(b.version,40);if(version===p.version||get('SELECT 1 FROM release_history WHERE product_id=? AND version=?',p.id,version))fail(409,'Phiên bản đã phát hành; chọn phiên bản mới.');const url=https(b.url);if(!url&&p.kind==='asset'&&!approvedBuild(p.id))fail(400,'Asset cần nguồn hoặc build hợp lệ.');
  return {title:str(b.title,120),description:str(b.description,5000),category:str(b.category,60),engine:str(b.engine,60),platform:str(b.platform,100),version,license:str(b.license,250),url,video:video(b.video),caption:str(b.caption||'',1000,0),notes:str(b.notes,3000)};
 }
 function mutate(id,b){const pid=integer(b.product_id,1,1e12);return tx(()=>{const p=product(pid,id),old=active(pid);
  if(b.action==='save'){
   if(old&&(integer(b.revision,0,1e12)!==old.revision||old.state==='pending'))fail(409,'Hồ sơ đã thay đổi hoặc đang chờ duyệt.');
   if(!old&&b.revision!==undefined&&b.revision!==0)fail(409,'Hồ sơ đã thay đổi.');
   const value=fields(b,p);if(!get("SELECT 1 FROM builds WHERE product_id=? AND version=? AND state='approved'",pid,value.version))run('INSERT OR IGNORE INTO release_build_gates VALUES(?,?,0)',pid,value.version);if(old)run("UPDATE release_proposals SET value=?,revision=revision+1,state='draft',updated=? WHERE id=?",JSON.stringify(value),date(),old.id);else run("INSERT INTO release_proposals(product_id,revision,value,state,reason,created,updated) VALUES(?,0,?,'draft','',?,?)",pid,JSON.stringify(value),date(),date());
  }else{
   if(!old||integer(b.revision,0,1e12)!==old.revision)fail(409,'Hồ sơ đã thay đổi.');
   if(b.action==='submit'){
    if(!['draft','rejected'].includes(old.state))fail(409,'Hồ sơ không phải bản nháp.');
    if((!old.value.url||p.price>0||get('SELECT 1 FROM cash_prices WHERE product_id=?',pid))&&!get("SELECT 1 FROM builds WHERE product_id=? AND version=? AND state IN ('quarantine','scanned','approved')",pid,old.value.version))fail(409,'Cần tải ZIP đúng phiên bản trước khi gửi duyệt.');
    run("UPDATE release_proposals SET state='pending',reason='',revision=revision+1,updated=? WHERE id=?",date(),old.id);
   }else if(b.action==='withdraw'&&old.state==='pending')run("UPDATE release_proposals SET state='draft',revision=revision+1,updated=? WHERE id=?",date(),old.id);
   else if(b.action==='cancel'&&old.state!=='pending')run("UPDATE release_proposals SET state='cancelled',revision=revision+1,updated=? WHERE id=?",date(),old.id);
   else fail(400,'Thao tác không hợp lệ.');
  }audit(id,'release.'+b.action,pid);return {proposal:active(pid)};
 })}
 function review(actor,b){return tx(()=>{const old=encode(get("SELECT * FROM release_proposals WHERE id=? AND state='pending'",integer(b.id,1,1e12)));if(!old||old.revision!==integer(b.revision,0,1e12))fail(409,'Hồ sơ không còn chờ duyệt hoặc đã đổi.');const p=product(old.product_id),v=old.value;
  if(b.accept===false){run("UPDATE release_proposals SET state='rejected',reason=?,revision=revision+1,updated=? WHERE id=?",str(b.reason,500),date(),old.id);audit(actor,'release.reject',p.id);return {ok:true}}
  if(b.accept!==true)fail(400,'Quyết định không hợp lệ.');
  if(v.version===p.version)fail(409,'Phiên bản trùng.');
  if((!v.url||p.price>0||get('SELECT 1 FROM cash_prices WHERE product_id=?',p.id))&&!get("SELECT 1 FROM builds WHERE product_id=? AND version=? AND state='approved'",p.id,v.version))fail(409,'Build đúng phiên bản phải được quét và duyệt.');
  // ID, giá, chủ sở hữu, ledger, đơn hàng, đánh giá và thư viện không đổi.
  run('UPDATE products SET title=?,description=?,category=?,engine=?,platform=?,version=?,license=?,url=?,video=?,caption=? WHERE id=?',v.title,v.description,v.category,v.engine,v.platform,v.version,v.license,v.url,v.video,v.caption,p.id);
  run('UPDATE release_build_gates SET visible=1 WHERE product_id=? AND version=?',p.id,v.version);
  run('INSERT INTO release_history(product_id,version,notes,created,proposal_id) VALUES(?,?,?,?,?)',p.id,v.version,v.notes,date(),old.id);
  run("UPDATE release_proposals SET state='approved',revision=revision+1,updated=? WHERE id=?",date(),old.id);audit(actor,'release.approve',p.id);return {ok:true};
 })}
 return {ownerView,pending,mutate,review,history};
}
