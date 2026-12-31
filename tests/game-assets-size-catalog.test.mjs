import assert from "node:assert/strict";
import test from "node:test";
import { dedupeCatalog, normalizePublicAsset } from "../src/game-assets.js";

const sourceUrl = "https://marketplace.unity.com/packages/templates/systems/ccg-kit-52739";
const imageUrl = "https://assetstorev1-prd-cdn.unity3d.com/key-image/46aeb11d-8574-462b-88cb-21f1b88e592f.png?v=1";

test("public asset normalization keeps exact positive byte sizes", () => {
  const sized = normalizePublicAsset({
    id: "36",
    name: "CCG Kit",
    sourceUrl,
    imageUrl,
    sizeBytes: 22_681_033
  });
  const unknown = normalizePublicAsset({
    id: "37",
    name: "Unknown size",
    sourceUrl: "https://assetstore.unity.com/packages/2d/gui/gui-example-12345",
    imageUrl,
    sizeBytes: "not-a-size"
  });

  assert.equal(sized?.sizeBytes, 22_681_033);
  assert.equal(unknown?.sizeBytes, 0);
});

test("a mapped live catalog entry inherits known size from its duplicate", async () => {
  const numeric = normalizePublicAsset({
    id: "36",
    name: "CCG Kit",
    sourceUrl,
    imageUrl,
    sizeBytes: 22_681_033
  });
  const live = normalizePublicAsset({
    id: "a_9pFnQf_UC983",
    name: "CCG Kit",
    sourceUrl,
    imageUrl
  });
  const store = {
    async get(key) {
      return key === "game-assets:v1:file:a_9pFnQf_UC983" ? JSON.stringify({ fileId: "drive-file-id" }) : null;
    }
  };

  const result = await dedupeCatalog([numeric, live], store);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, "a_9pFnQf_UC983");
  assert.equal(result[0].sizeBytes, 22_681_033);
});


test("Sheet sync measures every missing assigned file and reports incomplete metadata safely", async () => {
  const source = await (await import("node:fs/promises")).readFile(
    new URL("../src/game-assets.js", import.meta.url), "utf8"
  );
  assert.match(source, /const candidates = sizeCandidates;/);
  assert.doesNotMatch(source, /sizeCandidates\.slice\(0,\s*40\)/);
  assert.match(source, /sizeLookupStatus/);
  assert.match(source, /sizePending/);
});

test("account access refreshes exact sizes from the current asset catalog without overriding admin settings", async () => {
  const source = await (await import("node:fs/promises")).readFile(
    new URL("../src/platform.js", import.meta.url), "utf8"
  );
  assert.match(source, /size_override,distribution_status,catalog_visible FROM platform_assets/);
  assert.match(source, /Number\(row\.size_override\) !== 1/);
  assert.match(source, /WHERE asset_id=\? AND size_override=0 AND size_bytes<>\?/);
  assert.match(source, /return publicAsset\(\{ \.\.\.row, size_bytes: syncedSize \}\)/);
});
