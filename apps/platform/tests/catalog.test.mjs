import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Catalog phân trang vượt 200 mục, lọc và truy cập ID trực tiếp; không lộ hồ sơ riêng hoặc link tải',async()=>{
 const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,provider:null,mailer:null,google:null,mediaProvider:null,settlementProvider:null});const id=app.createUser('catalog@example.test','Creator','test-password-123');
 const insert=db.prepare("INSERT INTO products(owner_id,kind,title,description,category,engine,platform,version,license,url,video,caption,price,status,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
 for(let i=0;i<230;i++)insert.run(id,'game','Game '+i,'Mô tả','Puzzle','Unity','Windows','1.0','Tự sở hữu','https://example.test/private.zip','','',i%2?5:0,'published','2026-12-01T00:00:00Z');const secret=Number(insert.run(id,'game','Private','Private','Puzzle','Unity','Windows','1.0','Tự sở hữu','https://example.test/private.zip','','',0,'pending','2026-12-01T00:00:00Z').lastInsertRowid);
 const call=p=>webHandle(app,new Request(origin+'/api/'+p));
 try{const first=await (await call('catalog?kind=game')).json();assert.equal(first.total,230);assert.equal(first.items.length,24);assert.equal(first.items[0].url,undefined);assert.equal(first.items[0].source,null);
 const last=await (await call('catalog?kind=game&offset=216')).json();assert.equal(last.items.length,14);assert.equal(last.items.at(-1).title,'Game 0');
 assert.equal((await (await call('catalog?kind=game&price=points')).json()).total,115);
 assert.equal((await (await call('catalog?kind=game&q=Game%20229')).json()).total,1);
 assert.equal((await call('products/'+secret)).status,404);const detail=await (await call('products/1')).json();assert.equal(detail.product.title,'Game 0');assert.equal(detail.product.url,undefined);assert.equal(detail.owned,false);assert.equal((await call('catalog?kind=game&sort=invalid')).status,400);
 }finally{app.close()}
});