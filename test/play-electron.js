'use strict';
// node test/play-electron.js. Hidden, offline Electron with a temporary profile.
// The real face, preload, timers and main part run against test/play-rig.js.
// Never load Bob's app, native desktop queries, keyboard or screen capture.
const { home } = require('./own-home');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const profile = path.join(home, 'play-profile');

// Chromium's cycle-based estimate can go backwards on Windows when the
// processor changes frequency. Read elapsed user and kernel time instead,
// limited strictly to this isolated copy of Electron and its own renderer.
function processTime(app, renderer) {
  if (process.platform !== 'win32') return () => {
    const all = app.getAppMetrics();
    const seconds = (pid) => all.find((m) => m.pid === pid).cpu.cumulativeCPUUsage;
    return { main: seconds(process.pid), renderer: seconds(renderer), at: performance.now() };
  };
  const kernel = require('koffi').load('kernel32.dll');
  const open = kernel.func('intptr __stdcall OpenProcess(uint32 access, int32 inherit, uint32 pid)');
  const times = kernel.func('int32 __stdcall GetProcessTimes(intptr handle, void *creation, void *exit, void *kernel, void *user)');
  const close = kernel.func('int32 __stdcall CloseHandle(intptr handle)');
  function seconds(pid) {
    const handle = open(0x1000, 0, pid), k = Buffer.alloc(8), u = Buffer.alloc(8);
    assert.ok(handle);
    try {
      assert.ok(times(handle, Buffer.alloc(8), Buffer.alloc(8), k, u));
      return Number(k.readBigUInt64LE() + u.readBigUInt64LE()) / 1e7;
    } finally { close(handle); }
  }
  return () => ({ main: seconds(process.pid), renderer: seconds(renderer), at: performance.now() });
}

if (!process.versions.electron) {
  const env = { ...process.env, BOB_PLAY_BENCH: 'mock', BOB_PLAY_HOME_ONLY: process.argv.includes('--home') ? '1' : '' };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(profile, { recursive: true });
  const check = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--disable-component-update',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--mute-audio', __filename,
  ], { env, windowsHide: true, stdio: 'inherit', timeout: 95000 });
  if (check.error) throw check.error;
  process.exitCode = check.status ?? 1;
} else {
  const { app, BrowserWindow, ipcMain, session } = require('electron');
  if (process.env.BOB_PLAY_BENCH !== 'mock' || app.commandLine.getSwitchValue('user-data-dir') !== profile) {
    console.error('Use node test/play-electron.js so the profile is temporary.');
    app.exit(1);
  } else {
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
    app.disableHardwareAcceleration();
    setTimeout(() => { console.error('Play benchmark timed out.'); app.exit(1); }, 85000);
    app.whenReady().then(benchmark).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
  }

  async function benchmark() {
    const { rig, word } = require('./play-rig');
    session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !d.url.startsWith('file:') }));
    const actual = new BrowserWindow({
      show: false, frame: false, transparent: true, skipTaskbar: true, focusable: false, width: 1440, height: 899,
      webPreferences: {
        sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
        preload: path.join(__dirname, '../src/preload.js'),
      },
    });
    const wc = actual.webContents, errors = [];
    wc.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    if (process.env.BOB_PLAY_HOME_ONLY) {
      await actual.loadFile(path.join(__dirname, '../src/renderer/play.html'));
      await checkHome(wc);
      assert.deepEqual(errors, []);
      return;
    }
    const read = (js) => wc.executeJavaScript(js);
    const stats = () => read("({ hidden: document.querySelector('#seat').hidden, x: document.querySelector('#seat').style.transform, w: document.querySelector('#bob').width, css: getComputedStyle(document.body).pointerEvents })");
    const landed = async (y) => {
      for (let i = 0; i < 45; i++) {
        if ((await stats()).x.includes(', ' + y + 'px,')) return;
        await sleep(100);
      }
      assert.fail('Still in the air at ' + (await stats()).x);
    };
    // A maximized document in front of eleven other windows. There is no
    // exposed rail to hop to, but the whole placement and guard code runs.
    const desktop = { windows: [word({ frame: { x: 0, y: 0, w: 1440, h: 860 } })] };
    for (let i = 0; i < 11; i++) desktop.windows.push(word({
      id: 80 + i, front: false, frame: { x: i * 40, y: 95 + i * 17, w: 520, h: 360 },
    }));
    const b = rig({
      realTime: true, desktop,
      sending: (_, ch, data) => { if (ch === 'play:scene') wc.send(ch, data); },
    });
    ipcMain.on('play:ready', (event, less) => { if (event.sender === wc) b.ready(less); });
    ipcMain.on('play:motion', (event, less) => { if (event.sender === wc) b.ipc['play:motion'](less); });
    b.request();
    await actual.loadFile(path.join(__dirname, '../src/renderer/play.html'));
    await sleep(7500);
    assert.deepEqual(errors, []);
    assert.equal(actual.isVisible(), false);
    assert.equal(b.api.view().visible, true);
    const start = await stats();
    assert.ok(start.x && start.w > 0 && !start.hidden && start.css === 'none', JSON.stringify(start));
    const face = () => read("document.querySelector('#bob').toDataURL()");
    assert.ok((await face()).length > 2500, 'real glass face drew in hidden renderer');
    const renderer = wc.getOSProcessId(), cpu = processTime(app, renderer);
    const base = process.cpuUsage(), before = cpu(), messages = b.sends.length;
    const samples = [before];
    for (let i = 0; i < 3; i++) {
      await sleep(10000);
      samples.push(cpu());
    }
    const after = samples.at(-1), span = (after.at - before.at) / 1000;
    const own = process.cpuUsage(base);
    const main = 100 * (after.main - before.main) / span, render = 100 * (after.renderer - before.renderer) / span;
    const total = main + render;
    assert.equal(wc.getOSProcessId(), renderer);
    assert.ok(main >= 0 && render >= 0, 'monotonic CPU time');
    console.log('10-second samples of main process time (ms)', samples.slice(1).map((s, i) => Math.round(1000 * (s.main - samples[i].main))));
    console.log('Idle over ' + span.toFixed(2) + ' s, % of one core (simulated desktop): main ' + main.toFixed(3) +
      ', renderer ' + render.toFixed(3) + ', combined ' + total.toFixed(3) + ', additional scene messages ' + (b.sends.length - messages) +
      ', main process time ' + Math.round((own.user + own.system) / 1000) + ' ms');
    assert.equal(b.sends.length, messages);
    assert.equal((await stats()).x, start.x);

    // Exercise a real hop, fall, pause and mid-flight motion preference, all
    // through the production preload in an invisible BrowserWindow.
    b.desk.windows = [word()];
    if (!b.api.view().less) {
      await landed(160);
      assert.notEqual((await stats()).x, start.x, 'hopped onto the synthetic window');
      b.desk.windows = [];
      await landed(860);
      assert.ok(b.receive('play:scene').some((s) => s?.move === 'fall'));
      assert.match((await stats()).x, /860px/);
      // The seated point stays still while the face flips about its own
      // center. Observe the finite landing effect without sampling one frame.
      await read(`window.rays = 0; window.landing = new MutationObserver((rows) => {
        for (const row of rows) for (const node of row.addedNodes)
          if (node.classList?.contains('play-ray')) window.rays++;
      }); window.landing.observe(document.querySelector('#seat'), { childList: true });`);
      b.request('do a backflip','spoken');
      for (let n = 0; n < 45 && !await read('window.rays === 6 && !document.querySelector(".play-ray")'); n++) await sleep(75);
      assert.equal(await read('window.rays'), 6);
      assert.equal(await read('document.querySelectorAll(".play-ray").length'), 0);
      await read('window.landing.disconnect()');
      await landed(860);
      b.input.emit('glide', { x: 195, y: 450 });
      await sleep(130);
      wc.send('ease', { motion: 'less' });
      await sleep(160);
    }
    const frozen = await face(), spot = await stats();
    b.input.emit('glide', { x: 1010, y: 210 });
    b.talk.emit('state', { state: 'acting' });
    b.doing.emit('show', { name: 'maths' });
    await sleep(850);
    assert.deepEqual(await stats(), spot);
    assert.equal((await face()) === frozen, true, 'all pixels stayed exactly still');
    b.desk.reason = 'sharing';
    await sleep(1200);
    assert.equal((await stats()).hidden, true);
    assert.equal(actual.isVisible(), false);
    b.request('go home');
    assert.equal(b.api.view().active, false);
    await checkHome(wc);
    assert.deepEqual(errors, []);
    console.log('Verified hidden Electron face, transitions, reduced motion and sharing pause.');
    assert.ok(total < 1, 'Idle main + renderer must stay below 1% of one CPU core.');
  }

  async function checkHome(wc) {
    const report = await wc.executeJavaScript(`(async () => {
      document.querySelector('link[href="play.css"]').remove();
      document.body.replaceChildren();
      await Promise.all(['theme', 'panel', 'home/kit', 'home', 'home/play'].map((name) => new Promise((ok, fail) => {
        const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: name + '.css', onload: ok, onerror: fail });
        document.head.append(link);
      })));
      const [{ mount }, kit, { ICONS }] = await Promise.all([import('./home/play.js'), import('./home/kit.js'), import('./icons.js')]);
      const box = document.createElement('main'), calls = [];
      box.dataset.area = 'play';
      document.body.append(box);
      let update;
      const ui = { ...kit, head: (name, text) => kit.head(name, text, ICONS.desktopPlay) };
      const call = async (cmd) => { calls.push(cmd); return { active: false, accent: '#FFB020' }; };
      await mount(box, { ui, on: (fn) => { update = fn; }, call });
      const back = box.querySelector('button');
      const before = { hidden: back.hidden, actions: box.querySelectorAll('button').length, text: box.innerText };
      const overflow = [];
      for (const mode of ['dark', 'light']) {
        document.documentElement.dataset.look = mode;
        for (const width of [260, 355, 530, 585, 820]) {
          box.style.width = width + 'px';
          if (box.scrollWidth > box.clientWidth + 1) overflow.push([mode, width, box.scrollWidth]);
        }
      }
      update({ active: true, reason: 'a call is open' });
      const paused = !back.hidden && box.innerText.includes('a call is open');
      update({ active: true, visible: true, less: true });
      const still = box.innerText.includes('Reduced motion');
      back.click();
      await new Promise((done) => setTimeout(done, 20));
      return { before, overflow, paused, still, calls, done: back.hidden };
    })()`);
    assert.deepEqual(report.calls, ['view', 'home']);
    assert.equal(report.before.actions, 1);
    assert.ok(report.before.hidden && report.done && report.paused && report.still);
    assert.match(report.before.text, /Come out and play/);
    assert.match(report.before.text, /Go home/);
    assert.deepEqual(report.overflow, []);
    console.log('Verified Home guidance, stop-only action, status and ten width/theme combinations.');
  }
}
