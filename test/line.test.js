'use strict';
// The telephone line when nobody answers at the other end: it is let go at once, and nothing stays open behind him.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { WebSocketServer } = require('ws');
const { Line } = require('../src/main/talk/line');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function base(t, server, port) {
  process.env.BOB_API_BASE = `ws://127.0.0.1:${port}`;
  t.after(() => { delete process.env.BOB_API_BASE; server.close(); });
}
const line = () => new Line({ key: 'k', voice: 'marin', instructions: '' });

test('hanging up while it still rings ends the call to the other side as well', async (t) => {
  const open = new Set(), server = net.createServer((s) => { open.add(s); s.resume(); s.on('error', () => {}); s.on('close', () => open.delete(s)); }); // picks up and says nothing
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  await base(t, server, server.address().port);
  const l = line(), went = l.start().catch((e) => e.code);
  await sleep(100);
  assert.equal(open.size, 1);
  l.close();
  assert.equal(await Promise.race([went, sleep(1000).then(() => 'still ringing')]), 'closed');
  await sleep(50);
  assert.equal(open.size, 0);
});

test('a line that has gone dead is given up when he hangs up, not a quarter of a minute later', async (t) => {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  let there;
  server.on('connection', (ws) => { there = ws; ws.on('message', (d) => JSON.parse(d).type === 'session.start' && ws.send(JSON.stringify({ type: 'session.started', session: {} }))); });
  await new Promise((r) => server.once('listening', r));
  await base(t, server, server.address().port);
  const l = line(), over = [];
  l.on('over', (o) => over.push(o.reason));
  await l.start();
  await sleep(100); // it has answered the first beat
  there._socket.pause(); // and now the Wi-Fi is gone
  l.close();
  const from = Date.now();
  while (!over.length && Date.now() - from < 6000) await sleep(20);
  assert.deepEqual(over, ['unconfirmed']);
  assert.ok(Date.now() - from < 4500, `${Date.now() - from} ms`);
  assert.equal(l.ws.readyState, 3);
  there.terminate();
});
