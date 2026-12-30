'use strict';
// The switches and the state of the PC that Windows keeps in other places: Bluetooth and Wi-Fi, night light,
// the screen, how full and how busy it is. Each gives null where this PC can't do or tell it.
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');

const isWin = process.platform === 'win32';
const GB = 2 ** 30;

const run = (file, args, timeout = 8000) => new Promise((resolve) => execFile(file, args, { windowsHide: true, timeout, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? null : String(out))));
const powershell = (script, timeout) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout);

// --- Bluetooth and Wi-Fi ------------------------------------------------------------------------
// The same switch as in the quick settings of Windows. Its interface is made for programs of the Store, so PowerShell calls it.
const RADIO = (kind, on) => `$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$as = ([System.WindowsRuntimeSystemExtensions].GetMethods() | ? { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Get-Now($op, $type) { $t = $as.MakeGenericMethod($type).Invoke($null, @($op)); if (-not $t.Wait(6000)) { throw 'slow' }; $t.Result }
[Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Radios.RadioAccessStatus,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
[Windows.Devices.Radios.RadioState,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null
Get-Now ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null
$all = @(Get-Now ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]) | ? { $_.Kind -eq '${kind}' })
if ($all.Count -eq 0) { 'none'; exit }
${on === undefined ? '' : `foreach ($r in $all) { Get-Now ($r.SetStateAsync('${on ? 'On' : 'Off'}')) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null }
`}if (@($all | ? { $_.State -eq 'On' }).Count) { 'on' } else { 'off' }`;
/** @param kind 'Bluetooth' or 'WiFi'  @param on true, false, or nothing to only look  @returns 'on', 'off', 'none' or null */
async function radio(kind, on) {
  if (!isWin) return null;
  const said = (await powershell(RADIO(kind, on), 15000))?.trim().split(/\s+/).at(-1);
  return ['on', 'off', 'none'].includes(said) ? said : null;
}

// --- night light ----------------------------------------------------------------------------------
const NIGHT = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CloudStore\\Store\\DefaultAccount\\Current\\default$windows.data.bluelightreduction.bluelightreductionstate\\windows.data.bluelightreduction.bluelightreductionstate';
/**
 * What Windows keeps about the night light, turned on or off. Nobody has written down how it is built, so
 * this touches only the two shapes that are known: one byte says which it is, and "on" is two bytes longer.
 * @returns { on, next: the bytes for `want`, or null when it is so already }, or null for any other shape
 */
function nightState(data, want) {
  const mark = data[18], on = mark === 0x15;
  if (data.length < 41 || data.length > 44 || (mark !== 0x15 && mark !== 0x13) || (on && data[23] !== 0x10)) return null;
  if (want === undefined || on === want) return { on, next: null };
  const next = want ? Buffer.concat([data.subarray(0, 23), Buffer.from([0x10, 0x00]), data.subarray(23)]) : Buffer.concat([data.subarray(0, 23), data.subarray(25)]);
  next[18] = want ? 0x15 : 0x13;
  // A time that has to be newer than the last one, or Windows takes no notice.
  for (let i = 10; i < 15; i++) {
    if (next[i] === 0xff) continue;
    next[i]++;
    break;
  }
  return { on, next };
}
/** @returns 'on' or 'off' as it is now, or null */
async function night(want) {
  if (!isWin) return null;
  const read = async () => {
    const hex = /REG_BINARY\s+([0-9A-F]+)/i.exec((await run('reg.exe', ['query', NIGHT, '/v', 'Data'])) || '')?.[1];
    return hex ? Buffer.from(hex, 'hex') : null;
  };
  const data = await read(), got = data && nightState(data, want);
  if (!got) return null;
  if (!got.next) return got.on ? 'on' : 'off';
  if ((await run('reg.exe', ['add', NIGHT, '/v', 'Data', '/t', 'REG_BINARY', '/d', got.next.toString('hex'), '/f'])) === null) return null;
  const now = await read(), is = now && nightState(now);
  return is && is.on === want ? (want ? 'on' : 'off') : null;
}

// --- the screen ---------------------------------------------------------------------------------------
/** The screens go dark until the mouse or a key is touched. @returns whether Windows was told */
function screenOff() {
  if (!isWin) return false;
  try {
    require('koffi').load('user32.dll').func('intptr __stdcall SendMessageTimeoutW(intptr hwnd, uint32 msg, uintptr w, intptr l, uint32 flags, uint32 ms, void *result)').async(0xffff, 0x112, 0xf170, 2, 2, 1000, null, () => {});
    return true;
  } catch {
    return false;
  }
}

// --- the Recycle Bin -----------------------------------------------------------------------------------
/** @returns { count, size } or null */
function bin() {
  if (!isWin) return null;
  try {
    const info = Buffer.alloc(24);
    info.writeUInt32LE(24, 0);
    if (require('koffi').load('shell32.dll').func('int32 __stdcall SHQueryRecycleBinW(str16 root, void *info)')(null, info) < 0) return null;
    return { size: Number(info.readBigInt64LE(8)), count: Number(info.readBigInt64LE(16)) };
  } catch {
    return null;
  }
}
/** Without Windows' own question: he has asked already. @returns whether it is empty now */
function emptyBin() {
  if (!isWin) return Promise.resolve(false);
  return new Promise((resolve) => {
    try {
      require('koffi').load('shell32.dll').func('int32 __stdcall SHEmptyRecycleBinW(intptr hwnd, str16 root, uint32 flags)').async(0, null, 7, (err) => resolve(!err && bin()?.count === 0));
    } catch {
      resolve(false);
    }
  });
}

// --- what is plugged in ---------------------------------------------------------------------------------
/** USB sticks and disks. @returns [{ drive: 'E', name }] or null */
async function sticks() {
  if (!isWin) return null;
  const out = await powershell("Get-Disk | ? { $_.BusType -eq 'USB' } | Get-Partition | ? { $_.DriveLetter } | Get-Volume | % { \"$($_.DriveLetter)|$($_.FileSystemLabel)\" }; exit 0", 12000);
  return out === null ? null : readSticks(out);
}
const readSticks = (out) => out.split(/\r?\n/).map((l) => /^([A-Z])\|(.*)$/i.exec(l.trim())).filter((m) => m && `${m[1].toUpperCase()}:` !== (process.env.SystemDrive || 'C:')).map((m) => ({ drive: m[1].toUpperCase(), name: m[2].trim() }));
/** As with "Eject" in Explorer. @returns whether it is gone, which it is not while something on it is open */
async function eject(drive) {
  if (!isWin || !/^[A-Z]$/.test(drive)) return false;
  const out = await powershell(`(New-Object -ComObject Shell.Application).Namespace(17).ParseName('${drive}:').InvokeVerb('Eject'); for ($i = 0; $i -lt 24 -and (Test-Path '${drive}:\\'); $i++) { Start-Sleep -Milliseconds 250 }; if (Test-Path '${drive}:\\') { 'there' } else { 'gone' }`, 12000);
  return /gone/.test(out || '');
}

// --- how full, how busy -----------------------------------------------------------------------------------
const LETTERS = [...'CDEFGHIJKLMNOPQRSTUVWXYZ'], AFAR = 4;
/** The letters that Windows has given out, and which of them are folders on another computer. Nothing is read from the drives for that. */
function letters() {
  try {
    const k = require('koffi').load('kernel32.dll'), mask = k.func('uint32 __stdcall GetLogicalDrives()')(), kind = k.func('uint32 __stdcall GetDriveTypeW(str16 root)');
    return LETTERS.filter((d) => mask & (1 << (d.charCodeAt(0) - 65))).map((d) => ({ d, afar: kind(`${d}:\\`) === AFAR }));
  } catch {
    return LETTERS.map((d) => ({ d }));
  }
}
/** @returns [{ drive: 'C', free, size }] in bytes, of the drives that are there */
async function drives(only = '', { there = isWin ? letters : () => [{ d: '' }], statfs = fs.promises.statfs, patience = 2500 } = {}) {
  const look = (d) => {
    const root = d ? `${d}:\\` : '/';
    let late;
    return Promise.race([statfs(root).then((s) => ({ drive: root[0], free: s.bavail * s.bsize, size: s.blocks * s.bsize }), () => null), new Promise((r) => (late = setTimeout(r, patience, null)))]).finally(() => clearTimeout(late));
  };
  const all = there().filter(({ d }) => !d || !only || d === only), out = await Promise.all(all.filter((x) => !x.afar).map(({ d }) => look(d)));
  // A computer that is switched off lets one wait, so one after the other, and no more once one did not answer.
  for (const { d } of all.filter((x) => x.afar)) {
    const began = performance.now();
    out.push(await look(d));
    if (performance.now() - began >= patience - 50) break;
  }
  return out.filter((d) => d && d.size > GB); // no empty card readers
}

const load = () => os.cpus().reduce((a, c) => ({ idle: a.idle + c.times.idle, all: a.all + Object.values(c.times).reduce((x, y) => x + y) }), { idle: 0, all: 0 });
let was = null;
/** How busy the processor has been since the last time this was asked, in percent. */
function busy() {
  const now = load(), part = was && now.all > was.all ? 1 - (now.idle - was.idle) / (now.all - was.all) : 0;
  was = now;
  return Math.round(Math.max(0, Math.min(1, part)) * 100);
}
const memory = () => ({ used: os.totalmem() - os.freemem(), size: os.totalmem() });
const uptime = () => os.uptime();
const processors = () => os.cpus().length || 1;

const SPECS = [['graphics', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}', 'DriverDesc'], ['maker', 'HKLM\\HARDWARE\\DESCRIPTION\\System\\BIOS', 'SystemManufacturer'], ['model', 'HKLM\\HARDWARE\\DESCRIPTION\\System\\BIOS', 'SystemProductName'], ['shown', 'HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', 'DisplayVersion']];
/** What is in this PC. @returns { windows, processor, graphics, model } or null */
async function specs() {
  if (!isWin) return null;
  const got = {};
  await Promise.all(SPECS.map(async ([what, key, value]) => (got[what] = values(await run('reg.exe', ['query', key, '/v', value, ...(what === 'graphics' ? ['/s'] : [])])))));
  return tidySpecs({ ...got, windows: os.version(), processor: os.cpus()[0]?.model || '' });
}
const values = (out) => [...String(out || '').matchAll(/REG_SZ\s+(.+?)\s*$/gm)].map((m) => m[1]);
/** Of several graphics cards the one that is not part of the processor; and no name that a maker has left as it was. */
function tidySpecs({ graphics = [], maker = [], model = [], shown = [], windows, processor }) {
  const real = graphics.filter((g) => !/basic|remote|virtual|mirror|displaylink|parsec/i.test(g)), empty = /^(?:to be filled|system (?:product|manufacturer)|default string|not applicable|o\.?e\.?m|all series|none)/i;
  const name = [maker[0], model[0]].map((x) => (empty.test(x || '') ? '' : (x || '').replace(/,? (?:inc|corp|corporation|co|ltd)\b\.?.*$/i, '')));
  return {
    windows: [windows, shown[0]].filter(Boolean).join(' '),
    processor: processor.replace(/\((?:R|TM)\)/gi, '').replace(/ ?(?:CPU )?@.*$| \d+-Core Processor.*$/i, '').replace(/\s+/g, ' ').trim(),
    graphics: (real.find((g) => /nvidia|radeon rx|radeon pro|arc/i.test(g)) || real[0] || '').replace(/\((?:R|TM)\)/gi, '').trim(),
    model: name[1] ? (name[1].toLowerCase().startsWith(name[0].toLowerCase()) ? name[1] : name.join(' ')).trim() : '',
  };
}

const LOOK_MS = 900;
/** The programs that take the most, each with all its processes together. @returns [{ exe, name, bytes, cpu: percent }] or null */
async function heavy() {
  if (!isWin) return null;
  // Going through all programs takes a busy PC a second and more, so each has a time of its own between its two looks.
  const out = await powershell(`$t = [Diagnostics.Stopwatch]::StartNew(); $a = @{}; Get-Process | % { $a[$_.Id] = @($_.CPU, $t.ElapsedMilliseconds) }; Start-Sleep -Milliseconds ${LOOK_MS}
Get-Process | ? { $_.Id -ne 0 } | % { $d = 0; $c = $_.CPU; $w = $a[$_.Id]; if ($c -and $w) { $d = [math]::Max(0, ($c - $w[0]) * 1000 * ${LOOK_MS} / ($t.ElapsedMilliseconds - $w[1])) }; "$($_.ProcessName)|$($_.WorkingSet64)|$([math]::Round($d))|$($_.Description)" }`, 9000);
  return out && weigh(out, processors());
}
function weigh(out, cores = 1, ms = LOOK_MS) {
  const by = new Map();
  for (const l of out.split(/\r?\n/)) {
    const [exe, bytes, spent, ...name] = l.split('|');
    if (!bytes || /^(?:Memory Compression|Idle|_Total)$/i.test(exe)) continue;
    const p = by.get(exe) || { exe: exe.toLowerCase(), name: '', bytes: 0, spent: 0 };
    by.set(exe, { ...p, name: p.name || name.join('|').trim(), bytes: p.bytes + Number(bytes), spent: p.spent + (Number(spent) || 0) });
  }
  return [...by.values()].map(({ spent, ...p }) => ({ ...p, cpu: Math.min(100, Math.round((spent / ms / cores) * 100)) }));
}

// --- the network ---------------------------------------------------------------------------------------------
/** @returns { name, signal, speed } of the Wi-Fi, { name } of another network, or null */
async function network() {
  if (!isWin) return null;
  const [wlan, profile] = await Promise.all([run('netsh.exe', ['wlan', 'show', 'interfaces']), powershell("Get-NetConnectionProfile | ? { $_.IPv4Connectivity -eq 'Internet' -or $_.IPv6Connectivity -eq 'Internet' } | % { \"$($_.Name)|$($_.InterfaceAlias)\" }", 6000)]);
  return wifi(wlan || '') || joined(profile || '');
}
/** "SSID" is called so in every language of Windows, and the signal is the only percentage there. */
function wifi(out) {
  const name = /^\s*SSID\s*:\s*(.+?)\s*$/m.exec(out)?.[1];
  return name ? { name, signal: Number(/:\s*(\d{1,3})\s*%/.exec(out)?.[1]) || 0, wireless: true } : null;
}
function joined(out) {
  const [name, by] = (out.split(/\r?\n/).find(Boolean) || '').split('|');
  return name ? { name: name.trim(), signal: 0, wireless: /wi-?fi|wlan|wireless/i.test(by || '') } : null;
}
/** The address of this PC in its own network. */
function address() {
  const all = Object.entries(os.networkInterfaces()).filter(([n]) => !/vethernet|virtual|vmware|vbox|docker|loopback|tailscale|wsl/i.test(n)).flatMap(([, list]) => list || []);
  return all.find((a) => a.family === 'IPv4' && !a.internal && !/^169\.254\./.test(a.address))?.address || '';
}

/** Takes back a shutdown that Windows or another program has planned. @returns whether there was one */
const abort = async () => isWin && (await run('shutdown.exe', ['/a'])) !== null;

module.exports = { ...require('./knobs'), abort, radio, night, nightState, screenOff, bin, emptyBin, sticks, readSticks, eject, drives, busy, memory, uptime, heavy, weigh, specs, tidySpecs, network, wifi, joined, address, GB };
