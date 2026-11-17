/** FreeGames public, voluntary support panel.
 * Only public/donate/config.json provides display text, with no hardcoded
 * personal information or any payment processor. All values use textContent.
 */
const dialog=document.getElementById("coffee-dialog");
const openButton=document.getElementById("coffee-open");
const closeButton=document.getElementById("coffee-close");
const host=document.getElementById("coffee-details");
let busy=false;

function node(tag,cls,text){
 const el=document.createElement(tag);
 if(cls)el.className=cls;
 if(typeof text==="string")el.textContent=text;
 return el;
}
function showEmpty(){
 host.replaceChildren(node("p","coffee-empty",
   "Thông tin ủng hộ đang được cập nhật. Vui lòng quay lại sau."));
}
function validImage(value){
 return typeof value==="string"&&/^\/donate\/[a-z0-9_-]+\.(?:png|jpg|jpeg|webp)$/i.test(value);
}
function addField(list,label,value){
 if(typeof value!=="string"||!value.trim())return;
 const row=node("div","coffee-bank-row");
 row.append(node("dt","",label),node("dd","",value.trim().slice(0,160)));
 list.appendChild(row);
}
async function loadDonate(){
 if(busy)return;
 busy=true;
 host.replaceChildren(node("p","coffee-loading","Đang tải thông tin ủng hộ…"));
 try{
   const response=await fetch("/donate/config.json",{cache:"no-store"});
   if(!response.ok)throw new Error("Không có cấu hình");
   const config=await response.json();
   if(config?.enabled!==true){showEmpty();return;}
   host.replaceChildren();
   const hasFields=["displayName","bankName","accountHolder","accountNumber"]
     .some(k=>typeof config[k]==="string"&&config[k].trim());
   const showQR=validImage(config.qrImage);
   if(!hasFields&&!showQR){showEmpty();return;}
   const description=typeof config.message==="string"?config.message.trim().slice(0,350):"";
   if(description)host.appendChild(node("p","coffee-description",description));
   if(showQR){
     const image=node("img","coffee-qr");
     image.src=config.qrImage;
     image.alt="Mã QR ủng hộ FreeGames";
     image.loading="eager";
     image.decoding="async";
     image.addEventListener("error",()=>image.remove(),{once:true});
     host.appendChild(image);
   }
   const rows=node("dl","coffee-bank");
   addField(rows,"Người nhận",config.displayName);
   addField(rows,"Ngân hàng",config.bankName);
   addField(rows,"Chủ tài khoản",config.accountHolder);
   addField(rows,"Số tài khoản",config.accountNumber);
   if(rows.childElementCount)host.appendChild(rows);
   const account=typeof config.accountNumber==="string"?config.accountNumber.trim():"";
   if(account&&navigator.clipboard?.writeText){
     const copy=node("button","coffee-bank-copy","Sao chép số tài khoản");
     copy.type="button";
     copy.addEventListener("click",async()=>{
       try{
         await navigator.clipboard.writeText(account);
         copy.textContent="Đã sao chép";
       }catch{
         copy.textContent="Không thể sao chép tự động";
       }
     });
     host.appendChild(copy);
   }
 }catch{
   showEmpty();
 }finally{busy=false}
}
openButton?.addEventListener("click",()=>{
 if(!dialog)return;
 if(typeof dialog.showModal==="function")dialog.showModal();
 else dialog.setAttribute("open","");
 void loadDonate();
});
closeButton?.addEventListener("click",()=>{
 if(typeof dialog?.close==="function")dialog.close();
 else dialog?.removeAttribute("open");
});
dialog?.addEventListener("click",event=>{
 if(event.target!==dialog)return;
 if(typeof dialog.close==="function")dialog.close();
 else dialog.removeAttribute("open");
});
