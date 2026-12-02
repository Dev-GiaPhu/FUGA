import {skillArcade} from './skill-arcade.mjs';
import { multipart } from './multipart.mjs';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { normalizeTheme, defaultTheme } from './public/theme.mjs';
import { fetchSheetAssets,assetIdentity,publicCover } from './sheets.mjs';
import { expansion } from './expansion.mjs';
import { social } from './social.mjs';
import { rewardPolicy } from './rewards.mjs';
import { activities } from './activities.mjs';
import { payosProvider } from './payment.mjs';
import { identity,mailProvider } from './identity.mjs';
import { mfa } from './mfa.mjs';
import {media,streamProvider} from './media.mjs';
import {finance,payoutProvider} from './finance.mjs';
import {accountStatus} from './ecosystem-account.mjs';
import {membership} from './membership.mjs';
import {googleAuth,googleProvider} from './google-auth.mjs';
import {moderation} from './moderation.mjs';
import {productImages} from './product-images.mjs';
import {forum} from './forum.mjs';
import {missions} from './missions.mjs';
import {teamWorkspace} from './team-workspace.mjs';
import {jamContest} from './jam-contest.mjs';
import {portfolios} from './portfolio.mjs';
import {releases} from './releases.mjs';
import {quizForDay} from './quiz.mjs';
import {arcadeWorld} from './arcade-world.mjs';
import pkg from './package.json' with {type:'json'};
const version=pkg.version;
const hash=x=>createHash('sha256').update(x).digest('hex');
const token=()=>randomBytes(32).toString('hex');
const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const date=()=>new Date().toISOString();
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const str=(v,max,min=1)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max)fail(400,'Nội dung không hợp lệ.');return v.trim()};
const integer=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)fail(400,'Giá trị số không hợp lệ.');return v};
const https=v=>{if(!v)return '';let u;try{u=new URL(str(v,2048))}catch{fail(400,'URL không hợp lệ.')}if(u.protocol!=='https:'||u.username||u.password)fail(400,'Chỉ hỗ trợ liên kết HTTPS.');return u.href};
const video=v=>{if(!v)return '';const u=new URL(https(v));let id=u.hostname==='youtu.be'?u.pathname.slice(1):['www.youtube.com','youtube.com'].includes(u.hostname)&&u.pathname==='/watch'?u.searchParams.get('v'):'';if(!/^[\w-]{11}$/.test(id||''))fail(400,'Hãy dùng liên kết video YouTube hợp lệ.');return id};
const schema=`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,password TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'member',bio TEXT NOT NULL DEFAULT '',skills TEXT NOT NULL DEFAULT '',public_profile INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),amount INTEGER NOT NULL CHECK(amount!=0),reason TEXT NOT NULL,ref TEXT NOT NULL,created TEXT NOT NULL,UNIQUE(user_id,reason,ref));
CREATE INDEX IF NOT EXISTS ledger_recent ON ledger(user_id,id DESC);
CREATE INDEX IF NOT EXISTS ledger_reason ON ledger(reason,id DESC);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),title TEXT NOT NULL,body TEXT NOT NULL,category TEXT NOT NULL,video TEXT NOT NULL,caption TEXT NOT NULL,created TEXT NOT NULL,hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY,post_id INTEGER NOT NULL REFERENCES posts(id),user_id INTEGER NOT NULL REFERENCES users(id),body TEXT NOT NULL,created TEXT NOT NULL,hidden INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),post_id INTEGER NOT NULL REFERENCES posts(id),reason TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'open',UNIQUE(user_id,post_id));
CREATE TABLE IF NOT EXISTS products(id INTEGER PRIMARY KEY,owner_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL CHECK(kind IN ('game','asset')),title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,engine TEXT NOT NULL,platform TEXT NOT NULL,version TEXT NOT NULL,license TEXT NOT NULL,url TEXT NOT NULL,video TEXT NOT NULL,caption TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),status TEXT NOT NULL DEFAULT 'pending',created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS product_review_state(product_id INTEGER PRIMARY KEY REFERENCES products(id),revision INTEGER NOT NULL,reason TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS library(user_id INTEGER NOT NULL REFERENCES users(id),product_id INTEGER NOT NULL REFERENCES products(id),created TEXT NOT NULL,PRIMARY KEY(user_id,product_id));
CREATE TABLE IF NOT EXISTS reviews(user_id INTEGER NOT NULL,product_id INTEGER NOT NULL,rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),body TEXT NOT NULL,PRIMARY KEY(user_id,product_id),FOREIGN KEY(user_id,product_id) REFERENCES library(user_id,product_id));
CREATE TABLE IF NOT EXISTS premium(user_id INTEGER PRIMARY KEY REFERENCES users(id),expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS arcade(user_id INTEGER NOT NULL REFERENCES users(id),day TEXT NOT NULL,score INTEGER NOT NULL,PRIMARY KEY(user_id,day));
CREATE TABLE IF NOT EXISTS theme_revisions(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL REFERENCES users(id),value TEXT NOT NULL,created TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sheet_assets(source_key TEXT PRIMARY KEY,product_id INTEGER NOT NULL REFERENCES products(id));
CREATE TABLE IF NOT EXISTS sheet_distribution(product_id INTEGER PRIMARY KEY REFERENCES products(id),revision INTEGER NOT NULL,enabled INTEGER NOT NULL,license TEXT NOT NULL,reference TEXT NOT NULL,updated TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS release_build_gates(product_id INTEGER NOT NULL REFERENCES products(id),version TEXT NOT NULL,visible INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(product_id,version));
CREATE TABLE IF NOT EXISTS sheet_asset_covers(product_id INTEGER PRIMARY KEY REFERENCES products(id),url TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sheet_asset_state(product_id INTEGER PRIMARY KEY REFERENCES products(id),last_seen TEXT NOT NULL,missing_runs INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS sheet_sync_status(id INTEGER PRIMARY KEY CHECK(id=1),created TEXT NOT NULL,state TEXT NOT NULL,message TEXT NOT NULL); 
CREATE TABLE IF NOT EXISTS sheet_sync_runs(id INTEGER PRIMARY KEY,created TEXT NOT NULL,added INTEGER NOT NULL,updated INTEGER NOT NULL,unchanged INTEGER NOT NULL,missing INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS backup_runs(id INTEGER PRIMARY KEY,created TEXT NOT NULL,state TEXT NOT NULL,detail TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor INTEGER NOT NULL REFERENCES users(id),action TEXT NOT NULL,ref TEXT NOT NULL,created TEXT NOT NULL);`;
export function makeCore({db,transaction,staticFile,storageFactory,secure=true,origin='http://127.0.0.1:8788',sheetFetch=fetchSheetAssets,provider=payosProvider(),storageDirectory,scanner,feeBps=process.env.FG_FEE_BPS===undefined?null:Number(process.env.FG_FEE_BPS),payoutEnabled=false,syncMinutes=0,autoPublishSheet=false,sheetSeed=null,freeMode=false,syncEnabled=false,backupEnabled=false,scannerAvailable=!!scanner,mailer=mailProvider(),activityClock=Date.now,requireVerified=process.env.FG_ENABLE_REAL_PAYMENTS==='yes',requireAdminMfa=process.env.FG_REQUIRE_ADMIN_MFA==='yes',trustTunnel=process.env.FG_TRUST_TUNNEL==='yes',maxBuildBytes=100*1024*1024,persistentRateLimits=false,mediaProvider=streamProvider(),mediaMaxPerUser=5,mediaMaxTotal=100,settlementProvider=payoutProvider(),financeKey=process.env.FG_FINANCE_KEY,financeClock=Date.now,multipartStorage=null,imageStorage=null,google=googleProvider()}={}){
 db.exec(schema);
 const get=(sql,...a)=>db.prepare(sql).get(...a),all=(sql,...a)=>db.prepare(sql).all(...a),run=(sql,...a)=>db.prepare(sql).run(...a);
 // Giao dịch đồng bộ: kiểm tra số dư và ghi sổ cái/cấp quyền trong cùng một transaction.
 function tx(fn){if(transaction)return transaction(fn);db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
 const balance=id=>get('SELECT COALESCE(SUM(amount),0) AS n FROM ledger WHERE user_id=?',id).n;
 const grant=(id,amount,reason,ref)=>run('INSERT INTO ledger(user_id,amount,reason,ref,created) VALUES(?,?,?,?,?)',id,amount,reason,ref,date());
 const audit=(id,action,ref)=>run('INSERT INTO audit(actor,action,ref,created) VALUES(?,?,?,?)',id,action,String(ref),date());
 const identityService=identity({db,get,run,tx,fail,str,mailer});
 const moderationService=moderation({db,get,all,run,tx,fail,str,integer,date,audit});
 const adminMfa=mfa({db,get,run,tx,fail});
 function bootstrapAdmin(email,password){if(get("SELECT 1 FROM users WHERE role='admin'"))fail(409,'Admin đã được tạo.');const id=createUser(email,'Quản trị viên',password,'admin');try{return {email,...adminMfa.enroll(id)}}catch(e){run('DELETE FROM users WHERE id=?',id);throw e}}
 function enrollAdmin(email){const u=get("SELECT id,email FROM users WHERE email=? AND role='admin'",String(email).toLowerCase());if(!u)fail(404,'Không tìm thấy admin.');return {email:u.email,...adminMfa.enroll(u.id)}}
 const publicUser=u=>({id:u.id,name:u.name,role:u.role,bio:u.bio,skills:u.skills,public_profile:u.public_profile,emailVerified:identityService.verified(u.id),googleLinked:googleService.linked(u.id),points:balance(u.id),premiumUntil:get('SELECT expires FROM premium WHERE user_id=?',u.id)?.expires||0});
 const rates=new Map();if(persistentRateLimits)db.exec('CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,n INTEGER NOT NULL,expires INTEGER NOT NULL)');let nextPrune=0;function limit(key,max,window){if(persistentRateLimits){const now=Date.now(),k=hash(key);if(now>=nextPrune){run('DELETE FROM rate_limits WHERE expires<=?',now);nextPrune=now+60000;}const r=get('SELECT n,expires FROM rate_limits WHERE key=?',k);if(r&&r.expires>now&&r.n>=max)fail(429,'Quá nhiều yêu cầu. Vui lòng thử lại sau.');if(r&&r.expires>now)run('UPDATE rate_limits SET n=n+1 WHERE key=?',k);else run('INSERT INTO rate_limits VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET n=1,expires=excluded.expires',k,now+window);return;}const now=Date.now();if(rates.size>10000){for(const [k,v] of rates)if(v.end<now)rates.delete(k);if(rates.size>10000)fail(429,'Máy chủ bận.')}let r=rates.get(key);if(!r||r.end<now){r={n:0,end:now+window};rates.set(key,r)}if(++r.n>max)fail(429,'Quá nhiều yêu cầu. Vui lòng thử lại sau.')}
 function loginCookie(res,t){res.setHeader('Set-Cookie',`fg_session=${t}; Path=/; HttpOnly; SameSite=Strict; ${secure?'Secure; ':''}Max-Age=${t?604800:0}`)}
 function session(req){const t=(req.headers.cookie||'').match(/(?:^|;\s*)fg_session=([a-f0-9]{64})(?:;|$)/)?.[1];const user=t?get('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token_hash=? AND s.expires>?',hash(t),Date.now()):null;return user&&!moderationService.blocked(user.id)?user:null}
 function auth(req,admin=false){const u=session(req);if(!u)fail(401,'Vui lòng đăng nhập.');if(admin&&u.role!=='admin')fail(403,'Không có quyền quản trị.');if(admin&&requireAdminMfa&&!adminMfa.enabled(u.id))fail(403,'Admin chưa thiết lập xác thực hai bước.');return u}
 async function body(req){if(!(req.headers['content-type']||'').startsWith('application/json'))fail(415,'Yêu cầu JSON.');let n=0;const chunks=[];for await(const c of req){n+=c.length;if(n>65536)fail(413,'Nội dung quá lớn.');chunks.push(c)}let v;try{v=JSON.parse(Buffer.concat(chunks))}catch{fail(400,'JSON không hợp lệ.')}if(!v||typeof v!=='object'||Array.isArray(v))fail(400,'JSON không hợp lệ.');return v}
 function issue(res,id){if(moderationService.blocked(id))fail(403,'Tài khoản bị khóa. Liên hệ quản trị viên.');const t=token();run('INSERT INTO sessions VALUES(?,?,?)',hash(t),id,Date.now()+604800000);loginCookie(res,t)}
 function createUser(email,name,password,role='member'){email=str(email,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Email không hợp lệ.');name=str(name,60);if(typeof password!=='string'||password.length<12||password.length>128)fail(400,'Mật khẩu cần từ 12 đến 128 ký tự.');if(get('SELECT id FROM users WHERE email=?',email))fail(409,'Email đã được sử dụng.');const salt=randomBytes(16).toString('hex');const digest=scryptSync(password,salt,64).toString('hex');return Number(run('INSERT INTO users(email,name,password,role) VALUES(?,?,?,?)',email,name,salt+':'+digest,role).lastInsertRowid)}
 const googleService=googleAuth({db,get,run,tx,fail,origin,secure,provider:google,createUser,issue,audit,session});
 function requireProduct(id){const p=get('SELECT * FROM products WHERE id=? AND status=? AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=products.id AND ss.missing_runs>=2)',id,'published');if(!p)fail(404,'Không tìm thấy sản phẩm.');return p}
 const publicSelect="SELECT p.id,p.title,p.description,p.category,p.engine,p.platform,p.version,p.license,p.kind,p.video,p.caption,p.price,p.status,p.created,u.name AS creator,CASE WHEN p.kind='asset' AND (p.price=0 OR EXISTS(SELECT 1 FROM sheet_assets sa WHERE sa.product_id=p.id)) THEN p.url ELSE NULL END AS source,COALESCE(cp.amount,0) AS cashPrice,(SELECT AVG(rating) FROM reviews r WHERE r.product_id=p.id) AS rating,(SELECT COUNT(*) FROM reviews r WHERE r.product_id=p.id) AS reviewCount FROM products p JOIN users u ON p.owner_id=u.id LEFT JOIN cash_prices cp ON cp.product_id=p.id WHERE p.status='published' AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=p.id AND ss.missing_runs>=2)";
 function publicProducts(){return all(publicSelect+" ORDER BY p.id DESC LIMIT 200")}
 function catalogPage(u){
  const kind=u.searchParams.get('kind');if(!['game','asset'].includes(kind))fail(400,'Loại sản phẩm không hợp lệ.');
  const q=str(u.searchParams.get('q')||'',150,0),category=str(u.searchParams.get('category')||'',60,0),engine=str(u.searchParams.get('engine')||'',60,0),price=u.searchParams.get('price')||'',sort=u.searchParams.get('sort')||'';
  if(!['','free','points','cash','source'].includes(price)||!['','rating','name','popular'].includes(sort))fail(400,'Bộ lọc không hợp lệ.');
  const offset=integer(Number(u.searchParams.get('offset')||0),0,1000000);
  const parts=['p.kind=?'],args=[kind];
  if(q){parts.push("(instr(lower(p.title||' '||p.description||' '||p.category||' '||p.engine||' '||u.name),lower(?))>0)");args.push(q)}
  if(category){parts.push('p.category=?');args.push(category)}if(engine){parts.push('p.engine=?');args.push(engine)}
  if(price==='free')parts.push('p.price=0 AND COALESCE(cp.amount,0)=0 AND NOT EXISTS(SELECT 1 FROM sheet_assets sa WHERE sa.product_id=p.id AND NOT EXISTS(SELECT 1 FROM sheet_distribution sd WHERE sd.product_id=p.id AND sd.enabled=1))');if(price==='source')parts.push('EXISTS(SELECT 1 FROM sheet_assets sa WHERE sa.product_id=p.id AND NOT EXISTS(SELECT 1 FROM sheet_distribution sd WHERE sd.product_id=p.id AND sd.enabled=1))');if(price==='points')parts.push('p.price>0 AND COALESCE(cp.amount,0)=0');if(price==='cash')parts.push('COALESCE(cp.amount,0)>0');
  const where=parts.join(' AND '),total=get("SELECT COUNT(*) AS n FROM products p JOIN users u ON u.id=p.owner_id LEFT JOIN cash_prices cp ON cp.product_id=p.id WHERE p.status='published' AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=p.id AND ss.missing_runs>=2) AND "+where,...args).n;
  const order=({rating:'rating DESC,reviewCount DESC,p.id DESC',name:'p.title COLLATE NOCASE ASC,p.id DESC',popular:'(SELECT COUNT(*) FROM library l WHERE l.product_id=p.id) DESC,p.id DESC'})[sort]||'p.id DESC';
  const rows=all(publicSelect+' AND '+where+' ORDER BY '+order+' LIMIT 24 OFFSET ?',...args,offset);
  const facets=k=>all("SELECT DISTINCT "+k+" AS value FROM products WHERE status='published' AND kind=? ORDER BY "+k+" LIMIT 250",kind).map(r=>r.value);
  return {items:images.attach(videoService.attach('product',extra.extendProducts(rows))),total,offset,limit:24,categories:facets('category'),engines:facets('engine')};
 }
 const membershipService=membership({db,get,all,run,tx,fail,str,integer,date,audit,balance,grant,token});
 const extra=expansion({db,get,all,run,tx,fail,str,integer,date,audit,requireProduct,provider,storageDirectory,storageFactory,scanner,feeBps,payoutEnabled:payoutEnabled||!!(settlementProvider&&provider),membership:membershipService});
 const uploads=multipart({db,get,all,run,tx,fail,str,integer,date,audit,storage:multipartStorage,verified:identityService.verified});
 const contests=jamContest({db,get,all,run,tx,fail,str,integer,date,audit,requireProduct});
 const releaseService=releases({db,get,all,run,tx,fail,str,integer,https,video,date,audit,approvedBuild:extra.approvedBuild});
 const community=social({db,get,all,run,tx,fail,str,integer,date,day,requireProduct});
 const teamsWorkspace=teamWorkspace({db,get,all,run,tx,fail,str,integer,date,audit});
 const rewardService=rewardPolicy({db,get,all,run,tx,fail,integer,day,date,audit,balance,grant});
 const financeService=finance({db,get,all,run,tx,fail,str,integer,date,audit,revenue:extra.revenue,provider:settlementProvider,paymentProvider:provider,verified:identityService.verified,encryptionKey:financeKey,clock:financeClock});
 const videoService=media({db,get,all,run,tx,fail,integer,date,audit,provider:mediaProvider,origin,verified:identityService.verified,maxPerUser:mediaMaxPerUser,maxTotal:mediaMaxTotal});
 const skillGames=skillArcade({db,get,all,run,tx,fail,day,balance,grant,clock:activityClock,isAdmin:id=>get('SELECT role FROM users WHERE id=?',id)?.role==='admin'});
 const arcadeActivities=activities({db,get,run,all,tx,fail,clock:activityClock});
 const world=arcadeWorld({db,get,run,tx,fail,integer,clock:activityClock});
 const images=productImages({db,get,all,run,tx,fail,integer,date,audit,storage:imageStorage});
 const forumService=forum({db,get,all,run,tx,fail,integer,str,date,audit,video,attachMedia:rows=>videoService.attach('post',rows)});
 const missionService=missions({db,get,all,run,tx,fail,integer,day,date,audit,balance,grant,modernOnly:freeMode,verified:id=>identityService.verified(id)});
 const portfolioService=portfolios({db,get,all,run,tx,fail,str,integer,date,audit,publicStyle:membershipService.publicStyle,publicProducts:id=>images.attach(videoService.attach('product',extra.extendProducts(all(publicSelect+' AND p.owner_id=? ORDER BY p.id DESC LIMIT 50',id))))});
 const activeTheme=()=>{const r=get('SELECT * FROM theme_revisions ORDER BY id DESC LIMIT 1');return r?{id:r.id,value:JSON.parse(r.value)}:{id:0,value:defaultTheme}};
 const questions=()=>quizForDay(day());
 const files=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.mjs',['app.mjs','text/javascript; charset=utf-8']],['/arcade-world.mjs',['arcade-world.mjs','text/javascript; charset=utf-8']],['/skill-arcade.mjs',['skill-arcade.mjs','text/javascript; charset=utf-8']],['/snake.mjs',['snake.mjs','text/javascript; charset=utf-8']],['/dev-challenges.mjs',['dev-challenges.mjs','text/javascript; charset=utf-8']],['/arcade-next.mjs',['arcade-next.mjs','text/javascript; charset=utf-8']],['/arcade-next-ui.mjs',['arcade-next-ui.mjs','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']],['/theme.mjs',['theme.mjs','text/javascript; charset=utf-8']],['/logo.png',['logo.png','image/png']],['/fg-design-system.css',['fg-design-system.css','text/css; charset=utf-8']],['/theme-sync.js',['theme-sync.js','text/javascript; charset=utf-8']]]);
 // Đồng bộ nguồn chính thức, công bố danh mục khi được bật; không cấp quyền phân phối.
 let syncing=false;async function syncAssets(id,{seed=false}={}){if(syncing)fail(409,'Đang đồng bộ.');syncing=true;let stage='SHEET_READ';try{const rows=seed?sheetSeed?.items:await sheetFetch();if(!Array.isArray(rows))fail(502,'Dữ liệu Sheet không hợp lệ.');
  stage='SHEET_WRITE';return tx(()=>{let added=0,updated=0,unchanged=0,missing=0;const existing=all('SELECT s.source_key,p.id,p.title,p.category,p.url,p.engine,p.status FROM sheet_assets s JOIN products p ON p.id=s.product_id'),byKey=new Map();
   for(const x of existing){let key;try{key=assetIdentity(x.source_key)}catch{}if(key)byKey.set(key,x)}
   if(!rows.length)fail(409,'Sheet rỗng hoặc chưa tính xong công thức. Giữ nguyên toàn bộ danh mục.');
   const seen=new Set();
   for(const item of rows){let key;try{key=assetIdentity(item.url)}catch{}if(!key)continue;const title=str(item.title,120),category=str(item.category,60),url=https(item.url),engine=new URL(url).hostname==='assetstore.unity.com'?'Unity':new URL(url).hostname.endsWith('.itch.io')?'itch.io / kiểm tra tương thích':'Fab / kiểm tra tương thích';
    if(seen.has(key))continue;seen.add(key);const old=byKey.get(key);let pid;
    if(old){pid=old.id;if(old.title!==title||old.category!==category||old.url!==url||old.engine!==engine){run('UPDATE products SET title=?,category=?,url=?,engine=? WHERE id=?',title,category,url,engine,pid);updated++}else unchanged++;if(autoPublishSheet&&old.status==='pending'&&!get('SELECT 1 FROM product_review_state WHERE product_id=?',pid))run("UPDATE products SET status='published' WHERE id=? AND status='pending'",pid)}
    else{const n=run('INSERT INTO products(owner_id,kind,title,description,category,engine,platform,version,license,url,video,caption,price,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,'asset',title,'Danh mục nguồn chính thức. Giá và quyền sử dụng xem tại cửa hàng gốc; FG không phân phối lại file.',category,engine,'Kiểm tra tương thích tại nguồn','Xem nguồn chính thức','Kiểm tra giấy phép tại nguồn chính thức',url,'','',0,autoPublishSheet?'published':'pending',date());pid=Number(n.lastInsertRowid);run('INSERT INTO sheet_assets VALUES(?,?)',url,pid);added++}
    if(Object.hasOwn(item,'cover')){const cover=publicCover(item.cover),prev=get('SELECT url FROM sheet_asset_covers WHERE product_id=?',pid)?.url;if(cover&&cover!==prev)run('INSERT INTO sheet_asset_covers VALUES(?,?) ON CONFLICT(product_id) DO UPDATE SET url=excluded.url',pid,cover);else if(!cover&&prev)run('DELETE FROM sheet_asset_covers WHERE product_id=?',pid)}
    const prior=get('SELECT missing_runs FROM sheet_asset_state WHERE product_id=?',pid);if(!prior||prior.missing_runs>0||!old||old.title!==title||old.category!==category||old.url!==url||old.engine!==engine)run('INSERT INTO sheet_asset_state VALUES(?,?,0) ON CONFLICT(product_id) DO UPDATE SET last_seen=excluded.last_seen,missing_runs=0',pid,date());
   }
   if(existing.length&&!seen.size)fail(409,'Không còn nguồn hợp lệ; giữ nguyên danh mục.');
   if(!seed)for(const [key,x] of byKey){if(!seen.has(key)){run("INSERT INTO sheet_asset_state VALUES(?, '',1) ON CONFLICT(product_id) DO UPDATE SET missing_runs=MIN(2,sheet_asset_state.missing_runs+1)",x.id);missing++}}
   if(seed){audit(id,'assets.seed',added);return {added,updated,unchanged,missing,seed:true};}run('INSERT INTO sheet_sync_runs(created,added,updated,unchanged,missing) VALUES(?,?,?,?,?)',date(),added,updated,unchanged,missing);run("INSERT INTO sheet_sync_status VALUES(1,?,'ok','') ON CONFLICT(id) DO UPDATE SET created=excluded.created,state=excluded.state,message=excluded.message",date());audit(id,'assets.sync',added+updated);return {added,updated,unchanged,missing};
  })}catch(e){const raw=String(e.message||''),safeCode=e.sheetCode||stage,message=e.sheetCode?raw:/^(Google Sheets HTTP \d+\.|Không thể lấy token Google Sheets\.|Chưa cấu hình kết nối Google Sheets phía máy chủ\.|Không xác minh được header hoặc giới hạn hàng của Assets Game\.|Sheet không trả đầy đủ dữ liệu\.|Sheet thiếu cột yêu cầu\.|Sheet rỗng hoặc chưa tính xong công thức\. Giữ nguyên toàn bộ danh mục\.|Không còn nguồn hợp lệ; giữ nguyên danh mục\.)$/.test(raw)?raw:stage==='SHEET_WRITE'?'Không thể ghi danh mục vào SQLite; dữ liệu cũ được giữ nguyên.':'Không thể đọc dữ liệu Sheet trong Worker.';const detail='['+safeCode+'] '+message;if(seed){console.error('Asset seed:',safeCode);throw e}try{run("INSERT INTO sheet_sync_status VALUES(1,?,'failed',?) ON CONFLICT(id) DO UPDATE SET created=excluded.created,state=excluded.state,message=excluded.message",date(),detail)}catch{console.error('Không ghi được trạng thái đồng bộ.')}console.error('Asset sync:',safeCode);if(e.status&&[400,409,422].includes(e.status))throw e;fail(e.status||502,detail)}finally{syncing=false}}
 async function seedCatalog(){if(!autoPublishSheet||!sheetSeed?.items?.length||syncing||get("SELECT 1 FROM sheet_assets s JOIN products p ON p.id=s.product_id WHERE p.status='published' AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=p.id AND ss.missing_runs>=2) LIMIT 1")||get("SELECT 1 FROM audit WHERE action='assets.seed' LIMIT 1"))return;const owner=get("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1");if(!owner)return;try{await syncAssets(owner.id,{seed:true})}catch(e){console.error('Không thể nhập danh mục ban đầu.');}}
 const timer=Number.isInteger(syncMinutes)&&syncMinutes>=5?setInterval(()=>{const owner=get("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1");if(owner)syncAssets(owner.id).catch(e=>console.error('Đồng bộ thất bại:',e.message))},syncMinutes*60000):null;timer?.unref();
 const handle=async(req,res)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://i.ytimg.com https://assetstorev1-prd-cdn.unity3d.com https://img.itch.zone; frame-src https://www.youtube-nocookie.com https://*.cloudflarestream.com; connect-src 'self' https://upload.videodelivery.net; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");res.setHeader('Cache-Control','no-store');
  const json=(v,s=200)=>{res.writeHead(s,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(v))};
  try{const u=new URL(req.url,origin),p=u.pathname,m=req.method;const ip=trustTunnel&&typeof req.headers['cf-connecting-ip']==='string'&&/^[a-f0-9:.]{2,45}$/i.test(req.headers['cf-connecting-ip'])?req.headers['cf-connecting-ip']:req.socket.remoteAddress||'unknown';limit('ip:'+ip,240,60000);
   if(!p.startsWith('/api/')){if(m!=='GET'||!files.has(p))return json({error:'Không tìm thấy.'},404);const [f,t]=files.get(p);res.writeHead(200,{'Content-Type':t});return res.end(await staticFile(f))}
   if(m!=='GET'&&m!=='POST')fail(405,'Phương thức không hỗ trợ.');if(m==='POST'&&p==='/api/payment/webhook'){limit('webhook:'+ip,30,60000);return await extra.webhook(req,body,json)}if(m==='POST'&&req.headers.origin!==origin)fail(403,'Nguồn yêu cầu không hợp lệ.');
   if(await images.publicRoute({p,m,req,res,session}))return;
   if(await videoService.publicRoute({p,m,json}))return;
   if(m==='POST'&&p==='/api/auth/google/start'){limit('google-start:'+ip,8,600000);return json(googleService.start(req,res,await body(req)))}
   if(m==='GET'&&p==='/api/auth/google/callback'){limit('google-callback:'+ip,12,600000);return await googleService.callback(req,res,u)}
   if(p==='/api/ecosystem-account')return accountStatus(req,res,{origin,session,json});
   if(m==='GET'&&p==='/api/public-theme'){return json(activeTheme())}
   if(m==='GET'&&p==='/api/health'){return json({ok:get('SELECT 1 AS ok').ok===1,version})}
   if(m==='GET'&&p==='/api/forum')return json(forumService.feed(u,session(req)?.id));
   if(m==='GET'&&/^\/api\/forum\/\d+$/.test(p))return json(forumService.thread(u,integer(Number(p.split('/').pop()),1,1e12),session(req)?.id));
   if(m==='GET'&&p==='/api/jam-contests')return json(contests.directory(u));
   if(m==='GET'&&/^\/api\/jam-contests\/\d+$/.test(p))return json(contests.detail(integer(Number(p.split('/').pop()),1,1e12),session(req)?.id,u));
   if(m==='GET'&&p==='/api/catalog'){if(u.searchParams.get('kind')==='asset')await seedCatalog();return json(catalogPage(u));}
   if(m==='GET'&&/^\/api\/products\/\d+$/.test(p)){
    const id=integer(Number(p.split('/').pop()),1,1e12),row=get(publicSelect+' AND p.id=?',id);if(!row)fail(404,'Sản phẩm chưa được công bố hoặc không tồn tại.');
    const product=images.attach(videoService.attach('product',extra.extendProducts([row])))[0],me=session(req);
    return json({product,releases:releaseService.history(id),owned:!!(me&&get('SELECT 1 FROM library WHERE user_id=? AND product_id=?',me.id,id)),own:me?.id===get('SELECT owner_id FROM products WHERE id=?',id).owner_id,versions:all("SELECT version,size,created FROM builds WHERE product_id=? AND state='approved' AND NOT EXISTS(SELECT 1 FROM release_build_gates g WHERE g.product_id=builds.product_id AND g.version=builds.version AND g.visible=0) ORDER BY id DESC LIMIT 50",id),related:images.attach(videoService.attach('product',extra.extendProducts(all(publicSelect+' AND p.kind=? AND p.category=? AND p.id<>? ORDER BY p.id DESC LIMIT 4',row.kind,row.category,id))))});
   }
   if(m==='GET'&&p==='/api/bootstrap'){const me=session(req),compact=u.searchParams.get('view')==='compact';return json({version,freeMode,syncEnabled,backupEnabled,scannerAvailable,commerceEnabled:!!provider,maxBuildBytes,multipartEnabled:uploads.enabled,multipartMax:uploads.enabled?104857600:null,me:me?publicUser(me):null,unread:forumService.countUnread(me?.id),theme:activeTheme(),emailAvailable:identityService.available,googleEnabled:googleService.enabled,mediaEnabled:videoService.enabled,...(compact?{}:{products:images.attach(videoService.attach('product',extra.extendProducts(publicProducts(me)))),posts:forumService.attach(all('SELECT p.*,u.name AS author FROM posts p JOIN users u ON u.id=p.user_id WHERE hidden=0 ORDER BY p.id DESC LIMIT 100'),me?.id),quizDay:day(),quiz:questions().map(({topic,q,options})=>({topic,q,options}))})})}
   if(m==='POST'&&p==='/api/register'){limit('register:'+ip,5,3600000);const b=await body(req);const id=createUser(b.email,b.name,b.password);issue(res,id);return json({ok:true},201)}
   if(m==='POST'&&(p==='/api/login'||p==='/api/admin-recovery')){limit('login:'+ip,10,600000);const b=await body(req);const email=str(b.email,254).toLowerCase();limit('login-email:'+email,8,600000);const a=get('SELECT * FROM users WHERE email=?',email);const [salt,digest]=(a?.password||'00000000000000000000000000000000:'+ '00'.repeat(64)).split(':');if(typeof b.password!=='string'||b.password.length>128)fail(401,'Thông tin đăng nhập không hợp lệ.');const valid=timingSafeEqual(scryptSync(b.password,salt,64),Buffer.from(digest,'hex'));if(!a||!valid)fail(401,'Thông tin đăng nhập không hợp lệ.');if(p==='/api/admin-recovery'){if(a.role!=='admin')fail(401,'Thông tin đăng nhập không hợp lệ.');const result=adminMfa.recover(a.id,b.recoveryCode);audit(a.id,'mfa.recover',a.id);loginCookie(res,'');return json(result)}if(a.role==='admin')adminMfa.verify(a.id,b.otp,requireAdminMfa);issue(res,a.id);return json({ok:true})}
   if(m==='POST'&&p==='/api/identity/reset-request'){limit('reset:'+ip,3,600000);return json(await identityService.requestReset(await body(req)))}
   if(m==='POST'&&p==='/api/identity/reset'){limit('reset-confirm:'+ip,8,600000);return json(identityService.reset(await body(req)))}
   if(m==='POST'&&p==='/api/logout'){await body(req);const t=(req.headers.cookie||'').match(/(?:^|;\s*)fg_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(t)run('DELETE FROM sessions WHERE token_hash=?',hash(t));loginCookie(res,'');return json({ok:true})}
   if(m==='GET'&&/^\/api\/posts\/\d+\/comments$/.test(p)){const id=Number(p.split('/')[3]);if(!get('SELECT id FROM posts WHERE id=? AND hidden=0',id))fail(404,'Không tìm thấy bài viết.');return json(all('SELECT c.id,c.body,c.created,u.name AS author FROM comments c JOIN users u ON u.id=c.user_id WHERE c.post_id=? AND c.hidden=0 ORDER BY c.id LIMIT 200',id))}
   if(m==='GET'&&/^\/api\/profiles\/\d+$/.test(p))return json(portfolioService.view(integer(Number(p.split('/').pop()),1,1e12),session(req)?.id));
   if(m==='GET'&&/^\/api\/reviews\/\d+$/.test(p)){const id=Number(p.split('/').pop());requireProduct(id);return json(all('SELECT r.rating,r.body,u.name AS author FROM reviews r JOIN users u ON u.id=r.user_id WHERE product_id=? LIMIT 100',id))}
   const a=auth(req,p.startsWith('/api/admin/'));const id=a.id;
   if(m==='GET'&&/^\/api\/creator\/releases\/\d+$/.test(p))return json(releaseService.ownerView(id,integer(Number(p.split('/').pop()),1,1e12)));
   if(m==='POST'&&p==='/api/creator/releases')return json(releaseService.mutate(id,await body(req)));
   if(m==='POST'&&p==='/api/admin/releases')return json(releaseService.review(id,await body(req)));
   if(m==='GET'&&p==='/api/admin/asset-distribution'){
    const q=str(u.searchParams.get('q')||'',100,0),offset=integer(Number(u.searchParams.get('offset')||0),0,1000000),where=" FROM sheet_assets s JOIN products p ON p.id=s.product_id LEFT JOIN sheet_distribution d ON d.product_id=p.id WHERE instr(lower(p.title||' '||p.category),lower(?))>0";
    return json({items:all("SELECT p.id,p.title,p.category,p.url,p.status,p.price,COALESCE(d.revision,0) AS revision,COALESCE(d.enabled,0) AS enabled,COALESCE(d.license,'') AS license,COALESCE(d.reference,'') AS reference,(SELECT count(*) FROM library WHERE product_id=p.id) AS owners"+where+" ORDER BY p.id DESC LIMIT 20 OFFSET ?",q,offset).map(p=>({...p,hasBuild:!!extra.approvedBuild(p.id)})),total:get('SELECT count(*) n'+where,q).n,offset,limit:20});
   }
   if(m==='POST'&&p==='/api/admin/asset-distribution'){const b=await body(req),pid=integer(b.product_id,1,1e12);return json(tx(()=>{
    const p=get('SELECT p.* FROM products p JOIN sheet_assets s ON s.product_id=p.id WHERE p.id=?',pid),d=get('SELECT * FROM sheet_distribution WHERE product_id=?',pid);if(!p)fail(404,'Không phải Asset từ Sheet.');if(integer(b.revision,0,1e12)!==(d?.revision||0))fail(409,'Cấu hình đã thay đổi.');if(typeof b.enabled!=='boolean')fail(400,'Trạng thái không hợp lệ.');
    if(b.enabled&&(b.rights!==true||p.status!=='published'||!extra.approvedBuild(pid)))fail(409,'Cần quyền phân phối lại, sản phẩm công bố và ZIP đã quét/duyệt.');
    const license=b.enabled?str(b.license,250):d?.license||'',reference=b.enabled?str(b.reference,200):d?.reference||'',price=b.enabled?integer(b.price,0,100000):0;
    run('INSERT INTO sheet_distribution VALUES(?,?,?,?,?,?) ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,enabled=excluded.enabled,license=excluded.license,reference=excluded.reference,updated=excluded.updated',pid,(d?.revision||0)+1,b.enabled?1:0,license,reference,date());
    run('UPDATE products SET price=?,license=? WHERE id=?',price,b.enabled?license:'Kiểm tra giấy phép tại nguồn chính thức',pid);audit(id,'asset.distribution',pid);return {ok:true};
   }))}
   if(m==='GET'&&p==='/api/library'){
    const q=str(u.searchParams.get('q')||'',150,0),kind=u.searchParams.get('kind')||'',offset=integer(Number(u.searchParams.get('offset')||0),0,1000000);if(!['','game','asset'].includes(kind))fail(400,'Bộ lọc không hợp lệ.');
    const where=" FROM library l JOIN products p ON p.id=l.product_id WHERE l.user_id=? AND instr(lower(p.title||' '||p.description),lower(?))>0"+(kind?' AND p.kind=?':''),args=kind?[id,q,kind]:[id,q];
    return json({items:images.attach(all("SELECT p.id,p.title,p.kind,p.version,p.status,CASE WHEN p.status='published' THEN p.url ELSE NULL END AS url,l.created AS ownedAt,EXISTS(SELECT 1 FROM builds b WHERE b.product_id=p.id AND b.state='approved' AND NOT EXISTS(SELECT 1 FROM release_build_gates g WHERE g.product_id=b.product_id AND g.version=b.version AND g.visible=0)) AS hasBuild"+where+" ORDER BY l.created DESC,p.id DESC LIMIT 24 OFFSET ?",...args,offset)),total:get('SELECT count(*) n'+where,...args).n,offset,limit:24});
   }
   if(m==='GET'&&p==='/api/saved'){
    const type=u.searchParams.get('type')||'products',offset=integer(Number(u.searchParams.get('offset')||0),0,1000000);
    if(type==='products'){const rows=all(publicSelect+" AND EXISTS(SELECT 1 FROM wishlists w WHERE w.product_id=p.id AND w.user_id=?) ORDER BY p.id DESC LIMIT 24 OFFSET ?",id,offset);return json({items:images.attach(videoService.attach('product',extra.extendProducts(rows))),total:get("SELECT count(*) n FROM wishlists w JOIN products p ON p.id=w.product_id WHERE w.user_id=? AND p.status='published' AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=p.id AND ss.missing_runs>=2)",id).n,limit:24,offset})}
    if(type==='posts')return json({items:forumService.attach(all("SELECT p.*,u.name AS author,(SELECT count(*) FROM comments c WHERE c.post_id=p.id AND c.hidden=0) AS commentCount,(SELECT count(*) FROM post_likes l WHERE l.post_id=p.id) AS likeCount FROM bookmarks b JOIN posts p ON p.id=b.post_id JOIN users u ON u.id=p.user_id WHERE b.user_id=? AND p.hidden=0 ORDER BY p.id DESC LIMIT 24 OFFSET ?",id,offset),id),total:get("SELECT count(*) n FROM bookmarks b JOIN posts p ON p.id=b.post_id WHERE b.user_id=? AND p.hidden=0",id).n,limit:24,offset});
    fail(400,'Loại danh sách không hợp lệ.');
   }
   if(m==='GET'&&p==='/api/portfolio')return json(portfolioService.view(id,id));
   if(m==='POST'&&p==='/api/portfolio')return json(portfolioService.save(id,await body(req)));
   if(m==='POST'&&p==='/api/portfolio/project')return json(portfolioService.project(id,await body(req)));
   if(m==='GET'&&p==='/api/rewards/calendar')return json(missionService.calendar(id,u));
   if(m==='GET'&&p==='/api/rewards/missions')return json(missionService.status(id));
   if(m==='GET'&&p==='/api/notifications')return json(forumService.notifications(id,u));
   if(m==='GET'&&p==='/api/admin/users')return json(moderationService.list(u));
   if(m==='POST'&&p==='/api/admin/users/moderate'){limit('moderation:'+id,20,60000);return json(moderationService.change(id,await body(req)))}
   if(m==='POST')limit('write:'+id,50,60000);
   if(await images.route({p,m,req,id,json,body}))return;
   if(m==='POST'&&p==='/api/admin/mfa-rotate'){limit('mfa-rotate:'+id,5,600000);const b=await body(req);const [salt,digest]=a.password.split(':');if(typeof b.password!=='string'||b.password.length>128||!timingSafeEqual(scryptSync(b.password,salt,64),Buffer.from(digest,'hex')))fail(401,'Thông tin đăng nhập không hợp lệ.');const result=adminMfa.rotate(id,b.otp);audit(id,'mfa.rotate',id);loginCookie(res,'');return json(result)}
   if(m==='POST'&&p==='/api/identity/verify-request'){limit('verify:'+id,3,600000);return json(await identityService.requestVerify(a))}
   if(m==='POST'&&p==='/api/identity/verify')return json(identityService.verify(await body(req),id));
   if(requireVerified&&m==='POST'&&['/api/order','/api/payout'].includes(p)&&!identityService.verified(id))fail(403,'Cần xác minh email trước.');
   if(await membershipService.route({p,m,req,res,json,a,id,body}))return;
   if(await financeService.route({p,m,req,res,json,a,id,body}))return;
   if(await videoService.route({p,m,req,json,a,id,body}))return;
   if(await uploads.route({p,m,req,res,json,a,id,body}))return;
   if(m==='POST'&&p==='/api/jam-contests/vote')return json(contests.vote(id,await body(req)));
   if(m==='POST'&&p==='/api/admin/jam-contests')return json(contests.create(id,await body(req)),201);
   if(m==='POST'&&p==='/api/admin/jam-contests/finalize')return json(contests.finalize(id,await body(req)));
   if(await extra.route({p,m,req,res,json,a,id,body}))return;
   if(m==='GET'&&p==='/api/teams/directory')return json(teamsWorkspace.directory(u,id));
   if(m==='GET'&&/^\/api\/teams\/\d+$/.test(p))return json(teamsWorkspace.detail(integer(Number(p.split('/').pop()),1,1e12),id));
   if(m==='POST'&&p==='/api/teams/workspace')return json(teamsWorkspace.mutate(id,await body(req)));
   if(await community.route({p,m,req,json,id,body}))return;
   if(m==='GET'&&p==='/api/skill-arcade')return json(skillGames.view(id));
    if(m==='POST'&&p==='/api/skill-arcade/start')return json(skillGames.start(id,await body(req)));
    if(m==='POST'&&p==='/api/skill-arcade/move')return json(skillGames.move(id,await body(req)));
    if(m==='POST'&&p==='/api/skill-arcade/finish')return json(skillGames.finish(id,await body(req)));
    if(m==='GET'&&p==='/api/arcade/world')return json(world.view(id));
   if(m==='POST'&&p==='/api/arcade/world/play')return json(world.play(id,await body(req)));
   if(await arcadeActivities.route({p,m,req,json,id,body}))return;
   if(m==='GET'&&p==='/api/me'){return json({me:publicUser(a),day:day(),rewardPolicy:rewardService.current(),checked:!!get("SELECT id FROM ledger WHERE user_id=? AND reason='checkin' AND ref=?",id,day()),quest:!!get("SELECT id FROM ledger WHERE user_id=? AND reason='quest' AND ref=?",id,day()),ledger:all('SELECT amount,reason,created FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100',id),library:all("SELECT p.id,p.title,p.kind,p.version,p.url FROM library l JOIN products p ON p.id=l.product_id WHERE l.user_id=? AND p.status='published'",id),projects:images.attach(all("SELECT p.*,COALESCE(r.revision,0) AS revision,COALESCE(r.reason,'') AS review_reason,COALESCE(c.amount,0) AS cashPrice,EXISTS(SELECT 1 FROM sheet_assets sa WHERE sa.product_id=p.id) AS sheetImported FROM products p LEFT JOIN product_review_state r ON r.product_id=p.id LEFT JOIN cash_prices c ON c.product_id=p.id WHERE p.owner_id=? ORDER BY p.id DESC",id)),score:get('SELECT score FROM arcade WHERE user_id=? AND day=?',id,day())?.score??null})}
   if(m==='GET'&&p==='/api/admin/ledger'){
 const q=str(u.searchParams.get('q')||'',100,0),before=integer(Number(u.searchParams.get('before')||0),0,1e12),direction=u.searchParams.get('direction')||'all';if(!['all','credit','debit'].includes(direction))fail(400,'Bộ lọc giao dịch không hợp lệ.');
 const args=[q,q],where=" FROM ledger l JOIN users u ON u.id=l.user_id WHERE (instr(lower(u.name),lower(?))>0 OR instr(lower(u.email),lower(?))>0)"+(direction==='credit'?' AND l.amount>0':direction==='debit'?' AND l.amount<0':'');
 const total=get('SELECT COUNT(*) n'+where,...args).n,summary=get('SELECT COALESCE(SUM(CASE WHEN l.amount>0 THEN l.amount ELSE 0 END),0) credited,COALESCE(SUM(CASE WHEN l.amount<0 THEN -l.amount ELSE 0 END),0) debited'+where,...args);
 const items=all('SELECT l.id,l.user_id,u.name,u.email,l.amount,l.reason,l.ref,l.created'+where+(before?' AND l.id<?':'')+' ORDER BY l.id DESC LIMIT 51',...args,...(before?[before]:[]));const more=items.length>50;if(more)items.pop();return json({items,total,...summary,next:more?items.at(-1).id:null});
 }
 if(m==='GET'&&p==='/api/admin/dashboard')return json({pending:images.attach(all("SELECT p.*,u.name AS creator,COALESCE(r.revision,0) AS revision FROM products p JOIN users u ON u.id=p.owner_id LEFT JOIN product_review_state r ON r.product_id=p.id WHERE p.status='pending' ORDER BY p.id")),reports:all("SELECT r.*,p.title FROM reports r JOIN posts p ON p.id=r.post_id WHERE r.state='open'"),rewardConfig:rewardService.current(),missionConfig:missionService.policy(),releaseProposals:releaseService.pending(),sheetSync:all('SELECT * FROM sheet_sync_runs ORDER BY id DESC LIMIT 5'),sheetStatus:get('SELECT created,state,message FROM sheet_sync_status WHERE id=1')||null,sheetSeedDate:get("SELECT 1 FROM audit WHERE action='assets.seed' LIMIT 1")?sheetSeed?.date||null:null,sheetPublished:get("SELECT count(*) n FROM sheet_assets s JOIN products p ON p.id=s.product_id WHERE p.status='published' AND NOT EXISTS(SELECT 1 FROM sheet_asset_state ss WHERE ss.product_id=p.id AND ss.missing_runs>=2)").n,backup:all('SELECT created,state FROM backup_runs ORDER BY id DESC LIMIT 10'),themes:all('SELECT * FROM theme_revisions ORDER BY id DESC LIMIT 30'),audit:all('SELECT action,ref,created FROM audit ORDER BY id DESC LIMIT 50'),counts:{users:get('SELECT count(*) n FROM users').n,points:get('SELECT COALESCE(SUM(amount),0) n FROM ledger').n,products:get('SELECT count(*) n FROM products').n,posts:get('SELECT count(*) n FROM posts').n}});
   if(m!=='POST')fail(404,'Không tìm thấy.');const b=await body(req);
   if(p==='/api/checkin')return json(rewardService.claim('checkin',id,b));
   if(p==='/api/quest')return json(rewardService.claim('quest',id,b));
   if(p==='/api/admin/rewards')return json(rewardService.save(id,b));
   if(p==='/api/rewards/mission-claim')return json(missionService.claim(id,b));
   if(p==='/api/admin/missions')return json(missionService.save(id,b));
   if(p==='/api/profile'){run('UPDATE users SET name=?,bio=?,skills=?,public_profile=? WHERE id=?',str(b.name,60),str(b.bio,1000,0),str(b.skills,300,0),b.public_profile===true?1:0,id);return json({ok:true})}
   if(p==='/api/posts'){const category=str(b.category,40);if(!['Showcase','Devlog','Hỏi đáp','Tuyển đội','Review','Tutorial'].includes(category))fail(400,'Chuyên mục không hợp lệ.');const n=run('INSERT INTO posts(user_id,title,body,category,video,caption,created) VALUES(?,?,?,?,?,?,?)',id,str(b.title,120),str(b.body,5000),category,video(b.video),str(b.caption||'',1000,0),date());return json({id:Number(n.lastInsertRowid)},201)}
   if(p==='/api/comments')return json(forumService.comment(id,b),201);
   if(p==='/api/forum/action')return json(forumService.mutate(id,b));
   if(p==='/api/notifications/read')return json(forumService.mark(id,b));
   if(p==='/api/reports'){const post=integer(b.post_id,1,1e12);if(!get('SELECT id FROM posts WHERE id=? AND hidden=0',post))fail(404,'Không tìm thấy bài viết.');if(get('SELECT id FROM reports WHERE user_id=? AND post_id=?',id,post))fail(409,'Đã báo cáo.');run('INSERT INTO reports(user_id,post_id,reason) VALUES(?,?,?)',id,post,str(b.reason,500));return json({ok:true},201)}
   if(p==='/api/products'){const kind=b.kind;if(!['game','asset'].includes(kind))fail(400,'Loại sản phẩm không hợp lệ.');const price=integer(b.price,0,100000);if(b.rights!==true)fail(400,'Cần xác nhận quyền phân phối.');const url=https(b.url);if(!url&&kind!=='game')fail(400,'Cần liên kết nguồn HTTPS.');const n=run('INSERT INTO products(owner_id,kind,title,description,category,engine,platform,version,license,url,video,caption,price,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',id,kind,str(b.title,120),str(b.description,5000),str(b.category,60),str(b.engine,60),str(b.platform,100),str(b.version,40),str(b.license,250),url,video(b.video),str(b.caption||'',1000,0),price,b.draft===true?'draft':'pending',date());return json({id:Number(n.lastInsertRowid)},201)}
   if(p==='/api/products/workflow'){
    const product=integer(b.id,1,1e12),revision=integer(b.revision,0,1e12);
    if(!['submit','withdraw'].includes(b.action))fail(400,'Thao tác hồ sơ không hợp lệ.');
    return json(tx(()=>{const item=get("SELECT p.*,COALESCE(r.revision,0) AS revision FROM products p LEFT JOIN product_review_state r ON r.product_id=p.id WHERE p.id=? AND p.owner_id=?",product,id);
     if(!item)fail(404,'Không tìm thấy sản phẩm của bạn.');if(item.revision!==revision)fail(409,'Hồ sơ đã thay đổi. Tải lại.');
     if(get('SELECT 1 FROM sheet_assets WHERE product_id=?',product))fail(409,'Mục đồng bộ được quản lý tại Sheet.');
     if(b.action==='submit'){
      if(!['draft','rejected'].includes(item.status))fail(409,'Hồ sơ không ở trạng thái bản nháp.');
      if(!get('SELECT 1 FROM product_images WHERE product_id=? AND slot=0',product))fail(409,'Hãy thêm ảnh bìa trước khi gửi duyệt.');
      if(item.kind==='game'&&(!item.url||extra.price(product))&&!get("SELECT 1 FROM builds WHERE product_id=? AND state IN ('quarantine','scanned','approved')",product))fail(409,'Hãy tải một bản ZIP để Admin quét và duyệt.');
     }else if(!['pending','rejected'].includes(item.status))fail(409,'Không thể thu hồi hồ sơ này.');
     const status=b.action==='submit'?'pending':'draft';
     run('UPDATE products SET status=? WHERE id=?',status,product);run("INSERT INTO product_review_state VALUES(?,?,'',?) ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,reason=CASE WHEN ?='draft' THEN product_review_state.reason ELSE '' END,updated=excluded.updated",product,revision+1,date(),status);
     audit(id,'product.'+b.action,product);return {status,revision:revision+1};
    }))
   }
   if(p==='/api/products/edit'){
    // Giữ nguyên ID, loại, build và giá đã thiết lập. Không sửa trực tiếp sản phẩm đã phát hành.
    const product=integer(b.id,1,1e12);
    return json(tx(()=>{const item=get("SELECT p.*,COALESCE(r.revision,0) AS revision FROM products p LEFT JOIN product_review_state r ON r.product_id=p.id WHERE p.id=? AND p.owner_id=?",product,id);
     if(!item)fail(404,'Không tìm thấy sản phẩm của bạn.');
     if(!['draft','pending','rejected'].includes(item.status))fail(409,'Sản phẩm đã công bố không thể sửa theo luồng này.');
     if(get('SELECT 1 FROM sheet_assets WHERE product_id=?',product))fail(409,'Mục đồng bộ phải chỉnh tại Sheet nguồn.');
     if(integer(b.revision,0,1e12)!==item.revision)fail(409,'Hồ sơ đã thay đổi. Tải lại trước khi sửa.');
     if(b.rights!==true)fail(400,'Cần xác nhận quyền phân phối.');
     const url=https(b.url);if(!url&&item.kind!=='game')fail(400,'Cần liên kết nguồn HTTPS.');
     run("UPDATE products SET title=?,description=?,category=?,engine=?,platform=?,version=?,license=?,url=?,video=?,caption=?,status=? WHERE id=?",str(b.title,120),str(b.description,5000),str(b.category,60),str(b.engine,60),str(b.platform,100),str(b.version,40),str(b.license,250),url,video(b.video),str(b.caption||'',1000,0),item.status==='draft'||b.keepDraft===true?'draft':'pending',product);
     run("INSERT INTO product_review_state VALUES(?,?,'',?) ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,reason='',updated=excluded.updated",product,item.revision+1,date());
     audit(id,'product.resubmit',product);return {ok:true,id:product,revision:item.revision+1};
    }));
   }
   if(p==='/api/claim')return json(tx(()=>{const product=requireProduct(integer(b.product_id,1,1e12));if(get('SELECT 1 FROM sheet_assets WHERE product_id=?',product.id)&&(!get('SELECT 1 FROM sheet_distribution WHERE product_id=? AND enabled=1',product.id)||!extra.approvedBuild(product.id)))fail(409,'Asset này chỉ có nguồn chính thức hoặc chưa có file được phép phân phối.');if(product.kind==='asset'&&product.price>0&&!extra.approvedBuild(product.id))fail(409,'Asset chưa có file phân phối đã duyệt.');if(extra.price(product.id))fail(409,'Game này cần thanh toán tiền thật.');if(get('SELECT 1 FROM library WHERE user_id=? AND product_id=?',id,product.id))fail(409,'Sản phẩm đã ở thư viện.');if(product.price>0){if(balance(id)<product.price)fail(409,'Không đủ điểm.');grant(id,-product.price,'redeem',String(product.id))}run('INSERT INTO library VALUES(?,?,?)',id,product.id,date());return {points:balance(id)}}));
   if(p==='/api/reviews'){const product=requireProduct(integer(b.product_id,1,1e12));if(!get('SELECT 1 FROM library WHERE user_id=? AND product_id=?',id,product.id))fail(403,'Cần sở hữu sản phẩm.');run('INSERT INTO reviews VALUES(?,?,?,?) ON CONFLICT(user_id,product_id) DO UPDATE SET rating=excluded.rating,body=excluded.body',id,product.id,integer(b.rating,1,5),str(b.body,1000));return json({ok:true})}
   if(p==='/api/arcade'){
    const today=day(),items=quizForDay(today);if(b.day!==undefined&&b.day!==today)fail(409,'Câu hỏi đã sang ngày mới. Tải lại.');
    if(!Array.isArray(b.answers)||b.answers.length!==items.length||b.answers.some(x=>!Number.isInteger(x)||x<0||x>2))fail(400,'Đáp án không hợp lệ.');
    return json(tx(()=>{if(get('SELECT 1 FROM arcade WHERE user_id=? AND day=?',id,today))fail(409,'Đã chơi hôm nay.');const score=items.reduce((s,q,i)=>s+Number(q.answer===b.answers[i]),0);run('INSERT INTO arcade VALUES(?,?,?)',id,today,score);return {score,total:items.length,feedback:items.map((q,i)=>({question:q.q,chosen:q.options[b.answers[i]],correct:q.options[q.answer],explanation:q.explanation,passed:q.answer===b.answers[i]}))}}));
   }
   if(p==='/api/admin/sync-assets')return json(await syncAssets(id));
   if(p==='/api/admin/product'){
    const product=integer(b.id,1,1e12);if(!['published','rejected'].includes(b.status))fail(400,'Trạng thái không hợp lệ.');
    return json(tx(()=>{const revision=get('SELECT revision FROM product_review_state WHERE product_id=?',product)?.revision||0;
     if(integer(b.revision??0,0,1e12)!==revision)fail(409,'Creator đã sửa hồ sơ. Tải lại trước khi duyệt.');
     if(b.status==='published')extra.validatePublish(product);
     const reason=b.status==='rejected'?str(b.reason||'',500,0):'';
     if(!run("UPDATE products SET status=? WHERE id=? AND status='pending'",b.status,product).changes)fail(409,'Sản phẩm không chờ duyệt.');
     run('INSERT INTO product_review_state VALUES(?,?,?,?) ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,reason=excluded.reason,updated=excluded.updated',product,revision,reason,date());audit(id,'product.'+b.status,product);return {ok:true};
    }))
   }
   if(p==='/api/admin/report'){const report=integer(b.id,1,1e12);return json(tx(()=>{const r=get("SELECT * FROM reports WHERE id=? AND state='open'",report);if(!r)fail(404,'Báo cáo không tồn tại.');if(b.hide===true)run('UPDATE posts SET hidden=1 WHERE id=?',r.post_id);run("UPDATE reports SET state='closed' WHERE id=?",report);audit(id,'report.closed',report);return {ok:true}}))}
   if(p==='/api/admin/theme'){const theme=normalizeTheme(b.value);return json(tx(()=>{if(activeTheme().id!==b.base)fail(409,'Giao diện đã thay đổi, tải lại trước khi lưu.');const n=run('INSERT INTO theme_revisions(actor,value,created) VALUES(?,?,?)',id,JSON.stringify(theme),date());audit(id,'theme.publish',n.lastInsertRowid);return activeTheme()}))}
   fail(404,'Không tìm thấy.');
  }catch(e){if(!e.status)console.error('Lỗi máy chủ:',e.message);if(!res.headersSent)json({error:e.status?e.message:'Máy chủ không xử lý được yêu cầu.'},e.status||500);else res.end()}
 };return {handle,db,createUser,enrollAdmin,bootstrapAdmin,syncAssets,seedCatalog,close:()=>{if(timer)clearInterval(timer);db.close?.()}};
}
