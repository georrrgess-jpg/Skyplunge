'use strict';
// Optional only: node test/here-live.js --owned [excel word chrome pdf code]
// Explicitly owned instances. No desktop screenshots, foreground queries,
// global input, model, personal documents, browser history or saved output.
const { home } = require('./own-home');
const path = require('node:path');
const fs = require('node:fs');
const { spawn, execFileSync } = require('node:child_process');
const { setTimeout: sleep } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const { randomUUID } = require('node:crypto');
const { controls, unique, linesOf, sample, locate, excel } = require('../src/main/here/ground');

if (process.platform !== 'win32' || process.argv[2] !== '--owned') {
  console.log('Optional Windows check. Run node test/here-live.js --owned');
  return;
}
const koffi = require('koffi'), user32 = koffi.load('user32.dll');
user32.func('bool __stdcall SetProcessDpiAwarenessContext(intptr context)')(-4);
const nextWindow = user32.func('intptr __stdcall FindWindowExW(intptr parent, intptr after, str16 cls, str16 caption)');
const raw = require('../src/main/input/win32');
const { Uia } = require('../src/main/uia');
const { Recogniser } = require('../src/main/ocr/recogniser');
const { Com } = require('../src/main/office/com');
const { JOBS } = require('../src/main/office/excel');
const { read } = require('../src/main/translation/target');
const careful = require('../src/main/ocr/careful');
const uia = new Uia({ slow: true }), reader = new Recogniser();
const dir = fs.mkdtempSync(path.join(home, 'here-')), token = 'BobHere' + randomUUID().slice(0, 8);
let failures = 0;

function check(label, ok, details = '') {
  console.log(ok ? 'PASS' : 'FAIL', label, details);
  if (!ok) failures++;
  return !!ok;
}
function guard(test) { if (!test) throw Error('ownership or document identity changed'); }
async function wait(fn, ms = 4000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(40)) {
    const value = await fn();
    if (value) return value;
  }
}
const time = () => performance.now();
const elapsed = (t) => (time() - t).toFixed(1) + ' ms';
const ids = (name) => execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
  '(Get-Process -Name ' + name + ' -ErrorAction SilentlyContinue).Id; exit 0'],
{ encoding: 'utf8', windowsHide: true }).trim().split(/\s+/).map(Number).filter(Boolean);

function owned(hwnd, pid, matches) {
  guard(pid && hwnd && raw.pidOf(hwnd) === pid);
  const title = raw.titleOf(hwnd);
  guard(title && matches(title));
  const verify = () => guard(raw.pidOf(hwnd) === pid && raw.titleOf(hwnd) === title);
  const area = () => { verify(); return raw.frame(hwnd); };
  return { area, verify, async picture() {
    const a = area();
    const shot = await uia.picture(hwnd, Math.floor(Math.min(a.w, 3000, 3000 * a.w / a.h)), a, { pid, title });
    verify();
    guard(shot?.bits?.length === shot?.w * shot?.h * 4);
    return shot;
  }, async labels(pageOnly) {
    const a = area();
    const list = await uia.ask({ kind: 'outline', hwnd, popups: [], privacy: true, subjects: true, most: 2000, pageOnly }, 2500);
    verify();
    return unique(controls(list, a));
  } };
}
const label = 'Orchid meadow';
async function ocr(win) {
  const shot = await win.picture();
  const lines = await read({ agent: { reader } }, shot, new AbortController().signal);
  const items = unique(linesOf(lines, shot, shot.area));
  const entry = [...items.values()].find((r) => r.name.includes(label));
  return entry && { box: entry.box, patch: sample(shot, entry.box) };
}

async function office(kind) {
  const sheet = kind === 'excel', exe = sheet ? 'EXCEL' : 'WINWORD';
  const com = new Com(), prog = (sheet ? 'Excel' : 'Word') + '.Application', collection = sheet ? 'Workbooks' : 'Documents';
  // Never use a running instance or dispatch by document name.
  const before = ids(exe);
  if (!com.clsid(prog) || (!sheet && before.length)) return console.log('SKIP', kind, 'missing or already running');
  let app, doc, win, pid, id, initial;
  const sole = () => pid && raw.pidOf(id) === pid && app.get(collection + '.Count') === 1;
  try {
    const fresh = com.start(prog), processes = ids(exe).filter((n) => !before.includes(n));
    if (sheet && raw.pidOf(fresh.get('Hwnd')) !== processes[0]) return console.log('SKIP Excel could not isolate');
    if (processes.length !== 1 || fresh.get('Visible') || fresh.get(collection + '.Count') !== 0) return console.log('SKIP', kind, 'not an isolated empty instance');
    pid = processes[0];
    console.log(kind, 'owned pid', pid);
    app = fresh;
    app.set('DisplayAlerts', sheet ? false : 0);
    doc = app.get(collection).get('Add');
    win = app.get('ActiveWindow');
    id = win.get('Hwnd');
    guard(sole());
    win.set('Caption', token);
    if (sheet) {
      const cells = doc.get('ActiveSheet');
      cells.get('Range', 'B8').set('Value2', 23);
      cells.get('Range', 'C8').set('Value2', 19);
      const total = cells.get('Range', 'D8');
      total.set('Formula', '=B8+C8');
      total.get('Select');
    } else {
      const range = doc.get('Content');
      range.set('Text', ['Synthetic exercise', 'Bridge', 'Hill', 'Sea', 'River', label, ...Array(80).fill('Another practice line')].join('\r'));
      doc.get('Content.Font').set('Size', 16);
      doc.get('Range', 0, 0).get('Select');
    }
    app.set('Visible', true);
    await sleep(700);
    guard(sole());
    const view = owned(id, pid, (s) => s.includes(token));
    initial = { state: win.get('WindowState') };
    if (initial.state !== (sheet ? -4143 : 0)) win.set('WindowState', sheet ? -4143 : 0);
    initial.width = win.get('Width');
    await sleep(300);
    const width = initial.width > 700 ? initial.width - 78 : initial.width + 78;
    if (sheet) {
      const scan = (refs) => {
        guard(sole());
        const native = com.behind(id, 'EXCEL7');
        const data = JOBS.here({ win: native }, { subjects: { hwnd: id, cells: refs, scale: raw.windowInfo(id).scale } });
        return unique(excel(data.items, view.area()));
      };
      const start = time(), first = scan(), d = [...first.values()].find((r) => r.ref === 'D8');
      if (!check('Excel formula and both inputs', d?.name === 'D8 =B8+C8 shows 42' && first.size === 3, elapsed(start) + ', count ' + first.size)) return;
      for (const [prop, value, valid] of [['ScrollRow', 4, (r) => r && r.y < d.y], ['Width', width, (r) => !!r], ['Zoom', 125, (r) => r?.w > d.w], ['ScrollRow', 14, (r) => !r]]) {
        guard(sole());
        win.set(prop, value);
        const t = time(), found = scan(['D8']).get(d.key);
        check('Excel ' + prop + ' ' + value, valid(found), elapsed(t));
      }
    } else {
      const start = time(), first = await ocr(view);
      if (!check('Word OCR + usable sample', first?.patch, elapsed(start))) return;
      guard(sole());
      win.get('SmallScroll', 2);
      let t = time();
      const scroll = await wait(async () => {
        const box = locate(await view.picture(), first.patch);
        return box && box.y < first.box.y && box;
      }, 700);
      check('Word scroll rebind', scroll, elapsed(t));
      guard(sole());
      win.set('Width', width);
      t = time();
      const resize = await wait(async () => locate(await view.picture(), first.patch), 700);
      check('Word resize rebind', resize, elapsed(t));
      const again = await ocr(view);
      check('Word independent OCR confirms the resized location', again && resize && Math.abs(again.box.y - resize.y) < 3);
    }
  } finally {
    if (app) {
      if (initial && com.tidy(sole)) com.tidy(() => {
        if (initial.width) win.set('Width', initial.width);
        win.set('WindowState', initial.state);
      });
      // Close only the object returned by Add. Never quit with another document.
      if (doc) com.tidy(() => doc.get('Close', sheet ? false : 0));
      if (com.tidy(() => app.get(collection + '.Count')) === 0) {
        app.get('Quit');
        console.log('Closed', kind);
      } else console.log('SKIP closing instance because another document may be open');
    }
    com.release();
  }
}

async function makePdf() {
  const { PDFDocument } = require('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.setTitle(token);
  for (const words of [label, 'Jasmine field']) {
    const page = pdf.addPage([500, 700]);
    page.drawText(words, { size: 22, x: 65, y: 565 });
    page.drawText('A synthetic example', { size: 18, x: 65, y: 480 });
  }
  // The Windows reader can retain its input handle until it shuts down.
  const file = path.join(dir, token + '-' + randomUUID() + '.pdf');
  fs.writeFileSync(file, await pdf.save());
  return file;
}
async function pdf() {
  const file = await makePdf();
  for (const page of [1, 2]) {
    const t = time(), got = await reader.read({ file, page, plain: true });
    const rows = unique(linesOf(got.lines, got, { x: 0, y: 0, w: got.w, h: got.h }));
    check('Windows PDF page ' + page, [...rows.values()].some((r) => r.name.includes(page === 1 ? label : 'Jasmine field')), elapsed(t));
  }
}
// A private debugging pipe belongs to this process alone. No listening
// port, existing profile, OS input, or browser-wide automation service.
async function chrome() {
  const exe = path.join(process.env.ProgramFiles, 'Google/Chrome/Application/chrome.exe');
  if (!fs.existsSync(exe)) return console.log('SKIP Chrome not installed');
  const file = path.join(dir, token + '.html');
  fs.writeFileSync(file, '<title>' + token + '</title><style>body{height:2400px;margin:0;padding-top:260px}button{display:block;margin:auto;font:22px Arial}</style><button>' + label + '</button>');
  const child = spawn(exe, ['--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-sync', '--disable-background-networking',
    '--disable-component-update', '--disable-breakpad', '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', '--force-renderer-accessibility',
    '--user-data-dir=' + path.join(dir, 'chrome'), '--remote-debugging-pipe', '--window-size=900,680', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion', '--new-window', pathToFileURL(file).href],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: false });
  let n = 0, buffer = '', sessionId;
  const pending = new Map();
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    const messages = (buffer + chunk).split('\0');
    buffer = messages.pop();
    for (const line of messages) {
      const msg = JSON.parse(line);
      pending.get(msg.id)?.(msg);
    }
  });
  const send = (method, params = {}, own = sessionId) => new Promise((resolve, reject) => {
    const id = ++n, timer = setTimeout(() => { pending.delete(id); reject(Error('timeout')); }, 7000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      pending.delete(id);
      if (msg.error) reject(Error(method)); else resolve(msg.result);
    });
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId: own || undefined }) + '\0');
  });
  try {
    const target = await wait(async () => (await send('Target.getTargets')).targetInfos.find((t) => t.type === 'page' && t.url === pathToFileURL(file).href));
    guard(target);
    const { targetId } = target;
    sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    const { windowId } = await send('Browser.getWindowForTarget', { targetId });
    const hwnd = await wait(() => {
      for (let h = nextWindow(0, 0, 'Chrome_WidgetWin_1', null); h; h = nextWindow(0, h, 'Chrome_WidgetWin_1', null)) {
        if (raw.pidOf(h) === child.pid && raw.titleOf(h).includes(token)) return h;
      }
    });
    await send('Page.bringToFront');
    await sleep(600);
    const win = owned(hwnd, child.pid, (s) => s.includes(token));
    const button = async () => [...(await win.labels(true)).values()].find((r) => r.kind === 'button' && r.name === label);
    let t = time();
    const initial = await wait(button);
    const run = (expression) => send('Runtime.evaluate', { expression });
    if (check('Chrome UIA button', initial, elapsed(t))) {
      await run('scrollTo(0,125)');
      t = time();
      const after = await wait(async () => { const r = await button(); return r?.key === initial.key && r.y < initial.y - 100 && r; });
      check('Chrome scroll', after, elapsed(t));
      await send('Browser.setWindowBounds', { windowId, bounds: { width: 750, height: 560 } });
      t = time();
      const resized = await wait(async () => { const r = await button(); return r?.key === initial.key && r.x < initial.x - 40 && r; });
      check('Chrome resize', resized, elapsed(t));
      await run('document.querySelector("button").remove()');
      t = time();
      check('Chrome vanished', await wait(async () => !(await button())), elapsed(t));
    }
    const pdf = await makePdf();
    await send('Page.navigate', { url: pathToFileURL(pdf).href });
    await sleep(1250);
    const pdfWin = owned(hwnd, child.pid, (s) => s.includes(token));
    t = time();
    const first = await ocr(pdfWin);
    if (!check('Chrome PDF OCR', first?.patch, elapsed(t))) return;
    const frames = (await send('Target.getTargets')).targetInfos.filter((f) => f.type === 'iframe' && f.url === pathToFileURL(pdf).href);
    guard(frames.length === 1);
    const viewer = (await send('Target.attachToTarget', { targetId: frames[0].targetId, flatten: true })).sessionId;
    t = time();
    await send('Runtime.evaluate', { expression: 'document.scrollingElement.scrollTo(0, 75)' }, viewer);
    const moved = await wait(async () => {
      const found = locate(await pdfWin.picture(), first.patch);
      return found && found.y < first.box.y - 20;
    }, 800);
    check('Chrome PDF scroll', moved, elapsed(t));
  } finally {
    await send('Browser.close', {}, null).catch(() => {});
    child.stdio[3].destroy();
    child.stdio[4].destroy();
    if (child.exitCode === null) await wait(() => child.exitCode !== null, 3000);
  }
}
function displays() {
  const metric = user32.func('int __stdcall GetSystemMetrics(int nIndex)');
  const from = user32.func('intptr __stdcall MonitorFromPoint(int64 point, uint32 flags)');
  const dpi = koffi.load('shcore.dll').func('int __stdcall GetDpiForMonitor(intptr id, int type, _Out_ uint32 *x, _Out_ uint32 *y)');
  const screens = new Map();
  for (let x = metric(76); x < metric(76) + metric(78); x += 320) for (let y = metric(77); y < metric(77) + metric(79); y += 240) {
    const handle = from((BigInt(y) << 32n) | BigInt.asUintN(32, BigInt(x)), 0);
    if (!handle || screens.has(handle)) continue;
    const d = new Uint32Array(1), e = new Uint32Array(1);
    if (!dpi(handle, 0, d, e)) screens.set(handle, { ...raw.monitorAt(x, y), scale: d[0] / 96 });
  }
  return [...screens.values()];
}

// Point BOB_TEST_CODE at a signed Windows ZIP extraction, with no portable
// data folder so our disposable user-data-dir is respected. Use the same
// isolated launcher for --goto. Never dispatch to an existing editor.
async function code() {
  const exe = process.env.BOB_TEST_CODE;
  if (!exe) return console.log('SKIP VS Code, set BOB_TEST_CODE to the test executable');
  guard(path.isAbsolute(exe) && path.basename(exe).toLowerCase() === 'code.exe' && !fs.existsSync(path.join(path.dirname(exe), 'data')));
  const profile = path.join(dir, 'vscode'), file = path.join(dir, token + '.js');
  fs.mkdirSync(path.join(profile, 'User'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'User', 'settings.json'), JSON.stringify({
    'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'workbench.startupEditor': 'none',
    'editor.minimap.enabled': false, 'editor.fontSize': 22, 'editor.smoothScrolling': false,
    'editor.lineNumbers': 'off', 'window.newWindowDimensions': 'default', 'workbench.tips.enabled': false,
    'workbench.editor.enablePreview': false, 'editor.stickyScroll.enabled': false, 'security.workspace.trust.untrustedFiles': 'open',
  }));
  fs.writeFileSync(file, Array.from({ length: 140 }, (_, i) => i === 9 ? '// ' + label : 'const value' + i + ' = ' + i + ';').join('\n'));
  const env = { ...process.env };
  for (const name of Object.keys(env)) if (/^(VSCODE_|ELECTRON_RUN_AS_NODE)/i.test(name)) delete env[name];
  const start = (line) => spawn(exe, ['--user-data-dir', profile, '--extensions-dir', path.join(dir, 'extensions'),
    '--disable-extensions', '--disable-updates', '--disable-telemetry', '--skip-welcome', '--skip-release-notes',
    '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
    ...(line ? ['--reuse-window', '--goto', file + ':' + line] : ['--new-window', file])], { env, cwd: dir, stdio: 'ignore' });
  const child = start();
  let hwnd;
  try {
    hwnd = await wait(() => {
      for (let h = nextWindow(0, 0, 'Chrome_WidgetWin_1', null); h; h = nextWindow(0, h, 'Chrome_WidgetWin_1', null)) {
        if (raw.pidOf(h) === child.pid && raw.titleOf(h).includes(token)) return h;
      }
    }, 22000);
    guard(hwnd);
    const win = owned(hwnd, child.pid, (s) => s.includes(token));
    const first = await wait(async () => (await ocr(win)) || false, 9000);
    if (!check('VS Code OCR and glyphs', first?.patch)) return;
    const a = win.area();
    guard(raw.setFrame(hwnd, { ...a, x: a.x + 10, y: a.y + 10, w: a.w - 40, h: a.h - 32 }));
    let t = time();
    const resized = await wait(async () => {
      const box = win.area();
      return box.w < a.w && box.h < a.h && locate(await win.picture(), first.patch);
    }, 2000);
    check('VS Code moved and resized', resized, elapsed(t));
    win.verify();
    const jump = start(125);
    await wait(() => jump.exitCode !== null, 7000);
    t = time();
    check('VS Code scroll removes the code line', await wait(async () => !locate(await win.picture(), first.patch)), elapsed(t));
    win.verify();
    const back = start(1);
    await wait(() => back.exitCode !== null, 7000);
    t = time();
    check('VS Code return to the code line', await wait(async () => locate(await win.picture(), first.patch)), elapsed(t));
    // Check Windows' actual display and scale, including negative origins.
    // Re-recognize the text whenever another font rasterization is needed.
    for (const { work, scale } of displays()) {
      if (work.w < 850 || work.h < 620) continue;
      win.verify();
      const dest = { x: work.x + 25, y: work.y + 25, w: Math.min(work.w - 50, 900 * scale), h: Math.min(work.h - 50, 670 * scale) };
      guard(raw.setFrame(hwnd, dest));
      const there = await wait(() => {
        const b = win.area();
        return raw.windowInfo(hwnd).scale === scale && Math.abs(b.x - dest.x) < 16 && Math.abs(b.y - dest.y) < 16;
      });
      if (!check('VS Code moved to ' + scale * 100 + '%', there)) continue;
      await sleep(350);
      // WM_DPICHANGED can resize the editor again. At a small enough client
      // width the sample line wraps or disappears. Use the requested size
      // in the new DPI before testing that the whole label can be found.
      if (Math.abs(win.area().w - dest.w) > 8 || Math.abs(win.area().h - dest.h) > 8) {
        guard(raw.setFrame(hwnd, dest));
        guard(await wait(() => Math.abs(win.area().w - dest.w) <= 8 && Math.abs(win.area().h - dest.h) <= 8));
        await sleep(250);
      }
      // Chromium may reflow after the first capture on a scale transition.
      // Reject a stale patch and take a fresh reading, as the viewer does.
      const started = time();
      let reads = 0;
      const confirmed = await wait(async () => {
        reads++;
        const item = await ocr(win);
        if (!item?.patch) return false;
        const shot = await win.picture(), box = locate(shot, item.patch);
        return box && Math.abs(box.x - item.box.x) < 2 && Math.abs(box.y - item.box.y) < 2;
      }, 4000);
      check('VS Code verified line on ' + scale * 100 + '% display', confirmed, reads + ' readings in ' + elapsed(started));
    }
  } finally {
    if (hwnd && raw.pidOf(hwnd) === child.pid && raw.titleOf(hwnd).includes(token)) raw.closeWindow(hwnd);
    await wait(() => child.exitCode !== null, 5500);
  }
}
async function main() {
  await wait(() => uia.ready);
  for (const name of process.argv.length > 3 ? process.argv.slice(3) : ['pdf', 'excel', 'word', 'chrome']) {
    try {
      if (name === 'word' || name === 'excel') await office(name);
      else if (name === 'pdf') await pdf();
      else if (name === 'chrome') await chrome();
      else if (name === 'code') await code();
    } catch (e) {
      // No application-provided exception text or window names in the log.
      check(name, false, (e.code || e.name) + ' at ' + (e.stack?.match(/here-live\.js:\d+:\d+/g)?.join(' ') || 'startup'));
    }
  }
}
main().finally(() => {
  uia.close();
  reader.end();
  careful.end();
  process.exitCode = failures ? 1 : 0;
});
