"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
const initialization = source.slice(0, source.indexOf("let presentation = null;"));
const script = { id: "original", title: "Keep", body: "Original script" };

function load(settings) {
  const stored = { scripts: [script], currentId: script.id, ...settings };
  const context = vm.createContext({
    localStorage: { getItem: () => JSON.stringify(stored) },
    crypto: { randomUUID: () => "new" },
    OnCueTheme: { normalize: value => ["light", "dark", "system"].includes(value) ? value : "light" },
    console
  });
  return vm.runInContext(`${initialization}\nstate`, context);
}

test("old and invalid reading settings fall back without losing scripts", () => {
  for (const settings of [{}, { readingWidth: null, contrast: "bad" }, { readingWidth: 2000, contrast: 4 }, { readingWidth: "400", contrast: null }, { readingWidth: 425 }]) {
    const state = load(settings);
    assert.equal(state.readingWidth, 1000);
    assert.equal(state.contrast, "standard");
    assert.equal(state.scripts[0].body, script.body);
  }
});

test("valid saved reading settings survive initialization", () => {
  const state = load({ readingWidth: 400, contrast: "high" });
  assert.equal(state.readingWidth, 400);
  assert.equal(state.contrast, "high");
});

test("clicker bindings restore valid keys and repair reserved or duplicate keys", () => {
  const valid = load({ previousCueKey: "PageUp", nextCueKey: "PageDown" });
  assert.equal(valid.previousCueKey, "PageUp");
  assert.equal(valid.nextCueKey, "PageDown");
  const invalid = load({ previousCueKey: "Space", nextCueKey: "ArrowLeft" });
  assert.equal(invalid.previousCueKey, "ArrowLeft");
  assert.equal(invalid.nextCueKey, "ArrowRight");
  const duplicate = load({ previousCueKey: "ArrowRight", nextCueKey: "ArrowRight" });
  assert.equal(duplicate.nextCueKey, "ArrowLeft");
});
