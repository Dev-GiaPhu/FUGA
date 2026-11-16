/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG, HERO_IMAGES } from "./config.js";
import { json, tidy, sourceName, timestamp, dateVN, imageHostAllowed, uniqueOffers } from "./utils.js";
import { steamCover, findCover } from "./images.js";
import { gasOffers, touchSubscriber } from "./gas.js";
import { getCatalog } from "./catalog.js";
import { publishOffer } from "./facebook.js";

export function quickButtons(items) {
  return items.map(
    ([title, payload]) => ({
      content_type: "text",
      title,
      payload
    })
  );
}

export function menuButtons(state) {
  const items = [
    ["🎁 Game miễn phí", "FREE"],
    ["🏷️ Game & Asset Sale", "SALE"],
    ["💯 Giảm 100%", "SALE100"],
    ["🎟️ Quà tặng có mã", "COUPON"],
    ["🎮 Game Demo", "DEMO"],
    ["🧩 Assets", "ASSET"],
    ["🗂️ Tất cả", "ALL"],
    ["Steam", "STEAM"],
    ["Epic Games", "EPIC"],
    ["GOG", "GOG"],
    ["itch.io", "ITCH"],
    ["Fab", "FAB"],
    [state?.enabled ? "🔔 Quản lý theo dõi" : "🔔 Theo dõi", "FOLLOW"]
  ];
  if (state?.enabled) items.push(["🔕 Hủy theo dõi", "STOP"]);
  items.push(["🏠 Trang chính", "MENU"]);
  return quickButtons(items).slice(0, 13);
}

export function preferenceButtons(state) {
  const preferences = Array.isArray(state?.preferences)
    ? state.preferences : [];
  const items = CONFIG.SOURCES.map(source => [
    (preferences.includes(source) ? "✅ " : "＋ ") + sourceName(source),
    "TOGGLE:" + source
  ]);
  items.push(["🔔 Theo dõi tất cả", "SUB:ALL"]);
  if (state?.enabled) items.push(["🔕 Dừng thông báo", "STOP"]);
  items.push(["🏠 Trang chính", "MENU"]);
  return quickButtons(items).slice(0, 13);
}

export function subscriberText(state) {
  if (!state?.enabled) {
    return "Bạn chưa đăng ký theo dõi.";
  }

  const preferences =
    Array.isArray(state.preferences)
      ? state.preferences
      : [];

  if (
    preferences.length ===
    CONFIG.SOURCES.length
  ) {
    return "Đang theo dõi tất cả cửa hàng.";
  }

  return (
    "Đang theo dõi: " +
    preferences.map(sourceName).join(", ")
  );
}

export async function messengerSend(
  psid,
  message,
  env,
  type = "RESPONSE"
) {
  if (!env.PAGE_ACCESS_TOKEN) {
    throw new Error(
      "Missing PAGE_ACCESS_TOKEN"
    );
  }

  const response = await fetch(
    CONFIG.GRAPH +
      "/" +
      CONFIG.PAGE_ID +
      "/messages",
    {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify({
        recipient: {
          id: psid
        },
        messaging_type: type,
        message
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "Messenger HTTP " +
      response.status +
      ": " +
      (await response.text()).slice(0, 150)
    );
  }

  return true;
}

export function messengerText(
  psid,
  text,
  env,
  quick
) {
  const message = {
    text: String(text).slice(0, 1900)
  };

  if (quick?.length) {
    message.quick_replies = quick;
  }

  return messengerSend(
    psid,
    message,
    env
  );
}

export function parseCommand(value) {
  const input = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, " ");

  const aliases = {
    GET_STARTED: "MENU",
    HELP: "MENU",
    "BẮT ĐẦU": "MENU",
    "BAT DAU": "MENU",

    GAMES: "FREE",
    "FREE GAMES": "FREE",
    "GAME MIỄN PHÍ": "FREE",

    "GAME SALES": "SALE",
    "SALE100": "SALE100",
    "COUPON": "COUPON",
    "GIẢM 100%": "SALE100",
    "GAME SALE": "SALE",
    "GIẢM GIÁ": "SALE",

    DEMOS: "DEMO",
    "GAME DEMOS": "DEMO",
    "GAME DEMO": "DEMO",
    "CHƠI THỬ": "DEMO",

    ASSETS: "ASSET",
    "UNITY ASSETS": "ASSET",

    "TẤT CẢ": "ALL",
    "TAT CA": "ALL",

    "THEO DÕI": "FOLLOW",
    "THEO DOI": "FOLLOW",

    "HỦY": "STOP",
    "HUỶ": "STOP",
    "HUY": "STOP",
    UNSUBSCRIBE: "STOP",

    "ITCH.IO": "ITCH",
    "EPIC GAMES": "EPIC",

    "CÀI MENU": "INSTALL_MENU",
    "CAI MENU": "INSTALL_MENU",

    "ĐĂNG THỬ": "TEST_POST",
    "DANG THU": "TEST_POST",

    "TEST POST": "TEST_POST",

    "ĐĂNG THỬ CÔNG KHAI":
      "TEST_POST_PUBLIC",

    "TEST POST PUBLIC":
      "TEST_POST_PUBLIC",

    "ĐĂNG SALE": "POST_SALE",
    "DANG SALE": "POST_SALE",

    "ĐĂNG DEMO": "POST_DEMO",
    "DANG DEMO": "POST_DEMO"
  };

  return aliases[input] || input;
}

export async function installMessengerMenu(env) {
  const profile = {
    get_started: {
      payload: "GET_STARTED"
    },

    greeting: [
      {
        locale: "default",
        text:
          "Khám phá game miễn phí, game giảm giá, bản chơi thử và Assets cùng FG&UA."
      }
    ],

    persistent_menu: [
      {
        locale: "default",
        composer_input_disabled: false,
        call_to_actions: [
          {
            type: "postback",
            title: "Game & Ưu đãi",
            payload: "MENU"
          },
          {
            type: "postback",
            title: "Game Demo",
            payload: "DEMO"
          },
          {
            type: "postback",
            title: "Theo dõi cửa hàng",
            payload: "FOLLOW"
          }
        ]
      }
    ]
  };

  const response = await fetch(
    CONFIG.GRAPH +
      "/me/messenger_profile",
    {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/json"
      },
      body: JSON.stringify(profile)
    }
  );

  if (!response.ok) {
    throw new Error(
      "Install menu failed: " +
      response.status
    );
  }

  return true;
}

export function messengerOfferElement(item, image) {
  const shop = sourceName(item.source);
  const isSale = item.category === "SALE" || ["SALE","SALE100"].includes(item.dealType);
  const isDemo = item.category === "DEMO";
  const parts = ["🏬 " + shop];
  if (isSale) parts.push("🏷️ -" + item.discount + "% · " + item.oldPrice + " → " + item.price);
  else if (isDemo) parts.push("🎮 Bản chơi thử miễn phí");
  else if (item.dealType === "COUPON") parts.push("🎟️ Mã: " + item.coupon);
  else parts.push("🎁 " + (item.price || "Miễn phí"));
  if (item.endsAt) parts.push("⏰ " + dateVN(item.endsAt));
  const element = {
    title: item.title.slice(0, 80),
    subtitle: parts.join(" | ").slice(0, 80),
    buttons: [
      {type: "web_url", title: isSale ? "Xem giá ưu đãi" : isDemo ? "Chơi thử" : "Nhận ưu đãi", url: item.url},
      {type: "web_url", title: "Khám phá FG Assets", url: CONFIG.SITE_URL + "?category=" + item.category}
    ]
  };
  if (image && imageHostAllowed(image, item.source)) element.image_url = image;
  return element;
}

export async function messengerSendOfferCards(psid, offers, env, state, mode = "RESPONSE") {
  if (!offers.length) return messengerText(psid, "📭 Hiện chưa có ưu đãi phù hợp.", env, menuButtons(state));
  const items = offers.slice(0, 10);
  const images = await Promise.all(items.map(async offer => {
    if (offer.image && imageHostAllowed(offer.image, offer.source)) return offer.image;
    try { return await findCover(offer); } catch { return steamCover(offer); }
  }));
  const elements = items.map((item, i) => messengerOfferElement(item, images[i]));
  try {
    return await messengerSend(psid, {
      attachment: { type: "template", payload: {
        template_type: "generic", image_aspect_ratio: "horizontal", elements
      }},
      quick_replies: menuButtons(state)
    }, env, mode);
  } catch (error) {
    console.warn("Messenger rich cards:", tidy(error.message));
    const lines = items.map(item => [
      "🎮 " + item.title, "🏬 " + sourceName(item.source),
      "🏷️ " + item.price, item.endsAt ? "⏰ " + dateVN(item.endsAt) : "",
      "🔗 " + item.url
    ].filter(Boolean).join("\n"));
    return messengerSend(psid, {
      text: lines.join("\n\n").slice(0, 1900),
      quick_replies: menuButtons(state)
    }, env, mode);
  }
}

export async function messengerHome(psid, state, env) {
  await messengerText(psid, [
    "🎮 FG ASSETS | KHÁM PHÁ ƯU ĐÃI",
    "━━━━━━━━━━━━━━━━━━",
    "",
    "Chào mừng bạn đến FG Assets!",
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
            {type: "web_url", title: "Xem trên website", url: CONFIG.SITE_URL + "?category=" + category}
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

export async function messengerWebhook(data, env) {
  const jobs = [];

  for (const entry of data.entry || []) {
    for (
      const event of entry.messaging || []
    ) {
      const psid = String(
        event.sender?.id || ""
      );

      if (
        !/^\d{5,30}$/.test(psid) ||
        psid === CONFIG.PAGE_ID ||
        event.message?.is_echo
      ) {
        continue;
      }

      const input =
        event.postback?.payload ||
        event.message?.quick_reply?.payload ||
        event.message?.text;

      if (
        typeof input !== "string" ||
        !input.trim()
      ) {
        continue;
      }

      const eventId = String(
        event.message?.mid ||
        event.postback?.mid ||
        (
          psid +
          ":" +
          event.timestamp +
          ":" +
          input
        )
      ).slice(0, 180);

      jobs.push(
        messengerHandle(
          psid,
          input,
          eventId,
          env
        )
      );
    }
  }

  const results = await Promise.allSettled(
    jobs
  );

  for (const result of results) {
    if (result.status === "rejected") {
      console.error(
        "Messenger error:",
        result.reason
      );
    }
  }
}
