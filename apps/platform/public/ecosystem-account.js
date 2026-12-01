/* Widget tài khoản FG: được phục vụ bằng file trên chính website cũ, không tải script từ host khác.
 * Cookie đăng nhập chỉ gửi về platform.fgassets.id.vn; không đọc hoặc lưu token trong JavaScript.
 */
(function(){
 'use strict';const origin='https://platform.fgassets.id.vn';const current=document.documentElement.dataset.site;
 if(!['freegames','ideaforge','hub'].includes(current))return;
 const host=document.querySelector(current==='ideaforge'?'.topbar-inner':'.header-inner');if(!host||document.getElementById('fg-account-widget'))return;
 const a=document.createElement('a');a.id='fg-account-widget';a.className='fg-account-widget';a.href=origin+'/?from='+current+'#portfolio';a.textContent='Tài khoản FG';a.setAttribute('aria-label','Mở tài khoản FG Assets');host.append(a);
 let generation=0;
 async function update(){const id=++generation;try{const r=await fetch(origin+'/api/ecosystem-account',{credentials:'include',mode:'cors',cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)throw Error('Không đọc được tài khoản');const d=await r.json();if(id!==generation)return;a.textContent=d.signedIn&&typeof d.name==='string'?'FG · '+d.name:'Đăng nhập FG';}catch{if(id===generation)a.textContent='Tài khoản FG';}}
 update();window.addEventListener('pageshow',update);document.addEventListener('visibilitychange',()=>{if(!document.hidden)update()});
})();
