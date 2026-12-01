// Logic thuần dùng chung client/server. Replay không chứa score do client tự khai.
export const SIDE=12,TICK=180,LIMIT=240;
const directions={up:-SIDE,down:SIDE,left:-1,right:1};
const opposite={up:'down',down:'up',left:'right',right:'left'};
function random(s){let x=s.rng>>>0;x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0;return s.rng;}
function food(s){const free=Array.from({length:SIDE*SIDE},(_,i)=>i).filter(i=>!s.body.includes(i));return free.length?free[random(s)%free.length]:null;}
export function snake(seed){if(!/^[a-f0-9]{8}$/i.test(seed))throw Error('Seed không hợp lệ.');const s={rng:parseInt(seed,16)||1,body:[78,77,76],direction:'right',food:null,eaten:0,ticks:0,done:false};s.food=food(s);return s;}
export function turnAllowed(s,d){return Object.hasOwn(directions,d)&&d!==s.direction&&d!==opposite[s.direction];}
export function tickSnake(s,d){
 if(s.done)throw Error('Ván đã kết thúc.');if(d!==undefined){if(!turnAllowed(s,d))throw Error('Hướng không hợp lệ.');s.direction=d;}
 const head=s.body[0],next=head+directions[s.direction];s.ticks++;
 const hitWall=next<0||next>=SIDE*SIDE||s.direction==='left'&&head%SIDE===0||s.direction==='right'&&head%SIDE===SIDE-1;
 const eat=next===s.food,body=eat?s.body:s.body.slice(0,-1);
 if(hitWall||body.includes(next)){s.done=true;return s;}
 s.body=[next,...body];if(eat){s.eaten++;s.food=food(s);}
 if(s.food===null||s.ticks>=LIMIT)s.done=true;
 return s;
}
export function replaySnake(seed,ticks,turns){
 if(!Number.isInteger(ticks)||ticks<1||ticks>LIMIT||!Array.isArray(turns)||turns.length>ticks)throw Error('Replay không hợp lệ.');
 const changes=new Map();let previous=0;for(const t of turns){if(!t||!Number.isInteger(t.tick)||t.tick<=previous||t.tick>ticks||!Object.hasOwn(directions,t.direction))throw Error('Replay không hợp lệ.');previous=t.tick;changes.set(t.tick,t.direction);}
 const s=snake(seed);for(let i=1;i<=ticks;i++)tickSnake(s,changes.get(i));
 if(!s.done)throw Error('Chưa kết thúc ván.');return s;
}
