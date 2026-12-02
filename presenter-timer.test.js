"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const PresenterTimer = require("./timer.js");

class Element {
  constructor() {
    this.listeners = {};
    this.attributes = {};
    this.style = {};
    this.classList = { toggle() {}, remove() {}, add() {} };
    this.value = "0";
    this.textContent = "";
    this.scrollTop = 0;
    this.scrollHeight = 1000;
    this.clientHeight = 300;
    this.children = [];
  }
  set innerHTML(value) {
    this.elements = {};
    for (const match of value.matchAll(/class="([^"]+)"/g)) {
      for (const name of match[1].split(" ")) this.elements[`.${name}`] = new Element();
    }
  }
  querySelector(selector) { return this.elements[selector]; }
  querySelectorAll() { return []; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  removeEventListener(type) { delete this.listeners[type]; }
  dispatch(type, event = {}) { return this.listeners[type]({ preventDefault() {}, ...event }); }
  append(child) { this.children.push(child); }
  insertBefore() {}
  replaceChildren() {}
  remove() { this.removed = true; }
  focus() {}
}

function makeWindow() {
  const body = new Element();
  const head = new Element();
  const document = {
    body, head,
    createElement: () => new Element(),
    addEventListener() {},
    removeEventListener() {}
  };
  const intervals = new Map();
  let nextId = 0;
  return {
    document, closed: false,
    setInterval(callback) { const id = ++nextId; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    tick() { for (const callback of intervals.values()) callback(); },
    requestAnimationFrame() { return 1; },
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    close() { this.closed = true; }
  };
}

function harness(supportsPip) {
  const main = makeWindow();
  const pip = makeWindow();
  const host = new Element();
  let resolvePip;
  if (supportsPip) main.documentPictureInPicture = { requestWindow: () => new Promise(resolve => { resolvePip = resolve; }) };
  const source = fs.readFileSync(require.resolve("./app.js"), "utf8");
  const code = source.slice(source.indexOf("function openPresenter()"), source.indexOf('$("present").addEventListener'));
  const context = vm.createContext({
    window: main, PresenterTimer, URL, location: { href: "http://localhost/" },
    $: () => host, presentation: null, current: () => ({ title: "Test", body: "Script" }),
    state: { speed: 40, fontSize: 48, mirror: false, wordGuide: false },
    renderContent() {}, save() {}, console
  });
  vm.runInContext(code, context);
  return { main, pip, host, context, resolvePip: () => resolvePip(pip) };
}

test("running countdown and paused elapsed timer transfer to picture-in-picture and close resets the session", async () => {
  let now = 0;
  const h = harness(true);
  const timer = new PresenterTimer(() => now);
  h.context.createPresenter(h.main, false, 0, timer);
  const original = h.host.children[0];
  original.querySelector(".timer-seconds").value = "10";
  original.querySelector(".timer-form").dispatch("submit");
  original.querySelector(".timer-toggle").dispatch("click");
  now = 2000;
  const opening = original.querySelector(".pip-button").dispatch("click");
  now = 5000;
  h.resolvePip();
  await opening;
  const transferred = h.pip.document.body.children[0];
  assert.equal(transferred.querySelector(".timer-display").textContent, "00:00:05");
  assert.equal(transferred.querySelector(".timer-toggle").textContent, "Pause timer");
  transferred.querySelector(".timer-toggle").dispatch("click");
  now = 9000;
  h.pip.tick();
  assert.equal(transferred.querySelector(".timer-display").textContent, "00:00:05");
  transferred.querySelector(".close-button").dispatch("click");
  h.context.openPresenter();
  assert.equal(h.host.children[1].querySelector(".timer-display").textContent, "00:00:00");
  assert.equal(h.host.children[1].querySelector(".timer-label").textContent, "Elapsed");

  const paused = harness(true);
  const elapsed = new PresenterTimer(() => now);
  paused.context.createPresenter(paused.main, false, 0, elapsed);
  const first = paused.host.children[0];
  first.querySelector(".timer-toggle").dispatch("click");
  now += 3000;
  first.querySelector(".timer-toggle").dispatch("click");
  const next = first.querySelector(".pip-button").dispatch("click");
  now += 9000;
  paused.resolvePip();
  await next;
  const second = paused.pip.document.body.children[0];
  assert.equal(second.querySelector(".timer-display").textContent, "00:00:03");
  assert.equal(second.querySelector(".timer-toggle").textContent, "Resume timer");
});

test("unsupported picture-in-picture shows an explanation and leaves the timer running", () => {
  let now = 0;
  const h = harness(false);
  h.context.createPresenter(h.main, false, 0, new PresenterTimer(() => now));
  const root = h.host.children[0];
  root.querySelector(".timer-toggle").dispatch("click");
  root.querySelector(".pip-button").dispatch("click");
  now = 3000;
  h.main.tick();
  assert.match(root.querySelector(".presenter-message").textContent, /requires Document Picture-in-Picture/);
  assert.equal(root.querySelector(".timer-display").textContent, "00:00:03");
  assert.equal(root.querySelector(".timer-toggle").textContent, "Pause timer");
});
