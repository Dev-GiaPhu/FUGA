import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Bản nháp không xuất hiện trong hàng đợi hay catalog; chủ sản phẩm chỉ submit khi đủ ảnh và build cần thiết, withdraw chống duyệt cũ',async()=>{
 const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false});
 app.createUser('admin@draft.test','Admin','password-test-admin','admin');app.createUser('author@draft.test','Author','password-test-author');app.createUser('other@draft.test','Other','password-test-other');
 const call=(p,b,c)=>webHandle(app,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function login(email,password){const r=await call('login',{email,password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 try{const admin=await login('admin@draft.test','password-test-admin'),author=await login('author@draft.test','password-test-author'),other=await login('other@draft.test','password-test-other');
 const data={kind:'game',draft:true,title:'Draft',description:'Game thử',category:'Puzzle',engine:'Unity',platform:'Windows',version:'1.0',license:'Tự sở hữu',url:'',price:0,rights:true};
 const created=await call('products',data,author);assert.equal(created.status,201);const id=(await created.json()).id;
 assert.equal((await (await call('me',undefined,author)).json()).projects[0].status,'draft');assert.equal((await (await call('admin/dashboard',undefined,admin)).json()).pending.length,0);assert.equal((await call('products/'+id)).status,404);
 const edit=await call('products/edit',{...data,id,revision:0,title:'Draft updated'},author);assert.equal(edit.status,200);assert.equal((await (await call('me',undefined,author)).json()).projects[0].status,'draft');
 const submit={id,revision:1,action:'submit'};assert.equal((await call('products/workflow',submit,other)).status,404);assert.equal((await call('products/workflow',submit,author)).status,409);
 db.prepare('INSERT INTO product_images VALUES(?,?,?,?,?,?,?)').run(id,0,'a'.repeat(64),'b'.repeat(64),100,100,100);assert.equal((await call('products/workflow',submit,author)).status,409);
 db.prepare("INSERT INTO builds(product_id,version,storage_key,sha256,size,state,created) VALUES(?,?,?,?,?,?,?)").run(id,'1','c'.repeat(64),'d'.repeat(64),100,'quarantine','2026-12-01');
 assert.equal((await call('products/workflow',submit,author)).status,200);assert.equal((await call('products/workflow',{id,revision:2,action:'withdraw'},author)).status,200);
 assert.equal((await call('admin/product',{id,revision:2,status:'published'},admin)).status,409);
 assert.equal((await (await call('admin/dashboard',undefined,admin)).json()).pending.length,0);
 }finally{app.close()}
});