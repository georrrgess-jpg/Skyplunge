'use strict';
// Talks to Windows UI Automation: what is under a point, whether the focused
// box is a password field, and everything in a window that can be pressed or
// typed in. It runs in a worker because a frozen app can make these calls hang.
//
// Asking an app for one property is a round trip to that app. A "cache request"
// brings the properties of everything found along in a single trip.
const { parentPort, workerData } = require('worker_threads');
const { left } = require('./leave');
// A fast quit or replacement can retire a worker before startup. It need
// not initialize Windows bindings or enter COM at all in that case.
if (left(workerData)) return;
const { createHash } = require('node:crypto');
const koffi = require('koffi');
const { blockedAt } = require('./private-view');
const { holds, tidyName, stateOf } = require('./outline');
const { getVolume } = require('./system');
const { ownMark, saysPrivate } = require('./private-window');

const ole32 = koffi.load('ole32.dll');
const oleaut32 = koffi.load('oleaut32.dll');
const CoInitializeEx = ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)');
const CoUninitialize = ole32.func('void __stdcall CoUninitialize()');
const CoCreateInstance = ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)');
const SysFreeString = oleaut32.func('void __stdcall SysFreeString(void *s)');
const SysAllocString = oleaut32.func('void * __stdcall SysAllocString(str16 s)');
const SysStringLen = oleaut32.func('uint32 __stdcall SysStringLen(void *s)');
const VariantClear = oleaut32.func('int32 __stdcall VariantClear(void *variant)');

// A VARIANT holding a 32-bit integer; 24 bytes on 64-bit Windows.
koffi.struct('UIA_VARIANT', { vt: 'uint16', r1: 'uint16', r2: 'uint16', r3: 'uint16', value: 'int64', pad: 'int64' });
koffi.struct('UIA_POINT', { x: 'int32', y: 'int32' });
const user32 = koffi.load('user32.dll');
const IsWindowVisible = user32.func('int32 __stdcall IsWindowVisible(intptr hwnd)');
const ownerOf = user32.func('uint32 __stdcall GetWindowThreadProcessId(intptr hwnd, _Out_ uint32 *pid)');
const WindowFromPoint = user32.func('intptr __stdcall WindowFromPoint(UIA_POINT at)');
const GetAncestor = user32.func('intptr __stdcall GetAncestor(intptr hwnd, uint32 which)');
const desk = {
  foreground: user32.func('intptr __stdcall GetForegroundWindow()'),
  windowAt: (x, y) => GetAncestor(WindowFromPoint({ x, y }), 2),
};
const FromHandle = koffi.proto('int32 __stdcall UiaFromHandle(void *self, intptr hwnd, _Out_ void **el)');
const PropertyIs = koffi.proto('int32 __stdcall UiaPropertyIs(void *self, int32 id, UIA_VARIANT value, _Out_ void **condition)');
const NameIs = koffi.proto('int32 __stdcall UiaNameIs(void *self, int32 id, UIA_VARIANT value, int32 flags, _Out_ void **condition)');
const Join = koffi.proto('int32 __stdcall UiaJoin(void *self, void *a, void *b, _Out_ void **condition)');
const FindCached = koffi.proto('int32 __stdcall UiaFindCached(void *self, int32 scope, void *condition, void *request, _Out_ void **found)');
const GetElement = koffi.proto('int32 __stdcall UiaGetElement(void *self, int32 i, _Out_ void **el)');
const FromPoint = koffi.proto('int32 __stdcall UiaFromPoint(void *self, UIA_POINT pt, void *request, _Out_ void **el)');
const RangeFromPoint = koffi.proto('int32 __stdcall UiaRangeFromPoint(void *self, UIA_POINT pt, _Out_ void **range)');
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
const Amount = koffi.proto('int32 __stdcall UiaAmount(void *self, double value)');
const Shift = koffi.proto('int32 __stdcall UiaShift(void *self, int32 end, int32 unit, int32 by, _Out_ int32 *moved)');
const Seek = koffi.proto('int32 __stdcall UiaSeek(void *self, void *words, int32 backward, int32 ignoreCase, _Out_ void **found)');
const Against = koffi.proto('int32 __stdcall UiaAgainst(void *self, int32 end, void *range, int32 itsEnd, _Out_ int32 *off)');
const MatchEnd = koffi.proto('int32 __stdcall UiaMatchEnd(void *self, int32 end, void *range, int32 itsEnd)');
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
const TEXT = { FromPoint: 3, Selection: 5, DocumentRange: 7 }, RANGE_OF = { Clone: 3, CompareEnds: 5, Expand: 6, FindText: 8, Attribute: 9, Rectangles: 10, GetText: 12, MoveEnd: 14, MatchEnd: 15, Select: 16 }; // IUIAutomationTextPattern, IUIAutomationTextRange
const ELEMENT = { SetFocus: 3, FindAllBuildCache: 8, BuildUpdatedCache: 9, CurrentPropertyValue: 10, CachedPropertyValue: 12, CurrentPattern: 16, CurrentName: 23 };
const CACHED = { ControlType: 53, Name: 55, HasFocus: 58, IsEnabled: 60, IsPassword: 67, IsOffscreen: 70, BoundingRectangle: 75 };

const RECT = 30001, TYPE = 30003, NAME = 30005, FOCUS = 30008, ENABLED = 30010, PASSWORD = 30019, NATIVE = 30020, OFFSCREEN = 30022, FRAMEWORK = 30024;
const INVOKES = 30031, HAS_TEXT = 30040, VALUE = 30045, RANGE = 30047, OPEN = 30070, MODAL = 30077, SELECTED = 30079, TOGGLE = 30086, HEADING = 30173, DIALOG = 30174;
const ACCELERATOR = 30006, ACCESS = 30007, OWN_ID = 30011, CLASS = 30012, HELP = 30013, HOLDS_MORE = 30108;
const HAS_STATE = 30090, STATE = 30096, TICKED = 0x10; // how older programs say what something is like, the menus of Windows itself among them
// STATE_SYSTEM_* flags from oleacc.h. HIDDEN covers both invisible and offscreen.
const UNAVAILABLE = 0x1, MIXED = 0x20, HIDDEN = 0x8000 | 0x10000, PROTECTED = 0x20000000;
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

/** The text of a string that Windows has handed over, which is let go of. @param last only so many letters from its end */
function takeString(s, last = 0) {
  // Through a buffer: spreading a long page into one call would overflow the stack.
  try {
    const all = SysStringLen(s), n = last ? Math.min(all, last) : all;
    return n ? Buffer.from(koffi.decode(s, (all - n) * 2, koffi.array('uint8', n * 2, 'Typed'))).toString('utf16le') : '';
  } finally {
    SysFreeString(s);
  }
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

/**
 * Takes what `answer` holds as a VARIANT: a number, some text, or null. A text, a list or an object in it belongs to us
 * from then on and is let go of here, once: takeString frees the text, and Windows all else. Numbers own nothing.
 */
function taken() {
  const kind = answer.readUInt16LE(0);
  if (kind === 3) return answer.readInt32LE(8);
  if (kind === 11) return answer.readInt16LE(8) ? 1 : 0;
  if (kind === 5) return answer.readDoubleLE(8);
  if (kind === 8) {
    const s = answer.readBigUInt64LE(8);
    return s ? takeString(s) : null;
  }
  if (kind > 1) VariantClear(answer);
  return null;
}
/** A property that came along with the search. When the call failed there is nothing to let go of. */
function property(el, id) {
  answer.fill(0);
  return method(el, ELEMENT.CachedPropertyValue, PropertyInto)(el, id, answer) === 0 ? taken() : null;
}
/** The same as it is at this moment. */
function currently(el, id) {
  answer.fill(0);
  return method(el, ELEMENT.CurrentPropertyValue, PropertyInto)(el, id, answer) === 0 ? taken() : null;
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
const GUARDS = [HAS_STATE, STATE, NATIVE];
const guarded = () => request('guarded', [...BASICS, ...GUARDS]);
const framed = () => request('framework', [...BASICS, FRAMEWORK, ...GUARDS]);
const DETAILS = [...BASICS, OWN_ID, VALUE, RANGE, OPEN, MODAL, SELECTED, TOGGLE, HEADING, DIALOG, INVOKES]; // all that `detail` reads
const details = () => request('outline', [...DETAILS, HAS_STATE, STATE], false);
// Control lookup needs labels and state, never the contents of fields or documents.
const LABELS = [...DETAILS.filter((k) => k !== VALUE && k !== RANGE), HELP, ...GUARDS];
// A native Win32 control can report IsOffscreen=false while its legacy
// provider knows it is invisible. Either source can veto a direct action.
const legacyState = (el) => property(el, HAS_STATE) === 1 ? property(el, STATE) : null;
// A native combo's edit can report itself visible through BOTH accessibility
// APIs when its parent is hidden. Win32 checks the chain of parent HWNDs.
function hiddenNative(el) {
  const hwnd = property(el, NATIVE);
  return !!hwnd && !IsWindowVisible(hwnd);
}
// An inaccessible flag must not be interpreted as permission to read text.
const protectedField = (el) => property(el, PASSWORD) !== 0 || !!(legacyState(el) & PROTECTED);
function reconcileToggle(r, state) {
  if (state == null || !TOGGLES.has(r.type)) return;
  const checked = !!(state & TICKED);
  if (state & MIXED) r.toggle = 2;
  // Native menus often expose their check only through MSAA. For other
  // controls, disagreement cannot justify toggling an apparently empty box.
  else if (r.type === 50011) r.toggle = checked || r.toggle === 1 ? 1 : 0;
  else if ((checked && r.toggle === 0) || (!checked && r.type === 50002 && r.toggle === 1)) r.toggle = 2;
}
// Ask for extra properties in the same trip, only when we have something to compare them to.
function checking(target, point = false) {
  if (target?.direct) return target.type === LINK ? request('link point', [...LABELS, FRAMEWORK, VALUE]) : request('control point', [...LABELS, FRAMEWORK]);
  if (target?.key || target?.keys) return request('menu point', [...DETAILS, FRAMEWORK, HELP, ACCESS, ACCELERATOR, ...GUARDS]);
  return target?.automationId || target?.url || target?.help || target?.check
    ? request('check target', [...DETAILS, FRAMEWORK, HELP, ...GUARDS]) : point ? framed() : guarded();
}
const inView = () => where(OFFSCREEN, truth(false));
const isDialog = () => either([where(DIALOG, truth(true)), where(MODAL, truth(true))]);

/** What an outline is made of. The kind comes first, as it is the cheapest to check. */
function outlined({ words, rows, regions = false }) {
  return once(`outlined ${!!words} ${!!rows} ${regions}`, () => {
    // Exact lookups also need the boundaries of lists, menus, trees and
    // tables, even when the application draws them in the same HWND.
    const bounds = regions ? [50008, 50009, 50023, 50028, 50036] : [];
    const pressed = [...PRESSED, DOCUMENT, ...bounds, ...(rows ? [ROW] : []), ...(words ? [WORDS] : [])].map(isType);
    const loose = both(either(LOOSE.map(isType)), where(INVOKES, truth(true)));
    const titled = words ? null : not(where(HEADING, number(80050))); // without this, all text would come along
    const secret = where(PASSWORD, truth(true)); // custom password boxes can contain ordinary text children
    return both(either([...pressed, loose, titled && both(isType(WORDS), titled), secret, isDialog()]), inView());
  });
}

/** Runs `fn` on everything below `root` that meets the condition, first to last. */
function each(root, condition, wanted, most, fn) {
  using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, condition, wanted), (found) => {
    for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), most); i < n; i++) using(get(found, ARRAY.GetElement, GetElement, i), fn);
  });
}

// A short list cannot prove a field unique or tell us where to mask every
// password. Keep the exact live objects through the comparison and action.
function complete(root, condition, wanted, most, use) {
  if (!condition || !wanted) return null;
  return using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, condition, wanted), (found) => {
    if (!read(found, ARRAY.Length)) return null;
    const n = answer.readInt32LE(0);
    if (n < 0 || n > most) return null;
    const all = [];
    try {
      for (let i = 0; i < n; i++) {
        const el = get(found, ARRAY.GetElement, GetElement, i);
        if (!el) return null;
        all.push(el);
      }
      return use(all);
    } finally {
      all.forEach(release);
    }
  });
}

const window = (hwnd) => get(uia, AUTOMATION.ElementFromHandle, FromHandle, hwnd);
const basic = (el) => ({ name: readString(el, CACHED.Name), type: readInt(el, CACHED.ControlType), ...readRect(el, CACHED.BoundingRectangle) });
/** Whether an element is the one that an outline or a search told of. There, names are tidied and places may be cut off at the window's edge. */
const isIt = (r, wanted, slack = 4) => r.type === wanted.type && tidyName(r.name) === tidyName(wanted.name) && holds(r, wanted, slack);

const TOGGLES = new Set([50000, 50002, 50011, 50031]), OPENS = new Set([50000, 50003, 50011, 50024, 50031]), CHOSEN = new Set([50007, 50013, 50019, 50024, ROW]), VALUED = new Set([50003, EDIT, 50016]);

/** Everything about one found element that an outline can use. It has to come with `details`. */
function detail(el, urls = true, labelsOnly = false) {
  const r = basic(el), { type } = r;
  if (r.w < 1 || r.h < 1) return null;
  if (readInt(el, CACHED.HasFocus)) r.focused = true;
  if (readInt(el, CACHED.IsPassword)) {
    r.password = true;
    if (!VALUED.has(type)) r.name = '';
  } else if (!labelsOnly && (VALUED.has(type) || type === DOCUMENT) && protectedField(el)) {
    r.password = true;
    r.name = '';
  }
  if (!readInt(el, CACHED.IsEnabled)) r.off = true;
  if (!labelsOnly && (VALUED.has(type) || type === DOCUMENT) && !r.password) {
    const value = String(property(el, VALUE) ?? '');
    r.value = value.slice(0, 300);
    if (value.length > 300) r.more = true; // what the box holds goes on, which is not the same as a box that has cut it short
  }
  const id = !r.password && property(el, OWN_ID);
  if (id) r.automationId = String(id).slice(0, 160);
  if (urls && type === LINK && !r.password) r.url = String(property(el, VALUE) ?? '').slice(0, 600);
  if (!labelsOnly && type === 50015 && !r.password) r.value = String(Math.round((property(el, RANGE) ?? 0) * 100) / 100);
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

/** A recycled rectangle with the same text must not inherit a click or approval. */
function verified(el, target) {
  if (!readInt(el, CACHED.IsEnabled)) return false;
  if (target.type === 50011 && (readInt(el, CACHED.IsPassword) || (legacyState(el) & (PROTECTED | UNAVAILABLE)))) return false;
  if (target.key && String(property(el, ACCESS) || '').slice(0, 30) !== target.key) return false;
  if (target.keys && String(property(el, ACCELERATOR) || '').slice(0, 30) !== target.keys) return false;
  if (target.automationId && String(property(el, OWN_ID) || '').slice(0, 160) !== target.automationId) return false;
  if (target.help && String(property(el, HELP) || '').slice(0, 120) !== target.help) return false;
  if (target.url && (readInt(el, CACHED.IsPassword) || String(property(el, VALUE) || '').slice(0, 600) !== target.url)) return false;
  if (target.check) {
    const r = detail(el, false, true), legacy = legacyState(el);
    if (!r || (legacy & (PROTECTED | HIDDEN | UNAVAILABLE))) return false;
    reconcileToggle(r, legacy);
    const [key, value] = target.check;
    const state = key === 'focused' ? r.focused : key === 'open' && [0, 1, 2].includes(r.open) ? r.open > 0 : stateOf(r)[key];
    if (state !== value) return false;
  }
  return true;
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
  const wanted = request('level', [...DETAILS, ACCELERATOR, ACCESS, HELP, HAS_STATE, STATE], false), kinds = () => either([...PRESSED, ROW].map(isType));
  const drawn = () => either([kinds(), both(either(LOOSE.map(isType)), where(INVOKES, truth(true)))]); // a menu may be made of anything that can be pressed
  const gather = (h, condition, front) => {
    const out = [];
    using(window(h), (root) => each(root, condition, wanted, most, (el) => {
      const state = legacyState(el);
      if (state & PROTECTED) return;
      const r = detail(el);
      if (!r || r.password) return;
      if (state & UNAVAILABLE) r.off = true;
      if (readInt(el, CACHED.IsOffscreen)) r.away = true;
      if (!r.name.trim() && ICONS.includes(r.type)) {
        const help = String(property(el, HELP) || '').slice(0, 120);
        if (help) r.help = help;
      }
      // The menus of Windows have their ticks only here. Read as "not on", a setting would be turned round.
      if (r.type === 50011) reconcileToggle(r, state);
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

const TOLD = { class: 30012, id: OWN_ID, key: ACCESS, keys: ACCELERATOR, framework: FRAMEWORK, role: 30095, state: STATE, does: 30100, toggle: TOGGLE, open: OPEN, selected: SELECTED, window: NATIVE };
const CAN = { invoke: INVOKES, expand: 30028, toggle: 30041, select: 30036, scroll: 30035, legacy: HAS_STATE };
/** Everything there is in these windows just as Windows tells it, for finding out why something was not understood. Used by the tests on real Windows. */
function raw(hwnds, most = 160, self = false) {
  if (self && !hwnds.every((hwnd) => workerData?.fixture?.includes(hwnd))) return null;
  const wanted = request('raw', [...new Set([...BASICS, ...Object.values(TOLD), ...Object.values(CAN)])], false);
  return hwnds.map((hwnd) => {
    const all = [];
    const readOne = (el) => {
      const r = basic(el), more = Object.fromEntries(Object.entries(TOLD).map(([k, id]) => [k, property(el, id)]).filter(([, v]) => v !== null && v !== ''));
      all.push({ ...r, off: !readInt(el, CACHED.IsEnabled), away: !!readInt(el, CACHED.IsOffscreen), ...more, can: Object.keys(CAN).filter((k) => property(el, CAN[k])).join() });
    };
    // A hidden native control is intentionally absent from the parent's
    // descendants. Diagnostics may read its own HWND, never through point
    // or foreground queries. This does not make it an actionable target.
    using(window(hwnd), (root) => {
      if (!self) return each(root, once('any of it', () => not(where(TYPE, number(0)))), wanted, most, readOne);
      using(get(root, ELEMENT.BuildUpdatedCache, FromOne, wanted), (el) => {
        readOne(el);
        all[0].runtime = runtimeOf(root);
        if (all[0].window === Number(hwnd)) all[0].nativeHidden = hiddenNative(el);
      });
    });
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

/** Large windows usually omit plain text. Capture row labels at numbering time, before rows can move. */
function rowLabels(root, list) {
  const seen = new Map(), repeated = new Set();
  for (const r of list) {
    if (r.off || !r.name || ![50000, 50002, 50003, EDIT, LINK, 50013, 50031].includes(r.type)) continue;
    const key = `${r.type} ${r.name}`;
    if (seen.has(key)) repeated.add(seen.get(key)).add(r);
    else seen.set(key, r);
  }
  if (!repeated.size) return;
  const rows = [...repeated], known = new Set(list.map(place));
  each(root, once('row labels', () => both(isType(WORDS), inView())), request('labels', BASICS, false), 1200, (el) => {
    if (readInt(el, CACHED.IsPassword)) return;
    const r = basic(el);
    if (!r.name || r.name.length > 100 || r.w < 1 || r.h < 1 || known.has(place(r))) return;
    if (rows.some((it) => Math.abs(it.y - r.y) <= Math.max(5, Math.min(it.h, r.h) / 2))) list.push(r);
  });
}

// Some providers expose the full width of a text child even when clipped
// by its field. An overlapping caption may be an echo of the input.
const overlapsText = (box, r) => r.type === WORDS && Math.abs(box.x - r.x) * 2 < box.w + r.w && Math.abs(box.y - r.y) * 2 < box.h + r.h;
const masked = (box, r) => overlapsText(box, r) || (box.password && holds(box, r));

// Keep the mask itself, never a child which may have its password flag unset.
function withoutProtectedChildren(list) {
  const boxes = list.filter((r) => r.password);
  return boxes.length ? list.filter((r) => r.password || !boxes.some((f) => f.layer === r.layer && masked(f, r))) : list;
}

// Translation needs the rectangles even of unnamed or custom password boxes.
// Keep values and URLs out of the cache request itself. Don't guess a mask
// when the provider cannot supply a password flag or its position.
function privacyOutline(hwnd, popups, most, pageOnly, subjects) {
  // Here needs even non-clickable pictures. Keep the same password checks
  // and omit field values, including when a picture has no accessible name.
  const out = [], condition = once(subjects ? 'visible subjects' : 'privacy outline', () => {
    const hidden = where(PASSWORD, truth(true));
    return hidden && either([hidden, both(either([...PRESSED, DOCUMENT, ROW, WORDS, ...(subjects ? [50006] : [])].map(isType)), inView())]);
  });
  const wanted = subjects ? request('subject labels', [...BASICS, ...GUARDS, OWN_ID]) : guarded();
  const gather = (root) => complete(root, condition, wanted, most - out.length, (all) => all.every((el) => {
    const secret = property(el, PASSWORD), type = property(el, TYPE), box = readRect(el, CACHED.BoundingRectangle);
    if (secret === null || !type) return false;
    const password = secret || (legacyState(el) & PROTECTED);
    if (box.w < 1 || box.h < 1) return !password && type !== EDIT;
    const item = { ...box, type, name: password ? '' : readString(el, CACHED.Name) };
    if (subjects && !password) item.automationId = String(property(el, OWN_ID) || '').slice(0, 160);
    if (subjects && !password && type === 50006) item.runtime = runtimeOf(el);
    if (password) item.password = true;
    if (property(el, FOCUS)) item.focused = true;
    if (property(el, ENABLED) !== 1) item.off = true;
    out.push(item);
    return true;
  }));
  if (pageOnly) {
    // The largest visible document also contains its child frames.
    const size = (el) => { const r = readRect(el, CACHED.BoundingRectangle); return r.w * r.h; };
    const ok = using(window(hwnd), (root) => complete(root, visiblePages(), guarded(), 60, (all) => {
      const page = all.sort((a, b) => size(b) - size(a))[0];
      return page && size(page) > 0 && !protectedField(page) && gather(page);
    }));
    if (!ok) return null;
    // Some providers repeat a typed answer as a text child of an edit.
    // Do not mistake those words for the page's request.
    const edits = out.filter((r) => r.type === EDIT || r.password);
    return out.filter((r) => r.password || !edits.some((box) => box !== r && masked(box, r)));
  }
  for (const h of [...popups, hwnd]) if (!using(window(h), gather)) return null;
  return withoutProtectedChildren(out);
}

/** Where the password boxes stand that can be seen in these windows, for a picture that is to be covered there. Null when nobody can say. */
function passwords(hwnds) {
  const out = [], secret = once('passwords', () => { const yes = where(PASSWORD, truth(true)); return yes && both(yes, inView()); });
  for (const h of hwnds) if (!using(window(h), (root) => complete(root, secret, basics(), 60, (all) => (out.push(...all.map((el) => readRect(el, CACHED.BoundingRectangle))), true)))) return null;
  return out.filter((r) => r.w > 0 && r.h > 0);
}

// Direct local commands require a complete list from the *top* surface. A
// short list, a menu with no names or a dialog we cannot read must never
// redirect a press to a similarly named button behind it.
function controls({ hwnd, popups, rows, most, box, browser, ask }) {
  const layer = popups[0], visible = () => IsWindowVisible(hwnd) && (!layer || IsWindowVisible(layer));
  if (!visible()) return null;
  const wanted = request('control labels', LABELS);
  const gather = (root, dialog = false) => complete(root, outlined({ words: true, rows, regions: true }), wanted, most, (all) => {
    const out = [];
    let modal;
    for (const el of all) {
      const type = property(el, TYPE), state = legacyState(el), secret = property(el, PASSWORD);
      if (secret === null || !type) return null;
      const password = secret || (state & PROTECTED);
      if (!password && ((state & HIDDEN) || hiddenNative(el))) continue;
      if (type === 50009 || property(el, DIALOG) === 1 || property(el, MODAL) === 1) {
        if (modal || dialog) return null;
        modal = el;
        continue;
      }
      const r = detail(el, false, true);
      if (!r) {
        if (password || type === EDIT) return null;
        continue;
      }
      if (password) r.name = '', r.password = true;
      if (!password && !r.name.trim() && ICONS.includes(r.type)) r.help = String(property(el, HELP) || '').slice(0, 120);
      if (state & UNAVAILABLE) r.off = true;
      reconcileToggle(r, state);
      if (layer) r.layer = Number(layer);
      if (layer || dialog) r.front = true;
      out.push({ ...r, el });
    }
    if (modal) return gather(modal, true);
    // Some applications echo the contents as a text child of the edit.
    const fields = out.filter((r) => r.password || VALUED.has(r.type));
    const items = out.filter((r) => !r.password && !fields.some((f) => f !== r && masked(f, r)));
    // Resolve here while live IDs are available. Only the chosen controls
    // cross the worker boundary, never all the surrounding page text.
    return require('./easier/control-scope').lookup({ items, box, browser }, ask, (r) => runtimeOf(r.el));
  });
  const result = using(window(layer || hwnd), (root) => gather(root));
  return visible() ? result : null;
}

/** Everything in view that can be pressed or typed in. What is in a dialog or menu on top is marked as in front. */
function outline(hwnd, popups, { words, rows, most = 700, urls = true, privacy = false, pageOnly = false, subjects = false }) {
  if (privacy) return privacyOutline(hwnd, popups, most, pageOnly, subjects);
  const gather = (root, options, front, layer) => {
    const out = [];
    each(root, outlined(options), details(), most, (el) => {
      const r = detail(el, urls);
      if (r) out.push(front ? { ...r, front, ...(layer ? { layer: Number(layer) } : {}) } : r);
    });
    if (out.some(isIcon)) signs(root, out);
    return out;
  };
  const above = popups.flatMap((h) => using(window(h), (root) => gather(root, { words: true, rows: true }, true, h), []));
  return using(window(hwnd), (root) => {
    const rest = gather(root, { words, rows });
    if (!words) rowLabels(root, rest);
    let inside = [];
    if (rest.some((r) => r.dialog)) {
      using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, once('dialogs', () => both(isDialog(), inView())), basics()), (found) => {
        // Later ones lie on top of earlier ones.
        for (let i = readInt(found, ARRAY.Length) - 1; i >= 0 && !inside.length; i--) using(get(found, ARRAY.GetElement, GetElement, i), (el) => (inside = gather(el, { words: true, rows: true }, true)));
      });
    }
    const front = new Set([...above, ...inside].map(place));
    return withoutProtectedChildren([...above, ...inside, ...rest.filter((r) => !front.has(place(r)))]);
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
          if (hwnd !== hwnds.at(-1)) Object.assign(r, { front: true, layer: Number(hwnd) });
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

const PATTERNS = { invoke: 10000, value: 10002, expand: 10005, select: 10010, text: 10014, toggle: 10015, range: 10003, scrolls: 10004, scroll: 10017, legacy: 10018, holds: 10019, virtual: 10020 };
const pattern = (el, id) => get(el, ELEMENT.CurrentPattern, GetPattern, id);

/** Runs `use` on this element or the one around it that `target` tells of. @returns { value }, or null when it is none of them */
function upTo(el, target, use, level) {
  const r = basic(el);
  if (isIt(r, target, 12)) return verified(el, target) ? { value: use(el) } : null;
  if (level >= LEVELS || r.type === DOCUMENT || r.type === WINDOW) return null;
  const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  return using(get(walker, WALKER.ParentBuildCache, Related, el, checking(target)), (up) => upTo(up, target, use, level + 1));
}

/** Runs `use` on the element in these windows that `target` tells of, or returns null. */
function seek(hwnds, target, use) {
  const scope = target.tree || target.layer || target.origin;
  if (scope) hwnds = hwnds.filter((h) => Number(h) === scope);
  if (!hwnds.length) return null;
  // It is where it was, more often than not. Then nobody has to go through a page with thousands of things.
  const top = GetAncestor(WindowFromPoint({ x: target.x, y: target.y }), 2);
  if (hwnds.some((h) => Number(h) === Number(top))) {
    const there = using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x: target.x, y: target.y }, checking(target)), (el) => upTo(el, target, use, 0));
    if (there) return there.value;
  }
  const same = isType(target.type);
  let best = null;
  try {
    for (const hwnd of hwnds) {
      using(window(hwnd), (root) =>
        using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, same, checking(target)), (found) => {
          for (let i = 0, n = readInt(found, ARRAY.Length); i < n; i++) {
            const el = get(found, ARRAY.GetElement, GetElement, i);
            if (!el) continue;
            const r = basic(el);
            // Further off than a few dots it has moved, so it may be another one by now.
            const far = isIt(r, target, 12) && verified(el, target) ? Math.hypot(r.x - target.x, r.y - target.y) : Infinity;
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
  const now = id ? currently(el, id) : null;
  return typeof now === 'number' ? now : null;
}
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * Presses something without mouse or focus and looks whether it took.
 * @returns { way, took }: `took` is null when it does not show, as with a plain button. A miss is distinct from a timeout.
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
  }) || { moved: true };
}

/** Puts a text into a box without the keyboard. @returns { was, value, took }, or { password } or { readonly } */
function put(hwnds, target, words, add) {
  return seek(hwnds, target, (el) => {
    if (protectedField(el)) return { password: true };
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
/**
 * Moves a slider (IUIAutomationRangeValuePattern). Without `to` it only tells where it stands.
 * @returns { was, value, min, max, step, fixed }, or null when it does not tell
 */
function slide(hwnds, target, to) {
  return seek(hwnds, target, (el) => using(pattern(el, PATTERNS.range), (p) => {
    const read = () => readDouble(p, 4), was = read(), it = { was, value: was, fixed: !!readInt(p, 5), max: readDouble(p, 6), min: readDouble(p, 7), step: readDouble(p, 9) };
    if (to === undefined || it.fixed || !(it.max > it.min)) return it;
    const goal = Math.max(it.min, Math.min(it.max, to));
    if (method(p, 3, Amount)(p, goal) !== 0) return it;
    const near = Math.max(it.step, (it.max - it.min) / 200) / 2;
    for (let i = 0; i < 8 && Math.abs(it.value - goal) > near; i++) pause(25), (it.value = read());
    return it;
  }));
}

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

const arrays = () => once('arrays', () => ({
  lower: oleaut32.func('int32 __stdcall SafeArrayGetLBound(void *a, uint32 dim, int32 *value)'),
  upper: oleaut32.func('int32 __stdcall SafeArrayGetUBound(void *a, uint32 dim, int32 *value)'),
  read: oleaut32.func('int32 __stdcall SafeArrayGetElement(void *a, int32 *index, void *value)'),
  dimensions: oleaut32.func('uint32 __stdcall SafeArrayGetDim(void *a)'),
  size: oleaut32.func('uint32 __stdcall SafeArrayGetElemsize(void *a)'),
  free: oleaut32.func('int32 __stdcall SafeArrayDestroy(void *a)'),
}));

// IUIAutomationElement::GetRuntimeId (slot 4) hands back a SAFEARRAY of signed
// integers. It lives only as long as the element does. Never keep IDs on disk.
function runtimeOf(el) {
  const array = arrays();
  const a = get(el, 4, GetObject);
  if (!a) return '';
  try {
    const at = new Int32Array(1), end = new Int32Array(1), value = new Int32Array(1), ids = [];
    if (array.lower(a, 1, at) || array.upper(a, 1, end) || end[0] - at[0] > 64) return '';
    for (let i = at[0]; i <= end[0]; i++) {
      at[0] = i;
      if (array.read(a, at, value)) return '';
      ids.push(value[0]);
    }
    return ids.join('.');
  } finally {
    array.free(a);
  }
}

// What browsers call the button that closes a tab.
const CLOSES_TAB = /^(?:close(?: tab)?|(?:tab |registerkarte )?schließen|fermer(?: l.onglet)?|cerrar(?: pestaña)?|chiudi(?: scheda)?|(?:tabblad )?sluiten|fechar(?: guia| separador)?|zamknij(?: kartę)?)$/i;

/** Tabs in the strip at the top of a window: [{ name, x, y }] at their centres. */
function tabs(hwnd, bottom, identity = false, close = null) {
  const out = [], beside = [];
  let action = null, matches = 0;
  /** @param el the tab  @param r its name and place */
  const add = (el, r, list) => {
    const tab = { name: r.name, x: r.x, y: r.y };
    if (identity) Object.assign(tab, { runtime: runtimeOf(el), selected: property(el, SELECTED) === 1, w: r.w });
    list.push(tab);
    if (!close || !(tab.selected || close.background) || !tab.runtime || tab.runtime !== close.runtime || tab.name !== close.name) return;
    if (!readInt(el, CACHED.IsEnabled) || readInt(el, CACHED.IsOffscreen)) return;
    each(el, once('tab buttons', () => isType(50000)), basics(), 12, (button) => {
      const b = basic(button);
      if (!CLOSES_TAB.test(b.name) || !holds(r, b) || !readInt(button, CACHED.IsEnabled) || readInt(button, CACHED.IsOffscreen)) return;
      if (++matches === 1) action = pattern(button, PATTERNS.invoke);
    });
  };
  try {
    const scan = (list, fits) => using(window(hwnd), (root) =>
      each(root, once('tabs', () => isType(50019)), identity ? request('tab ids', [...BASICS, SELECTED]) : basics(), 200, (el) => {
        const r = basic(el);
        if (r.w > 12 && fits(r, el)) add(el, r, list);
      }),
    );
    // Web pages have "tabs" too; only the strip above the page counts.
    scan(out, (r) => r.y + r.h / 2 <= bottom);
    // Edge can have its strip at the side, from top to bottom. Its tabs are in no page, which those of a site are.
    if (!out.length) scan(beside, (r, el) => r.name && r.h > 8 && inPage(el, 50019) === false);
    const all = out.length ? out : beside;
    if (!close) return all;
    // Wait for the entire strip. An ambiguous selection or reused ID might
    // only come to light after the apparent match, and a press can cancel it.
    if (!action || matches !== 1 || all.filter((t) => t.selected).length !== 1) return false;
    if (all.some((t) => !t.runtime) || new Set(all.map((t) => t.runtime)).size !== all.length) return false;
    return !Atomics.load(close.stop, 0) && method(action, 3, Do)(action) === 0;
  } finally {
    if (action) release(action);
  }
}

// Windows can look for a few words by itself, but not for those of forty languages: each more costs a look at everything on
// a page. The sign of a private window is a button in all but Firefox, so the names of the buttons in view are fetched and
// compared here. Firefox says it in its title as well.
const privateSigns = () => either([containing(['incognito', 'inprivate', 'private brows', 'private window', 'private tab', 'guest mode']), both(isType(50000), inView()), containing(['private-browsing-indicator'], OWN_ID)]);
const signed = () => request('private signs', [...BASICS, OWN_ID, CLASS]);
const signSays = (el, r, above) => saysPrivate({ type: r.type, name: r.name, id: property(el, OWN_ID) || '', cls: property(el, CLASS) || '', w: r.w, above });

/**
 * What a browser's window says about itself above its page: { address, hidden }. `address` is what its bar
 * shows, and `hidden` whether it says that it is a private window, which its title does not.
 */
function address(hwnd, bottom) {
  const ITSELF = 1;
  return using(window(hwnd), (root) => {
    let hidden = ownMark(readString(root, ELEMENT.CurrentName, 2000)), best = null;
    if (!hidden) using(get(root, ELEMENT.FindAllBuildCache, FindCached, ITSELF | DESCENDANTS, once('private', privateSigns), signed()), (found) => {
      for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), 1500); i < n && !hidden; i++) {
        using(get(found, ARRAY.GetElement, GetElement, i), (el) => {
          const r = basic(el);
          hidden = signSays(el, r, r.y + r.h / 2 <= bottom); // a page may speak of it as well, and so may the name of a tab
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

// --- Paperwork -------------------------------------------------------------------------
// Never use outline(), address() or seek() here. Their broader searches can
// fetch editable values or relocate a control by name and position.
const corner = ({ x, y, w, h }) => ({ x: x - Math.ceil(w / 2), y: y - Math.ceil(h / 2), w, h });
const available = (el) => property(el, ENABLED) === 1 && property(el, PASSWORD) === 0 && property(el, OFFSCREEN) === 0;

// A web page can draw a tab or a fake address bar. Both must be in the
// browser's own strip, outside any document, before the bar can be read.
function chromePart(el, depth = 0) {
  if (depth > 20) return false;
  const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  return walker && using(get(walker, WALKER.ParentBuildCache, Related, el, basics()), (up) => {
    const t = property(up, TYPE);
    return t === WINDOW || (t && t !== DOCUMENT && chromePart(up, depth + 1));
  }, false);
}

const BAR = /^(?:address(?: and search)? bar|search or enter (?:web )?address|search with .{1,40} or enter address|location bar)$/i;
function containing(names, id = NAME) {
  return either(names.map((name) => {
    const word = SysAllocString(name);
    try { return get(uia, AUTOMATION.CreatePropertyConditionEx, NameIs, id, variant(8, word), 3); }
    finally { SysFreeString(word); }
  }));
}

// Guard and Translation need only the address and private-window marker.
// Paperwork additionally pins the selected tab and the address control.
function browserBar(root, top, bottom, identity = false, dialog) {
  const hidden = { hidden: true, address: '' };
  if (ownMark(readString(root, ELEMENT.CurrentName, 2000))) return hidden;
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || bottom <= top) return null;
  const strip = once('form strip', () => {
    const address = either([containing(['address', 'location bar']), containing(['omnibox', 'urlbar-input', 'addressEditBox'], OWN_ID)]);
    return both(either([isType(50019), both(isType(EDIT), address), isDialog(), privateSigns()]), inView());
  });
  return complete(root, strip, request('form strip', [...BASICS, OWN_ID, CLASS, SELECTED, DIALOG, MODAL]), 900, (all) => {
    const ids = new Set();
    let bar, tab;
    for (const el of all) {
      if (property(el, DIALOG) || property(el, MODAL)) {
        if (!dialog?.(el)) return null;
        continue;
      }
      const r = corner(readRect(el, CACHED.BoundingRectangle));
      if (r.y >= bottom || r.y < top || r.w < 1 || r.h < 1) continue;
      const type = property(el, TYPE), name = property(el, NAME) || '';
      if (signSays(el, { ...r, type, name }, true)) return hidden;
      if (r.y + r.h > bottom) continue;
      if (identity && type === 50019) {
        const runtime = runtimeOf(el), selected = property(el, SELECTED);
        if (!runtime || ids.has(runtime) || selected === null) return null;
        ids.add(runtime);
        if (!selected) continue;
        if (tab || !name || !available(el) || !chromePart(el)) return null;
        tab = { runtime, name };
      } else if (type === EDIT && r.w >= 80 && (BAR.test(name) || /^(?:omnibox|urlbar-input|addressEditBox)$/i.test(property(el, OWN_ID)))) {
        if (bar || !available(el) || property(el, FOCUS) !== 0 || !chromePart(el)) return null;
        bar = el;
      }
    }
    if (!bar || (identity && !tab)) return null;
    const address = using(pattern(bar, PATTERNS.value), (p) => {
      const s = get(p, 4, GetObject);
      if (!s) return null;
      if (SysStringLen(s) <= 2000) return takeString(s);
      SysFreeString(s);
      return null;
    });
    return address ? { hidden: false, address, ...(identity && { addressId: runtimeOf(bar), tab }) } : null;
  });
}

const visiblePages = () => once('form pages', () => {
  const doc = isType(DOCUMENT);
  return doc && both(doc, inView()); // never broaden a document-only URL query
});
function privateAddress(hwnd, top) {
  return using(window(hwnd), (root) => complete(root, visiblePages(), basics(), 60, (pages) => {
    const bottom = Math.min(...pages.map((page) => corner(readRect(page, CACHED.BoundingRectangle)).y));
    return browserBar(root, top, bottom);
  }));
}

function browserFrame(root, box, use, dialog) {
  const checks = require('./paperwork/web-checks');
  // Only documents may have their URL cached. Ambiguous documents (including
  // embedded frames) cannot establish which site would receive the answers.
  return complete(root, visiblePages(), request('form page', [...BASICS, VALUE, FRAMEWORK]), 1, ([page]) => {
    if (!page) return 'loading';
    if (property(page, TYPE) !== DOCUMENT || !available(page) || !/^(?:Chrome|Gecko)$/.test(property(page, FRAMEWORK))) return null;
    const area = corner(readRect(page, CACHED.BoundingRectangle)), document = runtimeOf(page);
    if (!document || area.w < 80 || area.h < 24 || area.x < box.x - 1 || area.y < box.y + 30 * box.scale ||
        area.x + area.w > box.x + box.width + 1 || area.y + area.h > box.y + box.height + 1) return null;
    const bar = browserBar(root, box.y, area.y, true, dialog);
    if (!bar?.addressId || bar.hidden) return null;
    const url = property(page, VALUE), site = checks.website(url, bar.address);
    if (!site) return null;
    return use(page, { site, area, document, token: checks.stamp(document, bar.tab, bar.addressId, url, bar.address, area) });
  });
}

// ValuePattern provides no IsEmpty. Inspect only the native BSTR length,
// never convert an existing answer to JS text. A failed read is not empty.
function blank(p) {
  if (!read(p, 5) || answer.readInt32LE(0) !== 0) return false;
  const s = get(p, 4, GetObject);
  if (!s) return false;
  try { return SysStringLen(s) === 0; } finally { SysFreeString(s); }
}

// A group labelled "Signature" or an intervening document changes what a
// plain "Name" box means. Walk only the parents of the candidate, never focus it.
function inForm(el, document, depth = 0) {
  if (depth > 20) return false;
  const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  const wanted = request('form parents', [...BASICS, OWN_ID, HELP]);
  return walker && using(get(walker, WALKER.ParentBuildCache, Related, el, wanted), (up) => {
    const type = property(up, TYPE);
    if (!type || !available(up)) return false;
    if (type === DOCUMENT) return runtimeOf(up) === document;
    if (type === WINDOW || PRESSED.includes(type)) return false;
    const { blockedReason } = require('./paperwork/web-checks');
    if ([NAME, OWN_ID, HELP].some((id) => blockedReason(property(up, id) || ''))) return false;
    return inForm(up, document, depth + 1);
  }, false);
}

function formFields(page, { area, document }, discovery, stopped, use) {
  const checks = require('./paperwork/web-checks');
  const controls = once('form controls', () => both(either([isType(EDIT), isType(50002)]), inView()));
  const position = (el) => {
    const r = corner(readRect(el, CACHED.BoundingRectangle));
    return { ...r, x: r.x - area.x, y: r.y - area.y };
  };
  return complete(page, controls, request('form controls', [...BASICS, OWN_ID, HELP, INVOKES]), 200, (all) => {
    const fields = [];
    for (const el of all) {
      if (stopped()) return null;
      const r = position(el);
      if (r.w < 4 || r.h < 4 || r.x < 0 || r.y < 0 || r.x + r.w > area.w || r.y + r.h > area.h) continue;
      const type = property(el, TYPE), kind = type === 50002 ? 'checkbox' : 'text';
      const runtime = runtimeOf(el), password = property(el, PASSWORD) !== 0;
      const name = !password && property(el, NAME), own = !password && property(el, OWN_ID) || '', help = !password && property(el, HELP) || '';
      const field = { el, ...r, kind, runtime, ...checks.caption(name, own, help) };
      if (password) Object.assign(field, { label: 'Password', blocked: 'Enter passwords yourself.' });
      else if (kind === 'checkbox') field.blocked ||= 'Check this box yourself.';
      else if (type !== EDIT || !runtime || !available(el) || property(el, INVOKES) !== 0) field.blocked ||= 'Complete this box yourself.';
      if (!field.blocked) field.key = checks.stamp(runtime, type, name, own, help, r);
      fields.push(field);
    }
    checks.disambiguate(fields);
    // Only inspect the names of captions near controls. Never request values,
    // text ranges, or a hand-picked subset of the shared declaration rules.
    const captions = once('form captions', () => both(either([WORDS, 50025, 50026].map(isType)), inView()));
    const ok = complete(page, captions, request('form captions', [NAME, RECT, PASSWORD], false), 1200, (all) => {
      for (const el of all) {
        if (stopped()) return false;
        const r = position(el);
        if (r.w > 0 && r.h > 0 && property(el, PASSWORD) === 0) checks.notice(fields, r, () => property(el, NAME));
      }
      return true;
    });
    if (!ok) return null;
    if (discovery) for (const f of fields) {
      if (stopped()) return null;
      if (!f.blocked && !inForm(f.el, document)) f.blocked = 'Complete this box yourself.';
      if (!f.blocked && (!stillEditable(f) || !using(pattern(f.el, PATTERNS.value), blank))) f.blocked = 'Already filled or unavailable.';
    }
    return use(fields);
  });
}

// The cached element could have been disabled, hidden, or changed to a
// password after the search. Use fresh properties on the same live object.
function stillEditable({ el, label, runtime }) {
  const current = (id) => currently(el, id);
  if (current(TYPE) !== EDIT || current(ENABLED) !== 1 || current(OFFSCREEN) !== 0 ||
      current(INVOKES) !== 0 || current(PASSWORD) !== 0 || runtimeOf(el) !== runtime) return false;
  const name = readString(el, ELEMENT.CurrentName, 101);
  return name.length <= 100 && name.trim().replace(/ +/g, ' ') === label;
}

function fillBlank(field, text, { ready, confirm, samePage, stop }) {
  const { el } = field;
  if (!stillEditable(field) || !ready()) return null;
  // Compare BSTRs in Windows. Even if the page replaced our answer before
  // returning, the replacement must never be copied into JavaScript.
  const compare = once('form comparison', () => koffi.load('kernel32.dll').func(
    'int __stdcall CompareStringOrdinal(void *first, int firstLength, void *second, int secondLength, int ignoreCase)'));
  return using(pattern(el, PATTERNS.value), (p) => {
    const s = SysAllocString(text);
    if (!s) return null;
    try {
      if (!ready()) return null;
      if (!blank(p)) return 'skip';
      // Getting the pattern and asking it for emptiness both cross a process
      // boundary. The page may have changed the meaning of this very edit.
      if (!ready() || !confirm() || !stillEditable(field) || !ready()) return null;
      // The user could also have filled it while its surrounding labels were
      // being checked. The last address and live-state checks follow this read.
      if (!blank(p)) return 'skip';
      if (!ready() || samePage() !== true || !read(p, 5) || answer.readInt32LE(0) !== 0 || !stillEditable(field) || !ready()) return null;
      // Race Stop atomically. Once Windows has the call, a missing or
      // different answer means "check the page", never "nothing happened".
      if (Atomics.compareExchange(stop, 0, 0, 2) !== 0 || method(p, 3, Hand)(p, s) !== 0) return null;
      // Verify only this write, without returning either version of the text.
      const after = get(p, 4, GetObject);
      if (!after) return null;
      try {
        if (SysStringLen(after) !== text.length) return null;
        return compare(after, text.length, s, text.length, 0) === 2 ? 'filled' : null; // CSTR_EQUAL
      } finally { SysFreeString(after); }
    } finally { SysFreeString(s); }
  });
}

function webForm(m) {
  try {
    if (!noAutoFocus) return null;
    const win = require('./input/win32'), checks = require('./paperwork/web-checks');
    const stopped = () => !m.stop || Atomics.load(m.stop, 0) || (workerData?.stop && Atomics.load(workerData.stop, 0)) || !(Date.now() < m.until);
    const valid = () => !stopped() && checks.sameBrowser(m, checks.browser(win)) && !stopped();
    if (!valid()) return null;
    const box = win.windowInfo(m.hwnd), change = m.change;
    const ready = () => win.pidOf(m.hwnd) === m.pid && !stopped();
    return using(window(m.hwnd), (root) => browserFrame(root, box, (page, frame) => {
      const { token, site, area, document } = frame;
      if (stopped() || (change && change.token !== token)) return null;
      return formFields(page, frame, !change, stopped, (fields) => {
        if (stopped()) return null;
        if (!change) return browserFrame(root, box, (_, now) => now.token === token && valid() ? {
          token, site, width: area.w, height: area.h,
          fields: fields.map(({ el, runtime, key, ...f }) => f.blocked ? f : { ...f, key }),
        } : null);
        const approved = (list) => {
          const matches = list.filter((f) => f.key === change.key);
          if (matches.length !== 1 || matches[0].blocked || !checks.allowed(matches[0].label, change.text)) return null;
          return inForm(matches[0].el, document) ? matches[0] : null;
        };
        const field = approved(fields);
        if (!field) return null;
        const confirm = () => formFields(page, frame, false, stopped, (list) => !!approved(list));
        const samePage = () => browserFrame(root, box, (_, now) => now.token === token && valid());
        return samePage() === true ? fillBlank(field, change.text, { ready, confirm, samePage, stop: m.stop }) : null;
      });
    }));
  } catch {
    return null; // never forward exception text from a provider
  }
}

const BUTTONS = new Set([50000, 50011, 50031]), INSIDES = new Set([50006, WORDS, 50025, 50026]);
const BUTTON_LEVELS = 3, LEVELS = 14; // how far up the button around a text, and the thing asked about, are looked for
const DEEPEST = 60; // pages put their boxes into one another; a call costs little

/**
 * What is at a point. When that is the text or picture inside a button, `button` is the name of the button.
 * `guess` marks an answer from Chrome or a program made with it: those answer at once, from memory or by
 * places alone, and only then look at what really lies on top. Asked again a moment later they know.
 * @param target something expected there; `mine` then says whether what is there is that or a part of it
 */
function at(x, y, target) {
  const wanted = checking(target, true);
  return using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x, y }, wanted), (el) => {
    const flags = legacyState(el);
    const r = { ...basic(el), password: readInt(el, CACHED.IsPassword) !== 0 || !!(flags & PROTECTED) };
    if (!readInt(el, CACHED.IsEnabled) || (flags & UNAVAILABLE)) r.off = true;
    if ((flags & HIDDEN) || hiddenNative(el)) r.away = true;
    if (readInt(el, CACHED.HasFocus)) r.focused = true;
    if (property(el, FRAMEWORK) === 'Chrome') r.guess = true;
    const inside = INSIDES.has(r.type);
    if (inside) r.button = '';
    let blocked = false;
    const mine = (part, item) => {
      if (blocked) return false;
      if (target.direct && (property(part, PASSWORD) !== 0 || property(part, ENABLED) !== 1 ||
          property(part, OFFSCREEN) !== 0 || (part === el ? r.away : hiddenNative(part)) ||
          ((part === el ? flags : legacyState(part)) & (HIDDEN | UNAVAILABLE | PROTECTED)))) blocked = true;
      if (!blocked && isIt(item, target) && verified(part, target) && (!target.layer || Number(GetAncestor(WindowFromPoint({ x, y }), 2)) === target.layer)) {
        if (target.direct) {
          // Only the chosen item needs a live ID. A link's destination may
          // change even when its text, position and ID stay exactly the same.
          r.runtime = runtimeOf(part);
          if (item.type === LINK) {
            // The URL may contain a private query or a large data payload.
            // The click guard only needs to compare it across two reads.
            const destination = property(part, VALUE);
            if (typeof destination === 'string' && destination.trim()) r.destination = createHash('sha256').update(destination).digest('hex');
          }
        }
        return true;
      }
      // A caption or glyph can belong to the requested button. A second
      // actionable child (such as Delete in a list item) takes the click.
      if (target.direct && (PRESSED.includes(item.type) || property(part, INVOKES) === 1)) blocked = true;
      return false;
    };
    if (target) r.mine = mine(el, r);
    climb(el, 1, (up, level, part) => {
      if (inside && !r.button && level <= BUTTON_LEVELS) {
        const state = legacyState(part);
        if (readInt(part, CACHED.IsPassword) || (state & PROTECTED)) r.password = true;
        if ((state & HIDDEN) || hiddenNative(part)) r.away = true;
        if (BUTTONS.has(up.type)) {
          r.button = up.name;
          r.buttonType = up.type;
          if (!readInt(part, CACHED.IsEnabled) || (state & UNAVAILABLE)) r.off = true;
        }
      }
      if (target && !r.mine) r.mine = mine(part, up);
      return (inside && !r.button && level < BUTTON_LEVELS) || (target && !blocked && !r.mine && level < LEVELS && up.type !== DOCUMENT && up.type !== WINDOW);
    }, inside || (target && !blocked && !r.mine), wanted);
    if (r.password) {
      r.name = '';
      if (inside) r.button = '';
    }
    if (target?.direct && (r.password || r.away || r.off)) r.mine = false;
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
function climb(el, level, look, more, wanted) {
  const walker = more && once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  if (walker) using(get(walker, WALKER.ParentBuildCache, Related, el, wanted), (up) => climb(up, level + 1, look, look(basic(up), level, up), wanted));
}

/**
 * Whether the thing at a point is only what `target` is in, as older programs
 * don't look any closer. Browsers do, so there something else lies on top.
 */
function around(x, y, target) {
  if (target.layer && Number(GetAncestor(WindowFromPoint({ x, y }), 2)) !== target.layer) return false;
  return using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x, y }, framed()), (el) => {
    if (/^(?:Chrome|Gecko)$/.test(property(el, FRAMEWORK) || '')) return false;
    let found = false;
    using(isType(target.type), (same) => each(el, same, checking(target), 5000, (part) => (found ||= isIt(basic(part), target) && verified(part, target))));
    return found;
  }, false);
}

/**
 * What lies at a point, for the ring at the mouse: the thing with all that it is in, the line of text there and which letter of
 * it the point is at, and what is selected. Nothing of a field for passwords, whatever says that it is one.
 */
const beneath = () => request('beneath', [...BASICS, ...GUARDS, VALUE, CLASS]);
function under(x, y) {
  const seen = { chain: [], password: false }, corner = ({ x: a, y: b, w, h }) => ({ x: Math.round(a - w / 2), y: Math.round(b - h / 2), w, h });
  const about = (el) => {
    const r = basic(el), url = r.type === LINK ? property(el, VALUE) : null;
    return { type: r.type, name: r.name.slice(0, 2000), cls: String(property(el, CLASS) || '').slice(0, 80), ...corner(r), ...(typeof url === 'string' && url.trim() && { href: url.trim().slice(0, 2048) }) };
  };
  const words = (el) => using(pattern(el, PATTERNS.text), (p) => using(get(p, TEXT.FromPoint, RangeFromPoint, { x, y }), (at) => {
    const line = {};
    using(get(at, RANGE_OF.Clone, GetObject), (letter) => {
      if (method(letter, RANGE_OF.Expand, Give)(letter, ONE_LETTER)) return;
      const box = oneRect(letter);
      // The nearest letter is given for any point. Beside or below the text nothing is meant by it.
      line.off = !box || x < box[0] - box[3] || x > box[0] + box[2] + box[3] || y < box[1] - box[3] * 0.4 || y > box[1] + box[3] * 1.4;
    });
    if (line.off !== false) return void (seen.blank = true);
    for (const [name, unit, max] of [['line', LINE, 1000], ['para', PARAGRAPH, 6000]]) {
      using(get(at, RANGE_OF.Clone, GetObject), (part) => {
        if (method(part, RANGE_OF.Expand, Give)(part, unit)) return;
        const text = wordsOf(part, max);
        if (name === 'para') return void (seen.para = text);
        seen.line = { text };
        if (method(part, RANGE_OF.MatchEnd, MatchEnd)(part, END, at, START) === 0) seen.line.at = wordsOf(part, max).length;
      });
    }
    using(get(p, TEXT.Selection, GetObject), (list) => {
      if (!readInt(list, ARRAY.Length)) return;
      using(get(list, ARRAY.GetElement, GetElement, 0), (range) => {
        const text = wordsOf(range, 20000);
        if (!text.trim()) return;
        const from = compare(range, START, at, START), to = compare(range, END, at, START);
        Object.assign(seen, { selected: text, onSelection: from != null && to != null && from <= 0 && to >= 0 });
      });
    });
    return true;
  }));
  return using(get(uia, AUTOMATION.ElementFromPointBuildCache, FromPoint, { x, y }, beneath()), (el) => {
    const all = [];
    const climbing = (part, level, use) => {
      if (!use(part)) return;
      const walker = level < 8 && once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
      if (walker) using(get(walker, WALKER.ParentBuildCache, Related, part, beneath()), (up) => climbing(up, level + 1, use));
    };
    climbing(el, 0, (part) => {
      if (protectedField(part)) return !(seen.password = true);
      all.push(about(part));
      return all.at(-1).type !== WINDOW;
    });
    if (seen.password) return { password: true, chain: [] };
    // Only now that every field around it has been looked at is a word read.
    climbing(el, 0, (part) => !words(part) && !seen.blank && readInt(part, CACHED.ControlType) !== WINDOW);
    const [first, ...chain] = all;
    return { ...seen, el: first, chain };
  });
}

// A provider can focus the text *inside* a protected field. Check the
// enclosing controls before asking the focused child for even a selection.
function protectedText(el, type) {
  let secret = protectedField(el);
  if (!secret && INSIDES.has(type)) {
    climb(el, 1, (up, level, part) => {
      if (protectedField(part)) secret = true;
      return !secret && level < BUTTON_LEVELS && ![EDIT, DOCUMENT, WINDOW].includes(up.type);
    }, true, guarded());
  }
  return secret;
}
function keyboardTarget(el) {
  const r = basic(el);
  r.password = protectedText(el, r.type);
  if (r.password) r.name = '';
  return r;
}

/**
 * Whether an element belongs to a page and not to the program that shows it. A browser's own bar and a box
 * that a site has drawn can have the same name and look alike, but only one of them is inside a document.
 * @returns true, false, or null when it lies too deep to tell
 */
function inPage(el, type) {
  let found = type === DOCUMENT ? true : type === WINDOW ? false : null;
  climb(el, 1, (up, level) => {
    if (up.type === DOCUMENT) found = true;
    else if (up.type === WINDOW) found = false;
    return found === null && level < DEEPEST;
  }, found === null, basics());
  return found;
}

const LONG_FIELD = 20000;
/** What has the keyboard. @param value also what is written in it, unless it is a password  @param where also whether it is part of a page, and its author's id */
function focus(value, most, identity, where) {
  return using(get(uia, AUTOMATION.GetFocusedElementBuildCache, FromOne, request('focus', [...BASICS, ...GUARDS, HAS_TEXT, OWN_ID])), (el) => {
    const r = keyboardTarget(el);
    // The search box of many sites offers suggestions, so it counts as a drop-down. It is one to write in all the same, which a mere choice is not.
    if (r.type === 50003 && property(el, HAS_TEXT) === 1) Object.assign(r, { type: EDIT, combo: true });
    if (where) {
      r.inPage = inPage(el, r.type);
      if (!r.password) r.id = String(property(el, OWN_ID) || '').slice(0, 80);
    }
    if (identity) {
      if (!readInt(el, CACHED.IsEnabled) || readInt(el, CACHED.IsOffscreen) || hiddenNative(el) || (legacyState(el) & (HIDDEN | UNAVAILABLE))) return null;
      if (!r.password && (r.type === EDIT || r.type === DOCUMENT)) r.runtime = runtimeOf(el);
    }
    // A whole book is not fetched only to see that it is one.
    const text = value && most && r.type === EDIT && !r.password ? patternText(el, most + 1) : null;
    if (text?.length > most) r.long = true;
    else if (value && !r.password) {
      r.value = valueOf(el);
      // Some boxes share their text and have no value. Taken for empty, they would be written in a second time.
      if (!r.value?.trim() && r.type === EDIT && property(el, HAS_TEXT) === 1 && !using(pattern(el, PATTERNS.value), () => true, false)) {
        const own = text ?? patternText(el, LONG_FIELD + 1);
        if (own.length <= LONG_FIELD) r.value = own.replace(/\r?\n?$/, '');
      }
    }
    return r;
  });
}

/** All the text an element shares through its text pattern, or ''. @param max so many letters from its start, or below zero from its end */
function patternText(el, max) {
  return using(pattern(el, PATTERNS.text), (p) => using(get(p, TEXT.DocumentRange, GetObject), (range) => {
    // Windows has no way to ask for the end only. Going there letter by letter takes some programs seconds, so it hands over
    // the whole text, and of that only the end is copied.
    const s = get(range, RANGE_OF.GetText, GetText, max < 0 ? -1 : max);
    const text = s ? takeString(s, max < 0 ? -max : 0) : '';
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
    using(get(root, ELEMENT.FindAllBuildCache, FindCached, DESCENDANTS, condition, guarded()), (found) => {
      for (let i = 0, n = Math.min(readInt(found, ARRAY.Length), 60); i < n; i++) {
        const el = get(found, ARRAY.GetElement, GetElement, i);
        if (!el) continue;
        const r = readRect(el, CACHED.BoundingRectangle);
        all.push({ el, area: readInt(el, CACHED.IsOffscreen) ? 0 : r.w * r.h });
      }
    });
    all.sort((a, b) => b.area - a.area);
    for (const { el, area } of all) {
      const text = area > 0 && !protectedText(el, readInt(el, CACHED.ControlType)) && use(el);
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
  const says = answer.readUInt16LE(0) === 11, value = taken(); // "mixed" and "not supported" are objects
  return says ? value === 1 : null;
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
  const climbUp = (el, level, r) => {
    if (level && protectedField(el)) {
      r.password = true;
      r.name = '';
      return;
    }
    found = look(el);
    if (found || level > 10) return;
    const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
    if (walker && readInt(el, CACHED.ControlType) !== DOCUMENT) using(get(walker, WALKER.ParentBuildCache, Related, el, guarded()), (up) => climbUp(up, level + 1, r));
  };
  const at = using(get(uia, AUTOMATION.GetFocusedElementBuildCache, FromOne, guarded()), (el) => {
    const r = keyboardTarget(el);
    if (!r.password) climbUp(el, 0, r);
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

/** The next letters behind a range, or null when the program does not say. */
function following(range, letters) {
  return using(get(range, RANGE_OF.Clone, GetObject), (r) => {
    const has = wordsOf(r, 4000);
    return method(r, RANGE_OF.MoveEnd, Shift)(r, END, ONE_LETTER, letters, [0]) === 0 ? wordsOf(r, has.length + letters * 2 + 8).slice(has.length) : null;
  });
}

/**
 * Selects words that were selected before, wherever the cursor is by now: only when they stand in the text once.
 * @param after nothing is selected, and so many letters of what stands behind them are read
 * @returns true or those letters, false when they are not there or more than once, or null when the program does not say
 */
function again(text, letters, after) {
  const bare = (s) => s.replace(/[\s\u200b\ufeff\ufffc]+/g, ''), wanted = bare(text), START_OF = 0;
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
      const same = bare(wordsOf(r, letters * 2 + 400)) === wanted;
      if (after) return { done: same && following(r, after) };
      return { done: same && method(r, RANGE_OF.Select, Do)(r) === 0 };
    } finally {
      SysFreeString(words);
      for (const r of [one[0], two[0]]) if (r) release(r);
    }
  }));
  return at?.found ? at.found.done : null;
}

/**
 * { text, readonly, after }: the letters right before the cursor and whether it can be written there, or null when nobody can say or something is selected.
 * @param after so many of those behind the cursor as well, by which a place is known that looks the same up to there
 */
function behind(letters, after) {
  const at = chosen(([range]) => using(get(range, RANGE_OF.Clone, GetObject), (r) => {
    if (wordsOf(r, 2)) return null;
    const readonly = readOnly(r), next = after ? following(r, after) : null;
    return method(r, RANGE_OF.MoveEnd, Shift)(r, START, ONE_LETTER, -letters, [0]) === 0 ? { text: wordsOf(r, letters * 2 + 8) || '', readonly, after: next } : null;
  }));
  return at?.found || null;
}

// --- Writing ----------------------------------------------------------------------------
// Keep every range on the focused editor. A parent document may contain
// unrelated text, including the rest of a web page or a password field.
const END = 1, LINE = 3, PARAGRAPH = 4, LEGACY_READONLY = 0x40;
function compare(a, end, b, other) {
  const off = [0];
  return method(a, RANGE_OF.CompareEnds, Against)(a, end, b, other, off) === 0 ? off[0] : null;
}

// GetBoundingRectangles supplies physical left, top, width, height in a
// SAFEARRAY of doubles. Several rectangles cannot locate a single caret.
function oneRect(range) {
  const array = arrays(), a = get(range, RANGE_OF.Rectangles, GetObject);
  if (!a) return null;
  try {
    const at = new Int32Array(1), end = new Int32Array(1), value = new Float64Array(1), rect = [];
    if (array.dimensions(a) !== 1 || array.size(a) !== 8 || array.lower(a, 1, at) || array.upper(a, 1, end) ||
        end[0] - at[0] !== 3) return null;
    for (let i = 0; i < 4; i++, at[0]++) {
      if (array.read(a, at, value) || !Number.isFinite(value[0])) return null;
      rect.push(value[0]);
    }
    return rect;
  } finally {
    array.free(a);
  }
}

// The same for words that may run over the end of a line: one rectangle for each line they stand on.
function allRects(range) {
  const array = arrays(), a = get(range, RANGE_OF.Rectangles, GetObject), rects = [];
  if (!a) return rects;
  try {
    const at = new Int32Array(1), end = new Int32Array(1), value = new Float64Array(1);
    if (array.dimensions(a) !== 1 || array.size(a) !== 8 || array.lower(a, 1, at) || array.upper(a, 1, end) || (end[0] - at[0] + 1) % 4) return rects;
    for (let rect = []; at[0] <= end[0] && rects.length < 6; at[0]++) {
      if (array.read(a, at, value) || !Number.isFinite(value[0])) return [];
      rect.push(value[0]);
      if (rect.length === 4) { rects.push(rect); rect = []; }
    }
    return rects;
  } finally {
    array.free(a);
  }
}

function caretOf(range, box, text) {
  let rect = oneRect(range);
  // Some providers give an empty array for a collapsed selection. Take
  // the trailing edge of exactly one preceding, left-to-right character.
  if (!rect && text && !/[\u0590-\u08ff\u200e-\u200f\u202a-\u202e\u2066-\u2069\ufb1d-\ufeff]/u.test(text)) {
    rect = using(get(range, RANGE_OF.Clone, GetObject), (last) => {
      const moved = [0];
      if (method(last, RANGE_OF.MoveEnd, Shift)(last, START, ONE_LETTER, -1, moved) || moved[0] !== -1) return null;
      const r = oneRect(last);
      return r && r[2] > 0 ? [r[0] + r[2], r[1], 1, r[3]] : null;
    });
  }
  if (!rect) return null;
  const [x, y, w, h] = rect.map(Math.round);
  if (w < 0 || w > 8 || h < 1 || x < box.x - 1 || y < box.y - 1 ||
      x > box.x + box.w + 1 || y + h > box.y + box.h + 1) return null;
  return { x, y, w: Math.max(1, w), h };
}

// A broken provider may ignore maxLength or return only the first part of
// a range. Neither is a reliable suffix at the caret.
/**
 * The text that the cursor is in, up to `most`. With `text` it also selects these words, which `lead` stands before and `tail`
 * behind, when all of that together is there just once. @returns { text, readonly, done }, or null when it does not tell
 */
function reword({ most, text, lead = '', tail = '' }) {
  const at = chosen((_, p) => using(get(p, TEXT.DocumentRange, GetObject), (doc) => {
    const all = wordsOf(doc, most + 1);
    if (text === undefined || all.length > most) return { text: all, readonly: readOnly(doc), done: false };
    const words = SysAllocString(lead + text + tail), one = [null], two = [null], off = [1], moved = [0], size = (s) => [...new Intl.Segmenter().segment(s)].length;
    try {
      const seek = method(doc, RANGE_OF.FindText, Seek);
      const same = seek(doc, words, 0, 0, one) === 0 && one[0] && seek(doc, words, 1, 0, two) === 0 && two[0] && method(one[0], RANGE_OF.CompareEnds, Against)(one[0], START, two[0], START, off) === 0 && !off[0];
      if (!same) return { text: all, readonly: null, done: false };
      const r = one[0], move = method(r, RANGE_OF.MoveEnd, Shift);
      if (lead) move(r, START, ONE_LETTER, size(lead), moved);
      if (tail) move(r, END, ONE_LETTER, -size(tail), moved);
      const readonly = readOnly(r);
      return { text: all, readonly, done: readonly !== true && wordsOf(r, text.length + 40) === text && method(r, RANGE_OF.Select, Do)(r) === 0 };
    } finally {
      SysFreeString(words);
      for (const r of [one[0], two[0]]) if (r) release(r);
    }
  }));
  if (!at) return null;
  return at.password ? { password: true } : at.found && { ...at.found, type: at.type, name: at.name };
}

function limitedText(range, max) {
  const s = get(range, RANGE_OF.GetText, GetText, max + 1);
  if (!s) return null;
  if (SysStringLen(s) <= max) return takeString(s);
  SysFreeString(s);
  return null;
}

const paragraphBreak = /[\r\n\v\f\x85\u2028\u2029\ufffc]/;
function prefix(range, letters, evidence) {
  if (!letters) return '';
  return using(get(range, RANGE_OF.Clone, GetObject), (part) => using(get(range, RANGE_OF.Clone, GetObject), (line) => {
    // Clamp to both the requested suffix and the enclosing paragraph before
    // asking for text. Providers with coarser units also need the JS split.
    const moved = [0];
    if (method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, -letters, moved)) return null;
    if (!moved[0]) return compare(part, START, range, START) === 0 ? '' : null;
    if (method(line, RANGE_OF.Expand, Give)(line, PARAGRAPH)) return null;
    const offset = compare(part, START, line, START);
    if (offset == null || (offset < 0 && method(part, RANGE_OF.MatchEnd, MatchEnd)(part, START, line, START)) ||
        compare(part, END, range, START) !== 0) return null;
    const text = limitedText(part, letters * 2 + 8);
    if (evidence && text != null) evidence.coarse = paragraphBreak.test(text);
    return text == null ? null : require('./writing/context').paragraph(text, letters);
  }));
}

// Optional local edit evidence. CompareEndpoints promises an ordering, not
// a distance. Count actual character moves to the start of this editor, never
// requesting the text between there and this paragraph. Bound provider work.
function paragraphOffset(paragraph, pattern) {
  const limit = 65536, moved = [0];
  return using(get(pattern, TEXT.DocumentRange, GetObject), (doc) =>
    using(get(paragraph, RANGE_OF.Clone, GetObject), (part) => {
      if (method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, -limit, moved) ||
          moved[0] > 0 || moved[0] < -limit || compare(part, START, doc, START) !== 0) return null;
      const offset = Math.abs(moved[0]);
      if (offset && (method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, offset, moved) || moved[0] !== offset)) return null;
      return compare(part, START, paragraph, START) === 0 ? offset : null;
    }));
}
function positionOf(range, pattern, coarse, limit = 32) {
  return using(get(range, RANGE_OF.Clone, GetObject), (paragraph) => {
    if (method(paragraph, RANGE_OF.Expand, Give)(paragraph, PARAGRAPH)) return null;
    const start = compare(paragraph, START, range, START), end = compare(paragraph, END, range, START);
    if (start == null || start > 0 || end == null || end < 0) return null;
    const line = coarse ? null : paragraphOffset(paragraph, pattern);
    const after = !end ? '' : using(get(range, RANGE_OF.Clone, GetObject), (part) => {
      const moved = [0];
      if (method(part, RANGE_OF.MoveEnd, Shift)(part, END, ONE_LETTER, limit, moved) || moved[0] <= 0 || moved[0] > limit) return null;
      const beyond = compare(part, END, paragraph, END);
      if (beyond == null || (beyond > 0 && method(part, RANGE_OF.MatchEnd, MatchEnd)(part, END, paragraph, END)) ||
          compare(part, START, range, START) !== 0) return null;
      const s = get(part, RANGE_OF.GetText, GetText, limit);
      if (!s) return null;
      if (SysStringLen(s) > limit) { SysFreeString(s); return null; }
      return takeString(s).split(paragraphBreak, 1)[0].replace(/[\uD800-\uDBFF]$/, '');
    });
    return { line, after };
  });
}

// The paragraph at the cursor and a little of what stands before it: whoever writes without a pause has left the last one by
// the time somebody looks. A look at more than this would be a look at what they are not writing.
const BEFORE = 900;
function aroundOf(range) {
  const part = get(range, RANGE_OF.Clone, GetObject);
  if (!part) return null;
  const moved = [0];
  if (method(part, RANGE_OF.Expand, Give)(part, PARAGRAPH) || method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, -BEFORE, moved)) { release(part); return null; }
  return part;
}

// Puts the cursor back where it was before a word was corrected: over exactly the words that lie between, or not at all.
function walk(range, { text, back }) {
  const units = [...new Intl.Segmenter().segment(text)].length, end = back ? START : END;
  for (const count of new Set([text.length, units])) {
    const done = using(get(range, RANGE_OF.Clone, GetObject), (part) => {
      const moved = [0], by = back ? -count : count;
      return !method(part, RANGE_OF.MoveEnd, Shift)(part, end, ONE_LETTER, by, moved) && moved[0] === by && limitedText(part, text.length) === text &&
        !method(part, RANGE_OF.MatchEnd, MatchEnd)(part, back ? END : START, part, end) && !method(part, RANGE_OF.Select, Do)(part);
    });
    if (done) return true;
  }
  return false;
}

// Where some words of the text around the cursor stand on the screen, for the lines of the proofreader. The text has
// to be letter by letter the one that was looked at, and so has each of the words; else there is no place to draw at.
function spotsOf(range, box, { text, places, select }) {
  return using(aroundOf(range), (paragraph) => {
    if (limitedText(paragraph, text.length + 8) !== text) return null;
    const lengths = [...new Intl.Segmenter().segment(text)], units = (from, to) => lengths.filter((g) => g.index >= from && g.index < to).length;
    return places.map(([from, to]) => {
      const words = text.slice(from, to);
      for (const [skip, count] of [[from, to - from], [units(0, from), units(from, to)]]) {
        const rects = using(get(paragraph, RANGE_OF.Clone, GetObject), (part) => {
          const moved = [0];
          if (skip && (method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, skip, moved) || moved[0] !== skip)) return null;
          if (method(part, RANGE_OF.MatchEnd, MatchEnd)(part, END, part, START) ||
              method(part, RANGE_OF.MoveEnd, Shift)(part, END, ONE_LETTER, count, moved) || moved[0] !== count || (words && limitedText(part, words.length) !== words)) return null;
          if (select && !method(part, RANGE_OF.Select, Do)(part)) return true;
          if (select) return null;
          // What is scrolled out of the field has no place, or one outside of it.
          return allRects(part).map((r) => r.map(Math.round)).filter(([x, y, w, h]) => w > 0 && h > 0 && h < 400 && x >= box.x - 2 && y >= box.y - 2 && x + w <= box.x + box.w + 2 && y + h <= box.y + box.h + 2);
        });
        if (rects) return rects;
      }
      return null;
    });
  });
}

// The same words can occur twice in a field. Keep the previous end of the
// insertion pinned through selection when Windows supplies a rectangle.
function sameInsertion(match, range, box) {
  if (!match.caret) return true;
  return using(get(range, RANGE_OF.Clone, GetObject), (end) => {
    if (match.selected && method(end, RANGE_OF.MatchEnd, MatchEnd)(end, START, range, END)) return false;
    const now = caretOf(end, box, match.text);
    return now && ['x', 'y', 'w', 'h'].every((k) => now[k] === match.caret[k]);
  });
}

// Match every character including spaces. Character units vary for CRLF
// and emoji. A second length is useful only if it also passes exact equality.
function literal(range, match, confirm) {
  const { text, select, selected } = match;
  const equal = (r) => limitedText(r, text.length * 2)?.replace(/\r\n?/g, '\n') === text;
  if (selected) return !select && equal(range) && confirm();
  const units = [...new Intl.Segmenter().segment(text)].length;
  for (const count of new Set([units, text.length, text.length + (text.match(/\n/g) || []).length])) {
    const found = using(get(range, RANGE_OF.Clone, GetObject), (part) => {
      if (method(part, RANGE_OF.MoveEnd, Shift)(part, START, ONE_LETTER, -count, [0]) ||
          compare(part, END, range, START) !== 0 || !equal(part)) return null;
      if (readOnly(part) !== false || !equal(part) || !confirm()) return false;
      return !select || method(part, RANGE_OF.Select, Do)(part) === 0;
    });
    if (found !== null) return found;
  }
  return false;
}

const writingLabels = () => request('writing', [...BASICS, ...GUARDS, OWN_ID, HELP, DIALOG, MODAL]);
// Gmail uses an in-document dialog for a new draft. Its name alone never
// authorizes a read. The focused editor must be inside this exact dialog
// before the verified document is reached, with no other visible dialogs.
function composeDialog(el) {
  return [50025, 50026, 50033, WINDOW].includes(property(el, TYPE)) &&
    property(el, DIALOG) === 1 && property(el, MODAL) === 0 && available(el) &&
    /^(?:new (?:message|email)|compose(?: (?:new )?(?:message|email|mail))?|reply(?: (?:to )?all)?|forward)$/i.test(property(el, NAME)?.trim()) &&
    runtimeOf(el);
}
function writingOwner(el, hwnd, page, depth = 0, compose = page?.compose) {
  if (depth > 32) return null;
  const walker = once('walker', () => get(uia, AUTOMATION.ControlViewWalker, GetObject));
  return walker && using(get(walker, WALKER.ParentBuildCache, Related, el, writingLabels()), (up) => {
    const type = property(up, TYPE);
    if (!type || type === EDIT || !available(up) || protectedField(up) || hiddenNative(up) ||
        (legacyState(up) & (HIDDEN | UNAVAILABLE)) || [NAME, OWN_ID, HELP].some((id) => require('./writing/context').unsafe(property(up, id)))) return null;
    if (property(up, DIALOG) || property(up, MODAL)) {
      if (!page?.gmail || !compose || property(up, NATIVE) !== 0 || composeDialog(up) !== compose) return null;
      compose = null;
    }
    if (type === WINDOW && property(up, NATIVE) === hwnd) return page ? null : property(up, NAME);
    if (type === DOCUMENT && page) {
      if (compose || runtimeOf(up) !== page.document) return null;
      page = null;
    }
    return writingOwner(up, hwnd, page, depth + 1, compose);
  });
}

function writingField(m, page, use) {
  const checks = require('./writing/context');
  return using(get(uia, AUTOMATION.GetFocusedElementBuildCache, FromOne, writingLabels()), (el) => {
    const type = property(el, TYPE), box = corner(readRect(el, CACHED.BoundingRectangle)), state = legacyState(el);
    if (![EDIT, DOCUMENT].includes(type) || property(el, FOCUS) !== 1 || !available(el) || hiddenNative(el) ||
        (property(el, HAS_STATE) && state == null) || (state & (HIDDEN | PROTECTED | UNAVAILABLE | LEGACY_READONLY)) ||
        box.w < 1 || box.h < 1) return null;
    const id = runtimeOf(el), name = property(el, NAME), automationId = property(el, OWN_ID);
    if (!id || (m.match && id !== m.match.id) || property(el, DIALOG) || property(el, MODAL) ||
        checks.unsafe(property(el, HELP)) || checks.unsafe(automationId)) return null;
    const window = writingOwner(el, m.hwnd, page);
    const field = { id, name, automationId, type, window, ...(page && { gmail: page.gmail, place: page.place, hidden: false }) };
    if (!checks.accepts(m.exe, field, m.suggest || !!page?.compose) ||
        (m.match && (name !== m.match.name || type !== m.match.type || window !== m.match.window))) return null;
    // A ValuePattern can veto the read, but its Value is never requested.
    if (using(pattern(el, PATTERNS.value), (p) => !read(p, 5) || answer.readInt32LE(0) !== 0, false)) return null;
    return using(pattern(el, PATTERNS.text), (p) => using(get(p, TEXT.Selection, GetObject), (list) => {
      if (readInt(list, ARRAY.Length) !== 1) return null;
      return using(get(list, ARRAY.GetElement, GetElement, 0), (range) => {
        const span = compare(range, START, range, END);
        if (span == null || (m.match?.selected ? span >= 0 : span !== 0) || readOnly(range) !== false) return null;
        if (m.match && !sameInsertion(m.match, range, box)) return null;
        return use(field, range, box, p);
      });
    }));
  });
}

function writing(m) {
  const { hwnd, pid, letters, match } = m, checks = require('./writing/context');
  const web = require('./know/where').BROWSER.test(m.exe);
  const current = () => {
    const owner = [0];
    return IsWindowVisible(hwnd) && Number(desk.foreground()) === hwnd && ownerOf(hwnd, owner) && owner[0] === pid &&
      Date.now() < m.until && !(workerData?.stop && Atomics.load(workerData.stop, 0));
  };
  if (!Number.isSafeInteger(letters) || letters < 0 || letters > checks.MAX || !current()) return null;
  // Selected tab, real address bar, HTTPS document and field ancestry must
  // agree. Keep the address and tab identity entirely inside the worker.
  const inspect = () => {
    let compose = null;
    return using(window(hwnd), (root) => browserFrame(root, m.box, (page, frame) => {
      const place = require('./writing/places').placeOf(frame.site, new URL(property(page, VALUE)).pathname), gmail = place === 'gmail';
      // A page whose switch is off is left before any box in it is looked at.
      return (compose && !gmail) || (m.suggest && !(m.where || ['gmail']).includes(place)) ? null : { gmail, place, compose, token: frame.token, document: frame.document };
    }, (el) => !compose && (compose = composeDialog(el))));
  };
  const page = web ? inspect() : null;
  if (web && !page?.token) return null;
  return writingField(m, page, (field, range, box, pattern) => {
    const samePage = () => {
      const now = inspect();
      return now?.token === page.token && now.compose === page.compose;
    };
    const confirm = () => current() && (!web || samePage()) &&
      writingField(m, page, (now, live) => now.id === field.id && now.name === field.name && now.type === field.type && now.automationId === field.automationId &&
        now.window === field.window && compare(range, START, live, START) === 0 && compare(range, END, live, END) === 0) && current();
    if (!current()) return null;
    if (match) return literal(range, match, confirm);
    if (m.walk) return confirm() && walk(range, m.walk) ? { walked: true } : null;
    if (m.spots) {
      if (m.spots.select && !confirm()) return null;
      const rects = spotsOf(range, box, m.spots);
      return rects && (m.spots.select || confirm()) ? { spots: rects, box } : null;
    }
    const evidence = m.position === true ? {} : null, no = m.whole ? checks.secretive : checks.sensitive;
    const text = prefix(range, letters, evidence);
    if (text == null || (m.suggest && no(text))) return null;
    const caret = caretOf(range, box, text);
    let position;
    if (evidence) {
      if (!confirm()) return null;
      position = positionOf(range, pattern, evidence.coarse, m.whole ? checks.MAX : 32) || { line: null, after: null };
      if (no(text + (position.after || ''))) return null;
    }
    return confirm() ? { ...field, text, ...position, caret, ...(m.whole && { box, around: using(aroundOf(range), (r) => limitedText(r, checks.MAX * 2 + BEFORE)) }), readonly: false, password: false } : null;
  });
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
function picture(hwnds, area, width, single = false, expected) {
  const win = expected && require('./input/win32');
  // A requested game hint permits just one attempt, on the game still in front.
  const changed = () => (expected && (hwnds.length !== 1 || !hwnds[0] || !expected.pid || !expected.title ||
    win.pidOf(hwnds[0]) !== expected.pid || win.titleOf(hwnds[0]) !== expected.title)) ||
    (single && (hwnds.length !== 1 || !hwnds[0] || String(desk.foreground()) !== String(hwnds[0]) ||
      (workerData?.stop && Atomics.load(workerData.stop, 0))));
  if (changed()) return null;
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
        if (changed() || (!p.PrintWindow(hwnd, full, 2) && (single || changed() || !p.PrintWindow(hwnd, full, 0)))) continue;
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
    if (!any || changed()) return null;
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
  return Number(start(0, 'open', file, require('./command-line').commandLine(args) || null, null, 4)) > 32; // 4: as large as usual, without the keyboard
}

CoInitializeEx(null, 0);
const slot = [null];
// By itself it gives the keyboard to whatever is pressed or read, which brings that window to the front. The second
// version, which every Windows since 8 has, can be told not to: then the user stays in the window where they are.
let hr = CoCreateInstance(guid('e22ad333-b25f-460c-83d0-0581107395c9'), null, 1, guid('34723aff-0c9d-49d0-9896-7ab52df8cd8a'), slot);
let noAutoFocus = false;
if (hr === 0) noAutoFocus = method(slot[0], AUTOMATION.AutoSetFocus, Switch)(slot[0], 0) === 0;
else hr = CoCreateInstance(guid('ff48dba4-60ef-4201-aa87-54103eef594e'), null, 1, guid('30cbe57d-d9d0-452a-ab13-7ac5ac4825ee'), slot);
const uia = hr === 0 ? slot[0] : null;

// Dedicated, value-free discovery. Bind the allowable action to a unique,
// fresh, live UIA object in this foreground window. No fallback to a mouse,
// keyboard shortcut, invoke-on-failure or "best match" search.
function programMap(m) {
  const { programAction, programDialog } = require('./risk');
  const raw = require('./input/win32');
  const { hwnd, pid, parent, popups, step } = m;
  const current = () => !(workerData?.stop && Atomics.load(workerData.stop,0)) && Date.now() < m.until && Number(desk.foreground()) === hwnd &&
    raw.pidOf(hwnd) === pid && IsWindowVisible(hwnd) && !raw.ownWindow(hwnd) && !raw.outOfReach(hwnd) &&
    raw.popupsOver(hwnd).map(Number).join() === popups.join() &&
    (!step || (m.cancelled && !Atomics.load(m.cancelled,0) && step.stamp != null &&
      raw.inputStamp() === step.stamp && !raw.anyKeyDown() && raw.titleOf(hwnd) === step.title));
  if (!current() || popups.length > 1 || popups.some((h) => raw.pidOf(h) !== pid)) return null;
  const owner = once('program owner', () => user32.func('intptr __stdcall GetWindow(intptr h, uint32 command)'));
  if (parent) {
    if (step || popups.length || Number(owner(hwnd,4)) !== parent || raw.pidOf(parent) !== pid) return null;
  } else {
    const classOf = once('program class', () => user32.func('int __stdcall GetClassNameW(intptr h, _Out_ uint16 *s, int size)'));
    const buf = new Uint16Array(160), n = classOf(hwnd,buf,buf.length);
    if (!n || Number(owner(hwnd,4)) || /^#327(?:68|70)$/.test(String.fromCharCode(...buf.subarray(0,n)))) return null;
  }
  const types = [50000,50002,50003,EDIT,LINK,50009,50010,50011,50013,50015,50016,50019,50021,50031];
  const wanted = request('program controls',[...new Set([...LABELS,ACCELERATOR,ACCESS,CAN.toggle,CAN.expand,CAN.select,30002])]);
  const condition = once('program ' + !!parent, () => either([where(PASSWORD,truth(true)),
    both(inView(),either([...types,...(parent ? [WORDS] : [])].map(isType).concat([isDialog(),isType(WINDOW)])))]));
  const walker = once('walker', () => get(uia,AUTOMATION.ControlViewWalker,GetObject));
  const items = [], labels = [], live = [], layers = [hwnd,...popups];
  const result = () => {
    if (!current() || (parent && !programDialog(raw.titleOf(hwnd),labels))) return null;
    for (const r of items) if (items.some((q) => q !== r && q.type === r.type && q.name === r.name && r.parent === q.parent)) r.ambiguous = true;
    if (!step) {
      const menu = raw.menuOpen(hwnd) || items.some((r) => r.parent === 50010 && r.open === 1);
      if (m.manual && !menu && !parent && !popups.length) {
        const program = raw.programOf(hwnd);
        if (program.pid !== pid) return null;
        const keys = require('./programs/manual').reference(program.path,items);
        for (const binding of keys) {
          const hit = items.find((r) => r.name === binding.name);
          if (hit && !hit.keys) Object.assign(hit,{ keys:binding.keys,fromHelp:true });
        }
      }
      return current() ? { items,menu } : null;
    }
    const { target:t, surface, how } = step;
    if (surface === 'main' && (popups.length || raw.menuOpen(hwnd))) return null;
    if (surface === 'help' && !items.some((x) => x.type === 50011 && x.parent === 50010 && /^Help$/i.test(x.name) && !x.ambiguous && x.open === 1)) return null;
    const hits = items.filter((r) => r.type === t.type && r.name === t.name && r.parent === t.parent && r.layer === t.layer &&
      r.x === t.x && r.y === t.y && r.w === t.w && r.h === t.h && r.automationId === t.automationId);
    const item = hits[0];
    if (hits.length !== 1 || !how || !t.runtime || t.runtime !== item.runtime || t.group !== item.group ||
        programAction(item,surface) !== how) return null;
    const from = live[items.indexOf(item)];
    return using(pattern(from,PATTERNS[how === 'info' ? 'invoke' : how]), (p) => {
      if (how === 'expand' && (!read(p,5) || answer.readInt32LE() !== 0)) return null;
      if (!chromePart(from) || runtimeOf(from) !== item.runtime ||
          !current() || Number(desk.windowAt(item.x,item.y)) !== item.layer) return null;
      return method(p,3,Do)(p) === 0 ? { acted:how } : null;
    });
  };
  const gather = (index) => using(window(layers[index]), (root) => {
    const valid = using(get(root,ELEMENT.BuildUpdatedCache,FromOne,wanted), (top) =>
      !protectedField(top) && (index ? property(top,TYPE) === 50009 :
        (parent || (property(top,MODAL) !== 1 && property(top,DIALOG) !== 1))));
    if (!valid) return null;
    return complete(root,condition,wanted,480-items.length,(all) => {
      for (const el of all) {
        const type = property(el,TYPE);
        if (!type || type === WINDOW || protectedField(el) || property(el,MODAL) === 1 || property(el,DIALOG) === 1) return null;
        if (property(el,OFFSCREEN) !== 0 || hiddenNative(el) || legacyState(el) & HIDDEN) continue;
        const name = readString(el,CACHED.Name,200);
        if ([EDIT,50003].includes(type) && /\b(?:password|verification code|credit card|card number|billing|security code|cvv|passcode|bank account|sign[ -]?in|log[ -]?in)\b/i.test(name)) return null;
        if (parent) labels.push(name);
        if (type === WORDS) {
          // A help sheet sometimes exposes key bindings as individual lines.
          // No free text, document ranges or page content leaves the worker.
          const line = /^([a-z][a-z -]{1,38})\s*[:\t–-]\s*((?:(?:ctrl|shift|alt)\+){1,3}[a-z0-9]|F\d{1,2})$/i.exec(name);
          if (line) {
            items.push({ type:50000, name:line[1], keys:line[2], enabled:true, visible:true, password:false });
            live.push(null);
          }
          continue;
        }
        if (!name || property(el,30002) !== pid) continue;
        const box = readRect(el,CACHED.BoundingRectangle);
        if (box.w < 1 || box.h < 1) continue;
        const up = [50011,50019,50000,50031,LINK].includes(type) && walker ?
          using(get(walker,WALKER.ParentBuildCache,Related,el,basics()),(p) =>
            ({ type:property(p,TYPE),group:type === 50019 ? runtimeOf(p) : '' })) : null;
        const r = { name,type,...box, parent:up?.type || 0, group:up?.group || '', layer:layers[index], password:false, visible:true,
          enabled:property(el,ENABLED) === 1 && !(legacyState(el) & UNAVAILABLE),
          keys:property(el,ACCELERATOR), key:property(el,ACCESS), help:property(el,HELP), automationId:property(el,OWN_ID),
          invoke:property(el,INVOKES) === 1, toggleable:property(el,CAN.toggle) !== 0,
          expandable:property(el,CAN.expand) === 1, selectable:property(el,CAN.select) === 1,
          open:property(el,OPEN), selected:property(el,SELECTED) === 1 };
        if (programAction({ ...r,selected:false },'main') || programAction(r,'help')) {
          r.runtime = runtimeOf(el);
          if (!r.runtime || (type === 50019 && !r.group)) r.ambiguous = true;
        }
        items.push(r);
        live.push(el);
      }
      return index + 1 < layers.length ? gather(index+1) : result();
    });
  });
  return gather(0);
}

const JOBS = {
  programMap,
  sound: (m) => getVolume(m.mic ? 1 : 0), // here, as it can take Windows long, and a stalled main process misses keys of the user
  point: (m) => at(m.x, m.y, m.target),
  around: (m) => around(m.x, m.y, m.target),
  under: (m) => under(m.x, m.y),
  bare: (m) => bare(m.target, m.points),
  focus: (m) => focus(m.value, m.most, m.identity, m.where),
  selection: (m) => selection(m.hwnd, m.max),
  writing,
  before: (m) => before(m.text, m.letters, m.select),
  again: (m) => again(m.text, m.letters, m.after),
  behind: (m) => behind(m.letters, m.after),
  reword,
  tabs: (m) => tabs(m.hwnd, m.bottom, m.identity),
  closeTab: (m) => tabs(m.hwnd, m.bottom, true, m),
  address: (m) => m.privacy ? privateAddress(m.hwnd, m.top) : address(m.hwnd, m.bottom),
  webForm,
  text: (m) => textOf(m.hwnd, m.tail, m.page),
  passwords: (m) => passwords(m.hwnds),
  named: (m) => named(m.hwnds, m.names, m.partly),
  links: (m) => links(m.hwnd, m.words),
  outline: (m) => outline(m.hwnd, m.popups, m),
  controls,
  level: (m) => level(m.hwnd, m.popups, m),
  realise: (m) => realise(m.hwnds, m.name),
  raw: (m) => raw(m.hwnds, m.most, m.self),
  act: (m) => act(m.hwnds, m.target, m.how),
  press: (m) => press(m.hwnds, m.target),
  put: (m) => put(m.hwnds, m.target, m.text, m.add),
  slide: (m) => slide(m.hwnds, m.target, m.to),
  scroll: (m) => scroll(m.hwnd, m.x, m.y, m.by),
  picture: (m) => picture(m.hwnds, m.area, m.width, m.single, m.expected),
  launch: (m) => launch(m.file, m.args),
};

/** Windows is given back what it was asked for at the start, as this thread ends here. */
const bye = () => {
  if (uia) release(uia);
  CoUninitialize();
};
parentPort.on('message', (m) => {
  if (left(workerData, bye)) return;
  let result = null;
  try {
    // The pointer or keyboard may have changed windows in the queue.
    const blocked = () => m.excluded && blockedAt(m, desk, (h) => m.excluded.includes(String(h)));
    if (!blocked() && (uia || m.kind === 'picture' || m.kind === 'launch')) result = JOBS[m.kind](m);
    if (result && blocked()) result = null;
  } catch (e) {
    result = m.privacy || m.single || m.expected || m.kind === 'webForm' || m.kind === 'controls' || m.kind === 'writing' ? null : { error: e.message };
  }
  parentPort.postMessage({ id: m.id, result });
});
parentPort.postMessage({ ready: !!uia, hr });
