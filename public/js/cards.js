import { $, NAMES, state } from "./state.js";
import { element, formatDate, source, offerDeal, time } from "./helpers.js";
import { visibleOffers } from "./products.js";
import { posterImage, lookupDetails } from "./posters.js";

/* CARD COMPONENT */

export function detail(container, name, value) {
  const row = element("div");

  row.appendChild(
    element("dt", name)
  );

  row.appendChild(
    element("dd", value)
  );

  container.appendChild(row);
}

export function drawCard(product) {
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
  const displaySale100 = listedDeal === "SALE100" || listedDeal === "COUPON";
  if (displaySale100) badge = "GIẢM 100%";
  else if (listedDeal === "SALE") badge = "-" + product.discount + "%";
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
      displaySale100 ? "ƯU ĐÃI 100%"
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
          (listedDeal === "COUPON" ? "Chưa xác minh"
            : ((product.category === "FREE" || product.category === "ASSET") && first.dealType !== "SALE"
              ? "Không có giá gốc niêm yết" : "Chưa có dữ liệu")),
      first.oldPrice
        ? "old-price"
        : "unknown"
    )
  );

  current.appendChild(
    element(
      "small",
      listedDeal === "COUPON" ? "GIÁ KHI DÙNG MÃ"
        : listedDeal === "SALE" || displaySale100 ? "GIÁ ƯU ĐÃI" : "GIÁ",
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
          (listedDeal === "SALE" || displaySale100)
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

  if (listedDeal === "SALE" || displaySale100) {
    detail(metadata,"Mức giảm",displaySale100
      ? (first.coupon ? "100% khi áp dụng mã" : "100%")
      : "-" + product.discount + "%");
  }

  if(first.source==="EPIC" && String(first.id||"").startsWith("EGDATA_EPIC_")){
    // Independent price snapshots are informative, not first-party Epic quotes.
    detail(metadata,"Nguồn giá","EGData · tham khảo, kiểm tra tại Epic");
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
  card.addEventListener("mouseenter",()=>lookupDetails(product,card,drawCard),{once:true});
  card.addEventListener("focusin",()=>lookupDetails(product,card,drawCard),{once:true});

  return card;
}
