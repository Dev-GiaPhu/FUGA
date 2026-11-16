/** FG&UA V18 — commands.js */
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
