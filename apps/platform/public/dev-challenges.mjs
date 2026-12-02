// Các thử thách có dữ kiện công khai, không cược hoặc quay kết quả ngẫu nhiên.
export const icons=['CPU','GPU','RAM','BUG','CODE','BUILD'];
export const glyphs=['◈','▣','▤','✣','⌘','⬡'];
export const devGames={
 overclock:{name:'Chip Builder (cũ)',description:'Chọn tối đa 4 chip có tổng xung nhịp đúng 21. Vượt 21 là quá nhiệt.',rule:'Đúng 21 bằng tối đa 3 chip: 12 điểm; 4 chip: 8; 19–20 sau 4 chip: 5.',art:'21'},
 reels:{name:'Compile Reels',description:'Xoay ba trục biểu tượng để khớp mẫu build. Mỗi trục có nút xoay trái/phải.',rule:'Khớp mẫu với tối đa mức tối ưu +1 nước: 12 điểm; +4: 8; còn lại: 5. Tối đa 18 nước.',art:'◈ ▣ ⌘'},
 symbols:{name:'Dev Symbols',description:'Quan sát bảng 9 biểu tượng và tìm biểu tượng xuất hiện nhiều nhất qua 3 màn.',rule:'Đúng 1/2/3 màn: 5/8/12 điểm.',art:'✣ ◈ ▤'},
 wheel:{name:'Logic Wheel',description:'Điều hướng con trỏ qua ba node mục tiêu trên vòng 12 ô bằng lệnh +1, +3, −2.',rule:'Đến 1/2/3 mục tiêu trong 16 nước: 5/8/12 điểm.',art:'⟳'},
 packets:{name:'Packet Builder',description:'Chọn đúng ba thẻ CPU/GPU/RAM theo yêu cầu tổng năng lượng, qua ba màn.',rule:'Hoàn thành đúng 1/2/3 màn: 5/8/12 điểm.',art:'▣ ▤ ◈'}
};
const mod=(x,n)=>(x%n+n)%n;
const reward=n=>[0,5,8,12][Math.min(3,n)];
function shuffle(a,bytes,offset=0){a=[...a];for(let i=a.length-1;i>0;i--){const j=bytes[(offset+i)%bytes.length]%(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
function symbolRounds(bytes){return Array.from({length:3},(_,n)=>{const target=bytes[n]%6,other=Array.from({length:5},(_,i)=>mod(target+1+i,6));return shuffle([target,target,target,target,...other],bytes,n*9);});}
function packetRounds(bytes){return Array.from({length:3},(_,n)=>{const cards=Array.from({length:6},(_,i)=>({type:i%3,value:2+bytes[(n*7+i)%bytes.length]%8}));return {cards:shuffle(cards,bytes,n*5),target:cards[0].value+cards[1].value+cards[2].value};});}
export function makeDevChallenge(game,bytes){
 if(game==='overclock')return {values:shuffle([4,7,10,8,6,5,9,3],bytes),chosen:[],total:0};
 if(game==='reels'){const target=Array.from({length:3},(_,i)=>bytes[i]%6),positions=target.map((t,i)=>mod(t+1+bytes[i+3]%5,6));const optimal=positions.reduce((s,p,i)=>s+Math.min(mod(p-target[i],6),mod(target[i]-p,6)),0);return {target,positions,optimal};}
 if(game==='symbols')return {rounds:symbolRounds(bytes),stage:0,correct:0,last:null};
 if(game==='wheel'){const start=bytes[0]%12,targets=[mod(start+4+bytes[1]%3,12),mod(start+8+bytes[2]%2,12),mod(start+11,12)];return {position:start,targets,stage:0};}
 if(game==='packets')return {rounds:packetRounds(bytes),stage:0,correct:0,chosen:[],last:null};
 return null;
}
export function challengeMove(game,board,index,moves){
 if(!Number.isInteger(index))return null;
 const b=JSON.parse(JSON.stringify(board));let done=false,prize=0;
 if(game==='overclock'){
  if(index<0||index>=b.values.length||b.chosen.includes(index))return null;
  b.chosen.push(index);b.total+=b.values[index];
  if(b.total>=21||b.chosen.length>=4){done=true;prize=b.total===21?(b.chosen.length<=3?12:8):b.total>=19&&b.total<21?5:0;}
 }else if(game==='reels'){
  if(index<0||index>=6)return null;const i=Math.floor(index/2);b.positions[i]=mod(b.positions[i]+(index%2?1:-1),6);
  if(b.positions.every((p,j)=>p===b.target[j])){done=true;prize=moves<=b.optimal+1?12:moves<=b.optimal+4?8:5;}else if(moves>=18)done=true;
 }else if(game==='symbols'){
  if(index<0||index>=6||b.stage>=3)return null;const counts=icons.map((_,i)=>b.rounds[b.stage].filter(x=>x===i).length),correct=counts.indexOf(Math.max(...counts));b.last=index===correct;b.correct+=Number(b.last);b.stage++;done=b.stage===3;if(done)prize=reward(b.correct);
 }else if(game==='wheel'){
  if(index<0||index>=3)return null;b.position=mod(b.position+[1,3,-2][index],12);if(b.position===b.targets[b.stage])b.stage++;done=b.stage===3||moves>=16;if(done)prize=reward(b.stage);
 }else if(game==='packets'){
  if(b.stage>=3||index<0||index>=6||b.chosen.includes(index))return null;b.chosen.push(index);
  if(b.chosen.length===3){const r=b.rounds[b.stage],cards=b.chosen.map(i=>r.cards[i]);b.last=new Set(cards.map(c=>c.type)).size===3&&cards.reduce((s,c)=>s+c.value,0)===r.target;b.correct+=Number(b.last);b.stage++;b.chosen=[];done=b.stage===3;if(done)prize=reward(b.correct);}
 }else return null;
 return {board:b,done,reward:prize};
}
