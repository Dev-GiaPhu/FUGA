import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {configure} from './configure-cloudflare.mjs';
const root=new URL('../',import.meta.url);
const read=p=>JSON.parse(readFileSync(new URL(p,root),'utf8'));
const validAccount=v=>/^[a-f0-9]{32}$/i.test(v||'');
function expectedNames(domain){if(!/^platform(?:-[a-z0-9]+)?\.fgassets\.id\.vn$/.test(domain))throw Error('Không phải domain Platform.');const suffix=domain.split('.')[0].slice('platform'.length);return {worker:'fg-platform'+suffix,builds:'fg-platform-builds-private'+suffix,backups:'fg-platform-backups-private'+suffix}}
// Chỉ GET mặc định. --apply + xác nhận riêng mới được tạo bucket; tuyệt đối không đổi DNS, quyền public hoặc deploy.
export async function resources(config,{accountId,token,apply=false,request=fetch}){
 if(!validAccount(accountId)||typeof token!=='string'||!token.trim())throw Error('Cần CLOUDFLARE_ACCOUNT_ID và CLOUDFLARE_API_TOKEN trong terminal cá nhân.');
 const domain=new URL(config.vars.FG_ORIGIN).hostname,names=expectedNames(domain),buckets=config.r2_buckets;
 if(config.name!==names.worker||config.routes?.length!==1||config.routes[0].pattern!==domain||config.routes[0].custom_domain!==true||!Array.isArray(buckets)||buckets.length>2||(buckets.length>0&&(buckets[0].binding!=='BUILDS'||buckets[0].bucket_name!==names.builds))||(buckets.length===2&&(buckets[1].binding!=='BACKUPS'||buckets[1].bucket_name!==names.backups)))throw Error('Cấu hình tài nguyên khác phạm vi Platform.');
 const base='https://api.cloudflare.com/client/v4/accounts/'+accountId;
 async function call(path,body,missing=false){const r=await request(base+path,{method:body?'POST':'GET',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});if(missing&&r.status===404)return null;let d;try{d=await r.json()}catch{throw Error('Cloudflare trả phản hồi không hợp lệ.')}if(!r.ok||d.success!==true)throw Error('Cloudflare HTTP '+r.status+'; kiểm tra quyền token và account.');return d.result}
 const domains=await call('/workers/domains?hostname='+encodeURIComponent(domain));
 if(!Array.isArray(domains)||domains.some(d=>d.hostname===domain&&d.service!==names.worker))throw Error('Domain có thể thuộc Worker khác; không tiếp tục.');
 if(buckets.length===0&&apply)throw Error('Gói Free không tạo tài nguyên R2.');
 const result=[];
 for(const b of buckets){const name=b.bucket_name,path='/r2/buckets/'+name;let current=await call(path,null,true),created=false;
  if(!current&&apply){await call('/r2/buckets',{name});current=await call(path);created=true;}
  if(!current){result.push({name,state:'missing'});continue}
  const managed=await call(path+'/domains/managed'),custom=await call(path+'/domains/custom');
  if(managed?.enabled!==false||!Array.isArray(custom?.domains)||custom.domains.some(d=>d.enabled!==false))throw Error('Bucket '+name+' có public access hoặc chưa xác minh được; kiểm tra và tắt quyền public trong Cloudflare.');
  result.push({name,state:created?'created-private':'private'});
 }
 return result;
}
export function loadRelease(){const data=read('.cloudflare-config.json'),base=read('wrangler.jsonc'),release=read('.wrangler-release.json'),secrets=read('.cloudflare-secrets.json'),expected=configure(data,base);if(expected.errors.length)throw Error(expected.errors.join('\n'));if(JSON.stringify(release)!==JSON.stringify(expected.config)||JSON.stringify(secrets)!==JSON.stringify(expected.secrets))throw Error('Chạy npm run cf:prepare sau khi đổi cấu hình.');return {data,release,secrets}}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const apply=process.argv.includes('--apply');
 if(apply&&process.env.FG_RESOURCE_APPROVED!=='yes')throw Error('Tạo tài nguyên cần FG_RESOURCE_APPROVED=yes và có thể phát sinh chi phí.');
 const {release}=loadRelease(),r=await resources(release,{accountId:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN,apply});
 for(const x of r)console.log(x.name+': '+x.state);
 if(r.some(x=>x.state==='missing')){console.log('Bucket còn thiếu; dùng --apply sau khi xác nhận chi phí.');process.exitCode=1}else console.log('Đã kiểm tra phạm vi domain và tài nguyên. Không deploy.');
}
