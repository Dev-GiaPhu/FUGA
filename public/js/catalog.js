import { $, NAMES, state, SCAN_STORES } from "./state.js";
import { element, formatDate } from "./helpers.js";
import { render, updateMetrics } from "./render.js";

let activePageRequest = 0;
let debounceSearch = null;

/* Store logos are local inline vector marks; no third-party scripts or font CDNs. */
const STORE_VECTOR_MARKS={
  STEAM:'<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><circle cx="30" cy="15" r="9"/><circle cx="30" cy="15" r="4.2"/><circle cx="12.5" cy="31.5" r="7"/><path d="m18 28 10-8M6 27l9 6"/></svg>',
  ITCH:'<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 19h30v18H9zM7 19l4-11h26l4 11-4 6-6-4-7 4-7-4-6 4z"/><path d="M19 37v-9h10v9"/></svg>',
  UNITY:'<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" aria-hidden="true"><path d="m20 5 18 4 6 18-16 14-19-6L4 18 20 5z"/><path d="m20 5 8 17-19 13m19-13 16 5M4 18l24 4"/></svg>'
};
function storeMark(store){
  const badge=element("span",undefined,"scan-store-badge");
  badge.dataset.source=store;
  if(STORE_VECTOR_MARKS[store])badge.innerHTML=STORE_VECTOR_MARKS[store];
  else badge.appendChild(element("span",
    store==="EPIC"?"EPIC":store==="FAB"?"FAB":"GOG","scan-logo-letter"));
  return badge;
}
export function setupStoreProgress(){
  const host=$("scan-stores");
  if(!host)return;
  host.replaceChildren();
  for(const store of SCAN_STORES){
    const row=element("div",undefined,"scan-store-row");
    row.id="scan-store-"+store;
    row.dataset.phase="pending";
    const info=element("span",undefined,"scan-store-copy");
    info.appendChild(element("strong",NAMES[store]||store));
    info.appendChild(element("span","Đang chờ","scan-store-state"));
    row.append(storeMark(store),info);
    host.appendChild(row);
  }
}
export function markStore(store,phase){
  const row=$("scan-store-"+store);
  if(!row)return;
  row.dataset.phase=phase;
  const status=phase==="ok"?"Đã cập nhật":
    phase==="error"?"Cần kiểm tra":
    phase==="loading"?"Đang kiểm tra…":"Đang chờ";
  row.querySelector(".scan-store-state").textContent=status;
  row.setAttribute("aria-label",(NAMES[store]||store)+": "+status);
}
/** The scan may continue while visitors browse the saved catalog. */
export function dismissScan(){
  const overlay=$("scan-loading");
  if(overlay)overlay.hidden=true;
}
$("scan-dismiss")?.addEventListener("click",dismissScan);

export function showSkeletons(){
  const grid=$("grid");grid.replaceChildren();
  for(let i=0;i<6;i++){
    const card=element("div",undefined,"skeleton-card");card.setAttribute("aria-hidden","true");
    card.appendChild(element("div",undefined,"skeleton-poster"));
    const body=element("div",undefined,"skeleton-body");
    for(const size of ["short","","medium"])body.appendChild(element("div",undefined,"skeleton-line "+size));
    card.appendChild(body);grid.appendChild(card);
  }
}
export function updateScan(done,total,store){
  const pct=Math.max(0,Math.min(100,Math.round(done/Math.max(1,total)*100)));
  $("scan-count").textContent=done+"/"+total+" cửa hàng";
  $("scan-percent").textContent=pct+"%";
  $("scan-progress").style.width=pct+"%";
  $("scan-progress-track")?.setAttribute("aria-valuenow",String(pct));
  $("scan-message").textContent=done===total?"Đang tổng hợp và phân loại ưu đãi…":
    (store?"Vừa kiểm tra "+(NAMES[store]||store)+". Đang tiếp tục tìm những sản phẩm khác.":
     "Đang đối chiếu giá, thời hạn và liên kết sản phẩm tại các cửa hàng.");
  $("status").textContent="Đang cập nhật danh mục";
}
export function schedulePageLoad(){
  clearTimeout(debounceSearch);
  debounceSearch=setTimeout(()=>loadPage(1),300);
}
export function drawPagination(){
  const nav=$("pagination");if(!nav)return;
  nav.replaceChildren();
  const count=state.pages;
  if(count<2)return;
  function add(label,target,disabled,current=false){
    const button=element("button",label);
    button.type="button";
    if(current)button.setAttribute("aria-current","page");
    button.disabled=disabled;
    button.addEventListener("click",()=>loadPage(target));
    nav.appendChild(button);
  }
  add("‹",state.page-1,state.page<=1);
  const candidates=new Set([1,count,state.page-1,state.page,state.page+1]);
  let last=0;
  for(const page of [...candidates].filter(x=>x>=1&&x<=count).sort((a,b)=>a-b)){
    if(last&&page-last>1)nav.appendChild(element("span","…"));
    add(String(page),page,false,page===state.page);last=page;
  }
  add("›",state.page+1,state.page>=count);
}
export async function loadPage(requestedPage=1,{quiet=false}={}){
  const requestId=++activePageRequest;
  const indicator=$("page-loading");
  if(indicator)indicator.hidden=false;
  const url=new URL("/api/catalog-page",location.origin);
  for(const [key,value] of Object.entries({
    category:state.category,source:state.source,productType:state.productType,
    sort:state.sort,page:String(requestedPage),pageSize:"20",
    q:state.query,verified:state.highOnly?"1":"0",ending:state.endingOnly?"1":"0"
  }))url.searchParams.set(key,value);
  try{
    const response=await fetch(url.href,{cache:"no-store"});
    if(!response.ok)throw new Error("HTTP "+response.status);
    const data=await response.json();
    if(!data.ok||!Array.isArray(data.offers))throw new Error(data.error||"Dữ liệu không hợp lệ");
    if(requestId!==activePageRequest)return;
    state.items=data.offers;
    state.sourceCounts=data.sourceCounts||{};
    state.summary=data.summary||{};
    state.total=data.total||0;
    state.page=data.page||1;
    state.pages=data.pages||0;
    state.completedStores=data.readyStores||0;

    state.loading=false;
    updateMetrics();render(loadPage);drawPagination();
    const update=data.updatedAt;
    $("updated").textContent=update?"CẬP NHẬT: "+formatDate(update):"CHƯA CÓ BẢN LƯU";
  }catch(error){
    if(requestId!==activePageRequest)return;
    state.loading=false;
    $("status").textContent="Không tải được danh sách sản phẩm: "+error.message;
    if(!state.items.length){
      $("grid").replaceChildren(element("div","Không lấy được danh mục đã lưu.","blank"));
    }
  }finally{
    if(requestId===activePageRequest&&indicator)indicator.hidden=true;
  }
}
export async function load({refresh=false}={}){
  if(!refresh){
    // Normal visitors read stored data only; no source crawler is called.
    const status=await fetch("/api/catalog-status",{cache:"no-store"}).then(r=>r.json()).catch(()=>null);
    if((status?.readyStores||0)===0){
      const loading=$("scan-loading");loading.hidden=false;
      setupStoreProgress();updateScan(0,6,"");
      $("scan-message").textContent="Danh mục chưa được cập nhật. Quản trị viên cần bấm Cập nhật nguồn để tạo bản lưu đầu tiên.";
    }else $("scan-loading").hidden=true;
    state.loading=false;
    await loadPage(1);
    return;
  }
  const key=window.prompt("Nhập mã quản trị cập nhật nguồn (ADMIN_REFRESH_KEY):");
  if(key===null||!key.trim())return;
  const loading=$("scan-loading");
  const btn=$("refresh-sources");
  loading.hidden=false;
  if(btn)btn.disabled=true;
  setupStoreProgress();updateScan(0,SCAN_STORES.length,"");
  $("scan-message").textContent="Đang quét và đối chiếu thông tin từ 6 cửa hàng. Danh mục đã lưu vẫn được giữ lại.";
  let next=0,done=0;
  const errors=[];
  try{
    const work=Array.from({length:2},async()=>{
      while(next<SCAN_STORES.length){
        const shop=SCAN_STORES[next++];markStore(shop,"loading");
        try{
          const response=await fetch("/api/refresh?source="+shop,{
            method:"POST",headers:{"X-FG-Refresh-Key":key,"Accept":"application/json"}
          });
          const data=await response.json();
          if(!response.ok||!data.ok)throw Error(data.error||"Không thể cập nhật");
          markStore(shop,"ok");
        }catch(error){
          errors.push(shop+": "+error.message);
          markStore(shop,"error");
        }finally{
          done++;updateScan(done,SCAN_STORES.length,shop);
        }
      }
    });
    await Promise.allSettled(work);
    if(errors.length)$("scan-message").textContent="Một số cửa hàng chưa cập nhật được: "+errors.join(" · ");
    await loadPage(1);
  }finally{
    loading.hidden=true;
    if(btn)btn.disabled=false;
  }
}

export function uniqueUIOffers(items){
  const map=new Map();
  for(const item of items){
    const key=item.source+"|"+item.category+"|"+item.dealType+"|"+item.url;
    map.set(key,item);
  }
  return [...map.values()];
}