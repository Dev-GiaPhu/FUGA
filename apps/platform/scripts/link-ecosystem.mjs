import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=fileURLToPath(new URL('../../../',import.meta.url));
export const origin='https://platform.fgassets.id.vn';
export const integrationPaths=['src/website/template.js','apps/idea-forge/public/index.html','apps/idea-forge/public/ecosystem/index.html','src/index.js','apps/idea-forge/src/ecosystem.js','apps/idea-forge/public/ecosystem/sites.js','apps/idea-forge/public/ecosystem/hub.js'];
export const widgetPaths=['public/js/fg-platform-account.js','apps/idea-forge/public/js/fg-platform-account.js'];
const accountScript='<script defer src="/js/fg-platform-account.js"></script>';
const accountStyle='<style>.fg-account-widget{display:inline-flex;align-items:center;min-width:0;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;font-weight:750;padding:7px 9px;border:1px solid var(--line,#aaa);border-radius:9px;}@media(max-width:650px){.fg-account-widget{max-width:90px;font-size:10px;padding:5px}}</style>';
const link=`<link rel="stylesheet" href="${origin}/ecosystem-theme.css">`;
export function replacements(files){const result={...files};for(const p of ['src/website/template.js','apps/idea-forge/public/index.html','apps/idea-forge/public/ecosystem/index.html']){if(!result[p].includes('</head>'))throw Error('Không tìm thấy head: '+p);if(!result[p].includes(link))result[p]=result[p].replace('</head>',link+'\n</head>');if(!result[p].includes(accountScript))result[p]=result[p].replace('</head>',accountScript+'\n'+accountStyle+'\n</head>')}
const p='src/index.js';const old="style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;",next=`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com ${origin};`;if(!result[p].includes(next)){if(!result[p].includes(old))throw Error('CSP Free Games đã thay đổi; cần rà soát lại.');result[p]=result[p].replace(old,next)}
const connect="connect-src 'self';",connectNext="connect-src 'self' https://platform.fgassets.id.vn;";if(!result[p].includes(connectNext)){if(!result[p].includes(connect))throw Error('CSP connect-src Free Games đã thay đổi.');result[p]=result[p].replace(connect,connectNext)}
const hub='apps/idea-forge/src/ecosystem.js';if(!result[hub]?.includes('/js/fg-platform-account.js')){if(!result[hub]?.includes('if(path==="/donate/config.json"'))throw Error('Routing Hub đã thay đổi.');result[hub]=result[hub].replace('if(path==="/donate/config.json"','if(path==="/js/fg-platform-account.js")return path;\n if(path==="/donate/config.json"')}
const sites='apps/idea-forge/public/ecosystem/sites.js';if(!result[sites].includes('id:"platform"')){if(!/\n\];\s*$/.test(result[sites]))throw Error('Cấu trúc registry đã thay đổi.');result[sites]=result[sites].replace(/\n\];\s*$/,`,\n {id:"platform",index:"03",name:"FG Platform",eyebrow:"COMMUNITY & MARKETPLACE",type:"platform",url:"${origin}/",host:"platform.fgassets.id.vn",description:"Cộng đồng, kho Game và Asset, điểm thưởng và Creator Studio.",tags:["Community","Game Store","Assets","Rewards"],accent:"orange"}\n];\n`)}// Cache bust phiên bản registry: tránh HTML mới nhưng module cũ vẫn chỉ có 2 site.
const home='apps/idea-forge/public/ecosystem/index.html',hubJs='apps/idea-forge/public/ecosystem/hub.js';
result[home]=result[home].replace('hub.js?v=2.4.3"','hub.js?v=2.4.3&amp;platform=1"').replace('02 WEBSITES</div>','03 WEBSITES</div>');
const fallback='<a href="https://platform.fgassets.id.vn/" class="noscript-item">FG Platform — Cộng đồng và cửa hàng</a>';
if(result[home].includes('</noscript>')&&!result[home].includes(fallback))result[home]=result[home].replace('</noscript>',fallback+'\n        </noscript>');
if(typeof result[hubJs]==='string')result[hubJs]=result[hubJs].replace('sites.js?v=2.4.3"','sites.js?v=2.4.3&platform=1"');
return result}
export function prepareIntegration(files,widget){if(typeof widget!=='string'||!widget.includes('/api/ecosystem-account'))throw Error('Thiếu mã widget tài khoản.');for(const p of integrationPaths)if(typeof files[p]!=='string')throw Error('Thiếu file tích hợp: '+p);const next=replacements(files);for(const p of widgetPaths){if(files[p]!==undefined&&files[p]!==widget)throw Error('File widget khác phiên bản: '+p);next[p]=widget}return next}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const files=Object.fromEntries(integrationPaths.map(p=>[p,readFileSync(resolve(base,p),'utf8')]));
 const widget=readFileSync(new URL('../public/ecosystem-account.js',import.meta.url),'utf8');
 for(const dest of widgetPaths){try{files[dest]=readFileSync(resolve(base,dest),'utf8')}catch(e){if(e.code!=='ENOENT')throw e}}
 const next=prepareIntegration(files,widget),changed=Object.keys(next).filter(p=>next[p]!==files[p]);
 console.log('Các file sẽ thay đổi:',changed.join(', ')||'Không có');
 if(process.argv.includes('--apply')){
  if(process.env.FG_RELEASE_APPROVED!=='yes')throw Error('Chưa phê duyệt phát hành. Không sửa website hiện tại.');
  const health=await fetch(origin+'/api/health',{redirect:'error',signal:AbortSignal.timeout(10000)}),h=await health.json();
  if(!health.ok||h.ok!==true||typeof h.version!=='string')throw Error('Platform chưa hoạt động. Không sửa website hiện tại.');
  for(const p of changed)writeFileSync(resolve(base,p),next[p]);
  console.log('Đã cập nhật checkout local. Chưa commit hoặc deploy.');
 }else console.log('Dry-run; không ghi file.');
}
