'use strict';
// Real Windows benchmark. Use the repository root, REST_REPORT names a fresh JSONL file.
// REST_SPEED=1 skips heap sampling and times real paints with a synthetic ring target.
// Otherwise REST_MINUTES controls the idle period before ten local jobs. REST_COOL=1 adds five minutes.
const fs = require('fs'),
  path = require('path'),
  { createRequire } = require('module');
const root = process.cwd(),
  local = createRequire(path.join(root, 'package.json')),
  out = process.env.REST_REPORT;
if (!out || !path.isAbsolute(out) || (!process.versions.electron && fs.existsSync(out)))
  throw Error('Choose a new absolute path for REST_REPORT');
const save = (obj) => fs.appendFileSync(out, JSON.stringify({ time: new Date().toISOString(), ...obj }) + '\n');
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));
if (!process.versions.electron) {
  const { home } = local('./test/own-home'),
    profile = path.join(home, 'Profile');
  fs.mkdirSync(profile, { recursive: true });
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ onboarded: true, voice: 'off', wakeWord: false, format: 3 }));
  const env = { ...process.env, BOB_USER_DATA: profile, BOB_OPENAI_KEY: 'not-a-key', BOB_TEST: __filename, REST_START: String(Date.now()) };
  delete env.ELECTRON_RUN_AS_NODE;
  // Chromium's resolver rules do not affect Node's WebSocket client.
  // A voice test that needs a server can override this with its own loopback fixture.
  env.BOB_API_BASE = 'ws://127.0.0.1:0';
  const quiet = path.join(home, 'silence.wav');
  if (process.env.REST_WAKE_CYCLE) {
    const samples = Buffer.alloc(44 + 48000 * 2);
    samples.write('RIFF');
    samples.writeUInt32LE(samples.length - 8, 4);
    samples.write('WAVEfmt ', 8);
    samples.writeUInt32LE(16, 16);
    samples.writeUInt16LE(1, 20);
    samples.writeUInt16LE(1, 22);
    samples.writeUInt32LE(48000, 24);
    samples.writeUInt32LE(96000, 28);
    samples.writeUInt16LE(2, 32);
    samples.writeUInt16LE(16, 34);
    samples.write('data', 36);
    samples.writeUInt32LE(samples.length - 44, 40);
    fs.writeFileSync(quiet, samples);
  }
  delete env.BOB_TEST_REAL;
  const run = require('child_process').spawnSync(
    local('electron'),
    [
      '--user-data-dir=' + profile,
      '--disable-background-networking',
      '--mute-audio',
      '--use-fake-device-for-media-stream',
      ...(process.env.REST_WAKE_CYCLE ? ['--use-file-for-fake-audio-capture=' + quiet] : []),
      '--host-resolver-rules=MAP * ~NOTFOUND',
      __filename,
    ],
    { env, windowsHide: true, stdio: 'inherit' },
  );
  process.exitCode = run.status ?? 1;
} else {
  const { app, BrowserWindow, globalShortcut } = require('electron');
  if (!process.env.BOB_TEST_HOME || process.env.BOB_USER_DATA !== path.join(process.env.BOB_TEST_HOME, 'Profile'))
    throw Error('Only use the private launcher');
  for (const name of ['desktop', 'documents', 'music', 'pictures', 'videos', 'downloads'])
    app.setPath(name, path.join(process.env.BOB_TEST_HOME, name));
  app.setPath('sessionData', process.env.BOB_USER_DATA);
  const keys = new Set();
  globalShortcut.register = (k) => (keys.add(k), true);
  globalShortcut.isRegistered = (k) => keys.has(k);
  globalShortcut.unregister = (k) => keys.delete(k);
  app.on('browser-window-created', (_, w) => {
    const loadURL = w.loadURL.bind(w);
    w.loadURL = (u, ...args) => {
      opened[w.id] = u.split('/').pop().split('.')[0];
      return loadURL(u, ...args);
    };
    w.setOpacity(0);
    w.setFocusable(false);
    w.setSkipTaskbar(true);
    w.focus = () => {};
    w.show = () => w.showInactive();
    w.setIgnoreMouseEvents(true);
    w.setIgnoreMouseEvents = () => {};
  });
  const url = (w) => w.webContents.getURL().split('/').pop().split('.')[0],
    clock = () => Date.now() - Number(process.env.REST_START);
  let barMs, probe;
  const parts = {},
    mapping = {},
    opened = {};
  if (!process.env.REST_SPEED && !process.env.REST_STABILITY)
    try {
      const inspector = require('node:inspector'),
        s = new inspector.Session();
      s.connect();
      s.post('HeapProfiler.startSampling', { samplingInterval: 8192, stackDepth: 40 });
      probe = () =>
        new Promise((resolve) =>
          s.post('HeapProfiler.getSamplingProfile', {}, (err, data) => {
            if (err) return resolve({});
            const sizes = {};
            function count(node, parent) {
              const p = (node.callFrame.url.match(/[/\\]main[/\\]parts[/\\]([^/\\]+)\.js$/) || [])[1] || parent;
              if (p) sizes[p] = (sizes[p] || 0) + node.selfSize;
              for (const child of node.children || []) count(child, p);
            }
            count(data.profile.head, '');
            resolve(sizes);
          }),
        );
    } catch (e) {
      save({ inspector: e.message });
    }
  const Mod = require('module'),
    load = Mod._load;
  if (!process.env.REST_SPEED && !process.env.REST_STABILITY)
    Mod._load = function (id, parent, main) {
      if (parent?.filename === path.join(root, 'src/main/parts.js') && path.dirname(id) === path.join(root, 'src/main/parts')) {
        const name = path.basename(id, '.js'),
          before = process.memoryUsage().heapUsed,
          init = load.apply(this, arguments);
        return (ctx) => {
          const make = ctx.makeWindow;
          ctx.makeWindow = (page, opts) => {
            const w = make(page, opts);
            mapping[w.id] = name;
            return w;
          };
          try {
            return init(ctx);
          } finally {
            ctx.makeWindow = make;
            parts[name] = process.memoryUsage().heapUsed - before;
          }
        };
      }
      return load.apply(this, arguments);
    };
  const take = async (stage, extra = {}) => {
    const windows = BrowserWindow.getAllWindows().map((w) => ({
      id: w.id,
      page: url(w) || opened[w.id],
      part: mapping[w.id],
      pid: w.webContents.getOSProcessId(),
      visible: w.isVisible(),
    }));
    const koffi = local('koffi'),
      kernel = koffi.load('kernel32.dll');
    const open = kernel.func('intptr __stdcall OpenProcess(uint32, int32, uint32)'),
      close = kernel.func('int32 __stdcall CloseHandle(intptr)'),
      info = kernel.func('int32 __stdcall K32GetProcessMemoryInfo(intptr, void *, uint32)');
    const metrics = app.getAppMetrics();
    for (const w of windows) if (w.pid > 0 && !metrics.some((m) => m.pid === w.pid)) metrics.push({ pid: w.pid, type: 'Tab', memory: {} });
    const processes = metrics.map((m) => {
      const h = open(0x410, 0, m.pid),
        b = Buffer.alloc(96);
      let resident, committed;
      try {
        if (h && info(h, b, 96)) {
          resident = Number(b.readBigUInt64LE(80));
          committed = Number(b.readBigUInt64LE(72));
        }
      } finally {
        if (h) close(h);
      }
      return {
        pid: m.pid,
        type: m.type,
        name: m.name,
        resident,
        committed,
        electronPrivateKB: m.memory.privateBytes,
        workingKB: m.memory.workingSetSize,
      };
    });
    const sampled = await probe?.();
    const summary = {
      stage,
      ms: clock(),
      barMs,
      resident: processes.reduce((n, p) => n + p.resident, 0),
      committed: processes.reduce((n, p) => n + p.committed, 0),
    };
    save({
      ...summary,
      processes,
      windows,
      parts: Object.fromEntries(
        Object.keys(parts).map((n) => [
          n,
          {
            startupHeapDelta: parts[n],
            sampledLive: sampled ? sampled[n] || 0 : null,
            windows: windows.filter((w) => w.part === n).map((w) => w.id),
          },
        ]),
      ),
      heap: process.memoryUsage(),
      ...extra,
    });
    console.log(JSON.stringify(summary));
  };
  async function measure({ home, parts: all, windows }) {
    Mod._load = load;
    const until = async (fn) => {
      const end = Date.now() + 150000;
      while (!fn()) {
        if (Date.now() > end) throw Error('timed out ' + fn);
        await delay(10);
      }
    };
    await until(() => windows().island?.isVisible());
    barMs = clock();
    await take('started');
    await delay(11000);
    await until(() => BrowserWindow.getAllWindows().every((w) => url(w) && !w.webContents.isLoadingMainFrame()));
    await delay(2500);
    await take('rest');
    if (process.env.REST_SPEED) {
      // Whoever never used the ring has no window of it at rest, so it is made for the measuring.
      const ring = all.ring.ring,
        win = all.ring.warm();
      await until(() => url(win) && !win.webContents.isLoadingMainFrame());
      await delay(1000);
      ring.eye = { window: () => ({ exe: 'sample', title: 'Example' }), see: () => ({ kind: 'empty' }) };
      ring.cursor = () => ({ x: 510, y: 510 });
      ring.warp = () => {};
      ring.held = () => true;
      const frame = async (w, test) =>
        w.webContents.executeJavaScript(
          'new Promise(ok=>{const end=performance.now()+60000;function poll(){if(' +
            test +
            ')requestAnimationFrame(()=>ok(true));else if(performance.now()<end)requestAnimationFrame(poll);else ok(false)}poll()})',
        );
      const ringMs = [],
        pages = [];
      for (let i = 0; i < 5; i++) {
        const t = performance.now();
        ring.press('key');
        if (!(await frame(win, "!document.getElementById('ring').hidden"))) throw Error('ring did not open');
        ringMs.push(Math.round(performance.now() - t));
        ring.close();
        await delay(280);
      }
      save({ ringMs });
      for (const page of ['settings', 'history', 'memory', 'settings', 'history', 'settings']) {
        const t = performance.now();
        home.open(page, { quiet: true });
        await until(() => home.window()?.isVisible());
        const w = home.window(),
          ok = await frame(w, 'document.body.dataset.page===' + JSON.stringify(page));
        pages.push({ page, ok, ms: Math.round(performance.now() - t) });
        await delay(320);
      }
      save({ pages });
      home.window().close();
      await delay(1000);
      await take('after-pages');
      return app.exit(0);
    }
    if (all.footprint) {
      const usage = all.footprint.usage();
      if (!usage.includes('of private RAM.') || usage.match(/\([\d,]+ MB\)/g)?.length !== 3)
        throw Error('The live Windows memory answer is missing a private reading or its largest processes');
      save({ usage });
    }
    const minutes = Number(process.env.REST_MINUTES || 0);
    for (let i = 1; i <= minutes; i++) {
      await delay(Math.max(0, 60000 * i + barMs - clock()));
      if (i === minutes || i % 10 === 0 || i === 1) await take('minute-' + i);
    }
    const r = (n) => local('./src/main/' + n),
      blocks = Array.from({ length: 20 }, (_, i) => ({
        text: 'The the lease will end in March 2027. Payment number ' + i + ' is due by Friday.',
      })),
      jobs = [];
    const job = (name, go) => {
      const t = clock();
      const v = go();
      if (v == null) throw Error(name);
      jobs.push([name, clock() - t]);
      return v;
    };
    job('proofread', () => r('proof/rules').doubled(blocks[0].text));
    job('highlight', () => r('marker/local').ranked(r('marker/sentences').sentences(blocks), blocks));
    job('video', () => new (r('video/search').Index)(blocks.map((b, i) => ({ ...b, at: i * 10, to: i * 10 + 8 }))).find('lease'));
    job('map', () => r('map/graph').graph(blocks.map((b, i) => ({ ...b, title: 'Report ' + i, key: String(i) }))));
    const rows = job('csv', () => r('toolkit/sheets').readCsv('item,cost\npen,12\nbook,25\n').rows);
    const x = job('create workbook', () => r('toolkit/sheets').writeXlsx([{ name: 'Books', rows }]));
    job('read workbook', () => r('toolkit/sheets').readXlsx(x));
    job('page selection', () => r('toolkit/pages').numbers('2-5', 10));
    job('compare costs', () => r('compare-tabs/numbers').amounts('USD 200 per month'));
    const t = clock();
    home.open('settings', { quiet: true });
    try {
      await until(() => home.window()?.isVisible());
    } catch (err) {
      save({ settingsError: err.message });
      await until(() => home.window()?.webContents.getURL());
    }
    jobs.push(['open Settings', clock() - t]);
    home.window().close();
    await delay(1000);
    await take('ten-jobs', { jobs });
    if (process.env.REST_COOL) {
      await delay(310000);
      await take('cooled');
    }
    app.exit(0);
  }
  async function run(ctx) {
    if (process.env.REST_WAKE_CYCLE) {
      // The launcher supplies Chromium's synthetic device. Record a full quiet
      // period in each state, separate from calls and the voice test fixture.
      const { parts, talk } = ctx;
      const fake = await local('./test/fake-openai').start();
      process.env.BOB_API_BASE = fake.base;
      barMs = clock();
      await delay(15000);
      await take('off');
      talk.emit('prefer', { wakeWord: true, voice: 'off' });
      await delay(30000);
      if (!parts.wake.may() || parts.wake.cannot) throw Error('Wake listening was unavailable');
      await take('listening');
      await delay(285000);
      if (!parts.wake.may() || parts.wake.cannot) throw Error('Wake listening stopped');
      await take('listening-idle');
      talk.emit('prefer', { wakeWord: false });
      await delay(315000);
      if (parts.wake.may()) throw Error('Wake listening stayed active');
      await take('off-idle');
      await fake.close();
      return app.exit(0);
    }
    if (!process.env.REST_WAKE_TEST) return measure(ctx);
    // Use the existing recorded-voice test, a fake microphone and loopback server.
    // Even if a negative recognition test fails, never launch the requested app.
    ctx.agent.open = ctx.agent.openUrl = async () => { throw Error('Unexpected launch from a recorded voice'); };
    barMs = clock();
    const readings = [16000, 29500, 46000].map((ms, i) => setTimeout(() => {
      take('listening-' + (i + 1), { listening: ctx.parts.wake.may() }).catch(e => save({ error: e.message }));
    }, ms));
    try { await local('./test/windows-wake')(ctx); }
    finally { for (const timer of readings) clearTimeout(timer); }
  }
  module.exports = (ctx) =>
    run(ctx).catch((e) => {
      console.error(e);
      save({ error: e.stack });
      app.exit(1);
    });
  local('./src/main/main.js');
}
