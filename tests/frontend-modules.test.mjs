import test from "node:test";
import assert from "node:assert/strict";

const fakeElement = {
  addEventListener() {},
  setAttribute() {},
  value: "",
  checked: false
};

globalThis.document = {
  getElementById() { return fakeElement; },
  querySelectorAll() { return []; },
  documentElement: { dataset: {} },
  hidden: false
};
globalThis.location = { search: "", href: "https://fgua.test/" };
globalThis.history = { replaceState() {} };
globalThis.localStorage = { setItem() {} };
globalThis.matchMedia = () => ({ matches: true });

test("website feature modules resolve and expose their entry functions", async () => {
  const state = await import("../public/js/state.js");
  const helpers = await import("../public/js/helpers.js");
  const products = await import("../public/js/products.js");
  const filters = await import("../public/js/filters.js");
  const posters = await import("../public/js/posters.js");
  const cards = await import("../public/js/cards.js");
  const render = await import("../public/js/render.js");
  const catalog = await import("../public/js/catalog.js");
  const events = await import("../public/js/events.js");

  assert.equal(state.state.category, "ALL");
  assert.equal(typeof helpers.element, "function");
  assert.equal(typeof products.filteredProducts, "function");
  assert.equal(typeof filters.drawSources, "function");
  assert.equal(typeof posters.posterImage, "function");
  assert.equal(typeof cards.drawCard, "function");
  assert.equal(typeof render.render, "function");
  assert.equal(typeof catalog.loadPage, "function");
  assert.equal(typeof catalog.load, "function");
  assert.equal(typeof events.setCategory, "function");
});
