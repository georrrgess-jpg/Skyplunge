'use strict';
// A pretend Windows UI Automation, so that the real uia-worker.js runs on any
// system: objects with numbered functions in the order of UIAutomationClient.h,
// that must be let go of, and elements that come from a plain list:
//
//   { type, name, x, y, w, h, value, writes, toggle, open, selected, password, off, away, fixed, focused, heading, invokes, dialog, in, front,
//     key, keys, help, own, state, lies }   the key it goes by, its shortcut, its help text and the id that its author gave it; `state` is what an
//     older program says of it in numbers, 0x10 for a tick, and with `lies` it says that it is out of view though it is not
//
// `onExpand` and `onCollapse` are for what opens and closes without being pressed, `holds` (name) => a thing for a list that makes only what is in view.
// x and y are the middle; `in` is the element it is a part of. Later ones lie on
// top of earlier ones. Those with `front` are in a menu window of their own,
// those with `away` out of view, and with `fixed` they can't be scrolled to.
// A `mute` one is a layer that a page does not tell about: at such a point there is just the page.
// With `pretend.guess` it answers what lies at a point as Chrome does: at once, with what it looked up
// last if that is there, or else with what fits best by its place. The truth it knows `guess` ms later.
const Module = require('module');
const MENU = 99, WINDOW = 1; // the number of the menu window; any other is the window itself

const pretend = { things: [], live: 0, strings: 0, framework: 'Chrome', did: [] };

const strings = new Map();
let nextString = 1n;
const bstr = (s) => (strings.set(nextString, s), pretend.strings++, nextString++);

const E_FAIL = -2147467259;
function make(slots, more) {
  pretend.live++;
  const o = { refs: 1, ...more };
  o.table = slots;
  return o;
}
const common = { 2: (o) => { if (o.refs <= 0) throw new Error('let go of too often'); if (!--o.refs) { pretend.live--; o.holds?.forEach((h) => common[2](h)); } return o.refs; } };
const table = (slots) => ({ ...common, ...slots });
const give = (out, o) => (o ? ((out[0] = o), 0) : E_FAIL);
const int = (n) => (_o, buf) => (buf.writeInt32LE(n(_o), 0), 0);

const PROPERTIES = {
  30001: () => null, 30003: (t) => t.type, 30005: (t) => t.name || '', 30008: (t) => !!t.focused, 30010: (t) => !t.off, 30012: (t) => t.cls || '', 30019: (t) => !!t.password, 30022: (t) => !!(t.away || t.lies), 30090: (t) => t.state !== undefined, 30096: (t) => t.state ?? 0, 30012: (t) => t.cls || '', 30020: (t) => t.hwnd || 0, 30095: () => 0, 30100: () => '', 30028: (t) => t.open !== undefined, 30035: (t) => !t.fixed, 30036: (t) => t.selected !== undefined, 30041: (t) => t.toggle !== undefined, 30024: () => pretend.framework, 30006: (t) => t.keys || '', 30007: (t) => t.key || '', 30011: (t) => t.own || '', 30013: (t) => t.help || '', 30108: (t) => !!t.holds, 30034: (t) => t.scrolls !== undefined,
  30031: (t) => !!t.invokes, 30040: (t) => !!t.writes, 30045: (t) => t.value ?? '', 30047: (t) => Number(t.value) || 0, 30070: (t) => t.open ?? 3, 30077: (t) => !!t.modal, 30079: (t) => !!t.selected, 30086: (t) => t.toggle ?? 2, 30173: (t) => 80050 + (t.heading || 0), 30174: (t) => !!t.dialog,
};
const root = (hwnd) => ({ type: 50032, name: pretend.title || 'App', x: 500, y: 500, w: 1000, h: 1000, hwnd });
const windowOf = (t) => t.hwnd || (t.front ? MENU : WINDOW);
const parentOf = (t) => (t.hwnd ? null : t.in || root(windowOf(t)));
const inside = (t, e) => (e.hwnd ? windowOf(t) === e.hwnd : !!t.in && (t.in === e || inside(t.in, e)));

function meets(c, t) {
  if (c.any) return c.any.some((k) => meets(k, t));
  if (c.all) return c.all.every((k) => meets(k, t));
  if (c.not) return !meets(c.not, t);
  const v = PROPERTIES[c.id](t);
  if (c.flags === undefined) return typeof v === 'boolean' ? v === !!c.value : v === c.value;
  const [a, b] = [v, c.value].map((s) => s.toLowerCase());
  return c.flags & 2 ? a.includes(b) : a === b;
}

// Objects and lists that a property handed over: each has to be let go of, once. `odd` { id: kind } makes a property such a one.
pretend.owned = new Set();
let nextOwned = 1n;
const hand = (buf, kind) => (buf.writeUInt16LE(kind, 0), buf.writeBigUInt64LE(nextOwned, 8), pretend.owned.add(nextOwned++), 0);
const cleared = (buf) => {
  if (!pretend.owned.delete(buf.readBigUInt64LE(8))) throw new Error('let go of too often');
  return buf.fill(0), 0;
};
const element = (t, request) => make(ELEMENT, { t, request });
const cached = (e, id) => {
  if (!e.request?.ids.has(id)) throw new Error(`property ${id} was not asked for`);
  return PROPERTIES[id](e.t);
};
const flag = (id) => int((e) => (cached(e, id) ? 1 : 0));
const PATTERNS = {
  10000: (t) => t.invokes ?? [50000, 50005].includes(t.type), 10002: (t) => t.value !== undefined, 10005: (t) => t.open !== undefined, 10003: (t) => t.type === 50015 && t.value !== undefined && !t.shy, 10004: (t) => t.scrolls !== undefined, 10010: (t) => t.selected !== undefined, 10015: (t) => t.toggle !== undefined, 10017: (t) => !t.fixed, 10019: (t) => !!t.holds, 10020: (t) => !!t.virtual,
};
function work(p) {
  const { id, t } = p;
  pretend.did.push(`${{ 10000: 'invoke', 10005: 'expand', 10010: 'select', 10015: 'toggle', 10017: 'scroll', 10020: 'realise' }[id]} ${t.name}`);
  if (t.deaf) return 0; // it says that it did it
  if (t.refuses) return E_FAIL;
  if (id === 10015) t.toggle = t.toggle ? 0 : 1;
  if (id === 10010) t.selected = true;
  if (id === 10020) return 0;
  if (id === 10017) Object.assign(t, { away: false, y: 300 });
  else if (id === 10005 && t.onExpand) t.onExpand();
  else t.onClick?.();
  return 0;
}
const percent = (n) => (p, buf) => (buf.writeDoubleLE(n(p), 0), 0);
/** A slider from `min` to `max`, 0 to 100 unless told otherwise. One that is `deaf` says that it has moved and has not, and a `shy` one has no such thing. */
const SLIDING = table({
  3: (p, to) => (pretend.did.push(`slide ${p.t.name} to ${to}`), p.t.deaf || (p.t.value = String(to), p.t.onSlide?.()), 0),
  4: (p, buf) => (buf.writeDoubleLE(Number(p.t.value) || 0, 0), 0), 5: int((p) => (p.t.fixed ? 1 : 0)), 6: (p, buf) => (buf.writeDoubleLE(p.t.max ?? 100, 0), 0), 7: (p, buf) => (buf.writeDoubleLE(p.t.min ?? 0, 0), 0), 9: (p, buf) => (buf.writeDoubleLE(p.t.step ?? 1, 0), 0),
});
/** `scrolls` is how far down something is, in percent; a quarter of it is in view. */
const SCROLLING = table({
  4: (p, _across, down) => (pretend.did.push(`scroll to ${Math.round(down)}`), (p.t.scrolls = down), 0),
  6: percent((p) => p.t.scrolls), 8: percent(() => 25), 10: int(() => 1),
});
const PATTERN = table({ 3: (p, text, id, value, out) => {
  // A list that only makes what is in view finds one of the others by its name.
  if (p.id === 10019) {
    const made = id === 30005 && p.t.holds(strings.get(value.value));
    return give(out, made && (pretend.things.includes(made) || pretend.things.push(made), element(made)));
  }
  if (p.id !== 10002) return work(p);
  pretend.did.push(`put ${p.t.name}`);
  if (!p.t.deaf) p.t.value = p.t.mangle ? p.t.mangle(strings.get(text)) : strings.get(text);
  return 0;
}, 4: (p, out) => (p.id === 10002 ? give(out, bstr(p.t.value)) : p.id === 10005 && p.t.onCollapse ? (pretend.did.push(`collapse ${p.t.name}`), p.t.onCollapse(), 0) : work(p)), 5: int((p) => (p.id === 10002 ? (p.t.fixedText ? 1 : 0) : p.t.open ?? 3)) });
// A text with a `grid` has letters of 10 by 20 from its upper left corner, so that a point is at one of them.
const letterBox = (t, i) => { const up = t.words.slice(0, i).split('\n'); return [t.x - t.w / 2 + up.at(-1).length * 10, t.y - t.h / 2 + (up.length - 1) * 20, 10, 20]; };
const letterAt = (t, { x, y }) => {
  const lines = t.words.split('\n'), row = Math.max(0, Math.min(lines.length - 1, Math.floor((y - (t.y - t.h / 2)) / 20))), at = Math.max(0, Math.min(lines[row].length - 1, Math.floor((x - (t.x - t.w / 2)) / 10)));
  return lines.slice(0, row).join('\n').length + (row ? 1 : 0) + at;
};
// Selection and range methods never move the actual caret until Select (16).
const RANGE = table({
  3: (r, out) => give(out, make(RANGE, { t: r.t, from: r.from, to: r.to })),
  5: (a, i, b, j, off) => {
    const delta = (i ? a.to : a.from) - (j ? b.to : b.from);
    off[0] = a.t.orderOnly ? Math.sign(delta) : delta;
    return a.t === b.t ? 0 : E_FAIL;
  },
  6: (r, unit) => {
    if (unit === 0) return (r.to = Math.min(r.t.words.length, r.from + 1), 0);
    if (unit !== 4 && !(unit === 3 && r.t.grid)) return E_FAIL;
    const { words, coarse } = r.t;
    const next = words.indexOf('\n', r.from);
    r.from = coarse ? 0 : words.slice(0, r.from).lastIndexOf('\n') + 1;
    r.to = coarse || next < 0 ? words.length : next + 1;
    return 0;
  },
  8: (r, words, back, _fold, out) => {
    const s = strings.get(words), i = r.t.words[back ? 'lastIndexOf' : 'indexOf'](s, back ? r.to - s.length : r.from);
    out[0] = i >= r.from && i + s.length <= r.to ? make(RANGE, { t: r.t, from: i, to: i + s.length }) : null;
    return 0;
  },
  9: (r, id, buf) => (buf.fill(0), r.t.mixed ? hand(buf, 13) : id === 40015 && r.t.fixedText !== undefined && (buf.writeUInt16LE(11, 0), buf.writeInt16LE(r.t.fixedText ? -1 : 0, 8)), 0),
  10: (r, out) => (pretend.arrays++, give(out, new Float64Array(r.t.grid && r.to === r.from + 1 ? letterBox(r.t, r.from) : (r.from === r.to ? r.t.caret : r.t.lastRect) || []))),
  12: (r, max, out) => {
    r.t.onRead?.(r.from, r.to, max);
    return give(out, bstr(r.t.words.slice(r.from, r.to).slice(0, max < 0 ? undefined : max)));
  },
  14: (r, end, _unit, by, moved) => {
    const was = end ? r.to : r.from, now = Math.max(0, Math.min(r.t.words.length, was + by));
    r[end ? 'to' : 'from'] = now;
    moved[0] = now - was;
    return 0;
  },
  15: (a, i, b, j) => (a[i ? 'to' : 'from'] = j ? b.to : b.from, a.t === b.t ? 0 : E_FAIL),
  16: (r) => (Object.assign(r.t, { from: r.from, to: r.to }), 0),
});
const RANGES = table({ 3: int((a) => a.t.ranges ?? 1), 4: (a, _i, out) => RANGE[3](a, out) });
const TEXT_PATTERN = table({
  3: (p, point, out) => { const at = letterAt(p.t, point); return give(out, make(RANGE, { t: p.t, from: at, to: at })); },
  5: (p, out) => give(out, make(RANGES, { t: p.t, from: p.t.from, to: p.t.to })),
  7: (p, out) => p.t.noDocument ? E_FAIL : give(out, make(RANGE, { t: p.t, from: 0, to: p.t.words.length })),
});
const ELEMENT = table({
  3: (e) => (pretend.things.forEach((t) => (t.focused = t === e.t)), 0),
  4: (e, out) => give(out, e.t.runtime && (pretend.arrays++, [...e.t.runtime])),
  8: (e, _scope, condition, request, out) => (pretend.searches = (pretend.searches || 0) + 1, 0) || give(out, make(ARRAY, { list: pretend.things.filter((t) => !t.mute && inside(t, e.t) && meets(condition, t)), request })),
  10: (e, id, buf) => (buf.fill(0), e.t.odd?.[id] ? hand(buf, e.t.odd[id]) : typeof PROPERTIES[id](e.t) === 'boolean' ? (buf.writeUInt16LE(11, 0), buf.writeInt16LE(PROPERTIES[id](e.t) ? -1 : 0, 8)) : (buf.writeUInt16LE(3, 0), buf.writeInt32LE(PROPERTIES[id](e.t), 8)), 0),
  12: (e, id, buf) => {
    const v = cached(e, id);
    buf.fill(0);
    if (e.t.odd?.[id]) hand(buf, e.t.odd[id]);
    else if (typeof v === 'string') buf.writeUInt16LE(8, 0), buf.writeBigUInt64LE(bstr(v), 8);
    else if (typeof v === 'boolean') buf.writeUInt16LE(11, 0), buf.writeInt16LE(v ? -1 : 0, 8);
    else if (id === 30047) buf.writeUInt16LE(5, 0), buf.writeDoubleLE(v, 8);
    else buf.writeUInt16LE(3, 0), buf.writeInt32LE(v, 8);
    return 0;
  },
  16: (e, id, out) => (e.request && !e.request.live ? E_FAIL : id === 10014 ? give(out, e.t.words !== undefined && make(TEXT_PATTERN, { t: e.t })) : give(out, PATTERNS[id]?.(e.t) && make(id === 10004 ? SCROLLING : id === 10003 ? SLIDING : PATTERN, { id, t: e.t }))),
  23: (e, buf) => (buf.writeBigUInt64LE(bstr(e.t.name || ''), 0), 0),
  53: int((e) => cached(e, 30003)), 55: (e, buf) => (buf.writeBigUInt64LE(bstr(cached(e, 30005)), 0), 0), 58: flag(30008), 60: flag(30010), 67: flag(30019), 70: flag(30022),
  75: (e, buf) => (cached(e, 30001), [e.t.x - e.t.w / 2, e.t.y - e.t.h / 2, e.t.x + e.t.w / 2, e.t.y + e.t.h / 2].forEach((n, i) => buf.writeInt32LE(Math.round(n), i * 4)), 0),
});
const ARRAY = table({ 3: int((a) => a.list.length), 4: (a, i, out) => give(out, element(a.list[i], a.request)) });
const REQUEST = table({ 3: (r, id) => (r.ids.add(id), 0), 11: (r, mode) => ((r.live = mode === 1), 0) });
const WALKER = table({ 9: (_w, e, request, out) => give(out, parentOf(e.t) && element(parentOf(e.t), request)) });
const CONDITION = table({});
const condition = (out, c, holds = []) => (holds.forEach((h) => h.refs++), give(out, make(CONDITION, { ...c, holds })));
const covers = (t, { x, y }) => Math.abs(t.x - x) <= t.w / 2 && Math.abs(t.y - y) <= t.h / 2;
/** What lies on top at a point. */
pretend.at = (x, y) => {
  const top = [...pretend.things.filter((t) => !t.front), ...pretend.things.filter((t) => t.front)].findLast((t) => !t.away && covers(t, { x, y }));
  return (top?.mute ? top.in : top) || null;
};
const depth = (t) => (t.in ? depth(t.in) + 1 : 0);
function firstAnswer(p) {
  if (!pretend.guess) return pretend.at(p.x, p.y);
  setTimeout(() => (pretend.last = pretend.at(p.x, p.y)), pretend.guess);
  if (pretend.last && covers(pretend.last, p)) return pretend.last;
  return pretend.things.filter((t) => !t.mute && !t.away && covers(t, p)).reduce((a, b) => (a && depth(a) > depth(b) ? a : b), null);
}

const AUTOMATION = table({
  59: (_u, on) => ((pretend.takesFocus = !!on), 0), // whether a press gives the window the keyboard, as it does unless told otherwise
  6: (_u, hwnd, out) => give(out, element(root(Number(hwnd) === MENU ? MENU : WINDOW))),
  11: (_u, p, request, out) => give(out, element((pretend.coarse ? null : firstAnswer(p)) || root(WINDOW), request)),
  12: (_u, request, out) => give(out, element(pretend.things.find((t) => t.focused) || root(WINDOW), request)),
  14: (_u, out) => give(out, make(WALKER)),
  20: (_u, out) => give(out, make(REQUEST, { ids: new Set(), live: true })),
  23: (_u, id, v, out) => condition(out, { id, value: v.vt === 8 ? strings.get(v.value) : v.value }),
  24: (_u, id, v, flags, out) => condition(out, { id, value: strings.get(v.value), flags }),
  25: (_u, a, b, out) => condition(out, { all: [a, b] }, [a, b]),
  28: (_u, a, b, out) => condition(out, { any: [a, b] }, [a, b]),
  31: (_u, a, out) => condition(out, { not: a }, [a]),
});

pretend.arrays = 0;
const FUNCTIONS = {
  IsWindowVisible: (hwnd) => Number(hwnd) !== pretend.hiddenWindow,
  GetForegroundWindow: () => pretend.foreground ?? WINDOW,
  GetWindowThreadProcessId: (_hwnd, pid) => (pid[0] = pretend.pid ?? 50, 1),
  SafeArrayGetDim: () => 1,
  SafeArrayGetElemsize: (a) => a.BYTES_PER_ELEMENT || 4,
  SafeArrayGetLBound: (_a, _dim, out) => (out[0] = 0, 0),
  SafeArrayGetUBound: (a, _dim, out) => (out[0] = a.length - 1, 0),
  SafeArrayGetElement: (a, i, out) => (out[0] = a[i[0]], 0),
  SafeArrayDestroy: () => (pretend.arrays--, 0),
  CoInitializeEx: () => 0,
  CoCreateInstance: (_a, _b, _c, _d, out) => give(out, make(AUTOMATION)),
  SysFreeString: (s) => void (strings.delete(s) && pretend.strings--),
  SysAllocString: bstr,
  VariantClear: cleared,
  ShellExecuteW: (...asked) => ((pretend.launched = asked), 42),
  WindowFromPoint: (p) => (pretend.coarse ? 0 : (pretend.at(p.x, p.y)?.front ? MENU : WINDOW)),
  GetAncestor: (hwnd) => hwnd,
  SysStringLen: (s) => strings.get(s)?.length || 0,
};
const koffi = {
  load: () => ({ func: (signature) => FUNCTIONS[/(\w+)\(/.exec(signature)[1]] }),
  struct() {}, proto: () => 'function', array: () => 'letters',
  decode: (from, a, b) => {
    if (typeof from === 'bigint') return Buffer.from(strings.get(from), 'utf16le');
    if (b !== undefined) return from[a / 8] || (() => { throw new Error(`slot ${a / 8} is not one to use here`); }); // a function in a table
    return a === 'void *' ? from.table : from;
  },
};

let onMessage, answer;
const port = { on: (_event, fn) => (onMessage = fn), postMessage: (m) => (answer = m.result) };
const load = Module._load;
Module._load = function (name, ...rest) {
  return name === 'koffi' ? koffi : name === 'worker_threads' ? { parentPort: port } : load.call(this, name, ...rest);
};
try {
  require('../src/main/uia-worker');
} finally {
  Module._load = load;
}

/** Gives the real worker a job and returns its answer. */
pretend.ask = (job) => {
  onMessage({ id: 1, ...job });
  if (answer?.error) throw new Error(answer.error);
  return answer;
};
module.exports = { pretend, MENU };
