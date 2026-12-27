'use strict';
// The real input planner and UIA worker, with synthetic controls and keyboard.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS: { BUTTON, EDIT, LIST } } = require('./aim-rig');
const { pretend } = require('./pretend-uia');
const { Outline, pick } = require('../src/main/outline');
const { needless } = require('../src/main/needless');

function host(r, title, exe) {
  r.input.title = title;
  Object.assign(r.input.windows[0], { title, exe });
  r.input.windowAt = () => 1;
}

const search = (extra) => el(EDIT, 'Search', 240, 70, { w: 250, focused: true, value: '', runtime: [42, 1], ...extra });

test('the edit in front survives an identical label under it and the list gives the active edit priority', () => {
  const background = el(BUTTON, 'Search', 240, 70, { w: 260, h: 40 });
  const list = new Outline([search({ front: true, layer: 99 }), background]);
  assert.equal(list.items.length, 2);
  assert.equal(pick(list.items, ['Search']).item.layer, 99);
  const open = new Outline([el(LIST, 'Open:', 240, 70, { w: 450, h: 45 }), search({ name: 'Open:', w: 80 })]);
  assert.equal(open.items.length, 1);
  assert.equal(open.items[0].type, EDIT);
});

test('a press in the same place can be a new window, popup, or control, but replays are still suppressed', async () => {
  const button = el(BUTTON, 'Search', 40, 40, { origin: 1, automationId: 'first' });
  const bob = { tried: 2, input: { foreground: () => 1, foregroundTitle: () => 'New', listWindows: () => [] }, uia: {} };
  const tried = (hit) => {
    bob.spared = null;
    bob.pressed = { hwnd: 1, at: Date.now(), tried: 1, how: 'click', title: 'Old', hit: button };
    return needless(bob, hit, hit.name, {});
  };
  assert.match(await tried(button), /not pressed again/);
  assert.equal(await tried({ ...button, automationId: 'another' }), '');
  assert.equal(await tried({ ...button, origin: undefined, front: true, layer: 99 }), '');
  bob.input.foreground = () => 2;
  assert.equal(await tried({ ...button, origin: 2 }), '');
  button.name = 'Place order';
  assert.match(await tried({ ...button, origin: 2 }), /not pressed again/);
});

test('Search already takes the keys. A button of the same name is not the field', async (t) => {
  const box = search();
  const r = await desk(t, [box, el(BUTTON, 'Search', 490, 70)]);
  const report = await r.run('press Search', 'type albums');
  assert.deepEqual(r.log, ['type albums']);
  assert.equal(box.value, 'albums');
  assert.match(report, /search field already has the keyboard/);
  assert.doesNotMatch(report, /probably did nothing/);
  assert.equal(pretend.arrays, 0);
  await r.number();
  const id = r.uia.numbered.items.find((it) => it.type === BUTTON).id;
  await r.run('press #' + id);
  assert.deepEqual(r.log, ['type albums', 'left Search']);
});

test('Windows Search stays open and a coordinate click in the active field needs no mouse', async (t) => {
  const box = search({ name: 'Type here to search' });
  const r = await desk(t, [box]);
  host(r, 'Search', 'searchhost');
  await r.run('key win+s', 'click 240 70 search bar', 'type sunflowers');
  assert.deepEqual(r.log, ['type sunflowers']);
  assert.equal(box.value, 'sunflowers');
});

test('Run recognises its Open box, including the unnamed edit under the combo, without flashing the menu', async (t) => {
  const combo = el(LIST, 'Open:', 240, 70, { w: 320, h: 28 });
  const box = search({ in: combo, name: '', value: 'previous' });
  const r = await desk(t, [combo, box, el(BUTTON, 'OK', 100, 120), el(BUTTON, 'Cancel', 220, 120)]);
  host(r, 'Run', 'explorer');
  const report = await r.run('key win+r', 'press Run menu', 'set Run box: notepad');
  assert.deepEqual(r.log, ['key ctrl+a', 'type notepad']);
  assert.equal(box.value, 'notepad');
  assert.match(report, /Open field has the keyboard/);
  assert.doesNotMatch(report, /previous/);
});

test('Run still asks about a risky command and a later Enter needs the same field', async (t) => {
  const box = search({ name: 'Open:' });
  const r = await desk(t, [box]);
  host(r, 'Run', 'explorer');
  const yes = await r.runAndAgree('set Open: del sample.tmp\\n');
  assert.deepEqual(yes, ['Run “del sample.tmp”?']);
  assert.deepEqual(r.log, ['type del sample.tmp', 'key enter']);
  const q = await desk(t, [search({ name: 'Open:', value: 'del sample.tmp' }), el(BUTTON, 'OK', 100, 130)]);
  host(q, 'Run', 'explorer');
  assert.deepEqual(await q.runAndAgree('press OK'), ['Run “del sample.tmp”?']);
  assert.deepEqual(q.log, ['left OK']);
});

test('Run does not append to history or execute an autocompleted command', async (t) => {
  const r = await desk(t, [search({ name: 'Open:', value: 'earlier' })]);
  host(r, 'Run', 'explorer');
  assert.match(await r.run('key win+r', 'type calc\\n'), /Use set Open/);
  assert.deepEqual(r.log, []);
  const other = await desk(t, [search({ name: 'Open:', mangle: (s) => s + ' unexpected' })]);
  host(other, 'Run', 'explorer');
  assert.match(await other.run('press Run box', 'type calc\\n'), /Enter was not pressed/);
  assert.deepEqual(other.log, ['type calc']);
  const clean = await desk(t, [search({ name: 'Open:' })]);
  host(clean, 'Run', 'explorer');
  await clean.run('key win+r', 'type calc\\n');
  assert.deepEqual(clean.log, ['type calc', 'key enter']);
});

test('fresh Enter, typed newline and OK all check the live Run command, even without an earlier Bob action', async (t) => {
  for (const action of ['key enter', 'type \\n', 'press OK', 'click 100 130 OK']) {
    const box = search({ name: 'Open:', value: 'del sample.tmp' });
    const r = await desk(t, [box, el(BUTTON, 'OK', 100, 130)]);
    host(r, 'Run', 'explorer');
    r.agent.typed = 'calc'; // stale text is not the command that will run
    assert.deepEqual(await r.runAndAgree(action), ['Run “del sample.tmp”?'], action);
    assert.equal(r.questions[0].local, true);
    assert.deepEqual(r.log, [action.endsWith('OK') ? 'left OK' : 'key enter'], action);
  }
});

test('a changed command during approval is never submitted by Enter, a typed newline or OK', async (t) => {
  for (const action of ['key enter', 'type \\n', 'press OK', 'click 100 130 OK', 'type del sample.tmp\\n']) {
    const box = search({ name: 'Open:', value: action.startsWith('type del') ? '' : 'del sample.tmp' });
    const r = await desk(t, [box, el(BUTTON, 'OK', 100, 130)]);
    host(r, 'Run', 'explorer');
    r.talk.on('approval', (a) => { if (a) box.value = 'another command'; });
    assert.deepEqual(await r.runAndAgree(action), ['Run “del sample.tmp”?'], action);
    assert.deepEqual(r.log, [], action);
    assert.equal(box.value, 'another command');
  }
});

test('local Enter checks Run independently for each shortcut and honours a refusal', async (t) => {
  const box = search({ name: 'Open:', value: 'calc' }), r = await desk(t, [box]);
  host(r, 'Run', 'explorer');
  const press = () => r.talk.perform({ kind: 'key', combo: 'enter' });
  const answer = (yes, edit) => r.talk.once('approval', () => {
    if (edit) box.value = edit;
    setImmediate(() => r.agent.answer(yes));
  });
  answer(false);
  await assert.rejects(press(), { refused: true });
  answer(true, 'other');
  await assert.rejects(press(), { pushedBack: true });
  assert.deepEqual(r.log, []);
  answer(true);
  await press();
  assert.deepEqual(r.log, ['key enter']);
  assert.deepEqual(r.questions.map((q) => q.question), ['Run “calc”?', 'Run “calc”?', 'Run “other”?']);
});

test('unverifiable Run contents are blocked even with approvals disabled', async (t) => {
  for (const extra of [{ password: true }, { value: 'a'.repeat(301) }, { name: 'Other' }]) {
    const r = await desk(t, [search({ name: 'Open:', value: 'calc', ...extra })], { approval: 'never' });
    host(r, 'Run', 'explorer');
    await r.run('key enter');
    assert.deepEqual(r.log, []);
  }
});

test('a direct typed command is checked against the field, and a request for elevation is explicit', async (t) => {
  const r = await desk(t, [search({ name: 'Open:' })]);
  host(r, 'Run', 'explorer');
  assert.deepEqual(await r.runAndAgree('type calc', 'key ctrl+shift+enter'), ['Run “calc” as administrator?']);
  assert.deepEqual(r.log, ['type calc', 'key ctrl+shift+enter']);
  const q = await desk(t, [search({ name: 'Open:', value: 'calc' }), el(BUTTON, 'OK', 100, 130)], { approval: 'always' });
  host(q, 'Run', 'explorer');
  assert.deepEqual(await q.runAndAgree('click 100 130 OK'), ['Run “calc”?']);
  assert.deepEqual(q.log, ['left OK']);
  assert.ok(!q.agent.slip, 'a Run command must not be automatically retried');
});

test('a changed menu state is reread before the same numbered button is used again', async (t) => {
  const btn = el(BUTTON, 'Filters', 220, 110, { open: 1 });
  const r = await desk(t, [btn]);
  await r.number();
  btn.open = 0;
  r.input.injectedAt = Date.now() + 1;
  await r.run('press #1');
  assert.deepEqual(r.log, ['left Filters']);
});

test('when a launcher is in front a missed target names the obstruction, without dismissing it', async (t) => {
  const r = await desk(t, [search({ name: 'Open:' })]);
  host(r, 'Run', 'explorer');
  const report = await r.run('press Spreadsheet');
  assert.match(report, /Run is in front.*focus that window first/);
  assert.deepEqual(r.log, []);
});

test('a new control at the same point cannot inherit the checked field, even while waiting for approval', async (t) => {
  const box = search(), r = await desk(t, [box], { approval: 'always' });
  r.talk.on('approval', (a) => { if (a) box.runtime = [42, 2]; });
  await r.runAndAgree('press Search box', 'type rain');
  assert.deepEqual(r.log, []);
  assert.equal(box.value, '');
  assert.match(JSON.stringify(r.requests.at(-1).input), /field taking the keyboard changed/);
});

test('a covered field, password and misleading window title never give a shortcut to typing', async (t) => {
  const r = await desk(t, [search(), el(BUTTON, 'Overlay', 240, 70)]);
  await r.run('press Search box', 'type forbidden');
  assert.deepEqual(r.log, []);
  const s = await desk(t, [search({ password: true })]);
  await s.run('press Search box', 'type forbidden');
  assert.equal(s.things[0].value, '');
  const q = await desk(t, [search({ name: 'Open:' })]);
  host(q, 'Run', 'browser');
  await q.run('key win+r');
  assert.deepEqual(q.log, ['key win+r']);
});
