'use strict';
// Waiting for a sign on the screen. Nothing is looked at again and again: something has to have moved first, told by hub.js,
// and then it is looked at a few times, ever more seldom, as a page takes a moment to come. Beside that goes a slow look, for
// what tells nobody. First what costs nothing (which window, its title, a box on top of it), and only then what is in it.
// Every wait has an end: a sign, a stop, or a limit.
const { Aborted } = require('../input');

const TIMES = {
  soon: [40, 140, 300, 520, 820, 1250, 1900, 2800, 4200, 6000], // after something has moved
  slow: 2500, // and without that: the look for what tells nobody
  still: 45e3, // after so long without any move even that one gets rarer
  slower: 7000,
  apart: 130, // two looks are at least so far from each other, however much is typed
};

class Wait {
  /** @param now () => { id, title, boxes: [ids] } what can be told without looking into a window */
  constructor({ hub, now, times = {} }) {
    Object.assign(this, { hub, now, times: { ...TIMES, ...times } });
  }

  /**
   * @param signs [{ look: async (now, { acted, mouse, idle, moved, at }) => true | 'perhaps' | false, holds: ms }] in the order in which they count.
   *   `holds`: it has to be so for that long, as a page may be empty for a moment between two others
   * @param most ms until the wait is over whatever happens  @param quiet ms without a press of theirs until it is
   * @returns { sign, sure } or { late: true }
   */
  async until(signs, { signal, most = 15 * 60e3, quiet = most, going = () => true } = {}) {
    const { hub, times } = this, began = Date.now(), release = hub.hold();
    let wake = null, last = began, acted = 0, mouse = false, looked = 0, was = this.now(), moved = true, focus = false;
    const since = new Map();
    const stir = () => {
      last = Date.now();
      wake?.();
    };
    const pressed = (p) => {
      acted = Date.now();
      mouse = !!p?.mouse;
      stir();
    };
    const told = (list) => {
      // The keyboard goes about all the time, also by itself. It tells of nothing but itself.
      if (list.every((e) => e.what === 'focus')) focus = true;
      else moved = true;
      stir();
    };
    hub.on('press', pressed);
    hub.on('moved', told);
    signal?.addEventListener('abort', stir);
    try {
      for (;;) {
        if (signal?.aborted) throw new Aborted();
        if (!going()) return { off: true };
        const at = Date.now();
        if (at - began > most || at - Math.max(acted, began) > quiet) return { late: true };
        const now = this.now(), other = now.id !== was.id || now.title !== was.title || String(now.boxes) !== String(was.boxes);
        if (other) last = at;
        looked = at;
        const state = { acted, mouse, idle: acted ? at - acted : at - began, moved: moved || other, focus, at, began };
        moved = focus = false;
        was = now;
        for (const sign of signs) {
          const yes = await Promise.resolve(sign.look(now, state)).catch(() => false);
          if (signal?.aborted) throw new Aborted();
          if (!yes) {
            since.delete(sign);
            continue;
          }
          if (!since.has(sign)) since.set(sign, Date.now());
          if (Date.now() - since.get(sign) >= (sign.holds || 0)) return { sign, sure: yes !== 'perhaps' };
        }
        const over = Date.now(), age = over - last, next = times.soon.find((ms) => ms > age);
        const hold = [...since].map(([sign, from]) => from + sign.holds - over);
        const slow = over - Math.max(last, began) > times.still ? times.slower : times.slow;
        const rest = Math.max(looked + times.apart - over, Math.min(next ? next - age : slow, ...hold), 5);
        await new Promise((resolve) => {
          const go = () => {
            clearTimeout(timer);
            wake = null;
            resolve();
          };
          const timer = setTimeout(go, rest);
          // Woken at once, unless he has only just looked. Then the look follows as soon as it may.
          wake = () => {
            if (signal?.aborted) return go();
            const left = looked + times.apart - Date.now();
            if (left <= 0) return go();
            wake = () => signal?.aborted && go();
            clearTimeout(timer);
            setTimeout(go, left);
          };
        });
      }
    } finally {
      hub.off('press', pressed);
      hub.off('moved', told);
      signal?.removeEventListener('abort', stir);
      release();
    }
  }
}

module.exports = { Wait, TIMES };
