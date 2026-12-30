'use strict';
// node test/program-closed-electron.js
// The hidden room in which programs are looked at, with pages that try to get out of it: a server beside it must never hear a
// word, no file outside is read, nothing that waits for a person holds it up, and an endless loop ends. Then a whole
// conversation in it: a poor first answer, a small change, a better picture. Needs a screen (xvfb-run on Linux).
const { home } = require('./own-home');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

if (!process.versions.electron) {
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  const r = require('node:child_process').spawnSync(require('electron'), [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--disable-gpu', `--user-data-dir=${path.join(home, 'closed')}`, __filename], { env, stdio: ['ignore', 'inherit', 'pipe'], timeout: 110000 });
  process.stderr.write(String(r.stderr).split('\n').filter((l) => l && !/ERROR:|dbus|libva|Failed to connect|dconf|Crashing because hung/i.test(l)).join('\n'));
  process.exitCode = r.status ?? 1;
} else {
  const { app } = require('electron');
  app.on('window-all-closed', () => {});
  app.whenReady().then(all).then(() => app.exit(0), (e) => { console.error(e); app.exit(1); });
}

const page = (body, title = 'Out') => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body>${body}</body></html>`;

async function all() {
  const { look, within } = require('../src/main/craft/program/page'), http = require('node:http'), { BrowserWindow } = require('electron');
  const top = fs.mkdtempSync(path.join(home, 'closed-')), heard = [];
  const server = http.createServer((q, r) => { heard.push(q.url); r.end('ok'); });
  server.on('upgrade', (q, s) => { heard.push(`ws ${q.url}`); s.destroy(); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const at = `127.0.0.1:${server.address().port}`, secret = path.join(top, 'secret.txt');
  fs.writeFileSync(secret, 'SECRET');
  const room = (name, files) => { const dir = path.join(top, name); for (const [n, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, n)), { recursive: true }); fs.writeFileSync(path.join(dir, n), t); } return { dir, out: path.join(top, `${name}-pictures`), main: 'index.html' }; };

  const out = await look(room('out', { 'data.json': '{}', 'two.html': page('<h1>Two</h1><a href="index.html">Back</a>'), 'index.html': page(`<h1>Out</h1>
    <img src="http://${at}/img" alt="x"><iframe src="file://${secret}" title="x"></iframe><a href="two.html">Two</a> <button id="go">Go</button> <button id="ask">Ask</button> <button id="save">Save</button> <button id="leave">Leave</button>
    <script>
    fetch('http://${at}/fetch').catch(() => {}); fetch('data.json').catch(() => {});
    try { new WebSocket('ws://${at}/socket'); } catch {}
    navigator.sendBeacon('http://${at}/beacon', 'x');
    const x = new XMLHttpRequest(); x.open('GET', 'file://${secret}'); x.onload = () => { document.title = x.responseText; }; try { x.send(); } catch {}
    const s = document.createElement('script'); s.src = 'http://${at}/script.js'; document.body.append(s);
    document.getElementById('go').onclick = () => { window.open('http://${at}/open'); };
    document.getElementById('ask').onclick = () => { alert('a'); if (confirm('Sure?')) document.body.append(prompt('Name?', 'Ann')); };
    document.getElementById('save').onclick = () => { const a = document.createElement('a'); a.download = 'list.csv'; a.href = URL.createObjectURL(new Blob(['a'])); a.click(); };
    document.getElementById('leave').onclick = () => { location.href = 'http://${at}/leave'; };
    try { const p = new RTCPeerConnection({ iceServers: [{ urls: 'stun:${at}' }] }); p.createDataChannel('x'); p.createOffer().then((o) => p.setLocalDescription(o)); } catch {}
    </script>`) }));
  const r = out.report;
  assert.deepEqual(heard, [], 'nothing got out');
  assert.equal(r.pages['index.html'].desk.title, 'Out', 'no file outside was read');
  assert.ok(r.asked.some((u) => u.includes('/fetch')) && r.asked.some((u) => u.includes('/img')), r.asked.join());
  assert.deepEqual(r.own, ['data.json']);
  assert.deepEqual(r.did.said.map((s) => s.split(':')[0]).slice(0, 3), ['alert', 'confirm', 'prompt']);
  assert.ok(r.did.saves.includes('list.csv'), 'a download is only noted down');
  assert.equal(r.press.dead.length + r.press.still.length, 0, JSON.stringify(r.press));
  console.log('ok  nothing gets out, and nothing holds it up');

  for (const [name, body] of [['loop', '<h1>x</h1><script>while (true) {}</script>'], ['later', '<h1>x</h1><button onclick="for (;;) {}">Go</button>']]) {
    const from = Date.now();
    await assert.rejects(look(room(name, { 'index.html': page(body) })), (e) => e.mend && /never ends/.test(e.message));
    assert.ok(Date.now() - from < 30000);
  }
  await assert.rejects(within(() => new Promise(() => {}), 0, { dir: top, ms: 300 }), (e) => e.mend);
  const gone = new AbortController(), going = look({ ...room('stop', { 'index.html': page('<h1>x</h1>') }), signal: gone.signal });
  setTimeout(() => gone.abort(), 300);
  await assert.rejects(going, /stopped/);
  await new Promise((d) => setTimeout(d, 300));
  assert.equal(BrowserWindow.getAllWindows().length, 0, 'no window is left');
  console.log('ok  an endless loop ends, “stop” stops, and no window is left');

  // A poor first answer is told what is wrong with it, and what comes of a small change is what is kept.
  const { make } = require('../src/main/craft/maker'), { Craft } = require('../src/main/craft'), critic = require('../src/main/critic'), tool = require('../src/main/craft/tools/program');
  const poor = `=== index.html ===\n${page('<main><h1>Cups of water</h1><p id="n" style="color:#ddd">0 of 8</p><button id="more">+</button><button id="less">One less</button></main><script src="water.js"></script>', 'Water').replace(/></g, '>\n<')}\n=== water.js ===\n'use strict';\nlet cups = 0;\nconst show = () => { document.getElementById('n').textContent = \`\${cups} of 8\`; };\ndocument.getElementById('more').addEventListener('click', () => { cups += 1; show(); });`;
  const replies = [`title: Water\noptions: kind=web, main=index.html\n\`\`\`\n${poor}\n\`\`\``,
    'score: 4\nwrong: “One less” does nothing | the number cannot be read\n```change\n<<<<\n<p id="n" style="color:#ddd">0 of 8</p>\n====\n<p id="n" style="color:#333">0 of 8</p>\n>>>>\n<<<<\ndocument.getElementById(\'more\').addEventListener(\'click\', () => { cups += 1; show(); });\n====\ndocument.getElementById(\'more\').addEventListener(\'click\', () => { cups += 1; show(); });\ndocument.getElementById(\'less\').addEventListener(\'click\', () => { cups = Math.max(0, cups - 1); show(); });\n>>>>\n```',
    'score: 7\nwrong: nothing\ndone Your water counter is ready.'];
  const told = [], made = await make({ tool, craft: new Craft({ tools: new Map([['program', tool]]) }), critic, request: 'a page that counts my cups of water', dir: path.join(top, 'made'), rounds: 2, think: async (input) => (told.push(input), replies.shift()) });
  const said = told[1].at(-1).content.filter((c) => c.text).map((c) => c.text).join('\n');
  assert.match(said, /Nothing listens to these buttons: One less/);
  assert.match(said, /Hard to read: <p id="n">/);
  assert.equal(told[1].at(-1).content.filter((c) => c.type === 'input_image').length, 2);
  assert.doesNotMatch(told[2].at(-1).content.map((c) => c.text || '').join('\n'), /Nothing listens|Hard to read/);
  assert.deepEqual([made.rounds, made.score, made.said], [2, 7, 'Your water counter is ready.']);
  assert.match(made.source, /Math\.max/);
  console.log('ok  what was wrong is told, mended and looked at again');
  server.close();
}
