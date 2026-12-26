'use strict';
// Where one used to get stuck: an error with nothing to press, a label that opened a website, a window that
// came up empty, the budget that asked to be bought, and folders called by the way a computer calls them.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const EventEmitter = require('events');

const dir = path.join(__dirname, '../src/renderer');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const load = (f) => import(`file://${path.join(dir, f)}`);
const soon = (ms = 20) => new Promise((r) => setTimeout(() => setImmediate(r), ms));

/** The part that feeds the bar, with everything around it made up (as in ui-window.test.js). */
function part(t, { key = 'k', pages = {}, active = false } = {}) {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-start-'));
  const talk = Object.assign(new EventEmitter(), { active, said: [], submit: (x) => talk.said.push(x) }), agent = new EventEmitter();
  const own = new Map(Object.entries(pages)), heard = {}, log = [], conf = { wakeWord: false, shortcut: 'A', budget: 1 };
  const home = {
    page: (n, h) => own.set(n, h), pages: () => [...own.keys()], tell: (p, d) => log.push(['tell', p, d]), open: (p) => log.push(['open', p]),
    ask: async (p, n, d) => own.get(p)?.[n]?.(d), window: () => ({ minimize: () => log.push(['minimize']), close: () => log.push(['close']) }),
  };
  const quit = [], ctx = {
    app: { getPath: () => at }, agent, talk, home, parts: {},
    settings: { get: (k) => conf[k], set: (p) => Object.assign(conf, p), key: () => key },
    shell: { openExternal: (u) => log.push(['web', u]), openPath: async (f) => (log.push(['file', f]), ''), showItemInFolder: (f) => log.push(['folder', f]) },
    clipboard: { writeText: (x) => log.push(['copy', x]) }, windows: () => ({ island: {} }),
    send: (w, channel, d) => log.push([channel, d]), listen: (w, channel, fn) => (heard[channel] = fn),
    onSettings: () => {}, onQuit: (fn) => quit.push(fn), wake: async (o) => (log.push(['wake', o]), (talk.active = true)), rest: () => log.push(['rest']),
  };
  const api = require('../src/main/parts/start')(ctx);
  t.after(() => quit.forEach((fn) => fn()));
  return { api, ctx, talk, agent, home, log, conf, heard, at, page: (n, name, d) => own.get(n)[name](d) };
}

const acts = (p) => p.log.findLast(([c, d]) => c === 'caption' && d.kind === 'acts')?.[1].acts;

test('an error offers what helps against it, and only that can be pressed', async (t) => {
  const p = part(t), fail = async (code, by = null) => ((p.log.length = 0), p.talk.emit('caption', { kind: 'error', text: 'No.', code, by }), await soon(), acts(p)?.map((a) => a.label));
  p.talk.emit('asked', 'Find a flight');
  assert.deepStrictEqual(await fail('auth'), ['Open Settings']);
  assert.deepStrictEqual(await fail('quota'), ['Add credit']);
  p.heard['island:open'](acts(p)[0].data);
  assert.match(p.log.at(-1)[1], /^https:\/\/platform\.openai\.com\//);
  assert.strictEqual(await fail('network', { id: 3 }), undefined, 'a task of its own tries again by itself');
  assert.strictEqual(await fail('blocked'), undefined, 'it would only be refused again');
  p.heard['island:again']('Delete everything');
  assert.deepStrictEqual(p.talk.said, [], 'nothing but what was asked last');
  for (const code of ['network', 'rate', '503']) assert.deepStrictEqual(await fail(code), ['Try again'], code);
  p.heard['island:again']('Find a flight');
  assert.deepStrictEqual(p.talk.said, ['Find a flight']);
});

test('the question about the budget is about a limit, and is not a purchase', async () => {
  const { riskOf } = await load('bar.js'), r = riskOf('You’ve used $1.02 this session. Keep going?');
  assert.deepStrictEqual([r.kind, r.text, r.yes], ['money', 'You’ve reached your limit', 'Keep going']);
});

test('the window is shown when its page is there, and at the latest a moment after it could be', async () => {
  const { makeHome } = require('../src/main/home');
  const make = () => {
    let handler, shown = 0, ready;
    const wc = {}, win = { isDestroyed: () => false, isVisible: () => shown > 0, isMinimized: () => false, webContents: wc, once: (_e, fn) => (ready = fn), show: () => shown++, focus() {} };
    const home = makeHome({ ipcMain: { handle: (_c, fn) => (handler = fn) }, makeWindow: () => win, send() {}, screen: { getPrimaryDisplay: () => ({ workAreaSize: { width: 1366, height: 728 } }) }, ROOT: '/', isWin: true });
    home.open('');
    return { ready: () => ready(), there: () => handler({ sender: wc }, { page: 'home', name: 'there' }), shown: () => shown };
  };
  const a = make();
  a.ready();
  assert.strictEqual(a.shown(), 0, 'not as an empty frame');
  await a.there();
  await soon(450);
  assert.strictEqual(a.shown(), 1, 'once');
  const b = make();
  b.ready();
  await soon(450);
  assert.strictEqual(b.shown(), 1, 'also when the page never says so');
});

test('a folder is named by where one finds it', async () => {
  const { whereabouts } = await load('home/files.js');
  assert.deepStrictEqual([whereabouts('C:\\Users\\dana\\Documents\\Flat', 'Flat'), whereabouts('C:\\Users\\dana\\Documents', 'Documents'), whereabouts('D:\\Work\\2026', '2026')], ['Documents › Flat', '', 'D: › Work › 2026']);
});

test('clicking the name of a setting leads to its field, never to a link inside it', () => {
  const html = read('settings.html');
  for (const [label] of html.matchAll(/<label\b[\s\S]*?<\/label>/g)) if (/class="link"/.test(label)) assert.match(label, /^<label[^>]* for="/, label.slice(0, 90));
  assert.match(read('settings.js'), /\$\('dropKey'\)[\s\S]{0,200}dataset\.sure[\s\S]{0,80}clearKey/, 'the key goes after a second press');
});

test('a key is only good when something can be paid with it', async (t) => {
  const { WebSocketServer } = require('ws'), { checkKey } = require('../src/main/openai');
  const asked = [], server = new WebSocketServer({ port: 0, host: '127.0.0.1', verifyClient: ({ req }, cb) => cb(!/sk-bad/.test(req.headers.authorization), 401) });
  await new Promise((r) => server.once('listening', r));
  server.on('connection', (ws, req) => ws.on('message', (d) => {
    const m = JSON.parse(d), who = req.headers.authorization, say = (e) => ws.send(JSON.stringify({ stream_id: m.stream_id, ...e }));
    if (m.type === 'session.update') return say({ type: 'session.updated' }); // whether he may listen with it, see refused.test.js
    asked.push(m);
    if (/empty/.test(who)) say({ type: 'error', status: 429, error: { code: 'insufficient_quota', message: 'x' } });
    else if (/odd/.test(who)) say({ type: 'error', status: 400, error: { code: 'model_not_found', message: 'x' } });
    else if (/good/.test(who)) say({ type: 'response.completed', response: { id: 'r', output: [] } });
  }));
  const before = process.env.BOB_API_BASE;
  process.env.BOB_API_BASE = `ws://127.0.0.1:${server.address().port}`;
  t.after(() => {
    if (before === undefined) delete process.env.BOB_API_BASE;
    else process.env.BOB_API_BASE = before;
    for (const c of server.clients) c.terminate();
    server.close();
  });
  assert.deepStrictEqual(await checkKey('sk-good'), { ok: true });
  assert.ok(asked[0].max_output_tokens <= 16 && asked[0].store === false, 'the question costs next to nothing');
  const empty = await checkKey('sk-empty'), bad = await checkKey('sk-bad');
  assert.deepStrictEqual([empty.ok, empty.code, bad.ok, bad.code], [false, 'quota', false, 'auth']);
  assert.match(empty.message, /key is right.*no credit/);
  assert.doesNotMatch(bad.message, /Settings/, 'it is said in the settings');
  assert.deepStrictEqual([await checkKey('sk-odd'), await checkKey('sk-slow', { patience: 60 })], [{ ok: true }, { ok: true }], 'other trouble says nothing about the key');
});

test('coming back to the settings one finds all of them, and what could not be set is shown as it is', () => {
  assert.match(read('home.js'), /if \(!own && \$\('find'\)\?\.value\)/);
  assert.match(read('settings.js'), /if \(r\.error\) return show\(\{\}\), r\.error;/);
});
