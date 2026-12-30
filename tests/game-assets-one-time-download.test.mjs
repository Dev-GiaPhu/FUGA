import test from "node:test";
import assert from "node:assert/strict";
import { consumeDownloadGrantOnce } from "../src/game-assets.js";

function createGrantDatabase(grant) {
  const state = { grant: { ...grant }, sql: "" };
  return {
    state,
    prepare(sql) {
      state.sql = sql;
      return {
        bind(...values) {
          return {
            async first() {
              const [usedAt, ticketHash, key, tombstone, now, assetId, email, nowIso] = values;
              assert.equal(key, "game-assets:v1:grant:grant-hash");
              assert.equal(tombstone, "__FGAS_D1_DELETED_V1__");
              assert.match(sql, /UPDATE game_asset_records/);
              assert.match(sql, /json_extract\(value, '\$\.usedAt'\) IS NULL/);
              assert.match(sql, /RETURNING value/);
              const row = state.grant;
              if (!row || row.deleted || row.assetId !== assetId || row.email !== email ||
                  row.usedAt != null || row.ticketHash || row.revokedAt != null ||
                  row.expiresAt <= nowIso || row.expiresAtMs <= now) return null;
              state.grant = { ...row, usedAt, ticketHash };
              return { value: JSON.stringify(state.grant) };
            }
          };
        }
      };
    }
  };
}

test("an approved download grant can be claimed by only one concurrent ticket", async () => {
  const expiresAt = new Date(Date.now() + 60_000).toISOString();
  const database = createGrantDatabase({
    assetId: "15",
    email: "person@example.com",
    expiresAt,
    expiresAtMs: Date.parse(expiresAt),
    revokedAt: null,
    usedAt: null,
    ticketHash: ""
  });

  const results = await Promise.all([
    consumeDownloadGrantOnce(database, "game-assets:v1:grant:grant-hash", "15", "person@example.com", "ticket-a"),
    consumeDownloadGrantOnce(database, "game-assets:v1:grant:grant-hash", "15", "person@example.com", "ticket-b")
  ]);

  assert.equal(results.filter(Boolean).length, 1);
  assert.ok(["ticket-a", "ticket-b"].includes(database.state.grant.ticketHash));
});

test("a grant cannot be consumed for a different email or asset", async () => {
  const expiresAt = new Date(Date.now() + 60_000).toISOString();
  const database = createGrantDatabase({
    assetId: "15",
    email: "person@example.com",
    expiresAt,
    expiresAtMs: Date.parse(expiresAt),
    revokedAt: null,
    usedAt: null,
    ticketHash: ""
  });

  assert.equal(await consumeDownloadGrantOnce(database, "game-assets:v1:grant:grant-hash", "16", "person@example.com", "ticket"), false);
  assert.equal(await consumeDownloadGrantOnce(database, "game-assets:v1:grant:grant-hash", "15", "other@example.com", "ticket"), false);
  assert.equal(database.state.grant.usedAt, null);
});

test("single-use download fails closed without the atomic database binding", async () => {
  assert.equal(await consumeDownloadGrantOnce(null, "grant", "15", "person@example.com", "ticket"), false);
});
