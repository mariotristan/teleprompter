"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const themeSource = fs.readFileSync(require.resolve("./theme.js"), "utf8");
const appSource = fs.readFileSync(require.resolve("./app.js"), "utf8");
const script = { id: "saved", title: "Keep", body: "Original script" };

function load(stored, dark = false, failRead = false) {
  let onChange;
  const media = { matches: dark, addEventListener: (_, listener) => { onChange = listener; } };
  const root = { dataset: {} };
  const context = vm.createContext({
    window: { matchMedia: () => media },
    document: { documentElement: root },
    localStorage: { getItem: () => { if (failRead) throw new Error("blocked"); return stored; } },
    console: { error() {} }
  });
  vm.runInContext(themeSource, context);
  return { root, media, change: () => onChange(), theme: vm.runInContext("OnCueTheme", context) };
}
const saved = theme => JSON.stringify({ scripts: [script], currentId: script.id, contrast: "high", fontSize: 64, theme });

test("startup restores valid theme and defaults invalid or unavailable storage to light", () => {
  for (const [value, expected] of [[saved("light"), "light"], [saved("dark"), "dark"], [saved("system"), "dark"], [saved("invalid"), "light"], [null, "light"], ["{", "light"]]) {
    assert.equal(load(value, true).root.dataset.theme, expected);
  }
  assert.equal(load(saved("dark"), true, true).root.dataset.theme, "light");
});

test("system changes follow the OS only while system is selected", () => {
  const app = load(saved("system"));
  app.media.matches = true;
  app.change();
  assert.equal(app.root.dataset.theme, "dark");
  app.theme.apply("light");
  app.media.matches = false;
  app.change();
  app.media.matches = true;
  app.change();
  assert.equal(app.root.dataset.theme, "light");
  app.theme.apply("system");
  assert.equal(app.root.dataset.theme, "dark");
});

test("selection applies and saves independently of reading settings and reloads", () => {
  const theme = load(saved("light"));
  const state = JSON.parse(saved("light"));
  let handler;
  let persisted;
  const context = vm.createContext({
    state, OnCueTheme: theme.theme,
    $: () => ({ addEventListener: (_, fn) => { handler = fn; } }),
    save: () => { persisted = JSON.stringify(state); }
  });
  const line = appSource.split("\n").find(line => line.startsWith('$("theme").addEventListener'));
  vm.runInContext(line, context);
  handler({ target: { value: "dark" } });
  assert.equal(theme.root.dataset.theme, "dark");
  assert.equal(load(persisted).root.dataset.theme, "dark");
  assert.equal(JSON.parse(persisted).contrast, "high");
  assert.equal(JSON.parse(persisted).fontSize, 64);
  assert.deepEqual(JSON.parse(persisted).scripts, [script]);
});
