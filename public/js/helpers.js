import { NAMES } from "./state.js";

export function element(tag, text, className) {
  const node = document.createElement(tag);

  if (text !== undefined) {
    node.textContent = text;
  }

  if (className) {
    node.className = className;
  }

  return node;
}

export function searchKey(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function time(value) {
  const result = Date.parse(value);

  return Number.isFinite(result)
    ? result
    : NaN;
}

export function formatDate(value) {
  const result = time(value);

  if (!Number.isFinite(result)) {
    return "Chưa xác minh";
  }

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(result);
}

export function source(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}


/* TÁCH MIỄN PHÍ THÔNG THƯỜNG VÀ ƯU ĐÃI 100%.
 * Chỉ đánh dấu giảm 100% khi có giá gốc dương được xác nhận.
 * Sản phẩm vốn miễn phí hoặc thiếu giá gốc không được tự gán mức giảm. */
export function isZeroPrice(text){
  const value=String(text||"").trim().toLowerCase();
  if(value==="miễn phí"||value==="free")return true;
  const digits=value.replaceAll(" ","").replaceAll(",","").replaceAll(".","")
    .replaceAll("₫","").replaceAll("đ","").replaceAll("$","")
    .replaceAll("vnd","").replaceAll("usd","").replaceAll("us","")
    .replaceAll("€","").replaceAll("£","");
  return digits.length>0 && /^0+$/.test(digits);
}
export function hasOriginalPrice(text){
  const price=String(text||"").trim();
  return /[1-9]/.test(price)&&!/chưa|không có|xem tại/i.test(price);
}
export function offerDeal(item){
  if(item.dealType==="DEMO"||item.category==="DEMO")return "DEMO";
  if(item.dealType==="SALE100"&&isZeroPrice(item.price)&&hasOriginalPrice(item.oldPrice))return "SALE100";
  if(item.dealType==="SALE"&&Number(item.discount)>0&&Number(item.discount)<100)return "SALE";
  if(item.dealType==="FREE"&&isZeroPrice(item.price))return "FREE";
  if(item.dealType==="COUPON" && item.coupon && /miễn phí với mã/i.test(item.price))return "COUPON";
  const free=isZeroPrice(item.price),old=hasOriginalPrice(item.oldPrice);
  if(free&&old&&!item.freePermanent&&Number(item.discount)>=99)return "SALE100";
  if(free)return "FREE";
  if(Number(item.discount)>0&&Number(item.discount)<100)return "SALE";
  return "OTHER";
}
