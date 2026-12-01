// Giao diện Arcade dùng dữ liệu tiến trình thật, không nhận điểm số từ browser.
export function mountArcadeWorld(host,{api,node,add,card,row,grid,p,h,chip,button,notify}){
 let state=null,tab='fish',seed='carrot',busy=false,dead=false,received=0,timer=0;
 const tabs=[['fish','Hồ câu'],['mine','Mỏ quặng'],['farm','Nông trại'],['gear','Xưởng nâng cấp']],tools={rod:'Cần câu',pick:'Cuốc',can:'Bình tưới'};
 const view=node('div',undefined,'arcade-world');host.append(view);
 const now=()=>state.serverTime+performance.now()-received;
 const accept=d=>{state=d;received=performance.now()};
 async function fetchState(){try{accept(await api('arcade/world'));if(!dead)draw()}catch(e){if(!dead)view.replaceChildren(card(h('Không tải được tiến trình Arcade'),p(e.message),button('Thử lại',fetchState)))}}
 async function play(game,action,extra={}){
  if(busy||dead)return;busy=true;update();try{accept(await api('arcade/world/play',{game,action,revision:state.revision,...extra}));if(!dead)draw()}catch(e){notify(e.message);try{accept(await api('arcade/world'));if(!dead)draw()}catch{}}finally{busy=false;update()}
 }
 const gameButton=(title,game,action,extra={})=>{const b=node('button',title,'primary');b.type='button';b.dataset.gameAction=action;b.onclick=()=>play(game,action,extra);return b};
 function setStatus(el,text){if(el.textContent!==text)el.textContent=text}
 function lake(){
  const scene=node('div',undefined,'pixel-scene fishing-scene');
  for(const cls of ['sky-cloud cloud-one','sky-cloud cloud-two','mountain mountain-one','mountain mountain-two','lake-water','dock','rod','fishing-line','bobber','ripple ripple-one','ripple ripple-two','ripple ripple-three'])scene.append(node('span',undefined,cls));
  const status=p('', 'game-status'),bar=node('div',undefined,'reel-track'),target=node('span',undefined,'reel-target'),needle=node('span',undefined,'reel-needle');bar.append(target,needle);
  const cast=gameButton('Thả câu','fish','cast'),hook=gameButton('Giật cần','fish','hook'),reel=gameButton('Kéo đúng nhịp','fish','reel');
  scene.append(node('span','HỒ FG','scene-label'));const section=card(h('Fishing · Hồ câu'),p('Thả câu, giật cần khi cá cắn. Kéo đúng vùng xanh 3 lần trước khi dây tuột.'),scene,status,bar,row(cast,hook,reel),p('Đã bắt '+state.stats.fish+' con · Cần cấp '+state.gear.rod,'subtle'));section.classList.add('world-game');
  section.tick=()=>{const f=state.fish,t=now(),gone=!!f&&t>f.deadline;cast.hidden=!!f&&!gone;hook.hidden=f?.phase!=='bite'||gone;reel.hidden=f?.phase!=='reel'||gone;bar.hidden=f?.phase!=='reel'||gone;
   cast.disabled=busy;hook.disabled=busy||t<(f?.ready||0);reel.disabled=busy||t<(f?.start||0);
   scene.dataset.phase=gone?'idle':f?.phase||'idle';scene.dataset.bite=String(f?.phase==='bite'&&t>=f.ready&&!gone);
   if(!f||gone)setStatus(status,gone?'Cá đã thoát. Thả câu lại.':state.last||'Sẵn sàng thả câu.');
   else if(f.phase==='bite')setStatus(status,t<f.ready?'Đang chờ cá cắn…':'Cá đã cắn! Giật cần ngay.');
   else{const elapsed=Math.max(0,Math.min(f.period,t-f.start));target.style.left=(f.target/f.period*100)+'%';target.style.width=(f.width/f.period*100)+'%';needle.style.left=(elapsed/f.period*100)+'%';bar.dataset.inZone=String(elapsed>=f.target&&elapsed<=f.target+f.width);setStatus(status,'Nhịp '+Math.min(3,f.round+1)+'/3 · Sai '+f.misses+'/2')}}
  return section;
 }
 function mining(){
  const m=state.mine,section=card(h('Mining · Mỏ quặng'),p('Mở ô đá, tìm quặng ẩn. Số trên ô đã mở cho biết lượng quặng ở 8 ô lân cận.'));
  const board=node('div',undefined,'mine-board');if(m)for(const tile of m.tiles){const b=node('button',undefined,'mine-tile');b.type='button';b.dataset.kind=tile.kind;b.setAttribute('aria-label','Ô mỏ '+(tile.index+1)+(tile.kind==='hidden'?' chưa mở':' '+(state.labels[tile.kind]||'Đất trống')+' · '+tile.near+' quặng lân cận'));b.disabled=busy||m.finished||tile.kind!=='hidden';b.onclick=()=>play('mine','dig',{index:tile.index});b.append(node('span',undefined,'ore-shape'),node('span',tile.kind==='hidden'?'?':tile.near,'ore-number'));board.append(b)}
  if(m)section.append(row(chip('Còn '+m.strikes+' lượt'),chip(m.finished?'Đã hoàn thành':'Đang khai thác')),board);
  if(!m||m.finished)section.append(gameButton(m?'Mở mỏ mới':'Bắt đầu khai thác','mine','start'));
  section.append(p(state.last||'Chọn ô để bắt đầu.','game-status'),p('Đã thu '+state.stats.ore+' khoáng sản · Cuốc cấp '+state.gear.pick,'subtle'));section.classList.add('world-game');return section;
 }
 function farming(){
  const section=card(h('Farming · Nông trại'),p('Chọn hạt giống, gieo vào ô đất, tưới và thu hoạch khi chín. Cây tiếp tục phát triển khi bạn rời website.'));
  const seeds=row(...Object.entries(state.crops).map(([id,c])=>{const b=button(c.label+' · '+state.inventory['seed_'+id]+' hạt',()=>{seed=id;draw()});b.setAttribute('aria-pressed',String(seed===id));return b}));section.append(seeds);
  const board=node('div',undefined,'farm-board');
  for(let i=0;i<state.plots.length;i++){const plant=state.plots[i],tile=node('div',undefined,'farm-plot'),art=node('div',undefined,'plant-art');art.append(node('span',undefined,'plant-stem'),node('span',undefined,'plant-leaf left'),node('span',undefined,'plant-leaf right'),node('span',undefined,'plant-fruit'));
   const label=p(plant?state.crops[plant.crop].label:'Ô đất '+(i+1),'plot-label'),status=p('','plot-status'),b=gameButton(!plant?'Gieo hạt':plant.phase==='dry'?'Tưới cây':'Thu hoạch','farm',!plant?'plant':plant.phase==='dry'?'water':'harvest',{index:i,...(!plant?{crop:seed}:{})});
   tile.append(art,label,status,b);tile.tick=()=>{const left=plant?Math.max(0,plant.ready-now()):0;tile.dataset.stage=!plant?'empty':plant.phase==='dry'?'sprout':left>0?'growing':'ripe';tile.dataset.crop=plant?.crop||seed;b.disabled=busy||!!plant&&left>0||!plant&&!state.inventory['seed_'+seed];setStatus(status,!plant?'Sẵn sàng':left>0?Math.ceil(left/1000)+' giây':plant.phase==='dry'?'Cần tưới':'Đã chín')};board.append(tile);
  }section.append(board,p(state.last||'Chọn loại cây để gieo.','game-status'),p('Đã thu hoạch '+state.stats.harvest+' cây · Bình tưới cấp '+state.gear.can,'subtle'));section.classList.add('world-game');section.tick=()=>{for(const tile of board.children)tile.tick()};return section;
 }
 function workshop(){const section=card(h('Xưởng nâng cấp'),p('Dùng nguyên liệu đã chơi được để nâng dụng cụ đến cấp 5. Không dùng tiền hoặc tín dụng nạp để tăng tỷ lệ nhận tài nguyên.'),grid(...Object.entries(state.gear).map(([id,level])=>{const cost=state.upgradeCosts[id],b=cost?gameButton('Nâng lên cấp '+(level+1),'gear','upgrade',{gear:id}):null;if(b)b.disabled=busy||Object.entries(cost).some(([key,n])=>state.inventory[key]<n);return card(h(tools[id]),chip('Cấp '+level),p(id==='rod'?'Vùng kéo cần rộng hơn.':id==='pick'?'Tăng lượt khai thác mỗi mỏ.':'Giảm thời gian cây lớn.'),cost?p(Object.entries(cost).map(([key,n])=>state.labels[key]+' '+state.inventory[key]+'/'+n).join(' · ')):p('Đã tối đa.'),b)})));section.classList.add('world-game');return section}
 function draw(){if(dead||!state)return;const nav=row(...tabs.map(([id,label])=>{const b=button(label,()=>{tab=id;draw()});b.setAttribute('aria-pressed',String(tab===id));return b}));nav.classList.add('world-tabs');
  const inventory=card(h('Túi tài nguyên'),p('Chỉ dùng trong Arcade. Không chuyển nhượng, đổi tiền hoặc đổi ra FG điểm.','subtle'),add(node('div',undefined,'resource-grid'),...Object.entries(state.inventory).map(([id,count])=>add(node('div',undefined,'resource-item'),node('span',state.labels[id]),node('strong',count)))));
  const selected=tab==='fish'?lake():tab==='mine'?mining():tab==='farm'?farming():workshop();
  const progression=card(row(h('Hồ sơ Arcade'),chip('Cấp '+state.level)),p(state.xp+' XP · '+state.stats.fish+' cá · '+state.stats.ore+' quặng · '+state.stats.harvest+' cây'),p('Tiến trình tự lưu trên tài khoản.','subtle'));
  view.replaceChildren(progression,nav,selected,inventory);update();
 }
 function update(){if(dead||!state)return;const game=view.querySelector('.world-game');game?.tick?.();if(tab==='mine'||tab==='gear')for(const b of view.querySelectorAll('[data-game-action]'))if(busy)b.disabled=true}
 timer=setInterval(update,80);view.append(card(p('Đang tải hồ sơ Arcade…')));fetchState();
 return ()=>{dead=true;clearInterval(timer)};
}
