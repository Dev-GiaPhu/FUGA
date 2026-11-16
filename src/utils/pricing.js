/** FG&UA V18 — pricing.js */
export function priceNumber(value) {
  if (value === null || value === undefined) return NaN;
  if (typeof value === "object") return priceNumber(value.amount ?? value.value);
  const text = String(value).trim().replace(/\s/g, "");
  if (/^(free|miễnphí|0(?:[.,]0+)?(?:₫|đ|vnd)?)$/i.test(text)) return 0;
  const match = text.match(/-?\d[\d.,]*/);
  if (!match) return NaN;
  let number = match[0];
  // VND amounts such as 170.000₫ use dots as thousands separators.
  if (/(?:₫|VND|đ)/i.test(text) && /^-?\d{1,3}(?:\.\d{3})+$/.test(number))
    return Number(number.replace(/\./g,""));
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

export function priceCurrency(value) {
  const text=String(value||"").trim();
  if(/(?:₫|\bVND\b|(?:\d)\s*đ\b)/i.test(text))return "VND";
  if(/(?:US\$|\bUSD\b|\$)/i.test(text))return "USD";
  if(/(?:€|\bEUR\b)/i.test(text))return "EUR";
  if(/(?:£|\bGBP\b)/i.test(text))return "GBP";
  if(/\bCHF\b/i.test(text))return "CHF";
  if(/(?:¥|\bJPY\b)/i.test(text))return "JPY";
  return "";
}

export function validDiscountPair(current, original, discount) {
  const p=priceNumber(current),o=priceNumber(original),d=Number(discount);
  const c=priceCurrency(current),base=priceCurrency(original);
  if(c&&base&&c!==base)return false; // Never match a price from a different locale/currency.
  return Number.isFinite(p)&&Number.isFinite(o)&&o>p&&p>=0&&d>0&&d<=100&&
    Math.abs((1-p/o)*100-d)<=3;
}

export function isFreeText(value) {
  return /^(?:miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(String(value||"").trim());
}

/**
 * A verified price pair is the only evidence for a percentage reduction.
 * Explicit 100% promotions missing an original price must never become FREE.
 */
export function verifiedOfferDeal(raw, category) {
  if (category === "DEMO" || raw.dealType === "DEMO") return "DEMO";
  const current = priceNumber(raw.price);
  const previous = priceNumber(raw.oldPrice);
  const claimedDiscount = Number(raw.discount) || 0;
  const zero = isFreeText(raw.price) || current === 0;
  const hasOriginal = Number.isFinite(previous) && previous > 0;
  const claimed100 = raw.dealType === "SALE100" || claimedDiscount >= 100;
  const coupon = !!raw.coupon && (raw.dealType === "COUPON" ||
    /miễn phí với mã|free with (?:coupon|code)|free using (?:a )?code/i.test(String(raw.price||"")));

  if (coupon) {
    if (hasOriginal && raw.priceAfterCoupon === 0 &&
        validDiscountPair("0", raw.oldPrice, 100)) return "SALE100";
    return "COUPON";
  }
  if (zero && hasOriginal && validDiscountPair(raw.price, raw.oldPrice, 100))
    return "SALE100";
  // If a source explicitly called this a 100% sale / time-limited giveaway,
  // never convert it to a permanent free product when price history is absent.
  if (zero && (claimed100 || (claimedDiscount>0) || raw.dealType==="SALE"))
    return "UNKNOWN";
  if (zero) return "FREE";

  if (Number.isFinite(current) && current>0 && hasOriginal && previous>current) {
    const calculated=Math.round((1-current/previous)*100);
    const verified=claimedDiscount>0 ? claimedDiscount : calculated;
    if (verified>0 && verified<100 && validDiscountPair(raw.price,raw.oldPrice,verified))
      return "SALE";
  }
  if (raw.dealType === "STANDARD" && Number.isFinite(current) && current > 0)
    return "STANDARD";
  return "UNKNOWN";
}
