import http from 'node:http';
import {timingSafeEqual,createHash} from 'node:crypto';
import {mkdtemp,open,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {clamScan} from '../builds.mjs';
import {multipartMax} from '../multipart.mjs';
import {validateZip} from '../zip-validation.mjs';
export function createScanner(token,scan=clamScan){
 if(!/^[a-f0-9]{64}$/i.test(token||''))throw Error('FG_SCANNER_TOKEN cần 64 ký tự HEX ngẫu nhiên.');let busy=false;
 return http.createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data))};
  if(req.method!=='POST'||req.url!=='/scan')return reply(404,{error:'Not found'});
  const auth=req.headers.authorization||'';if(!/^Bearer [a-f0-9]{64}$/i.test(auth)||!timingSafeEqual(Buffer.from(auth),Buffer.from('Bearer '+token)))return reply(403,{error:'Forbidden'});
  const size=Number(req.headers['content-length']),expected=req.headers['x-content-sha256'];if(!Number.isSafeInteger(size)||size<4||size>multipartMax||!/^[a-f0-9]{64}$/.test(expected||'')||req.headers['content-type']!=='application/octet-stream')return reply(400,{error:'Invalid scan request'});
  if(busy)return reply(503,{error:'Scanner busy'});busy=true;let dir,result;
  async function processFile(){dir=await mkdtemp(join(tmpdir(),'fg-scan-'));const p=join(dir,'build.zip'),fd=await open(p,'wx',0o600);let offset=0;const digest=createHash('sha256');try{for await(const c of req){if(offset+c.length>size)return [413,{error:'Too large'}];let pos=0;while(pos<c.length){const r=await fd.write(c,pos,c.length-pos,offset+pos);if(!r.bytesWritten)throw Error('Write failed');pos+=r.bytesWritten}digest.update(c);offset+=c.length}}finally{await fd.close()}const sha256=digest.digest('hex');if(offset!==size||sha256!==expected)return [400,{error:'Hash mismatch'}];try{validateZip(p,size)}catch{return [200,{state:'infected',sha256}]}const state=await scan(p);return ['clean','infected'].includes(state)?[200,{state,sha256}]:[503,{error:'Scan unavailable'}]}
  try{result=await processFile()}catch{result=[503,{error:'Scan unavailable'}]}finally{try{if(dir)await rm(dir,{recursive:true,force:true})}catch{result=[503,{error:'Cleanup failed'}]}busy=false}return reply(...result)
 })
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){const s=createScanner(process.env.FG_SCANNER_TOKEN);s.requestTimeout=210000;s.listen(Number(process.env.PORT||8790),process.env.FG_BIND_HOST||'127.0.0.1',()=>console.log('Scanner listening; expose only through TLS reverse proxy.'))}
