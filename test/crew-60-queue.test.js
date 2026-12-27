'use strict';
// Real queue, Workshop and Session on the project’s synthetic computer. Gates stand in for slow replies.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { bob, until } = require('./crew-rig');

test('a failed input stops a whole branch, even if another input succeeds', async (t) => {
  const b = await bob(t), { jobs } = b.talk, ran = [], gate = Promise.withResolvers();
  const first = jobs.aside('Look for a room', { title: 'Room', work: async () => {
    throw Object.assign(new Error('Cancelled in preview.'), { cancelled: true });
  } });
  const other = jobs.aside('Find the fare', { work: () => gate.promise });
  const joined = jobs.aside('Combine both', { after: [other, first], work: async () => (ran.push('combine'), 'Ready.') });
  const send = jobs.lineUp('Send the combined result', { after: [joined] });
  b.talk.submit = async () => ran.push('send');
  await first.over;
  gate.resolve('Fare found.');
  await Promise.all([other.over, joined.over]);
  assert.deepEqual(ran, []);
  assert.deepEqual([first.ended, other.ended, joined.ended, send.ended], ['failed', 'done', 'failed', 'failed']);
  assert.equal(jobs.busy, false);
  assert.equal(jobs.due(send), false);
  const held = b.crew.past.find((p) => p.id === joined.id);
  assert.match(held.line, /Room/);
  assert.ok(held.retryBlocked);
  await assert.rejects(b.page.again(held.id));
  assert.deepEqual(ran, []);
});

test('a dependency attached after failure also stays stopped', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  const failed = jobs.aside('Check permission', { work: async () => { throw new Error('Permission refused'); } });
  await failed.over;
  let runs = 0;
  const later = jobs.aside('Use that answer', { after: [failed], work: async () => (runs++, 'Done.') });
  await later.over;
  assert.equal(runs, 0);
  assert.equal(later.ended, 'failed');
  assert.equal(jobs.busy, false);
});

test('an action worker that loses its reply is never started a second time', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.times.anew = 1;
  let writes = 0;
  const job = jobs.aside('Update report', { kind: 'pc', work: async () => {
    writes++;
    throw Object.assign(new Error('Connection lost'), { uncertain: true });
  } });
  await job.over;
  assert.equal(writes, 1);
  assert.equal(job.ended, 'failed');
  assert.equal(b.crew.past[0].retryBlocked, true);
  await assert.rejects(b.page.again(job.id));
  assert.equal(writes, 1);
});

for (const reason of ['partial', 'ready', 'refused']) {
  test('no dependent action follows a ' + reason + ' result', async (t) => {
    const b = await bob(t), { jobs } = b.talk;
    let sent = 0;
    const source = jobs.aside('Prepare the report', { work: async (job) => {
      if (reason === 'ready') job.card = { ready: true };
      else job[reason] = true;
      return 'Only a draft.\n\nThe draft.';
    } });
    const send = jobs.aside('Send that report', { after: [source], work: async () => (sent++, 'Sent.') });
    await send.over;
    assert.equal(sent, 0);
    assert.equal(send.ended, 'failed');
    if (reason === 'refused') assert.equal(source.ended, 'failed');
    else assert.ok(b.captions.some((s) => s.includes('Only a draft')));
  });
}

test('a foreground refusal followed by done cannot release a queued action', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  const seen = [];
  b.talk.submit = async (text) => {
    jobs.begin(text);
    b.agent.refused = true;
    b.agent.ended = { op: 'done' };
    b.agent.emit('finished');
  };
  const front = jobs.lineUp('Confirm the order');
  const later = jobs.aside('Send a receipt', { after: [front], work: async () => (seen.push('sent'), 'Sent.') });
  await later.over;
  assert.deepEqual(seen, []);
  assert.equal(front.ended, 'failed');
  assert.match(b.crew.past.find((p) => p.id === front.id).line, /approv|declin/i);
});

test('a queued foreground question waits for its real reply and keeps the same job', async (t) => {
  const b = await bob(t), { jobs } = b.talk, seen = [];
  b.script.push({ text: 'ask Which account?\n' }, { text: 'done Statement found.\n' });
  const front = jobs.lineUp('Get the statement', { group: 42 });
  const later = jobs.aside('Draft a summary', { group: 42, after: [front], work: async () => (seen.push('summary'), 'Written.') });
  await until(() => !b.agent.running && b.talk.asked);
  assert.deepEqual(seen, []);
  assert.equal(front.ended, undefined);
  assert.equal(b.page.state().jobs.find((j) => j.id === front.id)?.state, 'answer');
  await b.talk.submit('The first one.');
  await until(() => !!later.ended);
  assert.deepEqual(seen, ['summary']);
  assert.equal(front.ended, 'done');
  assert.equal(b.crew.past.filter((p) => p.id === front.id && p.group === 42).length, 1);
});

test('Stop while splitting a wish cancels the planner and ignores a late valid plan', async (t) => {
  const b = await bob(t), gate = Promise.withResolvers(), runs = [];
  let signal;
  b.ctx.parts.web.think = (_job, _body, opts) => (signal = opts.signal, gate.promise);
  b.talk.jobs.think = async (j) => (runs.push(j.text), 'Ready.');
  const plan = b.crew.split('Handle my arrangements for next week');
  assert.ok(signal);
  b.talk.stopEverything();
  gate.resolve('1 think | Letter | Draft a letter for the trip');
  const list = await plan;
  assert.deepEqual(runs, []);
  assert.ok(signal.aborted);
  assert.deepEqual(list, []);
  assert.deepEqual(b.page.state().jobs, []);
});

test('Stop during a queued submission ignores a late error, including a rejected drawing', async (t) => {
  for (const drawing of [false, true]) {
    const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers();
    jobs.notBefore = Infinity;
    b.talk.submit = async (_text, { onDrawing }) => drawing ? onDrawing(gate.promise) : gate.promise;
    const job = jobs.lineUp('Draw a picture');
    const work = jobs.start(job);
    if (drawing) await until(() => jobs.rendering === job);
    b.talk.stopEverything();
    gate.reject(new Error('A delayed failure'));
    await work;
    assert.deepEqual(jobs.recent.map((j) => j.id), []);
    assert.deepEqual(b.crew.past, []);
  }
});

test('the session limit settles waiting helpers and their dependents without polling forever', async (t) => {
  const b = await bob(t), { jobs } = b.talk, ran = [];
  b.agent.spent = b.agent.limit;
  jobs.times.budget = 20;
  const work = async (j) => (ran.push(j.id), 'Done.');
  const [first, next] = jobs.bundle(['think', 'think'], () => {
    const first = jobs.aside('Read the options', { work });
    return [first, jobs.aside('Use the options', { after: [first], work })];
  });
  assert.equal(first.state, 'waiting');
  await until(() => !!first.ended, 500);
  assert.deepEqual([first.ended, next.ended], ['failed', 'failed']);
  assert.deepEqual(ran, []);
  assert.equal(jobs.busy, false);
  assert.match(first.problem, /limit/i);
  assert.equal(b.crew.past.length, 2);
});

test('Stop while Workshop wakes prevents the request or retry from starting', async (t) => {
  const b = await bob(t), { jobs } = b.talk, ran = [];
  jobs.think = async (j) => (ran.push(j.text), 'Done.');
  b.crew.past.push({ id: 'draft', title: 'Draft', ask: 'Draft a story', state: 'failed', kind: 'think', steps: [], over: Date.now() });
  const start = b.page.start({ kind: 'think', text: 'Write a story' }), retry = b.page.again('draft');
  b.talk.stopEverything();
  const outcomes = await Promise.allSettled([start, retry]);
  assert.deepEqual(ran, []);
  assert.ok(outcomes.every((r) => r.status === 'rejected' && /stop/i.test(r.reason.message)));
  assert.ok(b.crew.past.some((p) => p.id === 'draft'));
});

test('a job added after its prerequisite was stopped cannot be stranded', async (t) => {
  const b = await bob(t), { jobs } = b.talk;
  jobs.notBefore = Infinity;
  const first = jobs.lineUp('Get a price');
  jobs.drop(first.id);
  const next = jobs.aside('Use that price', { after: [first], work: async () => assert.fail('must not start') });
  assert.equal(next.ended, 'failed');
  assert.equal(jobs.busy, false);
});

test('a queued lookup hands its dependent to the real worker, not the acknowledgment', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers(), ran = [];
  t.after(() => gate.resolve('Done.'));
  let helper;
  jobs.think = (job) => (helper = job, gate.promise);
  const first = jobs.lineUp('Research heat pumps against gas boilers', { group: 42 });
  const later = jobs.aside('Use those figures', { group: 42, after: [first], work: async (job) => (ran.push(jobs.givenTo(job)), 'Done.') });
  await until(() => helper && !jobs.starting);
  assert.deepEqual(ran, []);
  assert.equal(helper.group, 42);
  gate.resolve('Found them.\n\nSynthetic figures.');
  await later.over;
  assert.match(ran[0], /Synthetic figures/);
  assert.equal(b.crew.past.length, 2);
});

test('a late approval cannot reopen a job stopped before the question appeared', async (t) => {
  const b = await bob(t), { jobs } = b.talk, gate = Promise.withResolvers();
  let asked = 0;
  const job = jobs.aside('Edit the report', { kind: 'pc', work: async () => gate.promise });
  jobs.drop(job.id);
  gate.resolve('Ignored.');
  await assert.rejects(jobs.duringWait(job, job.ctl.signal, () => ++asked), { cancelled: true });
  assert.equal(asked, 0);
});
