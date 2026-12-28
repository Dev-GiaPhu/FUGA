const PREFIX = "game-assets:v1:";
const ADMIN_COOKIE = "fg_assets_admin";
const DOWNLOAD_COOKIE = "fg_assets_download";
const DAY_SECONDS = 60 * 60 * 24;
const encoder = new TextEncoder();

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

function getStore(env) {
  return env.FG_CATALOG || null;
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
  const catalog = await response.json();
  if (!Array.isArray(catalog)) throw new Error("catalog unavailable");
  return catalog;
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

export async function gameAssetsRoute(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/game-assets/, "") || "/";
  const store = getStore(env);
  if (!store) return responseJson({ ok: false, error: "Kho lưu yêu cầu chưa được cấu hình" }, 503);

  try {
    if (request.method === "GET" && path === "/availability") {
      const catalog = await loadCatalog(env, url);
      const status = await Promise.all(catalog.map(async asset => ({
        id: asset.id,
        ready: Boolean(await readJson(store, PREFIX + "file:" + asset.id))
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
        return responseJson({ ok: false, error: "Hãy chọn asset và nhập email hợp lệ" }, 400);
      }
      if (!applicantName || !project || !["personal", "student", "commercial", "other"].includes(usage) || reason.length < 20) {
        return responseJson({ ok: false, error: "Vui lòng điền đủ tên, dự án, mục đích và lý do từ 20 ký tự" }, 400);
      }
      if (body.value.accepted !== true) return responseJson({ ok: false, error: "Bạn cần đồng ý với điều khoản sử dụng asset" }, 400);

      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const ipKey = await sha256Hex("ip:" + ip);
      const emailAssetKey = await sha256Hex("email:" + email + ":" + assetId);
      if (!await rateLimit(store, ipKey, 5, 60 * 60)) {
        return responseJson({ ok: false, error: "Bạn đã gửi nhiều yêu cầu. Hãy thử lại sau một giờ" }, 429);
      }
      if (!await rateLimit(store, emailAssetKey, 1, 12 * 60 * 60)) {
        return responseJson({ ok: false, error: "Email này đã gửi yêu cầu cho asset đó gần đây" }, 429);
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
      if (!candidate || candidate.length > 512 || !equalSecret(candidate, secret)) {
        return responseJson({ ok: false, error: "Mã quản trị không đúng" }, 401);
      }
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

      if (request.method === "POST" && path === "/admin/files/import") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const body = await readBody(request, 20000);
        if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
        const entries = body.value.entries;
        if (!Array.isArray(entries) || entries.length < 1 || entries.length > 200) {
          return responseJson({ ok: false, error: "Danh sách nhập phải có từ 1 đến 200 file" }, 400);
        }
        const catalog = await loadCatalog(env, url);
        const knownIds = new Set(catalog.map(asset => asset.id));
        const seen = new Set();
        const normalized = [];
        for (const entry of entries) {
          const assetId = String(entry?.assetId || "");
          const fileId = parseDriveFileId(entry?.fileId || entry?.driveLink || "");
          if (!knownIds.has(assetId) || !fileId || seen.has(assetId)) {
            return responseJson({ ok: false, error: "Danh sách nhập có asset trùng, không tồn tại hoặc file ID không hợp lệ" }, 400);
          }
          seen.add(assetId);
          normalized.push({ assetId, fileId });
        }
        const updatedAt = new Date().toISOString();
        await Promise.all(normalized.map(entry => writeJson(store, PREFIX + "file:" + entry.assetId, {
          fileId: entry.fileId,
          updatedAt
        })));
        return responseJson({ ok: true, configured: normalized.length });
      }

      const fileMatch = path.match(/^\/admin\/files\/([0-9]{1,4})$/);
      if (request.method === "POST" && fileMatch) {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const body = await readBody(request, 2048);
        if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
        const catalog = await loadCatalog(env, url);
        const asset = catalog.find(item => item.id === fileMatch[1]);
        const fileId = parseDriveFileId(body.value.driveLink);
        if (!asset || !fileId) return responseJson({ ok: false, error: "Asset hoặc liên kết Google Drive không hợp lệ" }, 400);
        await writeJson(store, PREFIX + "file:" + asset.id, { fileId, updatedAt: new Date().toISOString() });
        return responseJson({ ok: true, id: asset.id, configured: true });
      }

      const decisionMatch = path.match(/^\/admin\/requests\/([A-Za-z0-9_-]{8,64})\/(approve|reject|revoke)$/);
      if (decisionMatch && request.method === "POST") {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const requestId = decisionMatch[1];
        const action = decisionMatch[2];
        const requestKey = PREFIX + "request:" + requestId;
        const record = await readJson(store, requestKey);
        if (!record) return responseJson({ ok: false, error: "Không tìm thấy đơn" }, 404);

        if (action === "approve") {
          const file = await readJson(store, PREFIX + "file:" + record.assetId);
          if (!file) return responseJson({ ok: false, error: "Hãy cấu hình file tải cho asset trước khi duyệt" }, 409);
          if (record.grantHash) await store.delete(PREFIX + "grant:" + record.grantHash);
          const password = randomToken(24);
          const grantHash = await sha256Hex(password);
          const expiresAt = new Date(Date.now() + DAY_SECONDS * 1000).toISOString();
          await writeJson(store, PREFIX + "grant:" + grantHash, {
            requestId,
            assetId: record.assetId,
            email: record.email,
            expiresAt,
            revokedAt: null
          }, DAY_SECONDS);
          const updated = { ...record, status: "approved", grantHash, expiresAt, updatedAt: new Date().toISOString() };
          await writeJson(store, requestKey, updated, 180 * DAY_SECONDS);
          return responseJson({ ok: true, request: publicRequest(updated), password, expiresAt });
        }

        if (record.grantHash) await store.delete(PREFIX + "grant:" + record.grantHash);
        const updated = {
          ...record,
          status: action === "revoke" ? "revoked" : "rejected",
          grantHash: "",
          expiresAt: null,
          updatedAt: new Date().toISOString()
        };
        await writeJson(store, requestKey, updated, 180 * DAY_SECONDS);
        return responseJson({ ok: true, request: publicRequest(updated) });
      }

      const deleteMatch = path.match(/^\/admin\/requests\/([A-Za-z0-9_-]{8,64})$/);
      if (request.method === "DELETE" && deleteMatch) {
        if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
        const requestKey = PREFIX + "request:" + deleteMatch[1];
        const record = await readJson(store, requestKey);
        if (!record) return responseJson({ ok: false, error: "Không tìm thấy đơn" }, 404);
        if (record.grantHash) await store.delete(PREFIX + "grant:" + record.grantHash);
        await store.delete(requestKey);
        return responseJson({ ok: true });
      }
      return responseJson({ ok: false, error: "Không tìm thấy thao tác quản trị" }, 404);
    }

    if (request.method === "POST" && path === "/download-ticket") {
      if (!sameOrigin(request, url)) return responseJson({ ok: false, error: "Yêu cầu không hợp lệ" }, 403);
      const body = await readBody(request, 2048);
      if (body.error) return responseJson({ ok: false, error: body.error }, body.status);
      const assetId = String(body.value.assetId || "");
      const email = cleanText(body.value.email, 254).toLowerCase();
      const password = String(body.value.password || "");
      if (!/^[0-9]{1,4}$/.test(assetId) || !email || password.length < 20 || password.length > 100) {
        return responseJson({ ok: false, error: "Email hoặc mã tải xuống không hợp lệ" }, 400);
      }
      const grantHash = await sha256Hex(password);
      const grant = await readJson(store, PREFIX + "grant:" + grantHash);
      const grantExpiry = Date.parse(grant?.expiresAt || "");
      if (!grant || grant.revokedAt || grant.assetId !== assetId || grant.email !== email || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now()) {
        return responseJson({ ok: false, error: "Mã không hợp lệ, đã hết hạn hoặc đã bị thu hồi" }, 403);
      }
      const file = await readJson(store, PREFIX + "file:" + assetId);
      if (!file) return responseJson({ ok: false, error: "File tải xuống hiện chưa sẵn sàng" }, 404);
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

    const downloadMatch = path.match(/^\/download\/([0-9]{1,4})$/);
    if (request.method === "GET" && downloadMatch) {
      const assetId = downloadMatch[1];
      const ticket = cookieValue(request, DOWNLOAD_COOKIE);
      if (!ticket || ticket.length > 128) return responseJson({ ok: false, error: "Hãy xác thực mã tải xuống trước" }, 401);
      const ticketHash = await sha256Hex(ticket);
      const ticketRecord = await readJson(store, PREFIX + "ticket:" + ticketHash);
      if (!ticketRecord || ticketRecord.assetId !== assetId || !Number.isFinite(Number(ticketRecord.expiresAt)) || Number(ticketRecord.expiresAt) <= Date.now()) {
        return responseJson({ ok: false, error: "Phiên tải xuống đã hết hạn" }, 401);
      }
      const grant = await readJson(store, PREFIX + "grant:" + ticketRecord.grantHash);
      const grantExpiry = Date.parse(grant?.expiresAt || "");
      if (!grant || grant.revokedAt || grant.assetId !== assetId || !Number.isFinite(grantExpiry) || grantExpiry <= Date.now()) {
        return responseJson({ ok: false, error: "Quyền tải xuống đã hết hạn hoặc bị thu hồi" }, 403);
      }
      const file = await readJson(store, PREFIX + "file:" + assetId);
      if (!file) return responseJson({ ok: false, error: "File tải xuống hiện chưa sẵn sàng" }, 404);
      const catalog = await loadCatalog(env, url);
      const asset = catalog.find(item => item.id === assetId);
      if (!asset) return responseJson({ ok: false, error: "Không tìm thấy asset" }, 404);

      const upstreamHeaders = new Headers();
      const range = request.headers.get("Range");
      if (range) upstreamHeaders.set("Range", range);
      const upstream = await fetch("https://drive.google.com/uc?export=download&id=" + encodeURIComponent(file.fileId), {
        method: "GET",
        headers: upstreamHeaders,
        redirect: "follow"
      });
      const upstreamType = String(upstream.headers.get("Content-Type") || "").toLowerCase();
      if (!upstream.ok || upstreamType.includes("text/html") || !upstream.body) {
        return responseJson({ ok: false, error: "Không thể truy xuất file. Hãy kiểm tra quyền chia sẻ Google Drive trong trang quản trị." }, 502);
      }
      const headers = new Headers({
        "Content-Type": "application/octet-stream",
        "Content-Disposition": filenameHeader(asset.packageName),
        "Cache-Control": "private, no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Accept-Ranges": upstream.headers.get("Accept-Ranges") || "bytes"
      });
      for (const header of ["Content-Length", "Content-Range"]) {
        const value = upstream.headers.get(header);
        if (value) headers.set(header, value);
      }
      return new Response(upstream.body, { status: upstream.status === 206 ? 206 : 200, headers });
    }

    return responseJson({ ok: false, error: "Không tìm thấy API" }, 404);
  } catch {
    return responseJson({ ok: false, error: "Dịch vụ thư viện asset đang tạm thời không khả dụng" }, 503);
  }
}
