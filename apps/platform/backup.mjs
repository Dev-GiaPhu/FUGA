import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
const maxBytes=16*1024*1024,magic=Buffer.from('FGBAK001');
const transient=new Set(['sessions','identity_tokens','google_flows','rate_limits','backup_runs','multipart_sessions','multipart_parts']);
const id=v=>{if(typeof v!=='string'||! /^[a-z][a-z0-9_]*$/.test(v))throw Error('Tên bảng/cột không hợp lệ.');return '"'+v+'"'};
const keyBytes=key=>{if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('Thiếu khóa sao lưu AES-256.');return Buffer.from(key,'hex')};
export const backupTableNames=db=>db.prepare("SELECT name FROM sqlite_schema WHERE type='table' ORDER BY name").all().map(x=>x.name).filter(n=>/^[a-z][a-z0-9_]*$/.test(n)&&!n.startsWith('sqlite_')&&!transient.has(n));
export function snapshot(db,transaction,{origin,version,clock=Date.now}){
 return transaction(()=>{
  // Đọc cùng transaction, không lẫn các giao dịch điểm/đơn hàng đang ghi.
  const tables=[];let bytes=0;
  for(const name of backupTableNames(db)){
   const rows=[];let offset=0;
   while(true){
    const batch=db.prepare('SELECT * FROM '+id(name)+' LIMIT 100 OFFSET ?').all(offset);
    for(const row of batch){for(const v of Object.values(row))if(v!==null&&!['string','number'].includes(typeof v))throw Error('Kiểu dữ liệu chưa được hỗ trợ trong snapshot.');const encoded=JSON.stringify(row);bytes+=Buffer.byteLength(encoded)+1;if(bytes>maxBytes)throw Error('Snapshot vượt giới hạn 16 MiB; cần chuyển sang sao lưu phân trang.');rows.push({...row})}
    if(batch.length<100)break;offset+=100;
   }
   tables.push({name,rows});
  }
  return {schema:1,origin,version,created:new Date(clock()).toISOString(),tables};
 });
}
export function seal(data,key){
 const plain=Buffer.from(JSON.stringify(data));if(plain.length>maxBytes)throw Error('Snapshot vượt giới hạn 16 MiB.');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',keyBytes(key),iv);cipher.setAAD(magic);
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);return Buffer.concat([magic,iv,cipher.getAuthTag(),encrypted]);
}
export function unseal(data,key){
 const raw=Buffer.from(data);if(raw.length>maxBytes+36||raw.length<37||!raw.subarray(0,8).equals(magic))throw Error('Định dạng backup không hợp lệ.');
 const cipher=createDecipheriv('aes-256-gcm',keyBytes(key),raw.subarray(8,20));cipher.setAAD(magic);cipher.setAuthTag(raw.subarray(20,36));
 const out=JSON.parse(Buffer.concat([cipher.update(raw.subarray(36)),cipher.final()]).toString('utf8'));
 if(out.schema!==1||typeof out.origin!=='string'||typeof out.version!=='string'||!Array.isArray(out.tables)||new Set(out.tables.map(x=>x.name)).size!==out.tables.length)throw Error('Schema backup không hợp lệ.');
 for(const t of out.tables){id(t.name);if(transient.has(t.name)||!Array.isArray(t.rows))throw Error('Bảng backup không hợp lệ.');}
 return out;
}
export function buildsOf(data){return (data.tables.find(x=>x.name==='builds')?.rows||[]).map(x=>{if(!/^[a-f0-9]{64}$/.test(x.storage_key)||! /^[a-f0-9]{64}$/.test(x.sha256)||!Number.isSafeInteger(x.size)||x.size<1||x.size>104857600)throw Error('Manifest build không hợp lệ.');return {key:x.storage_key,sha256:x.sha256,size:x.size}})}
export function objectsOf(data){const builds=buildsOf(data).map(x=>({...x,prefix:'builds/'})),images=(data.tables.find(x=>x.name==='product_images')?.rows||[]).map(x=>{if(!/^[a-f0-9]{64}$/.test(x.storage_key)||! /^[a-f0-9]{64}$/.test(x.sha256)||!Number.isSafeInteger(x.size)||x.size<32||x.size>786432)throw Error('Manifest ảnh không hợp lệ.');return {key:x.storage_key,sha256:x.sha256,size:x.size,prefix:'images/'}});return [...builds,...images]}
// Bản sao build lưu theo key bất biến, riêng tư; kiểm checksum tại R2. Không phát hành snapshot nếu còn file thiếu.
export async function archiveSnapshot(data,{source,target,key,maxNew=100}){
 if(!source||!target||source===target)throw Error('Cần kho backup riêng.');keyBytes(key);
 let copied=0;const builds=objectsOf(data);
 for(const b of builds){const dest='objects/'+b.key,prev=await target.head(dest);if(prev?.size===b.size&&prev.customMetadata?.sha256===b.sha256)continue;
  if(copied>=maxNew)throw Error('Đã đạt giới hạn số build mỗi lần sao lưu; lần sau sẽ tiếp tục.');
  const obj=await source.get(b.prefix+b.key);if(!obj||obj.size!==b.size)throw Error('Build trong manifest bị thiếu hoặc sai kích thước.');
  await target.put(dest,obj.body,{sha256:b.sha256,customMetadata:{sha256:b.sha256},httpMetadata:{contentType:'application/octet-stream'}});copied++;
 }
 const encrypted=seal(data,key),sha256=createHash('sha256').update(encrypted).digest('hex'),name='snapshots/'+data.created.replace(/[:.]/g,'-')+'-'+randomBytes(8).toString('hex')+'.fgbak';
 await target.put(name,encrypted,{sha256,customMetadata:{sha256},httpMetadata:{contentType:'application/octet-stream'}});
 return {name,sha256,builds:builds.length,copied,bytes:encrypted.length};
}
// Chỉ dùng ngoại tuyến trên DB mới; không có endpoint restore công khai.
export function restoreFresh(db,data){
 if(db.prepare('SELECT count(*) n FROM users').get().n!==0)throw Error('Chỉ khôi phục vào cơ sở dữ liệu mới, không ghi đè dữ liệu đang hoạt động.');
 const expected=backupTableNames(db),actual=data.tables.map(x=>x.name).sort();
 if(JSON.stringify(expected)!==JSON.stringify(actual))throw Error('Schema không trùng; dùng đúng commit tạo backup.');
 db.exec('BEGIN IMMEDIATE');try{
  db.exec('PRAGMA defer_foreign_keys=ON');
  for(const name of expected)db.exec('DELETE FROM '+id(name));
  for(const {name,rows} of data.tables){
   const cols=db.prepare('PRAGMA table_info('+id(name)+')').all().map(x=>x.name).sort();
   for(const row of rows){const names=Object.keys(row).sort();if(JSON.stringify(names)!==JSON.stringify(cols))throw Error('Cột backup không trùng schema: '+name);db.prepare('INSERT INTO '+id(name)+' ('+names.map(id).join(',')+') VALUES ('+names.map(()=>'?').join(',')+')').run(...names.map(n=>row[n]))}
  }
  // Không hồi sinh session, reset token, phiên OAuth hoặc upload chưa hoàn tất.
  if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Dữ liệu vi phạm khóa ngoại.');
  db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
