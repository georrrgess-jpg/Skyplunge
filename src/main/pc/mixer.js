'use strict';
// What the volume mixer and the sound settings of Windows do: the volume of one program, where the
// sound comes out, and the microphone. Straight from Windows' own sound interface, in a few milliseconds
// and without a window. Everything gives null where this PC can't do it, so that the caller goes another way.
const isWin = process.platform === 'win32';
const ALL = 23, OUT = 0, IN = 1, ACTIVE = 1; // CLSCTX_ALL, eRender, eCapture, DEVICE_STATE_ACTIVE
const IID = { // of what is asked for
  list: 'A95664D2-9614-4F35-A746-DE8DB63617E6', sessions: '77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F', session: 'BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D',
  volume: '87CE5498-68D6-44E5-9215-6DA47EF883D8', endpoint: '5CDF2C82-841E-4546-9722-0CF74078229A', policy: 'F8679F50-850A-41CF-9C72-430F290290C8', meter: 'C02216F6-8C67-4B5B-9D00-D008E73E0064',
};
const LIST = 'BCDE0395-E52F-467C-8E3D-C4579291692E', POLICY = '870AF99C-171D-4F9E-AF0D-E63DF40C2BC9';
const NAME_KEY = 'A45C254E-DF1C-4EFD-8020-67D146A850E0', NAME_PID = 14; // PKEY_Device_FriendlyName

function guid(s) {
  const h = s.replace(/-/g, ''), b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}

let api = null;
function windows() {
  if (api) return api;
  const koffi = require('koffi'), ole32 = koffi.load('ole32.dll'), kernel32 = koffi.load('kernel32.dll');
  koffi.disposable('MixText', 'str16', ole32.func('void __stdcall CoTaskMemFree(void *p)')); // text that Windows hands over is ours to give back
  const p = {
    koffi,
    create: ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)'),
    clear: ole32.func('int32 __stdcall PropVariantClear(void *value)'),
    ask: koffi.proto('int32 __stdcall MixAsk(void *self, void *iid, _Out_ void **out)'),
    get: koffi.proto('int32 __stdcall MixGet(void *self, _Out_ void **out)'),
    at: koffi.proto('int32 __stdcall MixAt(void *self, int32 i, _Out_ void **out)'),
    endpoint: koffi.proto('int32 __stdcall MixEndpoint(void *self, int32 flow, int32 role, _Out_ void **out)'),
    endpoints: koffi.proto('int32 __stdcall MixEndpoints(void *self, int32 flow, uint32 states, _Out_ void **out)'),
    activate: koffi.proto('int32 __stdcall MixActivate(void *self, void *iid, uint32 ctx, void *params, _Out_ void **out)'),
    number: koffi.proto('int32 __stdcall MixNumber(void *self, _Out_ int32 *n)'),
    level: koffi.proto('int32 __stdcall MixLevel(void *self, _Out_ float *n)'),
    setLevel: koffi.proto('int32 __stdcall MixSetLevel(void *self, float n, void *context)'),
    setMute: koffi.proto('int32 __stdcall MixSetMute(void *self, int32 on, void *context)'),
    text: koffi.proto('int32 __stdcall MixTextOf(void *self, _Out_ MixText *text)'),
    value: koffi.proto('int32 __stdcall MixValue(void *self, void *key, void *value)'),
    use: koffi.proto('int32 __stdcall MixUse(void *self, str16 id, uint32 role)'),
    is: koffi.proto('int32 __stdcall MixIs(void *self)'),
    release: koffi.proto('uint32 __stdcall MixRelease(void *self)'),
    process: kernel32.func('intptr __stdcall OpenProcess(uint32 access, bool inherit, uint32 pid)'),
    file: kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr process, uint32 flags, void *name, _Inout_ uint32 *size)'),
    close: kernel32.func('bool __stdcall CloseHandle(intptr handle)'),
  };
  p.method = (obj, slot, proto) => koffi.decode(koffi.decode(koffi.decode(obj, 'void *'), slot * 8, 'void *'), p[proto]);
  return (api = p);
}

/** Runs fn with `get`, which asks for objects and lets go of all of them in the end, whatever happens. */
function within(fn) {
  if (!isWin) return null;
  const w = windows(), open = [];
  const get = (obj, slot, proto, ...args) => {
    const out = [null], hr = w.method(obj, slot, proto)(obj, ...args, out);
    if (hr < 0) throw new Error(`slot ${slot} failed (0x${(hr >>> 0).toString(16)})`);
    if (out[0]) open.push(out[0]);
    return out[0];
  };
  get.create = (clsid, iid) => {
    const out = [null], hr = w.create(guid(clsid), null, ALL, guid(iid), out);
    if (hr < 0) throw new Error(`reaching the sound failed (0x${(hr >>> 0).toString(16)})`);
    open.push(out[0]);
    return out[0];
  };
  get.call = (obj, slot, proto, ...args) => {
    const hr = w.method(obj, slot, proto)(obj, ...args);
    if (hr < 0) throw new Error(`slot ${slot} failed (0x${(hr >>> 0).toString(16)})`);
    return hr;
  };
  get.read = (obj, slot, proto) => {
    const out = [0];
    get.call(obj, slot, proto, out);
    return out[0];
  };
  try {
    return fn(get, w);
  } catch (e) {
    console.error('Sound:', e.message);
    return null;
  } finally {
    for (const o of open.reverse()) w.method(o, 2, 'release')(o);
  }
}
const devices = (get) => get.create(LIST, IID.list);

/** @returns 'spotify' for the process of C:\\…\\Spotify.exe, or '' */
function exeOf(pid) {
  if (!isWin || !pid) return '';
  const w = windows(), h = w.process(0x1000, false, pid);
  if (!h) return '';
  try {
    const name = Buffer.alloc(1040), size = [519];
    return w.file(h, 0, name, size) ? name.toString('utf16le', 0, size[0] * 2).split('\\').pop().replace(/\.exe$/i, '').toLowerCase() : '';
  } finally {
    w.close(h);
  }
}

// --- one program ----------------------------------------------------------------------------
/** Every session of the speakers in use: { pid, active, system, vol: the object that sets it }. */
function sessions(get) {
  const device = get(devices(get), 4, 'endpoint', OUT, 1), manager = get(device, 3, 'activate', guid(IID.sessions), ALL, null), all = get(manager, 5, 'get'), out = [];
  for (let i = 0, n = get.read(all, 3, 'number'); i < n; i++) {
    try {
      const s = get(all, 4, 'at', i), state = get.read(s, 3, 'number'), more = get(s, 0, 'ask', guid(IID.session)), vol = get(s, 0, 'ask', guid(IID.volume));
      if (state === 2) continue; // it has ended
      const system = windows().method(more, 15, 'is')(more) === 0;
      out.push({ pid: system ? 0 : get.read(more, 14, 'number'), active: state === ACTIVE, system, vol });
    } catch {} // one that closes just now
  }
  return out;
}

/** @param exeOf (pid) => 'spotify'  @returns [{ exe, level, muted, active }], each program once, or null */
function programs(exeOf) {
  return within((get) => {
    const by = new Map();
    for (const s of sessions(get)) {
      const exe = s.system ? 'system' : exeOf(s.pid);
      if (!exe) continue;
      const now = { exe, level: Math.round(get.read(s.vol, 4, 'level') * 100), muted: !!get.read(s.vol, 6, 'number'), active: s.active }, was = by.get(exe);
      // A browser has one for every page that ever made a sound: the one that can be heard speaks for all.
      by.set(exe, !was || (now.active && !was.active) ? now : { ...was, active: was.active || now.active });
    }
    return [...by.values()];
  });
}

/**
 * @param exes the programs that are meant  @param to { level } 0-100, { by }, or { mute }
 * @returns [{ exe, level, muted }] as they are now; empty when none of them makes a sound
 */
function setProgram(exes, exeOf, { level, by, mute }) {
  return within((get) => {
    const done = new Map();
    for (const s of sessions(get)) {
      const exe = s.system ? 'system' : exeOf(s.pid);
      if (!exes.includes(exe)) continue;
      let now = Math.round(get.read(s.vol, 4, 'level') * 100), muted = !!get.read(s.vol, 6, 'number');
      if (level !== undefined || by !== undefined) {
        now = Math.max(0, Math.min(100, level ?? now + by));
        get.call(s.vol, 3, 'setLevel', now / 100, null);
        if (now > 0 && muted && !(by < 0)) get.call(s.vol, 5, 'setMute', 0, null), (muted = false);
      }
      if (mute !== undefined) get.call(s.vol, 5, 'setMute', mute ? 1 : 0, null), (muted = mute);
      done.set(exe, { exe, level: now, muted });
    }
    return [...done.values()];
  });
}

// --- what goes on in the room ----------------------------------------------------------------------
/**
 * What can be heard from this PC just now, and which programs have a microphone open: that is a call, or dictation.
 * Only the names of the programs and how loud they are. No sound is read.
 * @returns { plays: [{ exe, peak: 0-1 }], listens: ['zoom'] } or null
 */
function around(exeOf) {
  return within((get) => {
    const plays = new Map(), listens = new Set(), list = devices(get);
    for (const s of sessions(get)) {
      const exe = s.active && !s.system && exeOf(s.pid);
      if (!exe || get.read(s.vol, 6, 'number')) continue;
      const peak = get.read(get(s.vol, 0, 'ask', guid(IID.meter)), 3, 'level') * get.read(s.vol, 4, 'level');
      plays.set(exe, Math.max(plays.get(exe) || 0, peak));
    }
    // A call may use another microphone than the usual one.
    const mics = get(list, 3, 'endpoints', IN, ACTIVE);
    for (let i = 0, n = get.read(mics, 3, 'number'); i < n; i++) {
      try {
        const all = get(get(get(mics, 4, 'at', i), 3, 'activate', guid(IID.sessions), ALL, null), 5, 'get');
        for (let k = 0, m = get.read(all, 3, 'number'); k < m; k++) {
          const s = get(all, 4, 'at', k);
          if (get.read(s, 3, 'number') !== ACTIVE) continue;
          const exe = exeOf(get.read(get(s, 0, 'ask', guid(IID.session)), 14, 'number'));
          if (exe) listens.add(exe);
        }
      } catch {} // one that is taken by a program for itself alone
    }
    return { plays: [...plays].map(([exe, peak]) => ({ exe, peak: Math.round(peak * 1000) / 1000 })), listens: [...listens] };
  });
}

// --- where it comes out ------------------------------------------------------------------------
const idOf = (get, device) => get.read(device, 5, 'text');
function nameOf(get, device) {
  const store = get(device, 4, 'at', 0), key = Buffer.concat([guid(NAME_KEY), Buffer.from([NAME_PID, 0, 0, 0])]), value = Buffer.alloc(24), w = windows();
  get.call(store, 5, 'value', key, value);
  const name = value.readUInt16LE(0) === 31 ? w.koffi.decode(value, 8, 'str16') : '';
  w.clear(value);
  return name || '';
}
/** What can play sound, or record it. @returns [{ id, name, on }] or null */
const things = (flow) => within((get) => {
  const list = devices(get), all = get(list, 3, 'endpoints', flow, ACTIVE);
  let now = '';
  try {
    now = idOf(get, get(list, 4, 'endpoint', flow, 1));
  } catch {} // there is none
  return Array.from({ length: get.read(all, 3, 'number') }, (_, i) => get(all, 4, 'at', i)).map((d) => ({ id: idOf(get, d), name: nameOf(get, d) })).map((d) => ({ ...d, on: d.id === now }));
});
const outputs = () => things(OUT);

/** From now on all sound comes out there. The settings of Windows do the same, by the same way. @returns whether it does */
function useOutput(id) {
  const done = within((get) => {
    const policy = get.create(POLICY, IID.policy);
    for (const role of [0, 1, 2]) get.call(policy, 13, 'use', id, role);
    return true;
  });
  return !!done && !!outputs()?.find((d) => d.id === id)?.on;
}

// --- the microphone ---------------------------------------------------------------------------------
/** @param mute true, false, or nothing to only look  @returns { muted } or null */
const mic = (mute) => within((get) => {
  const list = devices(get), all = [1, 2].map((role) => get(get(list, 4, 'endpoint', IN, role), 3, 'activate', guid(IID.endpoint), ALL, null)); // calls may have one of their own
  if (mute !== undefined) for (const vol of all) get.call(vol, 14, 'setMute', mute ? 1 : 0, null);
  return { muted: all.every((vol) => get.read(vol, 15, 'number')) };
});

module.exports = { exeOf, around, programs, setProgram, outputs, useOutput, mic };
