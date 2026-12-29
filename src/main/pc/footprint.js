'use strict';
// On-demand accounting, without a poller. Windows charges private memory to
// processes. A pair of windows in one renderer is one entry, never two guesses.
const labels = { island: 'the bar', overlay: 'on-screen marks', capture: 'screen and voice', ring: 'the ring', home: 'Home' };
let api;
function windows(pid) {
  if (process.platform !== 'win32' || !['x64', 'arm64'].includes(process.arch)) return null;
  // PROCESS_MEMORY_COUNTERS_EX2 on 64-bit Windows. PrivateWorkingSetSize is
  // resident. PrivateUsage also includes pages that have left physical RAM.
  if (!api) {
    const k = require('koffi').load('kernel32.dll');
    api = {
      open: k.func('intptr __stdcall OpenProcess(uint32, int32, uint32)'),
      info: k.func('int32 __stdcall K32GetProcessMemoryInfo(intptr, void *, uint32)'),
      close: k.func('int32 __stdcall CloseHandle(intptr)'),
    };
  }
  const handle = api.open(0x410, 0, pid);
  if (!handle) return null;
  try {
    const b = Buffer.alloc(96);
    if (api.info(handle, b, b.length)) {
      const value = Number(b.readBigUInt64LE(80));
      return value > 0 ? value : null;
    }
  } finally { api.close(handle); }
  return null;
}
function sample(metrics, windowsByPid, read = windows) {
  const rows = [];
  for (const m of metrics) {
    if (rows.some(r => r.pid === m.pid)) continue;
    let resident;
    try { resident = read(m.pid); } catch {} // A tab can exit between the calls.
    const name = ({ Browser: 'the main app', GPU: 'graphics', Tab: 'a window', Utility: 'a helper' })[m.type] || 'a helper';
    const page = windowsByPid.get(m.pid);
    const known = { 'Network Service':'networking', 'Audio Service':'audio', 'Video Capture':'video capture', 'Bob’s file search':'file search', 'Bob’s photo search':'photos' };
    rows.push({ pid: m.pid, name: page || known[m.name] || name, resident, commit: m.memory?.privateBytes * 1024 });
  }
  const measure = rows.every(row => row.resident > 0) ? 'resident' : 'commit';
  if (!rows.length || rows.some(r => !Number.isFinite(r[measure]) || r[measure] < 0)) return null;
  rows.sort((a,b) => b[measure] - a[measure]);
  return { measure, bytes: rows.reduce((sum,r) => sum + r[measure],0), largest: rows.slice(0,3).map(r => ({ name:r.name, bytes:r[measure] })) };
}
function current(app, BrowserWindow) {
  const names = new Map();
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed() || win.webContents.isDestroyed()) continue;
    const id = win.webContents.getOSProcessId();
    const key = /^bob:\/\/(?:window|app)\/([\w-]+)\.html/.exec(win.webContents.getURL())?.[1];
    const name = labels[key] || 'a window';
    names.set(id, names.has(id) ? names.get(id) + ' and ' + name : name);
  }
  return sample(app.getAppMetrics(), names);
}
function answer(report) {
  if (!report) return 'I couldn’t read all my Windows memory counters just now.';
  const mb = value => Math.round(value / 1e6).toLocaleString('en-US') + ' MB';
  const top = report.largest.map(r => r.name + ' (' + mb(r.bytes) + ')');
  const said = new Intl.ListFormat('en').format(top);
  return report.measure === 'resident'
    ? 'I’m using ' + mb(report.bytes) + ' of private RAM. The biggest parts are ' + said + '.'
    : 'Windows reports ' + mb(report.bytes) + ' of private committed memory, including paged-out memory. The biggest parts are ' + said + '.';
}
module.exports = { current, sample, answer };
