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

export function updateMetrics() {
  const all=products();
  const m=state.summary||{};
  $("stat-free").textContent=String(m.free||0);
  $("stat-sale").textContent=String(m.sale||0);
  $("stat-demo").textContent=String(m.demo||0);
  $("stat-asset").textContent=String(m.asset||0);
}
