'use strict';
// Integration cases from the 5.0 review. No real windows, audio or cloud calls.
const { home } = require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { bench, PNG } = require('./art-bench');
const { rig, sleep } = require('./rig');
const { Call } = require('../src/main/talk/call');

async function studio(t) {
  const b = await bench(t);
  const launched = [];
  b.studio.planner = {};
  b.studio.pictures = () => path.join(home, 'Pictures');
  b.agent.apps.find = (n) => /paint/i.test(n) ? { name: 'Paint', cmd: ['mspaint.exe'] } : null;
  b.agent.apps.launch = async (app) => launched.push(app.cmd);
  b.input.listWindows = () => launched.map(([, file]) => ({ id: 77, exe: 'mspaint', title: (file ? path.basename(file) : 'Untitled') + ' - Paint' }));
  await b.talk.start({ voice: false });
  return { ...b, launched };
}

test('a partial Paint opener leaves the final sentence for one local drawing', async (t) => {
  const b = await studio(t);
  b.talk.speechStart();
  b.talk.onPartial('Open Paint and');
  assert.equal(b.talk.early.length, 0);
  b.talk.speechEnd(true);
  b.talk.onFinal('Open Paint and draw an apple for free');
  for (let i = 0; i < 200 && !b.launched.length && !b.requests.length && !b.questions.length; i++) await sleep(10);
  await b.settled();
  assert.deepEqual(b.questions, []);
  assert.equal(b.requests.length + b.fake.asked.length, 0);
  assert.equal(b.launched.length, 1);
  assert.match(b.launched[0][1], /\.png$/);
});

function pair(jobs, request) {
  jobs.bundling = true;
  const job = jobs.lineUp(request);
  const next = jobs.lineUp('Open Notepad', { after: [job] });
  return { job, next };
}

for (const outcome of ['success', 'failure', 'stopped', 'normalized']) {
  test('a dependent job waits for the PNG result — ' + outcome, async (t) => {
    const b = await studio(t);
    const { jobs } = b.talk;
    const { job, next } = pair(jobs, outcome === 'normalized' ? 'Um, draw an apple in Paint' : 'Draw an apple in Paint');
    const gate = Promise.withResolvers();
    t.after(() => gate.resolve(''));
    const began = Promise.withResolvers();
    b.studio.easel.picture = () => { began.resolve(); return gate.promise; };
    b.agent.askApproval = async () => ({ yes: true });
    const done = jobs.start(job);
    await began.promise;
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(job.ended, undefined);
    assert.equal(jobs.due(next), false);
    assert.equal(b.launched.length, 0);
    if (outcome === 'stopped') b.talk.stopEverything();
    gate.resolve(outcome === 'failure' ? '' : PNG);
    await done;
    if (outcome === 'stopped') {
      assert.equal(jobs.queue.length, 0);
      assert.equal(jobs.recent.length, 0);
      assert.equal(b.launched.length, 0);
    } else if (outcome === 'failure') {
      assert.equal(job.ended, 'failed');
      assert.equal(next.ended, 'failed');
      assert.equal(b.launched.length, 0);
    } else {
      assert.equal(job.ended, 'done');
      assert.equal(jobs.due(next), true);
      assert.equal(b.launched.length, 1);
    }
    jobs.clear();
  });
}

for (const change of [false, true]) {
  test('queued Enter holds dependent work when Run is ' + (change ? 'changed' : 'declined'), async (t) => {
    const { desk, el, KINDS } = require('./aim-rig');
    const box = el(KINDS.EDIT, 'Open:', 240, 70, { w: 250, focused: true, value: 'calc' });
    const r = await desk(t, [box]);
    r.input.title = 'Run';
    Object.assign(r.input.windows[0], { title: 'Run', exe: 'explorer' });
    r.input.windowAt = () => 1;
    r.talk.once('approval', () => {
      if (change) box.value = 'other';
      setImmediate(() => r.agent.answer(change));
    });
    const { jobs } = r.talk;
    const { job, next } = pair(jobs, 'Press Enter');
    await jobs.start(job);
    assert.equal(r.questions.length, 1);
    assert.equal(job.ended, 'failed');
    assert.equal(next.ended, 'failed');
    assert.deepEqual(r.log, []);
    assert.equal(r.requests.length, 0);
    jobs.clear();
  });
}

test('a refused number stops dependent jobs through the full session', async (t) => {
  const { desk, el, KINDS } = require('./aim-rig');
  const r = await desk(t, [el(KINDS.BUTTON, 'Delete', 240, 70)]);
  const display = { bounds: { x: 0, y: 0, width: 1000, height: 1000 } };
  r.input.windowAt = () => 1;
  require('../src/main/parts/numbers')({
    ...r, settings: r.agent.settings, parts: {}, onQuit: (fn) => t.after(fn),
    eyes: { current: () => display }, screen: { getAllDisplays: () => [display] },
  });
  await r.talk.submit('Show numbers', { direct: 'typed' });
  r.talk.once('approval', () => setImmediate(() => r.agent.answer(false)));
  const { jobs } = r.talk;
  const { job, next } = pair(jobs, 'Press 1');
  await jobs.start(job);
  assert.equal(r.questions.length, 1);
  assert.equal(job.ended, 'failed');
  assert.equal(next.ended, 'failed');
  assert.deepEqual(r.log, []);
  assert.equal(r.requests.length, 0);
  jobs.clear();
});

test('queued pointer actions cannot run later or release dependent steps', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true });
  const { jobs } = b.talk;
  const { job, next } = pair(jobs, 'click Save near my pointer');
  await jobs.start(job);
  assert.equal(job.ended, 'failed');
  assert.equal(next.ended, 'failed');
  assert.equal(b.requests.length, 0);
});

test('a screen label stays local when a voice line is connected or connecting', async (t) => {
  const { agent } = rig(t);
  const sent = [];
  const call = Object.assign(Object.create(Call.prototype), { agent, ringing: true, notes: [] });
  agent.on('approval', (question) => call.question(question));
  const answer = agent.askApproval('Press “Example local label”?', { local: true });
  assert.equal(agent.approval.local, true);
  assert.equal(call.notes.length, 1);
  call.line = { tell: (_kind, text) => sent.push(text) };
  call.question(agent.approval);
  assert.equal(sent.length, 1);
  assert.doesNotMatch([call.situation(), ...sent, ...call.notes].join(' '), /Example local label/);
  agent.answer(false);
  assert.equal((await answer).yes, false);
});
