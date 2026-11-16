/** FG&UA V18 — pricing.js */
export function priceNumber(value) {
  if (value === null || value === undefined) return NaN;
  if (typeof value === "object") return priceNumber(value.amount ?? value.value);
  const text = String(value).trim().replace(/\s/g, "");
  if (/^(free|miễnphí|0(?:[.,]0+)?(?:₫|đ|vnd)?)$/i.test(text)) return 0;
  const match = text.match(/-?\d[\d.,]*/);
  if (!match) return NaN;
  let number = match[0];
  const lastComma = number.lastIndexOf(",");
  const lastDot = number.lastIndexOf(".");
  if (lastComma > lastDot) {
    number = number.replace(/\./g, "").replace(",", ".");
  } else if (lastDot >= 0) {
    number = number.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const parts = number.split(",");
    number = parts.length === 2 && parts[1].length === 3
      ? parts.join("") : parts.join(".");
  }
  return Number(number);
}

export function priceAsText(value, currency = "USD") {
  if (typeof value === "string" && /^(?:US\$|\$|€|£|¥|₫|VND\s*|USD\s*|EUR\s*)\s*[\d.,]+/.test(value.trim()))
    return value.trim();
  const number = priceNumber(value);
  if (!Number.isFinite(number) || number < 0) return "";
  if (number === 0) return "Miễn phí";
  try {return new Intl.NumberFormat("en-US",{style:"currency",currency}).format(number)}
  catch {return String(number)}
}

export function hasRealPrice(text) {
  if (!text || /Xem tại cửa hàng|chưa xác minh|chưa có giá|đang cập nhật/i.test(String(text))) return false;
  return Number.isFinite(priceNumber(text));
}

export function validDiscountPair(current, original, discount) {
  const p=priceNumber(current), o=priceNumber(original), d=Number(discount);
  return Number.isFinite(p)&&Number.isFinite(o)&&o>p&&p>=0 && d>0 && d<=100 &&
    Math.abs((1-p/o)*100-d) <= 3;
}

export function isFreeText(value) {
  return /^(?:miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(String(value||"").trim());
}

export function verifiedOfferDeal(raw, category) {
  if (category === "DEMO" || raw.dealType === "DEMO") return "DEMO";
  // Unity weekly Publisher Giveaway in the user's original GAS: coupon + "Miễn phí với mã".
  // Never call it SALE100 unless an actual positive original price is available.
  if (raw.coupon && (raw.dealType === "COUPON" ||
      /miễn phí với mã|free with (?:coupon|code)|free using (?:a )?code/i.test(String(raw.price || "")))) {
    if (priceNumber(raw.oldPrice) > 0 && raw.priceAfterCoupon === 0) return "SALE100";
    return "COUPON";
  }
  const current = priceNumber(raw.price);
  const previous = priceNumber(raw.oldPrice);
  const percent = Number(raw.discount) || 0;
  const free = isFreeText(raw.price) || current === 0;
  if (free && previous > 0 &&
      validDiscountPair(raw.price, raw.oldPrice, 100) &&
      raw.freePermanent !== true) return "SALE100";
  if (free) return "FREE";
  if (Number.isFinite(current) && current > 0 &&
      Number.isFinite(previous) && previous > current &&
      percent > 0 && percent < 100 &&
      validDiscountPair(raw.price,raw.oldPrice,percent)) return "SALE";
  // Không đưa một sản phẩm không xác định giá vào bất cứ mục khuyến mãi nào.
  if (raw.dealType === "STANDARD" && Number.isFinite(current) && current > 0)
    return "STANDARD";
  return "UNKNOWN";
}
