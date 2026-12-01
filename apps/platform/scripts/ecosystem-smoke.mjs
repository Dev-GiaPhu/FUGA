import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {chromium} from 'playwright';
import {integrationPaths,prepareIntegration,origin} from './link-ecosystem.mjs';
import {themeCss} from '../ecosystem-theme.mjs';
import {themePresets} from '../public/theme.mjs';
const root=new URL('../../../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
const files=prepareIntegration(Object.fromEntries(integrationPaths.map(p=>[p,read(p)])),read('apps/platform/public/ecosystem-account.js'));
const sources={'https://fgassets.id.vn':'hub','https://freegames.fgassets.id.vn':'freegames','https://ideaforge.fgassets.id.vn':'ideaforge'};
const html={hub:'apps/idea-forge/public/ecosystem/index.html',freegames:'src/website/template.js',ideaforge:'apps/idea-forge/public/index.html'};
const types={js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',webp:'image/webp',svg:'image/svg+xml',json:'application/json',html:'text/html'};
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 let signedIn=true,unavailable=false,requests=[];
 // Toàn bộ request bị chặn/chuyển tiếp trong Playwright, không gọi tên miền production.
 await context.route('**/*',async route=>{
  const u=new URL(route.request().url()),site=sources[u.origin];
  if(u.origin===origin){
   if(u.pathname==='/ecosystem-theme.css')return unavailable?route.fulfill({status:503,body:''}):route.fulfill({contentType:'text/css',body:themeCss(themePresets[1].value)});
   if(u.pathname==='/api/ecosystem-account'){
    const requested=route.request().headers().origin;requests.push({origin:requested,path:u.pathname});
    if(!sources[requested]||unavailable)return route.fulfill({status:503,body:''});
    return route.fulfill({json:{signedIn,name:signedIn?'CI Student':null,accountUrl:origin+'/#portfolio'},headers:{'Access-Control-Allow-Origin':requested,'Access-Control-Allow-Credentials':'true','Vary':'Origin'}});
   }
  }
  if(!site)return route.abort();
  if(u.pathname==='/'){
   let body=files[html[site]];
   if(site==='freegames')body=body.slice(body.indexOf('<!DOCTYPE'),body.lastIndexOf('`')).replaceAll('__FG_VERSION__','CI').replaceAll('__FG_PAGE_ID__','0');
   // Áp dụng CSP Free Games tương ứng với source vừa được biến đổi.
   const headers=site==='freegames'?{'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com "+origin+"; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self' "+origin+"; img-src 'self' https: data:; base-uri 'none'"}:{};
   return route.fulfill({contentType:'text/html',body,headers});
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({status:503,json:{error:'Fixture: dịch vụ cũ không được gọi'}});
  const p=(site==='freegames'?'public':'apps/idea-forge/public')+u.pathname;
  const url=new URL(p,root);
  if(!/^[a-zA-Z0-9._/\-]+$/.test(p)||p.includes('..'))return route.abort();
  const ext=p.split('.').at(-1);
  if(files[p]!==undefined)return route.fulfill({contentType:types[ext]||'text/plain',body:files[p]});
  if(existsSync(url)&&statSync(url).isFile())return route.fulfill({contentType:types[ext]||'application/octet-stream',body:readFileSync(url)});
  return route.fulfill({status:404,body:''});
 });
 const page=await context.newPage();
 for(const [host,site] of Object.entries(sources)){
  await page.goto(host+'/',{waitUntil:'domcontentloaded'});
  await page.locator('#fg-account-widget').getByText('FG · CI Student',{exact:true}).waitFor();
  assert.equal(await page.locator('#fg-account-widget').getAttribute('href'),origin+'/?from='+site+'#portfolio');
  const token=site==='hub'?'--accent':'--orange';
  await page.waitForFunction(t=>getComputedStyle(document.documentElement).getPropertyValue(t).trim()==='#1d4ed8',token);
  await page.evaluate(()=>window.FGEcosystemTheme.save('dark'));
  await page.waitForFunction(t=>getComputedStyle(document.documentElement).getPropertyValue(t).trim()==='#93c5fd',token);
  await page.evaluate(()=>window.FGEcosystemTheme.save('light'));
  if(site==='hub'){
   await page.locator('#siteCount').getByText('03 WEBSITES',{exact:true}).waitFor();
   assert.equal(await page.locator('#siteGrid a[href="'+origin+'/"]').count(),1);
   assert.equal(await page.locator('#siteGrid a[href="https://ideaforge.fgassets.id.vn/"]').count(),1);
  }
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.locator('#fg-account-widget').isVisible(),true);
  await page.setViewportSize({width:1440,height:900});
 }
 assert.deepEqual(new Set(requests.map(x=>x.origin)),new Set(Object.keys(sources)));
 signedIn=false;
 await page.goto('https://fgassets.id.vn/',{waitUntil:'domcontentloaded'});
 await page.locator('#fg-account-widget').getByText('Đăng nhập FG',{exact:true}).waitFor();
 unavailable=true;
 await page.reload({waitUntil:'domcontentloaded'});
 await page.locator('#fg-account-widget').getByText('Tài khoản FG',{exact:true}).waitFor();
 assert.equal(await page.locator('#siteGrid a').count(),3);
 console.log('PASS: HTML thật của 3 site, registry, CSS sáng/tối, widget tài khoản, mobile và fallback khi dịch vụ lỗi.');
}finally{await browser.close()}
