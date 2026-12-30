'use strict';
// Calls into programs that offer an automation interface, as Microsoft Office does (COM, IDispatch). It is
// used in ./worker.js only, as a program that is busy or has a dialog open can hold a call up for as long as it likes.
//
//   const word = com.running('Word.Application');
//   word.get('ActiveDocument.Paragraphs.Count')
//   word.get('ActiveDocument.Range', 0, 10).set('Bold', true)
//
// `get` reads a property or calls a method, `set` writes a property. What goes in is always a value and never
// becomes a part of any code. Everything that was handed out during a job is let go of when that is over, or a
// program that the user closes would live on without a window.
const koffi = require('koffi');
const { ComError } = require('./com-error');

const ole32 = koffi.load('ole32.dll'), oleaut32 = koffi.load('oleaut32.dll'), user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll');
const CoInitializeEx = ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)');
const CoUninitialize = ole32.func('void __stdcall CoUninitialize()');
const CLSIDFromProgID = ole32.func('int32 __stdcall CLSIDFromProgID(str16 name, void *clsid)');
const CoCreateInstance = ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, void *out)');
const GetActiveObject = oleaut32.func('int32 __stdcall GetActiveObject(void *clsid, void *r, void *out)');
const VariantClear = oleaut32.func('int32 __stdcall VariantClear(void *v)');
const SysAllocStringLen = oleaut32.func('void * __stdcall SysAllocStringLen(void *s, uint32 n)');
const SysFreeString = oleaut32.func('void __stdcall SysFreeString(void *s)');
const SysStringLen = oleaut32.func('uint32 __stdcall SysStringLen(void *s)');
const SafeArrayCreate = oleaut32.func('void * __stdcall SafeArrayCreate(uint16 vt, uint32 dims, void *bounds)');
const SafeArrayDestroy = oleaut32.func('int32 __stdcall SafeArrayDestroy(void *a)');
const SafeArrayGetDim = oleaut32.func('uint32 __stdcall SafeArrayGetDim(void *a)');
const SafeArrayGetLBound = oleaut32.func('int32 __stdcall SafeArrayGetLBound(void *a, uint32 dim, void *out)');
const SafeArrayGetUBound = oleaut32.func('int32 __stdcall SafeArrayGetUBound(void *a, uint32 dim, void *out)');
const SafeArrayAccessData = oleaut32.func('int32 __stdcall SafeArrayAccessData(void *a, void *out)');
const SafeArrayUnaccessData = oleaut32.func('int32 __stdcall SafeArrayUnaccessData(void *a)');
const AccessibleObjectFromWindow = koffi.load('oleacc.dll').func('int32 __stdcall AccessibleObjectFromWindow(intptr hwnd, uint32 id, void *iid, void *out)');
const FindWindowExW = user32.func('intptr __stdcall FindWindowExW(intptr parent, intptr after, void *cls, void *title)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr hwnd, _Out_ uint16 *buf, int max)');
const copyMemory = kernel32.func('void __stdcall RtlMoveMemory(void *to, void *from, size_t n)');

const QueryInterface = koffi.proto('int32 __stdcall ComQuery(void *self, void *iid, void *out)');
const Release = koffi.proto('uint32 __stdcall ComRelease(void *self)');
const GetIDsOfNames = koffi.proto('int32 __stdcall ComNames(void *self, void *iid, void *names, uint32 n, uint32 lcid, void *ids)');
const Invoke = koffi.proto('int32 __stdcall ComInvoke(void *self, int32 id, void *iid, uint32 lcid, uint16 flags, void *params, void *result, void *problem, void *arg)');

function guid(s) {
  const h = s.replace(/[{}-]/g, ''), b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}
const IID_NULL = Buffer.alloc(16), IDISPATCH = guid('00020400-0000-0000-c000-000000000046');
const LOCAL_SERVER = 4, NATIVE = 0xfffffff0; // a program of its own; its own object model rather than what a screen reader gets
const ENGLISH = 0x409; // Excel then takes formulas, numbers and dates the American way on every PC, whatever its own language is
const READ = 3, WRITE = 4; // a method or a property; a property only
const PUT = Buffer.alloc(4);
PUT.writeInt32LE(-3);

const E = {
  notRunning: 0x800401e3, noClass: 0x80040154, badClass: 0x800401f3, exception: 0x80020009, unknownName: 0x80020006, noMember: 0x80020003, noArgument: 0x80020004,
  rejected: 0x80010001, later: 0x8001010a, editing: 0x800ac472, denied: 0x80070005,
};
/** The program turned the call away because it is in the middle of something, so nothing has happened yet. */
const BUSY = new Set([E.rejected, E.later, E.editing]);
const GONE = new Set([0x80010108, 0x800706ba, 0x800706be, 0x800401fd, 0x80010114, 0x80010105]);
const WAITS = [40, 80, 120, 200, 300, 400];

const VARIANT = 24, EMPTY = 0, NULL = 1, I4 = 3, R8 = 5, CURRENCY = 6, DATE = 7, BSTR = 8, DISPATCH = 9, ERROR = 10, BOOL = 11, ANY = 12, UNKNOWN = 13, DECIMAL = 14, ARRAY = 0x2000, BYREF = 0x4000;
const SIZE = { 2: 2, 3: 4, 4: 4, 5: 8, 6: 8, 7: 8, 8: 8, 9: 8, 10: 4, 11: 2, 12: VARIANT, 13: 8, 16: 1, 17: 1, 18: 2, 19: 4, 20: 8, 21: 8, 22: 4, 23: 4 };
const DAY = 86400e3, DAY_ZERO = Date.UTC(1899, 11, 30);

/** 46014.5 is "2025-12-23 12:00". A time by itself has no day, and a day by itself no time. */
function dateText(n) {
  const s = new Date(DAY_ZERO + Math.round((n * DAY) / 1000) * 1000).toISOString();
  const time = s.slice(11, 19).replace(/:00$/, '');
  return n >= 0 && n < 1 ? time : n % 1 ? `${s.slice(0, 10)} ${time}` : s.slice(0, 10);
}

const known = []; // decoded functions by their place in the table and their address, as looking them up takes longer than calling them
function method(obj, slot, proto) {
  const at = koffi.decode(koffi.decode(obj, 'void *'), slot * 8, 'void *'), here = (known[slot] ||= new Map());
  let fn = here.get(at);
  if (!fn) here.set(at, (fn = koffi.decode(at, proto)));
  return fn;
}

/** An error in a cell, such as #N/A, which is no text. */
class CellError {
  constructor(number) {
    this.number = number;
  }
}

const bstr = (s) => SysAllocStringLen(Buffer.from(`${s}\0`, 'utf16le'), s.length);
function textAt(p) {
  const n = p ? SysStringLen(p) : 0;
  if (!n) return '';
  const b = Buffer.alloc(n * 2);
  copyMemory(b, p, b.length);
  return b.toString('utf16le');
}

/** Writes a value into a VARIANT that is a part of `b`. */
function encode(b, at, v) {
  b.fill(0, at, at + VARIANT);
  const kind = (vt) => b.writeUInt16LE(vt, at);
  if (v === undefined) return kind(ERROR), b.writeUInt32LE(E.noArgument, at + 8); // left out
  if (v === null) return kind(EMPTY);
  if (typeof v === 'boolean') return kind(BOOL), b.writeInt16LE(v ? -1 : 0, at + 8);
  if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2 ** 31 ? (kind(I4), b.writeInt32LE(v, at + 8)) : (kind(R8), b.writeDoubleLE(v, at + 8));
  if (typeof v === 'string') return kind(BSTR), b.writeBigUInt64LE(BigInt(bstr(v)), at + 8);
  if (v instanceof CellError) return kind(ERROR), b.writeUInt32LE((0x800a0000 + v.number) >>> 0, at + 8);
  if (v instanceof Obj) return kind(DISPATCH), b.writeBigUInt64LE(v.p, at + 8);
  if (v instanceof Date) return kind(DATE), b.writeDoubleLE((v.getTime() - v.getTimezoneOffset() * 60e3 - DAY_ZERO) / DAY, at + 8);
  if (Array.isArray(v)) return kind(ARRAY | ANY), b.writeBigUInt64LE(BigInt(table(v)), at + 8);
  throw new TypeError('that value cannot be handed over');
}

/** Rows of cells, as [[1, 2], [3, 4]], become an array of two dimensions; a plain list has one. */
function table(rows) {
  const two = Array.isArray(rows[0]), h = rows.length, w = two ? Math.max(...rows.map((r) => r.length)) : 0;
  const bounds = Buffer.alloc(16), all = Buffer.alloc(h * (two ? w : 1) * VARIANT), out = Buffer.alloc(8);
  // The bounds are the right way round in the call; in memory the first number runs fastest.
  [h, 1, w, 1].forEach((n, i) => b32(bounds, i * 4, n));
  const a = SafeArrayCreate(ANY, two ? 2 : 1, bounds);
  if (!a) throw new ComError('failed', 'that is too much at once');
  for (let i = 0; i < h; i++) {
    if (!two) encode(all, i * VARIANT, rows[i]);
    else for (let j = 0; j < w; j++) encode(all, (j * h + i) * VARIANT, rows[i][j] ?? null);
  }
  SafeArrayAccessData(a, out);
  copyMemory(out.readBigUInt64LE(0), all, all.length); // the texts now belong to the array
  SafeArrayUnaccessData(a);
  return a;
}
const b32 = (b, at, n) => b.writeInt32LE(n, at);

class Com {
  /** @param stop shared with whoever gave the job: once its first number is 1, nothing more is called */
  constructor({ stop = null, patience = 3000 } = {}) {
    Object.assign(this, { stop, patience });
    this.held = [];
    this.pause = new Int32Array(new SharedArrayBuffer(4));
    CoInitializeEx(null, 0);
  }

  hold(p) {
    const o = new Obj(this, p);
    this.held.push(p);
    return o;
  }

  /** Lets go of everything that was handed out since the last time. */
  release() {
    for (const p of this.held.splice(0).reverse()) method(p, 2, Release)(p);
  }

  /** The thread ends. */
  close() {
    this.release();
    CoUninitialize();
  }

  clsid(progid) {
    const id = Buffer.alloc(16);
    return CLSIDFromProgID(progid, id) === 0 ? id : null;
  }

  /** The program with this name that is running, or null. */
  running(progid) {
    const id = this.clsid(progid), out = Buffer.alloc(8);
    if (!id) throw new ComError('missing', 'it is not installed');
    if (this.patiently(() => GetActiveObject(id, null, out)) !== 0) return null;
    return this.asDispatch(out.readBigUInt64LE(0));
  }

  start(progid) {
    const id = this.clsid(progid), out = Buffer.alloc(8);
    if (!id) throw new ComError('missing', 'it is not installed');
    const hr = CoCreateInstance(id, null, LOCAL_SERVER, IDISPATCH, out) >>> 0;
    if (hr) throw new ComError([E.noClass, E.badClass].includes(hr) ? 'missing' : 'failed', 'it did not start', hr);
    return this.hold(out.readBigUInt64LE(0));
  }

  asDispatch(unknown) {
    const out = Buffer.alloc(8);
    try {
      return this.patiently(() => method(unknown, 0, QueryInterface)(unknown, IDISPATCH, out)) === 0 ? this.hold(out.readBigUInt64LE(0)) : null;
    } finally {
      method(unknown, 2, Release)(unknown);
    }
  }

  /**
   * The object model behind a window: of all the copies of Excel that may be running, the one that shows it.
   * It is also there when the program has not told Windows yet that it runs, as Office does only once it was left for another window.
   * @param cls the class of the part of the window that shows the document
   */
  behind(hwnd, cls) {
    const pane = this.part(hwnd, cls), out = Buffer.alloc(8);
    if (!pane || AccessibleObjectFromWindow(pane, NATIVE, IDISPATCH, out) !== 0) return null;
    const p = out.readBigUInt64LE(0);
    return p ? this.hold(p) : null;
  }

  part(parent, cls, depth = 0) {
    const buf = new Uint16Array(64);
    for (let h = FindWindowExW(parent, 0, null, null), i = 0; h && Number(h) && i < 300; h = FindWindowExW(parent, h, null, null), i++) {
      if (String.fromCharCode(...buf.subarray(0, GetClassNameW(h, buf, 64))) === cls) return h;
      const inside = depth < 6 && this.part(h, cls, depth + 1);
      if (inside) return inside;
    }
    return null;
  }

  sleep(ms) {
    Atomics.wait(this.pause, 0, 0, ms);
  }

  /** Runs something that has to happen even after a stop, such as closing what was opened. */
  tidy(fn) {
    const { stop } = this;
    this.stop = null;
    try {
      return fn();
    } catch {
      return undefined; // there is nothing more to be done about it
    } finally {
      this.stop = stop;
    }
  }

  // --- a call -----------------------------------------------------------------------------------
  /** Makes the call, and again for a while when the program is busy with something else. */
  patiently(call) {
    const end = Date.now() + this.patience;
    for (let i = 0; ; i++) {
      if (this.stop && Atomics.load(this.stop, 0)) throw new ComError('stopped', 'it was stopped');
      const hr = call() >>> 0;
      if (!BUSY.has(hr)) return hr;
      if (Date.now() >= end) throw new ComError('busy', 'it is busy, perhaps with a cell being edited or an open dialog', hr);
      this.sleep(WAITS[Math.min(i, WAITS.length - 1)]);
    }
  }

  id(p, name) {
    const text = Buffer.from(`${name}\0`, 'utf16le'), names = Buffer.alloc(8), id = Buffer.alloc(4);
    names.writeBigUInt64LE(koffi.address(text));
    this.name = text; // or it might be cleared away during the call
    const hr = this.patiently(() => method(p, 5, GetIDsOfNames)(p, IID_NULL, names, 1, ENGLISH, id));
    if (hr) throw problem(hr, name);
    return id.readInt32LE(0);
  }

  invoke(p, name, flags, args) {
    const id = this.id(p, name), n = args.length;
    const values = Buffer.alloc(Math.max(1, n) * VARIANT), params = Buffer.alloc(24), result = Buffer.alloc(VARIANT), trouble = Buffer.alloc(64), which = Buffer.alloc(4);
    let made = 0;
    try {
      // The last argument comes first.
      for (; made < n; made++) encode(values, (n - 1 - made) * VARIANT, args[made]);
      params.writeBigUInt64LE(koffi.address(values), 0);
      if (flags === WRITE) params.writeBigUInt64LE(koffi.address(PUT), 8);
      params.writeUInt32LE(n, 16);
      params.writeUInt32LE(flags === WRITE ? 1 : 0, 20);
      let told = null;
      const hr = this.patiently(() => {
        trouble.fill(0);
        const r = method(p, 6, Invoke)(p, id, IID_NULL, ENGLISH, flags, params, flags === WRITE ? null : result, trouble, which) >>> 0;
        if (r !== E.exception) return r;
        told = excuse(trouble);
        return BUSY.has(told.number) ? told.number : r;
      });
      if (hr) throw problem(hr, name, told);
      return this.decode(result, 0);
    } finally {
      for (let i = 0; i < n; i++) if (![DISPATCH, EMPTY].includes(values.readUInt16LE(i * VARIANT))) VariantClear(values.subarray(i * VARIANT, (i + 1) * VARIANT));
    }
  }

  /** What came back. Objects are kept until the end of the job, the rest is copied and let go of. */
  decode(b, at) {
    const vt = b.readUInt16LE(at), whole = () => b.subarray(at, at + VARIANT);
    if (vt === DISPATCH || vt === UNKNOWN) {
      const p = b.readBigUInt64LE(at + 8);
      return !p ? null : vt === DISPATCH ? this.hold(p) : this.asDispatch(p);
    }
    const v = this.plain(b, at);
    if (vt === BSTR || vt & ARRAY) VariantClear(whole());
    return v;
  }

  plain(b, at, vt = b.readUInt16LE(at), o = at + 8) {
    if (vt & BYREF) return null;
    if (vt & ARRAY) return this.list(b.readBigUInt64LE(o), vt & 0xfff);
    switch (vt) {
      case EMPTY: case NULL: return null;
      case 2: return b.readInt16LE(o);
      case I4: case 22: return b.readInt32LE(o);
      case 4: return b.readFloatLE(o);
      case R8: return b.readDoubleLE(o);
      case CURRENCY: return Number(b.readBigInt64LE(o)) / 1e4;
      case DATE: return { date: dateText(b.readDoubleLE(o)) };
      case BSTR: return textAt(b.readBigUInt64LE(o));
      case ERROR: return { error: b.readUInt32LE(o) & 0xffff };
      case BOOL: return b.readInt16LE(o) !== 0;
      case DECIMAL: return ((b.readUInt8(at + 3) ? -1 : 1) * (b.readUInt32LE(at + 4) * 2 ** 64 + Number(b.readBigUInt64LE(o)))) / 10 ** b.readUInt8(at + 2);
      case 16: return b.readInt8(o);
      case 17: return b.readUInt8(o);
      case 18: return b.readUInt16LE(o);
      case 19: case 23: return b.readUInt32LE(o);
      case 20: return Number(b.readBigInt64LE(o));
      case 21: return Number(b.readBigUInt64LE(o));
      default: return null; // an object within a table, which no Office program gives
    }
  }

  /** A table as rows of cells, or a list. */
  list(a, vt) {
    if (!a) return [];
    const dims = SafeArrayGetDim(a), out = Buffer.alloc(8), size = SIZE[vt];
    if (!size || dims < 1 || dims > 2) return [];
    const length = (d) => {
      SafeArrayGetLBound(a, d, out);
      const low = out.readInt32LE(0);
      SafeArrayGetUBound(a, d, out);
      return Math.max(0, out.readInt32LE(0) - low + 1);
    };
    const h = length(1), w = dims === 2 ? length(2) : 1;
    if (!h || !w || SafeArrayAccessData(a, out) !== 0) return [];
    const all = Buffer.alloc(h * w * size);
    copyMemory(all, out.readBigUInt64LE(0), all.length);
    const one = (i) => (vt === ANY ? this.plain(all, i * VARIANT) : this.plain(all, 0, vt, i * size));
    const got = dims === 1 ? Array.from({ length: h }, (_, i) => one(i)) : Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_x, j) => one(j * h + i)));
    SafeArrayUnaccessData(a);
    return got;
  }
}

/** What the program itself says went wrong. */
function excuse(b) {
  const texts = [8, 16, 24].map((o) => b.readBigUInt64LE(o)), [source, message] = texts.map(textAt);
  texts.forEach((p) => p && SysFreeString(p));
  return { number: b.readUInt32LE(56) || b.readUInt16LE(0), source, message };
}

function problem(hr, name, told = null) {
  if (GONE.has(hr) || GONE.has(told?.number)) return new ComError('gone', 'it was closed', hr);
  if (hr === E.unknownName || hr === E.noMember) return new ComError('unknown', `it does not know “${name}”`, hr);
  if (hr === E.denied) return new ComError('failed', 'Windows does not let me; it may be running as administrator', hr);
  return new ComError('failed', (told?.message || `${name} did not work (0x${hr.toString(16)})`).replace(/\s+/g, ' ').trim().slice(0, 300), told?.number || hr);
}

/** Something in the program. */
class Obj {
  constructor(com, p) {
    Object.assign(this, { com, p });
  }

  /** What a path of names leads to, but for the last one. */
  way(path) {
    const names = path.split('.'), last = names.pop();
    let o = this;
    for (const n of names) {
      o = o.com.invoke(o.p, n, READ, []);
      if (!(o instanceof Obj)) throw new ComError('nothing', `there is no ${n}`);
    }
    return [o, last];
  }

  get(path, ...args) {
    const [o, name] = this.way(path);
    return this.com.invoke(o.p, name, READ, args);
  }

  /** @param values the new value, after what the property needs to know, if anything */
  set(path, ...values) {
    const [o, name] = this.way(path);
    this.com.invoke(o.p, name, WRITE, values);
  }
}

module.exports = { CellError, Com, Obj, guid, dateText, encode };
