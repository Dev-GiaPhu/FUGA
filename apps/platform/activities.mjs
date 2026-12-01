// Arcade giải trí: điểm thành tích không phải tiền, không được đổi thưởng hoặc đặt cược.
// Thời gian và trạng thái do server quyết định; không tin thời gian hay số điểm client gửi.
const rules={fish:{start:'cast',next:'reel',wait:3000,window:5000},mine:{start:'strike',next:'collect',wait:2000,window:120000},farm:{start:'plant',next:'water',wait:2000,window:120000}};
export function activities({db,get,run,all,tx,fail,clock=Date.now}){
 db.exec(`CREATE TABLE IF NOT EXISTS activities(user_id INTEGER NOT NULL REFERENCES users(id),kind TEXT NOT NULL,phase TEXT NOT NULL,ready INTEGER NOT NULL,deadline INTEGER NOT NULL,score INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,kind));`);
 const current=(id,kind)=>get('SELECT kind,phase,ready,deadline,score FROM activities WHERE user_id=? AND kind=?',id,kind)||{kind,phase:'idle',ready:0,deadline:0,score:0};
 function view(id,kind){const a=current(id,kind),now=clock();if(a.phase!=='idle'&&now>a.deadline)return {...a,phase:'idle',ready:0,deadline:0,serverTime:now};return {...a,serverTime:now}}
 async function route({p,m,req,json,id,body}){
  if(m==='GET'&&p==='/api/activities'){json(Object.keys(rules).map(kind=>view(id,kind)));return true}
  if(m!=='POST'||p!=='/api/activities/play')return false;
  const b=await body(req),kind=b.kind;if(typeof kind!=='string'||!Object.hasOwn(rules,kind))fail(400,'Trò chơi không hợp lệ.');
  const r=rules[kind];const result=tx(()=>{
   const a=view(id,kind),now=clock();let phase,ready,deadline,score=a.score;
   if(a.phase==='idle'&&b.action===r.start){phase=r.next;ready=now+r.wait;deadline=ready+r.window}
   else if(a.phase===b.action&&a.phase!=='idle'){
    if(now<a.ready)fail(409,'Chưa đến thời điểm thực hiện.');
    if(kind==='farm'&&a.phase==='water'){phase='harvest';ready=now+3000;deadline=ready+120000}
    else {phase='idle';ready=0;deadline=0;score++}
   }else fail(409,'Thao tác không đúng trạng thái hoặc đã hết thời gian.');
   run('INSERT INTO activities(user_id,kind,phase,ready,deadline,score) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,kind) DO UPDATE SET phase=excluded.phase,ready=excluded.ready,deadline=excluded.deadline,score=excluded.score',id,kind,phase,ready,deadline,score);
   return view(id,kind);
  });json(result);return true;
 }
 return {route};
}
