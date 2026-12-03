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
    this.dataset = {};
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
      for (const name of match[1].split(" ")) {
        const element = new Element();
        element.parentElement = new Element();
        this.elements[`.${name}`] = element;
      }
    }
  }
  querySelector(selector) {
    if (this.elements && this.elements[selector]) return this.elements[selector];
    for (const child of [...Object.values(this.elements || {}), ...this.children]) {
      if (typeof child.className === "string" && child.className.split(" ").includes(selector.slice(1))) return child;
      if (child.querySelector) {
        const found = child.querySelector(selector);
        if (found) return found;
      }
    }
  }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { top: 0 }; }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; }
  addEventListener(type, listener) { this.listeners[type] = listener; }
  removeEventListener(type) { delete this.listeners[type]; }
  dispatch(type, event = {}) { return this.listeners[type]({ preventDefault() {}, ...event }); }
  append(child) { this.children.push(child); }
  insertBefore(child) { this.children.push(child); }
  replaceChildren() {}
  remove() { this.removed = true; }
  focus() {}
}

function makeWindow() {
  const body = new Element();
  const head = new Element();
  const documentListeners = {};
  const document = {
    body, head, visibilityState: "visible",
    createElement: () => new Element(),
    createDocumentFragment: () => new Element(),
    createTextNode: text => ({ textContent: text }),
    addEventListener(type, listener) { documentListeners[type] = listener; },
    removeEventListener(type) { delete documentListeners[type]; },
    dispatch(type, event = {}) { if (documentListeners[type]) return documentListeners[type](event); }
  };
  const intervals = new Map();
  const frames = new Map();
  const listeners = {};
  let nextId = 0;
  return {
    document, closed: false,
    setInterval(callback) { const id = ++nextId; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    tick() { for (const callback of intervals.values()) callback(); },
    requestAnimationFrame(callback) { const id = ++nextId; frames.set(id, callback); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    frame(time) { const pending = [...frames.values()]; frames.clear(); for (const callback of pending) callback(time); },
    addEventListener(type, listener) { listeners[type] = listener; },
    removeEventListener(type) { delete listeners[type]; },
    dispatch(type) { if (listeners[type]) listeners[type](); },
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
  const readingSettings = source.slice(source.indexOf("function syncReadingSlider("), source.indexOf("function render()"));
  const code = source.slice(source.indexOf("function scriptLines("), source.indexOf('$("present").addEventListener'));
  const clickerValidation = source.slice(source.indexOf("const reservedClickerCodes"), source.indexOf("state.previousCueKey ="));
  const editor = {};
  const context = vm.createContext({
    window: main, PresenterTimer, URL, location: { href: "http://localhost/" },
    $: id => {
      if (id === "presenter-host") return host;
      if (!editor[id]) {
        editor[id] = new Element();
        editor[id].parentElement = new Element();
      }
      return editor[id];
    }, presentation: null, current: () => ({ title: "Test", body: "Script" }),
    state: { speed: 40, fontSize: 48, mirror: false, wordGuide: false, readingWidth: 1000, contrast: "standard", previousCueKey: "ArrowLeft", nextCueKey: "ArrowRight" },
    renderContent() {}, save() {}, console
  });

  vm.runInContext(readingSettings + clickerValidation + code, context);
  return { main, pip, host, editor, context, resolvePip: () => resolvePip(pip) };
}

test("presenter slider values update with units, keyboard changes and workspace settings", () => {
  for (const isPip of [false, true]) {
    const h = harness(false);
    const target = isPip ? h.pip : h.main;
    h.context.createPresenter(target, isPip);
    const root = (isPip ? target.document.body : h.host).children[0];
    for (const [selector, key, editorId, outputId, initial, min, max, unit] of [
      [".presenter-speed", "speed", "speed", "speed-value", 40, 10, 150, "px/sec"],
      [".presenter-size", "fontSize", "font-size", "font-value", 48, 24, 96, "px"],
      [".presenter-width", "readingWidth", "reading-width", "width-value", 1000, 400, 1400, "px"]
    ]) {
      const slider = root.querySelector(selector);
      const output = slider.parentElement.children[0];
      assert.equal(output.textContent, `${initial} ${unit}`);
      for (const next of [min, max]) {
        slider.value = String(next);
        slider.dispatch("input");
        assert.equal(h.context.state[key], next);
        assert.equal(output.textContent, `${next} ${unit}`);
        assert.equal(slider.attributes["aria-valuetext"], `${next} ${unit}`);
        assert.equal(h.editor[outputId].textContent, `${next} ${unit}`);
      }
      h.context.state[key] = initial;
      h.context.renderContent();
      assert.equal(slider.value, initial);
      assert.equal(output.textContent, `${initial} ${unit}`);
      assert.equal(h.editor[editorId].value, initial);
    }
    target.document.dispatch("keydown", { key: "ArrowUp", code: "ArrowUp", target: { closest: () => null }, preventDefault() {} });
    const speed = root.querySelector(".presenter-speed");
    assert.equal(speed.parentElement.children[0].textContent, "45 px/sec");
    assert.equal(h.editor["speed-value"].textContent, "45 px/sec");
  }
});

test("width reflow and resize retain the reading line and update the word guide", () => {
  const h = harness(false);
  h.context.state.wordGuide = true;
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  const scroll = root.querySelector(".presenter-scroll");
  const copy = root.querySelector(".presenter-copy");
  const words = [new Element(), new Element(), new Element()];
  const tops = [100, 200, 300];
  const active = new Set();
  words.forEach((word, index) => {
    word.getBoundingClientRect = () => ({ top: tops[index] - scroll.scrollTop });
    word.classList = { add: () => active.add(index), remove: () => active.delete(index) };
  });
  copy.querySelectorAll = () => words;
  h.main.dispatch("resize");
  scroll.scrollTop = 100;
  scroll.dispatch("scroll");
  assert.deepEqual([...active], [1]);
  tops.splice(0, 3, 100, 450, 600);
  const width = root.querySelector(".presenter-width");
  width.value = "400";
  width.dispatch("input");
  assert.equal(scroll.scrollTop, 350);
  assert.deepEqual([...active], [1]);
  tops.splice(0, 3, 100, 500, 700);
  h.main.dispatch("resize");
  assert.equal(scroll.scrollTop, 400);
  assert.deepEqual([...active], [1]);
  root.querySelector(".guide-button").dispatch("click");
  assert.deepEqual([...active], []);
  root.querySelector(".guide-button").dispatch("click");
  assert.deepEqual([...active], [1]);
  assert.equal(scroll.scrollTop, 400);
});

test("visual viewport changes fit the presenter without resetting playback and are cleaned up", () => {
  const h = harness(false);
  const listeners = {};
  const viewport = h.main.visualViewport = {
    offsetTop: 12, offsetLeft: 3, width: 320, height: 500,
    addEventListener(type, callback) { listeners[type] = callback; },
    removeEventListener(type) { delete listeners[type]; }
  };
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  root.querySelector(".presenter-play").dispatch("click");
  assert.equal(root.style.height, "500px");
  viewport.height = 280;
  viewport.offsetTop = 40;
  listeners.resize();
  assert.equal(root.style.height, "280px");
  assert.equal(root.style.top, "40px");
  assert.equal(root.querySelector(".presenter-play").textContent, "Ⅱ Pause");
  root.querySelector(".close-button").dispatch("click");
  assert.deepEqual(Object.keys(listeners), []);
});

test("picture-in-picture restores the original reading line after styles load", () => {
  const h = harness(false);
  const pip = h.pip;
  const createElement = pip.document.createElement;
  let scroll;
  let shifted = false;
  const words = [new Element(), new Element()];
  pip.document.createElement = tag => {
    const element = createElement(tag);
    if (tag === "section") {
      const setMarkup = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML").set;
      Object.defineProperty(element, "innerHTML", {
        set(value) {
          setMarkup.call(this, value);
          scroll = this.querySelector(".presenter-scroll");
          this.querySelector(".presenter-copy").querySelectorAll = () => words;
        }
      });
    }
    return element;
  };
  words.forEach((word, index) => {
    word.getBoundingClientRect = () => ({ top: (index ? (shifted ? 500 : 200) : 100) - scroll.scrollTop });
  });
  h.context.state.wordGuide = true;
  h.context.createPresenter(pip, true, { position: 100, anchorIndex: 1, anchorOffset: 5 });
  shifted = true;
  pip.dispatch("resize");
  pip.document.head.children[0].dispatch("load");
  assert.equal(scroll.scrollTop, 400);
});

test("running countdown and paused elapsed timer transfer to picture-in-picture and close resets the session", async () => {
  let now = 0;
  const h = harness(true);
  const timer = new PresenterTimer(() => now);
  h.context.createPresenter(h.main, false, 0, timer);
  const original = h.host.children[0];
  original.querySelector(".timer-independent").checked = true;
  original.querySelector(".timer-independent").dispatch("change");
  const width = original.querySelector(".presenter-width");
  width.value = "400";
  width.dispatch("input");
  const contrast = original.querySelector(".presenter-contrast");
  contrast.value = "high";
  contrast.dispatch("change");
  original.querySelector(".timer-seconds").value = "10";
  original.querySelector(".timer-form").dispatch("submit");
  original.querySelector(".timer-toggle").dispatch("click");
  now = 2000;
  const opening = original.querySelector(".pip-button").dispatch("click");
  now = 5000;
  h.resolvePip();
  await opening;
  const transferred = h.pip.document.body.children[0];
  assert.equal(transferred.querySelector(".presenter-width").value, 400);
  assert.equal(transferred.querySelector(".presenter-width").parentElement.children[0].textContent, "400 px");
  assert.equal(transferred.querySelector(".presenter-contrast").value, "high");
  assert.equal(transferred.dataset.contrast, "high");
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
  first.querySelector(".timer-independent").checked = true;
  first.querySelector(".timer-independent").dispatch("change");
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
  root.querySelector(".presenter-play").dispatch("click");
  root.querySelector(".pip-button").dispatch("click");
  now = 3000;
  h.main.tick();
  assert.match(root.querySelector(".presenter-message").textContent, /requires Document Picture-in-Picture/);
  assert.equal(root.querySelector(".timer-display").textContent, "00:00:03");
  assert.equal(root.querySelector(".timer-toggle").textContent, "Pause timer");
});

test("linked timer follows playback, mode changes, reset and end of script", () => {
  let now = 0;
  const h = harness(false);
  const timer = new PresenterTimer(() => now);
  h.context.createPresenter(h.main, false, 0, timer);
  const root = h.host.children[0];
  const play = root.querySelector(".presenter-play");
  const mode = root.querySelector(".timer-independent");
  const toggle = root.querySelector(".timer-toggle");
  assert.equal(toggle.hidden, true);
  play.dispatch("click");
  now = 2000;
  assert.equal(timer.read().elapsed, 2000);
  play.dispatch("click");
  now = 6000;
  assert.equal(timer.read().elapsed, 2000);
  mode.checked = true;
  mode.dispatch("change");
  assert.equal(toggle.hidden, false);
  toggle.dispatch("click");
  now = 7000;
  play.dispatch("click");
  assert.equal(timer.read().elapsed, 3000);
  mode.checked = false;
  mode.dispatch("change");
  assert.equal(timer.read().running, true);
  now = 8000;
  root.querySelector(".timer-reset").dispatch("click");
  assert.equal(timer.read().running, true);
  now = 9000;
  assert.equal(timer.read().elapsed, 1000);
  root.querySelector(".presenter-scroll").scrollHeight = 300;
  h.main.frame(0);
  h.main.frame(16);
  assert.equal(timer.read().running, false);
  assert.equal(play.textContent, "▶ Play");
});

test("linked countdown changes and reset follow playback without stopping scrolling at expiry", () => {
  let now = 0;
  const h = harness(false);
  const timer = new PresenterTimer(() => now);
  h.context.createPresenter(h.main, false, 0, timer);
  const root = h.host.children[0];
  root.querySelector(".presenter-play").dispatch("click");
  root.querySelector(".timer-seconds").value = "2";
  root.querySelector(".timer-form").dispatch("submit");
  assert.equal(timer.read().running, true);
  now = 3000;
  h.main.tick();
  assert.equal(root.querySelector(".timer-expired").textContent, "Time is up");
  assert.equal(root.querySelector(".presenter-play").textContent, "Ⅱ Pause");
  root.querySelector(".timer-reset").dispatch("click");
  assert.equal(timer.read().running, true);
  assert.equal(root.querySelector(".timer-display").textContent, "00:00:02");
  root.querySelector(".presenter-play").dispatch("click");
  root.querySelector(".timer-elapsed").dispatch("click");
  assert.equal(timer.read().running, false);
  assert.equal(timer.read().duration, null);
});

test("linked playback and timer remain synchronized through picture-in-picture", async () => {
  let now = 0;
  const h = harness(true);
  const timer = new PresenterTimer(() => now);
  h.context.createPresenter(h.main, false, 0, timer);
  const root = h.host.children[0];
  root.querySelector(".presenter-play").dispatch("click");
  now = 2000;
  const opening = root.querySelector(".pip-button").dispatch("click");
  now = 5000;
  h.resolvePip();
  await opening;
  const pip = h.pip.document.body.children[0];
  assert.equal(pip.querySelector(".presenter-play").textContent, "Ⅱ Pause");
  assert.equal(pip.querySelector(".timer-display").textContent, "00:00:05");
  assert.equal(pip.querySelector(".timer-toggle").hidden, true);
  pip.querySelector(".presenter-play").dispatch("click");
  now = 9000;
  h.pip.tick();
  assert.equal(pip.querySelector(".timer-display").textContent, "00:00:05");
  assert.equal(timer.read().running, false);
});

test("ATX cues preserve script content and show clean heading text", () => {
  const h = harness(false);
  const text = "Before\r\n# First ###\r\nBody\n  ## Second\n#not a heading\n####### Too many\n# \nEnd";
  const lines = h.context.scriptLines(text);
  assert.equal(lines.map(line => line.text).join(""), "Before\r\nFirst\r\nBody\n  Second\n#not a heading\n####### Too many\n# \nEnd");
  assert.deepEqual(Array.from(lines.filter(line => line.cue), line => line.text.trim()), ["First", "Second"]);
  assert.equal(text.includes("# First ###"), true);
});

test("cue buttons and configured keyboard keys navigate and keep the guide aligned", () => {
  const h = harness(false);
  h.context.current = () => ({ title: "Test", body: "Intro\n# First\ntext\n## Second\nend" });
  h.context.state.wordGuide = true;
  const originalCreate = h.main.document.createElement;
  let scroll;
  const words = [];
  h.main.document.createElement = tag => {
    const element = originalCreate(tag);
    if (tag === "section") {
      const setMarkup = Object.getOwnPropertyDescriptor(Element.prototype, "innerHTML").set;
      Object.defineProperty(element, "innerHTML", {
        set(value) {
          setMarkup.call(this, value);
          scroll = this.querySelector(".presenter-scroll");
          this.querySelector(".presenter-copy").querySelectorAll = () => words;
        }
      });
    } else if (tag === "span") {
      Object.defineProperty(element, "className", { set(value) {
        if (value === "guide-word") {
          const index = words.length;
          element.getBoundingClientRect = () => ({ top: 100 + index * 100 - scroll.scrollTop });
          words.push(element);
        }
      } });
    }
    return element;
  };
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  const key = (code, keyName = code, target = { closest: () => null }) => {
    let prevented = false;
    h.main.document.dispatch("keydown", { code, key: keyName, target, preventDefault() { prevented = true; } });
    return prevented;
  };
  root.querySelector(".cue-next").dispatch("click");
  assert.equal(scroll.scrollTop, 95);
  assert.match(root.querySelector(".cue-status").textContent, /Cue 1 of 2: First/);
  assert.equal(key("ArrowRight"), true);
  assert.equal(scroll.scrollTop, 295);
  assert.match(root.querySelector(".cue-status").textContent, /Cue 2 of 2: Second/);
  key("ArrowRight");
  assert.equal(scroll.scrollTop, 295);
  key("ArrowLeft");
  assert.equal(scroll.scrollTop, 95);
  root.querySelector(".bind-next").dispatch("click");
  key("Space", " ");
  assert.match(root.querySelector(".binding-message").textContent, /reserved/);
  key("ArrowLeft");
  assert.match(root.querySelector(".binding-message").textContent, /different/);
  key("PageDown");
  assert.equal(h.context.state.nextCueKey, "PageDown");
  assert.equal(key("PageDown", "PageDown", { closest: () => ({}) }), false);
  assert.equal(scroll.scrollTop, 95);
  key("PageDown");
  assert.equal(scroll.scrollTop, 295);
  key("KeyR", "r");
  assert.equal(scroll.scrollTop, 0);
});

test("scripts without cues disable navigation without affecting playback", () => {
  const h = harness(false);
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  assert.equal(root.querySelector(".cue-next").disabled, true);
  assert.equal(root.querySelector(".cue-previous").disabled, true);
  assert.equal(root.querySelector(".cue-status").textContent, "No section cues");
  root.querySelector(".presenter-play").dispatch("click");
  assert.equal(root.querySelector(".presenter-play").textContent, "Ⅱ Pause");
});

test("wake lock follows playback, visibility, end and close", async () => {
  const h = harness(false);
  const locks = [];
  h.main.navigator = { wakeLock: { request: async type => {
    assert.equal(type, "screen");
    const lock = { releases: 0, addEventListener() {}, async release() { this.releases++; } };
    locks.push(lock);
    return lock;
  } } };
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  const play = root.querySelector(".presenter-play");
  play.dispatch("click");
  await new Promise(setImmediate);
  assert.equal(locks.length, 1);
  h.main.document.visibilityState = "hidden";
  h.main.document.dispatch("visibilitychange");
  assert.equal(locks[0].releases, 1);
  h.main.document.visibilityState = "visible";
  h.main.document.dispatch("visibilitychange");
  await new Promise(setImmediate);
  assert.equal(locks.length, 2);
  play.dispatch("click");
  assert.equal(locks[1].releases, 1);
  play.dispatch("click");
  await new Promise(setImmediate);
  root.querySelector(".presenter-scroll").scrollHeight = 300;
  h.main.frame(0);
  h.main.frame(16);
  assert.equal(locks[2].releases, 1);
  root.querySelector(".presenter-scroll").scrollHeight = 1000;
  play.dispatch("click");
  await new Promise(setImmediate);
  root.querySelector(".close-button").dispatch("click");
  assert.equal(locks[3].releases, 1);
});

test("late or denied wake lock requests never interrupt playback or leak a lock", async () => {
  const h = harness(false);
  const errors = [];
  h.context.console = { error: (...args) => errors.push(args) };
  let resolve;
  h.main.navigator = { wakeLock: { request: () => new Promise(done => { resolve = done; }) } };
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  root.querySelector(".presenter-play").dispatch("click");
  root.querySelector(".presenter-play").dispatch("click");
  const lock = { releases: 0, addEventListener() {}, async release() { this.releases++; } };
  resolve(lock);
  await new Promise(setImmediate);
  assert.equal(lock.releases, 1);
  h.main.navigator.wakeLock.request = async () => { throw new Error("denied"); };
  root.querySelector(".presenter-play").dispatch("click");
  await new Promise(setImmediate);
  assert.match(root.querySelector(".wake-status").textContent, /Could not keep/);
  assert.equal(errors.length, 1);
  assert.equal(root.querySelector(".presenter-play").textContent, "Ⅱ Pause");
});

test("pending wake lock is replaced after a pause and resume", async () => {
  const h = harness(false);
  const pending = [];
  h.main.navigator = { wakeLock: { request: () => new Promise(resolve => pending.push(resolve)) } };
  h.context.createPresenter(h.main, false);
  const root = h.host.children[0];
  const play = root.querySelector(".presenter-play");
  play.dispatch("click");
  play.dispatch("click");
  play.dispatch("click");
  const stale = { releases: 0, addEventListener() {}, async release() { this.releases++; } };
  pending[0](stale);
  await new Promise(setImmediate);
  assert.equal(stale.releases, 1);
  assert.equal(pending.length, 2);
  const current = { releases: 0, addEventListener() {}, async release() { this.releases++; } };
  pending[1](current);
  await new Promise(setImmediate);
  root.querySelector(".close-button").dispatch("click");
  assert.equal(current.releases, 1);
});
