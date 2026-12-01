import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {makeCore} from '../core.mjs';
import {webHandle} from '../worker-adapters.mjs';
import seed from '../asset-seed.json' with {type:'json'};
test('Snapshot thật: khởi tạo danh mục khi Google chưa kết nối, không ghi giả lịch sử sync, live cập nhật sau',async()=>{
 assert.ok(seed.items.length>10);
 const db=new DatabaseSync(':memory:'),origin='https://platform-preview.fgassets.id.vn';let online=false;
 const core=makeCore({db,origin,autoPublishSheet:true,sheetSeed:seed,sheetFetch:async()=>{if(!online)throw Error('Google Sheets HTTP 403.');return seed.items;},provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null});
 const id=core.createUser('admin@seed.test','Admin','password-test-admin','admin');
 try{const get=()=>webHandle(core,new Request(origin+'/api/catalog?kind=asset'));let d=await (await get()).json();assert.equal(d.total,seed.items.length);assert.equal(d.items.length,24);assert.ok(d.items.every(x=>x.sourceOnly));assert.equal(db.prepare('SELECT count(*) n FROM sheet_sync_runs').get().n,0);
 await assert.rejects(core.syncAssets(id),/403/);assert.equal((await (await get()).json()).total,seed.items.length);online=true;await core.syncAssets(id);assert.equal(db.prepare('SELECT count(*) n FROM sheet_sync_runs').get().n,1);assert.equal(db.prepare('SELECT count(*) n FROM products').get().n,seed.items.length);
 }finally{core.close()}
});
