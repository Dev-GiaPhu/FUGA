/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "./config.js";
import { json, tidy, sourceName, normalizedSource, timestamp, dateVN, validStoreURL, validDiscountPair, isFreeText, normalizeOffer, uniqueOffers, cachedSecondary } from "./utils.js";
import { findCover, cachedDetails } from "./images.js";
import { scanSteamFree } from "./sources/steam.js";
import { scanGogFree } from "./sources/gog.js";
import { scanEpicFree } from "./sources/epic.js";
import { scanItchAssets } from "./sources/itch.js";
import { scanFabAssets } from "./sources/fab.js";
import { gasOffers } from "./gas.js";
import { readSnapshot, getCatalog } from "./catalog.js";
import { messengerSendOfferCards } from "./messenger.js";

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

export function freeForHourlyPage(offer) {
  if (!offer || !["FREE", "ASSET"].includes(offer.category)) return false;
  if (offer.freePermanent) return false;
  if (offer.category === "ASSET" && !["FREE","SALE100"].includes(offer.dealType)) return false;
  if (offer.confidence !== "HIGH" || !validStoreURL(offer.url, offer.source)) return false;
  if (/\b(demo|casino|betting|gambling|poker|adult only|nsfw|porn)\b/i
    .test(offer.title + " " + offer.kind)) return false;
  if (offer.endsAt && timestamp(offer.endsAt) <= Date.now()) return false;
  const price = String(offer.price || "").trim().toLowerCase();
  const actuallyFree = /^(miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(price);
  return actuallyFree || offer.discount === 100;
}

export async function hourlyHash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(n => n.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

export async function allGASFreeOffers(env) {
  const shops = ["ALL", "STEAM", "EPIC", "GOG", "ITCH", "UNITY", "FAB"];
  const responses = await Promise.allSettled(
    shops.map(shop => gasOffers(env, shop, 1000)));
  const products = [];
  for (const response of responses) {
    if (response.status === "fulfilled") products.push(...response.value.offers);
  }
  const fab = await cachedSecondary("fab-assets-free-v13", () => scanFabAssets("FREE"), null, 1200)
    .catch(() => []);
  const itchAssets = await cachedSecondary("itch-assets-free-v13", () => scanItchAssets("FREE"), null, 1800)
    .catch(() => []);
  products.push(...fab, ...itchAssets);
  const otherFree = await Promise.allSettled([
    cachedSecondary("steam-ftk-v13",scanSteamFree,null,900),
    cachedSecondary("epic-free-v13",scanEpicFree,null,1200),
    cachedSecondary("gog-free-v13",scanGogFree,null,1200)
  ]);
  for (const result of otherFree) if (result.status==="fulfilled") products.push(...result.value);
  if (!responses.some(r => r.status === "fulfilled") && !fab.length && !itchAssets.length) {
    throw new Error("Chưa tải được danh sách game và asset miễn phí");
  }
  return uniqueOffers(products).filter(freeForHourlyPage);
}

export async function recentPageOfferURLs(env) {
  const links = new Set();
  let cursor = "";
  for (let page = 0; page < 3; page++) {
    const url = new URL(CONFIG.GRAPH + "/" + CONFIG.PAGE_ID + "/published_posts");
    url.searchParams.set("fields", "id,message,created_time");
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("after", cursor);
    try {
      const response = await fetch(url.href, {
        headers: {Authorization: "Bearer " + env.PAGE_ACCESS_TOKEN},
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) break;
      const body = await response.json();
      for (const post of body.data || []) {
        const urls = String(post.message || "").match(/https:\/\/[^\s<]+/g) || [];
        for (const candidate of urls) {
          try {
            const value = new URL(candidate.replace(/[),.;]+$/, ""));
            links.add(value.origin + value.pathname.replace(/\/$/, ""));
          } catch {}
        }
      }
      const after = body.paging?.cursors?.after;
      if (!after || after === cursor || !(body.data || []).length) break;
      cursor = after;
    } catch {
      break;
    }
  }
  return links;
}

export function localCalendarParts(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  return {year:local.getUTCFullYear(),month:local.getUTCMonth()+1,
    day:local.getUTCDate(),weekday:local.getUTCDay(),hour:local.getUTCHours()};
}

export function weekKey(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  const monday=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  return monday.toISOString().slice(0,10);
}

export function canonicalOfferURL(url){
  const parsed=new URL(url);
  return parsed.origin+parsed.pathname.replace(/\/$/,"");
}

export function pageOfferPriority(offer){
  if(!offer||offer.confidence!=="HIGH"||!validStoreURL(offer.url,offer.source))return -1;
  if(offer.endsAt&&timestamp(offer.endsAt)<=Date.now())return -1;
  if(!["SALE100","SALE","COUPON","FREE"].includes(offer.dealType))return -1;
  if(offer.dealType==="FREE"&&!isFreeText(offer.price))return -1;
  if(offer.dealType==="COUPON" && (!offer.coupon || !/miễn phí với mã/i.test(offer.price)))return -1;
  if(["SALE100","SALE"].includes(offer.dealType)&&
    !validDiscountPair(offer.price,offer.oldPrice,offer.discount))return -1;
  const current=timestamp(offer.checkedAt||offer.verifiedAt);
  // Sale with an unknown expiry date must be verified recently before Facebook posts it.
  if(offer.dealType==="SALE"&&(!current||Date.now()-current>36*3600000))return -1;
  if(offer.dealType==="SALE100"&&(!current||Date.now()-current>36*3600000))return -1;
  return offer.dealType==="SALE100"?4:offer.dealType==="COUPON"?3:
    offer.dealType==="SALE"?2:1;
}

export async function allPagePostCandidates(env){
  const snapshots=await Promise.all(CONFIG.SOURCES.map(x=>readSnapshot(env,x)));
  return uniqueOffers(snapshots.flatMap(x=>x?.offers||[])).filter(x=>pageOfferPriority(x)>=0)
    .sort((a,b)=>pageOfferPriority(b)-pageOfferPriority(a) ||
      (timestamp(a.endsAt)||Infinity)-(timestamp(b.endsAt)||Infinity) ||
      (timestamp(a.firstSeen)||0)-(timestamp(b.firstSeen)||0));
}

export async function postLog(env,type,data){
  const kv=env.FG_POSTS;if(!kv)return;
  try{await kv.put("log:"+new Date().toISOString()+":"+type,JSON.stringify(data),
    {expirationTtl:90*86400})}catch(e){console.warn("Post log:",e.message)}
}

export async function publishedOfferIds(env){
  const links=await recentPageOfferURLs(env);
  return links;
}

export async function publishNextFreeHourly(env,ctx){
  if(env.ENABLE_PAGE_POSTS!=="true")return {posted:false,reason:"disabled"};
  if(!env.FG_POSTS)throw new Error("Thiếu binding KV FG_POSTS");
  if(!env.PAGE_ACCESS_TOKEN)throw new Error("Thiếu PAGE_ACCESS_TOKEN");
  const hour="hour:"+new Date().toISOString().slice(0,13);
  if(await env.FG_POSTS.get(hour))return {posted:false,reason:"already-processed-this-hour"};
  const candidates=await allPagePostCandidates(env);
  const oldPageURLs=await publishedOfferIds(env);
  for(const offer of candidates){
    const productURL=canonicalOfferURL(offer.url);
    // Maintain the V15 key format, so already published offers remain deduplicated.
    const hash=await hourlyHash(offer.category+"|"+offer.url.split("?")[0]);
    const offerKey="offer:"+hash;
    const newKey="posted:v16:"+await hourlyHash(productURL);
    if(await env.FG_POSTS.get(offerKey)||await env.FG_POSTS.get(newKey))continue;
    if(oldPageURLs.has(productURL)){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"POSTED_EXISTING",at:new Date().toISOString()}));
      continue;
    }
    // Facebook status is uncertain on network failure. Do not retry blindly.
    await env.FG_POSTS.put(hour,"SENDING",{expirationTtl:90*86400});
    await env.FG_POSTS.put(newKey,JSON.stringify({status:"SENDING",at:new Date().toISOString(),title:offer.title}));
    const result=await publishOffer(offer,env,{published:true});
    if(!result.posted){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"REVIEW",error:result.error||"Unknown",at:new Date().toISOString(),title:offer.title}));
      await postLog(env,"error",{title:offer.title,result});
      return {posted:false,reason:"needs-review",error:result.error||"Facebook rejected post"};
    }
    const record={status:"POSTED",title:offer.title,dealType:offer.dealType,
      category:offer.category,postId:result.postId||result.photoId||"",at:new Date().toISOString()};
    await env.FG_POSTS.put(newKey,JSON.stringify(record));
    await env.FG_POSTS.put(offerKey,JSON.stringify(record));
    await env.FG_POSTS.put(hour,JSON.stringify(record),{expirationTtl:90*86400});
    await postLog(env,"hourly",record);
    return {posted:true,...record};
  }
  await postLog(env,"queue-empty",{eligible:candidates.length});
  return {posted:false,reason:"queue-empty",eligible:candidates.length};
}

export function formatWeeklyOffer(offer){
  return ["• "+offer.title+" — "+sourceName(offer.source),
    offer.dealType==="SALE100"?"Giảm 100% · "+offer.oldPrice+" → Miễn phí":
      offer.dealType==="SALE"?"Giảm "+offer.discount+"% · "+offer.oldPrice+" → "+offer.price:
    offer.dealType==="COUPON"?"Miễn phí với mã: "+offer.coupon:
      "Miễn phí",
    offer.endsAt?"Hạn nhận: "+dateVN(offer.endsAt):"",offer.url].filter(Boolean).join("\n");
}

export async function publishWeeklyAutomatic(env,type="asset"){
  if(env.ENABLE_PAGE_POSTS!=="true")return {posted:false,skipped:true,reason:"disabled"};
  if(!env.FG_POSTS)throw new Error("Thiếu KV FG_POSTS");
  const week=weekKey();const key="weekly:v16:"+type+":"+week;
  const hour="hour:"+new Date().toISOString().slice(0,13);
  if(await env.FG_POSTS.get(key))
    return {posted:false,skipped:true,reason:"weekly-already-posted"};
  const raw=await allPagePostCandidates(env);
  const asset=type==="asset";
  const items=raw.filter(x=>asset?(x.category==="ASSET"&&["SALE100","COUPON","SALE"].includes(x.dealType)):x.category!=="ASSET").slice(0,8);
  if(!items.length)return {posted:false,skipped:true,reason:"weekly-no-verified-offers"};
  const title=asset?"ASSET SALE — TỔNG HỢP HẰNG TUẦN":"GAME & ƯU ĐÃI — TỔNG HỢP TUẦN";
  const caption=["✦ FG&UA | "+title,"━━━━━━━━━━━━━━━━━━","",
    "Ưu đãi nổi bật từ các cửa hàng chính thức:","",
    ...items.map(formatWeeklyOffer),"","Khám phá toàn bộ:",CONFIG.SITE_URL,
    "","#FGUA "+(asset?"#AssetSale #FreeAssets":"#GameSale #FreeGames")].join("\n\n");
  await env.FG_POSTS.put(key,JSON.stringify({status:"SENDING",at:new Date().toISOString()}));
  try{
    const cover=await findCover(items[0]);
    const result=cover?await graphPost("/"+CONFIG.PAGE_ID+"/photos",{
      url:cover,caption,published:"true"},env):await graphPost("/"+CONFIG.PAGE_ID+"/feed",{
      message:caption,published:"true"},env);
    const record={status:"POSTED",title,postId:String(result.post_id||result.page_story_id||result.id||""),at:new Date().toISOString()};
    await env.FG_POSTS.put(key,JSON.stringify(record));
    await postLog(env,"weekly-"+type,record);
    return {posted:true,...record};
  }catch(error){
    await env.FG_POSTS.put(key,JSON.stringify({status:"REVIEW",error:tidy(error.message),at:new Date().toISOString()}));
    await postLog(env,"weekly-error",{type,error:tidy(error.message)});
    return {posted:false,error:tidy(error.message)};
  }
}

export async function pagePostStatus(env){
  const kv=env.FG_POSTS;if(!kv)return {ok:false,error:"Thiếu KV FG_POSTS"};
  const hour="hour:"+new Date().toISOString().slice(0,13);
  return {ok:true,version:CONFIG.VERSION,postsEnabled:env.ENABLE_PAGE_POSTS==="true",
    thisHour:await kv.get(hour),weeklyAsset:await kv.get("weekly:v16:asset:"+weekKey()),
    weeklyGames:await kv.get("weekly:v16:games:"+weekKey()),
    cron:"0 * * * *",weeklyAsset:"Chủ nhật 18:05 VN",weeklyGames:"Chủ nhật 19:05 VN",
    priority:["SALE100","COUPON","SALE","FREE"]};
}

export async function weeklyDigest(body, env) {
  if (env.ENABLE_PAGE_POSTS !== "true") {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const free = uniqueOffers(
    body.offers || []
  )
    .filter(
      offer =>
        offer.confidence === "HIGH"
    )
    .slice(0, 4);

  const feeds = await Promise.allSettled([
    getCatalog(env, {category: "SALE", source: "ALL", limit: 20}),
    getCatalog(env, {category: "DEMO", source: "ALL", limit: 20})
  ]);

  const sales =
    feeds[0].status === "fulfilled"
      ? feeds[0].value.offers.slice(0, 5)
      : [];

  const demos =
    feeds[1].status === "fulfilled"
      ? feeds[1].value.offers.slice(0, 3)
      : [];

  const items = [
    ...free,
    ...sales,
    ...demos
  ];

  if (!items.length) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const lines = [
    "FG ASSETS — TỔNG HỢP TRONG TUẦN",
    "━━━━━━━━━━━━━━━━",
    "",
    "GAME & ASSET MIỄN PHÍ"
  ];

  for (const offer of free) {
    lines.push(
      "• " +
        offer.title +
        " — " +
        sourceName(offer.source),
      offer.url
    );
  }

  lines.push(
    "",
    "GAME & ASSET ĐANG GIẢM GIÁ"
  );

  for (const offer of sales) {
    lines.push(
      "• " +
        offer.title +
        " — " + sourceName(offer.source) + " — Giảm " +
        offer.discount +
        "%",
      offer.oldPrice +
        " → " +
        offer.price,
      offer.url
    );
  }

  lines.push(
    "",
    "GAME DEMO CHƠI THỬ"
  );

  for (const offer of demos) {
    lines.push(
      "• " + offer.title,
      offer.url
    );
  }

  lines.push(
    "",
    "Xem toàn bộ tại:",
    CONFIG.SITE_URL,
    "",
    "#FreeGames #GameSales #GameDemos #UnityAssets"
  );

  const caption = lines.join("\n");

  const first =
    items.find(
      offer => offer.image
    ) ||
    items[0];

  const cover = await findCover(first);

  try {
    if (cover) {
      const result = await graphPost(
        "/" +
          CONFIG.PAGE_ID +
          "/photos",
        {
          url: cover,
          caption,
          published: "true"
        },
        env
      );

      return {
        ok: true,
        posted: true,
        postId: String(
          result.post_id ||
          result.page_story_id ||
          ""
        ),
        photoId: String(result.id || "")
      };
    }

    const result = await graphPost(
      "/" +
        CONFIG.PAGE_ID +
        "/feed",
      {
        message: caption,
        published: "true"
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
