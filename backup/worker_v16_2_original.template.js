
/**
 * FG&UA — CLOUDFLARE WORKER V16.2
 * WEBSITE + FACEBOOK PAGE + MESSENGER
 *
 * Thay thế toàn bộ mã Worker hiện tại.
 * Google Apps Script giữ nguyên.
 *
 * Các Secret cũ:
 * VERIFY_TOKEN
 * APP_SECRET
 * PAGE_ACCESS_TOKEN
 * GAS_URL
 * BRIDGE_SECRET
 * ADMIN_PSID
 * ENABLE_PAGE_POSTS
 *
 * DANH MỤC:
 * FREE    - Game/Asset miễn phí thường xuyên
 * SALE100 - Game/Asset miễn phí do giảm 100% có giá gốc xác minh
 * SALE    - Game/Asset giảm giá 1–99%
 * DEMO    - Bản chơi thử có nguồn xác minh
 * ASSET   - Tất cả Assets, chia theo FREE/SALE100/SALE
 *
 * Đọc dữ liệu từ: Steam, Epic Games, GOG, itch.io, Unity Asset Store, Fab.
 * Chỉ hiển thị loại ưu đãi có dữ liệu từ cửa hàng, không tự gán giá.
 * Giữ kết nối Google Apps Script hiện tại.
 *
 * FACEBOOK:
 * - Tự động đăng tối đa 1 bài/giờ: SALE100 → SALE 1–99% → FREE.
 * - Bản tin tuần riêng cho Asset Sale và Game, chia hai khung giờ.
 * - Admin gửi "ĐĂNG SALE" hoặc "ĐĂNG DEMO" để đăng bài.
 *
 * MESSENGER:
 * - Bổ sung menu Sale, Demo, Asset và Free.
 * - Admin gửi "CÀI MENU" để cập nhật menu cố định.
 * - Thông báo tự động từ GAS giữ cơ chế hiện tại.
 *
 * BANNER:
 * - Giữ 3 ảnh Base64.
 * - Fade tự động.
 *
 * Lưu ý:
 * - Steam có thể giới hạn truy cập dữ liệu.
 * - Không tạo giá hoặc game giả khi nguồn lỗi.
 */

const CONFIG = {
  VERSION: "16.2",
  PAGE_ID: "1432997069901301",

  SITE_URL:
    "https://free-games-messenger.robloxphu113.workers.dev/",

  GRAPH:
    "https://graph.facebook.com/v27.0",

  TIMEZONE:
    "Asia/Ho_Chi_Minh",

  SOURCES: [
    "STEAM",
    "EPIC",
    "GOG",
    "ITCH",
    "UNITY",
    "FAB"
  ],

  CATEGORIES: [
    "ALL",
    "FREE",
    "SALE100",
    "SALE",
    "COUPON",
    "DEMO",
    "ASSET"
  ],

  NAMES: {
    STEAM: "Steam",
    STEAM_FTK: "Steam",
    EPIC: "Epic Games",
    GOG: "GOG",
    ITCH: "itch.io",
    UNITY: "Unity Asset Store",
    FAB: "Fab"
  }
};

/* =====================================================
   BANNER BASE64
   ===================================================== */

   const HERO_BASE64 = [
    "__BANNER_1_B64__",
    "__BANNER_2_B64__",
    "__BANNER_3_B64__"
  ];

function heroImage(value) {
  const raw = String(value || "").trim();

  if (
    !raw ||
    raw.startsWith("DAN_BASE64_")
  ) {
    return "";
  }

  if (raw.startsWith("data:image/")) {
    return raw;
  }

  const mime = raw.startsWith("/9j/")
    ? "image/jpeg"
    : raw.startsWith("UklGR")
      ? "image/webp"
      : raw.startsWith("AAAA")
        ? "image/avif"
        : "image/png";

  return "data:" + mime + ";base64," + raw;
}

const HERO_IMAGES = HERO_BASE64.map(heroImage);

function heroBannerResponse(index) {
  const source = String(HERO_BASE64[index - 1] || "").trim();
  if (!source || source.startsWith("DAN_BASE64_")) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const raw = source.replace(/^data:image\/[\w.+-]+;base64,/, "");
    const bytes = Uint8Array.from(atob(raw), x => x.charCodeAt(0));
    const mime = raw.startsWith("/9j/") ? "image/jpeg" :
      raw.startsWith("UklGR") ? "image/webp" :
      raw.startsWith("AAAA") ? "image/avif" : "image/png";
    return new Response(bytes, {
      headers: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=604800",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return new Response("Invalid image", { status: 400 });
  }
}


/* =====================================================
   UTILITIES
   ===================================================== */

function json(data, status = 200) {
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

function tidy(value, length = 200) {
  return String(value ?? "")
    .replace(/[\x00-\x1f]+/g, " ")
    .trim()
    .slice(0, length);
}

function norm(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function sourceName(value) {
  return CONFIG.NAMES[value] || value;
}

function normalizedSource(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}

function timestamp(value) {
  if (!value) return 0;

  const result = Date.parse(value);

  return Number.isFinite(result) ? result : 0;
}

function dateVN(value) {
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

function httpsURL(value) {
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

function validStoreURL(value, source) {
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

function imageHostAllowed(value, source) {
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


/* VERIFIED PRICE FIELDS */
function priceNumber(value) {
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
function priceAsText(value, currency = "USD") {
  if (typeof value === "string" && /^(?:US\$|\$|€|£|¥|₫|VND\s*|USD\s*|EUR\s*)\s*[\d.,]+/.test(value.trim()))
    return value.trim();
  const number = priceNumber(value);
  if (!Number.isFinite(number) || number < 0) return "";
  if (number === 0) return "Miễn phí";
  try {return new Intl.NumberFormat("en-US",{style:"currency",currency}).format(number)}
  catch {return String(number)}
}
function hasRealPrice(text) {
  if (!text || /Xem tại cửa hàng|chưa xác minh|chưa có giá|đang cập nhật/i.test(String(text))) return false;
  return Number.isFinite(priceNumber(text));
}
function validDiscountPair(current, original, discount) {
  const p=priceNumber(current), o=priceNumber(original), d=Number(discount);
  return Number.isFinite(p)&&Number.isFinite(o)&&o>p&&p>=0 && d>0 && d<=100 &&
    Math.abs((1-p/o)*100-d) <= 3;
}
function isFreeText(value) {
  return /^(?:miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(String(value||"").trim());
}

/* Promotion được xác minh bằng cặp giá. Miễn phí từ đầu khác giảm 100%. */
function verifiedOfferDeal(raw, category) {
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

function cleanProductTitle(value) {
  const input=decodeEntities(String(value || ""));
  if (/href\s*=|class\s*=|<\/?[a-z]|\/listings\/[0-9a-f-]{36}/i.test(input)) return "";
  const clean=tidy(input.replace(/\s+/g," "),160);
  return clean.length>2 ? clean : "";
}

function normalizeOffer(raw) {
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

function uniqueOffers(items) {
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

/* =====================================================
   HTML METADATA
   ===================================================== */

function decodeEntities(value) {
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

function attr(tag, name) {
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

function textOnly(html) {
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

function metaImage(html, pageURL) {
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

function sameStoreHost(value, source) {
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

async function fetchStorePage(offer) {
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

/* =====================================================
   PRODUCT IMAGES
   ===================================================== */

function steamCover(offer) {
  if (
    normalizedSource(offer.source) !== "STEAM"
  ) {
    return "";
  }

  const match = new URL(offer.url)
    .pathname
    .match(/^\/app\/(\d+)/);

  if (!match) return "";

  return (
    "https://shared.fastly.steamstatic.com/" +
    "store_item_assets/steam/apps/" +
    match[1] +
    "/header.jpg"
  );
}

async function findCover(offer) {
  if (
    offer.image &&
    imageHostAllowed(
      offer.image,
      offer.source
    )
  ) {
    return offer.image;
  }

  const steam = steamCover(offer);

  if (steam) return steam;

  try {
    const page = await fetchStorePage(offer);

    const image = metaImage(
      page.html,
      page.url
    );

    if (
      imageHostAllowed(
        image,
        offer.source
      )
    ) {
      return image;
    }
  } catch {}

  return "";
}

async function imageProxy(request, ctx) {
  const input = new URL(request.url);

  const source =
    input.searchParams.get("source") || "";

  const src =
    input.searchParams.get("url") || "";

  if (!imageHostAllowed(src, source)) {
    return new Response(
      "Invalid image source",
      { status: 400 }
    );
  }

  const key = new Request(input.href);

  const cached = await caches.default
    .match(key)
    .catch(() => null);

  if (cached) return cached;

  try {
    let target = src;
    let response;

    for (let step = 0; step < 3; step++) {
      if (
        !imageHostAllowed(
          target,
          source
        )
      ) {
        return new Response(
          "Invalid image host",
          { status: 400 }
        );
      }

      response = await fetch(target, {
        redirect: "manual",
        headers: {
          Accept:
            "image/avif,image/webp,image/png,image/jpeg,image/*"
        }
      });

      if (
        ![301, 302, 303, 307, 308].includes(
          response.status
        )
      ) {
        break;
      }

      const location =
        response.headers.get("Location");

      if (!location || step === 2) {
        return new Response(
          "Image redirect failed",
          { status: 502 }
        );
      }

      target = new URL(
        location,
        target
      ).href;
    }

    if (!response?.ok) {
      return new Response(
        "Image unavailable",
        { status: 404 }
      );
    }

    const type = (
      response.headers.get("content-type") || ""
    ).split(";")[0].toLowerCase();

    const accepted = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "image/avif",
      "image/gif"
    ];

    if (!accepted.includes(type)) {
      return new Response(
        "Invalid image",
        { status: 404 }
      );
    }

    const length = Number(
      response.headers.get("content-length") || 0
    );

    if (length > 6000000) {
      return new Response(
        "Image too large",
        { status: 413 }
      );
    }

    const output = new Response(
      response.body,
      {
        status: 200,
        headers: {
          "Content-Type": type,
          "Cache-Control":
            "public, max-age=86400",
          "X-Content-Type-Options":
            "nosniff"
        }
      }
    );

    if (ctx?.waitUntil) {
      ctx.waitUntil(
        caches.default.put(
          key,
          output.clone()
        ).catch(() => {})
      );
    }

    return output;
  } catch {
    return new Response(
      "Image unavailable",
      { status: 502 }
    );
  }
}

async function productPoster(request, ctx) {
  const url = new URL(request.url);

  const offer = normalizeOffer({
    source: url.searchParams.get("source"),
    url: url.searchParams.get("url"),
    title: url.searchParams.get("title") || "Product"
  });

  if (!offer) {
    return new Response(
      "Invalid product",
      { status: 400 }
    );
  }

  const details = await cachedDetails(
    offer,
    ctx
  );

  const candidates = [
    details.image,
    await findCover(offer),
    steamCover(offer)
  ].filter(
    image =>
      image &&
      imageHostAllowed(
        image,
        offer.source
      )
  );

  for (const image of [...new Set(candidates)]) {
    const target = new URL(request.url);

    target.pathname = "/api/image";
    target.search = "";

    target.searchParams.set(
      "source",
      offer.source
    );

    target.searchParams.set(
      "url",
      image
    );

    const result = await imageProxy(
      new Request(target.href),
      ctx
    );

    if (result.ok) return result;
  }

  return new Response(
    "Image not found",
    {
      status: 404,
      headers: {
        "Cache-Control":
          "public, max-age=120"
      }
    }
  );
}

/* =====================================================
   OFFICIAL STORE DETAILS
   ===================================================== */

function readOldPrice(html) {
  const tags =
    html.match(
      /<(?:meta|del|s|span)\b[^>]*>[\s\S]{0,160}?<\/(?:del|s|span)>|<meta\b[^>]*>/gi
    ) || [];

  for (const tag of tags.slice(0, 1000)) {
    if (/^<meta\b/i.test(tag)) {
      const name = (
        attr(tag, "property") ||
        attr(tag, "name")
      ).toLowerCase();

      if (
        !/(original|regular|list)[-_:.]?price/.test(
          name
        )
      ) {
        continue;
      }

      const price = attr(tag, "content");

      if (
        /^(US\$|\$|€|£|¥|₫)\s*\d[\d,.]*$/.test(
          price
        )
      ) {
        return price;
      }
    } else {
      const className =
        attr(tag, "class").toLowerCase();

      if (
        !/^<del\b|^<s[\s>]/i.test(tag) &&
        !/(original|old|regular|before)[-_\s]?price/.test(
          className
        )
      ) {
        continue;
      }

      const match = textOnly(tag).match(
        /(US\$|\$|€|£|¥|₫)\s*\d[\d,.]*/
      );

      if (match) return match[0];
    }
  }

  return "";
}

function matchUnityProduct(url, title) {
  try {
    const slug = new URL(url)
      .pathname
      .split("/")
      .filter(Boolean)
      .pop()
      .replace(/-\d+$/, "");

    const words = norm(title)
      .split(" ")
      .filter(word => word.length > 2);

    const text = norm(slug);

    return words.length > 0 &&
      words.filter(
        word => text.includes(word)
      ).length >= Math.ceil(words.length * 0.6);
  } catch {
    return false;
  }
}

function unityProductLink(html, title) {
  const anchors =
    html.match(
      /<a\b[^>]*>[\s\S]*?<\/a>/gi
    ) || [];

  for (const anchor of anchors) {
    const href = attr(anchor, "href");

    try {
      const url = new URL(
        href,
        "https://assetstore.unity.com"
      );

      if (
        validStoreURL(url.href, "UNITY") &&
        url.pathname.startsWith("/packages/") &&
        matchUnityProduct(url.href, title)
      ) {
        return url.href;
      }
    } catch {}
  }

  return "";
}

function currencyPrice(
  amount,
  currency,
  decimals
) {
  if (
    !Number.isFinite(Number(amount)) ||
    Number(amount) <= 0 ||
    !/^[A-Z]{3}$/.test(currency || "")
  ) {
    return "";
  }

  const places =
    Number.isInteger(decimals) &&
    decimals >= 0 &&
    decimals <= 3
      ? decimals
      : currency === "VND" ||
          currency === "JPY"
        ? 0
        : 2;

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: places,
      maximumFractionDigits: places
    }).format(
      Number(amount) /
      Math.pow(10, places)
    );
  } catch {
    return "";
  }
}

async function officialDetails(offer) {
  const data = {
    image: "",
    oldPrice: "",
    endsAt: "",
    url: "",
    source: offer.source,
    checkedAt: new Date().toISOString()
  };

  try {
    if (
      normalizedSource(offer.source) === "STEAM"
    ) {
      const match = new URL(offer.url)
        .pathname
        .match(/^\/app\/(\d+)/);

      if (!match) return data;

      data.image = steamCover(offer);

      const response = await fetch(
        "https://store.steampowered.com/api/appdetails" +
          "?appids=" +
          match[1] +
          "&cc=vn&l=english",
        {
          signal:
            AbortSignal.timeout(6500)
        }
      );

      if (!response.ok) return data;

      const payload = await response.json();
      const game = payload?.[match[1]]?.data;

      if (!game) return data;

      data.image =
        httpsURL(game.header_image) ||
        data.image;

      const price = game.price_overview;

      if (
        price &&
        Number(price.initial) > 0 &&
        Number(price.final) === 0 &&
        Number(price.discount_percent) === 100
      ) {
        data.oldPrice =
          price.initial_formatted ||
          currencyPrice(
            price.initial,
            price.currency
          );
      }

      return data;
    }

    if (offer.source === "EPIC") {
      const api =
        "https://store-site-backend-static.ak.epicgames.com/" +
        "freeGamesPromotions" +
        "?locale=en-US&country=VN&allowCountries=VN";

      const response = await fetch(api, {
        signal: AbortSignal.timeout(7000)
      });

      if (!response.ok) return data;

      const payload = await response.json();

      const games =
        payload?.data?.Catalog?.searchStore?.elements ||
        [];

      const target = new URL(offer.url)
        .pathname
        .split("/")
        .filter(Boolean)
        .pop();

      for (const game of games) {
        const paths = [
          ...(game.catalogNs?.mappings || []),
          ...(game.offerMappings || [])
        ]
          .map(item => item.pageSlug || "")
          .concat(
            game.productSlug || "",
            game.urlSlug || ""
          );

        const matching =
          paths.some(
            path =>
              String(path)
                .split("/")
                .filter(Boolean)
                .pop() === target
          ) ||
          norm(game.title) === norm(offer.title);

        if (!matching) continue;

        const promotions = (
          game.promotions?.promotionalOffers || []
        ).flatMap(
          item => item.promotionalOffers || []
        );

        const active = promotions.find(
          item =>
            Number(
              item.discountSetting?.discountPercentage
            ) === 0 &&
            timestamp(item.startDate) <= Date.now() &&
            timestamp(item.endDate) > Date.now()
        );

        const price = game.price?.totalPrice;

        if (
          !active ||
          !price ||
          Number(price.originalPrice) <= 0 ||
          Number(price.discountPrice) !== 0
        ) {
          return data;
        }

        data.oldPrice =
          price.fmtPrice?.originalPrice ||
          currencyPrice(
            price.originalPrice,
            price.currencyCode,
            price.currencyInfo?.decimals
          );

        data.endsAt = active.endDate || "";

        const images = game.keyImages || [];

        const image =
          images.find(
            item =>
              /OfferImageWide|DieselStoreFrontWide|Thumbnail/i.test(
                item.type || ""
              )
          ) ||
          images[0];

        data.image = httpsURL(image?.url);

        return data;
      }

      return data;
    }

    if (
      offer.source === "GOG" ||
      offer.source === "ITCH" ||
      offer.source === "UNITY" ||
      offer.source === "FAB"
    ) {
      let productURL = offer.url;

      if (
        offer.source === "UNITY" &&
        productURL.includes("publisher-sale")
      ) {
        const sale = await fetchStorePage(offer);

        productURL =
          unityProductLink(
            sale.html,
            offer.title
          ) || "";

        if (!productURL) return data;
      }

      const page = await fetchStorePage({
        ...offer,
        url: productURL
      });

      data.image = metaImage(
        page.html,
        page.url
      );

      if (
        !imageHostAllowed(
          data.image,
          offer.source
        )
      ) {
        data.image = "";
      }

      data.oldPrice = readOldPrice(
        page.html
      );

      if (
        productURL !== offer.url
      ) {
        data.url = productURL;
      }

      return data;
    }
  } catch (error) {
    console.warn(
      "Official details:",
      tidy(error.message)
    );
  }

  return data;
}

async function cachedDetails(offer, ctx) {
  const key = new Request(
    CONFIG.SITE_URL +
      "api/_details?" +
      new URLSearchParams({
        source: offer.source,
        url: offer.url,
        title: offer.title
      })
  );

  const cached = await caches.default
    .match(key)
    .catch(() => null);

  if (cached) {
    try {
      return await cached.json();
    } catch {}
  }

  const data = await officialDetails(offer);

  const response = new Response(
    JSON.stringify(data),
    {
      headers: {
        "Content-Type":
          "application/json",
        "Cache-Control":
          "public, max-age=" +
          (
            data.image ||
            data.oldPrice
              ? 7200
              : 300
          )
      }
    }
  );

  if (ctx?.waitUntil) {
    ctx.waitUntil(
      caches.default.put(
        key,
        response.clone()
      ).catch(() => {})
    );
  }

  return data;
}

async function detailsEndpoint(request, ctx) {
  const url = new URL(request.url);

  const offer = normalizeOffer({
    source: url.searchParams.get("source"),
    url: url.searchParams.get("url"),
    title: url.searchParams.get("title") || ""
  });

  if (!offer || !offer.title) {
    return json(
      {
        ok: false,
        error: "Invalid product"
      },
      400
    );
  }

  const details = await cachedDetails(
    offer,
    ctx
  );

  return json({
    ok: true,
    ...details
  });
}

async function coverEndpoint(request, ctx) {
  const url = new URL(request.url);

  const offer = normalizeOffer({
    source: url.searchParams.get("source"),
    url: url.searchParams.get("url"),
    title: url.searchParams.get("title") || "Product"
  });

  if (!offer) {
    return json(
      {
        ok: false,
        image: ""
      },
      400
    );
  }

  const details = await cachedDetails(
    offer,
    ctx
  );

  const image =
    details.image ||
    await findCover(offer);

  return json({
    ok: true,
    image:
      imageHostAllowed(
        image,
        offer.source
      )
        ? image
        : ""
  });
}

/* =====================================================
   STEAM SALES & GAME DEMOS
   ===================================================== */

function steamClassText(html, className) {
  const expression = new RegExp(
    "<(?:span|div)\\b[^>]*class=[\"'][^\"']*" +
      className +
      "[^\"']*[\"'][^>]*>([\\s\\S]*?)<\\/(?:span|div)>",
    "i"
  );

  const match = String(html).match(expression);

  return textOnly(match?.[1] || "");
}

function parseSteamResults(html, category) {
  const rows =
    String(html || "").match(
      /<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi
    ) || [];

  const offers = [];

  for (const row of rows) {
    const anchor = (
      row.match(/<a\b[^>]*>/i) || []
    )[0] || "";

    const link = attr(anchor, "href");

    const match = link.match(
      /\/app\/(\d+)(?:\/|\?|$)/
    );

    if (!match) continue;

    const id = match[1];

    const title =
      steamClassText(row, "title");

    if (!title) continue;

    // Loại bỏ các chủ đề cá cược khỏi danh sách.
    if (
      /\b(casino|betting|poker|gambling|slot machine)\b/i.test(
        title
      )
    ) {
      continue;
    }

    const url =
      "https://store.steampowered.com/app/" +
      id +
      "/";

    const image =
      "https://shared.fastly.steamstatic.com/" +
      "store_item_assets/steam/apps/" +
      id +
      "/header.jpg";

    const original =
      steamClassText(
        row,
        "discount_original_price"
      );

    const current =
      steamClassText(
        row,
        "discount_final_price"
      ) ||
      steamClassText(
        row,
        "search_price"
      );

    const discountText =
      steamClassText(
        row,
        "discount_pct"
      );

    const discount = Number(
      (discountText.match(/\d+/) || [])[0] || 0
    );

    if (category === "SALE") {
      if (
        discount < 1 ||
        discount >= 100 ||
        !original ||
        !current ||
        /^free$/i.test(current)
      ) {
        continue;
      }
    }

    if (category === "DEMO") {
      if (
        !/\bdemo\b/i.test(title) &&
        !/\bfree\b/i.test(current)
      ) {
        continue;
      }
    }

    offers.push({
      id: "STEAM_" + category + "_" + id,
      source: "STEAM",
      category,
      kind:
        category === "DEMO"
          ? "Demo"
          : "Game Sale",
      title,
      url,
      image,
      oldPrice:
        category === "SALE"
          ? original
          : "",
      price:
        category === "SALE"
          ? current
          : "Chơi thử miễn phí",
      discount:
        category === "SALE"
          ? discount
          : 0,
      endsAt: "",
      firstSeen: "",
      checkedAt:
        new Date().toISOString(),
      verifiedAt:
        new Date().toISOString(),
      confidence: "HIGH"
    });
  }

  const unique = new Map();

  for (const offer of offers) {
    unique.set(offer.id, offer);
  }

  return [...unique.values()].slice(0, 50);
}

async function scanSteam(category) {
  const url = new URL(
    "https://store.steampowered.com/search/results/"
  );

  url.searchParams.set("start", "0");
  url.searchParams.set("count", "50");
  url.searchParams.set("cc", "vn");
  url.searchParams.set("l", "english");
  url.searchParams.set("infinite", "1");
  url.searchParams.set("ignore_preferences", "1");

  if (category === "SALE") {
    url.searchParams.set("specials", "1");
    url.searchParams.set("category1", "998");
    url.searchParams.set(
      "sort_by",
      "Reviews_DESC"
    );
  } else {
    url.searchParams.set("category1", "10");
    url.searchParams.set(
      "sort_by",
      "Released_DESC"
    );
  }

  const response = await fetch(url.href, {
    signal: AbortSignal.timeout(8500),
    headers: {
      Accept:
        "application/json,text/html,*/*",
      "User-Agent": "Mozilla/5.0"
    }
  });

  if (!response.ok) {
    throw new Error(
      "Steam HTTP " + response.status
    );
  }

  const text = await response.text();

  let html = text;

  if (
    text.trim().startsWith("{") ||
    (
      response.headers.get("content-type") ||
      ""
    ).includes("json")
  ) {
    try {
      const data = JSON.parse(text);
      html =
        data.results_html ||
        data.html ||
        "";
    } catch {
      html = "";
    }
  }

  if (!html) {
    throw new Error(
      "Steam không trả kết quả"
    );
  }

  return parseSteamResults(
    html,
    category
  );
}

async function cachedSteam(category, ctx) {
  if (
    !["SALE", "DEMO"].includes(category)
  ) {
    return [];
  }

  const key = new Request(
    CONFIG.SITE_URL +
      "api/_steam_cache?category=" +
      category
  );

  const cached = await caches.default
    .match(key)
    .catch(() => null);

  if (cached) {
    try {
      return await cached.json();
    } catch {}
  }

  const offers = await scanSteam(category);

  const response = new Response(
    JSON.stringify(offers),
    {
      headers: {
        "Content-Type":
          "application/json",
        "Cache-Control":
          "public, max-age=" +
          (
            category === "SALE"
              ? 1800
              : 3600
          )
      }
    }
  );

  if (ctx?.waitUntil) {
    ctx.waitUntil(
      caches.default.put(
        key,
        response.clone()
      ).catch(() => {})
    );
  }

  return offers;
}



/* Secondary public Steam storefront feed: keeps a small verified Sale list
   when the HTML search endpoint responds HTTP 403. */
async function scanSteamFeaturedDeals(){
  const url="https://store.steampowered.com/api/featuredcategories/?cc=vn&l=english";
  const response=await fetch(url,{headers:{Accept:"application/json"},signal:AbortSignal.timeout(9000)});
  if(!response.ok)throw new Error("Steam Featured HTTP "+response.status);
  const body=await response.json();
  const products=body?.specials?.items;
  if(!Array.isArray(products))throw new Error("Steam Featured chưa có danh sách Sale");
  const offers=[];
  for(const item of products){
    const id=Number(item.id),old=Number(item.original_price),current=Number(item.final_price);
    const discount=Number(item.discount_percent);
    const currency=String(item.currency||"VND");
    if(!Number.isInteger(id)||id<=0||!item.name||!(old>0)||!(current>=0)||
      !(old>current)||!(discount>0&&discount<=100))continue;
    const previous=currencyPrice(old,currency,currency==="VND"?0:2);
    const now=current===0?"Miễn phí":currencyPrice(current,currency,currency==="VND"?0:2);
    if(!previous||!now||!validDiscountPair(now,previous,discount))continue;
    const image=imageHostAllowed(item.header_image,"STEAM")?item.header_image:
      "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg";
    offers.push({id:"STEAM_FEATURED_"+id,source:"STEAM",category:current===0?"FREE":"SALE",
      kind:"Game",title:item.name,url:"https://store.steampowered.com/app/"+id+"/",
      image,price:now,oldPrice:previous,discount,
      freePermanent:false,checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}

async function scanSteamPermanentFree() {
  const url=new URL("https://store.steampowered.com/search/results/");
  Object.entries({start:"0",count:"80",cc:"vn",l:"english",infinite:"1",
    ignore_preferences:"1",maxprice:"free",category1:"998",sort_by:"Reviews_DESC"})
    .forEach(([key,value])=>url.searchParams.set(key,value));
  const response=await fetch(url.href,{signal:AbortSignal.timeout(9000),headers:{Accept:"application/json,text/html"}});
  if (!response.ok) throw new Error("Steam Free-to-Play HTTP "+response.status);
  const raw=await response.text();let html=raw;
  if (raw.trim().startsWith("{")) {try{html=JSON.parse(raw).results_html||""}catch{html=""}}
  const rows=html.match(/<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi)||[];
  const items=[];
  for (const row of rows) {
    const id=attr(row.match(/<a\b[^>]*>/i)?.[0]||"","href").match(/\/app\/(\d+)/)?.[1];
    const title=steamClassText(row,"title");
    const price=steamClassText(row,"discount_final_price")||steamClassText(row,"search_price");
    if (!id||!title||!isFreeText(price)) continue;
    if (steamClassText(row,"discount_original_price")) continue; // đang tặng có thời hạn → sale 100%
    items.push({id:"STEAM_PERMANENT_FREE_"+id,source:"STEAM",category:"FREE",kind:"Game",
      title,url:"https://store.steampowered.com/app/"+id+"/",
      image:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg",
      price:"Miễn phí",discount:0,freePermanent:true,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(items);
}

async function scanSteamFree() {
  const url=new URL("https://store.steampowered.com/search/results/");
  for(const [key,value] of Object.entries({
    start:"0",count:"50",cc:"vn",l:"english",infinite:"1",ignore_preferences:"1",
    specials:"1",maxprice:"free",category1:"998"
  })) url.searchParams.set(key,value);
  const r=await fetch(url.href,{signal:AbortSignal.timeout(8500),headers:{Accept:"application/json,text/html"}});
  if(!r.ok) throw new Error("Steam Free HTTP "+r.status);
  const text=await r.text();let html=text;
  if(text.trim().startsWith("{")) {try{html=JSON.parse(text).results_html||""}catch{html=""}}
  const rows=html.match(/<a\b[^>]*class=["'][^"']*search_result_row[^"']*["'][\s\S]*?<\/a>/gi)||[];
  const offers=[];
  for(const row of rows) {
    const anchor=row.match(/<a\b[^>]*>/i)?.[0]||"";
    const id=attr(anchor,"href").match(/\/app\/(\d+)/)?.[1];
    const title=steamClassText(row,"title");
    const old=steamClassText(row,"discount_original_price");
    const current=steamClassText(row,"discount_final_price")||steamClassText(row,"search_price");
    const discount=Number(steamClassText(row,"discount_pct").match(/\d+/)?.[0]||0);
    if(!id||!title||discount!==100||!isFreeText(current)||!hasRealPrice(old)) continue;
    offers.push({id:"STEAM_FTK_"+id,source:"STEAM",category:"FREE",kind:"Game",
      title,url:"https://store.steampowered.com/app/"+id+"/",
      image:"https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/"+id+"/header.jpg",
      oldPrice:old,price:"Miễn phí",discount:100,checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}

/* =====================================================
   ƯU ĐÃI TỪ CÁC CỬA HÀNG KHÁC
   Chỉ hiển thị giá có từ nguồn; không tạo dữ liệu mẫu.
   ===================================================== */

function moneyText(amount, currency = "USD") {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) return "";
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD"
    }).format(value);
  } catch { return ""; }
}

function amountValue(value) {
  if (value && typeof value === "object") {
    return Number(value.amount ?? value.value ?? NaN);
  }
  return Number(value);
}


async function scanGogCatalog(kind = "SALE") {
  const pages=kind === "SALE" ? [1,2,3,4] : [1,2];
  const all=await Promise.allSettled(pages.map(async page=>{
    const url=new URL("https://catalog.gog.com/v1/catalog");
    const query={limit:"48",page:String(page),countryCode:"US",locale:"en-US",
      currencyCode:"USD",productType:"in:game,pack",order:kind==="SALE"?"desc:discountPercentage":"asc:price"};
    if (kind==="SALE") query.discounted="eq:true";
    else query.price="between:0,0"; // Không dùng discounted=true vì bỏ mất game vốn miễn phí.
    Object.entries(query).forEach(([k,v])=>url.searchParams.set(k,v));
    const response=await fetch(url.href,{signal:AbortSignal.timeout(9500),headers:{Accept:"application/json"}});
    if (!response.ok) throw new Error("GOG HTTP "+response.status);
    const data=await response.json();
    if (!Array.isArray(data.products)) throw new Error("GOG catalog chưa có danh sách products");
    return data.products;
  }));
  if (!all.some(x=>x.status==="fulfilled")) throw new Error("GOG không phản hồi danh mục "+kind);
  const offers=[];
  for (const page of all) {
    if (page.status!=="fulfilled") continue;
    for (const product of page.value) {
      if (!product.title || !product.slug) continue;
      const price=product.price||{};
      const old=priceNumber(price.baseMoney?.amount ?? price.baseMoney ?? price.base);
      const current=priceNumber(price.finalMoney?.amount ?? price.finalMoney ?? price.final);
      if (!Number.isFinite(current)) continue;
      const originalText=old>0 ? priceAsText(price.base||old,price.baseMoney?.currency||"USD") : "";
      const currentText=current===0?"Miễn phí":priceAsText(price.final||current,price.finalMoney?.currency||"USD");
      const percent=old>0?Math.round(100*(1-current/old)):0;
      const sale=old>current&&current>0&&percent>0&&percent<100&&
        validDiscountPair(currentText,originalText,percent);
      const promotion=old>0&&current===0&&validDiscountPair("Miễn phí",originalText,100);
      if (kind==="SALE"&&!sale) continue;
      if (kind==="FREE"&&current!==0) continue;
      offers.push({id:"GOG_"+kind+"_"+product.id,source:"GOG",category:kind==="SALE"?"SALE":"FREE",
        kind:"Game",title:product.title,url:"https://www.gog.com/en/game/"+product.slug,
        image:product.coverHorizontal||product.cover?.horizontal||"",oldPrice:originalText,
        price:currentText,discount:promotion?100:sale?percent:0,
        freePermanent:current===0&&!promotion,
        checkedAt:new Date().toISOString(),confidence:"HIGH"});
    }
  }
  return uniqueOffers(offers);
}
async function scanGogSales() {return scanGogCatalog("SALE")}
async function scanGogFree() {return scanGogCatalog("FREE")}



function epicProductSlug(product) {
  const paths=[
    ...(product.offerMappings || []).map(x=>x.pageSlug),
    ...(product.catalogNs?.mappings || []).map(x=>x.pageSlug),
    product.productSlug, product.urlSlug
  ];
  return paths.filter(Boolean).map(x=>String(x).split("/").filter(Boolean).pop()).find(Boolean) || "";
}
function epicOfferImage(product) {
  const image=product.keyImages?.find(x=>/OfferImageWide|DieselStoreFrontWide/i.test(x.type))?.url ||
    product.keyImages?.[0]?.url || "";
  return imageHostAllowed(image,"EPIC")?image:"";
}
function epicFormattedPrice(number, fmt, currency, decimals=2) {
  if (fmt && hasRealPrice(fmt)) return fmt;
  if (!Number.isFinite(Number(number))) return "";
  return priceAsText(Number(number)/Math.pow(10,decimals),currency || "USD");
}
async function scanEpicSales() {
  const result=[];
  const query=`query {
    Catalog {searchStore(country:"US",locale:"en-US",start:0,count:100,onSale:true) {
      elements {
        id title productSlug urlSlug offerMappings {pageSlug}
        keyImages {type url}
        price(country:"US") {totalPrice {
          originalPrice discountPrice currencyCode currencyInfo {decimals}
          fmtPrice(locale:"en-US") {originalPrice discountPrice}
        }}
      }
    }}
  }`;
  const url="https://www.epicgames.com/graphql?query="+encodeURIComponent(query);
  const response=await fetch(url,{signal:AbortSignal.timeout(9500),headers:{Accept:"application/json"}});
  if (!response.ok) throw new Error("Epic Games HTTP "+response.status);
  const payload=await response.json();
  if (payload.errors?.length) throw new Error("Epic Games không trả về bộ lọc Sale hợp lệ");
  const products=payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(products)) throw new Error("Epic Games chưa cung cấp danh sách Sale");
  for (const game of products) {
    const p=game.price?.totalPrice || {};
    const old=Number(p.originalPrice), now=Number(p.discountPrice);
    const slug=epicProductSlug(game);
    const decimals=Number.isInteger(p.currencyInfo?.decimals)?p.currencyInfo.decimals:2;
    if (!game.title||!slug||!(old>now&&now>0)) continue;
    const discount=Math.round(100*(1-now/old));
    if (!(discount>0 && discount<100)) continue;
    const original=epicFormattedPrice(old,p.fmtPrice?.originalPrice,p.currencyCode,decimals);
    const current=epicFormattedPrice(now,p.fmtPrice?.discountPrice,p.currencyCode,decimals);
    if (!validDiscountPair(current,original,discount)) continue;
    result.push({id:"EPIC_SALE_"+game.id,source:"EPIC",category:"SALE",kind:"Game",
      title:game.title,url:"https://store.epicgames.com/en-US/p/"+slug,
      image:epicOfferImage(game),oldPrice:original,price:current,discount,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(result);
}
async function scanEpicFree() {
  const url="https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=en-US&country=US&allowCountries=US";
  const response=await fetch(url,{signal:AbortSignal.timeout(9000),headers:{Accept:"application/json"}});
  if (!response.ok) throw new Error("Epic free HTTP "+response.status);
  const payload=await response.json();
  const products=payload?.data?.Catalog?.searchStore?.elements;
  if (!Array.isArray(products)) throw new Error("Epic free promotions chưa sẵn sàng");
  const offers=[];
  for (const game of products) {
    const slug=epicProductSlug(game);
    const p=game.price?.totalPrice || {};
    if (!slug||!game.title||Number(p.discountPrice)!==0) continue;
    const promotions=(game.promotions?.promotionalOffers||[]).flatMap(x=>x.promotionalOffers||[]);
    const active=promotions.find(x=>Number(x.discountSetting?.discountPercentage)===0 &&
      timestamp(x.startDate)<=Date.now() && timestamp(x.endDate)>Date.now());
    const permanent=Number(p.originalPrice)===0 && Number(p.discountPrice)===0;
    if (!active && !permanent) continue;
    const decimals=Number.isInteger(p.currencyInfo?.decimals)?p.currencyInfo.decimals:2;
    const original=permanent ? "" : epicFormattedPrice(p.originalPrice,p.fmtPrice?.originalPrice,p.currencyCode,decimals);
    if (!permanent && !validDiscountPair("0",original,100)) continue;
    offers.push({id:"EPIC_FREE_"+game.id,source:"EPIC",category:"FREE",kind:"Game",
      title:game.title,url:"https://store.epicgames.com/en-US/p/"+slug,
      image:epicOfferImage(game),oldPrice:original,price:"Miễn phí",discount:permanent?0:100,
      freePermanent:permanent,endsAt:active?.endDate||"",checkedAt:new Date().toISOString(),verifiedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers);
}


async function scanItchCatalog(category) {
  const url = category === "SALE"
    ? "https://itch.io/games/on-sale"
    : "https://itch.io/games/free/tag-demo";
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    headers:{Accept:"text/html"}
  });
  if (!response.ok) throw new Error("itch.io tạm thời chưa có thông tin");
  const html = (await response.text()).slice(0,650000);
  const rows = html.match(/<div\b[^>]*class=["'][^"']*\bgame_cell\b[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*\bgame_cell\b|$)/gi) || [];
  const result=[];
  for (const row of rows) {
    const links=row.match(/<a\b[^>]*>/gi)||[];
    const productURL=links.map(tag=>attr(tag,"href")).find(href=>validStoreURL(href,"ITCH"));
    if (!productURL) continue;
    const title=textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
    if (!title || /\b(casino|gambling|betting|poker|adult only|nsfw|porn)\b/i.test(title)) continue;
    const imageTag=row.match(/<img\b[^>]*>/i)?.[0]||"";
    const image=attr(imageTag,"data-lazy_src")||attr(imageTag,"src");
    if (category === "DEMO") {
      result.push({id:"ITCH_DEMO_"+productURL,source:"ITCH",category,
        kind:"Demo",title,url:productURL,image,price:"Chơi thử miễn phí",confidence:"REVIEW"});
      continue;
    }
    const discount=Number(row.match(/sale_tag[^>]*>[\s\S]{0,90}?(\d{1,2})\s*%/i)?.[1]||0);
    const prices=row.match(/(?:\$|€|£)\s*\d+(?:\.\d{1,2})?/g)||[];
    if (discount>0 && discount<100 && prices.length>=2) {
      const sorted=prices.map(price=>({price,value:priceNumber(price)}))
        .filter(x=>Number.isFinite(x.value)).sort((a,b)=>a.value-b.value);
      const now=sorted[0],old=sorted[sorted.length-1];
      if (!now||!old||!validDiscountPair(now.price,old.price,discount)) continue;
      result.push({id:"ITCH_SALE_"+productURL,source:"ITCH",category,
        kind:"Game Sale",title,url:productURL,image,
        oldPrice:old.price,price:now.price,discount,confidence:"HIGH"});
    }
  }
  return uniqueOffers(result);
}


async function scanItchFreeGames() {
  const response=await fetch("https://itch.io/games/free",{
    signal:AbortSignal.timeout(8500),headers:{Accept:"text/html"}
  });
  if (!response.ok) throw new Error("itch.io chưa cung cấp danh sách game miễn phí");
  const html=(await response.text()).slice(0,750000);
  const rows=html.match(/<div\b[^>]*class=["'][^"']*\bgame_cell\b[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*\bgame_cell\b|$)/gi)||[];
  const offers=[];
  for (const row of rows) {
    const links=row.match(/<a\b[^>]*>/gi)||[];
    const url=links.map(tag=>attr(tag,"href")).find(link=>validStoreURL(link,"ITCH"));
    const title=textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1]);
    if (!url||!title||/\b(casino|gambling|betting|poker|adult only|nsfw|porn)\b/i.test(title)) continue;
    const imageTag=row.match(/<img\b[^>]*>/i)?.[0]||"";
    const image=attr(imageTag,"data-lazy_src")||attr(imageTag,"src");
    offers.push({id:"ITCH_GAME_FREE_"+url,source:"ITCH",category:"FREE",kind:"Game",
      title,url,image,price:"Miễn phí",oldPrice:"",discount:0,freePermanent:true,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }
  return uniqueOffers(offers).slice(0,48);
}

async function cachedSecondary(key, loader, ctx, ttl=1800) {
  const cacheKey=new Request(CONFIG.SITE_URL+"api/_secondary?source="+encodeURIComponent(key));
  const cached=await caches.default.match(cacheKey).catch(()=>null);
  if (cached) {try{return await cached.json()}catch{}}
  const result=await loader();
  if (ctx?.waitUntil) ctx.waitUntil(caches.default.put(cacheKey,new Response(JSON.stringify(result),{
    headers:{"Cache-Control":"public,max-age="+(result.length?ttl:180)}
  })).catch(()=>{}));
  return result;
}


/* =====================================================
   UNITY ASSET STORE SALES
   - Official On Sale, Flash Deals, New Release Discounts
   - Each product must have a verifiable discounted price
   - Do not invent original prices or sale deadlines
   ===================================================== */

const UNITY_SALE_LISTINGS = [
  "https://assetstore.unity.com/listing?f-ec_sale_filters=on_sale",
  "https://assetstore.unity.com/listing?f-ec_sale_filters=flash_deal",
  "https://assetstore.unity.com/listing?f-ec_sale_filters=new_release_discount",
  "https://assetstore.unity.com/publisher-sale"
];

function unityProductLinks(html) {
  const cleaned = String(html || "")
    .replace(/\\u002F/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");
  const seen = new Set();
  const result = [];
  const expressions = [
    /(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/(?:[a-z\d._~%\-]+\/){0,6}[a-z\d._~%\-]*-\d{4,9}(?=[?\s"'<]|$)/gi,
    /(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/package\/\d{4,9}(?=[?\s"'<]|$)/gi
  ];
  for (const expression of expressions) {
    for (const match of cleaned.matchAll(expression)) {
      let url = match[0];
      if (url.startsWith("/")) url = "https://assetstore.unity.com" + url;
      url = url.replace(/&quot;.*$/, "");
      try {
        const object = new URL(url);
        if (!["assetstore.unity.com", "marketplace.unity.com"].includes(object.hostname)) continue;
        const canonical = object.origin + object.pathname.replace(/\/$/, "");
        if (seen.has(canonical)) continue;
        seen.add(canonical);
        result.push(canonical);
      } catch {}
    }
  }
  return result;
}

function unitySalePrices(html) {
  const visible = textOnly(html).slice(0, 180000);
  // The Unity Store presents: current price, original price, discount.
  const regex = /(?:US\$|\$)\s*([\d,]+(?:\.\d{1,2})?)\s*(?:US\$|\$)\s*([\d,]+(?:\.\d{1,2})?)\s*-\s*(\d{1,2})\s*%/gi;
  for (const match of visible.matchAll(regex)) {
    const current = Number(match[1].replace(/,/g, ""));
    const original = Number(match[2].replace(/,/g, ""));
    const discount = Number(match[3]);
    if (!Number.isFinite(current) || !Number.isFinite(original)) continue;
    if (!(current > 0 && original > current && discount > 0 && discount < 100)) continue;
    if (Math.abs((1-current/original)*100 - discount) > 2.5) continue;
    return {
      price: "$" + current.toFixed(2),
      oldPrice: "$" + original.toFixed(2),
      discount
    };
  }
  return null;
}

function unityProductTitle(html, url) {
  const tags = String(html || "").match(/<meta\b[^>]*>/gi) || [];
  for (const tag of tags) {
    const name = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    if (!["og:title", "twitter:title"].includes(name)) continue;
    const value = tidy(attr(tag, "content").replace(/\s*\|\s*Unity Asset Store.*$/i, ""), 160);
    if (value) return value;
  }
  const heading = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  if (heading) {
    const title = tidy(textOnly(heading[1]), 160);
    if (title) return title;
  }
  const slug = new URL(url).pathname.split("/").filter(Boolean).pop() || "";
  return tidy(slug.replace(/-\d+$/, "").replace(/-/g, " "), 160);
}

function unityListingEntries(html) {
  const cleaned=String(html||"").replace(/\\u002F/gi,"/").replace(/\\\//g,"/")
    .replace(/&amp;/g,"&");
  const expression=/(?:https?:\/\/(?:assetstore|marketplace)\.unity\.com)?\/packages\/(?:[a-z\d._~%\-]+\/){0,6}[a-z\d._~%\-]*-\d{4,9}(?=[?\s"'<]|$)/gi;
  const seen=new Map();
  const found=[...cleaned.matchAll(expression)];
  for (let i=0;i<found.length;i++) {
    let url=found[i][0];
    if (url.startsWith("/"))url="https://assetstore.unity.com"+url;
    if (!validStoreURL(url,"UNITY"))continue;
    const canonical=new URL(url);url=canonical.origin+canonical.pathname.replace(/\/$/,"");
    // Một sản phẩm có nhiều link trùng. Giới hạn cửa sổ tại link sản phẩm kế tiếp.
    const next=found.slice(i+1).find(x=>x[0]!==found[i][0]);
    const stop=Math.min(cleaned.length,found[i].index+4800,next?next.index:cleaned.length);
    const piece=cleaned.slice(Math.max(0,found[i].index-200),stop);
    const visible=textOnly(piece);
    if (/Sale starts\s+\d/i.test(visible.slice(0,200)) && !/Sale ends/i.test(visible)) continue;
    let title="";
    const anchors=[...piece.matchAll(/<a\b[^>]*>([\s\S]{0,500}?)<\/a>/gi)];
    for (const a of anchors) {
      if (!a[0].includes(url.split("/").pop()))continue;
      const t=textOnly(a[1]);if (t.length>3 && t.length<160 && !/^(free|sale|view|learn more)$/i.test(t)) {title=t;break}
    }
    if (!title) {
      const img=piece.match(/<img\b[^>]*>/i)?.[0]||"";
      title=tidy(attr(img,"alt"),160);
    }
    if (!title)title=unityProductTitle("",url);
    const price=unitySalePrices(cleaned.slice(found[i].index,stop));
    const old=seen.get(url);
    if (!old || (!old.price && price)) seen.set(url,{url,title,price});
  }
  return [...seen.values()];
}

async function scanUnitySales() {
  const listings=await Promise.allSettled(UNITY_SALE_LISTINGS.map(async link=>{
    const r=await fetch(link,{redirect:"follow",headers:{Accept:"text/html"},signal:AbortSignal.timeout(9000)});
    if (!r.ok||!String(r.headers.get("content-type")||"").includes("html"))throw new Error("Unity Sale HTTP "+r.status);
    return (await r.text()).slice(0,4500000);
  }));
  if (listings.every(item=>item.status==="rejected"))throw new Error("Không lấy được 3 danh mục Sale Unity");
  const candidates=new Map();
  for (const listing of listings) {
    if (listing.status!=="fulfilled")continue;
    for (const item of unityListingEntries(listing.value)) {
      const old=candidates.get(item.url);
      if (!old || (!old.price && item.price))candidates.set(item.url,item);
    }
  }
  if (!candidates.size) throw new Error("Unity Sale không trả về liên kết sản phẩm");
  const all=[...candidates.values()].slice(0,120);
  const verified=[];
  let cursor=0;
  async function worker(){while(cursor<all.length){
    const item=all[cursor++];
    // Khi dữ liệu giá đã ở danh sách chính thức, không cần truy vấn lại từng trang.
    let price=item.price;
    let page=null;
    if (!price) {
      // Một phần sản phẩm chỉ xuất hiện giá trên trang chi tiết.
      // Giới hạn 30 request bổ sung để tránh quá tải.
      if (cursor>30) continue;
      try{page=await fetchStorePage({source:"UNITY",url:item.url});
        price=unitySalePrices(page.html)}catch{}
    }
    if (!price || !validDiscountPair(price.price,price.oldPrice,price.discount))continue;
    const image=page?.html?metaImage(page.html,page.url):"";
    verified.push({id:"UNITY_SALE_"+item.url.split("/").pop(),source:"UNITY",
      category:"ASSET",dealType:"SALE",asset:true,platform:"Unity",kind:"Unity Asset Sale",
      title:item.title,url:item.url,image:imageHostAllowed(image,"UNITY")?image:"",
      oldPrice:price.oldPrice,price:price.price,discount:price.discount,
      checkedAt:new Date().toISOString(),confidence:"HIGH"});
  }}
  await Promise.all(Array.from({length:5},worker));
  return uniqueOffers(verified);
}

async function scanUnityFree() {
  const listings=[
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0",
    "https://assetstore.unity.com/listing?nf-ec_price_filter=0...0&sortCriteria=%40first_published_at+descending"
  ];
  const responses=await Promise.allSettled(listings.map(async link=>{
    const r=await fetch(link,{signal:AbortSignal.timeout(9500),headers:{Accept:"text/html"}});
    if(!r.ok)throw new Error("Unity Free HTTP "+r.status);
    return (await r.text()).slice(0,4500000);
  }));
  if (responses.every(r=>r.status==="rejected"))throw new Error("Unity Free chưa trả được danh mục");
  const items=new Map();
  for(const response of responses){
    if(response.status!=="fulfilled")continue;
    for(const item of unityListingEntries(response.value).slice(0,96)){
      items.set(item.url,{id:"UNITY_FREE_"+item.url.split("/").pop(),source:"UNITY",
        category:"ASSET",dealType:"FREE",asset:true,freePermanent:true,platform:"Unity",
        kind:"Game Asset",title:item.title,url:item.url,image:"",oldPrice:"",
        price:"Miễn phí",discount:0,checkedAt:new Date().toISOString(),confidence:"HIGH"});
    }
  }
  if(!items.size)throw new Error("Unity Free không tìm thấy liên kết sản phẩm");
  const values=[...items.values()];
  let cursor=0;
  async function coverWorker(){while(cursor<Math.min(values.length,18)){
    const offer=values[cursor++];
    try{
      const page=await fetchStorePage(offer);
      if(!page.html)continue;
      const image=metaImage(page.html,page.url);
      if(imageHostAllowed(image,"UNITY"))offer.image=image;
      const title=unityProductTitle(page.html,page.url);
      if(cleanProductTitle(title))offer.title=title;
    }catch{}
  }}
  await Promise.all(Array.from({length:3},coverWorker));
  return uniqueOffers(values);
}

/* =====================================================
   UNITY PUBLISHER GIVEAWAY — OFFICIAL COUPON / WEEKLY
   Keeps the original GAS publisher-sale feature as a separate verified feed.
   ===================================================== */
function unityPacificDeadline(match) {
  try {
    const local = new Date(match[1] + " 12:00:00 GMT");
    if (!Number.isFinite(local.getTime())) return "";
    let hour = Number(match[2]) % 12 + (/pm/i.test(match[4]) ? 12 : 0);
    const minute = Number(match[3]);
    const preliminary = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12);
    const short = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles", timeZoneName: "shortOffset"
    }).formatToParts(new Date(preliminary)).find(x => x.type === "timeZoneName")?.value || "GMT-8";
    const zone = short.match(/(?:GMT|UTC)([+-])(\d{1,2})(?::(\d{2}))?/);
    const offset = zone ? (zone[1] === "-" ? -1 : 1) *
      (Number(zone[2])*60 + Number(zone[3] || 0)) : -480;
    return new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),
      local.getUTCDate(),hour,minute) - offset * 60000).toISOString();
  } catch { return ""; }
}
function unityPublisherGiveawayFromHTML(html) {
  const visible = textOnly(html).replace(/\s+/g," ");
  const match = visible.match(
    /Publisher asset giveaway\s+(.{2,160}?)\s+Add this week['’]s featured asset to your cart, then enter the coupon code\s+([A-Z0-9_-]{4,40})\s+at checkout/i
  );
  if (!match) return [];
  const title = cleanProductTitle(match[1]);
  const coupon = match[2].toUpperCase();
  if (!title) return [];
  const expiryMatch = visible.match(
    /(?:sale and related free asset )?promotion ends?\s+([A-Za-z]+ \d{1,2}, \d{4})\s+at\s+(\d{1,2}):(\d{2})(am|pm)\s+PT/i
  );
  const endsAt = expiryMatch ? unityPacificDeadline(expiryMatch) : "";
  if (endsAt && timestamp(endsAt) <= Date.now()) return [];
  // Extract original price only from the very same named product in the visible publisher listing.
  // No real original price => 'COUPON', not an invented 'SALE100'.
  let oldPrice = "";
  for (const occurrence of visible.matchAll(new RegExp(title.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"gi"))) {
    const near = visible.slice(occurrence.index, occurrence.index + title.length + 95);
    const pair = near.match(/(?:US\$|\$)\s*([\d,.]+)\s*(?:US\$|\$)\s*([\d,.]+)\s*-\s*(\d{1,3})%/);
    if (!pair) continue;
    const current = "$"+pair[1], original = "$"+pair[2], discount = Number(pair[3]);
    if (validDiscountPair(current,original,discount)) {oldPrice=original;break;}
  }
  const product = unityProductLink(html,title);
  const item = {
    id: "UNITY_WEEKLY_"+coupon, source:"UNITY", category:"ASSET", asset:true,
    platform:"Unity",kind:"Unity Publisher Giveaway",title,
    url:"https://assetstore.unity.com/publisher-sale", productUrl:product,
    coupon, oldPrice, price:oldPrice ? "Miễn phí" : "Miễn phí với mã", priceAfterCoupon:0,
    dealType:oldPrice?"SALE100":"COUPON", discount:oldPrice?100:0,
    endsAt, checkedAt:new Date().toISOString(),
    confidence:endsAt?"HIGH":"REVIEW"
  };
  // Keep the coupon claim URL (where conditions/code are published), not a random search result.
  return uniqueOffers([item]);
}
async function scanUnityPublisherGiveaway() {
  const page = await fetchStorePage({source:"UNITY",url:"https://assetstore.unity.com/publisher-sale"});
  if (!page.html) throw new Error("Unity Publisher Giveaway chưa phản hồi");
  const result = unityPublisherGiveawayFromHTML(page.html);
  if (!result.length) throw new Error("Unity chưa công bố mã giveaway đang có hiệu lực");
  return result;
}

/* =====================================================
   ITCH.IO GAME ASSETS + FAB UNREAL ASSETS
   - Giữ riêng Game và Asset
   - Asset giảm giá cũng xuất hiện ở mục Sales
   - Không tự tạo giá hoặc thời hạn thiếu nguồn kiểm chứng
   ===================================================== */

function itchAssetCells(html) {
  return String(html || "").match(
    /<div\b[^>]*class=["'][^"']*\bgame_cell\b[^"']*["'][\s\S]*?(?=<div\b[^>]*class=["'][^"']*\bgame_cell\b|$)/gi
  ) || [];
}

function itchAssetItem(row, dealType) {
  const links = row.match(/<a\b[^>]*>/gi) || [];
  const link = links.map(a => attr(a,"href"))
    .find(value => validStoreURL(value,"ITCH"));
  if (!link) return null;
  const title = textOnly(row.match(/class=["'][^"']*game_title[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ||
    row.match(/<a\b[^>]*class=["'][^"']*(?:title|game_link)[^"']*["'][^>]*>([\s\S]*?)<\/a>/i)?.[1] || "");
  if (!title || /\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|knifes|pistols?)\b/i.test(title)) return null;
  const imgTag = row.match(/<img\b[^>]*>/i)?.[0] || "";
  const image = attr(imgTag,"data-lazy_src") || attr(imgTag,"src");
  const text = textOnly(row);
  const percentage = Number(text.match(/-\s*(\d{1,3})\s*%/)?.[1] || 0);
  const amounts = [...text.matchAll(/(?:US\$|\$|€|£)\s*\d[\d,.]*/g)].map(x=>x[0]);
  if (dealType === "SALE" && !(percentage > 0 && percentage < 100)) return null;
  const rankedPrices=amounts.map(price=>({price,n:priceNumber(price)}))
    .filter(x=>Number.isFinite(x.n)).sort((a,b)=>a.n-b.n);
  const low=rankedPrices[0];
  const high=rankedPrices[rankedPrices.length-1];
  if (dealType === "SALE" && (!low||!high||!validDiscountPair(low.price,high.price,percentage))) return null;
  if (dealType === "FREE" && /\b(?:paid|buy for)\s*(?:\$|€|£)\s*[1-9]/i.test(text)) return null;
  return {
    id: "ITCH_ASSET_" + dealType + "_" + link,
    source: "ITCH", category: "ASSET", dealType, asset: true,
    platform: "Engine-agnostic", kind: "Game Asset", freePermanent: dealType === "FREE",
    title, url: link,
    image,
    oldPrice: dealType === "SALE" ? high.price : "",
    price: dealType === "FREE" ? "Miễn phí" : low.price,
    discount: dealType === "SALE" ? percentage : 0,
    confidence: dealType === "FREE" ? "HIGH" : amounts.length ? "HIGH" : "REVIEW",
    checkedAt: new Date().toISOString()
  };
}

async function scanItchAssets(dealType) {
  const link = dealType === "SALE"
    ? "https://itch.io/game-assets/on-sale"
    : "https://itch.io/game-assets/free";
  const response = await fetch(link, {
    signal: AbortSignal.timeout(8500),
    headers: {Accept:"text/html"}
  });
  if (!response.ok) throw new Error("itch.io chưa cập nhật danh sách Asset");
  const html = (await response.text()).slice(0,800000);
  const offers = itchAssetCells(html)
    .map(row=>itchAssetItem(row,dealType)).filter(Boolean);
  return uniqueOffers(offers).slice(0,48);
}

function fabOfferDeadline(html) {
  const heading = textOnly(html).match(
    /Limited-Time Free\s*\(Until\s+([A-Za-z]+)\s+(\d{1,2})\s+at\s+(\d{1,2}):(\d{2})\s*(AM|PM)\s*ET/i
  );
  if (!heading) return "";
  const months = ["january","february","march","april","may","june","july","august","september","october","november","december"];
  const month = months.indexOf(heading[1].toLowerCase());
  if (month < 0) return "";
  const day = Number(heading[2]);
  const hh = Number(heading[3])%12 + (heading[5].toUpperCase()==="PM" ? 12 : 0);
  const mm = Number(heading[4]);
  const current = new Date();
  let year=current.getUTCFullYear();
  const dateUTC=(y)=>Date.UTC(y,month,day,hh,mm);
  if (dateUTC(year)<Date.now()-7*86400000) year++;
  // ET is Eastern US local time. Derive its daylight-saving offset.
  const guessed = new Date(dateUTC(year));
  const name = new Intl.DateTimeFormat("en-US",{
    timeZone:"America/New_York",timeZoneName:"shortOffset",hour:"2-digit"
  }).formatToParts(guessed).find(x=>x.type==="timeZoneName")?.value || "";
  const offset = Number(name.match(/GMT(-?\d+)/)?.[1]);
  if (!Number.isFinite(offset)) return "";
  return new Date(dateUTC(year)-offset*3600000).toISOString();
}

const FAB_OFFICIAL_PAGES = {
  FREE: "https://www.fab.com/limited-time-free",
  SALE: "https://www.fab.com/search?min_discount_percentage=1"
};

function fabListingLinks(html) {
  const seen = new Set();
  const result = [];
  const text = String(html || "")
    .replace(/\\u002f/gi,"/")
    .replace(/\\\//g,"/")
    .replace(/&amp;/g,"&");
  const regex = /(?:https?:\/\/www\.fab\.com)?\/listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
  for (const match of text.matchAll(regex)) {
    const url = match[0].startsWith("/") ? "https://www.fab.com" + match[0] : match[0];
    if (!validStoreURL(url,"FAB") || seen.has(url)) continue;
    seen.add(url);
    result.push({url, position: match.index});
  }
  return result;
}

function fabSalePrice(text) {
  const value = textOnly(text);
  // Fab sale cards show: -50% $99.99 $199.99
  const regexes = [
    /-\s*(\d{1,3})\s*%[\s\S]{0,150}?(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,150}?(?:US\$|\$)\s*([\d,.]+)/i,
    /(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,80}?(?:US\$|\$)\s*([\d,.]+)[\s\S]{0,80}?-\s*(\d{1,3})\s*%/i
  ];
  for (let i=0;i<regexes.length;i++) {
    const m=value.match(regexes[i]);
    if (!m) continue;
    const discount=Number(i===0 ? m[1] : m[3]);
    const current=Number((i===0 ? m[2] : m[1]).replace(/,/g,""));
    const original=Number((i===0 ? m[3] : m[2]).replace(/,/g,""));
    if (!(original>current && current>0 && discount>0 && discount<100)) continue;
    if (Math.abs(100*(1-current/original)-discount)>3) continue;
    return {price:"$"+current.toFixed(2),oldPrice:"$"+original.toFixed(2),discount};
  }
  return null;
}

async function scanFabAssets(dealType) {
  const pageURL = FAB_OFFICIAL_PAGES[dealType];
  const response = await fetch(pageURL, {
    signal: AbortSignal.timeout(8500),
    headers: {Accept:"text/html"}
  });
  if (!response.ok) throw new Error("Fab tạm thời chưa trả danh sách ưu đãi");
  const html = (await response.text()).slice(0,1200000);
  const links = fabListingLinks(html).slice(0,dealType === "FREE" ? 14 : 20);
  if (!links.length) return [];
  const freeDeadline = dealType === "FREE" ? fabOfferDeadline(html) : "";
  if (freeDeadline && timestamp(freeDeadline) <= Date.now()) return [];
  const offers = [];
  let cursor = 0;
  async function worker() {
    while (cursor < links.length) {
      const current = links[cursor++];
      try {
        const product = await fetchStorePage({source:"FAB",url:current.url});
        if (!product.html) continue;
        const title = tidy(
          textOnly(product.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] ||
            (product.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s*\|\s*Fab.*$/i,"")),160);
        if (!title || /\b(casino|betting|gambling|poker|adult only|nsfw|porn|weapons?|guns?|rifles?|knives|knifes|pistols?)\b/i.test(title)) continue;
        const image = metaImage(product.html,product.url);
        // Only use a short price window belonging to the same product card.
        const nextLink = links.find(link => link.position > current.position);
        const stop = Math.min(html.length, current.position + 1800,
          nextLink ? nextLink.position : html.length);
        const segment = html.slice(current.position, stop);
        const prices = dealType === "SALE"
          ? fabSalePrice(segment) || fabSalePrice(product.html.slice(0,6000))
          : null;
        if (dealType === "SALE" && !prices) continue;
        offers.push({
          id:"FAB_ASSET_"+dealType+"_"+current.url.split("/").pop(),
          source:"FAB",category:"ASSET",dealType,asset:true,
          platform:/Included formats[\s\S]{0,600}Unreal Engine/i.test(textOnly(product.html))
            ? "Unreal Engine" : "Fab",
          kind:"Fab Game Asset",title,url:current.url,
          image:imageHostAllowed(image,"FAB") ? image : "",
          oldPrice:prices?.oldPrice || "",
          price:dealType === "FREE" ? "Miễn phí" : prices.price,
          discount:prices?.discount || 0,
          freePermanent:false,
          endsAt:freeDeadline,
          checkedAt:new Date().toISOString(),
          verifiedAt:new Date().toISOString(),
          confidence:"HIGH"
        });
      } catch {}
    }
  }
  await Promise.all(Array.from({length:3},worker));
  return uniqueOffers(offers);
}

async function scanFabPermanentFree() {
  const listingURL="https://www.fab.com/search?is_free=1";
  const response=await fetch(listingURL,{
    signal:AbortSignal.timeout(9000),headers:{Accept:"text/html"}
  });
  if(!response.ok)throw new Error("Fab Free HTTP "+response.status);
  const html=(await response.text()).slice(0,1300000);
  const links=fabListingLinks(html).slice(0,14);
  const offers=[];
  let cursor=0;
  async function worker(){while(cursor<links.length){
    const item=links[cursor++];
    try{
      const page=await fetchStorePage({source:"FAB",url:item.url});
      if(!page.html)continue;
      const heading=page.html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "";
      const title=cleanProductTitle(textOnly(heading) ||
        textOnly(page.html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]||"")
          .replace(/\s*\|\s*Fab.*$/i,""));
      if(!title)continue;
      // No unverified HTML snippets or guessed discounts.
      const image=metaImage(page.html,item.url);
      const visible=textOnly(page.html.slice(0,100000));
      const isFree=/\bFree\b/i.test(visible.slice(0,1800)) ||
        /(?:\$|USD\s*)0(?:\.00)?\b/.test(visible.slice(0,2500));
      if(!isFree)continue;
      offers.push({id:"FAB_FREE_"+item.url.split("/").pop(),source:"FAB",category:"ASSET",
        asset:true,dealType:"FREE",freePermanent:true,platform:"Fab",kind:"Game Asset",
        title,url:item.url,image:imageHostAllowed(image,"FAB")?image:"",
        price:"Miễn phí",discount:0,checkedAt:new Date().toISOString(),confidence:"REVIEW"});
    }catch{}
  }}
  await Promise.all(Array.from({length:3},worker));
  return uniqueOffers(offers);
}

/* =====================================================
   GOOGLE APPS SCRIPT
   ===================================================== */

async function gasOffers(
  env,
  source = "ALL",
  limit = 100
) {
  if (!env.GAS_URL) {
    throw new Error("Missing GAS_URL");
  }

  const url = new URL(env.GAS_URL);

  url.searchParams.set(
    "action",
    "offers"
  );

  url.searchParams.set(
    "source",
    source
  );

  url.searchParams.set(
    "limit",
    String(limit)
  );

  const response = await fetch(
    url.href,
    {
      redirect: "follow"
    }
  );

  if (!response.ok) {
    throw new Error(
      "Google Apps Script HTTP " +
      response.status
    );
  }

  const data = await response.json();

  if (
    !data.ok ||
    !Array.isArray(data.offers)
  ) {
    throw new Error(
      "Nguồn tổng hợp chưa trả danh sách ưu đãi (kiểm tra phiên bản Google Apps Script)"
    );
  }

  return data;
}

async function touchSubscriber(
  psid,
  mode,
  preference,
  eventId,
  env
) {
  if (
    !env.GAS_URL ||
    !env.BRIDGE_SECRET
  ) {
    throw new Error(
      "Missing GAS configuration"
    );
  }

  const response = await fetch(
    env.GAS_URL,
    {
      method: "POST",
      redirect: "follow",
      headers: {
        "Content-Type":
          "text/plain;charset=UTF-8"
      },
      body: JSON.stringify({
        action: "touch",
        psid,
        mode,
        preference,
        eventId,
        secret: env.BRIDGE_SECRET
      })
    }
  );

  if (!response.ok) {
    throw new Error(
      "GAS HTTP " +
      response.status
    );
  }

  const data = await response.json();

  if (
    !data.ok ||
    typeof data.subscription?.enabled !==
      "boolean"
  ) {
    throw new Error(
      "Invalid subscriber response"
    );
  }

  return data;
}

/* =====================================================
   COMBINED CATALOG
   ===================================================== */

/* =====================================================
   PERSISTENT CATALOG — 6 STORES, NO RESCAN ON PAGE VISIT
   FG_CATALOG preferred; FG_POSTS fallback (separate key prefix)
   ===================================================== */
const CATALOG_PREFIX="catalog:v16:";
const STORE_FEED_TTL_MS=5*60*1000;
/* V16.1: Missing KV binding must not erase scan results or throw on all stores.
   The Cache API is a LOCAL, BEST-EFFORT fallback; persistent global data
   and Facebook deduplication still require real KV bindings. */
function catalogKV(env){
  for(const binding of [env.FG_CATALOG,env.FG_POSTS]){
    if(binding && typeof binding.get==="function" && typeof binding.put==="function") return binding;
  }
  return null;
}
function snapshotKey(store){return CATALOG_PREFIX+store}
const recentSnapshots=new Map();
function snapshotCacheRequest(store){
  const url=new URL("/api/_stored-catalog",CONFIG.SITE_URL);
  url.searchParams.set("store",store);
  return new Request(url.toString());
}
async function readSnapshot(env,store){
  const kv=catalogKV(env);
  if(kv){
    try{
      const record=await kv.get(snapshotKey(store),"json");
      if(record && Array.isArray(record.offers)){
        recentSnapshots.set(store,record);
        return record;
      }
    }catch(error){console.error("Catalog KV read:",store,tidy(error.message))}
  }
  const local=recentSnapshots.get(store);
  if(local && Array.isArray(local.offers)) return local;
  try{
    const response=await caches.default.match(snapshotCacheRequest(store));
    if(response?.ok){
      const record=await response.json();
      if(record && Array.isArray(record.offers)){
        recentSnapshots.set(store,record);
        return record;
      }
    }
  }catch(error){console.warn("Catalog cache read:",store,tidy(error.message))}
  return null;
}
async function writeSnapshot(env,store,value){
  recentSnapshots.set(store,value);
  const kv=catalogKV(env);
  if(kv){
    try{
      await kv.put(snapshotKey(store),JSON.stringify(value));
      return "KV";
    }catch(error){
      console.error("Catalog KV write:",store,tidy(error.message));
      // Keep the current scan on temporary cache if the KV is inaccessible.
    }
  }
  try{
    const response=new Response(JSON.stringify(value),{
      headers:{"Content-Type":"application/json; charset=utf-8",
        "Cache-Control":"public, max-age=21600"}
    });
    await caches.default.put(snapshotCacheRequest(store),response);
    return "TEMPORARY_CACHE";
  }catch(error){
    console.error("Catalog temporary cache:",store,tidy(error.message));
    return "MEMORY_ONLY";
  }
}
function storeFeeds(store,env){
  const jobs=[];
  const add=(kind,load)=>jobs.push({kind,load});
  switch(store){
    case "STEAM":
      add("free-permanent",scanSteamPermanentFree);
      add("free-giveaway",scanSteamFree);
      add("sale",()=>scanSteam("SALE"));
      add("sale-featured",scanSteamFeaturedDeals);
      add("demo",()=>scanSteam("DEMO"));break;
    case "EPIC":
      add("free",scanEpicFree);add("sale",scanEpicSales);break;
    case "GOG":
      add("free",scanGogFree);add("sale",scanGogSales);break;
    case "ITCH":
      add("game-free",scanItchFreeGames);
      add("game-sale",()=>scanItchCatalog("SALE"));
      add("demo",()=>scanItchCatalog("DEMO"));
      add("asset-free",()=>scanItchAssets("FREE"));
      add("asset-sale",()=>scanItchAssets("SALE"));break;
    case "UNITY":
      add("asset-free",scanUnityFree);add("asset-sale",scanUnitySales);
      add("publisher-giveaway",scanUnityPublisherGiveaway);break;
    case "FAB":
      add("asset-free",()=>scanFabAssets("FREE"));
      add("asset-permanent-free",scanFabPermanentFree);
      add("asset-sale",()=>scanFabAssets("SALE"));break;
  }
  // The user's existing GAS API does not support source=FAB. Never call it that way.
  if(env.GAS_URL && store!=="FAB") add("nguồn tổng hợp", async()=>{
    const response=await gasOffers(env,store,800);
    return uniqueOffers(response.offers).filter(x=>normalizedSource(x.source)===store);
  });
  return jobs;
}
async function refreshStore(env,store,{force=false}={}){
  if(!CONFIG.SOURCES.includes(store))throw new Error("Nguồn không hợp lệ");
  const old=await readSnapshot(env,store);
  const age=old?.checkedAt?Date.now()-timestamp(old.checkedAt):Infinity;
  if(!force&&age<STORE_FEED_TTL_MS)return {...old,skipped:"recent"};
  const jobs=storeFeeds(store,env),results=await Promise.allSettled(jobs.map(j=>j.load()));
  const feeds={...old?.feeds};const errors=[];let changed=false;
  for(let i=0;i<jobs.length;i++){
    const job=jobs[i],result=results[i];
    if(result.status==="fulfilled"){
      const items=Array.isArray(result.value)?result.value:(result.value?.offers||[]);
      if(!Array.isArray(items)){
        errors.push({source:store,feed:job.kind,message:"Định dạng dữ liệu không phù hợp"});
        continue;
      }
      const current=uniqueOffers(items);
      const previous=feeds[job.kind]?.offers||[];
      if(!current.length && previous.length &&
        (Date.now()-timestamp(feeds[job.kind]?.checkedAt))<12*3600000){
        errors.push({source:store,feed:job.kind,message:"Lần cập nhật này chưa có kết quả; đang giữ dữ liệu cũ còn hiệu lực"});
      }else{
        feeds[job.kind]={offers:current,checkedAt:new Date().toISOString()};
        changed=true;
      }
    }else{
      errors.push({source:store,feed:job.kind,message:tidy(result.reason?.message||result.reason,155)});
    }
  }
  // Keep last verified feed if upstream is blocked. Never replace a good snapshot with empty errors.
  const collected=Object.values(feeds).flatMap(feed=>feed?.offers||[]);
  const offers=uniqueOffers(collected).filter(x=>normalizedSource(x.source)===store);
  const record={source:store,offers,feeds,errors,updatedAt:new Date().toISOString(),
    checkedAt:new Date().toISOString(),lastSuccessAt:changed?new Date().toISOString():old?.lastSuccessAt||"",
    state:errors.length?(changed?"partial":"stale"):"ok"};
  if(!changed&&!old){record.state="unavailable"}
  const storage=await writeSnapshot(env,store,record);
  record.storage=storage;
  return record;
}
async function catalogStatus(env){
  const snapshots=await Promise.all(CONFIG.SOURCES.map(store=>readSnapshot(env,store)));
  const sources=CONFIG.SOURCES.map((store,i)=>({
    source:store,ready:!!snapshots[i],count:snapshots[i]?.offers?.length||0,
    state:snapshots[i]?.state||"pending",updatedAt:snapshots[i]?.lastSuccessAt||"",
    deals:Object.fromEntries(["FREE","SALE100","SALE","COUPON","DEMO"].map(deal=>[
      deal,(snapshots[i]?.offers||[]).filter(item=>item.dealType===deal).length])),
    feedCounts:Object.fromEntries(Object.entries(snapshots[i]?.feeds||{}).map(([name,feed])=>[
      name,feed?.offers?.length||0]))
  }));
  return {ok:true,version:CONFIG.VERSION,sources,readyStores:sources.filter(x=>x.ready).length,
    storage:{catalog:catalogKV(env)?"KV":"TEMPORARY_CACHE",
      persistent:!!catalogKV(env),
      facebookHistory:env.FG_POSTS&&typeof env.FG_POSTS.put==="function"?"KV":"MISSING",
      requiredBindings:["FG_CATALOG","FG_POSTS"],
      help:"Workers & Pages > free-games-messenger > Settings > Bindings: kết nối KV FG_CATALOG và FG_POSTS."}};
}
async function getCatalog(env,{category="ALL",source="ALL",limit=900,ctx}={}){
  category=String(category).toUpperCase();source=String(source).toUpperCase();
  const selectedStores=source==="ALL"?CONFIG.SOURCES:[source];
  const snapshots=await Promise.all(selectedStores.map(store=>readSnapshot(env,store)));
  const entries=[];const errors=[];const status=[];const dates=[];
  for(let i=0;i<selectedStores.length;i++){
    const store=selectedStores[i],snapshot=snapshots[i];
    if(!snapshot){status.push({source:store,feed:"danh mục",ok:false,count:0,state:"pending"});continue;}
    entries.push(...snapshot.offers);
    errors.push(...(snapshot.errors||[]));
    dates.push(timestamp(snapshot.lastSuccessAt));
    status.push({source:store,feed:"danh mục",ok:snapshot.state==="ok",count:snapshot.offers.length,state:snapshot.state});
  }
  let offers=uniqueOffers(entries).filter(item=>
    (source==="ALL"||normalizedSource(item.source)===source) &&
    (category==="ALL" ||
      (category==="ASSET"&&item.category==="ASSET") ||
      (category==="FREE"&&item.dealType==="FREE") ||
      (category==="SALE100"&&item.dealType==="SALE100") ||
      (category==="SALE"&&item.dealType==="SALE") ||
      (category==="COUPON"&&item.dealType==="COUPON") ||
      (category==="DEMO"&&item.dealType==="DEMO")));
  if(source==="ALL"){
    const buckets=new Map(CONFIG.SOURCES.map(x=>[x,[]]));
    for(const item of offers)buckets.get(normalizedSource(item.source))?.push(item);
    const balanced=[];let more=true;
    while(more){more=false;for(const store of CONFIG.SOURCES){
      const item=buckets.get(store)?.shift();if(item){balanced.push(item);more=true}
    }}offers=balanced;
  }
  return {offers:offers.slice(0,Math.max(1,Math.min(1500,limit))),
    updatedAt:dates.filter(Boolean).length?new Date(Math.max(...dates.filter(Boolean))).toISOString():"",
    errors,status,cached:true,readyStores:snapshots.filter(Boolean).length,
    pendingSources:selectedStores.filter((_,i)=>!snapshots[i])};
}

/* =====================================================
   MESSENGER
   ===================================================== */

function quickButtons(items) {
  return items.map(
    ([title, payload]) => ({
      content_type: "text",
      title,
      payload
    })
  );
}

function menuButtons(state) {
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

function preferenceButtons(state) {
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

function subscriberText(state) {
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

async function messengerSend(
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

function messengerText(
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

function parseCommand(value) {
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

async function installMessengerMenu(env) {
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

/* =====================================================
   THẺ SẢN PHẨM MESSENGER — ẢNH, GIÁ, NÚT NHẬN ƯU ĐÃI
   ===================================================== */

function messengerOfferElement(item, image) {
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

async function messengerSendOfferCards(psid, offers, env, state, mode = "RESPONSE") {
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

async function messengerHome(psid, state, env) {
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

function messengerFollow(psid, state, env) {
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

async function messengerOffers(psid, selection, state, env, offset = 0) {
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

async function messengerHandle(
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

async function messengerWebhook(data, env) {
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

/* =====================================================
   FACEBOOK PAGE POSTS
   ===================================================== */

function facebookCaption(offer) {
  const asset=offer.category==="ASSET";
  const demo=offer.dealType==="DEMO";
  const sale100=offer.dealType==="SALE100";
  const sale=offer.dealType==="SALE";
  const prefix=asset?"🧩 ASSET":"🎮 GAME";
  const heading=demo?"🎮 BẢN CHƠI THỬ":offer.dealType==="COUPON"?prefix+" MIỄN PHÍ VỚI MÃ":sale100?prefix+" GIẢM 100%":
    sale?prefix+" ĐANG GIẢM GIÁ":prefix+" MIỄN PHÍ";
  const lines=[heading,"━━━━━━━━━━━━━━━━━━","","✨ "+offer.title,"",
    "🏬 Nền tảng: "+sourceName(offer.source)];
  if(sale100||sale){
    lines.push("💰 Giá gốc: "+offer.oldPrice,
      "🏷️ Giá hiện tại: "+(sale100?"Miễn phí":offer.price),
      "📉 Mức giảm: "+offer.discount+"%");
  }else if(offer.dealType==="COUPON"){
    lines.push("🎟️ Nhập mã khi thanh toán để nhận miễn phí.");
    if(offer.oldPrice)lines.push("💰 Giá gốc: "+offer.oldPrice);
  }else if(demo)lines.push("Bản chơi thử miễn phí — không phải trò chơi đầy đủ.");
  else lines.push("🎁 Giá hiện tại: Miễn phí (không phải chương trình giảm 100%)");
  if(offer.endsAt)lines.push("⏰ Hạn nhận: "+dateVN(offer.endsAt)+" (GMT+7)");
  else lines.push("⏰ Cửa hàng chưa công bố thời hạn");
  if(offer.coupon)lines.push("🎟️ Mã ưu đãi: "+offer.coupon);
  lines.push("","🔗 XEM VÀ NHẬN TẠI CỬA HÀNG",offer.url,
    "","🌐 Xem thêm ưu đãi:",CONFIG.SITE_URL,
    "","#FGUA #"+(asset?"GameAssets":"GameDeals")+" #"+(sale100?"Sale100":sale?"GameSale":"FreeGames"));
  return lines.join("\n");
}

async function graphPost(path, data, env) {
  if (!env.PAGE_ACCESS_TOKEN) {
    throw new Error(
      "Missing PAGE_ACCESS_TOKEN"
    );
  }

  const response = await fetch(
    CONFIG.GRAPH + path,
    {
      method: "POST",
      headers: {
        Authorization:
          "Bearer " +
          env.PAGE_ACCESS_TOKEN,
        "Content-Type":
          "application/x-www-form-urlencoded"
      },
      body:
        new URLSearchParams(
          data
        ).toString()
    }
  );

  const text = await response.text();

  let result = {};

  try {
    result = JSON.parse(text);
  } catch {}

  if (!response.ok || result.error) {
    throw new Error(
      result.error?.message ||
      text.slice(0, 220)
    );
  }

  return result;
}

async function publishOffer(
  raw,
  env,
  {
    published = true,
    test = false,
    force = false
  } = {}
) {
  if (
    !force &&
    env.ENABLE_PAGE_POSTS !== "true"
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const offer = normalizeOffer(raw);

  if (!offer) {
    return {
      ok: true,
      posted: false,
      error: "Invalid offer"
    };
  }

  if (
    !test &&
    offer.confidence !== "HIGH"
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  if (
    offer.endsAt &&
    timestamp(offer.endsAt) <= Date.now()
  ) {
    return {
      ok: true,
      posted: false,
      skipped: true
    };
  }

  const details = await cachedDetails(offer);

  if (details.image) {
    offer.image = details.image;
  }

  if (details.oldPrice) {
    offer.oldPrice = details.oldPrice;
  }

  if (details.endsAt) {
    offer.endsAt = details.endsAt;
  }

  if (
    details.url &&
    validStoreURL(
      details.url,
      offer.source
    )
  ) {
    offer.url = details.url;
  }

  const cover = await findCover(offer);

  const caption = facebookCaption(offer);

  try {
    if (cover) {
      const result = await graphPost(
        "/" +
          CONFIG.PAGE_ID +
          "/photos",
        {
          url: cover,
          caption,
          published: String(published)
        },
        env
      );

      return {
        ok: true,
        posted: true,
        photoId: String(result.id || ""),
        postId: String(
          result.post_id ||
          result.page_story_id ||
          ""
        )
      };
    }

    const result = await graphPost(
      "/" +
        CONFIG.PAGE_ID +
        "/feed",
      {
        message: caption,
        published: String(published)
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

/* =====================================================
   FACEBOOK — MỘT GAME HOẶC ASSET MIỄN PHÍ MỖI GIỜ
   ===================================================== */

function freeForHourlyPage(offer) {
  if (!offer || !["FREE", "ASSET"].includes(offer.category)) return false;
  if (offer.freePermanent) return false;
  if (offer.category === "ASSET" && !["FREE","SALE100"].includes(offer.dealType)) return false;
  if (offer.confidence !== "HIGH" || !validStoreURL(offer.url, offer.source)) return false;
  if (/\b(demo|casino|betting|gambling|poker|adult only|nsfw|porn)\b/i
    .test(offer.title + " " + offer.kind)) return false;
  if (offer.endsAt && timestamp(offer.endsAt) <= Date.now()) return false;
  const price = String(offer.price || "").trim().toLowerCase();
  const actuallyFree = /^(miễn phí|free|0(?:[.,]0+)?(?:\s*(?:đ|vnd|₫))?)$/i.test(price);
  return actuallyFree || offer.discount === 100;
}

async function hourlyHash(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map(n => n.toString(16).padStart(2, "0")).join("").slice(0, 48);
}

async function allGASFreeOffers(env) {
  const shops = ["ALL", "STEAM", "EPIC", "GOG", "ITCH", "UNITY", "FAB"];
  const responses = await Promise.allSettled(
    shops.map(shop => gasOffers(env, shop, 1000)));
  const products = [];
  for (const response of responses) {
    if (response.status === "fulfilled") products.push(...response.value.offers);
  }
  const fab = await cachedSecondary("fab-assets-free-v13", () => scanFabAssets("FREE"), null, 1200)
    .catch(() => []);
  const itchAssets = await cachedSecondary("itch-assets-free-v13", () => scanItchAssets("FREE"), null, 1800)
    .catch(() => []);
  products.push(...fab, ...itchAssets);
  const otherFree = await Promise.allSettled([
    cachedSecondary("steam-ftk-v13",scanSteamFree,null,900),
    cachedSecondary("epic-free-v13",scanEpicFree,null,1200),
    cachedSecondary("gog-free-v13",scanGogFree,null,1200)
  ]);
  for (const result of otherFree) if (result.status==="fulfilled") products.push(...result.value);
  if (!responses.some(r => r.status === "fulfilled") && !fab.length && !itchAssets.length) {
    throw new Error("Chưa tải được danh sách game và asset miễn phí");
  }
  return uniqueOffers(products).filter(freeForHourlyPage);
}

/** Đọc bài đã đăng trên Facebook để tránh lặp các bài từ trước khi nâng cấp. */
async function recentPageOfferURLs(env) {
  const links = new Set();
  let cursor = "";
  for (let page = 0; page < 3; page++) {
    const url = new URL(CONFIG.GRAPH + "/" + CONFIG.PAGE_ID + "/published_posts");
    url.searchParams.set("fields", "id,message,created_time");
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("after", cursor);
    try {
      const response = await fetch(url.href, {
        headers: {Authorization: "Bearer " + env.PAGE_ACCESS_TOKEN},
        signal: AbortSignal.timeout(6500)
      });
      if (!response.ok) break;
      const body = await response.json();
      for (const post of body.data || []) {
        const urls = String(post.message || "").match(/https:\/\/[^\s<]+/g) || [];
        for (const candidate of urls) {
          try {
            const value = new URL(candidate.replace(/[),.;]+$/, ""));
            links.add(value.origin + value.pathname.replace(/\/$/, ""));
          } catch {}
        }
      }
      const after = body.paging?.cursors?.after;
      if (!after || after === cursor || !(body.data || []).length) break;
      cursor = after;
    } catch {
      break;
    }
  }
  return links;
}

/* =====================================================
   AUTOMATIC FACEBOOK SCHEDULE — HOURLY + TWO WEEKLY DIGESTS
   Priority: SALE100 (games/assets), SALE 1-99, FREE
   ===================================================== */
function localCalendarParts(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  return {year:local.getUTCFullYear(),month:local.getUTCMonth()+1,
    day:local.getUTCDate(),weekday:local.getUTCDay(),hour:local.getUTCHours()};
}
function weekKey(date=new Date()){
  const local=new Date(date.getTime()+7*3600000);
  const monday=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
  return monday.toISOString().slice(0,10);
}
function canonicalOfferURL(url){
  const parsed=new URL(url);
  return parsed.origin+parsed.pathname.replace(/\/$/,"");
}
function pageOfferPriority(offer){
  if(!offer||offer.confidence!=="HIGH"||!validStoreURL(offer.url,offer.source))return -1;
  if(offer.endsAt&&timestamp(offer.endsAt)<=Date.now())return -1;
  if(!["SALE100","SALE","COUPON","FREE"].includes(offer.dealType))return -1;
  if(offer.dealType==="FREE"&&!isFreeText(offer.price))return -1;
  if(offer.dealType==="COUPON" && (!offer.coupon || !/miễn phí với mã/i.test(offer.price)))return -1;
  if(["SALE100","SALE"].includes(offer.dealType)&&
    !validDiscountPair(offer.price,offer.oldPrice,offer.discount))return -1;
  const current=timestamp(offer.checkedAt||offer.verifiedAt);
  // Sale with an unknown expiry date must be verified recently before Facebook posts it.
  if(offer.dealType==="SALE"&&(!current||Date.now()-current>36*3600000))return -1;
  if(offer.dealType==="SALE100"&&(!current||Date.now()-current>36*3600000))return -1;
  return offer.dealType==="SALE100"?4:offer.dealType==="COUPON"?3:
    offer.dealType==="SALE"?2:1;
}
async function allPagePostCandidates(env){
  const snapshots=await Promise.all(CONFIG.SOURCES.map(x=>readSnapshot(env,x)));
  return uniqueOffers(snapshots.flatMap(x=>x?.offers||[])).filter(x=>pageOfferPriority(x)>=0)
    .sort((a,b)=>pageOfferPriority(b)-pageOfferPriority(a) ||
      (timestamp(a.endsAt)||Infinity)-(timestamp(b.endsAt)||Infinity) ||
      (timestamp(a.firstSeen)||0)-(timestamp(b.firstSeen)||0));
}
async function postLog(env,type,data){
  const kv=env.FG_POSTS;if(!kv)return;
  try{await kv.put("log:"+new Date().toISOString()+":"+type,JSON.stringify(data),
    {expirationTtl:90*86400})}catch(e){console.warn("Post log:",e.message)}
}
async function publishedOfferIds(env){
  const links=await recentPageOfferURLs(env);
  return links;
}
async function publishNextFreeHourly(env,ctx){
  if(env.ENABLE_PAGE_POSTS!=="true")return {posted:false,reason:"disabled"};
  if(!env.FG_POSTS)throw new Error("Thiếu binding KV FG_POSTS");
  if(!env.PAGE_ACCESS_TOKEN)throw new Error("Thiếu PAGE_ACCESS_TOKEN");
  const hour="hour:"+new Date().toISOString().slice(0,13);
  if(await env.FG_POSTS.get(hour))return {posted:false,reason:"already-processed-this-hour"};
  const candidates=await allPagePostCandidates(env);
  const oldPageURLs=await publishedOfferIds(env);
  for(const offer of candidates){
    const productURL=canonicalOfferURL(offer.url);
    // Maintain the V15 key format, so already published offers remain deduplicated.
    const hash=await hourlyHash(offer.category+"|"+offer.url.split("?")[0]);
    const offerKey="offer:"+hash;
    const newKey="posted:v16:"+await hourlyHash(productURL);
    if(await env.FG_POSTS.get(offerKey)||await env.FG_POSTS.get(newKey))continue;
    if(oldPageURLs.has(productURL)){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"POSTED_EXISTING",at:new Date().toISOString()}));
      continue;
    }
    // Facebook status is uncertain on network failure. Do not retry blindly.
    await env.FG_POSTS.put(hour,"SENDING",{expirationTtl:90*86400});
    await env.FG_POSTS.put(newKey,JSON.stringify({status:"SENDING",at:new Date().toISOString(),title:offer.title}));
    const result=await publishOffer(offer,env,{published:true});
    if(!result.posted){
      await env.FG_POSTS.put(newKey,JSON.stringify({status:"REVIEW",error:result.error||"Unknown",at:new Date().toISOString(),title:offer.title}));
      await postLog(env,"error",{title:offer.title,result});
      return {posted:false,reason:"needs-review",error:result.error||"Facebook rejected post"};
    }
    const record={status:"POSTED",title:offer.title,dealType:offer.dealType,
      category:offer.category,postId:result.postId||result.photoId||"",at:new Date().toISOString()};
    await env.FG_POSTS.put(newKey,JSON.stringify(record));
    await env.FG_POSTS.put(offerKey,JSON.stringify(record));
    await env.FG_POSTS.put(hour,JSON.stringify(record),{expirationTtl:90*86400});
    await postLog(env,"hourly",record);
    return {posted:true,...record};
  }
  await postLog(env,"queue-empty",{eligible:candidates.length});
  return {posted:false,reason:"queue-empty",eligible:candidates.length};
}
function formatWeeklyOffer(offer){
  return ["• "+offer.title+" — "+sourceName(offer.source),
    offer.dealType==="SALE100"?"Giảm 100% · "+offer.oldPrice+" → Miễn phí":
      offer.dealType==="SALE"?"Giảm "+offer.discount+"% · "+offer.oldPrice+" → "+offer.price:
    offer.dealType==="COUPON"?"Miễn phí với mã: "+offer.coupon:
      "Miễn phí",
    offer.endsAt?"Hạn nhận: "+dateVN(offer.endsAt):"",offer.url].filter(Boolean).join("\n");
}
async function publishWeeklyAutomatic(env,type="asset"){
  if(env.ENABLE_PAGE_POSTS!=="true")return {posted:false,skipped:true,reason:"disabled"};
  if(!env.FG_POSTS)throw new Error("Thiếu KV FG_POSTS");
  const week=weekKey();const key="weekly:v16:"+type+":"+week;
  const hour="hour:"+new Date().toISOString().slice(0,13);
  if(await env.FG_POSTS.get(key)||await env.FG_POSTS.get(hour))
    return {posted:false,skipped:true,reason:"weekly-already-posted-or-hour-occupied"};
  const raw=await allPagePostCandidates(env);
  const asset=type==="asset";
  const items=raw.filter(x=>asset?(x.category==="ASSET"&&["SALE100","COUPON","SALE"].includes(x.dealType)):x.category!=="ASSET").slice(0,8);
  if(!items.length)return {posted:false,skipped:true,reason:"weekly-no-verified-offers"};
  const title=asset?"ASSET SALE — TỔNG HỢP HẰNG TUẦN":"GAME & ƯU ĐÃI — TỔNG HỢP TUẦN";
  const caption=["✦ FG&UA | "+title,"━━━━━━━━━━━━━━━━━━","",
    "Ưu đãi nổi bật từ các cửa hàng chính thức:","",
    ...items.map(formatWeeklyOffer),"","Khám phá toàn bộ:",CONFIG.SITE_URL,
    "","#FGUA "+(asset?"#AssetSale #FreeAssets":"#GameSale #FreeGames")].join("\n\n");
  await env.FG_POSTS.put(hour,"SENDING",{expirationTtl:90*86400});
  await env.FG_POSTS.put(key,JSON.stringify({status:"SENDING",at:new Date().toISOString()}));
  try{
    const cover=await findCover(items[0]);
    const result=cover?await graphPost("/"+CONFIG.PAGE_ID+"/photos",{
      url:cover,caption,published:"true"},env):await graphPost("/"+CONFIG.PAGE_ID+"/feed",{
      message:caption,published:"true"},env);
    const record={status:"POSTED",title,postId:String(result.post_id||result.page_story_id||result.id||""),at:new Date().toISOString()};
    await env.FG_POSTS.put(key,JSON.stringify(record));
    await env.FG_POSTS.put(hour,JSON.stringify(record),{expirationTtl:90*86400});
    await postLog(env,"weekly-"+type,record);
    return {posted:true,...record};
  }catch(error){
    await env.FG_POSTS.put(key,JSON.stringify({status:"REVIEW",error:tidy(error.message),at:new Date().toISOString()}));
    await postLog(env,"weekly-error",{type,error:tidy(error.message)});
    return {posted:false,error:tidy(error.message)};
  }
}
async function pagePostStatus(env){
  const kv=env.FG_POSTS;if(!kv)return {ok:false,error:"Thiếu KV FG_POSTS"};
  const hour="hour:"+new Date().toISOString().slice(0,13);
  return {ok:true,version:CONFIG.VERSION,postsEnabled:env.ENABLE_PAGE_POSTS==="true",
    thisHour:await kv.get(hour),weeklyAsset:await kv.get("weekly:v16:asset:"+weekKey()),
    weeklyGames:await kv.get("weekly:v16:games:"+weekKey()),
    cron:"*/10 * * * *",priority:["SALE100","SALE","FREE"]};
}

/* =====================================================
   FACEBOOK WEEKLY DIGEST
   ===================================================== */

async function weeklyDigest(body, env) {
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

/* =====================================================
   EXPIRED POSTS
   ===================================================== */

async function markExpired(body, env) {
  if (env.ENABLE_PAGE_POSTS !== "true") {
    return json({
      ok: true,
      updated: false,
      skipped: true
    });
  }

  const id = String(
    body.postId || ""
  );

  if (
    !/^\d+_\d+$/.test(id) ||
    !id.startsWith(
      CONFIG.PAGE_ID + "_"
    )
  ) {
    return json(
      {
        ok: false,
        error: "Invalid post ID"
      },
      400
    );
  }

  try {
    await graphPost(
      "/" + id,
      {
        message: [
          "ƯU ĐÃI ĐÃ KẾT THÚC",
          "",
          tidy(body.title, 130),
          "",
          "Xem các ưu đãi còn hoạt động:",
          CONFIG.SITE_URL
        ].join("\n")
      },
      env
    );

    return json({
      ok: true,
      updated: true
    });
  } catch (error) {
    return json({
      ok: true,
      updated: false,
      error: tidy(error.message)
    });
  }
}

/* =====================================================
   MESSENGER NOTIFICATIONS
   ===================================================== */

async function sendNotifications(body, env) {
  const deliveries =
    Array.isArray(body.deliveries)
      ? body.deliveries.slice(0, 30)
      : [];

  const results = [];

  for (const delivery of deliveries) {
    const key = String(
      delivery.key || ""
    );

    const psid = String(
      delivery.psid || ""
    );

    const offer = normalizeOffer(
      delivery.offer
    );

    if (
      !/^\d{5,30}$/.test(psid) ||
      !offer ||
      offer.confidence !== "HIGH"
    ) {
      results.push({
        key,
        ok: false,
        error: "Invalid delivery"
      });

      continue;
    }

    const age =
      Date.now() -
      Number(
        delivery.lastInbound
      );

    if (
      age < 0 ||
      age > 23 * 3600000
    ) {
      results.push({
        key,
        ok: false,
        error: "Outside messaging window"
      });

      continue;
    }

    const preferences = String(
      delivery.preference || "ALL"
    ).split(",");

    if (
      !preferences.includes("ALL") &&
      !preferences.includes(
        normalizedSource(offer.source)
      )
    ) {
      results.push({
        key,
        ok: false,
        error: "Preference mismatch"
      });

      continue;
    }

    const lines = [
      "CÓ ƯU ĐÃI MỚI",
      "━━━━━━━━━━━━━━",
      "",
      sourceName(offer.source),
      offer.title
    ];

    if (offer.category === "SALE") {
      lines.push(
        "Giảm " +
          offer.discount +
          "%",
        offer.oldPrice +
          " → " +
          offer.price
      );
    }

    if (offer.category === "DEMO") {
      lines.push(
        "Bản chơi thử miễn phí"
      );
    }

    if (offer.coupon) {
      lines.push(
        "Mã: " +
          offer.coupon
      );
    }

    if (offer.endsAt) {
      lines.push(
        "Hạn: " +
          dateVN(offer.endsAt)
      );
    }

    lines.push(
      "",
      offer.url
    );

    try {
      await messengerSendOfferCards(
        psid,
        [offer],
        env,
        {enabled: true, preferences},
        "UPDATE"
      );

      results.push({
        key,
        ok: true
      });
    } catch (error) {
      results.push({
        key,
        ok: false,
        error: tidy(error.message)
      });
    }
  }

  return json({
    ok: true,
    results
  });
}

/* =====================================================
   SECURITY
   ===================================================== */

async function verifyMessenger(
  raw,
  signature,
  secret
) {
  if (
    !secret ||
    !/^sha256=[a-f0-9]{64}$/i.test(
      signature || ""
    )
  ) {
    return false;
  }

  const key =
    await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["verify"]
    );

  const bytes = new Uint8Array(
    signature
      .slice(7)
      .match(/../g)
      .map(
        item =>
          parseInt(item, 16)
      )
  );

  return crypto.subtle.verify(
    "HMAC",
    key,
    bytes,
    raw
  );
}

function internalAuth(request, secret) {
  if (!secret) return false;

  const received =
    request.headers.get(
      "Authorization"
    ) || "";

  const expected =
    "Bearer " +
    secret;

  if (
    received.length !== expected.length
  ) {
    return false;
  }

  let difference = 0;

  for (
    let index = 0;
    index < received.length;
    index++
  ) {
    difference |=
      received.charCodeAt(index) ^
      expected.charCodeAt(index);
  }

  return difference === 0;
}

/* =====================================================
   WORKER ROUTER
   ===================================================== */

export default {
  async scheduled(controller, env, ctx) {
    const d=new Date();
    const slot=Math.floor(d.getUTCMinutes()/10)%CONFIG.SOURCES.length;
    const store=CONFIG.SOURCES[slot];
    try{
      const result=await refreshStore(env,store,{force:true});
      console.log("Catalog:",store,result.state,result.offers.length);
    }catch(error){console.error("Catalog refresh:",store,tidy(error.message))}
    if(d.getUTCMinutes()===0){
      if(!env.FG_POSTS || typeof env.FG_POSTS.get!=="function"){
        console.error("Facebook scheduled: Thiếu KV binding FG_POSTS. Cần liên kết để tự động đăng và chống trùng.");
      }else{
        try{
          const local=localCalendarParts(d);
          let result;
          if(local.weekday===0 && local.hour===18) result=await publishWeeklyAutomatic(env,"asset");
          else if(local.weekday===0 && local.hour===19) result=await publishWeeklyAutomatic(env,"games");
          else result=await publishNextFreeHourly(env,ctx);
          console.log("Facebook scheduled:",JSON.stringify(result));
        }catch(error){console.error("Facebook scheduled error:",tidy(error.message))}
      }
    }
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    const path = url.pathname;

    if (request.method === "GET" && /^\/banner\/[123]$/.test(path)) {
      return heroBannerResponse(Number(path.slice(-1)));
    }

    if (
      path === "/health" &&
      request.method === "GET"
    ) {
      return json({
        ok: true,
        version: CONFIG.VERSION,
        catalogStorage: catalogKV(env)?"KV":"TEMPORARY_CACHE",
        facebookStorage:env.FG_POSTS&&typeof env.FG_POSTS.put==="function"?"KV":"MISSING"
      });
    }

    if(path==="/api/catalog-status"&&request.method==="GET"){
      return json(await catalogStatus(env));
    }
    if(path==="/api/facebook-status"&&request.method==="GET"){
      if(!internalAuth(request,env.BRIDGE_SECRET))return json({ok:false,error:"Unauthorized"},401);
      return json(await pagePostStatus(env));
    }
    if(path==="/api/refresh"&&request.method==="POST"){
      const origin=request.headers.get("Origin");
      if(!origin||origin!==url.origin)return json({ok:false,error:"Yêu cầu không hợp lệ"},403);
      const source=String(url.searchParams.get("source")||"").toUpperCase();
      if(!CONFIG.SOURCES.includes(source))return json({ok:false,error:"Nguồn không hợp lệ"},400);
      try{
        const last=await readSnapshot(env,source);
        const cooldown=last?.manualRefreshAt && Date.now()-timestamp(last.manualRefreshAt)<2*60*1000;
        const data=cooldown?{...last,skipped:"cooldown"}:await refreshStore(env,source,{force:true});
        if(!cooldown){
          const updated={...data,manualRefreshAt:new Date().toISOString()};
          await writeSnapshot(env,source,updated);
        }
        return json({ok:true,source,skipped:data.skipped||"",state:data.state,
          count:data.offers.length,updatedAt:data.lastSuccessAt,warnings:data.errors});
      }catch(error){return json({ok:false,error:tidy(error.message)},503)}
    }

    if (
      path === "/api/offers" &&
      request.method === "GET"
    ) {
      let category = String(
        url.searchParams.get("category") ||
        "ALL"
      ).toUpperCase();

      let source = String(
        url.searchParams.get("source") ||
        "ALL"
      ).toUpperCase();

      if (source === "GAMES") {
        source = "ALL";

        if (category === "ALL") {
          category = "FREE";
        }
      }

      if (
        !CONFIG.CATEGORIES.includes(category) ||
        ![
          "ALL",
          ...CONFIG.SOURCES
        ].includes(source)
      ) {
        return json(
          {
            ok: false,
            error: "Invalid filter"
          },
          400
        );
      }

      const limit = Math.min(
        900,
        Math.max(
          1,
          Number(
            url.searchParams.get("limit")
          ) || 600
        )
      );

      try {
        const data = await getCatalog(
          env,
          {
            category,
            source,
            limit,
            ctx
          }
        );

        return json({
          ok: true,
          offers: data.offers,
          updatedAt: data.updatedAt,
          readAt:
            new Date().toISOString(),
          warnings: data.errors,
          sourcesStatus: data.status,
          cached: data.cached,
          pendingSources: data.pendingSources
        });
      } catch (error) {
        console.error(
          "Catalog:",
          error
        );

        return json(
          {
            ok: false,
            error:
              "Catalog temporarily unavailable"
          },
          503
        );
      }
    }

    if (
      path === "/api/image" &&
      request.method === "GET"
    ) {
      return imageProxy(
        request,
        ctx
      );
    }

    if (
      path === "/api/poster" &&
      request.method === "GET"
    ) {
      return productPoster(
        request,
        ctx
      );
    }

    if (
      path === "/api/details" &&
      request.method === "GET"
    ) {
      return detailsEndpoint(
        request,
        ctx
      );
    }

    if (
      path === "/api/cover" &&
      request.method === "GET"
    ) {
      return coverEndpoint(
        request,
        ctx
      );
    }

    if (
      path === "/" &&
      request.method === "GET" &&
      url.searchParams.has("hub.mode")
    ) {
      const valid =
        env.VERIFY_TOKEN &&
        url.searchParams.get("hub.mode") ===
          "subscribe" &&
        url.searchParams.get(
          "hub.verify_token"
        ) === env.VERIFY_TOKEN;

      return valid
        ? new Response(
            url.searchParams.get(
              "hub.challenge"
            ) || ""
          )
        : new Response(
            "Forbidden",
            { status: 403 }
          );
    }

    if (
      path === "/" &&
      request.method === "GET"
    ) {
      return new Response(
        siteHTML(),
        {
          headers: {
            "Content-Type":
              "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options":
              "nosniff",
            "Content-Security-Policy":
              "default-src 'none'; " +
              "style-src 'unsafe-inline'; " +
              "script-src 'unsafe-inline'; " +
              "connect-src 'self'; " +
              "img-src 'self' https: data:; " +
              "base-uri 'none'; " +
              "form-action 'none'; " +
              "frame-ancestors 'none'"
          }
        }
      );
    }

    if (path.startsWith("/internal/")) {
      if (
        request.method !== "POST" ||
        !internalAuth(
          request,
          env.BRIDGE_SECRET
        )
      ) {
        return json(
          {
            ok: false,
            error: "Unauthorized"
          },
          401
        );
      }

      let body;

      try {
        body = await request.json();
      } catch {
        return json(
          {
            ok: false,
            error: "Invalid JSON"
          },
          400
        );
      }

      if(path==="/internal/catalog-refresh"){
        const source=String(body.source||"").toUpperCase();
        if(!CONFIG.SOURCES.includes(source))return json({ok:false,error:"Invalid source"},400);
        try{
          const data=await refreshStore(env,source,{force:body.force===true});
          return json({ok:true,source,state:data.state,count:data.offers.length,errors:data.errors});
        }catch(error){return json({ok:false,error:tidy(error.message)},503)}
      }

      if (path === "/internal/notify") {
        return sendNotifications(
          body,
          env
        );
      }

      if (path === "/internal/page-post") {
        if (body.manual !== true) {
          return json({ok: true, posted: false, skipped: true, reason: "hourly-queue"});
        }
        return json(
          await publishOffer(
            body.offer,
            env,
            {
              published: true
            }
          )
        );
      }

      if (
        path ===
        "/internal/page-post-category"
      ) {
        if (body.manual !== true) {
          return json({ok: true, posted: false, skipped: true, reason: "hourly-queue"});
        }
        const category = String(
          body.category || ""
        ).toUpperCase();

        if (
          !["SALE", "DEMO"].includes(category)
        ) {
          return json(
            {
              ok: false,
              error: "Invalid category"
            },
            400
          );
        }

        const data = await getCatalog(
          env,
          {
            category,
            source: "STEAM",
            limit: 15
          }
        );

        if (!data.offers.length) {
          return json({
            ok: true,
            posted: false,
            error: "No verified products"
          });
        }

        return json(
          await publishOffer(
            data.offers[0],
            env,
            {
              published: true
            }
          )
        );
      }

      if (
        path ===
        "/internal/page-expired"
      ) {
        return markExpired(
          body,
          env
        );
      }

      if (path === "/internal/digest") {
        return json(await publishWeeklyAutomatic(env,"games"));
      }

      return json(
        {
          ok: false,
          error: "Not found"
        },
        404
      );
    }

    if (
      path !== "/" ||
      request.method !== "POST"
    ) {
      return new Response(
        "Not found",
        {
          status: 404
        }
      );
    }

    const raw =
      await request.arrayBuffer();

    const valid =
      await verifyMessenger(
        raw,
        request.headers.get(
          "X-Hub-Signature-256"
        ),
        env.APP_SECRET
      );

    if (!valid) {
      return new Response(
        "Invalid signature",
        {
          status: 403
        }
      );
    }

    let data;

    try {
      data = JSON.parse(
        new TextDecoder().decode(raw)
      );
    } catch {
      return new Response(
        "Invalid JSON",
        {
          status: 400
        }
      );
    }

    if (data.object !== "page") {
      return new Response(
        "Unsupported",
        {
          status: 404
        }
      );
    }

    ctx.waitUntil(
      messengerWebhook(
        data,
        env
      )
    );

    return new Response(
      "EVENT_RECEIVED"
    );
  }
};

/* =====================================================
   WEBSITE
   ===================================================== */

function siteHTML() {
  return `<!DOCTYPE html>
<html lang="vi">

<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#191919">
<script>try{var __t=localStorage.getItem("fgua-theme");document.documentElement.dataset.theme=__t==="dark"||(__t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){document.documentElement.dataset.theme="light"}</script>
<meta name="description" content="Game miễn phí, game giảm giá, bản chơi thử và Assets từ Unity, itch.io, Fab.">

<title>FG&UA — Games, Assets & Deals</title>

<style>
:root {
  --ink:#1b1a19;
  --dark:#171717;
  --paper:#f6f5f2;
  --white:#fff;
  --muted:#696761;
  --line:#ddd9d2;
  --orange:#e45727;
  --green:#38634b;
  --font:Inter,Arial,system-ui,sans-serif;
}

* {
  box-sizing:border-box;
}

html {
  scroll-behavior:smooth;
}

body {
  margin:0;
  background:var(--paper);
  color:var(--ink);
  font:14px/1.55 var(--font);
  -webkit-font-smoothing:antialiased;
}

button,
input,
select {
  font:inherit;
}

button {
  cursor:pointer;
}

a {
  color:inherit;
  text-decoration:none;
}

.wrap {
  width:min(1460px,calc(100% - 72px));
  margin:auto;
}

:focus-visible {
  outline:2px solid var(--orange);
  outline-offset:3px;
}

/* TOP BAR */

.utility {
  background:#151515;
  color:#d6d3ce;
  font-size:10px;
  font-weight:750;
  letter-spacing:.08em;
  text-transform:uppercase;
}

.utility .wrap {
  min-height:32px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:20px;
}

.utility b {
  color:#ff9066;
}

/* HEADER */

.header {
  background:white;
  border-bottom:1px solid var(--line);
}

.header-inner {
  min-height:80px;
  display:flex;
  align-items:center;
  gap:24px;
}

.brand {
  display:flex;
  align-items:center;
  gap:11px;
  white-space:nowrap;
}

.brand-mark {
  background:var(--orange);
  color:white;
  font-size:17px;
  font-weight:900;
  padding:11px;
  letter-spacing:-.05em;
}

.brand-name {
  font-size:17px;
  line-height:1.13;
  font-weight:850;
  letter-spacing:-.04em;
}

.brand-name small {
  display:block;
  font-size:9px;
  letter-spacing:.13em;
  color:var(--muted);
  margin-top:4px;
}

.navigation {
  display:flex;
  gap:18px;
  align-items:center;
  margin-left:auto;
  flex-wrap:wrap;
}

.navigation a {
  font-size:12px;
  font-weight:750;
  white-space:nowrap;
}

.navigation a:hover {
  color:var(--orange);
}

.messenger-link {
  border:1px solid #1c1c1c;
  padding:10px 13px;
  font-size:11px;
  font-weight:800;
  white-space:nowrap;
}

.messenger-link:hover {
  background:#1c1c1c;
  color:#fff;
}

/* HERO */

.hero {
  background:#151515;
  color:white;
  position:relative;
  isolation:isolate;
  overflow:hidden;
}

.hero-bg {
  position:absolute;
  inset:0;
  z-index:-2;
}

.slide {
  position:absolute;
  inset:0;
  opacity:0;
  background-position:center;
  background-size:cover;
  transform:scale(1.04);
  transition:
    opacity 1.5s ease,
    transform 7s ease;
}

.slide.active {
  opacity:1;
  transform:scale(1);
}

.hero:before {
  content:"";
  position:absolute;
  inset:0;
  z-index:-1;
  background:linear-gradient(
    90deg,
    rgba(12,12,12,.89),
    rgba(12,12,12,.63) 48%,
    rgba(12,12,12,.24)
  );
  pointer-events:none;
}

.hero-inner {
  min-height:380px;
  display:flex;
  align-items:center;
}

.hero-copy {
  max-width:730px;
  padding:64px 0 78px;
}

.eyebrow {
  font-size:11px;
  font-weight:800;
  color:#ff966e;
  letter-spacing:.14em;
}

.hero h1 {
  margin:17px 0;
  font-size:clamp(42px,5.2vw,74px);
  line-height:1.06;
  letter-spacing:-.06em;
  font-weight:900;
}

.hero h1 em {
  color:#ff885c;
  font-style:normal;
}

.hero p {
  color:#e2deda;
  font-size:14px;
  line-height:1.8;
  max-width:560px;
}

.hero-nav {
  position:absolute;
  right:max(
    26px,
    calc((100vw - 1460px)/2)
  );
  bottom:20px;
  display:flex;
  gap:9px;
  z-index:3;
}

.hero-nav button {
  background:#ada7a1aa;
  border:0;
  width:28px;
  height:4px;
  padding:0;
  transition:.2s;
}

.hero-nav button.active {
  background:#ff885c;
  width:43px;
}

/* STATS */

.metrics {
  background:#fff;
  border-bottom:1px solid var(--line);
}

.metrics-inner {
  display:grid;
  grid-template-columns:
    repeat(4,minmax(0,1fr));
}

.metric {
  display:flex;
  justify-content:space-between;
  align-items:flex-start;
  gap:10px;
  padding:19px 22px 20px 0;
  margin-right:22px;
  border-right:1px solid var(--line);
}

.metric:last-child {
  border-right:0;
  margin-right:0;
}

.metric small {
  display:block;
  font-size:10px;
  font-weight:800;
  letter-spacing:.1em;
  color:var(--muted);
  text-transform:uppercase;
}

.metric strong {
  display:block;
  font-size:31px;
  letter-spacing:-.05em;
  line-height:1.2;
  margin-top:4px;
}

.metric i {
  font-style:normal;
  color:var(--orange);
  font-size:11px;
  font-weight:800;
  padding-top:2px;
}

/* SECTION */

.section-head {
  display:grid;
  grid-template-columns:
    minmax(0,1fr);
  gap:25px;
  align-items:end;
  padding:42px 0 22px;
  border-bottom:1px solid var(--line);
}

.section-head span {
  font-size:11px;
  font-weight:850;
  letter-spacing:.13em;
  color:var(--orange);
}

.section-head h2 {
  font-size:32px;
  line-height:1.25;
  letter-spacing:-.04em;
  margin:7px 0 0;
}

.section-head p {
  font-size:12px;
  color:var(--muted);
  line-height:1.75;
  margin:0;
  min-width:0;
  text-align:left;
}

/* CATEGORIES */

.tabs {
  display:flex;
  gap:0;
  overflow-x:auto;
  border-bottom:1px solid var(--line);
  margin-top:18px;
  scrollbar-width:thin;
}

.tab {
  min-width:max-content;
  background:transparent;
  color:#65615b;
  border:0;
  border-bottom:3px solid transparent;
  font-size:12px;
  font-weight:800;
  padding:13px 19px;
  margin-bottom:-1px;
  letter-spacing:.02em;
}

.tab:hover {
  color:var(--orange);
}

.tab[aria-pressed="true"] {
  color:var(--orange);
  border-bottom-color:var(--orange);
  background:#f0ebe5;
}

/* CATALOG */

.catalog {
  display:grid;
  grid-template-columns:
    220px minmax(0,1fr);
  gap:34px;
  padding:27px 0 72px;
}

.aside {
  padding-right:24px;
  border-right:1px solid var(--line);
}

.aside-inner {
  position:sticky;
  top:18px;
}

.side-title {
  font-size:11px;
  font-weight:850;
  letter-spacing:.12em;
  padding-bottom:15px;
  border-bottom:2px solid var(--dark);
}

.filter-group {
  margin-top:24px;
}

.filter-group h3 {
  font-size:10px;
  letter-spacing:.12em;
  color:var(--muted);
  margin:0 0 12px;
}

.filter-item {
  display:flex;
  justify-content:space-between;
  gap:10px;
  width:100%;
  border:0;
  border-bottom:1px solid var(--line);
  background:transparent;
  padding:10px 8px;
  text-align:left;
  font-size:12px;
}

.filter-item[aria-pressed="true"] {
  color:white;
  background:#292826;
  font-weight:800;
}

.filter-item small {
  color:#a7a19a;
}

.check {
  display:flex;
  gap:10px;
  margin:13px 0;
  font-size:12px;
  cursor:pointer;
}

.check input {
  accent-color:var(--orange);
}

.reset {
  width:100%;
  border:1px solid #252525;
  background:transparent;
  color:var(--ink);
  padding:10px;
  font-size:11px;
  font-weight:800;
}

.reset:hover {
  background:#252525;
  color:white;
}

.aside-note {
  color:var(--muted);
  font-size:11px;
  line-height:1.8;
  border-top:1px solid var(--line);
  padding-top:17px;
  margin-top:25px;
}

.results {
  min-width:0;
}

.toolbar {
  display:flex;
  justify-content:space-between;
  gap:12px;
  align-items:center;
  margin-bottom:12px;
}

.toolbar b {
  font-size:12px;
  letter-spacing:.07em;
}

.toolbar span {
  font-size:12px;
  color:var(--muted);
}

.controls {
  display:grid;
  grid-template-columns:
    minmax(0,1fr) 180px 180px;
  gap:10px;
}

.refresh-sources{height:43px;white-space:nowrap;background:var(--orange);color:#fff;
  border:1px solid var(--orange);border-radius:0;font-size:11px;font-weight:850;letter-spacing:.03em;
  padding:0 11px;display:flex;gap:9px;justify-content:center;align-items:center}
.refresh-sources:hover{filter:brightness(.91)}
.refresh-sources:disabled{opacity:.55;cursor:wait}
.footer-version{margin-left:auto;letter-spacing:.08em;font-weight:700;white-space:nowrap}
.footer-version strong{color:#ffad82}
@media(max-width:950px){.controls{grid-template-columns:minmax(0,1fr) 165px}}
@media(max-width:650px){.controls{grid-template-columns:1fr}.refresh-sources{order:3}}

.controls input,
.controls select {
  height:43px;
  width:100%;
  min-width:0;
  border:1px solid #c6c2ba;
  background:#fff;
  color:var(--ink);
  padding:0 13px;
  border-radius:0;
}

.status {
  display:flex;
  justify-content:space-between;
  gap:12px;
  color:var(--muted);
  font-size:11px;
  padding:12px 0 15px;
  min-height:40px;
}

.status span {
  min-width:0;
  overflow-wrap:anywhere;
}

.store-summary {font-size:11px;line-height:1.7;color:var(--muted);margin:0 0 11px;}

/* PRODUCT GRID */

.grid {
  display:grid;
  grid-template-columns:
    repeat(3,minmax(0,1fr));
  gap:17px;
  align-items:stretch;
}

.card {
  border:1px solid var(--line);
  background:#fff;
  display:flex;
  flex-direction:column;
  min-width:0;
  transition:
    transform .2s,
    border-color .2s;
}

.card:hover {
  transform:translateY(-3px);
  border-color:#bcb3aa;
}

.poster {
  aspect-ratio:16/9;
  position:relative;
  background:#262626;
  overflow:hidden;
}

.poster img {
  width:100%;
  height:100%;
  display:block;
  object-fit:cover;
}

.placeholder {
  height:100%;
  padding:18px;
  color:#e4dfdb;
  background:linear-gradient(
    130deg,
    #2f2c29,
    #1d1d1d
  );
  display:flex;
  flex-direction:column;
  justify-content:space-between;
}

.placeholder b {
  font-size:18px;
  line-height:1.15;
  max-width:100%;
  overflow-wrap:anywhere;
}

.placeholder small {
  letter-spacing:.12em;
  font-size:9px;
}

.ribbon {
  position:absolute;
  top:0;
  left:0;
  background:var(--orange);
  color:#fff;
  font-size:10px;
  font-weight:850;
  padding:7px 9px;
  letter-spacing:.03em;
}

.card-body {
  padding:15px;
  display:flex;
  flex-direction:column;
  flex:1;
  min-width:0;
}

.card-kicker {
  display:flex;
  justify-content:space-between;
  gap:9px;
  font-size:10px;
  font-weight:800;
  color:var(--orange);
  letter-spacing:.06em;
}

.card-kicker .store-name {
  color:#706c66;
  text-align:right;
}

.card h3 {
  font-size:17px;
  line-height:1.33;
  letter-spacing:-.025em;
  margin:12px 0;
  overflow-wrap:anywhere;
}

.store-list {
  display:flex;
  flex-wrap:wrap;
  gap:6px;
  margin-bottom:13px;
}

.store-tag {
  border:1px solid var(--line);
  background:#f9f8f6;
  font-size:10px;
  padding:4px 7px;
  font-weight:750;
}

.price-info {
  display:flex;
  justify-content:space-between;
  gap:10px;
  align-items:end;
  border-top:1px solid var(--line);
  padding-top:11px;
  margin-top:auto;
}

.tiny {
  display:block;
  font-size:9px;
  letter-spacing:.07em;
  color:var(--muted);
  font-weight:800;
  text-transform:uppercase;
}

.old-price {
  font-size:12px;
  text-decoration:line-through;
  color:#7b756e;
}

.unknown {
  font-size:11px;
  color:#7b756e;
}

.new-price {
  font-size:16px;
  font-weight:850;
  color:var(--green);
}

.new-price.sale-price {
  color:var(--orange);
}

.meta {
  margin:14px 0 0;
  border-top:1px solid var(--line);
  border-bottom:1px solid var(--line);
}

.meta div {
  display:flex;
  justify-content:space-between;
  gap:12px;
  padding:8px 0;
  font-size:11px;
}

.meta div+div {
  border-top:1px solid #eeeae5;
}

.meta dt {
  color:var(--muted);
}

.meta dd {
  margin:0;
  text-align:right;
  font-weight:700;
  min-width:0;
  overflow-wrap:anywhere;
}

.coupon {
  background:#f9f1e9;
  border-left:3px solid var(--orange);
  padding:8px 10px;
  font-size:11px;
  margin-top:12px;
}

.links {
  display:grid;
  gap:6px;
  margin-top:13px;
}

.buy {
  display:flex;
  justify-content:space-between;
  align-items:center;
  padding:10px 12px;
  min-height:39px;
  background:#252423;
  color:white;
  font-size:11px;
  font-weight:850;
}

.buy:hover {
  background:var(--orange);
}

.buy.other {
  background:#fff;
  border:1px solid #282828;
  color:#222;
}

.buy.other:hover {
  background:#282828;
  color:white;
}

.blank {
  grid-column:1/-1;
  text-align:center;
  padding:65px 15px;
  background:white;
  border:1px solid var(--line);
}

.blank h3 {
  font-size:23px;
  margin:0 0 8px;
}

.blank p {
  color:var(--muted);
  margin:0;
}

/* INFO */

.info {
  display:grid;
  grid-template-columns:
    repeat(3,minmax(0,1fr));
  gap:26px;
  padding:40px 0;
  border-top:1px solid var(--line);
}

.info article {
  border-top:3px solid #232323;
  padding-top:18px;
}

.info article b {
  font-size:11px;
  color:var(--orange);
}

.info article h3 {
  font-size:17px;
  margin:10px 0 7px;
}

.info article p {
  font-size:12px;
  color:var(--muted);
  margin:0;
  line-height:1.8;
}

/* FOOTER */

.footer {
  background:#1b1b1b;
  color:#f4efeb;
  padding:40px 0 24px;
}

.footer-inner {
  display:flex;
  justify-content:space-between;
  gap:24px;
  flex-wrap:wrap;
}

.footer h2 {
  font-size:20px;
  margin:0 0 6px;
}

.footer p {
  color:#b8b3ae;
  max-width:560px;
  font-size:12px;
  margin:0;
}

.footer-links {
  display:flex;
  gap:22px;
  font-size:12px;
  font-weight:750;
}

.foot-bottom {
  border-top:1px solid #494744;
  margin-top:30px;
  padding-top:15px;
  display:flex;
  justify-content:space-between;
  gap:15px;
  color:#aaa49d;
  font-size:11px;
}

/* LEGAL / DISCLAIMER */
.legal {
  margin-top:32px;
  padding:27px 0 29px;
  border-top:1px solid #494744;
  border-bottom:1px solid #494744;
}
.legal h2 {
  margin:0 0 19px;
  font-size:17px;
  letter-spacing:-.01em;
  color:#f7f4f0;
}
.legal p {
  max-width:1100px;
  margin:0 0 13px;
  color:#c8c1b9;
  font-size:11px;
  line-height:1.85;
}
.legal strong {color:#f0eae5}
.legal a {color:#f5a27a;text-decoration:underline}
.legal p:last-child {margin-bottom:0}

/* Click để mở điều khoản pháp lý; không hiển thị đoạn văn dài mặc định */
.legal { padding:0; margin-top:27px; }
.legal-summary {list-style:none;display:flex;justify-content:space-between;align-items:center;
  gap:20px;cursor:pointer;font-size:12px;font-weight:850;letter-spacing:.05em;
  padding:21px 0;color:#f6f2ed;}
.legal-summary::-webkit-details-marker {display:none}
.legal-summary:hover {color:#f4a17b}
.legal-more {font-size:22px;color:#f4a17b;line-height:1;transition:transform .2s}
.legal[open] .legal-more {transform:rotate(45deg)}
.legal-content {padding:0 0 24px}
.legal-content p {font-size:12px;line-height:1.95;max-width:1100px}

/* RESPONSIVE */

@media(max-width:1230px) {
  .grid {
    grid-template-columns:
      repeat(2,minmax(0,1fr));
  }

  .catalog {
    grid-template-columns:
      200px minmax(0,1fr);
    gap:24px;
  }

  .navigation {
    gap:10px;
  }

  .navigation a {
    font-size:11px;
  }
}

@media(max-width:960px) {
  .section-head {
    grid-template-columns:1fr;
  }

  .section-head p {
    max-width:700px;
  }

  .navigation {
    display:none;
  }

  .catalog {
    grid-template-columns:1fr;
  }

  .aside {
    border-right:0;
    padding-right:0;
  }

  .aside-inner {
    position:static;
    display:grid;
    grid-template-columns:
      repeat(2,minmax(0,1fr));
    column-gap:25px;
  }

  .side-title {
    grid-column:1/-1;
  }

  .aside-note {
    display:none;
  }

  .metric {
    margin-right:10px;
    padding-right:10px;
  }

  .metric strong {
    font-size:27px;
  }
}

@media(max-width:640px) {
  .wrap {
    width:calc(100% - 30px);
  }

  .header-inner {
    min-height:69px;
    gap:12px;
  }

  .brand-mark {
    font-size:15px;
  }

  .brand-name {
    font-size:14px;
  }

  .brand-name small {
    font-size:8px;
  }

  .messenger-link {
    margin-left:auto;
    font-size:10px;
    padding:9px;
  }

  .utility {
    font-size:8px;
  }

  .hero-inner {
    min-height:345px;
  }

  .hero-copy {
    padding:52px 0 65px;
  }

  .hero h1 {
    font-size:clamp(38px,10vw,54px);
  }

  .hero p {
    font-size:12px;
  }

  .hero:before {
    background:linear-gradient(
      90deg,
      rgba(10,10,10,.9),
      rgba(10,10,10,.56)
    );
  }

  .slide {
    background-position:65% center;
  }

  .hero-nav {
    right:15px;
    bottom:16px;
  }

  .metrics-inner {
    grid-template-columns:
      repeat(2,minmax(0,1fr));
  }

  .metric {
    border-bottom:1px solid var(--line);
    padding:13px 8px 13px 0;
  }

  .metric:nth-child(2) {
    border-right:0;
  }

  .metric:nth-child(3),
  .metric:nth-child(4) {
    border-bottom:0;
  }

  .metric strong {
    font-size:25px;
  }

  .section-head {
    padding-top:29px;
  }

  .section-head h2 {
    font-size:27px;
  }

  .tab {
    padding:12px 13px;
    font-size:11px;
  }

  .aside-inner {
    column-gap:14px;
  }

  .filter-group {
    margin-top:15px;
  }

  .controls {
    grid-template-columns:1fr;
  }

  .grid {
    grid-template-columns:1fr;
  }

  .info {
    grid-template-columns:1fr;
  }

  .foot-bottom {
    flex-direction:column;
  }

  .footer-links {
    flex-wrap:wrap;
  }
}

@media(prefers-reduced-motion:reduce) {
  .slide,
  .card {
    transition:none!important;
  }
}

/* ===== FG&UA V14 · FILTERS, LOADING, APPEARANCE ===== */
:root{color-scheme:light}
html[data-theme="dark"]{
  color-scheme:dark;
  --ink:#f1f1ee;--dark:#e6e4e0;--paper:#141516;
  --white:#212325;--muted:#a8aaa9;--line:#3c3e3e;
  --green:#87d6ad;
}
.header,.metrics,.card,.blank{background:var(--white)}
.header-actions{display:flex;gap:10px;align-items:center;margin-left:12px}
.theme-toggle{display:inline-flex;align-items:center;gap:7px;min-height:39px;
  border:1px solid var(--line);background:var(--white);color:var(--ink);
  padding:8px 10px;font-size:11px;font-weight:800;border-radius:0;white-space:nowrap}
.theme-toggle:hover{border-color:var(--orange);color:var(--orange)}
.theme-toggle svg{width:17px;height:17px;flex:none}
.theme-sun{display:none}
html[data-theme="dark"] .theme-moon{display:none}
html[data-theme="dark"] .theme-sun{display:block}
.filter-group{margin-top:23px}
.filter-options{display:grid;gap:2px}
.filter-group h3{margin-bottom:12px;letter-spacing:.09em}
.filter-item{align-items:center;padding:9px 10px;min-height:37px;
  border-left:2px solid transparent;border-bottom:0;transition:background .15s}
.filter-item:hover{background:rgba(228,87,39,.09)}
.filter-item[aria-pressed="true"]{background:var(--ink);color:var(--white);border-left-color:var(--orange)}
.filter-item[aria-pressed="true"] small{color:inherit;opacity:.85}
.filter-item small{color:var(--muted);font-variant-numeric:tabular-nums}
.filter-options-check{border-top:1px solid var(--line);padding-top:14px}
.check{align-items:flex-start;line-height:1.5}
.reset{margin-top:19px;min-height:43px}
.active-filters{display:flex;flex-wrap:wrap;gap:7px;margin-top:12px}
.active-filters:empty{display:none}
.filter-chip{border:1px solid var(--line);background:var(--white);color:var(--ink);
  font-size:11px;padding:6px 9px;display:inline-flex;align-items:center;gap:7px}
.filter-chip:hover{border-color:var(--orange)}
.filter-chip b{font-weight:800;color:var(--orange)}
.scan-loading{border:1px solid var(--line);background:var(--white);padding:19px 20px;margin:4px 0 20px}
.scan-loading[hidden]{display:none}
.scan-heading{display:flex;gap:15px;align-items:center}
.scan-spinner{display:block;width:26px;height:26px;flex:none;border:3px solid var(--line);
  border-top-color:var(--orange);border-radius:50%;animation:fg-spin .8s linear infinite}
.scan-copy{flex:1;min-width:0;display:grid;gap:3px}
.scan-copy strong{font-size:13px;letter-spacing:.015em}
.scan-copy span{font-size:11px;color:var(--muted);overflow-wrap:anywhere}
.scan-count{font-size:12px;color:var(--orange);font-weight:850;white-space:nowrap}
.scan-track{height:3px;background:var(--line);overflow:hidden;margin-top:15px}
.scan-track>span{display:block;height:100%;background:var(--orange);transition:width .25s}
@keyframes fg-spin{to{transform:rotate(360deg)}}
.skeleton-card{border:1px solid var(--line);background:var(--white);overflow:hidden}
.skeleton-poster{aspect-ratio:16/9}
.skeleton-body{padding:16px;display:grid;gap:13px}
.skeleton-line{height:13px;max-width:100%;width:100%}
.skeleton-line.short{width:46%}.skeleton-line.medium{width:75%}
.skeleton-poster,.skeleton-line{background:linear-gradient(95deg,var(--line) 13%,
  rgba(170,170,170,.22) 45%,var(--line) 85%);background-size:250% 100%;
  animation:fg-shimmer 1.5s linear infinite}
@keyframes fg-shimmer{to{background-position-x:-250%}}
html[data-theme="dark"] .brand-name,html[data-theme="dark"] .navigation a{color:var(--ink)}
html[data-theme="dark"] .tab{color:#b3b0ac}
html[data-theme="dark"] .tab[aria-pressed="true"]{color:#ff956d;background:#33261f}
html[data-theme="dark"] .controls input,html[data-theme="dark"] .controls select{
  background:#222426;color:#f1f1ee;border-color:#4d5152}
html[data-theme="dark"] .aside{border-color:var(--line)}
html[data-theme="dark"] .store-tag{background:#2c2e2e;color:#eeece9}
html[data-theme="dark"] .buy.other{background:#26282a;border-color:#6e7173;color:#f1f1ee}
html[data-theme="dark"] .buy.other:hover{background:#e45727;color:#fff}
html[data-theme="dark"] .coupon{background:#342821;color:#f5ede8}
html[data-theme="dark"] .placeholder{background:linear-gradient(125deg,#2e2f30,#161718)}
html[data-theme="dark"] .old-price,html[data-theme="dark"] .unknown{color:#b5b0aa}
html[data-theme="dark"] .reset{border-color:#a6a4a2;color:var(--ink)}
html[data-theme="dark"] .reset:hover{background:#e45727;color:white}
html[data-theme="dark"] .filter-item[aria-pressed="true"]{background:#e45727;color:white}
html[data-theme="dark"] .metric{border-color:var(--line)}
html[data-theme="dark"] .meta div+div{border-color:var(--line)}
html[data-theme="dark"] .card:hover{border-color:#c76a48}
html[data-theme="dark"] .info article{border-color:#a7a4a0}
html[data-theme="dark"] .price-info{border-color:var(--line)}
@media(max-width:960px){.header-actions{margin-left:auto}}
@media(max-width:640px){.header-actions{gap:7px;margin-left:auto}.theme-caption{display:none}
  .theme-toggle{min-width:39px;justify-content:center;padding:8px}
  .header-inner{gap:9px}.scan-loading{padding:14px}.scan-heading{gap:10px}
  .filter-group{margin-top:14px}}
@media(prefers-reduced-motion:reduce){.scan-spinner,.skeleton-poster,.skeleton-line{animation:none}}
/* ===== FG&UA V15 — TRẠNG THÁI QUÉT RÕ RÀNG & ASSET DEAL TABS ===== */
.scan-loading{padding:34px 34px 32px;min-height:358px;margin:16px 0 25px;
  display:flex;flex-direction:column;align-items:center;text-align:center;
  border:2px solid var(--orange);position:relative;isolation:isolate;
  background:var(--white);box-shadow:0 14px 32px rgba(0,0,0,.06)}
.scan-loading[hidden]{display:none}
.scan-loading:before{content:"";position:absolute;top:0;left:0;right:0;height:5px;background:var(--orange)}
.scan-hero-icon{width:68px;height:68px;margin:4px auto 12px;color:var(--orange);
  display:grid;place-items:center;border:2px solid currentColor;border-radius:50%;animation:fg-pulse 1.8s ease-in-out infinite}
.scan-hero-icon svg{width:43px;height:43px}
.scan-overline{font-size:11px;font-weight:850;letter-spacing:.18em;color:var(--orange);margin:0 0 7px}
.scan-loading h3{font-size:clamp(23px,2.7vw,34px);font-weight:900;letter-spacing:-.045em;
  line-height:1.2;margin:0 0 10px;color:var(--ink)}
.scan-loading .scan-message{font-size:14px;line-height:1.6;color:var(--muted);margin:0 0 24px;max-width:640px}
.scan-stat-line{display:flex;align-items:center;justify-content:space-between;
  width:min(600px,100%);font-size:13px;font-weight:800}
.scan-stat-line span{color:var(--orange);font-size:17px}
.scan-loading .scan-track{height:9px;margin:10px 0 17px;width:min(600px,100%);background:var(--line)}
.scan-loading .scan-track>span{background:var(--orange);height:100%}
.scan-stores{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));
  gap:8px;width:min(640px,100%);text-align:left}
.scan-store-row{padding:9px 10px;border:1px solid var(--line);display:flex;flex-direction:column;gap:4px}
.scan-store-row strong{font-size:12px;color:var(--ink)}
.scan-store-state{font-size:11px;color:var(--muted)}
.scan-store-row[data-phase="loading"]{border-color:var(--orange)}
.scan-store-row[data-phase="loading"] .scan-store-state{color:var(--orange)}
.scan-store-row[data-phase="ok"] .scan-store-state{color:var(--green)}
.scan-store-row[data-phase="error"]{border-color:#ca8e32}
.asset-deal-tabs{background:var(--white);border:1px solid var(--line);padding:19px 20px;margin:18px 0 13px}
.asset-deal-tabs[hidden]{display:none}
.asset-deal-heading{display:flex;justify-content:space-between;gap:14px;align-items:center;
  margin-bottom:13px;border-bottom:1px solid var(--line);padding-bottom:12px}
.asset-deal-heading b{font-size:12px;letter-spacing:.09em}
.asset-deal-heading span{font-size:11px;color:var(--muted)}
.asset-deal-options{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
.asset-deal-options button{display:flex;align-items:center;justify-content:space-between;gap:7px;
  padding:11px 10px;background:var(--paper);color:var(--ink);border:1px solid var(--line);
  border-radius:0;font-size:12px;font-weight:800;cursor:pointer}
.asset-deal-options button[aria-pressed="true"]{background:var(--orange);color:white;border-color:var(--orange)}
.asset-deal-options small{font-size:11px;opacity:.78}
.source-health{border:1px solid var(--line);background:var(--white);padding:10px 15px;margin-bottom:16px}
.source-health[hidden]{display:none}
.source-health summary{cursor:pointer;font-size:12px;font-weight:750;color:var(--muted)}
.source-health ul{font-size:12px;color:var(--muted);margin:11px 0 0;padding-left:21px;line-height:1.7}
@keyframes fg-pulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(228,87,39,.10)}
  50%{transform:scale(1.04);box-shadow:0 0 0 11px rgba(228,87,39,0)}}
@media(max-width:700px){.scan-loading{padding:23px 16px;min-height:420px}
  .scan-stores{grid-template-columns:repeat(2,minmax(0,1fr))}
  .asset-deal-options{grid-template-columns:repeat(2,minmax(0,1fr))}
  .asset-deal-heading{align-items:flex-start;flex-direction:column}}
@media(prefers-reduced-motion:reduce){.scan-hero-icon{animation:none}}

/* Màn hình loading luôn nằm giữa màn hình, không bị che khuất dưới banner. */
.scan-loading{position:fixed;inset:0;z-index:9999;width:100%;min-height:100dvh;height:100dvh;
  max-height:100dvh;overflow-y:auto;margin:0;padding:24px 28px;justify-content:center;
  border:0;border-top:6px solid var(--orange);box-shadow:none;background:var(--paper)}
.scan-loading:before{display:none}
.scan-loading .scan-hero-icon{width:86px;height:86px;margin:5px auto 20px}
.scan-loading .scan-hero-icon svg{width:53px;height:53px}
.scan-loading .scan-message{font-size:15px;margin-bottom:30px}
.scan-loading h3{font-size:clamp(27px,3.5vw,44px)}
@media(max-width:700px){.scan-loading{padding:20px 16px;justify-content:center}
.scan-loading .scan-hero-icon{width:66px;height:66px;margin:2px auto 14px}
.scan-loading .scan-hero-icon svg{width:41px;height:41px}}
</style>
</head>

<body>

<div class="utility">
  <div class="wrap">
    <span>FGASSETS • GAME DEALS & ASSETS</span>
    <span>
      <b>NGUỒN CHÍNH THỨC</b> /
      <span id="updated">ĐANG TẢI</span>
    </span>
  </div>
</div>

<header class="header">
  <div class="wrap header-inner">

    <a class="brand" href="/">
      <span class="brand-mark">FG.</span>
      <span class="brand-name">
        FREE GAMES<br>
        &amp; ASSETS
        <small>FREE • SALES • DEMOS</small>
      </span>
    </a>

    <nav class="navigation">
      <a href="#catalog" data-category="FREE">Miễn phí</a>
      <a href="#catalog" data-category="SALE">Sales</a>
      <a href="#catalog" data-category="DEMO">Game Demos</a>
      <a href="#catalog" data-category="ASSET">Assets</a>
    </nav>

    <div class="header-actions">
      <button type="button" id="theme-toggle" class="theme-toggle"
        aria-label="Chuyển chế độ tối sáng" title="Đổi giao diện tối / sáng">
        <svg class="theme-moon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 15.2A8.7 8.7 0 0 1 8.8 3.4 8.8 8.8 0 1 0 20.6 15.2Z"/></svg>
        <svg class="theme-sun" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
        <span class="theme-caption">Giao diện</span>
      </button>
      <a
        class="messenger-link"
        href="https://m.me/${CONFIG.PAGE_ID}"
        target="_blank"
        rel="noopener noreferrer"
      >
        Messenger ↗
      </a>
    </div>

  </div>
</header>

<section class="hero">

  <div class="hero-bg" aria-hidden="true">
    <div class="slide active" style="background-image:url('${HERO_IMAGES[0]}')"></div>
    <div class="slide" style="background-image:url('${HERO_IMAGES[1]}')"></div>
    <div class="slide" style="background-image:url('${HERO_IMAGES[2]}')"></div>
  </div>

  <div class="wrap hero-inner">
    <div class="hero-copy">
      <span class="eyebrow">
        FREE GAMES / SALES / DEMOS / ASSETS
      </span>

      <h1>
        KHÁM PHÁ GAME.<br>
        <em>NHẬN ƯU ĐÃI.</em>
      </h1>

      <p>
        Game miễn phí, game giảm giá, bản chơi thử
        và Assets — một nơi để tìm kiếm
        từ các cửa hàng chính thức.
      </p>
    </div>
  </div>

  <div class="hero-nav">
    <button class="active" type="button" aria-label="Banner 1"></button>
    <button type="button" aria-label="Banner 2"></button>
    <button type="button" aria-label="Banner 3"></button>
  </div>

</section>

<section class="metrics">
  <div class="wrap metrics-inner">

    <div class="metric">
      <div>
        <small>Game &amp; Asset miễn phí</small>
        <strong id="stat-free">—</strong>
      </div>
      <i>01</i>
    </div>

    <div class="metric">
      <div>
        <small>Game &amp; Asset Sale</small>
        <strong id="stat-sale">—</strong>
      </div>
      <i>02</i>
    </div>

    <div class="metric">
      <div>
        <small>Game demo</small>
        <strong id="stat-demo">—</strong>
      </div>
      <i>03</i>
    </div>

    <div class="metric">
      <div>
        <small>Assets</small>
        <strong id="stat-asset">—</strong>
      </div>
      <i>04</i>
    </div>

  </div>
</section>

<main class="wrap" id="catalog">

  <div class="section-head">
    <div>
      <span>01 / DANH MỤC SẢN PHẨM</span>
      <h2>Khám phá ưu đãi</h2>
    </div>


  </div>

  <div class="tabs" id="tabs">
    <button class="tab" data-category="ALL">Tất cả</button>
    <button class="tab" data-category="FREE">Miễn phí</button>
    <button class="tab" data-category="SALE100">Giảm 100%</button>
    <button class="tab" data-category="SALE">Sale 1–99%</button>
    <button class="tab" data-category="DEMO">Game Demos</button>
    <button class="tab" data-category="ASSET">Assets</button>
  </div>

  <div class="catalog">

    <aside class="aside">
      <div class="aside-inner">

        <div class="side-title">
          BỘ LỌC SẢN PHẨM
        </div>

        <div class="filter-group">
          <h3>01 / NỀN TẢNG</h3>
          <div id="source-filters" class="filter-options"></div>
        </div>

        <div class="filter-group">
          <h3>02 / LOẠI SẢN PHẨM</h3>
          <div id="kind-filters" class="filter-options"></div>
        </div>

        <div class="filter-group">
          <h3>03 / LOẠI ƯU ĐÃI</h3>
          <div id="deal-filters" class="filter-options"></div>
        </div>

        <div class="filter-group filter-options-check">
          <h3>04 / ĐIỀU KIỆN BỔ SUNG</h3>
          <label class="check">
            <input id="high-only" type="checkbox">
            Ưu đãi đã xác minh
          </label>
          <label class="check">
            <input id="ending-only" type="checkbox">
            Hết hạn trong 48 giờ
          </label>
        </div>

        <button id="clear-filters" class="reset">
          XÓA TẤT CẢ BỘ LỌC
        </button>



      </div>
    </aside>

    <div class="results">

      <div class="toolbar">
        <b>DANH SÁCH SẢN PHẨM</b>
        <span id="result-count">Đang tải...</span>
      </div>

      <div class="controls">

        <input
          id="search"
          type="search"
          maxlength="100"
          placeholder="Tìm tên game, asset hoặc cửa hàng..."
        >

        <button id="refresh-sources" class="refresh-sources" type="button" title="Cập nhật dữ liệu từ các cửa hàng">
          <span aria-hidden="true">↻</span> CẬP NHẬT NGUỒN
        </button>

        <select id="sort">
          <option value="latest">Mới cập nhật</option>
          <option value="discount">Giảm giá cao nhất</option>
          <option value="ending">Sắp hết hạn</option>
          <option value="name">Tên A–Z</option>
        </select>

      </div>

      <div id="active-filters" class="active-filters" aria-live="polite"></div>

      <div class="status">
        <span id="status" role="status">Đang tải danh mục...</span>
        <span>GMT+7</span>
      </div>
      <details id="source-health" class="source-health" hidden>
        <summary>Tình trạng cập nhật từng nguồn (các sản phẩm đã lưu vẫn có thể xem)</summary>
        <ul id="source-health-list"></ul>
      </details>

      <section id="scan-loading" class="scan-loading" role="status" aria-live="polite">
        <div class="scan-hero-icon" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="square">
            <circle cx="27" cy="27" r="15"/><path d="M39 39L54 54M21 26l5 5 10-11"/>
          </svg>
        </div>
        <p class="scan-overline">FG&amp;UA · TÌM KIẾM ƯU ĐÃI</p>
        <h3>Đang tìm game &amp; assets mới nhất</h3>
        <p id="scan-message" class="scan-message">Đang kiểm tra giá và tình trạng ưu đãi ở các cửa hàng.</p>
        <div class="scan-stat-line"><b id="scan-count">0/6 cửa hàng</b><span id="scan-percent">0%</span></div>
        <div class="scan-track" aria-hidden="true"><span id="scan-progress" style="width:0%"></span></div>
        <div id="scan-stores" class="scan-stores" aria-label="Tiến độ từng cửa hàng"></div>
      </section>

      <div id="grid" class="grid" aria-live="polite"></div>

    </div>

  </div>

</main>

<section class="wrap info">

  <article>
    <b>01 / TÌM KIẾM</b>
    <h3>Lọc theo nhu cầu</h3>
    <p>
      Chọn game miễn phí, game và Assets
      đang giảm giá hoặc bản chơi thử.
    </p>
  </article>

  <article>
    <b>02 / ĐỐI CHIẾU</b>
    <h3>Xem giá và loại sản phẩm</h3>
    <p>
      Game Demo không phải bản đầy đủ;
      game giảm giá không phải game tặng miễn phí.
    </p>
  </article>

  <article>
    <b>03 / TRUY CẬP</b>
    <h3>Mở trang chính thức</h3>
    <p>
      Kiểm tra điều kiện và giá tại cửa hàng
      trước khi nhận hoặc mua.
    </p>
  </article>

</section>

<footer class="footer">
  <div class="wrap">

    <div class="footer-inner">
      <div>
        <h2>Free Games &amp; Assets</h2>
        <p>
          Tổng hợp game miễn phí, game giảm giá,
          game demo và Assets phát triển game.
        </p>
      </div>

      <nav class="footer-links">
        <a href="#catalog">Khám phá</a>
        <a href="#mien-tru-trach-nhiem">Miễn trừ trách nhiệm</a>
        <a href="https://www.facebook.com/${CONFIG.PAGE_ID}" target="_blank" rel="noopener noreferrer">Facebook</a>
        <a href="https://m.me/${CONFIG.PAGE_ID}" target="_blank" rel="noopener noreferrer">Messenger</a>
      </nav>
    </div>

    <details class="legal" id="mien-tru-trach-nhiem">
      <summary class="legal-summary" id="legal-heading">
        <span>MIỄN TRỪ TRÁCH NHIỆM &amp; THÔNG TIN PHÁP LÝ</span>
        <span class="legal-more" aria-hidden="true">+</span>
      </summary>
      <div class="legal-content">
      <p><strong>1. Bản chất dịch vụ và tính độc lập.</strong> FG&amp;UA là trang tổng hợp, giới thiệu và dẫn liên kết đến game, bản chơi thử, ưu đãi và tài nguyên phát triển game của bên thứ ba. FG&amp;UA không trực tiếp bán, cấp giấy phép, phân phối hoặc quản lý giao dịch của các sản phẩm được giới thiệu, trừ khi có thông báo riêng nêu rõ. Việc xuất hiện tên cửa hàng hoặc nhãn hiệu không đồng nghĩa với quan hệ hợp tác, tài trợ hay chứng thực chính thức.</p>
      <p><strong>2. Độ chính xác và thời điểm thông tin.</strong> Tên sản phẩm, ảnh, giá gốc, giá giảm, mức giảm, mã khuyến mại, điều kiện, khu vực áp dụng và thời hạn ưu đãi được tổng hợp từ nguồn công khai và có thể thay đổi mà không báo trước. Thông tin có thể được cập nhật chậm, không đầy đủ hoặc khác theo tài khoản, khu vực, tiền tệ, thuế và thời điểm. Giá, điều kiện và khả năng nhận hoặc mua được xác định theo thông tin tại cửa hàng cung cấp ở thời điểm thực hiện giao dịch. FG&amp;UA không cam kết mọi ưu đãi đều còn hiệu lực hay áp dụng cho mọi người dùng.</p>
      <p><strong>3. Liên kết và giao dịch với bên thứ ba.</strong> Khi mở liên kết ngoài, người dùng rời FG&amp;UA và sử dụng dịch vụ theo điều khoản, chính sách quyền riêng tư, thanh toán, hoàn tiền và hỗ trợ của bên thứ ba. FG&amp;UA không kiểm soát, bảo đảm tính liên tục, chất lượng, tính hợp pháp của mọi nội dung bên ngoài hoặc kết quả của từng giao dịch. Mọi khoản thanh toán và yêu cầu hoàn tiền cần được trao đổi trực tiếp với đơn vị bán hoặc nền tảng giao dịch tương ứng.</p>
      <p><strong>4. Bản quyền, nhãn hiệu và giấy phép sử dụng.</strong> Tên thương mại, logo, ảnh bìa, hình ảnh minh họa và nội dung liên quan đến sản phẩm thuộc quyền của chủ sở hữu tương ứng. Việc dẫn nguồn, hiển thị thông tin hoặc liên kết không chuyển giao quyền sở hữu trí tuệ và không đồng nghĩa với việc cấp quyền sử dụng hay phân phối lại sản phẩm. Người dùng cần tuân thủ giấy phép của từng trò chơi, asset và nền tảng, đặc biệt đối với điều kiện sử dụng thương mại, phân phối lại và giới hạn số lượng chỗ ngồi/thiết bị.</p>
      <p><strong>5. Trách nhiệm và giới hạn trách nhiệm.</strong> FG&amp;UA nỗ lực cung cấp thông tin hữu ích, nhưng không đưa ra bảo đảm tuyệt đối về tính chính xác, đầy đủ hoặc sẵn có của thông tin hay dịch vụ bên thứ ba. Trong phạm vi pháp luật cho phép, FG&amp;UA không chịu trách nhiệm đối với thiệt hại phát sinh chỉ từ việc người dùng dựa vào thông tin đã cũ hoặc tự nguyện thực hiện giao dịch trên nền tảng khác. Điều khoản này không nhằm loại trừ hoặc hạn chế những trách nhiệm mà pháp luật bắt buộc phải thực hiện hay các quyền hợp pháp của người tiêu dùng.</p>
      <p><strong>6. Thông báo Messenger, dữ liệu và quyền riêng tư.</strong> Khi người dùng chủ động nhắn tin, yêu cầu theo dõi hoặc chọn cửa hàng, hệ thống có thể xử lý mã định danh cuộc trò chuyện, lựa chọn theo dõi, thời điểm tương tác và lịch sử gửi thông báo để thực hiện tính năng được yêu cầu. Người dùng có thể chọn dừng thông báo trong Messenger. FG&amp;UA không yêu cầu người dùng cung cấp mật khẩu đăng nhập cửa hàng hoặc thông tin thẻ thanh toán qua tin nhắn.</p>
      <p><strong>7. Phản hồi, khiếu nại và yêu cầu chỉnh sửa.</strong> Để báo lỗi giá, thời hạn, liên kết, yêu cầu điều chỉnh thông tin hoặc phản ánh vấn đề về nội dung và quyền sở hữu trí tuệ, vui lòng liên hệ qua <a href="https://m.me/${CONFIG.PAGE_ID}" target="_blank" rel="noopener noreferrer">Messenger của FG&amp;UA</a>. Đối với vấn đề mua hàng, hoàn tiền, tài khoản hoặc giấy phép sản phẩm, người dùng cần đồng thời liên hệ cửa hàng có liên quan.</p>
      <p><strong>8. Minh bạch và tuân thủ pháp luật.</strong> Trang giới thiệu liên kết đến dịch vụ do các bên thứ ba vận hành; nghĩa vụ công bố thông tin, đăng ký hoặc thông báo website, bảo vệ dữ liệu cá nhân và quyền người tiêu dùng sẽ được thực hiện theo quy định áp dụng tương ứng với mô hình hoạt động thực tế. Nội dung miễn trừ không thay thế chính sách bảo mật, điều khoản sử dụng hoặc các thông tin bắt buộc phải công khai nếu pháp luật yêu cầu. Mọi khoản hoa hồng liên kết hoặc hợp tác thương mại, nếu có, cần được công bố minh bạch tại vị trí phù hợp.</p>
      <p><strong>9. Phạm vi áp dụng.</strong> Nội dung này áp dụng cho thông tin giới thiệu và liên kết trên FG&amp;UA cùng các bài đăng hoặc tin nhắn liên quan. Trường hợp quy định pháp luật bắt buộc có nội dung khác, quy định pháp luật được ưu tiên áp dụng. FG&amp;UA có thể cập nhật nội dung miễn trừ này khi có thay đổi thực tế về dịch vụ hoặc quy định liên quan.</p>
      </div>
    </details>

    <div class="foot-bottom">
      <span>© FG&amp;UA</span>
      <span class="footer-version">FG&amp;UA <strong>V${CONFIG.VERSION}</strong></span>
    </div>

  </div>
</footer>

<script>
(function () {
"use strict";

const $ = id => document.getElementById(id);

const NAMES = {
  STEAM: "Steam",
  STEAM_FTK: "Steam",
  EPIC: "Epic Games",
  GOG: "GOG",
  ITCH: "itch.io",
  UNITY: "Unity Asset Store",
  FAB: "Fab"
};

const SOURCES = [
  ["ALL", "Tất cả cửa hàng"],
  ["STEAM", "Steam"],
  ["EPIC", "Epic Games"],
  ["GOG", "GOG"],
  ["ITCH", "itch.io"],
  ["UNITY", "Unity Asset Store"],
  ["FAB", "Fab"]
];

const CATEGORIES = [
  "ALL",
  "FREE",
  "SALE100",
  "SALE",
  "DEMO",
  "ASSET"
];

const TYPES = [["ALL","Tất cả"],["GAME","Game"],["ASSET","Assets"]];
const DEALS = [
  ["ALL","Mọi mức giá"],
  ["FREE","Miễn phí (không giảm)"],
  ["SALE100","Giảm 100%"],
  ["SALE","Giảm từ 1–99%"],
  ["COUPON","Ưu đãi có mã"],
  ["DEMO","Bản chơi thử"]
];

const state = {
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
  storeStatuses: {}
};

const completed = new Set();

/* HELPERS */

function element(tag, text, className) {
  const node = document.createElement(tag);

  if (text !== undefined) {
    node.textContent = text;
  }

  if (className) {
    node.className = className;
  }

  return node;
}

function searchKey(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\\u0300-\\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function time(value) {
  const result = Date.parse(value);

  return Number.isFinite(result)
    ? result
    : NaN;
}

function formatDate(value) {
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

function source(value) {
  return value === "STEAM_FTK"
    ? "STEAM"
    : value;
}


/* TÁCH MIỄN PHÍ THÔNG THƯỜNG VÀ ƯU ĐÃI 100%.
 * Chỉ đánh dấu giảm 100% khi có giá gốc dương được xác nhận.
 * Sản phẩm vốn miễn phí hoặc thiếu giá gốc không được tự gán mức giảm. */
function isZeroPrice(text){
  const value=String(text||"").trim().toLowerCase();
  if(value==="miễn phí"||value==="free")return true;
  const digits=value.replaceAll(" ","").replaceAll(",","").replaceAll(".","")
    .replaceAll("₫","").replaceAll("đ","").replaceAll("$","")
    .replaceAll("vnd","").replaceAll("usd","").replaceAll("us","")
    .replaceAll("€","").replaceAll("£","");
  return digits.length>0 && /^0+$/.test(digits);
}
function hasOriginalPrice(text){
  const price=String(text||"").trim();
  return /[1-9]/.test(price)&&!/chưa|không có|xem tại/i.test(price);
}
function offerDeal(item){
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
function matchesTab(product){
  const offers=product.stores;
  switch(state.category){
    case "ALL":return true;
    case "FREE":return offers.some(x=>offerDeal(x)==="FREE");
    case "SALE100":return offers.some(x=>offerDeal(x)==="SALE100");
    case "SALE":return offers.some(x=>offerDeal(x)==="SALE");
    case "COUPON":return offers.some(x=>offerDeal(x)==="COUPON");
    case "DEMO":return offers.some(x=>offerDeal(x)==="DEMO");
    case "ASSET":return product.category==="ASSET";
    default:return false;
  }
}
function matchesFilters(product,{ignoreSource=false,ignoreDeal=false}={}){
  if(!matchesTab(product))return false;
  if(state.productType==="ASSET" && product.category!=="ASSET")return false;
  if(state.productType==="GAME" && product.category==="ASSET")return false;
  const offers=product.stores.filter(item=>ignoreSource||state.source==="ALL"||source(item.source)===state.source);
  if(!offers.length)return false;
  if(!ignoreDeal && state.deal!=="ALL" && !offers.some(item=>offerDeal(item)===state.deal))return false;
  if(state.highOnly && !offers.some(item=>item.confidence==="HIGH"))return false;
  if(state.endingOnly && !offers.some(item=>{const end=time(item.endsAt);
     return Number.isFinite(end)&&end>Date.now()&&end-Date.now()<48*3600000;
  }))return false;
  if(state.query){const searchable=searchKey(product.title+" "+offers.map(x=>(NAMES[x.source]||x.source)).join(" "));
    if(!searchable.includes(state.query))return false;
  }
  return true;
}

/* GROUP PRODUCTS */

function products() {
  const map = new Map();

  for (const item of state.items) {
    const key =
      item.category +
      "|" + offerDeal(item) +
      "|" +
      searchKey(item.title);

    if (!map.has(key)) {
      map.set(key, {
        ...item,
        stores: [item]
      });

      continue;
    }

    const group = map.get(key);

    if (
      !group.stores.some(
        offer =>
          source(offer.source) ===
          source(item.source)
      )
    ) {
      group.stores.push(item);
    }

    if (!group.image && item.image) {
      group.image = item.image;
    }
    if (!group.dealType && item.dealType) {
      group.dealType = item.dealType;
    }
  }

  return [...map.values()];
}

function visibleOffers(product) {
  return product.stores.filter(
    item =>
      state.source === "ALL" ||
      source(item.source) === state.source
  );
}

function filteredProducts() {
  const result=products().filter(product=>matchesFilters(product));
  const discount=product=>Math.max(0,...visibleOffers(product).map(offer=>Number(offer.discount)||0));
  const earliest=product=>Math.min(...visibleOffers(product).map(offer=>time(offer.endsAt)||Infinity));
  if(state.sort==="discount") result.sort((a,b)=>discount(b)-discount(a));
  else if(state.sort==="ending") result.sort((a,b)=>earliest(a)-earliest(b));
  else if(state.sort==="name") result.sort((a,b)=>a.title.localeCompare(b.title,"vi"));
  else result.sort((a,b)=>(time(b.firstSeen)||0)-(time(a.firstSeen)||0));
  return result;
}

/* NỀN TẢNG · LOẠI SẢN PHẨM · TÌNH TRẠNG ƯU ĐÃI */
function drawChoiceGroup(containerId,items,selected,change,counts=null){
  const container=$(containerId);
  if(!container)return;
  container.replaceChildren();
  for(const [key,label] of items){
    const button=element("button",undefined,"filter-item");
    button.type="button";
    button.setAttribute("aria-pressed",String(selected===key));
    button.appendChild(element("span",label));
    if(counts){button.appendChild(element("small",String(counts(key))));}
    button.addEventListener("click",()=>change(key));
    container.appendChild(button);
  }
}
function drawSources(){
  const all=products();
  const available=all.filter(product=>
    state.category==="ASSET"?product.category==="ASSET":
    state.productType==="ASSET"?product.category==="ASSET":
    state.productType==="GAME"?product.category!=="ASSET":true);
  drawChoiceGroup("source-filters",SOURCES,state.source,key=>{
    state.source=key;render();
  },key=>key==="ALL"?available.length:available.filter(product=>
    product.stores.some(offer=>source(offer.source)===key)).length);
}
function drawAuxFilters(){
  drawChoiceGroup("kind-filters",TYPES,state.productType,key=>{
    state.productType=key;
    if(key==="GAME" && state.category==="ASSET")state.category="ALL";
    render();
  });
  drawChoiceGroup("deal-filters",DEALS,state.deal,key=>{
    state.deal=key;
    render();
  });
}
function drawActiveChips(){
  const box=$("active-filters");if(!box)return;
  box.replaceChildren();
  const selections=[];
  if(state.source!=="ALL")selections.push(["Cửa hàng: "+(NAMES[state.source]||state.source),()=>{state.source="ALL"}]);
  if(state.productType!=="ALL")selections.push(["Loại: "+TYPES.find(x=>x[0]===state.productType)?.[1],()=>{state.productType="ALL"}]);
  if(state.deal!=="ALL")selections.push(["Ưu đãi: "+DEALS.find(x=>x[0]===state.deal)?.[1],()=>{state.deal="ALL"}]);
  if(state.highOnly)selections.push(["Đã xác minh",()=>{state.highOnly=false;$("high-only").checked=false}]);
  if(state.endingOnly)selections.push(["Hết hạn 48 giờ",()=>{state.endingOnly=false;$("ending-only").checked=false}]);
  for(const [label,remove] of selections){
    const chip=element("button",undefined,"filter-chip");chip.type="button";
    chip.appendChild(element("span",label));chip.appendChild(element("b","×"));
    chip.setAttribute("aria-label","Xóa bộ lọc "+label);
    chip.addEventListener("click",()=>{remove();render()});box.appendChild(chip);
  }
}

/* PRODUCT IMAGE LOADER */

function posterImage(container, product) {
  const placeholder = element(
    "div",
    undefined,
    "placeholder"
  );

  placeholder.appendChild(
    element(
      "small",
      product.category +
      " / " +
      (
        NAMES[product.source] ||
        product.source
      )
    )
  );

  placeholder.appendChild(
    element(
      "b",
      product.title
    )
  );

  placeholder.appendChild(
    element(
      "small",
      "ĐANG TẢI ẢNH"
    )
  );

  container.appendChild(placeholder);

  const candidates = [];

  for (const offer of product.stores) {
    if (offer.image) {
      const proxy = new URL(
        "/api/image",
        location.origin
      );

      proxy.searchParams.set(
        "source",
        offer.source
      );

      proxy.searchParams.set(
        "url",
        offer.image
      );

      candidates.push(
        proxy.href,
        offer.image
      );
    }

    const poster = new URL(
      "/api/poster",
      location.origin
    );

    poster.searchParams.set(
      "source",
      offer.source
    );

    poster.searchParams.set(
      "url",
      offer.url
    );

    poster.searchParams.set(
      "title",
      offer.title
    );

    candidates.push(poster.href);

    if (
      source(offer.source) === "STEAM"
    ) {
      const match = offer.url.match(
        /\\/app\\/(\\d+)/
      );

      if (match) {
        candidates.push(
          "https://shared.fastly.steamstatic.com/" +
          "store_item_assets/steam/apps/" +
          match[1] +
          "/header.jpg"
        );
      }
    }
  }

  const urls = [...new Set(candidates)];

  let index = 0;

  function next() {
    if (!container.isConnected) return;

    if (index >= urls.length) {
      placeholder.lastChild.textContent =
        "CHƯA LẤY ĐƯỢC ẢNH CHÍNH THỨC";

      return;
    }

    const image = new Image();

    image.alt =
      "Ảnh " + product.title;

    image.decoding = "async";
    image.loading = "eager";
    image.referrerPolicy = "no-referrer";

    image.onload = () => {
      if (!container.isConnected) return;

      if (image.naturalWidth <= 0) {
        next();
        return;
      }

      const badge = container.querySelector(
        ".ribbon"
      );

      container.replaceChildren(image);

      if (badge) {
        container.appendChild(badge);
      }
    };

    image.onerror = next;

    image.src = urls[index++];
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      entries => {
        if (
          entries.some(
            entry => entry.isIntersecting
          )
        ) {
          observer.disconnect();
          next();
        }
      },
      {
        rootMargin: "380px"
      }
    );

    observer.observe(container);
  } else {
    next();
  }
}

/* DETAILS QUEUE */

const jobs = [];
let activeJobs = 0;

function processQueue() {
  while (
    activeJobs < 3 &&
    jobs.length
  ) {
    activeJobs++;

    Promise.resolve()
      .then(jobs.shift())
      .catch(() => {})
      .finally(() => {
        activeJobs--;
        processQueue();
      });
  }
}

function lookupDetails(product, card) {
  if (
    !["FREE", "ASSET"].includes(
      product.category
    )
  ) {
    return;
  }

  const missing = product.stores.filter(
    offer => {
      const key =
        offer.id +
        "|" +
        offer.url;

      return (
        !completed.has(key) &&
        (
          !offer.image ||
          !offer.oldPrice ||
          (
            offer.source === "UNITY" &&
            offer.url.includes("publisher-sale")
          )
        )
      );
    }
  );

  if (!missing.length) return;

  Promise.all(
    missing.map(
      offer => {
        completed.add(
          offer.id +
          "|" +
          offer.url
        );

        return new Promise(
          resolve => {
            jobs.push(
              async () => {
                try {
                  const url = new URL(
                    "/api/details",
                    location.origin
                  );

                  url.searchParams.set(
                    "source",
                    offer.source
                  );

                  url.searchParams.set(
                    "url",
                    offer.url
                  );

                  url.searchParams.set(
                    "title",
                    offer.title
                  );

                  const response = await fetch(
                    url.href
                  );

                  const data =
                    await response.json();

                  if (data.ok) {
                    if (data.image) {
                      offer.image = data.image;
                    }

                    if (data.oldPrice) {
                      offer.oldPrice = data.oldPrice;
                    }

                    if (data.endsAt) {
                      offer.endsAt = data.endsAt;
                    }

                    if (
                      data.url &&
                      data.url.startsWith("https://")
                    ) {
                      offer.url = data.url;
                    }
                  }
                } catch {}

                resolve();
              }
            );

            processQueue();
          }
        );
      }
    )
  ).then(
    () => {
      if (card.isConnected) {
        card.replaceWith(
          drawCard(product)
        );
      }
    }
  );
}

/* CARD COMPONENT */

function detail(container, name, value) {
  const row = element("div");

  row.appendChild(
    element("dt", name)
  );

  row.appendChild(
    element("dd", value)
  );

  container.appendChild(row);
}

function drawCard(product) {
  const offers = visibleOffers(product);

  const first = offers[0] || product;

  const card = element(
    "article",
    undefined,
    "card"
  );

  const poster = element(
    "div",
    undefined,
    "poster"
  );

  posterImage(poster, product);

  let badge = "MIỄN PHÍ";

  const listedDeal = offerDeal(first);
  if (listedDeal === "SALE100") badge = "GIẢM 100%";
  else if (listedDeal === "SALE") badge = "-" + product.discount + "%";
  else if (listedDeal === "COUPON") badge = "ASSET TẶNG CÓ MÃ";
  else if (product.category === "DEMO") badge = "BẢN DEMO";
  else if (product.category === "ASSET") badge = "ASSET MIỄN PHÍ";

  poster.appendChild(
    element(
      "span",
      badge,
      "ribbon"
    )
  );

  card.appendChild(poster);

  const body = element(
    "div",
    undefined,
    "card-body"
  );

  const kicker = element(
    "div",
    undefined,
    "card-kicker"
  );

  kicker.appendChild(
    element(
      "span",
      listedDeal === "COUPON" ? "PUBLISHER GIVEAWAY"
        : listedDeal === "SALE100" ? "ƯU ĐÃI 100%"
        : listedDeal === "SALE" ? (product.category === "ASSET" ? "ASSET SALE" : "GAME SALE")
        : product.category === "DEMO" ? "CHƠI THỬ"
        : product.category === "ASSET" ? "ASSET"
        : "GAME MIỄN PHÍ"
    )
  );

  kicker.appendChild(
    element(
      "span",
      offers
        .map(
          item =>
            NAMES[item.source] ||
            item.source
        )
        .join(" · "),
      "store-name"
    )
  );

  body.appendChild(kicker);

  body.appendChild(
    element(
      "h3",
      product.title
    )
  );

  const storeList = element(
    "div",
    undefined,
    "store-list"
  );

  for (const offer of offers) {
    storeList.appendChild(
      element(
        "span",
        NAMES[offer.source] ||
          offer.source,
        "store-tag"
      )
    );
  }

  body.appendChild(storeList);

  const priceInfo = element(
    "div",
    undefined,
    "price-info"
  );

  const old = element("div");
  const current = element("div");

  old.appendChild(
    element(
      "small",
      product.category === "DEMO"
        ? "LOẠI SẢN PHẨM"
        : "GIÁ GỐC",
      "tiny"
    )
  );

  old.appendChild(
    element(
      "span",
      product.category === "DEMO"
        ? "Bản chơi thử"
        : first.oldPrice ||
          ((product.category === "FREE" || product.category === "ASSET") && first.dealType !== "SALE"
            ? "Không có giá gốc niêm yết" : "Chưa có dữ liệu"),
      first.oldPrice
        ? "old-price"
        : "unknown"
    )
  );

  current.appendChild(
    element(
      "small",
      listedDeal === "SALE" || listedDeal === "SALE100" ? "GIÁ ƯU ĐÃI" : "GIÁ",
      "tiny"
    )
  );

  current.appendChild(
    element(
      "strong",
      product.category === "DEMO"
        ? "Miễn phí"
        : first.price ||
          (first.dealType === "SALE" ? "Chưa có dữ liệu" : "Miễn phí"),
      "new-price" +
        (
          (listedDeal === "SALE" || listedDeal === "SALE100")
            ? " sale-price"
            : ""
        )
    )
  );

  priceInfo.appendChild(old);
  priceInfo.appendChild(current);

  body.appendChild(priceInfo);

  const metadata = element(
    "dl",
    undefined,
    "meta"
  );

  detail(
    metadata,
    "Nguồn",
    offers
      .map(
        offer =>
          NAMES[offer.source] ||
          offer.source
      )
      .join(" · ")
  );

  if (listedDeal === "SALE" || listedDeal === "SALE100") {
    detail(metadata,"Mức giảm", "-" + (listedDeal === "SALE100" ? "100" : product.discount) + "%");
  }

  if (product.category === "DEMO") {
    detail(
      metadata,
      "Phân loại",
      "Demo (không phải game đầy đủ)"
    );
  }

  if (first.endsAt) {
    detail(
      metadata,
      "Hạn nhận",
      formatDate(first.endsAt)
    );
  } else if (
    product.category === "FREE" ||
    product.category === "ASSET"
  ) {
    detail(
      metadata,
      "Hạn nhận",
      "Chưa xác minh"
    );
  }

  body.appendChild(metadata);

  for (const offer of offers) {
    if (offer.coupon) {
      body.appendChild(
        element(
          "div",
          "Mã " +
            (
              NAMES[offer.source] ||
              offer.source
            ) +
            ": " +
            offer.coupon,
          "coupon"
        )
      );
    }
  }

  const links = element(
    "div",
    undefined,
    "links"
  );

  for (const offer of offers) {
    const link = element(
      "a",
      undefined,
      "buy" +
        (
          offers.length > 1
            ? " other"
            : ""
        )
    );

    link.href = offer.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    let action =
      "NHẬN TẠI ";

    if (listedDeal === "SALE") {
      action = "XEM GIÁ TẠI ";
    }

    if (product.category === "DEMO") {
      action = "CHƠI THỬ TRÊN ";
    }

    link.appendChild(
      element(
        "span",
        action +
          (
            NAMES[offer.source] ||
            offer.source
          ).toUpperCase()
      )
    );

    link.appendChild(
      element("span", "↗")
    );

    links.appendChild(link);
  }

  body.appendChild(links);
  card.appendChild(body);

  // No bulk detail rescans when opening the website. Enrich only on interaction.
  card.addEventListener("mouseenter",()=>lookupDetails(product,card),{once:true});
  card.addEventListener("focusin",()=>lookupDetails(product,card),{once:true});

  return card;
}

/* RENDER */

function render() {
  document.querySelectorAll(
    ".tab"
  ).forEach(
    button =>
      button.setAttribute(
        "aria-pressed",
        String(
          button.dataset.category ===
          state.category
        )
      )
  );

  drawSources();
  drawAuxFilters();
  drawActiveChips();

  if(state.loading)return;

  const items = filteredProducts();

  $("result-count").textContent =
    items.length +
    " kết quả";

  $("status").textContent =
    "Hiển thị " + items.length + " sản phẩm" +
    " · Đã tải " + state.completedStores + "/6 nguồn";

  const grid = $("grid");
  grid.replaceChildren();

  if (!items.length) {
    const empty = element(
      "div",
      undefined,
      "blank"
    );

    empty.appendChild(
      element(
        "h3",
        "Không có sản phẩm phù hợp với bộ lọc"
      )
    );

    empty.appendChild(
      element(
        "p",
        "Chọn Mọi mức giá hoặc bỏ điều kiện đang chọn ở cột bên trái."
      )
    );

    grid.appendChild(empty);
    return;
  }

  const fragment =
    document.createDocumentFragment();

  for (const item of items) {
    fragment.appendChild(
      drawCard(item)
    );
  }

  grid.appendChild(fragment);
}

function updateMetrics() {
  const all=products();
  $("stat-free").textContent=String(all.filter(p=>p.stores.some(x=>offerDeal(x)==="FREE")).length);
  $("stat-sale").textContent=String(all.filter(p=>p.stores.some(x=>["SALE","SALE100"].includes(offerDeal(x)))).length);
  $("stat-demo").textContent=String(all.filter(p=>p.category==="DEMO").length);
  $("stat-asset").textContent=String(all.filter(p=>p.category==="ASSET").length);
}

function setCategory(category, updateURL) {
  if (
    !CATEGORIES.includes(category)
  ) {
    return;
  }

  state.category = category;
  state.deal = "ALL";
  render();

  if (updateURL) {
    const url = new URL(
      location.href
    );

    if (category === "ALL") {
      url.searchParams.delete(
        "category"
      );
    } else {
      url.searchParams.set(
        "category",
        category
      );
    }

    history.replaceState(
      {},
      "",
      url.pathname +
        url.search +
        url.hash
    );
  }
}

/* EVENTS */

document.querySelectorAll(
  "[data-category]"
).forEach(
  button =>
    button.addEventListener(
      "click",
      () =>
        setCategory(
          button.dataset.category,
          true
        )
    )
);

$("search").addEventListener(
  "input",
  event => {
    state.query = searchKey(
      event.target.value
    );

    render();
  }
);

$("sort").addEventListener(
  "change",
  event => {
    state.sort = event.target.value;
    render();
  }
);

$("high-only").addEventListener(
  "change",
  event => {
    state.highOnly = event.target.checked;
    render();
  }
);

$("ending-only").addEventListener(
  "change",
  event => {
    state.endingOnly = event.target.checked;
    render();
  }
);

$("clear-filters").addEventListener(
  "click",
  () => {
    state.category = "ALL";
    state.source = "ALL";
    state.productType = "ALL";
    state.deal = "ALL";
    state.highOnly = false;
    state.endingOnly = false;
    state.query = "";
    state.sort = "latest";

    $("search").value = "";
    $("sort").value = "latest";
    $("high-only").checked = false;
    $("ending-only").checked = false;

    render();
  }
);

/* HERO FADE */

const slides = [
  ...document.querySelectorAll(
    ".slide"
  )
];

const dots = [
  ...document.querySelectorAll(
    ".hero-nav button"
  )
];

let currentSlide = 0;

function showSlide(index) {
  currentSlide =
    (
      index +
      slides.length
    ) %
    slides.length;

  slides.forEach(
    (item, position) =>
      item.classList.toggle(
        "active",
        position === currentSlide
      )
  );

  dots.forEach(
    (item, position) =>
      item.classList.toggle(
        "active",
        position === currentSlide
      )
  );
}

dots.forEach(
  (button, index) => {
    button.addEventListener(
      "click",
      () => showSlide(index)
    );
  }
);

if (
  !matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches
) {
  setInterval(
    () => {
      if (!document.hidden) {
        showSlide(
          currentSlide + 1
        );
      }
    },
    6500
  );
}

/* CHẾ ĐỘ SÁNG / TỐI */
function setTheme(mode){
  const chosen=mode==="dark"?"dark":"light";
  document.documentElement.dataset.theme=chosen;
  const button=$("theme-toggle");
  if(button)button.setAttribute("aria-label",chosen==="dark"?"Chuyển sang giao diện sáng":"Chuyển sang giao diện tối");
  try{localStorage.setItem("fgua-theme",chosen)}catch{}
}
$("theme-toggle")?.addEventListener("click",()=>{
  setTheme(document.documentElement.dataset.theme==="dark"?"light":"dark");
});
setTheme(document.documentElement.dataset.theme||"light");

/* INITIAL CATEGORY */

const requestedCategory =
  new URLSearchParams(
    location.search
  ).get("category");

if (
  CATEGORIES.includes(
    String(
      requestedCategory || ""
    ).toUpperCase()
  )
) {
  state.category =
    requestedCategory.toUpperCase();
}

/* QUÉT TỪNG NGUỒN — TIẾN ĐỘ THẬT, KHÔNG HIỆN DÒNG ĐẾM TRÙNG */
const SCAN_STORES=["STEAM","EPIC","GOG","ITCH","UNITY","FAB"];
function setupStoreProgress(){
  const host=$("scan-stores");host.replaceChildren();
  for(const store of SCAN_STORES){
    const row=element("div",undefined,"scan-store-row");row.id="scan-store-"+store;
    row.appendChild(element("strong",NAMES[store]||store));
    row.appendChild(element("span","Đang chờ","scan-store-state"));
    host.appendChild(row);
  }
}
function markStore(store,phase){
  const row=$("scan-store-"+store);if(!row)return;
  row.dataset.phase=phase;
  row.querySelector(".scan-store-state").textContent=phase==="ok"?"Đã cập nhật":
    phase==="error"?"Cần kiểm tra":phase==="loading"?"Đang kiểm tra…":"Đang chờ";
}
function showSkeletons(){
  const grid=$("grid");grid.replaceChildren();
  for(let i=0;i<6;i++){
    const card=element("div",undefined,"skeleton-card");card.setAttribute("aria-hidden","true");
    card.appendChild(element("div",undefined,"skeleton-poster"));
    const body=element("div",undefined,"skeleton-body");
    for(const size of ["short","","medium"])body.appendChild(element("div",undefined,"skeleton-line "+size));
    card.appendChild(body);grid.appendChild(card);
  }
}
function updateScan(done,total,store){
  const pct=Math.round(done/total*100);
  $("scan-count").textContent=done+"/"+total+" cửa hàng";
  $("scan-percent").textContent=pct+"%";
  $("scan-progress").style.width=pct+"%";
  $("scan-message").textContent=done===total?"Đang tổng hợp và phân loại ưu đãi…":
    (store?"Vừa kiểm tra "+(NAMES[store]||store)+". Đang tiếp tục tìm những sản phẩm khác.":
     "Đang đối chiếu giá, thời hạn và liên kết sản phẩm tại các cửa hàng.");
  $("status").textContent="Đang cập nhật danh mục";
}
function showSourceHealth(){
  const panel=$("source-health"), list=$("source-health-list");
  panel.hidden=!state.errors.length;list.replaceChildren();
  if(!state.errors.length)return;
  for(const issue of state.errors){
    const label=(NAMES[issue.source]||issue.source||"Nguồn tổng hợp")+
      (issue.feed?" / "+issue.feed:"");
    list.appendChild(element("li",label+": "+issue.message));
  }
}
async function load({refresh=false}={}){
  state.errors=[];state.completedStores=0;
  const loading=$("scan-loading");
  const btn=$("refresh-sources");
  if(btn)btn.disabled=true;
  let alreadyStored=0;
  try{
    const status=await fetch("/api/catalog-status",{cache:"no-store"}).then(r=>r.json());
    alreadyStored=Number(status.readyStores)||0;
  }catch{}
  const showFullLoading=refresh||alreadyStored===0;
  state.loading=showFullLoading;
  loading.hidden=!showFullLoading;
  if(showFullLoading){
    $("result-count").textContent=refresh?"Đang cập nhật…":"Đang lấy dữ liệu lần đầu…";
    $("updated").textContent="ĐANG CẬP NHẬT";
    setupStoreProgress();showSkeletons();updateScan(0,6,"");
    $("scan-message").textContent=refresh?
      "Đang cập nhật dữ liệu mới. Ưu đãi đã lưu vẫn được giữ nguyên.":
      "Đang chuẩn bị danh mục. Những lần truy cập tiếp theo sẽ dùng dữ liệu đã lưu.";
  }
  const all=[],warnings=[];let updatedAt="";
  let cursor=0,done=0,success=0;
  const previous=state.items.slice();
  const workers=Array.from({length:2},async()=>{
    while(cursor<SCAN_STORES.length){
      const store=SCAN_STORES[cursor++];if(showFullLoading)markStore(store,"loading");
      try{
        const ctl=new AbortController();const timer=setTimeout(()=>ctl.abort(),60000);
        let response;
        try{
          if(refresh){
            const updated=await fetch("/api/refresh?source="+store,{
              method:"POST",headers:{"Accept":"application/json"},signal:ctl.signal});
            const info=await updated.json();
            if(!info.ok)throw new Error(info.error||"Không cập nhật được nguồn");
          }
          response=await fetch("/api/offers?category=ALL&source="+store+"&limit=1000",
            {cache:"no-store",signal:ctl.signal});
        }finally{clearTimeout(timer)}
        if(!response?.ok)throw new Error("Không tải được danh mục (HTTP "+response?.status+")");
        const data=await response.json();
        if(!data.ok||!Array.isArray(data.offers))throw new Error("Dữ liệu chưa sẵn sàng");
        all.push(...data.offers);success++;
        for(const issue of data.warnings||[]){
          if(typeof issue==="string")warnings.push({source:store,message:issue});
          else warnings.push({...issue,source:issue.source==="ALL"?store:(issue.source||store)});
        }
        if(data.updatedAt)updatedAt=data.updatedAt;
        if(showFullLoading)markStore(store,"ok");
        if(!showFullLoading){
          state.items=uniqueUIOffers([...all,...previous.filter(x=>!all.some(y=>y.source===x.source))]);
          state.loading=false;updateMetrics();render();
        }
      }catch(error){
        warnings.push({source:store,feed:"danh mục",message:String(error?.name==="AbortError"?
          "Nguồn chưa phản hồi kịp":error?.message||error).slice(0,160)});
        if(showFullLoading)markStore(store,"error");
      }finally{
        done++;state.completedStores=done;
        if(showFullLoading)updateScan(done,SCAN_STORES.length,store);
      }
    }
  });
  await Promise.allSettled(workers);
  if(!success){
    state.items=previous;state.loading=false;loading.hidden=true;
    state.errors=warnings;showSourceHealth();
    if(previous.length){updateMetrics();render();}
    else{
      $("result-count").textContent="Chưa có dữ liệu";
      $("status").textContent="Danh mục đang chờ cập nhật. Hãy thử cập nhật nguồn.";
      const empty=element("div",undefined,"blank");
      empty.appendChild(element("h3","Chưa có dữ liệu từ các cửa hàng"));
      empty.appendChild(element("p","Thử nút Cập nhật nguồn hoặc kiểm tra tình trạng cập nhật."));
      $("grid").replaceChildren(empty);
    }
    if(btn)btn.disabled=false;
    return;
  }
  state.items=uniqueUIOffers([...all,...previous.filter(x=>!all.some(y=>y.source===x.source))]);
  state.errors=warnings;state.loading=false;loading.hidden=true;
  updateMetrics();render();showSourceHealth();
  $("updated").textContent=updatedAt?"CẬP NHẬT: "+formatDate(updatedAt):"DỮ LIỆU ĐÃ LƯU";
  if(btn)btn.disabled=false;
}
function uniqueUIOffers(items){
  const map=new Map();
  for(const item of items){
    const key=item.source+"|"+item.category+"|"+item.dealType+"|"+item.url;
    map.set(key,item);
  }
  return [...map.values()];
}
$("refresh-sources")?.addEventListener("click",()=>load({refresh:true}));

load();

})();
</script>

</body>
</html>`;
}
