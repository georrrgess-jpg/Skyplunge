'use strict';
// The real UI Automation worker, point checks, local commands and overlay.
// No OS input, desktop reads, network, screenshots or paid speech.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { pretend, MENU } = require('./pretend-uia');
const { Uia } = require('../src/main/uia');
const { Outline, follow } = require('../src/main/outline');
const { stillThere, hitIt } = require('../src/main/aim');
const { Agent } = require('../src/main/agent');
const { protect } = require('../src/main/private-view');
const { request } = require('../src/main/easier/lens');

const button = (name, x, y, more) => ({ type: 50000, name, x, y, w: 64, h: 24, ...more });
const text = (name, x, y, more) => button(name, x, y, { type: 50020, w: 110, h: 18, ...more });
const invoice = (n, y) => [text('Invoice ' + n, 100, y), text('Total ' + n, 250, y), button('Edit', 420, y), button('Delete', 520, y)];
const panel = () => [...invoice(103, 100), ...invoice(104, 150)];
const box = { x: 0, y: 0, width: 1000, height: 1000, scale: 1 };
const privateWindow = (id) => protect({ getNativeWindowHandle: () => Buffer.from([id, 0, 0, 0]) });
function setup(t, things = panel()) {
  Object.assign(pretend, { things, framework: 'Win32', guess: 0, coarse: false, did: [], searches: 0, hiddenWindow: 0 });
  const st = { active: 1, pid: 5, title: 'Orders', exe: 'orders', popups: [], yes: false, ms: 0 };
  const asks = [], jobs = [], clicks = [], glides = [], frames = [], replies = [], quit = [];
  const talk = Object.assign(new EventEmitter(), { active: true, use(skill) { if (skill.order === 9) this.numbers = skill; } });
  const input = Object.assign(new EventEmitter(), {
    foreground: () => st.active, titleOf: () => st.title, exeOfWindow: () => st.exe, pidOf: () => st.pid,
    foregroundTitle: () => st.title, foregroundExe: () => st.exe, ownWindow: (id) => st.own === Number(id),
    popupsOver: () => st.popups, windowInfo: () => box, cursor: () => ({ x: 420, y: 100 }),
    windowAt: (x, y) => st.over?.(x, y) || (pretend.at(x, y)?.front ? MENU : 1),
    glide: async (x, y) => glides.push([x, y]),
    click: async (x, y, { sure, signal }) => {
      st.moving?.();
      await sure();
      signal.throwIfAborted();
      clicks.push([x, y]);
      st.clicked?.(x, y);
    },
  });
  const ask = async (job) => {
    jobs.push(job.kind);
    const result = st.fail === job.kind ? null : pretend.ask(job);
    if (job.kind === 'controls') replies.push(result);
    st.after?.(job, result);
    return result;
  };
  const uia = Object.assign(Object.create(Uia.prototype), { desk: input, scout: { ask }, lister: { ready: true, ask }, ask, sure: ask, changed: () => 0 });
  const agent = { risk: () => null, askApproval: async (q, options) => { asks.push({ q, options }); st.approving?.(); return { yes: st.yes }; } };
  const ctx = { input, uia, talk, agent, settings: { get: () => st.mode || 'risky' },
    screen: { getAllDisplays: () => [{ id: 1, bounds: box }] },
    parts: { signals: { show: (d, k, v) => frames.push(v), clear() {} } }, onQuit: (fn) => quit.push(fn) };
  ctx.parts.numbers = require('../src/main/parts/numbers')(ctx);
  ctx.parts.lens = require('../src/main/parts/lens')(ctx, { now: () => st.ms });
  t.after(() => quit.forEach((fn) => fn()));
  const say = async (s, direct = 'typed') => {
    const skill = talk.lens.match(s, { direct });
    assert.ok(skill, 'must stay on the private route: ' + s);
    return (await skill.run()).answer;
  };
  return { ctx, say, st, things, asks, jobs, clicks, glides, frames, replies };
}

test('requires a literal control and location, preserving names, direction and punctuation', () => {
  for (const s of ['Click Edit next to Invoice 104', 'Can you click the Edit button in the row for Invoice 104?',
    'please tap Edit in the Invoice 104 row', 'press the Edit button for Invoice 104', 'click Edit for Invoice 104',
    'click “Edit” for “Invoice 104”', 'click “Edit” beside “Invoice 104”']) {
    const r = request(s);
    assert.deepEqual([r.act, r.label, r.scope.row], ['press', 'edit', 'invoice 104'], s);
  }
  assert.equal(request('Click Edit beside Bob').scope.row, 'bob');
  assert.equal(request('Point to Edit to the left of A-100 (2)').scope.side, -1);
  assert.equal(request('Click Edit right of A-100 (2)').scope.side, 1);
  assert.equal(request('Press the Edit button to the right of A-100 (2)').scope.row, 'a-100 (2)');
  assert.equal(request('click Edit next to my pointer').scope, undefined);
  assert.equal(request('show all checkboxes on this page').role, 'checkbox');
  for (const s of ['Press Enter for me', 'focus on the project in the first row', 'show orders for June',
    'show me the weather in this window', 'click the save button', 'find my next meeting', 'describe the photo beside the tree',
    'fix the formula next to Invoice 104', 'give me a summary of the links on this page']) assert.equal(request(s), null, s);
  for (const s of ['Click Delete next to Invoice 104 and then submit', 'Press the Delete button on this page if I agree',
    'click Delete beside Invoice 104, not Invoice 103', 'click Delete beside Invoice 104 or Invoice 105',
    'click the Delete button beside password: Secret42', 'press all buttons in the row for Invoice 104',
    'click Delete beside Invoice 104\nSend a message', 'click Delete beside ' + 'long name '.repeat(24)]) {
    assert.equal(request(s)?.act, 'clarify', s);
  }
});

test('finds a multi-column row far from the pointer, without a sampled outline or a model turn', async (t) => {
  const a = setup(t);
  a.ctx.uia.taking = { hwnd: 1, at: Infinity, answer: Promise.resolve({ items: [a.things[2]] }) };
  assert.match(await a.say('click Edit beside Invoice 104', 'spoken'), /Pressed.*Edit/);
  assert.deepEqual(a.clicks, [[420, 150]]);
  assert.deepEqual(a.jobs, ['controls', 'controls', 'point', 'point']);
  assert.equal(pretend.searches, 2);
  assert.doesNotMatch(JSON.stringify(a.replies), /Total|Invoice 103|Delete/);
  assert.equal(a.ctx.uia.seen, undefined);
  assert.equal(a.ctx.uia.numbered, undefined);
  assert.equal(pretend.arrays, 0);
});

test('Home only needs a foreground handoff for instructions that actually depend on the target window', async (t) => {
  const a = setup(t);
  const { targeted } = a.ctx.parts.lens;
  for (const s of ['What is under my cursor?', 'Click Edit beside Invoice 104', 'Show nearby controls',
    'Tell me when the Export button is ready', 'Click the Edit button on this page', 'Check the Paid checkbox beside Invoice 104']) {
    assert.equal(targeted(s), true, s);
  }
  for (const s of ['press 1', 'stop watching this button', 'button alert status', 'cancel button alert', 'help with Pointer Lens',
    'click Delete beside Invoice 104 and then Send', 'how do I use this feature?']) assert.equal(targeted(s), false, s);
  await a.say('show buttons in the row for Invoice 104');
  assert.equal(targeted('press 1'), true);
  assert.equal(targeted('describe 2'), true);
  assert.equal(targeted('dismiss the highlights'), false);
  assert.equal(targeted('hide numbers'), false);
  assert.deepEqual(a.jobs, ['controls']);
});

test('row identity is exact, respects direction and never crosses neighboring tables', async (t) => {
  const a = setup(t, [button('Edit', 100, 130), text('Ref-12 (2)', 220, 130), button('Edit', 365, 130)]);
  for (const s of ['Ref 12 (2)', 'Ref-12 (4)', 'Ref-12', '12']) assert.match(await a.say('click Edit beside ' + s), /exact row/);
  assert.match(await a.say('click Edit to the right of Ref-12 (2)'), /Pressed/);
  assert.match(await a.say('point to Edit to the left of Ref-12 (2)'), /Pointed/);
  assert.deepEqual(a.glides, [[100, 130]]);
  a.things.push(text('Left', 150, 130, { type: 50029, w: 300, h: 40 }), text('Right', 480, 130, { type: 50029, w: 310, h: 40 }));
  assert.match(await a.say('click Edit to the right of Ref-12 (2)'), /couldn’t/);
  assert.deepEqual(a.clicks, [[365, 130]]);
});

test('a named list item and its nested caption identify a row, but duplicate records do not', async (t) => {
  const row = text('June', 300, 120, { type: 50007, w: 590, h: 70 });
  const a = setup(t, [row, text('June', 140, 110, { in: row }), button('Edit', 480, 130, { in: row })]);
  assert.match(await a.say('click Edit in the row for June'), /Pressed/);
  a.things.push(text('June', 120, 180), button('Edit', 480, 180, { off: true }));
  assert.match(await a.say('click Edit beside June'), /More than one row/);
  assert.equal(a.clicks.length, 1);
});

test('separate list and grid regions cannot form one row just because two controls line up', async (t) => {
  const left = text('Tasks', 150, 130, { type: 50008, w: 280, h: 220 });
  const right = text('Orders', 600, 130, { type: 50028, w: 570, h: 220 });
  const a = setup(t, [left, right, text('June', 90, 130, { in: left }), button('Edit', 620, 130, { in: right })]);
  assert.match(await a.say('click Edit beside June'), /couldn’t/);
  assert.deepEqual(a.clicks, []);
});

test('a link and its nested text are one label, even if Windows reports identical rectangles', async (t) => {
  const link = text('Invoice 104', 100, 110, { type: 50005 });
  const a = setup(t, [link, text('Invoice 104', 100, 110, { in: link }), button('Edit', 480, 110)]);
  assert.match(await a.say('click Edit beside Invoice 104'), /Pressed/);
  assert.deepEqual(a.clicks, [[480, 110]]);
});

test('numbers resolve a choice only in its original row, with no text sent to the overlay', async (t) => {
  const a = setup(t);
  assert.match(await a.say('show buttons in the row for Invoice 104'), /1 · Edit.*2 · Delete/);
  assert.equal(a.frames[0].outlines.length, 2);
  assert.doesNotMatch(JSON.stringify(a.frames), /Invoice|Delete|Edit|Total/);
  assert.match(await a.say('describe 2'), /Delete/);
  assert.match(await a.say('press 1'), /Pressed/);
  assert.deepEqual(a.clicks, [[420, 150]]);
  assert.match(await a.say('Click the Edit button on this page'), /press 1/);
  [a.things[0].name, a.things[4].name] = [a.things[4].name, a.things[0].name];
  assert.match(await a.say('press two'), /changed/);
  assert.equal(a.clicks.length, 1);
  assert.equal(a.ctx.parts.numbers.up, null);
  await a.say('show buttons in the row for Invoice 104');
  a.st.ms += 31000;
  assert.match(await a.say('press 2'), /again/);
  assert.equal(a.asks.length, 0);
});

test('a row swap, duplicate, replacement, disable or late cover on the way to a click aborts it', async (t) => {
  for (const change of [
    (a) => { a.things[0].name = 'Invoice 104'; a.things[4].name = 'Invoice 103'; },
    (a) => a.things.push(button('Edit', 660, 150)),
    (a) => { a.things[6].runtime = [2, 8]; },
    (a) => { a.things[4].runtime = [3, 9]; },
    (a) => { a.things[6].own = 'Replacement'; },
    (a) => { a.things[6].off = true; },
    (a) => a.things.push(button('Popover', 100, 150)),
    (a) => { a.st.over = (x) => x === 100 && 80; },
    (a) => { a.st.over = (x) => x === 420 && 70; },
    (a) => { a.st.fail = 'point'; },
    (a) => { a.st.own = 1; },
    (a) => { a.st.title = 'Different document'; },
    (a) => { a.st.popups = [MENU]; },
  ]) {
    const a = setup(t);
    a.things[4].runtime = [3, 7];
    a.things[6].runtime = [2, 7];
    a.st.moving = () => change(a);
    assert.match(await a.say('click Edit next to Invoice 104'), /changed/, String(change));
    assert.deepEqual(a.clicks, [], String(change));
    assert.equal(pretend.arrays, 0);
  }
});

test('replacing a row at its original coordinates after the final list read still aborts the press', async (t) => {
  const a = setup(t);
  a.things[4].runtime = [3, 7];
  a.st.after = (job) => {
    if (job.kind === 'controls' && a.replies.length === 2) a.things[4].runtime = [3, 8];
  };
  assert.match(await a.say('click Edit beside Invoice 104'), /changed/);
  assert.deepEqual(a.jobs, ['controls', 'controls', 'point']);
  assert.deepEqual(a.clicks, []);
  assert.equal(pretend.arrays, 0);
});

test('consent names the requested row, covers only that exact choice, and never replays a refusal', async (t) => {
  const a = setup(t);
  const command = 'Press the Delete button for Invoice 104';
  assert.match(await a.say(command), /Cancelled/);
  assert.match(a.asks[0].q, /Invoice 104.*Delete/);
  assert.deepEqual(a.asks[0].options, { local: true });
  a.st.yes = true;
  a.st.approving = () => { a.things[4].name = 'Invoice 105'; };
  assert.match(await a.say(command), /changed/);
  assert.equal(a.clicks.length, 0);
  a.st.approving = null;
  assert.match(await a.say('click Delete beside Invoice 105'), /Pressed/);
  assert.deepEqual(a.clicks, [[520, 150]]);
  assert.equal(a.asks.length, 3);
});

test('a changed amount voids the original approval even if the invoice number stays the same', async (t) => {
  const a = setup(t);
  a.things[7].name = 'Pay';
  a.st.yes = true;
  a.st.approving = () => { a.things[5].name = 'Different total'; };
  assert.match(await a.say('Click Pay beside Invoice 104'), /changed/);
  assert.deepEqual(a.clicks, []);
  assert.equal(a.asks.length, 1);
  assert.doesNotMatch(JSON.stringify(a.replies), /Different total|Total 104/);
});

test('disabled controls remain distinguishable and a disabled duplicate cannot silently select another row', async (t) => {
  const a = setup(t);
  a.things[6].off = true;
  assert.match(await a.say('describe the Edit button beside Invoice 104'), /Edit.*disabled/);
  assert.match(await a.say('click Edit beside Invoice 104'), /disabled/);
  assert.match(await a.say('click the Edit button on this page'), /Only enabled.*press 1/);
  assert.equal(a.clicks.length, 0);
  assert.equal(a.asks.length, 0);
});

test('a Win32 legacy visibility or availability veto wins over optimistic UIA flags at lookup and at the point', async (t) => {
  // Hidden native HWNDs can report IsOffscreen=false. The provider still
  // supplies STATE_SYSTEM_INVISIBLE, as seen in scoped-controls-native.js.
  for (const state of [0x8000, 0x10000, 0x1]) {
    const a = setup(t);
    const target = a.things[6];
    target.state = state;
    const command = 'Click Edit beside Invoice 104';
    assert.match(await a.say(command), state === 1 ? /disabled/ : /couldn’t/);
    assert.equal((await a.ctx.uia.lookAt(target.x, target.y, { ...target, direct: true }, { strict: true })).mine, false);
    target.state = 0;
    a.st.after = (job) => { if (job.kind === 'controls' && a.replies.length === 3) target.state = state; };
    assert.match(await a.say(command), /changed/);
    assert.deepEqual(a.clicks, []);
  }
});

test('a hidden owner or popup is rejected before even enumerating its children', async (t) => {
  const a = setup(t);
  pretend.hiddenWindow = 1;
  assert.match(await a.say('click Edit beside Invoice 104'), /couldn’t read all/);
  pretend.hiddenWindow = MENU;
  a.st.popups = [MENU];
  a.things.push(button('Export', 500, 300, { type: 50011, front: true }));
  assert.match(await a.say('click the Export menu item in this window'), /couldn’t read all/);
  assert.equal(pretend.searches, 0);
  assert.deepEqual(a.clicks, []);
});

test('a hidden native edit is rejected even when the visible owner, UIA and MSAA all look good', async (t) => {
  const combo = button('Open:', 430, 100, { type: 50003, w: 200, h: 30 });
  const field = button('Open:', 420, 100, { type: 50004, w: 164, h: 22, state: 0x100000, in: combo, focused: true, runtime: [3, 7] });
  const a = setup(t, [combo, field]);
  const command = 'Focus the Open field in this window';
  assert.match(await a.say(command), /already has the keyboard/);
  a.st.after = (job) => {
    if (job.kind === 'controls') {
      field.hwnd = 77;
      pretend.hiddenWindow = 77;
    }
  };
  assert.match(await a.say(command), /changed/);
  assert.equal(await a.ctx.uia.focused({ identity: true }), null);
  const point = await a.ctx.uia.lookAt(420, 100, { ...field, direct: true }, { strict: true });
  assert.equal(point.away, true);
  assert.equal(point.mine, false);
  assert.deepEqual(a.clicks, []);
});

test('a protected Win32 edit and its echoed child stay private even when IsPassword is false', async (t) => {
  const field = button('Member', 420, 100, { type: 50004, w: 180, state: 0x20000000 });
  const child = text('Synthetic label', 420, 100, { in: field });
  const a = setup(t, [field, child, button('Edit', 650, 100)]);
  assert.match(await a.say('focus the Member field in this window'), /couldn’t/);
  assert.match(await a.say('click Edit beside Synthetic label'), /couldn’t/);
  assert.match(await a.say('What’s under my cursor?'), /couldn’t identify/);
  const hit = await a.ctx.uia.lookAt(420, 100, { ...field, direct: true }, { strict: true });
  assert.equal(hit.mine, false);
  assert.equal(hit.password, true);
  assert.equal(hit.name, '');
  assert.doesNotMatch(JSON.stringify([hit, ...a.replies]), /Member|Synthetic label/);
  assert.deepEqual(a.clicks, []);
});

test('a legacy protected field cannot supply text or take a value through the focused-field paths', (t) => {
  const field = button('Member', 420, 100, { type: 50004, state: 0x20000000, focused: true, runtime: [3, 7],
    words: 'Synthetic selection', from: 0, to: 19, value: 'Synthetic contents' });
  setup(t, [field]);
  const focus = pretend.ask({ kind: 'focus', value: true, identity: true });
  const selection = pretend.ask({ kind: 'selection', hwnd: 1 });
  const outline = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: true });
  const masks = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], privacy: true, most: 20 });
  for (const item of [focus, selection, outline[0], masks[0]]) {
    assert.equal(item.password, true);
    assert.doesNotMatch(JSON.stringify(item), /Member|Synthetic|runtime/);
  }
  assert.equal(selection.known, false);
  assert.equal(pretend.ask({ kind: 'before', text: 'Synthetic selection', letters: 19, select: true }), null);
  assert.deepEqual(pretend.ask({ kind: 'put', hwnds: [1], target: field, text: 'Change' }), { password: true });
  assert.equal(field.value, 'Synthetic contents');
  assert.deepEqual(pretend.did, []);
  field.focused = false;
  pretend.things.push(text('Synthetic child', 420, 100, { in: field, focused: true, words: 'Child contents', from: 0, to: 5 }));
  const inside = pretend.ask({ kind: 'selection', hwnd: 1 });
  assert.equal(inside.password, true);
  assert.equal(inside.text, '');
  assert.equal(pretend.ask({ kind: 'focus', value: true }).password, true);
  assert.equal(pretend.ask({ kind: 'text', hwnd: 1 }), '');
  for (const privacy of [false, true]) {
    const result = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: true, privacy, most: 20 });
    assert.equal(result.length, 1);
    assert.equal(result[0].password, true);
    assert.doesNotMatch(JSON.stringify(result), /Synthetic|Child contents/);
  }
});

test('a custom password control cannot supply a row label through its unmarked child', async (t) => {
  const custom = button('Private group', 420, 100, { type: 50025, password: true, w: 160 });
  const child = text('Synthetic label', 420, 100, { in: custom });
  const a = setup(t, [custom, child, button('Edit', 650, 100)]);
  assert.match(await a.say('click Edit beside Synthetic label'), /exact row/);
  const items = pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: true });
  assert.doesNotMatch(JSON.stringify(items), /Synthetic label|Private group/);
  assert.deepEqual(a.clicks, []);
});

test('mixed or contradictory native checkbox state prevents a click, including a change just after the final lookup', async (t) => {
  for (const [toggle, state] of [[0, 0x20], [1, 0x20], [0, 0x10], [1, 0]]) {
    const paid = button('Paid', 655, 150, { type: 50002, toggle, state });
    const a = setup(t, [...panel(), paid]);
    const command = (toggle ? 'Uncheck' : 'Check') + ' the Paid checkbox beside Invoice 104';
    assert.match(await a.say(command), /left it alone/);
    paid.state = toggle ? 0x10 : 0;
    a.st.after = (job) => { if (job.kind === 'controls' && a.replies.length === 3) paid.state = state; };
    assert.match(await a.say(command), /changed/);
    assert.deepEqual(a.clicks, []);
  }
});

test('a native field caption may include a colon without disturbing focus, and quotes still require an exact label', async (t) => {
  const field = button('Open:', 225, 100, { type: 50004, w: 180, focused: true, runtime: [4, 88] });
  const a = setup(t, [text('Open:', 70, 100), field]);
  assert.match(await a.say('focus the Open field in this window'), /already has the keyboard/);
  assert.match(await a.say('focus the “Open” field in this window'), /couldn’t/);
  assert.match(await a.say('focus the “Open:” field in this window'), /already has the keyboard/);
  assert.match(await a.say('click the Open button in this window'), /couldn’t/);
  assert.deepEqual(a.clicks, []);
});

test('ellipsis actions need an explicit choice which is rechecked and still subject to approval', async (t) => {
  const target = button('Export…', 400, 100);
  const a = setup(t, [text('Report…', 100, 100), target]);
  assert.match(await a.say('Press the “Export” button in this window'), /couldn’t/);
  assert.match(await a.say('Click Export beside Report'), /exact row/);
  const ask = 'Press the Export button in this window';
  assert.match(await a.say(ask), /similar label.*Export….*press 1/);
  target.name = 'Export';
  assert.match(await a.say('press 1'), /changed/);
  target.name = 'Delete...';
  assert.match(await a.say('Click Delete beside Report…'), /similar label.*press 1/);
  assert.equal(a.asks.length, 0);
  assert.match(await a.say('press 1'), /Cancelled/);
  assert.equal(a.asks.length, 1);
  assert.deepEqual(a.clicks, []);
  target.name = 'Export…';
  assert.match(await a.say(ask), /similar label.*press 1/);
  assert.match(await a.say('press 1'), /Pressed.*Export…/);
  assert.deepEqual(a.clicks, [[400, 100]]);
});

test('checkbox and switch requests preserve the requested state, including on a numbered follow-up', async (t) => {
  const paid = (y, toggle) => button('Paid', 655, y, { type: 50002, toggle });
  const a = setup(t, [...panel(), paid(100, 0), paid(150, 1), button('Do not disturb', 250, 250, { toggle: 0 })]);
  a.st.clicked = (x, y) => { const r = pretend.at(x, y); r.toggle = 1 - r.toggle; };
  assert.match(await a.say('Check the Paid checkbox beside Invoice 104'), /already on/);
  assert.match(await a.say('Check the Paid checkbox on this page'), /press 1/);
  assert.match(await a.say('press 2'), /already on/);
  assert.match(await a.say('show checkboxes in the row for Invoice 104'), /Paid/);
  assert.match(await a.say('describe 1'), /checked/);
  assert.deepEqual(a.clicks, []);
  assert.match(await a.say('Uncheck the Paid checkbox in the row for Invoice 104'), /is off/);
  assert.match(await a.say('Turn on the “Do not disturb” switch in this window'), /is on/);
  assert.match(await a.say('Turn on the “Do not disturb” switch in this window'), /already on/);
  assert.deepEqual(a.clicks, [[655, 150], [250, 250]]);
  assert.equal(request('check the weather in this window'), null);
  assert.equal(request('check the totals beside Invoice 104'), null);
  assert.equal(request('check the Export button on this page'), null);
});

test('unknown, changing and unconfirmed state never prompt an extra toggle', async (t) => {
  const paid = button('Paid', 655, 150, { type: 50002, toggle: 2 });
  const a = setup(t, [...panel(), paid]);
  const command = 'check the Paid checkbox beside Invoice 104';
  assert.match(await a.say(command), /left it alone/);
  paid.toggle = 0;
  a.st.moving = () => { paid.toggle = 1; };
  assert.match(await a.say(command), /changed/);
  assert.deepEqual(a.clicks, []);
  paid.toggle = 0;
  a.st.moving = null;
  assert.match(await a.say(command), /pressed it once.*couldn’t confirm/);
  assert.deepEqual(a.clicks, [[655, 150]]);
});

test('checks a real menu or modal exclusively, including an empty popup and a popup opening during a read', async (t) => {
  const a = setup(t);
  a.st.popups = [MENU];
  assert.match(await a.say('click Edit beside Invoice 104'), /couldn’t/);
  a.things.push(button('Export', 210, 205, { front: true, type: 50011 }));
  assert.match(await a.say('click the Export menu item in this window'), /Pressed/);
  a.st.popups = [];
  const dialog = button('Choose', 280, 300, { type: 50032, w: 350, h: 200, dialog: true });
  a.things.push(dialog, button('Edit', 300, 300, { in: dialog }));
  assert.match(await a.say('click Edit beside Invoice 104'), /couldn’t/);
  assert.match(await a.say('click the Edit button in this window'), /Pressed/);
  a.st.after = () => { a.st.popups = [MENU]; };
  assert.match(await a.say('click the Edit button in this window'), /couldn’t/);
  assert.deepEqual(a.clicks, [[210, 205], [300, 300]]);
});

test('a same-window open menu takes priority over the page behind it', async (t) => {
  const menu = button('Options', 700, 300, { type: 50009, w: 250, h: 300 });
  const a = setup(t, [...panel(), menu, button('Export', 720, 250, { type: 50011, in: menu })]);
  assert.match(await a.say('click Edit beside Invoice 104'), /couldn’t/);
  assert.match(await a.say('click the Export menu item in this window'), /Pressed/);
  assert.deepEqual(a.clicks, [[720, 250]]);
});

test('a tooltip or nested caption can identify an icon, but a different actionable child owns the click', async (t) => {
  const tool = button('', 250, 100, { help: 'Export (Ctrl+E)', runtime: [3, 1] });
  const glyph = text('', 250, 100, { type: 50006, w: 20, in: tool });
  const a = setup(t, [tool, glyph]);
  const command = 'press the Export button on this page';
  assert.match(await a.say(command), /Pressed/);
  tool.help = '';
  glyph.type = 50020;
  glyph.name = 'Export';
  assert.match(await a.say(command), /Pressed/);
  tool.name = 'Export';
  const child = button('Delete', 250, 100, { w: 32, in: tool });
  a.things.push(child);
  assert.match(await a.say(command), /changed/);
  child.type = 50020;
  child.invokes = true;
  assert.match(await a.say(command), /changed/);
  assert.deepEqual(a.clicks, [[250, 100], [250, 100]]);
});

test('browser content is distinct from chrome and a link cannot change its destination during pointer motion', async (t) => {
  const a = setup(t, [button('Export', 100, 48), button('Document', 500, 540, { type: 50030, w: 1000, h: 840 }),
    button('Export', 140, 200), button('Details', 240, 220, { type: 50005, value: 'https://example.test/a' })]);
  a.st.exe = 'chrome';
  assert.match(await a.say('press the Export button on this page'), /Pressed/);
  const points = [];
  a.st.after = (job, result) => { if (job.kind === 'point') points.push(result); };
  a.st.moving = () => { a.things[3].value = 'https://example.test/other'; };
  assert.match(await a.say('click the Details link on this page'), /changed/);
  assert.deepEqual(a.clicks, [[140, 200]]);
  assert.equal(points.length, 2);
  assert.notEqual(points[0].destination, points[1].destination);
  assert.doesNotMatch(JSON.stringify([...a.replies, ...points]), /example\.test/);
});

test('a browser popup cannot impersonate a requested page button, and an absent destination is not a verified link', async (t) => {
  const page = button('Document', 500, 540, { type: 50030, w: 1000, h: 840 });
  const link = button('Details', 240, 260, { type: 50005, runtime: [7, 4] });
  const a = setup(t, [page, link, button('Export', 140, 200), button('Export', 450, 300, { front: true })]);
  a.st.exe = 'chrome';
  a.st.popups = [MENU];
  assert.match(await a.say('press the Export button on this page'), /in front of the page/);
  a.st.popups = [];
  const ask = 'Click the Details link on this page';
  for (const value of [undefined, '', '   ']) {
    link.value = value;
    assert.match(await a.say(ask), /where that link goes/);
  }
  link.value = 'https://example.test/details';
  a.st.moving = () => { link.value = ''; };
  assert.match(await a.say(ask), /changed/);
  assert.deepEqual(a.clicks, []);
  assert.deepEqual(a.asks, []);
  a.st.moving = null;
  link.value = 'https://example.test/details';
  assert.match(await a.say(ask), /Pressed/);
  assert.deepEqual(a.clicks, [[240, 260]]);
});

test('focused Search stays selected, field contents never become row labels, and Run uses its own guard', async (t) => {
  const field = button('Search', 100, 100, { type: 50004, w: 180, value: 'Unshared entry', focused: true, runtime: [3, 8] });
  const a = setup(t, [field, text('Unshared entry', 100, 100, { in: field }), button('Edit', 260, 100)]);
  assert.match(await a.say('click the search bar on this page'), /keyboard/);
  assert.match(await a.say('click Edit beside Unshared entry'), /couldn’t/);
  assert.doesNotMatch(JSON.stringify(a.replies), /Unshared entry/);
  field.password = true;
  assert.match(await a.say('click the search bar on this page'), /couldn’t/);
  a.st.title = 'Run';
  a.st.exe = 'explorer';
  a.things.push(button('OK', 240, 200));
  let submits = 0;
  a.ctx.agent.guardRunSubmit = async (signal, options) => {
    signal.throwIfAborted();
    assert.equal(options.local, true);
    submits++;
    throw Object.assign(new Error(), { refused: true });
  };
  assert.match(await a.say('Press the OK button in this window'), /Cancelled/);
  assert.equal(submits, 1);
  assert.equal(a.asks.length, 0);
  assert.equal(a.clicks.length, 0);
});

test('the live Run command cannot change after approval during the final button lookup', async (t) => {
  for (const way of ['lens', 'model', 'quiet']) {
    const field = button('Open', 200, 100, { type: 50004, focused: true, value: 'calc', runtime: [4, 7] });
    const ok = button('OK', 200, 165);
    const a = setup(t, [field, ok]);
    const { agent, input, uia, settings } = a.ctx;
    Object.assign(a.st, { title: 'Run', exe: 'explorer', yes: true });
    Object.assign(agent, { input, uia, settings, guardRunSubmit: Agent.prototype.guardRunSubmit,
      inFrontNow: () => String(input.foreground()), yieldToUser: async () => {}, touchdown() {} });
    input.listWindows = () => [{ id: 1, title: 'Run' }];
    uia.quiet = way === 'quiet';
    uia.pressIn = async () => assert.fail('must not invoke a different command');
    a.st.after = (job) => { if (a.asks.length && job.kind === 'point' && job.target?.name === 'OK') field.value = 'notepad'; };
    if (way === 'lens') assert.match(await a.say('Press the OK button in this window'), /changed|verif/);
    else await assert.rejects(hitIt(agent, async () => ok, 'click', { signal: new AbortController().signal }), /changed|verif/);
    assert.equal(a.asks.length, 1, way);
    assert.match(a.asks[0].q, /calc/);
    assert.equal(field.value, 'notepad', way);
    assert.equal(a.clicks.length, 0, way);
  }
});

test('own, protected, indirect and interrupted reads do not reveal the page or dispatch input', async (t) => {
  const a = setup(t);
  const command = 'click Edit beside Invoice 104';
  assert.match(await a.say(command, null), /directly/);
  a.st.own = 1;
  assert.match(await a.say(command), /private/);
  a.st.own = null;
  const release = privateWindow(1);
  try { assert.match(await a.say(command), /private/); } finally { release(); }
  a.st.popups = [MENU];
  const remove = privateWindow(MENU);
  try { assert.match(await a.say(command), /couldn’t/); } finally { remove(); }
  assert.deepEqual(a.jobs, []);
  a.st.popups = [];
  a.st.after = () => privateWindow(1)();
  assert.match(await a.say(command), /changed/);
  a.st.after = () => a.ctx.talk.emit('stopped');
  assert.equal(await a.say(command), undefined);
  assert.deepEqual(a.clicks, []);
});

test('one bounded provider search per snapshot, no per-row calls or leaked objects on a dense page', async (t) => {
  const rows = Array.from({ length: 280 }, (_, i) => invoice(i, 70 + i * 32)).flat();
  const a = setup(t, rows);
  a.ctx.input.windowInfo = () => ({ ...box, height: 10000 });
  assert.match(await a.say('click Edit beside Invoice 279'), /Pressed/);
  assert.deepEqual(a.clicks, [[420, 8998]]);
  assert.equal(pretend.searches, 2);
  const live = pretend.live;
  assert.match(await a.say('click Edit beside Invoice 279'), /Pressed/);
  assert.equal(pretend.live, live);
  assert.deepEqual([pretend.arrays, pretend.strings], [0, 0]);
  rows.push(...Array.from({ length: 81 }, (_, i) => text('Other ' + i, 80, 9200 + i)));
  assert.match(await a.say('click Edit beside Invoice 279'), /couldn’t read all/);
  assert.equal(a.clicks.length, 2);
  assert.equal(pretend.live, live);
});

test('a failed or risky direct request stays inside the real Session, without model fallback or history', async (t) => {
  const { everyone } = require('./all-parts');
  const b = await everyone(t, { bare: true });
  const a = setup(t);
  Object.assign(b.input, { foreground: () => 1, pidOf: () => 5, exeOfWindow: () => 'orders', titleOf: () => 'Orders',
    cursor: () => ({ x: 420, y: 100 }), windowAt: () => 1, click: () => assert.fail('unexpected input') });
  b.uia.controls = a.ctx.uia.controls.bind(a.ctx.uia);
  b.agent.risk = () => null;
  b.agent.askApproval = a.ctx.agent.askApproval;
  const before = b.requests.length, local = [];
  b.talk.on('local-caption', (c) => local.push(c));
  await b.talk.submit('click Delete beside Invoice 104', { direct: 'typed' });
  assert.match(local.at(-1).text, /Cancelled/);
  await b.talk.submit('click “Delete” for “Invoice 104”', { direct: 'typed' });
  assert.match(local.at(-1).text, /Cancelled/);
  assert.match(a.asks[1].q, /Invoice 104.*Delete/);
  await b.talk.submit('click Delete beside Invoice 104 and then Save', { direct: 'typed' });
  assert.match(local.at(-1).text, /Name one/);
  a.st.fail = 'controls';
  await b.talk.submit('click Delete beside Invoice 104', { direct: 'typed' });
  assert.match(local.at(-1).text, /couldn’t read all/);
  assert.equal(a.asks.length, 2);
  assert.equal(b.requests.length, before);
  assert.doesNotMatch(JSON.stringify([b.agent.history, b.talk.lastLine, ...b.captions]), /Invoice 104|Total 104/);
});

test('ordinary numbered and nearby presses also reject a multi-column swap during pointer movement', async (t) => {
  for (const kind of ['numbers', 'nearby']) {
    const a = setup(t);
    a.st.moving = () => { [a.things[0].name, a.things[4].name] = [a.things[4].name, a.things[0].name]; };
    if (kind === 'numbers') {
      const say = (s) => a.ctx.talk.numbers.match(s, { direct: 'typed' }).run();
      await say('show numbers');
      const target = a.ctx.parts.numbers.up.list.find((r) => r.name === 'Edit' && r.y === 100);
      assert.ok(target.rowKey && !target.rowLabel);
      assert.doesNotMatch(JSON.stringify(target), /Total|Invoice/);
      const answer = await say('press ' + target.n);
      assert.equal(answer.ok, false);
      assert.ok(answer.reason);
    } else assert.match(await a.say('click Edit near my cursor'), /changed/);
    assert.deepEqual(a.clicks, [], kind);
  }
});

test('a number stays with its original record after sorting, and an old location cannot be pressed by the model', async (t) => {
  const a = setup(t);
  const was = await a.ctx.uia.outline(1), edit = was.items.find((it) => it.name === 'Edit' && it.y === 100);
  assert.ok(edit.rowKey && !edit.rowLabel);
  await stillThere(a.ctx, edit, edit);
  for (const it of a.things) it.y = it.y === 100 ? 150 : 100;
  const now = new Outline(a.things, { hwnd: 1 }).adopt(was);
  assert.equal(now.byId(edit.id).y, 150);
  assert.equal(follow(edit, was.items, now.items).y, 150);
  await assert.rejects(stillThere(a.ctx, edit, edit), (e) => e.moved);
  a.things[1].name = 'Other amount';
  const changed = new Outline(a.things, { hwnd: 1 }).adopt(was);
  assert.equal(changed.byId(edit.id), undefined);
  assert.equal(follow(edit, was.items, changed.items), null);
});

test('queued compatible outline reads grow together but an in-flight narrow or text-free sample never supplies a richer request', async () => {
  const uia = Object.assign(Object.create(Uia.prototype), { lister: { ready: true }, changed: () => 0 });
  const calls = [];
  let finish;
  uia.takeOutline = async (hwnd, max, words) => {
    calls.push([max, words]);
    if (calls.length === 2) await new Promise((resolve) => { finish = resolve; });
    return { hwnd, max, words };
  };
  const [small, large] = await Promise.all([uia.outline(1), uia.outline(1, { max: 300 })]);
  assert.equal(small, large);
  assert.deepEqual(calls, [[300, false]]);
  const narrow = uia.outline(1);
  await Promise.resolve();
  const rich = uia.outline(1, { max: 300 }), words = uia.outline(1, { max: 300, words: true });
  finish();
  assert.equal((await narrow).max, 120);
  assert.equal((await rich).max, 300);
  assert.equal((await words).words, true);
  assert.deepEqual(calls, [[300, false], [120, false], [300, false], [300, true]]);
});
