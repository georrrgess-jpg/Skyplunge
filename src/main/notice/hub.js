'use strict';
// What moves on this PC, told the moment it happens, for whoever waits for something: what the person presses, a window that
// comes to the front, opens, closes or gets another title, and the keyboard going elsewhere. Windows tells that by itself (see
// events-worker.js), so nobody has to ask it again and again. It is listened to only while somebody waits. Which window it was
// is all that is told: no title, no words and no keys, and nothing is kept.
const path = require('path');
const EventEmitter = require('events');

const LINGER_MS = 8000; // the next wait often comes soon, and starting anew takes a moment
const ONE_PRESS_MS = 140; // a button that is held down is told of again and again

class Hub extends EventEmitter {
  /** @param make starts the worker that listens to Windows; tests play the events themselves */
  constructor({ input, make = process.platform === 'win32' ? () => new (require('worker_threads').Worker)(path.join(__dirname, 'events-worker.js')) : null }) {
    super();
    Object.assign(this, { input, make, holds: 0, worker: null, pressAt: 0, downAt: 0 });
    this.setMaxListeners(0);
    this.onUser = (p) => this.user(p);
  }

  /** Listens until the function it gives back is called. */
  hold() {
    if (!this.holds++) this.start();
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      if (!--this.holds) this.lingers();
    };
  }

  start() {
    clearTimeout(this.over);
    if (this.awake) return;
    this.awake = true;
    this.input.startWatching?.();
    this.input.on('user', this.onUser);
    if (!this.make) return;
    try {
      const worker = (this.worker = this.make());
      worker.on('message', (list) => this.worker === worker && Array.isArray(list) && this.moved(list));
      // Without it the slow look that goes on beside it has to do.
      worker.on('error', (e) => {
        if (this.worker === worker) this.worker = null;
        console.error('Window events:', e.message);
      });
      worker.unref?.();
    } catch (e) {
      this.worker = null;
      console.error('Window events:', e.message);
    }
  }

  lingers() {
    this.over = setTimeout(() => this.holds || this.stop(), LINGER_MS);
    this.over.unref?.();
  }

  stop() {
    clearTimeout(this.over);
    if (!this.awake) return;
    this.awake = false;
    this.input.off?.('user', this.onUser);
    this.worker?.postMessage('stop');
    this.worker = null;
  }

  user(p) {
    if (!p?.pressed) return; // where the pointer goes says nothing
    const at = Date.now(), again = at - this.downAt < ONE_PRESS_MS;
    this.downAt = at;
    let mouse = p.button;
    if (mouse === undefined) {
      try {
        mouse = this.input.raw?.buttonDown ? !!this.input.raw.buttonDown() : true;
      } catch {
        mouse = false;
      }
    }
    if (again && mouse === this.wasMouse) return;
    this.wasMouse = mouse;
    this.pressAt = at;
    this.emit('press', { x: p.x, y: p.y, mouse: !!mouse, at });
  }

  /** @param list [{ what: 'front' | 'shown' | 'gone' | 'title' | 'focus', id }] */
  moved(list) {
    this.movedAt = Date.now();
    this.emit('moved', list);
  }
}

module.exports = { Hub };
