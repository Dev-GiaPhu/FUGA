import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {makeApp} from '../server.mjs';
const dir=mkdtempSync(join(tmpdir(),'fg-marketplace-')),origin='http://127.0.0.1:8791';
const zip=Buffer.from('UEsDBBQAAAAIAKh2gV3QegueEgAAABAAAAAKAAAAUkVBRE1FLnR4dAtJLS5RiPIMUEjLrCgpLUoFAFBLAQIUAxQAAAAIAKh2gV3QegueEgAAABAAAAAKAAAAAAAAAAAAAACAAQAAAABSRUFETUUudHh0UEsFBgAAAAABAAEAOAAAADoAAAAAAA==','base64');
let paid=false;
// Dịch vụ giả lập chỉ tồn tại trong tiến trình test, không thực hiện chuyển tiền hoặc quét file thật.
const provider={async create(o){return {id:'test-'+o.id,url:'https://checkout.example.test/'+o.id}},async get(o){return {id:'test-'+o.id,orderCode:o.id,amount:o.amount,amountPaid:paid?o.amount:0,status:paid?'PAID':'PENDING'}},verify(){return false}};
const app=makeApp({path:':memory:',storageDirectory:dir,origin,secure:false,provider,scanner:async()=> 'clean',feeBps:1000,payoutEnabled:true,mailer:null,google:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false,requireVerified:false,trustTunnel:true});
app.createUser('admin@ci.test','CI Admin','password-admin-ci-123','admin');
app.createUser('seller@ci.test','CI Seller','password-seller-ci-123');
app.createUser('buyer@ci.test','CI Buyer','password-buyer-ci-123');
let browser;
try{
 await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(8791,'127.0.0.1',resolve)});
 browser=await chromium.launch({headless:true});
 const errors=[];let clientNumber=0;
 async function signIn(email,password,name){const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});page.on('pageerror',e=>errors.push(e.message));// Mô phỏng IP khác nhau của 3 người dùng qua proxy tin cậy, chỉ trong test localhost.
 const ip='192.0.2.'+(++clientNumber);await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue({headers:{...r.request().headers(),'cf-connecting-ip':ip}}):r.abort());await page.goto(origin);await page.locator('#account').getByRole('button',{name:'Đăng nhập',exact:true}).click();const d=page.locator('#dialog');await d.locator('[name=email]').fill(email);await d.locator('[name=password]').fill(password);await d.getByRole('button',{name:'Đăng nhập',exact:true}).click();await page.locator('#account').getByText(new RegExp(name)).waitFor();return page}
 const seller=await signIn('seller@ci.test','password-seller-ci-123','CI Seller'),buyer=await signIn('buyer@ci.test','password-buyer-ci-123','CI Buyer'),admin=await signIn('admin@ci.test','password-admin-ci-123','CI Admin');
 const section=(page,title)=>page.locator('section.card').filter({has:page.getByRole('heading',{name:title,exact:true})});
 async function nav(page,id){await page.locator('nav a[href="#'+id+'"]').click()}
 async function submit(title,price,version){
  await nav(seller,'creator');await seller.getByRole('button',{name:'Tạo sản phẩm mới',exact:true}).click();const form=seller.locator('#dialog form');for(const [k,v] of Object.entries({title,description:'Bản game thử nghiệm CI',category:'Puzzle',engine:'Unity',platform:'Windows',version,license:'Tự sở hữu',price:String(price)}))await form.locator('[name='+k+']').fill(v);
  await form.locator('[name=rights]').check();await form.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await section(seller,title).getByText('Bản nháp',{exact:true}).waitFor();
  if(price===0){await section(seller,title).getByRole('button',{name:'Đặt giá VNĐ',exact:true}).click();const d=seller.locator('#dialog');await d.locator('[name=amount]').fill('20000');await d.getByRole('button',{name:'Lưu giá',exact:true}).click();await d.waitFor({state:'hidden'});}
  await section(seller,title).getByRole('button',{name:'Quản lý build ZIP',exact:true}).click();const d=seller.locator('#dialog');await d.locator('input[placeholder="Phiên bản, ví dụ 1.0.1"]').fill(version);await d.locator('input[type=file]').setInputFiles({name:'game.zip',mimeType:'application/zip',buffer:zip});await d.getByRole('button',{name:'Tải lên',exact:true}).click();await d.getByText(new RegExp(version+' · quarantine')).waitFor();await d.getByRole('button',{name:'Đóng',exact:true}).click();
 }
 async function addCover(title){ const imageBytes=Buffer.from(await seller.evaluate(()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const ctx=c.getContext('2d');ctx.fillStyle='#ad471e';ctx.fillRect(0,0,640,360);return c.toDataURL('image/jpeg').split(',')[1]}),'base64');
 await section(seller,title).getByRole('button',{name:'Quản lý ảnh',exact:true}).click();await seller.locator('#dialog').getByLabel('Ảnh bìa',{exact:true}).setInputFiles({name:'cover.jpg',mimeType:'image/jpeg',buffer:imageBytes});await seller.locator('#dialog').getByRole('button',{name:'Lưu ảnh bìa',exact:true}).click();await seller.locator('#dialog .image-preview').waitFor();const coverUrl=await seller.locator('#dialog .image-preview').getAttribute('src');assert.equal(await buyer.evaluate(async url=>(await fetch(url)).status,coverUrl),404);await seller.locator('#dialog').getByRole('button',{name:'Đóng',exact:true}).click();return coverUrl;}
 async function approve(title,version){await admin.reload();await nav(admin,'admin');await admin.locator('.admin-tabs a[href="#admin-builds"]').click();const build=section(admin,title+' · '+version);await build.getByRole('button',{name:'Quét mã độc',exact:true}).click();await build.getByRole('button',{name:'Duyệt build',exact:true}).click();await admin.locator('.admin-tabs a[href="#admin-products"]').click();await section(admin,title).getByRole('button',{name:'Phê duyệt',exact:true}).click();await section(admin,title).waitFor({state:'detached'});}
 await submit('CI Points Game',10,'1.0');const coverUrl=await addCover('CI Points Game');await section(seller,'CI Points Game').getByRole('button',{name:'Gửi kiểm duyệt',exact:true}).click();await section(seller,'CI Points Game').getByText('Chờ duyệt',{exact:true}).waitFor();

 await buyer.reload();await nav(buyer,'games');assert.equal(await section(buyer,'CI Points Game').count(),0);
 await admin.reload();await nav(admin,'admin');await admin.locator('.admin-tabs a[href="#admin-products"]').click();await section(admin,'CI Points Game').getByRole('button',{name:'Từ chối',exact:true}).click();await admin.locator('#dialog [name=reason]').fill('Bổ sung mô tả trước khi đăng.');await admin.locator('#dialog').getByRole('button',{name:'Gửi phản hồi',exact:true}).click();await section(admin,'CI Points Game').waitFor({state:'detached'});
 await seller.reload();await nav(seller,'creator');await section(seller,'CI Points Game').getByText(/Bổ sung mô tả trước khi đăng/).waitFor();await section(seller,'CI Points Game').getByRole('button',{name:'Chỉnh sửa hồ sơ',exact:true}).click();await seller.locator('#dialog [name=description]').fill('Bản game thử nghiệm CI đã chỉnh sửa.');await seller.locator('#dialog [name=rights]').check();await seller.locator('#dialog').getByRole('button',{name:'Lưu bản nháp',exact:true}).click();await seller.locator('#dialog').waitFor({state:'hidden'});await section(seller,'CI Points Game').getByText('Bản nháp',{exact:true}).waitFor();await section(seller,'CI Points Game').getByRole('button',{name:'Gửi kiểm duyệt',exact:true}).click();await section(seller,'CI Points Game').getByText('Chờ duyệt',{exact:true}).waitFor();
 await approve('CI Points Game','1.0');assert.equal(await buyer.evaluate(async url=>(await fetch(url)).status,coverUrl),200);
 await nav(buyer,'rewards');await buyer.getByRole('button',{name:'Điểm danh',exact:true}).click();await buyer.getByRole('button',{name:'Nhận thưởng',exact:true}).click();await buyer.locator('#account').getByText(/15 điểm/).waitFor();
 await buyer.reload();await nav(buyer,'games');await section(buyer,'CI Points Game').getByRole('button',{name:'Xem chi tiết',exact:true}).click();const d=buyer.locator('#dialog');await buyer.locator('.gallery-large').waitFor();await buyer.waitForFunction(()=>document.querySelector('.gallery-large')?.naturalWidth>0);await buyer.getByRole('button',{name:'Đổi 10 điểm',exact:true}).click();await buyer.getByRole('button',{name:'Mở thư viện',exact:true}).waitFor();assert.match(buyer.url(),/#product-\d+$/);await buyer.reload();await buyer.getByRole('heading',{name:'CI Points Game',exact:true}).waitFor();await buyer.locator('#account').getByText(/5 điểm/).waitFor();
 await nav(buyer,'library');await section(buyer,'CI Points Game').getByRole('button',{name:'Các bản tải xuống',exact:true}).click();const downloaded=buyer.waitForEvent('download');await d.getByRole('link',{name:'Tải ZIP',exact:true}).click();const file=await downloaded;assert.deepEqual(readFileSync(await file.path()),zip);await d.getByRole('button',{name:'Đóng',exact:true}).click();
 await nav(buyer,'games');await section(buyer,'CI Points Game').getByRole('button',{name:'Xem chi tiết',exact:true}).click();await buyer.locator('main [name=body]').fill('Đã tải và chơi bản CI.');await buyer.getByRole('button',{name:'Gửi đánh giá',exact:true}).click();await buyer.getByText('Đã tải và chơi bản CI.',{exact:true}).waitFor();await nav(buyer,'games');await section(buyer,'CI Points Game').getByText('5.0 / 5',{exact:true}).waitFor();
 await submit('CI Paid Game',0,'1.1');await addCover('CI Paid Game');await section(seller,'CI Paid Game').getByRole('button',{name:'Gửi kiểm duyệt',exact:true}).click();await section(seller,'CI Paid Game').getByText('Chờ duyệt',{exact:true}).waitFor();await approve('CI Paid Game','1.1');
 await buyer.reload();await nav(buyer,'games');await section(buyer,'CI Paid Game').getByRole('button',{name:'Xem chi tiết',exact:true}).click();await buyer.getByRole('button',{name:/Mua game ·/}).click();await d.getByRole('link',{name:'Mở cổng thanh toán',exact:true}).waitFor();assert.equal(await d.getByRole('link',{name:'Mở cổng thanh toán',exact:true}).getAttribute('href').then(x=>new URL(x).hostname),'checkout.example.test');await d.getByRole('button',{name:'Kiểm tra trạng thái',exact:true}).click();await d.getByText('Chưa xác nhận thanh toán. Kiểm tra lại sau khi chuyển tiền.',{exact:true}).waitFor();paid=true;await d.getByRole('button',{name:'Kiểm tra trạng thái',exact:true}).click();await d.waitFor({state:'hidden'});await nav(buyer,'library');await section(buyer,'CI Paid Game').waitFor();
 // Người mua bằng VNĐ vẫn giữ nguyên điểm thưởng; seller có doanh thu chờ giữ theo quy định.
 await buyer.locator('#account').getByText(/5 điểm/).waitFor();await seller.reload();await nav(seller,'creator');const revenue=await seller.evaluate(async()=>await (await fetch('/api/commerce')).json());assert.equal(revenue.revenue.pending,18000);
 // Quản trị khóa/mở tài khoản qua giao diện; quyền đã mua và dữ liệu không bị xóa.
 await admin.reload();await nav(admin,'admin');
 await admin.locator('.admin-tabs a[href="#admin-members"]').click();await admin.getByRole('button',{name:'Quản lý tài khoản',exact:true}).click();
 const ad=admin.locator('#dialog');
 await ad.locator('[name=q]').fill('buyer@ci.test');
 const search=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/users'&&new URL(r.url()).searchParams.get('q')==='buyer@ci.test');
 await ad.getByRole('button',{name:'Tìm kiếm',exact:true}).click();
 assert.equal((await search).status(),200);
 // Chờ cả kết quả tìm kiếm được render, không click nhầm vào kết quả của lần tải trước.
 await admin.waitForFunction(()=>document.querySelectorAll('#dialog section.card').length===1);
 const member=ad.locator('section.card').filter({has:admin.getByText('buyer@ci.test',{exact:true})});
 async function moderate(label,reason,expected){
  await member.getByRole('button',{name:label,exact:true}).click();
  await ad.locator('[name=reason]').fill(reason);
  const posted=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/users/moderate'&&r.request().method()==='POST');
  const listed=admin.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/users'&&r.request().method()==='GET');
  await ad.getByRole('button',{name:'Xác nhận',exact:true}).click();
  const response=await posted;assert.equal(response.status(),200,await response.text());assert.equal((await response.json()).suspended,expected);
  const refreshed=await listed;assert.equal(refreshed.status(),200);
  assert.equal((await refreshed.json()).users[0].suspended,expected?1:0);
  await member.getByText(expected?'Đã khóa':'Đang hoạt động',{exact:true}).waitFor();
 }
 await moderate('Khóa','Kiểm thử quyền quản trị',true);
 assert.equal(await buyer.evaluate(async()=> (await fetch('/api/me')).status),401);
 await moderate('Mở khóa','Hoàn thành kiểm thử',false);
 await buyer.reload();assert.equal(await buyer.evaluate(async()=> (await fetch('/api/me')).status),401);
 assert.deepEqual(errors,[]);
 console.log('PASS: Creator → upload ZIP → kiểm duyệt → mua bằng điểm/VNĐ giả lập → download → review → doanh thu → quản trị tài khoản.');
}finally{if(browser)await browser.close();await new Promise(r=>app.server.close(r));app.close();rmSync(dir,{recursive:true,force:true})}
