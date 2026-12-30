'use strict';
// The real main.js with a stand-in for Electron in which something at the start does not work, and how he closes.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

/** Runs main.js until it exits. @param how what is different in this start @returns { code, did, log } */
function start(t, how) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-start-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const script = `
    const Module = require('node:module'), EventEmitter = require('node:events');
    const did = [], heard = new EventEmitter(), box = { x: 0, y: 0, width: 1920, height: 1080 }, display = { id: 1, bounds: box, workArea: box, workAreaSize: box, scaleFactor: 1 };
    const nothing = (known = {}) => new Proxy(function () {}, {
      get: (_, k) => (k in known ? known[k] : k === 'then' || typeof k === 'symbol' ? undefined : nothing()), set: (_, k, v) => ((known[k] = v), true),
      apply: () => nothing(), construct: () => nothing({ isDestroyed: () => false, getBounds: () => box, on: (e, f) => heard.on('win ' + e, f), webContents: nothing(), loadURL: async () => {} }),
    });
    const quit = () => { const e = { held: false, preventDefault() { e.held = true; } }; heard.emit('before-quit', e); did.push(e.held ? 'held' : 'free'); if (!e.held) heard.emit('will-quit'); return e; };
    const app = nothing({
      isPackaged: false, getPath: () => ${JSON.stringify(dir)}, requestSingleInstanceLock: () => true, releaseSingleInstanceLock: () => did.push('lock'), whenReady: async () => {}, on: (e, f) => heard.on(e, f), quit,
      exit: (code = 0) => { did.push('exit ' + code); console.log('DID ' + JSON.stringify(did)); process.kill(process.pid, 'SIGKILL'); },
      getLocaleCountryCode: () => 'CA', getPreferredSystemLanguages: () => ['en-CA'],
    });
    const electron = nothing({
      app, BrowserWindow: nothing(), dialog: nothing({ showErrorBox: (title, text) => did.push(title) }),
      globalShortcut: nothing({ register: () => true, unregisterAll: () => did.push('keys') }),
      screen: nothing({ getAllDisplays: () => [display], getPrimaryDisplay: () => display, getDisplayNearestPoint: () => display, getCursorScreenPoint: () => ({ x: 5, y: 900 }) }),
      powerMonitor: nothing({ getSystemIdleTime: () => 0 }), Notification: nothing({ isSupported: () => false }),
    });
    const load = Module._load;
    Module._load = function (name, ...rest) { return name === 'electron' ? electron : load.call(this, name, ...rest); };
    setTimeout(() => { did.push('stuck'); console.log('DID ' + JSON.stringify(did)); process.kill(process.pid, 'SIGKILL'); }, 15000);
    ${how}
    require(${JSON.stringify(require.resolve('../src/main/main'))});`;
  const run = spawnSync(process.execPath, ['--require', require.resolve('./own-home'), '-e', script], { encoding: 'utf8', timeout: 40000, env: { ...process.env, BOB_USER_DATA: dir, BOB_OPENAI_KEY: 'k', BOB_API_BASE: 'ws://127.0.0.1:1', BOB_TEST: '' } });
  const line = run.stdout.split('\n').find((l) => l.startsWith('DID '));
  assert.ok(line, run.stderr.slice(-2000));
  return { did: JSON.parse(line.slice(4)), log: fs.readFileSync(path.join(dir, 'bob.log'), { encoding: 'utf8', flag: 'a+' }) };
}

test('a start that fails is told and ends, so that the next one can come up', (t) => {
  const { did, log } = start(t, `electron.Tray = function () { throw new Error('no tray today'); };`);
  assert.deepEqual(did, ['lock', 'Bob could not start', 'keys', 'exit 1']);
  assert.match(log, /Bob did not start: Error: no tray today/);
});

test('one part that cannot let go does not keep him from closing', (t) => {
  const { did, log } = start(t, `const { loadParts } = require(${JSON.stringify(require.resolve('../src/main/parts'))}), parts = require(${JSON.stringify(require.resolve('../src/main/parts'))});
    const { known } = require(${JSON.stringify(require.resolve('../src/main/leave'))});
    parts.loadParts = (ctx) => { const all = loadParts(ctx); ctx.onQuit(() => { throw new Error('stuck part'); }); ctx.onQuit(() => did.push('the next one'));
      known(new (require('node:worker_threads').Worker)("require('worker_threads').parentPort.on('message', () => process.exit())", { eval: true }));
      setTimeout(() => (quit(), quit()), 50); return all; };`);
  assert.deepEqual(did, ['the next one', 'held', 'held', 'keys', 'exit 0']);
  assert.match(log, /While closing: Error: stuck part/);
});

test('when Windows is closing, he is not held up', (t) => {
  const { did } = start(t, `const parts = require(${JSON.stringify(require.resolve('../src/main/parts'))}), { loadParts } = parts;
    const { known } = require(${JSON.stringify(require.resolve('../src/main/leave'))});
    parts.loadParts = (ctx) => { const all = loadParts(ctx);
      known(new (require('node:worker_threads').Worker)("require('worker_threads').parentPort.on('message', () => {})", { eval: true }));
      setTimeout(() => (heard.emit('win session-end'), quit(), app.exit(0)), 50); return all; };`);
  assert.deepEqual(did, ['free', 'keys', 'exit 0']);
});

test('his window rests while it cannot be seen, but not before it has been shown; the small ones never do', (t) => {
  const { did } = start(t, `electron.BrowserWindow = function (options) {
      const own = new EventEmitter(), page = nothing({ setBackgroundThrottling: (on) => did.push(options.title + ' rests ' + on), once() {}, on() {} });
      did.push(options.title || 'capture');
      setTimeout(() => (did.push('shown ' + (options.title || 'capture')), own.emit('show')), 200);
      return nothing({ isDestroyed: () => false, isVisible: () => false, getBounds: () => box, on: (e, f) => own.on(e, f), once: (e, f) => own.once(e, f), webContents: page, loadURL: async () => {} });
    };
    const parts = require(${JSON.stringify(require.resolve('../src/main/parts'))}), { loadParts } = parts;
    parts.loadParts = (ctx) => { const all = loadParts(ctx); setTimeout(() => ctx.home.open('start'), 50); setTimeout(() => app.exit(), 1500); return all; };`);
  assert.ok(did.includes('shown Bob') && did.includes('shown capture'), did.join());
  const rests = did.filter((x) => /rests/.test(x));
  assert.deepEqual(rests, ['Bob rests true']);
  assert.ok(did.indexOf('Bob rests true') > did.indexOf('shown Bob'));
});
