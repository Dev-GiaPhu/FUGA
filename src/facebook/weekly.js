/** FG&UA V18 — weekly.js */
import { getCatalog } from "../catalog.js";
import { CONFIG } from "../config.js";
import { findCover } from "../images.js";
import { dateVN, sourceName, tidy, uniqueOffers } from "../utils.js";
import { allPagePostCandidates, postLog, weekKey } from "./hourly.js";
import { graphPost } from "./publisher.js";

export function formatWeeklyOffer(offer){
  return ["• "+offer.title+" — "+sourceName(offer.source),
    "Giới thiệu: "+(tidy(offer.description,150)||
      (offer.asset||offer.category==="ASSET"?"Tài nguyên phát triển game":
        offer.dealType==="DEMO"?"Bản chơi thử":"Trò chơi"))+".",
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
  if(await env.FG_POSTS.get(hour))
    return {posted:false,skipped:true,reason:"this-hour-already-used"};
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
  await env.FG_POSTS.put(hour,"SENDING",{expirationTtl:90*86400});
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
      "Giới thiệu: "+(tidy(offer.description,120)||"Game hoặc tài nguyên đang được tặng tại cửa hàng chính thức."),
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
      "Giới thiệu: "+(tidy(offer.description,120)||"Sản phẩm đang được giảm giá tại cửa hàng chính thức."),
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
