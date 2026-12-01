// Premium: một nguồn thời hạn (premium.expires); entitlement lưu quyền lợi theo phiên bản đã mua.
const defaults={slug:'creator-badge',title:'Creator badge',days:7,points:30,cash:0,analytics:false,portfolioTheme:false,enabled:true};
export function membership({db,get,all,run,tx,fail,str,integer,date,audit,balance,grant,token}){
 db.exec(`CREATE TABLE IF NOT EXISTS membership_plans(slug TEXT PRIMARY KEY,value TEXT NOT NULL);CREATE TABLE IF NOT EXISTS membership_entitlements(user_id INTEGER PRIMARY KEY REFERENCES users(id),value TEXT NOT NULL);CREATE TABLE IF NOT EXISTS membership_orders(order_id INTEGER PRIMARY KEY REFERENCES orders(id),value TEXT NOT NULL);CREATE TABLE IF NOT EXISTS portfolio_styles(user_id INTEGER PRIMARY KEY REFERENCES users(id),accent TEXT NOT NULL);`);
 run('INSERT OR IGNORE INTO membership_plans VALUES(?,?)',defaults.slug,JSON.stringify(defaults));
 const plan=s=>{if(typeof s!=='string'||! /^[a-z0-9-]{2,40}$/.test(s))fail(400,'Mã gói không hợp lệ.');const r=get('SELECT value FROM membership_plans WHERE slug=?',s);if(!r)fail(404,'Gói không tồn tại.');return JSON.parse(r.value)};
 const list=()=>all('SELECT value FROM membership_plans ORDER BY slug').map(x=>JSON.parse(x.value));
 const current=id=>{const expires=get('SELECT expires FROM premium WHERE user_id=?',id)?.expires||0;if(expires<=Date.now())return null;const raw=get('SELECT value FROM membership_entitlements WHERE user_id=?',id);return {...(raw?JSON.parse(raw.value):defaults),expires}};
 function compatible(id,p){const c=current(id);return !c||c.slug===p.slug}
 function issue(id,p){if(!compatible(id,p))fail(409,'Gói đang dùng khác gói mới; hãy đợi hết hạn.');const old=get('SELECT expires FROM premium WHERE user_id=?',id)?.expires||0;const expires=Math.max(Date.now(),old)+p.days*86400000;run('INSERT INTO premium VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET expires=excluded.expires',id,expires);run('INSERT INTO membership_entitlements VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET value=excluded.value',id,JSON.stringify(p));return expires}
 function publicStyle(id){return current(id)?.portfolioTheme?get('SELECT accent FROM portfolio_styles WHERE user_id=?',id)?.accent||null:null}
 function prepareCash(id,slug){const p=plan(slug);if(!p.enabled||!p.cash||!compatible(id,p))fail(409,'Gói không khả dụng hoặc đang dùng gói khác.');return p}
 function snapshot(orderId,p){run('INSERT INTO membership_orders VALUES(?,?)',orderId,JSON.stringify(p))}
 function fulfill(order){const r=get('SELECT value FROM membership_orders WHERE order_id=?',order.id);if(!r)return false;const p=JSON.parse(r.value);if(p.cash!==order.amount||!compatible(order.buyer,p))return false;issue(order.buyer,p);return true}
 async function route({p,m,json,id,req,body}){
  if(m==='GET'&&p==='/api/membership'){json({plans:list().filter(x=>x.enabled),current:current(id),accent:publicStyle(id)});return true}
  if(m==='GET'&&p==='/api/admin/membership'){json(list());return true}
  if(m==='GET'&&p==='/api/membership/analytics-series'){
   if(!current(id)?.analytics)fail(403,'Gói hiện tại chưa có quyền xem phân tích.');
   // Chuỗi thời gian dùng dữ liệu giao dịch thực; ngày theo giờ Việt Nam, không giả lượt truy cập.
   const since=new Date(Date.now()-29*86400000+7*3600000).toISOString().slice(0,10),today=new Date(Date.now()+7*3600000).toISOString().slice(0,10);
   const owners=all("SELECT date(l.created,'+7 hours') AS day,count(*) AS n FROM library l JOIN products p ON p.id=l.product_id WHERE p.owner_id=? AND date(l.created,'+7 hours')>=? GROUP BY day",id,since);
   const orders=all("SELECT date(paid_at,'+7 hours') AS day,count(*) AS n,COALESCE(SUM(amount),0) AS gross FROM orders WHERE seller=? AND state='paid' AND paid_at IS NOT NULL AND date(paid_at,'+7 hours')>=? GROUP BY day",id,since);
   const days=[];for(let d=since;d<=today;d=new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10)){const o=orders.find(x=>x.day===d);days.push({day:d,owners:owners.find(x=>x.day===d)?.n||0,orders:o?.n||0,gross:o?.gross||0})}
   json({days,period:30});return true;
  }
  if(m==='GET'&&p==='/api/membership/analytics'){if(!current(id)?.analytics)fail(403,'Gói hiện tại chưa có quyền xem phân tích.');json(all(`SELECT p.id,p.title,(SELECT count(*) FROM library l WHERE l.product_id=p.id) AS owners,(SELECT count(*) FROM reviews r WHERE r.product_id=p.id) AS reviews,(SELECT AVG(rating) FROM reviews r WHERE r.product_id=p.id) AS rating,(SELECT COALESCE(SUM(amount),0) FROM orders o WHERE o.product_id=p.id AND o.state='paid') AS gross FROM products p WHERE p.owner_id=? ORDER BY p.id DESC LIMIT 200`,id));return true}
  if(m!=='POST'||!['/api/premium','/api/admin/membership','/api/membership/style'].includes(p))return false;const b=await body(req);
  if(p==='/api/premium'){const result=tx(()=>{const x=plan(b.slug||defaults.slug);if(!x.enabled||!x.points)fail(409,'Gói không bán bằng điểm.');if(!compatible(id,x))fail(409,'Gói đang sử dụng chưa hết hạn.');if(get("SELECT 1 FROM orders WHERE buyer=? AND kind='membership' AND state IN ('creating','pending','creation_unknown')",id))fail(409,'Cần đối soát đơn Premium trước.');if(balance(id)<x.points)fail(409,'Không đủ điểm.');grant(id,-x.points,'premium',token());return {expires:issue(id,x),points:balance(id)}});json(result);return true}
  if(p==='/api/membership/style'){if(!current(id)?.portfolioTheme)fail(403,'Gói hiện tại không có quyền tùy chỉnh Portfolio.');if(typeof b.accent!=='string'||!/^#[a-f0-9]{6}$/i.test(b.accent))fail(400,'Chỉ nhận mã HEX 6 ký tự.');run('INSERT INTO portfolio_styles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET accent=excluded.accent',id,b.accent.toLowerCase());json({ok:true});return true}
  if(p==='/api/admin/membership'){const slug=str(b.slug,40);if(!/^[a-z0-9-]{2,40}$/.test(slug))fail(400,'Mã gói chỉ gồm chữ thường, số và gạch ngang.');const value={slug,title:str(b.title,100),days:integer(b.days,1,365),points:integer(b.points,0,1000000),cash:integer(b.cash,0,10000000),analytics:b.analytics===true,portfolioTheme:b.portfolioTheme===true,enabled:b.enabled===true};if(value.enabled&&!value.points&&!value.cash||value.cash>0&&value.cash<2000)fail(400,'Gói cần giá hợp lệ, tiền thật ít nhất 2.000 VNĐ.');tx(()=>{run('INSERT INTO membership_plans VALUES(?,?) ON CONFLICT(slug) DO UPDATE SET value=excluded.value',slug,JSON.stringify(value));audit(id,'membership.configure',slug)});json({ok:true});return true}
  return false;
 }
 return {route,current,publicStyle,prepareCash,snapshot,fulfill,list};
}
