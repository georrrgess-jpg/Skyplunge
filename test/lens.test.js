'use strict';
// No desktop access. Exercise the actual number overlay and session routing
// against a changing Windows accessibility tree and manual clock.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { request, choices } = require('../src/main/easier/lens');
const { Outline } = require('../src/main/outline');
const { protect } = require('../src/main/private-view');
const lens = require('../src/main/parts/lens');

const item = (name, x = 120, extra = {}) => ({ name, x, y: 96, type: 50000, w: 36, h: 24, ...extra });
function setup(t, rows = [item('Save'), item('Print', 202)]) {
  const st = { rows, active: 12, pid: 77, title: 'Report', over: 12, mine: true, p: { x: 120, y: 96 }, ms: 0 };
  const clicks = [], read = [], points = [], said = [], frames = [], asks = [], timers = [], quit = [];
  const input = Object.assign(new EventEmitter(), {
    raw: { foreground: () => st.active, pidOf: () => st.pid, exeOfWindow: () => st.exe || 'writer' },
    foreground: () => st.active, windowAt: () => st.over, cursor: () => st.p,
    titleOf: () => st.title, windowInfo: () => ({ scale: 1 }),
    click: async (x, y, { sure }) => { st.duringGlide?.(); await sure(); clicks.push([x, y]); },
    glide: async (x, y) => points.push([x, y]),
  });
  const talk = Object.assign(new EventEmitter(), { active: true, use() {} });
  talk.on('local-caption', (c) => said.push(c));
  const ctx = {
    input, talk, settings: { get: () => 'risky' }, agent: { risk: () => null, askApproval: async (q) => { asks.push(q); st.whileAsking?.(); return { yes: !!st.yes }; } },
    screen: { getAllDisplays: () => [{ id: 1, bounds: { x: 0, y: 0, width: 1100, height: 720 } }] },
    parts: { signals: { show: (d, k, v) => frames.push(v), clear() {} } },
    uia: {
      lookAt: async (x, y, target) => { points.push([x, y]); return target ? { mine: st.mine } : st.hit; },
      focused: () => st.focus,
      outline: async (hwnd) => { read.push(hwnd); await st.reading?.(); return st.fail ? null : new Outline(st.rows, { hwnd }); },
    },
    onQuit: (fn) => quit.push(fn),
  };
  ctx.parts.numbers = require('../src/main/parts/numbers')(ctx);
  const api = lens(ctx, { now: () => st.ms, later(fn, ms) { timers.push({ fn, ms }); return 0; } });
  const say = async (text, direct = 'typed') => (await talk.lens.match(text, { direct }).run()).answer;
  const tick = async () => { const { fn, ms } = timers.shift(); st.ms += ms; await fn(); };
  t.after(() => quit.forEach((f) => f()));
  return { ctx, st, api, clicks, read, points, said, frames, asks, say, tick };
}

test('pointer requests are explicit, whole and local', () => {
  for (const text of ['Show nearby controls', 'Open pointer lens', 'what can I click near my cursor?', 'show me the buttons around my mouse']) assert.equal(request(text).act, 'show', text);
  for (const text of ['what’s under my cursor', 'What am I pointing at?', 'What is my mouse hovering over?']) assert.equal(request(text).act, 'inspect');
  assert.equal(request('Highlight the links on this page').role, 'link');
  assert.equal(request('tell me when the Save button is enabled').label, 'save');
  for (const text of ['click the save button', 'find a file', 'click Cancel and then Send near my cursor', 'open a nearby restaurant', 'tell me when the game ends', 'remove this', 'tell me when the Save button is ready then click it']) assert.equal(request(text), null, text);
});

test('geometry follows display scaling and edge distance, with the popup above its owner', () => {
  const field = item('Search', 520, { type: 50004, w: 880, value: 'secret' });
  const o = { items: [item('Far', 434), item('Clear', 42), field] }, p = { x: 100, y: 96 };
  assert.deepEqual(choices(o, {}, p).map((r) => r.name), ['Search', 'Clear']);
  assert.equal(choices(o, {}, p, 2).length, 3);
  assert.ok(!('value' in choices(o, {}, p)[0]));
  o.items.push(item('Top', 136, { front: true, layer: 100 }));
  assert.deepEqual(choices(o, {}, p).map((r) => r.name), ['Top']);
});

test('one point query for an identified button, with no full scan', async (t) => {
  const a = setup(t);
  a.st.hit = item('Zoom');
  assert.match(await a.say('What is under my pointer?'), /Zoom/);
  assert.equal(a.points.length, 1);
  assert.equal(a.read.length, 0);
  a.st.hit.password = true;
  assert.doesNotMatch(await a.say('What is under my pointer?'), /Zoom/);
});

test('nearby numbers are sparse, contain no text and only choose the original control', async (t) => {
  const a = setup(t, [item('Far', 800), item('Save'), item('Share', 187), item('Private', 230, { password: true })]);
  assert.match(await a.say('show nearby controls'), /1 · Save.*2 · Share/);
  assert.equal(a.frames[0].outlines.length, 2);
  assert.doesNotMatch(JSON.stringify(a.frames), /Save|Share|Private/);
  assert.match(await a.say('describe 1'), /Save/);
  assert.match(await a.say('press one', 'spoken'), /Pressed/);
  assert.deepEqual(a.clicks, [[120, 96]]);
  assert.equal(a.ctx.parts.numbers.up, null);
});

test('two equally close buttons require a choice, which expires and cannot follow a replaced row', async (t) => {
  const a = setup(t, [item('Open', 80), item('Open', 160)]);
  assert.match(await a.say('click Open near my mouse'), /press 1/);
  a.st.rows[0].automationId = 'other';
  assert.match(await a.say('press 1'), /changed/);
  await a.say('show nearby controls');
  a.st.ms = 31000;
  assert.match(await a.say('press two'), /again/);
  assert.equal(a.clicks.length, 0);
});

test('an active search field keeps its selection and never gets re-clicked', async (t) => {
  const field = item('Search', 120, { type: 50004, focused: true });
  const a = setup(t, [field]);
  a.st.focus = field;
  assert.match(await a.say('click the search bar near my pointer'), /keyboard/);
  a.st.focus = { ...field, name: 'Other' };
  assert.match(await a.say('click the search bar near my pointer'), /changed/);
  a.st.focus = field;
  a.st.mine = false;
  assert.match(await a.say('click the search bar near my pointer'), /changed/);
  assert.equal(a.clicks.length, 0);
});

test('the pointer can inspect an owned popup but never the window behind it', async (t) => {
  const a = setup(t, [item('Hidden'), item('More', 120, { type: 50011, layer: 13, front: true })]);
  a.st.over = 13;
  a.st.hit = item('Hidden');
  assert.match(await a.say('what am I pointing at'), /changed/);
  a.ctx.input.popupsOver = () => [13n];
  assert.match(await a.say('what am I pointing at'), /More/);
});

test('under the pointer excludes nearby targets and a table cannot swap records on the way there', async (t) => {
  const rows = [item('Edit'), item('Edit', 120, { y: 150 }), item('First', 40, { type: 50020 }), item('Second', 40, { type: 50020, y: 150 })];
  const a = setup(t, rows);
  a.st.p.x = 158;
  assert.match(await a.say('click the Edit button under my cursor'), /couldn’t/);
  a.st.duringGlide = () => { rows[2].name = 'Second'; rows[3].name = 'First'; };
  assert.match(await a.say('click Edit near my cursor'), /changed/);
  assert.equal(a.clicks.length, 0);
});

test('a browser guess without its confirmation cannot authorize a click', async () => {
  const { Uia } = require('../src/main/uia');
  const replies = [{ guess: true, mine: true }, null];
  const actual = await Uia.prototype.lookAt.call({ at: () => replies.shift() }, 10, 20, item('Edit'), { strict: true });
  assert.equal(actual, null);
});

test('a changed foreground, title, pointer target or declined approval cancels the press', async (t) => {
  for (const change of [{ active: 22 }, { pid: 80 }, { title: 'Another document' }, { over: 15 }, { mine: false }]) {
    const a = setup(t);
    a.st.duringGlide = () => Object.assign(a.st, change);
    assert.match(await a.say('click Save near my cursor'), /changed/);
    assert.equal(a.clicks.length, 0);
  }
  const a = setup(t, [item('Delete')]);
  assert.match(await a.say('click the delete button near my mouse'), /Cancelled/);
  a.st.yes = true;
  a.st.whileAsking = () => a.st.rows[0].name = 'Send';
  assert.match(await a.say('click the delete button near my mouse'), /changed/);
  assert.equal(a.asks.length, 2);
  assert.equal(a.clicks.length, 0);
});

test('nothing on indirect requests, protected windows or a stop during a read', async (t) => {
  const a = setup(t);
  assert.match(await a.say('click Save near my cursor', null), /directly/);
  const release = protect({ getNativeWindowHandle: () => Buffer.from([12, 0, 0, 0]) });
  try { assert.match(await a.say('show nearby controls'), /private/); } finally { release(); }
  a.st.exe = 'keepass';
  assert.match(await a.say('show nearby controls'), /private/);
  assert.equal(a.read.length, 0);
  a.st.exe = 'writer';
  a.st.reading = () => a.ctx.talk.emit('stopped');
  await a.say('click Save near my pointer');
  assert.equal(a.clicks.length, 0);
});

test('a disabled button can become available once, with no automatic click', async (t) => {
  const a = setup(t, [item('Export', 120, { off: true })]);
  assert.match(await a.say('Tell me when this button is enabled'), /Watching.*Export/);
  await a.tick();
  assert.equal(a.said.length, 0);
  a.st.rows[0].off = false;
  await a.tick();
  assert.match(a.said[0].text, /Export.*available/);
  assert.equal(a.said[0].read, false);
  assert.equal(a.api.watching(), false);
  assert.equal(a.clicks.length, 0);
});

test('a typed lens request cannot follow a failed focus handoff into a different app', async (t) => {
  const a = setup(t);
  const command = a.ctx.talk.lens.match('click Save near my cursor', { direct: 'typed', anchor: 50 });
  assert.match((await command.run()).answer, /changed/);
  assert.deepEqual([a.read, a.clicks], [[], []]);
});

test('Run OK uses the shared command guard and checks the button again after approval', async (t) => {
  const a = setup(t, [item('OK')]);
  a.st.title = 'Run';
  Object.assign(a.ctx.input, { foregroundTitle: () => a.st.title, foregroundExe: () => 'explorer' });
  let asks = 0;
  a.ctx.agent.guardRunSubmit = async (signal, { local }) => {
    assert.equal(local, true);
    signal.throwIfAborted();
    if (++asks === 1) throw Object.assign(new Error('Declined'), { refused: true });
    a.st.rows[0].automationId = 'swapped';
  };
  assert.match(await a.say('click OK near my pointer'), /Cancelled/);
  assert.match(await a.say('click OK near my pointer'), /changed/);
  assert.equal(asks, 2);
  assert.deepEqual([a.asks, a.clicks], [[], []]);
});

test('an alert stops on changed window, cancellation, timeout or repeated missing replies', async (t) => {
  for (const why of ['switch', 'cancel', 'timeout', 'busy', 'sleep']) {
    const a = setup(t);
    await a.say('notify me when the export button appears');
    assert.equal(a.api.watching(), true);
    if (why === 'switch') a.st.active = 777;
    if (why === 'cancel') await a.say('cancel button alert');
    if (why === 'timeout') a.st.ms = 300001;
    if (why === 'sleep') a.ctx.talk.emit('state', { state: 'off' });
    if (why === 'busy') { a.st.fail = true; await a.tick(); await a.tick(); }
    await a.tick();
    assert.equal(a.api.watching(), false, why);
    assert.equal(a.read.includes(777), false);
    assert.equal(a.clicks.length, 0);
  }
});

test('real Session routes a typed lens request without a model turn or a history entry', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true });
  Object.assign(b.input, { foreground: () => 2, pidOf: () => 5, exeOfWindow: () => 'winword',
    titleOf: () => 'Writer', cursor: () => ({ x: 120, y: 96 }), windowAt: () => 2 });
  b.uia.lookAt = async () => item('Local button');
  const before = b.requests.length, local = [];
  b.talk.on('local-caption', (c) => local.push(c));
  await b.talk.submit('what is under my cursor', { direct: 'typed' });
  assert.match(local.at(-1).text, /Local button/);
  assert.equal(local.at(-1).read, false);
  await b.talk.submit('what is under my cursor', { direct: 'spoken', spoken: true });
  assert.equal(local.at(-1).read, true);
  const answer = b.agent.askApproval('Keep this question open?');
  const original = b.agent.approval;
  await b.talk.submit('click OK near my cursor', { direct: 'typed' });
  assert.equal(b.agent.approval, original);
  assert.match(local.at(-1).text, /open question/);
  b.agent.answer(false);
  await answer;
  assert.doesNotMatch(JSON.stringify([b.talk.lastLine, ...b.captions]), /Local button/);
  assert.equal(b.requests.length, before);
  assert.doesNotMatch(JSON.stringify(b.agent.history), /Local button/);
});
