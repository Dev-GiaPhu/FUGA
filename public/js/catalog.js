import { $, NAMES, state, SCAN_STORES } from "./state.js";
import { element, formatDate } from "./helpers.js";
import { render, updateMetrics } from "./render.js";
import { filteredProducts } from "./products.js";
import { beginCatalogFeedback, finishCatalogFeedback } from "./feedback.js";

let activePageRequest = 0;
let debounceSearch = null;
let activeFetchController=null;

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
  // Invalidate any older search result as soon as the user types, not
  // 300ms later when the network request is made.
  ++activePageRequest;
  activeFetchController?.abort();
  activeFetchController=null;
  pageInFlight=false;
  const indicator=$("page-loading");
  if(indicator)indicator.hidden=true;
  beginCatalogFeedback("Đang chuẩn bị kết quả tìm kiếm…",$("search"),
    ()=>loadPage(1,{trigger:$("search")}));
  debounceSearch=setTimeout(()=>loadPage(1,{trigger:$("search")}),300);
}
/* Real pagination: each page replaces the 20 cards already displayed.
 * No IntersectionObserver, scroll sentinel, auto-prefetch, or ever-growing DOM.
 * Only clicking a pagination control requests another saved-catalog page.
 * External storefronts are refreshed solely by the existing cron/admin jobs.
 */
let pageInFlight=false;

function pageButton(label,page,{current=false,disabled=false,kind=""}={}){
  const button=element("button",label,"pagination-button"+(kind?" "+kind:""));
  button.type="button";
  button.disabled=disabled||current;
  if(current)button.setAttribute("aria-current","page");
  button.setAttribute("aria-label",current?"Trang "+page+" (hiện tại)":"Đi tới trang "+page);
  if(!button.disabled)button.addEventListener("click",()=>loadPage(page,{navigate:true,trigger:button}));
  return button;
}

export function drawPagination(){
  const nav=$("pagination");
  if(!nav)return;
  nav.replaceChildren();
  nav.hidden=state.pages<=1;
  if(nav.hidden)return;

  nav.appendChild(pageButton("‹ Trước",state.page-1,{
    disabled:state.page<=1,kind:"pagination-prev"
  }));
  // Always show first/last, the current page and its nearest neighbors.
  // Collapse distant ranges so a catalog of thousands of offers stays compact.
  const pages=[...new Set([1,state.pages,state.page-1,state.page,state.page+1]
    .filter(n=>n>=1&&n<=state.pages))].sort((a,b)=>a-b);
  let previous=0;
  for(const page of pages){
    if(previous&&page-previous>1){
      const gap=element("span","…","pagination-ellipsis");
      gap.setAttribute("aria-hidden","true");
      nav.appendChild(gap);
    }
    nav.appendChild(pageButton(String(page),page,{current:page===state.page}));
    previous=page;
  }
  nav.appendChild(pageButton("Tiếp ›",state.page+1,{
    disabled:state.page>=state.pages,kind:"pagination-next"
  }));
  const note=element("span","Trang "+state.page+" / "+state.pages,"pagination-note");
  note.setAttribute("aria-live","polite");
  nav.appendChild(note);
}

function setPageURL(page){
  const url=new URL(location.href);
  if(page>1)url.searchParams.set("page",String(page));
  else url.searchParams.delete("page");
  history.replaceState({},"",url.pathname+url.search+url.hash);
}

export function loadNextPage(){
  if(pageInFlight||state.page>=state.pages)return;
  return loadPage(state.page+1,{navigate:true});
}

export async function loadPage(requestedPage=1,{navigate=false,trigger=null}={}){
  const page=Math.max(1,Math.min(100000,Math.floor(Number(requestedPage)||1)));
  if(navigate&&(state.pages<=0||page>state.pages||(page===state.page&&!pageInFlight)))return;
  // Newest selection wins; another click is allowed even while loading.
  clearTimeout(debounceSearch);
  debounceSearch=null;
  activeFetchController?.abort();
  const controller=new AbortController();
  activeFetchController=controller;
  const requestId=++activePageRequest;
  const message=navigate?"Đang mở trang "+page+"…":
    trigger?.id==="search"?"Đang tìm kiếm sản phẩm…":
    trigger?.id==="sort"?"Đang sắp xếp sản phẩm…":
    "Đang cập nhật danh sách sản phẩm…";
  const feedbackToken=beginCatalogFeedback(message,trigger,
    ()=>loadPage(page,{navigate,trigger}));
  const indicator=$("page-loading");
  if(indicator)indicator.hidden=false;
  pageInFlight=true;

  const url=new URL("/api/catalog-page",location.origin);
  for(const [key,value] of Object.entries({
    category:state.category,source:state.source,productType:state.productType,
    sort:state.sort,page:String(page),pageSize:"20",
    q:state.query,verified:state.highOnly?"1":"0",ending:state.endingOnly?"1":"0"
  }))url.searchParams.set(key,value);
  try{
    const response=await fetch(url.href,{cache:"no-store",signal:controller.signal});
    if(!response.ok)throw new Error("HTTP "+response.status);
    const data=await response.json();
    if(!data.ok||!Array.isArray(data.offers))throw new Error(data.error||"Dữ liệu không hợp lệ");
    if(requestId!==activePageRequest)return;
    // The API returns up to 20 grouped cards (some cards have multiple
    // vendor offers). Never append earlier pages to state.items.
    if(!Number.isInteger(data.page)||data.page<1||data.pageSize>20)
      throw new Error("Phân trang không hợp lệ");
    state.items=data.offers;
    state.sourceCounts=data.sourceCounts||{};
    state.summary=data.summary||{};
    state.total=data.total||0;
    state.catalogRevision=data.catalogRevision||"";
    state.page=data.page;
    state.pages=data.pages||0;
    state.completedStores=data.readyStores||0;
    state.loading=false;
    updateMetrics();
    render(loadPage);
    drawPagination();
    setPageURL(state.page);
    const update=data.updatedAt;
    $("updated").textContent=update?"DỮ LIỆU MỚI NHẤT: "+formatDate(update):"CHƯA CÓ BẢN LƯU";
    finishCatalogFeedback(feedbackToken);
    if(navigate){
      // Put the visitor at the start of the new 20-card page instead of
      // leaving them at the footer or automatically fetching another page.
      $("grid")?.scrollIntoView?.({behavior:"auto",block:"start"});
    }
  }catch(error){
    if(requestId!==activePageRequest)return;
    state.loading=false;
    finishCatalogFeedback(feedbackToken,{error:"Bạn có thể nhấn Thử lại."});
    $("status").textContent="Không tải được trang sản phẩm: "+error.message;
    if(!state.items.length)
      $("grid").replaceChildren(element("div","Không lấy được danh mục đã lưu.","blank"));
  }finally{
    if(requestId===activePageRequest){
      pageInFlight=false;
      if(activeFetchController===controller)activeFetchController=null;
      if(indicator)indicator.hidden=true;
    }
  }
}
export async function load({refresh=false}={}){
  if(!refresh){
    beginCatalogFeedback("Đang kết nối danh mục sản phẩm…",null,
      ()=>loadPage(1));
    // Normal visitors read stored data only; no source crawler is called.
    const status=await fetch("/api/catalog-status",{cache:"no-store"}).then(r=>r.json()).catch(()=>null);
    if((status?.readyStores||0)===0){
      const loading=$("scan-loading");loading.hidden=false;
      setupStoreProgress();updateScan(0,6,"");
      $("scan-message").textContent="Danh mục chưa được cập nhật. Quản trị viên cần bấm Cập nhật nguồn để tạo bản lưu đầu tiên.";
    }else $("scan-loading").hidden=true;
    state.loading=false;
    const initial=Number(new URL(location.href).searchParams.get("page"));
    const initialPage=Number.isInteger(initial)&&initial>0?Math.min(100000,initial):1;
    await loadPage(initialPage);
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