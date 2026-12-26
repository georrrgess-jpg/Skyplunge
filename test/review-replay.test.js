'use strict';
// Test both routes to a repeat: "again" at the microphone and Retry in
// Workshop. A review is allowed to narrow a request, never to expand it later.
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { bob, until } = require('./crew-rig');
const preview = require('../src/main/parts/review');

async function setup(t, crew = false) {
  const b = crew ? await bob(t) : rig(t);
  if (!crew) await b.talk.start({ voice: false });
  const ctx = b.ctx || { agent: b.agent, talk: b.talk, parts: {} };
  let page;
  ctx.home = { page: (_, p) => (page = p), tell() {}, open() {}, window: () => null };
  b.review = ctx.parts.review = preview(ctx);
  b.choose = async (selected) => {
    await until(() => page.view().current);
    page.decide({ id: page.view().current.id, selected });
  };
  return b;
}

async function noReplay(b) {
  const calls = b.requests.length, log = [...b.log];
  assert.equal(b.talk.jobs.last, null);
  for (const text of ['Do that again.', 'three more times', 'again but with another name']) {
    await b.talk.submit(text);
    await b.idle();
    assert.match(b.captions.at(-1), /preview/);
    assert.deepEqual(b.log, log);
    assert.equal(b.requests.length, calls, 'never hand the original request back to the model');
  }
}

const rows = Array.from({ length: 11 }, (_, i) => 'row' + (i + 1)).join(' | ');
for (const block of [false, true]) {
  test('a narrowed ' + (block ? 'block' : 'single-line') + ' repetition never becomes a routine or a repeat', async (t) => {
    const b = await setup(t);
    let learned = 0;
    b.agent.routines.learn = () => learned++;
    b.script.push({ text: 'each ' + rows + (block ? '\nkey f{n}\nend' : ': key f{n}') + '\ndone Applied.\n' });
    await b.talk.submit('prepare the records here');
    await b.choose([1, 3]);
    await b.idle();
    assert.deepEqual(b.log, ['key f2', 'key f4']);
    assert.equal(learned, 0);
    assert.deepEqual(b.agent.trail.entries, []);
    await noReplay(b);
    await b.talk.submit('undo that');
    await b.talk.submit('again');
    assert.deepEqual(b.log.slice(-2), ['key ctrl+z', 'key ctrl+z'], 'a fresh explicit job replaces the restriction');
  });
}

test('canceling a repeat does not replay an earlier job or a refused command', async (t) => {
  const b = await setup(t);
  await b.talk.submit('open Spotify');
  b.script.push({ text: 'each ' + rows + ': key f{n}\ndone Applied.\n' }, { text: 'done I left it alone.\n' });
  await b.talk.submit('prepare the records here');
  await b.choose(null);
  await b.idle();
  assert.deepEqual(b.log.filter((s) => s.startsWith('key ')), []);
  await noReplay(b);
});

test('checking every item in a new explicit task keeps normal repeat available', async (t) => {
  const b = await setup(t);
  b.talk.jobs.declinedPreview();
  b.script.push({ text: 'each first | second: key f{n}\ndone Applied.\n' });
  await b.review.run({ review: true }, () => b.talk.submit('prepare the records here'));
  await b.choose([0, 1]);
  await b.idle();
  assert.equal(b.talk.jobs.last.good, true);
  const calls = b.requests.length;
  await b.talk.submit('do that again');
  await b.idle();
  assert.deepEqual(b.log, ['key f1', 'key f2', 'key f1', 'key f2']);
  assert.equal(b.requests.length, calls);
});

test('an ordinary task with unchecked steps cannot fall through to the old shortcut or model', async (t) => {
  const b = await setup(t);
  await b.talk.submit('undo that');
  const done = b.talk.submit('Show me first, open Chrome and open Spotify');
  await b.choose([1]);
  await done;
  assert.deepEqual(b.log, ['key ctrl+z', 'launch spotify']);
  await noReplay(b);
});

function plan() {
  const items = Array.from({ length: 11 }, (_, i) => ({ title: 'file' + i }));
  return { count: items.length, items, choose: (ids) => ({ count: ids.length, items: ids.map((i) => items[i]), run: async () => 'Copied.' }) };
}

test('disk and toolkit checkboxes invalidate both shortcut and agent replay', async (t) => {
  const b = await setup(t);
  for (const kind of ['disk', 'files']) {
    await b.talk.submit('open Spotify');
    const selected = kind === 'disk' ? b.review.disk(plan()) : b.review.files(plan().items);
    await b.choose([1]);
    await selected;
    await noReplay(b);
  }
});

test('a side file selection cannot requeue the wildcard, switch to the screen or retry from Workshop', async (t) => {
  const b = await setup(t, true), { jobs } = b.talk;
  const job = jobs.aside('Copy every report', { kind: 'pc', work: async (job, signal) => {
    await b.review.disk(plan(), signal, { job });
    return 'SCREEN';
  } });
  await b.choose([0]);
  await job.over;
  assert.ok(job.noReplay);
  assert.equal(jobs.queue.length, 0);
  assert.equal(jobs.asides.length, 0);
  assert.equal(b.crew.past[0].noReplay, true);
  await assert.rejects(b.page.again(job.id), /preview/);
  assert.throws(() => b.crew.goOnFrom(b.crew.past[0], 'Do it again'), /preview/);
  await noReplay(b);
});
