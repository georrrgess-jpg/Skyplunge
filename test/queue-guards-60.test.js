'use strict';
// Exercise the real queue, Session and Workshop on a synthetic desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { rig } = require('./rig');
const { bob } = require('./crew-rig');
const { world } = require('./corpus/world');

const tick = () => new Promise((resolve) => setImmediate(resolve));
const paste = 'Paste the contents of my clipboard here';
const music = 'Next track and then turn the volume up';

async function busy(t) {
  const r = rig(t);
  r.input.windows = world('notepad');
  r.uia.focus = { type: 50004, runtime: 'field', name: 'Body', password: false };
  await r.talk.start({ voice: false });
  r.agent.running = true;
  return { ...r, jobs: r.talk.jobs };
}

test('a deferred paste cannot follow the keyboard to a second document in the same window', async (t) => {
  const r = await busy(t);
  await r.board.writeText('Private clipboard example');
  assert.ok(r.talk.understand(paste).steps[0].editorId);
  await r.talk.submit('Also paste the contents of my clipboard here');
  r.input.front().title = 'Other.txt - Notepad';
  r.agent.running = false;
  await r.jobs.start();
  assert.deepEqual([r.jobs.queue, r.log, r.pasted, r.questions, r.requests, r.asides], [[], [], [], [], [], []]);
  assert.match(r.captions.at(-1), /ask again.*(?:cursor|field|document|window)/i);
  assert.doesNotMatch(r.captions.join(' '), /Private clipboard example|Other\.txt|notes\.txt/);
  // A new, direct request still gets the ordinary editor checks.
  await r.talk.submit(paste);
  assert.deepEqual(r.pasted, [{ 'text/plain': 'Private clipboard example' }]);
});

test('focus-dependent shortcuts stay out of the queue, including a revised transcript', async (t) => {
  const { talk, jobs, agent, captions, log, requests } = await busy(t);
  for (const revision of ['After that, paste what’s on my clipboard here', paste]) {
    const turn = { epoch: talk.epoch };
    await talk.submit('Also open Spotify', { turn });
    assert.equal(jobs.queue[0].text, 'Open Spotify');
    assert.equal(jobs.revise(turn, revision), true);
    assert.equal(turn.outcome, 'dropped');
    assert.deepEqual(jobs.queue, []);
  }
  for (const text of ['After that, paste here', 'Also paste as plain text', 'Also copy what I selected',
    'Also highlight the next word', 'Then press Ctrl+V']) {
    assert.equal(await jobs.hear(text), true, text);
    assert.deepEqual(jobs.queue, [], text);
    assert.match(captions.at(-1), /ask again/i, text);
  }
  await talk.submit('Also open Spotify');
  agent.running = false;
  await jobs.start();
  assert.deepEqual(log, ['launch spotify']);
  assert.deepEqual(requests, []);
});

test('an unsupported editor cannot turn a deferred paste into work for the crew or agent', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  b.input.windows = world('excel');
  b.agent.running = true;
  const send = t.mock.method(b.agent, 'send', () => {});
  const turn = { epoch: b.talk.epoch };
  await b.talk.submit('Also paste my clipboard contents right here', { turn });
  b.input.windows = world('notepad');
  b.talk.onRevised('Also paste my clipboard contents here', turn);
  assert.equal(turn.outcome, 'dropped');
  assert.equal(send.mock.callCount(), 0);
  assert.equal(jobs.busy, false);
  assert.deepEqual([b.log, b.requests, b.asides], [[], [], []]);
  assert.match(b.captions.at(-1), /ask again/i);
});

test('an alternate queue entry cannot submit a paste or release its dependent', async (t) => {
  const { jobs, agent, input, log, captions, requests } = await busy(t);
  for (const text of [paste, 'After that press Ctrl+V']) {
    agent.running = true;
    const first = jobs.lineUp(text);
    const next = jobs.lineUp('Open Spotify', { after: [first] });
    input.front().title = 'Other.txt - Notepad';
    agent.running = false;
    await jobs.start(first);
    assert.deepEqual([first.ended, next.ended], ['failed', 'failed']);
    assert.ok(first.retryBlocked);
    assert.match(captions.at(-1), /ask again/i);
    assert.deepEqual([log, requests], [[], []]);
  }
});

test('a later edit to a waiting request cannot introduce a paste into the active field', async (t) => {
  const { jobs, agent, log, requests } = await busy(t);
  const job = jobs.lineUp('Open Spotify');
  assert.equal(jobs.steer(job.id, paste), true);
  agent.running = false;
  await jobs.start(job);
  assert.equal(job.ended, 'failed');
  assert.ok(job.retryBlocked);
  assert.deepEqual([log, requests], [[], []]);
});

test('a worker that closed a tab and needs verification never closes the next tab', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  b.input.windows = world();
  jobs.notBefore = Infinity;
  const worker = jobs.aside('Close the tab', { kind: 'pc', work: async (job) => {
    await b.input.combo(['ctrl', 'w']);
    job.changed = true;
    job.needs = 'Verify the close.';
    job.sofar = 'Private worker notes.';
    return '  SCREEN';
  } });
  const next = jobs.lineUp('Open Spotify', { after: [worker] });
  await worker.over;
  const replay = jobs.queue.find((j) => j.fromSide);
  if (replay) await jobs.start(replay);
  assert.deepEqual(b.log, ['key ctrl+w']);
  assert.deepEqual([worker.ended, next.ended], ['failed', 'failed']);
  assert.equal(jobs.resultOf(worker.title), undefined);
  assert.equal(jobs.busy, false);
  const entry = b.crew.past.find((p) => p.id === worker.id);
  assert.ok(entry.retryBlocked && entry.partial);
  assert.match(entry.line, /check.*(?:changed|done)/i);
  assert.match(b.captions.at(-1), /check.*(?:changed|done)/i);
  assert.doesNotMatch(b.captions.join(' '), /Private worker notes|SCREEN/);
  await assert.rejects(b.page.again(worker.id));
  assert.deepEqual([b.log, b.requests], [['key ctrl+w'], []]);
});

test('approval or a recorded action also prevents replay when the worker lacks a final result', async (t) => {
  const { jobs, agent, log } = await busy(t);
  agent.running = false;
  for (const flag of [{ agreed: true }, { effects: [{ kind: 'send' }] }]) {
    const worker = jobs.aside('Close the tab', { kind: 'pc', work: async (job) => {
      Object.assign(job, flag);
      return 'SCREEN';
    } });
    await worker.over;
    assert.equal(worker.ended, 'failed');
    assert.ok(worker.retryBlocked);
    assert.deepEqual(jobs.queue, []);
    assert.deepEqual(log, []);
  }
});

test('a worker that only inspected the screen keeps the ordinary foreground handoff', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  b.input.windows = world();
  jobs.notBefore = Infinity;
  const worker = jobs.aside('Close the tab', { kind: 'pc', work: async (job) => {
    job.sofar = 'Inspected the tab strip.';
    return 'SCREEN';
  } });
  await worker.over;
  const [front] = jobs.queue;
  assert.ok(front?.fromSide);
  assert.equal(front.note, worker.sofar);
  const next = jobs.lineUp('Open Spotify', { after: [worker] });
  assert.deepEqual(next.after, [front]);
  await jobs.start(front);
  assert.equal(front.ended, 'done');
  assert.equal(jobs.due(next), true);
  assert.deepEqual(b.log, ['key ctrl+w']);
});

for (const [when, count] of [['first key resolves', 1], ['first key rejects', 1], ['last key resolves', 6]]) {
  test('Stop covers the whole hands-free sequence before the ' + when, async (t) => {
    const { talk, input, agent, captions, requests } = await busy(t);
    const gate = Promise.withResolvers(), keys = [];
    t.after(() => gate.resolve());
    input.combo = async ([key]) => {
      keys.push(key);
      if (keys.length === count) await gate.promise;
    };
    const fallback = t.mock.method(talk, 'work', () => {});
    const submit = talk.submit(music);
    await tick();
    const before = [...keys];
    assert.equal(before[0], 'nexttrack');
    assert.equal(before.length, count);
    talk.stopEverything();
    agent.running = false;
    if (when === 'first key rejects') gate.reject(new Error('Interrupted key'));
    else gate.resolve();
    await submit;
    assert.deepEqual(keys, before);
    assert.deepEqual(captions, ['Stopped.']);
    assert.equal(fallback.mock.callCount(), 0);
    assert.deepEqual(requests, []);
  });
}

test('the queue consumes a cancelled rejection and never reruns an already started sequence', async (t) => {
  const { talk, jobs, captions } = await busy(t);
  const attempted = [];
  talk.perform = async (step) => {
    attempted.push(step.combo);
    if (step.combo === 'volumeup') throw new Error('Unavailable');
  };
  assert.equal(await jobs.hear(music), true);
  assert.deepEqual(attempted, ['nexttrack', 'volumeup']);
  assert.match(captions.at(-1), /couldn’t finish|stopped/i);
  talk.perform = async () => {
    talk.stopEverything();
    throw new Error('Unavailable');
  };
  assert.equal(await jobs.hear(music), true);
  assert.equal(captions.at(-1), 'Stopped.');
});

test('an uninterrupted hands-free sequence finishes, and a normal first-step miss can still fall back', async (t) => {
  const { jobs, log, captions, talk } = await busy(t);
  assert.equal(await jobs.hear(music), true);
  assert.deepEqual(log, ['key nexttrack', ...Array(5).fill('key volumeup')]);
  assert.match(captions.at(-1), /volume up/i);
  talk.perform = async () => { throw new Error('No player'); };
  assert.equal(await jobs.hear(music), false);
});

for (const route of ['busy quick', 'busy hear', 'approval quick', 'approval meanwhile', 'idle quick', 'idle again']) {
  test('a late false result cannot start work after Stop during ' + route, async (t) => {
    const { talk, jobs, agent, log, requests } = await busy(t);
    const gate = Promise.withResolvers(), calls = [];
    t.after(() => gate.resolve(false));
    const [when, method] = route.split(' ');
    if (when === 'idle') agent.running = false;
    if (when === 'approval') agent.askApproval('Close the window?');
    const owner = ['hear', 'again'].includes(method) ? jobs : talk;
    owner[method] = () => (calls.push(method), gate.promise);
    talk.work = () => calls.push('work');
    agent.send = () => calls.push('send');
    talk.during.hear = () => calls.push('during');
    const running = talk.submit('Turn the volume up');
    await tick();
    assert.deepEqual(calls, [method]);
    talk.stopEverything();
    agent.running = false;
    gate.resolve(false);
    await running;
    assert.deepEqual(calls, [method]);
    assert.deepEqual([log, requests], [[], []]);
  });
}
