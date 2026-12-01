import {randomBytes,createHash} from 'node:crypto';
export const maxImageBytes=786432;
const sha=b=>createHash('sha256').update(b).digest('hex');
const invalid=()=>{throw Object.assign(Error('Chỉ nhận ảnh JPEG hợp lệ, kích thước tối đa 1920 × 1920 và 768 KiB.'),{status:400})};
// Kiểm tra marker JPEG, kích thước, số thành phần và EOI; không chấp nhận SVG/HTML hoặc ảnh quá lớn.
// Browser chuyển ảnh sang JPEG bằng canvas trước khi upload. Không dùng parser native trong Worker.
export function jpegInfo(b){
 if(b.length<32||b.length>maxImageBytes||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217)invalid();
 let i=2,w=0,h=0,scans=0;
 while(i<b.length-2){if(b[i++]!==255)invalid();while(i<b.length&&b[i]===255)i++;const m=b[i++];if(m===217)invalid();if(m===216||m===0||m>=208&&m<=215||i+2>b.length)invalid();const len=b.readUInt16BE(i);if(len<2||i+len>b.length-2)invalid();
  if(m===192||m===194){if(w||len<11||b[i+2]!==8)invalid();h=b.readUInt16BE(i+3);w=b.readUInt16BE(i+5);const n=b[i+7];if(![1,3].includes(n)||len!==8+3*n||w<1||h<1||w>1920||h>1920)invalid()}
  else if(m>=192&&m<=207&&![196,200,204].includes(m))invalid();
  i+=len;
  if(m===218){if(!w||!h)invalid();scans++;while(i<b.length-2){if(b[i]!==255){i++;continue}const next=b[i+1];if(next===0||next>=208&&next<=215){i+=2;continue}break}}
 }
 if(i!==b.length-2||!w||!h||!scans)invalid();return {width:w,height:h};
}
export function productImages({db,get,all,run,tx,fail,integer,date,audit,storage}){
 db.exec('CREATE TABLE IF NOT EXISTS product_images(product_id INTEGER NOT NULL REFERENCES products(id),slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 4),storage_key TEXT NOT NULL UNIQUE,sha256 TEXT NOT NULL,size INTEGER NOT NULL,width INTEGER NOT NULL,height INTEGER NOT NULL,PRIMARY KEY(product_id,slot))');
 const list=id=>{const local=all('SELECT slot,width,height FROM product_images WHERE product_id=? ORDER BY slot',id).map(x=>({...x,url:'/api/product-images/'+id+'/'+x.slot}));const cover=local.some(x=>x.slot===0)?null:get('SELECT url FROM sheet_asset_covers WHERE product_id=?',id);return cover?[{slot:0,url:cover.url,width:null,height:null,external:true},...local]:local};
 const attach=rows=>rows.map(p=>({...p,images:list(p.id)}));
 function editable(id,actor){const p=get("SELECT p.*,COALESCE(r.revision,0) AS revision FROM products p LEFT JOIN product_review_state r ON r.product_id=p.id WHERE p.id=? AND p.owner_id=?",id,actor);if(!p)fail(404,'Không tìm thấy sản phẩm của bạn.');if(!['draft','pending','rejected'].includes(p.status))fail(409,'Ảnh sản phẩm đã công bố cần quy trình cập nhật riêng.');if(get('SELECT 1 FROM sheet_assets WHERE product_id=?',id))fail(409,'Mục đồng bộ được quản lý tại nguồn.');return p}
 function bump(p){run("INSERT INTO product_review_state VALUES(?,?,'',?) ON CONFLICT(product_id) DO UPDATE SET revision=excluded.revision,reason='',updated=excluded.updated",p.id,p.revision+1,date());run('UPDATE products SET status=? WHERE id=?',p.status==='draft'?'draft':p.status,p.id)}
 async function publicRoute({p,m,req,res,session}){
  const match=/^\/api\/product-images\/(\d+)\/([0-4])$/.exec(p);if(!match||m!=='GET')return false;
  const id=integer(Number(match[1]),1,1e12),slot=Number(match[2]),row=get('SELECT i.*,p.owner_id,p.status FROM product_images i JOIN products p ON p.id=i.product_id WHERE i.product_id=? AND i.slot=?',id,slot),me=session(req);
  if(!row||row.status!=='published'&&(!me||me.id!==row.owner_id&&me.role!=='admin'))fail(404,'Không tìm thấy ảnh.');
  if(!storage)fail(503,'Kho ảnh chưa cấu hình.');const data=await storage.get(row.storage_key);
  if(!data||data.length!==row.size||sha(data)!==row.sha256)fail(404,'Ảnh không còn khả dụng.');
  res.writeHead(200,{'Content-Type':'image/jpeg','Content-Length':data.length,'Cache-Control':row.status==='published'?'public, max-age=60':'private, no-store','Content-Disposition':'inline','X-Content-Type-Options':'nosniff'});res.end(data);return true;
 }
 async function route({p,m,req,id,json,body}){
  const match=/^\/api\/products\/(\d+)\/images\/([0-4])$/.exec(p);if(!match||m!=='POST')return false;
  if(!storage)fail(503,'Kho ảnh chưa cấu hình.');const product=integer(Number(match[1]),1,1e12),slot=Number(match[2]),before=editable(product,id);
  const revision=integer(Number(req.headers['x-product-revision']),0,1e12);if(revision!==before.revision)fail(409,'Hồ sơ đã thay đổi. Hãy tải lại.');
  let old,key;
  if(req.headers['content-type']?.startsWith('application/json')){
   const b=await body(req);if(b.remove!==true)fail(400,'Thao tác không hợp lệ.');
   tx(()=>{const p=editable(product,id);if(p.revision!==revision)fail(409,'Hồ sơ đã thay đổi.');old=get('SELECT storage_key FROM product_images WHERE product_id=? AND slot=?',product,slot)?.storage_key;if(!old)fail(404,'Không có ảnh.');run('DELETE FROM product_images WHERE product_id=? AND slot=?',product,slot);bump(p);audit(id,'product.image.remove',product)});
  }else{
   if(req.headers['content-type']!=='image/jpeg')fail(415,'Cần ảnh JPEG.');
   const len=Number(req.headers['content-length']||0);if(len&&(!Number.isSafeInteger(len)||len>maxImageBytes||len<32))fail(413,'Ảnh quá lớn.');
   const parts=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>maxImageBytes)fail(413,'Ảnh quá lớn.');parts.push(chunk)}
   const data=Buffer.concat(parts),info=jpegInfo(data);if(len&&n!==len)fail(400,'Kích thước ảnh không khớp.');
   key=randomBytes(32).toString('hex');const digest=sha(data);await storage.put(key,data,digest);
   try{tx(()=>{const p=editable(product,id);if(p.revision!==revision)fail(409,'Hồ sơ đã thay đổi.');
    old=get('SELECT storage_key FROM product_images WHERE product_id=? AND slot=?',product,slot)?.storage_key;
    run('INSERT INTO product_images VALUES(?,?,?,?,?,?,?) ON CONFLICT(product_id,slot) DO UPDATE SET storage_key=excluded.storage_key,sha256=excluded.sha256,size=excluded.size,width=excluded.width,height=excluded.height',product,slot,key,digest,n,info.width,info.height);bump(p);audit(id,'product.image.save',product)});
   }catch(e){try{await storage.remove(key)}catch{}throw e}
  }
  // Object cũ không còn tham chiếu; nếu backup đang đọc snapshot cũ thì backup sẽ báo thiếu và thử lại.
  if(old)try{await storage.remove(old)}catch{console.error('Không dọn được ảnh cũ.')}
  json({images:list(product),revision:revision+1});return true;
 }
 return {attach,list,publicRoute,route};
}
