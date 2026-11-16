import { $, NAMES, state, SCAN_STORES } from "./state.js";
import { element, formatDate } from "./helpers.js";
import { render, updateMetrics } from "./render.js";
import { filteredProducts } from "./products.js";

let activePageRequest = 0;
let debounceSearch = null;

/* Real vendor marks, self-hosted as SVG assets. No reconstructed brand glyphs. */
export const STORE_LOGO_PATHS=Object.freeze({
  STEAM:"/brands/steam.svg",
  EPIC:"/brands/epic.svg",
  GOG:"/brands/gog.svg",
  ITCH:"/brands/itch.svg",
  UNITY:"/brands/unity.svg",
  FAB:"/brands/fab-official.svg"
});
function storeMark(store){
  const badge=element("span",undefined,"scan-store-badge");
  badge.dataset.source=store;
  const url=STORE_LOGO_PATHS[store];
  if(!url)return badge;
  const img=element("img",undefined,"scan-store-logo");
  img.src=url;
  img.alt="";
  img.width=30;
  img.height=30;
  img.decoding="async";
  img.setAttribute("aria-hidden","true");
  img.addEventListener("error",()=>{
    // Accessible text remains present in the adjacent store name.
    img.remove();
    badge.classList.add("logo-unavailable");
  },{once:true});
  badge.appendChild(img);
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
/* Incremental page loading: the backend still returns at most 20 grouped
 * products per request, while the browser appends every subsequent page.
 * A visible button remains available for keyboard and older browsers. */
let pageInFlight=false;
let observerInstalled=false;
let activeObserver=null;
export function drawPagination(){
  const nav=$("pagination");
  if(!nav)return;
  nav.replaceChildren();
  const more=state.page<state.pages && state.pages>0;
  nav.hidden=!more;
  if(!more)return;
  const button=element("button","Tải thêm sản phẩm","load-more-button");
  button.type="button";
  button.id="load-more";
  button.setAttribute("aria-label","Tải thêm sản phẩm của trang tiếp theo");
  button.addEventListener("click",()=>loadNextPage());
  nav.appendChild(button);
}
export function loadNextPage(){
  if(pageInFlight||state.loading||!state.pages||state.page>=state.pages)return;
  return loadPage(state.page+1,{append:true});
}
export function setupInfiniteScroll(){
  if(observerInstalled)return;
  observerInstalled=true;
  const marker=$("scroll-sentinel");
  if(!marker)return;
  if(typeof IntersectionObserver==="function"){
    activeObserver=new IntersectionObserver(entries=>{
      if(entries.some(item=>item.isIntersecting))loadNextPage();
    },{rootMargin:"0px 0px 520px 0px",threshold:0});
    activeObserver.observe(marker);
  }else{
    window.addEventListener("scroll",()=>{
      if(marker.getBoundingClientRect().top<window.innerHeight+520)loadNextPage();
    },{passive:true});
  }
}
export async function loadPage(requestedPage=1,{append=false}={}){
  if(append && (pageInFlight||state.loading||requestedPage!==state.page+1||state.page>=state.pages))return;
  const requestId=++activePageRequest;
  const indicator=$("page-loading");
  if(indicator)indicator.hidden=false;
  pageInFlight=true;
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
    // When the catalog changes between requests, avoid joining two different
    // snapshots and showing duplicate or missing offers.
    if(append && (data.page!==requestedPage||data.total!==state.total||
      (state.catalogRevision && data.catalogRevision!==state.catalogRevision))){
      await loadPage(1);
      return;
    }
    const previousVisible=append ? filteredProducts().length : 0;
    state.items=append ? state.items.concat(data.offers) : data.offers;
    state.sourceCounts=data.sourceCounts||{};
    state.summary=data.summary||{};
    state.total=data.total||0;
    state.catalogRevision=data.catalogRevision||"";
    state.page=data.page||1;
    state.pages=data.pages||0;
    state.completedStores=data.readyStores||0;
    state.loading=false;
    updateMetrics();
    render(loadPage,{append,previousVisible});
    drawPagination();
    const update=data.updatedAt;
    $("updated").textContent=update?"CẬP NHẬT: "+formatDate(update):"CHƯA CÓ BẢN LƯU";
  }catch(error){
    if(requestId!==activePageRequest)return;
    state.loading=false;
    $("status").textContent="Không tải được danh sách sản phẩm: "+error.message;
    if(!state.items.length)
      $("grid").replaceChildren(element("div","Không lấy được danh mục đã lưu.","blank"));
  }finally{
    if(requestId===activePageRequest){
      pageInFlight=false;
      if(indicator)indicator.hidden=true;
    }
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