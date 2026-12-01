import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {configure} from './configure-cloudflare.mjs';
import {verifySupabaseStorage} from '../supabase-storage.mjs';
import {resources} from './resources-cloudflare.mjs';
const cwd=fileURLToPath(new URL('../',import.meta.url));
// Cấm tự phát hành từ CI/checkpoint. Chỉ chạy với xác nhận riêng ở máy người quản trị.
if(process.env.FG_RELEASE_APPROVED!=='yes')throw Error('Chưa nghiệm thu. Không triển khai.');
const files=['.cloudflare-config.json','.wrangler-release.json','.cloudflare-secrets.json'];if(files.some(f=>!existsSync(cwd+f)))throw Error('Chạy npm run cf:prepare và điền cấu hình trước.');
const data=JSON.parse(readFileSync(cwd+files[0],'utf8')),base=JSON.parse(readFileSync(cwd+'wrangler.jsonc','utf8')),expected=configure(data,base);if(expected.errors.length)throw Error(expected.errors.join('\n'));const config=JSON.parse(readFileSync(cwd+files[1],'utf8'));if(JSON.stringify(expected.config)!==JSON.stringify(config)||JSON.stringify(expected.secrets)!==JSON.stringify(JSON.parse(readFileSync(cwd+files[2],'utf8'))))throw Error('Cấu hình đã thay đổi; chạy cf:prepare lại.');
if(data.domain==='platform.fgassets.id.vn'&&process.env.FG_PRODUCTION_APPROVED!=='yes')throw Error('Production cần phê duyệt riêng sau khi nghiệm thu preview.');
// Từ chối bucket công khai và domain trỏ nhầm Worker; không tự thay đổi tài nguyên.
const checked=await resources(config,{accountId:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN});
if(config.r2_buckets?.length!==0||checked.length!==0)throw Error('Bản Free không cho triển khai R2.');
await verifySupabaseStorage({...expected.secrets,FG_ORIGIN:config.vars.FG_ORIGIN},{backup:data.enableBackup===true});
function run(args){const p=spawnSync(process.platform==='win32'?'npm.cmd':'npm',args,{cwd,stdio:'inherit',shell:false,env:{...process.env,WRANGLER_SEND_METRICS:'false'}});if(p.status!==0)throw Error('Lệnh không thành công: '+args[0]);}
run(['test']);run(['exec','--','wrangler','deploy','--config','.wrangler-release.json','--dry-run','--outdir','.wrangler-check']);
// Kho Supabase private đã được kiểm tra. Không tạo R2 hoặc ghi đè các Worker hiện hữu khác.
run(['exec','--','wrangler','deploy','--config','.wrangler-release.json','--secrets-file','.cloudflare-secrets.json']);console.log('Đã chạy lệnh phát hành. Kiểm tra domain và /api/health, chưa coi đây là nghiệm thu production.');
