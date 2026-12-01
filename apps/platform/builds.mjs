import {mkdirSync,createWriteStream,unlinkSync,statSync,createReadStream} from 'node:fs';
import {join,resolve} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {execFile} from 'node:child_process';
import {validateZip} from './zip-validation.mjs';
const fail=(status,message)=>{throw Object.assign(Error(message),{status})};
export const maxUpload=100*1024*1024;
export function clamScan(path){return new Promise(resolve=>{execFile('clamscan',['--no-summary','--max-filesize=100M','--max-scansize=500M','--alert-exceeds-max=yes','--fail-if-cvd-older-than=7',path],{timeout:180000,maxBuffer:65536},e=>resolve(!e?'clean':e.code===1?'infected':'unavailable'))})}
export function buildStorage(directory){const root=resolve(directory);mkdirSync(root,{recursive:true,mode:0o700});const path=id=>{if(!/^[a-f0-9]{64}$/.test(id))fail(400,'Mã file không hợp lệ.');return join(root,id)};
 return {path,remove(id){try{unlinkSync(path(id))}catch(e){if(e.code!=='ENOENT')throw e}},async save(req){if(req.headers['content-type']!=='application/octet-stream')fail(415,'Cần dữ liệu file ZIP.');const len=Number(req.headers['content-length']);if(!Number.isSafeInteger(len)||len<4||len>maxUpload)fail(413,'File ZIP tối đa 100 MiB.');const id=randomBytes(32).toString('hex'),target=path(id),digest=createHash('sha256');let size=0,head=Buffer.alloc(0);const check=new Transform({transform(chunk,_,cb){size+=chunk.length;if(size>maxUpload||size>len)return cb(Object.assign(Error('File quá lớn.'),{status:413}));if(head.length<4)head=Buffer.concat([head,chunk.subarray(0,4-head.length)]);digest.update(chunk);cb(null,chunk)}});try{await pipeline(req,check,createWriteStream(target,{flags:'wx',mode:0o600}));if(size!==len||!head.equals(Buffer.from([0x50,0x4b,3,4])))fail(400,'Chỉ chấp nhận ZIP hợp lệ ở mức chữ ký file.');validateZip(target,size);return {id,size,sha256:digest.digest('hex')}}catch(e){try{unlinkSync(target)}catch{}throw e}},download(id,res){const p=path(id),size=statSync(p).size;res.writeHead(200,{'Content-Type':'application/zip','Content-Length':size,'Content-Disposition':'attachment; filename="game-build.zip"','Cache-Control':'private, no-store'});const stream=createReadStream(p);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)}};
}
