/** FG&UA V18 — publisher.js */
import { CONFIG } from "../config.js";
import { cachedDetails, findCover } from "../images.js";
import { dateVN, normalizeOffer, sourceName, tidy, timestamp, validStoreURL } from "../utils.js";

export function facebookCaption(offer) {
  const asset=offer.category==="ASSET";
  const demo=offer.dealType==="DEMO";
  const sale100=offer.dealType==="SALE100";
  const sale=offer.dealType==="SALE";
  const prefix=asset?"🧩 ASSET":"🎮 GAME";
  const heading=demo?"🎮 BẢN CHƠI THỬ":offer.dealType==="COUPON"?prefix+" MIỄN PHÍ VỚI MÃ":sale100?prefix+" GIẢM 100%":
    sale?prefix+" ĐANG GIẢM GIÁ":prefix+" MIỄN PHÍ";
  const lines=[heading,"━━━━━━━━━━━━━━━━━━","","✨ "+offer.title,"",
    "🏬 Nền tảng: "+sourceName(offer.source)];
  if(sale100||sale){
    lines.push("💰 Giá gốc: "+offer.oldPrice,
      "🏷️ Giá hiện tại: "+(sale100?"Miễn phí":offer.price),
      "📉 Mức giảm: "+offer.discount+"%");
  }else if(offer.dealType==="COUPON"){
    lines.push("🎟️ Nhập mã khi thanh toán để nhận miễn phí.");
    if(offer.oldPrice)lines.push("💰 Giá gốc: "+offer.oldPrice);
  }else if(demo)lines.push("Bản chơi thử miễn phí — không phải trò chơi đầy đủ.");
  else lines.push("🎁 Giá hiện tại: Miễn phí (không phải chương trình giảm 100%)");
  if(offer.endsAt)lines.push("⏰ Hạn nhận: "+dateVN(offer.endsAt)+" (GMT+7)");
  else lines.push("⏰ Cửa hàng chưa công bố thời hạn");
  if(offer.coupon)lines.push("🎟️ Mã ưu đãi: "+offer.coupon);
  lines.push("","🔗 XEM VÀ NHẬN TẠI CỬA HÀNG",offer.url,
    "","🌐 Xem thêm ưu đãi:",CONFIG.SITE_URL,
    "","#FGUA #"+(asset?"GameAssets":"GameDeals")+" #"+(sale100?"Sale100":sale?"GameSale":"FreeGames"));
  return lines.join("\n");
}

export async function graphPost(path, data, env) {
  if (!env.PAGE_ACCESS_TOKEN) {
    throw new Error(
      "Missing PAGE_ACCESS_TOKEN"
    );
  }

  const response = await fetch(
    CONFIG.GRAPH + path,
    {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/x-www-form-urlencoded"
      },
      body:
        new URLSearchParams(
          data
        ).toString()
    }
  );

  const text = await response.text();

  let result = {};

  try {
    result = JSON.parse(text);
  } catch {}

  if (!response.ok || result.error) {
    throw new Error(
      result.error?.message ||
      text.slice(0, 220)
    );
  }

  return result;
}

export async function publishOffer(
  raw,
  env,
  {
    published = true,
    test = false,
    force = false
  } = {}
) {
  if (
    !force &&
    env.ENABLE_PAGE_POSTS !== "true"
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const offer = normalizeOffer(raw);

  if (!offer) {
    return {
      ok: true,
      posted: false,
      error: "Invalid offer"
    };
  }

  if (
    !test &&
    offer.confidence !== "HIGH"
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  if (
    offer.endsAt &&
    timestamp(offer.endsAt) <= Date.now()
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const details = await cachedDetails(offer);

  if (details.image) {
    offer.image = details.image;
  }

  if (details.oldPrice) {
    offer.oldPrice = details.oldPrice;
  }

  if (details.endsAt) {
    offer.endsAt = details.endsAt;
  }

  if (
    details.url &&
    validStoreURL(
      details.url,
      offer.source
    )
  ) {
    offer.url = details.url;
  }

  const cover = await findCover(offer);

  const caption = facebookCaption(offer);

  try {
    if (cover) {
      const result = await graphPost(
        "/" +
          CONFIG.PAGE_ID +
          "/photos",
        {
          url: cover,
          caption,
          published: String(published)
        },
        env
      );

      return {
        ok: true,
        posted: true,
        photoId: String(result.id || ""),
        postId: String(
          result.post_id ||
          result.page_story_id ||
          ""
        )
      };
    }

    const result = await graphPost(
      "/" +
        CONFIG.PAGE_ID +
        "/feed",
      {
        message: caption,
        published: String(published)
      },
      env
    );

    return {
      ok: true,
      posted: true,
      postId: String(result.id || "")
    };
  } catch (error) {
    return {
      ok: true,
      posted: false,
      error: tidy(error.message)
    };
  }
}
