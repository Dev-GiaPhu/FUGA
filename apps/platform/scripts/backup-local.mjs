import {readFileSync,writeFileSync,existsSync,statSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {snapshot,seal,unseal,restoreFresh,objectsOf} from '../backup.mjs';
import {makeApp} from '../server.mjs';
import pkg from '../package.json' with {type:'json'};

// Khóa đọc từ môi trường hoặc file cấu hình đã ignore, không in ra terminal.
let key=process.env.FG_BACKUP_KEY;
if(!key){try{key=JSON.parse(readFileSync(new URL('../.cloudflare-config.json',import.meta.url),'utf8')).secrets.FG_BACKUP_KEY}catch{}}
const [command,file,arg,objects]=process.argv.slice(2);
if(!file||!['create','verify','restore'].includes(command))throw Error('Dùng backup-local.mjs create <backup.fgbak> <db.sqlite>, verify <backup.fgbak>, hoặc restore <backup.fgbak> <thư mục mới> [thư mục objects].');
if(command==='create'){
 if(!arg||!existsSync(arg))throw Error('Không tìm thấy DB nguồn.');
 const db=new DatabaseSync(arg,{readOnly:true});try{
  const data=snapshot(db,fn=>{db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}},{origin:'local',version:pkg.version});
  writeFileSync(file,seal(data,key),{mode:0o600,flag:'wx'});console.log('Đã tạo snapshot DB mã hóa; file build phải được sao lưu riêng.');
 }finally{db.close()}
}else{
 const data=unseal(readFileSync(file),key),builds=objectsOf(data);
 if(data.version!==pkg.version)throw Error('Dùng đúng phiên bản tạo backup: '+data.version);
 if(command==='verify'){console.log('Snapshot hợp lệ: '+data.created+'; '+data.tables.length+' bảng; '+builds.length+' build.');}
 else{
  if(!arg||existsSync(arg))throw Error('Chọn thư mục đích chưa tồn tại.');
  if(builds.length&&!objects)throw Error('Cần thư mục chứa các object build đã sao lưu.');
  const dir=resolve(arg),buildDir=join(dir,'private-builds');
  for(const b of builds){const p=resolve(objects,b.key);if(!existsSync(p)||!statSync(p).isFile()||statSync(p).size!==b.size||createHash('sha256').update(readFileSync(p)).digest('hex')!==b.sha256)throw Error('Build thiếu hoặc sai checksum: '+b.key)}
  mkdirSync(dir,{mode:0o700});let app;
  try{
   mkdirSync(buildDir,{mode:0o700});for(const b of builds)copyFileSync(resolve(objects,b.key),join(buildDir,b.key));
   app=makeApp({path:join(dir,'platform.sqlite'),storageDirectory:buildDir,provider:null,mailer:null,google:null,mediaProvider:null,settlementProvider:null,syncMinutes:0});
   restoreFresh(app.db,data);app.close();app=null;
   console.log('Đã phục hồi ngoại tuyến vào thư mục mới. Không khởi chạy production trước đối soát.');
  }catch(e){app?.close();rmSync(dir,{recursive:true,force:true});throw e}
 }
}
