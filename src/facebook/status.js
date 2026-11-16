/** FG&UA V18 — status.js */
import { CONFIG } from "../config.js";
import { messengerSendOfferCards } from "../messenger/cards.js";
import { dateVN, json, normalizeOffer, normalizedSource, sourceName, tidy } from "../utils.js";
import { weekKey } from "./hourly.js";
import { graphPost } from "./publisher.js";

export async function pagePostStatus(env){
  const kv=env.FG_POSTS;if(!kv)return {ok:false,error:"Thiếu KV FG_POSTS"};
  const hour="hour:"+new Date().toISOString().slice(0,13);
  return {ok:true,version:CONFIG.VERSION,postsEnabled:env.ENABLE_PAGE_POSTS==="true",
    thisHour:await kv.get(hour),
    lastPublishAttempt:await kv.get("facebook:last-create-attempt:v1"),
    legacyMigration:await kv.get("facebook:legacy-vi-v19:status"),
    legacyCursor:await kv.get("facebook:legacy-vi-v19:cursor"),
    previousLegacyMigration:await kv.get("facebook:legacy-v18-summary-order-v1:status"),
    weeklyAsset:await kv.get("weekly:v16:asset:"+weekKey()),
    weeklyGames:await kv.get("weekly:v16:games:"+weekKey()),
    cron:"0 * * * *", weeklySchedule:["Chủ nhật 18:05 VN","Chủ nhật 19:05 VN"],
    priority:["SALE100","COUPON","SALE","FREE"]};
}

export async function markExpired(body, env) {
  if (env.ENABLE_PAGE_POSTS !== "true") {
    return json({
      ok: true,
      updated: false,
      skipped: true
    });
  }

  const id = String(
    body.postId || ""
  );

  if (
    !/^\d+_\d+$/.test(id) ||
    !id.startsWith(
      CONFIG.PAGE_ID + "_"
    )
  ) {
    return json(
      {
        ok: false,
        error: "Invalid post ID"
      },
      400
    );
  }

  try {
    await graphPost(
      "/" + id,
      {
        message: [
          "ƯU ĐÃI ĐÃ KẾT THÚC",
          "",
          tidy(body.title, 130),
          "",
          "Xem các ưu đãi còn hoạt động:",
          CONFIG.SITE_URL
        ].join("\n")
      },
      env
    );

    return json({
      ok: true,
      updated: true
    });
  } catch (error) {
    return json({
      ok: true,
      updated: false,
      error: tidy(error.message)
    });
  }
}

export async function sendNotifications(body, env) {
  const deliveries =
    Array.isArray(body.deliveries)
      ? body.deliveries.slice(0, 30)
      : [];

  const results = [];

  for (const delivery of deliveries) {
    const key = String(
      delivery.key || ""
    );

    const psid = String(
      delivery.psid || ""
    );

    const offer = normalizeOffer(
      delivery.offer
    );

    if (
      !/^\d{5,30}$/.test(psid) ||
      !offer ||
      offer.confidence !== "HIGH"
    ) {
      results.push({
        key,
        ok: false,
        error: "Invalid delivery"
      });

      continue;
    }

    const age =
      Date.now() -
      Number(
        delivery.lastInbound
      );

    if (
      age < 0 ||
      age > 23 * 3600000
    ) {
      results.push({
        key,
        ok: false,
        error: "Outside messaging window"
      });

      continue;
    }

    const preferences = String(
      delivery.preference || "ALL"
    ).split(",");

    if (
      !preferences.includes("ALL") &&
      !preferences.includes(
        normalizedSource(offer.source)
      )
    ) {
      results.push({
        key,
        ok: false,
        error: "Preference mismatch"
      });

      continue;
    }

    const lines = [
      "CÓ ƯU ĐÃI MỚI",
      "━━━━━━━━━━━━━━",
      "",
      sourceName(offer.source),
      offer.title
    ];

    if (offer.category === "SALE") {
      lines.push(
        "Giảm " +
          offer.discount +
          "%",
        offer.oldPrice +
          " → " +
          offer.price
      );
    }

    if (offer.category === "DEMO") {
      lines.push(
        "Bản chơi thử miễn phí"
      );
    }

    if (offer.coupon) {
      lines.push(
        "Mã: " +
          offer.coupon
      );
    }

    if (offer.endsAt) {
      lines.push(
        "Hạn: " +
          dateVN(offer.endsAt)
      );
    }

    lines.push(
      "",
      offer.url
    );

    try {
      await messengerSendOfferCards(
        psid,
        [offer],
        env,
        {enabled: true, preferences},
        "UPDATE"
      );

      results.push({
        key,
        ok: true
      });
    } catch (error) {
      results.push({
        key,
        ok: false,
        error: tidy(error.message)
      });
    }
  }

  return json({
    ok: true,
    results
  });
}
