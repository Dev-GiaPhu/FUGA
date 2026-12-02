import assert from 'node:assert/strict';
import {readFileSync,appendFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
export async function verifyPreview({origin='https://platform-preview.fgassets.id.vn',version,request=fetch,attempts=1,sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 if(origin!=='https://platform-preview.fgassets.id.vn')throw Error('Chỉ nghiệm thu miền preview.');
 async function get(path,status=200){const r=await request(origin+path,{headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(25000)});assert.equal(r.status,status,path+' HTTP status');return r.json();}
 let health;for(let i=0;i<attempts;i++){try{health=await get('/api/health');if(health.ok&&health.version===version)break}catch(e){if(i===attempts-1)throw e}if(i<attempts-1)await sleep(10000)}assert.equal(health?.ok,true,'Health');assert.equal(health.version,version,'Version chưa cập nhật');
 const boot=await get('/api/bootstrap?view=compact');assert.equal(boot.version,version);assert.equal(boot.freeMode,true);assert.equal(boot.commerceEnabled,false);assert.equal(boot.me,null);
 const assets=await get('/api/catalog?kind=asset');assert.ok(Number.isInteger(assets.total)&&assets.total>0,'Asset Store vẫn trống');assert.ok(Array.isArray(assets.items)&&assets.items.length>0,'Trang Asset đầu tiên vẫn trống');
 for(const x of assets.items){assert.equal(x.kind,'asset');assert.ok(x.title);if(x.sourceOnly){assert.ok(x.source?.startsWith('https://'));assert.ok(!x.url,'Không công khai link tải riêng');}}
 const games=await get('/api/catalog?kind=game');assert.ok(Array.isArray(games.items));
 const forum=await get('/api/forum');assert.ok(Array.isArray(forum.items));
 const jam=await get('/api/jam-contests');assert.ok(jam&&typeof jam==='object');
 await get('/api/admin/ledger',401);
 await get('/api/skill-arcade',401);
 return {version,assets:assets.total,games:games.total};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const version=JSON.parse(readFileSync(new URL('../package.json',import.meta.url),'utf8')).version;
 try{const r=await verifyPreview({version,attempts:36});const message='Nghiệm thu công khai: '+r.version+' · '+r.assets+' Asset · '+r.games+' game · cộng đồng, Game Jam, quyền truy cập API đạt.';console.log(message);if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,'\n'+message+'\n');}
 catch(e){console.error('Nghiệm thu công khai chưa đạt:',e.message);process.exitCode=1;}
}
