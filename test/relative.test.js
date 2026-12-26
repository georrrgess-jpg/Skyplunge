'use strict';
// Named controls and their last-moment checks, with local UI Automation and no model or desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS: { BUTTON, WORDS, EDIT, CHECK, RADIO } } = require('./aim-rig');
const { Outline, pick, follow } = require('../src/main/outline');
const { locate, press, stillThere, tellApart } = require('../src/main/aim');
const { reference, resolve } = require('../src/main/relative');
const { pretend, MENU } = require('./pretend-uia');
const LINK = 50005;
const button = (name, x, y, more) => el(BUTTON, name, x, y, more);
const find = (bob, name, options) => locate(bob, [name], null, { patience: 0, ...options });

test('directions constrain the actual side of a label, even with just one matching control', async (t) => {
  const r = await desk(t, [el(EDIT, 'Search', 350, 200), ...[[150, 200], [550, 200], [350, 120], [350, 280]].map(([x, y]) => button('Edit', x, y))]);
  for (const [what, x, y] of [
    ['the Edit button to the left of Search', 150, 200], ['Edit right of the Search field', 550, 200],
    ['button immediately above Search', 350, 120], ['Edit below Search', 350, 280],
  ]) {
    const hit = await find(r.agent, what);
    assert.deepEqual([hit.x, hit.y, hit.by.name], [x, y, 'Search'], what);
  }
  r.things = r.things.slice(0, 2);
  await assert.rejects(find(r.agent, 'Edit to the right of Search'), /certainty/);
  assert.deepEqual([r.did, r.log, r.requests], [[], [], []]);
});

test('relative references use aligned controls, preserve literal names, and refuse ambiguous anchors', async (t) => {
  const r = await desk(t, [button('Left arrow', 100, 200), button('Save on the right', 200, 240), button('Save', 500, 240)]);
  assert.equal((await find(r.agent, 'Left arrow')).x, 100);
  assert.equal((await find(r.agent, 'Save on the right')).x, 200);
  const label = (y, more) => el(WORDS, 'Budget', 250, y, more);
  for (const things of [[label(100), label(200)], [label(200)], [label(100, { front: true })], [label(100, { password: true })]]) {
    const all = new Outline([button('Edit', 400, 100), ...things]);
    assert.equal(resolve(reference('Edit to the right of Budget'), all).item, undefined);
  }
});

test('corners are resolved row first, shared edges stay ambiguous, and direction can come from the request', async (t) => {
  const cells = [100, 200].flatMap((y) => [120, 420, 720].map((x) => button('Open', x, y + (x === 420 ? 1 : 0))));
  const r = await desk(t, cells);
  const lower = await find(r.agent, 'Open in the lower right corner');
  assert.deepEqual([lower.x, lower.y], [720, 200]);
  await assert.rejects(find(r.agent, 'rightmost Open'), /certainty/);
  r.things = cells.slice(0, 3);
  assert.equal((await find(r.agent, 'second Open from the right')).x, 420);
  r.agent.wish = 'please click the Open button on the left';
  assert.equal((await find(r.agent, 'Open', { again: true })).x, 120);
  assert.equal(r.requests.length, 0);
});

test('roles, state and position distinguish controls without claiming an unknown state', async (t) => {
  const r = await desk(t, [el(CHECK, 'News', 100, 100, { toggle: 1 }), el(CHECK, 'News', 300, 100, { toggle: 0 }), el(CHECK, 'News', 500, 100)]);
  assert.equal((await find(r.agent, 'the unchecked News checkbox')).x, 300);
  assert.equal((await find(r.agent, 'the checked checkbox')).x, 100);
  const all = await r.uia.surroundings(1), told = tellApart(r.agent, all, all.items);
  assert.match(told, /#1 News \(at the left\) \[on\]/);
  assert.match(told, /#2 News .*\[off\]/);
  assert.doesNotMatch(told, /#3 News .*\[off\]/);
  assert.equal(pick([button('Size', 100, 100), el(RADIO, 'Size', 300, 100)], ['Size radio button']).item.type, RADIO);
  const tree = new Outline([el(50024, 'Reports', 200, 120, { open: 0 }), el(50024, 'Reports', 200, 180, { open: 1 })]);
  assert.equal(resolve(reference('the collapsed Reports tree item'), tree).item.y, 120);
});

test('a disabled exact control cannot redirect to a longer action and a noun alone cannot trigger deletion', async (t) => {
  const r = await desk(t, [button('Save', 100, 100, { off: true }), button('Save all', 200, 100), button('Delete invoice', 300, 100)]);
  await assert.rejects(find(r.agent, 'Save'), /greyed out/);
  await assert.rejects(find(r.agent, 'invoice'), /nothing called/);
  assert.deepEqual([r.did, r.log], [[], []]);
});

test('two repeated controls can move by application ID, and a replacement at an old position retires its number', () => {
  const list = (...ids) => new Outline(ids.map((automationId, i) => button('Edit', 300, 100 + i * 50, { automationId })));
  const before = list('note-1', 'note-2'), now = list('note-2', 'note-1').adopt(before);
  assert.deepEqual(now.items.map((r) => r.id), [2, 1]);
  assert.equal(follow(before.byId(1), before.items, now.items).y, 150);
  assert.equal(list('note-3', 'note-4').adopt(before).byId(1), undefined);
});

test('a recycled ID, link, disabled control, icon help or toggle blocks the point and the direct action', () => {
  for (const [thing, update, extra] of [
    [button('Apply', 100, 100, { own: 'apply-a' }), { own: 'apply-b' }],
    [el(LINK, 'More', 100, 100, { value: 'https://example.com/a' }), { value: 'https://example.com/b' }],
    [button('Edit', 100, 100), { off: true }],
    [button('', 100, 100, { help: 'Undo' }), { help: 'Delete' }],
    [el(CHECK, 'Email', 100, 100, { toggle: 0 }), { toggle: 1 }, { check: ['on', false] }],
  ]) {
    pretend.things = [thing];
    pretend.did.length = 0;
    const [seen] = new Outline(pretend.ask({ kind: 'outline', hwnd: 1, popups: [], words: true })).items;
    const target = { ...seen, name: seen.own ?? seen.name, ...extra };
    const at = () => pretend.ask({ kind: 'point', x: 100, y: 100, target });
    assert.equal(at().mine, true);
    Object.assign(thing, update);
    assert.equal(at().mine, false, seen.name);
    assert.deepEqual(pretend.ask({ kind: 'press', hwnds: [1], target }), { moved: true });
    assert.deepEqual(pretend.did, []);
  }
});

test('a closed overlay cannot lend its target to the page, even at the very same point', () => {
  const overlay = button('Continue', 400, 200, { front: true });
  pretend.things = [button('Continue', 400, 200), overlay];
  pretend.did.length = 0;
  const [target] = pretend.ask({ kind: 'named', names: ['Continue'], hwnds: [MENU, 1] });
  assert.equal(target.layer, MENU);
  pretend.things.pop();
  assert.equal(pretend.ask({ kind: 'point', x: 400, y: 200, target }).mine, false);
  assert.equal(pretend.ask({ kind: 'act', how: 'press', hwnds: [1], target }), '');
  assert.deepEqual(pretend.did, []);
});

test('a popup arriving over the same label blocks a physical press even when the foreground is unchanged', async () => {
  const hit = button('Continue', 400, 200, { origin: 1 });
  const bob = { uia: { lookAt: async () => ({ mine: true }) }, input: { windowAt: () => MENU } };
  await assert.rejects(stillThere(bob, hit, hit), (e) => e.moved === true);
  bob.input.windowAt = () => 1n;
  await stillThere(bob, hit, hit);
});

test('a numbered press follows its label when the rows swap under the pointer or before direct invocation', async (t) => {
  for (const quiet of [false, true]) {
    const hits = [], rows = (...labels) => labels.flatMap((name, i) => [
      el(WORDS, name, 150, 100 + i * 60), button('Edit', 350, 100 + i * 60, { onClick: () => hits.push(name) }),
    ]);
    const r = await desk(t, rows('Draft', 'Review'));
    r.uia.quiet = quiet;
    await r.number();
    const swap = () => { r.things = rows('Review', 'Draft'); };
    const { click } = r.input;
    if (quiet) r.agent.permit = async () => swap();
    else r.input.click = async (x, y, options) => { swap(); await options.sure(); await click(x, y, options); };
    await press(r.agent, { id: 1 }, { notes: [] });
    assert.deepEqual(hits, ['Draft']);
  }
});

test('a changed toggle is never flipped back by a stale press', async (t) => {
  const r = await desk(t, [el(CHECK, 'News', 100, 100, { toggle: 0 })]);
  r.uia.quiet = true;
  r.agent.permit = async () => { r.things[0].toggle = 1; };
  await assert.rejects(press(r.agent, { names: ['unchecked News checkbox'] }, { notes: [] }), /certainty|changed/);
  assert.deepEqual([r.did, r.log, r.things[0].toggle], [[], [], 1]);
});
