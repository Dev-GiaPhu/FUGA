import {devGames,icons,glyphs} from './dev-challenges.mjs';
import {snake,tickSnake,turnAllowed,SIDE,TICK,LIMIT} from './snake.mjs';
export function mountSkillArcade(host,{api,node,add,card,row,grid,p,h,chip,button,notify,refreshBalance}){
 const shell=node('div',undefined,'skill-arcade');host.append(shell);let model=null,disposed=false,busy=false,selected='overclock',snakeCleanup=null;
 const names={...Object.fromEntries(Object.entries(devGames).map(([k,v])=>[k,v.name])),slide:'Tile Shift',lights:'Light Grid',snake:'Snake Run'},desc={...Object.fromEntries(Object.entries(devGames).map(([k,v])=>[k,v.description])),slide:'Trượt các ô liền kề để xếp 1–8 theo thứ tự, ô trống ở góc cuối.',lights:'Tắt toàn bộ đèn. Mỗi lần chạm sẽ đảo trạng thái ô đó và các ô kề cạnh.',snake:'Điều khiển rắn bằng phím mũi tên, WASD hoặc nút cảm ứng. Ăn thức ăn, tránh tường và thân.'};
 const labels={won:'Hoàn thành!',lost:'Đã hết lượt di chuyển',expired:'Lượt đã hết hạn',abandoned:'Đã kết thúc lượt'};
 async function send(path,data){if(busy||disposed)return;busy=true;try{model=await api(path,data);if(disposed)return;refreshBalance(model.points);draw()}catch(e){if(disposed)return;notify(e.message);try{model=await api('skill-arcade');if(!disposed){refreshBalance(model.points);draw()}}catch{}}finally{busy=false;}}
 function draw(){if(disposed||!model)return;snakeCleanup?.();snakeCleanup=null;const r=model.round,active=r?.state==='active';if(active)selected=r.game;const game=model.games[selected];
 const header=add(node('div',undefined,'skill-header'),add(node('div'),node('span','FG ARCADE / SKILL LAB','eyebrow'),node('h2','Phòng thử thách')),row(chip(model.points+' FG điểm'),chip((model.dailyLimit-model.used)+' lượt còn lại hôm nay')));
 const choices=grid(...Object.keys(names).map(k=>{const b=button(names[k],()=>{selected=k;draw()},selected===k);b.disabled=active&&r.game!==k;b.setAttribute('aria-pressed',String(selected===k));const art=node('div',undefined,'skill-game-art '+k);if(devGames[k]){art.classList.add('dev-art');art.append(node('strong',devGames[k].art));}else for(let i=0;i<9;i++)art.append(node('span',k==='slide'&&i!==8?String(i+1):''));return card(art,h(names[k]),p(desc[k]),b)}));
 const arena=card(h(names[selected]),p(desc[selected]),row(chip('Phí '+model.fee+' điểm'),chip(devGames[selected]?'Thử thách kỹ năng':selected==='snake'?'43 giây':'Tối đa '+model.maxMoves+' nước'),chip('Thưởng 5–12 điểm')),p(devGames[selected]?devGames[selected].rule:selected==='snake'?'Ăn 2 thức ăn: 5 điểm · 5 thức ăn: 8 điểm · 8 thức ăn trở lên: 12 điểm.':'Hoàn thành ≤ '+game.par+' nước: 12 điểm · ≤ '+game.good+' nước: 8 điểm · hoàn thành còn lại: 5 điểm. Không hoàn thành: 0 điểm.','subtle'));
 if(active&&devGames[r.game])mountChallenge(arena,r);
 else if(active&&r.game==='snake'){snakeCleanup=mountSnake(arena,r);}
 else if(active){const board=node('div',undefined,'skill-board '+r.game);board.style.setProperty('--board-size',String(game.size));board.setAttribute('aria-label',names[r.game]+' bàn chơi');r.board.forEach((v,i)=>{const b=button(r.game==='slide'?(v?String(v):''):(v?'●':'○'),()=>send('skill-arcade/move',{id:r.id,moves:r.moves,index:i}));b.classList.add('skill-tile');b.dataset.value=String(v);b.setAttribute('aria-label',r.game==='slide'?(v?'Ô số '+v:'Ô trống'):'Đèn '+(i+1)+(v?' đang sáng':' đang tắt'));if(r.game==='slide'&&!v)b.disabled=true;board.append(b)});arena.append(row(chip('Nước đi: '+r.moves+'/'+model.maxMoves),p('Lượt đang chơi · tiếp tục được sau khi tải lại','subtle')),board,button('Kết thúc lượt (không nhận thưởng)',()=>{if(confirm('Kết thúc lượt hiện tại? Phí đã dùng không hoàn lại.'))return send('skill-arcade/finish',{id:r.id})}));}
 else{if(r)arena.append(card(h(labels[r.state]||'Kết quả lượt trước'),p(names[r.game]+' · '+r.moves+(r.game==='snake'?' thức ăn':' thao tác')),chip('Nhận '+r.reward+' FG điểm')));const start=button('Bắt đầu · '+model.fee+' FG điểm',()=>send('skill-arcade/start',{game:selected,id:crypto.randomUUID()}),true);start.disabled=model.points<model.fee||model.used>=model.dailyLimit;arena.append(start,start.disabled?p(model.used>=model.dailyLimit?'Đã hết lượt hôm nay.':'Bạn cần thêm FG điểm.','subtle'):null);}
 const info=card(h('Cách tính điểm'),p('Mỗi lượt dùng 5 FG điểm. Máy chủ kiểm tra từng nước đi và chỉ cấp thưởng một lần theo kết quả. Không mua lượt bằng tiền thật, không đổi điểm ra tiền. Tối đa 3 lượt/ngày, mỗi lượt 30 phút.'),p('Mở lại trang để tiếp tục lượt chưa kết thúc.','subtle'));
 shell.replaceChildren(header,choices,arena,info);
 }
 function mountChallenge(arena,r){
  const b=r.board,game=r.game,play=index=>send('skill-arcade/move',{id:r.id,moves:r.moves,index});
  const token=i=>glyphs[i]+' '+icons[i],tokens=(values,cls='dev-token-grid')=>add(node('div',undefined,cls),...values.map(i=>node('span',token(i),'dev-token')));
  const head=(title,sub)=>arena.append(add(node('div',undefined,'dev-score'),node('strong',title),p(sub,'subtle')));
  if(game==='overclock'){
   head(b.total+' / 21','Chip đã dùng: '+b.chosen.length+'/4');
   const bar=node('progress');bar.max=21;bar.value=Math.min(b.total,21);arena.append(bar);
   const board=node('div',undefined,'dev-chip-grid');b.values.forEach((v,i)=>{const x=button(v+' GHz',()=>play(i));x.disabled=b.chosen.includes(i);x.classList.add('dev-chip');board.append(x)});arena.append(board);
  }else if(game==='reels'){
   head('Mẫu cần build','Nước đi: '+r.moves+'/18');arena.append(tokens(b.target));
   const board=node('div',undefined,'dev-reels');b.positions.forEach((v,i)=>{const col=node('div',undefined,'dev-reel');col.append(node('span',token((v+5)%6),'dev-reel-ghost'),node('strong',token(v),'dev-reel-active'),node('span',token((v+1)%6),'dev-reel-ghost'),row(button('←',()=>play(i*2)),button('→',()=>play(i*2+1))));board.append(col)});arena.append(board);
  }else if(game==='symbols'){
   head('Màn '+(b.stage+1)+'/3','Đã đúng '+b.correct+' màn');if(b.last!==null)arena.append(chip(b.last?'Màn trước chính xác':'Màn trước chưa đúng'));
   arena.append(tokens(b.rounds[b.stage],'dev-symbol-board'));const options=node('div',undefined,'dev-chip-grid');icons.forEach((v,i)=>options.append(button(token(i),()=>play(i))));arena.append(options);
  }else if(game==='wheel'){
   head('Node '+(b.stage+1)+'/3','Nước đi: '+r.moves+'/16 · Mục tiêu: '+b.targets[b.stage]);
   const ring=node('div',undefined,'dev-wheel');for(let i=0;i<12;i++){const angle=(i/12)*Math.PI*2-Math.PI/2;const x=node('span',i,'dev-wheel-node');x.style.left=(50+39*Math.cos(angle))+'%';x.style.top=(50+39*Math.sin(angle))+'%';if(i===b.position)x.classList.add('at');if(i===b.targets[b.stage])x.classList.add('target');ring.append(x)}ring.append(node('strong','NODE '+b.position,'dev-wheel-center'));arena.append(ring,row(button('+1',()=>play(0)),button('+3',()=>play(1)),button('−2',()=>play(2))));
  }else if(game==='packets'){
   const data=b.rounds[b.stage];head('Màn '+(b.stage+1)+'/3','Chọn 1 CPU + 1 GPU + 1 RAM có tổng '+data.target+' năng lượng. Đã đúng '+b.correct+' màn.');if(b.last!==null)arena.append(chip(b.last?'Màn trước chính xác':'Màn trước chưa đúng'));const board=node('div',undefined,'dev-packet-grid');data.cards.forEach((c,i)=>{const x=button(glyphs[c.type]+' '+icons[c.type]+' · '+c.value,()=>play(i));x.disabled=b.chosen.includes(i);x.classList.add('dev-packet');board.append(x)});arena.append(board,p('Đã chọn '+b.chosen.length+'/3 · Tổng '+b.chosen.reduce((s,i)=>s+data.cards[i].value,0)));
  }
  arena.append(button('Kết thúc lượt (không nhận thưởng)',()=>{if(confirm('Kết thúc lượt hiện tại? Phí đã dùng không hoàn lại.'))return send('skill-arcade/finish',{id:r.id})}));
 }
 function mountSnake(arena,r){
  const s=snake(r.seed),board=node('div',undefined,'snake-board'),cells=Array.from({length:SIDE*SIDE},()=>node('span')),stat=p('0 thức ăn · 43 giây','subtle'),controls=node('div',undefined,'snake-controls');board.setAttribute('role','img');board.setAttribute('aria-label','Bàn Snake Run');board.append(...cells);
  let timer=null,pending=null,turns=[],ended=false;
  const drawBoard=()=>{const body=new Set(s.body);cells.forEach((c,i)=>{c.className=i===s.body[0]?'snake-head':body.has(i)?'snake-body':i===s.food?'snake-food':''});stat.textContent=s.eaten+' thức ăn · '+Math.ceil((LIMIT-s.ticks)*TICK/1000)+' giây';};
  function direction(d){if(timer!==null&&turnAllowed(s,d))pending=d;}
  function keys(e){const d=({ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right'})[e.key];if(d&&timer!==null){e.preventDefault();direction(d)}}
  const start=button('Chơi Snake Run',()=>{if(timer!==null||ended)return;start.hidden=true;timer=setInterval(()=>{const d=pending;pending=null;if(d&&turnAllowed(s,d)){turns.push({tick:s.ticks+1,direction:d});tickSnake(s,d)}else tickSnake(s);drawBoard();if(s.done){clearInterval(timer);timer=null;ended=true;arena.append(p('Kết quả: '+s.eaten+' thức ăn'),button('Nhận kết quả',()=>send('skill-arcade/finish',{id:r.id,ticks:s.ticks,replay:turns}),true));}},TICK)},true);
  for(const [d,t] of [['up','↑'],['left','←'],['down','↓'],['right','→']]){const b=button(t,()=>direction(d));b.setAttribute('aria-label','Hướng '+d);controls.append(b)}
  arena.append(stat,board,controls,start,button('Kết thúc lượt (không nhận thưởng)',()=>{if(confirm('Kết thúc lượt hiện tại?'))return send('skill-arcade/finish',{id:r.id})}));
  drawBoard();window.addEventListener('keydown',keys);return ()=>{clearInterval(timer);window.removeEventListener('keydown',keys);};
 }
 shell.append(card(p('Đang tải phòng chơi…')));send('skill-arcade');
 return ()=>{disposed=true;snakeCleanup?.();};
}
