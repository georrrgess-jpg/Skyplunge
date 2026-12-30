'use strict';
// The lines to OpenAI that nobody needs any more, or that never answer: none stays open, and he hears again at once after a “stop”.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { WebSocketServer } = require('ws');
const { Transcriber, ResponsesSocket, connect, checkKey } = require('../src/main/openai');
const { Listener } = require('../src/main/listen');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ok, ms = 3000) => {
  for (const end = Date.now() + ms; !ok(); await sleep(10)) if (Date.now() > end) throw new Error('it never came');
};
const at = (t, server) => {
  const was = process.env.BOB_API_BASE;
  process.env.BOB_API_BASE = `ws://127.0.0.1:${server.address().port}`;
  t.after(() => {
    was === undefined ? delete process.env.BOB_API_BASE : (process.env.BOB_API_BASE = was);
    for (const c of server.clients || []) c.terminate();
    server.close();
  });
};
/** Picks up and never says a word. */
async function mute(t) {
  const open = new Set(), server = net.createServer((s) => { open.add(s); s.resume(); s.on('error', () => {}); s.on('close', () => open.delete(s)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  at(t, server);
  t.after(() => open.forEach((s) => s.destroy()));
  return open;
}
async function answering(t, onConnection) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  server.on('connection', onConnection);
  await new Promise((r) => server.once('listening', r));
  at(t, server);
  return server;
}

test('a line that nobody wants any more is not even dialled', async (t) => {
  const open = await mute(t), over = AbortSignal.abort();
  await assert.rejects(Promise.race([connect('wss://api.openai.com/v1/responses', 'k', over), sleep(500).then(() => { throw new Error('still ringing'); })]), { code: 'aborted' });
  await sleep(50);
  assert.equal(open.size, 0);
});

test('he stops listening while the line still rings: it is hung up', async (t) => {
  const open = await mute(t), stt = new Transcriber(() => 'k'), went = stt.start();
  await until(() => open.size === 1);
  stt.stop();
  await until(() => open.size === 0, 1000);
  await went;
  assert.equal(stt.opening, null);
});

test('the look at a key ends when OpenAI writes nonsense or nothing at all, and leaves no line open', async (t) => {
  const server = await answering(t, (ws, req) => ws.on('message', () => {
    if (/transcription/.test(req.url)) return ws.send('<html>busy</html>');
    ws.send(JSON.stringify({ type: 'response.completed', stream_id: 'lane-0', response: { id: 'r', output: [] } }));
  }));
  const from = Date.now();
  assert.deepEqual(await checkKey('k', { patience: 400 }), { ok: true });
  assert.ok(Date.now() - from < 2000);
  await until(() => server.clients.size === 0);
});

test('a key that is turned down leaves no line open either', async (t) => {
  let ears = null;
  const server = net.createServer((s) => {
    s.on('error', () => {});
    s.once('data', (d) => {
      if (/transcription/.test(String(d))) return void ((ears = s).resume());
      s.end('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  at(t, server);
  t.after(() => ears?.destroy());
  assert.equal((await checkKey('k')).code, 'auth');
  await until(() => ears?.destroyed || ears?.readableEnded, 1000);
});

test('after a “stop” in the middle of a sentence he has his line again before the next word', async (t) => {
  let lines = 0;
  const server = await answering(t, () => lines++);
  for (const Kind of [Transcriber, Listener]) {
    lines = 0;
    const stt = new Kind(() => 'k');
    t.after(() => stt.stop());
    await stt.start();
    stt.audio(new Uint8Array(1536));
    stt.cancel({ muted: false });
    stt.cancel({ muted: false }); // it may come twice
    assert.equal(stt.ws, null);
    await until(() => stt.ws?.readyState === 1);
    assert.deepEqual([lines, stt.takes.length], [2, 0], Kind.name);
    stt.audio(new Uint8Array(1536));
    stt.cancel({ muted: true });
    await sleep(80);
    assert.deepEqual([lines, stt.ws], [2, null], 'muted, he does not');
    stt.stop();
    await until(() => server.clients.size === 0);
  }
});

test('a reply that nobody waits for and that never ends is let go, and its lane goes to nobody else', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const line = new ResponsesSocket(() => 'k'), sent = [], late = [], heard = [];
  line.ws = { readyState: 1, send: (m) => sent.push(JSON.parse(m)), close() {}, terminate() {} };
  line.openedAt = Date.now();
  line.handlers = new Map();
  const stop = new AbortController(), first = line.create({ input: 'a picture' }, { signal: stop.signal, onLate: (r) => late.push(r.id) }).catch((e) => e.code);
  await null; await null; await null;
  const lane = sent[0].stream_id, before = line.handlers.get(lane);
  stop.abort();
  assert.equal(await first, 'aborted');
  t.mock.timers.tick(299e3);
  line.handlers.get(lane)({ type: 'response.output_text.delta', delta: 'x' }); // it is still at it
  t.mock.timers.tick(299e3);
  const waiting = line.handlers.get(lane);
  assert.notEqual(waiting, before);
  t.mock.timers.tick(2e3);
  assert.notEqual(line.handlers.get(lane), waiting, 'nothing of it is held any more');
  line.lane = 0;
  const next = line.create({ input: 'b' }, { onDelta: (_, x) => heard.push(x) });
  await null; await null; await null;
  assert.notEqual(sent[1].stream_id, lane);
  line.handlers.get(lane)({ type: 'response.completed', response: { id: 'old', usage: {} } });
  line.handlers.get(sent[1].stream_id)({ type: 'response.completed', response: { id: 'new' } });
  assert.equal((await next).id, 'new');
  assert.deepEqual([late, heard], [[], []]);
});
