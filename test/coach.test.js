'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { rig } = require('./rig');
const { Purse } = require('../src/main/parts/start');
const install = require('../src/main/parts/coach');
const { LUNA } = require('../src/main/thrift');

function setup(t) {
  const purse = new Purse('');
  purse.soon = () => {};
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  purse.count(3, yesterday.getTime());
  purse.note('speak', 3, yesterday.getTime());
  purse.count(0);
  purse.count(1.25);
  purse.note('think', 1);
  purse.note('call', 0.25);
  const values = { budget: 4, easyAfter: 5, pace: 'fast', voice: 'natural', conversation: 'natural', listening: 'live', approval: 'always' };
  const events = [];
  const win = { isFocused: () => true, isVisible: () => true };
  let page;
  const ctx = {
    settings: { get: (key) => values[key], set: (patch) => { events.push(patch); Object.assign(values, patch); } },
    parts: { start: { purse } },
    talk: Object.assign(new EventEmitter(), { active: true, use() {} }),
    speaker: { rest: () => events.push('rest'), warm: () => events.push('warm') },
    home: { window: () => win, page: (key, api) => { assert.equal(key, 'coach'); page = api; } },
    broadcast: () => events.push('broadcast'), onSettings() {}, onQuit: (fn) => t.after(fn),
  };
  install(ctx);
  return { ctx, page, values, events, win };
}

test('a failed save keeps both the review and the undo available for another try', (t) => {
  const { ctx, page, events, values } = setup(t);
  const write = ctx.settings.set, fail = (patch, options) => {
    assert.equal(options.strict, true);
    throw Error('disk full');
  };
  const selection = { id: page.view().id, keys: ['pace'] };
  ctx.settings.set = fail;
  assert.throws(() => page.apply(selection), /disk full/);
  assert.deepEqual(events, []);
  ctx.settings.set = write;
  const { undo } = page.apply(selection);
  ctx.settings.set = fail;
  assert.throws(() => page.undo(undo), /disk full/);
  assert.equal(values.pace, 'saver');
  ctx.settings.set = write;
  page.undo(undo);
  assert.equal(values.pace, 'fast');
});

test('Cost coach ranks settings by seven-day spend and reads the local ledger without mutation', (t) => {
  const { page, events } = setup(t);
  const v = page.view();
  assert.equal(v.today, 1.25);
  assert.equal(v.session, 1.25);
  assert.equal(v.days.reduce((sum, x) => sum + x.usd, 0), 4.25);
  assert.equal(v.categories.week[0].kind, 'speak');
  assert.equal(v.categories.today[0].kind, 'think');
  assert.deepEqual(v.options.map((x) => x.key), ['voice', 'pace', 'conversation', 'listening']);
  assert.equal(v.limit, 4);
  assert.equal(v.after, 5);
  assert.deepEqual(events, []);
});

test('reject forged, stale, duplicate and dependent choices, including from a different Home window', (t) => {
  const { ctx, page, events, win, values } = setup(t);
  const { id } = page.view(), apply = (keys) => page.apply({ id, keys });
  for (const keys of [[], ['approval'], ['budget'], ['pace', 'pace'], ['voice'], ['easyAfter'], 'voice']) assert.throws(() => apply(keys));
  win.isFocused = () => false;
  assert.throws(() => apply(['pace']), /front/);
  win.isFocused = () => true;
  values.pace = 'smart';
  assert.throws(() => apply(['pace']), /changed/);
  ctx.home.window = () => ({ ...win });
  assert.throws(() => apply(['listening']), /Review/);
  page.view();
  ctx.home.window = () => win;
  assert.throws(() => apply(['listening']), /Review/);
  assert.deepEqual(events, []);
});

test('apply only reviewed presets, keep limits, and undo once without overwriting later choices', (t) => {
  const { page, events, values } = setup(t);
  const v = page.view(), selection = { id: v.id, keys: v.options.map((x) => x.key) };
  const changed = page.apply(selection);
  assert.deepEqual(values, { pace: 'saver', voice: 'windows', conversation: 'quick', listening: 'thrifty', budget: 4, easyAfter: 5, approval: 'always' });
  assert.deepEqual(events.slice(1), ['rest', 'warm', 'broadcast']);
  assert.equal(changed.options.length, 0);
  assert.throws(() => page.apply(selection));
  assert.throws(() => page.undo('fake'));
  values.voice = 'off';
  values.pace = 'smart';
  const undone = page.undo(changed.undo);
  assert.equal(undone.skipped, 3);
  assert.deepEqual(values, { pace: 'smart', voice: 'off', conversation: 'quick', listening: 'live', budget: 4, easyAfter: 5, approval: 'always' });
  assert.throws(() => page.undo(changed.undo));
});

test('a full undo restores natural voice and conversation together', (t) => {
  const { page, values } = setup(t);
  const snapshot = { ...values };
  const v = page.apply({ id: page.view().id, keys: ['voice', 'conversation'] });
  assert.equal(page.undo(v.undo).skipped, 0);
  assert.deepEqual(values, snapshot);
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

test('Bob opens Cost coach from a typed request without asking the model', async (t) => {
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
