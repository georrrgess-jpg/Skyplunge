'use strict';
// Asks Windows UI Automation what is really under a point, and whether the
// focused box is a password field. It runs in a worker because a frozen app
// can make these calls hang.
const { parentPort } = require('worker_threads');
const koffi = require('koffi');

const ole32 = koffi.load('ole32.dll');
const oleaut32 = koffi.load('oleaut32.dll');
const CoInitializeEx = ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)');
const CoCreateInstance = ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)');
const SysFreeString = oleaut32.func('void __stdcall SysFreeString(void *s)');
const SysAllocString = oleaut32.func('void * __stdcall SysAllocString(str16 s)');
const SysStringLen = oleaut32.func('uint32 __stdcall SysStringLen(void *s)');

// A VARIANT holding a 32-bit integer; 24 bytes on 64-bit Windows.
const VARIANT = koffi.struct('UIA_VARIANT', { vt: 'uint16', r1: 'uint16', r2: 'uint16', r3: 'uint16', value: 'int64', pad: 'int64' });
const RECT = koffi.struct('UIA_RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
const FromHandle = koffi.proto('int32 __stdcall UiaFromHandle(void *self, intptr hwnd, _Out_ void **el)');
const PropertyIs = koffi.proto('int32 __stdcall UiaPropertyIs(void *self, int32 id, UIA_VARIANT value, _Out_ void **condition)');
const NameIs = koffi.proto('int32 __stdcall UiaNameIs(void *self, int32 id, UIA_VARIANT value, int32 flags, _Out_ void **condition)');
const FindAll = koffi.proto('int32 __stdcall UiaFindAll(void *self, int32 scope, void *condition, _Out_ void **found)');
const GetElement = koffi.proto('int32 __stdcall UiaGetElement(void *self, int32 i, _Out_ void **el)');
const GetRect = koffi.proto('int32 __stdcall UiaGetRect(void *self, _Out_ UIA_RECT *r)');
const PT = koffi.struct('UIA_POINT', { x: 'int32', y: 'int32' });
const FromPoint = koffi.proto('int32 __stdcall UiaFromPoint(void *self, UIA_POINT pt, _Out_ void **el)');
const Focused = koffi.proto('int32 __stdcall UiaFocused(void *self, _Out_ void **el)');
const GetStr = koffi.proto('int32 __stdcall UiaGetStr(void *self, _Out_ void **s)');
const GetInt = koffi.proto('int32 __stdcall UiaGetInt(void *self, _Out_ int32 *v)');
const GetPattern = koffi.proto('int32 __stdcall UiaGetPattern(void *self, int32 id, _Out_ void **pattern)');
const GetText = koffi.proto('int32 __stdcall UiaGetText(void *self, int32 max, _Out_ void **s)');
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

// vtable slots from UIAutomationClient.h
const AUTOMATION = { ElementFromHandle: 6, CreatePropertyCondition: 23, CreatePropertyConditionEx: 24, ElementFromPoint: 7, GetFocusedElement: 8 };
const TEXT = { DocumentRange: 7, GetText: 12 }; // IUIAutomationTextPattern, IUIAutomationTextRange
const ELEMENT = { FindAll: 6, GetCurrentPattern: 16, BoundingRectangle: 43, ControlType: 21, Name: 23, IsEnabled: 28, IsPassword: 35, IsOffscreen: 38 };

function method(obj, slot, proto) {
  const vtable = koffi.decode(obj, 'void *');
  return koffi.decode(koffi.decode(vtable, slot * 8, 'void *'), proto);
}

const release = (obj) => method(obj, 2, Release)(obj);

function readString(el, slot) {
  const out = [null];
  if (method(el, slot, GetStr)(el, out) !== 0 || !out[0]) return '';
  const n = SysStringLen(out[0]);
  const text = n ? String.fromCharCode(...koffi.decode(out[0], koffi.array('uint16', Math.min(n, 200)))) : '';
  SysFreeString(out[0]);
  return text;
}

function takeString(s) {
  // Through a buffer: spreading a long page into one call would overflow the stack.
  const n = SysStringLen(s);
  const text = n ? Buffer.from(koffi.decode(s, koffi.array('uint8', n * 2, 'Typed'))).toString('utf16le') : '';
  SysFreeString(s);
  return text;
}

/** All the text an element shares through its text pattern, or ''. */
function patternText(el, max) {
  const pattern = [null], range = [null], s = [null];
  try {
    if (method(el, ELEMENT.GetCurrentPattern, GetPattern)(el, 10014, pattern) !== 0 || !pattern[0]) return '';
    if (method(pattern[0], TEXT.DocumentRange, Focused)(pattern[0], range) !== 0 || !range[0]) return '';
    if (method(range[0], TEXT.GetText, GetText)(range[0], max < 0 ? -1 : max, s) !== 0 || !s[0]) return '';
    const text = takeString(s[0]);
    return max < 0 ? text.slice(max) : text;
  } finally {
    for (const o of [range[0], pattern[0]]) if (o) release(o);
  }
}

/** The value of an older control that has no text pattern, such as a plain edit box, or ''. */
function valueText(el) {
  for (const [id, slot] of [[10002, 4], [10018, 8]]) { // value pattern, legacy pattern
    const pattern = [null], s = [null];
    try {
      if (method(el, ELEMENT.GetCurrentPattern, GetPattern)(el, id, pattern) !== 0 || !pattern[0]) continue;
      const text = method(pattern[0], slot, GetStr)(pattern[0], s) === 0 && s[0] ? takeString(s[0]) : '';
      if (text.trim()) return text;
    } finally {
      if (pattern[0]) release(pattern[0]);
    }
  }
  return '';
}

/** Runs `use` on what is inside `root` and has this property value, biggest first. */
function largest(root, property, value, use) {
  const condition = [null], found = [null], kept = [];
  try {
    if (method(uia, AUTOMATION.CreatePropertyCondition, PropertyIs)(uia, property, value, condition) !== 0) return '';
    if (method(root, ELEMENT.FindAll, FindAll)(root, 4, condition[0], found) !== 0 || !found[0]) return '';
    for (let i = 0, n = Math.min(readInt(found[0], 3), 60); i < n; i++) {
      const el = [null], r = {};
      if (method(found[0], 4, GetElement)(found[0], i, el) !== 0 || !el[0]) continue;
      const shown = method(el[0], ELEMENT.BoundingRectangle, GetRect)(el[0], r) === 0 && !readInt(el[0], ELEMENT.IsOffscreen);
      kept.push({ el: el[0], area: shown ? (r.right - r.left) * (r.bottom - r.top) : 0 });
    }
    kept.sort((a, b) => b.area - a.area);
    for (const { el, area } of kept) {
      const text = area > 0 && !readInt(el, ELEMENT.IsPassword) && use(el);
      if (text) return text;
    }
    return '';
  } finally {
    for (const { el } of kept) release(el);
    for (const o of [found[0], condition[0]]) if (o) release(o);
  }
}

/** The text of the page or document in a window: its beginning, or with `tail` its end. */
function textOf(hwnd, tail, max = tail ? -120000 : 120000) {
  const root = [null];
  if (method(uia, AUTOMATION.ElementFromHandle, FromHandle)(uia, hwnd, root) !== 0 || !root[0]) return '';
  const int = (value) => ({ vt: 3, r1: 0, r2: 0, r3: 0, value, pad: 0 });
  const yes = { vt: 11, r1: 0, r2: 0, r3: 0, value: 0xffff, pad: 0 };
  const use = (el) => {
    const text = patternText(el, max);
    return text.trim() ? text : valueText(el);
  };
  try {
    // A document first, then an edit box, then anything that shares text, such as a terminal.
    return largest(root[0], 30003, int(50030), use) || largest(root[0], 30003, int(50004), use) || largest(root[0], 30040, yes, use);
  } finally {
    release(root[0]);
  }
}

function readInt(el, slot) {
  const out = [0];
  return method(el, slot, GetInt)(el, out) === 0 ? out[0] : 0;
}

/** Tabs in the strip at the top of a window: [{ name, x, y }] at their centres. */
function tabs(hwnd, bottom) {
  const root = [null], condition = [null], found = [null];
  if (method(uia, AUTOMATION.ElementFromHandle, FromHandle)(uia, hwnd, root) !== 0 || !root[0]) return [];
  const out = [];
  try {
    const TAB_ITEM = 50019, CONTROL_TYPE = 30003, VT_I4 = 3, DESCENDANTS = 4;
    if (method(uia, AUTOMATION.CreatePropertyCondition, PropertyIs)(uia, CONTROL_TYPE, { vt: VT_I4, r1: 0, r2: 0, r3: 0, value: TAB_ITEM, pad: 0 }, condition) !== 0) return [];
    if (method(root[0], ELEMENT.FindAll, FindAll)(root[0], DESCENDANTS, condition[0], found) !== 0 || !found[0]) return [];
    const n = readInt(found[0], 3);
    for (let i = 0; i < Math.min(n, 120); i++) {
      const el = [null];
      if (method(found[0], 4, GetElement)(found[0], i, el) !== 0 || !el[0]) continue;
      const r = {};
      // Web pages have "tabs" too; only the strip above the page counts.
      if (method(el[0], ELEMENT.BoundingRectangle, GetRect)(el[0], r) === 0 && r.right - r.left > 12 && r.bottom <= bottom) {
        out.push({ name: readString(el[0], ELEMENT.Name), x: Math.round((r.left + r.right) / 2), y: Math.round((r.top + r.bottom) / 2) });
      }
      release(el[0]);
    }
  } finally {
    for (const o of [found[0], condition[0], root[0]]) if (o) release(o);
  }
  return out;
}

/** Everything in view inside a window whose name is, or else contains, one of `names`: [{ name, type, x, y, w, h, wanted }] */
function named(hwnd, names, partly, types) {
  const root = [null];
  if (method(uia, AUTOMATION.ElementFromHandle, FromHandle)(uia, hwnd, root) !== 0 || !root[0]) return [];
  const NAME = 30005, VT_BSTR = 8, IGNORE_CASE = 1, SUBSTRING = 2, DESCENDANTS = 4;
  const out = [];
  try {
    for (const wanted of names) {
      const condition = [null], found = [null];
      const text = SysAllocString(wanted);
      try {
        const value = { vt: VT_BSTR, r1: 0, r2: 0, r3: 0, value: koffi.address(text), pad: 0 };
        if (method(uia, AUTOMATION.CreatePropertyConditionEx, NameIs)(uia, NAME, value, partly ? IGNORE_CASE | SUBSTRING : IGNORE_CASE, condition) !== 0) continue;
        if (method(root[0], ELEMENT.FindAll, FindAll)(root[0], DESCENDANTS, condition[0], found) !== 0 || !found[0]) continue;
        const n = Math.min(readInt(found[0], 3), 40);
        for (let i = 0; i < n; i++) {
          const el = [null];
          if (method(found[0], 4, GetElement)(found[0], i, el) !== 0 || !el[0]) continue;
          const r = {};
          const shown = method(el[0], ELEMENT.BoundingRectangle, GetRect)(el[0], r) === 0 && r.right - r.left > 3 && r.bottom - r.top > 3;
          if (shown && !readInt(el[0], ELEMENT.IsOffscreen) && readInt(el[0], ELEMENT.IsEnabled)) {
            out.push({ name: readString(el[0], ELEMENT.Name), type: readInt(el[0], ELEMENT.ControlType), x: Math.round((r.left + r.right) / 2), y: Math.round((r.top + r.bottom) / 2), w: r.right - r.left, h: r.bottom - r.top, wanted });
          }
          release(el[0]);
        }
      } finally {
        for (const o of [found[0], condition[0]]) if (o) release(o);
        SysFreeString(text);
      }
      if (out.some((e) => types.includes(e.type) && (!partly || e.name.length < 60))) break; // the names come in order of preference
    }
  } finally {
    release(root[0]);
  }
  return out;
}

CoInitializeEx(null, 0);
const slot = [null];
const hr = CoCreateInstance(guid('ff48dba4-60ef-4201-aa87-54103eef594e'), null, 1, guid('30cbe57d-d9d0-452a-ab13-7ac5ac4825ee'), slot);
const uia = hr === 0 ? slot[0] : null;

parentPort.on('message', ({ id, kind, x, y, hwnd, tail, bottom, names, partly, types }) => {
  let result = null;
  try {
    if (uia && kind === 'tabs') result = tabs(hwnd, bottom);
    else if (uia && kind === 'text') result = textOf(hwnd, tail);
    else if (uia && kind === 'named') result = named(hwnd, names, partly, types);
    else if (uia) {
      const out = [null];
      const ok = kind === 'point' ? method(uia, AUTOMATION.ElementFromPoint, FromPoint)(uia, { x, y }, out) : method(uia, AUTOMATION.GetFocusedElement, Focused)(uia, out);
      if (ok === 0 && out[0]) {
        const el = out[0];
        result = { name: readString(el, ELEMENT.Name), type: readInt(el, ELEMENT.ControlType), password: readInt(el, ELEMENT.IsPassword) !== 0 };
        release(el);
      }
    }
  } catch (e) {
    result = { error: e.message };
  }
  parentPort.postMessage({ id, result });
});
parentPort.postMessage({ ready: !!uia, hr });
