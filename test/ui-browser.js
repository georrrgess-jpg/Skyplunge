// Headless Chromium for ui-smoke.js. A private pipe carries commands and local files,
// so there is no listening port, browser profile to reuse, or web server to start.
'use strict';
const { home } = require('./own-home');
const { spawn } = require('node:child_process');
const { EventEmitter, once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');

const origin = 'https://bob.invalid';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', png: 'image/png', svg: 'image/svg+xml' };
const executable = [
  process.env.BOB_TEST_CHROME,
  ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)']].filter(Boolean).flatMap((base) =>
    ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].map((name) => path.join(base, name))),
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find((name) => name && fs.existsSync(name));

// Only the renderer and its bundled assets are visible at the synthetic origin.
function resource({ request: { url, method }, requestId }, errors) {
  const { origin: site, pathname } = new URL(url);
  const mime = types[path.extname(pathname).slice(1)];
  const answer = { requestId, responseCode: 404 };
  if (site !== origin || method !== 'GET' || !/^\/(?:[\w-]+\/)*[\w.-]+$/.test(pathname)) errors.push('Blocked external request');
  else if (pathname === '/favicon.ico') answer.responseCode = 204;
  else if (mime) {
    const file = path.join(__dirname, '..', pathname.startsWith('/assets/') ? '' : 'src/renderer', pathname);
    if (fs.existsSync(file)) {
      answer.responseCode = 200;
      answer.responseHeaders = [
        { name: 'Content-Type', value: mime },
        { name: 'Permissions-Policy', value: 'camera=(), microphone=(), display-capture=(), geolocation=(), clipboard-read=(), clipboard-write=()' },
      ];
      answer.body = fs.readFileSync(file).toString('base64');
    } else if (!pathname.endsWith('.js')) errors.push('Missing ' + pathname);
    // Home speculatively imports optional pages. A missing required module fails
    // the view's ready check or produces a renderer error when the page opens.
  } else errors.push('Unexpected resource ' + pathname);
  return answer;
}

function launch({ grayscaleText = false } = {}) {
  if (!executable) throw new Error('Set BOB_TEST_CHROME to an installed Chromium executable.');
  const child = spawn(executable, [
    ...(grayscaleText ? ['--disable-lcd-text'] : []),
    '--headless', '--remote-debugging-pipe', '--no-startup-window', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + fs.mkdtempSync(path.join(home, 'ui-')), '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--disable-client-side-phishing-detection',
    '--disable-domain-reliability', '--disable-features=OptimizationHints,MediaRouter', '--disable-breakpad',
    '--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND', '--metrics-recording-only', '--mute-audio',
  ], { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
  const events = new EventEmitter(), pending = new Map();
  let id = 0, buffer = '', awake = false; // the first page waits for the browser to start, which takes long on a busy PC
  const failed = (e) => { for (const entry of pending.values()) entry.reject(e); };
  child.on('error', failed);
  child.once('exit', (code) => failed(new Error('Chromium exited ' + code)));
  child.stdio[3].on('error', failed);
  child.stdio[4].setEncoding('utf8').on('data', (data) => {
    const messages = (buffer + data).split('\0');
    buffer = messages.pop();
    for (const raw of messages) {
      const msg = JSON.parse(raw), call = pending.get(msg.id);
      if (call) msg.error ? call.reject(new Error(msg.error.message)) : call.resolve(msg.result);
      else if (msg.method) events.emit(msg.sessionId, msg);
    }
  });
  function send(method, params = {}, sessionId) {
    const n = ++id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(method + ' timed out')), awake ? 8000 : 60000);
      pending.set(n, { resolve, reject, timer });
      child.stdio[3].write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
    }).finally(() => { clearTimeout(pending.get(n).timer); pending.delete(n); });
  }
  async function page(t) {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { browserContextId, url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    awake = true;
    const call = (method, params) => send(method, params, sessionId);
    const errors = [];
    t?.after(async () => {
      events.removeAllListeners(sessionId);
      await send('Target.disposeBrowserContext', { browserContextId });
    });
    events.on(sessionId, ({ method, params }) => {
      if (method === 'Fetch.requestPaused') call('Fetch.fulfillRequest', resource(params, errors)).catch((e) => errors.push(e.message));
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((x) => x.description || x.value).join(' '));
    });
    await call('Runtime.enable');
    await call('Fetch.enable');
    await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    async function evaluate(fn, arg) {
      const expression = '(' + fn + ')(' + JSON.stringify(arg) + ')';
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
      return result.value;
    }
    async function waitFor(fn) {
      for (let end = Date.now() + 12000; Date.now() < end; await pause(30)) {
        if (await evaluate(fn)) return;
        if (errors.length) break;
      }
      throw new Error(errors.join('\n') || 'Timed out waiting for ' + fn);
    }
    async function open(file, width, height, init, fixture) {
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      if (process.env.BOB_TEST_CLOCK) await call('Page.addScriptToEvaluateOnNewDocument', { source: require('./daytime').page });
      await call('Page.addScriptToEvaluateOnNewDocument', { source: '(' + init + ')(' + JSON.stringify(fixture) + ')' });
      await call('Page.enable');
      await call('Page.navigate', { url: origin + '/' + file + '.html' });
      await waitFor(() => window.ready);
    }
    async function press(key) {
      const windowsVirtualKeyCode = { Enter: 13, ArrowUp: 38, ArrowDown: 40, Tab: 9, Escape: 27 }[key];
      for (const type of ['keyDown', 'keyUp']) await call('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode, text: key === 'Enter' && type === 'keyDown' ? '\r' : '' });
    }
    // The subset of Playwright's page used by the shared checks in access-checks.js.
    return {
      open, errors, waitFor, evaluate, keyboard: { press }, type: (text) => call('Input.insertText', { text }),
      context: () => ({ newCDPSession: () => ({ send: call, detach() {} }) }),
      screenshot: async () => Buffer.from((await call('Page.captureScreenshot')).data, 'base64'),
      async addStyleTag({ content }) {
        await evaluate((css) => document.head.append(Object.assign(document.createElement('style'), { id: 'test-style', textContent: css })), content);
        return { evaluate: () => evaluate(() => document.getElementById('test-style').remove()) };
      },
    };
  }
  async function close() {
    if (child.exitCode !== null) return;
    const exited = once(child, 'exit', { signal: AbortSignal.timeout(30000) });
    try {
      // The browser can exit before it acknowledges the close command.
      const [[code]] = await Promise.all([exited, send('Browser.close').catch((e) => { if (child.exitCode !== 0) throw e; })]);
      if (code !== 0) throw new Error('Chromium exited ' + code);
    } finally {
      child.stdio[3].destroy();
      child.stdio[4].destroy();
      if (child.exitCode === null) child.kill();
    }
  }
  return { page, close };
}

module.exports = { launch };
