import { $, state } from "./state.js";
import { element } from "./helpers.js";
import { products, filteredProducts } from "./products.js";
import { drawSources, drawAuxFilters, drawActiveChips } from "./filters.js";
import { drawCard } from "./cards.js";

/* RENDER */

export function render(loadPage) {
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

  document.querySelectorAll(".navigation [data-category]").forEach(link=>{
    const active=link.dataset.category===state.category;
    link.classList.toggle("is-active",active);
    if(active)link.setAttribute("aria-current","page");
    else link.removeAttribute("aria-current");
  });

  drawSources(loadPage);
  drawAuxFilters(loadPage);
  drawActiveChips(loadPage);

  if(state.loading)return;

  const items = filteredProducts();

  const first=items.length?(state.page-1)*20+1:0;
  const last=items.length?(state.page-1)*20+items.length:0;
  $("result-count").textContent =
    first+"–"+last+" / "+state.total+" kết quả";

  $("status").textContent =
    "Trang " + state.page + "/" + Math.max(1,state.pages) +
    " · " + items.length + " sản phẩm" +
    " · Dữ liệu từ " + state.completedStores + "/6 nguồn";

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

  const reduceMotion=typeof matchMedia==="function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches;
  let revealIndex=0;
  for (const item of items) {
    const card=drawCard(item);
    if(!reduceMotion){
      card.classList.add("fg-card-enter");
      card.style.setProperty("--fg-card-delay",Math.min(revealIndex,7)*32+"ms");
    }
    fragment.appendChild(card);
    revealIndex++;
  }

  grid.appendChild(fragment);
}

export function updateMetrics() {
  const m=state.summary||{};
  // The indexed totals can grow as new deals are discovered.
  const count=value=>new Intl.NumberFormat("vi-VN").format(Math.max(0,Number(value)||0))+"+";
  $("stat-free").textContent=count(m.free);
  $("stat-sale").textContent=count(m.sale);
  $("stat-demo").textContent=count(m.demo);
  $("stat-asset").textContent=count(m.asset);
}
