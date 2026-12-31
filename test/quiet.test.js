'use strict';
// Pressing, filling in and scrolling without mouse, keyboard or focus, down to a pretend UI Automation.
const test = require('node:test');
const assert = require('node:assert/strict');
const { desk, el, KINDS: { BUTTON, CHECK, EDIT, RADIO, PAGE } } = require('./aim-rig');
const { pretend } = require('./pretend-uia');
const { notesFor } = require('../src/main/prompt');

const LINK = 50005;
/** As on Windows, where this is switched on. */
async function quiet(t, things, options) {
  const r = await desk(t, things, options);
  r.uia.quiet = true;
  const said = [];
  r.input.glide = async () => void said.push('glide');
  r.moved = said;
  return r;
}
const hands = (r) => [...r.moved, ...r.log];

test('buttons, check boxes and radio buttons are pressed without the mouse', async (t) => {
  let saved = 0;
  const r = await quiet(t, [el(BUTTON, 'Save draft', 50, 50, { onClick: () => saved++ }), el(CHECK, 'Wrap', 50, 100, { toggle: 0 }), el(RADIO, 'Large', 50, 150, { selected: false })]);
  await r.run('press Save draft', 'press Wrap', 'press Large');
  assert.deepEqual(r.did, ['invoke Save draft', 'toggle Wrap', 'select Large']);
  assert.deepEqual([saved, r.things[1].toggle, hands(r)], [1, 1, []]);
});

test('where that does nothing the mouse does it', async (t) => {
  const r = await quiet(t, [el(CHECK, 'Wrap', 50, 100, { toggle: 0, deaf: true }), el(BUTTON, 'Next', 200, 50, { refuses: true })]);
  await r.run('press Wrap', 'press Next');
  assert.deepEqual(r.log, ['left Wrap', 'left Next']);
  assert.equal(r.things[0].toggle, 1, 'once and not twice');
});

test('a link that says it was followed, with nothing moving, is clicked; a button is not pressed twice', async (t) => {
  const r = await quiet(t, [el(LINK, 'More', 50, 50, { deaf: true }), el(BUTTON, 'Add', 200, 50, { deaf: true })]);
  r.agent.screen.look = async () => new Uint8Array(16);
  await r.run('press More');
  assert.deepEqual(r.log, ['left More']);
  r.log.length = 0;
  await r.run('press Add');
  assert.deepEqual(r.log, []);
});

test('something risky is asked about just as with a click', async (t) => {
  let sent = 0;
  const r = await quiet(t, [el(BUTTON, 'Send', 50, 50, { onClick: () => sent++ })]);
  await r.run('press Send');
  assert.ok(r.agent.approval);
  assert.equal(sent, 0);
  r.agent.answer(false);
  await r.idle();
  assert.deepEqual([sent, r.did, r.log], [0, [], []]);
  assert.equal((await r.runAndAgree('press Send')).length, 1);
  assert.deepEqual([sent, r.did], [1, ['invoke Send']]);
});

test('boxes of a page take their text at once, passwords never', async (t) => {
  const r = await quiet(t, [el(EDIT, 'Name', 50, 50, { value: 'Al' }), el(EDIT, 'Code', 50, 100, { value: '', mangle: () => '' }), el(EDIT, 'Password', 50, 150, { value: '', password: true })]);
  r.input.windows[0].exe = 'chrome';
  await r.run('set Name: Sam');
  assert.deepEqual([r.things[0].value, hands(r)], ['Sam', []]);
  await r.run('set Code: 12');
  assert.ok(r.log.includes('type 12'), 'typed when the page does not take it');
  assert.match(await r.run('set Password: x'), /password field/);
  assert.equal(r.things[2].value, '');
  assert.deepEqual(await r.uia.setIn(1, { ...r.things[2], password: undefined }, 'x'), { password: true });
  assert.equal(r.things[2].value, '');
});

test('in other programs text is typed, so that ctrl+z knows of it', async (t) => {
  const r = await quiet(t, [el(EDIT, 'Name', 50, 50, { value: '' })]);
  await r.run('set Name: Sam');
  assert.ok(r.log.includes('type Sam'));
});

test('a window that is not in front is worked where it is', async (t) => {
  let sent = 0;
  const r = await quiet(t, [el(BUTTON, 'Next', 50, 50), el(CHECK, 'Wrap', 50, 100, { toggle: 0 }), el(EDIT, 'Name', 50, 150, { value: 'Al' }), el(BUTTON, 'Send', 50, 200, { onClick: () => sent++ }), el(EDIT, 'PIN', 50, 250, { password: true, value: '' })]);
  r.input.windows = [{ id: 2, title: 'Their film', exe: 'vlc', front: true }, { id: 1, title: 'Setup', exe: 'setup', front: false }];
  const filled = [];
  r.agent.on('filled', (s) => filled.push(s));
  const told = await r.run('inside Setup | press Next', 'inside Setup | press Wrap', 'inside Setup | set Name: Sam', 'inside Setup | list');
  assert.deepEqual([r.did, r.things[2].value, hands(r)], [['invoke Next', 'toggle Wrap', 'put Name'], 'Sam', []]);
  assert.match(told, /Pressed \\"Wrap\\", which is on now/);
  assert.match(told, /Name = Sam/);
  assert.equal(r.input.windows[0].front, true);
  assert.deepEqual([filled[0].before, filled[0].after, filled[0].win], ['Al', 'Sam', '1']);
  assert.match(await r.run('inside Setup | set PIN: 1'), /password field/);
  r.things[0].refuses = true;
  assert.match(await r.run('inside Setup | press Next'), /needs the real mouse/);
  assert.match(await r.run('inside Nowhere | press Next'), /no open window/);
  await r.run('inside Setup | press Send');
  assert.ok(r.agent.approval);
  r.agent.answer(false);
  await r.idle();
  assert.equal(sent, 0);
  assert.deepEqual(hands(r), []);
});

test('private windows and password managers are left alone', async (t) => {
  const r = await quiet(t, [el(BUTTON, 'Next', 50, 50)]);
  r.input.windows = [{ id: 1, title: 'Vault', exe: 'bitwarden', front: false }, { id: 2, title: 'x', exe: 'x', front: true }];
  assert.match(await r.run('inside Vault | list'), /private/);
  assert.equal(r.asked.outline || 0, 0);
});

test('scrolling from the inside says how far it got, and otherwise that it takes the mouse', async (t) => {
  const page = el(PAGE, 'Page', 500, 500, { w: 1000, h: 500, scrolls: 0 }), r = await quiet(t, [page]);
  assert.deepEqual(await r.uia.scrollIn(1, { x: 500, y: 500 }, 300), { quiet: true, from: 0, to: 20 });
  assert.equal((await r.uia.scrollIn(1, { x: 500, y: 500 }, 9000)).to, 100);
  delete page.scrolls;
  assert.equal((await r.uia.scrollIn(1, { x: 500, y: 500 }, 300)).needsMouse, true);
  assert.deepEqual(await r.uia.pressIn(1, el(EDIT, 'Name', 7, 8)), { needsMouse: true, x: 7, y: 8, why: 'it is not the kind of thing that can be pressed from the inside' });
});

test('a program that does not answer, as it has opened a dialog, is not pressed again', async (t) => {
  const r = await quiet(t, [el(BUTTON, 'Options', 50, 50)]);
  r.took.press = 1700;
  assert.match(await r.run('press Options'), /has not answered yet/);
  assert.deepEqual(r.log, []);
});

test('the lines for windows behind go along only when that is meant', () => {
  const has = (text) => notesFor({ text }).some((n) => n.key === 'inside.js');
  assert.ok(has('fill in the form on my other monitor'));
  assert.ok(!has('fill in the form'));
});

test('in Google Docs the cursor gets from the box for the name back into the text, or nothing is pasted', async (t) => {
  const r = await quiet(t, []);
  r.input.windows[0] = { id: 1, title: 'Plan - Google Docs - Google Chrome', exe: 'chrome', front: true };
  let box = 'Rename', stuck = false;
  r.uia.focused = async () => (box ? { name: box, type: EDIT } : { name: 'Document content', type: EDIT });
  const { combo } = r.input;
  // What stands there can be copied once it is selected, as in the real one.
  r.input.combo = async (k) => (await combo(k), (k.at(-1) === 'v' || k.at(-1) === 'right') && (r.input.selected = k.at(-1) === 'v' ? 'Hello' : ''), !stuck && k[0] === (/^Address/.test(box) ? 'f6' : 'esc') && (box = ''));
  await r.run('write Hello');
  assert.deepEqual(r.log.slice(0, 2), ['key esc', 'key ctrl+v']);
  Object.assign(r.log, { length: 0 });
  box = 'Address and search bar';
  await r.run('write Hello');
  assert.deepEqual(r.log.slice(0, 3), ['key esc', 'key f6', 'key ctrl+v']);
  [box, stuck] = ['Rename', true];
  r.log.length = 0;
  assert.match(await r.run('write Hello'), /not in the document/);
  assert.ok(!r.log.includes('key ctrl+v'));
});

test('stopped in the moment of a press, "carry on" presses each button exactly once', async (t) => {
  for (const after of [true, false]) {
    const times = [0, 0, 0, 0, 0, 0], r = await quiet(t, times.map((_, i) => el(BUTTON, `Key ${i + 1}`, 50 + i * 90, 50, { onClick: () => times[i]++ })));
    const { pressIn } = r.uia;
    let n = 0;
    r.uia.pressIn = async function (...a) {
      if (++n !== 3) return pressIn.apply(this, a);
      if (after) {
        const done = await pressIn.apply(this, a);
        r.talk.stopEverything();
        return done;
      }
      r.talk.stopEverything();
      return { needsMouse: true };
    };
    await r.run('repeat 6', 'press Key {n}', 'end');
    assert.equal(times.reduce((a, b) => a + b), after ? 3 : 2);
    await r.talk.submit('Carry on.');
    await r.idle();
    assert.deepEqual(times, [1, 1, 1, 1, 1, 1], after ? 'just after' : 'just before');
  }
});

test('Windows is told not to bring a window to the front for a press from the inside', () => {
  assert.equal(pretend.takesFocus, false);
});

test('what is still in its place is pressed without going through the whole page', () => {
  pretend.things = [el(BUTTON, 'Go 7', 200, 50), ...Array.from({ length: 50 }, (_, i) => el(BUTTON, `Row ${i}`, 600, 100 + i * 10))];
  pretend.did.length = 0;
  const target = { name: 'Go 7', type: BUTTON, x: 200, y: 50, w: 80, h: 24 }, was = pretend.searches;
  assert.equal(pretend.ask({ kind: 'press', hwnds: [1], target }).way, 'invoke');
  assert.equal(pretend.searches, was);
  // In a window behind it the place shows something else, so it is looked for.
  assert.equal(pretend.ask({ kind: 'press', hwnds: [5], target }).way, 'invoke');
  assert.equal(pretend.searches, was + 1);
  assert.deepEqual(pretend.did, ['invoke Go 7', 'invoke Go 7']);
});
