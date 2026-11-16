/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG } from "./config.js";

export function json(data, status = 200) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type":
          "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}

export function tidy(value, length = 200) {
  return String(value ?? "")
    .replace(/[\x00-\x1f]+/g, " ")
    .trim()
    .slice(0, length);
}

export function norm(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function sourceName(value) {
  return CONFIG.NAMES[value] || value;
}

export function normalizedSource(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}

export function timestamp(value) {
  if (!value) return 0;

  const result = Date.parse(value);

  return Number.isFinite(result) ? result : 0;
}

export function dateVN(value) {
  const time = timestamp(value);

  if (!time) return "";

  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: CONFIG.TIMEZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(time);
}

export function httpsURL(value) {
  try {
    const url = new URL(String(value || ""));

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password
    ) {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

export function validStoreURL(value, source) {
  const safe = httpsURL(value);

  if (!safe) return false;

  const url = new URL(safe);
  const host = url.hostname;
  const path = url.pathname;

  switch (source) {
    case "STEAM":
    case "STEAM_FTK":
      return (
        host === "store.steampowered.com" &&
        /^\/app\/\d+(?:\/|$)/.test(path)
      );

    case "EPIC":
      return (
        host === "store.epicgames.com" &&
        /^\/[a-z-]+\/p\/[a-z0-9-]+/i.test(path)
      );

    case "GOG":
      return (
        host === "gog.com" ||
        host === "www.gog.com"
      );

    case "ITCH":
      return (
        /^[a-z0-9-]+\.itch\.io$/i.test(host) &&
        path !== "/"
      );

    case "UNITY":
      return (
        host === "assetstore.unity.com" ||
        host === "marketplace.unity.com"
      );

    case "FAB":
      return (
        host === "www.fab.com" &&
        /^\/listings\/[0-9a-f-]{36}$/i.test(path)
      );

    default:
      return false;
  }
}

export function imageHostAllowed(value, source) {
  try {
    const url = new URL(value);

    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password
    ) {
      return false;
    }

    const host = url.hostname.toLowerCase();

    switch (normalizedSource(source)) {
      case "STEAM":
        return (
          host.endsWith(".steamstatic.com") ||
          host.endsWith(".steamcdn-a.akamaihd.net")
        );

      case "EPIC":
        return (
          host.endsWith(".epicgames.com") ||
          host.endsWith(".akamaized.net") ||
          host.endsWith(".unrealengine.com") ||
          host.endsWith(".graphassets.com")
        );

      case "GOG":
        return (
          host.endsWith(".gog-statics.com") ||
          host.endsWith(".gogcdn.net") ||
          host === "images.gog.com"
        );

      case "ITCH":
        return (
          host.endsWith(".itch.zone") ||
          host.endsWith(".itch.io")
        );

      case "UNITY":
        return (
          host.endsWith(".unity3d.com") ||
          host === "storage.googleapis.com" ||
          host.endsWith(".storage.googleapis.com") ||
          host === "cdn.sanity.io"
        );

      case "FAB":
        return (
          host === "media.fab.com" ||
          host === "static.fab.com"
        );

      default:
        return false;
    }
  } catch {
    return false;
  }
}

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

export function cleanProductTitle(value) {
  const input=decodeEntities(String(value || ""));
  if (/href\s*=|class\s*=|<\/?[a-z]|\/listings\/[0-9a-f-]{36}/i.test(input)) return "";
  const clean=tidy(input.replace(/\s+/g," "),160);
  return clean.length>2 ? clean : "";
}

export function normalizeOffer(raw) {
  if (!raw || !validStoreURL(raw.url, raw.source)) return null;
  if (!cleanProductTitle(raw.title)) return null;
  if (/\b(casino|betting|gambling|poker|adult only|nsfw|pornography|guns?|firearms?|rifles?|pistols?|shotguns?|ammunition|knives|switchblades?|weapons?)\b/i
      .test(String(raw.title||"")+" "+String(raw.kind||""))) return null;

  const asset = raw.asset === true || raw.category === "ASSET" ||
    raw.source === "UNITY" || raw.source === "FAB" ||
    /\b(game asset|unity asset|unreal asset|texture pack|sprite pack)\b/i.test(String(raw.kind||""));
  const category = asset ? "ASSET" : raw.category === "DEMO" ? "DEMO" :
    raw.category === "SALE" ? "SALE" : "FREE";
  const dealType = verifiedOfferDeal(raw, category);
  if (dealType === "UNKNOWN") return null;
  const oldPrice = tidy(raw.oldPrice,80);
  const price = tidy(raw.price,80);
  // Không hiển thị Sale thiếu giá hoặc giá 100% chưa có giá gốc thật.
  if (["SALE","SALE100"].includes(dealType) &&
      !validDiscountPair(price,oldPrice,dealType === "SALE100" ? 100 : raw.discount)) return null;
  return {
    id: tidy(raw.id,200), source:raw.source, category, dealType,
    asset, freePermanent:raw.freePermanent === true,
    platform:tidy(raw.platform || (raw.source === "FAB" ? "Fab" : raw.source === "UNITY" ? "Unity" : ""),50),
    title:cleanProductTitle(raw.title),url:raw.url,kind:tidy(raw.kind,80),
    image:httpsURL(raw.image),oldPrice,
    price:price || (dealType === "FREE" || dealType === "SALE100" ? "Miễn phí" :
      dealType === "COUPON" ? "Miễn phí với mã" : ""),
    discount:dealType === "SALE100" ? 100 : dealType === "FREE" ? 0 :
      Math.max(0,Math.min(100,Number(raw.discount)||0)),
    coupon:tidy(raw.coupon,50),endsAt:String(raw.endsAt||""),
    firstSeen:String(raw.firstSeen||""),verifiedAt:String(raw.verifiedAt||""),
    checkedAt:String(raw.checkedAt||""),confidence:raw.confidence === "HIGH" ? "HIGH" : "REVIEW"
  };
}

export function uniqueOffers(items) {
  const map = new Map();

  for (const item of items || []) {
    const offer = normalizeOffer(item);

    if (!offer) continue;

    if (
      offer.endsAt &&
      timestamp(offer.endsAt) <= Date.now()
    ) {
      continue;
    }

    const key = offer.coupon && offer.source === "UNITY"
      ? ["UNITY_GIVEAWAY", offer.coupon.toUpperCase()].join("|")
      : [offer.category, offer.dealType, offer.source, norm(offer.title)].join("|");

    const old = map.get(key);

    if (!old) {
      map.set(key, offer);
      continue;
    }

    const quality = value =>
      (value.confidence === "HIGH" ? 100 : 0) +
      (value.image ? 20 : 0) +
      (value.oldPrice ? 8 : 0) +
      (value.endsAt ? 4 : 0);

    if (quality(offer) > quality(old)) {
      map.set(key, offer);
    }
  }

  return [...map.values()].sort(
    (a, b) =>
      timestamp(b.firstSeen) -
      timestamp(a.firstSeen)
  );
}

export function decodeEntities(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(
      /&#(\d+);/g,
      (_, n) => String.fromCodePoint(Number(n))
    )
    .replace(
      /&#x([0-9a-f]+);/gi,
      (_, n) =>
        String.fromCodePoint(parseInt(n, 16))
    );
}

export function attr(tag, name) {
  const pattern = new RegExp(
    "(?:\\s|<)" +
      name +
      "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))",
    "i"
  );

  const match = String(tag || "").match(pattern);

  return match
    ? decodeEntities(
        match[1] ?? match[2] ?? match[3]
      )
    : "";
}

export function textOnly(html) {
  return decodeEntities(
    String(html || "")
      .replace(
        /<script\b[^>]*>[\s\S]*?<\/script>/gi,
        " "
      )
      .replace(
        /<style\b[^>]*>[\s\S]*?<\/style>/gi,
        " "
      )
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

export function metaImage(html, pageURL) {
  const tags =
    html.match(/<meta\b[^>]*>/gi) || [];

  const priorities = [
    "og:image:secure_url",
    "og:image",
    "twitter:image:src",
    "twitter:image"
  ];

  for (const priority of priorities) {
    for (const tag of tags) {
      const key = (
        attr(tag, "property") ||
        attr(tag, "name")
      ).toLowerCase();

      if (key !== priority) continue;

      try {
        const url = new URL(
          attr(tag, "content"),
          pageURL
        );

        if (httpsURL(url.href)) {
          return url.href;
        }
      } catch {}
    }
  }

  const links =
    html.match(/<link\b[^>]*>/gi) || [];

  for (const tag of links) {
    if (
      !/\bimage_src\b/i.test(attr(tag, "rel"))
    ) {
      continue;
    }

    try {
      const url = new URL(
        attr(tag, "href"),
        pageURL
      );

      if (httpsURL(url.href)) {
        return url.href;
      }
    } catch {}
  }

  const scripts =
    html.match(
      /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi
    ) || [];

  for (const script of scripts.slice(0, 8)) {
    try {
      const value = JSON.parse(
        script
          .replace(/^<script[^>]*>/i, "")
          .replace(/<\/script>$/i, "")
      );

      const nodes = Array.isArray(value)
        ? value
        : [value];

      for (const node of nodes) {
        const image =
          node.image ||
          node.thumbnailUrl;

        const candidate =
          typeof image === "string"
            ? image
            : Array.isArray(image)
              ? image[0]
              : image?.url;

        if (!candidate) continue;

        const url = new URL(
          candidate,
          pageURL
        );

        if (httpsURL(url.href)) {
          return url.href;
        }
      }
    } catch {}
  }

  return "";
}

export function sameStoreHost(value, source) {
  try {
    const host = new URL(value).hostname;

    if (normalizedSource(source) === "STEAM") {
      return host === "store.steampowered.com";
    }

    if (source === "EPIC") {
      return host === "store.epicgames.com";
    }

    if (source === "GOG") {
      return (
        host === "gog.com" ||
        host === "www.gog.com"
      );
    }

    if (source === "ITCH") {
      return host.endsWith(".itch.io");
    }

    if (source === "UNITY") {
      return (
        host === "assetstore.unity.com" ||
        host === "marketplace.unity.com"
      );
    }

    if (source === "FAB") {
      return host === "www.fab.com";
    }

    return false;
  } catch {
    return false;
  }
}

export async function fetchStorePage(offer) {
  let url = offer.url;

  for (let step = 0; step < 3; step++) {
    if (!sameStoreHost(url, offer.source)) {
      return {
        html: "",
        url
      };
    }

    const controller = new AbortController();

    const timeout = setTimeout(
      () => controller.abort(),
      6500
    );

    try {
      const response = await fetch(url, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "User-Agent": "Mozilla/5.0"
        }
      });

      if (
        [301, 302, 303, 307, 308].includes(
          response.status
        )
      ) {
        const location =
          response.headers.get("Location");

        if (!location) {
          return {
            html: "",
            url
          };
        }

        url = new URL(location, url).href;
        continue;
      }

      if (!response.ok) {
        return {
          html: "",
          url
        };
      }

      const type =
        response.headers.get("content-type") || "";

      if (!type.includes("text/html")) {
        return {
          html: "",
          url
        };
      }

      if (!response.body) {
        return {
          html: "",
          url
        };
      }

      const reader = response.body.getReader();

      const chunks = [];
      let total = 0;

      try {
        while (total < 500000) {
          const part = await reader.read();

          if (part.done) break;

          const bytes = part.value.slice(
            0,
            500000 - total
          );

          chunks.push(bytes);
          total += bytes.length;

          if (bytes.length < part.value.length) {
            break;
          }
        }
      } finally {
        try {
          await reader.cancel();
        } catch {}
      }

      const buffer = new Uint8Array(total);

      let offset = 0;

      for (const chunk of chunks) {
        buffer.set(chunk, offset);
        offset += chunk.length;
      }

      return {
        html: new TextDecoder().decode(buffer),
        url
      };
    } catch {
      return {
        html: "",
        url
      };
    } finally {
      clearTimeout(timeout);
    }
  }

  return {
    html: "",
    url
  };
}

export async function cachedSecondary(key, loader, ctx, ttl=1800) {
  const cacheKey=new Request(CONFIG.SITE_URL+"api/_secondary?source="+encodeURIComponent(key));
  const cached=await caches.default.match(cacheKey).catch(()=>null);
  if (cached) {try{return await cached.json()}catch{}}
  const result=await loader();
  if (ctx?.waitUntil) ctx.waitUntil(caches.default.put(cacheKey,new Response(JSON.stringify(result),{
    headers:{"Cache-Control":"public,max-age="+(result.length?ttl:180)}
  })).catch(()=>{}));
  return result;
}
