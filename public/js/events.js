import { $, CATEGORIES, state } from "./state.js";
import { searchKey } from "./helpers.js";
import { loadPage, schedulePageLoad, load } from "./catalog.js";

export function setCategory(category, updateURL, trigger=null) {
  if(category==="COUPON") category="SALE100"; // Old bookmarked links.
  if (
    !CATEGORIES.includes(category)
  ) {
    return;
  }

  state.category = category;
  state.deal = "ALL";
  // Reflect selection on click instead of waiting for the fetch to finish.
  document.querySelectorAll(".tab").forEach(button=>{
    button.setAttribute("aria-pressed",String(button.dataset.category===category));
  });
  document.querySelectorAll(".navigation [data-category]").forEach(link=>{
    const active=link.dataset.category===category;
    link.classList.toggle("is-active",active);
    if(active)link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });
  // Keep Game/Asset filters while navigating discounts. Demo is only shown
  // in the "Tất cả" view, so reset that filter on an incompatible tab.
  if(category!=="ALL"&&state.productType==="DEMO"){
    state.productType="ALL";
  }
  loadPage(1,{trigger});

  if (updateURL) {
    const url = new URL(
      location.href
    );

    if (category === "ALL") {
      url.searchParams.delete(
        "category"
      );
    } else {
      url.searchParams.set(
        "category",
        category
      );
    }

    if(state.productType==="ALL")url.searchParams.delete("type");
    history.replaceState(
      {},
      "",
      url.pathname +
        url.search +
        url.hash
    );
  }
}


/* EVENTS */

document.querySelectorAll(
  "[data-category]"
).forEach(
  button =>
    button.addEventListener(
      "click",
      () =>
        setCategory(
          button.dataset.category,
          true,
          button
        )
    )
);

$("search").addEventListener(
  "input",
  event => {
    state.query = searchKey(
      event.target.value
    );

    schedulePageLoad();
  }
);

$("sort").addEventListener(
  "change",
  event => {
    state.sort = event.target.value;
    loadPage(1,{trigger:event.target});
  }
);

$("high-only").addEventListener(
  "change",
  event => {
    state.highOnly = event.target.checked;
    loadPage(1,{trigger:event.target});
  }
);

$("ending-only").addEventListener(
  "change",
  event => {
    state.endingOnly = event.target.checked;
    loadPage(1,{trigger:event.target});
  }
);

$("clear-filters").addEventListener(
  "click",
  event => {
    state.category = "ALL";
    state.source = "ALL";
    state.productType = "ALL";
    state.deal = "ALL";
    state.highOnly = false;
    state.endingOnly = false;
    state.query = "";
    state.sort = "latest";
    const url=new URL(location.href);
    url.searchParams.delete("category");
    url.searchParams.delete("type");
    history.replaceState({}, "",url.pathname+url.search+url.hash);

    $("search").value = "";
    $("sort").value = "latest";
    $("high-only").checked = false;
    $("ending-only").checked = false;

    loadPage(1,{trigger:event.currentTarget});
  }
);

/* HERO FADE */

const slides = [
  ...document.querySelectorAll(
    ".slide"
  )
];

const dots = [
  ...document.querySelectorAll(
    ".hero-nav button"
  )
];

let currentSlide = 0;

function showSlide(index) {
  currentSlide =
    (
      index +
      slides.length
    ) %
    slides.length;

  slides.forEach(
    (item, position) =>
      item.classList.toggle(
        "active",
        position === currentSlide
      )
  );

  dots.forEach(
    (item, position) =>
      item.classList.toggle(
        "active",
        position === currentSlide
      )
  );
}

dots.forEach(
  (button, index) => {
    button.addEventListener(
      "click",
      () => showSlide(index)
    );
  }
);

if (
  !matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches
) {
  setInterval(
    () => {
      if (!document.hidden) {
        showSlide(
          currentSlide + 1
        );
      }
    },
    6500
  );
}

/* CHẾ ĐỘ SÁNG / TỐI */
function setTheme(mode){
  const chosen=mode==="dark"?"dark":"light";
  document.documentElement.dataset.theme=chosen;
  document.querySelector?.('meta[name="theme-color"]')?.setAttribute("content",chosen==="dark"?"#101114":"#f5f2ef");
  const buttonTheme=$("theme-toggle");
  buttonTheme?.setAttribute("aria-pressed",String(chosen==="dark"));
  const caption=buttonTheme?.querySelector?.(".theme-caption");
  if(caption)caption.textContent=chosen==="dark"?"Giao diện tối":"Giao diện sáng";
  const button=$("theme-toggle");
  if(button)button.setAttribute("aria-label",chosen==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối");
  try{localStorage.setItem("fgua-theme",chosen)}catch{}
  if(typeof window!=="undefined")window.FGEcosystemTheme?.save(chosen);
}
$("theme-toggle")?.addEventListener("click",()=>{
  setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
});
setTheme(document.documentElement.dataset.theme||"light");

/* INITIAL CATEGORY / KIND — keep old DEMO and ASSET bookmarks working */
const initialParams=new URLSearchParams(location.search);
const requestedCategory=String(initialParams.get("category")||"").toUpperCase();
const requestedType=String(initialParams.get("type")||"").toUpperCase();
if(CATEGORIES.includes(requestedCategory))state.category=requestedCategory;
if(["GAME","DEMO","ASSET"].includes(requestedType))state.productType=requestedType;
if(["DEMO","ASSET"].includes(requestedCategory)){
  state.category="ALL";
  state.productType=requestedCategory;
  const url=new URL(location.href);
  url.searchParams.delete("category");
  url.searchParams.set("type",requestedCategory);
  history.replaceState({}, "",url.pathname+url.search+url.hash);
} else if(state.productType==="DEMO"&&state.category!=="ALL") {
  state.category="ALL";
  const url=new URL(location.href);
  url.searchParams.delete("category");
  history.replaceState({}, "",url.pathname+url.search+url.hash);
}
if(requestedCategory==="COUPON"){
  state.category="SALE100";
  const url=new URL(location.href);
  url.searchParams.set("category","SALE100");
  history.replaceState({}, "",url.pathname+url.search+url.hash);
}


$("refresh-sources")?.addEventListener("click",()=>load({refresh:true}));

/* HEADER SEARCH — same catalog input, no duplicate filtering implementation. */
function focusCatalogSearch(){
  const input=$("search");
  if(!input)return;
  input.scrollIntoView?.({behavior:"smooth",block:"center"});
  input.focus?.({preventScroll:true});
}
$("header-search")?.addEventListener("click",focusCatalogSearch);
document.addEventListener?.("keydown",event=>{
  const tag=event.target?.tagName?.toLowerCase?.()||"";
  const editing=tag==="input"||tag==="textarea"||tag==="select"||event.target?.isContentEditable;
  if((event.key==="/"&&!editing&&!event.altKey&&!event.ctrlKey&&!event.metaKey)||
     ((event.ctrlKey||event.metaKey)&&event.key?.toLowerCase?.()==="k")){
    event.preventDefault();
    focusCatalogSearch();
  }
});
