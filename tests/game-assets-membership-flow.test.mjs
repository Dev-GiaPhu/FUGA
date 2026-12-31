import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { gameAssetsRoute } from "../src/game-assets.js";
import { checkSubscriptionDownloadCapacity } from "../src/platform.js";

function env() {
  return { FG_CATALOG: { async get() { return null; } } };
}

test("retired approval and code endpoints cannot issue old access", async () => {
  const cases = [
    ["POST", "/api/game-assets/requests"],
    ["POST", "/api/game-assets/download-ticket"],
    ["GET", "/api/game-assets/admin/requests"],
    ["POST", "/api/game-assets/admin/requests/request_12345678/approve"],
    ["GET", "/api/game-assets/download/15"]
  ];
  for (const [method, path] of cases) {
    const response = await gameAssetsRoute(new Request("https://assets.fgassets.id.vn" + path, { method }), env());
    assert.equal(response.status, 410, method + " " + path);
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

test("public asset pages no longer offer application forms or code entry", async () => {
  const html = await readFile(new URL("../public/game-assets/index.html", import.meta.url), "utf8");
  const app = await readFile(new URL("../public/game-assets/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(html, /request-dialog|download-dialog|Gửi đơn xin sử dụng|Nhập mã tải/);
  assert.doesNotMatch(app, /fetchJson\("\/requests"/);
  assert.doesNotMatch(app, /fetchJson\("\/download-ticket"/);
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
  assert.equal((html.match(/id="asset-search"/g) || []).length, 1);
  assert.doesNotMatch(html, /id="download-form"|request-form/);
});

test("the stream endpoint rechecks quota and concurrent reservation atomically", async () => {
  const source = await readFile(new URL("../src/platform.js", import.meta.url), "utf8");
  assert.match(source, /a\.size_bytes<=s\.quota_bytes/);
  assert.match(source, /<s\.max_concurrent/);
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
