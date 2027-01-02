import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gameAssetsRoute } from "../src/game-assets.js";
import { checkDailyDownloadLimit, checkSubscriptionDownloadCapacity, googleConfigProblems, vietnamDayBounds } from "../src/platform.js";

function env() {
  return { FG_CATALOG: { async get() { return null; } } };
}

test("free request endpoints stay protected while member downloads remain available", async () => {
  const cases = [
    ["POST", "/api/game-assets/requests", 403],
    ["POST", "/api/game-assets/download-ticket", 403],
    ["GET", "/api/game-assets/admin/requests", 401],
    ["POST", "/api/game-assets/admin/requests/request_12345678/approve", 401],
    ["GET", "/api/game-assets/download/15", 401]
  ];
  for (const [method, path, expected] of cases) {
    const response = await gameAssetsRoute(new Request("https://assets.fgassets.id.vn" + path, { method }), env());
    assert.equal(response.status, expected, method + " " + path);
  }
});

test("a download reservation includes earlier bytes and the new download", () => {
  const result = checkSubscriptionDownloadCapacity({
    usedBytes: 2 * 1024 * 1024,
    reservedBytes: 1 * 1024 * 1024,
    sizeBytes: 3 * 1024 * 1024,
    quotaBytes: 6 * 1024 * 1024,
    activeCount: 0,
    maxConcurrent: 1
  });
  assert.deepEqual(result, { ok: true, remainingBytes: 0 });
});

test("downloading the same asset again consumes quota again", () => {
  const result = checkSubscriptionDownloadCapacity({
    usedBytes: 6 * 1024 * 1024,
    reservedBytes: 0,
    sizeBytes: 1,
    quotaBytes: 6 * 1024 * 1024,
    activeCount: 0,
    maxConcurrent: 1
  });
  assert.deepEqual(result, { ok: false, reason: "quota_exceeded" });
});

test("simultaneous downloads stop at the plan limit", () => {
  const result = checkSubscriptionDownloadCapacity({
    usedBytes: 0,
    reservedBytes: 0,
    sizeBytes: 100,
    quotaBytes: 1000,
    activeCount: 2,
    maxConcurrent: 2
  });
  assert.deepEqual(result, { ok: false, reason: "concurrency_limit" });
});

test("daily transfer caps reject the next download and accept it after reset", () => {
  assert.deepEqual(checkDailyDownloadLimit({ downloadsToday: 1, dailyDownloadLimit: 1 }), {
    ok: false, reason: "daily_limit", remaining: 0
  });
  assert.deepEqual(checkDailyDownloadLimit({ downloadsToday: 2, dailyDownloadLimit: 3 }), {
    ok: true, remaining: 1
  });
  assert.deepEqual(checkDailyDownloadLimit({ downloadsToday: 0, dailyDownloadLimit: 0 }), {
    ok: false, reason: "invalid_limits", remaining: 0
  });
});

test("daily caps reset on Vietnam midnight", () => {
  const beforeMidnight = Date.parse("2027-01-01T16:59:59Z") / 1000;
  assert.deepEqual(vietnamDayBounds(beforeMidnight), {
    start: Date.parse("2026-12-31T17:00:00Z") / 1000,
    end: Date.parse("2027-01-01T17:00:00Z") / 1000
  });
  const atMidnight = Date.parse("2027-01-01T17:00:00Z") / 1000;
  assert.deepEqual(vietnamDayBounds(atMidnight), {
    start: atMidnight,
    end: atMidnight + 86400
  });
});

test("OAuth setup errors name missing settings but never return secret values", () => {
  assert.deepEqual(googleConfigProblems({}), [
    "GOOGLE_OAUTH_CLIENT_ID",
    "GOOGLE_OAUTH_CLIENT_SECRET",
    "FG_PLATFORM_SECRET hoặc GOOGLE_OAUTH_CLIENT_SECRET (bí mật ứng dụng hợp lệ)"
  ]);
  assert.deepEqual(googleConfigProblems({
    GOOGLE_OAUTH_CLIENT_ID: "configured-client-id",
    GOOGLE_OAUTH_CLIENT_SECRET: "a-secret-that-is-long-enough"
  }), []);
});

test("public asset page restores the free request and one-time code flow", async () => {
  const html = await readFile(new URL("../public/game-assets/index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../public/game-assets/app.js", import.meta.url), "utf8");
  const worker = await readFile(new URL("../src/game-assets.js", import.meta.url), "utf8");
  assert.match(html, /Gửi đơn xin tải miễn phí/);
  assert.match(html, /id="request-form"/);
  assert.match(html, /id="request-success" class="request-success" hidden/);
  assert.match(app, /requestForm\.hidden = true/);
  assert.match(app, /requestSuccess\.hidden = false/);
  assert.match(html, /id="download-form"/);
  assert.match(html, /id="open-request-download"/);
  assert.match(app, /fetchJson\("\/requests"/);
  assert.match(app, /fetchJson\("\/download-ticket"/);
  assert.match(app, /Mã tải phải gồm đúng sáu chữ số/);
  assert.match(worker, /request\.method === "POST" && path === "\/requests"/);
  assert.match(worker, /request\.method === "POST" && path === "\/download-ticket"/);
  assert.match(html, /id="detail-tier"/);
  assert.match(html, /id="detail-size"/);
  assert.match(html, /class="download-box"/);
  assert.match(app, /asset-catalog/);
  assert.match(app, /const assetCount = document\.querySelector\("#asset-count"\);\s*if \(assetCount\) assetCount\.textContent/);
  assert.match(app, /dataset\.action = "download"/);
  assert.ok(app.includes('availability.textContent = ready ? "Đã đồng bộ tệp" : "Đang cập nhật tệp";'));
  assert.ok(app.includes('if (metadata.distributionStatus !== "allowed")'));
  assert.ok(app.includes('heading: "Chưa thể chọn gói"'));
  assert.ok(app.includes('button: "Chưa đủ thông tin"'));
  assert.ok(app.includes('accessCatalogState === "unavailable"'));
  assert.ok(app.includes('plansCatalogState !== "loaded"'));
  assert.ok(app.includes('"Chưa đủ thông tin tải"'));
  assert.match(html, /class="hero-secondary hero-login-link"/);
  assert.match(html, /<option value="newest" selected>Mới thêm trước<\/option>/);
  assert.equal((html.match(/id="asset-search"/g) || []).length, 1);
});
test("asset admin defaults to pending requests and keeps file status in a separate tab", async () => {
  const html = await readFile(new URL("../public/game-assets/index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../public/game-assets/app.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../public/game-assets/app.css", import.meta.url), "utf8");
  assert.match(html, /id="admin-tab-requests"[^>]*aria-selected="true"/);
  assert.match(html, /id="admin-tab-files"[^>]*aria-selected="false"/);
  assert.match(html, /id="admin-request-filter"/);
  assert.match(html, /<option value="pending" selected>Đơn chờ duyệt<\/option>/);
  assert.match(app, /function renderAdminRequests()/);
  assert.ok(app.includes('const visibleRequests = requestFilter.value === "all" ? adminRequests : pending;'));
  assert.ok(app.includes('if (action === "approve" && !result.emailSent && result.password) requestFilter.value = "all";'));
  assert.ok(css.includes('.admin-tab[aria-selected="true"]'));
  assert.ok(css.includes(".admin-panel[hidden]"));
});

test("the stream endpoint rechecks quota and concurrent reservation atomically", async () => {
  const source = await readFile(new URL("../src/platform.js", import.meta.url), "utf8");
  assert.match(source, /a\.size_bytes<=s\.quota_bytes/);
  assert.match(source, /<s\.max_concurrent/);
  assert.match(source, /<s\.daily_download_limit/);
  assert.match(source, /a\.catalog_visible=1/);
  assert.match(source, /catalogVisible/);
});

test("membership UI exposes daily use and administrator controls", async () => {
  const app = await readFile(new URL("../public/account/app.js", import.meta.url), "utf8");
  const html = await readFile(new URL("../public/account/index.html", import.meta.url), "utf8");
  assert.match(app, /Lượt tải mỗi ngày/);
  assert.match(app, /dailyDownloadLimit: Number\(dailyLimit\.input\.value\)/);
  assert.match(app, /catalogVisible: visibilityInput\.checked/);
  assert.match(app, /Hiển thị trên thư viện/);
  assert.match(html, /lượt tải mỗi ngày/i);
  assert.match(html, /Hạn mức ngày làm mới lúc 00:00 giờ Việt Nam/);
});

test("hidden assets are filtered from every public catalog route", async () => {
  const worker = await readFile(new URL("../src/game-assets.js", import.meta.url), "utf8");
  const index = await readFile(new URL("../src/index.js", import.meta.url), "utf8");
  assert.match(worker, /async function visibleCatalog\(env, catalog\)/);
  assert.match(worker, /SELECT asset_id FROM platform_assets WHERE catalog_visible=0/);
  assert.match(worker, /visibleCatalog\(env, await loadCatalog\(env, url\)\)/);
  assert.match(index, /visibleGameAssetCatalogResponse\(request, env\)/);
  assert.doesNotMatch(index, /"\/catalog\.json": "\/game-assets\/catalog\.json"/);
});


test("detail gallery fills its image frame and explains when packages are not on sale", async () => {
  const css = await readFile(new URL("../public/game-assets/app.css", import.meta.url), "utf8");
  const app = await readFile(new URL("../public/game-assets/app.js", import.meta.url), "utf8");
  assert.match(css, /\.detail-cover\s*\{\s*object-fit:\s*contain;\s*\}/);
  assert.match(app, /detailCoverWrap\.style\.aspectRatio = detailImage\.naturalWidth \+ " \/ " \+ detailImage\.naturalHeight;/);
  assert.match(app, /detailPlan\.textContent = plans\.length \? "Các gói chưa mở bán" : "Chưa có gói phù hợp";/);
  assert.match(app, /detailThumbnails\.scrollTo\(\{ left:/);
  const html = await readFile(new URL("../public/game-assets/index.html", import.meta.url), "utf8");
  const mediaStart = html.indexOf('<div class="detail-media">');
  const specs = html.indexOf('<dl class="asset-access-spec">');
  const match = html.indexOf('<div class="asset-plan-match">');
  const detailCopy = html.indexOf('<div class="detail-copy">');
  assert.ok(mediaStart >= 0 && mediaStart < specs && specs < match && match < detailCopy);
});
