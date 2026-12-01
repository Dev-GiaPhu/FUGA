import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {storageSettings,supabaseBucket,verifySupabaseStorage} from '../supabase-storage.mjs';
import {configure} from '../scripts/configure-cloudflare.mjs';
import {resources} from '../scripts/resources-cloudflare.mjs';
const env={FG_ORIGIN:'https://platform-preview.fgassets.id.vn',FG_SUPABASE_URL:'https://testproject.supabase.co',FG_SUPABASE_SECRET_KEY:'sb_secret_test_only_1234567890'};
const settings=storageSettings(env);
test('Free storage private: upload, download, checksum, quota, delete, reject public',async()=>{
 const files=new Map();let isPublic=false;
 const request=async(url,o)=>{assert.equal(o.headers.apikey,env.FG_SUPABASE_SECRET_KEY);assert.equal(o.redirect,'error');const p=new URL(url).pathname.replace('/storage/v1/','');
 if(p.startsWith('bucket/'))return Response.json({id:p.slice(7),public:isPublic,file_size_limit:20971520});
 if(p.startsWith('object/list/')){const {prefix}=JSON.parse(o.body);return Response.json([...files].filter(([k])=>k.startsWith(prefix+'/')).map(([k,v])=>({name:k,metadata:{size:v.length}})));}
 const key=p.replace(/^object\/(?:authenticated\/)?[^/]+\//,'');
 if(o.method==='POST'){files.set(key,Buffer.from(o.body));return Response.json({ok:true});}
 if(o.method==='DELETE'){files.delete(key);return Response.json({ok:true});}
 return files.has(key)?new Response(files.get(key)):Response.json({statusCode:'404'},{status:400});
 };
 await verifySupabaseStorage(env,{request});const b=supabaseBucket(settings,settings.builds,{request,cap:10});
 const data=Buffer.from('hello'),sha256=createHash('sha256').update(data).digest('hex');
 await b.put('builds/abc',data,{sha256});assert.equal((await b.head('builds/abc')).customMetadata.sha256,sha256);assert.deepEqual(Buffer.from(await (await b.get('builds/abc')).arrayBuffer()),data);
 await assert.rejects(b.put('builds/def',Buffer.from('123456')),/đầy/);await assert.rejects(b.put('images/wrong',data,{sha256:'0'.repeat(64)}),/SHA-256/);
 await b.delete('builds/abc');assert.equal(await b.get('builds/abc'),null);
 await assert.rejects(b.get('../bad'),/Key storage/);isPublic=true;await assert.rejects(b.assertPrivate(),/Private/);
});
test('Free release config: no R2, no Stream or payment, domain read only',async()=>{
 const d={domain:'platform-preview.fgassets.id.vn',bootstrapPending:true,enableBackup:true,secrets:{FG_BOOTSTRAP_KEY:'a'.repeat(64),FG_BACKUP_KEY:'b'.repeat(64),FG_SUPABASE_URL:env.FG_SUPABASE_URL,FG_SUPABASE_SECRET_KEY:env.FG_SUPABASE_SECRET_KEY,RESEND_API_KEY:'test',FG_MAIL_FROM:'test@example.test'}};
 const result=configure(d,{vars:{}});assert.deepEqual(result.errors,[]);assert.deepEqual(result.config.r2_buckets,[]);assert.ok(configure({...d,enableStream:true},{vars:{}}).errors.length);
 let calls=0;const request=async(url,o)=>{calls++;assert.equal(o.method,'GET');assert.match(url,/workers\/domains/);return Response.json({success:true,result:[]});};
 assert.deepEqual(await resources(result.config,{accountId:'a'.repeat(32),token:'test',request}),[]);assert.equal(calls,1);
 await assert.rejects(resources(result.config,{accountId:'a'.repeat(32),token:'test',request,apply:true}),/không tạo/);
});
