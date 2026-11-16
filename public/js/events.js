import { $, CATEGORIES, state } from "./state.js";
import { searchKey } from "./helpers.js";
import { loadPage, schedulePageLoad, load } from "./catalog.js";

export function setCategory(category, updateURL) {
  if(category==="COUPON") category="SALE100"; // Old bookmarked links.
  if (
    !CATEGORIES.includes(category)
  ) {
    return;
  }

  state.category = category;
  state.deal = "ALL";
  // Switching the top-level offer tab clears the previous product-kind filter.
  // Otherwise Asset → Sale keeps ASSET and silently hides all Game Sale results.
  if(category==="ASSET")state.productType="ASSET";
  else if(category==="DEMO")state.productType="GAME";
  else state.productType="ALL";
  loadPage(1);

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
          true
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
    loadPage(1);
  }
);

$("high-only").addEventListener(
  "change",
  event => {
    state.highOnly = event.target.checked;
    loadPage(1);
  }
);

$("ending-only").addEventListener(
  "change",
  event => {
    state.endingOnly = event.target.checked;
    loadPage(1);
  }
);

$("clear-filters").addEventListener(
  "click",
  () => {
    state.category = "ALL";
    state.source = "ALL";
    state.productType = "ALL";
    state.deal = "ALL";
    state.highOnly = false;
    state.endingOnly = false;
    state.query = "";
    state.sort = "latest";

    $("search").value = "";
    $("sort").value = "latest";
    $("high-only").checked = false;
    $("ending-only").checked = false;

    loadPage(1);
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
  const button=$("theme-toggle");
  if(button)button.setAttribute("aria-label",chosen==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối");
  try{localStorage.setItem("fgua-theme",chosen)}catch{}
}
$("theme-toggle")?.addEventListener("click",()=>{
  setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
});
setTheme(document.documentElement.dataset.theme||"light");

/* INITIAL CATEGORY */

const requestedCategory =
  new URLSearchParams(location.search).get("category");
const initialCategory = String(requestedCategory || "").toUpperCase();
if (CATEGORIES.includes(initialCategory)) state.category=initialCategory;
else if (initialCategory==="COUPON") {
  state.category="SALE100";
  const url=new URL(location.href);
  url.searchParams.set("category","SALE100");
  history.replaceState({}, "",url.pathname+url.search+url.hash);
}


$("refresh-sources")?.addEventListener("click",()=>load({refresh:true}));
