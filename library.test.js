"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const backup = require("./backup.js");

function harness({ failSave = false, available = true, confirmed = true } = {}) {
  const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
  const functions = source.slice(source.indexOf("function save("), source.indexOf("function renderContent()"));
  const notices = [];
  const confirmations = [];
  let persisted;
  let focused;
  let pointed;
  function element() {
    return {
      children: [], attributes: {}, handlers: {}, dataset: {},
      classList: { add() {}, remove() {} },
      append(...children) { for (const child of children) child.parent = this; this.children.push(...children); },
      replaceChildren() { this.children = []; },
      setAttribute(name, value) { this.attributes[name] = value; },
      addEventListener(type, handler) { this.handlers[type] = handler; },
      setPointerCapture() {},
      closest(selector) { return selector === ".script-row" && this.className === "script-row" ? this : this.parent && this.parent.closest(selector); },
      contains(child) { return this.children.includes(child); },
      focus() { focused = this; },
      click() { if (!this.disabled) this.handlers.click(); }
    };
  }
  const list = element();
  const status = element();
  const context = vm.createContext({
    state: {
      scripts: [
        { id: "a", title: "Alpha", body: "First" },
        { id: "b", title: "Beta", body: "Second" },
        { id: "c", title: "Gamma", body: "Third" }
      ],
      currentId: "b"
    },
    storageAvailable: available, STORAGE_KEY: "test",
    localStorage: { setItem(key, value) { if (failSave) throw new Error("quota"); persisted = JSON.parse(value); } },
    document: { createElement: element, elementFromPoint: () => pointed },
    $: id => id === "script-list" ? list : status,
    notify: message => notices.push(message),
    confirm: message => { confirmations.push(message); return confirmed; },
    newScript: () => ({ id: "blank", title: "Untitled script", body: "" }),
    console: { error() {} },
    render() { context.renderList(); }
  });
  vm.runInContext(functions, context);
  context.renderList();
  return { context, list, status, notices, confirmations, get persisted() { return persisted; }, get focused() { return focused; }, point(row) { pointed = row; } };
}

function action(app, row, actionIndex) {
  return app.list.children[row].children[1].children[actionIndex];
}

function key(handle, key) {
  let prevented = false;
  handle.handlers.keydown({ key, preventDefault() { prevented = true; } });
  return prevented;
}

function pointer(handle, type, x, y, extra = {}) {
  handle.handlers[type]({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y, preventDefault() {}, ...extra });
}

test("keyboard reordering persists, retains selection, exposes instructions and keeps focus", () => {
  const app = harness();
  assert.equal(action(app, 1, 0).attributes["aria-label"], "Reorder Beta, position 2 of 3");
  assert.equal(action(app, 1, 0).attributes["aria-describedby"], "reorder-hint");
  assert.equal(key(action(app, 1, 0), "ArrowUp"), true);
  assert.deepEqual(app.persisted.scripts.map(script => script.id), ["b", "a", "c"]);
  assert.equal(app.persisted.currentId, "b");
  assert.equal(app.focused, action(app, 0, 0));
  assert.match(app.notices.at(-1), /position 1 of 3/);
  assert.deepEqual(backup.parse(backup.serialize(app.context.state.scripts)).map(script => script.title), ["Beta", "Alpha", "Gamma"]);
  key(action(app, 0, 0), "ArrowRight");
  assert.deepEqual(app.persisted.scripts.map(script => script.id), ["a", "b", "c"]);
  key(action(app, 0, 0), "ArrowUp");
  assert.deepEqual(app.persisted.scripts.map(script => script.id), ["a", "b", "c"]);
});

test("pointer and touch drags move to the target, and cancelled or outside drops do not move", () => {
  for (const pointerType of ["mouse", "touch", "pen"]) {
    const app = harness();
    const handle = action(app, 0, 0);
    app.point(app.list.children[2]);
    pointer(handle, "pointerdown", 10, 10, { pointerType });
    pointer(handle, "pointermove", 20, 20, { pointerType });
    pointer(handle, "pointerup", 20, 20, { pointerType });
    assert.deepEqual(app.persisted.scripts.map(script => script.id), ["b", "c", "a"]);
    assert.equal(app.persisted.currentId, "b");
    const next = action(app, 2, 0);
    app.point(app.list.children[0]);
    pointer(next, "pointerdown", 10, 10, { pointerType });
    pointer(next, "pointermove", 20, 20, { pointerType });
    pointer(next, "pointercancel", 20, 20, { pointerType });
    assert.deepEqual(app.persisted.scripts.map(script => script.id), ["b", "c", "a"]);
    assert.match(app.notices.at(-1), /cancelled/);
    pointer(next, "pointerdown", 10, 10, { pointerType });
    pointer(next, "pointermove", 20, 20, { pointerType });
    app.point(null);
    pointer(next, "pointerup", 20, 20, { pointerType });
    assert.deepEqual(app.persisted.scripts.map(script => script.id), ["b", "c", "a"]);
  }
});

test("confirmed deletion preserves another selection; cancel and last script are handled", () => {
  const app = harness();
  action(app, 0, 1).click();
  assert.match(app.confirmations[0], /Delete "Alpha".*cannot be undone/);
  assert.deepEqual(app.persisted.scripts.map(script => script.id), ["b", "c"]);
  assert.equal(app.persisted.currentId, "b");
  assert.equal(app.focused, app.list.children[0].children[0]);
  action(app, 0, 1).click();
  assert.equal(app.persisted.currentId, "c");
  action(app, 0, 1).click();
  assert.deepEqual(app.persisted.scripts, [{ id: "blank", title: "Untitled script", body: "" }]);
  assert.equal(app.persisted.currentId, "blank");
  const cancelled = harness({ confirmed: false });
  action(cancelled, 1, 1).click();
  assert.equal(cancelled.persisted, undefined);
  assert.equal(cancelled.context.state.scripts.length, 3);
});

test("failed storage does not apply removal or reorder, including unavailable storage", () => {
  for (const options of [{ failSave: true }, { available: false }]) {
    const app = harness(options);
    key(action(app, 1, 0), "ArrowUp");
    assert.deepEqual(Array.from(app.context.state.scripts, script => script.id), ["a", "b", "c"]);
    assert.match(app.notices.at(-1), /order not changed.*couldn't save/i);
    const handle = action(app, 1, 0);
    app.point(app.list.children[0]);
    pointer(handle, "pointerdown", 10, 10);
    pointer(handle, "pointermove", 20, 20);
    pointer(handle, "pointerup", 20, 20);
    assert.deepEqual(Array.from(app.context.state.scripts, script => script.id), ["a", "b", "c"]);
    assert.match(app.notices.at(-1), /order not changed.*couldn't save/i);
    action(app, 1, 1).click();
    assert.deepEqual(Array.from(app.context.state.scripts, script => script.id), ["a", "b", "c"]);
    assert.equal(app.context.state.currentId, "b");
    assert.match(app.notices.at(-1), /not deleted.*couldn't save/i);
  }
});
