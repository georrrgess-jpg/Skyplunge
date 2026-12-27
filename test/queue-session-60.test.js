'use strict';
// Exercise the boundary between Session's local routes and the real waiting list.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');

async function ready(t) {
  const r = rig(t);
  await r.talk.start({ voice: false });
  t.after(() => r.talk.end());
  const { jobs } = r.talk;
  jobs.bundling = true;
  const pair = (text) => {
    const job = jobs.lineUp(text, { group: 11 });
    const next = jobs.lineUp('Open Notepad', { after: [job], group: 11 });
    return { job, next };
  };
  return { ...r, jobs, pair };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));
const signal = (t) => {
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve({ ok: false }));
  return gate;
};

test('a message from outside a compound request appears immediately and stays out of its answer', async (t) => {
  const { talk } = await ready(t);
  const gate = signal(t), lines = [];
  talk.on('caption', (c) => { if (c.kind === 'done') lines.push(c); });
  const original = talk.emit;
  talk.use({ order: 0, match: (text) => ({ run: async () => {
    if (text === 'part one') await gate.promise;
    else talk.emit('caption', { kind: 'done', text: 'A reminder', aside: true });
    return { answer: text, voice: '' };
  } }) });
  const started = talk.together(['part one', 'part two'], {});
  await tick();
  talk.emit('caption', { kind: 'done', text: 'Another job' });
  assert.deepEqual(lines.map((c) => c.text), ['Another job']);
  gate.resolve();
  await started;
  assert.deepEqual(lines.map((c) => c.text), ['Another job', 'A reminder', 'part one. part two.']);
  assert.equal(lines.at(-1).voice, '');
  assert.equal(talk.emit, original);
});

for (const result of [{ ok: false, reason: 'Drawing failed.' }, { refused: true }, { ok: true }]) {
  test('a compound request waits for a drawing before doing anything else ' + JSON.stringify(result), async (t) => {
    const { talk, jobs, pair } = await ready(t);
    const gate = signal(t), actions = [];
    talk.reading = (text) => text === 'draw and continue' ? { parts: ['draw now', 'continue after drawing'] } : { text };
    talk.use({ order: 0, match: (text, { onDrawing }) => ({ run() {
      actions.push(text);
      if (text === 'draw now') onDrawing?.(gate.promise);
      return { answer: 'Started.' };
    } }) });
    const { job, next } = pair('draw and continue');
    const work = jobs.start(job);
    await tick();
    assert.deepEqual(actions, ['draw now']);
    assert.equal(job.ended, undefined);
    gate.resolve(result);
    await work;
    assert.equal(job.ended, result.ok ? 'done' : 'failed');
    assert.equal(next.ended, result.ok ? undefined : 'failed');
    assert.deepEqual(actions, result.ok ? ['draw now', 'continue after drawing'] : ['draw now']);
    if (result.refused) assert.ok(job.retryBlocked);
  });
}

test('a failed skill in the first part never releases the rest', async (t) => {
  const { talk, requests, log } = await ready(t);
  talk.use({ match: (s) => s === 'part one' && ({ run: () => ({ ok: false, reason: 'Could not verify.' }) }) });
  const result = await talk.together(['part one', 'Press Enter'], {});
  assert.equal(result?.ok, false);
  assert.deepEqual([requests, log], [[], []]);
});

for (const outcome of ['answered', 'ignored', 'empty', 'network', 'aborted', 'budget']) {
  test('the waiting list uses the actual outcome of a quick question ' + outcome, async (t) => {
    const { talk, jobs, agent, pair, requests } = await ready(t);
    const { job, next } = pair('Why do tides change?');
    const gate = signal(t), questions = [];
    if (outcome === 'budget') agent.withinBudget = () => gate.promise;
    talk.chat.ask = async (q) => {
      questions.push(q);
      await gate.promise;
      if (outcome === 'network') throw Object.assign(new Error('network failure'), { code: 'network' });
      if (outcome === 'ignored') return { outcome };
      return { outcome: 'answered', text: outcome === 'empty' ? '  ' : 'The moon.' };
    };
    const work = jobs.start(job);
    await tick();
    assert.equal(job.ended, undefined);
    assert.equal(jobs.due(next), false);
    if (outcome === 'aborted') talk.answering.abort();
    gate.resolve(false);
    await work;
    assert.equal(questions.length, outcome === 'budget' ? 0 : 1);
    assert.equal(job.ended, outcome === 'answered' ? 'done' : 'failed');
    assert.equal(next.ended, outcome === 'answered' ? undefined : 'failed');
    assert.deepEqual(requests, []);
  });
}

for (const why of ['left open', 'changed', 'partly executed', 'refused']) {
  test('an unverified shortcut blocks dependent work and automatic replay ' + why, async (t) => {
    const { talk, jobs, pair, requests } = await ready(t);
    const { job, next } = pair('Press Enter');
    const done = [{ kind: 'key', note: 'Waiting for the user', leftOpen: why === 'left open' }];
    talk.run = async () => ({ done, changed: why === 'changed' && 'another tab', error: why === 'partly executed' && 'lost target', refused: why === 'refused' });
    await jobs.start(job);
    assert.equal(job.ended, 'failed');
    assert.equal(job.retryBlocked, true);
    assert.equal(next.ended, 'failed');
    assert.deepEqual(requests, []);
  });
}

test('a modal save question pauses a shortcut sequence before the following keystroke', async (t) => {
  const { talk } = await ready(t);
  const performed = [];
  talk.perform = async (step) => { performed.push(step.kind); if (step.kind === 'close') talk.leftOpen(step, 'Notes'); };
  const { done } = await talk.run([{ kind: 'close' }, { kind: 'key', combo: ['enter'] }]);
  assert.deepEqual(performed, ['close']);
  assert.equal(done.length, 1);
  assert.equal(done[0].leftOpen, true);
});

test('a waiting sentence cannot answer a live approval or inherit a pending correction', async (t) => {
  const { talk, jobs, agent, pair, log } = await ready(t);
  const answers = [];
  agent.approval = { id: 42 };
  agent.answer = (a) => answers.push(a);
  const { job } = pair('No');
  await jobs.start(job);
  assert.equal(job.ended, 'failed');
  assert.deepEqual(answers, []);
  agent.approval = null;
  talk.wrong.hear = talk.missing.hear = () => { throw new Error('should not hear a reply'); };
  const other = pair('Press Enter');
  await jobs.start(other.job);
  assert.equal(other.job.ended, 'done');
  assert.deepEqual(log, ['key enter']);
});

test('a dropped submission cannot send later parts when the first one eventually resolves', async (t) => {
  const { talk, jobs, pair, log, requests } = await ready(t);
  const gate = signal(t);
  talk.reading = (text) => text === 'two parts' ? { parts: ['slow first', 'Press Enter'] } : { text };
  talk.use({ match: (s) => s === 'slow first' && ({ run: () => gate.promise }) });
  const { job } = pair('two parts');
  const work = jobs.start(job);
  await tick();
  jobs.drop(job.id);
  gate.resolve({ answer: 'Ready now.' });
  await work;
  assert.deepEqual([log, requests], [[], []]);
});

test('a compound job handed to the agent runs the remainder before its dependents', async (t) => {
  const { talk, jobs, pair, agent } = await ready(t);
  const { job, next } = pair('two parts');
  talk.reading = (text) => text === 'two parts' ? { parts: ['sort records into folders', 'Press Enter'] } : { text };
  agent.send = () => { agent.running = true; };
  await jobs.start(job);
  assert.equal(jobs.current?.source, job);
  const rest = jobs.queue.find((j) => j !== next);
  assert.equal(rest?.text, 'Press Enter');
  assert.deepEqual(rest.after, [job]);
  assert.equal(rest.group, job.group);
  assert.deepEqual(next.after, [rest]);
  agent.running = false;
});
