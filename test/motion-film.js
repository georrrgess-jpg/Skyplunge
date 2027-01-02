// Films what moves in Bob's pages, one picture for each 60th of a second on a clock of its own, and measures what a person
// would see as rough: things that pop up or vanish, that jump, words that are other ones from one picture to the next, and
// words that stand outside of the glass. test/motion-film.test.js holds the bar to limits with it. To look at it yourself:
//   node test/motion-film.js <folder> [which]     puts a sheet of pictures for each change of motion-film-bar.js into the folder (needs ImageMagick)
'use strict';
const fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');

/** Runs in the page before its first line: a clock that stands still when told to, and eyes. */
function clockAndEyes() {
  const real = { now: performance.now.bind(performance), raf: requestAnimationFrame.bind(window), date: Date.now, every: setInterval.bind(window) };
  let frozen = false, at = 0, n = 0, rafs = new Map();
  const timers = new Map(), mine = new WeakSet(), now = () => (frozen ? at : real.now()), begun = real.date() - real.now();
  performance.now = now;
  Date.now = () => Math.round(begun + now());
  const timer = (fn, ms, a, every) => (timers.set(++n, { fn, a, due: now() + Math.max(every ? 4 : 0, +ms || 0), every: every && Math.max(4, +ms || 4) }), n);
  window.setTimeout = (fn, ms, ...a) => timer(fn, ms, a);
  window.setInterval = (fn, ms, ...a) => timer(fn, ms, a, true);
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestAnimationFrame = (fn) => (rafs.set(++n, fn), n);
  window.cancelAnimationFrame = (id) => void rafs.delete(id);
  const due = () => {
    for (const [id, t] of [...timers].sort((a, b) => a[1].due - b[1].due)) if (t.due <= now() && timers.has(id)) {
      if (t.every) t.due += t.every; else timers.delete(id);
      if (typeof t.fn === 'function') t.fn(...t.a);
    }
  };
  const frame = () => { const all = rafs; rafs = new Map(); for (const f of all.values()) f(now()); };
  real.every(() => frozen || due(), 4);
  (function live() { real.raf(() => { if (!frozen) frame(); live(); }); })();
  // What has just begun begins with the next picture, however long this computer took to get here.
  const hold = (fresh = 0) => { for (const a of document.getAnimations()) if (!mine.has(a)) { mine.add(a); a.pause(); if (fresh !== null) a.currentTime = fresh; } else if (a.playState === 'running') a.pause(); };
  // A change that waits for something comes between two pictures: what it sets going must not run off by the clock on the wall.
  const make = Element.prototype.animate;
  let soon = false;
  Element.prototype.animate = function (...a) {
    const r = make.apply(this, a);
    if (frozen && !soon) (soon = true), queueMicrotask(() => { soon = false; if (frozen) hold(); });
    return r;
  };

  const SIGN = /^(?:BUTTON|INPUT|TEXTAREA|SELECT|IMG|CANVAS|KBD)$/;
  const own = (el) => [...el.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue).join('').trim(); // its own words, without those of what is in it
  const leaf = (el) => SIGN.test(el.tagName) || el.tagName === 'svg' || !!own(el);
  // The window's own film also follows the grounds that ::before draws, and takes a line above something for a line; the one of the bar, which came first, does not yet.
  const drawn = (el) => {
    if (window.film.grounds && el.classList.contains('ground')) return true;
    const s = getComputedStyle(el), side = window.film.grounds ? 'Left' : 'Top';
    return +(/[,/] ?([\d.]+)\)$/.exec(/^rgb\(/.test(s.backgroundColor) ? '' : s.backgroundColor)?.[1] ?? 1) > 0.2 || s.backgroundImage !== 'none' || s.boxShadow !== 'none' || (s[`border${side}Width`] !== '0px' && !/, 0\)$/.test(s[`border${side}Color`]));
  };
  /** The place of what is seen: for words the words, and not the empty room their element takes. */
  // A row that is chosen gets a ground, and is the same row all the same: how it was measured first, it is measured on.
  const bare = new WeakMap(), empty = (el) => (bare.has(el) ? bare : bare.set(el, el.tagName === 'BUTTON' && !drawn(el))).get(el);
  const boxOf = (el, box) => {
    if (!box && el.tagName !== 'svg' && (!SIGN.test(el.tagName) || empty(el))) { const g = document.createRange(); g.selectNodeContents(el); const r = g.getBoundingClientRect(); if (r.width) return r; }
    const r = el.getBoundingClientRect();
    if (el.classList.contains('ground')) {
      const m = new DOMMatrix(getComputedStyle(el, '::before').transform); // its ground is what is seen of it, and that may still have another size
      return m.isIdentity ? r : new DOMRect(r.left + m.e, r.top + m.f, r.width * m.a, r.height * m.d);
    }
    if (el.tagName !== 'IMG' || !el.naturalWidth || getComputedStyle(el).objectFit !== 'contain') return r;
    const k = Math.min(r.width / el.naturalWidth, r.height / el.naturalHeight), w = el.naturalWidth * k, h = el.naturalHeight * k; // the picture, and not the room around it
    return new DOMRect(r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h);
  };
  const visible = (el, box) => {
    if (!el.checkVisibility()) return null; // such as what lies in a fold that is closed
    const r = boxOf(el, box);
    let o = 1, x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(innerWidth, r.right), y1 = Math.min(innerHeight, r.bottom);
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e), cut = /^inset\(([^)]*?)(?: round.*)?\)/.exec(s.clipPath);
      if ((s.visibility === 'hidden' && e === el) || s.display === 'none') return null;
      if (s.display === 'contents') continue;
      if (/inset\(50%\)/.test(s.clipPath)) return null; // only for those who listen
      o *= +s.opacity;
      if (cut || (e !== el && (s.overflowX !== 'visible' || s.overflowY !== 'visible'))) {
        const q = e.getBoundingClientRect(), m = cut ? cut[1].split(' ').map((v) => parseFloat(v) || 0) : [0], [top, right = top, bottom = top, left = right] = m;
        const y = cut || s.overflowY !== 'visible';
        [x0, x1] = [Math.max(x0, q.left + left), Math.min(x1, q.right - right)];
        if (y) [y0, y1] = [Math.max(y0, q.top + top), Math.min(y1, q.bottom - bottom)];
      }
    }
    const area = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
    return { x: r.left, y: r.top, w: r.width, h: r.height, x0, x1, o, area, all: r.width * r.height };
  };
  const ids = new WeakMap(), like = (s) => s.replace(/\d/g, '0');
  let count = 0, last = {};
  /** How far apart, in the page or on the card that carries them: what stands still on a card that travels has not gone anywhere. */
  const apart = (a, b) => Math.min(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), Math.abs(a.x - a.on.x - b.x + b.on.x) + Math.abs(a.y - a.on.y - b.y + b.on.y));
  /** Of all that fits the one that stood nearest: a list has many signs without a word. */
  const nearest = (one, fits) => Object.entries(last).filter(fits).sort((a, b) => apart(a[1], one) - apart(b[1], one))[0];
  window.film = {
    hold: () => hold(),
    freeze() { at = real.now(); frozen = true; hold(null); last = {}; },
    thaw() { frozen = false; for (const a of document.getAnimations()) a.play(); },
    /** One picture further. */
    async step(dt = 1000 / 60) {
      at += dt;
      hold();
      for (const a of document.getAnimations()) {
        const end = a.effect.getComputedTiming().endTime, t = (+a.currentTime || 0) + dt * (a.playbackRate || 1);
        if (t >= end) try { a.finish(); } catch { a.currentTime = end; } else a.currentTime = t;
      }
      due();
      hold();
      frame();
      hold();
      for (let i = 0; i < 6; i++) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
      hold();
    },
    /** All that is seen in this picture. A copy that takes the place of something on its way out counts as that same thing. */
    look(ignore) {
      const seen = {}, copies = [];
      for (const el of document.body.querySelectorAll('*')) {
        if (!(el instanceof HTMLElement || el.tagName === 'svg') || el.closest('svg') !== (el.tagName === 'svg' ? el : null) || el.closest('.only-read') || el.dataset.shell !== undefined || (ignore && el.matches(ignore))) continue;
        const box = !leaf(el);
        if ((box || (el.tagName === 'BUTTON' && (!el.innerText.trim() || el.matches('.ground')))) && !drawn(el)) continue;
        const v = visible(el, box);
        if (!v || v.all < 40 || v.o < 0.03) continue; // what is only covered is known all the same: to be uncovered is no pop
        if (!ids.has(el)) ids.set(el, ++count);
        const cls = String(el.className?.baseVal ?? el.className).trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
        const kind = el.tagName.toLowerCase() + (el.id ? `#${el.id}` : ''), text = own(el);
        const on = el.closest('[data-leaving]')?.getBoundingClientRect();
        const one = { ...v, on: { x: on?.x || 0, y: on?.y || 0 }, el: () => el, box, kind, text, name: `${kind}${cls && `.${cls}`}${text && ` “${text.slice(0, 24)}”`}` };
        if (el.closest('.parting')) {
          one.copy = text.length < 2; // a figure that rolls
          if (!last[ids.get(el)]) { copies.push([el, one]); continue; }
        } else if (!last[ids.get(el)]) { // drawn anew where it stood: nobody sees that
          const same = nearest(one, ([id, l]) => !seen[id] && !l.taken && like(l.kind) === like(kind) && like(l.text) === like(text) && apart(l, one) < (window.film.grounds ? 24 : 3) && !document.contains(l.el()));
          if (same) (same[1].taken = true), ids.set(el, +same[0]);
        }
        seen[ids.get(el)] = one;
      }
      for (const [el, one] of copies) {
        const was = nearest(one, ([id, l]) => (!seen[id] || seen[id].text !== l.text) && l.kind.split('#')[0] === one.kind.split('#')[0] && l.text === one.text && !l.taken && apart(l, one) < 24);
        // It stands elsewhere now, and fades in there, while this copy of it fades where it stood: the copy is what was seen there.
        const left = !was && nearest(one, ([id, l]) => seen[id] && seen[id].text === l.text && l.kind === one.kind && l.text === one.text && !l.taken && apart(l, one) < 12 && apart(l, seen[id]) > 24);
        if (left) {
          const [id] = left, there = seen[id], before = nearest(there, ([i, l]) => !seen[i] && l.kind === there.kind && l.text === there.text && !l.taken && apart(l, there) < 12);
          ids.set(there.el(), before ? +before[0] : ++count), (seen[ids.get(there.el())] = there), ids.set(el, +id), (seen[id] = one), (one.copy = false);
          continue;
        }
        if (was && !seen[was[0]]) ids.set(el, +was[0]);
        one.copy = !was || ids.get(el) !== +was[0] || one.copy; // the words that something had which is still there
        seen[ids.get(el)] = one;
      }
      return (last = seen);
    },
  };
}

/** What is rough in these pictures. A list of { at: ms, name, … } for each kind, `kick`: how much of its way a thing goes in its
 *  quickest picture (0.15 is smooth, 1 is a jump), and `ms`: how long something moves. */
function judge(frames, { over } = {}) {
  const N = frames.length, ids = new Set(frames.flatMap((f) => Object.keys(f))), out = { popIn: [], popOut: [], jumps: [], cuts: [], spill: [] }, kicks = [];
  const ms = (i) => Math.round((i * 1000) / 60), big = (v) => v.area > 0.3 * v.all && v.area > 120;
  const edge = frames.map((f) => Object.values(f).find((v) => v.kind === over)), stands = (i) => !edge[i] || !edge[i - 1] || ['x', 'y', 'w', 'h'].every((k) => Math.abs(edge[i][k] - edge[i - 1][k]) < 4); // what its own edge covers or uncovers on its way is as it should be
  let first = N, end = 0;
  for (const id of ids) {
    const s = frames.map((f) => f[id]);
    for (let i = 1; i < N; i++) {
      const a = s[i - 1], b = s[i];
      if (!a && !b) continue;
      if (!a || !b || ['x', 'y', 'w', 'h'].some((k) => Math.abs(a[k] - b[k]) > 0.3) || Math.abs(a.o - b.o) > 0.01) (first = Math.min(first, i)), (end = i > end ? i : end);
      if (!a && big(b) && b.o >= 0.6 && !b.copy) out.popIn.push({ at: ms(i), name: b.name });
      if (!b && big(a) && a.o >= 0.4 && !(a.copy && a.text.length < 2)) out.popOut.push({ at: ms(i), name: a.name });
      if (!a || !b || a.o < 0.25 || b.o < 0.25) continue;
      if (stands(i) && Math.abs(a.area - b.area) > 0.6 * b.all && b.all > 120 && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 12) (b.area > a.area ? out.popIn : out.popOut).push({ at: ms(i), name: b.name, way: 'covered' }); // cut off by something from one picture to the next
      if (a.text !== b.text && a.text.replace(/\d/g, '0') !== b.text.replace(/\d/g, '0')) { out.cuts.push({ at: ms(i), name: `${a.name} to “${b.text.slice(0, 24)}”` }); continue; }
      for (const k of b.box ? ['x', 'y', 'w', 'h'] : ['x', 'y']) {
        if (!a.area && !b.area) break; // below the edge of what is scrolled nobody sees it
        const d = Math.abs(b[k] - a[k]), beside = Math.max(Math.abs(a[k] - (s[i - 2] || a)[k]), Math.abs((s[i + 1] || b)[k] - b[k]));
        if (d >= 6 && beside < d * 0.2) out.jumps.push({ at: ms(i), name: b.name, way: `${k} ${Math.round(b[k] - a[k])}` });
      }
    }
    for (const k of ['x', 'y', 'w', 'h']) {
      const v = s.map((q) => (q?.text === s.find(Boolean).text ? q[k] : NaN)), seen = v.filter((q) => !Number.isNaN(q)), way = Math.max(...seen) - Math.min(...seen);
      if (seen.length > 2 && way >= 24) kicks.push([Math.max(...v.slice(1).map((q, i) => ((s[i]?.area || s[i + 1]?.area) && s[i]?.o >= 0.25 && s[i + 1]?.o >= 0.25 ? Math.abs(q - v[i]) || 0 : 0))) / way, `${s.find(Boolean).name} ${k}`]);
    }
  }
  if (over) frames.forEach((f, i) => {
    const g = Object.values(f).find((v) => v.kind === over);
    if (g) for (const v of Object.values(f)) if (!v.box && v.area > 20 && v.text && v.o > 0.1 && (v.x0 < g.x - 2 || v.x1 > g.x + g.w + 2)) out.spill.push({ at: ms(i), name: v.name });
  });
  kicks.sort((a, b) => a[0] - b[0]);
  return { ...out, kick: kicks.length ? +kicks[kicks.length >> 1][0].toFixed(2) : 0, most: +(kicks.at(-1)?.[0] || 0).toFixed(2), quickest: kicks.at(-1)?.[1] || '', ms: end >= first ? ms(end - first + 1) : 0 };
}

/** Films one change. @param change runs in the page  @param o.again [picture, change] while that is on its way
 *  @param o.over the kind of the thing words must not stand outside of, such as 'div#glass'  @param o.sheet a file for the pictures */
async function shoot(p, change, { frames = 36, again = [], over, ignore, sheet, clip, every = 3 } = {}) {
  const cdp = p.context().newCDPSession(), shots = [], seen = [];
  const take = async (i) => {
    seen.push(await p.evaluate((ignore) => window.film.look(ignore), ignore));
    if (sheet && (i % every === 0 || i < 3)) shots.push([i, Buffer.from((await cdp.send('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { scale: 1, ...clip } }) })).data, 'base64')]);
  };
  await p.evaluate(() => window.film.freeze());
  await take(0);
  const now = (what) => p.evaluate(`async () => { const r = (${what})(); window.film.hold(); await r; window.film.hold(); }`); // held at once, or a busy computer would have it half over
  await now(change);
  for (let i = 1; i <= frames; i++) {
    for (const [when, what] of [].concat(again.length && !Array.isArray(again[0]) ? [again] : again)) if (when === i) await now(what);
    await p.evaluate(() => window.film.step());
    await take(i);
  }
  await p.evaluate(() => window.film.thaw());
  if (sheet) {
    const dir = fs.mkdtempSync(path.join(path.dirname(sheet), 'film-'));
    const files = shots.map(([i, data]) => { const f = path.join(dir, `${String(i).padStart(3, '0')}.png`); fs.writeFileSync(f, data); return ['-label', `${Math.round((i * 1000) / 60)} ms`, f]; });
    execFileSync('montage', [...files.flat(), '-tile', '5x', '-geometry', '+4+4', '-background', '#555', '-fill', 'white', sheet]);
    fs.rmSync(dir, { recursive: true });
  }
  return judge(seen, { over });
}

/** Opens a page with the clock and the eyes in it. */
async function filmed(browser, t, file, width, height, preload, fixture) {
  const p = await browser.page(t);
  await p.context().newCDPSession().send('Page.addScriptToEvaluateOnNewDocument', { source: `(${clockAndEyes})()` });
  // Before the page is there: Windows on a server has its animations off, and a change that comes later is one thing more that happens in it.
  await p.context().newCDPSession().send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await p.open(file, width, height, preload, fixture);
  return p;
}
module.exports = { filmed, shoot, judge };

if (require.main === module) (async () => {
  const [, , to, which] = process.argv, { CASES, film } = require('./motion-film-bar');
  if (!to) return console.log('node test/motion-film.js <folder> [which]');
  fs.mkdirSync(to, { recursive: true });
  const browser = require('./ui-browser').launch(), all = { popIn: 0, popOut: 0, jumps: 0, cuts: 0, spill: 0 };
  try {
    for (const name of Object.keys(CASES).filter((n) => !which || new RegExp(which).test(n))) {
      const { errors, ...r } = await film(browser, null, name, { sheet: path.join(path.resolve(to), `${name}.png`) });
      for (const k of Object.keys(all)) all[k] += r[k].length;
      console.log(name.padEnd(18), `${r.ms} ms, kick ${r.kick} (most ${r.most}: ${r.quickest})`, ...Object.keys(all).filter((k) => r[k].length).map((k) => `\n   ${k}: ${r[k].slice(0, 6).map((x) => `${x.at} ms ${x.name} ${x.way || ''}`).join(' | ')}`), errors.length ? `\n   ${errors[0]}` : '');
    }
    console.log(JSON.stringify(all));
  } finally { await browser.close(); }
})();
