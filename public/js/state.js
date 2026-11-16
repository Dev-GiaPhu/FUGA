/** Shared state and static catalog configuration. */
export const $ = id => document.getElementById(id);

export const NAMES = {
  STEAM: "Steam",
  STEAM_FTK: "Steam",
  EPIC: "Epic Games",
  GOG: "GOG",
  ITCH: "itch.io",
  UNITY: "Unity Asset Store",
  FAB: "Fab"
};

export const SOURCES = [
  ["ALL", "Tất cả cửa hàng"],
  ["STEAM", "Steam"],
  ["EPIC", "Epic Games"],
  ["GOG", "GOG"],
  ["ITCH", "itch.io"],
  ["UNITY", "Unity Asset Store"],
  ["FAB", "Fab"]
];

export const CATEGORIES = [
  "ALL",
  "FREE",
  "SALE100",
  "SALE",
  "DEMO",
  "ASSET",
  "COUPON"
];

export const TYPES = [["ALL","Tất cả"],["GAME","Game"],["ASSET","Assets"]];
export const DEALS = [
  ["ALL","Mọi mức giá"],
  ["FREE","Miễn phí (không giảm)"],
  ["SALE100","Giảm 100%"],
  ["SALE","Giảm từ 1–99%"],
  ["COUPON","Ưu đãi có mã"],
  ["DEMO","Bản chơi thử"]
];

export const state = {
  items: [],
  category: "ALL",
  source: "ALL",
  productType: "ALL",
  deal: "ALL",
  highOnly: false,
  endingOnly: false,
  loading: true,
  query: "",
  sort: "latest",
  errors: [],
  completedStores: 0,
  storeStatuses: {},
  page: 1,
  pages: 0,
  total: 0,
  sourceCounts: {},
  summary: {}
};

export const completed = new Set();
export const SCAN_STORES = ["STEAM","EPIC","GOG","ITCH","UNITY","FAB"];
