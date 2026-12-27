'use strict';
// node test/art-paint-electron.js [--packaged]
// Real hidden drawing window, preload and PNGs. No user profile, network,
// real Paint process, desktop input, or access to the actual Pictures folder.
const { home } = require('./own-home');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const profile = path.join(home, 'paint-profile');
const packaged = process.argv.includes('--packaged');
const prepare = process.argv.includes('--prepare-paint-fixtures');
const root = packaged ? path.resolve(__dirname, '..', process.env.BOB_TEST_DIST || 'dist', 'win-unpacked/resources/app.asar') : path.join(__dirname, '..');

if (process.parentPort) {
  // Intercept both native entry points *before* loading the real bridge.
  // Resolve the installed file class read-only, without starting Paint.
  const native = require(path.join(root, 'src/main/art/paint-windows'));
  let drawing;
  native.windows = () => ({
    listWindows: () => drawing ? [drawing] : [], lookup: () => drawing,
    raw: { responsive: (id) => id === drawing.id },
  });
  native.launch = (file) => {
    assert.ok(!drawing);
    assert.equal(path.dirname(file), path.join(profile, 'Bob'));
    assert.ok(fs.statSync(file).isFile());
    const plan = native.request(file);
    if (plan?.className) {
      assert.match(plan.className, /^AppX[a-z0-9]+$/i);
      assert.equal(plan.verb, 'Edit');
      assert.equal(plan.file, file);
      assert.equal(plan.params, undefined);
    } else if (plan) {
      assert.match(plan.file, /\\System32\\mspaint\.exe$/i);
      assert.equal(plan.params, '"' + file + '"');
    }
    drawing = { id: 77, pid: 102, exe: 'mspaint', title: path.basename(file) + ' - Paint' };
    return true;
  };
  require(path.join(root, 'src/main/art/paint-launch'));
} else if (!process.versions.electron) {
  const env = { ...process.env, BOB_CHECK_PAINT: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(profile, { recursive: true });
  const result = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', __filename,
    ...(packaged ? ['--packaged'] : []),
    ...(prepare ? ['--prepare-paint-fixtures'] : []),
  ], { env, stdio: 'inherit', windowsHide: true, timeout: 55000 });
  if (result.error) throw result.error;
  if (result.status === 0) assert.ok(fs.existsSync(path.join(profile, 'passed')));
  process.exitCode = result.status ?? 1;
} else {
  const { app, protocol } = require('electron');
  assert.ok(process.env.BOB_CHECK_PAINT === '1' && app.commandLine.getSwitchValue('user-data-dir') === profile);
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  app.disableHardwareAcceleration();
  app.on('window-all-closed', () => {});
  protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
  setTimeout(() => app.exit(1), 45000);
  app.whenReady().then(check).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
}

async function check() {
  const { BrowserWindow, ipcMain, net, nativeImage, protocol, session } = require('electron');
  if (packaged) assert.equal(require(path.join(root, 'package.json')).version, require('../package.json').version, 'Build this version before testing the package.');
  const renderer = path.join(root, 'src/renderer');
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_, done) => done({ cancel: true }));
  protocol.handle('bob', ({ url }) => {
    const { pathname } = new URL(url);
    if (!/^\/art-easel\.(?:js|html)$/.test(pathname)) return new Response('', { status: 404 });
    return net.fetch(pathToFileURL(path.join(renderer, pathname)).href);
  });
  let win;
  function makeWindow(page, options) {
    assert.equal(page, 'art-easel');
    win = new BrowserWindow({ ...options, show: false, webPreferences: {
      preload: path.join(root, 'src/preload.js'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false,
    } });
    win.once('show', () => assert.fail('drawing window must stay hidden'));
    win.loadURL('bob://app/art-easel.html');
    return win;
  }
  const opened = [], input = { listWindows: () => opened };
  const agent = {
    input, vet: async () => {}, open: async (_name, { cmd: [exe, file] }) => {
      assert.equal(exe, 'mspaint.exe');
      assert.equal(path.dirname(file), path.join(profile, 'Bob'));
      opened.push({ id: opened.length + 1, title: path.basename(file) + ' - Paint', exe: 'mspaint', file });
    },
  };
  const { studio } = require(path.join(root, 'src/main/parts/art'))({
    input, agent, app: { getPath: (key) => (assert.equal(key, 'pictures'), profile) }, makeWindow,
    talk: {}, parts: {}, settings: { key: () => '' }, eyes: { current: () => ({ bounds: { width: 1920, height: 1080 }, scaleFactor: 1 }) },
    send: (window, name, data) => window.webContents.send(name, data),
    listen: (get, name, fn) => ipcMain.on(name, (event, value) => { if (get()?.webContents === event.sender) fn(value); }),
  });
  const { forPaint } = require(path.join(root, 'src/main/art/paint-said'));
  if (prepare) {
    // The opt-in live check starts with fresh offline drawings in the test home.
    const dir = path.join(home, 'paint-test-pictures');
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, wish] of [['rocket', 'draw a rocket in Paint for free'], ['apple', 'draw an apple in MS Paint for free']]) {
      const result = await studio.saidPaint(forPaint(wish), { direct: 'typed' });
      assert.ok(result.ok, result.text);
      assert.deepEqual(nativeImage.createFromPath(result.file).getSize(), { width: 1536, height: 1024 });
      fs.copyFileSync(result.file, path.join(dir, name + '.png'), fs.constants.COPYFILE_EXCL);
    }
    win.destroy();
    fs.writeFileSync(path.join(profile, 'passed'), 'yes');
    return;
  }
  for (const wish of ['draw an apple in MS Paint', 'draw a lighthouse in Microsoft Paint', 'draw a cat in Paint']) {
    const started = Date.now(), result = await studio.saidPaint(forPaint(wish), { direct: 'spoken' });
    assert.ok(result.ok, result.text);
    const image = nativeImage.createFromPath(opened.at(-1).file);
    assert.deepEqual(image.getSize(), { width: 1536, height: 1024 });
    if (wish.includes('apple')) {
      const pixels = image.toBitmap(); // BGRA
      let red = 0, green = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 2] > pixels[i + 1] + 80 && pixels[i + 2] > pixels[i] + 70) red++;
        if (pixels[i + 1] > pixels[i + 2] + 20 && pixels[i + 1] > pixels[i] + 20) green++;
      }
      assert.ok(red > 40000 && green > 500, 'the red apple and its leaf should both be visible');
    }
    console.log(wish, 'rendered and exported in', Date.now() - started, 'ms with simulated Paint');
  }
  assert.equal(opened.length, 3);
  const { utilityProcess } = require('electron');
  let quit, child;
  const fork = (entry, args, options) => {
    assert.equal(entry, path.join(root, 'src/main/art/paint-launch.js'));
    assert.deepEqual(args, []);
    return (child = utilityProcess.fork(__filename, packaged ? ['--packaged'] : [], options));
  };
  const { paintLauncher } = require(path.join(root, 'src/main/art/paint-launch'));
  studio.launchPaint = paintLauncher({ electron: { utilityProcess: { fork } }, talk: studio.talk, onQuit: (fn) => (quit = fn) });
  const result = await studio.saidPaint(forPaint('draw an apple in MS Paint'), { direct: 'typed' });
  assert.ok(result.ok, result.text);
  assert.deepEqual(nativeImage.createFromPath(result.file).getSize(), { width: 1536, height: 1024 });
  assert.equal(opened.length, 3, 'the shell handoff never calls the general app or desktop mover');
  const exited = new Promise((resolve) => child.once('exit', resolve));
  quit();
  await exited;
  console.log('Verified the isolated Paint utility process, PNG handoff and cleanup with simulated Paint.');
  win.destroy();
  fs.writeFileSync(path.join(profile, 'passed'), 'yes');
}
