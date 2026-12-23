'use strict';
// A stand-in for an Office program as Windows sees one: a process of its own that offers the pretend object
// model of ./pretend-office.js through COM, registers itself as running, and can be busy, hang or go away.
// Started by ./windows-apps.js:  node office-server.js word|excel|powerpoint|outlook
// It answers on its standard output, and takes { busy: n }, { hang: ms }, { eval: 'JavaScript about `app`' } or { quit: true } line by line.
const koffi = require('koffi');
const { CellError, Com, encode, guid } = require('../src/main/office/com');
const { PROGRAMS } = require('./pretend-office');

const ole32 = koffi.load('ole32.dll'), oleaut32 = koffi.load('oleaut32.dll'), user32 = koffi.load('user32.dll'), kernel32 = koffi.load('kernel32.dll');
const OleInitialize = ole32.func('int32 __stdcall OleInitialize(void *r)');
const CLSIDFromProgID = ole32.func('int32 __stdcall CLSIDFromProgID(str16 name, void *clsid)');
const CoRegisterMessageFilter = ole32.func('int32 __stdcall CoRegisterMessageFilter(void *filter, void *old)');
const CoRegisterClassObject = ole32.func('int32 __stdcall CoRegisterClassObject(void *clsid, void *factory, uint32 ctx, uint32 flags, _Out_ uint32 *cookie)');
const RegisterActiveObject = oleaut32.func('int32 __stdcall RegisterActiveObject(void *object, void *clsid, uint32 flags, _Out_ uint32 *cookie)');
const RevokeActiveObject = oleaut32.func('int32 __stdcall RevokeActiveObject(uint32 cookie, void *r)');
const SysAllocStringLen = oleaut32.func('void * __stdcall SysAllocStringLen(void *s, uint32 n)');
const PeekMessageW = user32.func('int __stdcall PeekMessageW(void *msg, intptr hwnd, uint32 a, uint32 b, uint32 remove)');
const DispatchMessageW = user32.func('intptr __stdcall DispatchMessageW(void *msg)');
const MsgWaitForMultipleObjects = user32.func('uint32 __stdcall MsgWaitForMultipleObjects(uint32 n, void *handles, int all, uint32 ms, uint32 kinds)');
const copyMemory = kernel32.func('void __stdcall RtlMoveMemory(void *to, void *from, size_t n)');

const NO_INTERFACE = -2147467262, NO_MEMBER = -2147352573, UNKNOWN_NAME = -2147352570, EXCEPTION = -2147352567;
const PROTOS = {
  query: koffi.proto('int32 __stdcall SrvQuery(void *self, void *iid, void *out)'),
  count: koffi.proto('uint32 __stdcall SrvCount(void *self)'),
  one: koffi.proto('int32 __stdcall SrvOne(void *self, void *a)'),
  info: koffi.proto('int32 __stdcall SrvInfo(void *self, uint32 n, uint32 lcid, void *out)'),
  names: koffi.proto('int32 __stdcall SrvNames(void *self, void *iid, void *names, uint32 n, uint32 lcid, void *ids)'),
  invoke: koffi.proto('int32 __stdcall SrvInvoke(void *self, int32 id, void *iid, uint32 lcid, uint16 flags, void *params, void *result, void *problem, void *arg)'),
  incoming: koffi.proto('uint32 __stdcall SrvIncoming(void *self, uint32 type, void *task, uint32 ticks, void *info)'),
  retry: koffi.proto('uint32 __stdcall SrvRetry(void *self, void *task, uint32 ticks, uint32 type)'),
  create: koffi.proto('int32 __stdcall SrvCreate(void *self, void *outer, void *iid, void *out)'),
};
const kept = []; // what Windows holds on to
/** Memory of Windows' own, as an address. */
const memory = (bytes) => (kept.push(bytes), koffi.address(bytes));
const read = (p, n) => {
  const b = Buffer.alloc(n);
  copyMemory(b, p, n);
  return b;
};
const write = (p, b) => copyMemory(p, b, b.length);
const pointer = (p) => {
  const b = Buffer.alloc(8);
  b.writeBigUInt64LE(BigInt(p));
  return b;
};
const text = (p) => {
  let s = '';
  for (let i = 0n; ; i += 2n) {
    const c = read(p + i, 2).readUInt16LE(0);
    if (!c) return s;
    s += String.fromCharCode(c);
  }
};
function vtable(...functions) {
  const all = Buffer.alloc(functions.length * 8);
  functions.forEach(([proto, fn], i) => all.writeBigUInt64LE(BigInt(koffi.address(koffi.register(fn, koffi.pointer(PROTOS[proto])))), i * 8));
  return memory(all);
}

const IUNKNOWN = guid('00000000-0000-0000-c000-000000000046'), IDISPATCH = guid('00020400-0000-0000-c000-000000000046'), IFACTORY = guid('00000001-0000-0000-c000-000000000046'), IFILTER = guid('00000016-0000-0000-c000-000000000046');
const answers = (...iids) => ['query', (self, iid, out) => {
  const asked = read(iid, 16), yes = iids.some((i) => i.equals(asked));
  write(out, pointer(yes ? self : 0));
  return yes ? 0 : NO_INTERFACE;
}];
const counts = ['count', () => 1]; // everything lives as long as this process

// --- objects -----------------------------------------------------------------------------------------------------
const objects = new Map(), places = new Map(); // address to object, and back
const ids = [], idOf = (name) => (ids.includes(name) ? ids.indexOf(name) : ids.push(name) - 1) + 1;
OleInitialize(null); // first of all: only a thread with an apartment of its own can turn calls away, as Office does
const com = new Com();
let table = 0;
function offer(o) {
  if (!places.has(o)) {
    const p = memory(pointer(table));
    places.set(o, p);
    objects.set(p, o);
  }
  return places.get(o);
}
const find = (o, name) => {
  if (name in o) return name;
  for (let at = o; at && at !== Object.prototype; at = Object.getPrototypeOf(at)) for (const k of Object.getOwnPropertyNames(at)) if (k.toLowerCase() === name.toLowerCase()) return k;
  return null;
};
const isObject = (v) => v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !('error' in v && Object.keys(v).length === 1) && !('date' in v && Object.keys(v).length === 1);
/** Dates and errors within a table. */
const day = (d) => new Date(`${d.replace(' ', 'T')}${d.includes(' ') ? '' : 'T00:00'}`);
const cells = (v) => (Array.isArray(v) ? v.map(cells) : v?.date ? day(v.date) : v?.error ? new CellError(v.error) : v);
/** What the pretend program gives, as Windows wants it. */
function hand(out, v) {
  const b = Buffer.alloc(24);
  if (isObject(v)) b.writeUInt16LE(9, 0), b.writeBigUInt64LE(offer(v), 8);
  else if (v?.error) b.writeUInt16LE(10, 0), b.writeUInt32LE((0x800a0000 + v.error) >>> 0, 8);
  else if (v?.date) encode(b, 0, day(v.date));
  else encode(b, 0, Array.isArray(v) ? cells(v) : v ?? null);
  write(out, b);
}
table = vtable(
  answers(IUNKNOWN, IDISPATCH), counts, counts,
  ['one', (_s, out) => (write(out, Buffer.alloc(4)), 0)], ['info', () => NO_MEMBER],
  ['names', (self, _iid, names, n, _lcid, out) => {
    const name = text(read(names, 8).readBigUInt64LE(0)), known = n === 1 && find(objects.get(self), name), id = Buffer.alloc(4);
    id.writeInt32LE(known ? idOf(known) : -1);
    write(out, id);
    return known ? 0 : UNKNOWN_NAME;
  }],
  ['invoke', (self, id, _iid, _lcid, flags, params, result, problem) => {
    const p = read(params, 24), n = p.readUInt32LE(16), all = n ? read(p.readBigUInt64LE(0), n * 24) : Buffer.alloc(0);
    const args = Array.from({ length: n }, (_, i) => {
      const at = (n - 1 - i) * 24, vt = all.readUInt16LE(at);
      return vt === 9 ? objects.get(all.readBigUInt64LE(at + 8)) : vt === 10 ? undefined : com.plain(all, at);
    });
    const o = objects.get(self), name = ids[id - 1];
    try {
      const is = o[name];
      if (flags & 4) typeof is === 'function' ? is.call(o, ...args) : (o[name] = args[0]);
      else {
        const got = typeof is === 'function' ? is.apply(o, args) : args.length && is?.Item ? is.Item(...args) : is;
        if (result) hand(result, got);
      }
      return 0;
    } catch (e) {
      if (e.hr) return e.hr | 0;
      if (problem) {
        const b = Buffer.alloc(64), words = Buffer.from(`${e.message}\0`, 'utf16le');
        b.writeBigUInt64LE(BigInt(SysAllocStringLen(words, e.message.length)), 16);
        b.writeUInt32LE(e.number || 0x800a03ec, 56);
        write(problem, b);
      }
      return EXCEPTION;
    }
  }],
);

// --- a program that is busy ------------------------------------------------------------------------------------------
let busy = 0, how = 1;
const filter = memory(pointer(vtable(
  answers(IUNKNOWN, IFILTER), counts, counts,
  ['incoming', () => (busy > 0 ? (busy--, how) : 0)], ['retry', () => 0xffffffff], ['retry', () => 1],
)));

const app = PROGRAMS[process.argv[2]]();
const id = Buffer.alloc(16), cookie = [0], other = [0];
const hr = CLSIDFromProgID(`${process.argv[2]}.Application`, id);
if (hr) throw new Error(`that program is not registered: ${hr}`);
const factory = memory(pointer(vtable(answers(IUNKNOWN, IFACTORY), counts, counts, ['create', (_s, _outer, _iid, out) => (write(out, pointer(offer(app))), 0)], ['one', () => 0])));
CoRegisterClassObject(id, factory, 4, 1, other);
RegisterActiveObject(offer(app), id, 0, cookie);
const refused = CoRegisterMessageFilter(filter, null);
if (refused) throw new Error(`it can’t play busy: ${refused}`);
console.log('ready');

let rest = '';
process.stdin.on('data', (d) => {
  rest += d;
  for (let i; (i = rest.indexOf('\n')) >= 0; rest = rest.slice(i + 1)) {
    const m = JSON.parse(rest.slice(0, i));
    if (m.busy) [busy, how] = [m.busy, m.how || 1];
    if (m.hang) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, m.hang);
    if (m.eval) console.log(`= ${JSON.stringify(new Function('app', `return ${m.eval}`)(app))}`);
    if (m.quit) RevokeActiveObject(cookie[0], null), process.exit(0);
  }
});
if (!process.argv.includes('-Embedding')) process.stdin.on('end', () => process.exit(0)); // Windows itself starts one without anybody at the other end
app.Quit = () => void setTimeout(() => process.exit(0), 50);
const msg = Buffer.alloc(48);
// Waiting for the next message rather than looking now and then, or every call would cost a tick.
const ALL_INPUT = 0x4ff;
(function pump() {
  while (PeekMessageW(msg, 0, 0, 0, 1)) DispatchMessageW(msg);
  MsgWaitForMultipleObjects(0, null, 0, 5, ALL_INPUT);
  setImmediate(pump);
})();
