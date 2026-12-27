'use strict';
// Real queue on the fake Session. No desktop actions or network requests.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');

test('a compound part captures fast work, excludes concurrent unrelated work and preserves its return value', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers();
  const work = async () => 'Ready.';
  let first, second;
  const part = jobs.duringPart(async () => {
    first = jobs.aside('First lookup', { work });
    await gate.promise;
    second = jobs.aside('Second lookup', { work });
    await Promise.all([first.over, second.over]);
    return { ok: true };
  });
  const independent = jobs.aside('Unrelated lookup', { work });
  gate.resolve();
  const { result, helpers } = await part;
  assert.deepEqual(result, { ok: true });
  assert.deepEqual(helpers.map((j) => j.id), [first.id, second.id]);
  assert.deepEqual(helpers.map((j) => j.ended), ['done', 'done']);
  await independent.over;
});

test('a fast helper failure blocks both the queued follower and one added after the handoff', async (t) => {
  const b = await bob(t), { jobs } = b.talk, runs = [];
  b.talk.submit = async () => {
    const job = jobs.aside('Find a price', { work: async () => { throw new Error('No access'); } });
    await job.over;
  };
  const first = jobs.lineUp('Find a price'), after = [first], work = async (j) => (runs.push(j.title), 'Done.');
  const next = jobs.aside('Use that price', { after, work });
  await until(() => !jobs.starting);
  const late = jobs.aside('Use it again', { after, work });
  assert.deepEqual(runs, []);
  assert.deepEqual([next.ended, late.ended], ['failed', 'failed']);
  assert.equal(jobs.busy, false);
});

test('an escalation to the screen keeps late dependents and never loops back into research', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  let attempts = 0;
  jobs.think = async () => ++attempts === 1 ? 'SCREEN' : 'Unexpected second try.';
  jobs.notBefore = Infinity;
  const helper = jobs.aside('Research heat pumps against gas boilers');
  await helper.over;
  const [front] = jobs.queue;
  assert.ok(front);
  const next = jobs.aside('Use those figures', { after: [helper], work: async () => 'Written.' });
  assert.deepEqual(next.after.map((j) => j.id), [front.id]);
  b.script.push({ text: 'done I found the figures.\n' });
  jobs.notBefore = 0;
  jobs.pump();
  await until(() => !!next.ended);
  assert.equal(attempts, 1);
  assert.equal(next.ended, 'done');
  assert.equal(b.crew.past.length, 2);
});

test('a refused shortcut stays failed even if its drawing succeeded', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  b.talk.submit = async (_text, { onDrawing }) => {
    onDrawing(Promise.resolve({ ok: true }));
    return { ok: false, refused: true, reason: 'Not approved' };
  };
  const first = jobs.lineUp('Draw a picture and send it');
  const next = jobs.aside('Save the receipt', { after: [first], work: async () => assert.fail('must not run') });
  await next.over;
  assert.deepEqual([first.ended, next.ended], ['failed', 'failed']);
  assert.equal(first.retryBlocked, true);
});

test('a local shortcut cannot leave a private dependency note for the next unrelated request', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  const submit = b.talk.submit;
  b.talk.submit = async () => ({ ok: true });
  const prior = { title: 'Synthetic material', result: 'Confidential test input', ended: 'done' };
  const local = jobs.lineUp('Read the clock', { after: [prior], note: 'Private test context' });
  await until(() => !!local.ended);
  assert.doesNotMatch(b.agent.sideNotes.join(' '), /Confidential test input|Private test context/);
  b.talk.submit = submit;
  b.script.push({ text: 'done Report ready.\n' });
  const actual = jobs.lineUp('Prepare a financial statement', { after: [prior] });
  await until(() => !!actual.ended);
  assert.match(JSON.stringify(b.requests.at(-1).input), /Confidential test input/);
});

test('a queued question that times out releases the queue without releasing the action', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.times.answer = 20;
  b.script.push({ text: 'ask Which account?\n' });
  const first = jobs.lineUp('Get the statement');
  const later = jobs.aside('Send that statement', { after: [first], work: async () => assert.fail('must not run') });
  await until(() => !!later.ended);
  assert.deepEqual([first.ended, later.ended], ['failed', 'failed']);
  assert.equal(jobs.busy, false);
  assert.equal(first.retryBlocked, true);
  assert.equal(b.talk.asked, false);
});

test('insert uses a completed result only and never substitutes an unrelated draft', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  const draft = jobs.aside('Prepare a letter', { work: async () => 'Ready.\n\nThe whole letter.' });
  await draft.over;
  assert.equal(jobs.resultOf(draft.title), 'The whole letter.');
  assert.equal(jobs.resultOf('Something else'), undefined);
  const failed = jobs.aside('Prepare a reply', { work: async () => 'I could not finish.\n\nAn incomplete reply.' });
  await failed.over;
  assert.equal(failed.ended, 'failed');
  assert.equal(jobs.resultOf(failed.title), undefined);
  assert.equal(jobs.resultOf(''), undefined);
  assert.doesNotMatch(jobs.noteOf(failed), /incomplete reply/);
});

test('dropping a queued answer aborts only its own live request', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), epoch = b.talk.epoch;
  t.after(() => gate.resolve('Done.'));
  const other = jobs.aside('Save the report', { work: async () => gate.promise });
  let signal;
  b.talk.chat.ask = async (_text, opts) => new Promise((resolve) => {
    signal = opts.signal;
    signal.addEventListener('abort', () => resolve({ outcome: 'answered', text: 'Too late.' }), { once: true });
  });
  b.talk.submit = (text) => b.talk.answer(text);
  const first = jobs.lineUp('What is the tallest mountain?');
  await until(() => !!signal);
  jobs.drop(first.id);
  assert.ok(signal.aborted);
  assert.equal(other.ctl.signal.aborted, false);
  assert.equal(b.talk.epoch, epoch);
  gate.resolve('Done.');
  await other.over;
  await until(() => !b.talk.answering);
  assert.deepEqual(b.crew.past.map((p) => p.id), [other.id]);
  assert.equal(b.captions.some((c) => c.includes('Too late')), false);
});

test('an explicit failure in a foreground completion cannot release a follow-up', async (t) => {
  const b = await bob(t), { jobs } = b.talk, runs = [];
  b.script.push({ text: 'done I could not find the report.\n' });
  const first = jobs.lineUp('Get the report');
  const next = jobs.aside('Send the report', { after: [first], work: async () => (runs.push('send'), 'Sent.') });
  await until(() => !!next.ended);
  assert.deepEqual(runs, []);
  assert.deepEqual([first.ended, next.ended], ['failed', 'failed']);
});

test('a paused or dependency-only queue sleeps until an event makes work eligible', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), ran = [];
  t.after(() => gate.resolve('End.'));
  b.talk.submit = async (text) => ran.push(text);
  const first = jobs.aside('Find the report', { work: async () => gate.promise });
  const next = jobs.lineUp('Summarize the report', { after: [first] });
  assert.equal(!!jobs.timer, false);
  jobs.pause(next.id);
  gate.resolve('Done.');
  await first.over;
  assert.equal(!!jobs.timer, false);
  assert.deepEqual(ran, []);
  jobs.pause(next.id, false);
  await until(() => !!next.ended);
  assert.deepEqual(ran, ['Summarize the report']);
});

for (const failed of [false, true]) {
  test('a queued compound waits for its lookup and gates the outside follower on ' + (failed ? 'failure' : 'success'), async (t) => {
    const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), actions = [];
    t.after(() => gate.resolve('End.'));
    b.talk.reading = (text) => text === 'Lookup and use' ? { parts: ['Lookup', 'Use'] } : { text };
    b.talk.use({ order: 0, match: (text) => ({ run() {
      actions.push(text);
      if (text === 'Lookup') jobs.aside('Collect the figures', { work: () => gate.promise });
      return { answer: 'Started.' };
    } }) });
    const first = jobs.lineUp('Lookup and use', { group: 8 });
    const next = jobs.lineUp('Announce', { after: [first], group: 8 });
    await until(() => !jobs.starting && jobs.asides.length);
    assert.deepEqual(actions, ['Lookup']);
    gate.resolve(failed ? 'I could not get the figures.' : 'Here are the figures.');
    await until(() => !!next.ended);
    assert.deepEqual(actions, failed ? ['Lookup'] : ['Lookup', 'Use', 'Announce']);
    assert.equal(next.ended, failed ? 'failed' : 'done');
    assert.equal(jobs.busy, false);
  });
}
