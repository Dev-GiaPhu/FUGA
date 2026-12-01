import {randomBytes,createHash,createPublicKey,verify,scryptSync,timingSafeEqual} from 'node:crypto';
const hash=v=>createHash('sha256').update(v).digest('hex'),rand=()=>randomBytes(32).toString('hex');
const error=(status,message)=>{throw Object.assign(Error(message),{status})};
const providers=Object.freeze({hub:'https://fgassets.id.vn/',freegames:'https://freegames.fgassets.id.vn/',ideaforge:'https://ideaforge.fgassets.id.vn/'});
const validHex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const endpoint='/api/auth/google/callback';

// Token ký RS256, xác minh issuer, audience, thời hạn và nonce; không tin dữ liệu email phía browser.
export function verifyGoogleToken(jwt,keys,clientId,nonce,clock=Date.now){
 if(typeof jwt!=='string'||jwt.length>20000||!/^[-\w]+\.[-\w]+\.[-\w]+$/.test(jwt))error(401,'Token Google không hợp lệ.');
 let h,p,sig,input;
 try{const a=jwt.split('.');h=JSON.parse(Buffer.from(a[0],'base64url'));p=JSON.parse(Buffer.from(a[1],'base64url'));sig=Buffer.from(a[2],'base64url');input=Buffer.from(a[0]+'.'+a[1]);if(h.alg!=='RS256'||typeof h.kid!=='string')throw Error();const key=keys.find(x=>x.kid===h.kid&&x.kty==='RSA'&&(!x.use||x.use==='sig'));if(!key||!verify('RSA-SHA256',input,createPublicKey({key,format:'jwk'}),sig))throw Error()}catch{error(401,'Chữ ký Google không hợp lệ.')}
 const now=Math.floor(clock()/1000),aud=Array.isArray(p.aud)?p.aud:[p.aud];
 if(!['https://accounts.google.com','accounts.google.com'].includes(p.iss)||!aud.includes(clientId)||(aud.length>1&&p.azp!==clientId)||(p.azp&&p.azp!==clientId)||!Number.isFinite(p.exp)||p.exp<=now||!Number.isFinite(p.iat)||p.iat>now+60||p.iat<now-600||(p.nbf!==undefined&&(!Number.isFinite(p.nbf)||p.nbf>now))||p.nonce!==nonce||p.email_verified!==true||typeof p.sub!=='string'||!p.sub||p.sub.length>255||typeof p.email!=='string'||p.email.length>254||!/^\S+@\S+\.\S+$/.test(p.email))error(401,'Danh tính Google không hợp lệ.');
 const email=p.email.trim().toLowerCase();
 // Email ngoài Gmail/Workspace có thể được tái cấp; yêu cầu xác minh bằng email FG cho trường hợp đó.
 return {sub:p.sub,email,name:typeof p.name==='string'&&p.name.trim()?p.name.trim().slice(0,60):email.split('@')[0].slice(0,60),verified:email.endsWith('@gmail.com')||typeof p.hd==='string'&&p.hd.toLowerCase()===email.split('@').at(-1)};
}
export function googleProvider(env=process.env,request=fetch,clock=Date.now){
 const clientId=env.FG_GOOGLE_CLIENT_ID,secret=env.FG_GOOGLE_CLIENT_SECRET;
 if(env.FG_GOOGLE_ENABLED!=='yes'||!clientId||!secret)return null;
 return {url({origin,state,nonce,challenge}){const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');u.search=new URLSearchParams({client_id:clientId,redirect_uri:origin+endpoint,response_type:'code',scope:'openid email profile',state,nonce,code_challenge:challenge,code_challenge_method:'S256',prompt:'select_account'});return u.href},async exchange({origin,code,verifier,nonce}){
  const t=await request('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:secret,code,code_verifier:verifier,grant_type:'authorization_code',redirect_uri:origin+endpoint}),redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!t.ok)error(502,'Không trao đổi được mã Google.');
  const body=await t.json(),k=await request('https://www.googleapis.com/oauth2/v3/certs',{redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!k.ok)error(502,'Không kiểm tra được khóa Google.');const {keys}=await k.json();
  return verifyGoogleToken(body.id_token,keys,clientId,nonce,clock);
 }};
}
export function googleAuth({db,get,run,tx,fail,origin,secure,provider,createUser,issue,audit,session}){
 db.exec('CREATE TABLE IF NOT EXISTS google_accounts(sub TEXT PRIMARY KEY,user_id INTEGER UNIQUE NOT NULL REFERENCES users(id));CREATE TABLE IF NOT EXISTS google_flows(state_hash TEXT PRIMARY KEY,browser_hash TEXT NOT NULL,verifier TEXT NOT NULL,nonce TEXT NOT NULL,expires INTEGER NOT NULL,link_user INTEGER,session_hash TEXT,return_site TEXT NOT NULL)');
 const enabled=!!provider&&(secure||origin.startsWith('http://127.0.0.1:'));
 function start(req,res,b){
  if(!enabled)fail(503,'Đăng nhập Google chưa được cấu hình.');
  let linkUser=null,sessionHash=null;
  if(b.link===true){const u=session(req);if(!u||u.role!=='member')fail(403,'Không thể liên kết tài khoản.');if(get('SELECT 1 FROM google_accounts WHERE user_id=?',u.id))fail(409,'Tài khoản đã liên kết.');
   if(!get('SELECT 1 FROM verified_emails WHERE user_id=?',u.id))fail(403,'Cần xác minh email FG trước khi liên kết.');
   const [salt,digest]=u.password.split(':');if(typeof b.password!=='string'||b.password.length>128||!timingSafeEqual(scryptSync(b.password,salt,64),Buffer.from(digest,'hex')))fail(401,'Mật khẩu không hợp lệ.');
   linkUser=u.id;sessionHash=hash(req.headers.cookie.match(/(?:^|;\s*)fg_session=([a-f0-9]{64})(?:;|$)/)[1]);
  }
  const state=rand(),browser=rand(),verifier=rand(),nonce=rand(),returnSite=Object.hasOwn(providers,b.from)?b.from:'';
  tx(()=>{run('DELETE FROM google_flows WHERE expires<=?',Date.now());run('INSERT INTO google_flows VALUES(?,?,?,?,?,?,?,?)',hash(state),hash(browser),verifier,nonce,Date.now()+600000,linkUser,sessionHash,returnSite)});
  // Cookie chỉ dùng callback OAuth, host-only, Lax để nhận redirect từ Google; không chứa session.
  res.setHeader('Set-Cookie','fg_google='+browser+'; Path='+endpoint+'; HttpOnly; SameSite=Lax; '+(secure?'Secure; ':'')+'Max-Age=600');
  return {url:provider.url({origin,state,nonce,challenge:createHash('sha256').update(verifier).digest('base64url')})};
 }
 async function callback(req,res,u){
  if(!enabled)fail(503,'Đăng nhập Google chưa được cấu hình.');
  const state=u.searchParams.get('state'),code=u.searchParams.get('code'),browser=(req.headers.cookie||'').match(/(?:^|;\s*)fg_google=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!validHex(state)||!validHex(browser)||typeof code!=='string'||!code||code.length>2048)fail(400,'Yêu cầu Google không hợp lệ hoặc đã hủy.');
  const flow=tx(()=>{const f=get('SELECT * FROM google_flows WHERE state_hash=? AND browser_hash=? AND expires>?',hash(state),hash(browser),Date.now());if(!f)fail(400,'Yêu cầu Google hết hạn hoặc đã sử dụng.');run('DELETE FROM google_flows WHERE state_hash=?',hash(state));return f});
  const g=await provider.exchange({origin,code,verifier:flow.verifier,nonce:flow.nonce});
  if(!g||typeof g.sub!=='string'||typeof g.email!=='string')fail(401,'Danh tính không hợp lệ.');
  const id=tx(()=>{const known=get('SELECT u.* FROM google_accounts g JOIN users u ON u.id=g.user_id WHERE g.sub=?',g.sub);
   if(flow.link_user!==null){
    const user=get("SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND u.role='member' AND s.token_hash=? AND s.expires>?",flow.link_user,flow.session_hash,Date.now());
    if(!user||user.email!==g.email||known||get('SELECT 1 FROM google_accounts WHERE user_id=?',user.id)||!get('SELECT 1 FROM verified_emails WHERE user_id=?',user.id))fail(409,'Không thể liên kết. Đăng nhập lại và kiểm tra email.');
    run('INSERT INTO google_accounts VALUES(?,?)',g.sub,user.id);audit(user.id,'google.link',user.id);return user.id;
   }
   if(known){if(known.role!=='member')fail(403,'Admin phải dùng mật khẩu và MFA.');return known.id}
   if(get('SELECT 1 FROM users WHERE email=?',g.email))fail(409,'Email đã có tài khoản FG. Đăng nhập bằng mật khẩu rồi liên kết Google trong Portfolio.');
   const uid=createUser(g.email,g.name,rand());run('INSERT INTO google_accounts VALUES(?,?)',g.sub,uid);if(g.verified)run('INSERT INTO verified_emails VALUES(?,?)',uid,Date.now());audit(uid,'google.register',uid);return uid;
  });
  issue(res,id);
  // Chỉ các hostname đã đăng ký; không chấp nhận return URL từ query tùy ý.
  res.writeHead(303,{'Location':flow.return_site&&Object.hasOwn(providers,flow.return_site)?providers[flow.return_site]:origin+'/#portfolio'});res.end();
 }
 return {enabled,start,callback,linked:id=>!!get('SELECT 1 FROM google_accounts WHERE user_id=?',id)};
}
