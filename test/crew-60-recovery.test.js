'use strict';
// Restart with a synthetic Workshop file in a disposable, shared profile.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');

async function saved(b) {
  await b.crew.saving();
  const file = path.join(b.dir, 'crew.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { under: [], past: [] };
}

test('reload keeps the latest instructions but a dependent cannot run without its input', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers();
  t.after(() => gate.resolve('End.'));
  jobs.think = async () => gate.promise;
  const first = jobs.aside('Research ocean currents');
  const next = jobs.aside('Write a report using those figures', { after: [first] });
  await saved(b);
  b.page.tell({ id: next.id, text: 'Include only the last year' });
  const snapshot = await saved(b);
  const copy = await bob(t, { dir: b.dir });
  const held = copy.crew.past.find((p) => p.title === next.title);
  assert.match(held.ask, /only the last year/);
  assert.equal(held.retryBlocked, true);
  assert.match(held.line, /need|earlier|input/i);
  await assert.rejects(copy.page.again(held.id));
  assert.equal(copy.asides.length, 0);
  assert.equal(snapshot.under.length, 2);
  b.talk.stopEverything();
  gate.resolve('Too late.');
});

test('an interrupted action is shown for inspection and never replayed from a restart card', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers();
  const job = jobs.aside('Update the worksheet', { kind: 'pc', work: async (j) => {
    j.changed = true;
    return gate.promise;
  } });
  await saved(b);
  const copy = await bob(t, { dir: b.dir });
  const [cut] = copy.crew.past;
  assert.equal(cut.title, job.title);
  assert.match(cut.line, /check/i);
  assert.ok(cut.retryBlocked);
  await assert.rejects(copy.page.again(cut.id));
  assert.equal(copy.asides.length, 0);
  b.talk.stopEverything();
  gate.resolve('Too late.');
});

test('an interrupted queued job stays visible after the agent takes over, then disappears on a narrowed preview', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), { create } = b.agent.socket;
  t.after(() => gate.resolve());
  b.script.push({ text: 'done Done.\n' });
  b.agent.socket.create = async function (...args) {
    await gate.promise;
    return create.apply(this, args);
  };
  const first = jobs.lineUp('Prepare the monthly statement');
  await until(() => jobs.current?.source === first);
  assert.deepEqual((await saved(b)).under.map((p) => p.id), [first.id]);
  const copy = await bob(t, { dir: b.dir });
  const [cut] = copy.crew.past;
  assert.equal(cut.title, first.title);
  assert.equal(cut.retryBlocked, true);
  await assert.rejects(copy.page.again(cut.id));
  jobs.declinedPreview();
  assert.deepEqual((await saved(b)).under, []);
  gate.resolve();
  await until(() => !b.agent.running);
  assert.ok(b.crew.past[0].noReplay);
});

test('the zero-day history setting also excludes pending requests and old recovery records', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), { get } = b.agent.settings;
  t.after(() => gate.resolve('End.'));
  b.agent.settings.get = (k) => k === 'keepUndo' ? 0 : get(k);
  jobs.think = () => gate.promise;
  jobs.aside('Synthetic confidential draft');
  assert.deepEqual((await saved(b)).under, []);
  b.talk.stopEverything();
  gate.resolve('Too late.');
});

test('turning off history erases the saved queue immediately, even for a paused job', async (t) => {
  const b = await bob(t), { jobs } = b.talk, { get } = b.agent.settings;
  jobs.notBefore = Infinity;
  const first = jobs.lineUp('Prepare a private draft');
  jobs.pause(first.id);
  assert.equal((await saved(b)).under.length, 1);
  b.agent.settings.get = (k) => k === 'keepUndo' ? 0 : get(k);
  b.talk.emit('prefer', { keepUndo: 0 });
  assert.deepEqual(await saved(b), { under: [], past: [] });
  const copy = await bob(t, { dir: b.dir });
  assert.deepEqual(copy.crew.past, []);
  assert.equal(jobs.find(first.id).paused, true);
  b.agent.settings.get = get;
  b.talk.emit('prefer', { keepUndo: 7 });
  jobs.steer(first.id, 'Keep it short');
  assert.deepEqual((await saved(b)).under, []);
});

test('recovery rejects expired jobs and malformed records without losing valid work', async (t) => {
  const b = await bob(t), now = Date.now();
  const record = { id: 1, title: 'Example', ask: 'Draft a story', kind: 'think', at: now };
  fs.writeFileSync(path.join(b.dir, 'crew.json'), JSON.stringify({ under: [
    { ...record, id: 2, at: now - 8 * 86400e3 }, { ...record, id: 3, kind: 'unknown' },
    { ...record, id: 4, ask: {} }, { ...record, id: 5, at: 'yesterday' }, record,
  ] }));
  const copy = await bob(t, { dir: b.dir });
  assert.deepEqual(copy.crew.past.map((p) => p.ask), ['Draft a story']);
});

test('two delayed retry clicks cannot run a second action or delete an unrelated result', async (t) => {
  const b = await bob(t), { jobs } = b.talk, ran = [];
  b.crew.past.push(...['first', 'other'].map((id) => ({
    id, title: id, ask: 'Prepare ' + id, state: 'failed', over: Date.now(), steps: [], kind: 'hands', ms: 0,
  })));
  b.talk.submit = async (text) => ran.push(text);
  const replies = await Promise.allSettled([b.page.again('first'), b.page.again('first')]);
  assert.equal(replies.filter((r) => r.status === 'fulfilled').length, 1);
  assert.ok(b.crew.past.some((p) => p.id === 'other'));
  assert.equal(jobs.queue.length, 0);
  assert.deepEqual(ran, ['Prepare first']);
});

test('a quota error leaves a reason for waiting jobs, including the blocked follow-up', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.notBefore = Infinity;
  const first = jobs.lineUp('Prepare the draft');
  const next = jobs.lineUp('Send it', { after: [first] });
  b.agent.emit('error', Object.assign(new Error('Quota'), { code: 'quota' }));
  assert.equal(jobs.busy, false);
  assert.deepEqual([first.ended, next.ended], ['failed', 'failed']);
  assert.match(b.crew.past.find((p) => p.id === first.id).line, /quota|credit/i);
  assert.ok(b.crew.past.find((p) => p.id === next.id).retryBlocked);
  assert.equal((await saved(b)).under.length, 0);
});
