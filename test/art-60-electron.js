'use strict';
// node test/art-60-electron.js [--packaged]
// Real hidden drawing window, preload and PNGs. No user profile, network,
// real Paint process, desktop input, or access to the actual Pictures folder.
const { home } = require('./own-home');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const profile = path.join(home, 'paint-60-profile');
const packaged = process.argv.includes('--packaged');

if (!process.versions.electron) {
  const env = { ...process.env, BOB_CHECK_PAINT: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  fs.mkdirSync(profile, { recursive: true });
  const result = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', __filename,
    ...(packaged ? ['--packaged'] : []),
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
  const root = packaged ? path.resolve(__dirname, '..', process.env.BOB_TEST_DIST || 'dist', 'win-unpacked/resources/app.asar') : path.join(__dirname, '..');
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
    const mine = win;
    win.loadURL('bob://app/art-easel.html').catch((e) => { if (!mine.isDestroyed()) throw e; });
    return win;
  }
  const opened = [], sent = [], input = { listWindows: () => opened, front: () => opened.at(-1) };
  const agent = {
    input, vet: async () => {}, open: async (_name, { cmd: [exe, file] }) => {
      assert.equal(exe, 'mspaint.exe');
      assert.equal(path.dirname(file), path.join(profile, 'Bob'));
      assert.ok(fs.existsSync(file));
      assert.ok(!opened.some((w) => w.file === file), 'each launch has a new file');
      opened.push({ id: opened.length + 1, title: path.basename(file) + ' - Paint', exe: 'mspaint', file });
    },
  };
  let cancel, board;
  const canvas = {
    show: (item) => (board = { ...item, id: 'test' }, board.id),
    current: () => board,
  };
  const { studio, easel } = require(path.join(root, 'src/main/parts/art'))({
    input, agent, app: { getPath: (key) => (assert.equal(key, 'pictures'), profile) }, makeWindow,
    talk: {}, parts: { canvas }, settings: { key: () => '' }, eyes: { current: () => ({ bounds: { width: 1920, height: 1080 }, scaleFactor: 1 }) },
    send: (window, name, data) => {
      sent.push(data.name);
      window.webContents.send(name, data);
      if (cancel) setImmediate(cancel);
    },
    listen: (get, name, fn) => ipcMain.on(name, (event, value) => { if (get()?.webContents === event.sender) fn(value); }),
  });
  const { forPaint } = require(path.join(root, 'src/main/art/paint-said'));
  const draw = (wish, signal) => studio.saidPaint(forPaint(wish), { direct: 'typed', signal });
  const stop = new AbortController();
  cancel = () => stop.abort();
  assert.ok((await draw('draw a lighthouse in Paint', stop.signal)).stopped);
  assert.ok(win.isDestroyed(), 'an abandoned render cannot stall the next picture');
  assert.equal(opened.length, 0);
  assert.ok(!fs.existsSync(path.join(profile, 'Bob')));
  cancel = null;
  const prompts = [
    'draw a red circle in Paint', 'draw a blue square in MS Paint', 'open Paint and draw a smiley face',
    'draw a stick figure in Paint', 'draw a red triangle in Paint', 'draw a yellow sun in Paint',
    'draw a green oval in Paint', 'draw a red apple on a white background in Paint for free',
    'draw a red square on a blue background in Paint', 'draw a red circle on a transparent background in Paint',
    'draw a red circle in Paint',
  ];
  for (const wish of prompts) {
    const n = sent.length, started = Date.now(), result = await draw(wish);
    assert.ok(result.ok, wish + ': ' + result.text);
    assert.deepEqual(sent.slice(n), ['picture'], 'one verified PNG, without a second IPC round trip');
    const image = nativeImage.createFromPath(result.file);
    const { width, height } = image.getSize();
    assert.ok(width >= 1024 && height >= 1024);
    const pixels = image.toBitmap(); // BGRA
    const at = (x, y) => (Math.round(height / 2 + y * height) * width + Math.round(width / 2 + x * height)) * 4;
    const rgb = (x, y) => [...pixels.subarray(at(x, y), at(x, y) + 3)].reverse();
    const [r, g, b] = rgb(0, 0), corner = [...pixels.subarray(0, 4)];
    const expected = wish.includes('transparent') ? [0, 0, 0, 0] : wish.includes('blue background') ? [220, 127, 63, 255] : [255, 255, 255, 255];
    assert.deepEqual(corner, expected, wish);
    if (wish.includes('red')) assert.ok(r > g + 60 && r > b + 60, wish + ' ' + rgb(0, 0));
    if (wish.includes('circle')) {
      assert.ok(rgb(0.28, 0)[1] < 180);
      assert.ok(rgb(0, 0.28)[1] < 180);
      assert.deepEqual([...pixels.subarray(at(0.25, 0.25), at(0.25, 0.25) + 4)], expected, 'round rather than square');
    }
    if (wish.includes('blue square')) assert.ok(b > r + 60 && b > g + 35);
    if (wish.includes('green')) assert.ok(g > r + 30 && g > b + 10);
    if (wish.includes('sun') || wish.includes('smiley')) assert.ok(r > 185 && g > 135 && b < 140);
    if (wish.includes('smiley')) {
      assert.ok(rgb(-0.12, -0.07)[0] < 120 && rgb(0.12, -0.07)[0] < 120, 'both eyes');
      assert.ok(rgb(0, 0.17)[0] < 120, 'smile');
    }
    console.log(wish, 'verified and exported in', Date.now() - started, 'ms with simulated Paint');
  }
  assert.equal(opened.length, prompts.length);
  assert.deepEqual(fs.readFileSync(opened[0].file), fs.readFileSync(opened.at(-1).file), 'same scene, distinct files');
  const picture = studio.pictures;
  studio.pictures = () => { throw new Error('unwritable'); };
  const failed = await draw('draw a red circle in Paint');
  assert.ok(!failed.ok);
  assert.match(failed.text, /board/);
  assert.deepEqual(Buffer.from(board.image.split(',')[1], 'base64'), fs.readFileSync(opened[0].file), 'lossless recovery on the board');
  assert.equal(opened.length, prompts.length);
  studio.pictures = picture;
  const next = await draw('draw a blue square in Paint');
  assert.ok(next.ok, next.text);
  assert.equal(fs.readdirSync(path.join(profile, 'Bob')).length, prompts.length + 1);
  const read = await easel.read({ src: board.image, most: 40 });
  assert.equal(Math.max(read.width, read.height), 40);
  win.destroy();
  fs.writeFileSync(path.join(profile, 'passed'), 'yes');
  console.log('Hidden Paint checks passed, including Stop, restart, repeated saves and board recovery.');
}
