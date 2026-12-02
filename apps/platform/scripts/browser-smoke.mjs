import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {makeApp} from '../server.mjs';

// Dữ liệu kiểm thử chỉ tồn tại trong thư mục tạm; không kết nối dịch vụ production.
const directory=mkdtempSync(join(tmpdir(),'fg-browser-'));
const origin='http://127.0.0.1:8788';
const app=makeApp({path:':memory:',storageDirectory:directory,origin,secure:false,provider:null,mailer:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false});
const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
app.createUser('ci-admin@example.test','CI Admin','ci-admin-password-123','admin');
let browser;
try{
 await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(8788,'127.0.0.1',resolve)});
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];const shots=process.env.FG_SCREENSHOTS_DIR;if(shots)mkdirSync(shots,{recursive:true});
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin);
 await page.getByRole('heading',{name:'Kho game'}).waitFor();
 assert.ok((await page.locator('#version').innerText()).endsWith('V'+version));
 assert.equal(await page.locator('html').getAttribute('data-site'),'platform');
 await page.waitForFunction(()=>{const img=document.querySelector('.brand-logo');return img?.complete&&img.naturalWidth>0});
 assert.equal(await page.locator('.feature-link').count(),0);assert.equal(await page.locator('.brand').getAttribute('href'),'https://fgassets.id.vn/');if(shots)await page.screenshot({path:join(shots,'01-home-desktop.png'),fullPage:true});
 await page.locator('nav a[href="#games"]').click();
 await page.getByRole('searchbox',{name:'Tìm kiếm'}).fill('not-found');
 await page.getByText('0 / 0 sản phẩm đã công bố',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Xóa bộ lọc'}).click();
 await page.locator('#account').getByRole('button',{name:'Đăng ký',exact:true}).click();
 const dialog=page.locator('#dialog');
 await dialog.locator('[name=name]').fill('CI Student');
 await dialog.locator('[name=email]').fill('ci-student@example.test');
 await dialog.locator('[name=password]').fill('ci-test-password-123');
 await dialog.getByRole('button',{name:'Đăng ký',exact:true}).click();
 await page.locator('#account').getByText(/CI Student/).waitFor();
 await page.locator('nav a[href="#rewards"]').click();
 await page.getByRole('button',{name:'Điểm danh',exact:true}).click();
 await page.getByRole('button',{name:'Nhận thưởng',exact:true}).click();
 await page.locator('#account').getByText(/15 điểm/).waitFor();
 // API phụ hỏng không làm trang chủ trắng; mục cần dữ liệu lỗi có nút thử lại.
 await page.route('**/api/social',r=>r.fulfill({status:503,json:{error:'CI: social unavailable'}}));await page.goto(origin);await page.getByRole('heading',{name:'Kho game'}).waitFor();await page.locator('nav a[href="#rewards"]').click();await page.getByRole('button',{name:'Thử lại',exact:true}).waitFor();await page.unroute('**/api/social');await page.getByRole('button',{name:'Thử lại',exact:true}).click();await page.getByRole('heading',{name:'Điểm thưởng',exact:true}).waitFor();await page.locator('.metric').filter({hasText:/^15$/}).waitFor();
 await page.locator('nav a[href="#arcade"]').click();for(const name of ['Overclock 21','Compile Reels','Bug Hunter','Firewall Defense','Packet Builder','Snake Run'])await page.getByRole('button',{name,exact:true}).waitFor();await page.getByRole('button',{name:'Tile Shift',exact:true}).click();await page.locator('.arcade-panel[open]').waitFor();await page.getByRole('button',{name:'Bắt đầu · 5 FG điểm',exact:true}).click();await page.locator('.skill-board.slide').waitFor();await page.locator('#account').getByText(/10 điểm/).waitFor();const startBoard=await page.locator('.skill-tile').allTextContents();await page.reload();await page.locator('.skill-board.slide').waitFor();assert.deepEqual(await page.locator('.skill-tile').allTextContents(),startBoard);assert.ok((await page.locator('#account').innerText()).includes('10 điểm'));
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Kết thúc lượt (không nhận thưởng)',exact:true}).click();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();await page.getByRole('button',{name:'Overclock 21',exact:true}).click();await page.locator('.arcade-panel[open]').waitFor();await page.getByRole('button',{name:'Bắt đầu miễn phí',exact:true}).click();await page.locator('.oc21-table').waitFor();if(await page.getByRole('button',{name:'Dừng · Stand',exact:true}).count())await page.getByRole('button',{name:'Dừng · Stand',exact:true}).click();await page.locator('.oc21-result').waitFor();await page.locator('#account').getByText(/10 điểm/).waitFor();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();assert.equal(await page.locator('.arcade-panel[open]').count(),0);
 await page.getByRole('button',{name:'Firewall Defense',exact:true}).click();await page.getByRole('button',{name:'Bắt đầu · 5 FG điểm',exact:true}).click();await page.locator('.firewall-world').waitFor();await page.getByRole('button',{name:'Xây Pulse',exact:true}).click();await page.locator('.fw-pad.installed').waitFor();await page.getByRole('button',{name:'Bắt đầu wave 1',exact:true}).click();await page.getByText(/Wave 1: diệt/).waitFor();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Kết thúc lượt (không nhận thưởng)',exact:true}).click();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();
 await page.locator('nav a[href="#rewards"]').click();
 assert.equal(await page.getByRole('button',{name:'Điểm danh',exact:true}).count(),0);
 await page.locator('nav a[href="#community"]').click();
 await page.locator('[name=title]').fill('CI Devlog');
 await page.locator('[name=body]').fill('Kiểm thử đăng bài từ trình duyệt.');
 await page.getByRole('button',{name:'Đăng bài',exact:true}).click();
 await page.getByText('CI Devlog',{exact:true}).waitFor();await page.getByRole('searchbox',{name:'Tìm bài viết'}).fill('zzzz');await page.getByText('Chưa có bài viết phù hợp',{exact:true}).waitFor();await page.getByRole('searchbox',{name:'Tìm bài viết'}).fill('CI Devlog');await page.getByText('CI Devlog',{exact:true}).waitFor();
 await page.locator('#theme').click();
 const mode=await page.locator('html').getAttribute('data-theme');
 await page.reload();
 await page.getByRole('heading',{name:'Cộng đồng',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-theme'),mode);
 await page.setViewportSize({width:390,height:844});
 // All member navigation routes, mobile overflow and permission denial.
 for(const [route,title] of [['assets','Kho tài nguyên'],['notifications','Thông báo'],['teams','Đội nhóm'],['saved','Danh sách đã lưu'],['library','Thư viện của tôi'],['creator','Creator Studio'],['portfolio','Portfolio'],['premium','Premium'],['payments','Thanh toán & đơn hàng'],['jams','Game Jam']]){await page.locator('nav a[href="#'+route+'"]').click();await page.getByRole('heading',{name:title,exact:true}).first().waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+route);}
 await page.evaluate(()=>location.hash='admin-ledger');await page.getByRole('heading',{name:'Không có quyền quản trị'}).waitFor();
 await page.locator('nav a[href="#games"]').click();
 await page.getByRole('heading',{name:'Kho game',exact:true}).waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await page.screenshot({path:join(shots,'02-store-mobile.png'),fullPage:true});
 assert.equal(await page.locator('nav a[href="#admin"]').count(),0);
 await page.locator('#account').getByRole('button',{name:'Đăng xuất',exact:true}).click();
 await page.locator('#account').getByRole('button',{name:'Đăng nhập',exact:true}).waitFor();
 // Admin: bản nháp không ghi DB; màu không hợp lệ bị chặn, công bố và rollback tạo revision.
 await page.setViewportSize({width:1440,height:900});
 await page.locator('#account').getByRole('button',{name:'Đăng nhập',exact:true}).click();
 await dialog.locator('[name=email]').fill('ci-admin@example.test');
 await dialog.locator('[name=password]').fill('ci-admin-password-123');
 await dialog.getByRole('button',{name:'Đăng nhập',exact:true}).click();
 // Exercise the actual game panels in Admin Test without consuming the real point ledger.
 await page.locator('nav a[href="#arcade"]').click();await page.getByText('ADMIN · TEST không giới hạn',{exact:true}).waitFor();const adminStartPoints=await page.locator('#account').innerText();
 async function openGame(name){await page.getByRole('button',{name,exact:true}).click();await page.getByRole('button',{name:'Bắt đầu miễn phí',exact:true}).click();}
 async function quitGame(){page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Kết thúc lượt (không nhận thưởng)',exact:true}).click();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();}
 if(shots)await page.screenshot({path:join(shots,'04-arcade-library.png'),fullPage:false});
 await openGame('Packet Builder');await page.locator('.pc-rack').waitFor();
 for(const parts of [['Core A3','Pixel 40','8 GB','Board A'],['Core A7','Render 80','16 GB','Board A'],['Core A7','Studio X','32 GB','Board A']]){
  for(const name of parts){await page.getByRole('button',{name,exact:true}).click();await page.locator('.pc-part[aria-pressed=true][aria-label="'+name+'"]').waitFor();}
  if(shots&&parts[0]==='Core A3')await page.screenshot({path:join(shots,'05-pc-builder.png'),fullPage:false});
  await page.getByRole('button',{name:'Giao máy cho khách',exact:true}).click();
 }
 await page.locator('.arcade-outcome').getByText('Thưởng mô phỏng: 12',{exact:true}).waitFor();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();
 await page.setViewportSize({width:390,height:844});await openGame('Snake Run');await page.locator('.snake-canvas').waitFor();assert.ok(await page.locator('.arcade-panel').evaluate(el=>el.scrollWidth<=el.clientWidth+1));if(shots)await page.screenshot({path:join(shots,'06-snake-mobile.png'),fullPage:false});await page.getByRole('button',{name:'Chơi Snake Run',exact:true}).click();await page.locator('.arcade-outcome').waitFor();await page.getByRole('button',{name:'Đóng bàn chơi'}).click();
 await page.setViewportSize({width:1440,height:900});await openGame('Compile Reels');await page.locator('.compile-stage').waitFor();await page.getByRole('button',{name:'Bắt đầu thử thách',exact:true}).click();await page.locator('.compile-lane.on-beat').first().click({timeout:7000});await page.locator('.arcade-hud').getByText('1/18',{exact:true}).waitFor({timeout:5000});await quitGame();
 await openGame('Bug Hunter');await page.locator('.bug-stage').waitFor();await page.getByRole('button',{name:'Bắt đầu thử thách',exact:true}).click();await page.locator('.bug-cell.cue').first().click({timeout:7000});await page.locator('.arcade-hud').getByText('1/24',{exact:true}).waitFor({timeout:5000});await quitGame();
 assert.equal(await page.locator('#account').innerText(),adminStartPoints);
 await page.locator('nav a[href="#admin"]').click();
 await page.locator('.admin-tabs a[href="#admin-appearance"]').click();
 const studio=page.locator('#appearance-studio');
 await studio.waitFor();if(shots)await page.screenshot({path:join(shots,'03-admin-desktop.png'),fullPage:false});
 const initial=await page.evaluate(async()=>await (await fetch('/api/public-theme')).json());
 await studio.getByRole('button',{name:'Xanh đại dương',exact:true}).click();
 assert.equal((await page.evaluate(async()=>await (await fetch('/api/public-theme')).json())).id,initial.id);
 await studio.getByRole('button',{name:'Mobile',exact:true}).click();
 assert.equal(await studio.locator('.theme-preview').getAttribute('data-device'),'mobile');
 const hex=studio.locator('[data-theme-field="light-primary"]');
 await hex.fill('#ffffff');
 assert.equal(await studio.getByRole('button',{name:'Công bố',exact:true}).isDisabled(),true);
 await hex.fill('#1d4ed8');
 assert.equal(await studio.getByRole('button',{name:'Công bố',exact:true}).isEnabled(),true);
 await studio.getByRole('button',{name:'Công bố',exact:true}).click();
 await page.waitForFunction(async()=>{const r=await (await fetch('/api/public-theme')).json();return r.value.light.primary==='#1d4ed8'});
 await studio.getByRole('button',{name:'Xanh rừng',exact:true}).click();
 await studio.getByRole('button',{name:'Công bố',exact:true}).click();
 await page.waitForFunction(async()=>{const r=await (await fetch('/api/public-theme')).json();return r.value.light.primary==='#166534'});
 await studio.getByRole('button',{name:'Khôi phục',exact:true}).last().click();
 await page.waitForFunction(async()=>{const r=await (await fetch('/api/public-theme')).json();return r.value.light.primary==='#1d4ed8'});
 assert.deepEqual(errors,[]);
 console.log('PASS: đăng ký, điểm danh/nhiệm vụ, diễn đàn, giao diện sáng/tối, mobile, đăng xuất, công bố màu và rollback Admin.');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>app.server.close(resolve));
 app.close();
 rmSync(directory,{recursive:true,force:true});
}
