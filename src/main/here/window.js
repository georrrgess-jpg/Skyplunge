'use strict';
// Only the requested window may contribute pixels. All re-reads after the
// lesson arrives stay local. The browser link supplies names, never geometry.
const view = require('../translation/target');
const { foreground, same } = require('../browser-link/channel');
const { which } = require('../browser-link/intent');
const { controls, choices, excel, linesOf, locate, sample, physical, unique, intersects, valid } = require('./ground');
const { isSecret } = require('../memory/secrets');

const sameArea = (a, b) => a && b && ['x', 'y', 'w', 'h'].every((k) => a[k] === b[k]);
const sameId = (a, b) => a && b && String(a) === String(b);
const widthOf = (a) => Math.floor(Math.min(a.w, 3000, 3000 * a.w / a.h));

async function page(ctx, target, signal) {
  const browser = target.browser && which(target.exe);
  if (!browser) return;
  const reach = ctx.parts.browserlink?.reach?.();
  if (!reach) return;
  const { ch } = reach;
  let closed = false, keep = false;
  function close() {
    signal.removeEventListener('abort', close);
    if (!closed) void ch.close();
    closed = true;
  }
  signal.addEventListener('abort', close, { once: true });
  try {
    if (!reach.browsers.includes(browser)) return;
    const tab = await foreground(ctx, ch, target);
    if (!['always', 'once'].includes(tab.permission)) return;
    async function check() {
      const read = await ch.read(tab);
      if (!same(tab, await foreground(ctx, ch, target))) throw Error('Changed tab');
      return { doc: read.doc, elements: read.elements };
    }
    const first = await check();
    // A one-time site grant belongs to this lease. Ending it between the
    // original read and verification would revoke the user's permission.
    keep = true;
    return { ...first, async verify() {
      try {
        if (!same(tab, await foreground(ctx, ch, target))) throw Error('Changed tab');
        const now = await check();
        if (now.doc !== first.doc) throw Error('Changed page');
        return now;
      } finally { close(); }
    } };
  } finally {
    if (!keep) close();
  }
}

function source(ctx, signal, text) {
  const { uia, input, agent, talk } = ctx, raw = input.raw;
  if (!ctx.isWin || !raw?.cursor || ctx.eyes?.restricted?.(null)) throw Error('Unavailable');
  const point = raw.cursor(), under = raw.windowAt(point.x, point.y);
  // An explicit pointer request can name a different window, for example
  // on a second monitor. Bring just that one forward without a click or a
  // synthetic keystroke. A refusal must never fall back to the old foreground.
  if (/pointing|under (?:my |the )?(?:pointer|cursor)/i.test(text) && !sameId(under, raw.foreground())) {
    const w = raw.listWindows?.().find((it) => sameId(it.id, under));
    if (!w || w.minimized || !view.allowed({ id: w.id, exe: w.exe, title: w.title }) || ctx.parts.sidekick?.isGame?.(w) ||
        !sameId(under, raw.windowAt(point.x, point.y)) || !raw.focusWindow?.(under, { keys: false }) ||
        !sameId(under, raw.foreground())) throw view.refused('Bring the window you’re pointing at to the front and ask again.');
  }
  const origin = view.current(ctx), { id } = origin, account = talk.account, generation = ctx.settings.keyGeneration;
  const pointer = sameId(under, id) && sameId(raw.windowAt(point.x, point.y), id) ? point : null;
  const patches = new Map();
  let linked, lastRead = 0, reading = false, secret = false;
  function current() {
    if (secret) throw Error('Private');
    const area = input.frame(id);
    if (!valid(area) || area.w < 120 || area.h < 72 || area.w * area.h > 32e6 || ctx.eyes?.restricted?.(null) ||
        agent.assistPrivate?.() || account !== talk.account || generation !== ctx.settings.keyGeneration ||
        raw.popupsOver?.(id)?.length || raw.ownWindow?.(id)) throw Error('Unavailable');
    const target = { ...origin, area };
    view.still(ctx, target, signal);
    return target;
  }
  const visible = (box) => sameId(raw.windowAt(box.x + box.w / 2, box.y + box.h / 2), id);
  async function labels(target) {
    const rawList = await uia.lister.ask({ kind: 'outline', hwnd: id, popups: [], most: 2000, privacy: true, subjects: true, pageOnly: target.browser }, 1200);
    return controls(rawList, target.area, linked);
  }
  async function cells(target, refs) {
    if (!/^excel$/i.test(target.exe)) return [];
    const helper = ctx.parts.office?.inside?.office?.helper;
    if (!helper) return [];
    // Do not change Office's pinned workbook for the next editing job.
    const subjects = { hwnd: Number(id), point: pointer, cells: refs, scale: input.windowInfo?.(id)?.scale || 1 };
    const got = await helper.ask({ app: 'excel', do: 'here', args: { subjects }, windows: [Number(id)], title: target.title }, { signal });
    return excel(got.items || [], target.area);
  }
  async function address(t) {
    if (!t.browser) return true;
    const bar = await uia.address(id, input.windowInfo(id), { privacy: true });
    return bar?.hidden === false && bar.address?.trim() === origin.address;
  }
  async function read(frame, area) {
    const lines = await view.read(ctx, frame, signal).catch((e) => {
      signal.throwIfAborted();
      if (e?.code === 'none' || e?.code === 'language' || e?.translation) return [];
      throw e;
    });
    if (lines.some((l) => isSecret(l.map((r) => r.text).join(' ')))) throw Error('Private');
    return linesOf(lines, frame, area);
  }
  function image(frame) {
    return ctx.electron.nativeImage.createFromBitmap(Buffer.from(frame.bits.buffer, frame.bits.byteOffset, frame.bits.byteLength),
      { width: frame.w, height: frame.h });
  }
  async function begin() {
    const target = current();
    const { frame, masks } = await view.snapshot(ctx, target, signal);
    origin.address = target.address;
    linked = await page(ctx, target, signal);
    const [a, b, c] = await Promise.all([labels(target), cells(target).catch(() => []),
      agent.reader?.able ? read(frame, target.area) : []]);
    await view.verify(ctx, target, masks, signal);
    current();
    const offered = choices([...b, ...a, ...c].filter((r) => !masks.some((m) => intersects(m, r))), pointer);
    const { area } = target;
    const at = pointer && { x: Math.round((pointer.x - area.x) * frame.w / area.w), y: Math.round((pointer.y - area.y) * frame.h / area.h) };
    return { offered, pointer: at, image: 'data:image/jpeg;base64,' + image(frame).toJPEG(88).toString('base64'), frame };
  }
  async function bind(first, used) {
    current();
    if (linked) linked = await linked.verify();
    for (const r of used) if (r.via === 'ocr') patches.set(r.key, sample(first.frame, r.box));
  }
  // A fresh OCR pass repairs a changed font/scale. Never put the result
  // straight on the screen; check its pixels against the next live frame.
  async function refresh(frame, area, wanted) {
    if (reading || Date.now() - lastRead < 550) return;
    reading = true;
    try {
      const seen = unique(await read(frame, area));
      signal.throwIfAborted();
      for (const r of wanted) {
        const found = seen.get(r.key);
        if (found) patches.set(r.key, sample(frame, found.box));
      }
    } catch (e) {
      // Only a reading that failed may be made again. What has turned private ends the lesson.
      if (e?.message === 'Private') secret = true;
    } finally { reading = false; lastRead = Date.now(); }
  }
  async function pixels(target, wanted, saved) {
    const area = target.area, width = widthOf(area);
    const frame = saved || await uia.scout.ask({ kind: 'picture', hwnds: [id], area, width, single: true }, 900);
    if (!frame || frame.w !== width || frame.h !== Math.round(width * area.h / area.w) || frame.bits?.length !== frame.w * frame.h * 4) return [];
    const rows = [];
    for (const it of wanted) {
      const box = locate(frame, patches.get(it.key));
      if (box) rows.push({ ...it, ...physical(box, frame, area) });
    }
    if (rows.length < wanted.length && !saved) void refresh(frame, area, wanted);
    return rows;
  }
  async function find(wanted, target, saved) {
    const ocr = wanted.filter((r) => r.via === 'ocr'), refs = wanted.filter((r) => r.via === 'excel').map((r) => r.ref);
    const [ok, a, b, c] = await Promise.all([address(target), wanted.some((r) => r.via === 'uia') ? labels(target) : [],
      refs.length ? cells(target, refs).catch(() => []) : [], ocr.length ? pixels(target, ocr, saved) : []]);
    if (!ok) throw Error('Changed page');
    if (!sameArea(current().area, target.area)) return new Map();
    const found = unique([...a, ...b, ...c]), out = new Map();
    for (const { key } of wanted) {
      const r = found.get(key);
      if (r && visible(r)) out.set(key, { x: r.x, y: r.y, w: r.w, h: r.h });
    }
    return out;
  }
  async function capture(target) {
    const { frame } = await view.snapshot(ctx, target, signal);
    current();
    return { frame, png: image(frame).toDataURL() };
  }
  return { current, begin, bind, find, capture, pointer, visible };
}
module.exports = { source, sameArea };
