import {nextGames} from './arcade-next.mjs';
import {mountNext} from './arcade-next-ui.mjs';
import {devGames,icons,glyphs} from './dev-challenges.mjs';
import {snake,tickSnake,turnAllowed,SIDE,TICK,LIMIT} from './snake.mjs';
export function mountSkillArcade(host,{api,node,add,card,row,grid,p,h,chip,button,notify,refreshBalance}){
 const shell=node('div',undefined,'skill-arcade'),panel=node('dialog',undefined,'arcade-panel');panel.setAttribute('aria-labelledby','arcade-panel-title');host.append(shell,panel);
 let model=null,disposed=false,busy=false,selected=null,opened=false,snakeCleanup=null,firstLoad=true,error='',focusReturn=null;const cache=new Map();let muted=true,audio=null;function sound(kind='tap'){if(muted)return;try{const A=window.AudioContext||window.webkitAudioContext;audio ||= new A();if(audio.state==='suspended')audio.resume().catch(()=>{});const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=kind==='good'?660:kind==='low'?160:420;g.gain.setValueAtTime(.065,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.12);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.13)}catch{}}
 const names={blackjack:'Overclock 21',...Object.fromEntries(Object.entries(devGames).map(([k,v])=>[k,v.name])),slide:'Tile Shift',lights:'Light Grid',snake:'Snake Run',...Object.fromEntries(Object.entries(nextGames).map(([k,v])=>[k,v.name]))};
 const desc={blackjack:'Đấu với Dealer AI, rút thẻ hoặc dừng để đạt gần 21 nhất.',...Object.fromEntries(Object.entries(devGames).map(([k,v])=>[k,v.description])),slide:'Trượt các ô liền kề để xếp 1–8 theo thứ tự, ô trống ở góc cuối.',lights:'Tắt toàn bộ đèn. Mỗi lần chạm sẽ đảo trạng thái ô đó và các ô kề cạnh.',snake:'Điều khiển rắn bằng phím mũi tên, WASD hoặc nút cảm ứng. Ăn thức ăn, tránh tường và thân.',...Object.fromEntries(Object.entries(nextGames).map(([k,v])=>[k,v.description]))};
 const mini={blackjack:'Đấu máy · Rút / Dừng',overclock:'Ghép chip',reels:'Xoay trục',symbols:'Nhận diện icon',wheel:'Điều hướng',packets:'Ghép linh kiện',slide:'Giải đố',lights:'Giải đố',snake:'Phản xạ',snake2:'Survival · Combo',compile:'Rhythm · 3 chặng',bugs:'Action · Phản xạ',defense:'Strategy · 4 wave',builder:'Simulation · Lắp PC'};
 const order=['defense','snake2','compile','bugs','builder','blackjack','slide','lights','snake','reels','symbols','wheel','packets','overclock'];
 const labels={won:'Hoàn thành!',lost:'Chưa đạt mục tiêu',expired:'Lượt đã hết hạn',abandoned:'Đã kết thúc lượt'};
 const outcome={blackjack:'BLACKJACK — Bạn thắng!',win:'Bạn thắng!',lose:'Dealer AI thắng',push:'Hòa',bust:'Quá 21 — Bạn thua'};
 const free=k=>model.adminTest||model.games[k]?.practice===true;
 function select(k,returnTo){if(busy||disposed||!model.games[k])return;selected=k;opened=true;error='';focusReturn=returnTo||k;sound();draw();}
 function closePanel(){opened=false;snakeCleanup?.();snakeCleanup=null;if(panel.open)panel.close();const k=focusReturn;queueMicrotask(()=>shell.querySelector('[data-game="'+k+'"]')?.focus());}
 panel.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closePanel()});
 async function send(path,data){if(busy||disposed)return;busy=true;error='';panel.setAttribute('aria-busy','true');try{model=await api(path,data);if(disposed)return;refreshBalance(model.points);if(firstLoad){firstLoad=false;if(model.round?.state==='active'){selected=model.round.game;opened=true;focusReturn=selected;}}draw()}catch(e){if(disposed)return;error=e.message;try{model=await api('skill-arcade');if(!disposed){refreshBalance(model.points);draw()}}catch{if(opened){const status=panel.querySelector('.arcade-feedback');if(status)status.textContent=error;}else shell.replaceChildren(card(h('Không tải được Arcade'),p(error),button('Thử lại',()=>send('skill-arcade'),true)));}}finally{busy=false;panel.removeAttribute('aria-busy');}}
 function art(k){const a=node('span',undefined,'arcade-thumb '+k);a.setAttribute('aria-hidden','true');if(k==='blackjack'){const c=node('span',undefined,'thumb-cards');c.append(node('i','A'),node('i','K'));a.append(c);}else if(k==='snake'||k==='snake2'){a.append(node('span','▰ ▰ ▰','thumb-snake'),node('span','●','thumb-food'))}else if(k==='slide'||k==='lights'){const b=node('span',undefined,'thumb-tiles');for(let i=0;i<9;i++)b.append(node('i',k==='slide'&&i<8?String(i+1):k==='lights'&&[1,3,4,8].includes(i)?'●':''));a.append(b)}else a.append(node('strong',nextGames[k]?.art||devGames[k]?.art||'21'));return a;}
 function draw(){if(disposed||!model)return;const r=model.round,active=r?.state==='active';
 const header=add(node('div',undefined,'skill-header'),add(node('div'),node('span','FG ARCADE / GAME LIBRARY','eyebrow'),node('h2','Thư viện minigame')),row(chip(model.points+' FG điểm'),chip(model.adminTest?'ADMIN · TEST không giới hạn':(model.dailyLimit-model.used)+' lượt điểm còn lại'),button(muted?'Âm thanh: Tắt':'Âm thanh: Bật',()=>{muted=!muted;sound();draw()})));
 const collection=node('div',undefined,'arcade-game-grid');
 for(const k of order.filter(k=>model.games[k])){const b=button('',()=>select(k,k));b.className='arcade-game-card';b.dataset.game=k;b.setAttribute('aria-label',names[k]);b.setAttribute('aria-haspopup','dialog');b.append(art(k),add(node('span',undefined,'arcade-game-meta'),node('strong',names[k]),node('small',mini[k]),model.stats?.[k]?node('small',k==='blackjack'?model.stats[k].played+' ván':'Kỷ lục: '+model.stats[k].best):null,node('span',active&&r.game===k?'Tiếp tục →':free(k)?'Chơi miễn phí →':model.fee+' FG điểm · Chơi →','arcade-card-cta')));collection.append(b)}
 const resume=active?add(node('div',undefined,'arcade-resume'),add(node('div'),node('strong','Có lượt đang chơi'),p(names[r.game]+' · Tiếp tục bất cứ lúc nào','subtle')),button('Tiếp tục',()=>select(r.game,r.game),true)):null;
 const info=add(node('div',undefined,'arcade-footnote'),p(model.adminTest?'Admin Test: miễn phí, không giới hạn lượt/ngày, không hết hạn phiên. Thưởng thử nghiệm không thay đổi số dư thật.':'Game kỹ năng: phí 5 FG điểm/lượt, tối đa 3 lượt tính điểm mỗi ngày. Overclock 21: luyện tập miễn phí, không cộng/trừ FG điểm.','subtle'));
 shell.replaceChildren(...[header,resume,collection,info].filter(Boolean));
 if(!opened||!selected)return;if(!model.games[selected]&&r?.game!==selected){closePanel();return;}snakeCleanup?.();snakeCleanup=null;
 const k=selected,g=model.games[k]||{},roundHere=r?.game===k?r:null,playing=roundHere?.state==='active',blocked=active&&r.game!==k,isFree=free(k);
 const title=node('h2',names[k]);title.id='arcade-panel-title';const close=button('×',closePanel);close.setAttribute('aria-label','Đóng bàn chơi');close.className='arcade-close';
 const panelHead=add(node('div',undefined,'arcade-panel-head'),add(node('div'),node('span',model.adminTest?'ADMIN TEST':isFree?'LUYỆN TẬP':'FG ARCADE','eyebrow'),title),close);
 const status=node('div',error,'arcade-feedback');status.setAttribute('role','alert');
 const rules=node('details',undefined,'arcade-rules');rules.append(node('summary','Luật chơi & cách tính kết quả'),p(desc[k]),p(g.rule|| (k==='snake'?'Ăn 2/5/8 thức ăn: thưởng 5/8/12 điểm.':'Giải bàn chơi với ít nước đi để đạt thưởng cao.')));
 const arena=node('section',undefined,'arcade-arena');arena.setAttribute('aria-label','Bàn chơi '+names[k]);
 const stats=model.stats?.[k];const badges=row(chip(isFree?'Miễn phí':'Phí '+model.fee+' điểm'),chip(k==='blackjack'?'Không thưởng FG điểm':model.adminTest?'Điểm mô phỏng':'Thưởng theo kết quả'),stats?chip(k==='blackjack'?stats.played+' ván luyện tập':('Kỷ lục '+stats.best)):null);
 if(blocked){arena.append(card(h('Bạn có lượt đang chơi'),p('Hãy tiếp tục hoặc kết thúc '+names[r.game]+' trước khi mở game khác.'),button('Tiếp tục '+names[r.game],()=>select(r.game,r.game),true),button('Kết thúc lượt hiện tại',()=>{if(confirm('Kết thúc lượt hiện tại?'))return send('skill-arcade/finish',{id:r.id})})));}
 else if(k==='blackjack'&&roundHere){mount21(arena,roundHere);if(!playing)arena.append(button('Chơi ván mới',()=>send('skill-arcade/start',{game:k,id:crypto.randomUUID()}),true));}
 else if(nextGames[k]&&roundHere){snakeCleanup=mountNext(arena,roundHere,{node,add,row,p,h,chip,button,send,sound,cache});if(!playing){const again=button(isFree?'Chơi lại miễn phí':'Chơi lại · '+model.fee+' FG điểm',()=>send('skill-arcade/start',{game:k,id:crypto.randomUUID()}),true);again.disabled=!isFree&&(model.points<model.fee||model.used>=model.dailyLimit);arena.append(again);}}
 else if(playing&&devGames[k])mountChallenge(arena,r);
 else if(playing&&k==='snake')snakeCleanup=mountSnake(arena,r);
 else if(playing){const board=node('div',undefined,'skill-board '+k);board.style.setProperty('--board-size',String(g.size));board.setAttribute('aria-label',names[k]+' bàn chơi');r.board.forEach((v,i)=>{const b=button(k==='slide'?(v?String(v):''):(v?'●':'○'),()=>send('skill-arcade/move',{id:r.id,moves:r.moves,index:i}));b.classList.add('skill-tile');b.dataset.value=String(v);b.setAttribute('aria-label',k==='slide'?(v?'Ô số '+v:'Ô trống'):'Đèn '+(i+1)+(v?' đang sáng':' đang tắt'));if(k==='slide'&&!v)b.disabled=true;board.append(b)});arena.append(row(chip('Nước đi: '+r.moves+'/'+model.maxMoves)),board,button('Kết thúc lượt (không nhận thưởng)',()=>{if(confirm('Kết thúc lượt hiện tại?'))return send('skill-arcade/finish',{id:r.id})}));}
 else{if(roundHere)arena.append(card(h(labels[r.state]||'Kết quả lượt trước'),p(r.moves+(k==='snake'?' thức ăn':' thao tác')),chip(roundHere.practice?'Thưởng mô phỏng '+r.reward+' điểm':'Nhận '+r.reward+' FG điểm')));const launch=button(isFree?'Bắt đầu miễn phí':'Bắt đầu · '+model.fee+' FG điểm',()=>send('skill-arcade/start',{game:k,id:crypto.randomUUID()}),true);launch.disabled=!isFree&&(model.points<model.fee||model.used>=model.dailyLimit);arena.append(add(node('div',undefined,'arcade-intro'),art(k),h(names[k]),p(desc[k]),launch,launch.disabled?p(model.used>=model.dailyLimit?'Đã hết lượt tính điểm hôm nay.':'Bạn cần thêm FG điểm.','subtle'):null));}
 panel.replaceChildren(panelHead,status,badges,arena,rules);if(!panel.open){panel.showModal();close.focus();}
 }
 function mount21(arena,r){
 const b=r.board,active=r.state==='active',table=node('div',undefined,'oc21-table'),ranks=['A','2','3','4','5','6','7','8','9','10','J','Q','K'],suits=['CPU','GPU','RAM','CODE'],marks=['◈','▣','▤','⌘'];
 function hand(name,cards,total){const line=node('div',undefined,'oc21-hand'),stack=node('div',undefined,'oc21-cards');line.append(row(node('strong',name),chip(String(total)+' / 21')));
 for(const c of cards){const tile=node('div',undefined,'oc21-card'+(c===null?' back':''));tile.style.setProperty('--deal-delay',String(stack.childElementCount*70)+'ms');if(c===null){tile.append(node('strong','FG'),node('small','HIDDEN'))}else{const suit=Math.floor(c/13),rank=ranks[c%13];tile.dataset.suit=String(suit);tile.append(node('span',rank,'oc21-rank'),node('strong',marks[suit]),node('small',suits[suit]));}stack.append(tile)}line.append(stack);return line;}
 table.append(hand('Dealer AI',b.dealer,b.dealerTotal),add(node('div',undefined,'oc21-divider'),node('span','OVERCLOCK 21')),hand('Bạn',b.player,b.playerTotal));
 if(active){table.append(row(button('Rút thẻ · Hit',()=>send('skill-arcade/move',{id:r.id,moves:r.moves,index:0}),true),button('Dừng · Stand',()=>send('skill-arcade/move',{id:r.id,moves:r.moves,index:1})),button('Kết thúc lượt (không nhận thưởng)',()=>send('skill-arcade/finish',{id:r.id}))));}
 else table.append(add(node('div',undefined,'oc21-result'),node('strong',outcome[b.outcome]||'Ván đã kết thúc'),p('Luyện tập · Không thay đổi FG điểm','subtle')));
 if(model.stats?.blackjack){const q=model.stats.blackjack;table.append(p('Lịch sử luyện tập · '+q.played+' ván · '+q.wins+' ván thắng hoặc hòa','oc21-stats'));}arena.append(table);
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
 return ()=>{disposed=true;snakeCleanup?.();if(panel.open)panel.close();panel.remove();audio?.close().catch(()=>{});};
}
