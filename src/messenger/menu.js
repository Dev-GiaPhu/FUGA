/** FG&UA V18 — menu.js */
import { CONFIG } from "../config.js";
import { json, sourceName } from "../utils.js";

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

export async function installMessengerMenu(env) {
  const profile = {
    get_started: {
      payload: "GET_STARTED"
    },

    greeting: [
      {
        locale: "default",
        text:
          "Khám phá game miễn phí, ưu đãi game, bản chơi thử và tài nguyên phát triển cùng FreeGames."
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
