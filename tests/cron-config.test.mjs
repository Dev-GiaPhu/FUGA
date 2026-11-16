import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const wrangler = JSON.parse(readFileSync(new URL("wrangler.jsonc", root), "utf8"));
const workerSource = readFileSync(new URL("src/index.js", root), "utf8");

test("Cloudflare cron syntax uses valid Sunday weekday 1 (not 0)", () => {
  assert.deepEqual(wrangler.triggers.crons, [
    "15 * * * *",
    "0 * * * *",
    "7,22,37,52 * * * *",
    "5 11 * * 1",
    "5 12 * * 1"
  ]);
  for (const expression of wrangler.triggers.crons) {
    const parts = expression.split(" ");
    assert.equal(parts.length, 5);
    assert.notEqual(parts[4], "0", "Cloudflare does not support Sunday as 0");
  }
});

test("scheduled handler cron strings match Wrangler exactly", () => {
  for (const expression of wrangler.triggers.crons) {
    assert.ok(workerSource.includes("cron === '"+expression+"'"),
      "Missing scheduled handler for " + expression);
  }
  assert.ok(!workerSource.includes("5 11 * * 0"));
  assert.ok(!workerSource.includes("5 12 * * 0"));
});
