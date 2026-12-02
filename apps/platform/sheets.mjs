// Web Crypto global is supported directly by both Node 22 and workerd.
const sheetError=(code,message,status=502)=>Object.assign(Error(message),{status,sheetCode:code});
async function checked(stage,fn){try{return await fn()}catch(e){if(e?.sheetCode||e?.status)throw e;throw sheetError(stage,({SHEET_KEY:'Không thể ký xác thực Service Account.',SHEET_TOKEN:'Không thể kết nối máy chủ xác thực Google.',SHEET_READ:'Không thể đọc phản hồi Google Sheets.'})[stage]);}}
const official=u=>u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&(['assetstore.unity.com','www.fab.com','fab.com','www.unrealengine.com','unrealengine.com'].includes(u.hostname)||(/^[a-z0-9-]+\.itch\.io$/.test(u.hostname)&&/^\/[a-z0-9_-]+\/?$/i.test(u.pathname)&&!['www.itch.io','api.itch.io'].includes(u.hostname)));
// Chỉ nhập danh mục công khai; không đọc cột LINK DOWLOAD hay danh tính người đóng góp.
export function assetIdentity(raw){const u=new URL(raw);if(!official(u))return null;const id=u.hostname==='assetstore.unity.com'&&u.pathname.match(/-(\d+)\/?$/)?.[1];const fab=/^(?:www\.)?fab\.com$/.test(u.hostname)&&u.pathname.match(/\/listings\/([a-f0-9-]{36})/i)?.[1];u.hash='';u.search='';return id?'unity:'+id:fab?'fab:'+fab.toLowerCase():u.href;}
// Chỉ ảnh CDN công khai đã đối chiếu trong Sheet; không tải URL từ phía server.
export function publicCover(raw){try{if(typeof raw!=='string'||raw.length>1500)return null;const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!['assetstorev1-prd-cdn.unity3d.com','img.itch.zone'].includes(u.hostname)||u.pathname==='/')return null;u.search='';u.hash='';return u.href}catch{return null}}
export function parseSheetAssets(data){
 const sheet=data?.sheets?.[0]?.data?.[0]?.rowData||[];
 if(!sheet.length)return [];
 const header=sheet[0].values||[];
 const idx=header.findIndex(c=>String(c.formattedValue||'').trim().toUpperCase()==='NGUỒN CHÍNH THỨC');
 const categoryIdx=header.findIndex(c=>String(c.formattedValue||'').trim().toUpperCase()==='LOẠI ASSET');
 if(idx<0||categoryIdx<0)throw Object.assign(Error('Không tìm thấy cột nguồn hoặc loại Asset.'),{status:422});
 const coverIdx=header.findIndex(c=>c.formattedValue==='URL ẢNH CÔNG KHAI');
 const unique=new Map();
 for(const r of sheet.slice(1)){
  const cell=r.values?.[idx],category=String(r.values?.[categoryIdx]?.formattedValue||'Asset').trim().slice(0,60)||'Asset';
  const raw=cell?.hyperlink||cell?.formattedValue||'';let url;
  try{url=new URL(raw)}catch{continue}
  // Allowlist các nguồn chính thức; tránh đưa URL bất kỳ hoặc URL tải trực tiếp lên catalog.
  if(!official(url))continue;
  url.hash='';url.search='';const display=String(cell.formattedValue||'').trim();const title=(display.startsWith('https:')||!display?(url.pathname.split('/').filter(Boolean).at(-1)||'Asset').replace(/-/g,' '):display.replace(/\s*\|[^|]*\|\s*Unity Asset Store$/i,'').replace(/\s*\|\s*Unity Asset Store$/i,'')).slice(0,120);
  unique.set(url.href,{key:url.href,url:url.href,title,category,...(coverIdx>=0?{cover:publicCover(r.values?.[coverIdx]?.formattedValue||r.values?.[coverIdx]?.hyperlink)}:{})});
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
 const assertion=await checked('SHEET_KEY',async()=>{const pem=key.replace(/\\n/g,'\n').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');const signingKey=await globalThis.crypto.subtle.importKey('pkcs8',Buffer.from(pem,'base64'),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);const signature=await globalThis.crypto.subtle.sign('RSASSA-PKCS1-v1_5',signingKey,new TextEncoder().encode(message));return message+'.'+Buffer.from(signature).toString('base64url');});
 const response=await checked('SHEET_TOKEN',()=>request(aud,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}).toString(),redirect:'error',signal:AbortSignal.timeout(15000)}));const j=await checked('SHEET_TOKEN',()=>response.json());if(!response.ok||typeof j.access_token!=='string'||!Number.isFinite(j.expires_in))throw Object.assign(Error('Không thể lấy token Google Sheets.'),{status:502});tokenCache={token:j.access_token,expires:Date.now()+j.expires_in*1000};return tokenCache.token;
}
return async function fetchSheetAssets(){
 const id=env.FG_SHEET_ID,token=await sheetsToken();
 if(!id||!token||!/^[\w-]{20,120}$/.test(id))throw Object.assign(Error('Chưa cấu hình kết nối Google Sheets phía máy chủ.'),{status:503});
 // Đọc header để xác định cột thật; chỉ request hai cột dữ liệu được phép, không đọc link tải/người đóng góp.
 const base='https://sheets.googleapis.com/v4/spreadsheets/'+id;
 async function requestSheet(ranges,fields){const url=new URL(base);for(const range of ranges)url.searchParams.append('ranges',range);url.searchParams.set('fields',fields);const r=await checked('SHEET_READ',()=>request(url.href,{headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(15000)}));if(!r.ok)throw Object.assign(Error('Google Sheets HTTP '+r.status+'.'),{status:502});return checked('SHEET_READ',()=>r.json())}
 const mask='sheets(properties(title,gridProperties(rowCount,columnCount)),data(startRow,startColumn,rowData(values(formattedValue,hyperlink))) )'.replace(/ /g,'');
 const header=await requestSheet(["'Assets Game'!1:1"],mask),sheet=header.sheets?.find(x=>x.properties?.title==='Assets Game'),values=sheet?.data?.[0]?.rowData?.[0]?.values||[];
 const category=values.findIndex(x=>String(x.formattedValue||'').trim().toUpperCase()==='LOẠI ASSET'),source=values.findIndex(x=>String(x.formattedValue||'').trim().toUpperCase()==='NGUỒN CHÍNH THỨC');
 const rowCount=sheet?.properties?.gridProperties?.rowCount;
 if(category<0||source<0||!Number.isSafeInteger(rowCount)||rowCount<1||rowCount>20000)throw Object.assign(Error('Không xác minh được header hoặc giới hạn hàng của Assets Game.'),{status:422});
 const col=i=>{let s='';for(i++;i>0;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s};
 // Cấu trúc thật của Assets Game: F hiển thị IMAGE(J2;1). Chỉ đọc J khi công thức này được xác minh, không đọc cột tải.
 let cover=false;
 if(rowCount>=2&&sheet.properties.gridProperties.columnCount>=10&&String(values[5]?.formattedValue||'').trim().toUpperCase()==='HÌNH ẢNH'&&category!==9&&source!==9&&['','URL ẢNH CÔNG KHAI'].includes(String(values[9]?.formattedValue||'').trim().toUpperCase())){
  const f=await requestSheet(["'Assets Game'!F2:F2"],'sheets(data(rowData(values(userEnteredValue(formulaValue)))) )'.replace(/ /g,''));
  cover=/\bIMAGE\(\s*\$?J\$?2\s*[;,)]/i.test(f.sheets?.[0]?.data?.[0]?.rowData?.[0]?.values?.[0]?.userEnteredValue?.formulaValue||'');
 }
 const rows=[{values:[{formattedValue:'Loại Asset'},{formattedValue:'NGUỒN CHÍNH THỨC'},...(cover?[{formattedValue:'URL ẢNH CÔNG KHAI'}]:[])]}];
 for(let first=2;first<=rowCount;first+=500){const last=Math.min(rowCount,first+499),ranges=[category,source,...(cover?[9]:[])].map(i=>"'Assets Game'!"+col(i)+first+':'+col(i)+last),d=await requestSheet(ranges,mask),grids=d.sheets?.find(x=>x.properties?.title==='Assets Game')?.data;if(!Array.isArray(grids))throw Object.assign(Error('Sheet không trả đầy đủ dữ liệu.'),{status:502});
  const anyValues=grids.some(g=>(g.rowData||[]).some(r=>(r.values||[]).some(v=>v.formattedValue||v.hyperlink)));const valuesAt=(column,row)=>{const block=grids.find(g=>(g.startColumn||0)===column);if(!block&&(!anyValues||column===9&&cover))return {};if(!block)throw Object.assign(Error('Sheet thiếu cột yêu cầu.'),{status:502});return block.rowData?.[row-(block.startRow||0)-1]?.values?.[0]||{}};
  const block=grids.find(g=>(g.startColumn||0)===source);const end=Math.min(last,(block?.startRow||0)+(block?.rowData?.length||0));for(let row=first;row<=end;row++)rows.push({values:[valuesAt(category,row),valuesAt(source,row),...(cover?[valuesAt(9,row)]:[])]});
 }
 return parseSheetAssets({sheets:[{data:[{rowData:rows}]}]});
}
}
export const fetchSheetAssets=makeSheetFetch();
