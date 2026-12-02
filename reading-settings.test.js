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
