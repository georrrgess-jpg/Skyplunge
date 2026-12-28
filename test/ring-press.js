'use strict';
// Measures in a running Bob how long the ring takes from the press until it is painted, and what Bob himself adds to a whole
// use of it. For ring-bench.js on any system, and for windows-ring.js on a real desktop.
const { performance } = require('perf_hooks');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => performance.timeOrigin + performance.now();
const spread = (list) => { const s = [...list].sort((a, b) => a - b), at = (p) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))] * 10) / 10; return { median: at(0.5), p95: at(0.95), most: at(1), n: s.length }; };

/** @returns [ms] from the press to the first frame in which the ring stands on the page and has been handed to the screen */
async function painted(part, n, { gap = 260, move } = {}) {
  const out = [], page = part.window().webContents;
  // A frame is out when the one after it begins.
  await page.executeJavaScript(`window.opened = null; bobApi.on('ring:open', () => requestAnimationFrame(() => requestAnimationFrame(() => (window.opened = performance.timeOrigin + performance.now())))); true`);
  for (let i = 0; i < n; i++) {
    await page.executeJavaScript('window.opened = null; true');
    move?.(i);
    await sleep(20);
    const from = now();
    if (!part.press('')) { await sleep(gap); continue; }
    const at = await page.executeJavaScript('new Promise((go) => { const look = () => (window.opened ? go(window.opened) : setTimeout(look, 2)); look(); })');
    out.push(at - from);
    part.ring.close();
    await sleep(gap);
  }
  return out;
}

module.exports = { painted, spread, sleep, now };
