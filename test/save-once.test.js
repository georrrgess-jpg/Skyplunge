'use strict';
// Saves and Chromium download events in a private folder. No browser, network or desktop.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter, once } = require('node:events');
const { saveNew, identical, shareExports } = require('../src/main/save-once');
const { Downloads, safeName } = require('../src/main/web/download');
const { Film } = require('../src/main/tutorial/film');

const folder = () => fs.mkdtempSync(path.join(home, 'exports-'));

test('simultaneous identical renders share the work, changed input and later retries run again', async () => {
  const render = shareExports();
  let n = 0;
  const make = () => ++n;
  assert.deepEqual(await Promise.all([render('one', make), render('one', make), render('two', make)]), [1, 1, 2]);
  await assert.rejects(render('one', () => { throw new Error('failed'); }), /failed/);
  assert.equal(await render('one', make), 3);
});

test('tutorial video chunks use a private file and never overwrite an older export', async () => {
  const dir = folder(), listeners = {};
  const film = new Film({
    listen: (_, channel, fn) => (listeners[channel] = fn), accent: () => '',
    makeWindow() {
      listeners['teach:part'](Buffer.from('new'));
      listeners['teach:filmed']({ ext: 'webm' });
      return { isDestroyed: () => true };
    },
  });
  const first = path.join(dir, 'lesson.webm');
  fs.writeFileSync(first, 'old');
  const make = () => film.make({ folder: dir, name: 'lesson', signal: new AbortController().signal });
  const going = make();
  await assert.rejects(make(), /already/);
  const newer = await going;
  assert.equal(await make(), newer);
  assert.equal(fs.readFileSync(first, 'utf8'), 'old');
  assert.equal(fs.readFileSync(newer, 'utf8'), 'new');
  assert.equal(fs.readdirSync(dir).length, 2);
});

test('concurrent retries save one of each version and find numbered copies even after a gap', async () => {
  const dir = folder(), wanted = path.join(dir, 'report.txt');
  const saves = await Promise.all(Array.from({ length: 20 }, (_, i) => saveNew(wanted, i % 2 ? 'first' : 'other')));
  assert.equal(saves.filter((s) => !s.reused).length, 2);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['report (2).txt', 'report.txt']);
  saves.forEach(({ file }, i) => assert.equal(fs.readFileSync(file, 'utf8'), i % 2 ? 'first' : 'other'));
  const high = path.join(dir, 'report (7).txt');
  fs.writeFileSync(high, 'third');
  const before = fs.statSync(high).mtimeMs;
  assert.deepEqual(await saveNew(wanted, 'third'), { file: high, reused: true });
  assert.equal(fs.statSync(high).mtimeMs, before);
  assert.equal((await saveNew(path.join(dir, 'renamed.txt'), 'third')).reused, false);
  assert.equal((await saveNew(path.join(dir, 'report (8).txt'), 'third')).reused, false);
});

test('a late file wins its name, a failed save releases the queue, and directories are preserved', async () => {
  const dir = folder(), file = path.join(dir, 'report.pdf');
  const before = (to) => {
    if (to === file) fs.writeFileSync(to, 'mine', { flag: 'wx' });
  };
  const saved = await saveNew(file, 'also', { before });
  assert.equal(path.basename(saved.file), 'report (2).pdf');
  assert.equal(fs.readFileSync(file, 'utf8'), 'mine');
  await assert.rejects(saveNew(file, 'test', { before: () => { throw new Error('stopped'); } }), /stopped/);
  fs.mkdirSync(path.join(dir, 'report (3).pdf'));
  const after = await saveNew(file, 'test');
  assert.equal(path.basename(after.file), 'report (4).pdf');
  assert.equal(fs.readdirSync(dir).length, 4);
});

test('whole bytes count, including empty files, the last block and the actual source length', async () => {
  const dir = folder(), a = path.join(dir, 'a'), b = path.join(dir, 'b');
  const bytes = Buffer.alloc(512 * 1024 + 1, 42);
  fs.writeFileSync(a, bytes);
  fs.writeFileSync(b, bytes);
  assert.ok(await identical(a, b, bytes.length));
  bytes[bytes.length - 1]++;
  fs.writeFileSync(b, bytes);
  assert.ok(!await identical(a, b, bytes.length));
  assert.ok(!await identical(a, bytes, bytes.length));
  fs.writeFileSync(a, '');
  assert.ok(!await identical(a, b, 0));
  assert.ok((await saveNew(a, '')).reused);
});

function browser() {
  const dir = folder(), asked = [], starts = [], events = new EventEmitter();
  const tabs = [1, 2].map((id) => ({
    alive: true, wc: { id, downloadURL: (url) => starts.push(url) },
    offered({ answer }) { this.answer = answer; },
  }));
  const b = {
    yes: true, downloads: () => dir, of: (id) => tabs[id - 1],
    ask: async (question) => (asked.push(question), b.yes),
    onSaved: (result) => events.emit('saved', result),
  };
  const transfers = new Downloads(b);
  function receive(url = 'https://files.example/report', name = 'report.pdf', tab = tabs[0]) {
    const item = Object.assign(new EventEmitter(), {
      getFilename: () => name, getURL: () => url, getTotalBytes: () => 4,
      setSavePath: (file) => (item.file = file),
    });
    transfers.receive({ preventDefault: () => (item.prevented = true) }, item, tab.wc);
    return item;
  }
  async function finish(item, data, how = 'completed') {
    fs.writeFileSync(item.file, data, { flag: 'wx' });
    const done = once(events, 'saved');
    item.emit('done', {}, how);
    return (await done)[0];
  }
  return { b, receive, finish, dir, asked, starts, tabs, transfers, events };
}

test('one approval and transfer for simultaneous clicks, scoped to the approved tab, then an independent retry', async () => {
  const { b, receive, finish, dir, asked, starts, tabs, transfers } = browser();
  b.yes = false;
  assert.ok(receive().prevented);
  assert.equal(await tabs[0].answer, false);
  assert.deepEqual(fs.readdirSync(dir), []);
  assert.equal(starts.length, 0);
  b.yes = true;
  assert.ok(receive().prevented && receive().prevented);
  assert.ok(await tabs[0].answer);
  assert.equal(asked.length, 2);
  assert.equal(starts.length, 1);
  assert.ok(receive(undefined, undefined, tabs[1]).prevented);
  const item = receive();
  assert.ok(item.file && receive().prevented);
  assert.equal(asked.length, 2);
  const file = path.join(dir, 'report.pdf');
  assert.deepEqual(await finish(item, 'data'), { ok: true, file, reused: false });
  assert.equal(transfers.pending.size, 0);
  receive();
  await tabs[0].answer;
  assert.deepEqual(await finish(receive(), 'data'), { ok: true, file, reused: true });
  assert.deepEqual(fs.readdirSync(dir), ['report.pdf']);
  receive();
  await tabs[0].answer;
  assert.deepEqual(await finish(receive(), 'edit'), { ok: true, file: path.join(dir, 'report (2).pdf'), reused: false });
  assert.equal(fs.readFileSync(file, 'utf8'), 'data');
});

test('different links can finish at once without overwriting, even with a browser suffix or a cancelled transfer', async () => {
  const { receive, dir, tabs, finish, transfers, events } = browser();
  async function accept(suffix, name) {
    const url = `https://files.example/${suffix}`;
    receive(url, name);
    await tabs[0].answer;
    return receive(url, name);
  }
  const stopped = await accept('first');
  assert.equal((await finish(stopped, 'part', 'interrupted')).ok, false);
  assert.deepEqual(fs.readdirSync(dir), []);
  const a = await accept('first'), b = await accept('second');
  assert.notEqual(a.file, b.file);
  const results = [];
  const both = new Promise((resolve) => events.on('saved', (result) => {
    results.push(result);
    if (results.length === 2) resolve();
  }));
  for (const item of [a, b]) {
    fs.writeFileSync(item.file, 'same');
    item.emit('done', {}, 'completed');
  }
  await both;
  assert.equal(results.filter((r) => r.reused).length, 1);
  assert.equal(results[0].file, results[1].file);
  assert.equal((await finish(await accept('third', 'report (1).pdf'), 'same')).reused, true);
  assert.equal(transfers.pending.size, 0);
  assert.deepEqual(fs.readdirSync(dir), ['report.pdf']);
  assert.equal(safeName('..\\..\\report.pdf'), 'report.pdf');
  assert.equal(safeName('..'), 'download');
  assert.equal(safeName('CON.txt'), '_CON.txt');
});
