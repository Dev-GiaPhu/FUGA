import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {makeCore} from '../core.mjs';import {webHandle} from '../worker-adapters.mjs';
test('Creator nhận phản hồi, sửa đúng revision, giữ ID và không sửa sản phẩm đã công bố',async()=>{
 const origin='https://platform.fgassets.id.vn',db=new DatabaseSync(':memory:'),app=makeCore({db,origin,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null,requireAdminMfa:false});
 app.createUser('admin@review.test','Admin','password-test-admin','admin');app.createUser('author@review.test','Author','password-test-author');app.createUser('other@review.test','Other','password-test-other');
 const call=(p,b,c)=>webHandle(app,new Request(origin+'/api/'+p,b===undefined?{headers:c?{Cookie:c}:{}}:{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...(c?{Cookie:c}:{})},body:JSON.stringify(b)}));
 async function login(email,password){const r=await call('login',{email,password});assert.equal(r.status,200);return r.headers.get('set-cookie').split(';')[0]}
 try{const admin=await login('admin@review.test','password-test-admin'),author=await login('author@review.test','password-test-author'),other=await login('other@review.test','password-test-other');
 const data={kind:'game',title:'Bản nháp',description:'Game thử',category:'Puzzle',engine:'Unity',platform:'Windows',version:'1.0',license:'Tự sở hữu',url:'https://example.test/game',price:0,rights:true};
 const created=await call('products',data,author);assert.equal(created.status,201);const id=(await created.json()).id;
 assert.equal((await call('admin/product',{id,status:'rejected',reason:'Bổ sung mô tả',revision:0},admin)).status,200);
 const d=(await (await call('me',undefined,author)).json()).projects[0];assert.equal(d.review_reason,'Bổ sung mô tả');
 const edit={...data,id,revision:0,title:'Đã chỉnh sửa'};
 assert.equal((await call('products/edit',edit,other)).status,404);
 assert.equal((await call('products/edit',{...edit,rights:false},author)).status,400);
 const updated=await call('products/edit',edit,author);assert.equal(updated.status,200);assert.equal((await updated.json()).revision,1);
 assert.equal((await call('products/edit',edit,author)).status,409);
 assert.equal((await call('admin/product',{id,status:'published',revision:0},admin)).status,409);
 assert.equal((await call('admin/product',{id,status:'published',revision:1},admin)).status,200);
 const p=(await (await call('bootstrap')).json()).products[0];assert.equal(p.id,id);assert.equal(p.title,edit.title);
 assert.equal((await call('products/edit',{...edit,revision:1},author)).status,409);
 }finally{app.close()}
});
