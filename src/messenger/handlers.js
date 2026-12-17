/** FG&UA V18 — handlers.js */
import { getCatalog } from "../catalog.js";
import { CONFIG, HERO_IMAGES } from "../config.js";
import { publishOffer } from "../facebook/publisher.js";
import { migrateLegacyPagePosts } from "../facebook/legacy.js";
import { gasOffers, touchSubscriber } from "../gas.js";
import { findCover, steamCover } from "../images.js";
import { imageHostAllowed, sourceName, tidy, uniqueOffers } from "../utils.js";
import { messengerSend, messengerText } from "./api.js";
import { messengerOfferElement } from "./cards.js";
import { parseCommand } from "./commands.js";
import { installMessengerMenu, menuButtons, preferenceButtons, subscriberText } from "./menu.js";

export async function messengerHome(psid, state, env) {
  await messengerText(psid, [
    "🎮 FREEGAMES | KHÁM PHÁ ƯU ĐÃI",
    "━━━━━━━━━━━━━━━━━━",
    "",
    "Chào mừng bạn đến FreeGames!",
    "",
    "🎁 GAME MIỄN PHÍ",
    "Những trò chơi đang được tặng.",
    "",
    "🏷️ GAME & ASSET SALE",
    "Game và Assets đang giảm giá.",
    "",
    "🎮 GAME CHƠI THỬ",
    "Trải nghiệm bản demo trước khi mua.",
    "",
    "🧩 ASSETS",
    "Tài nguyên dành cho người làm game.",
    "",
    "🔔 " + subscriberText(state),
    "",
    "Chọn danh mục bên dưới để xem sản phẩm nhé!"
  ].join("\n"), env, []);
  const choices = [
    ["🎁 GAME MIỄN PHÍ", "Game đang được tặng có thời hạn", "FREE", 1],
    ["🏷️ GAME & ASSET SALE", "Game và Assets đang giảm giá", "SALE", 2],
    ["🎮 GAME DEMO", "Trải nghiệm bản chơi thử", "DEMO", 3],
    ["🧩 ASSETS", "Tài nguyên Unity, itch.io và Fab", "ASSET", 1]
  ];
  try {
    return await messengerSend(psid, {
      attachment: { type: "template", payload: {
        template_type: "generic", image_aspect_ratio: "horizontal",
        elements: choices.map(([title, subtitle, category, image]) => ({
          title, subtitle,
          ...(HERO_IMAGES[image - 1] ? { image_url: CONFIG.SITE_URL + "banner/" + image } : {}),
          buttons: [
            {type: "postback", title: "Xem danh mục", payload: category},
            {type: "web_url", title: "Xem trên website", url: (()=>{
              const site=new URL(CONFIG.SITE_URL);
              if(category==="DEMO"||category==="ASSET")site.searchParams.set("type",category);
              else site.searchParams.set("category",category);
              return site.href;
            })()}
          ]
        }))
      }},
      quick_replies: menuButtons(state)
    }, env);
  } catch (error) {
    console.warn("Messenger home cards:", tidy(error.message));
    return messengerText(psid, "👇 Mời bạn chọn danh mục yêu thích:", env, menuButtons(state));
  }
}

export function messengerFollow(psid, state, env) {
  const preferences = Array.isArray(state?.preferences) ? state.preferences : [];
  return messengerText(psid, [
    "🔔 QUẢN LÝ THÔNG BÁO",
    "━━━━━━━━━━━━━━━━━━",
    "",
    "Chọn những cửa hàng bạn muốn theo dõi:",
    "",
    ...CONFIG.SOURCES.map(source =>
      (preferences.includes(source) ? "✅ " : "▫️ ") + sourceName(source)
    ),
    "",
    subscriberText(state),
    "",
    "Bạn có thể thay đổi hoặc dừng thông báo bất cứ lúc nào."
  ].join("\n"), env, preferenceButtons(state));
}

export async function messengerOffers(psid, selection, state, env, offset = 0) {
  try {
    const isSource = CONFIG.SOURCES.includes(selection);
    const category = isSource ? "ALL" : selection;
    const source = isSource ? selection : "ALL";
    const data = await getCatalog(env, { category, source, limit: 600 });
    const offers = data.offers.slice(offset, offset + 6);
    if (!offers.length) return messengerText(psid,
      "📭 Hiện chưa có ưu đãi trong danh mục này. Bạn thử mục khác nhé!", env, menuButtons(state));
    const name = isSource ? sourceName(selection) : ({
      ALL: "TẤT CẢ ƯU ĐÃI", FREE: "GAME MIỄN PHÍ", SALE: "GAME & ASSET SALE", SALE100: "ƯU ĐÃI GIẢM 100%", COUPON:"ASSET MIỄN PHÍ VỚI MÃ",
      DEMO: "BẢN CHƠI THỬ", ASSET: "ASSETS"
    })[category] || "ƯU ĐÃI";
    await messengerText(psid, [
      "✦ " + name, "━━━━━━━━━━━━━━━━━━", "",
      "📦 " + data.offers.length + " sản phẩm",
      "📍 Đang hiển thị " + (offset + 1) + "–" + (offset + offers.length), "",
      "Chọn thẻ bên dưới để xem ảnh, giá và nhận ưu đãi."
    ].join("\n"), env, []);
    const images = await Promise.all(offers.map(async offer => {
      if (offer.image && imageHostAllowed(offer.image, offer.source)) return offer.image;
      try { return await findCover(offer); } catch { return steamCover(offer); }
    }));
    const replies = menuButtons(state);
    if (offset + offers.length < data.offers.length) {
      replies.push({content_type: "text", title: "➡️ Xem tiếp", payload: "MORE:" + selection + ":" + (offset + offers.length)});
    }
    const elements = offers.map((offer, i) => messengerOfferElement(offer, images[i]));
    try {
      return await messengerSend(psid, {
        attachment: {type: "template", payload: {
          template_type: "generic", image_aspect_ratio: "horizontal", elements
        }},
        quick_replies: replies.slice(0, 13)
      }, env);
    } catch {
      return messengerText(psid, offers.map(item => [
        "🎮 " + item.title,
        "🏬 " + sourceName(item.source),
        "🏷️ " + item.price,
        "🔗 " + item.url
      ].join("\n")).join("\n\n"), env, replies.slice(0, 13));
    }
  } catch (error) {
    console.error("Messenger catalog:", tidy(error.message));
    return messengerText(psid,
      "Danh sách đang cập nhật. Bạn có thể thử một danh mục khác nhé!", env, menuButtons(state));
  }
}

export async function messengerHandle(
  psid,
  input,
  eventId,
  env
) {
  const command = parseCommand(input);

  const page = command.match(/^MORE:(ALL|FREE|SALE100|SALE|COUPON|DEMO|ASSET|STEAM|EPIC|GOG|ITCH|UNITY|FAB):(\d+)$/);
  if (page) {
    let state = null;
    try {
      const result = await touchSubscriber(psid, "TOUCH", "ALL", eventId, env);
      if (result.duplicate) return;
      state = result.subscription;
    } catch {}
    return messengerOffers(psid, page[1], state, env, Math.min(Number(page[2]), 180));
  }

  const adminCommands = [
    "INSTALL_MENU",
    "SYNC_OLD_POSTS",
    "TEST_POST",
    "TEST_POST_PUBLIC",
    "POST_SALE",
    "POST_DEMO"
  ];

  if (adminCommands.includes(command)) {
    if (
      !env.ADMIN_PSID ||
      String(env.ADMIN_PSID) !== psid
    ) {
      return messengerText(
        psid,
        "Chức năng không khả dụng.",
        env
      );
    }

    try {
      if(command==="SYNC_OLD_POSTS") {
        const result=await migrateLegacyPagePosts(env);
        return messengerText(psid,
          "Đồng bộ các bài FreeGames cũ: "+result.updated+" bài sửa được, "+
          result.failed+" bài cần kiểm tra. "+(result.complete?"Đã duyệt hết.":"Còn đang duyệt."),
          env);
      }
      if (command === "INSTALL_MENU") {
        await installMessengerMenu(env);

        return messengerText(
          psid,
          "✅ Menu Messenger đã được cập nhật.",
          env
        );
      }

      let offers = [];

      if (
        command === "POST_SALE" ||
        command === "POST_DEMO"
      ) {
        const category =
          command === "POST_SALE"
            ? "SALE"
            : "DEMO";

        const data = await getCatalog(env, {
          category,
          source: "ALL",
          limit: 15
        });

        offers = data.offers;
      } else {
        const data = await gasOffers(
          env,
          "ALL",
          100
        );

        offers = uniqueOffers(data.offers);
      }

      const offer =
        offers.find(
          item =>
            item.confidence === "HIGH"
        ) ||
        offers[0];

      if (!offer) {
        return messengerText(
          psid,
          "Không có sản phẩm đủ dữ liệu.",
          env
        );
      }

      const published = [
        "POST_SALE",
        "POST_DEMO",
        "TEST_POST_PUBLIC"
      ].includes(command);

      const result = await publishOffer(
        offer,
        env,
        {
          published,
          force: true,
          test: true
        }
      );

      return messengerText(
        psid,
        result.posted
          ? "Đã tạo bài Facebook: " +
            (
              result.postId ||
              result.photoId ||
              ""
            )
          : "Chưa đăng được: " +
            (
              result.error ||
              ({
                "adult-content":"Sản phẩm có dấu hiệu nội dung 18+.",
                "adult-image":"Ảnh sản phẩm có dấu hiệu nội dung 18+.",
                "content-review-unavailable":"Chưa xác minh được nội dung phù hợp để đăng.",
                "image-review-unavailable":"Chưa xác minh được ảnh phù hợp để đăng."
              })[result.reason] ||
              "Không rõ nguyên nhân"
            ),
        env
      );
    } catch (error) {
      return messengerText(
        psid,
        "Lỗi: " + tidy(error.message),
        env
      );
    }
  }

  let mode = "TOUCH";
  let preference = "ALL";

  if (command === "STOP") {
    mode = "STOP";
  } else if (command === "SUB:ALL") {
    mode = "ALL";
  } else if (
    /^TOGGLE:(STEAM|EPIC|GOG|ITCH|UNITY)$/.test(
      command
    )
  ) {
    mode = "TOGGLE";
    preference = command.slice(7);
  }

  let data;

  try {
    data = await touchSubscriber(
      psid,
      mode,
      preference,
      eventId,
      env
    );
  } catch (error) {
    return messengerText(
      psid,
      "Hiện chưa lưu được lựa chọn. Bạn thử lại nhé!",
      env
    );
  }

  if (data.duplicate) return;

  const state = data.subscription;

  if (mode !== "TOUCH") {
    await messengerText(
      psid,
      mode === "STOP"
        ? "🔕 Bạn đã dừng nhận thông báo."
        : "✅ Đã cập nhật cửa hàng theo dõi.",
      env
    );

    return messengerHome(
      psid,
      state,
      env
    );
  }

  if (command === "FOLLOW") {
    return messengerFollow(
      psid,
      state,
      env
    );
  }

  if (
    [
      ...CONFIG.CATEGORIES,
      ...CONFIG.SOURCES
    ].includes(command)
  ) {
    return messengerOffers(
      psid,
      command,
      state,
      env
    );
  }

  return messengerHome(
    psid,
    state,
    env
  );
}
