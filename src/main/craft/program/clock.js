'use strict';
// A game is tried twice with the same luck and the same time, once with keys and once without: when nothing is different then,
// the keys do nothing. For that the page gets a clock and dice of Bob's own, before anything of it has run.

/** Sent into the page as text. */
function clock() {
  let now = 1e6, id = 0, seed = 12345;
  const jobs = new Map(), epoch = 1.75e12;
  Math.random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  performance.now = () => now - 1e6;
  const Real = Date;
  window.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(epoch + now); } static now() { return epoch + now; } };
  const set = (fn, ms, every, args) => { jobs.set(++id, { at: now + Math.max(1, Number(ms) || 0), every: every ? Math.max(4, Number(ms) || 0) : 0, fn: () => (typeof fn === 'function' ? fn(...args) : 0) }); return id; };
  window.setTimeout = (fn, ms, ...args) => set(fn, ms, false, args);
  window.setInterval = (fn, ms, ...args) => set(fn, ms, true, args);
  window.clearTimeout = window.clearInterval = window.cancelAnimationFrame = (n) => { jobs.delete(n); };
  window.requestAnimationFrame = (fn) => { jobs.set(++id, { at: now + 1000 / 60, frame: true, fn }); return id; };
  const key = (type, k) => {
    const e = new KeyboardEvent(type, { ...k, bubbles: true, cancelable: true });
    for (const [n, v] of [['keyCode', k.vk], ['which', k.vk]]) Object.defineProperty(e, n, { value: v });
    (document.activeElement || document.body).dispatchEvent(e);
  };
  /** Lets so many ms go by at once. @returns how long a frame really took, and what went wrong */
  window.__bobClock = {
    key,
    run(ms, k) {
      const end = now + ms, from = Real.now();
      let frames = 0, wrong = '', press = now;
      while (now < end && !wrong && Real.now() - from < 6000) {
        if (k && now >= press) { key('keydown', { ...k, repeat: press > end - ms }); press = now + 60; }
        now += 1000 / 60;
        for (const [n, j] of [...jobs].sort((a, b) => a[1].at - b[1].at)) {
          if (j.at > now || !jobs.has(n)) continue;
          if (j.every) j.at += j.every; else jobs.delete(n);
          try { j.fn(j.frame ? now - 1e6 : undefined); } catch (e) { wrong = String(e?.stack || e).split('\n').slice(0, 3).join(' '); break; }
        }
        frames++;
      }
      if (k) key('keyup', k);
      return { frames, each: (Real.now() - from) / Math.max(1, frames), wrong, busy: jobs.size };
    },
  };
}

const KEYS = {
  left: { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37 }, right: { key: 'ArrowRight', code: 'ArrowRight', vk: 39 }, up: { key: 'ArrowUp', code: 'ArrowUp', vk: 38 }, down: { key: 'ArrowDown', code: 'ArrowDown', vk: 40 },
  space: { key: ' ', code: 'Space', vk: 32 }, enter: { key: 'Enter', code: 'Enter', vk: 13 }, w: { key: 'w', code: 'KeyW', vk: 87 }, a: { key: 'a', code: 'KeyA', vk: 65 }, s: { key: 's', code: 'KeyS', vk: 83 }, d: { key: 'd', code: 'KeyD', vk: 68 },
};
/** The keys that a page tells people to use. */
function told(text) {
  const out = [];
  if (/\barrows?\b|←|→|↑|↓|\bleft (?:and|\/|or) right\b/i.test(text)) out.push('left', 'right', 'up', 'down');
  if (/\bspace ?(?:bar)?\b/i.test(text)) out.push('space');
  if (/\bwasd\b|\bw\s*\/\s*a\b/i.test(text)) out.push('w', 'a', 's', 'd');
  return out;
}
module.exports = { clock, KEYS, told };
