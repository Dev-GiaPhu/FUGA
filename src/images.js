/** FG&UA V17 — Module extracted from V16.2 with original functionality preserved. */
import { CONFIG, HERO_BASE64 } from "./config.js";
import { json, tidy, norm, normalizedSource, timestamp, httpsURL, validStoreURL, imageHostAllowed, normalizeOffer, attr, textOnly, metaImage, fetchStorePage } from "./utils.js";

export function heroImage(value) {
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

export function heroBannerResponse(index) {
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

export function steamCover(offer) {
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

export async function findCover(offer) {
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

export async function imageProxy(request, ctx) {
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

export async function productPoster(request, ctx) {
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

export function readOldPrice(html) {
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

export function matchUnityProduct(url, title) {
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

export function unityProductLink(html, title) {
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

export function currencyPrice(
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

export async function officialDetails(offer) {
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

export async function cachedDetails(offer, ctx) {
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

export async function detailsEndpoint(request, ctx) {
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

export async function coverEndpoint(request, ctx) {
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
