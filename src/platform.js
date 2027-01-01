import { gameAssetsRoute } from "./game-assets.js";

const API = "/api/platform";
const SESSION_COOKIE = "__Host-fg_platform_session";
const OAUTH_COOKIE = "__Host-fg_platform_oauth";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const TICKET_SECONDS = 120;
const TERMS_VERSION = "2026-12-30.2";
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ORIGINS = new Set([
  "https://fgassets.id.vn",
  "https://freegames.fgassets.id.vn",
  "https://ideaforge.fgassets.id.vn",
  "https://assets.fgassets.id.vn",
  "https://accounts.fgassets.id.vn"
]);
const ASSET_CATEGORIES = [
  "2D", "3D", "Giao diện", "Hoạt ảnh", "Hiệu ứng", "Công cụ", "Mẫu game", "Âm thanh", "Khác"
];

function json(value, status = 200, headers = {}) {
  const out = new Headers(headers);
  out.set("Content-Type", "application/json; charset=utf-8");
  out.set("Cache-Control", "no-store");
  out.set("X-Content-Type-Options", "nosniff");
  return new Response(JSON.stringify(value), { status, headers: out });
}
function cookie(request, name) {
  for (const part of String(request.headers.get("Cookie") || "").split(";")) {
    const at = part.indexOf("=");
    if (at < 0 || part.slice(0, at).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(at + 1).trim()); } catch { return ""; }
  }
  return "";
}
function b64url(bytes) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
function fromB64url(value) {
  const raw = String(value || "").replaceAll("-", "+").replaceAll("_", "/");
  const binary = atob(raw + "=".repeat((4 - raw.length % 4) % 4));
  return Uint8Array.from(binary, ch => ch.charCodeAt(0));
}
function randomToken(bytes = 32) {
  const value = new Uint8Array(bytes);
  crypto.getRandomValues(value);
  return b64url(value);
}
async function sha256(value) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(String(value))))]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}
async function hmac(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
function constantEqual(a, b) {
  const left = encoder.encode(String(a || ""));
  const right = encoder.encode(String(b || ""));
  let diff = left.length ^ right.length;
  for (let i = 0; i < Math.max(left.length, right.length); i++) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0;
}
function dbFor(env) { return env.FG_ASSET_DB?.prepare ? env.FG_ASSET_DB : null; }
function nowSec() { return Math.floor(Date.now() / 1000); }
export function vietnamDayBounds(now = nowSec()) {
  const offsetSeconds = 7 * 60 * 60;
  const start = Math.floor((Number(now) + offsetSeconds) / 86400) * 86400 - offsetSeconds;
  return { start, end: start + 86400 };
}
function originAllowed(request) {
  const origin = request.headers.get("Origin");
  return origin && ORIGINS.has(origin);
}
function withCors(response, request) {
  const origin = request.headers.get("Origin");
  if (!origin || !ORIGINS.has(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Max-Age", "600");
  headers.append("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
async function readBody(request, maxBytes = 8192) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > maxBytes) return { error: "Nội dung gửi lên quá lớn.", status: 413 };
  const text = await request.text();
  if (encoder.encode(text).length > maxBytes) return { error: "Nội dung gửi lên quá lớn.", status: 413 };
  try { return { value: text ? JSON.parse(text) : {} }; }
  catch { return { error: "Dữ liệu không hợp lệ.", status: 400 }; }
}
function cleanText(value, max = 180) {
  return String(value || "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}
function adminEmails(env) {
  return String(env.FG_PLATFORM_ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
}
async function sessionUser(request, env) {
  const db = dbFor(env);
  const token = cookie(request, SESSION_COOKIE);
  if (!db || token.length < 32 || token.length > 160) return null;
  const hash = await sha256(token);
  const row = await db.prepare(
    "SELECT u.user_id,u.email,u.display_name,u.status,s.expires_at FROM platform_sessions s JOIN platform_users u ON u.user_id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? LIMIT 1"
  ).bind(hash, nowSec()).first();
  if (!row || row.status !== "active") return null;
  const isAdmin = adminEmails(env).includes(String(row.email).toLowerCase());
  return { id: row.user_id, email: row.email, name: row.display_name || "", isAdmin, expiresAt: row.expires_at };
}
function requireOrigin(request) {
  return originAllowed(request);
}
async function rateAllowed(db, bucket, limit, windowSeconds) {
  const now = nowSec();
  const windowStart = now - (now % windowSeconds);
  const row = await db.prepare(
    "INSERT INTO platform_rate_limits(bucket,window_start,request_count,expires_at) VALUES(?,?,1,?) ON CONFLICT(bucket) DO UPDATE SET window_start=CASE WHEN platform_rate_limits.window_start<>excluded.window_start THEN excluded.window_start ELSE platform_rate_limits.window_start END,request_count=CASE WHEN platform_rate_limits.window_start<>excluded.window_start THEN 1 ELSE platform_rate_limits.request_count+1 END,expires_at=excluded.expires_at RETURNING request_count"
  ).bind(bucket, windowStart, windowStart + windowSeconds * 2).first();
  return Number(row?.request_count || limit + 1) <= limit;
}
async function clientBucket(request, env, suffix) {
  const ip = String(request.headers.get("CF-Connecting-IP") || "unknown").slice(0, 80);
  return sha256((platformSigningSecret(env) || "fg-platform-unconfigured") + ":" + ip + ":" + suffix);
}
function platformSigningSecret(env) {
  const configured = String(env.FG_PLATFORM_SECRET || "").trim();
  if (configured.length >= 32) return configured;
  // The Google client secret is already a high-entropy Worker secret. Use it as
  // a safe fallback so OAuth is not blocked by a missing optional app secret.
  const googleSecret = String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim();
  return googleSecret.length >= 16 ? googleSecret : "";
}
export function googleConfigProblems(env) {
  const problems = [];
  if (!String(env.GOOGLE_OAUTH_CLIENT_ID || "").trim()) problems.push("GOOGLE_OAUTH_CLIENT_ID");
  if (!String(env.GOOGLE_OAUTH_CLIENT_SECRET || "").trim()) problems.push("GOOGLE_OAUTH_CLIENT_SECRET");
  if (!platformSigningSecret(env)) problems.push("FG_PLATFORM_SECRET hoặc GOOGLE_OAUTH_CLIENT_SECRET (bí mật ứng dụng hợp lệ)");
  return problems;
}
function googleReady(env) {
  return googleConfigProblems(env).length === 0;
}
function callbackUrl() { return "https://accounts.fgassets.id.vn/api/platform/oauth/callback"; }
function safeReturnTo(value) {
  try {
    const url = new URL(String(value || "https://accounts.fgassets.id.vn/"));
    if (!ORIGINS.has(url.origin)) return "https://accounts.fgassets.id.vn/";
    if (url.origin === "https://accounts.fgassets.id.vn" && !["/", "/quanli", "/quanli/"].includes(url.pathname)) return url.origin + "/";
    if ((url.pathname + url.search).length > 1600) return url.origin + url.pathname;
    return url.origin + url.pathname + url.search;
  } catch { return "https://accounts.fgassets.id.vn/"; }
}
function trustedPayosCheckoutUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" && url.hostname === "pay.payos.vn" && url.pathname.startsWith("/web/")
      ? url.toString()
      : "";
  } catch { return ""; }
}
async function signedOAuthState(payload, secret) {
  const encoded = b64url(encoder.encode(JSON.stringify(payload)));
  return encoded + "." + b64url(await hmac(encoded, secret));
}
async function readOAuthState(value, secret) {
  const parts = String(value || "").split(".");
  if (parts.length !== 2) return null;
  let sig;
  let raw;
  try { sig = fromB64url(parts[1]); raw = decoder.decode(fromB64url(parts[0])); } catch { return null; }
  const expected = await hmac(parts[0], secret);
  if (sig.length !== expected.length || !constantEqual(b64url(sig), b64url(expected))) return null;
  try {
    const data = JSON.parse(raw);
    return Number(data.expiresAt) > Date.now() ? data : null;
  } catch { return null; }
}
async function oauthStart(request, env) {
  const configProblems = googleConfigProblems(env);
  if (configProblems.length) return json({ ok: false, error: "Đăng nhập Google chưa sẵn sàng. Cần cấu hình: " + configProblems.join(", ") + "." }, 503);
  const db = dbFor(env);
  if (!db) return json({ ok: false, error: "Tài khoản đang được thiết lập. Vui lòng quay lại sau." }, 503);
  const bucket = await clientBucket(request, env, "oauth-start");
  if (!await rateAllowed(db, bucket, 10, 900)) return json({ ok: false, error: "Bạn thử đăng nhập quá nhiều lần. Hãy chờ 15 phút." }, 429);
  const url = new URL(request.url);
  const verifier = randomToken(48);
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(verifier))));
  const state = randomToken(24);
  const transaction = await signedOAuthState({
    state, verifier, next: safeReturnTo(url.searchParams.get("next")),
    expiresAt: Date.now() + 10 * 60 * 1000
  }, platformSigningSecret(env));
  const google = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  google.search = new URLSearchParams({
    client_id: env.GOOGLE_OAUTH_CLIENT_ID,
    redirect_uri: callbackUrl(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account"
  }).toString();
  return new Response(null, {
    status: 302,
    headers: {
      Location: google.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": OAUTH_COOKIE + "=" + encodeURIComponent(transaction) + "; Path=/; Max-Age=600; Secure; HttpOnly; SameSite=Lax"
    }
  });
}
async function oauthCallback(request, env) {
  const db = dbFor(env);
  if (!db || !googleReady(env)) return Response.redirect("https://accounts.fgassets.id.vn/?login=setup", 303);
  const url = new URL(request.url);
  const transaction = await readOAuthState(cookie(request, OAUTH_COOKIE), platformSigningSecret(env));
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const denied = url.searchParams.has("error");
  const clearOauth = OAUTH_COOKIE + "=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax";
  if (!transaction || !constantEqual(transaction.state, state) || denied || !code) {
    return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=failed", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
  }
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_OAUTH_CLIENT_ID,
      client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET,
      redirect_uri: callbackUrl(),
      grant_type: "authorization_code",
      code_verifier: transaction.verifier
    })
  });
  if (!tokenResponse.ok) return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=failed", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
  const tokenData = await tokenResponse.json();
  const infoResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: "Bearer " + String(tokenData.access_token || "") }
  });
  if (!infoResponse.ok) return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=failed", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
  const info = await infoResponse.json();
  if (!info.email || info.email_verified !== true || !info.sub) return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=unverified", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
  const email = String(info.email).trim().toLowerCase();
  const now = nowSec();
  const existingIdentity = await db.prepare("SELECT user_id FROM platform_auth_identities WHERE provider='google' AND provider_subject=? LIMIT 1").bind(String(info.sub)).first();
  let user;
  if (existingIdentity) {
    user = await db.prepare("SELECT user_id,email,status FROM platform_users WHERE user_id=? LIMIT 1").bind(existingIdentity.user_id).first();
    const emailOwner = await db.prepare("SELECT user_id FROM platform_users WHERE email=? LIMIT 1").bind(email).first();
    if (!user || (emailOwner && emailOwner.user_id !== user.user_id))
      return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=failed", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
    await db.prepare("UPDATE platform_users SET email=?,display_name=?,updated_at=? WHERE user_id=?")
      .bind(email, cleanText(info.name, 120), now, user.user_id).run();
    await db.prepare("UPDATE platform_auth_identities SET provider_email=? WHERE provider='google' AND provider_subject=?")
      .bind(email, String(info.sub)).run();
  } else {
    const userId = "u_" + randomToken(18);
    await db.prepare("INSERT OR IGNORE INTO platform_users(user_id,email,display_name,status,created_at,updated_at) VALUES(?,?,?,'active',?,?)")
      .bind(userId, email, cleanText(info.name, 120), now, now).run();
    user = await db.prepare("SELECT user_id,email,status FROM platform_users WHERE email=? LIMIT 1").bind(email).first();
    if (user) {
      await db.prepare("INSERT OR IGNORE INTO platform_auth_identities(identity_id,user_id,provider,provider_subject,provider_email,created_at) VALUES(?,?,'google',?,?,?)")
        .bind("g_" + randomToken(12), user.user_id, String(info.sub), email, now).run();
    }
  }
  if (!user || user.status !== "active") return new Response(null, { status: 303, headers: { Location: "https://accounts.fgassets.id.vn/?login=blocked", "Set-Cookie": clearOauth, "Cache-Control": "no-store" } });
  const sessionToken = randomToken(32);
  await db.prepare("INSERT INTO platform_sessions(token_hash,user_id,created_at,last_seen_at,expires_at,revoked_at) VALUES(?,?,?,?,?,NULL)")
    .bind(await sha256(sessionToken), user.user_id, now, now, now + SESSION_SECONDS).run();
  const sessionCookie = SESSION_COOKIE + "=" + encodeURIComponent(sessionToken) + "; Path=/; Max-Age=" + SESSION_SECONDS + "; Secure; HttpOnly; SameSite=Lax";
  const headers = new Headers({
    Location: safeReturnTo(transaction.next),
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer"
  });
  headers.append("Set-Cookie", clearOauth);
  headers.append("Set-Cookie", sessionCookie);
  return new Response(null, {
    status: 303,
    headers
  });
}
const LIVE_GAME_ASSET_CATALOG_URL = "https://assets.fgassets.id.vn/api/game-assets/catalog";
async function getCatalogAssets(env) {
  try {
    const internalRequest = new Request(LIVE_GAME_ASSET_CATALOG_URL, {
      headers: { Accept: "application/json" }
    });
    const response = await gameAssetsRoute(internalRequest, env);
    if (response.ok) {
      const result = await response.json();
      if (result?.ok === true && Array.isArray(result.assets)) {
        return result.assets.slice(0, 500);
      }
    }
  } catch {
    // Fall back to the deploy-time catalog if the live library is temporarily unavailable.
  }
  if (!env.ASSETS?.fetch) return [];
  try {
    const response = await env.ASSETS.fetch("https://accounts.fgassets.id.vn/game-assets/catalog.json");
    if (!response.ok) return [];
    const items = await response.json();
    return Array.isArray(items) ? items.slice(0, 500) : [];
  } catch {
    return [];
  }
}
async function getCatalogAsset(env, assetId) {
  const items = await getCatalogAssets(env);
  return items.find(item => String(item?.id) === String(assetId)) || null;
}
function categoryFromCatalog(asset) {
  const tags = Array.isArray(asset?.tags) ? asset.tags.map(x => String(x).toLowerCase()) : [];
  const type = String(asset?.type || "").toLowerCase();
  if (tags.includes("gui") || type.includes("gui")) return "Giao diện";
  if (tags.includes("vfx") || type.includes("vfx")) return "Hiệu ứng";
  if (tags.includes("tool") || type.includes("tool")) return "Công cụ";
  if (tags.includes("template") || type.includes("template")) return "Mẫu game";
  if (tags.includes("2d") || type.includes("2d")) return "2D";
  if (tags.includes("3d") || type.includes("3d")) return "3D";
  if (tags.includes("animation") || type.includes("animation")) return "Hoạt ảnh";
  if (tags.includes("audio") || type.includes("audio")) return "Âm thanh";
  return "Khác";
}
function tierFromCategory(category) {
  if (category === "Mẫu game") return 4;
  if (category === "Hiệu ứng" || category === "Công cụ") return 3;
  if (category === "3D" || category === "Hoạt ảnh" || category === "2D" || category === "Giao diện") return 2;
  return 1;
}
async function ensureAssetRow(db, env, assetId, catalogAsset = null) {
  let row = await db.prepare("SELECT * FROM platform_assets WHERE asset_id=?").bind(assetId).first();
  const catalog = catalogAsset || await getCatalogAsset(env, assetId);
  const size = Number(catalog?.sizeBytes || 0);
  if (row) {
    if (Number(row.size_override) !== 1 && Number.isSafeInteger(size) && size > 0 && Number(row.size_bytes) !== size) {
      await db.prepare("UPDATE platform_assets SET size_bytes=?,updated_at=? WHERE asset_id=? AND size_override=0")
        .bind(size, nowSec(), assetId).run();
      row = await db.prepare("SELECT * FROM platform_assets WHERE asset_id=?").bind(assetId).first();
    }
    return row;
  }
  if (!catalog || !Number.isSafeInteger(size) || size <= 0) return null;
  const now = nowSec();
  const category = categoryFromCatalog(catalog);
  await db.prepare(
    "INSERT OR IGNORE INTO platform_assets(asset_id,category,required_tier,size_bytes,distribution_status,rights_reference,checked_by,checked_at,updated_at) VALUES(?,?,?,?,?,'',NULL,NULL,?)"
  ).bind(assetId, category, tierFromCategory(category), size, "unverified", now).run();
  return db.prepare("SELECT * FROM platform_assets WHERE asset_id=?").bind(assetId).first();
}
async function activeSubscription(db, userId, now = nowSec()) {
  const day = vietnamDayBounds(now);
  return db.prepare(
    "SELECT s.subscription_id,s.plan_id,s.starts_at,s.ends_at,s.quota_bytes,s.used_bytes,s.plan_name,s.access_tier,s.speed_bytes_per_second,s.max_concurrent,s.daily_download_limit,(SELECT COUNT(*) FROM platform_download_events e WHERE e.subscription_id=s.subscription_id AND e.started_at>=? AND e.started_at<? AND (e.outcome='active' OR e.bytes_sent>0)) AS downloads_today,COALESCE((SELECT SUM(d.reserved_bytes) FROM platform_active_downloads d WHERE d.subscription_id=s.subscription_id AND d.expires_at>?),0) AS reserved_bytes,(SELECT COUNT(*) FROM platform_active_downloads d WHERE d.subscription_id=s.subscription_id AND d.expires_at>?) AS active_downloads FROM platform_subscriptions s WHERE s.user_id=? AND s.status IN ('active','scheduled') AND s.starts_at<=? AND s.ends_at>? ORDER BY s.ends_at DESC LIMIT 1"
  ).bind(day.start, day.end, now, now, userId, now, now).first();
}
async function assetAccess(request, env, assetId) {
  const db = dbFor(env);
  if (!db) return json({ ok: false, error: "Hệ thống tài khoản đang thiết lập." }, 503);
  const asset = await ensureAssetRow(db, env, assetId);
  if (!asset || Number(asset.catalog_visible) === 0) return json({ ok: false, error: "Tài nguyên hiện không có trong thư viện." }, 404);
  const user = await sessionUser(request, env);
  if (!user) return json({ ok: true, authenticated: false, asset: publicAsset(asset) });
  const sub = await activeSubscription(db, user.id);
  if (!sub) return json({ ok: true, authenticated: true, eligible: false, reason: "no_active_plan", asset: publicAsset(asset) });
  const usedBytes = Number(sub.used_bytes) || 0;
  const reservedBytes = Number(sub.reserved_bytes) || 0;
  const remainingBytes = Math.max(0, Number(sub.quota_bytes) - usedBytes - reservedBytes);
  const fits = Number(asset.size_bytes) <= remainingBytes;
  const dailyLimit = Number(sub.daily_download_limit) || 0;
  const downloadsToday = Number(sub.downloads_today) || 0;
  let reason = "";
  if (asset.distribution_status !== "allowed") reason = "rights_unverified";
  else if (Number(asset.required_tier) > Number(sub.access_tier)) reason = "tier_locked";
  else if (downloadsToday >= dailyLimit) reason = "daily_limit";
  else if (!fits) reason = "quota_exceeded";
  else if (Number(sub.active_downloads || 0) >= Number(sub.max_concurrent || 1)) reason = "concurrency_limit";
  return json({
    ok: true, authenticated: true, eligible: !reason, reason,
    asset: publicAsset(asset),
    subscription: { id: sub.subscription_id, plan: sub.plan_name, endsAt: sub.ends_at, quotaBytes: sub.quota_bytes, usedBytes, reservedBytes, remainingBytes, accessTier: sub.access_tier, speedBytesPerSecond: sub.speed_bytes_per_second, activeDownloads: Number(sub.active_downloads || 0), maxConcurrent: Number(sub.max_concurrent || 1), dailyDownloadLimit: dailyLimit, downloadsToday }
  });
}
function publicAsset(row) {
  return {
    id: row.asset_id, category: row.category, requiredTier: Number(row.required_tier),
    sizeBytes: Number(row.size_bytes), distributionStatus: row.distribution_status
  };
}
export function checkSubscriptionDownloadCapacity({ usedBytes, reservedBytes, sizeBytes, quotaBytes, activeCount, maxConcurrent }) {
  const used = Number(usedBytes);
  const reserved = Number(reservedBytes);
  const size = Number(sizeBytes);
  const quota = Number(quotaBytes);
  const active = Number(activeCount);
  const concurrentLimit = Number(maxConcurrent);
  if (![used, reserved, size, quota, active, concurrentLimit].every(Number.isFinite) ||
      used < 0 || reserved < 0 || size <= 0 || quota < 0 || active < 0 || concurrentLimit < 1) {
    return { ok: false, reason: "invalid_limits" };
  }
  if (active >= concurrentLimit) return { ok: false, reason: "concurrency_limit" };
  if (used + reserved + size > quota) return { ok: false, reason: "quota_exceeded" };
  return { ok: true, remainingBytes: quota - used - reserved - size };
}
export function checkDailyDownloadLimit({ downloadsToday, dailyDownloadLimit }) {
  const used = Number(downloadsToday);
  const limit = Number(dailyDownloadLimit);
  if (!Number.isInteger(used) || !Number.isInteger(limit) || used < 0 || limit < 1 || limit > 100)
    return { ok: false, reason: "invalid_limits", remaining: 0 };
  if (used >= limit) return { ok: false, reason: "daily_limit", remaining: 0 };
  return { ok: true, remaining: limit - used };
}

async function newDownloadTicket(request, env, assetId) {
  const db = dbFor(env);
  if (!db) return json({ ok: false, error: "Hệ thống tài khoản đang thiết lập." }, 503);
  if (!requireOrigin(request)) return json({ ok: false, error: "Yêu cầu không hợp lệ." }, 403);
  const user = await sessionUser(request, env);
  if (!user) return json({ ok: false, error: "Hãy đăng nhập FG Assets để tải bằng gói thành viên." }, 401);
  const bucket = await clientBucket(request, env, "download-ticket-" + user.id);
  if (!await rateAllowed(db, bucket, 20, 900)) return json({ ok: false, error: "Bạn tạo quá nhiều lượt tải. Hãy chờ một lúc." }, 429);
  const asset = await ensureAssetRow(db, env, assetId);
  if (!asset || Number(asset.catalog_visible) === 0) return json({ ok: false, error: "Tài nguyên hiện không có trong thư viện." }, 404);
  if (asset.distribution_status !== "allowed") return json({ ok: false, error: "Tài nguyên này chưa được xác nhận quyền phân phối." }, 403);
  const sub = await activeSubscription(db, user.id);
  if (!sub) return json({ ok: false, error: "Hãy chọn gói thành viên còn hiệu lực." }, 403);
  if (Number(asset.required_tier) > Number(sub.access_tier)) return json({ ok: false, error: "Tài nguyên này thuộc hạng cao hơn gói hiện tại." }, 403);
  const dailyCapacity = checkDailyDownloadLimit({ downloadsToday: sub.downloads_today, dailyDownloadLimit: sub.daily_download_limit });
  if (!dailyCapacity.ok) return json({ ok: false, error: "Bạn đã dùng hết " + Number(sub.daily_download_limit) + " lượt tải của hôm nay. Hạn mức sẽ làm mới lúc 00:00 (giờ Việt Nam)." }, 429);
  const reservations = await db.prepare("SELECT COALESCE(SUM(reserved_bytes),0) AS bytes,COUNT(*) AS active_count FROM platform_active_downloads WHERE subscription_id=? AND expires_at>?")
    .bind(sub.subscription_id, nowSec()).first();
  const capacity = checkSubscriptionDownloadCapacity({
    usedBytes: sub.used_bytes,
    reservedBytes: reservations?.bytes || 0,
    sizeBytes: asset.size_bytes,
    quotaBytes: sub.quota_bytes,
    activeCount: reservations?.active_count || 0,
    maxConcurrent: sub.max_concurrent
  });
  if (capacity.reason === "concurrency_limit")
    return json({ ok: false, error: "Gói hiện tại đã đạt số lượt tải đồng thời." }, 409);
  if (!capacity.ok)
    return json({ ok: false, error: "Gói hiện tại chưa đủ dung lượng tải." }, 403);
  const token = randomToken(32);
  const createdAt = nowSec();
  await db.prepare("INSERT INTO platform_download_tickets(ticket_hash,user_id,subscription_id,asset_id,created_at,expires_at,used_at,download_id) VALUES(?,?,?,?,?,?,NULL,NULL)")
    .bind(await sha256(token), user.id, sub.subscription_id, assetId, createdAt, createdAt + TICKET_SECONDS).run();
  return json({ ok: true, ticket: token, expiresAt: createdAt + TICKET_SECONDS, sizeBytes: asset.size_bytes });
}
async function payosSignature(data, checksum) {
  const pairs = Object.keys(data || {}).sort().map(key => {
    const value = data[key];
    if (value && typeof value === "object") throw new Error("unsupported webhook field");
    return key + "=" + (value === null || value === undefined ? "" : String(value));
  });
  return [...await hmac(pairs.join("&"), checksum)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function createPaymentOrder(request, env) {
  const db = dbFor(env);
  if (!db) return json({ ok: false, error: "Hệ thống tài khoản đang thiết lập." }, 503);
  if (!requireOrigin(request)) return json({ ok: false, error: "Yêu cầu không hợp lệ." }, 403);
  const user = await sessionUser(request, env);
  if (!user) return json({ ok: false, error: "Hãy đăng nhập trước khi chọn gói." }, 401);
  const bucket = await clientBucket(request, env, "payment-order-" + user.id);
  if (!await rateAllowed(db, bucket, 5, 900)) return json({ ok: false, error: "Bạn tạo nhiều đơn quá nhanh. Hãy chờ 15 phút." }, 429);
  const body = await readBody(request, 2048);
  if (body.error) return json({ ok: false, error: body.error }, body.status);
  if (body.value.acceptedTerms !== true) return json({ ok: false, error: "Bạn cần xác nhận điều khoản trước khi thanh toán." }, 400);
  const planId = cleanText(body.value.planId, 32);
  const requestKey = cleanText(body.value.requestKey, 80);
  if (!/^[A-Za-z0-9_-]{20,80}$/.test(requestKey)) return json({ ok: false, error: "Phiên tạo đơn không hợp lệ. Hãy đóng cửa sổ rồi chọn gói lại." }, 400);
  const plan = await db.prepare("SELECT * FROM platform_subscription_plans WHERE plan_id=? AND enabled=1").bind(planId).first();
  if (!plan || !Number.isSafeInteger(Number(plan.price_vnd)) || Number(plan.price_vnd) < 1000)
    return json({ ok: false, error: "Gói này chưa mở bán." }, 409);
  if (!env.PAYOS_CLIENT_ID || !env.PAYOS_API_KEY || !env.PAYOS_CHECKSUM_KEY)
    return json({ ok: false, error: "Thanh toán chưa được cấu hình." }, 503);
  const existing = await db.prepare("SELECT order_code,status,checkout_url,expires_at FROM platform_subscription_orders WHERE user_id=? AND request_key=? LIMIT 1").bind(user.id, requestKey).first();
  if (existing) {
    if (existing.status === "pending" && existing.checkout_url) return json({ ok: true, orderCode: existing.order_code, checkoutUrl: existing.checkout_url, expiresAt: existing.expires_at });
    if (existing.status === "pending") return json({ ok: false, error: "Đơn đang được đối soát. Hãy xem lịch sử giao dịch; đừng tạo thêm đơn cho đến khi trạng thái cập nhật." }, 409);
    if (existing.status === "paid") return json({ ok: false, error: "Đơn này đã thanh toán. Tải lại trang để xem gói thành viên." }, 409);
    return json({ ok: false, error: "Đơn trước đã kết thúc. Hãy đóng cửa sổ rồi chọn gói lại." }, 409);
  }
  const now = nowSec();
  const expiresAt = now + 15 * 60;
  const sequence = await db.prepare("UPDATE platform_order_code_sequence SET next_order_code=next_order_code+1 WHERE sequence_id=1 RETURNING next_order_code-1 AS order_code").first();
  const orderCode = Number(sequence?.order_code);
  if (!Number.isSafeInteger(orderCode) || orderCode < 1) return json({ ok: false, error: "Chưa cấp được mã đơn thanh toán. Hãy thử lại sau." }, 503);
  const orderId = "o_" + randomToken(16);
  const amount = Number(plan.price_vnd);
  const desc = "FG" + randomToken(6).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  const returnUrl = "https://accounts.fgassets.id.vn/?payment=return&orderCode=" + orderCode;
  const cancelUrl = "https://accounts.fgassets.id.vn/?payment=cancel&orderCode=" + orderCode;
  await db.prepare("INSERT INTO platform_subscription_orders(order_id,request_key,order_code,user_id,plan_id,plan_name,duration_seconds,quota_bytes,speed_bytes_per_second,access_tier,max_concurrent,daily_download_limit,amount_vnd,terms_version,terms_accepted_at,status,provider,created_at,expires_at,paid_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'pending','payos',?,?,NULL,?)")
    .bind(orderId, requestKey, orderCode, user.id, planId, plan.name, plan.duration_seconds, plan.quota_bytes, plan.speed_bytes_per_second, plan.access_tier, plan.max_concurrent, plan.daily_download_limit, amount, TERMS_VERSION, now, now, expiresAt, now).run();
  const signedText = "amount=" + amount + "&cancelUrl=" + cancelUrl + "&description=" + desc + "&orderCode=" + orderCode + "&returnUrl=" + returnUrl;
  const signature = [...await hmac(signedText, env.PAYOS_CHECKSUM_KEY)].map(x => x.toString(16).padStart(2, "0")).join("");
  let response;
  try {
    response = await fetch("https://api-merchant.payos.vn/v2/payment-requests", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-client-id": env.PAYOS_CLIENT_ID, "x-api-key": env.PAYOS_API_KEY },
      body: JSON.stringify({
        orderCode, amount, description: desc, cancelUrl, returnUrl, signature,
        expiredAt: expiresAt,
        items: [{ name: String(plan.name).slice(0, 80), quantity: 1, price: amount }]
      })
    });
  } catch {
    return json({ ok: false, error: "Chưa nhận được phản hồi cuối từ cổng thanh toán. Đơn đang chờ đối soát; đừng tạo đơn mới ngay." }, 502);
  }
  const result = await response.json().catch(() => ({}));
  const checkoutUrl = trustedPayosCheckoutUrl(result.data?.checkoutUrl);
  if (!response.ok || result.code !== "00" || !checkoutUrl) {
    if (result.code && String(result.code) !== "00") {
      await db.prepare("UPDATE platform_subscription_orders SET status='failed',updated_at=? WHERE order_id=? AND status='pending'").bind(nowSec(), orderId).run();
      return json({ ok: false, error: "PayOS từ chối tạo đơn. Bạn chưa bị trừ tiền." }, 502);
    }
    return json({ ok: false, error: "PayOS chưa xác nhận kết quả tạo đơn. Hãy kiểm tra lịch sử giao dịch trước khi thử lại." }, 502);
  }
  await db.prepare("UPDATE platform_subscription_orders SET provider_link_id=?,checkout_url=?,updated_at=? WHERE order_id=? AND status='pending'")
    .bind(String(result.data.paymentLinkId || ""), checkoutUrl, nowSec(), orderId).run();
  return json({ ok: true, orderCode, checkoutUrl, expiresAt });
}
async function paymentWebhook(request, env) {
  const db = dbFor(env);
  if (!db || !env.PAYOS_CHECKSUM_KEY) return json({ ok: false }, 503);
  const body = await readBody(request, 32768);
  if (body.error) return json({ ok: false }, body.status);
  const event = body.value;
  if (!event || !event.data || typeof event.signature !== "string") return json({ ok: false }, 400);
  let expected;
  try { expected = await payosSignature(event.data, env.PAYOS_CHECKSUM_KEY); } catch { return json({ ok: false }, 400); }
  if (!constantEqual(expected.toLowerCase(), event.signature.toLowerCase())) return json({ ok: false }, 400);
  const orderCode = Number(event.data.orderCode);
  const amount = Number(event.data.amount);
  if (!Number.isSafeInteger(orderCode) || !Number.isSafeInteger(amount) || amount <= 0) return json({ ok: false }, 400);
  const now = nowSec();
  const providerRef = cleanText(event.data.reference || event.data.paymentLinkId || ("payos-" + orderCode), 120);
  const order = await db.prepare("SELECT order_id,user_id,amount_vnd,status FROM platform_subscription_orders WHERE order_code=? LIMIT 1").bind(orderCode).first();
  if (!order || Number(order.amount_vnd) !== amount) {
    await db.prepare("INSERT OR IGNORE INTO platform_subscription_webhook_receipts(receipt_id,order_code,provider_reference,signature_valid,matched_order_id,outcome,received_at) VALUES(?,?,?,1,?,'ignored',?)")
      .bind("w_" + randomToken(12), orderCode, providerRef, order?.order_id || null, now).run();
    return json({ ok: true, ignored: true });
  }
  if (event.success !== true || String(event.code) !== "00" || String(event.data.code || "") !== "00") {
    await db.prepare("INSERT OR IGNORE INTO platform_subscription_webhook_receipts(receipt_id,order_code,provider_reference,signature_valid,matched_order_id,outcome,received_at) VALUES(?,?,?,1,?,'ignored',?)")
      .bind("w_" + randomToken(12), orderCode, providerRef, order.order_id, now).run();
    return json({ ok: true, ignored: true });
  }
  const transactionId = "t_" + randomToken(16);
  const subscriptionId = "s_" + randomToken(16);
  try {
    await db.batch([
      db.prepare("UPDATE platform_subscription_orders SET status='paid',provider_reference=?,paid_at=?,updated_at=? WHERE order_code=? AND amount_vnd=? AND status IN ('pending','expired')").bind(providerRef, now, now, orderCode, amount),
      db.prepare("INSERT OR IGNORE INTO platform_subscription_transactions(transaction_id,order_id,user_id,kind,amount_vnd,provider_reference,created_at,note) SELECT ?,order_id,user_id,'payment',amount_vnd,?, ?, 'Thanh toán PayOS đã xác minh' FROM platform_subscription_orders WHERE order_code=? AND status='paid' AND amount_vnd=?").bind(transactionId, providerRef, now, orderCode, amount),
      db.prepare("WITH pending AS (SELECT o.user_id,o.plan_id,o.order_id,o.plan_name,o.quota_bytes,o.duration_seconds,o.speed_bytes_per_second,o.access_tier,o.max_concurrent,o.daily_download_limit,MAX(?,COALESCE((SELECT MAX(s.ends_at) FROM platform_subscriptions s WHERE s.user_id=o.user_id AND s.status IN ('active','scheduled') AND s.ends_at>? ),?)) AS starts_at FROM platform_subscription_orders o WHERE o.order_code=? AND o.status='paid' AND o.amount_vnd=?) INSERT OR IGNORE INTO platform_subscriptions(subscription_id,user_id,plan_id,order_id,plan_name,status,starts_at,ends_at,quota_bytes,used_bytes,speed_bytes_per_second,access_tier,max_concurrent,daily_download_limit,created_at,revoked_at) SELECT ?,user_id,plan_id,order_id,plan_name,CASE WHEN starts_at>? THEN 'scheduled' ELSE 'active' END,starts_at,starts_at+duration_seconds,quota_bytes,0,speed_bytes_per_second,access_tier,max_concurrent,daily_download_limit,?,NULL FROM pending").bind(now, now, now, orderCode, amount, subscriptionId, now, now),
      db.prepare("INSERT OR IGNORE INTO platform_subscription_webhook_receipts(receipt_id,order_code,provider_reference,signature_valid,matched_order_id,outcome,received_at) VALUES(?,?,?,1,?,'processed',?)").bind("w_" + randomToken(12), orderCode, providerRef, order.order_id, now)
    ]);
  } catch (error) {
    return json({ ok: false, error: "Không ghi nhận được giao dịch an toàn." }, 503);
  }
  return json({ ok: true });
}
async function userOrders(db, userId) {
  const rows = await db.prepare("SELECT o.order_code,o.plan_id,o.plan_name,o.amount_vnd,o.status,o.created_at,o.paid_at,o.expires_at FROM platform_subscription_orders o WHERE o.user_id=? ORDER BY o.created_at DESC LIMIT 30")
    .bind(userId).all();
  return rows.results || [];
}
function adminAuditStatement(db, actor, action, targetType, targetId, reason, metadata = {}) {
  return db.prepare("INSERT INTO platform_admin_audit(audit_id,actor_user_id,action,target_type,target_id,reason,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?)")
    .bind("a_" + randomToken(12), actor.id, action, targetType, String(targetId || ""), cleanText(reason, 500), JSON.stringify(metadata), nowSec());
}
async function adminRoute(request, env, user, path) {
  const db = dbFor(env);
  if (!user?.isAdmin) return json({ ok: false, error: "Không có quyền quản trị." }, 403);
  if (request.method === "GET" && path === "/admin/overview") {
    const [users, active, paid, refunds, orders, downloads, bytes] = await Promise.all([
      db.prepare("SELECT COUNT(*) AS n FROM platform_users WHERE status='active'").first(),
      db.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM platform_subscriptions WHERE status IN ('active','scheduled') AND starts_at<=? AND ends_at>?").bind(nowSec(), nowSec()).first(),
      db.prepare("SELECT COALESCE(SUM(amount_vnd),0) AS n FROM platform_subscription_transactions WHERE kind='payment'").first(),
      db.prepare("SELECT COALESCE(SUM(amount_vnd),0) AS n FROM platform_subscription_transactions WHERE kind='refund'").first(),
      db.prepare("SELECT COUNT(*) AS n FROM platform_subscription_orders WHERE status='pending'").first(),
      db.prepare("SELECT COUNT(*) AS n FROM platform_download_events WHERE outcome='complete'").first(),
      db.prepare("SELECT COALESCE(SUM(bytes_sent),0) AS n FROM platform_download_events WHERE finished_at IS NOT NULL").first()
    ]);
    return json({ ok: true, stats: { users: users?.n || 0, activeMembers: active?.n || 0, grossRevenueVnd: paid?.n || 0, refundsVnd: refunds?.n || 0, revenueVnd: Number(paid?.n || 0) - Number(refunds?.n || 0), pendingOrders: orders?.n || 0, downloadCount: downloads?.n || 0, bytesSent: bytes?.n || 0 } });
  }
  if (request.method === "GET" && path === "/admin/plans") {
    const result = await db.prepare("SELECT * FROM platform_subscription_plans ORDER BY display_order").all();
    return json({ ok: true, plans: result.results || [] });
  }
  const planMatch = path.match(/^\/admin\/plans\/([a-z0-9_-]{2,32})$/);
  if (request.method === "POST" && planMatch) {
    const parsed = await readBody(request, 4096);
    if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
    const v = parsed.value;
    const name = cleanText(v.name, 60);
    const description = cleanText(v.description, 240);
    const durationDays = Number(v.durationDays);
    const durationSeconds = durationDays * 86400;
    const price = Number(v.priceVnd);
    const quota = Number(v.quotaBytes);
    const speed = Number(v.speedBytesPerSecond);
    const tier = Number(v.accessTier);
    const parallel = Number(v.maxConcurrent);
    const dailyLimit = Number(v.dailyDownloadLimit);
    if (name.length < 2 || !description || !Number.isInteger(durationDays) || durationDays < 1 || durationDays > 365 ||
        !cleanText(v.reason, 500) || !Number.isSafeInteger(price) || price < 1000 || price > 100000000 ||
        !Number.isSafeInteger(quota) || quota < 1 || quota > 1024 ** 4 ||
        !Number.isSafeInteger(speed) || speed < 128 * 1024 || speed > 512 * 1024 * 1024 ||
        !Number.isInteger(tier) || tier < 1 || tier > 4 || !Number.isInteger(parallel) || parallel < 1 || parallel > 8 ||
        !Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100)
      return json({ ok: false, error: "Tên, thời hạn, giá hoặc giới hạn gói chưa hợp lệ; hãy kiểm tra các trường và nhập lý do." }, 400);
    if (v.enabled === true) {
      const eligible = await db.prepare("SELECT COUNT(*) AS n FROM platform_assets WHERE catalog_visible=1 AND distribution_status='allowed' AND required_tier<=?").bind(tier).first();
      if (!Number(eligible?.n || 0)) return json({ ok: false, error: "Chưa thể mở gói: cần có ít nhất một tài nguyên đã xác minh quyền phân phối trong phạm vi hạng này." }, 409);
    }
    const exists = await db.prepare("SELECT 1 AS yes FROM platform_subscription_plans WHERE plan_id=?").bind(planMatch[1]).first();
    if (!exists) return json({ ok: false, error: "Không tìm thấy gói." }, 404);
    await db.batch([
      db.prepare("UPDATE platform_subscription_plans SET name=?,description=?,duration_seconds=?,price_vnd=?,quota_bytes=?,speed_bytes_per_second=?,access_tier=?,max_concurrent=?,daily_download_limit=?,enabled=?,updated_at=? WHERE plan_id=?")
        .bind(name, description, durationSeconds, price, quota, speed, tier, parallel, dailyLimit, v.enabled === true ? 1 : 0, nowSec(), planMatch[1]),
      adminAuditStatement(db, user, "plan.updated", "plan", planMatch[1], v.reason, { name, description, durationSeconds, price, quota, speed, tier, parallel, dailyLimit, enabled: v.enabled === true })
    ]);
    return json({ ok: true });
  }
  if (request.method === "GET" && path === "/admin/assets") {
    const catalog = await getCatalogAssets(env);
    if (!Array.isArray(catalog) || !catalog.length) return json({ ok: false, error: "Chưa tải được danh mục tài nguyên. Hãy thử lại sau." }, 503);
    const now = nowSec();
    const inserts = [];
    for (const asset of Array.isArray(catalog) ? catalog : []) {
      const assetId = String(asset?.id || "");
      const size = Number(asset?.sizeBytes || 0);
      if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetId) || !Number.isSafeInteger(size) || size <= 0) continue;
      const category = categoryFromCatalog(asset);
      inserts.push(db.prepare("INSERT OR IGNORE INTO platform_assets(asset_id,category,required_tier,size_bytes,size_override,distribution_status,rights_reference,checked_by,checked_at,updated_at) VALUES(?,?,?,?,0, 'unverified','',NULL,NULL,?)")
        .bind(assetId, category, tierFromCategory(category), size, now));
    }
    if (inserts.length) await db.batch(inserts);
    const sizeUpdates = [];
    for (const asset of Array.isArray(catalog) ? catalog : []) {
      const assetId = String(asset?.id || "");
      const size = Number(asset?.sizeBytes || 0);
      if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetId) || !Number.isSafeInteger(size) || size <= 0) continue;
      sizeUpdates.push(db.prepare("UPDATE platform_assets SET size_bytes=?,updated_at=? WHERE asset_id=? AND size_override=0 AND size_bytes<>?")
        .bind(size, nowSec(), assetId, size));
    }
    if (sizeUpdates.length) await db.batch(sizeUpdates);
    const result = await db.prepare("SELECT * FROM platform_assets ORDER BY category,asset_id").all();
    const catalogById = new Map(catalog.map(asset => [String(asset?.id || ""), asset]));
    const assets = (result.results || []).map(row => {
      const item = catalogById.get(String(row.asset_id));
      return { ...row, catalog_name: cleanText(item?.name, 180), package_name: cleanText(item?.packageName, 180) };
    });
    return json({ ok: true, categories: ASSET_CATEGORIES, assets });
  }
  const assetMatch = path.match(/^\/admin\/assets\/([0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/);
  if (request.method === "POST" && assetMatch) {
    const parsed = await readBody(request, 4096);
    if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
    const v = parsed.value;
    const category = cleanText(v.category, 40);
    const tier = Number(v.requiredTier);
    const sourcePriceVnd = Number(v.sourcePriceVnd);
    const valueRating = Number(v.valueRating);
    const rights = cleanText(v.rightsReference, 500);
    const status = String(v.distributionStatus || "");
    const catalogVisible = typeof v.catalogVisible === "boolean" ? (v.catalogVisible ? 1 : 0) : null;
    const autoSize = v.autoSize === true;
    const catalogAsset = autoSize ? await getCatalogAsset(env, assetMatch[1]) : null;
    const size = autoSize ? Number(catalogAsset?.sizeBytes || 0) : Number(v.sizeBytes);
    if (!ASSET_CATEGORIES.includes(category) || !Number.isInteger(tier) || tier < 1 || tier > 4 ||
        !Number.isSafeInteger(sourcePriceVnd) || sourcePriceVnd < 0 || sourcePriceVnd > 1000000000 ||
        !Number.isInteger(valueRating) || valueRating < 1 || valueRating > 5 ||
        !Number.isSafeInteger(size) || size <= 0 || !cleanText(v.reason, 500) ||
        (v.catalogVisible !== undefined && typeof v.catalogVisible !== "boolean") ||
        !["unverified", "allowed", "blocked"].includes(status))
      return json({ ok: false, error: "Cần chọn loại, hạng, dung lượng và lý do cập nhật hợp lệ." }, 400);
    const exists = await db.prepare("SELECT 1 AS yes FROM platform_assets WHERE asset_id=?").bind(assetMatch[1]).first();
    if (!exists) return json({ ok: false, error: "Không tìm thấy tài nguyên." }, 404);
    const now = nowSec();
    await db.batch([
      db.prepare("UPDATE platform_assets SET category=?,required_tier=?,size_bytes=?,size_override=?,distribution_status=?,rights_reference=?,source_price_vnd=?,value_rating=?,catalog_visible=COALESCE(?,catalog_visible),checked_by=?,checked_at=?,updated_at=? WHERE asset_id=?")
        .bind(category, tier, size, autoSize ? 0 : 1, status, rights, sourcePriceVnd, valueRating, catalogVisible, user.id, now, now, assetMatch[1]),
      adminAuditStatement(db, user, "asset.access.updated", "asset", assetMatch[1], v.reason, { category, tier, size, sourcePriceVnd, valueRating, autoSize, status, catalogVisible })
    ]);
    return json({ ok: true });
  }
  if (request.method === "GET" && path === "/admin/orders") {
    const result = await db.prepare("SELECT o.order_code,o.user_id,u.email,o.plan_id,p.name AS plan_name,o.amount_vnd,o.status,o.created_at,o.paid_at,o.provider_reference FROM platform_subscription_orders o JOIN platform_users u ON u.user_id=o.user_id LEFT JOIN platform_subscription_plans p ON p.plan_id=o.plan_id ORDER BY o.created_at DESC LIMIT 200").all();
    return json({ ok: true, orders: result.results || [] });
  }
  if (request.method === "GET" && path === "/admin/users") {
    const result = await db.prepare("SELECT user_id,email,display_name,status,created_at,updated_at FROM platform_users ORDER BY created_at DESC LIMIT 300").all();
    return json({ ok: true, users: result.results || [] });
  }
  const userMatch = path.match(/^\/admin\/users\/(u_[A-Za-z0-9_-]{8,40})$/);
  if (request.method === "POST" && userMatch) {
    const parsed = await readBody(request, 2048);
    if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
    const status = String(parsed.value.status || "");
    const reason = cleanText(parsed.value.reason, 500);
    if (!["active", "blocked"].includes(status) || !reason) return json({ ok: false, error: "Chọn trạng thái hợp lệ và ghi lý do." }, 400);
    if (userMatch[1] === user.id) return json({ ok: false, error: "Bạn không thể tự khóa tài khoản quản trị đang dùng." }, 409);
    const exists = await db.prepare("SELECT 1 AS yes FROM platform_users WHERE user_id=?").bind(userMatch[1]).first();
    if (!exists) return json({ ok: false, error: "Không tìm thấy tài khoản." }, 404);
    const now = nowSec();
    const changes = [db.prepare("UPDATE platform_users SET status=?,updated_at=? WHERE user_id=?").bind(status, now, userMatch[1])];
    if (status === "blocked") changes.push(db.prepare("UPDATE platform_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL").bind(now, userMatch[1]));
    changes.push(adminAuditStatement(db, user, "account.status.updated", "user", userMatch[1], reason, { status }));
    await db.batch(changes);
    return json({ ok: true });
  }
  if (request.method === "GET" && path === "/admin/transactions") {
    const result = await db.prepare("SELECT t.transaction_id,t.kind,t.amount_vnd,t.provider_reference,t.created_at,t.note,o.order_code,o.plan_id,p.name AS plan_name,u.email FROM platform_subscription_transactions t JOIN platform_subscription_orders o ON o.order_id=t.order_id JOIN platform_users u ON u.user_id=t.user_id LEFT JOIN platform_subscription_plans p ON p.plan_id=o.plan_id ORDER BY t.created_at DESC LIMIT 200").all();
    return json({ ok: true, transactions: result.results || [] });
  }
  if (request.method === "POST" && path === "/admin/refunds") {
    const parsed = await readBody(request, 2048);
    if (parsed.error) return json({ ok: false, error: parsed.error }, parsed.status);
    const orderCode = Number(parsed.value.orderCode);
    const reference = cleanText(parsed.value.providerReference, 120);
    const reason = cleanText(parsed.value.reason, 500);
    if (!Number.isSafeInteger(orderCode) || orderCode <= 0 || !reference || !reason)
      return json({ ok: false, error: "Cần nhập mã đơn, mã đối soát hoàn tiền và lý do." }, 400);
    const order = await db.prepare("SELECT order_id,status FROM platform_subscription_orders WHERE order_code=? LIMIT 1").bind(orderCode).first();
    if (!order) return json({ ok: false, error: "Không tìm thấy đơn hàng." }, 404);
    if (order.status !== "paid") return json({ ok: false, error: "Chỉ ghi nhận hoàn tiền cho đơn đã thanh toán và chưa hoàn." }, 409);
    const now = nowSec();
    try {
      await db.batch([
        db.prepare("INSERT INTO platform_subscription_transactions(transaction_id,order_id,user_id,kind,amount_vnd,provider_reference,created_at,note) SELECT ?,order_id,user_id,'refund',amount_vnd,?,?,? FROM platform_subscription_orders WHERE order_code=? AND status='paid'")
          .bind("t_" + randomToken(16), reference, now, "Hoàn tiền đã xử lý trên PayOS", orderCode),
        db.prepare("UPDATE platform_subscription_orders SET status='refunded',updated_at=? WHERE order_code=? AND status='paid'").bind(now, orderCode),
        db.prepare("UPDATE platform_subscriptions SET status='revoked',revoked_at=? WHERE order_id=? AND status IN ('active','scheduled')").bind(now, order.order_id),
        adminAuditStatement(db, user, "payment.refund.recorded", "order", orderCode, reason, { providerReference: reference })
      ]);
    } catch {
      return json({ ok: false, error: "Không ghi được hoàn tiền. Kiểm tra mã đối soát hoặc đơn có thể đã được xử lý." }, 409);
    }
    return json({ ok: true });
  }
  if (request.method === "GET" && path === "/admin/daily") {
    const result = await db.prepare("SELECT day,paid_order_count,gross_revenue_vnd,refund_count,refunds_vnd,download_count,bytes_sent FROM platform_daily_metrics ORDER BY day DESC LIMIT 30").all();
    return json({ ok: true, days: result.results || [] });
  }
  if (request.method === "GET" && path === "/admin/webhooks") {
    const result = await db.prepare("SELECT r.order_code,r.provider_reference,r.outcome,r.received_at,o.user_id,u.email FROM platform_subscription_webhook_receipts r LEFT JOIN platform_subscription_orders o ON o.order_id=r.matched_order_id LEFT JOIN platform_users u ON u.user_id=o.user_id WHERE r.outcome='ignored' ORDER BY r.received_at DESC LIMIT 100").all();
    return json({ ok: true, receipts: result.results || [] });
  }
  if (request.method === "GET" && path === "/admin/audit") {
    const result = await db.prepare("SELECT a.action,a.target_type,a.target_id,a.reason,a.metadata_json,a.created_at,u.email AS actor_email FROM platform_admin_audit a JOIN platform_users u ON u.user_id=a.actor_user_id ORDER BY a.created_at DESC LIMIT 200").all();
    return json({ ok: true, entries: result.results || [] });
  }
  return json({ ok: false, error: "Không tìm thấy chức năng quản trị." }, 404);
}
export async function consumeSubscriptionDownloadTicket(db, token, assetId) {
  if (!db?.prepare || !token || String(token).length > 160) return null;
  const hash = await sha256(token);
  const now = nowSec();
  const day = vietnamDayBounds(now);
  const downloadId = "d_" + randomToken(12);
  try {
    await db.batch([
      db.prepare("UPDATE platform_download_tickets SET used_at=?,download_id=? WHERE ticket_hash=? AND asset_id=? AND used_at IS NULL AND expires_at>? AND EXISTS(SELECT 1 FROM platform_subscriptions s JOIN platform_assets a ON a.asset_id=platform_download_tickets.asset_id WHERE s.subscription_id=platform_download_tickets.subscription_id AND s.user_id=platform_download_tickets.user_id AND s.status IN ('active','scheduled') AND s.starts_at<=? AND s.ends_at>? AND s.access_tier>=a.required_tier AND a.catalog_visible=1 AND a.distribution_status='allowed' AND s.used_bytes+COALESCE((SELECT SUM(d.reserved_bytes) FROM platform_active_downloads d WHERE d.subscription_id=s.subscription_id AND d.expires_at>?),0)+a.size_bytes<=s.quota_bytes AND (SELECT COUNT(*) FROM platform_active_downloads d WHERE d.subscription_id=s.subscription_id AND d.expires_at>?)<s.max_concurrent AND (SELECT COUNT(*) FROM platform_download_events e WHERE e.subscription_id=s.subscription_id AND e.started_at>=? AND e.started_at<? AND (e.outcome='active' OR e.bytes_sent>0))<s.daily_download_limit)").bind(now, downloadId, hash, String(assetId), now, now, now, now, now, day.start, day.end),
      db.prepare("INSERT OR IGNORE INTO platform_download_events(download_id,user_id,subscription_id,asset_id,bytes_sent,started_at,finished_at,outcome) SELECT ?,user_id,subscription_id,asset_id,0,?,NULL,'active' FROM platform_download_tickets WHERE ticket_hash=? AND download_id=?").bind(downloadId, now, hash, downloadId),
      db.prepare("INSERT INTO platform_active_downloads(download_id,user_id,subscription_id,reserved_bytes,expires_at) SELECT ?,t.user_id,t.subscription_id,a.size_bytes,? FROM platform_download_tickets t JOIN platform_assets a ON a.asset_id=t.asset_id WHERE t.ticket_hash=? AND t.download_id=?").bind(downloadId, now + 2 * 60 * 60, hash, downloadId)
    ]);
  } catch {
    return null;
  }
  const row = await db.prepare("SELECT t.user_id,t.subscription_id,s.speed_bytes_per_second,s.max_concurrent,a.size_bytes FROM platform_download_tickets t JOIN platform_subscriptions s ON s.subscription_id=t.subscription_id JOIN platform_assets a ON a.asset_id=t.asset_id WHERE t.ticket_hash=? AND t.download_id=? AND t.used_at=?")
    .bind(hash, downloadId, now).first();
  return row ? { ...row, downloadId } : null;
}
export async function finishSubscriptionDownload(db, access, bytesSent, outcome) {
  if (!db?.prepare || !access?.downloadId) return;
  const bytes = Math.max(0, Math.min(Number(access.size_bytes) || Number.MAX_SAFE_INTEGER, Math.floor(Number(bytesSent) || 0)));
  const now = nowSec();
  await db.batch([
    db.prepare("UPDATE platform_subscriptions SET used_bytes=MIN(quota_bytes,used_bytes+?) WHERE subscription_id=(SELECT d.subscription_id FROM platform_active_downloads d JOIN platform_download_events e ON e.download_id=d.download_id WHERE d.download_id=? AND e.outcome='active')").bind(bytes, access.downloadId),
    db.prepare("UPDATE platform_download_events SET bytes_sent=?,finished_at=?,outcome=? WHERE download_id=? AND outcome='active'").bind(bytes, now, cleanText(outcome, 24), access.downloadId),
    db.prepare("DELETE FROM platform_active_downloads WHERE download_id=?").bind(access.downloadId)
  ]);
}
export async function recordSubscriptionDownloadProgress(db, access, bytesSent) {
  if (!db?.prepare || !access?.downloadId) return;
  const bytes = Math.max(0, Math.min(Number(access.size_bytes) || Number.MAX_SAFE_INTEGER, Math.floor(Number(bytesSent) || 0)));
  const expiresAt = nowSec() + 2 * 60 * 60;
  await db.batch([
    db.prepare("UPDATE platform_download_events SET bytes_sent=MAX(bytes_sent,?) WHERE download_id=? AND outcome='active' AND EXISTS(SELECT 1 FROM platform_active_downloads WHERE download_id=?)").bind(bytes, access.downloadId, access.downloadId),
    db.prepare("UPDATE platform_active_downloads SET expires_at=? WHERE download_id=? AND EXISTS(SELECT 1 FROM platform_download_events WHERE download_id=? AND outcome='active')").bind(expiresAt, access.downloadId, access.downloadId)
  ]);
}
export async function cleanupPlatformRecords(env) {
  const db = dbFor(env);
  if (!db) return 0;
  const now = nowSec();
  const result = await db.batch([
    db.prepare("UPDATE platform_subscription_orders SET status='expired',updated_at=? WHERE status='pending' AND expires_at<=?").bind(now, now),
    db.prepare("UPDATE platform_subscriptions SET status='expired' WHERE status IN ('active','scheduled') AND ends_at<=?").bind(now),
    db.prepare("UPDATE platform_subscriptions SET status='active' WHERE status='scheduled' AND starts_at<=? AND ends_at>?").bind(now, now),
    db.prepare("UPDATE platform_subscriptions SET used_bytes=MIN(quota_bytes,used_bytes+COALESCE((SELECT SUM(MIN(e.bytes_sent,d.reserved_bytes)) FROM platform_active_downloads d JOIN platform_download_events e ON e.download_id=d.download_id WHERE d.subscription_id=platform_subscriptions.subscription_id AND d.expires_at<=? AND e.outcome='active'),0)) WHERE EXISTS(SELECT 1 FROM platform_active_downloads d JOIN platform_download_events e ON e.download_id=d.download_id WHERE d.subscription_id=platform_subscriptions.subscription_id AND d.expires_at<=? AND e.outcome='active')").bind(now, now),
    db.prepare("UPDATE platform_download_events SET finished_at=?,outcome='failed' WHERE outcome='active' AND EXISTS(SELECT 1 FROM platform_active_downloads d WHERE d.download_id=platform_download_events.download_id AND d.expires_at<=?)").bind(now, now),
    db.prepare("DELETE FROM platform_active_downloads WHERE expires_at<=? OR download_id IN (SELECT download_id FROM platform_download_events WHERE outcome<>'active')").bind(now),
    db.prepare("DELETE FROM platform_download_tickets WHERE expires_at<? OR (used_at IS NOT NULL AND used_at<?)").bind(now - 7 * 86400, now - 7 * 86400),
    db.prepare("DELETE FROM platform_download_events WHERE outcome<>'active' AND started_at<?").bind(now - 180 * 86400),
    db.prepare("DELETE FROM platform_sessions WHERE expires_at<? OR (revoked_at IS NOT NULL AND revoked_at<?)").bind(now - 30 * 86400, now - 30 * 86400),
    db.prepare("DELETE FROM platform_rate_limits WHERE expires_at<?").bind(now)
  ]);
  return result.reduce((sum, item) => sum + Number(item?.meta?.changes || 0), 0);
}
export function throttleBody(body, bytesPerSecond, finish, maxBytes, progress = async () => {}) {
  if (!body) {
    Promise.resolve(finish(0, "complete")).catch(() => {});
    return body;
  }
  if (!Number.isFinite(Number(bytesPerSecond)) || Number(bytesPerSecond) <= 0) throw new TypeError("Download speed must be positive");
  const reader = body.getReader();
  const start = Date.now();
  const limit = Number.isSafeInteger(Number(maxBytes)) && Number(maxBytes) > 0 ? Number(maxBytes) : Number.MAX_SAFE_INTEGER;
  const progressEveryBytes = 8 * 1024 * 1024;
  let sent = 0;
  let checkpoint = 0;
  let finished = false;
  const done = async outcome => {
    if (finished) return;
    finished = true;
    try { await finish(sent, outcome); } catch {}
  };
  return new ReadableStream({
    async pull(controller) {
      try {
        const result = await reader.read();
        if (result.done) {
          controller.close();
          await done("complete");
          return;
        }
        let chunk = result.value;
        const remaining = limit - sent;
        const tooLarge = chunk.byteLength > remaining;
        if (tooLarge) chunk = chunk.subarray(0, Math.max(0, remaining));
        sent += chunk.byteLength;
        const due = start + (sent / Number(bytesPerSecond)) * 1000;
        const delay = due - Date.now();
        if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
        if (chunk.byteLength) controller.enqueue(chunk);
        if (sent - checkpoint >= progressEveryBytes) {
          checkpoint = sent;
          try { await progress(sent); } catch {}
        }
        if (tooLarge) {
          try { await reader.cancel("Tài nguyên vượt quá dung lượng đã xác minh."); } catch {}
          await done("failed");
          controller.error(new RangeError("Tệp vượt quá dung lượng đã xác minh."));
        }
      } catch (error) {
        await done("failed");
        controller.error(error);
      }
    },
    async cancel(reason) {
      try { await reader.cancel(reason); } catch {}
      await done("cancelled");
    }
  });
}
export async function platformRoute(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "OPTIONS") {
    if (!originAllowed(request)) return json({ ok: false }, 403);
    return withCors(new Response(null, { status: 204 }), request);
  }
  if (!path.startsWith(API + "/")) return json({ ok: false, error: "Không tìm thấy." }, 404);
  if (path === API + "/oauth/start" && request.method === "GET") return withCors(await oauthStart(request, env), request);
  if (path === API + "/oauth/callback" && request.method === "GET") return oauthCallback(request, env);
  if (path === API + "/payment/webhook" && request.method === "POST") return paymentWebhook(request, env);
  if (request.method !== "GET" && request.method !== "POST") return withCors(json({ ok: false, error: "Phương thức không hỗ trợ." }, 405), request);
  const db = dbFor(env);
  if (!db) return withCors(json({ ok: false, error: "Hệ thống tài khoản đang thiết lập." }, 503), request);
  if (request.method === "POST" && !requireOrigin(request)) return withCors(json({ ok: false, error: "Yêu cầu không hợp lệ." }, 403), request);
  if (request.method === "GET" && path === API + "/plans") {
    const result = await db.prepare("SELECT p.plan_id,p.name,p.description,p.duration_seconds,p.price_vnd,p.quota_bytes,p.speed_bytes_per_second,p.access_tier,p.max_concurrent,p.daily_download_limit,p.enabled,p.display_order,(SELECT COUNT(*) FROM platform_assets a WHERE a.catalog_visible=1 AND a.distribution_status='allowed' AND a.required_tier<=p.access_tier) AS available_assets FROM platform_subscription_plans p ORDER BY p.display_order").all();
    return withCors(json({ ok: true, plans: result.results || [] }), request);
  }
  if (request.method === "GET" && path === API + "/asset-catalog") {
    const bucket = await clientBucket(request, env, "asset-catalog");
    if (!await rateAllowed(db, bucket, 30, 60)) return withCors(json({ ok: false, error: "Bạn tải danh sách quá nhanh. Hãy thử lại sau." }, 429), request);
    try {
      const catalog = await getCatalogAssets(env);
      if (!Array.isArray(catalog) || !catalog.length) return withCors(json({ ok: false, error: "Danh sách tài nguyên chưa sẵn sàng." }, 503), request);
      const items = catalog.slice(0, 500).filter(item => /^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(String(item?.id || "")));
      if (!items.length) return withCors(json({ ok: true, assets: [] }), request);
      const ids = items.map(item => String(item.id));
      const rows = await db.prepare("SELECT asset_id,category,required_tier,size_bytes,size_override,distribution_status,catalog_visible FROM platform_assets WHERE asset_id IN (" + ids.map(() => "?").join(",") + ")")
        .bind(...ids).all();
      const saved = new Map((rows.results || []).map(row => [String(row.asset_id), row]));
      const sizeUpdates = [];
      const assets = items.map(item => {
        const id = String(item.id);
        const row = saved.get(id);
        if (row && Number(row.catalog_visible) === 0) return null;
        const syncedSize = Number(item.sizeBytes);
        if (row) {
          // The Sheet sync owns the file size unless an administrator explicitly
          // set a manual override. Reflect the latest Drive measurement here
          // without changing the administrator's tier or distribution decision.
          if (Number(row.size_override) !== 1 && Number.isSafeInteger(syncedSize) &&
              syncedSize > 0 && Number(row.size_bytes) !== syncedSize) {
            sizeUpdates.push(db.prepare(
              "UPDATE platform_assets SET size_bytes=?,updated_at=? WHERE asset_id=? AND size_override=0 AND size_bytes<>?"
            ).bind(syncedSize, nowSec(), id, syncedSize));
            return publicAsset({ ...row, size_bytes: syncedSize });
          }
          return publicAsset(row);
        }
        const category = categoryFromCatalog(item);
        return {
          id,
          category,
          requiredTier: tierFromCategory(category),
          sizeBytes: Number.isSafeInteger(syncedSize) && syncedSize > 0 ? syncedSize : 0,
          distributionStatus: "unverified"
        };
      });
      if (sizeUpdates.length) await db.batch(sizeUpdates);
      return withCors(json({ ok: true, assets: assets.filter(Boolean) }), request);
    } catch {
      return withCors(json({ ok: false, error: "Chưa lấy được hạng và dung lượng tài nguyên." }, 503), request);
    }
  }
  if (request.method === "GET" && path === API + "/me") {
    const user = await sessionUser(request, env);
    if (!user) return withCors(json({ ok: true, authenticated: false }), request);
    const now = nowSec();
    const day = vietnamDayBounds(now);
    const [subscription, orders, downloads] = await Promise.all([
      db.prepare("SELECT s.subscription_id,s.plan_id,s.plan_name,CASE WHEN s.starts_at<=? THEN 'active' ELSE 'scheduled' END AS status,s.starts_at,s.ends_at,s.quota_bytes,s.used_bytes,s.access_tier,s.speed_bytes_per_second,s.max_concurrent,s.daily_download_limit,(SELECT COUNT(*) FROM platform_download_events e WHERE e.subscription_id=s.subscription_id AND e.started_at>=? AND e.started_at<? AND (e.outcome='active' OR e.bytes_sent>0)) AS downloads_today,COALESCE((SELECT SUM(d.reserved_bytes) FROM platform_active_downloads d WHERE d.subscription_id=s.subscription_id AND d.expires_at>?),0) AS reserved_bytes FROM platform_subscriptions s WHERE s.user_id=? AND s.status IN ('active','scheduled') AND s.ends_at>? ORDER BY s.starts_at LIMIT 10").bind(now, day.start, day.end, now, user.id, now).all(),
      userOrders(db, user.id),
      db.prepare("SELECT asset_id,bytes_sent,started_at,finished_at,outcome FROM platform_download_events WHERE user_id=? ORDER BY started_at DESC LIMIT 20").bind(user.id).all()
    ]);
    return withCors(json({ ok: true, authenticated: true, user: { email: user.email, name: user.name, isAdmin: user.isAdmin }, subscriptions: subscription.results || [], orders, downloads: downloads.results || [] }), request);
  }
  if (request.method === "GET" && path === API + "/asset-access") {
    const assetId = cleanText(url.searchParams.get("assetId"), 32);
    if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(assetId)) return withCors(json({ ok: false, error: "Tài nguyên không hợp lệ." }, 400), request);
    const bucket = await clientBucket(request, env, "asset-access");
    if (!await rateAllowed(db, bucket, 60, 300)) return withCors(json({ ok: false, error: "Bạn gửi yêu cầu kiểm tra quá nhanh. Hãy thử lại sau." }, 429), request);
    return withCors(await assetAccess(request, env, assetId), request);
  }
  if (request.method === "GET" && path === API + "/membership") {
    const user = await sessionUser(request, env);
    if (!user) return withCors(json({ ok: true, authenticated: false }), request);
    const subscription = await activeSubscription(db, user.id);
    return withCors(json({ ok: true, authenticated: true, user: { email: user.email, name: user.name }, subscription: subscription ? {
      plan: subscription.plan_name, endsAt: subscription.ends_at, quotaBytes: subscription.quota_bytes,
      usedBytes: subscription.used_bytes, reservedBytes: subscription.reserved_bytes, remainingBytes: Math.max(0, Number(subscription.quota_bytes) - Number(subscription.used_bytes) - Number(subscription.reserved_bytes || 0)), accessTier: subscription.access_tier,
      speedBytesPerSecond: subscription.speed_bytes_per_second, maxConcurrent: subscription.max_concurrent,
      dailyDownloadLimit: subscription.daily_download_limit, downloadsToday: subscription.downloads_today
    } : null }), request);
  }
  if (request.method === "POST" && path === API + "/download-ticket") {
    const body = await readBody(request, 1024);
    if (body.error) return withCors(json({ ok: false, error: body.error }, body.status), request);
    const id = cleanText(body.value.assetId, 32);
    if (!/^(?:[0-9]{1,4}|a_[A-Za-z0-9_-]{8,32})$/.test(id)) return withCors(json({ ok: false, error: "Tài nguyên không hợp lệ." }, 400), request);
    return withCors(await newDownloadTicket(request, env, id), request);
  }
  if (request.method === "POST" && path === API + "/payment/orders") return withCors(await createPaymentOrder(request, env), request);
  if (request.method === "GET" && path === API + "/orders") {
    const user = await sessionUser(request, env);
    if (!user) return withCors(json({ ok: false, error: "Hãy đăng nhập." }, 401), request);
    return withCors(json({ ok: true, orders: await userOrders(db, user.id) }), request);
  }
  const user = await sessionUser(request, env);
  if (path.startsWith(API + "/admin/")) return withCors(await adminRoute(request, env, user, path.slice(API.length)), request);
  if (request.method === "POST" && path === API + "/logout") {
    const token = cookie(request, SESSION_COOKIE);
    if (token) await db.prepare("UPDATE platform_sessions SET revoked_at=? WHERE token_hash=? AND revoked_at IS NULL").bind(nowSec(), await sha256(token)).run();
    return withCors(json({ ok: true }, 200, { "Set-Cookie": SESSION_COOKIE + "=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax" }), request);
  }
  return withCors(json({ ok: false, error: "Không tìm thấy thao tác." }, 404), request);
}
