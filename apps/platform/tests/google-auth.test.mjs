import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {makeCore} from '../core.mjs';
import {webHandle} from '../worker-adapters.mjs';
import {googleProvider,verifyGoogleToken} from '../google-auth.mjs';
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const key={...publicKey.export({format:'jwk'}),kid:'test',use:'sig'};
const client='test.apps.googleusercontent.com',origin='https://platform.fgassets.id.vn';
const jwt=(nonce,extra={})=>{const now=Math.floor(Date.now()/1000),h=Buffer.from(JSON.stringify({alg:'RS256',kid:'test'})).toString('base64url'),p=Buffer.from(JSON.stringify({iss:'https://accounts.google.com',aud:client,sub:'test-sub',email:'test@gmail.com',email_verified:true,name:'Google User',nonce,iat:now,exp:now+300,...extra})).toString('base64url'),input=h+'.'+p;return input+'.'+sign('RSA-SHA256',Buffer.from(input),privateKey).toString('base64url')};
test('Google ID token kiểm chữ ký, audience, issuer, nonce và email',()=>{assert.equal(verifyGoogleToken(jwt('nonce'),[key],client,'nonce').verified,true);for(const extra of [{aud:'evil'},{iss:'https://evil.example'},{nonce:'different'},{email_verified:false},{exp:0}])assert.throws(()=>verifyGoogleToken(jwt('nonce',extra),[key],client,'nonce'));assert.equal(verifyGoogleToken(jwt('nonce',{email:'a@example.test'}),[key],client,'nonce').verified,false);assert.throws(()=>verifyGoogleToken(jwt('nonce').slice(0,-8)+'aaaaaaaa',[key],client,'nonce'))});
test('OAuth end-to-end: PKCE, state cookie, một lần, role member, không tự liên kết admin/email trùng',async()=>{
 const db=new DatabaseSync(':memory:');let nonce,claims={},challenge;
 const provider=googleProvider({FG_GOOGLE_ENABLED:'yes',FG_GOOGLE_CLIENT_ID:client,FG_GOOGLE_CLIENT_SECRET:'test-secret'},async(url,options)=>{if(url.includes('/token')){const b=options.body;assert.equal(b.get('redirect_uri'),origin+'/api/auth/google/callback');assert.equal(b.get('code'),'test-code');const {createHash}=await import('node:crypto');assert.equal(createHash('sha256').update(b.get('code_verifier')).digest('base64url'),challenge);return Response.json({id_token:jwt(nonce,claims)})}return Response.json({keys:[key]})});
 const core=makeCore({db,origin,secure:true,provider:null,google:provider,mailer:null,mediaProvider:null,settlementProvider:null});
 const call=(p,b,c)=>webHandle(core,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function start(body={},cookie){const s=await call('auth/google/start',body,cookie);assert.equal(s.status,200,await s.clone().text());const u=new URL((await s.json()).url);nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.match(s.headers.get('set-cookie'),/HttpOnly; SameSite=Lax; Secure/);assert.doesNotMatch(s.headers.get('set-cookie'),/Domain=/i);return {path:'auth/google/callback?state='+u.searchParams.get('state')+'&code=test-code',cookie:s.headers.get('set-cookie').split(';')[0]}}
 try{
  let f=await start({from:'https://evil.example'});assert.equal((await call(f.path)).status,400);const result=await call(f.path,undefined,f.cookie);assert.equal(result.status,303);assert.equal(result.headers.get('location'),origin+'/#portfolio');const cookie=result.headers.get('set-cookie').split(';')[0];const me=(await (await call('me',undefined,cookie)).json()).me;assert.equal(me.role,'member');assert.equal(me.emailVerified,true);assert.equal(me.googleLinked,true);assert.equal((await call(f.path,undefined,f.cookie)).status,400);assert.equal((await call('admin/dashboard',undefined,cookie)).status,403);
  f=await start({from:'hub'});assert.equal((await call(f.path,undefined,f.cookie)).headers.get('location'),'https://fgassets.id.vn/');assert.equal(db.prepare('SELECT count(*) n FROM users').get().n,1);
  core.createUser('admin@gmail.com','Admin','test-password-123','admin');claims={sub:'admin-sub',email:'admin@gmail.com'};f=await start();assert.equal((await call(f.path,undefined,f.cookie)).status,409);
  const id=core.createUser('member@gmail.com','Member','test-password-456');db.prepare('INSERT INTO verified_emails VALUES(?,?)').run(id,Date.now());claims={sub:'member-sub',email:'member@gmail.com'};f=await start();assert.equal((await call(f.path,undefined,f.cookie)).status,409);
  const logged=await call('login',{email:'member@gmail.com',password:'test-password-456'}),member=logged.headers.get('set-cookie').split(';')[0];
  assert.equal((await call('auth/google/start',{link:true,password:'wrong'},member)).status,401);f=await start({link:true,password:'test-password-456'},member);assert.equal((await call(f.path,undefined,f.cookie)).status,303);assert.equal(db.prepare('SELECT user_id FROM google_accounts WHERE sub=?').get('member-sub').user_id,id);
 }finally{core.close()}
});
