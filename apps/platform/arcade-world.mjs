import {randomInt} from 'node:crypto';
const crops={carrot:{label:'Cà rốt',seconds:30},turnip:{label:'Củ cải',seconds:60},tomato:{label:'Cà chua',seconds:120}};
const resources=['fish','perch','carp','stone','copper','crystal','carrot','turnip','tomato','seed_carrot','seed_turnip','seed_tomato'];
const labels={fish:'Cá nhỏ',perch:'Cá rô',carp:'Cá chép',stone:'Đá',copper:'Đồng',crystal:'Tinh thể',carrot:'Cà rốt',turnip:'Củ cải',tomato:'Cà chua',seed_carrot:'Hạt cà rốt',seed_turnip:'Hạt củ cải',seed_tomato:'Hạt cà chua'};
const fresh=()=>({revision:0,xp:0,inventory:Object.fromEntries(resources.map(x=>[x,x==='seed_carrot'?6:x==='seed_turnip'?3:x==='seed_tomato'?2:0])),gear:{rod:1,pick:1,can:1},stats:{fish:0,ore:0,harvest:0},fish:null,mine:null,plots:Array(6).fill(null),last:''});
function upgradeCost(s,gear){const level=s.gear[gear];return gear==='rod'?{fish:level*3,copper:level*2}:gear==='pick'?{stone:level*4,copper:level*2}:gear==='can'?{carrot:level*3,stone:level*2}:null}
const level=s=>1+Math.floor(Math.sqrt(s.xp/20));
const cap=(s,key,n)=>{s.inventory[key]=Math.min(99999,s.inventory[key]+n)};
export function arcadeWorld({db,get,run,tx,fail,integer,clock=Date.now,rng=randomInt}){
 db.exec('CREATE TABLE IF NOT EXISTS arcade_worlds(user_id INTEGER PRIMARY KEY REFERENCES users(id),state TEXT NOT NULL,updated INTEGER NOT NULL)');
 const read=id=>{const row=get('SELECT state FROM arcade_worlds WHERE user_id=?',id);return row?JSON.parse(row.state):fresh()};
 const save=(id,s,now)=>run('INSERT INTO arcade_worlds VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,updated=excluded.updated',id,JSON.stringify(s),now);
 function expired(s,now){if(s.fish&&now>s.fish.deadline){s.fish=null;s.last='Cá đã thoát. Hãy thả câu lại.'}}
 function view(s,now){expired(s,now);const mine=s.mine?{strikes:s.mine.strikes,finished:s.mine.finished,tiles:s.mine.board.map((value,i)=>s.mine.revealed.includes(i)?{index:i,kind:value,near:neighbors(i).filter(j=>s.mine.board[j]!=='dirt').length}:{index:i,kind:'hidden'})}:null;
  return {revision:s.revision,serverTime:now,xp:s.xp,level:level(s),inventory:s.inventory,labels,gear:s.gear,upgradeCosts:Object.fromEntries(Object.keys(s.gear).map(k=>[k,s.gear[k]<5?upgradeCost(s,k):null])),stats:s.stats,fish:s.fish,mine,plots:s.plots,crops,last:s.last};
 }
 function neighbors(i){const r=Math.floor(i/4),c=i%4,out=[];for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){if(!dr&&!dc)continue;const y=r+dr,x=c+dc;if(x>=0&&x<4&&y>=0&&y<4)out.push(y*4+x)}return out}
 function shuffled(){const a=['stone','stone','stone','copper','copper','crystal',...Array(10).fill('dirt')];for(let i=a.length-1;i>0;i--){const j=rng(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
 function reel(s,now){const period=2400,width=650+(s.gear.rod-1)*110,target=300+rng(1000);s.fish={phase:'reel',round:s.fish?.round||0,misses:s.fish?.misses||0,start:now+500,period,target,width,deadline:now+500+period+160}}
 function play(id,b){return tx(()=>{const s=read(id),now=clock();expired(s,now);if(integer(b.revision,0,1e12)!==s.revision)fail(409,'Tiến trình đã thay đổi. Tải lại trước khi chơi.');const game=b.game,action=b.action;
  if(game==='fish'){
   if(action==='cast'){if(s.fish)fail(409,'Đang câu cá.');const ready=now+1600+rng(1900);s.fish={phase:'bite',ready,deadline:ready+8000};s.last='Phao đã được thả xuống hồ.'}
   else if(action==='hook'){const f=s.fish;if(f?.phase!=='bite'||now<f.ready||now>f.deadline)fail(409,'Chưa có cá cắn câu hoặc cá đã thoát.');s.fish={round:0,misses:0};reel(s,now);s.last='Giữ cần và bấm khi kim đi qua vùng xanh.'}
   else if(action==='reel'){
    const f=s.fish;if(f?.phase!=='reel'||now<f.start||now>f.deadline)fail(409,'Chưa vào nhịp kéo hoặc cá đã thoát.');
    // Tính bằng giờ máy chủ. 160 ms dung sai mạng; không tin timestamp từ trình duyệt.
    const elapsed=now-f.start,hit=elapsed>=f.target-160&&elapsed<=f.target+f.width+160;
    if(hit)f.round++;else f.misses++;
    if(f.round>=3){const roll=rng(100),kind=roll<12?'carp':roll<38?'perch':'fish';cap(s,kind,1);s.xp+=kind==='carp'?12:kind==='perch'?8:5;s.stats.fish++;s.fish=null;s.last='Đã bắt '+labels[kind]+'!'}
    else if(f.misses>=2){s.fish=null;s.last='Dây câu tuột. Thử lại nhé.'}
    else{const message=hit?'Kéo trúng nhịp '+f.round+'/3.':'Lệch nhịp: còn 1 lần sai.';reel(s,now);s.last=message}
   }else fail(400,'Thao tác câu cá không hợp lệ.');
  }else if(game==='mine'){
   if(action==='start'){if(s.mine&&!s.mine.finished)fail(409,'Hãy hoàn thành mỏ đang chơi.');s.mine={board:shuffled(),revealed:[],strikes:7+s.gear.pick,finished:false};s.last='Khai thác tối đa số lượt, dùng manh mối ô đã mở để tìm quặng.'}
   else if(action==='dig'){const m=s.mine,i=integer(b.index,0,15);if(!m||m.finished||m.revealed.includes(i))fail(409,'Ô đã mở hoặc mỏ đã kết thúc.');m.revealed.push(i);m.strikes--;const kind=m.board[i];if(kind!=='dirt'){cap(s,kind,1);s.stats.ore++;s.xp+=kind==='crystal'?10:kind==='copper'?5:2;s.last='Tìm thấy '+labels[kind]+'.'}else s.last='Đất trống. Số trên ô cho biết quặng lân cận.';
    if(m.strikes<=0||m.board.every((x,j)=>x==='dirt'||m.revealed.includes(j))){m.finished=true;s.last+=' Mỏ đã hoàn thành.'}
   }else fail(400,'Thao tác khai thác không hợp lệ.');
  }else if(game==='farm'){
   const i=integer(b.index,0,5),plot=s.plots[i];
   if(action==='plant'){if(plot)fail(409,'Ô đất đã có cây.');if(typeof b.crop!=='string'||!Object.hasOwn(crops,b.crop))fail(400,'Loại cây không hợp lệ.');const seed='seed_'+b.crop;if(s.inventory[seed]<1)fail(409,'Đã hết hạt giống.');s.inventory[seed]--;s.plots[i]={crop:b.crop,phase:'dry',ready:now+5000};s.last='Đã gieo '+crops[b.crop].label+'. Tưới khi cây nảy mầm.'}
   else if(action==='water'){if(plot?.phase!=='dry'||now<plot.ready)fail(409,'Cây chưa sẵn sàng để tưới.');plot.phase='growing';plot.ready=now+Math.max(10000,crops[plot.crop].seconds*1000*(1-(s.gear.can-1)*.1));s.last='Đã tưới cây. Cây tiếp tục lớn ngay cả khi rời trang.'}
   else if(action==='harvest'){if(plot?.phase!=='growing'||now<plot.ready)fail(409,'Cây chưa chín.');cap(s,plot.crop,1);cap(s,'seed_'+plot.crop,1);s.stats.harvest++;s.xp+=4;s.last='Thu hoạch '+crops[plot.crop].label+' và nhận lại hạt giống.';s.plots[i]=null}
   else fail(400,'Thao tác nông trại không hợp lệ.');
  }else if(game==='gear'&&action==='upgrade'){if(typeof b.gear!=='string'||!Object.hasOwn(s.gear,b.gear)||s.gear[b.gear]>=5)fail(400,'Công cụ không hợp lệ hoặc đã tối đa.');const cost=upgradeCost(s,b.gear);if(Object.entries(cost).some(([k,n])=>s.inventory[k]<n))fail(409,'Không đủ nguyên liệu.');for(const [k,n] of Object.entries(cost))s.inventory[k]-=n;s.gear[b.gear]++;s.last='Đã nâng cấp công cụ.'}
  else fail(400,'Trò chơi không hợp lệ.');
  s.revision++;save(id,s,now);return view(s,now);
 })}
 return {view:id=>view(read(id),clock()),play};
}
