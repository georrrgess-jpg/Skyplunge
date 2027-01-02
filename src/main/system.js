'use strict';
// How loud the PC is and how bright its screen: exact levels, which no key can set.
// Each of these gives false where this PC can't do it, so that the caller can go another way.
const { execFile } = require('child_process');

const isWin = process.platform === 'win32';
const ALL = 23; // CLSCTX_ALL
const VOLUME = { SetScalar: 7, GetScalar: 9, SetMute: 14, GetMute: 15 }; // slots of IAudioEndpointVolume

function guid(s) {
  const h = s.replace(/-/g, ''), b = Buffer.alloc(16);
  b.writeUInt32LE(parseInt(h.slice(0, 8), 16), 0);
  b.writeUInt16LE(parseInt(h.slice(8, 12), 16), 4);
  b.writeUInt16LE(parseInt(h.slice(12, 16), 16), 6);
  Buffer.from(h.slice(16), 'hex').copy(b, 8);
  return b;
}

let audio = null;
/** The parts of Windows' own sound interface that are needed here, loaded the first time. */
function sound() {
  if (audio) return audio;
  const koffi = require('koffi');
  const ole32 = koffi.load('ole32.dll');
  const p = {
    create: ole32.func('int32 __stdcall CoCreateInstance(void *clsid, void *outer, uint32 ctx, void *iid, _Out_ void **out)'),
    init: ole32.func('int32 __stdcall CoInitializeEx(void *r, uint32 flags)'),
    endpoint: koffi.proto('int32 __stdcall SndEndpoint(void *self, int32 flow, int32 role, _Out_ void **device)'),
    activate: koffi.proto('int32 __stdcall SndActivate(void *self, void *iid, uint32 ctx, void *params, _Out_ void **out)'),
    setLevel: koffi.proto('int32 __stdcall SndSetLevel(void *self, float level, void *context)'),
    getLevel: koffi.proto('int32 __stdcall SndGetLevel(void *self, _Out_ float *level)'),
    setMute: koffi.proto('int32 __stdcall SndSetMute(void *self, int32 on, void *context)'),
    getMute: koffi.proto('int32 __stdcall SndGetMute(void *self, _Out_ int32 *on)'),
    release: koffi.proto('uint32 __stdcall SndRelease(void *self)'),
  };
  p.method = (obj, slot, proto) => koffi.decode(koffi.decode(koffi.decode(obj, 'void *'), slot * 8, 'void *'), proto);
  p.init(null, 2); // Electron has done this already; then it changes nothing
  return (audio = p);
}

const must = (hr, what) => {
  if (hr < 0) throw new Error(`${what} failed (0x${(hr >>> 0).toString(16)})`);
};

/** Calls fn with the volume control of the speakers in use now: they change when headphones go in. @param flow 1 for the microphone instead */
function speakers(fn, flow = 0) {
  const s = sound(), open = [];
  const get = (call, what) => {
    const out = [null];
    must(call(out), what);
    open.push(out[0]);
    return out[0];
  };
  try {
    const list = get((o) => s.create(guid('BCDE0395-E52F-467C-8E3D-C4579291692E'), null, ALL, guid('A95664D2-9614-4F35-A746-DE8DB63617E6'), o), 'finding the speakers');
    const device = get((o) => s.method(list, 4, s.endpoint)(list, flow, flow ? 0 : 1, o), 'finding the speakers');
    const volume = get((o) => s.method(device, 3, s.activate)(device, guid('5CDF2C82-841E-4546-9722-0CF74078229A'), ALL, null, o), 'reaching the volume');
    return fn((slot, proto, ...args) => must(s.method(volume, slot, s[proto])(volume, ...args), 'setting the volume'));
  } finally {
    for (const o of open.reverse()) if (o) s.method(o, 2, s.release)(o);
  }
}

const quietly = (fn) => {
  if (!isWin) return false;
  try {
    return fn();
  } catch (e) {
    console.error('Volume:', e.message);
    return false;
  }
};

/** Sets the volume to 0-100 and makes sure it can be heard. */
const setVolume = (percent) => quietly(() => speakers((call) => {
  call(VOLUME.SetScalar, 'setLevel', Math.max(0, Math.min(100, percent)) / 100, null);
  if (percent > 0) call(VOLUME.SetMute, 'setMute', 0, null);
  return true;
}));

/** Really off or on. The mute key only turns it over, which is wrong half of the time. */
const setMuted = (on) => quietly(() => speakers((call) => (call(VOLUME.SetMute, 'setMute', on ? 1 : 0, null), true)));

/** @param flow 1 for the microphone that Windows prefers  @returns { level, muted } or false */
const getVolume = (flow = 0) => quietly(() => speakers((call) => {
  const level = [0], muted = [0];
  call(VOLUME.GetScalar, 'getLevel', level);
  call(VOLUME.GetMute, 'getMute', muted);
  return { level: Math.round(level[0] * 100), muted: !!muted[0] };
}, flow));

/**
 * Makes a built-in screen brighter or dimmer. Most separate monitors don't take this from Windows.
 * @param to { level } 0-100, or { by } for that much more or less
 *   `was` is written into it: how bright it was before
 * @returns the new level, or false
 */
function setBrightness(wish) {
  const { level, by } = wish;
  if (!isWin) return Promise.resolve(false);
  const wanted = level === undefined ? `$now + (${Math.round(by)})` : String(Math.round(level)), least = level === undefined ? 5 : 0; // "a bit darker" never ends in the dark
  const script = `$ErrorActionPreference='Stop'; $now = (Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness; $to = [Math]::Max(${least}, [Math]::Min(100, ${wanted})); Get-CimInstance -Namespace root/WMI -ClassName WmiMonitorBrightnessMethods | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]0; Brightness = [byte]$to } | Out-Null; "$to $now"`;
  return new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 6000 }, (err, out) => {
    const m = !err && /^(\d+) (\d+)/.exec(out.trim());
    if (m) wish.was = Number(m[2]);
    resolve(m ? Number(m[1]) : false);
  }));
}

/** As Windows+L does, which cannot be pressed by a program. @returns whether it was done */
function lock() {
  try {
    return isWin && !!require('koffi').load('user32.dll').func('bool __stdcall LockWorkStation()')();
  } catch {
    return false;
  }
}

/** @returns { level, charging, minutes } or { none: true }, or null when it can't be told */
function battery() {
  if (!isWin) return null;
  try {
    const raw = Buffer.alloc(12);
    if (!require('koffi').load('kernel32.dll').func('bool __stdcall GetSystemPowerStatus(void *status)')(raw)) return null;
    return charge(raw);
  } catch {
    return null;
  }
}
/** SYSTEM_POWER_STATUS: on mains, flags, percent, and the seconds left in four bytes; 255 and -1 mean unknown. */
function charge(raw) {
  const [mains, flag, level] = raw, left = raw.readInt32LE(4);
  if (flag !== 255 && flag & 128) return { none: true };
  return level > 100 ? null : { level, charging: mains === 1 && level < 100, minutes: left > 0 ? Math.round(left / 60) : 0 };
}

/**
 * Without /f, and with /t 0, as any other time makes Windows close programs by force: like this one with unsaved work can still ask.
 * @param kind 'off', 'restart', 'leave' (sign out) or 'sleep' @returns whether Windows took it
 */
function setPower(kind) {
  if (!isWin) return Promise.resolve(false);
  if (kind !== 'sleep') return new Promise((resolve) => execFile('shutdown.exe', kind === 'leave' ? ['/l'] : [kind === 'restart' ? '/r' : '/s', '/t', '0'], { windowsHide: true, timeout: 10000 }, (err) => resolve(!err)));
  return new Promise((resolve) => {
    try {
      // Sleep and not hibernate; it only comes back when the PC wakes up.
      require('koffi').load('powrprof.dll').func('bool __stdcall SetSuspendState(bool hibernate, bool force, bool noWake)').async(false, false, false, (err, ok) => resolve(!err && !!ok));
    } catch {
      resolve(false);
    }
  });
}

const THEME = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize';
/** @returns whether dark mode is on, or null when Windows does not say */
const isDark = () => new Promise((resolve) => (isWin ? execFile('reg.exe', ['query', THEME, '/v', 'AppsUseLightTheme'], { windowsHide: true, timeout: 3000 }, (err, out) => resolve(/0x([01])\b/.exec(err ? '' : out)?.[1] ? /0x0\b/.test(out) : null)) : resolve(null)));
/** The colours of Windows and of the programs that go by them. @returns whether it was done */
async function setDark(on) {
  if (!isWin) return false;
  const key = THEME;
  const set = (name) => new Promise((resolve) => execFile('reg.exe', ['add', key, '/v', name, '/t', 'REG_DWORD', '/d', on ? '0' : '1', '/f'], { windowsHide: true, timeout: 5000 }, (err) => resolve(!err)));
  if (!(await set('AppsUseLightTheme')) || !(await set('SystemUsesLightTheme'))) return false;
  try {
    // What is open looks again when it is told to.
    require('koffi').load('user32.dll').func('intptr __stdcall SendMessageTimeoutW(intptr hwnd, uint32 msg, uintptr w, str16 l, uint32 flags, uint32 ms, void *result)').async(0xffff, 0x1a, 0, 'ImmersiveColorSet', 2, 1000, null, () => {});
  } catch {}
  return true;
}

module.exports = { power: setPower, isDark, setDark, setVolume, setMuted, getVolume, setBrightness, lock, battery, charge };
