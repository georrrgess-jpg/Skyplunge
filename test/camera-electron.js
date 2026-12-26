'use strict';
// Run with node test/camera-electron.js. Two sandboxed, hidden windows, one synthetic video frame.
// No Bob startup, microphone or display stream. The child must never inherit the user's Electron profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');

if (!process.versions.electron) {
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-synthetic-camera-'));
  try {
    const env = { ...process.env, BOB_CAMERA_TEST_PROFILE: profile };
    // Developer shells may set this for launching Node tools via Electron.
    delete env.ELECTRON_RUN_AS_NODE;
    const result = require('node:child_process').spawnSync(require('electron'), [
      '--user-data-dir=' + profile, '--use-fake-device-for-media-stream', '--disable-background-networking',
      '--host-resolver-rules=MAP * ~NOTFOUND', __filename,
    ], { windowsHide: true, timeout: 55000, stdio: 'inherit', env });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  }
} else {
  const { app, BrowserWindow, protocol, session } = require('electron');
  const profile = process.env.BOB_CAMERA_TEST_PROFILE;
  if (!profile || app.commandLine.getSwitchValue('user-data-dir') !== profile || !app.commandLine.hasSwitch('use-fake-device-for-media-stream') || app.commandLine.hasSwitch('use-fake-ui-for-media-stream')) {
    console.error('This test must be started with node test/camera-electron.js');
    app.exit(1);
  } else {
    app.setPath('userData', profile);
    app.setPath('sessionData', profile);
    app.disableHardwareAcceleration();
    protocol.registerSchemesAsPrivileged([{ scheme: 'bob', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
    const events = [];
    setTimeout(() => { console.error('Synthetic camera timed out', events); app.exit(1); }, 45000);
    app.whenReady().then(async () => {
      const ses = session.defaultSession;
      ses.webRequest.onBeforeRequest((req, done) => done({ cancel: !req.url.startsWith('bob://') }));
      protocol.handle('bob', (req) => {
        if (['bob://window/home.html', 'bob://app/capture.html'].includes(req.url)) return new Response('<!doctype html><title>Test</title>', { headers: { 'content-type': 'text/html' } });
        const file = { 'bob://window/home/camera.js': 'home/camera.js', 'bob://window/icons.js': 'icons.js' }[req.url];
        return file ? new Response(fs.readFileSync(path.join(__dirname, '../src/renderer', file)), { headers: { 'content-type': 'text/javascript' } }) : new Response('', { status: 404 });
      });
      const make = () => new BrowserWindow({ show: false, focusable: false, skipTaskbar: true, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
      const capture = make(), home = make();
      // The real camera part checks the foreground. Stand in for a focused
      // window only at this boundary, so the test never takes desktop focus.
      let focused = false, api;
      const front = Object.assign(new EventEmitter(), { webContents: home.webContents, isVisible: () => focused, isFocused: () => focused, isDestroyed: () => false, setContentProtection() {} });
      const camera = require('../src/main/parts/camera')({
        talk: Object.assign(new EventEmitter(), { use() {} }),
        home: { window: () => front, page: (_, handlers) => { api = handlers; } },
      });
      const record = (type, wc, permission, origin, details, allowed) => {
        if (permission === 'media') {
          const { isMainFrame, mediaTypes, mediaType, requestingUrl, securityOrigin } = details;
          events.push({ type, url: wc?.getURL(), origin, isMainFrame, mediaTypes, mediaType, requestingUrl, securityOrigin, allowed });
        }
        return allowed;
      };
      require('../src/main/camera/access').mediaAccess({
        setPermissionRequestHandler: (handler) => ses.setPermissionRequestHandler((wc, p, done, d) => handler(wc, p, (ok) => done(record('request', wc, p, '', d, ok)), d)),
        setPermissionCheckHandler: (handler) => ses.setPermissionCheckHandler((wc, p, origin, d) => record('check', wc, p, origin, d, handler(wc, p, origin, d))),
      }, { capture: () => capture, home: () => home, camera: () => camera });
      await Promise.all([home.loadURL('bob://window/home.html'), capture.loadURL('bob://app/capture.html')]);
      const query = (win, name) => win.webContents.executeJavaScript('navigator.permissions.query({ name: "' + name + '" }).then(p => p.state)');
      const take = (win) => win.webContents.executeJavaScript(`(async () => {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
          stream.getTracks().forEach(t => t.stop());
          return 'unexpected grant';
        } catch (e) { return e.name; }
      })()`);
      const id = api.here();
      assert.throws(() => api.arm(id), /front/);
      focused = true;
      // Query capabilities without ever starting an audio track.
      await Promise.all([query(home, 'microphone'), query(capture, 'microphone'), query(home, 'camera')]);
      assert.equal(await take(home), 'NotAllowedError');
      assert.ok(events.some((e) => e.type === 'check' && e.mediaType === 'video' && !e.allowed));
      api.arm(id);
      assert.equal(await take(capture), 'NotAllowedError');
      const result = await home.webContents.executeJavaScript(`(async () => {
        const { takeOne } = await import('./home/camera.js');
        let track;
        const frame = await takeOne(new AbortController().signal, { async getUserMedia(options) {
          if (options.audio !== false) throw new Error('Audio is forbidden');
          const s = await navigator.mediaDevices.getUserMedia(options);
          track = s.getVideoTracks()[0];
          return s;
        } });
        try { return [frame.width > 0 && frame.height > 0, track.readyState, /^fake/i.test(track.label)]; }
        finally { frame.close(); }
      })()`);
      assert.deepEqual(result, [true, 'ended', true]);
      assert.equal(await take(home), 'NotAllowedError');
      api.off(id);
      assert.equal(await take(home), 'NotAllowedError');
      api.leave(id);
      for (const win of [home, capture]) {
        assert.ok(!win.isVisible());
        assert.ok(events.some((e) => e.type === 'check' && e.mediaType === 'audio' && e.url === win.webContents.getURL() && e.allowed));
      }
      const requests = events.filter((e) => e.type === 'request');
      assert.deepEqual(requests.map((e) => [e.url, e.allowed]), [
        [home.webContents.getURL(), false],
        [capture.webContents.getURL(), false],
        [home.webContents.getURL(), true],
        [home.webContents.getURL(), false],
        [home.webContents.getURL(), false],
      ]);
      for (const e of requests) {
        assert.ok(e.isMainFrame);
        assert.deepEqual(e.mediaTypes, ['video']);
      }
      console.log('PASS: one synthetic frame, tracks stopped, unarmed requests denied, audio permission checks accepted.');
      app.exit(0);
    }).catch((error) => { console.error(error, events); app.exit(1); });
  }
}
