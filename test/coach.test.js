'use strict';
// The cost page and the one choice behind it: what goes along with Cheapest and comes back, what counts for one day only,
// what people had before, and that nothing changes without a press in the window in front.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');
const { rig } = require('./rig');
const { Purse } = require('../src/main/parts/start');
// The settings want to know where their file is, and nothing else of Electron.
let profile = '';
const load = Module._load;
Module._load = function (name, ...args) {
  return name === 'electron' ? { app: { getPath: () => profile }, safeStorage: { isEncryptionAvailable: () => false, decryptString: () => '' } } : load.call(this, name, ...args);
};
const { Settings, DEFAULTS, PACES } = require('../src/main/settings');
Module._load = load;
const { estimate } = require('../src/main/cost-level');
const install = require('../src/main/parts/coach');
const { LUNA } = require('../src/main/thrift');

/** The real settings, with the file that was there before. */
function settingsWith(saved) {
  const dir = fs.mkdtempSync(path.join(process.env.BOB_TEST_HOME, 'cost-'));
  if (saved) fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify(saved));
  profile = dir;
  return new Settings();
}
const written = (settings) => JSON.parse(fs.readFileSync(settings.file, 'utf8'));
const ago = (n) => { const d = new Date(); d.setHours(12); d.setDate(d.getDate() - n); return d.getTime(); };

function setup(t, saved = { format: 3, voice: 'natural', conversation: 'natural', listening: 'live', budget: 4 }) {
  const purse = new Purse('');
  purse.soon = () => {};
  purse.count(3, ago(1));
  purse.note('speak', 3, ago(1));
  purse.count(0);
  purse.count(1.25);
  purse.note('think', 1);
  purse.note('call', 0.25);
  const settings = settingsWith(saved), events = [], win = { isFocused: () => true, isVisible: () => true }, jobs = [];
  let page;
  const ctx = {
    settings, parts: { start: { purse }, undo: { inside: { journal: { jobs, load() {} } } } }, agent: {},
    talk: Object.assign(new EventEmitter(), { active: true, use() {} }),
    speaker: { rest: () => events.push('rest'), warm: () => events.push('warm') },
    home: { window: () => win, tell() {}, page: (key, api) => { assert.equal(key, 'coach'); page = api; } },
    broadcast: () => events.push('broadcast'), onSettings() {}, onQuit: (fn) => t.after(fn),
  };
  install(ctx);
  return { ctx, page, settings, events, win, jobs, purse };
}

test('what people had before comes along: Fast becomes Best, Careful and Saver stay, and no limit rises by itself', () => {
  assert.equal(settingsWith({ format: 2, pace: 'fast' }).get('pace'), 'best');
  assert.equal(settingsWith({ format: 2, pace: 'careful' }).pace(), PACES.careful, 'Best costs a third more, so nobody is moved there');
  const saver = settingsWith({ format: 2, pace: 'saver', voice: 'natural', budget: 1 });
  assert.equal(saver.get('pace'), 'saver');
  assert.equal(saver.get('voice'), 'natural', 'what they had set besides stays');
  assert.equal(saver.get('budget'), 1);
  assert.equal(saver.get('talkLimit'), 1);
  const fresh = settingsWith();
  assert.deepEqual([fresh.get('pace'), fresh.get('budget'), fresh.get('talkLimit'), fresh.get('easyAfter')], ['smart', 5, 5, 5]);
  assert.equal(settingsWith({ format: 1, pace: 'fast' }).get('pace'), 'smart');
  assert.equal(settingsWith({ pace: 'nonsense' }).get('pace'), DEFAULTS.pace);
});

test('Cheapest takes the voice, the conversation and the listening along, and leaving it brings them back', (t) => {
  const { page, settings, events } = setup(t);
  const v = page.level({ level: 'cheapest', only: false });
  assert.deepEqual([v.level, v.usual, v.today, v.kept], ['cheapest', 'cheapest', '', []]);
  assert.deepEqual(['pace', 'voice', 'conversation', 'listening'].map((k) => settings.get(k)), ['saver', 'windows', 'quick', 'thrifty']);
  assert.deepEqual(events, ['rest', 'warm', 'broadcast'], 'the voice in use changes at once');
  // What they set themselves meanwhile is theirs.
  settings.set({ voice: 'off' });
  page.level({ level: 'balanced', only: false });
  assert.deepEqual(['pace', 'voice', 'conversation', 'listening'].map((k) => settings.get(k)), ['smart', 'off', 'natural', 'live']);
  assert.deepEqual(settings.get('costWas'), {});
  assert.equal(settings.get('budget'), 4, 'limits stay');
});

test('a saver of before keeps the natural voice until Cheapest is pressed again', (t) => {
  const { page, settings } = setup(t, { format: 2, pace: 'saver', voice: 'natural', conversation: 'quick', listening: 'thrifty' });
  assert.deepEqual(page.view().kept, ['voice']);
  page.level({ level: 'cheapest', only: false });
  assert.equal(settings.get('voice'), 'windows');
  assert.deepEqual(page.view().kept, []);
});

test('a step for today lies over the settings, is kept over a restart, and is over at midnight', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 28, 21, 0) });
  const { page, settings } = setup(t);
  const v = page.level({ level: 'cheapest', only: true });
  assert.deepEqual([v.level, v.usual, v.today], ['cheapest', 'balanced', 'cheapest']);
  assert.deepEqual([settings.get('pace'), settings.get('voice'), settings.sessionSaver, settings.pace()], ['saver', 'windows', true, PACES.saver]);
  assert.equal(settings.values.pace, 'smart');
  const kept = written(settings);
  assert.deepEqual([kept.pace, kept.voice, kept.costToday.level], ['smart', 'natural', 'cheapest']);
  assert.equal(settings.view().voice, 'windows', 'the pages show what counts');
  assert.equal(settingsWith(kept).sessionSaver, true);
  t.mock.timers.setTime(new Date(2026, 11, 29, 0, 1).getTime());
  assert.deepEqual([settings.get('pace'), settings.get('voice'), settings.sessionSaver, page.view().level], ['smart', 'natural', false, 'balanced']);
});

test('Best for a day works also for those who usually go the cheapest way, and what is set for good ends the day’s step', (t) => {
  const { page, settings } = setup(t);
  page.level({ level: 'cheapest', only: false });
  page.level({ level: 'best', only: true });
  assert.deepEqual([settings.pace(), settings.get('voice'), settings.values.voice], [PACES.best, 'natural', 'windows']);
  page.level({ level: '', only: true });
  assert.deepEqual([settings.pace(), settings.get('voice')], [PACES.saver, 'windows']);
  page.level({ level: 'best', only: true });
  settings.set({ voice: 'windows' });
  assert.deepEqual([settings.get('voice'), settings.today()], ['windows', 'best']);
  settings.set({ pace: 'smart' });
  assert.deepEqual([settings.today(), settings.pace()], ['', PACES.smart]);
});

test('only a press in the window in front changes something, and only what is on offer', (t) => {
  const { page, settings, win } = setup(t), before = JSON.stringify(settings.values);
  for (const bad of [{}, { level: 'free', only: false }, { level: '', only: false }, { level: 'cheapest' }, { level: 'saver', only: true }]) assert.throws(() => page.level(bad));
  for (const bad of [{ key: 'approval', usd: 5 }, { key: 'budget', usd: 0 }, { key: 'budget', usd: 500 }, { key: 'budget', usd: '5' }, { key: 'easyAfter', usd: NaN }, { key: 'constructor', usd: 1 }]) assert.throws(() => page.sum(bad));
  win.isFocused = () => false;
  assert.throws(() => page.level({ level: 'cheapest', only: true }), /front/);
  assert.throws(() => page.sum({ key: 'budget', usd: 5 }), /front/);
  assert.equal(JSON.stringify(settings.values), before);
  win.isFocused = () => true;
  assert.equal(page.sum({ key: 'easyAfter', usd: 0 }).sums.easyAfter, 0, '0 takes the limit for a day away');
});

test('a full disk leaves everything as it was', (t) => {
  const { page, settings } = setup(t), before = JSON.stringify(settings.values);
  settings.save = () => { throw Error('disk full'); };
  assert.throws(() => page.level({ level: 'cheapest', only: false }), /disk full/);
  assert.throws(() => page.level({ level: 'cheapest', only: true }), /disk full/);
  assert.equal(JSON.stringify(settings.values), before);
});

test('the page says today, the month at this rate, and the dearest three in their words', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 10, 15, 0) });
  const { page, jobs, ctx } = setup(t);
  jobs.push({ text: 'Compare three laptops', usd: 0.014, at: Date.now() - 1000 }, { text: 'Open my mail', usd: 0.002, at: Date.now() }, { text: 'Long ago', usd: 3, at: ago(9) },
    { text: 'Administrator window access', usd: 1, at: Date.now(), assistAccess: true }, { text: 'Free', usd: 0, at: Date.now() });
  const bill = { usd: 0.01 };
  ctx.talk.emit('caption', { kind: 'done', title: 'Trains to Milan', text: 'Here they are.', spent: bill });
  bill.usd = 0.02; // the bill of a job beside is settled a little later
  const v = page.view();
  assert.equal(v.spent, 1.25);
  assert.equal(v.soFar, 4.25);
  assert.equal(v.rate, (4.25 / 2) * 23, 'the first cost was on the 9th: two days so far, 23 until the end');
  assert.deepEqual(v.dearest.map((x) => [x.text, x.usd]), [['Trains to Milan', 0.02], ['Compare three laptops', 0.014], ['Open my mail', 0.002]]);
  ctx.settings.set({ keepUndo: 0 });
  assert.deepEqual(page.view().dearest, [], 'without a history nothing of it is shown, neither jobs nor what he did beside');
});

test('what was asked is not kept on the cost page without a history, in private, for another account or once the history is wiped', (t) => {
  const { page, ctx } = setup(t), said = () => page.view().dearest.map((x) => x.text);
  const beside = (title) => ctx.talk.emit('caption', { kind: 'done', title, text: 'Done.', spent: { usd: 0.01 } });
  ctx.settings.set({ keepUndo: 0 });
  beside('Letter to my doctor');
  ctx.settings.set({ keepUndo: 7 });
  assert.deepEqual(said(), []);
  ctx.agent.assistPrivate = () => true;
  beside('A private matter');
  ctx.agent.assistPrivate = () => false;
  assert.deepEqual(said(), []);
  for (const event of ['account-changed', 'history-cleared']) {
    beside('Trains to Milan');
    assert.deepEqual(said(), ['Trains to Milan']);
    ctx.talk.emit(event);
    assert.deepEqual(said(), [], event);
  }
});

test('a new limit on the page counts at once, also for what is going on, and never below what is spent', (t) => {
  const { page, ctx } = setup(t), { agent } = rig(t, { budget: 4 });
  const { newBudget } = Object.getPrototypeOf(agent);
  Object.assign(ctx.agent, { spent: 1.5, limit: 4, settings: ctx.settings, newBudget });
  assert.equal(page.sum({ key: 'budget', usd: 2 }).limit, 2);
  assert.equal(ctx.agent.limit, 2);
  page.sum({ key: 'budget', usd: 1 });
  assert.equal(ctx.agent.limit, 1.5, 'he asks before the next cent');
  assert.equal(page.sum({ key: 'budget', usd: 10 }).left, 8.5);
  page.sum({ key: 'talkLimit', usd: 3 });
  assert.equal(ctx.agent.limit, 10, 'the other sums leave it alone');
});

test('raising the limit while he asks whether to go on is not topped up by the yes', async (t) => {
  const { agent } = rig(t, { budget: 1 }), { get } = agent.settings;
  agent.spent = 1;
  const asked = agent.withinBudget();
  agent.settings.get = (k) => (k === 'budget' ? 3 : get(k));
  agent.newBudget();
  agent.answer(true);
  assert.equal(await asked, true);
  assert.equal(agent.limit, 3);
});

test('at midnight the voice, the bar and the pages hear that the step for today is over', (t) => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: new Date(2026, 11, 28, 23, 0) });
  const { page, events } = setup(t);
  page.level({ level: 'cheapest', only: true });
  events.length = 0;
  t.mock.timers.tick(3602e3);
  assert.deepEqual(events, ['rest', 'warm', 'broadcast']);
});

test('what a week would have cost goes by the pace of each day', (t) => {
  const { page, ctx, purse } = setup(t);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  let { price } = page.view();
  near(price.balanced, 4.25);
  near(price.best, 4.25 + 0.8);
  near(price.cheapest, 0.65);
  assert.equal(price.plain, 'balanced');
  page.level({ level: 'cheapest', only: false });
  ctx.talk.emit('cost', 1.25);
  near(page.view().price.cheapest, 1.25);
  purse.saved.kinds = Object.fromEntries(Object.entries(purse.saved.kinds).slice(-1));
  assert.equal(estimate([{ rows: [{ kind: 'think', usd: 1 }], at: 'saver' }], () => 'saver').mute, true, 'there is no voice in it, and the page says so');
});

test('typing, pending approval, an exhausted allowance and Saver avoid speculative model writes', async (t) => {
  const { talk, agent } = rig(t);
  await talk.start({ voice: false });
  let writes = 0;
  agent.socket.prewarm = async () => { writes++; return {}; };
  talk.comes({ typing: true });
  agent.approval = {};
  agent.prepare();
  agent.approval = null;
  agent.spent = agent.limit;
  agent.prepare();
  agent.spent = 0;
  const pace = agent.settings.pace;
  agent.settings.pace = () => ({ model: LUNA, effort: 'none', tier: 'default' });
  talk.comes();
  assert.equal(writes, 0);
  agent.settings.pace = pace;
  talk.comes();
  assert.equal(writes, 1);
});

test('Bob opens the cost page from a typed request without asking the model', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true, pages: new Map() });
  await b.talk.submit('Open Cost coach', { direct: 'typed' });
  await b.answered();
  assert.equal(b.opened.at(-1), 'coach');
  b.ctx.settings.key = () => '';
  let full = false;
  b.ctx.home.fullScreen = (on) => { full = on; };
  const result = await b.ctx.parts.start.run('Could you please open Cost coach full screen?', true);
  assert.equal(result.taken, true);
  assert.equal(b.opened.at(-1), 'coach');
  assert.equal(full, true);
  assert.equal(b.requests.length, 0);
});
