(function () {
"use strict";

const $ = id => document.getElementById(id);

const NAMES = {
  STEAM: "Steam",
  STEAM_FTK: "Steam",
  EPIC: "Epic Games",
  GOG: "GOG",
  ITCH: "itch.io",
  UNITY: "Unity Asset Store",
  FAB: "Fab"
};

const SOURCES = [
  ["ALL", "Tất cả cửa hàng"],
  ["STEAM", "Steam"],
  ["EPIC", "Epic Games"],
  ["GOG", "GOG"],
  ["ITCH", "itch.io"],
  ["UNITY", "Unity Asset Store"],
  ["FAB", "Fab"]
];

const CATEGORIES = [
  "ALL",
  "FREE",
  "SALE100",
  "SALE",
  "DEMO",
  "ASSET",
  "COUPON"
];

const TYPES = [["ALL","Tất cả"],["GAME","Game"],["ASSET","Assets"]];
const DEALS = [
  ["ALL","Mọi mức giá"],
  ["FREE","Miễn phí (không giảm)"],
  ["SALE100","Giảm 100%"],
  ["SALE","Giảm từ 1–99%"],
  ["COUPON","Ưu đãi có mã"],
  ["DEMO","Bản chơi thử"]
];

const state = {
  items: [],
  category: "ALL",
  source: "ALL",
  productType: "ALL",
  deal: "ALL",
  highOnly: false,
  endingOnly: false,
  loading: true,
  query: "",
  sort: "latest",
  errors: [],
  completedStores: 0,
  storeStatuses: {},
  page: 1,
  pages: 0,
  total: 0,
  sourceCounts: {},
  summary: {}
};

const completed = new Set();

/* HELPERS */

function element(tag, text, className) {
  const node = document.createElement(tag);

  if (text !== undefined) {
    node.textContent = text;
  }

  if (className) {
    node.className = className;
  }

  return node;
}

function searchKey(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function time(value) {
  const result = Date.parse(value);

  return Number.isFinite(result)
    ? result
    : NaN;
}

function formatDate(value) {
  const result = time(value);

  if (!Number.isFinite(result)) {
    return "Chưa xác minh";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(result);
}

function source(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}


/* TÁCH MIỄN PHÍ THÔNG THƯỜNG VÀ ƯU ĐÃI 100%.
 * Chỉ đánh dấu giảm 100% khi có giá gốc dương được xác nhận.
 * Sản phẩm vốn miễn phí hoặc thiếu giá gốc không được tự gán mức giảm. */
function isZeroPrice(text){
  const value=String(text||"").trim().toLowerCase();
  if(value==="miễn phí"||value==="free")return true;
  const digits=value.replaceAll(" ","").replaceAll(",","").replaceAll(".","")
    .replaceAll("₫","").replaceAll("đ","").replaceAll("$","")
    .replaceAll("vnd","").replaceAll("usd","").replaceAll("us","")
    .replaceAll("€","").replaceAll("£","");
  return digits.length>0 && /^0+$/.test(digits);
}
function hasOriginalPrice(text){
  const price=String(text||"").trim();
  return /[1-9]/.test(price)&&!/chưa|không có|xem tại/i.test(price);
}
function offerDeal(item){
  if(item.dealType==="DEMO"||item.category==="DEMO")return "DEMO";
  if(item.dealType==="SALE100"&&isZeroPrice(item.price)&&hasOriginalPrice(item.oldPrice))return "SALE100";
  if(item.dealType==="SALE"&&Number(item.discount)>0&&Number(item.discount)<100)return "SALE";
  if(item.dealType==="FREE"&&isZeroPrice(item.price))return "FREE";
  if(item.dealType==="COUPON" && item.coupon && /miễn phí với mã/i.test(item.price))return "COUPON";
  const free=isZeroPrice(item.price),old=hasOriginalPrice(item.oldPrice);
  if(free&&old&&!item.freePermanent&&Number(item.discount)>=99)return "SALE100";
  if(free)return "FREE";
  if(Number(item.discount)>0&&Number(item.discount)<100)return "SALE";
  return "OTHER";
}
function matchesTab(product){
  const offers=product.stores;
  switch(state.category){
    case "ALL":return true;
    case "FREE":return offers.some(x=>offerDeal(x)==="FREE");
    case "SALE100":return offers.some(x=>offerDeal(x)==="SALE100");
    case "SALE":return offers.some(x=>offerDeal(x)==="SALE");
    case "COUPON":return offers.some(x=>offerDeal(x)==="COUPON");
    case "DEMO":return offers.some(x=>offerDeal(x)==="DEMO");
    case "ASSET":return product.category==="ASSET";
    default:return false;
  }
}
function matchesFilters(product,{ignoreSource=false,ignoreDeal=false}={}){
  if(!matchesTab(product))return false;
  if(state.productType==="ASSET" && product.category!=="ASSET")return false;
  if(state.productType==="GAME" && product.category==="ASSET")return false;
  const offers=product.stores.filter(item=>ignoreSource||state.source==="ALL"||source(item.source)===state.source);
  if(!offers.length)return false;
  if(!ignoreDeal && state.deal!=="ALL" && !offers.some(item=>offerDeal(item)===state.deal))return false;
  if(state.highOnly && !offers.some(item=>item.confidence==="HIGH"))return false;
  if(state.endingOnly && !offers.some(item=>{const end=time(item.endsAt);
     return Number.isFinite(end)&&end>Date.now()&&end-Date.now()<48*3600000;
  }))return false;
  if(state.query){const searchable=searchKey(product.title+" "+offers.map(x=>(NAMES[x.source]||x.source)).join(" "));
    if(!searchable.includes(state.query))return false;
  }
  return true;
}

/* GROUP PRODUCTS */

function products() {
  const map = new Map();

  for (const item of state.items) {
    const key =
      item.category +
      "|" + offerDeal(item) +
      "|" +
      searchKey(item.title);

    if (!map.has(key)) {
      map.set(key, {
        ...item,
        stores: [item]
      });

      continue;
    }

    const group = map.get(key);

    if (
      !group.stores.some(
        offer =>
          source(offer.source) ===
          source(item.source)
      )
    ) {
      group.stores.push(item);
    }

    if (!group.image && item.image) {
      group.image = item.image;
    }
    if (!group.dealType && item.dealType) {
      group.dealType = item.dealType;
    }
  }

  return [...map.values()];
}

function visibleOffers(product) {
  return product.stores.filter(
    item =>
      state.source === "ALL" ||
      source(item.source) === state.source
  );
}

function filteredProducts() {
  const result=products().filter(product=>matchesFilters(product));
  const discount=product=>Math.max(0,...visibleOffers(product).map(offer=>Number(offer.discount)||0));
  const earliest=product=>Math.min(...visibleOffers(product).map(offer=>time(offer.endsAt)||Infinity));
  if(state.sort==="discount") result.sort((a,b)=>discount(b)-discount(a));
  else if(state.sort==="ending") result.sort((a,b)=>earliest(a)-earliest(b));
  else if(state.sort==="name") result.sort((a,b)=>a.title.localeCompare(b.title,"vi"));
  else result.sort((a,b)=>(time(b.firstSeen)||0)-(time(a.firstSeen)||0));
  return result;
}

/* NỀN TẢNG · LOẠI SẢN PHẨM · TÌNH TRẠNG ƯU ĐÃI */
function drawChoiceGroup(containerId,items,selected,change,counts=null){
  const container=$(containerId);
  if(!container)return;
  container.replaceChildren();
  for(const [key,label] of items){
    const button=element("button",undefined,"filter-item");
    button.type="button";
    button.setAttribute("aria-pressed",String(selected===key));
    button.appendChild(element("span",label));
    if(counts){button.appendChild(element("small",String(counts(key))));}
    button.addEventListener("click",()=>change(key));
    container.appendChild(button);
  }
}
function drawSources(){
  const counts=state.sourceCounts || {};
  drawChoiceGroup("source-filters",SOURCES,state.source,key=>{
    state.source=key;
    loadPage(1);
  },key=>counts[key]||0);
}
function drawAuxFilters(){
  drawChoiceGroup("kind-filters",TYPES,state.productType,key=>{
    state.productType=key;
    if(key==="GAME" && state.category==="ASSET")state.category="ALL";
    loadPage(1);
  });
  // Offer type is selected only through the horizontal category tabs.
}
function drawActiveChips(){
  const box=$("active-filters");if(!box)return;
  box.replaceChildren();
  const selections=[];
  if(state.source!=="ALL")selections.push(["Cửa hàng: "+(NAMES[state.source]||state.source),()=>{state.source="ALL"}]);
  if(state.productType!=="ALL")selections.push(["Loại: "+TYPES.find(x=>x[0]===state.productType)?.[1],()=>{state.productType="ALL"}]);
  if(state.deal!=="ALL")selections.push(["Ưu đãi: "+DEALS.find(x=>x[0]===state.deal)?.[1],()=>{state.deal="ALL"}]);
  if(state.highOnly)selections.push(["Đã xác minh",()=>{state.highOnly=false;$("high-only").checked=false}]);
  if(state.endingOnly)selections.push(["Hết hạn 48 giờ",()=>{state.endingOnly=false;$("ending-only").checked=false}]);
  for(const [label,remove] of selections){
    const chip=element("button",undefined,"filter-chip");chip.type="button";
    chip.appendChild(element("span",label));chip.appendChild(element("b","×"));
    chip.setAttribute("aria-label","Xóa bộ lọc "+label);
    chip.addEventListener("click",()=>{remove();loadPage(1)});box.appendChild(chip);
  }
}

/* PRODUCT IMAGE LOADER */

function posterImage(container, product) {
  const placeholder = element(
    "div",
    undefined,
    "placeholder"
  );

  placeholder.appendChild(
    element(
      "small",
      product.category +
      " / " +
      (
        NAMES[product.source] ||
        product.source
      )
    )
  );

  placeholder.appendChild(
    element(
      "b",
      product.title
    )
  );

  placeholder.appendChild(
    element(
      "small",
      "ĐANG TẢI ẢNH"
    )
  );

  container.appendChild(placeholder);

  const candidates = [];

  for (const offer of product.stores) {
    if (offer.image) {
      const proxy = new URL(
        "/api/image",
        location.origin
      );

      proxy.searchParams.set(
        "source",
        offer.source
      );

      proxy.searchParams.set(
        "url",
        offer.image
      );

      candidates.push(
        proxy.href,
        offer.image
      );
    }

    // Do not crawl the source again for a missing cover on page open.
    // /api/poster remains available for explicit detail requests.

    if (
      source(offer.source) === "STEAM"
    ) {
      const match = offer.url.match(
        /\/app\/(\d+)/
      );

      if (match) {
        candidates.push(
          "https://shared.fastly.steamstatic.com/" +
          "store_item_assets/steam/apps/" +
          match[1] +
          "/header.jpg"
        );
      }
    }
  }

  const urls = [...new Set(candidates)];

  let index = 0;

  function next() {
    if (!container.isConnected) return;

    if (index >= urls.length) {
      placeholder.lastChild.textContent =
        "CHƯA LẤY ĐƯỢC ẢNH CHÍNH THỨC";

      return;
    }

    const image = new Image();

    image.alt =
      "Ảnh " + product.title;

    image.decoding = "async";
    image.loading = "eager";
    image.referrerPolicy = "no-referrer";

    image.onload = () => {
      if (!container.isConnected) return;

      if (image.naturalWidth <= 0) {
        next();
        return;
      }

      const badge = container.querySelector(
        ".ribbon"
      );

      container.replaceChildren(image);

      if (badge) {
        container.appendChild(badge);
      }
    };

    image.onerror = next;

    image.src = urls[index++];
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      entries => {
        if (
          entries.some(
            entry => entry.isIntersecting
          )
        ) {
          observer.disconnect();
          next();
        }
      },
      {
        rootMargin: "380px"
      }
    );

    observer.observe(container);
  } else {
    next();
  }
}

/* DETAILS QUEUE */

const jobs = [];
let activeJobs = 0;

function processQueue() {
  while (
    activeJobs < 3 &&
    jobs.length
  ) {
    activeJobs++;

    Promise.resolve()
      .then(jobs.shift())
      .catch(() => {})
      .finally(() => {
        activeJobs--;
        processQueue();
      });
  }
}

function lookupDetails(product, card) {
  if (
    !["FREE", "ASSET"].includes(
      product.category
    )
  ) {
    return;
  }

  const missing = product.stores.filter(
    offer => {
      const key =
        offer.id +
        "|" +
        offer.url;

      return (
        !completed.has(key) &&
        (
          !offer.image ||
          !offer.oldPrice ||
          (
            offer.source === "UNITY" &&
            offer.url.includes("publisher-sale")
          )
        )
      );
    }
  );

  if (!missing.length) return;

  Promise.all(
    missing.map(
      offer => {
        completed.add(
          offer.id +
          "|" +
          offer.url
        );

        return new Promise(
          resolve => {
            jobs.push(
              async () => {
                try {
                  const url = new URL(
                    "/api/details",
                    location.origin
                  );

                  url.searchParams.set(
                    "source",
                    offer.source
                  );

                  url.searchParams.set(
                    "url",
                    offer.url
                  );

                  url.searchParams.set(
                    "title",
                    offer.title
                  );

                  const response = await fetch(
                    url.href
                  );

                  const data =
                    await response.json();

                  if (data.ok) {
                    if (data.image) {
                      offer.image = data.image;
                    }

                    if (data.oldPrice) {
                      offer.oldPrice = data.oldPrice;
                    }

                    if (data.endsAt) {
                      offer.endsAt = data.endsAt;
                    }

                    if (
                      data.url &&
                      data.url.startsWith("https://")
                    ) {
                      offer.url = data.url;
                    }
                  }
                } catch {}

                resolve();
              }
            );

            processQueue();
          }
        );
      }
    )
  ).then(
    () => {
      if (card.isConnected) {
        card.replaceWith(
          drawCard(product)
        );
      }
    }
  );
}

/* CARD COMPONENT */

function detail(container, name, value) {
  const row = element("div");

  row.appendChild(
    element("dt", name)
  );

  row.appendChild(
    element("dd", value)
  );

  container.appendChild(row);
}

function drawCard(product) {
  const offers = visibleOffers(product);

  const first = offers[0] || product;

  const card = element(
    "article",
    undefined,
    "card"
  );

  const poster = element(
    "div",
    undefined,
    "poster"
  );

  posterImage(poster, product);

  let badge = "MIỄN PHÍ";

  const listedDeal = offerDeal(first);
  if (listedDeal === "SALE100") badge = "GIẢM 100%";
  else if (listedDeal === "SALE") badge = "-" + product.discount + "%";
  else if (listedDeal === "COUPON") badge = "ASSET TẶNG CÓ MÃ";
  else if (product.category === "DEMO") badge = "BẢN DEMO";
  else if (product.category === "ASSET") badge = "ASSET MIỄN PHÍ";

  poster.appendChild(
    element(
      "span",
      badge,
      "ribbon"
    )
  );

  card.appendChild(poster);

  const body = element(
    "div",
    undefined,
    "card-body"
  );

  const kicker = element(
    "div",
    undefined,
    "card-kicker"
  );

  kicker.appendChild(
    element(
      "span",
      listedDeal === "COUPON" ? "PUBLISHER GIVEAWAY"
        : listedDeal === "SALE100" ? "ƯU ĐÃI 100%"
        : listedDeal === "SALE" ? (product.category === "ASSET" ? "ASSET SALE" : "GAME SALE")
        : product.category === "DEMO" ? "CHƠI THỬ"
        : product.category === "ASSET" ? "ASSET"
        : "GAME MIỄN PHÍ"
    )
  );

  kicker.appendChild(
    element(
      "span",
      offers
        .map(
          item =>
            NAMES[item.source] ||
            item.source
        )
        .join(" · "),
      "store-name"
    )
  );

  body.appendChild(kicker);

  body.appendChild(
    element(
      "h3",
      product.title
    )
  );

  const storeList = element(
    "div",
    undefined,
    "store-list"
  );

  for (const offer of offers) {
    storeList.appendChild(
      element(
        "span",
        NAMES[offer.source] ||
          offer.source,
        "store-tag"
      )
    );
  }

  body.appendChild(storeList);

  const priceInfo = element(
    "div",
    undefined,
    "price-info"
  );

  const old = element("div");
  const current = element("div");

  old.appendChild(
    element(
      "small",
      product.category === "DEMO"
        ? "LOẠI SẢN PHẨM"
        : "GIÁ GỐC",
      "tiny"
    )
  );

  old.appendChild(
    element(
      "span",
      product.category === "DEMO"
        ? "Bản chơi thử"
        : first.oldPrice ||
          ((product.category === "FREE" || product.category === "ASSET") && first.dealType !== "SALE"
            ? "Không có giá gốc niêm yết" : "Chưa có dữ liệu"),
      first.oldPrice
        ? "old-price"
        : "unknown"
    )
  );

  current.appendChild(
    element(
      "small",
      listedDeal === "SALE" || listedDeal === "SALE100" ? "GIÁ ƯU ĐÃI" : "GIÁ",
      "tiny"
    )
  );

  current.appendChild(
    element(
      "strong",
      product.category === "DEMO"
        ? "Miễn phí"
        : first.price ||
          (first.dealType === "SALE" ? "Chưa có dữ liệu" : "Miễn phí"),
      "new-price" +
        (
          (listedDeal === "SALE" || listedDeal === "SALE100")
            ? " sale-price"
            : ""
        )
    )
  );

  priceInfo.appendChild(old);
  priceInfo.appendChild(current);

  body.appendChild(priceInfo);

  const metadata = element(
    "dl",
    undefined,
    "meta"
  );

  detail(
    metadata,
    "Nguồn",
    offers
      .map(
        offer =>
          NAMES[offer.source] ||
          offer.source
      )
      .join(" · ")
  );

  if (listedDeal === "SALE" || listedDeal === "SALE100") {
    detail(metadata,"Mức giảm", "-" + (listedDeal === "SALE100" ? "100" : product.discount) + "%");
  }

  if (product.category === "DEMO") {
    detail(
      metadata,
      "Phân loại",
      "Demo (không phải game đầy đủ)"
    );
  }

  if (first.endsAt) {
    detail(
      metadata,
      "Hạn nhận",
      formatDate(first.endsAt)
    );
  } else if (
    product.category === "FREE" ||
    product.category === "ASSET"
  ) {
    detail(
      metadata,
      "Hạn nhận",
      "Chưa xác minh"
    );
  }

  body.appendChild(metadata);

  for (const offer of offers) {
    if (offer.coupon) {
      body.appendChild(
        element(
          "div",
          "Mã " +
            (
              NAMES[offer.source] ||
              offer.source
            ) +
            ": " +
            offer.coupon,
          "coupon"
        )
      );
    }
  }

  const links = element(
    "div",
    undefined,
    "links"
  );

  for (const offer of offers) {
    const link = element(
      "a",
      undefined,
      "buy" +
        (
          offers.length > 1
            ? " other"
            : ""
        )
    );

    link.href = offer.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    let action =
      "NHẬN TẠI ";

    if (listedDeal === "SALE") {
      action = "XEM GIÁ TẠI ";
    }

    if (product.category === "DEMO") {
      action = "CHƠI THỬ TRÊN ";
    }

    link.appendChild(
      element(
        "span",
        action +
          (
            NAMES[offer.source] ||
            offer.source
          ).toUpperCase()
      )
    );

    link.appendChild(
      element("span", "↗")
    );

    links.appendChild(link);
  }

  body.appendChild(links);
  card.appendChild(body);

  // No bulk detail rescans when opening the website. Enrich only on interaction.
  card.addEventListener("mouseenter",()=>lookupDetails(product,card),{once:true});
  card.addEventListener("focusin",()=>lookupDetails(product,card),{once:true});

  return card;
}

/* RENDER */

function render() {
  document.querySelectorAll(
    ".tab"
  ).forEach(
    button =>
      button.setAttribute(
        "aria-pressed",
        String(
          button.dataset.category ===
          state.category
        )
      )
  );

  drawSources();
  drawAuxFilters();
  drawActiveChips();

  if(state.loading)return;

  const items = filteredProducts();

  $("result-count").textContent =
    state.total + " kết quả · Trang " + state.page + "/" + Math.max(1,state.pages);

  $("status").textContent =
    "Hiển thị " + items.length + " / " + state.total + " sản phẩm" +
    " · Đã có dữ liệu từ " + state.completedStores + "/6 nguồn";

  const grid = $("grid");
  grid.replaceChildren();

  if (!items.length) {
    const empty = element(
      "div",
      undefined,
      "blank"
    );

    empty.appendChild(
      element(
        "h3",
        "Không có sản phẩm phù hợp với bộ lọc"
      )
    );

    empty.appendChild(
      element(
        "p",
        "Chọn Mọi mức giá hoặc bỏ điều kiện đang chọn ở cột bên trái."
      )
    );

    grid.appendChild(empty);
    return;
  }

  const fragment =
    document.createDocumentFragment();

  for (const item of items) {
    fragment.appendChild(
      drawCard(item)
    );
  }

  grid.appendChild(fragment);
}

function updateMetrics() {
  const all=products();
  const m=state.summary||{};
  $("stat-free").textContent=String(m.free||0);
  $("stat-sale").textContent=String(m.sale||0);
  $("stat-demo").textContent=String(m.demo||0);
  $("stat-asset").textContent=String(m.asset||0);
}

function setCategory(category, updateURL) {
  if (
    !CATEGORIES.includes(category)
  ) {
    return;
  }

  state.category = category;
  state.deal = "ALL";
  if(category==="ASSET")state.productType="ASSET";
  else if(category==="DEMO")state.productType="GAME";
  else if(category==="ALL")state.productType="ALL";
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
  new URLSearchParams(
    location.search
  ).get("category");

if (
  CATEGORIES.includes(
    String(
      requestedCategory || ""
    ).toUpperCase()
  )
) {
  state.category =
    requestedCategory.toUpperCase();
}

/* QUÉT TỪNG NGUỒN — TIẾN ĐỘ THẬT, KHÔNG HIỆN DÒNG ĐẾM TRÙNG */
const SCAN_STORES=["STEAM","EPIC","GOG","ITCH","UNITY","FAB"];
function setupStoreProgress(){
  const host=$("scan-stores");host.replaceChildren();
  for(const store of SCAN_STORES){
    const row=element("div",undefined,"scan-store-row");row.id="scan-store-"+store;
    row.appendChild(element("strong",NAMES[store]||store));
    row.appendChild(element("span","Đang chờ","scan-store-state"));
    host.appendChild(row);
  }
}
function markStore(store,phase){
  const row=$("scan-store-"+store);if(!row)return;
  row.dataset.phase=phase;
  row.querySelector(".scan-store-state").textContent=phase==="ok"?"Đã cập nhật":
    phase==="error"?"Cần kiểm tra":phase==="loading"?"Đang kiểm tra…":"Đang chờ";
}
function showSkeletons(){
  const grid=$("grid");grid.replaceChildren();
  for(let i=0;i<6;i++){
    const card=element("div",undefined,"skeleton-card");card.setAttribute("aria-hidden","true");
    card.appendChild(element("div",undefined,"skeleton-poster"));
    const body=element("div",undefined,"skeleton-body");
    for(const size of ["short","","medium"])body.appendChild(element("div",undefined,"skeleton-line "+size));
    card.appendChild(body);grid.appendChild(card);
  }
}
function updateScan(done,total,store){
  const pct=Math.round(done/total*100);
  $("scan-count").textContent=done+"/"+total+" cửa hàng";
  $("scan-percent").textContent=pct+"%";
  $("scan-progress").style.width=pct+"%";
  $("scan-message").textContent=done===total?"Đang tổng hợp và phân loại ưu đãi…":
    (store?"Vừa kiểm tra "+(NAMES[store]||store)+". Đang tiếp tục tìm những sản phẩm khác.":
     "Đang đối chiếu giá, thời hạn và liên kết sản phẩm tại các cửa hàng.");
  $("status").textContent="Đang cập nhật danh mục";
}
function showSourceHealth(){
  const panel=$("source-health"), list=$("source-health-list");
  panel.hidden=!state.errors.length;list.replaceChildren();
  if(!state.errors.length)return;
  for(const issue of state.errors){
    const label=(NAMES[issue.source]||issue.source||"Nguồn tổng hợp")+
      (issue.feed?" / "+issue.feed:"");
    list.appendChild(element("li",label+": "+issue.message));
  }
}
let activePageRequest = 0;
let debounceSearch = null;
function schedulePageLoad(){
  clearTimeout(debounceSearch);
  debounceSearch=setTimeout(()=>loadPage(1),300);
}
function drawPagination(){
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
async function loadPage(requestedPage=1,{quiet=false}={}){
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
    state.errors=data.warnings||[];
    state.loading=false;
    updateMetrics();render();drawPagination();showSourceHealth();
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
async function load({refresh=false}={}){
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

function uniqueUIOffers(items){
  const map=new Map();
  for(const item of items){
    const key=item.source+"|"+item.category+"|"+item.dealType+"|"+item.url;
    map.set(key,item);
  }
  return [...map.values()];
}
$("refresh-sources")?.addEventListener("click",()=>load({refresh:true}));

load();

})();
