import {createHash} from 'node:crypto';
const MAX=20*1024*1024, CAP=300*1024*1024;
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
const digest=b=>createHash('sha256').update(b).digest('hex');
export function storageSettings(env){
 const url=env.FG_SUPABASE_URL||'',secret=env.FG_SUPABASE_SECRET_KEY||'';
 if(!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(url)||!/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(secret))throw Error('Cần Project URL Supabase và Secret key sb_secret_ của project Free riêng.');
 const host=new URL(env.FG_ORIGIN).hostname;
 if(!/^platform(?:-[a-z0-9]+)?\.fgassets\.id\.vn$/.test(host))throw Error('Domain storage ngoài phạm vi.');
 const suffix=host.split('.')[0].slice('platform'.length);
 return {url:url.replace(/\/$/,''),secret,builds:'fg-platform-builds-private'+suffix,backups:'fg-platform-backups-private'+suffix};
}
async function bounded(body){
 if(body instanceof ArrayBuffer||ArrayBuffer.isView(body)){const b=Buffer.from(body instanceof ArrayBuffer?body:body.buffer,body.byteOffset||0,body.byteLength);if(b.length>MAX)fail(413,'File vượt 20 MiB.');return b;}
 if(!body?.getReader)throw Error('Dữ liệu storage không hợp lệ.');
 const reader=body.getReader(),chunks=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();fail(413,'File vượt 20 MiB.')}chunks.push(Buffer.from(value));}}finally{reader.releaseLock()}
 return Buffer.concat(chunks,size);
}
// Private Storage REST API. Secret chỉ ở server, không đưa vào client hoặc URL.
export function supabaseBucket(settings,name,{request=fetch,cap=CAP}={}){
 if(![settings.builds,settings.backups].includes(name))throw Error('Bucket ngoài phạm vi Platform.');
 const prefixes=name===settings.builds?['builds','images']:['objects','snapshots'];
 const base=settings.url+'/storage/v1';
 const safe=k=>{if(typeof k!=='string'||!prefixes.some(p=>k.startsWith(p+'/'))||!/^[a-z]+\/[A-Za-z0-9][A-Za-z0-9.-]{0,150}$/.test(k))throw Error('Key storage không hợp lệ.');return k.split('/').map(encodeURIComponent).join('/')};
 async function call(path,{method='GET',body,headers={},missing=false}={}){
  const r=await request(base+path,{method,redirect:'error',headers:{apikey:settings.secret,...headers},body,signal:AbortSignal.timeout(60000)});
  if(r.ok)return r;
  if(missing&&(r.status===404||r.status===400)){if(r.status===404)return null;const e=await r.json().catch(()=>null);if(String(e?.statusCode)==='404')return null;}
  if(r.status===413||r.status===402||r.status===429)fail(503,'Đã chạm hạn mức kho miễn phí hoặc kho đang bị giới hạn.');
  fail(503,'Supabase Storage HTTP '+r.status+'.');
 }
 async function assertPrivate(){const r=await call('/bucket/'+name),d=await r.json();if(d.id!==name||d.public!==false||!Number.isSafeInteger(d.file_size_limit)||d.file_size_limit<MAX||d.file_size_limit>MAX)throw Error('Bucket '+name+' phải Private, giới hạn 20 MiB.');}
 async function get(k){const r=await call('/object/authenticated/'+name+'/'+safe(k),{missing:true});if(!r)return null;
  const bytes=await bounded(r.body);const size=bytes.length,sha256=digest(bytes);
  return {size,customMetadata:{sha256},body:new Response(bytes).body,arrayBuffer:async()=>Uint8Array.from(bytes).buffer};
 }
 async function usage(){let total=0;for(const prefix of prefixes){for(let offset=0;offset<10000;offset+=100){const r=await call('/object/list/'+name,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix,limit:100,offset,sortBy:{column:'name',order:'asc'}})});const rows=await r.json();if(!Array.isArray(rows)||rows.length>100)throw Error('Không đọc được dung lượng bucket.');for(const x of rows){if(!Number.isSafeInteger(x.metadata?.size)||x.metadata.size<0)throw Error('Không xác minh được kích thước object.');total+=x.metadata.size;}if(rows.length<100)break;if(offset===9900)throw Error('Bucket vượt giới hạn số object.');}}return total;}
 let tail=Promise.resolve();
 function serial(fn){const next=tail.then(fn,fn);tail=next.catch(()=>{});return next;}
 return {assertPrivate,get,async head(k){const o=await get(k);return o?{size:o.size,customMetadata:o.customMetadata}:null;},
 async put(k,body,opts={}){const path=safe(k),bytes=await bounded(body),sha=digest(bytes);if(opts.sha256&&opts.sha256!==sha)throw Error('SHA-256 không khớp.');
  return serial(async()=>{if(await usage()+bytes.length>cap)fail(507,'Kho miễn phí đã đầy (giới hạn 300 MiB mỗi bucket). Quản trị viên cần dọn kho; không nâng gói tự động.');
   await call('/object/'+name+'/'+path,{method:'POST',headers:{'Content-Type':opts.httpMetadata?.contentType||'application/octet-stream','x-upsert':'false'},body:bytes});});
 },
 async delete(k){await call('/object/'+name+'/'+safe(k),{method:'DELETE',missing:true});}
 };
}
export async function verifySupabaseStorage(env,{backup=true,request=fetch}={}){
 const s=storageSettings(env);await supabaseBucket(s,s.builds,{request}).assertPrivate();if(backup)await supabaseBucket(s,s.backups,{request}).assertPrivate();
}
