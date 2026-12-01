// Video do người dùng sở hữu. URL tải lên một lần, video riêng tư, cấp token xem sau kiểm duyệt.
const error=(status,message)=>{throw Object.assign(Error(message),{status})};
const uidPattern=/^[a-f0-9]{32}$/i;
export function normalizeCaptions(input){
 if(typeof input!=='string'||Buffer.byteLength(input)>48000)error(400,'Phụ đề tối đa 48 KB.');
 let s=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
 if(!s.startsWith('WEBVTT'))s='WEBVTT\n\n'+s.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,'$1.$2');
 const blocks=s.split(/\n\s*\n/);if(blocks.shift()!=='WEBVTT'||!blocks.length||blocks.length>1000)error(400,'Định dạng WebVTT/SRT không hợp lệ.');
 const time=v=>{const parts=v.split(':');const sec=Number(parts.pop()),min=Number(parts.pop()),hr=Number(parts.pop()||0);return (hr*3600+min*60+sec)*1000};
 let last=-1;const output=[];for(const b of blocks){const lines=b.split('\n');if(/^\d+$/.test(lines[0]))lines.shift();const m=lines.shift()?.match(/^((?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3}) --> ((?:\d{2}:)?[0-5]\d:[0-5]\d\.\d{3})$/);if(!m||!lines.length||time(m[1])<last||time(m[2])<=time(m[1])||time(m[2])>600000||lines.some(l=>/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(l)))error(400,'Phụ đề cần mốc giờ tăng dần, nội dung văn bản thuần và tối đa 10 phút.');last=time(m[1]);output.push(m[0]+'\n'+lines.join('\n'));}return 'WEBVTT\n\n'+output.join('\n\n')+'\n';
}
export function streamProvider(env=process.env,request=fetch){
 if(env.FG_STREAM_ENABLED!=='yes')return null;
 const account=env.FG_STREAM_ACCOUNT,token=env.FG_STREAM_TOKEN,customer=env.FG_STREAM_CUSTOMER;
 if(!uidPattern.test(account||'')||!token||! /^[a-z0-9-]{4,64}$/.test(customer||''))return null;
 const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/stream';
 async function call(path,method='GET',body){const headers={Authorization:'Bearer '+token};if(body&&!(body instanceof FormData)){headers['Content-Type']='application/json';body=JSON.stringify(body)}let r;try{r=await request(base+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(15000)})}catch{error(502,'Không kết nối được dịch vụ video.')}let j;try{j=await r.json()}catch{error(502,'Dịch vụ video trả dữ liệu không hợp lệ.')}if(!r.ok||j.success!==true||!j.result)error(502,'Dịch vụ video từ chối yêu cầu.');return j.result}
 const validUid=id=>{if(!uidPattern.test(id||''))error(502,'Mã video không hợp lệ.');return id};
 return {async create(user,origin){const d=await call('/direct_upload','POST',{maxDurationSeconds:600,allowedOrigins:[new URL(origin).hostname],creator:'fg-'+user,expiry:new Date(Date.now()+20*60000).toISOString(),requireSignedURLs:true});const u=new URL(d.uploadURL);if(u.origin!=='https://upload.videodelivery.net'||u.username||u.password)error(502,'Địa chỉ tải lên không hợp lệ.');return {uid:validUid(d.uid),uploadURL:u.href}},async status(id){const d=await call('/'+validUid(id));return {ready:d.readyToStream===true&&d.requireSignedURLs===true&&Number.isFinite(d.duration)&&d.duration>0&&d.duration<=600}},async captions(id,lang,text){const f=new FormData();f.append('file',new Blob([text],{type:'text/vtt'}),'captions.vtt');return call('/'+validUid(id)+'/captions/'+encodeURIComponent(lang),'PUT',f)},async player(id){const d=await call('/'+validUid(id)+'/token','POST',{exp:Math.floor(Date.now()/1000)+900});if(!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(d.token||''))error(502,'Token video không hợp lệ.');return 'https://customer-'+customer+'.cloudflarestream.com/'+d.token+'/iframe'}};
}
export function media({db,get,all,run,tx,fail,integer,date,audit,provider,origin,verified,maxPerUser=5,maxTotal=100}){
 if(!Number.isSafeInteger(maxPerUser)||maxPerUser<1||!Number.isSafeInteger(maxTotal)||maxTotal<1)throw Error('Giới hạn video không hợp lệ.');
 db.exec(`CREATE TABLE IF NOT EXISTS media_videos(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,target_id INTEGER NOT NULL,uid TEXT UNIQUE,state TEXT NOT NULL,created TEXT NOT NULL);CREATE TABLE IF NOT EXISTS media_captions(video_id INTEGER NOT NULL REFERENCES media_videos(id),language TEXT NOT NULL,PRIMARY KEY(video_id,language));`);
 const cache=new Map();const visible=v=>v.kind==='post'?!!get('SELECT 1 FROM posts WHERE id=? AND hidden=0',v.target_id):!!get("SELECT 1 FROM products WHERE id=? AND status='published'",v.target_id);
 const lookup=id=>{const v=get('SELECT * FROM media_videos WHERE id=?',integer(id,1,1e12));if(!v)fail(404,'Không tìm thấy video.');return v};
 const own=(v,id)=>{if(v.owner_id!==id)fail(403,'Không có quyền với video này.');return v};
 const metadata=v=>({id:v.id,kind:v.kind,target_id:v.target_id,state:v.state,created:v.created,languages:all('SELECT language FROM media_captions WHERE video_id=? ORDER BY language',v.id).map(x=>x.language)});
 function attach(kind,rows){return rows.map(x=>({...x,mediaId:get("SELECT id FROM media_videos WHERE kind=? AND target_id=? AND state='approved' ORDER BY id DESC LIMIT 1",kind,x.id)?.id??null}))}
 async function play(v){if(!provider)fail(503,'Video hosting chưa cấu hình.');const c=cache.get(v.id);if(c&&c.until>Date.now())return c.url;const url=await provider.player(v.uid);if(cache.size>=200)cache.delete(cache.keys().next().value);cache.set(v.id,{url,until:Date.now()+600000});return url}
 async function publicRoute({p,m,json}){const x=p.match(/^\/api\/media\/play\/(\d+)$/);if(m!=='GET'||!x)return false;const v=lookup(Number(x[1]));if(v.state!=='approved'||!visible(v))fail(404,'Video chưa công khai.');json({url:await play(v)});return true}
 async function route({p,m,json,id,a,req,body}){
  if(m==='GET'&&p==='/api/media'){json({enabled:!!provider,videos:all('SELECT * FROM media_videos WHERE owner_id=? ORDER BY id DESC LIMIT 100',id).map(metadata)});return true}
  if(m==='GET'&&p==='/api/admin/media'){json(all("SELECT * FROM media_videos WHERE state IN ('uploading','captioning','caption_error','ready','approved','creation_unknown') ORDER BY id DESC LIMIT 100").map(metadata));return true}
  if(m!=='POST'||!['/api/media/create','/api/media/refresh','/api/media/captions','/api/media/preview','/api/admin/media/review','/api/admin/media/preview'].includes(p))return false;
  if(!provider)fail(503,'Video hosting chưa cấu hình.');const b=await body(req);
  if(p==='/api/media/create'){
   if(!verified(id))fail(403,'Cần xác minh email trước khi tải video.');if(b.rights!==true)fail(400,'Cần xác nhận quyền sử dụng video.');const kind=b.kind,target=integer(b.target_id,1,1e12);const item=kind==='post'?get('SELECT user_id AS owner FROM posts WHERE id=? AND hidden=0',target):kind==='product'?get("SELECT owner_id AS owner FROM products WHERE id=? AND status!='rejected'",target):null;if(!item||item.owner!==id)fail(403,'Chỉ tải video cho nội dung của bạn.');
   const n=tx(()=>{if(get('SELECT count(*) n FROM media_videos WHERE owner_id=?',id).n>=maxPerUser||get('SELECT count(*) n FROM media_videos').n>=maxTotal)fail(409,'Đã đạt giới hạn video, liên hệ quản trị.');if(get("SELECT 1 FROM media_videos WHERE kind=? AND target_id=? AND state IN ('creating','uploading','captioning','ready','approved')",kind,target))fail(409,'Nội dung đã có video.');return Number(run("INSERT INTO media_videos(owner_id,kind,target_id,state,created) VALUES(?,?,?,'creating',?)",id,kind,target,date()).lastInsertRowid)});
   try{const d=await provider.create(id,origin);run("UPDATE media_videos SET uid=?,state='uploading' WHERE id=?",d.uid,n);json({id:n,uploadURL:d.uploadURL},201)}catch(e){run("UPDATE media_videos SET state='creation_unknown' WHERE id=?",n);throw e}return true;
  }
  const v=lookup(b.id);if(!p.startsWith('/api/admin/'))own(v,id);
  if(p==='/api/media/refresh'){if(v.state!=='uploading')fail(409,'Video không chờ xử lý.');const s=await provider.status(v.uid);if(s.ready)run("UPDATE media_videos SET state='ready' WHERE id=? AND state='uploading'",v.id);json(metadata(lookup(v.id)));return true}
  if(p==='/api/media/captions'){if(v.state!=='ready')fail(409,'Chỉ thêm phụ đề trước khi kiểm duyệt.');if(!['vi','en'].includes(b.language))fail(400,'Chỉ hỗ trợ phụ đề tiếng Việt/Anh.');const text=normalizeCaptions(b.text);if(!run("UPDATE media_videos SET state='captioning' WHERE id=? AND state='ready'",v.id).changes)fail(409,'Trạng thái đã thay đổi.');try{await provider.captions(v.uid,b.language,text);tx(()=>{run('INSERT OR IGNORE INTO media_captions VALUES(?,?)',v.id,b.language);run("UPDATE media_videos SET state='ready' WHERE id=? AND state='captioning'",v.id)})}catch(e){run("UPDATE media_videos SET state='caption_error' WHERE id=? AND state='captioning'",v.id);throw e}json({ok:true});return true}
  if(p.endsWith('/preview')){if(!['ready','approved'].includes(v.state))fail(409,'Video chưa xử lý xong.');json({url:await play(v)});return true}
  if(p==='/api/admin/media/review'){if(typeof b.accept!=='boolean')fail(400,'Cần chọn duyệt hoặc từ chối.');if(b.accept&&(v.state!=='ready'||!(await provider.status(v.uid)).ready))fail(409,'Video chưa đủ điều kiện duyệt.');tx(()=>{if(!run(b.accept?"UPDATE media_videos SET state=? WHERE id=? AND state='ready'":"UPDATE media_videos SET state=? WHERE id=? AND state IN ('ready','approved','uploading','caption_error','creation_unknown')",b.accept?'approved':'rejected',v.id).changes)fail(409,'Video không còn chờ duyệt.');audit(id,'media.'+(b.accept?'approved':'rejected'),v.id)});cache.delete(v.id);json({ok:true});return true}
  return false;
 }
 return {attach,publicRoute,route,enabled:!!provider};
}
