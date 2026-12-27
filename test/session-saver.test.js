'use strict';
// Real routing, fake receipt data and a scripted model. Session Saver never writes Settings.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { rig } = require('./rig');
const { Thrift, LUNA, TERRA } = require('../src/main/thrift');
const { Settings, PACES } = require('../src/main/settings');
const install = require('../src/main/parts/coach');

function setup(pace = 'careful') {
  return Object.assign(Object.create(Settings.prototype), {
    values: { pace, voice:'natural', conversation:'natural', listening:'live', budget:4, easyAfter:6, approval:'always', instructions:'' },
    key: () => '',
    save() { throw Error('No settings should be written'); },
  });
}

test('speculative preparation backs off during an outage and recovers without delaying a real job', async () => {
  let now = 0, calls = 0, network = false;
  const thrift = new Thrift(setup(), () => now);
  const socket = { prewarm: async () => {
    calls++;
    if (!network) throw Object.assign(Error('disconnected'), { code:'network' });
    return { usage: { input_tokens:1900, input_tokens_details:{ cache_write_tokens:1900 } } };
  } };
  const prepare = () => thrift.prewarm(socket, { instructions:'test', tools:[] });
  for (let i = 0; i < 16; i++, now += 1000) await prepare();
  assert.equal(calls, 1, 'a burst of speech is one speculative request in an outage');
  assert.equal(thrift.pick({ asked:'open an app', stuck:0 }).model, TERRA);
  assert.equal(thrift.refused.has('prewarm'), false, 'network failure says nothing about feature support');
  now = 30000;
  await prepare();
  assert.equal(calls, 2);
  now = 60000;
  await prepare();
  assert.equal(calls, 2, 'repeated failures extend the pause');
  network = true;
  now = 90000;
  await prepare();
  assert.equal(calls, 3);
  assert.ok(thrift.warm(TERRA));
  assert.ok(thrift.ledger.usd > 0, 'a successful retry is still counted');
  await prepare();
  assert.equal(calls, 3);
});

test('stopping a speculative request is not an outage, and a longer provider delay wins', async () => {
  let now = 0, calls = 0;
  const thrift = new Thrift(setup(), () => now);
  const socket = { prewarm:async () => {
    if (!calls++) throw Object.assign(Error('stopped'), { code:'aborted' });
    throw Object.assign(Error('rate limited'), { code:'rate', after:120000 });
  } };
  await thrift.prewarm(socket, {});
  await thrift.prewarm(socket, {});
  assert.equal(calls, 2);
  now = 119999;
  assert.equal(thrift.prewarm(socket, {}), null);
  now++;
  await thrift.prewarm(socket, {});
  assert.equal(calls, 3);
});

test('Saver uses the effective web limits for both quick answers and research with Careful selected', async (t) => {
  const { agent, talk, chats, asides } = rig(t);
  const settings = Object.assign(agent.settings, setup(), { pace:Settings.prototype.pace, get:Settings.prototype.get });
  const signal = new AbortController().signal;
  const caps = async (place) => {
    chats.push('Clear skies.', 'SCREEN');
    await talk.chat.ask('What are the latest headlines from ' + place + '?', { signal });
    await talk.jobs.think({ text:'Research the latest headlines from ' + place }, signal);
    return asides.splice(0).map((body) => body.max_tool_calls);
  };
  assert.deepEqual(await caps('Paris'), [3,12]);
  settings.sparing = true;
  assert.deepEqual(await caps('Cairo'), [1,5]);
  settings.sparing = false;
  settings.sessionSaver = true;
  assert.deepEqual(await caps('Toronto'), [1,5]);
  settings.sessionSaver = false;
  assert.deepEqual(await caps('Tokyo'), [3,12]);
});

test('a temporary Saver leaves the stored preference and quality fallback intact', () => {
  const settings = setup();
  const thrift = new Thrift(settings);
  assert.equal(settings.view().sessionSaver, false);
  settings.sessionSaver = true;
  assert.equal(settings.view().sessionSaver, true);
  assert.equal(settings.get('sessionSaver'), undefined);
  assert.equal(settings.get('pace'), 'careful');
  assert.equal(settings.pace(), PACES.saver);
  assert.equal(thrift.pick({ asked:'open a page', stuck:0 }).model, LUNA);
  assert.equal(thrift.pick({ asked:'open a page', stuck:2 }).model, TERRA);
  assert.equal(thrift.pick({ asked:'open a page', stuck:0, strong:true }).model, TERRA);
  assert.equal(thrift.prewarm({ prewarm:() => assert.fail('no speculative requests') }, {}), null);
  settings.sparing = true;
  settings.sessionSaver = false;
  assert.equal(settings.pace(), PACES.saver, 'the daily rule still applies');
  settings.sparing = false;
  assert.equal(settings.pace(), PACES.careful);
});

test('temporary savings protect Careful reasoning on unknown reviews, long requests and fallback', () => {
  const settings = setup(), thrift = new Thrift(settings);
  settings.sessionSaver = true;
  const pick = (options) => thrift.pick({ asked:'open a file', stuck:0, ...options });
  assert.equal(pick().model, LUNA);
  assert.equal(pick({ asked:'', lane:'job' }).model, LUNA, 'continuing a known simple job');
  for (const options of [{ asked:'' }, { long:true }, { stuck:2 }, { strong:true }, { asked:'Analyze every row and compare the budgets for each month' }]) {
    assert.deepEqual(pick(options), { model:TERRA, effort:'low', tier:'default' });
  }
  settings.values.pace = 'fast';
  assert.deepEqual(pick({ long:true }), { model:TERRA, effort:'none', tier:'default' });
  settings.values.pace = 'saver';
  assert.equal(pick({ asked:'' }).model, LUNA, 'existing explicit Saver is unchanged');
  settings.values.pace = 'careful';
  settings.sparing = true;
  assert.equal(pick({ asked:'' }).model, LUNA, 'existing daily rule is unchanged');
});

test('an unrelated save during a session serializes only the user’s lasting preferences', () => {
  const settings = setup();
  settings.file = require('node:path').join(require('./own-home').home, 'session-saver-preferences.json');
  settings.save = Settings.prototype.save;
  settings.sessionSaver = true;
  settings.set({ sessionSaver:false, pace:'smart' }, { strict:true });
  assert.equal(settings.view().sessionSaver, true);
  assert.equal(settings.pace(), PACES.saver);
  const stored = JSON.parse(require('node:fs').readFileSync(settings.file, 'utf8'));
  assert.equal(stored.pace, 'smart');
  assert.equal(stored.voice, 'natural');
  assert.equal(stored.listening, 'live');
  assert.equal(stored.budget, 4);
  assert.equal(Object.hasOwn(stored, 'sessionSaver'), false);
  settings.sessionSaver = false;
  assert.equal(settings.pace(), PACES.smart);
});

function coach(t) {
  const settings = setup(), events = [], agent = {};
  const win = { isVisible:() => true, isFocused:() => true };
  const talk = Object.assign(new EventEmitter(), { active:false, use() {} });
  const saved = { days:{}, kinds:{} };
  let api;
  const home = { window:() => win, page:(_, handlers) => { api = handlers; }, tell() {} };
  const ctx = {
    settings, agent, talk, home, parts:{ start:{ purse:{ saved, last:0 } } },
    speaker:{ rest:() => events.push('rest'), warm:() => events.push('warm') },
    broadcast:() => events.push('broadcast'), onSettings() {}, onQuit:(fn) => t.after(fn),
  };
  install(ctx);
  return { settings, events, api, win, talk, agent, saved, home };
}

test('only a reviewed change in the same focused window and session can switch Saver', (t) => {
  const { api, settings, events, agent, talk, saved, home, win } = coach(t);
  const { id } = api.view(), toggle = (on) => api.session({ id, on });
  for (const bad of [1, 'true', null, undefined, false]) assert.throws(() => toggle(bad), /again/);
  assert.throws(() => api.session({ id:'other', on:true }), /again/);
  win.isVisible = () => false;
  assert.throws(() => toggle(true), /front/);
  win.isVisible = () => true;
  win.isFocused = () => false;
  assert.throws(() => toggle(true), /front/);
  win.isFocused = () => true;
  home.window = () => ({ ...win });
  assert.throws(() => toggle(true), /again/);
  home.window = () => win;
  agent.approval = { id:7 };
  assert.throws(() => toggle(true), /question/);
  assert.equal(agent.approval.id, 7);
  agent.approval = null;
  talk.asked = true;
  assert.throws(() => toggle(true), /question/);
  talk.asked = false;
  settings.values.voice = 'off';
  assert.throws(() => toggle(true), /again/);
  assert.deepEqual(events, []);
  const reviewed = api.view();
  assert.notEqual(reviewed.id, id);
  assert.notEqual(api.view({ opening:true }).id, reviewed.id, 'another visit starts a new review');
  assert.throws(() => api.session({ id:reviewed.id, on:true }), /again/);
  const current = api.view();
  saved.days[new Date().toLocaleDateString('sv')] = 1;
  assert.equal(api.view().id, current.id, 'a meter refresh does not discard a reviewed action');
  const armed = api.session({ id:current.id, on:true });
  assert.equal(armed.sessionSaver, true);
  assert.equal(talk.active, false);
  assert.deepEqual(events, ['broadcast']);
  assert.throws(() => api.session({ id:current.id, on:false }), /again/);
  talk.active = true;
  talk.emit('state', { state:'ready' });
  assert.throws(() => api.session({ id:armed.id, on:false }), /again/);
  assert.equal(settings.sessionSaver, true);
  talk.emit('state', { state:'working' });
  assert.equal(settings.sessionSaver, true);
  talk.active = false;
  talk.emit('state', { state:'off' });
  assert.equal(settings.sessionSaver, false);
  assert.deepEqual(events, ['broadcast', 'broadcast']);
});

test('permanent changes and undo stay independent from Session Saver and Daily Saver', (t) => {
  const { api, settings, talk, events } = coach(t);
  const before = { ...settings.values };
  talk.active = true;
  talk.emit('state', { state:'ready' });
  settings.sparing = true;
  settings.save = () => events.push('save');
  const first = api.apply({ id:api.view().id, keys:['pace'] });
  const active = api.session({ id:first.id, on:true, budget:100, approval:'never' });
  assert.deepEqual(events, ['save', 'broadcast', 'rest', 'broadcast']);
  assert.equal(active.undo, first.undo);
  assert.equal(active.easy, true);
  assert.equal(active.sessionSaver, true);
  const undone = api.undo(first.undo);
  assert.equal(undone.sessionSaver, true);
  assert.deepEqual(settings.values, before);
  assert.equal(settings.pace(), PACES.saver);
  settings.values.voice = 'off';
  api.session({ id:api.view().id, on:false });
  assert.equal(settings.pace(), PACES.saver, 'the daily threshold still holds');
  settings.sparing = false;
  assert.equal(settings.pace(), PACES.careful);
  assert.equal(settings.get('voice'), 'off', 'keeps a manual change made under the override');
  assert.deepEqual(events, ['save', 'broadcast', 'rest', 'broadcast', 'save', 'broadcast', 'broadcast']);
});

test('the session meter follows only a real budget approval and resets to the saved limit at rest', async (t) => {
  const { talk, agent } = rig(t, { budget:1 });
  await talk.start({ voice:false });
  const win = { isFocused:() => true, isVisible:() => true };
  let api;
  install({
    talk, agent, settings:agent.settings,
    home:{ page:(_, handlers) => { api = handlers; }, tell() {}, window:() => win },
    parts:{ start:{ purse:{ saved:{ days:{} }, last:1.25 } } }, onSettings() {}, onQuit:(fn) => t.after(fn),
  });
  agent.spent = 1.25;
  const approval = agent.withinBudget();
  const before = api.view();
  assert.equal(before.limit, 1);
  assert.equal(before.left, 0);
  assert.throws(() => api.session({ id:before.id, on:true }), /open question/);
  const { id } = agent.approval;
  agent.answer(true, '', id + 1);
  assert.equal(api.view().left, 0);
  agent.answer(true, '', id);
  assert.ok(await approval);
  const after = api.view();
  assert.equal(after.limit, 2.25);
  assert.equal(after.left, 1);
  assert.equal(api.session({ id:after.id, on:true }).left, 1);
  assert.equal(agent.limit, 2.25);
  assert.equal(agent.settings.get('budget'), 1);
  talk.end();
  assert.equal(api.view().limit, 1);
  assert.equal(api.view().left, undefined);
});

test('a delayed Natural conversation offer or spoken request cannot change saved preferences during Saver', async (t) => {
  const { agent, talk, voice, captions } = rig(t);
  const settings = setup(), listeners = {}, changes = [];
  settings.values.conversation = 'quick';
  settings.sessionSaver = true;
  settings.key = () => 'test-only';
  voice.mode = () => 'natural';
  talk.on('prefer', (patch) => changes.push(patch));
  const { allowance } = require('../src/main/parts/talk')({
    app:{ getPath:() => require('./own-home').home }, windows:() => ({}),
    agent, talk, speaker:voice, settings, send() {}, onSettings() {}, onQuit:(fn) => t.after(fn),
    listen:(_, key, handler) => { listeners[key] = handler; },
  });
  const original = { ...allowance.kept };
  talk.emit('asked');
  listeners['island:natural'](true);
  assert.match(captions.at(-1), /Session Saver/);
  const skill = talk.skills.find((s) => s.order === 46);
  const reply = await skill.match('Let’s switch to natural conversation').run();
  assert.match(reply.answer, /Cost coach/);
  assert.deepEqual(allowance.kept, original);
  assert.deepEqual(changes, []);
  settings.sessionSaver = false;
  await skill.match('Let’s switch to natural conversation').run();
  assert.deepEqual(changes, [{ conversation:'natural' }]);
});
