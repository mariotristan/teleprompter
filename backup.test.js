"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const backup = require("./backup.js");

const original = {
  scripts: [{ id: "existing", title: "Keep", body: "Existing" }],
  currentId: "existing",
  speed: 75
};
const scripts = [
  { id: "one", title: "こんにちは 🌍", body: "First line\nDeuxième ligne\n" },
  { id: "two", title: "", body: "" }
];

test("backup round-trips titles and bodies, excluding IDs and settings", () => {
  const json = backup.serialize(scripts);
  const parsed = backup.parse(json);
  assert.deepEqual(parsed, scripts.map(({ title, body }) => ({ title, body })));
  assert.equal(JSON.parse(json).version, 1);
  assert.equal(json.includes('"id"'), false);
  assert.equal(json.includes('"speed"'), false);
});

test("rejects malformed, unsupported and partially invalid backups", () => {
  for (const text of ["", "{", "null", "[]", "{}", '{"format":"on-cue-library","version":2,"scripts":[]}', '{"format":"on-cue-library","version":1,"scripts":[{"title":"ok","body":""},null]}', '{"format":"on-cue-library","version":1,"scripts":[{"title":"ok","body":3}]}']) {
    assert.throws(() => backup.parse(text));
  }
});

test("restore preserves existing selection and settings and handles collisions and repeated restores", () => {
  let ids = ["existing", "fresh-1", "fresh-1", "fresh-2", "fresh-3", "fresh-4"];
  let persisted;
  const add = backup.parse(backup.serialize(scripts));
  const first = backup.restore(original, add, () => ids.shift(), next => { persisted = next; return true; });
  assert.equal(persisted, first);
  assert.deepEqual(first.scripts.map(s => s.id), ["existing", "fresh-1", "fresh-2"]);
  assert.equal(first.currentId, "existing");
  assert.equal(first.speed, 75);
  const second = backup.restore(first, add, () => ids.shift(), () => true);
  assert.deepEqual(second.scripts.map(s => s.id), ["existing", "fresh-1", "fresh-2", "fresh-3", "fresh-4"]);
  assert.deepEqual(second.scripts.slice(1).map(({ title, body }) => ({ title, body })), [...add, ...add]);
  assert.equal(original.scripts.length, 1);
  assert.throws(() => backup.restore(original, add, () => "existing", () => true), /unique/);
});

test("storage failure leaves original state unchanged", () => {
  const result = backup.restore(original, [{ title: "New", body: "" }], () => "new", () => false);
  assert.equal(result, null);
  assert.deepEqual(original.scripts, [{ id: "existing", title: "Keep", body: "Existing" }]);
});

function appHarness({ failStorage = false, failDownload = false } = {}) {
  const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
  const section = source.slice(source.indexOf("function downloadFile("), source.indexOf('$("import-file").addEventListener'));
  const handlers = {};
  const elements = {};
  for (const id of ["export-script", "export-backup", "restore-backup", "backup-file"]) {
    elements[id] = { addEventListener: (type, fn) => { handlers[id] = fn; }, click() {}, value: "" };
  }
  const notices = [];
  const downloads = [];
  let saved;
  const context = vm.createContext({
    state: structuredClone(original), OnCueBackup: backup, Blob, TextDecoder, console: { error() {} },
    crypto: { randomUUID: () => "new-id" }, setTimeout() {},
    URL: { createObjectURL(blob) { if (failDownload) throw new Error("blocked"); downloads.push(blob); return "blob:test"; }, revokeObjectURL() {} },
    document: { body: { append() {} }, createElement: () => ({ click() {}, remove() {} }) },
    $: id => elements[id], current: () => context.state.scripts.find(s => s.id === context.state.currentId),
    notify: message => notices.push(message), render() {},
    save: next => { if (failStorage) return false; saved = structuredClone(next); return true; }
  });
  vm.runInContext(section, context);
  return { context, handlers, elements, notices, downloads, get saved() { return saved; } };
}

function file(text) {
  const bytes = new TextEncoder().encode(text);
  return { size: bytes.length, arrayBuffer: async () => bytes };
}

test("UI restores only after saving, and reports invalid or failed storage without changing selection", async () => {
  const valid = file(backup.serialize(scripts.slice(0, 1)));
  for (const options of [{ failStorage: true }, {}]) {
    const app = appHarness(options);
    await app.handlers["backup-file"]({ target: { files: [file("{")], value: "invalid" } });
    assert.equal(app.context.state.scripts.length, 1);
    assert.match(app.notices.at(-1), /not restored/i);
    await app.handlers["backup-file"]({ target: { files: [valid], value: "valid" } });
    assert.equal(app.context.state.scripts.length, options.failStorage ? 1 : 2);
    assert.equal(app.context.state.currentId, "existing");
    assert.match(app.notices.at(-1), options.failStorage ? /couldn't save/i : /Restored 1 script/);
    if (!options.failStorage) assert.equal(app.saved.scripts[1].body, scripts[0].body);
  }
});

test("UI rejects empty, oversized and unreadable files and reports download failures", async () => {
  const app = appHarness({ failDownload: true });
  for (const bad of [{ size: 0 }, { size: backup.MAX_BYTES + 1 }, { size: 1, arrayBuffer: async () => { throw new Error("read error"); } }]) {
    await app.handlers["backup-file"]({ target: { files: [bad], value: "file" } });
    assert.match(app.notices.at(-1), /not restored/i);
    assert.equal(app.context.state.scripts.length, 1);
  }
  app.handlers["export-script"]();
  assert.match(app.notices.at(-1), /couldn't start/i);
});

test("UI downloads current UTF-8 body and backup from memory", async () => {
  const app = appHarness({ failStorage: true });
  app.context.state.scripts[0].body = "你好\n🌍";
  app.handlers["export-script"]();
  app.handlers["export-backup"]();
  assert.equal(await app.downloads[0].text(), "你好\n🌍");
  assert.equal(backup.parse(await app.downloads[1].text())[0].body, "你好\n🌍");
});

test("actual save handles storage exceptions without committing a restore", () => {
  const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
  const save = source.slice(source.indexOf("function save("), source.indexOf("function current()"));
  const status = {};
  const notices = [];
  const context = vm.createContext({
    state: structuredClone(original), storageAvailable: true, STORAGE_KEY: "on-cue-v1",
    localStorage: { setItem() { throw new Error("quota exceeded"); } },
    $: () => status, notify: message => notices.push(message), console: { error() {} }, backup
  });
  const result = vm.runInContext(`${save}\nbackup.restore(state, [{title: "New", body: ""}], () => "new", save)`, context);
  assert.equal(result, null);
  assert.equal(context.state.scripts.length, 1);
  assert.match(status.textContent, /Not saved/);
  assert.match(notices[0], /couldn't save/i);
});
