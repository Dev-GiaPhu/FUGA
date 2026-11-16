/** FG&UA V18 — publisher.js */
import { CONFIG } from "../config.js";
import { cachedDetails, findCover } from "../images.js";
import { dateVN, normalizeOffer, sourceName, tidy, timestamp, validStoreURL } from "../utils.js";
import { vietnameseProductDescription, vietnameseText } from "./descriptions.js";

export function facebookCaption(offer) {
  if(!vietnameseText(offer.description))throw new Error("Thiếu mô tả tiếng Việt thật của sản phẩm");
  const asset=offer.category==="ASSET";
  const demo=offer.dealType==="DEMO";
  const sale100=offer.dealType==="SALE100";
  const sale=offer.dealType==="SALE";
  const prefix=asset?"🧩 ASSET":"🎮 GAME";
  const heading=demo?"🎮 BẢN CHƠI THỬ":offer.dealType==="COUPON"?prefix+" MIỄN PHÍ VỚI MÃ":sale100?prefix+" GIẢM 100%":
    sale?prefix+" ĐANG GIẢM GIÁ":prefix+" MIỄN PHÍ";
  const description=tidy(offer.description,440);
  // Present the product introduction immediately below its name, before the deal metadata.
  const lines=[heading,"━━━━━━━━━━━━━━━━━━","","✨ "+offer.title,"",
    "📝 GIỚI THIỆU SẢN PHẨM",description,"",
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

// One shared throttle across hourly, weekly, Messenger admin, and GAS routes.
// A deployment does not write this key or publish anything.
export async function graphPost(path, data, env) {
  const creating = /\/(?:feed|photos)$/.test(path) && String(data.published ?? "true") !== "false";
  const throttleKey = "facebook:last-create-attempt:v1";
  if (!env.PAGE_ACCESS_TOKEN) throw new Error("Missing PAGE_ACCESS_TOKEN");
  if (creating) {
    if (!env.FG_POSTS || typeof env.FG_POSTS.get !== "function")
      throw new Error("Thiếu KV FG_POSTS, đã ngừng đăng để tránh trùng");
    const lastRaw = await env.FG_POSTS.get(throttleKey);
    let last = null;
    try { last = JSON.parse(lastRaw || "null"); } catch {}
    const lastAt = Date.parse(last?.at || "");
    if (Number.isFinite(lastAt) && Date.now() - lastAt < 60 * 60 * 1000)
      throw new Error("Facebook: chỉ được đăng một bài mỗi 60 phút");
    // Reserve before sending: uncertain Graph responses must not be retried automatically.
    await env.FG_POSTS.put(throttleKey, JSON.stringify({
      status:"SENDING", at:new Date().toISOString(), kind:path.split("/").pop()
    }));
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
    // Keep SENDING reservation for 60 minutes: publication status may be ambiguous.
    throw new Error(
      result.error?.message ||
      text.slice(0, 220)
    );
  }

  if (creating) {
    await env.FG_POSTS.put(throttleKey, JSON.stringify({
      status:"POSTED", at:new Date().toISOString(),
      postId:String(result.post_id || result.page_story_id || result.id || "")
    }));
  }
  return result;
}

/** Prepare a social post with factual metadata before reserving any publishing slot. */
export async function prepareFacebookOffer(raw, env) {
  const offer=normalizeOffer(raw);
  if(!offer)return null;
  let details={};
  try{details=await cachedDetails(offer)}catch(error){
    console.warn("Social product detail:",tidy(error.message,120));
  }
  const translated=await vietnameseProductDescription(offer,env,{
    official:details.description||"",fetchDetails:!details.description
  });
  if(!translated)return null;
  offer.description=translated;
  if(details.image)offer.image=details.image;
  if(details.oldPrice)offer.oldPrice=details.oldPrice;
  if(details.endsAt)offer.endsAt=details.endsAt;
  if(details.url&&validStoreURL(details.url,offer.source))offer.url=details.url;
  return offer;
}

export async function publishOffer(
  raw,
  env,
  {
    published = true,
    test = false,
    force = false,
    prepared = false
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

  const offer=prepared?normalizeOffer(raw):await prepareFacebookOffer(raw,env);
  if(!offer){
    return {ok:true,posted:false,skipped:true,reason:"missing-verified-vietnamese-description"};
  }
  if(!test&&offer.confidence!=="HIGH")
    return {ok:true,posted:false,skipped:true,reason:"unverified-offer"};
  if(offer.endsAt&&timestamp(offer.endsAt)<=Date.now())
    return {ok:true,posted:false,skipped:true,reason:"expired"};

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
