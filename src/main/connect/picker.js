'use strict';
// Let the account owner grant one Drive file with Google's Picker. No bearer in
// a URL, saved file, Bob renderer, browser history or navigation response. A
// one-use fragment authorizes a same-origin POST from this temporary page.
const http = require('node:http');
const { randomBytes } = require('node:crypto');
const { valid } = require('../library/drive');

function html(nonce) {
  return '<!doctype html><meta charset="utf-8"><title>Choose a file for Bob</title>' +
    '<style nonce="' + nonce + '">body{background:#101722;color:#eaf3f5;font:18px/1.6 system-ui;text-align:center;margin:12vh auto;max-width:32em}</style>' +
    '<h1>Choose a file for Bob</h1><p id="status">Opening Google Picker…</p><script nonce="' + nonce + '">' +
    '(' + browser.toString() + ')()</script>';
}

function browser() {
  const ticket = location.hash.slice(1);
  history.replaceState(null, '', '/');
  const say = (s) => { document.getElementById('status').textContent = s; };
  const post = (path, value) => fetch(path, { method: 'POST', headers: { 'X-Bob-Picker': ticket }, body: value, cache: 'no-store' });
  async function finish(value) {
    try {
      if (!(await post('/finish', value)).ok) throw Error();
      say(value ? 'Return to Bob to review your file. You can close this tab.' : 'No file chosen. You can close this tab.');
    } catch { say('This selection expired. Choose the file again in Bob.'); }
  }
  const fail = () => { say('Couldn’t open Google Picker. Check the registration in Bob and try again.'); post('/error').catch(() => {}); };
  const script = document.createElement('script');
  script.src = 'https://apis.google.com/js/api.js';
  script.onerror = fail;
  script.onload = () => gapi.load('picker', { callback: async () => {
    try {
      const { token, pickKey, projectNumber } = await (await post('/grant')).json();
      const p = google.picker;
      new p.PickerBuilder().addView(new p.DocsView(p.ViewId.DOCS).setIncludeFolders(true))
        .setOAuthToken(token).setAppId(projectNumber).setDeveloperKey(pickKey)
        .setOrigin(location.origin).setCallback((data) => {
          if (data.action === p.Action.PICKED) finish(data.docs[0].id);
          if (data.action === p.Action.CANCEL) finish('');
        }).build().setVisible(true);
    } catch { fail(); }
  }, onerror: fail, timeout: 15000, ontimeout: fail });
  document.head.append(script);
}

async function choose({ pass, config, open, signal, wait = 180000 }) {
  if (!config?.pickKey || !config.projectNumber) throw Error('Add a Google Picker key and project number under Connections first.');
  await pass.ensure('driveFile');
  const token = await pass.get(), ticket = randomBytes(32).toString('hex'), nonce = randomBytes(20).toString('base64');
  pass.require('driveFile');
  signal = pass.life?.signal ? AbortSignal.any([signal, pass.life.signal]) : signal;
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    let origin, issued = false, done = false;
    const server = http.createServer({ maxHeaderSize: 4096 }, async (req, res) => {
      const reply = (code, data = '', type = 'text/plain') => {
        res.writeHead(code, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'origin',
          'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Opener-Policy': 'same-origin', Connection: 'close',
          'Content-Security-Policy': "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'nonce-" + nonce +
            "' https://apis.google.com https://www.gstatic.com; style-src 'unsafe-inline'; frame-src https://*.google.com https://*.googleusercontent.com; connect-src 'self' https://*.googleapis.com https://*.google.com; img-src data: https://*.gstatic.com https://*.google.com" });
        res.end(data);
      };
      if (done || 'http://' + req.headers.host !== origin) return reply(403);
      if (req.method === 'GET' && req.url === '/') return reply(200, html(nonce), 'text/html');
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-bob-picker'] !== ticket) return reply(403);
      if (!issued && req.url === '/grant') {
        issued = true;
        return reply(200, JSON.stringify({ token, pickKey: config.pickKey, projectNumber: config.projectNumber }), 'application/json');
      }
      if (req.url === '/error') { reply(200); return end(Error('Google Picker failed. Check the project number, key and enabled APIs.')); }
      if (!issued || req.url !== '/finish') return reply(400);
      let id = '';
      try {
        for await (const chunk of req) {
          id += chunk;
          if (id.length > 256) return reply(400);
        }
      } catch { return; }
      if (id && !valid(id)) return reply(400);
      reply(200);
      end(null, id);
    });
    function end(err, value) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      server.close();
      const close = setTimeout(() => server.closeAllConnections(), 300);
      close.unref?.();
      if (err) reject(err);
      else resolve(value);
    }
    const stop = () => end(Error('File selection ended. Try again when you’re ready.'));
    const timer = setTimeout(stop, wait);
    signal.addEventListener('abort', stop, { once: true });
    server.once('error', stop);
    server.listen(0, '127.0.0.1', () => {
      if (done) return server.close();
      origin = 'http://127.0.0.1:' + server.address().port;
      Promise.resolve().then(() => open(origin + '/#' + ticket)).catch(stop);
    });
  });
}
module.exports = { choose };
