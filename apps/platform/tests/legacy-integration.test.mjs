import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {integrationPaths,widgetPaths,prepareIntegration,origin} from '../scripts/link-ecosystem.mjs';
const root=new URL('../../../',import.meta.url);
const files=Object.fromEntries(integrationPaths.map(p=>[p,readFileSync(new URL(p,root),'utf8')]));
const widget=readFileSync(new URL('../public/ecosystem-account.js',import.meta.url),'utf8');
test('Tích hợp trên file thật của cả 3 website, giữ API và nội dung cũ, idempotent',()=>{
 const out=prepareIntegration(files,widget);
 assert.deepEqual(prepareIntegration(out,widget),out);
 for(const path of integrationPaths.slice(0,3)){
  assert.equal(out[path].split(origin+'/ecosystem-theme.css').length,2);
  assert.equal(out[path].split('/js/fg-platform-account.js').length,2);
  assert.ok(out[path].includes('data-site='));
 }
 for(const path of widgetPaths)assert.equal(out[path],widget);
 assert.ok(out['src/index.js'].includes("script-src 'self';"));
 assert.ok(out['src/index.js'].includes("connect-src 'self' "+origin+";"));
 assert.ok(out['apps/idea-forge/public/ecosystem/sites.js'].includes('https://ideaforge.fgassets.id.vn/'));
 assert.ok(out['apps/idea-forge/public/ecosystem/index.html'].includes('03 WEBSITES'));
 assert.ok(out['apps/idea-forge/public/ecosystem/hub.js'].includes('sites.js?v=2.4.3&platform=1'));
 assert.ok(out['apps/idea-forge/src/ecosystem.js'].includes('if(path.startsWith("/api/")||path==="/api")return null'));
 assert.throws(()=>prepareIntegration({...files,[widgetPaths[0]]:'different'},widget),/khác phiên bản/);
});
