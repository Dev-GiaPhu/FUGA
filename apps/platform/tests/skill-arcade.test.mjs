import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {skillArcade,moveBoard,solved} from '../skill-arcade.mjs';
import {makeCore} from '../core.mjs';
import {webHandle} from '../worker-adapters.mjs';
import {parseSheetAssets} from '../sheets.mjs';
test('Arcade charges once, validates moves, rewards exactly once, limits 3/day, isolates ownership',()=>{
 const db=new DatabaseSync(':memory:');db.exec('CREATE TABLE users(id INTEGER PRIMARY KEY);INSERT INTO users VALUES(1),(2);CREATE TABLE ledger(user_id INTEGER,amount INTEGER,reason TEXT,ref TEXT,UNIQUE(user_id,reason,ref));INSERT INTO ledger VALUES(1,30,"initial","start")'.replaceAll('"',"'"));
 const get=(q,...a)=>db.prepare(q).get(...a),all=(q,...a)=>db.prepare(q).all(...a),run=(q,...a)=>db.prepare(q).run(...a),tx=fn=>{db.exec('BEGIN');try{const v=fn();db.exec('COMMIT');return v}catch(e){db.exec('ROLLBACK');throw e}},fail=(status,msg)=>{throw Object.assign(Error(msg),{status})};
 const balance=id=>get('SELECT COALESCE(SUM(amount),0) n FROM ledger WHERE user_id=?',id).n,grant=(...a)=>run('INSERT INTO ledger VALUES(?,?,?,?)',...a);
 const api=skillArcade({db,get,all,run,tx,fail,day:()=> '2026-12-02',balance,grant,clock:()=>1000});const key=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
 try{let v=api.start(1,{id:key(1),game:'slide'});assert.equal(v.points,25);assert.equal(api.start(1,{id:key(1),game:'slide'}).points,25);assert.throws(()=>api.start(2,{id:key(2),game:'lights'}),/Không đủ/);assert.throws(()=>api.move(2,{id:key(1),moves:0,index:0}),/Không tìm/);
 const q=[[v.round.board,[]]],seen=new Set();let path;for(let n=0;n<q.length;n++){const [b,steps]=q[n],k=b.join(',');if(seen.has(k))continue;seen.add(k);if(solved('slide',b)){path=steps;break}for(let i=0;i<9;i++){const next=moveBoard('slide',b,i);if(next&&!seen.has(next.join(',')))q.push([next,[...steps,i]])}}assert.ok(path?.length);assert.throws(()=>api.move(1,{id:key(1),moves:999,index:path[0]}),/thay đổi/);
 for(const index of path)v=api.move(1,{id:key(1),moves:v.round.moves,index});assert.equal(v.round.state,'won');assert.equal(v.round.reward,12);assert.equal(v.points,37);assert.equal(api.move(1,{id:key(1),moves:0,index:0}).points,37);assert.equal(api.finish(1,{id:key(1)}).points,37);
 for(let i=3;i<5;i++){api.start(1,{id:key(i),game:'lights'});api.finish(1,{id:key(i)})}assert.throws(()=>api.start(1,{id:key(5),game:'slide'}),/hết 3 lượt/);assert.equal(balance(1),27);
 }finally{db.close()}
});
test('Official Sheet items auto-publish only source catalog, keep rejection, include itch.io',async()=>{
 const rows=parseSheetAssets({sheets:[{data:[{rowData:[{values:[{formattedValue:'Loại Asset'},{formattedValue:'NGUỒN CHÍNH THỨC'}]},{values:[{formattedValue:'2D'},{formattedValue:'Icons',hyperlink:'https://creator.itch.io/icons'}]},{values:[{formattedValue:'3D'},{formattedValue:'Model',hyperlink:'https://assetstore.unity.com/packages/model-1234'}]},{values:[{formattedValue:'3D'},{formattedValue:'Bad',hyperlink:'https://example.com/download'}]}]}]}]});assert.equal(rows.length,2);
 const db=new DatabaseSync(':memory:'),origin='https://platform-preview.fgassets.id.vn';const core=makeCore({db,origin,autoPublishSheet:true,sheetFetch:async()=>rows,provider:null,google:null,mailer:null,mediaProvider:null,settlementProvider:null});const id=core.createUser('admin@example.test','Admin','admin-password-test','admin');
 try{assert.equal((await core.syncAssets(id)).added,2);let cat=await (await webHandle(core,new Request(origin+'/api/catalog?kind=asset'))).json();assert.equal(cat.total,2);assert.ok(cat.items.every(x=>x.sourceOnly&&x.price===0));db.prepare("UPDATE products SET status='pending' WHERE title='Icons'").run();db.prepare("UPDATE products SET status='rejected' WHERE title='Model'").run();await core.syncAssets(id);cat=await (await webHandle(core,new Request(origin+'/api/catalog?kind=asset'))).json();assert.equal(cat.total,1);assert.equal(cat.items[0].title,'Icons');}finally{core.close()}
});
