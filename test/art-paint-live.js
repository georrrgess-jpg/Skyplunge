'use strict';
// Manual Windows smoke test only. Starts real Paint for two fresh PNGs.
// node test/art-paint-live.js --open-test-pictures [--packaged]
// Leave changed documents, unexpected windows, dialogs, and files alone.
if (process.platform !== 'win32' || !process.argv.includes('--open-test-pictures')) {
  throw new Error('Only run on a disposable Windows desktop with --open-test-pictures.');
}
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const project = path.join(__dirname, '..'), output = path.join(project, 'test-output');
const profile = path.join(home, 'paint-live-profile');
const packaged = process.argv.includes('--packaged');
const root = packaged ? path.resolve(project, process.env.BOB_TEST_DIST || 'dist', 'win-unpacked/resources/app.asar') : project;
const source = (subject) => path.join(home, 'paint-test-pictures', subject + '.png');

if (!process.versions.electron) {
  const env = { ...process.env, BOB_LIVE_PAINT: 'test-pictures' };
  delete env.ELECTRON_RUN_AS_NODE;
  require('node:child_process').execFileSync(process.execPath, [
    path.join(__dirname, 'art-paint-electron.js'), '--prepare-paint-fixtures', ...(packaged ? ['--packaged'] : []),
  ], { windowsHide: true, stdio: 'inherit' });
  fs.mkdirSync(output, { recursive: true });
  fs.mkdirSync(profile, { recursive: true });
  const result = require('node:child_process').spawnSync(require('electron'), [
    '--user-data-dir=' + profile, '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND',
    __filename, '--open-test-pictures', ...(packaged ? ['--packaged'] : []),
  ], { env, windowsHide: true, stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} else {
  const { app } = require('electron');
  assert.equal(process.env.BOB_LIVE_PAINT, 'test-pictures');
  assert.equal(app.commandLine.getSwitchValue('user-data-dir'), profile);
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  app.disableHardwareAcceleration();
  app.on('window-all-closed', () => {});
  app.whenReady().then(run).then(() => app.exit(0), (e) => { console.error(e.message); app.exit(1); });
}

async function run() {
  const electron = require('electron');
  const { saveDrawing, showsFile } = require(path.join(root, 'src/main/art/paint-file'));
  const { paintLauncher } = require(path.join(root, 'src/main/art/paint-launch'));
  const native = require(path.join(root, 'src/main/art/paint-windows'));
  const desk = require(path.join(root, 'src/main/input/win32')), input = native.windows();
  const empty = () => assert.equal(input.listWindows().length, 0, 'An existing Paint window must be left alone.');
  const log = (...items) => console.log(new Date().toISOString(), ...items);
  empty();
  const dir = fs.mkdtempSync(path.join(output, 'paint-smoke-'));
  log('Fresh copies in', path.basename(dir));
  const images = ['rocket', 'apple'].map((name) => ({ name, bytes: fs.readFileSync(source(name)) }));
  let quit;
  const open = paintLauncher({ electron, talk: {}, note: log, onQuit: (fn) => (quit = fn) });
  try {
    for (const { name, bytes } of images) {
      const signal = new AbortController().signal;
      const file = await saveDrawing(dir, name + ' smoke', bytes, signal);
      const plan = native.request(file);
      assert.ok(plan, 'No registered Paint editor or system Paint.');
      const size = electron.nativeImage.createFromPath(file).getSize();
      assert.ok(size.width > 0 && size.height > 0);
      log(name, size, plan.className ? 'registered Paint Edit' : 'system Paint');
      empty();
      const start = Date.now();
      let warnings = 0;
      const result = await open(file, signal, () => { warnings++; log('Hang detected'); });
      assert.equal(result, 'opened', 'Could not verify Paint opening the file. Left the PNG and any windows in place.');
      const drawing = input.listWindows().find((w) => showsFile(w, file));
      assert.ok(drawing?.pid && !/^[*●•]/.test(drawing.title), 'Could not verify a clean new Paint window.');
      log('Matched', drawing.title, 'after', Date.now() - start, 'ms');
      const same = () => {
        const now = input.lookup(drawing.id);
        assert.ok(now, desk.exists(drawing.id) ? 'Paint window identity no longer available.' : 'Original Paint window closed.');
        assert.ok(now.pid === drawing.pid, 'A different process took the window.');
        assert.ok(now.title === drawing.title, 'Paint changed document or title.');
        assert.ok(showsFile(now, file), 'The Paint drawing is no longer visible.');
        return true;
      };
      for (let i = 1; i <= 19; i++) {
        await wait(5000);
        same();
        if (!input.raw.responsive(drawing.id)) {
          log(name, 'missed a reply', Date.now() - start, 'ms');
          await wait(1000);
          same();
          assert.ok(input.raw.responsive(drawing.id), 'Paint stopped responding. Left it alone.');
        }
        if (i % 4 === 0 || i === 19) log(name, i, 'responsive checks in', Date.now() - start, 'ms');
      }
      assert.equal(warnings, 0);
      assert.ok(fs.readFileSync(file).equals(bytes), 'The file changed. Left it alone.');
      assert.ok(input.listWindows().length === 1 && !desk.popupsOver(drawing.id).length &&
        input.raw.responsive(drawing.id) && same(), 'A window or dialog changed. Left it alone.');
      // Only a normal close of the one verified, unchanged test window.
      // If Paint opens a save prompt it belongs to the user.
      assert.ok(desk.closeWindow(drawing.id));
      for (let i = 0; i < 30 && desk.exists(drawing.id); i++) await wait(100);
      assert.ok(!desk.exists(drawing.id), 'Paint is still open. No further input sent.');
      log(name, 'test window closed normally');
    }
  } finally { quit(); }
}
