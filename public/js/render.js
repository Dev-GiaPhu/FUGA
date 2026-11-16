import { $, state } from "./state.js";
import { element } from "./helpers.js";
import { products, filteredProducts } from "./products.js";
import { drawSources, drawAuxFilters, drawActiveChips } from "./filters.js";
import { drawCard } from "./cards.js";

/* RENDER */

export function render(loadPage,{append=false,previousVisible=0}={}) {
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

  $("result-count").textContent =
    items.length + " / " + state.total + " kết quả";

  $("status").textContent =
    "Đã tải " + items.length + " / " + state.total + " sản phẩm" +
    " · Đã có dữ liệu từ " + state.completedStores + "/6 nguồn";

  const grid = $("grid");
  if(!append||previousVisible>items.length)grid.replaceChildren();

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

  for (const item of (append&&previousVisible<=items.length?items.slice(previousVisible):items)) {
    fragment.appendChild(drawCard(item));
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
