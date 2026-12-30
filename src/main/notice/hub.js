'use strict';
// What moves on this PC, told the moment it happens, for whoever waits for something: what the person presses, a window that
// comes to the front, opens, closes or gets another title, and the keyboard going elsewhere. Windows tells that by itself (see
// events-worker.js), so nobody has to ask it again and again. It is listened to only while somebody waits. Which window it was
// is all that is told, and with a press of the mouse the title that it had just then: no words and no keys, and nothing is kept.
const path = require('path');
const EventEmitter = require('events');
const { known } = require('../leave');

const LINGER_MS = 8000; // the next wait often comes soon, and starting anew takes a moment
const ONE_PRESS_MS = 140; // a button that is held down is told of again and again
const HIS_MS = 150; // so long after a step of Bob's own a press is his, see poll() in ../input/index.js

class Hub extends EventEmitter {
  /** @param make starts the worker that listens to Windows; tests play the events themselves */
  constructor({ input, make = process.platform === 'win32' ? () => known(new (require('worker_threads').Worker)(path.join(__dirname, 'events-worker.js'))) : null }) {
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
      this.sharp = false; // whether the worker sees the presses of the mouse
      const worker = (this.worker = this.make());
      worker.on('message', (list) => this.worker === worker && Array.isArray(list) && this.moved(list));
      // Without it the slow look that goes on beside it has to do.
      worker.on('error', (e) => {
        if (this.worker === worker) this.worker = null, this.sharp = false;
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
    this.sharp = false;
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
    if (mouse && this.sharp) return; // the worker has seen it better: when it was, and on which page
    if (again && mouse === this.wasMouse) return;
    this.wasMouse = mouse;
    this.pressAt = at;
    this.emit('press', { x: p.x, y: p.y, mouse: !!mouse, at });
  }

  /** A press of the mouse as the worker saw it. @param p { id, title: the window in front then, x, y, at } */
  clicked({ id, title, x, y, at }) {
    const { input } = this, { share } = input;
    if (input.gliding || Math.abs(at - (input.injectedAt || 0)) < HIS_MS) return; // Bob's own
    if (share?.active && !share.isHis(share.displayAt({ x, y }))) return; // in their own window, see ../desk/share.js
    this.pressAt = this.downAt = at;
    this.wasMouse = true;
    this.emit('press', { x, y, mouse: true, at, on: { id: String(id || ''), title } });
  }

  /** @param list [{ what: 'front' | 'shown' | 'gone' | 'title' | 'focus', id }], and { what: 'ready' } or { what: 'press' } from the worker */
  moved(list) {
    if (list.some((e) => e.what === 'ready' || e.what === 'press')) {
      this.sharp ||= list.some((e) => e.what === 'ready');
      list.filter((e) => e.what === 'press').forEach((e) => this.clicked(e));
      if (!(list = list.filter((e) => e.what !== 'ready' && e.what !== 'press')).length) return;
    }
    this.movedAt = Date.now();
    this.emit('moved', list);
  }
}

module.exports = { Hub };
