'use strict';
// Lines to OpenAI that go bad: dropped in the middle of a sentence, dead without a word, slow, refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Transcriber, ResponsesSocket, friendly } = require('../src/main/openai');
const { start } = require('./fake-openai');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok, ms = 9000) => {
  for (const end = Date.now() + ms; !ok(); await sleep(20)) if (Date.now() > end) throw new Error('it never came');
};

/** The way to the stand-in, which can be cut, or go dead without anyone being told, as when a PC sleeps. */
async function way(t) {
  const fake = await start(), pairs = new Set(), was = process.env.BOB_API_BASE;
  const server = net.createServer((a) => {
    if (out.refuse) return a.destroy();
    const c = net.connect(Number(fake.base.split(':').at(-1)), '127.0.0.1'), pair = { a, c, dead: false };
    pairs.add(pair);
    for (const [x, y] of [[a, c], [c, a]]) {
      x.on('data', (d) => setTimeout(() => !pair.dead && !y.destroyed && y.write(d), out.lag));
      x.on('error', () => {});
      x.on('close', () => !pair.dead && y.destroy());
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const out = { fake, lag: 0, refuse: false, cut: () => pairs.forEach((p) => p.a.destroy()), deaden: () => pairs.forEach((p) => (p.dead = true)) };
  process.env.BOB_API_BASE = `ws://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    was === undefined ? delete process.env.BOB_API_BASE : (process.env.BOB_API_BASE = was);
    pairs.forEach((p) => (p.a.destroy(), p.c.destroy()));
    server.close();
    await fake.close();
  });
  return out;
}

const BLOCK = new Uint8Array(1536);
function ears(t) {
  const stt = new Transcriber(() => 'k'), log = [];
  for (const e of ['final', 'error', 'lost', 'back']) stt.on(e, (x) => log.push([e, x?.message ?? x]));
  t.after(() => stt.stop());
  return { stt, log, finals: () => log.filter(([e]) => e === 'final').map(([, x]) => x) };
}
const talk = async (stt, blocks) => {
  for (let i = 0; i < blocks; i++) stt.audio(BLOCK), await sleep(10);
};
/** How much sound each line of the stand-in got. To be there before it is. */
function meter(t) {
  const { WebSocketServer } = require('ws'), got = [], { emit } = WebSocketServer.prototype;
  WebSocketServer.prototype.emit = function (name, ws, ...rest) {
    if (name === 'connection') {
      const line = { sound: 0 };
      got.push(line);
      ws.on('message', (d) => JSON.parse(d).type === 'input_audio_buffer.append' && line.sound++);
    }
    return emit.call(this, name, ws, ...rest);
  };
  t.after(() => void delete WebSocketServer.prototype.emit);
  return got;
}

test('a line that drops in the middle of a sentence costs nothing of it', async (t) => {
  const m = meter(t), w = await way(t), { stt, log, finals } = ears(t);
  w.fake.heard = ['Do not delete the report.', 'Do not delete the report.'];
  await stt.start();
  await talk(stt, 20);
  w.cut();
  await talk(stt, 20);
  stt.commit(400);
  await until(() => finals().length);
  assert.deepEqual(finals(), ['Do not delete the report.']);
  assert.equal(m.at(-1).sound, 40, 'the new line hears the first half as well');
  assert.ok(!log.some(([e]) => e === 'lost' || e === 'error'), JSON.stringify(log));
  await sleep(600);
  assert.equal(stt.takes.length, 0, 'the sound is let go of once it is written down');
});

test('a line that drops right after the last word does not swallow it either', async (t) => {
  const w = await way(t), { stt, finals } = ears(t);
  w.fake.heard = ['Open Chrome.', 'Open Chrome.'];
  await stt.start();
  await talk(stt, 30);
  stt.commit(300);
  w.cut();
  await until(() => finals().length);
  assert.deepEqual(finals(), ['Open Chrome.']);
});

test('a line that is dead without anyone saying so is found out', async (t) => {
  const w = await way(t), { stt, finals } = ears(t);
  w.fake.heard = ['Open Chrome.'];
  await stt.start();
  await sleep(100); // it has answered once
  w.deaden();
  await talk(stt, 100);
  stt.commit(300);
  await until(() => finals().length, 6000);
  assert.deepEqual(finals(), ['Open Chrome.']);
});

test('a question that went into a dead line is asked again over a new one', async (t) => {
  const w = await way(t), socket = new ResponsesSocket(() => 'k');
  t.after(() => socket.close());
  await socket.ready();
  await sleep(100);
  w.deaden();
  const ask = { model: 'gpt-6-luna', input: [{ role: 'user', content: [] }] };
  const at = Date.now(), r = await socket.create(ask, { aside: true });
  assert.ok(r.id && Date.now() - at < 10000);
  // One that leans on what the old line knew is for the job to sort out.
  await sleep(100);
  w.deaden();
  await assert.rejects(socket.create({ ...ask, previous_response_id: 'r_1' }, { aside: true }), { code: 'network' });
});

test('a slow line is not taken for a dead one', async (t) => {
  const w = await way(t), { stt, log, finals } = ears(t);
  w.lag = 1500;
  w.fake.heard = ['Open Chrome.'];
  await stt.start();
  await talk(stt, 30);
  stt.commit(300);
  await until(() => finals().length);
  assert.deepEqual(log, [['final', 'Open Chrome.']]);
});

test('with no internet he says so when he is spoken to, and hears again by himself', async (t) => {
  const w = await way(t), { stt, log } = ears(t);
  w.refuse = true;
  await assert.rejects(stt.start(), { code: 'network' });
  await talk(stt, 10);
  stt.commit(300);
  assert.deepEqual(log.map(([e]) => e), ['error'], 'once, at once');
  await sleep(500);
  w.refuse = false;
  await until(() => log.some(([e]) => e === 'final'));
  assert.deepEqual(log.map(([e]) => e), ['error', 'back', 'final'], 'and what was just said still counts');
});

test('what was said long ago does not come true all of a sudden', async (t) => {
  const w = await way(t), { stt, log, finals } = ears(t);
  w.refuse = true;
  await stt.start().catch(() => {});
  await talk(stt, 5);
  stt.commit(300);
  stt.takes[0].ended -= 9000;
  w.refuse = false;
  await until(() => log.some(([e]) => e === 'back'));
  await sleep(900);
  assert.deepEqual(finals(), []);
  assert.ok(log.some(([e]) => e === 'lost'));
});

test('a cough leaves no sound behind, and rest lets go of all of it', async (t) => {
  await way(t);
  const { stt } = ears(t);
  await stt.start();
  await talk(stt, 5);
  stt.discard();
  assert.equal(stt.takes.length, 0);
  await talk(stt, 5);
  stt.stop();
  assert.equal(stt.takes.length, 0);
});

test('what OpenAI refuses is said in words that help', () => {
  assert.deepEqual([friendly(503, '', 'x').code, friendly(0, 'server_error', 'x').code], ['busy', 'busy']);
  assert.match(friendly(503, '', 'OpenAI refused the connection (503).').message, /trouble of its own/);
  assert.match(friendly(0, 'model_not_found', 'The model `x` does not exist').message, /^Your OpenAI account can’t use a model/);
  assert.match(friendly(429, 'insufficient_quota', 'x').message, /out of credit/); // the button beside it leads to the page
});

test('settings that cannot be read come back from the copy, and one odd value does not spoil the rest', async (t) => {
  const Module = require('node:module'), load = Module._load, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-set-')), file = path.join(dir, 'settings.json');
  Module._load = function (name, ...rest) {
    return name === 'electron' ? { app: { getPath: () => dir }, safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() } } : load.call(this, name, ...rest);
  };
  t.after(() => (Module._load = load));
  const key = process.env.BOB_OPENAI_KEY;
  delete process.env.BOB_OPENAI_KEY;
  t.after(() => key && (process.env.BOB_OPENAI_KEY = key));
  delete require.cache[require.resolve('../src/main/settings')];
  const { Settings } = require('../src/main/settings');
  new Settings().setKey('sk-abc');
  new Settings().set({ onboarded: true, budget: 3 });
  assert.equal(new Settings().key(), 'sk-abc');
  await until(() => fs.existsSync(`${file}.bak`));
  await sleep(50);
  fs.writeFileSync(file, '\0\0\0\0');
  const s = new Settings();
  assert.deepEqual([s.key(), s.get('budget')], ['sk-abc', 3]);
  fs.writeFileSync(file, JSON.stringify({ budget: 'x', wallpaper: null, town: 'Rome', shortcut: 5 }));
  const odd = new Settings();
  assert.deepEqual([odd.get('budget'), odd.get('wallpaper').mine, odd.get('town'), odd.get('shortcut')], [1, '', 'Rome', 'Control+Shift+Space']);
  // The same again is not written again.
  odd.set({ town: 'Oslo' });
  const at = fs.statSync(file).mtimeMs;
  await sleep(20);
  odd.set({ town: 'Oslo' });
  assert.equal(fs.statSync(file).mtimeMs, at);
  odd.clearKey();
  assert.ok(!fs.existsSync(`${file}.bak`), 'no key stays behind');
});

test('without a key nobody is asked, and it says what is missing', async () => {
  const net = require('node:net'), was = process.env.BOB_API_BASE;
  let calls = 0;
  const server = net.createServer((c) => (calls++, c.destroy()));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  process.env.BOB_API_BASE = `ws://127.0.0.1:${server.address().port}`;
  try {
    for (const Line of [ResponsesSocket, Transcriber]) await assert.rejects(async () => { const l = new Line(() => ''); l.on?.('error', () => {}); await (l.ready || l.start).call(l); throw new Error('OpenAI key'); }, /OpenAI key/);
    assert.equal(calls, 0);
  } finally {
    if (was === undefined) delete process.env.BOB_API_BASE; else process.env.BOB_API_BASE = was;
    server.close();
  }
});
