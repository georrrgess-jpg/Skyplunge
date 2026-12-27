'use strict';
// Scheduled shortcuts on a pretend PC must never turn into paid screen work.
const { home } = require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { rig } = require('./rig');
const { whole, sleep } = require('./whole');
const { plan } = require('../src/main/local');
const { TaskList } = require('../src/main/tasks/list');
const { Runner } = require('../src/main/tasks/runner');
const { TaskSkill } = require('../src/main/tasks/skill');
const { readWhen } = require('../src/main/tasks/when');

const budget = 0.10;
const every = () => readWhen('every 5 minutes', { now: Date.now() }).when;

// Also cover lists saved before the localOnly flag existed.
function legacy(t) {
  const b = rig(t, { budget });
  const list = new TaskList(path.join(home, 'in-memory.json'));
  list.save = () => {};
  const costs = (prompt) => !plan(prompt, b.talk.env).complete;
  const runner = new Runner({
    list, costs, talk: b.talk, agent: b.agent, settings: b.agent.settings,
    presence: () => 'here', tell() {}, notify() {}, chime() {},
  });
  const skill = new TaskSkill({ list, runner, costs });
  b.talk.use(skill);
  return { ...b, list, runner, skill };
}

async function setup(t, spent, options = {}) {
  const b = options.legacy ? legacy(t) : await whole(t, { budget, ...options });
  await b.talk.start({ voice: false });
  Object.assign(b.runner, { ANNOUNCE_MS: 0, LOOK_MS: 5, ANSWER_MS: 250 });
  b.list.spend(spent);
  return b;
}

async function until(ready) {
  const end = Date.now() + 5000;
  while (!ready() && Date.now() < end) await sleep(5);
  assert.ok(ready(), `Timed out waiting for ${ready}`);
}

async function due(b, task) {
  b.script.push({ text: 'done ok\n', tokens: 10000 });
  b.runner.due(task, Date.now());
  await until(() => !b.runner.current && !b.runner.queue.length);
}

test('three failed Windows Search runs at the daily limit cost nothing and pause the schedule', async (t) => {
  const b = await setup(t, budget, { legacy: true });
  const prompt = 'Open Windows Search';
  const task = b.list.add({ title: prompt, prompt, when: every() });
  assert.equal(b.skill.dear(task), false);
  const attempts = [], results = [];
  b.input.combo = async (keys) => {
    attempts.push(keys.join('+'));
    throw new Error('shortcut unavailable');
  };
  for (let i = 0; i < 3; i++) {
    await due(b, task);
    results.push([task.last.how, task.last.usd, task.on]);
  }
  assert.deepEqual(attempts, ['win+s', 'win+s', 'win+s']);
  assert.equal(b.requests.length, 0);
  assert.equal(b.asides.length, 0);
  assert.equal(b.questions.length, 0);
  assert.equal(b.list.spentToday(), budget);
  assert.deepEqual(results, [['failed', 0, true], ['failed', 0, true], ['failed', 0, false]]);
  assert.match(task.last.text, /Switched off after 3 tries/);
});

test('a failed app launch stays free with money available, including Run now', async (t) => {
  const b = await setup(t, 0.02);
  const task = b.list.add({ title: 'Music', prompt: 'Open Spotify', when: every() });
  const launch = t.mock.method(b.apps, 'launch', async () => { throw new Error('app unavailable'); });
  const grab = t.mock.method(b.screen, 'grab');
  await due(b, task);
  assert.deepEqual([task.last.how, task.last.usd, task.fails], ['failed', 0, 1]);
  b.page('run', { id: task.id });
  await until(() => !b.runner.current);
  assert.equal(launch.mock.callCount(), 2);
  assert.deepEqual([task.last.how, task.last.usd, task.fails], ['failed', 0, 1]);
  assert.equal(grab.mock.callCount(), 0);
  assert.deepEqual([b.requests, b.asides, b.questions], [[], [], []]);
  assert.deepEqual([b.agent.spent, b.list.spentToday(), b.agent.limit], [0, 0.02, budget]);
});

test('a later shortcut failure neither repeats an earlier action nor sends the rest to the model', async (t) => {
  const b = await setup(t, 0, { legacy: true });
  const prompt = 'Take a screenshot and open Spotify';
  const task = b.list.add({ title: 'Two shortcuts', prompt, when: every() });
  const launch = t.mock.method(b.apps, 'launch', async () => { throw new Error('app unavailable'); });
  assert.equal(b.runner.costs(prompt), false);
  await due(b, task);
  assert.deepEqual(b.log, ['shot']);
  assert.equal(launch.mock.callCount(), 1);
  assert.deepEqual([task.last.how, task.last.usd], ['failed', 0]);
  assert.deepEqual([b.requests, b.asides, b.questions], [[], [], []]);
});

test('free recurring actions still run below, at and above the daily limit', async (t) => {
  const b = await setup(t, 0);
  const notices = [];
  b.talk.on('local-caption', (c) => c.kind === 'say' && notices.push(c));
  await b.talk.submit('Create a task that opens Windows Search every 5 minutes');
  const [search] = b.list.open();
  assert.ok(search);
  assert.match(search.prompt, /^open windows search$/i);
  assert.equal(search.when.ms, 300000);
  assert.equal(b.skill.asked, null);
  const app = b.list.add({ title: 'Music', prompt: 'Open Spotify', when: every() });
  for (const spent of [0, budget, 0.12]) {
    b.list.spend(spent - b.list.spentToday());
    for (const task of [search, app]) {
      const next = b.list.next(task);
      await due(b, task);
      assert.deepEqual([task.last.how, task.last.usd, task.done, task.on], ['done', 0, 0, true]);
      assert.equal(b.list.next(task), next);
    }
    assert.equal(b.list.spentToday(), spent);
  }
  assert.equal(b.log.filter((s) => s === 'key win+s').length, 3);
  assert.equal(b.log.filter((s) => /^launch spotify$/i.test(s)).length, 3);
  assert.equal(notices.length, 2, 'one local countdown per frequent action');
  assert.ok(notices.every((c) => c.read && /I’ll begin/.test(c.text)));
  assert.ok(!b.captions.some((s) => /I’ll begin/.test(s)));
  assert.deepEqual([b.requests, b.asides, b.questions], [[], [], []]);
});

test('a busy session keeps the shortcut in Tasks and lets the user skip it', async (t) => {
  const b = await setup(t, budget);
  const task = b.list.add({ title: 'Search', prompt: 'Open Windows Search', when: every() });
  const notices = [];
  b.talk.on('local-caption', (c) => notices.push(c));
  const enqueue = t.mock.method(b.talk, 'enqueue');
  const press = t.mock.method(b.input, 'combo', async () => { throw new Error('unavailable'); });
  b.talk.busy = 1;
  b.runner.due(task, Date.now());
  assert.equal(b.runner.live.get(task.id).state, 'waiting');
  assert.ok(notices.some((c) => /finished here/.test(c.text)));
  b.runner.skip(task.id);
  await until(() => !b.runner.current);
  assert.equal(task.last.how, 'skipped');
  assert.equal(press.mock.callCount(), 0);
  b.runner.LOOK_MS = 25;
  b.runner.due(task, Date.now());
  assert.equal(b.runner.live.get(task.id).state, 'waiting');
  b.talk.busy = 0;
  await until(() => !b.runner.current);
  assert.equal(enqueue.mock.callCount(), 0);
  assert.equal(press.mock.callCount(), 1);
  assert.equal(task.last.how, 'failed');
  assert.deepEqual([b.requests, b.asides, b.questions], [[], [], []]);
  assert.equal(b.list.spentToday(), budget);
});

test('a local task still needs action consent and respects a refusal', async (t) => {
  const b = await setup(t, budget, { approval: 'always' });
  const task = b.list.add({ title: 'Search', prompt: 'Open Windows Search', when: every() });
  let allow = false;
  b.talk.on('approval', (a) => a && setImmediate(() => b.agent.answer(allow, '', a.id)));
  await due(b, task);
  assert.equal(task.last.how, 'failed');
  assert.equal(b.log.includes('key win+s'), false);
  allow = true;
  await due(b, task);
  assert.deepEqual([task.last.how, task.fails], ['done', 0]);
  assert.equal(b.log.filter((s) => s === 'key win+s').length, 1);
  assert.equal(b.questions.length, 2);
  assert.ok(b.questions.every((a) => !a.budget));
  assert.deepEqual([b.requests, b.asides], [[], []]);
});

test('a free task stays local across a restart, a missing app and a change of time', async (t) => {
  const b = await setup(t, 0);
  b.apps.find = (name) => /^paperwind$/i.test(name) ? { name: 'Paperwind' } : null;
  const task = b.list.add({ title: 'Notes', prompt: 'Open Paperwind', when: every() });
  assert.equal(b.runner.costs(task.prompt), false);
  b.quit();
  await b.list.writing;
  const next = await setup(t, 0, { dir: b.ctx.app.getPath('userData') });
  const saved = next.list.get(task.id);
  assert.equal(next.runner.costs(saved.prompt), true, 'the app is gone');
  next.page('edit', { id: saved.id, when: 'every 10 minutes' });
  assert.equal(saved.on, true);
  assert.equal(next.skill.dear(saved), false);
  await due(next, saved);
  assert.deepEqual([saved.last.how, saved.last.usd], ['failed', 0]);
  assert.match(saved.last.text, /shortcut/i);
  assert.deepEqual([next.requests, next.asides, next.questions], [[], [], []]);
});

test('editing a free task to do paid work needs consent and restores ordinary budget checks', async (t) => {
  const b = await setup(t, 0);
  const task = b.list.add({ title: 'Morning', prompt: 'Open Spotify', when: every() });
  b.page('edit', { id: task.id, prompt: 'Check my email' });
  assert.equal(task.on, false);
  assert.match(b.last('tasks:told').text, /12 runs an hour.*Switch it on/);
  b.page('turn', { id: task.id, on: true });
  await due(b, task);
  assert.equal(b.requests.length, 1);
  assert.equal(task.last.how, 'done');
  assert.ok(task.last.usd > 0);
  assert.equal(b.list.spentToday(), task.last.usd);
  b.list.spend(budget - b.list.spentToday());
  await due(b, task);
  assert.equal(task.last.how, 'limit');
  assert.equal(b.requests.length, 1);
  assert.equal(task.on, true);
});

test('an unrelated question keeps its session budget while a scheduled key is in progress', async (t) => {
  const b = await setup(t, budget);
  const task = b.list.add({ title: 'Search', prompt: 'Open Windows Search', when: every() });
  let release;
  b.input.combo = () => new Promise((resolve) => { release = resolve; });
  b.runner.due(task, Date.now());
  await until(() => release);
  try {
    assert.equal(b.agent.limit, budget);
    await b.talk.submit('Why is Mars red?');
    await until(() => !b.talk.answering && b.asides.length);
    assert.equal(b.asides.length, 1);
    assert.deepEqual(b.questions, []);
    assert.ok(b.agent.spent > 0);
  } finally {
    release();
    await until(() => !b.runner.current);
  }
  assert.deepEqual([task.last.how, task.last.usd], ['done', 0]);
  assert.match(task.last.text, /Windows Search/i);
  assert.equal(b.list.spentToday(), budget);
});

test('the timer for an unattended shortcut cannot decline an unrelated approval', async (t) => {
  const b = await setup(t, budget, { legacy: true });
  const task = b.list.add({ title: 'Search', prompt: 'Open Windows Search', when: every() });
  b.runner.ANSWER_MS = 10;
  let release;
  b.input.combo = () => new Promise((resolve) => { release = resolve; });
  b.runner.due(task, Date.now());
  await until(() => release);
  const pending = b.agent.askApproval('Send this message?');
  try {
    await sleep(60);
    assert.ok(b.agent.approval);
    assert.equal(b.runner.live.get(task.id).state, 'running');
  } finally {
    b.agent.answer(false);
    await pending;
    release();
    await until(() => !b.runner.current);
  }
  assert.equal(task.last.how, 'done');
});

test('changing the action during a countdown cannot reuse the pending run', async (t) => {
  const b = await setup(t, 0, { legacy: true });
  const task = b.list.add({ title: 'Morning', prompt: 'Open Spotify', when: every() });
  b.runner.ANNOUNCE_MS = 60000;
  b.runner.due(task, Date.now());
  assert.equal(b.runner.soon(), task.id);
  b.list.edit(task.id, { prompt: 'Check my email' });
  b.runner.begin(task.id);
  await until(() => !b.runner.current);
  assert.deepEqual([b.log, b.requests, b.asides, b.questions], [[], [], [], []]);
  assert.equal(task.last, null);
});

test('a queued shortcut cannot be replaced by a different paid action before its turn', async (t) => {
  const b = await setup(t, 0, { legacy: true });
  const first = b.list.add({ title: 'Search', prompt: 'Open Windows Search', when: every() });
  const next = b.list.add({ title: 'Music', prompt: 'Open Spotify', when: readWhen('every hour', { now: Date.now() }).when });
  let release;
  b.input.combo = () => new Promise((resolve) => { release = resolve; });
  b.runner.due(first, Date.now());
  await until(() => release);
  b.runner.due(next, Date.now());
  b.list.edit(next.id, { prompt: 'Check my email' });
  release();
  await until(() => !b.runner.current);
  assert.deepEqual([b.requests.length, next.last], [0, null]);
  await due(b, next);
  assert.deepEqual([b.requests.length, next.last.how], [1, 'done']);
});

test('opening a website does not start delayed paid work to dismiss a sign-in screen', async (t) => {
  const b = await setup(t, 0);
  const task = b.list.add({ title: 'Music', prompt: 'Open YouTube', when: every() });
  const clear = t.mock.method(b.talk, 'clearTheWay', async () => {});
  await due(b, task);
  assert.ok(b.log.some((s) => /youtube\.com/i.test(s)));
  assert.equal(task.last.how, 'done');
  assert.equal(clear.mock.callCount(), 0);
  assert.deepEqual([b.requests, b.asides], [[], []]);
});

test('hitting the daily limit during a paid request does not count as an action failure', async (t) => {
  const b = await setup(t, 0.06);
  const task = b.list.add({ title: 'Mail', prompt: 'Check my email', when: every() });
  let charged = false;
  b.talk.on('state', ({ state }) => {
    if (state !== 'thinking' || charged) return;
    charged = true;
    b.talk.addCost(0.05, true, b.talk.by);
  });
  await due(b, task);
  assert.equal(b.questions[0].budget, true);
  assert.equal(b.requests.length, 0);
  assert.deepEqual([task.last.how, task.last.usd, task.on, task.fails], ['limit', 0.05, true, 0]);
  assert.equal(b.list.spentToday(), 0.11);
});
