"use strict";

class PresenterTimer {
  constructor(now = () => Date.now()) {
    this.now = now;
    this.duration = null;
    this.elapsed = 0;
    this.startedAt = null;
  }

  read() {
    const elapsed = this.elapsed + (this.startedAt === null ? 0 : Math.max(0, this.now() - this.startedAt));
    if (this.duration !== null && elapsed >= this.duration) {
      this.elapsed = this.duration;
      this.startedAt = null;
    }
    return {
      duration: this.duration,
      elapsed: this.duration === null ? elapsed : Math.min(elapsed, this.duration),
      running: this.startedAt !== null,
      expired: this.duration !== null && elapsed >= this.duration
    };
  }

  start() {
    const current = this.read();
    if (!current.running && !current.expired) this.startedAt = this.now();
  }

  pause() {
    const current = this.read();
    this.elapsed = current.elapsed;
    this.startedAt = null;
  }

  reset() {
    this.elapsed = 0;
    this.startedAt = null;
  }

  configure(duration) {
    if (duration !== null && (!Number.isSafeInteger(duration) || duration <= 0)) throw new RangeError("Countdown duration must be a positive integer.");
    this.duration = duration;
    this.reset();
  }
}

if (typeof module !== "undefined" && module.exports) module.exports = PresenterTimer;
