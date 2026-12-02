"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const PresenterTimer = require("./timer.js");

test("elapsed time starts, pauses, resumes and resets without accruing while paused", () => {
  let now = 1000;
  const timer = new PresenterTimer(() => now);
  assert.deepEqual(timer.read(), { duration: null, elapsed: 0, running: false, expired: false });
  timer.start();
  now += 3500;
  timer.pause();
  now += 20000;
  assert.equal(timer.read().elapsed, 3500);
  timer.start();
  now += 2500;
  assert.equal(timer.read().elapsed, 6000);
  timer.reset();
  assert.deepEqual(timer.read(), { duration: null, elapsed: 0, running: false, expired: false });
});

test("countdown clamps delayed expiry at zero until reset", () => {
  let now = 0;
  const timer = new PresenterTimer(() => now);
  timer.configure(5000);
  timer.start();
  now = 1500;
  timer.pause();
  now = 40000;
  assert.equal(timer.read().elapsed, 1500);
  timer.start();
  now = 60000;
  assert.deepEqual(timer.read(), { duration: 5000, elapsed: 5000, running: false, expired: true });
  timer.start();
  assert.equal(timer.read().expired, true);
  timer.reset();
  assert.deepEqual(timer.read(), { duration: 5000, elapsed: 0, running: false, expired: false });
  timer.configure(null);
  assert.equal(timer.read().duration, null);
});

test("invalid countdown durations are rejected without changing the timer", () => {
  const timer = new PresenterTimer(() => 0);
  for (const value of [0, -1, NaN, Infinity, 1.5]) {
    assert.throws(() => timer.configure(value), RangeError);
  }
  assert.deepEqual(timer.read(), { duration: null, elapsed: 0, running: false, expired: false });
});
