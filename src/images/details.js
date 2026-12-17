/** FG&UA V18 — details.js */
import { CONFIG } from "../config.js";
import { attr, fetchStorePage, httpsURL, imageHostAllowed, json, metaImage, metaDescription, norm, normalizeOffer, normalizedSource, textOnly, tidy, timestamp, validStoreURL } from "../utils.js";
import { findCover, steamCover } from "./covers.js";
import { officialHTMLGallery } from "../facebook/gallery.js";
import { facebookPageEvidence, facebookRecordEvidence } from "../facebook/moderation.js";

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

export async function officialDetails(offer, { facebookSafety = false } = {}) {
  const data = {
    image: "",
    images: [],
    oldPrice: "",
    description: "",
    endsAt: "",
    url: "",
    source: offer.source,
    checkedAt: new Date().toISOString()
  };

  // Chỉ lấy dữ liệu kiểm duyệt khi chuẩn bị bài Facebook; API website giữ nguyên schema.
  async function epicPageSafety() {
    if (!facebookSafety) return data;
    const page = await fetchStorePage(offer);
    data.facebookSafety = facebookPageEvidence(page.html, page.url, offer.source);
    data.description = metaDescription(page.html);
    return data;
  }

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
      if (facebookSafety) data.facebookSafety = facebookRecordEvidence(game, offer.source);
      data.description=tidy(textOnly(game.short_description||game.detailed_description||""),440);

      data.image =
        httpsURL(game.header_image) ||
        data.image;
      // Steam publishes original-size screenshots in its official appdetails.
      // Prefer these over the small 460x215 storefront header image.
      data.images=[
        ...(Array.isArray(game.screenshots)?game.screenshots:[])
          .map(item=>httpsURL(item.path_full))
          .filter(image=>imageHostAllowed(image,offer.source)),
        httpsURL(game.background_raw),data.image
      ].filter(image=>imageHostAllowed(image,offer.source)).slice(0,7);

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

      if (!response.ok) return await epicPageSafety();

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
        if (facebookSafety) {
          // Tín hiệu nội dung từ bản ghi chính thức, kết hợp phân loại trên trang sản phẩm
          // khi API ưu đãi không cung cấp phân loại tuổi.
          data.facebookSafety = facebookRecordEvidence(game, offer.source);
          if (!data.facebookSafety.adult) {
            const page = await fetchStorePage(offer);
            const evidence = facebookPageEvidence(page.html, page.url, offer.source);
            data.facebookSafety = {
              verified: data.facebookSafety.verified || evidence.verified,
              adult: evidence.adult,
              text: [data.facebookSafety.text, evidence.text].filter(Boolean).join("\n").slice(0, 6000)
            };
          }
        }
        data.description=tidy(textOnly(game.description||game.shortDescription||""),440);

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
        // Only actual keyImages belonging to this verified Epic product.
        // Higher-resolution landscape/promo artwork before thumbnails.
        const ordered=[...images].sort((a,b)=>{
          const priority=item=>/screenshot|offerimagewide|dieselstorefrontwide|hero|landscape/i
            .test(item.type||"")?0:/thumbnail|icon|logo/i.test(item.type||"")?2:1;
          return priority(a)-priority(b);
        });
        data.images=ordered.map(item=>httpsURL(item.url))
          .filter(url=>imageHostAllowed(url,offer.source)).slice(0,7);

        return data;
      }

      return await epicPageSafety();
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

      if (facebookSafety) data.facebookSafety = facebookPageEvidence(page.html, page.url, offer.source);
      data.image = metaImage(
        page.html,
        page.url
      );
      data.description=metaDescription(page.html);
      // Other stores: use explicit product-page gallery markup and OG/JSON-LD;
      // never borrow images from recommendations or other products.
      data.images=officialHTMLGallery(page.html,page.url,offer.source,{max:7});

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
    if (facebookSafety && offer.source === "EPIC" && !data.facebookSafety) {
      try { return await epicPageSafety(); } catch {}
    }
  }

  return data;
}

export async function cachedDetails(offer, ctx, { facebookSafety = false } = {}) {
  const key = new Request(
    CONFIG.SITE_URL +
      "api/_details?" +
      new URLSearchParams({
        source: offer.source,
        url: offer.url,
        title: offer.title,
        socialGallery: "2",
        ...(facebookSafety ? { facebookSafety: "1" } : {})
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

  const data = await officialDetails(offer, { facebookSafety });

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

/** Cover/metadata lookup does not require an offer with a known price. */
export function lookupRequestOffer(request) {
  const params=new URL(request.url).searchParams;
  const source=String(params.get("source")||"").toUpperCase();
  const url=String(params.get("url")||"");
  const title=tidy(params.get("title")||"Product",160);
  if(!CONFIG.SOURCES.includes(source)||!validStoreURL(url,source)||
     title.length<3 || /[<>]/.test(title)) return null;
  return {source,url,title,category:source==="UNITY"||source==="FAB"?"ASSET":"FREE",
    image:"",oldPrice:"",price:"",confidence:"REVIEW"};
}

export async function detailsEndpoint(request, ctx) {
  const offer=lookupRequestOffer(request);
  if(!offer) return json({ok:false,error:"Invalid product"},400);
  const details=await cachedDetails(offer,ctx);
  return json({ok:true,...details});
}

export async function coverEndpoint(request, ctx) {
  const offer=lookupRequestOffer(request);
  if(!offer) return json({ok:false,image:""},400);
  const details=await cachedDetails(offer,ctx);
  const image=details.image || await findCover(offer);
  return json({ok:true,image:imageHostAllowed(image,offer.source)?image:""});
}
