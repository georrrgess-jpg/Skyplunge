'use strict';
// A virtual Downloads folder. No browser, external files or real sleep for a download.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { setTimeout: pause } = require('node:timers/promises');
const { follow } = require('../src/main/downloads');
const { wanted, look } = require('../src/main/library/find');
const { Agent } = require('../src/main/agent');

function folder(t, count = 0) {
  const dir = path.join(home, 'Downloads'), files = new Map();
  const record = { reads: 0, stats: 0, peak: 0 };
  let active = 0;
  const put = (name, size = 13, time = Date.now()) => files.set(name, { size, mtimeMs: time, birthtimeMs: time, isFile: () => true });
  for (let i = 0; i < count; i++) put('old-' + i + '.txt', 5, 1);
  t.mock.method(fs.promises, 'readdir', async (at) => {
    assert.equal(at, dir);
    record.reads++;
    return [...files.keys()];
  });
  t.mock.method(fs.promises, 'stat', async (file) => {
    assert.equal(path.dirname(file), dir);
    record.stats++;
    record.peak = Math.max(record.peak, ++active);
    await Promise.resolve();
    active--;
    const f = files.get(path.basename(file));
    if (!f) throw new Error('Gone');
    return f;
  });
  return { dir, files, put, record };
}

test('one named download check shares fresh evidence from a single filtered directory pass', async (t) => {
  const { dir, put, record } = folder(t, 1999);
  const began = Date.now();
  put('Plan (7).PDF');
  const agent = { downloads: () => dir, began, awaited: (_, __, { also }) => also(true) };
  const name = await Agent.prototype.waitFor.call(agent, ['plan.pdf'], new AbortController().signal);
  t.diagnostic('2,000 names, ' + record.reads + ' folder reads, ' + record.stats + ' metadata reads, ' + record.peak + ' at once');
  assert.deepEqual(record, { reads: 1, stats: 1, peak: 1 });
  assert.equal(name, 'Plan (7).PDF');
});

test('“open the file I just downloaded” checks beyond the first 2,000 names and stops at the first newer file', async (t) => {
  const { dir, put, record } = folder(t, 2000);
  const mtime = Date.now() - 5000;
  const paper = { name: 'Ticket.pdf', path: path.join(dir, 'Ticket.pdf'), mtime, listed: true, covers: 1, score: 1 };
  const latest = () => look(wanted('open the file I just downloaded'), async () => [paper]);
  put(paper.name, 42, mtime);
  put('Unconfirmed 57.crdownload');
  put('NewerSetup.exe');
  assert.equal(await latest(), null, 'do not open an old PDF instead of the newer installer');
  assert.ok(record.peak <= 16);
  const before = record.stats;
  put('old-0.txt'); // the very first item is now newer too
  assert.equal(await latest(), null);
  assert.ok(record.stats - before <= 16);
});

test('unnamed downloads have bounded I/O and progress ignores unrelated complete files', async (t) => {
  const { dir, files, put, record } = folder(t, 1999);
  const since = Date.now(), watch = follow(dir, ['Download complete'], since);
  put('Unconfirmed 23.crdownload', 3 << 20);
  assert.equal(await watch.arrived(), '');
  assert.ok(record.peak > 0 && record.peak <= 16, 'bounded concurrent stats, saw ' + record.peak);
  const before = record.stats;
  assert.match(await watch.coming(), /3\.00 MB/);
  assert.equal(record.stats - before, 1);
  files.delete('Unconfirmed 23.crdownload');
  put('finished.pdf');
  assert.equal(await watch.arrived(), 'finished.pdf');
  assert.ok(record.peak > 1 && record.peak <= 16, 'bounded even when inspecting every file, saw ' + record.peak);
});

test('an unavailable folder or a file removed during lookup provides no completion evidence', async (t) => {
  const { dir, put } = folder(t);
  const watch = follow(dir, ['plan.pdf'], Date.now());
  put('plan.pdf');
  fs.promises.stat.mock.mockImplementationOnce(async () => { throw new Error('File moved'); });
  assert.deepEqual(await watch.check(), { arrived: '', coming: '' });
  fs.promises.readdir.mock.mockImplementationOnce(async () => { throw new Error('Not available'); });
  assert.deepEqual(await watch.check(), { arrived: '', coming: '' });
  assert.deepEqual(await watch.check(), { arrived: 'plan.pdf', coming: '' });
});

test('a temporary file can have any name and must block even an exact filename until the next check', async (t) => {
  const { dir, files, put } = folder(t);
  const since = Date.now(), watch = follow(dir, ['plan.pdf'], since);
  put('plan.pdf', 0);
  put('plan (1).pdf', 42, since - 50);
  put('unrelated.pdf');
  assert.equal(await watch.arrived(), '');
  put('plan (2).pdf', 42, since - 12);
  for (const end of ['crdownload', 'tmp', 'partial', 'part', 'opdownload', 'download']) {
    const partial = 'Anonymous.' + end;
    put(partial, 1 << 20);
    assert.equal(await watch.arrived(), '');
    assert.match(await watch.coming(), /1\.00 MB/);
    files.delete(partial);
  }
  assert.equal(await watch.arrived(), 'plan (2).pdf');
});

test('a matching browser title still has to pass the download check', async () => {
  const agent = {
    front: () => ({ exe: 'chrome', title: 'plan.pdf – Browser' }), input: { foregroundTitle: () => 'plan.pdf – Browser', foreground: () => 1 },
    uia: { sees: async () => false, text: async () => '' },
  };
  const seen = [];
  const found = await Agent.prototype.awaited.call(agent, ['plan.pdf'], new AbortController().signal, { max: 50, also: (yes) => (seen.push(yes), false) });
  assert.equal(found, false);
  assert.ok(seen.length && seen.every(Boolean));
});

function suggestions(t) {
  const f = folder(t, 2000);
  const agent = Object.assign(new EventEmitter(), { input: { userIdleFor: () => 5000 }, remember() {} });
  const talk = Object.assign(new EventEmitter(), { active: true, use() {}, jobs: { quiet: () => true, inCall: () => false } });
  const lines = [], settings = { mode: 'normal', get: () => settings.mode };
  talk.on('caption', ({ text }) => lines.push(text));
  require('../src/main/parts/forward')({
    agent, talk, parts: {}, app: { getPath: (name) => name === 'downloads' ? f.dir : home }, settings,
  }, { times: { after: 5, look: 10, most: 1200 } });
  t.after(() => { talk.active = false; });
  const begin = (text) => {
    agent.wish = text;
    agent.emit('begin', { text });
  };
  return { ...f, settings, agent, lines, begin };
}

async function until(ready) {
  for (let i = 0; i < 100 && !ready(); i++) await pause(10);
  assert.ok(ready(), 'expected a download check or suggestion');
}

test('unrelated jobs and quiet suggestions leave Downloads alone, even for a delayed check', async (t) => {
  const { begin, settings, agent, record } = suggestions(t);
  begin('make the text larger');
  agent.emit('did', { cmd: { op: 'key' }, line: 'key ctrl++' });
  agent.emit('finished');
  await pause(25);
  assert.equal(record.reads, 0);
  settings.mode = 'quiet';
  begin('download the printer driver');
  agent.emit('finished');
  await pause(25);
  assert.equal(record.reads, 0);
  settings.mode = 'normal';
  begin('download music software');
  agent.emit('finished');
  const reads = record.reads;
  settings.mode = 'quiet';
  await pause(25);
  assert.equal(record.reads, reads);
});

test('a download that outlives its job stays tied to its own file across later jobs', async (t) => {
  const { begin, agent, lines, put, files, record } = suggestions(t);
  put('old.part', 10, 1);
  begin('download and open the price list');
  put('Prices.pdf.crdownload');
  agent.emit('finished');
  await until(() => record.reads >= 2);
  begin('make that bold');
  agent.emit('finished');
  await pause(30);
  assert.deepEqual(lines, []);
  put('Prices (1).pdf');
  put('Unrelated.exe', 47, Date.now() + 2000);
  files.delete('Prices.pdf.crdownload');
  await until(() => lines.length);
  assert.match(lines[0], /Prices \(1\)\.pdf.*open it/);
  assert.doesNotMatch(lines[0], /Unrelated|install/);
  assert.ok(record.stats <= 4);
});

test('an observed Download press can start a suggestion even without the word in the wish', async (t) => {
  const { begin, agent, lines, put, files, record } = suggestions(t);
  begin('finish my renewal');
  put('Unconfirmed 47.crdownload');
  agent.emit('did', { cmd: { op: 'click' }, line: 'click 80 50 Download' });
  agent.emit('finished');
  await until(() => record.reads >= 2);
  files.delete('Unconfirmed 47.crdownload');
  put('Bill.pdf');
  await until(() => lines.length);
  assert.match(lines[0], /Bill\.pdf.*open it/);
  assert.ok(record.stats <= 3);
});

test('independent specific requests can each finish while another download is pending', async (t) => {
  const { begin, agent, lines, put, files, record } = suggestions(t);
  begin('download the guide');
  put('Guide.pdf.part');
  agent.emit('finished');
  await until(() => record.reads >= 2);
  const prior = record.reads;
  begin('get my latest bank statement');
  put('Statement.pdf.crdownload');
  agent.emit('finished');
  await until(() => record.reads >= prior + 3);
  files.delete('Statement.pdf.crdownload');
  put('Statement.pdf');
  await until(() => lines.length === 1);
  assert.match(lines[0], /Statement\.pdf/);
  agent.offered = null;
  files.delete('Guide.pdf.part');
  put('Guide.pdf');
  await until(() => lines.length === 2);
  assert.match(lines[1], /Guide\.pdf/);
});

test('a queued job can start before the earlier delayed folder check without claiming its transfer', async (t) => {
  let now = Date.now();
  t.mock.method(Date, 'now', () => now);
  const { begin, agent, lines, put, files, record } = suggestions(t);
  begin('download and open the guide');
  put('Guide.pdf.part');
  agent.emit('finished');
  now += 100;
  begin('save the monthly statement');
  put('Statement.pdf.crdownload');
  agent.emit('finished');
  await until(() => record.reads >= 4);
  files.delete('Guide.pdf.part');
  put('Guide.pdf');
  await until(() => lines.length === 1);
  assert.match(lines[0], /Guide\.pdf/);
  agent.offered = null;
  files.delete('Statement.pdf.crdownload');
  put('Statement.pdf');
  await until(() => lines.length === 2);
  assert.match(lines[1], /Statement\.pdf/);
});

test('an older growing download is ignored while a reserved empty file can still finish', async (t) => {
  const { begin, agent, lines, put, files, record } = suggestions(t);
  put('Old.pdf.part');
  files.get('Old.pdf.part').birthtimeMs = 1;
  begin('download the receipt');
  put('Receipt.pdf', 0);
  put('Receipt.pdf.part');
  agent.emit('finished');
  await until(() => record.reads >= 2);
  files.delete('Receipt.pdf.part');
  put('Receipt.pdf');
  await until(() => lines.length);
  assert.match(lines[0], /Receipt\.pdf/);
  assert.ok(record.stats <= 4);
});

test('a canceled transfer never offers an unchanged duplicate, or guesses between two anonymous outcomes', async (t) => {
  const { begin, agent, lines, put, files, record } = suggestions(t);
  begin('download the annual report');
  put('Report.pdf');
  put('Report (1).pdf.part');
  agent.emit('finished');
  await until(() => record.reads >= 2);
  files.delete('Report (1).pdf.part');
  await pause(45);
  assert.deepEqual(lines, []);
  const prior = record.reads;
  begin('download my itinerary');
  put('Unconfirmed 34.crdownload');
  agent.emit('finished');
  await until(() => record.reads >= prior + 2);
  files.delete('Unconfirmed 34.crdownload');
  put('Unrelated.exe');
  put('Travel.pdf');
  await pause(45);
  assert.deepEqual(lines, []);
});
