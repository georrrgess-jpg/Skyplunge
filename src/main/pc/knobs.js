'use strict';
// The small things of Windows that have no switch on a page: hidden files and file endings in the Explorer, how fast the
// mouse is, Caps Lock, and the printer with what waits for it. Each gives null where this PC can't do or tell it.
const { execFile } = require('child_process');

const isWin = process.platform === 'win32';
const run = (file, args, timeout = 8000) => new Promise((resolve) => execFile(file, args, { windowsHide: true, timeout, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? null : String(out))));
const powershell = (script, timeout) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], timeout);

const ADVANCED = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced';
const SHOWN = { hidden: { value: 'Hidden', on: 1, off: 2 }, endings: { value: 'HideFileExt', on: 0, off: 1 } };
/** Whether the Explorer shows hidden files, or the endings of names. @param want true, false, or nothing to only look  @returns true, false or null */
async function shown(what, want, { ask = run, refresh = powershell } = {}) {
  if (!isWin && ask === run) return null;
  const { value, on, off } = SHOWN[what];
  const read = async () => {
    const said = /REG_DWORD\s+0x([\da-f]+)/i.exec((await ask('reg.exe', ['query', ADVANCED, '/v', value])) || '')?.[1];
    if (said) return parseInt(said, 16) === on;
    // It is not there before somebody has changed it, and then both are hidden. When nothing can be read at all, nobody knows.
    return (await ask('reg.exe', ['query', ADVANCED])) === null ? null : false;
  };
  if (want === undefined) return read();
  if ((await ask('reg.exe', ['add', ADVANCED, '/v', value, '/t', 'REG_DWORD', '/d', String(want ? on : off), '/f'])) === null) return null;
  await refresh('foreach ($w in (New-Object -ComObject Shell.Application).Windows()) { try { $w.Refresh() } catch {} }'); // what is open looks again
  return read();
}

/** How fast the pointer goes, from 1 to 20 as Windows counts; 10 is what it comes with. @returns the speed as it is now, or null */
function mouseSpeed(to) {
  if (!isWin) return null;
  try {
    const user = require('koffi').load('user32.dll'), now = Buffer.alloc(4);
    if (to !== undefined && !user.func('int __stdcall SystemParametersInfoW(uint32 action, uint32 a, uintptr b, uint32 keep)')(0x71, 0, to, 3)) return null;
    return user.func('int __stdcall SystemParametersInfoW(uint32 action, uint32 a, void *out, uint32 keep)')(0x70, 0, now, 0) ? now.readInt32LE(0) : null;
  } catch {
    return null;
  }
}

/** @returns whether Caps Lock is on, or null */
async function capsLock() {
  const said = isWin ? (await powershell('Add-Type -AssemblyName System.Windows.Forms; [Windows.Forms.Control]::IsKeyLocked("CapsLock")', 4000))?.trim() : '';
  return /^true$/i.test(said) ? true : /^false$/i.test(said) ? false : null;
}

const PRINTER = `$p = Get-CimInstance Win32_Printer | ? { $_.Default } | Select-Object -First 1
if (-not $p) { 'none'; exit }
$j = @(Get-CimInstance Win32_PrintJob | ? { $_.Name.StartsWith($p.Name + ', ', 'OrdinalIgnoreCase') })
ConvertTo-Json -Compress @{ name = $p.Name; offline = [bool]$p.WorkOffline; state = [int]$p.PrinterStatus; error = [int]$p.DetectedErrorState; jobs = @($j | % { [string]$_.Document }) }`;
// The jobs of a printer are called "Its name, 12". Names have brackets in them, as in "Office [2nd floor]", so they are compared letter by letter and not as a pattern.
/** @returns { name, offline, error, jobs: the names of what waits } of the printer they use, 'none' without one, or null */
async function printer(ask = powershell) {
  if (!isWin && ask === powershell) return null;
  const out = (await ask(PRINTER, 8000))?.trim();
  if (!out || out === 'none') return out || null;
  try {
    const p = JSON.parse(out);
    return { name: String(p.name), offline: !!p.offline || p.state === 7, error: p.error, jobs: [p.jobs || []].flat().map(String) };
  } catch {
    return null;
  }
}
/** Takes what waits for that printer out of the line. @returns how many are left, or null */
async function unprint() {
  if (!isWin) return null;
  const out = (await powershell(`$p = Get-CimInstance Win32_Printer | ? { $_.Default } | Select-Object -First 1; $mine = { Get-CimInstance Win32_PrintJob | ? { $_.Name.StartsWith($p.Name + ', ', 'OrdinalIgnoreCase') } }; & $mine | Remove-CimInstance; Start-Sleep -Milliseconds 700; @(& $mine).Count`, 10000))?.trim();
  return /^\d+$/.test(out || '') ? Number(out) : null;
}

module.exports = { shown, mouseSpeed, capsLock, printer, unprint };
