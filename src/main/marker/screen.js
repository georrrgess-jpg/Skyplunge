'use strict';
// Marks over any window that is no linked tab: Word, a PDF, a mail, another browser. The words are found with the text
// recognition of Windows, and the marks lie on a see-through window of Bob's, so that nothing in the document changes. When
// it is scrolled they go, and come back at the new place once it is still.
const { current, still, inspect, snapshot, read } = require('../translation/target');
const { compare, unchanged } = require('../translation/layout');
const { project } = require('../easier/reading');
const { KINDS } = require('./choose');
const { columns, paragraphs, locate, dark } = require('./find');

const LOOK_MS = 200, QUIET_MS = 450, TIRED_MS = 12 * 60e3, SPINS = 14;
const HERE = { boxes: true }; // a reader or a notepad has its whole text in one box, and this look stays on the PC
const ENOUGH = 120; // words, or the program does not really tell its text

/** @param told (what) => the part learns of 'gone' */
function screen(ctx, { told = () => {}, now = Date.now, later = setTimeout } = {}) {
  let up = null, timer = null, turn = 0;
  const bound = [], { input } = ctx, keys = ctx.electron?.globalShortcut;
  const allowed = () => !ctx.eyes?.restricted?.(null);
  const pulse = () => { const raw = input.raw; return raw?.inputStamp ? { stamp: raw.inputStamp(), ...raw.cursor() } : {}; };

  /** What the window in front says. @returns { target, blocks, title, file, link, lang } */
  async function text(signal) {
    if (!allowed()) throw Error('Screen reading is paused, so I can’t see the text.');
    const target = current(ctx);
    if (target.browser) await inspect(ctx, target, signal);
    const title = target.title.replace(/ [-–—] [^-–—]*$/, '');
    // The whole document, if it is a file: then the marks are those of all of it, and not of one screen.
    const file = target.browser ? '' : await Promise.resolve(ctx.parts.spaces?.look?.shown?.({ id: target.id, title: target.title, exe: target.exe })).catch(() => '');
    if (file && require('./files').kindOf(file)) {
      const doc = await require('./files').read(file, signal).catch(() => null);
      if (doc && !doc.scan) return { target, ...doc, title: require('node:path').basename(file), file, link: '' };
    }
    await inspect(ctx, target, signal);
    const said = await ctx.uia.text?.(target.id, { page: target.browser }).catch(() => '') || '';
    still(ctx, target, signal);
    const link = target.browser && target.address ? (/^https?:/i.test(target.address) ? target.address : 'https://' + target.address) : '';
    if (said.split(/\s+/).length >= ENOUGH) return { target, blocks: said.split(/\n+/).filter((s) => s.trim()).map((s) => ({ kind: s.trim().split(/\s+/).length < 9 && !/[.!?:;]["”’)]*\s*$/.test(s) ? 'h' : 'p', text: s.trim() })), title, link, file: file || '' };
    const { frame, redactions } = await snapshot(ctx, target, signal), lines = await read(ctx, frame, signal);
    return { target, blocks: paragraphs(columns(lines, frame, redactions)), title, link, file: file || '', part: true };
  }

  const list = () => up.result.views[up.view];
  const label = () => ({ at: list().indexOf(up.at) + 1, of: list().length });

  /** Looks where the marks are now, and draws them. @returns how many of them can be seen */
  async function place(signal) {
    const mine = ++turn, { target, result } = up;
    const shot = await snapshot(ctx, target, signal, HERE), gray = compare(null, shot.frame).gray;
    const lines = await read(ctx, shot.frame, signal), found = locate([...new Set(Object.values(result.views).flat())].sort((a, b) => a - b).map((n) => result.list[n - 1]), columns(lines, shot.frame, shot.redactions));
    const night = new Map([...found].map(([n, boxes]) => [n, dark(shot.frame, boxes[0])]));
    const after = await snapshot(ctx, target, signal, HERE), { areas } = compare(gray, after.frame);
    if (mine !== turn || !up || !allowed()) return 0;
    up.seen = new Map([...found].filter(([, boxes]) => unchanged(boxes, areas, shot.frame).length === boxes.length).map(([n, boxes]) => [n, { boxes, night: night.get(n) }]));
    up.frame = { w: shot.frame.w, h: shot.frame.h };
    still(ctx, target, signal);
    draw();
    return list().filter((n) => up.seen.has(n)).length;
  }
  function draw() {
    const { target, frame, seen, at, result } = up, shown = new Map(), { area } = target, light = ctx.parts.signals;
    for (const n of list()) {
      const it = seen.get(n);
      if (!it) continue;
      let first = it.boxes[0];
      for (const { d, boxes } of project(ctx, target, frame, [{ marks: it.boxes }], 0, 'mark')) {
        if (!shown.has(d.id)) shown.set(d.id, { d, marks: [] });
        shown.get(d.id).marks.push({ kind: KINDS.indexOf(result.kindOf(n)), night: it.night, now: n === at, boxes, left: first ? boxes[0].x - (first.x - first.left) * boxes[0].w / first.w : boxes[0].x });
        first = null;
      }
    }
    // The counter stands at the right edge of the window.
    const middle = ctx.toDip({ x: area.x + area.w - 1, y: area.y + area.h / 2 }), d = ctx.screen.getDisplayNearestPoint(middle);
    if (!shown.has(d.id)) shown.set(d.id, { d, marks: [] });
    const nights = [...seen.values()].filter((s) => s.night).length;
    if (up.on && [...up.on].some((id) => !shown.has(id))) light.clear('marks');
    up.on = new Set(shown.keys());
    for (const s of shown.values()) light.show(s.d, 'marks', { marks: s.marks, ...(s.d.id === d.id && { count: { ...label(), x: Math.min(middle.x - d.bounds.x, d.bounds.width), y: middle.y - d.bounds.y, night: nights > seen.size / 2 } }) });
    up.drawn = true;
    up.input = pulse();
    hold();
  }
  /** Down, Up and Escape belong to the marks only while they can be seen. */
  function hold() {
    if (bound.length || !keys) return;
    for (const [key, run] of [['Down', () => step(1)], ['Up', () => step(-1)], ['Escape', () => close('escape')]]) {
      try { if (keys.register(key, () => { if (up) Promise.resolve(run()).catch(() => {}); })) bound.push(key); } catch {}
    }
  }
  function free() { for (const key of bound.splice(0)) keys.unregister(key); }
  function wipe() {
    free();
    turn++;
    if (up?.drawn) ctx.parts.signals?.clear('marks');
    if (up) up.drawn = false;
  }

  async function watch() {
    if (!up) return;
    const mine = up;
    try {
      if (ctx.talk.account !== up.account || now() - up.used > TIRED_MS || !allowed()) return close('tired');
      const front = String(input.raw.foreground()) === String(up.target.id);
      if (!front) {
        if (up.drawn) wipe();
        if (!input.titleOf(up.target.id)) return close('gone');
      } else if (!up.busy) {
        const before = up.input, p = pulse();
        up.input = p;
        // A turn of the wheel or a key counts as input while the pointer stands still.
        if (p.stamp !== undefined && p.stamp !== before?.stamp && p.x === before?.x && p.y === before?.y) wipe(), up.moved = now();
        const moved = up.target.area, area = input.frame(up.target.id);
        if (area && ['x', 'y', 'w', 'h'].some((k) => area[k] !== moved[k])) wipe(), up.moved = now(), up.target = { ...up.target, area };
        if (!up.drawn && now() - (up.moved || 0) >= QUIET_MS) {
          up.busy = true;
          try {
            // The title may have changed with the page number; another document is another text.
            up.target = { ...current(ctx), ...(up.target.browser && { address: up.target.address }) };
            if (!(await place(up.stop.signal)) && ++up.empty > 40) return close('gone');
          } catch { up && (up.moved = now() + 1500); } finally { if (up) up.busy = false; }
        }
      }
    } catch { return close('gone'); }
    if (up === mine) timer = later(watch, LOOK_MS), timer?.unref?.();
  }

  async function show(target, result, view) {
    close('');
    up = { target, result, view, at: 0, seen: new Map(), used: now(), account: ctx.talk.account, stop: new AbortController(), empty: 0, busy: true };
    const mine = up;
    try {
      const seen = await place(up.stop.signal);
      if (up !== mine) return 0;
      up.busy = false;
      watch();
      return seen;
    } catch (e) { if (up === mine) close(''); throw e; }
  }

  /** To the next mark. If it cannot be seen, the window is turned until it can. @returns the number of the sentence, or 0 */
  async function step(way) {
    if (!up || up.stepping) return up?.at || 0;
    up.used = now();
    const all = list(), seen = all.filter((n) => up.seen.has(n)), i = all.indexOf(up.at);
    const to = i < 0 ? (way > 0 ? seen[0] ?? all[0] : seen.at(-1) ?? all.at(-1)) : all[Math.max(0, Math.min(all.length - 1, i + way))];
    if (up.seen.has(to)) return (up.at = to), draw(), to;
    const mine = up, { area, id } = up.target, spot = { x: Math.round(area.x + area.w / 2), y: Math.round(area.y + area.h / 2) };
    up.stepping = up.busy = true;
    try {
      for (let n = 0; n < SPINS && up === mine; n++) {
        const near = [...up.seen.keys()].sort((a, b) => a - b), down = near.length ? to > near.at(-1) : way > 0;
        if (near.length && to > near[0] && to < near.at(-1)) break; // it should be here, but cannot be read
        wipe();
        const at = input.raw.cursor(), on = String(input.windowAt(at.x, at.y)) === String(id);
        await input.scroll(on ? null : spot.x, on ? null : spot.y, down ? 5 : -5, false, up.stop.signal);
        await new Promise((r) => later(r, 260));
        if (up !== mine) return 0;
        await place(up.stop.signal);
        if (up?.seen.has(to)) break;
      }
      if (up !== mine) return 0;
      up.at = to;
      draw();
      return up.seen.has(to) ? to : 0;
    } finally { if (up === mine) up.stepping = up.busy = false; }
  }

  function view(name) {
    if (!up) return false;
    up.view = name;
    up.used = now();
    if (!list().includes(up.at)) up.at = 0;
    if (up.drawn) draw();
    return true;
  }
  function close(why = 'asked') {
    clearTimeout(timer);
    const was = up;
    wipe();
    up?.stop.abort();
    up = null;
    if (was && why && why !== 'asked') told(why);
  }
  return { text, show, step, view, close, get at() { return up?.at || 0; }, get up() { return !!up; } };
}

module.exports = { screen };
