'use strict';
// The way of a user who has the last published Bob and gets this one: install, use, install over it, use, remove. Plain Node runs
// it beside the installed Bob.exe, in the job "Build installer" of .github/workflows/windows.yml:   node test/installed.js
//
// The installed Bob knows no test switch and talks to nobody but OpenAI, and that stays so. This script attaches to him from outside,
// as a developer would (--inspect), and plays the model there before there is any key. api.openai.com also leads nowhere meanwhile.
//
// It installs and removes Bob, so it only runs on a PC of GitHub that is thrown away. INSTALLED_TRY='["old","args"]|["new"]' starts
// two programs as they are instead, with a folder of their own (BOB_USER_DATA), to try the script itself.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const { wishes } = require('./craft-wishes');

const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'test-output'), PORT = 9339, REPO = 'georrrgess-jpg/skyplunge', OURS = require('../package.json').version;
const TRY = process.env.INSTALLED_TRY?.split('|').map((x) => JSON.parse(x)), win = process.platform === 'win32';
if (!TRY && !(win && process.env.GITHUB_ACTIONS === 'true')) { console.log('This installs and removes Bob. It only runs on a PC of GitHub.'); process.exit(2); }
const results = [], sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (name, ok, info = '') => (results.push(!!ok), console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== '' ? `  (${info})` : ''}`), !!ok);
const until = async (what, ms, every = 200) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(every)) { const got = await Promise.resolve().then(what).catch(() => null); if (got) return got; } return null; };
const under = (dir) => { let l = []; try { l = fs.readdirSync(dir, { withFileTypes: true }); } catch {} return l.flatMap((f) => (f.isDirectory() ? under(path.join(dir, f.name)) : [path.join(dir, f.name)])); };
const sum = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
/** For what lies outside Bob, such as a download that is refused: said, and no fault of his. */
class LeftOut extends Error {}

const LOCAL = process.env.LOCALAPPDATA || '', HOME = path.join(LOCAL, 'Programs', 'bob'), EXE = path.join(HOME, 'Bob.exe');
const DATA = TRY ? process.env.BOB_USER_DATA : path.join(process.env.APPDATA || '', 'Bob');

/** One Bob that runs, seen from outside. */
class Running {
  static async start(command, args = []) {
    const b = new Running(), out = fs.openSync(path.join(OUT, 'installed.log'), 'a');
    b.command = command; b.args = args;
    Running.last = b;
    b.child = spawn(command, [...args, `--inspect=127.0.0.1:${PORT}`], { stdio: ['ignore', out, out], env: { ...process.env, BOB_OPENAI_KEY: '', BOB_TEST: '' } });
    b.over = new Promise((r) => b.child.once('exit', (code) => r((b.gone = true, code))));
    const at = await until(async () => (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json())[0].webSocketDebuggerUrl, 60000);
    if (!at) throw new Error(b.gone ? 'he closed at once' : 'he cannot be attached to');
    b.ws = new WebSocket(at); b.n = 0; b.waits = new Map();
    b.ws.onmessage = (e) => { const m = JSON.parse(e.data), w = b.waits.get(m.id); if (w) b.waits.delete(m.id), m.error ? w[1](new Error(m.error.message)) : w[0](m.result); };
    await new Promise((r, no) => ((b.ws.onopen = r), (b.ws.onerror = () => no(new Error('no connection')))));
    return b;
  }
  send(method, params = {}) { const id = ++this.n; return new Promise((r, no) => { this.waits.set(id, [r, no]); this.ws.send(JSON.stringify({ id, method, params })); setTimeout(() => this.waits.delete(id) && no(new Error(`${method} takes too long`)), 40000).unref(); }); }
  /** Runs a function inside his main process. Only what can be written as JSON goes in and comes out. */
  async run(fn, ...args) {
    const r = await this.send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split('\n')[0] || r.exceptionDetails.text);
    return r.result.value;
  }
  /** The one that he made of a class of his, kept for run() as it.NAME. */
  async find(name, file, cls) {
    const proto = await until(async () => { const r = await this.send('Runtime.evaluate', { expression: `Object.values(process.getBuiltinModule('module')._cache).find((m) => m.filename?.replaceAll('\\\\', '/').endsWith('src/main/${file}')).exports.${cls}.prototype` }); return r.exceptionDetails ? '' : r.result.objectId; }, 30000);
    if (!proto) throw new Error(`${file} is not loaded`);
    const found = await until(async () => { const { objects } = await this.send('Runtime.queryObjects', { prototypeObjectId: proto }); const r = await this.send('Runtime.callFunctionOn', { objectId: objects.objectId, functionDeclaration: `function () { (globalThis.it ||= {}).${name} = this[0]; return this.length; }`, returnByValue: true }); return r.result.value; }, 30000);
    if (!found) throw new Error(`there is no ${cls}`);
  }
  /** Runs a function in the window that people see. */
  page(fn, ...args) { return this.windowOf('home.html', fn, ...args); }
  windowOf(name, fn, ...args) { return this.run((n, code) => { const w = process.getBuiltinModule('module')._load('electron').BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes(n)); return w && w.isVisible() ? w.webContents.executeJavaScript(code) : null; }, name, `(${fn})(...${JSON.stringify(args)})`); }
  async picture(name) {
    const png = await this.run(async () => { const w = process.getBuiltinModule('module')._load('electron').BrowserWindow.getAllWindows().find((x) => /home\.html/.test(x.webContents.getURL())), p = await w.webContents.capturePage(); return [p.toPNG().toString('base64'), p.resize({ width: 640 }).toJPEG(62).toString('base64')]; }).catch(() => null);
    if (png) fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(png[0], 'base64')), console.log(`look ${name}.png ${png[1]}`);
  }
  /** As somebody who starts him once more from the desktop. */
  again() { return new Promise((r) => spawn(this.command, this.args, { stdio: 'ignore', env: { ...process.env, BOB_OPENAI_KEY: '', BOB_TEST: '' } }).once('exit', r)); }
  async quit() {
    await this.run(() => { setTimeout(() => process.getBuiltinModule('module')._load('electron').app.quit(), 600); }).catch(() => {});
    try { this.ws.close(); } catch {} // at its end Node waits for whoever is still attached
    const code = await Promise.race([this.over, sleep(20000).then(() => 'late')]);
    if (code === 'late') this.child.kill();
    return code;
  }
}

const SET = { look: 'light', units: 'c', budget: 7, callMe: 'sound', accent: '#3366ff' }, SAID = 'remind me tomorrow at 9 to call the bank';
const text = (b) => b.page(() => document.body.innerText);
/** Presses what has these words on it. */
const press = (b, words) => b.page((w) => { const e = [...document.querySelectorAll('button, [role=tab], a')].find((x) => x.offsetParent && x.innerText.trim().split('\n')[0].trim() === w); e?.click(); return !!e; }, words);

async function published() {
  const ask = (p) => fetch(`https://api.github.com/repos/${REPO}/${p}`, { headers: { 'User-Agent': 'installer-check', ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }) } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status}`))));
  try {
    const all = await ask('releases?per_page=10'), old = all.find((r) => !r.draft && !r.prerelease ), a = old.assets.find((x) => /^Bob-Setup.*\.exe$/.test(x.name)), to = path.join(os.tmpdir(), 'Bob-Setup-before.exe');
    const r = await fetch(a.browser_download_url);
    if (!r.ok) throw new Error(`${r.status}`);
    fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
    if (a.digest && a.digest !== `sha256:${sum(to)}`) throw new Error('it did not arrive whole');
    return { file: to, version: old.tag_name.slice(1), size: a.size };
  } catch (e) { throw new LeftOut(`the published Bob could not be fetched: ${e.message}`); }
}
function install(file) {
  const from = Date.now(), r = spawnSync(file, ['/S'], { timeout: 240000 });
  return { ok: !r.error && r.status === 0 && fs.existsSync(EXE), info: `${r.error?.message || `code ${r.status}`}, ${Math.round((Date.now() - from) / 1000)} s` };
}
/** How his last jobs ended, as he keeps it himself: without it nobody knows from outside why nothing came. */
const lastJobs = async () => { await sleep(1500); try { return JSON.parse(fs.readFileSync(path.join(DATA, 'crew.json'), 'utf8')).past.slice(0, 3).map((j) => `${j.title}: ${j.state}, ${j.step || ''}, ${j.line || ''}`).join(' | '); } catch (e) { return `no job is written down (${e.code || e.message})`; } };
const logged = () => { try { return fs.readFileSync(path.join(DATA, 'bob.log'), 'utf8'); } catch { return ''; } };

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  let before = null;
  // The step before this one worked with the same folder. Here somebody begins anew.
  if (!TRY) fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5 });
  if (!TRY) {
    fs.appendFileSync('C:\\Windows\\System32\\drivers\\etc\\hosts', '\r\n127.0.0.1 api.openai.com\r\n');
    before = await published();
    const now = fs.readdirSync(path.join(ROOT, 'dist')).find((f) => /^Bob-Setup-.*\.exe$/.test(f)), size = fs.statSync(path.join(ROOT, 'dist', now)).size;
    console.log(`note  size: ${before.version} ${(before.size / 1e6).toFixed(1)} MB, ${OURS} ${(size / 1e6).toFixed(1)} MB, ${((size / before.size - 1) * 100).toFixed(1)} % more`);
    const r = install(before.file);
    if (!check(`${before.version} is installed`, r.ok, r.info)) return;
    before.now = path.join(ROOT, 'dist', now);
  }
  // --- the Bob they have ---
  let b = await Running.start(...(TRY ? [TRY[0][0], TRY[0].slice(1)] : [EXE]));
  await b.find('settings', 'settings.js', 'Settings');
  await b.find('talk', 'session.js', 'Session');
  const old = await b.run(() => process.getBuiltinModule('module')._load('electron').app.getVersion()), documents = await b.run(() => process.getBuiltinModule('module')._load('electron').app.getPath('documents'));
  check('the published one starts without a key', !b.gone && !(await b.run(() => !!it.settings.key())), old);
  const kept = await b.run((s) => { const have = Object.fromEntries(Object.entries({ ...s, onboarded: true, voice: 'off' }).filter(([k]) => it.settings.get(k) !== undefined)); it.settings.set(have); return have; }, SET);
  await b.run((t) => it.talk.submit(t), SAID);
  check('a reminder is kept', await until(() => under(DATA).some((f) => /\.json$/.test(f) && /call the bank/i.test(fs.readFileSync(f, 'utf8'))), 10000), JSON.stringify(kept));
  const own = path.join(documents, 'Bob', 'Mine.txt');
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, 'my own words');
  await sleep(1500);
  const ended = await b.quit();
  check('it closes', ended === 0, ended);

  // --- the new one over it ---
  if (!TRY) { const r = install(before.now); if (!check(`${OURS} is installed over it`, r.ok, r.info)) return; }
  const past = logged().length;
  b = await Running.start(...(TRY ? [TRY[1][0], TRY[1].slice(1)] : [EXE]));
  await b.find('settings', 'settings.js', 'Settings');
  await b.find('talk', 'session.js', 'Session');
  await b.find('socket', 'openai.js', 'ResponsesSocket');
  const now = await b.run(() => process.getBuiltinModule('module')._load('electron').app.getVersion());
  // Until a version is raised, both have the same number: the program itself says which one it is.
  check('it is the new one', now === OURS && (TRY || sum(path.join(HOME, 'resources', 'app.asar')) === sum(path.join(ROOT, 'dist', 'win-unpacked', 'resources', 'app.asar'))), `${old} → ${now}`);
  const same = await b.run((k) => Object.fromEntries(k.map((x) => [x, it.settings.get(x)])), Object.keys(kept));
  check('the settings are as they were', JSON.stringify(same) === JSON.stringify(kept), JSON.stringify(same));
  await b.again();
  check('the window opens', await until(async () => (await text(b))?.length > 100, 20000));
  await until(() => press(b, 'Look around first'), 8000);
  await until(() => press(b, 'Tasks'), 8000);
  // The list itself, which stands beside the window: the history on the start page has these words as well.
  const list = () => b.windowOf('tasks.html', () => document.body.innerText);
  check('the reminder is still in the list of tasks', await until(async () => /call the bank/i.test(await list()), 10000), (await list())?.replace(/\s+/g, ' ').slice(0, 200));
  await b.picture('installed-tasks');

  // --- one song, by the installed one himself ---
  const song = wishes({ dir: path.join(os.tmpdir(), 'bob-installed'), load: (f) => require(path.join(ROOT, f)) }).find((w) => w.tool === 'music');
  await b.run((reply) => {
    let n = 0;
    const P = Object.getPrototypeOf(it.socket);
    P.ready = async () => {};
    P.prewarm = null;
    // The lowest step that knows no line yet: what stands above it (create, and the head start that goes round it) is his own, and is tried as well.
    P.once = async (body, { onDelta } = {}) => {
      const expert = /You are Bob's expert for /.test(JSON.stringify(body.input)), said = expert ? (n++ ? 'score: 9\ndone It is ready.' : reply) : 'craft music: make a lo-fi beat\n';
      await new Promise((r) => setTimeout(r, 100));
      onDelta?.(expert ? 'text' : 'tool', said);
      return { id: `r${Math.random()}`, usage: { input_tokens: 1000, output_tokens: 20 }, output: [expert ? { type: 'message', content: [{ type: 'output_text', text: said }] } : { type: 'custom_tool_call', call_id: 'c1' }] };
    };
    process.env.BOB_OPENAI_KEY = 'not-a-real-key'; // only now, as from here on nobody is asked
  }, song.replies[0]);
  await b.run(() => it.settings.set({ critic: 'off' }));
  await press(b, 'Workshop');
  await until(() => press(b, 'Studio'), 8000);
  check('the page Studio opens', await until(async () => /Studio/.test(await text(b)) && (await b.page(() => !!document.querySelector('[aria-selected=true], [aria-current=page]'))), 8000));
  check('and nothing is in it yet', !/Café at night/.test(await text(b)));
  const from = Date.now(), music = path.join(documents, 'Bob');
  await b.run((t) => { it.talk.submit(t); }, song.say);
  const wav = await until(() => under(music).find((f) => /Café at night\.wav$/.test(f.normalize()) && fs.statSync(f).size > 1e6), 150000, 500);
  const ready = wav && await until(async () => { const t = await text(b); return /Café at night/.test(t) && !/Being made now/.test(t); }, 90000, 400); // the sound comes first, the notes and projects after it
  check('the installed Bob makes a song', ready && fs.readFileSync(wav).toString('latin1', 0, 4) === 'RIFF', wav ? `${Math.round((Date.now() - from) / 1000)} s, ${fs.statSync(wav).size} bytes` : `${await lastJobs()} ${logged().slice(past).slice(-900)}`.trim());
  check('with all its files, and it stands in the Studio', ready && ['.mid', '.rpp', '.wav'].every((e) => under(music).some((f) => f.endsWith(e))), `${under(music).length} files`);
  await sleep(1500);
  await b.picture('installed-studio');
  const log = logged().slice(past);
  check('the log holds no error', !/error|exception|cannot|undefined|ENOENT|EPERM|refused|failed/i.test(log), log.slice(0, 1500).replace(/\n/g, ' / '));
  const done = await b.quit();
  check('he closes', done === 0, done);

  // --- removed ---
  if (TRY) return;
  const mine = under(music).map((f) => [f, sum(f)]), un = fs.readdirSync(HOME).find((f) => /^Uninstall.*\.exe$/i.test(f));
  spawnSync(path.join(HOME, un), ['/S'], { timeout: 120000 });
  check('he can be removed', await until(() => !fs.existsSync(EXE), 60000), under(HOME).slice(0, 4).join(', '));
  check('the files in Documents\\Bob are left alone', mine.length > 3 && mine.every(([f, s]) => fs.existsSync(f) && sum(f) === s), `${mine.length} files`);
  console.log(`note  his own notes are ${fs.existsSync(DATA) ? 'still in' : 'gone from'} AppData`);
  fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 5 }); // the next step begins as somebody new
}

main().then(() => 0, (e) => {
  if (e instanceof LeftOut) return console.log(`::warning::Left out: ${e.message}`), 0;
  return check('no unexpected errors', false, e.stack), 1;
}).then(() => {
  if (Running.last && !Running.last.gone) Running.last.child.kill(); // only the one that was started here
  console.log(`${results.filter(Boolean).length}/${results.length} passed`);
  process.exit(results.every(Boolean) ? 0 : 1);
});
