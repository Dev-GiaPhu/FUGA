/** Lightweight, accessible feedback for catalog interactions.
 * Keeps the previous 20 cards readable while the next page/filter loads.
 * Never blocks the interface or changes the site's palette.
 */
let generation=0;
let markedControl=null;
let slowTimer=0;
let dismissTimer=0;
let retryAction=null;

const get=id=>document.getElementById(id);
function clearTimers(){
 clearTimeout(slowTimer);
 clearTimeout(dismissTimer);
 slowTimer=0;dismissTimer=0;
}
function unmarkControl(){
 if(!markedControl)return;
 markedControl.removeAttribute?.("data-fgua-loading");
 markedControl.removeAttribute?.("aria-busy");
 markedControl=null;
}
function clearBusy(){
 unmarkControl();
 get("catalog")?.classList?.remove("catalog-is-loading");
 get("grid")?.removeAttribute?.("aria-busy");
 get("pagination")?.removeAttribute?.("aria-busy");
}
function hideFeedback(){
 const box=get("interaction-feedback");
 if(box)box.hidden=true;
}
function attachControls(){
 const retry=get("interaction-feedback-retry");
 if(retry&&!retry.dataset.bound){
  retry.dataset.bound="true";
  retry.addEventListener("click",()=>{
   const action=retryAction;
   if(typeof action==="function")action();
  });
 }
 const close=get("interaction-feedback-dismiss");
 if(close&&!close.dataset.bound){
  close.dataset.bound="true";
  close.addEventListener("click",hideFeedback);
 }
}
export function beginCatalogFeedback(message="Đang cập nhật danh sách…",control=null,onRetry=null){
 const token=++generation;
 clearTimers();
 unmarkControl();
 retryAction=onRetry;
 attachControls();
 const host=get("interaction-feedback");
 const label=get("interaction-feedback-text");
 const retry=get("interaction-feedback-retry");
 if(host){
  host.hidden=false;
  host.dataset.state="loading";
  host.setAttribute("role","status");
 }
 if(label)label.textContent=message;
 if(retry)retry.hidden=true;
 get("catalog")?.classList?.add("catalog-is-loading");
 get("grid")?.setAttribute?.("aria-busy","true");
 get("pagination")?.setAttribute?.("aria-busy","true");
 if(control?.setAttribute){
  control.setAttribute("data-fgua-loading","true");
  control.setAttribute("aria-busy","true");
  markedControl=control;
 }
 slowTimer=setTimeout(()=>{
  if(token===generation&&host?.dataset.state==="loading"&&label)
   label.textContent="Kết nối hơi chậm, danh sách vẫn đang được tải…";
 },6500);
 return token;
}
export function finishCatalogFeedback(token,{error=""}={}){
 if(token!==generation)return;
 clearTimers();
 clearBusy();
 const host=get("interaction-feedback");
 const label=get("interaction-feedback-text");
 const retry=get("interaction-feedback-retry");
 if(!host)return;
 if(error){
  host.hidden=false;
  host.dataset.state="error";
  host.setAttribute("role","alert");
  if(label)label.textContent="Chưa tải được dữ liệu. "+String(error).slice(0,140);
  if(retry)retry.hidden=typeof retryAction!=="function";
  dismissTimer=setTimeout(()=>{if(token===generation)hideFeedback()},13000);
 }else{
  host.dataset.state="success";
  if(label)label.textContent="Đã cập nhật danh sách sản phẩm.";
  if(retry)retry.hidden=true;
  dismissTimer=setTimeout(()=>{if(token===generation)hideFeedback()},750);
 }
}
