import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

test("worker serves CSS and JavaScript module assets after refactor", async () => {
  const paths = ["/app.css", "/app.js", "/css/base.css", "/css/catalog.css",
    "/css/enhancements.css", "/js/state.js", "/js/catalog.js", "/js/events.js", "/banner/1.png", "/logo.png"];
  const accessed = [];
  const env = {ASSETS:{fetch(request) {
    const url = new URL(typeof request === "string" ? request : request.url);
    accessed.push(url.pathname);
    return new Response(url.pathname, {status:200});
  }}};
  for (const path of paths) {
    const response = await worker.fetch(new Request("https://fgua.test"+path),env,{});
    assert.equal(response.status,200,path);
    assert.equal(await response.text(),path);
  }
  assert.deepEqual(accessed,paths);
});
