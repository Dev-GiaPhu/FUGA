// Deterministic, shared client/server engines. Only verified skill results grant FG points.
export const nextGames={
 snake2:{name:'Snake Run',description:'Lái data-snake vượt tường lửa, thu data và giữ combo. Tốc độ tăng theo cấp.',rule:'90 giây tối đa. Data thường +100, boost +200, bonus +300, combo tăng dần. Thưởng theo điểm: 300/750/1500.',art:'SNAKE',realtime:true},
 compile:{name:'Compile Reels',description:'Bắt nhịp các trục CPU / GPU / RAM khi vạch sáng chạm vùng mục tiêu. Dùng phím 1–3 hoặc chạm nút.',rule:'18 nhịp, tăng tốc qua 3 chặng. Đúng nhịp +100, chuẩn +150; sai mất combo. Thưởng 600/1400/2400 điểm thành tích.',art:'◈ ▣ ⌘',realtime:true},
 bugs:{name:'Bug Hunter',description:'Săn bug trên lưới trước khi chúng biến mất. Tránh ô dữ liệu an toàn, giữ chuỗi chính xác.',rule:'24 mục tiêu, ba tốc độ. Điểm theo độ chính xác và combo, không thưởng cho click sai. Mốc 600/1300/2300.',art:'✣',realtime:true},
 defense:{name:'Firewall Defense',description:'Xây và nâng cấp trụ ở ba tuyến. Chặn 4 đợt virus, giữ lõi mạng sống sót.',rule:'Dùng credit trong ván để đặt Pulse, Frost hoặc Laser. Xem trước đợt địch, xây trụ, chạy wave. Thưởng 5/8/12 FG điểm theo số wave và HP.',art:'⬡'},
 builder:{name:'Packet Builder',description:'Lắp CPU, GPU, RAM và bo mạch phù hợp yêu cầu khách hàng. Tối ưu ngân sách, hiệu năng và tương thích.',rule:'Ba đơn hàng có yêu cầu khác nhau. Chọn 4 linh kiện, có thể thay trước khi gửi. Đạt 1/2/3 đơn: 5/8/12 FG điểm.',art:'▣ ▤ ◈'}
};
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const prize=(n,a,b,c)=>n>=c?12:n>=b?8:n>=a?5:0;
function rng(seed){let x=parseInt(seed,16)>>>0||1;return n=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)%n}}
export const SNAKE_SIDE=16,SNAKE_MS=90000;
const dir={up:-16,down:16,left:-1,right:1},opp={up:'down',down:'up',left:'right',right:'left'};
export function snakeNext(seed){
 const random=rng(seed),s={body:[134,133,132],direction:'right',walls:[],food:null,kind:0,eaten:0,score:0,combo:0,level:1,ticks:0,elapsed:0,done:false,reason:'',boost:0,random};
 // Obstacles stay outside the initial lane and never enclose the board.
 const patterns=[[50,51,52,199,200,201],[35,51,67,188,204,220],[51,52,67,188,203,204]];
 s.walls=patterns[random(patterns.length)].slice();spawn(s);return s;
}
function spawn(s){const free=Array.from({length:256},(_,i)=>i).filter(i=>!s.walls.includes(i)&&!s.body.includes(i));s.food=free.length?free[s.random(free.length)]:null;s.kind=(s.eaten+1)%5===0?2:(s.eaten+1)%3===0?1:0;}
export function snakeDelay(s){return Math.max(85,190-(s.level-1)*16-(s.boost>0?30:0));}
export function snakeTurn(s,d){return Object.hasOwn(dir,d)&&d!==s.direction&&d!==opp[s.direction]}
export function snakeStep(s,d){
 if(s.done)throw Error('Ván đã kết thúc.');if(d!==undefined){if(!snakeTurn(s,d))throw Error('Hướng không hợp lệ.');s.direction=d;}
 s.elapsed+=snakeDelay(s);s.ticks++;if(s.boost>0)s.boost--;
 const h=s.body[0],n=h+dir[s.direction],eat=n===s.food,body=eat?s.body:s.body.slice(0,-1);
 if(n<0||n>=256||s.direction==='left'&&h%16===0||s.direction==='right'&&h%16===15||s.walls.includes(n)||body.includes(n)){s.done=true;s.reason='Va chạm';return s;}
 s.body=[n,...body];if(eat){s.eaten++;s.combo++;s.score+=(100+100*s.kind)+25*Math.min(8,s.combo-1);s.level=1+Math.floor(s.eaten/3);if(s.kind===1)s.boost=12;spawn(s);}
 if(s.elapsed>=SNAKE_MS||s.food===null){s.done=true;s.reason=s.food===null?'Hoàn thành bàn':'Hết giờ';}return s;
}
export function replaySnakeNext(seed,ticks,turns){
 if(!Number.isInteger(ticks)||ticks<1||ticks>1100||!Array.isArray(turns)||turns.length>ticks)throw Error('Replay không hợp lệ.');
 const changes=new Map();let previous=0;for(const t of turns){if(!t||!Number.isInteger(t.tick)||t.tick<=previous||t.tick>ticks||!Object.hasOwn(dir,t.direction))throw Error('Replay không hợp lệ.');changes.set(t.tick,t.direction);previous=t.tick;}
 const s=snakeNext(seed);for(let n=1;n<=ticks;n++)snakeStep(s,changes.get(n));if(!s.done)throw Error('Ván chưa kết thúc.');return {score:s.score,elapsed:s.elapsed,reward:prize(s.score,300,750,1500),detail:{eaten:s.eaten,level:s.level,reason:s.reason}};
}
export function cuePlan(game,seed){
 const random=rng(seed),cues=[];let at=1100;
 if(game==='compile'){for(let i=0;i<18;i++){const level=Math.floor(i/6),lane=random(3);at+= [1100,850,650][level];cues.push({at,lane,window:[280,230,185][level]});}}
 else if(game==='bugs'){let last=-1;for(let i=0;i<24;i++){const level=Math.floor(i/8);let lane=random(20);if(lane===last)lane=(lane+1)%20;last=lane;at+=[1050,850,650][level];cues.push({at,lane,window:[820,650,490][level],decoy:(lane+1+random(19))%20});}}
 else throw Error('Game không hợp lệ.');
 return {cues,duration:at+cues.at(-1).window+250,lanes:game==='compile'?3:20};
}
export function scoreCues(game,seed,events){
 const plan=cuePlan(game,seed);if(!Array.isArray(events)||events.length>100)throw Error('Replay không hợp lệ.');let prev=-1,score=0,combo=0,bestCombo=0,hits=0,misses=0,perfect=0,lastSuccess=-1;const used=new Set();
 for(const e of events){if(!e||!Number.isInteger(e.at)||e.at<prev||e.at<0||e.at>plan.duration||!Number.isInteger(e.lane)||e.lane<0||e.lane>=plan.lanes)throw Error('Replay không hợp lệ.');
  prev=e.at;const idx=plan.cues.findIndex((c,i)=>!used.has(i)&&i>lastSuccess&&(game==='compile'?Math.abs(e.at-c.at)<=c.window:e.at>=c.at&&e.at<=c.at+c.window));const c=plan.cues[idx];
  if(!c||c.lane!==e.lane){combo=0;misses++;score=Math.max(0,score-40);continue;}
  if(idx!==lastSuccess+1)combo=0;lastSuccess=idx;used.add(idx);hits++;combo++;bestCombo=Math.max(bestCombo,combo);const precise=game==='compile'?Math.abs(e.at-c.at)<=85:e.at-c.at<=220;if(precise)perfect++;score+=(precise?150:100)+Math.min(5,combo-1)*10;
 }
 return {score,elapsed:plan.duration,reward:prize(score,...(game==='compile'?[600,1400,2400]:[600,1300,2300])),detail:{hits,misses:misses+plan.cues.length-hits,perfect,bestCombo,total:plan.cues.length}};
}
export const TOWERS=[{name:'Pulse',cost:40,damage:3,range:4,color:'#50d9fa',description:'Bắn nhanh một mục tiêu'},{name:'Frost',cost:55,damage:2,range:5,color:'#a2b4ff',description:'Làm chậm virus'},{name:'Laser',cost:70,damage:5,range:5,color:'#ffbe67',description:'Sát thương mạnh, bắn cách nhịp'}];
export function defenseStart(seed){const random=rng(seed),waves=Array.from({length:4},(_,w)=>Array.from({length:3},(_,lane)=>({lane,count:2+w+(random(3)===0?1:0),hp:3+w*2+(random(2)),gap:3})));return {wave:0,hp:12,credits:145,towers:Array(6).fill(null),waves,score:0,last:null};}
export function runWave(board){
 const b=JSON.parse(JSON.stringify(board)),wave=b.waves[b.wave];if(!wave)return null;const enemies=[],frames=[];let kills=0,leaks=0,nextId=0;const padX=[5,11];
 for(let tick=0;tick<60;tick++){
  for(const a of wave){if(tick%a.gap===0&&tick/a.gap<a.count)enemies.push({id:nextId++,lane:a.lane,x:0,hp:a.hp,max:a.hp,slow:0});}
  const shots=[];
  for(let i=0;i<6;i++){const t=b.towers[i];if(!t||t.type===2&&tick%2)continue;const d=TOWERS[t.type],lane=Math.floor(i/2),x=padX[i%2];const target=enemies.filter(e=>e.lane===lane&&e.hp>0&&Math.abs(e.x-x)<=d.range).sort((a,z)=>z.x-a.x)[0];if(!target)continue;target.hp-=d.damage+(t.level-1)*2;if(t.type===1)target.slow=2;shots.push({pad:i,x:target.x,lane});}
  for(let i=enemies.length-1;i>=0;i--){const e=enemies[i];if(e.hp<=0){enemies.splice(i,1);kills++;continue;}if(e.slow>0){e.slow--;if(tick%2===0)e.x++;}else e.x++;if(e.x>=16){enemies.splice(i,1);leaks++;}}
  frames.push({enemies:enemies.map(e=>({...e})),shots});
  if(tick>=Math.max(...wave.map(a=>(a.count-1)*a.gap))&&!enemies.length)break;
 }
 leaks+=enemies.length;b.wave++;b.hp=Math.max(0,b.hp-leaks);b.credits+=35+kills*8;b.score+=kills*100;b.last={kills,leaks,frames};const done=b.hp===0||b.wave===4;return {board:b,done,score:b.score+b.hp*25,reward:done?(b.hp>0&&b.wave===4?(b.hp>=9?12:8):b.wave>=2?5:0):0};
}
export function defenseMove(board,index){if(!Number.isInteger(index)||board.hp<=0||board.wave>=4)return null;const b=JSON.parse(JSON.stringify(board));b.last=null;if(index===99)return runWave(b);if(index>=0&&index<18){const slot=Math.floor(index/3),type=index%3,cost=TOWERS[type].cost;if(b.towers[slot]||b.credits<cost)return null;b.credits-=cost;b.towers[slot]={type,level:1};}else if(index>=20&&index<26){const t=b.towers[index-20];if(!t||t.level>=3||b.credits<35)return null;b.credits-=35;t.level++;}else if(index>=30&&index<36){const t=b.towers[index-30];if(!t)return null;b.credits+=Math.floor(TOWERS[t.type].cost/2)+(t.level-1)*15;b.towers[index-30]=null;}else return null;return {board:b,done:false,reward:0,score:b.score};}
const parts=[
 [{name:'Core A3',socket:'A',price:80,power:70},{name:'Core A7',socket:'A',price:145,power:150},{name:'Core B5',socket:'B',price:120,power:115}],
 [{name:'Pixel 40',price:90,power:85},{name:'Render 80',price:170,power:180},{name:'Studio X',price:235,power:270}],
 [{name:'8 GB',memory:8,price:25,power:20},{name:'16 GB',memory:16,price:50,power:35},{name:'32 GB',memory:32,price:95,power:65}],
 [{name:'Board A',socket:'A',price:60,power:0},{name:'Board B',socket:'B',price:75,power:0},{name:'Board A Pro',socket:'A',price:100,power:30}]
];
export const PART_TYPES=['CPU','GPU','RAM','Mainboard'];
export function buildStart(seed){const random=rng(seed),orders=[{name:'Indie 2D',budget:300+random(20),power:170,ram:8},{name:'Unity 3D',budget:445+random(25),power:270,ram:16},{name:'Render Studio',budget:590+random(25),power:400,ram:32}];return {stage:0,correct:0,selected:[-1,-1,-1,-1],parts,orders,results:[],score:0};}
export function buildTotals(board){const chosen=board.selected.map((n,i)=>board.parts[i][n]||null),sum=key=>chosen.reduce((s,c)=>s+(c?.[key]||0),0);return {price:sum('price'),power:sum('power'),ram:sum('memory'),compatible:!chosen[0]||!chosen[3]||chosen[0].socket===chosen[3].socket,complete:chosen.every(Boolean)};}
export function buildMove(board,index){if(!Number.isInteger(index)||board.stage>=3)return null;const b=JSON.parse(JSON.stringify(board));if(index>=0&&index<12){const category=Math.floor(index/3);b.selected[category]=index%3;return {board:b,done:false,reward:0,score:b.score};}if(index!==99)return null;const t=buildTotals(b),o=b.orders[b.stage];if(!t.complete)return null;const ok=t.compatible&&t.price<=o.budget&&t.power>=o.power&&t.ram>=o.ram;b.results.push({ok,...t,order:o.name});b.correct+=Number(ok);b.score+=ok?1000+Math.max(0,o.budget-t.price):0;b.stage++;b.selected=[-1,-1,-1,-1];const done=b.stage===3;return {board:b,done,reward:done?[0,5,8,12][b.correct]:0,score:b.score};}
export function createNext(game,seed){if(game==='defense')return defenseStart(seed);if(game==='builder')return buildStart(seed);return {seed};}
export function nextMove(game,b,i){return game==='defense'?defenseMove(b,i):game==='builder'?buildMove(b,i):null;}
export function nextReplay(game,seed,b){return game==='snake2'?replaySnakeNext(seed,b.ticks,b.replay):scoreCues(game,seed,b.replay);}
