'use strict';
// Talks to Windows UI Automation: what is under a point, whether the focused
// box is a password field, and everything in a window that can be pressed or
// typed in. It runs in a worker because a frozen app can make these calls hang.
//
// Asking an app for one property is a round trip to that app. A "cache request"
// brings the properties of everything found along in a single trip.
const { parentPort, workerData } = require('worker_threads');
const koffi = require('koffi');
const { left } = require('./leave');
const { holds, tidyName } = require('./outline');
const { getVolume } = require('./system');

const ole32 = koffi.load('ole32.dll');
const oleaut32 = koffi.load('oleaut32.dll');
const CoInitializeEx = ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)');
const CoCreateInstance = ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)');
const SysFreeString = oleaut32.func('void __stdcall SysFreeString(void *s)');
const SysAllocString = oleaut32.func('void * __stdcall SysAllocString(str16 s)');
const SysStringLen = oleaut32.func('uint32 __stdcall SysStringLen(void *s)');

// A VARIANT holding a 32-bit integer; 24 bytes on 64-bit Windows.
koffi.struct('UIA_VARIANT', { vt: 'uint16', r1: 'uint16', r2: 'uint16', r3: 'uint16', value: 'int64', pad: 'int64' });
koffi.struct('UIA_POINT', { x: 'int32', y: 'int32' });
const user32 = koffi.load('user32.dll');
const WindowFromPoint = user32.func('intptr __stdcall WindowFromPoint(UIA_POINT at)');
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 which)');
const FromHandle = koffi.proto('int32 __stdcall UiaFromHandle(void *self, intptr hwnd, _Out_ void **el)');
const PropertyIs = koffi.proto('int32 __stdcall UiaPropertyIs(void *self, int32 id, UIA_VARIANT value, _Out_ void **condition)');
const NameIs = koffi.proto('int32 __stdcall UiaNameIs(void *self, int32 id, UIA_VARIANT value, int32 flags, _Out_ void **condition)');
const Join = koffi.proto('int32 __stdcall UiaJoin(void *self, void *a, void *b, _Out_ void **condition)');
const FindCached = koffi.proto('int32 __stdcall UiaFindCached(void *self, int32 scope, void *condition, void *request, _Out_ void **found)');
const GetElement = koffi.proto('int32 __stdcall UiaGetElement(void *self, int32 i, _Out_ void **el)');
const FromPoint = koffi.proto('int32 __stdcall UiaFromPoint(void *self, UIA_POINT pt, void *request, _Out_ void **el)');
const Related = koffi.proto('int32 __stdcall UiaRelated(void *self, void *el, void *request, _Out_ void **out)');
const FromOne = koffi.proto('int32 __stdcall UiaFromOne(void *self, void *given, _Out_ void **out)');
const GetObject = koffi.proto('int32 __stdcall UiaGetObject(void *self, _Out_ void **out)');
const GetPattern = koffi.proto('int32 __stdcall UiaGetPattern(void *self, int32 id, _Out_ void **pattern)');
const GetText = koffi.proto('int32 __stdcall UiaGetText(void *self, int32 max, _Out_ void **s)');
const Into = koffi.proto('int32 __stdcall UiaInto(void *self, void *out)'); // a number, a rectangle or a string pointer
const PropertyInto = koffi.proto('int32 __stdcall UiaPropertyInto(void *self, int32 id, void *variant)');
const Give = koffi.proto('int32 __stdcall UiaGive(void *self, int32 value)');
const Hand = koffi.proto('int32 __stdcall UiaHand(void *self, void *value)');
const Do = koffi.proto('int32 __stdcall UiaDo(void *self)');
const Percent = koffi.proto('int32 __stdcall UiaPercent(void *self, double across, double down)');
const Shift = koffi.proto('int32 __stdcall UiaShift(void *self, int32 end, int32 unit, int32 by, _Out_ int32 *moved)');
const Seek = koffi.proto('int32 __stdcall UiaSeek(void *self, void *words, int32 backward, int32 ignoreCase, _Out_ void **found)');
const Against = koffi.proto('int32 __stdcall UiaAgainst(void *self, int32 end, void *range, int32 itsEnd, _Out_ int32 *off)');
const Switch = koffi.proto('int32 __stdcall UiaSwitch(void *self, int32 on)');
const FindItem = koffi.proto('int32 __stdcall UiaFindItem(void *self, void *after, int32 id, UIA_VARIANT value, _Out_ void **found)');
const Release = koffi.proto('uint32 __stdcall UiaRelease(void *self)');

function guid(s) {
  const h = s.replace(/-/g, '');
  const b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}

// vtable slots, counted off in UIAutomationClient.h
const AUTOMATION = { ElementFromHandle: 6, ElementFromPointBuildCache: 11, GetFocusedElementBuildCache: 12, ControlViewWalker: 14, RawViewCondition: 17, CreateCacheRequest: 20, CreatePropertyCondition: 23, CreatePropertyConditionEx: 24, And: 25, Or: 28, Not: 31, AutoSetFocus: 59 };
const REQUEST = { AddProperty: 3, PutTreeFilter: 9, PutMode: 11 };
const ARRAY = { Length: 3, GetElement: 4 };
const WALKER = { ParentBuildCache: 9 };
const TEXT = { Selection: 5, DocumentRange: 7 }, RANGE_OF = { Clone: 3, CompareEnds: 5, FindText: 8, Attribute: 9, GetText: 12, MoveEnd: 14, Select: 16 }; // IUIAutomationTextPattern, IUIAutomationTextRange
const ELEMENT = { SetFocus: 3, FindAllBuildCache: 8, CurrentPropertyValue: 10, CachedPropertyValue: 12, CurrentPattern: 16, CurrentName: 23 };
const CACHED = { ControlType: 53, Name: 55, HasFocus: 58, IsEnabled: 60, IsPassword: 67, IsOffscreen: 70, BoundingRectangle: 75 };

const RECT = 30001, TYPE = 30003, NAME = 30005, FOCUS = 30008, ENABLED = 30010, PASSWORD = 30019, OFFSCREEN = 30022, FRAMEWORK = 30024;
const INVOKES = 30031, HAS_TEXT = 30040, VALUE = 30045, RANGE = 30047, OPEN = 30070, MODAL = 30077, SELECTED = 30079, TOGGLE = 30086, HEADING = 30173, DIALOG = 30174;
const ACCELERATOR = 30006, ACCESS = 30007, OWN_ID = 30011, HELP = 30013, HOLDS_MORE = 30108;
const HAS_STATE = 30090, STATE = 30096, TICKED = 0x10; // how older programs say what something is like, the menus of Windows itself among them
const BASICS = [TYPE, NAME, RECT, FOCUS, ENABLED, PASSWORD, OFFSCREEN];
const DESCENDANTS = 4;

const EDIT = 50004, LINK = 50005, WORDS = 50020, ROW = 50029, DOCUMENT = 50030, WINDOW = 50032;
// Button, check box, drop-down, edit box, link, list item, menu item, radio button, slider, spinner, tab, tree item, split button, column header.
const PRESSED = [50000, 50002, 50003, EDIT, 50005, 50007, 50011, 50013, 50015, 50016, 50019, 50024, 50031, 50035];
// Web pages and home-made programs also press these: picture, text, custom, group, pane.
const LOOSE = [50006, WORDS, 50025, 50026, 50033];

const tables = new Map(); // decoded functions by class, as looking them up takes longer than calling them
function method(obj, slot, proto) {
  const table = koffi.decode(obj, 'void *');
  let functions = tables.get(table);
  if (!functions) tables.set(table, (functions = []));
  return (functions[slot] ||= koffi.decode(koffi.decode(table, slot * 8, 'void *'), proto));
}

const release = (obj) => method(obj, 2, Release)(obj);

/** Calls something that hands back an object, or returns null. */
function get(obj, slot, proto, ...args) {
  const out = [null];
  return method(obj, slot, proto)(obj, ...args, out) === 0 && out[0] ? out[0] : null;
}

/** Runs `fn` with an object and lets go of it afterwards, whatever happens. */
function using(obj, fn, otherwise = null) {
  if (!obj) return otherwise;
  try {
    return fn(obj);
  } finally {
    release(obj);
  }
}

function takeString(s) {
  // Through a buffer: spreading a long page into one call would overflow the stack.
  const n = SysStringLen(s);
  const text = n ? Buffer.from(koffi.decode(s, koffi.array('uint8', n * 2, 'Typed'))).toString('utf16le') : '';
  SysFreeString(s);
  return text;
}

const answer = Buffer.alloc(24);
const read = (obj, slot) => method(obj, slot, Into)(obj, answer) === 0;
const readInt = (obj, slot) => (read(obj, slot) ? answer.readInt32LE(0) : 0);

const readDouble = (obj, slot) => (read(obj, slot) ? answer.readDoubleLE(0) : 0);

function readString(obj, slot, most = 300) {
  answer.fill(0);
  const s = read(obj, slot) && answer.readBigUInt64LE(0);
  return s ? takeString(s).slice(0, most) : '';
}

function readRect(obj, slot) {
  if (!read(obj, slot)) return { x: 0, y: 0, w: 0, h: 0 };
  const [left, top, right, bottom] = [0, 4, 8, 12].map((o) => answer.readInt32LE(o));
  return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2), w: right - left, h: bottom - top };
}

/** A property that came along with the search: a number, some text, or null. */
function property(el, id) {
  answer.fill(0);
  if (method(el, ELEMENT.CachedPropertyValue, PropertyInto)(el, id, answer) !== 0) return null;
  const kind = answer.readUInt16LE(0);
  if (kind === 3) return answer.readInt32LE(8);
  if (kind === 11) return answer.readInt16LE(8) ? 1 : 0;
  if (kind === 5) return answer.readDoubleLE(8);
  const s = kind === 8 && answer.readBigUInt64LE(8);
  return s ? takeString(s) : null;
}

const variant = (vt, value) => ({ vt, r1: 0, r2: 0, r3: 0, value, pad: 0 });
const number = (n) => variant(3, n), truth = (yes) => variant(11, yes ? 0xffff : 0);

// What an older Windows does not know gives null, and is left out.
// Putting conditions together uses them up: the result keeps them alive.
const where = (id, value) => get(uia, AUTOMATION.CreatePropertyCondition, PropertyIs, id, value);
const isType = (t) => where(TYPE, number(t));
const not = (a) => using(a, () => get(uia, AUTOMATION.Not, FromOne, a));
function join(slot, a, b) {
  if (!a || !b) return a || b;
  return using(a, () => using(b, () => get(uia, slot, Join, a, b)));
}
const both = (a, b) => join(AUTOMATION.And, a, b);
const either = (list) => list.reduce((a, b) => join(AUTOMATION.Or, a, b), null);

// Conditions and requests that are always the same are made once and kept.
const kept = new Map();
function once(key, make) {
  if (!kept.has(key)) kept.set(key, make());
  return kept.get(key);
}

/** @param live false when the elements will only be read, which is quicker  @param raw also what no reader would stop at, such as a paragraph */
function request(key, properties, live = true, raw = false) {
  return once(`request ${key}`, () => {
    const r = get(uia, AUTOMATION.CreateCacheRequest, GetObject);
    for (const p of properties) method(r, REQUEST.AddProperty, Give)(r, p);
    if (!live) method(r, REQUEST.PutMode, Give)(r, 0);
    if (raw) using(get(uia, AUTOMATION.RawViewCondition, GetObject), (all) => method(r, REQUEST.PutTreeFilter, Hand)(r, all));
    return r;
  });
}
const basics = () => request('basics', BASICS);
const framed = () => request('framework', [...BASICS, FRAMEWORK]);
const DETAILS = [...BASICS, VALUE, RANGE, OPEN, MODAL, SELECTED, TOGGLE, HEADING, DIALOG, INVOKES]; // all that `detail` reads
const details = () => request('outline', DETAILS, false);
const inView = () => where(OFFSCREEN, truth(false));
const isDialog = () => either([where(DIALOG, truth(true)), where(MODAL, truth(true))]);

/** What an outline is made of. The kind comes first, as it is the cheapest to check. */
function outlined({ words, rows }) {
  return once(`outlined ${!!words} ${!!rows}`, () => {
    const pressed = [...PRESSED, DOCUMENT, ...(rows ? [ROW] : []), ...(words ? [WORDS] : [])].map(isType);
    const loose = both(either(LOOSE.map(isType)), where(INVOKES, truth(true)));
    const titled = words ? null : not(where(HEADING, number(80050))); // without this, all text would come along
    return both(either([...pressed, loose, titled && both(isType(WORDS), titled), isDialog()]), inView());
  });
}

/** Runs `fn` on everything below `root` that meets the condition, first to last. */
function each(root, condition, wanted, most, fn) {
  using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, condition, wanted), (found) => {
    for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), most); i < n; i++) using(get(found, ARRAY.GetElement, GetElement, i), fn);
  });
}

const window = (hwnd) => get(uia, AUTOMATION.ElementFromHandle, FromHandle, hwnd);
const basic = (el) => ({ name: readString(el, CACHED.Name), type: readInt(el, CACHED.ControlType), ...readRect(el, CACHED.BoundingRectangle) });
/** Whether an element is the one that an outline or a search told of. There, names are tidied and places may be cut off at the window's edge. */
const isIt = (r, wanted, slack = 4) => r.type === wanted.type && tidyName(r.name) === tidyName(wanted.name) && holds(r, wanted, slack);

const TOGGLES = new Set([50000, 50002, 50011, 50031]), OPENS = new Set([50000, 50003, 50011, 50024, 50031]), CHOSEN = new Set([50007, 50013, 50019, 50024, ROW]), VALUED = new Set([50003, EDIT, 50016]);

/** Everything about one found element that an outline can use. It has to come with `details`. */
function detail(el, urls = false) {
  const r = basic(el), { type } = r;
  if (r.w < 1 || r.h < 1) return null;
  if (readInt(el, CACHED.HasFocus)) r.focused = true;
  if (readInt(el, CACHED.IsPassword)) r.password = true;
  if (!readInt(el, CACHED.IsEnabled)) r.off = true;
  if ((VALUED.has(type) || type === DOCUMENT) && !r.password) r.value = String(property(el, VALUE) ?? '').slice(0, 300);
  if (urls && type === LINK) r.url = String(property(el, VALUE) ?? '').slice(0, 600);
  if (type === 50015) r.value = String(Math.round((property(el, RANGE) ?? 0) * 100) / 100);
  if (TOGGLES.has(type)) r.toggle = property(el, TOGGLE) ?? 2;
  if (OPENS.has(type)) r.open = property(el, OPEN) ?? 3;
  if (CHOSEN.has(type)) r.selected = property(el, SELECTED) === 1;
  if (type === WORDS) {
    r.heading = (property(el, HEADING) || 80050) - 80050;
    r.presses = property(el, INVOKES) === 1;
  }
  if (type === WINDOW || LOOSE.includes(type)) r.dialog = property(el, DIALOG) === 1 || property(el, MODAL) === 1;
  return r;
}

const ICONS = [50000, 50031, 50011, 50019, 50007];
const isIcon = (r) => !r.name.trim() && !r.off && ICONS.includes(r.type);
/** Buttons that show only a picture have no name, but many say in their help text what they are for, or are called so by their author. */
function signs(root, list) {
  const found = new Map();
  each(root, once('icons', () => both(both(either(ICONS.map(isType)), nameless()), inView())), request('icons', [...BASICS, HELP, OWN_ID], false), 150, (el) => {
    const r = basic(el), help = String(property(el, HELP) || '').slice(0, 120), own = String(property(el, OWN_ID) || '').slice(0, 80);
    if (help || own) found.set(place(r), { help, own });
  });
  for (const r of list) if (isIcon(r)) Object.assign(r, found.get(place(r)));
}
function nameless() {
  const none = SysAllocString('');
  try {
    return where(NAME, variant(8, none));
  } finally {
    SysFreeString(none);
  }
}

/**
 * What a menu, a ribbon or a tree has to choose from: also what is greyed out or further down, with the keys that it goes by.
 * What lies on top comes first and is marked as in front; the window itself is left out when `over` and something is on top.
 */
function level(hwnd, popups, { over = false, far = false, most = 900 }) {
  const wanted = request('level', [...DETAILS, ACCELERATOR, ACCESS, HAS_STATE, STATE], false), kinds = () => either([...PRESSED, ROW].map(isType));
  const drawn = () => either([kinds(), both(either(LOOSE.map(isType)), where(INVOKES, truth(true)))]); // a menu may be made of anything that can be pressed
  const gather = (h, condition, front) => {
    const out = [];
    using(window(h), (root) => each(root, condition, wanted, most, (el) => {
      const r = detail(el);
      if (!r || r.password) return;
      if (readInt(el, CACHED.IsOffscreen)) r.away = true;
      // The menus of Windows have their ticks only here. Read as "not on", a setting would be turned round.
      if (r.type === 50011 && property(el, HAS_STATE)) r.toggle = property(el, STATE) & TICKED ? 1 : r.toggle === 1 ? 1 : 0;
      const [key, keys] = [ACCESS, ACCELERATOR].map((id) => String(property(el, id) || '').slice(0, 30));
      out.push({ ...r, ...(key ? { key } : {}), ...(keys ? { keys } : {}), ...(front ? { front, layer: Number(h) } : {}) });
    }));
    return out;
  };
  const above = popups.flatMap((h) => gather(h, once('level on top', drawn), true));
  if (over && above.length) return above;
  // Of a page only what is in view; a menu or a tree may well go on further down.
  return [...above, ...gather(hwnd, far ? once('level above', kinds) : once('level', () => both(kinds(), either([inView(), isType(50011), isType(50024)]))), false)];
}

const TOLD = { class: 30012, id: OWN_ID, key: ACCESS, keys: ACCELERATOR, framework: FRAMEWORK, role: 30095, state: STATE, does: 30100, toggle: TOGGLE, open: OPEN, selected: SELECTED, window: 30020 };
const CAN = { invoke: INVOKES, expand: 30028, toggle: 30041, select: 30036, scroll: 30035, legacy: HAS_STATE };
/** Everything there is in these windows just as Windows tells it, for finding out why something was not understood. Used by the tests on real Windows. */
function raw(hwnds, most = 160) {
  const wanted = request('raw', [...new Set([...BASICS, ...Object.values(TOLD), ...Object.values(CAN)])], false);
  return hwnds.map((hwnd) => {
    const all = [];
    using(window(hwnd), (root) => each(root, once('any of it', () => not(where(TYPE, number(0)))), wanted, most, (el) => {
      const r = basic(el), more = Object.fromEntries(Object.entries(TOLD).map(([k, id]) => [k, property(el, id)]).filter(([, v]) => v !== null && v !== ''));
      all.push({ ...r, off: !readInt(el, CACHED.IsEnabled), away: !!readInt(el, CACHED.IsOffscreen), ...more, can: Object.keys(CAN).filter((k) => property(el, CAN[k])).join() });
    }));
    return { hwnd: Number(hwnd), all };
  });
}

/** The one of this exact name in a list that only makes what is in view: it is made, and brought into view. */
function realise(hwnds, name) {
  for (const hwnd of hwnds) {
    const lists = [];
    try {
      using(window(hwnd), (root) => using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, once('holds more', () => both(where(HOLDS_MORE, truth(true)), inView())), basics()), (found) => {
        for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), 12); i < n; i++) lists.push(get(found, ARRAY.GetElement, GetElement, i));
      }));
      for (const list of lists) {
        const done = list && using(pattern(list, PATTERNS.holds), (p) => {
          const text = SysAllocString(name);
          let item;
          try {
            item = get(p, 3, FindItem, null, NAME, variant(8, text)); // IUIAutomationItemContainerPattern::FindItemByProperty
          } finally {
            SysFreeString(text);
          }
          return using(item, (el) => {
            using(pattern(el, PATTERNS.virtual), (v) => method(v, 3, Do)(v)); // Realize
            return using(pattern(el, PATTERNS.scroll), (s) => method(s, 3, Do)(s) === 0, true);
          });
        });
        if (done) return true;
      }
    } finally {
      lists.forEach((l) => l && release(l));
    }
  }
  return false;
}

const place = (r) => `${r.type} ${r.name} ${r.x} ${r.y} ${r.w} ${r.h}`;

/** Everything in view that can be pressed or typed in. What is in a dialog or menu on top is marked as in front. */
function outline(hwnd, popups, { words, rows, most = 700, urls = false }) {
  const gather = (root, options, front) => {
    const out = [];
    each(root, outlined(options), details(), most, (el) => {
      const r = detail(el, urls);
      if (r) out.push(front ? { ...r, front } : r);
    });
    if (out.some(isIcon)) signs(root, out);
    return out;
  };
  const above = popups.flatMap((h) => using(window(h), (root) => gather(root, { words: true, rows: true }, true), []));
  return using(window(hwnd), (root) => {
    const rest = gather(root, { words, rows });
    let inside = [];
    if (rest.some((r) => r.dialog)) {
      using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, once('dialogs', () => both(isDialog(), inView())), basics()), (found) => {
        // Later ones lie on top of earlier ones.
        for (let i = readInt(found, ARRAY.Length) - 1; i >= 0 && !inside.length; i--) using(get(found, ARRAY.GetElement, GetElement, i), (el) => (inside = gather(el, { words: true, rows: true }, true)));
      });
    }
    const front = new Set([...above, ...inside].map(place));
    return [...above, ...inside, ...rest.filter((r) => !front.has(place(r)))];
  });
}

/** Everything in these windows whose name is, or contains, one of `names`, with its state. What must be scrolled to first is marked as away. */
function named(hwnds, names, partly) {
  const IGNORE_CASE = 1, SUBSTRING = 2;
  const called = names.map((name) => {
    const text = SysAllocString(name);
    try {
      return get(uia, AUTOMATION.CreatePropertyConditionEx, NameIs, NAME, variant(8, text), partly && name.length > 2 ? IGNORE_CASE | SUBSTRING : IGNORE_CASE);
    } finally {
      SysFreeString(text);
    }
  });
  const out = [];
  using(either(called), (wanted) => {
    for (const hwnd of hwnds) {
      using(window(hwnd), (root) =>
        each(root, wanted, details(), 150, (el) => {
          const r = detail(el);
          if (!r || r.w < 4 || r.h < 4 || r.off) return;
          if (readInt(el, CACHED.IsOffscreen)) r.away = true;
          out.push(r);
        }),
      );
    }
  });
  return out;
}

/** What leads somewhere: everything whose address, or whose id on the page, has one of these words in it. */
function links(hwnd, words, most = 400) {
  const IGNORE_CASE = 1, SUBSTRING = 2, out = [];
  const holding = words.flatMap((word) => [OWN_ID, VALUE].map((property) => {
    const text = SysAllocString(word);
    try {
      return get(uia, AUTOMATION.CreatePropertyConditionEx, NameIs, property, variant(8, text), IGNORE_CASE | SUBSTRING);
    } finally {
      SysFreeString(text);
    }
  }));
  const wanted = request('links', [...BASICS, OWN_ID, VALUE], true, true);
  using(either(holding), (condition) => using(window(hwnd), (root) => {
    const take = (el) => {
      const r = { name: readString(el, CACHED.Name), type: readInt(el, CACHED.ControlType), id: String(property(el, OWN_ID) || '').slice(0, 300), url: String(property(el, VALUE) || '').slice(0, 600) };
      if (!r.name) r.name = patternText(el, 200).trim();
      // A paragraph has no name of its own, only what is in it.
      if (!r.name) each(el, once('anything', () => get(uia, AUTOMATION.RawViewCondition, GetObject)), wanted, 6, (t) => (r.name ||= readString(t, CACHED.Name).trim()));
      out.push(r);
    };
    each(root, condition, wanted, most, take);
  }));
  return out;
}

const PATTERNS = { invoke: 10000, value: 10002, expand: 10005, select: 10010, text: 10014, toggle: 10015, scrolls: 10004, scroll: 10017, legacy: 10018, holds: 10019, virtual: 10020 };
const pattern = (el, id) => get(el, ELEMENT.CurrentPattern, GetPattern, id);

/** Runs `use` on this element or the one around it that `target` tells of. @returns { value }, or null when it is none of them */
function upTo(el, target, use, level) {
  const r = basic(el);
  if (isIt(r, target, 12)) return readInt(el, CACHED.IsEnabled) ? { value: use(el) } : null;
  if (level >= LEVELS || r.type === DOCUMENT || r.type === WINDOW) return null;
  const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  return using(get(walker, WALKER.ParentBuildCache, Related, el, basics()), (up) => upTo(up, target, use, level + 1));
}

/** Runs `use` on the element in these windows that `target` tells of, or returns null. */
function seek(hwnds, target, use) {
  // It is where it was, more often than not. Then nobody has to go through a page with thousands of things.
  const top = GetAncestor(WindowFromPoint({ x: target.x, y: target.y }), 2);
  if (hwnds.some((h) => Number(h) === Number(top))) {
    const there = using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x: target.x, y: target.y }, basics()), (el) => upTo(el, target, use, 0));
    if (there) return there.value;
  }
  const same = isType(target.type);
  let best = null;
  try {
    for (const hwnd of hwnds) {
      using(window(hwnd), (root) =>
        using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, same, basics()), (found) => {
          for (let i = 0, n = readInt(found, ARRAY.Length); i < n; i++) {
            const el = get(found, ARRAY.GetElement, GetElement, i);
            if (!el) continue;
            const r = basic(el);
            // Further off than a few dots it has moved, so it may be another one by now.
            const far = isIt(r, target, 12) && readInt(el, CACHED.IsEnabled) ? Math.hypot(r.x - target.x, r.y - target.y) : Infinity;
            if (far < (best ? best.far : Infinity)) {
              if (best) release(best.el);
              best = { el, far };
            } else release(el);
          }
        }),
      );
      if (best) break;
    }
    return best && use(best.el);
  } finally {
    if (best) release(best.el);
    if (same) release(same);
  }
}

/** Presses an element from the inside. Returns how, or ''. */
function pressed(el) {
  for (const way of ['invoke', 'toggle', 'select', 'expand']) {
    const done = using(pattern(el, PATTERNS[way]), (p) => {
      const open = way === 'expand' && readInt(p, 5) === 1; // then it is slot 4, collapse
      return method(p, open ? 4 : 3, Do)(p) === 0;
    });
    if (done) return way;
  }
  return '';
}

/** Shows what is behind an element, a menu, a list or a page of a ribbon, and never sets off a command, such as that of a split button. Returns how, or ''. */
function opened(el, type) {
  const by = using(pattern(el, PATTERNS.expand), (p) => {
    const now = readInt(p, 5);
    return now === 1 ? 'open' : now === 3 ? '' : method(p, 3, Do)(p) === 0 ? 'expand' : '';
  });
  if (by) return by;
  return CHOSEN.has(type) && using(pattern(el, PATTERNS.select), (p) => method(p, 3, Do)(p) === 0) ? 'select' : '';
}

/** Does something to one element without the mouse: 'scroll' to it, 'focus' it, 'press' it, or 'open' and 'close' what is behind it. Returns how, or ''. */
function act(hwnds, target, how) {
  return seek(hwnds, target, (el) => {
    if (how === 'open') return opened(el, target.type);
    if (how === 'close') return using(pattern(el, PATTERNS.expand), (p) => (readInt(p, 5) === 1 && method(p, 4, Do)(p) === 0 ? 'close' : ''));
    if (how === 'focus') return method(el, ELEMENT.SetFocus, Do)(el) === 0 ? 'focus' : '';
    if (how === 'press') return pressed(el);
    return using(pattern(el, PATTERNS.scroll), (p) => method(p, 3, Do)(p) === 0) ? 'scroll' : '';
  }) || '';
}

/** How an element is right now: { on } for what is on or off, chosen or open. Null when it is nothing of that kind. */
function stateNow(el, way) {
  const id = { toggle: TOGGLE, select: SELECTED, expand: OPEN }[way];
  if (!id) return null;
  answer.fill(0);
  if (method(el, ELEMENT.CurrentPropertyValue, PropertyInto)(el, id, answer) !== 0) return null;
  const kind = answer.readUInt16LE(0);
  return kind === 3 ? answer.readInt32LE(8) : kind === 11 ? Math.abs(answer.readInt16LE(8)) : null;
}
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Presses something without mouse or focus and looks whether it took.
 * @returns { way, took }: `took` is null when it does not show, as with a plain button. Null when it isn't there
 */
function press(hwnds, target) {
  return seek(hwnds, target, (el) => {
    const was = Object.fromEntries(['toggle', 'select', 'expand'].map((w) => [w, stateNow(el, w)])), way = pressed(el);
    if (!way || way === 'invoke') return { way, took: way ? null : false };
    // What was chosen already stays so, and that is as it should be.
    if (way === 'select' && was.select) return { way, took: true };
    for (let i = 0; i < 8; i++) {
      if (stateNow(el, way) !== was[way]) return { way, took: true };
      pause(25);
    }
    return { way, took: false };
  });
}

/** Puts a text into a box without the keyboard. @returns { was, value, took }, or { password } or { readonly } */
function put(hwnds, target, words, add) {
  return seek(hwnds, target, (el) => {
    if (readInt(el, CACHED.IsPassword)) return { password: true };
    return using(pattern(el, PATTERNS.value), (p) => {
      if (readInt(p, 5)) return { readonly: true };
      const read = () => {
        const t = get(p, 4, GetObject);
        return t ? takeString(t) : '';
      };
      const was = read(), text = add ? was + words : words, s = SysAllocString(text);
      let done;
      try {
        done = method(p, 3, Hand)(p, s) === 0;
      } finally {
        SysFreeString(s);
      }
      const same = (v) => v.replace(/\r\n?/g, '\n') === text.replace(/\r\n?/g, '\n');
      let value = read();
      for (let i = 0; done && i < 6 && !same(value); i++) pause(25), (value = read());
      return { was, value, took: done && same(value) };
    }, { readonly: true });
  });
}

const CAN_SCROLL = 30034, NO_SCROLL = -1; // "leave this direction as it is"
/** Scrolls what is at a place of a window by so many dots, down when they are more than none. @returns { from, to } in percent, or null */
function scroll(hwnd, x, y, by) {
  return using(window(hwnd), (root) => {
    let best = null;
    each(root, once('scrolls', () => both(where(CAN_SCROLL, truth(true)), inView())), basics(), 200, (el) => {
      const r = basic(el), at = Math.abs(r.x - x) <= r.w / 2 && Math.abs(r.y - y) <= r.h / 2;
      if (!at || (best && r.w * r.h > best.w * best.h)) return;
      using(pattern(el, PATTERNS.scrolls), (p) => {
        if (!readInt(p, 10)) return;
        const size = readDouble(p, 8), from = readDouble(p, 6);
        if (size > 0 && size < 100) best = { w: r.w, h: r.h, size, from, el: r };
      });
    });
    if (!best) return null;
    const step = (by / (best.h / (best.size / 100) - best.h)) * 100, to = Math.max(0, Math.min(100, best.from + step));
    return seek([hwnd], best.el, (el) => using(pattern(el, PATTERNS.scrolls), (p) => {
      if (method(p, 4, Percent)(p, NO_SCROLL, to) !== 0) return null;
      let now = readDouble(p, 6);
      for (let i = 0; i < 6 && Math.abs(now - best.from) < 0.01 && Math.abs(to - best.from) > 0.01; i++) pause(25), (now = readDouble(p, 6));
      return { from: best.from, to: now };
    }));
  });
}

/** Tabs in the strip at the top of a window: [{ name, x, y }] at their centres. */
function tabs(hwnd, bottom) {
  const out = [];
  using(window(hwnd), (root) =>
    each(root, once('tabs', () => isType(50019)), basics(), 200, (el) => {
      const r = basic(el);
      // Web pages have "tabs" too; only the strip above the page counts.
      if (r.w > 12 && r.y + r.h / 2 <= bottom) out.push({ name: r.name, x: r.x, y: r.y });
    }),
  );
  return out;
}

/**
 * What a browser's window says about itself above its page: { address, hidden }. `address` is what its bar
 * shows, and `hidden` whether it says that it is a private window, which its title does not.
 */
function address(hwnd, bottom) {
  const IGNORE_CASE = 1, SUBSTRING = 2, ITSELF = 1;
  const says = once('private', () => either(['incognito', 'inprivate', 'private brows'].map((word) => {
    const text = SysAllocString(word);
    try {
      return get(uia, AUTOMATION.CreatePropertyConditionEx, NameIs, NAME, variant(8, text), IGNORE_CASE | SUBSTRING);
    } finally {
      SysFreeString(text);
    }
  })));
  return using(window(hwnd), (root) => {
    let hidden = false, best = null;
    using(get(root, ELEMENT.FindAllBuildCache, FindCached, ITSELF | DESCENDANTS, says, basics()), (found) => {
      for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), 200); i < n && !hidden; i++) {
        using(get(found, ARRAY.GetElement, GetElement, i), (el) => {
          const r = basic(el);
          hidden = r.type === WINDOW || (r.type !== 50019 && r.w > 0 && r.y + r.h / 2 <= bottom); // a page may speak of it as well, and so may the name of a tab
        });
      }
    });
    each(root, once('edits', () => isType(EDIT)), request('address', [...BASICS, VALUE], false), 200, (el) => {
      const r = basic(el);
      if (r.y + r.h / 2 <= bottom && r.w > (best?.w || 100)) best = { ...r, value: String(property(el, VALUE) || '') };
    });
    return { hidden, address: best ? best.value.slice(0, 2000) : '' };
  });
}

const BUTTONS = new Set([50000, 50011, 50031]), INSIDES = new Set([50006, WORDS, 50025, 50026]);
const BUTTON_LEVELS = 3, LEVELS = 14; // how far up the button around a text, and the thing asked about, are looked for

/**
 * What is at a point. When that is the text or picture inside a button, `button` is the name of the button.
 * `guess` marks an answer from Chrome or a program made with it: those answer at once, from memory or by
 * places alone, and only then look at what really lies on top. Asked again a moment later they know.
 * @param target something expected there; `mine` then says whether what is there is that or a part of it
 */
function at(x, y, target) {
  return using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x, y }, framed()), (el) => {
    const r = { ...basic(el), password: readInt(el, CACHED.IsPassword) !== 0 };
    if (property(el, FRAMEWORK) === 'Chrome') r.guess = true;
    const inside = INSIDES.has(r.type);
    if (inside) r.button = '';
    if (target) r.mine = isIt(r, target);
    climb(el, 1, (up, level) => {
      if (inside && !r.button && level <= BUTTON_LEVELS && BUTTONS.has(up.type)) r.button = up.name;
      if (target && !r.mine) r.mine = isIt(up, target);
      return (inside && !r.button && level < BUTTON_LEVELS) || (target && !r.mine && level < LEVELS && up.type !== DOCUMENT && up.type !== WINDOW);
    }, inside || (target && !r.mine));
    return r;
  });
}

/** At which of these points `target` lies on top. A browser only guesses about more than one: { guess } */
function bare(target, points) {
  const mine = [];
  for (const { x, y } of points) {
    const r = at(x, y, target);
    if (r?.guess) return { guess: true };
    mine.push(!!r?.mine);
  }
  return { mine };
}

/** Shows `look` what an element is in, one level after the other, for as long as it returns true. */
function climb(el, level, look, more = true) {
  const walker = more && once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  if (walker) using(get(walker, WALKER.ParentBuildCache, Related, el, basics()), (up) => climb(up, level + 1, look, look(basic(up), level)));
}

/**
 * Whether the thing at a point is only what `target` is in, as older programs
 * don't look any closer. Browsers do, so there something else lies on top.
 */
function around(x, y, target) {
  return using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x, y }, framed()), (el) => {
    if (/^(?:Chrome|Gecko)$/.test(property(el, FRAMEWORK) || '')) return false;
    let found = false;
    using(isType(target.type), (same) => each(el, same, basics(), 5000, (part) => (found ||= isIt(basic(part), target))));
    return found;
  }, false);
}

/** What has the keyboard. @param value also what is written in it, unless it is a password */
function focus(value, most) {
  return using(get(uia, AUTOMATION.GetFocusedElementBuildCache, FromOne, basics()), (el) => {
    const r = { ...basic(el), password: readInt(el, CACHED.IsPassword) !== 0 };
    // A whole book is not fetched only to see that it is one.
    if (value && most && r.type === EDIT && !r.password && patternText(el, most + 1).length > most) r.long = true;
    else if (value && !r.password) r.value = valueOf(el);
    return r;
  });
}

/** All the text an element shares through its text pattern, or ''. */
function patternText(el, max) {
  return using(pattern(el, PATTERNS.text), (p) => using(get(p, TEXT.DocumentRange, GetObject), (range) => {
    const s = get(range, RANGE_OF.GetText, GetText, max < 0 ? -1 : max);
    const text = s ? takeString(s) : '';
    return max < 0 ? text.slice(max) : text;
  }, ''), '');
}

/** What is written in an older control that has no text pattern, such as a plain edit box, or null when it doesn't say. */
function valueOf(el) {
  let empty = null;
  for (const [id, slot] of [[PATTERNS.value, 4], [PATTERNS.legacy, 8]]) {
    const text = using(pattern(el, id), (p) => {
      const s = get(p, slot, GetObject);
      return s ? takeString(s) : '';
    });
    if (text?.trim()) return text;
    empty ??= text;
  }
  return empty;
}

/** Runs `use` on what is inside `root` and meets this condition, biggest first. */
function largest(root, condition, use) {
  const all = [];
  try {
    using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, condition, basics()), (found) => {
      for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), 60); i < n; i++) {
        const el = get(found, ARRAY.GetElement, GetElement, i);
        if (!el) continue;
        const r = readRect(el, CACHED.BoundingRectangle);
        all.push({ el, area: readInt(el, CACHED.IsOffscreen) ? 0 : r.w * r.h });
      }
    });
    all.sort((a, b) => b.area - a.area);
    for (const { el, area } of all) {
      const text = area > 0 && !readInt(el, CACHED.IsPassword) && use(el);
      if (text) return text;
    }
    return '';
  } finally {
    for (const { el } of all) release(el);
  }
}

/** The text of the page or document in a window: its beginning, or with `tail` its end. */
function textOf(hwnd, tail, page, max = tail ? -120000 : 120000) {
  const use = (el) => {
    const text = patternText(el, max);
    return text.trim() ? text : (!page && valueOf(el)) || ''; // the value of a web page is its address
  };
  const kind = (t) => once(`type ${t}`, () => isType(t));
  return using(window(hwnd), (root) =>
    // While a page is still being prepared, the address bar is all there is, and that is not the page.
    page ? largest(root, kind(DOCUMENT), use)
    // A document first, then an edit box, then anything that shares text, such as a terminal.
      : largest(root, kind(DOCUMENT), use) || largest(root, kind(EDIT), use) || largest(root, once('has text', () => where(HAS_TEXT, truth(true))), use), '');
}

// --- the words that are selected ----------------------------------------------------------
const READ_ONLY = 40015; // what a text says about itself: it can only be read
const ONE_LETTER = 0, START = 0;
const wordsOf = (range, max) => {
  const s = get(range, RANGE_OF.GetText, GetText, max);
  return s ? takeString(s) : '';
};

/** true or false when a range says whether it can be written in, or null. */
function readOnly(range) {
  answer.fill(0);
  if (method(range, RANGE_OF.Attribute, PropertyInto)(range, READ_ONLY, answer) !== 0) return null;
  const kind = answer.readUInt16LE(0);
  if (kind === 11) return answer.readInt16LE(8) !== 0;
  if (kind === 13) release(koffi.decode(answer, 8, 'void *')); // "mixed" and "not supported" are objects
  return null;
}

/** Runs `use` with the first range that is selected, asking what has the keyboard first and then what that is in. */
function chosen(use) {
  let known = false, found = null;
  const look = (el) => using(pattern(el, PATTERNS.text), (p) => using(get(p, TEXT.Selection, GetObject), (list) => {
    known = true;
    const all = [];
    try {
      for (let i = 0, n = Math.min(readInt(list, ARRAY.Length), 50); i < n; i++) {
        const range = get(list, ARRAY.GetElement, GetElement, i);
        if (range) all.push(range);
      }
      return all.length ? use(all, p) : null;
    } finally {
      all.forEach(release);
    }
  }));
  const climbUp = (el, level) => {
    found = look(el);
    if (found || level > 10) return;
    const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
    if (walker && readInt(el, CACHED.ControlType) !== DOCUMENT) using(get(walker, WALKER.ParentBuildCache, Related, el, basics()), (up) => climbUp(up, level + 1));
  };
  const at = using(get(uia, AUTOMATION.GetFocusedElementBuildCache, FromOne, basics()), (el) => {
    const r = { ...basic(el), password: readInt(el, CACHED.IsPassword) !== 0 };
    if (!r.password) climbUp(el, 0);
    return r;
  });
  return at && { ...at, known, found };
}

/**
 * What is selected where the keyboard is: { text, readonly, known, password, name, type, window }. `known` is false
 * when the program does not say, `readonly` null; `window` is the full name of the window, which tells of private ones.
 */
function selection(hwnd, max = 200000) {
  const at = chosen((ranges) => {
    const text = ranges.map((r) => wordsOf(r, max)).filter(Boolean).join('\n');
    return text ? { text, readonly: readOnly(ranges[0]) } : null;
  });
  if (!at) return null;
  const { found, ...rest } = at;
  return { ...rest, text: found?.text || '', readonly: found ? found.readonly : null, window: hwnd ? using(window(hwnd), (w) => readString(w, ELEMENT.CurrentName), '') : '' };
}

/**
 * Whether the words right before the cursor are these. @param letters how many there are  @param select also selects them
 * @returns true or false, or null when the program does not say
 */
function before(text, letters, select) {
  const bare = (s) => s.replace(/[\s\u200b\ufeff\ufffc]+/g, ''), wanted = bare(text);
  const at = chosen(([range]) => using(get(range, RANGE_OF.Clone, GetObject), (r) => {
    const moved = [0];
    // Selected they may still be, and then there is no going back from the start of them.
    if (bare(wordsOf(r, letters * 2 + 8)) !== wanted) {
      if (method(r, RANGE_OF.MoveEnd, Shift)(r, START, ONE_LETTER, -letters, moved) !== 0) return null;
      // Line breaks count as one letter or as two, and spaces at the end may be on top.
      for (let i = 0; i < 8; i++) {
        const off = bare(wordsOf(r, letters * 2 + 80)).length - wanted.length;
        if (!off || method(r, RANGE_OF.MoveEnd, Shift)(r, START, ONE_LETTER, off, moved) !== 0 || !moved[0]) break;
      }
    }
    const same = bare(wordsOf(r, letters * 2 + 80)) === wanted;
    if (same && select && method(r, RANGE_OF.Select, Do)(r) !== 0) return null;
    return { same };
  }));
  return at?.found ? at.found.same : null;
}

/**
 * Selects words that were selected before, wherever the cursor is by now: only when they stand in the text once.
 * @returns true, false when they are not there or more than once, or null when the program does not say
 */
function again(text, letters) {
  const bare = (s) => s.replace(/[\s\u200b\ufeff\ufffc]+/g, ''), wanted = bare(text), START_OF = 0, END = 1;
  const line = text.split(/[\r\n\v]+/).map((l) => l.trim()).find(Boolean)?.slice(0, 200);
  if (!line) return false;
  const at = chosen((_, p) => using(get(p, TEXT.DocumentRange, GetObject), (doc) => {
    const words = SysAllocString(line), one = [null], two = [null], off = [1], moved = [0];
    try {
      const seek = method(doc, RANGE_OF.FindText, Seek);
      if (seek(doc, words, 0, 0, one) !== 0 || !one[0]) return { done: false };
      // The first one from the end has to be the very same.
      if (seek(doc, words, 1, 0, two) !== 0 || !two[0] || method(one[0], RANGE_OF.CompareEnds, Against)(one[0], START_OF, two[0], START_OF, off) !== 0 || off[0]) return { done: false };
      const r = one[0], move = method(r, RANGE_OF.MoveEnd, Shift);
      for (let i = 0; i < 9; i++) {
        const short = wanted.length - bare(wordsOf(r, letters * 2 + 400)).length;
        if (!short || move(r, END, ONE_LETTER, short, moved) !== 0 || !moved[0]) break;
      }
      return { done: bare(wordsOf(r, letters * 2 + 400)) === wanted && method(r, RANGE_OF.Select, Do)(r) === 0 };
    } finally {
      SysFreeString(words);
      for (const r of [one[0], two[0]]) if (r) release(r);
    }
  }));
  return at?.found ? at.found.done : null;
}

/** { text, readonly }: the letters right before the cursor and whether it can be written there, or null when nobody can say or something is selected. */
function behind(letters) {
  const at = chosen(([range]) => using(get(range, RANGE_OF.Clone, GetObject), (r) => {
    if (wordsOf(r, 2)) return null;
    const readonly = readOnly(r);
    return method(r, RANGE_OF.MoveEnd, Shift)(r, START, ONE_LETTER, -letters, [0]) === 0 ? { text: wordsOf(r, letters * 2 + 8) || '', readonly } : null;
  }));
  return at?.found || null;
}

// --- what a window looks like, also when others lie over it -------------------------------
/** Loaded with the first picture; most workers never take one. */
const paint = () => once('paint', () => {
  const gdi32 = koffi.load('gdi32.dll');
  return {
    GetDC: user32.func('intptr __stdcall GetDC(intptr hwnd)'), ReleaseDC: user32.func('int __stdcall ReleaseDC(intptr hwnd, intptr dc)'),
    PrintWindow: user32.func('bool __stdcall PrintWindow(intptr hwnd, intptr dc, uint32 flags)'), GetWindowRect: user32.func('bool __stdcall GetWindowRect(intptr hwnd, _Out_ int32 *rect)'),
    CreateCompatibleDC: gdi32.func('intptr __stdcall CreateCompatibleDC(intptr dc)'), CreateCompatibleBitmap: gdi32.func('intptr __stdcall CreateCompatibleBitmap(intptr dc, int w, int h)'),
    SelectObject: gdi32.func('intptr __stdcall SelectObject(intptr dc, intptr it)'), DeleteObject: gdi32.func('bool __stdcall DeleteObject(intptr it)'), DeleteDC: gdi32.func('bool __stdcall DeleteDC(intptr dc)'),
    SetStretchBltMode: gdi32.func('int __stdcall SetStretchBltMode(intptr dc, int mode)'),
    StretchBlt: gdi32.func('bool __stdcall StretchBlt(intptr to, int x, int y, int w, int h, intptr from, int fx, int fy, int fw, int fh, uint32 how)'),
    GetDIBits: gdi32.func('int __stdcall GetDIBits(intptr dc, intptr bitmap, uint32 first, uint32 lines, _Out_ uint8 *bits, _Inout_ uint8 *info, uint32 usage)'),
  };
}); // and never let go of

/**
 * @param hwnds the window, and what belongs on top of it  @param area the part of the screen that is wanted, { x, y, w, h }
 * @param width of the picture; it is never made larger  @returns { w, h, bits } with four bytes for each point, blue first
 */
function picture(hwnds, area, width) {
  const p = paint(), scale = Math.min(1, width / area.w), w = Math.max(1, Math.round(area.w * scale)), h = Math.max(1, Math.round(area.h * scale));
  const screen = p.GetDC(0), small = p.CreateCompatibleDC(screen), sheet = p.CreateCompatibleBitmap(screen, w, h), old = p.SelectObject(small, sheet);
  let any = false;
  try {
    p.SetStretchBltMode(small, 4); // smooth
    for (const hwnd of hwnds) {
      const r = new Int32Array(4);
      if (!p.GetWindowRect(hwnd, r) || r[2] <= r[0] || r[3] <= r[1]) continue;
      const ww = r[2] - r[0], wh = r[3] - r[1], full = p.CreateCompatibleDC(screen), bitmap = p.CreateCompatibleBitmap(screen, ww, wh), before = p.SelectObject(full, bitmap);
      try {
        // 2: also what is drawn by the graphics card, as browsers and most newer programs do.
        if (!p.PrintWindow(hwnd, full, 2) && !p.PrintWindow(hwnd, full, 0)) continue;
        const left = Math.max(r[0], area.x), top = Math.max(r[1], area.y), right = Math.min(r[2], area.x + area.w), bottom = Math.min(r[3], area.y + area.h);
        if (right <= left || bottom <= top) continue;
        const to = (v, from) => Math.round((v - from) * scale);
        p.StretchBlt(small, to(left, area.x), to(top, area.y), Math.max(1, to(right, left)), Math.max(1, to(bottom, top)), full, left - r[0], top - r[1], right - left, bottom - top, 0x00cc0020);
        any = true;
      } finally {
        p.SelectObject(full, before);
        p.DeleteObject(bitmap);
        p.DeleteDC(full);
      }
    }
    if (!any) return null;
    const info = Buffer.alloc(64), bits = new Uint8Array(w * h * 4);
    info.writeUInt32LE(40, 0);
    info.writeInt32LE(w, 4);
    info.writeInt32LE(-h, 8); // from the top down
    info.writeUInt16LE(1, 12);
    info.writeUInt16LE(32, 14);
    p.SelectObject(small, old);
    if (!p.GetDIBits(small, sheet, 0, h, bits, info, 0)) return null;
    for (let i = 3; i < bits.length; i += 4) bits[i] = 255;
    return { w, h, bits };
  } finally {
    p.SelectObject(small, old);
    p.DeleteObject(sheet);
    p.DeleteDC(small);
    p.ReleaseDC(0, screen);
  }
}

/** Starts a program and asks it not to come to the front. @returns whether Windows took it */
function launch(file, args) {
  const start = once('launch', () => koffi.load('shell32.dll').func('intptr __stdcall ShellExecuteW(intptr hwnd, str16 how, str16 file, str16 args, str16 dir, int show)'));
  const quoted = args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ');
  return Number(start(0, 'open', file, quoted || null, null, 4)) > 32; // 4: as large as usual, without the keyboard
}

CoInitializeEx(null, 0);
const slot = [null];
// By itself it gives the keyboard to whatever is pressed or read, which brings that window to the front. The second
// version, which every Windows since 8 has, can be told not to: then the user stays in the window where they are.
let hr = CoCreateInstance(guid('e22ad333-b25f-460c-83d0-0581107395c9'), null, 1, guid('34723aff-0c9d-49d0-9896-7ab52df8cd8a'), slot);
if (hr === 0) method(slot[0], AUTOMATION.AutoSetFocus, Switch)(slot[0], 0);
else hr = CoCreateInstance(guid('ff48dba4-60ef-4201-aa87-54103eef594e'), null, 1, guid('30cbe57d-d9d0-452a-ab13-7ac5ac4825ee'), slot);
const uia = hr === 0 ? slot[0] : null;

const JOBS = {
  sound: (m) => getVolume(m.mic ? 1 : 0), // here, as it can take Windows long, and a stalled main process misses keys of the user
  point: (m) => at(m.x, m.y, m.target),
  around: (m) => around(m.x, m.y, m.target),
  bare: (m) => bare(m.target, m.points),
  focus: (m) => focus(m.value, m.most),
  selection: (m) => selection(m.hwnd, m.max),
  before: (m) => before(m.text, m.letters, m.select),
  again: (m) => again(m.text, m.letters),
  behind: (m) => behind(m.letters),
  tabs: (m) => tabs(m.hwnd, m.bottom),
  address: (m) => address(m.hwnd, m.bottom),
  text: (m) => textOf(m.hwnd, m.tail, m.page),
  named: (m) => named(m.hwnds, m.names, m.partly),
  links: (m) => links(m.hwnd, m.words),
  outline: (m) => outline(m.hwnd, m.popups, m),
  level: (m) => level(m.hwnd, m.popups, m),
  realise: (m) => realise(m.hwnds, m.name),
  raw: (m) => raw(m.hwnds, m.most),
  act: (m) => act(m.hwnds, m.target, m.how),
  press: (m) => press(m.hwnds, m.target),
  put: (m) => put(m.hwnds, m.target, m.text, m.add),
  scroll: (m) => scroll(m.hwnd, m.x, m.y, m.by),
  picture: (m) => picture(m.hwnds, m.area, m.width),
  launch: (m) => launch(m.file, m.args),
};

parentPort.on('message', (m) => {
  if (left(workerData)) return;
  let result = null;
  try {
    if (uia || m.kind === 'picture' || m.kind === 'launch') result = JOBS[m.kind](m);
  } catch (e) {
    result = { error: e.message };
  }
  parentPort.postMessage({ id: m.id, result });
});
parentPort.postMessage({ ready: !!uia, hr });
