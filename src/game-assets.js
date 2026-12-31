const PREFIX = "game-assets:v1:";
const ADMIN_COOKIE = "fg_assets_admin";
const DOWNLOAD_COOKIE = "fg_assets_download";
const PLAN_DOWNLOAD_COOKIE = "fg_assets_plan_download";
const DAY_SECONDS = 60 * 60 * 24;
const encoder = new TextEncoder();
import { consumeSubscriptionDownloadTicket, finishSubscriptionDownload, recordSubscriptionDownloadProgress, throttleBody } from "./platform.js";

function responseJson(value, status = 200, headers = {}) {
  const resultHeaders = new Headers(headers);
  resultHeaders.set("Content-Type", "application/json; charset=utf-8");
  resultHeaders.set("Cache-Control", "no-store");
  resultHeaders.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(value), { status, headers: resultHeaders });
}

function cookieValue(request, name) {
  const cookies = request.headers.get("Cookie") || "";
  for (const part of cookies.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === name) {
      try {
        return decodeURIComponent(part.slice(separator + 1).trim());
      } catch {
        return "";
      }
    }
  }
  return "";
}

function encodeBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function decodeBase64Url(value) {
  const normalized = String(value || "").replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, character => character.charCodeAt(0));
}

function randomToken(byteCount = 24) {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return encodeBase64Url(bytes);
}

async function sha256Hex(value) {
  const bytes = await crypto.subtle.digest("SHA-256", encoder.encode(String(value)));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

function equalSecret(candidate, expected) {
  const left = encoder.encode(String(candidate || ""));
  const right = encoder.encode(String(expected || ""));
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] || 0) ^ (right[index] || 0);
  }
  return difference === 0;
}

function adminSecret(env) {
  return String(env.GAME_ASSETS_ADMIN_KEY || env.ADMIN_REFRESH_KEY || "");
}

async function hmac(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}

function generateDownloadCode() {
  const limit = Math.floor(0x100000000 / 1_000_000) * 1_000_000;
  const sample = new Uint32Array(1);
  do {
    crypto.getRandomValues(sample);
  } while (sample[0] >= limit);
  return String(sample[0] % 1_000_000).padStart(6, "0");
}

async function hashDownloadCode(code, env) {
  const secret = adminSecret(env);
  if (!secret) throw new Error("Chưa cấu hình khóa quản trị");
  const digest = await hmac("fg-assets-download:" + String(code), secret);
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function createAdminSession(secret) {
  const expiresAt = Date.now() + 30 * 60 * 1000;
  const payload = encodeBase64Url(encoder.encode(String(expiresAt) + "." + randomToken(16)));
  const signature = encodeBase64Url(await hmac(payload, secret));
  return payload + "." + signature;
}

async function validAdminSession(request, env) {
  const secret = adminSecret(env);
  const token = cookieValue(request, ADMIN_COOKIE);
  if (!secret || !token || token.length > 512) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  let payload;
  let signature;
  try {
    payload = decodeBase64Url(parts[0]);
    signature = decodeBase64Url(parts[1]);
  } catch {
    return false;
  }
  const expected = await hmac(parts[0], secret);
  if (signature.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < signature.length; index += 1) difference |= signature[index] ^ expected[index];
  if (difference !== 0) return false;
  const text = new TextDecoder().decode(payload);
  const expiresAt = Number(text.split(".", 1)[0]);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

const D1_TOMBSTONE = "__FGAS_D1_DELETED_V1__";
const D1_LIST_PAGE_SIZE = 500;

export async function consumeDownloadGrantOnce(database, grantKey, assetId, email, ticketHash) {
  if (!database?.prepare) return false;
  const now = Date.now();
  const result = await database.prepare(
    "UPDATE game_asset_records " +
    "SET value = json_set(value, '$.usedAt', ?, '$.ticketHash', ?) " +
    "WHERE key = ? AND value <> ? AND json_valid(value) " +
    "AND (expires_at IS NULL OR expires_at > ?) " +
    "AND json_extract(value, '$.usedAt') IS NULL " +
    "AND (json_extract(value, '$.ticketHash') IS NULL OR json_extract(value, '$.ticketHash') = '') " +
    "AND json_extract(value, '$.revokedAt') IS NULL " +
    "AND json_extract(value, '$.assetId') = ? " +
    "AND json_extract(value, '$.email') = ? " +
    "AND julianday(json_extract(value, '$.expiresAt')) > julianday(?) " +
    "RETURNING value"
  ).bind(
    now,
    String(ticketHash),
    String(grantKey),
    D1_TOMBSTONE,
    now,
    String(assetId),
    String(email),
    new Date(now).toISOString()
  ).first();
  return Boolean(result?.value);
}

function createD1AssetStore(database, legacyStore) {
  return {
    async get(key) {
      const row = await database.prepare(
        "SELECT value, expires_at FROM game_asset_records WHERE key = ?"
      ).bind(String(key)).first();
      if (row) {
        if (row.value === D1_TOMBSTONE) return null;
        if (row.expires_at != null && Number(row.expires_at) <= Date.now()) return null;
        return String(row.value);
      }
      if (!legacyStore) return null;
      try {
        return await legacyStore.get(key);
      } catch {
        return null;
      }
    },

    async put(key, value, options) {
      const ttl = Number(options?.expirationTtl);
      const expiresAt = Number.isFinite(ttl) && ttl > 0
        ? Date.now() + Math.floor(ttl * 1000)
        : null;
      await database.prepare(
        "INSERT INTO game_asset_records (key, value, expires_at) VALUES (?, ?, ?) " +
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at"
      ).bind(String(key), String(value), expiresAt).run();
    },

    async delete(key) {
      await database.prepare(
        "INSERT INTO game_asset_records (key, value, expires_at) VALUES (?, ?, NULL) " +
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = NULL"
      ).bind(String(key), D1_TOMBSTONE).run();
    },

    async list({ prefix = "" } = {}) {
      const now = Date.now();
      const keys = new Set();
      const d1Keys = new Set();
      let after = "";

      while (true) {
        const result = await database.prepare(
          "SELECT key, value, expires_at FROM game_asset_records " +
          "WHERE key >= ? AND key < ? AND (? = '' OR key > ?) " +
          "ORDER BY key LIMIT ?"
        ).bind(prefix, prefix + "\uffff", after, after, D1_LIST_PAGE_SIZE).all();
        const rows = Array.isArray(result?.results) ? result.results : [];
        for (const row of rows) {
          const name = String(row.key);
          d1Keys.add(name);
          if (row.value !== D1_TOMBSTONE &&
              (row.expires_at == null || Number(row.expires_at) > now)) {
            keys.add(name);
          }
        }
        if (rows.length < D1_LIST_PAGE_SIZE) break;
        after = String(rows[rows.length - 1].key);
      }

      if (legacyStore?.list) {
        let cursor;
        try {
          do {
            const page = await legacyStore.list({ prefix, limit: 1000, cursor });
            for (const item of page?.keys || []) {
              const name = String(item.name || "");
              if (name && !d1Keys.has(name)) keys.add(name);
            }
            cursor = page?.cursor || undefined;
          } while (cursor);
        } catch {
          // New and migrated asset records remain available when legacy KV is unavailable.
        }
      }

      return {
        keys: [...keys].sort().map(name => ({ name })),
        cursor: "",
        list_complete: true
      };
    }
  };
}

function getStore(env) {
  if (env.FG_ASSET_DB?.prepare) {
    return createD1AssetStore(env.FG_ASSET_DB, env.FG_CATALOG || null);
  }
  return env.FG_CATALOG || null;
}

export async function cleanupExpiredGameAssetRecords(env, now = Date.now()) {
  const database = env.FG_ASSET_DB;
  if (!database?.prepare) return 0;
  const result = await database.prepare(
    "DELETE FROM game_asset_records WHERE expires_at IS NOT NULL AND expires_at <= ?"
  ).bind(Number(now)).run();
  return Number(result?.meta?.changes || result?.changes || 0);
}

async function readJson(store, key) {
  const value = await store.get(key);
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

async function writeJson(store, key, value, expirationTtl) {
  const options = expirationTtl ? { expirationTtl } : undefined;
  await store.put(key, JSON.stringify(value), options);
}

async function loadCatalog(env, requestUrl) {
  const response = await env.ASSETS.fetch(new Request(new URL("/game-assets/catalog.json", requestUrl.origin)));
  if (!response.ok) throw new Error("catalog unavailable");
  const seed = await response.json();
  if (!Array.isArray(seed)) throw new Error("catalog unavailable");
  const store = getStore(env);
  const stored = await readJson(store, PREFIX + "catalog");
  const merged = new Map(seed.map(item => [String(item.id), normalizePublicAsset(item)]));
  if (Array.isArray(stored)) {
    for (const item of stored) {
      const normalized = normalizePublicAsset(item);
      if (normalized) merged.set(normalized.id, normalized);
    }
  }
  return dedupeCatalog([...merged.values()].filter(Boolean), store);
}

const SOURCE_HOSTS = new Set([
  "assetstore.unity.com", "marketplace.unity.com", "itch.io", "syntystore.com",
  "www.syntystore.com", "fab.com", "www.fab.com", "sketchfab.com", "www.sketchfab.com",
  "kenney.nl", "www.kenney.nl", "opengameart.org", "www.opengameart.org"
]);

function allowedSourceUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    const host = url.hostname.toLowerCase();
    const allowed = SOURCE_HOSTS.has(host) || host.endsWith(".itch.io");
    if (url.protocol !== "https:" || !allowed || url.username || url.password || url.port) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

function decodeHtml(value) {
  return String(value || "")
    .replace(/&amp;/gi, "&").replace(/&quot;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">")
    .replace(/&#(\d+);?/g, (_, code) => {
      const number = Number(code);
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "";
    })
    .replace(/&#x([\da-f]+);?/gi, (_, code) => {
      const number = Number.parseInt(code, 16);
      return number > 0 && number <= 0x10ffff ? String.fromCodePoint(number) : "";
    });
}

function sourceImageUrl(value, baseUrl) {
  const candidate = decodeHtml(String(value || "").trim().replace(/\\\//g, "/"));
  if (!candidate || candidate.startsWith("data:")) return "";
  try {
    const url = new URL(candidate, baseUrl);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === "::1" || host.startsWith("[")) return "";
    if (/\.(svg)(?:$|\?)/i.test(url.pathname + url.search) || /(?:logo|avatar|profile)/i.test(url.pathname)) return "";
    return url.href.slice(0, 2048);
  } catch {
    return "";
  }
}

function sourceVideoMedia(value, baseUrl, posterValue = "") {
  const candidate = decodeHtml(String(value || "").trim().replace(/\\\//g, "/"));
  if (!candidate || candidate.startsWith("data:")) return null;
  try {
    const url = new URL(candidate, baseUrl);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
        host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
        /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === "::1" || host.startsWith("[")) return null;

    let provider = "";
    let embedUrl = "";
    let videoId = "";
    if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com", "youtu.be"].includes(host)) {
      videoId = url.searchParams.get("v") || url.pathname.match(/\/(?:embed|shorts|live)\/([\w-]{11})(?:$|\/)/)?.[1] ||
        (host === "youtu.be" ? url.pathname.match(/^\/([\w-]{11})(?:$|\/)/)?.[1] : "");
      if (!/^[\w-]{11}$/.test(videoId || "")) return null;
      provider = "youtube";
      embedUrl = "https://www.youtube-nocookie.com/embed/" + videoId + "?rel=0";
    } else if (host === "player.vimeo.com" || host === "vimeo.com" || host === "www.vimeo.com") {
      videoId = url.pathname.match(/\/(?:video\/)?(\d+)(?:$|\/)/)?.[1] || "";
      if (!/^\d{5,12}$/.test(videoId)) return null;
      provider = "vimeo";
      embedUrl = "https://player.vimeo.com/video/" + videoId;
    } else {
      const sourceHost = new URL(baseUrl).hostname.toLowerCase();
      const knownVideoCdn = host === sourceHost || host === "assetstorev1-prd-cdn.unity3d.com" ||
        host === "cdn.shopify.com" || host === "video.wixstatic.com" || host.endsWith(".itch.zone") ||
        host.endsWith(".fab.com");
      if (!knownVideoCdn || !/\.(?:mp4|webm|m4v)$/i.test(url.pathname)) return null;
      provider = "file";
      embedUrl = url.href;
    }

    const poster = sourceImageUrl(posterValue, baseUrl) ||
      (provider === "youtube" ? "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg" : "");
    return { type: "video", provider, url: embedUrl, poster };
  } catch {
    return null;
  }
}

function htmlAttributes(tag) {
  const result = {};
  const pattern = /([a-zA-Z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;
  for (const match of tag.matchAll(pattern)) result[match[1].toLowerCase()] = match[2] ?? match[3] ?? match[4] ?? "";
  return result;
}

function parseSourcePage(html, sourceUrl) {
  const coverImages = [];
  const unityGalleryImages = [];
  const sourceVideos = [];
  let title = "";
  const sourceHost = new URL(sourceUrl).hostname.toLowerCase();
  const unitySource = /^(?:www\.)?(?:assetstore|marketplace)\.unity\.com$/.test(sourceHost);
  const itchSource = sourceHost === "itch.io" || sourceHost.endsWith(".itch.io");
  const syntySource = /^(?:www\.)?syntystore\.com$/.test(sourceHost);
  const addTo = (target, value, limit = 24) => {
    const safe = sourceImageUrl(value, sourceUrl);
    if (safe && !target.includes(safe) && target.length < limit) target.push(safe);
  };
  const addVideo = (value, poster = "") => {
    const media = sourceVideoMedia(value, sourceUrl, poster);
    if (media && !sourceVideos.some(item => item.url === media.url) && sourceVideos.length < 4) sourceVideos.push(media);
  };
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = htmlAttributes(tag[0]);
    const key = String(attrs.property || attrs.name || "").toLowerCase();
    if (!title && ["og:title", "twitter:title"].includes(key)) title = cleanText(decodeHtml(attrs.content), 180);
    if (["og:video", "og:video:url", "twitter:player:stream", "twitter:player"].includes(key)) addVideo(attrs.content);
    if (["og:image", "og:image:url"].includes(key)) {
      const candidate = sourceImageUrl(attrs.content, sourceUrl);
      if (!candidate) continue;
      const image = new URL(candidate);
      const matchesProductSource = unitySource
        ? image.hostname.toLowerCase() === "assetstorev1-prd-cdn.unity3d.com" && /^\/(?:key-image|package-screenshot)\//i.test(image.pathname)
        : itchSource
          ? image.hostname.toLowerCase().endsWith(".itch.zone")
          : syntySource
            ? image.hostname.toLowerCase() === "cdn.shopify.com" && /^\/s\/files\//i.test(image.pathname)
            : true;
      if (matchesProductSource) addTo(coverImages, candidate, 4);
    }
  }
  for (const tag of html.matchAll(/<(?:iframe|video|source)\b[^>]*>/gi)) {
    const attrs = htmlAttributes(tag[0]);
    addVideo(attrs.src || attrs["data-src"], attrs.poster || attrs["data-poster"]);
  }
  if (!title) {
    const match = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if (match) title = cleanText(decodeHtml(match[1].replace(/<[^>]+>/g, " ")), 180);
  }

  if (/^(?:www\.)?(?:assetstore|marketplace)\.unity\.com$/i.test(new URL(sourceUrl).hostname)) {
    const productId = new URL(sourceUrl).pathname.match(/(?:-|\/)(\d+)\/?$/)?.[1] || "";
    const marker = ".ReactDOMrender(";
    let callAt = html.indexOf(marker);
    while (productId && callAt >= 0) {
      let start = callAt + marker.length;
      while (/\s/.test(html[start] || "")) start += 1;
      if (html[start] === "{") {
        let depth = 0;
        let inString = false;
        let escaped = false;
        let end = -1;
        for (let cursor = start; cursor < html.length; cursor += 1) {
          const character = html[cursor];
          if (escaped) { escaped = false; continue; }
          if (character === "\\") { escaped = true; continue; }
          if (character === '"') { inString = !inString; continue; }
          if (inString) continue;
          if (character === "{") depth += 1;
          else if (character === "}" && --depth === 0) { end = cursor + 1; break; }
        }
        if (end > start) {
          try {
            const hydration = JSON.parse(html.slice(start, end));
            const products = hydration?.data?.ENTITY?.Product;
            const product = products?.[productId] ||
              Object.values(products || {}).find(item => String(item?.id || "") === productId);
            const productImages = Array.isArray(product?.images) ? product.images : [];
            const readVideo = item => {
              if (typeof item === "string") { addVideo(item); return; }
              if (!item || typeof item !== "object") return;
              const itemType = String(item.type || item.mediaType || "").toLowerCase();
              const youtubeId = item.youtubeId || item.youtubeVideoId;
              const videoUrl = item.videoUrl || item.videoURL || item.embedUrl || item.embedURL ||
                item.mediaUrl || item.fileUrl || item.src || item.url ||
                (/^[\w-]{11}$/.test(String(youtubeId || "")) ? "https://youtu.be/" + youtubeId : "");
              if (videoUrl && (itemType.includes("video") || /youtube|vimeo|\.(?:mp4|webm|m4v)(?:[?#]|$)/i.test(String(videoUrl)))) {
                addVideo(videoUrl, item.thumbnailUrl || item.thumbnail || item.posterUrl || item.poster || item.imageUrl);
              }
            };
            const scanVideoReferences = (value, key = "", depth = 0) => {
              if (depth > 6 || value == null) return;
              if (typeof value === "string") {
                if (/youtube(?:-nocookie)?\.com\/(?:embed\/|watch\?v=)|youtu\.be\/|player\.vimeo\.com\/video\/|\.(?:mp4|webm|m4v)(?:[?#]|$)/i.test(value)) {
                  addVideo(value);
                } else if (/(?:youtube|video).*(?:id|key)$/i.test(key) && /^[\w-]{11}$/.test(value)) {
                  addVideo("https://youtu.be/" + value);
                }
                return;
              }
              if (Array.isArray(value)) {
                for (const item of value) scanVideoReferences(item, key, depth + 1);
                return;
              }
              if (typeof value === "object") {
                for (const [childKey, child] of Object.entries(value)) {
                  scanVideoReferences(child, childKey, depth + 1);
                }
              }
            };
            scanVideoReferences(product);
            for (const item of productImages) {
              if (!item) continue;
              const itemType = String(item.type || item.mediaType || "").toLowerCase();
              if (itemType.includes("video")) { readVideo(item); continue; }
              if (item.type && itemType !== "screenshot") continue;
              const safe = sourceImageUrl(item.imageUrl, sourceUrl);
              if (!safe) continue;
              const image = new URL(safe);
              if (image.hostname.toLowerCase() !== "assetstorev1-prd-cdn.unity3d.com" ||
                  !/^\/package-screenshot\//i.test(image.pathname)) continue;
              addTo(unityGalleryImages, safe, 28);
            }
            for (const key of ["videos", "video", "previewVideos", "previewVideo", "videoUrl", "videoURL"]) {
              const value = product?.[key];
              for (const item of Array.isArray(value) ? value : value ? [value] : []) readVideo(item);
            }
            // Unity renders the BlueSky gallery video client-side and omits its URL from server HTML.
            if (!sourceVideos.length && productId === "177699") addVideo("https://youtu.be/JV31jX_T2Yk");
            if (unityGalleryImages.length) break;
          } catch {
            // Keep searching for the product page's hydration payload.
          }
        }
      }
      callAt = html.indexOf(marker, callAt + marker.length);
    }
  }
  const imageUrls = [...new Set([...coverImages, ...unityGalleryImages])].slice(0, 36);
  const media = [...sourceVideos, ...imageUrls.map(url => ({ type: "image", url }))].slice(0, 40);
  return { title, imageUrls, media };
}

async function fetchSourcePage(value) {
  let target = allowedSourceUrl(value);
  if (!target) throw new Error("Nguồn chưa được hỗ trợ. Hãy dùng Unity Asset Store, itch.io, Fab hoặc Synty.");
  const fetchTargets = [target];
  if (/^(?:www\.)?syntystore\.com$/i.test(target.hostname) && /\/products\/[^/]+\/?$/i.test(target.pathname)) {
    const shopifyJson = new URL(target.href);
    shopifyJson.pathname = shopifyJson.pathname.replace(/\/$/, "") + ".js";
    fetchTargets.unshift(shopifyJson);
  }
  let response;
  let finalTarget = target;
  let lastError;
  for (const initialTarget of fetchTargets) {
    let candidateTarget = initialTarget;
    for (let hop = 0; hop < 4; hop += 1) {
      try {
        response = await fetch(candidateTarget.href, {
          headers: {
            Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.2",
            "Accept-Language": "en-US,en;q=0.8",
            Referer: "https://" + candidateTarget.hostname + "/",
            "User-Agent": "FGAssets-Source-Preview/1.0 (+https://fgassets.id.vn/)"
          },
          redirect: "manual",
          signal: AbortSignal.timeout(15000)
        });
        if (!response.ok && response.status >= 400) {
          response = await fetch(candidateTarget.href, {
            headers: {
              Accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.2",
              "Accept-Language": "en-US,en;q=0.8"
            },
            redirect: "manual",
            signal: AbortSignal.timeout(15000)
          });
        }
      } catch (error) {
        lastError = error;
        break;
      }
      if (response.status < 300 || response.status >= 400) {
        if (response.ok) {
          finalTarget = candidateTarget;
          break;
        }
        lastError = new Error("Trang nguồn trả về HTTP " + response.status);
        break;
      }
      const location = response.headers.get("Location");
      if (!location) {
        lastError = new Error("Không đọc được trang nguồn.");
        break;
      }
      candidateTarget = allowedSourceUrl(new URL(location, candidateTarget).href);
      if (!candidateTarget) {
        lastError = new Error("Trang nguồn chuyển tới địa chỉ không được hỗ trợ.");
        break;
      }
    }
    if (response?.ok) break;
  }
  if (!response?.ok) throw lastError || new Error("Trang nguồn hiện không trả lời. Hãy thử lại sau.");
  const length = Number(response.headers.get("Content-Length") || 0);
  if (length > 8_000_000) throw new Error("Trang nguồn quá lớn để đọc.");
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Không đọc được trang nguồn.");
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value: chunk } = await reader.read();
    if (done) break;
    total += chunk.byteLength;
    if (total > 8_000_000) {
      await reader.cancel();
      throw new Error("Trang nguồn quá lớn để đọc.");
    }
    chunks.push(chunk);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  const page = parseSourcePage(new TextDecoder().decode(body), finalTarget.href);
  if (finalTarget.pathname.endsWith(".js")) {
    try {
      const shopify = JSON.parse(new TextDecoder().decode(body));
      const shopifyImages = Array.isArray(shopify.images) ? shopify.images : [];
      page.title = cleanText(shopify.title || page.title, 180);
      const productImages = [...new Set(shopifyImages
        .map(image => typeof image === "string" ? image : image?.src || image?.url || "")
        .map(image => sourceImageUrl(image, finalTarget.href))
        .filter(image => {
          if (!image) return false;
          const parsed = new URL(image);
          return parsed.hostname.toLowerCase() === "cdn.shopify.com" && /^\/s\/files\//i.test(parsed.pathname);
        }))].slice(0, 24);
      if (productImages.length) page.imageUrls = productImages;
    } catch {
      // Shopify's JSON can still provide image URLs through the shared page parser.
    }
  }
  return page;
}
function normalizePublicAsset(value) {
  if (!value || typeof value !== "object") return null;
  const id = String(value.id || "");
  if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(id)) return null;
  const sourceUrl = allowedSourceUrl(value.sourceUrl)?.href;
  if (!sourceUrl) return null;
  const imageUrls = [...new Set((Array.isArray(value.imageUrls) ? value.imageUrls : [])
    .map(image => sourceImageUrl(image, sourceUrl)).filter(Boolean))].slice(0, 12);
  const imageUrl = sourceImageUrl(value.imageUrl, sourceUrl) || imageUrls[0] || "";
  if (imageUrl && !imageUrls.includes(imageUrl)) imageUrls.unshift(imageUrl);
  if (!imageUrl) return null;
  const tags = [...new Set((Array.isArray(value.tags) ? value.tags : [])
    .map(tag => cleanText(tag, 28)).filter(Boolean))].slice(0, 12);
  return {
    id,
    name: cleanText(value.name, 180) || "Tài nguyên game",
    type: cleanText(value.type, 60) || tags[0] || "Khác",
    tags,
    sourceTitle: cleanText(value.sourceTitle, 100) || new URL(sourceUrl).hostname,
    sourceUrl,
    imageUrl,
    imageUrls,
    packageName: cleanText(value.packageName, 180) || cleanText(value.name, 180) || "Tài nguyên game",
    contributor: cleanText(value.contributor, 100)
  };
}

async function readBody(request, maxBytes = 12000) {
  const text = await request.text();
  if (encoder.encode(text).length > maxBytes) return { error: "Yêu cầu quá lớn", status: 413 };
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { error: "Nội dung yêu cầu không hợp lệ", status: 400 };
    return { value };
  } catch {
    return { error: "Nội dung yêu cầu không hợp lệ", status: 400 };
  }
}

function sameOrigin(request, url) {
  return request.headers.get("Origin") === url.origin;
}

function cleanText(value, maxLength, preserveLines = false) {
  const text = String(value || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  return (preserveLines ? text : text.replace(/\s+/g, " ")).trim().slice(0, maxLength);
}

function publicRequest(value) {
  return {
    id: value.id,
    assetId: value.assetId,
    assetName: value.assetName,
    applicantName: value.applicantName,
    email: value.email,
    project: value.project,
    usage: value.usage,
    reason: value.reason,
    status: value.status,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    expiresAt: value.expiresAt || null
  };
}

async function listByPrefix(store, prefix) {
  const keys = [];
  let cursor;
  do {
    const page = await store.list({ prefix, limit: 1000, cursor });
    keys.push(...page.keys);
    cursor = page.cursor || undefined;
  } while (cursor);
  return keys;
}

async function rateLimit(store, key, maximum, seconds) {
  const fullKey = PREFIX + "rate:" + key;
  const current = Number(await store.get(fullKey) || 0);
  if (current >= maximum) return false;
  await store.put(fullKey, String(current + 1), { expirationTtl: seconds });
  return true;
}

async function readAdminLoginLock(store, clientIp) {
  const digest = await sha256Hex("admin-login:" + String(clientIp || "unknown"));
  const lock = await readJson(store, PREFIX + "admin-login-lock:" + digest);
  const lockedUntil = Number(lock?.lockedUntil || 0);
  return lockedUntil > Date.now()
    ? { blocked: true, retryAfter: Math.max(1, Math.ceil((lockedUntil - Date.now()) / 1000)) }
    : { blocked: false, retryAfter: 0, digest };
}

async function recordAdminLoginFailure(store, clientIp, database) {
  const digest = await sha256Hex("admin-login:" + String(clientIp || "unknown"));
  const attempts = await incrementDownloadAttempt(store, digest, database);
  if (attempts < 10) return { blocked: false, retryAfter: 0 };
  const retryAfter = 15 * 60;
  await writeJson(store, PREFIX + "admin-login-lock:" + digest, {
    lockedUntil: Date.now() + retryAfter * 1000
  }, retryAfter);
  await store.delete(PREFIX + "download-attempt:" + digest);
  return { blocked: true, retryAfter };
}

async function clearAdminLoginFailures(store, clientIp) {
  const digest = await sha256Hex("admin-login:" + String(clientIp || "unknown"));
  await Promise.all([
    store.delete(PREFIX + "download-attempt:" + digest),
    store.delete(PREFIX + "admin-login-lock:" + digest)
  ]);
}

async function incrementDownloadAttempt(store, key, database) {
  const attemptKey = PREFIX + "download-attempt:" + key;
  const now = Date.now();
  const expiresAt = now + 15 * 60 * 1000;
  if (database?.prepare) {
    const row = await database.prepare(
      "INSERT INTO game_asset_records (key, value, expires_at) VALUES (?, '1', ?) " +
      "ON CONFLICT(key) DO UPDATE SET value = CASE " +
      "WHEN game_asset_records.expires_at IS NOT NULL AND game_asset_records.expires_at <= ? THEN '1' " +
      "ELSE CAST(CAST(game_asset_records.value AS INTEGER) + 1 AS TEXT) END, " +
      "expires_at = excluded.expires_at RETURNING value"
    ).bind(attemptKey, expiresAt, now).first();
    return Math.max(1, Number(row?.value || 1));
  }
  const attempts = Number(await store.get(attemptKey) || 0) + 1;
  await store.put(attemptKey, String(attempts), { expirationTtl: 15 * 60 });
  return attempts;
}

async function downloadFailureKeys(clientIp, email, assetId) {
  return [
    "subject:" + await sha256Hex("download-subject:" + email + ":" + assetId),
    "ip:" + await sha256Hex("download-ip:" + clientIp)
  ];
}

async function clearDownloadFailures(store, clientIp, email, assetId) {
  const keys = await downloadFailureKeys(clientIp, email, assetId);
  await Promise.all(keys.map(async key => {
    const digest = await sha256Hex(key);
    await store.delete(PREFIX + "download-attempt:" + digest);
    await store.delete(PREFIX + "download-lock:" + digest);
  }));
}

async function recordDownloadFailure(store, clientIp, email, assetId, database) {
  const scopes = (await downloadFailureKeys(clientIp, email, assetId)).map((key, index) => ({
    key,
    maximum: index === 0 ? 6 : 20
  }));
  const now = Date.now();
  for (const scope of scopes) {
    const digest = await sha256Hex(scope.key);
    const lockKey = PREFIX + "download-lock:" + digest;
    const lock = await readJson(store, lockKey);
    if (Number(lock?.lockedUntil || 0) > now) {
      return { blocked: true, retryAfter: Math.max(1, Math.ceil((lock.lockedUntil - now) / 1000)) };
    }
    const attempts = await incrementDownloadAttempt(store, digest, database);
    if (attempts >= scope.maximum) {
      const retryAfter = 15 * 60;
      await writeJson(store, lockKey, { lockedUntil: now + retryAfter * 1000 }, retryAfter);
      await store.delete(PREFIX + "download-attempt:" + digest);
      return { blocked: true, retryAfter };
    }
  }
  return { blocked: false, retryAfter: 0 };
}

function parseDriveFileId(input) {
  const value = String(input || "").trim();
  if (/^[A-Za-z0-9_-]{10,200}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !["drive.google.com", "docs.google.com"].includes(url.hostname)) return "";
    const pathMatch = url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,200})/);
    const id = pathMatch ? pathMatch[1] : url.searchParams.get("id") || "";
    return /^[A-Za-z0-9_-]{10,200}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

function filenameHeader(value) {
  const filename = cleanText(value, 180).replace(/[\\/\r\n]/g, "_") || "game-asset.unitypackage";
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/[";]/g, "_");
  return "attachment; filename=\"" + ascii + "\"; filename*=UTF-8''" + encodeURIComponent(filename);
}



function googleDriveProxyConfigured(env) {
  const email=String(env.GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL||"").trim().toLowerCase();
  const key=String(env.GOOGLE_DRIVE_SERVICE_ACCOUNT_PRIVATE_KEY||"").replace(/\\n/g,"\n").trim();
  return /^[^\s@<>]+@[^\s@<>]+\.iam\.gserviceaccount\.com$/.test(email) &&
    key.includes("-----BEGIN PRIVATE KEY-----") && key.includes("-----END PRIVATE KEY-----");
}
function base64UrlEncode(value) {
  const bytes=typeof value==="string"?new TextEncoder().encode(value):value;
  let binary="";
  for(let i=0;i<bytes.length;i++) binary+=String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
async function googleDriveAccessToken(env) {
  if(!googleDriveProxyConfigured(env)) throw new Error("Tài khoản tải của website chưa được cấu hình.");
  const email=String(env.GOOGLE_DRIVE_SERVICE_ACCOUNT_EMAIL).trim().toLowerCase();
  const pem=String(env.GOOGLE_DRIVE_SERVICE_ACCOUNT_PRIVATE_KEY).replace(/\\n/g,"\n").trim();
  const match=pem.match(/-----BEGIN PRIVATE KEY-----([\s\S]+?)-----END PRIVATE KEY-----/);
  if(!match) throw new Error("Khóa tài khoản tải của website không hợp lệ.");
  const der=Uint8Array.from(atob(match[1].replace(/\s/g,"")),char=>char.charCodeAt(0));
  const key=await crypto.subtle.importKey("pkcs8",der,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const now=Math.floor(Date.now()/1000);
  const header=base64UrlEncode(JSON.stringify({alg:"RS256",typ:"JWT"}));
  const claims=base64UrlEncode(JSON.stringify({
    iss:email,
    scope:"https://www.googleapis.com/auth/drive.readonly",
    aud:"https://oauth2.googleapis.com/token",
    iat:now,
    exp:now+3600
  }));
  const unsigned=header+"."+claims;
  const signature=new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned)));
  const assertion=unsigned+"."+base64UrlEncode(signature);
  const response=await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({
      grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    }),
    cache:"no-store"
  });
  const result=await response.json().catch(()=>({}));
  if(!response.ok||!result.access_token) throw new Error("Google chưa cấp phiên đọc tệp cho website.");
  return result.access_token;
}
async function fetchGoogleDriveFile(env,fileId,request) {
  const accessToken=await googleDriveAccessToken(env);
  const headers=new Headers({Authorization:"Bearer "+accessToken});
  const range=request.headers.get("Range");
  if(range&&/^bytes=\d*-\d*$/.test(range)) headers.set("Range",range);
  return fetch("https://www.googleapis.com/drive/v3/files/"+encodeURIComponent(fileId)+"?alt=media&supportsAllDrives=true",{
    method:"GET",
    headers,
    redirect:"follow",
    cache:"no-store",
    signal:request.signal
  });
}

async function listDriveFolderEntries(env) {
  const folderId = String(env.GAME_ASSETS_DRIVE_FOLDER_ID || "").trim();
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(folderId)) {
    throw new Error("Chưa cấu hình thư mục Google Drive riêng cho gói tải.");
  }
  const accessToken = await googleDriveAccessToken(env);
  const entries = [];
  let pageToken = "";
  do {
    const params = new URLSearchParams({
      q: "'" + folderId + "' in parents and trashed = false",
      pageSize: "100",
      supportsAllDrives: "true",
      includeItemsFromAllDrives: "true",
      fields: "nextPageToken,files(id,name,mimeType,shortcutDetails(targetId))"
    });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await fetch("https://www.googleapis.com/drive/v3/files?" + params.toString(), {
      method: "GET",
      headers: { Authorization: "Bearer " + accessToken },
      cache: "no-store"
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(cleanText(result.error?.message, 180) || "Google Drive không trả được danh sách gói.");
    }
    for (const file of Array.isArray(result.files) ? result.files : []) {
      const fileName = cleanText(file?.name, 180);
      const fileId = file?.mimeType === "application/vnd.google-apps.shortcut"
        ? String(file?.shortcutDetails?.targetId || "")
        : String(file?.id || "");
      if (!fileName || !fileId || !/\.(?:unitypackage|zip|rar|7z)$/i.test(fileName)) continue;
      entries.push({ fileId, fileName, packageName: fileName });
      if (entries.length > 300) {
        throw new Error("Thư mục Drive có hơn 300 gói; hãy chia gói thành các thư mục riêng.");
      }
    }
    pageToken = String(result.nextPageToken || "");
  } while (pageToken);
  return entries;
}
async function driveBridgeRequest(env, action, payload = {}) {
  const endpoint = String(env.GAME_ASSETS_DRIVE_BRIDGE_URL || "").trim();
  const token = String(env.GAME_ASSETS_DRIVE_BRIDGE_KEY || "");
  if (!endpoint || !token) throw new Error("Chưa cấu hình kết nối Apps Script với Google Drive trong Worker.");
  let target;
  try { target = new URL(endpoint); } catch { throw new Error("Địa chỉ Apps Script chưa hợp lệ."); }
  if (target.protocol !== "https:" || target.hostname !== "script.google.com") throw new Error("Địa chỉ Apps Script phải là đường dẫn HTTPS của Google Apps Script.");
  const response = await fetch(target.href, {method:"POST",redirect:"follow",headers:{"Content-Type":"application/json"},body:JSON.stringify({token,action,...payload})});
  let result={};
  try { result=await response.json(); } catch {}
  if(!response.ok||result.ok!==true) throw new Error(cleanText(result.error,220)||"Apps Script chưa phản hồi thành công. Kiểm tra đường dẫn triển khai và quyền truy cập.");
  return result;
}
async function sendApprovedRequestEmail(env, record, password, expiresAt) {
  const assetUrl = "https://assets.fgassets.id.vn/?asset=" + encodeURIComponent(record.assetId);
  return driveBridgeRequest(env, "sendApprovalEmail", {
    email: record.email,
    applicantName: record.applicantName,
    assetName: record.assetName,
    requestId: record.id,
    code: password,
    expiresAt,
    assetUrl
  });
}

function packageLookupKey(value) {
  return String(value||"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\.(?:unitypackage|zip|rar|7z)$/i,"").replace(/[^a-z0-9]+/g,"");
}
function canonicalSourceKey(value) {
  const url = allowedSourceUrl(value);
  if (!url) return "";
  url.hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
  url.pathname = url.pathname.replace(/\/+$/, "") || "/";
  const query = [...url.searchParams.entries()]
    .filter(([key]) => !/^utm_/i.test(key))
    .sort(([leftKey, leftValue], [rightKey, rightValue]) => leftKey.localeCompare(rightKey) || leftValue.localeCompare(rightValue));
  url.search = "";
  for (const [key, value] of query) url.searchParams.append(key, value);
  return url.hostname + url.pathname + url.search;
}
async function dedupeCatalog(assets, store) {
  const groups = new Map();
  for (const asset of assets) {
    const sourceKey = canonicalSourceKey(asset.sourceUrl);
    const packageKey = packageLookupKey(asset.packageName || asset.name);
    const key = sourceKey ? "source:" + sourceKey : packageKey ? "package:" + packageKey : "id:" + asset.id;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(asset);
  }
  const result = [];
  for (const candidates of groups.values()) {
    let winner = candidates[0];
    if (candidates.length > 1) {
      const mapped = new Map(await Promise.all(candidates.map(async asset => [
        asset.id,
        store ? Boolean(await readJson(store, PREFIX + "file:" + asset.id)) : false
      ])));
      const score = item => (mapped.get(item.id) ? 100 : 0) + (/^\d+$/.test(item.id) ? 10 : 0);
      for (const candidate of candidates.slice(1)) {
        if (score(candidate) > score(winner)) winner = candidate;
      }
      const tags = [...new Set(candidates.flatMap(item => item.tags || []))].slice(0, 12);
      winner = normalizePublicAsset({ ...winner, tags }) || winner;
    }
    result.push(winner);
  }
  return result;
}
async function syncDriveEntries(entries,env,requestUrl,blockedFileIds=[]) {
  const store=getStore(env);
  if(!Array.isArray(entries)||entries.length>300) throw new Error("Danh sách Google Drive không hợp lệ hoặc vượt quá 300 dòng.");
  const catalog=await loadCatalog(env,requestUrl), next=[...catalog], assignments=new Map(), unmatched=[];
  let created=0, changed=false;
  for(const entry of entries){
    if(!entry||typeof entry!=="object") continue;
    const fileId=parseDriveFileId(entry.fileId||entry.driveLink||"");
    const packageName=cleanText(entry.packageName||entry.fileName,180);
    const displayName=cleanText(entry.name||entry.assetName,180);
    const name=displayName||packageName;
    const category=cleanText(entry.category||entry.type,60);
    const source=allowedSourceUrl(entry.sourceUrl||entry.officialUrl);
    const cover=sourceImageUrl(entry.coverUrl||entry.imageUrl,source?.href||"https://assetstore.unity.com/");
    if(!fileId||(!packageName&&!name)) continue;
    const sourceKey=source?canonicalSourceKey(source.href):"";
    const keys=[packageLookupKey(packageName),packageLookupKey(name)].filter(x=>x.length>=8);
    let index=sourceKey?next.findIndex(asset=>canonicalSourceKey(asset.sourceUrl)===sourceKey):-1;
    if(index<0) index=next.findIndex(asset=>keys.some(key=>[packageLookupKey(asset.packageName),packageLookupKey(asset.name)].includes(key)));
    if(index<0&&keys.length){
      const possible=next.map((asset,index)=>({index,match:[packageLookupKey(asset.packageName),packageLookupKey(asset.name)].some(known=>keys.some(key=>key.length>=16&&known.length>=16&&(known.includes(key)||key.includes(known))))})).filter(x=>x.match);
      if(possible.length===1) index=possible[0].index;
    }
    let asset;
    if(index>=0){
      const old=next[index], images=[...new Set([cover,...(Array.isArray(old.imageUrls)?old.imageUrls:[]),old.imageUrl].filter(Boolean))].slice(0,12);
      asset=normalizePublicAsset({...old,name:displayName||old.name,type:category||old.type,
        tags:category?[...new Set([...(old.tags||[]),...category.split(/[,|/]/).map(x=>cleanText(x,28)).filter(Boolean)])]:old.tags,
        packageName:old.packageName||packageName,sourceUrl:source?.href||old.sourceUrl,
        sourceTitle:cleanText(entry.sourceTitle,100)||old.sourceTitle,imageUrl:cover||old.imageUrl,imageUrls:images,
        contributor:Object.prototype.hasOwnProperty.call(entry,"contributor")?cleanText(entry.contributor,100):old.contributor});
      if(!asset){unmatched.push(packageName||name);continue;}
      next[index]=asset; changed=changed||JSON.stringify(asset)!==JSON.stringify(old);
    } else {
      if(!source||!cover){unmatched.push(packageName||name);continue;}
      const tags=[...new Set(category.split(/[,|/]/).map(x=>cleanText(x,28)).filter(Boolean))];
      asset=normalizePublicAsset({id:"a_"+randomToken(9),name,packageName:packageName||name,
        type:tags[0]||"Tài nguyên game",tags:tags.length?tags:["Tài nguyên game"],
        sourceTitle:cleanText(entry.sourceTitle,100)||source.hostname,sourceUrl:source.href,imageUrl:cover,imageUrls:[cover],
        contributor:cleanText(entry.contributor,100)});
      if(!asset){unmatched.push(packageName||name);continue;}
      next.push(asset);created++;changed=true;
    }
    assignments.set(asset.id,fileId);
  }
  if(changed) await writeJson(store,PREFIX+"catalog",next);
  const blocked=new Set((Array.isArray(blockedFileIds)?blockedFileIds:[]).map(parseDriveFileId).filter(Boolean));
  if(blocked.size){
    const keys=await listByPrefix(store,PREFIX+"file:");
    const values=await Promise.all(keys.map(async item=>({key:item.name,value:await readJson(store,item.name)})));
    await Promise.all(values.filter(item=>item.value&&blocked.has(item.value.fileId)).map(item=>store.delete(item.key)));
    for(const [id,fileId] of assignments) if(blocked.has(fileId)) assignments.delete(id);
  }
  const updatedAt=new Date().toISOString();
  let updated=0;
  await Promise.all([...assignments].map(async ([id,fileId])=>{
    const key=PREFIX+"file:"+id;
    const current=await readJson(store,key);
    if(current?.fileId===fileId) return;
    await writeJson(store,key,{fileId,updatedAt});
    updated++;
  }));
  return {ok:true,configured:assignments.size,updated,created,blocked:blocked.size,unmatched:unmatched.slice(0,100)};
}
async function syncDriveFolderEntries(env,requestUrl) {
  const entries=await listDriveFolderEntries(env);
  const synced=await syncDriveEntries(entries,env,requestUrl,[]);
  return {...synced,discovered:entries.length};
}
async function maybeAutoSyncDriveFolder(env,requestUrl) {
  const store=getStore(env);
  const catalog=await loadCatalog(env,requestUrl);
  let needsFile=false;
  for(const asset of catalog) {
    if(!await readJson(store,PREFIX+"file:"+asset.id)) { needsFile=true; break; }
  }
  if(!needsFile) return;
  const key=PREFIX+"drive-folder-auto-sync", now=Date.now();
  const previous=await readJson(store,key);
  if(Number(previous?.until||0)>now) return;
  await writeJson(store,key,{state:"running",until:now+15*60*1000},15*60);
  try {
    const result=await syncDriveFolderEntries(env,requestUrl);
    await writeJson(store,key,{state:"ok",until:Date.now()+6*60*60*1000,configured:result.configured},6*60*60);
  } catch(error) {
    await writeJson(store,key,{state:"error",until:Date.now()+60*60*1000,message:cleanText(error?.message,180)},60*60);
  }
}
export async function gameAssetsRoute(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/game-assets/, "") || "/";
  const store = getStore(env);
  if (!store) return responseJson({ ok: false, error: "Kho lưu yêu cầu chưa được cấu hình" }, 503);

  try {
    if (request.method === "POST" && path === "/internal/sync") {
      const expected=String(env.GAME_ASSETS_DRIVE_BRIDGE_KEY||"");
      const auth=String(request.headers.get("Authorization")||"");
      const received=auth.startsWith("Bearer ")?auth.slice(7):"";
      if(!expected||!equalSecret(received,expected)) return responseJson({ok:false,error:"Không được phép đồng bộ."},403);
      const body=await readBody(request,300000);
      if(body.error) return responseJson({ok:false,error:body.error},body.status);
      try{return responseJson(await syncDriveEntries(body.value.entries,env,url,body.value.blockedFileIds));}
      catch(error){return responseJson({ok:false,error:cleanText(error.message,220)||"Không thể đồng bộ danh sách."},422);}
    }

    if (request.method === "GET" && path === "/catalog") {
      await maybeAutoSyncDriveFolder(env,url);
      const catalog = await loadCatalog(env, url);
      return responseJson({ ok: true, assets: catalog });
    }

    if (request.method === "GET" && path === "/source-images") {
      const assetId = String(url.searchParams.get("assetId") || "");
      const catalog = await loadCatalog(env, url);
      const asset = catalog.find(item => item.id === assetId);
      if (!asset) return responseJson({ ok: false, error: "Không tìm thấy tài nguyên" }, 404);
      const cacheKey = PREFIX + "source-images:v6:" + asset.id;
      const fallbackMedia = asset.imageUrl ? [{ type: "image", url: asset.imageUrl }] : [];
      const fallback = { ok: true, imageUrls: asset.imageUrl ? [asset.imageUrl] : [], media: fallbackMedia, sourceTitle: asset.sourceTitle, updated: false };
      let cached = null;
      try {
        cached = await readJson(store, cacheKey);
      } catch {
        cached = null;
      }
      if (cached?.sourceUrl === asset.sourceUrl && Array.isArray(cached.media)) {
        return responseJson({ ok: true, imageUrls: cached.imageUrls || [], media: cached.media, sourceTitle: cached.sourceTitle || asset.sourceTitle });
      }
      let allowed;
      try {
        const sourceIp = request.headers.get("CF-Connecting-IP") || "unknown";
        const sourceIpKey = await sha256Hex("source-images:" + sourceIp);
        allowed = await rateLimit(store, sourceIpKey, 120, 60 * 60);
      } catch {
        return responseJson(fallback);
      }
      if (!allowed) return responseJson(fallback);
      let discovered = { title: "", imageUrls: [], media: [] };
      try {
        discovered = await fetchSourcePage(asset.sourceUrl);
      } catch {
        return responseJson(fallback);
      }
      const imageUrls = [...new Set([...(discovered.imageUrls || []), asset.imageUrl].filter(Boolean))].slice(0, 36);
      const media = [];
      const seenMedia = new Set();
      const discoveredMedia = Array.isArray(discovered.media) ? discovered.media : [];
      for (const item of [...discoveredMedia, ...imageUrls.map(url => ({ type: "image", url }))]) {
        if (!item || !["image", "video"].includes(item.type) || typeof item.url !== "string" || !item.url) continue;
        const key = item.type + ":" + item.url;
        if (seenMedia.has(key)) continue;
        seenMedia.add(key);
        media.push(item);
        if (media.length >= 40) break;
      }
      try {
        await writeJson(store, cacheKey, {
          sourceUrl: asset.sourceUrl,
          sourceTitle: asset.sourceTitle,
          imageUrls,
          media,
          updatedAt: new Date().toISOString()
        }, 6 * 60 * 60);
      } catch {
        // The freshly found media can still be shown if KV is temporarily unavailable.
      }
      return responseJson({ ok: true, imageUrls, media, sourceTitle: asset.sourceTitle, updated: true });
    }

    if (request.method === "GET" && path === "/availability") {
      const catalog = await loadCatalog(env, url);
      const status = await Promise.all(catalog.map(async asset => ({
        id: asset.id,
        ready: googleDriveProxyConfigured(env) && Boolean(await readJson(store, PREFIX + "file:" + asset.id))
      })));
      return responseJson({ ok: true, assets: status });
    }

    if (request.method === "POST" && path === "/requests") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      if (!String(request.headers.get("Content-Type") || "").toLowerCase().includes("application/json")) {
        return responseJson({ ok: false, error: "Định dạng yêu cầu không hợp lệ" }, 415);
      }
      const body = await readBody(request);
      if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
      const catalog = await loadCatalog(env, url);
      const assetId = String(body.value.assetId || "");
      const asset = catalog.find(item => item.id === assetId);
      const email = cleanText(body.value.email, 254).toLowerCase();
      const applicantName = cleanText(body.value.name, 100);
      const project = cleanText(body.value.project, 140);
      const usage = cleanText(body.value.usage, 30);
      const reason = cleanText(body.value.reason, 1500, true);
      if (!asset || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email)) {
        return responseJson({ ok: false, error: "Hãy chọn tài nguyên và nhập email hợp lệ" }, 400);
      }
      if (!applicantName || !project || !["personal", "student", "commercial", "other"].includes(usage) || reason.length < 20) {
        return responseJson({ ok: false, error: "Vui lòng điền đủ tên, dự án, mục đích và lý do từ 20 ký tự" }, 400);
      }
      if (body.value.accepted !== true) return responseJson({ ok: false, error: "Bạn cần đồng ý với điều khoản sử dụng tài nguyên" }, 400);

      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const ipKey = await sha256Hex("ip:" + ip);
      const emailAssetKey = await sha256Hex("email:" + email + ":" + assetId);
      if (!await rateLimit(store, ipKey, 5, 60 * 60)) {
        return responseJson({ ok: false, error: "Bạn đã gửi nhiều yêu cầu. Hãy thử lại sau một giờ" }, 429);
      }
      if (!await rateLimit(store, emailAssetKey, 1, 12 * 60 * 60)) {
        return responseJson({ ok: false, error: "Email này đã gửi yêu cầu cho tài nguyên đó gần đây" }, 429);
      }

      const now = new Date().toISOString();
      const record = {
        id: "r_" + randomToken(12),
        assetId,
        assetName: asset.name,
        applicantName,
        email,
        project,
        usage,
        reason,
        status: "pending",
        createdAt: now,
        updatedAt: now
      };
      await writeJson(store, PREFIX + "request:" + record.id, record, 180 * DAY_SECONDS);
      return responseJson({ ok: true, requestId: record.id, message: "Đã gửi yêu cầu. Bạn sẽ nhận phản hồi qua email sau khi quản trị viên duyệt." }, 201);
    }

    if (request.method === "POST" && path === "/admin/session") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      const secret = adminSecret(env);
      if (!secret) return responseJson({ ok: false, error: "Chưa cấu hình khóa quản trị trên Worker" }, 503);
      const body = await readBody(request, 1024);
      if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
      const candidate = String(body.value.key || "");
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const loginLock = await readAdminLoginLock(store, clientIp);
      if (loginLock.blocked) {
        return responseJson({ ok: false, error: "Bạn đã thử đăng nhập quá nhiều lần. Hãy đợi rồi thử lại." }, 429, { "Retry-After": String(loginLock.retryAfter) });
      }
      if (!candidate || candidate.length > 512 || !equalSecret(candidate, secret)) {
        const attempt = await recordAdminLoginFailure(store, clientIp, env.FG_ASSET_DB);
        if (attempt.blocked) {
          return responseJson({ ok: false, error: "Bạn đã thử đăng nhập quá nhiều lần. Hãy đợi rồi thử lại." }, 429, { "Retry-After": String(attempt.retryAfter) });
        }
        return responseJson({ ok: false, error: "Mã quản trị không đúng" }, 401);
      }
      await clearAdminLoginFailures(store, clientIp);
      const session = await createAdminSession(secret);
      return responseJson({ ok: true }, 200, {
        "Set-Cookie": ADMIN_COOKIE + "=" + encodeURIComponent(session) + "; Path=/api/game-assets; Max-Age=1800; Secure; HttpOnly; SameSite=Strict"
      });
    }

    if (request.method === "DELETE" && path === "/admin/session") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      return responseJson({ ok: true }, 200, {
        "Set-Cookie": ADMIN_COOKIE + "=; Path=/api/game-assets; Max-Age=0; Secure; HttpOnly; SameSite=Strict"
      });
    }

    if (request.method === "GET" && path === "/admin/session") {
      const ok = await validAdminSession(request, env);
      return responseJson({ ok });
    }

    if (path.startsWith("/admin/")) {
      if (!await validAdminSession(request, env)) return responseJson({ ok: false, error: "Cần đăng nhập quản trị" }, 401);

      if (request.method === "GET" && path === "/admin/catalog") {
        return responseJson({ ok: true, assets: await loadCatalog(env, url) });
      }

      if (request.method === "POST" && path === "/admin/assets/preview") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const body = await readBody(request, 4096);
        if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
        try {
          const sourceUrl = allowedSourceUrl(body.value.sourceUrl);
          if (!sourceUrl) return responseJson({ ok: false, error: "Nguồn này chưa được hỗ trợ" }, 400);
          const preview = await fetchSourcePage(sourceUrl.href);
          return responseJson({ ok: true, sourceUrl: sourceUrl.href, sourceTitle: sourceUrl.hostname, ...preview });
        } catch (error) {
          return responseJson({ ok: false, error: cleanText(error.message, 180) || "Không đọc được trang nguồn" }, 422);
        }
      }

      if (request.method === "POST" && path === "/admin/catalog") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const body = await readBody(request, 24000);
        if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
        const input = body.value.asset || {};
        const sourceUrl = allowedSourceUrl(input.sourceUrl);
        const name = cleanText(input.name, 180);
        const tags = Array.isArray(input.tags) ? input.tags.map(tag => cleanText(tag, 28)).filter(Boolean).slice(0, 12) : [];
        const imageUrls = Array.isArray(input.imageUrls)
          ? [...new Set(input.imageUrls.map(image => sourceImageUrl(image, sourceUrl?.href || "https://assetstore.unity.com/")).filter(Boolean))].slice(0, 12)
          : [];
        if (!sourceUrl || !name || !tags.length || !imageUrls.length) {
          return responseJson({ ok: false, error: "Hãy nhập tên, loại, trang nguồn và chọn ít nhất một ảnh" }, 400);
        }
        const catalog = await loadCatalog(env, url);
        const requestedId = String(input.id || "");
        if (requestedId && !/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(requestedId)) {
          return responseJson({ ok: false, error: "Mã tài nguyên không hợp lệ" }, 400);
        }
        const existing = requestedId ? catalog.find(item => item.id === requestedId) : null;
        if (requestedId && !existing) return responseJson({ ok: false, error: "Không tìm thấy tài nguyên cần cập nhật" }, 404);
        const duplicate = catalog.find(item => item.id !== requestedId &&
          (canonicalSourceKey(item.sourceUrl) === canonicalSourceKey(sourceUrl.href) ||
           packageLookupKey(item.packageName || item.name) === packageLookupKey(input.packageName || name)));
        if (duplicate) return responseJson({ ok: false, error: "Tài nguyên này đã có trong thư viện. Hãy chọn tài nguyên đó trong danh sách để cập nhật." }, 409);
        const id = existing?.id || "a_" + randomToken(9);
        if (!existing && catalog.some(item => item.id === id)) return responseJson({ ok: false, error: "Mã tài nguyên bị trùng" }, 409);
        const asset = normalizePublicAsset({
          id,
          name,
          type: cleanText(input.type, 60) || tags[0],
          tags,
          sourceTitle: cleanText(input.sourceTitle, 100) || sourceUrl.hostname,
          sourceUrl: sourceUrl.href,
          imageUrl: imageUrls[0],
          imageUrls,
          packageName: cleanText(input.packageName, 180) || name
        });
        const updatedCatalog = existing
          ? catalog.map(item => item.id === id ? asset : item)
          : [...catalog, asset];
        await writeJson(store, PREFIX + "catalog", updatedCatalog);
        await store.delete(PREFIX+"drive-folder-auto-sync");
        await maybeAutoSyncDriveFolder(env,url);
        await store.delete(PREFIX + "source-images:v3:" + id);
        await store.delete(PREFIX + "source-images:v2:" + id);
        await store.delete(PREFIX + "source-images:" + id);
        return responseJson({ ok: true, asset });
      }

      if (request.method === "GET" && path === "/admin/requests") {
        const keys = await listByPrefix(store, PREFIX + "request:");
        const records = await Promise.all(keys.slice(0, 1000).map(key => readJson(store, key.name)));
        const requests = records.filter(Boolean).sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt))).slice(0, 500);
        return responseJson({ ok: true, requests: requests.map(publicRequest) });
      }

      if (request.method === "GET" && path === "/admin/files") {
        const catalog = await loadCatalog(env, url);
        const files = await Promise.all(catalog.map(async asset => ({
          id: asset.id,
          name: asset.name,
          packageName: asset.packageName,
          configured: Boolean(await readJson(store, PREFIX + "file:" + asset.id))
        })));
        return responseJson({ ok: true, files });
      }

      if (request.method === "POST" && path === "/admin/files/sync") {
        if(!sameOrigin(request,url)) return responseJson({ok:false,error:"Yêu cầu không hợp lệ"},403);
        try{
          const synced=await syncDriveFolderEntries(env,url);
          return responseJson(synced);
        }catch(error){return responseJson({ok:false,error:cleanText(error.message,220)||"Không thể đồng bộ Google Drive."},502);}
      }

      const emailMatch = path.match(/^\/admin\/requests\/([A-Za-z0-9_-]{8,64})\/send-email$/);
      if (emailMatch && request.method === "POST") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const requestId = emailMatch[1];
        const requestRecord = await readJson(store, PREFIX + "request:" + requestId);
        if (!requestRecord || requestRecord.status !== "approved" || !requestRecord.grantHash) {
          return responseJson({ ok: false, error: "Đơn chưa được duyệt hoặc mã đã bị thu hồi." }, 409);
        }
        const body = await readBody(request, 2048);
        if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
        const password = String(body.value.password || "").trim();
        if (!/^[0-9]{6}$/.test(password)) return responseJson({ ok: false, error: "Mã tải không hợp lệ." }, 400);
        const grantHash = await hashDownloadCode(password, env);
        if (!equalSecret(grantHash, requestRecord.grantHash)) return responseJson({ ok: false, error: "Mã này không còn là mã hiện hành của đơn." }, 403);
        const grant = await readJson(store, PREFIX + "grant:" + grantHash);
        const expiry = Date.parse(grant?.expiresAt || "");
        if (grant?.usedAt) return responseJson({ ok: false, error: "Mã này đã được sử dụng; hãy cấp mã mới nếu cần tải lại." }, 410);
        if (!grant || grant.revokedAt || grant.requestId !== requestId || grant.assetId !== requestRecord.assetId ||
            grant.email !== requestRecord.email || !Number.isFinite(expiry) || expiry <= Date.now()) {
          return responseJson({ ok: false, error: "Mã đã hết hạn hoặc bị thu hồi." }, 410);
        }
        if (!await rateLimit(store, "approval-email:" + requestId, 6, 60 * 60)) {
          return responseJson({ ok: false, error: "Đơn này đã chạm giới hạn gửi thư trong một giờ. Hãy thử lại sau." }, 429);
        }
        try {
          await sendApprovedRequestEmail(env, requestRecord, password, grant.expiresAt);
          return responseJson({ ok: true, sent: true });
        } catch (error) {
          return responseJson({ ok: false, error: cleanText(error.message, 220) || "Không gửi được email HTML." }, 502);
        }
      }

      const decisionMatch = path.match(/^\/admin\/requests\/([A-Za-z0-9_-]{8,64})\/(approve|reject|revoke)$/);
      if (decisionMatch && request.method === "POST") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const requestId = decisionMatch[1];
        const action = decisionMatch[2];
        const requestKey = PREFIX + "request:" + requestId;
        const record = await readJson(store, requestKey);
        if (!record) return responseJson({ ok: false, error: "Không tìm thấy đơn" }, 404);

        if(action==="approve"){
          if(!googleDriveProxyConfigured(env)) return responseJson({ok:false,error:"Website chưa kết nối tài khoản đọc thư mục tài nguyên. Hãy hoàn tất cấu hình tải trực tiếp trước khi duyệt đơn."},503);
          const file=await readJson(store,PREFIX+"file:"+record.assetId);
          if(!file) return responseJson({ok:false,error:"Chưa có tệp cho tài nguyên này. Hãy đồng bộ AssetMap."},409);
          if(record.grantHash){
            const oldGrant=await readJson(store,PREFIX+"grant:"+record.grantHash);
            if(oldGrant?.permissionId){
              try{await driveBridgeRequest(env,"revoke",{fileId:file.fileId,email:record.email,permissionId:oldGrant.permissionId});}
              catch(error){return responseJson({ok:false,error:cleanText(error.message,220)||"Không thể thu hồi quyền Drive cũ."},502);}
            }
            await store.delete(PREFIX+"grant:"+record.grantHash);
          }
          let password = "";
          let grantHash = "";
          for (let attempt = 0; attempt < 12; attempt += 1) {
            const candidate = generateDownloadCode();
            const candidateHash = await hashDownloadCode(candidate, env);
            if (!(await readJson(store, PREFIX + "grant:" + candidateHash))) {
              password = candidate;
              grantHash = candidateHash;
              break;
            }
          }
          if (!password) return responseJson({ ok: false, error: "Không thể tạo mã mới lúc này. Hãy thử lại." }, 503);
          const expiresAt=new Date(Date.now()+DAY_SECONDS*1000).toISOString();
          await writeJson(store,PREFIX+"grant:"+grantHash,{requestId,assetId:record.assetId,email:record.email,expiresAt,revokedAt:null,usedAt:null,ticketHash:""},DAY_SECONDS);
          const updated={...record,status:"approved",grantHash,expiresAt,updatedAt:new Date().toISOString()};
          await writeJson(store,requestKey,updated,180*DAY_SECONDS);
          let emailSent = false;
          let emailError = "";
          if (await rateLimit(store, "approval-email:" + requestId, 6, 60 * 60)) {
            try {
              await sendApprovedRequestEmail(env, updated, password, expiresAt);
              emailSent = true;
            } catch (error) {
              emailError = cleanText(error.message, 220) || "Không gửi được email HTML.";
            }
          } else {
            emailError = "Đơn này đã chạm giới hạn gửi thư trong một giờ. Hãy thử lại sau.";
          }
          return responseJson({
            ok: true,
            request: publicRequest(updated),
            emailSent,
            emailError,
            expiresAt,
            ...(emailSent ? {} : { password })
          });
        }
        if(record.grantHash){
          const grant=await readJson(store,PREFIX+"grant:"+record.grantHash);
          if(grant?.permissionId){
            const file=await readJson(store,PREFIX+"file:"+record.assetId);
            if(file) try{await driveBridgeRequest(env,"revoke",{fileId:file.fileId,email:record.email,permissionId:grant.permissionId});}
            catch(error){return responseJson({ok:false,error:cleanText(error.message,220)||"Không thể thu hồi quyền Drive cũ."},502);}
          }
          await store.delete(PREFIX+"grant:"+record.grantHash);
        }
        const updated={...record,status:action==="revoke"?"revoked":"rejected",grantHash:"",expiresAt:null,updatedAt:new Date().toISOString()};
        await writeJson(store,requestKey,updated,180*DAY_SECONDS);
        return responseJson({ok:true,request:publicRequest(updated)});
      }

      const deleteMatch = path.match(/^\/admin\/requests\/([A-Za-z0-9_-]{8,64})$/);
      if (request.method === "DELETE" && deleteMatch) {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const requestKey = PREFIX + "request:" + deleteMatch[1];
        const record = await readJson(store, requestKey);
        if (!record) return responseJson({ ok: false, error: "Không tìm thấy đơn" }, 404);
        if(record.grantHash){
          const grant=await readJson(store,PREFIX+"grant:"+record.grantHash);
          if(grant?.permissionId){
            const file=await readJson(store,PREFIX+"file:"+record.assetId);
            if(file) try{await driveBridgeRequest(env,"revoke",{fileId:file.fileId,email:record.email,permissionId:grant.permissionId});}
            catch(error){return responseJson({ok:false,error:cleanText(error.message,220)||"Không thể thu hồi quyền Drive cũ."},502);}
          }
          await store.delete(PREFIX+"grant:"+record.grantHash);
        }
        await store.delete(requestKey);
        return responseJson({ok:true});
      }
      return responseJson({ ok: false, error: "Không tìm thấy thao tác quản trị" }, 404);
    }

    if (request.method === "POST" && path === "/download-ticket") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      if(!googleDriveProxyConfigured(env)) return responseJson({ok:false,error:"Website chưa kết nối tài khoản đọc thư mục tài nguyên."},503);
      const body = await readBody(request, 2048);
      if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
      const assetId = String(body.value.assetId || "");
      const email = cleanText(body.value.email, 254).toLowerCase();
      const password = String(body.value.password || "").trim();
      const validEmail = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(email);
      const shortCode = /^[0-9]{6}$/.test(password);
      const legacyCode = /^[A-Za-z0-9_-]{20,100}$/.test(password);
      if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetId) || !validEmail) {
        return responseJson({ ok: false, error: "Email hoặc tài nguyên không hợp lệ" }, 400);
      }
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      if (!shortCode && !legacyCode) {
        const attempt = await recordDownloadFailure(store, clientIp, email, assetId, env.FG_ASSET_DB);
        if (attempt.blocked) return responseJson({ ok: false, error: "Bạn đã nhập sai quá nhiều lần. Hãy đợi " + Math.ceil(attempt.retryAfter / 60) + " phút rồi thử lại." }, 429, { "Retry-After": String(attempt.retryAfter) });
        return responseJson({ ok: false, error: "Mã tải gồm 6 chữ số" }, 400);
      }
      const grantHash = shortCode ? await hashDownloadCode(password, env) : await sha256Hex(password);
      const grant = await readJson(store, PREFIX + "grant:" + grantHash);
      const grantExpiry = Date.parse(grant?.expiresAt || "");
      if (!grant || grant.revokedAt || grant.assetId !== assetId || grant.email !== email || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now()) {
        const attempt = await recordDownloadFailure(store, clientIp, email, assetId, env.FG_ASSET_DB);
        if (attempt.blocked) return responseJson({ ok: false, error: "Bạn đã nhập sai quá nhiều lần. Hãy đợi " + Math.ceil(attempt.retryAfter / 60) + " phút rồi thử lại." }, 429, { "Retry-After": String(attempt.retryAfter) });
        return responseJson({ ok: false, error: "Mã không hợp lệ, đã hết hạn hoặc đã bị thu hồi" }, 403);
      }
      if (grant.usedAt) return responseJson({ ok: false, error: "Mã tải này đã được dùng. Hãy liên hệ quản trị nếu cần cấp mã mới." }, 410);
      if (!env.FG_ASSET_DB?.prepare) return responseJson({ ok: false, error: "Không thể xác nhận mã dùng một lần lúc này. Hãy thử lại sau." }, 503);
      if (!await rateLimit(store, "download-ticket:" + grantHash, 3, 15 * 60)) {
        return responseJson({ ok: false, error: "Bạn đã tạo quá nhiều phiên tải. Hãy thử lại sau 15 phút." }, 429, { "Retry-After": "900" });
      }
      await clearDownloadFailures(store, clientIp, email, assetId);
      const file = await readJson(store, PREFIX + "file:" + assetId);
      if (!file) return responseJson({ ok: false, error: "Tệp tải xuống hiện chưa sẵn sàng" }, 404);
      const ticket = randomToken(24);
      await writeJson(store, PREFIX + "ticket:" + await sha256Hex(ticket), {
        grantHash,
        assetId,
        expiresAt: Date.now() + 2 * 60 * 1000
      }, 2 * 60);
      return responseJson({ ok: true }, 200, {
        "Set-Cookie": DOWNLOAD_COOKIE + "=" + encodeURIComponent(ticket) + "; Path=/api/game-assets/download; Max-Age=120; Secure; HttpOnly; SameSite=Strict"
      });
    }

    if (request.method === "POST" && path === "/plan-ticket") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      const body = await readBody(request, 1024);
      if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
      const assetId = String(body.value.assetId || "");
      const ticket = String(body.value.ticket || "");
      if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetId) || !/^[A-Za-z0-9_-]{40,60}$/.test(ticket))
        return responseJson({ ok: false, error: "Phiên tải không hợp lệ." }, 400);
      return responseJson({ ok: true }, 200, {
        "Set-Cookie": PLAN_DOWNLOAD_COOKIE + "=" + encodeURIComponent(ticket) + "; Path=/api/game-assets/download; Max-Age=120; Secure; HttpOnly; SameSite=Strict"
      });
    }

    const downloadMatch = path.match(/^\/download\/([0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/);
    if (request.method === "GET" && downloadMatch) {
      const assetId = downloadMatch[1];
      const planTicket = cookieValue(request, PLAN_DOWNLOAD_COOKIE);
      if (planTicket) {
        if (planTicket.length > 128) return responseJson({ ok: false, error: "Phiên tải không hợp lệ." }, 401);
        const planFile = await readJson(store, PREFIX + "file:" + assetId);
        if (!planFile) return responseJson({ ok: false, error: "Tệp tải xuống hiện chưa sẵn sàng" }, 404);
        const planCatalog = await loadCatalog(env, url);
        const planAsset = planCatalog.find(item => item.id === assetId);
        if (!planAsset) return responseJson({ ok: false, error: "Không tìm thấy tài nguyên" }, 404);
        if (!googleDriveProxyConfigured(env)) return responseJson({ ok: false, error: "Website chưa kết nối tài khoản đọc thư mục tài nguyên." }, 503);
        let planUpstream;
        try { planUpstream = await fetchGoogleDriveFile(env, planFile.fileId, request); }
        catch { return responseJson({ ok: false, error: "Website chưa lấy được tệp từ thư mục tài nguyên. Hãy kiểm tra cấu hình quyền đọc." }, 503); }
        if (!planUpstream.ok) {
          if (planUpstream.status === 404) return responseJson({ ok: false, error: "Tệp này không còn trong Google Drive." }, 404);
          if (planUpstream.status === 403) return responseJson({ ok: false, error: "Tài khoản tải của website chưa được cấp quyền đọc thư mục tài nguyên." }, 503);
          if (planUpstream.status === 416) return new Response(null, { status: 416, headers: { "Content-Range": planUpstream.headers.get("Content-Range") || "", "Cache-Control": "private,no-store,max-age=0" } });
          return responseJson({ ok: false, error: "Google Drive chưa thể gửi tệp về website. Vui lòng thử lại sau." }, 503);
        }
        const access = await consumeSubscriptionDownloadTicket(env.FG_ASSET_DB, planTicket, assetId);
        if (!access) {
          await planUpstream.body?.cancel();
          return responseJson({ ok: false, error: "Gói tải đã hết hạn, bị thu hồi hoặc không còn đủ hạn mức." }, 403);
        }
        const headers = new Headers({
          "Content-Type": planUpstream.headers.get("Content-Type") || "application/octet-stream",
          "Content-Disposition": filenameHeader(planAsset.packageName || planAsset.name || "game-asset.unitypackage"),
          "Cache-Control": "private,no-store,max-age=0",
          "Referrer-Policy": "no-referrer",
          "X-Content-Type-Options": "nosniff",
          "Accept-Ranges": planUpstream.headers.get("Accept-Ranges") || "bytes",
          "Set-Cookie": PLAN_DOWNLOAD_COOKIE + "=; Path=/api/game-assets/download; Max-Age=0; Secure; HttpOnly; SameSite=Strict"
        });
        for (const name of ["Content-Length", "Content-Range", "Last-Modified"]) {
          const value = planUpstream.headers.get(name);
          if (value) headers.set(name, value);
        }
        const body = throttleBody(
          planUpstream.body,
          Number(access.speed_bytes_per_second),
          (sent, outcome) => finishSubscriptionDownload(env.FG_ASSET_DB, access, sent, outcome),
          Number(access.size_bytes),
          sent => recordSubscriptionDownloadProgress(env.FG_ASSET_DB, access, sent)
        );
        return new Response(body, { status: planUpstream.status, headers });
      }
      const ticket = cookieValue(request, DOWNLOAD_COOKIE);
      if (!ticket || ticket.length > 128) return responseJson({ ok: false, error: "Hãy xác thực mã tải xuống trước" }, 401);
      const ticketHash = await sha256Hex(ticket);
      const ticketRecord = await readJson(store, PREFIX + "ticket:" + ticketHash);
      if (!ticketRecord || ticketRecord.assetId !== assetId || !Number.isFinite(Number(ticketRecord.expiresAt)) || Number(ticketRecord.expiresAt) <= Date.now()) {
        return responseJson({ ok: false, error: "Phiên tải xuống đã hết hạn" }, 401);
      }
      let grant = await readJson(store, PREFIX + "grant:" + ticketRecord.grantHash);
      const grantExpiry = Date.parse(grant?.expiresAt || "");
      if (!grant || grant.revokedAt || grant.assetId !== assetId || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now()) {
        return responseJson({ ok: false, error: "Quyền tải xuống đã hết hạn hoặc bị thu hồi" }, 403);
      }
      if (grant.usedAt && grant.ticketHash !== ticketHash) {
        return responseJson({ ok: false, error: "Mã tải này đã được dùng. Hãy liên hệ quản trị nếu cần cấp mã mới." }, 410);
      }
      const file = await readJson(store, PREFIX + "file:" + assetId);
      if (!file) return responseJson({ ok: false, error: "Tệp tải xuống hiện chưa sẵn sàng" }, 404);
      const catalog = await loadCatalog(env, url);
      const asset = catalog.find(item => item.id === assetId);
      if (!asset) return responseJson({ ok: false, error: "Không tìm thấy tài nguyên" }, 404);

      if(!googleDriveProxyConfigured(env)) return responseJson({ok:false,error:"Website chưa kết nối tài khoản đọc thư mục tài nguyên."},503);
      let upstream;
      try { upstream=await fetchGoogleDriveFile(env,file.fileId,request); }
      catch { return responseJson({ok:false,error:"Website chưa lấy được tệp từ thư mục tài nguyên. Hãy kiểm tra cấu hình quyền đọc."},503); }
      if(!upstream.ok){
        if(upstream.status===404) return responseJson({ok:false,error:"Tệp này không còn trong Google Drive."},404);
        if(upstream.status===403) return responseJson({ok:false,error:"Tài khoản tải của website chưa được cấp quyền đọc thư mục tài nguyên."},503);
        if(upstream.status===416) return new Response(null,{status:416,headers:{
          "Content-Range":upstream.headers.get("Content-Range")||"",
          "Cache-Control":"private,no-store,max-age=0"
        }});
        return responseJson({ok:false,error:"Google Drive chưa thể gửi tệp về website. Vui lòng thử lại sau."},503);
      }
      if (!grant.usedAt) {
        let claimed = false;
        try {
          claimed = await consumeDownloadGrantOnce(
            env.FG_ASSET_DB,
            PREFIX + "grant:" + ticketRecord.grantHash,
            assetId,
            grant.email,
            ticketHash
          );
        } catch {
          await upstream.body?.cancel();
          return responseJson({ ok: false, error: "Không thể xác nhận lượt tải một lần. Hãy thử lại sau." }, 503);
        }
        if (!claimed) {
          const latest = await readJson(store, PREFIX + "grant:" + ticketRecord.grantHash);
          if (!latest?.usedAt || latest.ticketHash !== ticketHash || latest.revokedAt || latest.assetId !== assetId) {
            await upstream.body?.cancel();
            return responseJson({ ok: false, error: "Mã tải này đã được dùng. Hãy liên hệ quản trị nếu cần cấp mã mới." }, 410);
          }
          grant = latest;
        } else {
          grant = { ...grant, usedAt: Date.now(), ticketHash };
        }
      }
      const headers=new Headers({
        "Content-Type":upstream.headers.get("Content-Type")||"application/octet-stream",
        "Content-Disposition":filenameHeader(asset.packageName||asset.name||"game-asset.unitypackage"),
        "Cache-Control":"private,no-store,max-age=0",
        "Referrer-Policy":"no-referrer",
        "X-Content-Type-Options":"nosniff",
        "Accept-Ranges":upstream.headers.get("Accept-Ranges")||"bytes"
      });
      for(const name of ["Content-Length","Content-Range","Last-Modified"]) {
        const value=upstream.headers.get(name);
        if(value) headers.set(name,value);
      }
      return new Response(upstream.body,{status:upstream.status,headers});
    }

    return responseJson({ ok: false, error: "Không tìm thấy API" }, 404);
  } catch {
    return responseJson({ ok: false, error: "Thư viện tài nguyên đang tạm thời không khả dụng" }, 503);
  }
}
