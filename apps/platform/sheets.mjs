import {createSign} from 'node:crypto';
// Chỉ nhập danh mục công khai; không đọc cột LINK DOWLOAD hay danh tính người đóng góp.
export function parseSheetAssets(data){
 const sheet=data?.sheets?.[0]?.data?.[0]?.rowData||[];
 if(!sheet.length)return [];
 const header=sheet[0].values||[];
 const idx=header.findIndex(c=>String(c.formattedValue||'').trim().toUpperCase()==='NGUỒN CHÍNH THỨC');
 const categoryIdx=header.findIndex(c=>String(c.formattedValue||'').trim().toUpperCase()==='LOẠI ASSET');
 if(idx<0||categoryIdx<0)throw Object.assign(Error('Không tìm thấy cột nguồn hoặc loại Asset.'),{status:422});
 const unique=new Map();
 for(const r of sheet.slice(1)){
  const cell=r.values?.[idx],category=String(r.values?.[categoryIdx]?.formattedValue||'Asset').trim().slice(0,60)||'Asset';
  const raw=cell?.hyperlink||cell?.formattedValue||'';let url;
  try{url=new URL(raw)}catch{continue}
  // Allowlist các nguồn chính thức; tránh đưa URL bất kỳ hoặc URL tải trực tiếp lên catalog.
  if(url.protocol!=='https:'||url.username||url.password||!['assetstore.unity.com','www.fab.com','fab.com','www.unrealengine.com','unrealengine.com'].includes(url.hostname))continue;
  url.hash='';url.search='';const title=String(cell.formattedValue||url.pathname.split('/').filter(Boolean).at(-1)||'Asset').trim().slice(0,120);
  unique.set(url.href,{key:url.href,url:url.href,title,category});
 }
 return [...unique.values()];
}
export function makeSheetFetch(env=process.env,request=fetch){let tokenCache=null;
async function sheetsToken(){
 const email=env.FG_SHEETS_SERVICE_EMAIL,key=env.FG_SHEETS_PRIVATE_KEY;
 if(!email||!key)return env.FG_SHEETS_ACCESS_TOKEN;
 if(tokenCache&&tokenCache.expires>Date.now()+60000)return tokenCache.token;
 const enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');const now=Math.floor(Date.now()/1000),aud='https://oauth2.googleapis.com/token';
 const message=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:email,scope:'https://www.googleapis.com/auth/spreadsheets.readonly',aud,iat:now,exp:now+3600});
 const assertion=message+'.'+createSign('RSA-SHA256').update(message).sign(key.replace(/\\n/g,'\n')).toString('base64url');
 const response=await request(aud,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),redirect:'error',signal:AbortSignal.timeout(15000)});const j=await response.json();if(!response.ok||typeof j.access_token!=='string'||!Number.isFinite(j.expires_in))throw Object.assign(Error('Không thể lấy token Google Sheets.'),{status:502});tokenCache={token:j.access_token,expires:Date.now()+j.expires_in*1000};return tokenCache.token;
}
return async function fetchSheetAssets(){
 const id=env.FG_SHEET_ID,token=await sheetsToken();
 if(!id||!token||!/^[\w-]{20,120}$/.test(id))throw Object.assign(Error('Chưa cấu hình kết nối Google Sheets phía máy chủ.'),{status:503});
 const url=new URL('https://sheets.googleapis.com/v4/spreadsheets/'+id);url.searchParams.set('ranges',"'Assets Game'!A1:I2000");url.searchParams.set('fields','sheets(data(rowData(values(formattedValue,hyperlink))) )'.replace(/ /g,''));
 const r=await request(url,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Object.assign(Error('Google Sheets không trả dữ liệu hợp lệ (HTTP '+r.status+').'),{status:502});
 return parseSheetAssets(await r.json());
}
}
export const fetchSheetAssets=makeSheetFetch();
