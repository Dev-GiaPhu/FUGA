import {createHash} from 'node:crypto';
import {blackjackInfo,deal21,play21,visible21} from './blackjack-practice.mjs';
import {devGames,makeDevChallenge,challengeMove} from './public/dev-challenges.mjs';
import {nextGames,createNext,nextMove,nextReplay} from './public/arcade-next.mjs';
import {replaySnake,TICK} from './public/snake.mjs';
export const FEE=5,DAILY=3,MAX_MOVES=80,SESSION_MS=30*60*1000;
const definitions={slide:{name:'Tile Shift',size:3,par:22,good:40},lights:{name:'Light Grid',size:5,par:10,good:18},snake:{name:'Snake Run',size:12},...devGames,blackjack:blackjackInfo,...nextGames};
const goal=[1,2,3,4,5,6,7,8,0];
const retired=new Set(['snake','reels','symbols','wheel','packets','overclock']);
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
 if(game==='blackjack')return deal21();
 const hash=createHash('sha256').update(game+':'+day).digest();
 if(Object.hasOwn(devGames,game))return makeDevChallenge(game,hash);
 if(game==='slide'){let b=[...goal],prev=-1;for(let k=0;k<22;k++){const z=b.indexOf(0),options=near(z,3).filter(i=>i!==prev);b=moveBoard(game,b,options[hash[k]%options.length]);prev=z;}if(solved(game,b))b=moveBoard(game,b,7);return b;}
 let b=Array(25).fill(0);const positions=[...new Set([...hash].map(x=>x%25))].slice(0,10);for(const i of positions)b=moveBoard(game,b,i);if(solved(game,b))b=moveBoard(game,b,12);return b;
}
export function skillArcade({db,get,all,run,tx,fail,day,balance,grant,clock=Date.now,isAdmin=()=>false}){
 db.exec('CREATE TABLE IF NOT EXISTS skill_rounds(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),game TEXT NOT NULL,day TEXT NOT NULL,board TEXT NOT NULL,moves INTEGER NOT NULL,state TEXT NOT NULL,reward INTEGER NOT NULL,started INTEGER NOT NULL,finished INTEGER); CREATE INDEX IF NOT EXISTS skill_rounds_owner_day ON skill_rounds(user_id,day); CREATE TABLE IF NOT EXISTS skill_practice_rounds(round_id TEXT PRIMARY KEY REFERENCES skill_rounds(id),mode TEXT NOT NULL); CREATE TABLE IF NOT EXISTS skill_scores(round_id TEXT PRIMARY KEY REFERENCES skill_rounds(id),score INTEGER NOT NULL,detail TEXT NOT NULL);');
 const owned=(id,sid)=>get('SELECT * FROM skill_rounds WHERE id=? AND user_id=?',sid,id);
 const latest=id=>get('SELECT * FROM skill_rounds WHERE user_id=? ORDER BY rowid DESC LIMIT 1',id);
 const mode=r=>r?get('SELECT mode FROM skill_practice_rounds WHERE round_id=?',r.id)?.mode||null:null;
 const count=id=>get('SELECT count(*) n FROM skill_rounds r WHERE user_id=? AND day=? AND NOT EXISTS(SELECT 1 FROM skill_practice_rounds p WHERE p.round_id=r.id)',id,day()).n;
 function record(r,score,detail={}){run('INSERT OR IGNORE INTO skill_scores(round_id,score,detail) VALUES(?,?,?)',r.id,Math.max(0,Math.floor(score)),JSON.stringify(detail));}
 function close(id,r,state,reward){if(r.state!=='active')return r;run('UPDATE skill_rounds SET state=?,reward=?,finished=? WHERE id=? AND state=?',state,reward,clock(),r.id,'active');if(reward&&!mode(r))grant(id,reward,'arcade_reward',r.id);return owned(id,r.id);}
 function expire(id,r){return r?.state==='active'&&mode(r)!=='admin'&&clock()-r.started>=SESSION_MS?close(id,r,'expired',0):r;}
 function result(id,r){const adminTest=isAdmin(id),practice=mode(r),games=Object.fromEntries(Object.entries(definitions).filter(([k])=>!retired.has(k)||r?.game===k&&r.state==='active'));const stats=all("SELECT r.game,COUNT(*) played,MAX(s.score) best,SUM(CASE WHEN r.state='won' THEN 1 ELSE 0 END) wins FROM skill_rounds r JOIN skill_scores s ON s.round_id=r.id LEFT JOIN skill_practice_rounds p ON p.round_id=r.id WHERE r.user_id=? AND (p.mode IS NULL OR p.mode=?) GROUP BY r.game",id,adminTest?'admin':'practice');const score=r?get('SELECT score,detail FROM skill_scores WHERE round_id=?',r.id):null;return {stats:Object.fromEntries(stats.map(x=>[x.game,x])),points:balance(id),adminTest,fee:adminTest?0:FEE,dailyLimit:adminTest?null:DAILY,used:count(id),maxMoves:MAX_MOVES,games,round:r?{id:r.id,game:r.game,board:r.game==='blackjack'?visible21(JSON.parse(r.board),r.state!=='active'):JSON.parse(r.board),moves:r.moves,state:r.state,reward:r.reward,score:score?.score??null,detail:score?JSON.parse(score.detail):null,practice:!!practice,mode:practice,expires:practice==='admin'?null:r.started+SESSION_MS,...(r.game==='snake'?{seed:snakeSeed(r.id)}:{})}:null};}
 function validId(s){return typeof s==='string'&&/^[a-f0-9-]{36}$/.test(s);}
 function view(id){return tx(()=>result(id,expire(id,latest(id))));}
 function start(id,b){return tx(()=>{
  if(!Object.hasOwn(definitions,b.game)||!validId(b.id))fail(400,'Game hoặc mã lượt không hợp lệ.');
  const prior=owned(id,b.id);if(prior)return result(id,expire(id,prior));
  const active=expire(id,latest(id));if(active?.state==='active')fail(409,'Hãy hoàn thành lượt đang chơi.');
  const practice=isAdmin(id)?'admin':b.game==='blackjack'?'practice':null;
  if(!practice&&count(id)>=DAILY)fail(409,'Đã hết 3 lượt trong ngày.');
  if(!practice&&balance(id)<FEE)fail(409,'Không đủ FG điểm để mở lượt.');
  const today=day(),board=Object.hasOwn(nextGames,b.game)?createNext(b.game,snakeSeed(b.id)):puzzle(b.game,today);run('INSERT INTO skill_rounds VALUES(?,?,?,?,?,0,?,0,?,NULL)',b.id,id,b.game,today,JSON.stringify(board),'active',clock());if(practice)run('INSERT INTO skill_practice_rounds VALUES(?,?)',b.id,practice);else grant(id,-FEE,'arcade_entry',b.id);let r=owned(id,b.id);if(b.game==='blackjack'&&board.outcome){record(r,['win','blackjack'].includes(board.outcome)?1:0,{outcome:board.outcome});r=close(id,r,['win','blackjack','push'].includes(board.outcome)?'won':'lost',0);}return result(id,r);
 });}
 function move(id,b){return tx(()=>{
  if(!validId(b.id))fail(400,'Mã lượt không hợp lệ.');let r=owned(id,b.id);if(!r)fail(404,'Không tìm thấy lượt chơi.');r=expire(id,r);
  if(r.state!=='active')return result(id,r);
  if(r.game==='snake'||nextGames[r.game]?.realtime)fail(400,'Game thời gian thực dùng replay.');
  if(b.moves!==r.moves)fail(409,'Lượt đã thay đổi, tải lại.');
  if(r.game==='blackjack'){const board=play21(JSON.parse(r.board),b.index);if(!board)fail(400,'Nước đi không hợp lệ.');run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(board),r.moves+1,r.id);r=owned(id,r.id);if(board.outcome){record(r,['win','blackjack'].includes(board.outcome)?1:0,{outcome:board.outcome});r=close(id,r,['win','blackjack','push'].includes(board.outcome)?'won':'lost',0);}return result(id,r);}
  if(Object.hasOwn(nextGames,r.game)){const step=nextMove(r.game,JSON.parse(r.board),b.index);if(!step)fail(400,'Thao tác không hợp lệ.');run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(step.board),r.moves+1,r.id);r=owned(id,r.id);if(step.done){record(r,step.score,{wave:step.board.wave??null,correct:step.board.correct??null,hp:step.board.hp??null});r=close(id,r,step.reward?'won':'lost',step.reward);}return result(id,r);}
  if(Object.hasOwn(devGames,r.game)){const moves=r.moves+1,step=challengeMove(r.game,JSON.parse(r.board),b.index,moves);if(!step)fail(400,'Nước đi không hợp lệ.');run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(step.board),moves,r.id);r=owned(id,r.id);if(step.done)r=close(id,r,step.reward?'won':'lost',step.reward);return result(id,r);}
  const next=moveBoard(r.game,JSON.parse(r.board),b.index);if(!next)fail(400,'Nước đi không hợp lệ.');
  const moves=r.moves+1;run('UPDATE skill_rounds SET board=?,moves=? WHERE id=?',JSON.stringify(next),moves,r.id);r=owned(id,r.id);
  if(solved(r.game,next)){const d=definitions[r.game],reward=moves<=d.par?12:moves<=d.good?8:5;r=close(id,r,'won',reward);}
  else if(moves>=MAX_MOVES)r=close(id,r,'lost',0);
  return result(id,r);
 });}
 function finish(id,b){return tx(()=>{if(!validId(b.id))fail(400,'Mã lượt không hợp lệ.');const r=owned(id,b.id);if(!r)fail(404,'Không tìm thấy lượt chơi.');const current=expire(id,r);if(current.state!=='active')return result(id,current);
  if(nextGames[current.game]?.realtime&&Object.hasOwn(b,'replay')){let s;try{s=nextReplay(current.game,JSON.parse(current.board).seed,b)}catch{fail(400,'Replay không hợp lệ.');}if(clock()-current.started<s.elapsed-120)fail(409,'Ván kết thúc quá sớm.');record(current,s.score,s.detail);return result(id,close(id,current,s.reward?'won':'lost',s.reward));}
  if(current.game==='snake'&&Object.hasOwn(b,'replay')){let s;try{s=replaySnake(snakeSeed(current.id),b.ticks,b.replay)}catch{fail(400,'Replay Snake không hợp lệ.');}if(clock()-current.started<s.ticks*TICK-100)fail(409,'Ván kết thúc quá sớm.');const reward=s.eaten>=8?12:s.eaten>=5?8:s.eaten>=2?5:0;run('UPDATE skill_rounds SET moves=? WHERE id=?',s.eaten,current.id);return result(id,close(id,current,reward?'won':'lost',reward));}
  return result(id,close(id,current,'abandoned',0));});}
 return {view,start,move,finish};
}
