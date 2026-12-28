'use strict';
// node test/play-electron.js. Offline Electron with a temporary profile, in a window as clear as glass: one that is
// hidden altogether gets a picture a second, and then nothing can be told about how he moves.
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
    '--host-resolver-rules=MAP * ~NOTFOUND', '--mute-audio', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), __filename,
  ], { env, windowsHide: true, stdio: 'inherit', timeout: 130000 });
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
    setTimeout(() => { console.error('Play benchmark timed out.'); app.exit(1); }, 120000);
    app.whenReady().then(benchmark).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
  }

  async function benchmark() {
    const { rig, word } = require('./play-rig');
    session.defaultSession.webRequest.onBeforeRequest((d, done) => done({ cancel: !d.url.startsWith('file:') }));
    const actual = new BrowserWindow({
      show: false, opacity: 0.02, frame: false, transparent: true, skipTaskbar: true, focusable: false, width: 1440, height: 899,
      webPreferences: {
        sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
        preload: path.join(__dirname, '../src/preload.js'),
      },
    });
    actual.setIgnoreMouseEvents(true);
    if (!process.env.BOB_PLAY_HOME_ONLY) actual.showInactive();
    const wc = actual.webContents, errors = [], told = [];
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
      // He touches down and springs back a little: only three looks in a row at the same height are a rest.
      for (let i = 0, still = 0; i < 60; i++) {
        still = (await stats()).x.includes(', ' + y + 'px,') && !b.scene()?.trick ? still + 1 : 0;
        if (still === 3) return;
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
    // What the page tells by itself: that he is drawn, and what the mouse does with him.
    for (const ch of ['play:motion', 'play:shown', 'play:touch']) ipcMain.on(ch, (event, data) => { if (event.sender === wc) told.push(ch), b.ipc[ch](data); });
    b.request('Come out of the taskbar and jump around', 'spoken');
    await actual.loadFile(path.join(__dirname, '../src/renderer/play.html'));
    // The show: he is never long in one place, and it is his page that says he can be seen.
    const show = await read(`new Promise((ok) => {
      const seat = document.querySelector('#seat'), from = performance.now(), places = new Set();
      let frames = 0, still = 0, longest = 0, was = '', since = from;
      requestAnimationFrame(function look(now) {
        const at = seat.style.transform;
        frames++;
        if (at !== was) (was = at), places.add(at), (since = now);
        longest = Math.max(longest, now - since);
        if (now - from < 9000) requestAnimationFrame(look);
        else ok({ frames: Math.round(frames / 9), places: places.size, longest: Math.round(longest) });
      });
    })`);
    console.log('The first nine seconds: ' + show.frames + ' pictures a second, ' + show.places + ' places, at most ' + show.longest + ' ms in one of them');
    assert.deepEqual(told.filter((ch) => ch === 'play:shown').length, 1);
    if (!b.api.view().less) assert.ok(show.places > 100 && show.longest < 2500, 'all over the screen, without a rest');
    for (let i = 0; i < 100 && b.scene()?.trick; i++) await sleep(100);
    b.request('Sit on the taskbar', 'spoken');
    await landed(860);
    await sleep(12500); // until his answer has gone as well
    assert.deepEqual(errors, []);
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
      b.request('Sit on this window', 'spoken');
      await landed(160);
      assert.notEqual((await stats()).x, start.x, 'hopped onto the synthetic window');
      b.desk.windows = [];
      await landed(860);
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
      // Picked up, thrown and landed, with the real events of a mouse on the page
      const { x, y } = b.scene();
      await read(`(async () => {
        const mouse = (type, x, y) => dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, button: 0, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, bubbles: true }));
        mouse('pointerdown', ${x}, ${y - 25});
        for (let i = 1; i <= 12; i++) mouse('pointermove', ${x} + i * 9, ${y - 25} - i * 24), await new Promise((ok) => setTimeout(ok, 16));
        mouse('pointerup', ${x} + 108, ${y - 25} - 288);
      })()`);
      for (let i = 0; i < 60 && (b.scene().held || !i); i++) await sleep(100);
      assert.equal(b.scene().held, undefined, 'landed');
      assert.equal(b.scene().y, 860);
      assert.ok(Math.abs(b.scene().x - x) > 60, `thrown from ${x} to ${b.scene().x}`);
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
    b.desk.presenting = true;
    await sleep(1200);
    assert.equal((await stats()).hidden, true);
    b.request('go home');
    assert.equal(b.api.view().active, false);
    await checkHome(wc);
    assert.deepEqual(errors, []);
    console.log('Verified the face, transitions, reduced motion and sharing pause.');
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
      const call = async (cmd, data) => { calls.push(data ? cmd + ': ' + data : cmd); return { active: cmd === 'out', visible: cmd === 'out', accent: '#FFB020' }; };
      const ask = async () => ({ games: [], windows: true, key: true, memory: true });
      await mount(box, { ui, on: (fn) => { update = fn; }, call, ask, go() {} });
      box.querySelector('details').open = true; // what is folded away counts too
      const [out, back] = box.querySelectorAll('.play-copy button'), wait = () => new Promise((done) => setTimeout(done, 20));
      const before = { text: box.innerText, buttons: [out.textContent, out.hidden, back.textContent, back.hidden], examples: [...box.querySelectorAll('.k-tool b')].map((b) => '“' + b.textContent + '”') };
      const overflow = [];
      for (const text of [1, 2]) {
        document.documentElement.style.setProperty('--text', text);
        for (const mode of ['dark', 'light']) {
          document.documentElement.dataset.look = mode;
          for (const width of [260, 355, 530, 585, 820]) {
            box.style.width = width + 'px';
            if (box.scrollWidth > box.clientWidth + 1) overflow.push([text, mode, width, box.scrollWidth]);
          }
        }
      }
      document.documentElement.style.setProperty('--text', 1);
      out.focus();
      out.click();
      await wait();
      const came = { swapped: out.hidden && !back.hidden, keyboard: document.activeElement === back, text: box.querySelector('.play-status').textContent };
      update({ active: true, reason: 'a game is in full screen' });
      const paused = box.innerText.includes('a game is in full screen');
      update({ active: true, visible: true, less: true });
      const still = box.innerText.includes('You chose less motion');
      box.querySelector('.k-tool button').click();
      await wait();
      update({ active: true, visible: true });
      back.click();
      await wait();
      update({ active: false, notice: 'Shall I come out on the other monitor instead?' });
      const notice = box.innerText.includes('Shall I come out');
      return { before, came, overflow, paused, still, notice, calls, done: back.hidden && !out.hidden };
    })()`);
    const { wish } = require('../src/main/play/wishes');
    assert.deepEqual(report.calls, ['view', 'out', 'say: Do a backflip', 'home']);
    assert.deepEqual(report.before.buttons, ['Come out', false, 'Go home', true]);
    assert.ok(report.done && report.paused && report.still && report.notice);
    assert.deepEqual(report.came, { swapped: true, keyboard: true, text: 'Out on your desktop' });
    assert.match(report.before.text, /come out and play/);
    assert.match(report.before.text, /Come out anyway/);
    // Whatever stands there to be said is understood, whether he is out or not.
    assert.ok(report.before.examples.length >= 6);
    for (const said of report.before.examples) for (const out of [false, true]) assert.ok(wish(said.replace(/[“”]/g, ''), { out }), said);
    assert.deepEqual(report.overflow, []);
    console.log('Verified the page: both buttons, the examples, status, and twenty widths, looks and sizes.');
  }
}
