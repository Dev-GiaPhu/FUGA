import {createHash} from 'node:crypto';
import {devGames,makeDevChallenge,challengeMove} from './public/dev-challenges.mjs';
import {replaySnake,TICK} from './public/snake.mjs';
export const FEE=5,DAILY=3,MAX_MOVES=80,SESSION_MS=30*60*1000;
const definitions={slide:{name:'Tile Shift',size:3,par:22,good:40},lights:{name:'Light Grid',size:5,par:10,good:18},snake:{name:'Snake Run',size:12},...devGames};
const goal=[1,2,3,4,5,6,7,8,0];
const snakeSeed=id=>createHash('sha256').update('fg-snake:'+id).digest('hex').slice(0,8);
const near=(i,n)=>{const r=Math.floor(i/n),c=i%n;return [r>0?i-n:-1,r<n-1?i+n:-1,c>0?i-1:-1,c<n-1?i+1:-1].filter(x=>x>=0)};
export function moveBoard(game,board,index){
 const n=definitions[game]?.size;if(game==='snake'||!n||!Number.isInteger(index)||index<0||index>=n*n)return null;
 const next=[...board];
 if(game==='slide'){const zero=board.indexOf(0);if(!near(zero,n).includes(index))return null;[next[zero],next[index]]=[next[index],next[zero]];}
 else for(const i of [index,...near(index,n)])next[i]^=1;
 return next;
}
export function solved(game,board){return game==='slide'?board.every((v,i)=>v===goal[i]):board.every(v=>v===0);}
export function puzzle(game,day){
 if(game==='snake')return [];
 const hash=createHash('sha256').update(game+':'+day).digest();
 if(Object.hasOwn(devGames,game))return makeDevChallenge(game,hash);
 if(game==='slide'){let b=[...goal],prev=-1;for(let k=0;k<22;k++){const z=b.indexOf(0),options=near(z,3).filter(i=>i!==prev);b=moveBoard(game,b,options[hash[k]%options.length]);prev=z;}if(solved(game,b))b=moveBoard(game,b,7);return b;}
 let b=Array(25).fill(0);const positions=[...new Set([...hash].map(x=>x%25))].slice(0,10);for(const i of positions)b=moveBoard(game,b,i);if(solved(game,b))b=moveBoard(game,b,12);return b;
}
export function skillArcade({db,get,all,run,tx,fail,day,balance,grant,clock=Date.now}){
 db.exec('CREATE TABLE IF NOT EXISTS skill_rounds(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),game TEXT NOT NULL,day TEXT NOT NULL,board TEXT NOT NULL,moves INTEGER NOT NULL,state TEXT NOT NULL,reward INTEGER NOT NULL,started INTEGER NOT NULL,finished INTEGER); CREATE INDEX IF NOT EXISTS skill_rounds_owner_day ON skill_rounds(user_id,day);');
 const owned=(id,sid)=>get('SELECT * FROM skill_rounds WHERE id=? AND user_id=?',sid,id);
 const latest=id=>get('SELECT * FROM skill_rounds WHERE user_id=? ORDER BY rowid DESC LIMIT 1',id);
 const count=id=>get('SELECT count(*) n FROM skill_rounds WHERE user_id=? AND day=?',id,day()).n;
 function close(id,r,state,reward){if(r.state!=='active')return r;run('UPDATE skill_rounds SET state=?,reward=?,finished=? WHERE id=? AND state=?',state,reward,clock(),r.id,'active');if(reward)grant(id,reward,'arcade_reward',r.id);return owned(id,r.id);}
 function expire(id,r){return r?.state==='active'&&clock()-r.started>=SESSION_MS?close(id,r,'expired',0):r;}
 function result(id,r){return {points:balance(id),fee:FEE,dailyLimit:DAILY,used:count(id),maxMoves:MAX_MOVES,games:definitions,round:r?{id:r.id,game:r.game,board:JSON.parse(r.board),moves:r.moves,state:r.state,reward:r.reward,expires:r.started+SESSION_MS,...(r.game==='snake'?{seed:snakeSeed(r.id)}:{})}:null};}
 function validId(s){return typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);}
 function view(id){return tx(()=>result(id,expire(id,latest(id))));}
 function start(id,b){return tx(()=>{
  if(!Object.hasOwn(definitions,b.game)||!validId(b.id))fail(400,'Game hoặc mã lượt không hợp lệ.');
  const prior=owned(id,b.id);if(prior)return result(id,expire(id,prior));
  const active=expire(id,latest(id));if(active?.state==='active')fail(409,'Hãy hoàn thành lượt đang chơi.');
  if(count(id)>=DAILY)fail(409,'Đã hết 3 lượt trong ngày.');
  if(balance(id)<FEE)fail(409,'Không đủ FG điểm để mở lượt.');
  const today=day();run('INSERT INTO skill_rounds VALUES(?,?,?,?,?,0,?,0,?,NULL)',b.id,id,b.game,today,JSON.stringify(puzzle(b.game,today)),'active',clock());grant(id,-FEE,'arcade_entry',b.id);return result(id,owned(id,b.id));
 });}
 function move(id,b){return tx(()=>{
  if(!validId(b.id))fail(400,'Mã lượt không hợp lệ.');let r=owned(id,b.id);if(!r)fail(404,'Không tìm thấy lượt chơi.');r=expire(id,r);
  if(r.state!=='active')return result(id,r);
  if(r.game==='snake')fail(400,'Snake dùng replay.');
  if(b.moves!==r.moves)fail(409,'Lượt đã thay đổi, tải lại.');
  if(Object.hasOwn(devGames,r.game)){const moves=r.moves+1,step=challengeMove(r.game,JSON.parse(r.board),b.index,moves);if(!step)fail(400,'Nước đi không hợp lệ.');run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(step.board),moves,r.id);r=owned(id,r.id);if(step.done)r=close(id,r,step.reward?'won':'lost',step.reward);return result(id,r);}
  const next=moveBoard(r.game,JSON.parse(r.board),b.index);if(!next)fail(400,'Nước đi không hợp lệ.');
  const moves=r.moves+1;run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(next),moves,r.id);r=owned(id,r.id);
  if(solved(r.game,next)){const d=definitions[r.game],reward=moves<=d.par?12:moves<=d.good?8:5;r=close(id,r,'won',reward);}
  else if(moves>=MAX_MOVES)r=close(id,r,'lost',0);
  return result(id,r);
 });}
 function finish(id,b){return tx(()=>{if(!validId(b.id))fail(400,'Mã lượt không hợp lệ.');const r=owned(id,b.id);if(!r)fail(404,'Không tìm thấy lượt chơi.');const current=expire(id,r);if(current.state!=='active')return result(id,current);
  if(current.game==='snake'&&Object.hasOwn(b,'replay')){let s;try{s=replaySnake(snakeSeed(current.id),b.ticks,b.replay)}catch{fail(400,'Replay Snake không hợp lệ.');}if(clock()-current.started<s.ticks*TICK-100)fail(409,'Ván kết thúc quá sớm.');const reward=s.eaten>=8?12:s.eaten>=5?8:s.eaten>=2?5:0;run('UPDATE skill_rounds SET moves=? WHERE id=?',s.eaten,current.id);return result(id,close(id,current,reward?'won':'lost',reward));}
  return result(id,close(id,current,'abandoned',0));});}
 return {view,start,move,finish};
}
