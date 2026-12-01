import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {makeApp} from '../server.mjs';

// Dữ liệu kiểm thử chỉ tồn tại trong thư mục tạm; không kết nối dịch vụ production.
const directory=mkdtempSync(join(tmpdir(),'fg-browser-'));
const origin='http://127.0.0.1:8788';
const app=makeApp({path:':memory:',storageDirectory:directory,origin,secure:false,provider:null,mailer:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false});
let browser;
try{
 await new Promise((resolve,reject)=>{app.server.once('error',reject);app.server.listen(8788,'127.0.0.1',resolve)});
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(origin);
 await page.getByRole('heading',{name:'Sáng tạo. Kết nối. Phát hành.'}).waitFor();
 assert.match(await page.locator('#version').innerText(),/V0\.5\.0-dev/);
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
 assert.equal(await page.getByRole('button',{name:'Điểm danh',exact:true}).count(),0);
 await page.locator('nav a[href="#community"]').click();
 await page.locator('[name=title]').fill('CI Devlog');
 await page.locator('[name=body]').fill('Kiểm thử đăng bài từ trình duyệt.');
 await page.getByRole('button',{name:'Đăng bài',exact:true}).click();
 await page.getByText('CI Devlog',{exact:true}).waitFor();
 await page.locator('#theme').click();
 const mode=await page.locator('html').getAttribute('data-theme');
 await page.reload();
 await page.getByRole('heading',{name:'Cộng đồng',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-theme'),mode);
 await page.setViewportSize({width:390,height:844});
 await page.locator('nav a[href="#games"]').click();
 await page.getByRole('heading',{name:'Kho game',exact:true}).waitFor();
 assert.equal(await page.locator('nav a[href="#admin"]').count(),0);
 await page.locator('#account').getByRole('button',{name:'Đăng xuất',exact:true}).click();
 await page.locator('#account').getByRole('button',{name:'Đăng nhập',exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log('PASS: đăng ký, điểm danh/nhiệm vụ, diễn đàn, giao diện sáng/tối, mobile và đăng xuất.');
}finally{
 if(browser)await browser.close();
 await new Promise(resolve=>app.server.close(resolve));
 app.close();
 rmSync(directory,{recursive:true,force:true});
}
