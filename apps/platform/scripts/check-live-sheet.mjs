import {readFileSync,appendFileSync} from 'node:fs';
import {makeSheetFetch,assetIdentity} from '../sheets.mjs';
const d=JSON.parse(readFileSync(new URL('../.cloudflare-config.json',import.meta.url),'utf8'));
const report=message=>{console.log(message);if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n'+message+'\n');};
if(!d.syncAssets){report('Google Sheets: đồng bộ chưa bật.');}
else{
 try{
  const items=await makeSheetFetch(d.secrets)();
  const n=new Set(items.map(x=>assetIdentity(x.url)).filter(Boolean)).size;
  if(!n)throw Error('Sheet không có nguồn hợp lệ.');
  report('Google Sheets thật: đọc thành công '+n+' nguồn Asset hợp lệ bằng Service Account.');
 }catch(e){
  const m=String(e.message||'');
  const safe=/^Google Sheets HTTP (?:400|401|403|404|429|500|502|503)\.$/.test(m)||['Không thể lấy token Google Sheets.','Sheet không có nguồn hợp lệ.','Không xác minh được header hoặc giới hạn hàng của Assets Game.','Sheet thiếu cột yêu cầu.','Sheet không trả đầy đủ dữ liệu.'].includes(m)?m:'Không thể xác thực hoặc đọc API. Kiểm tra Service Account, quyền Viewer và Sheets API.';
  report('::warning::Google Sheets thật: '+safe+' Danh mục khởi tạo vẫn được triển khai; đồng bộ trực tuyến chưa đạt.');
 }
}
