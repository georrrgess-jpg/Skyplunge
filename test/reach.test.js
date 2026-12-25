'use strict';
// With the keyboard to everything of Bob's that lies on the desktop, and back to where one was.
const test = require('node:test');
const assert = require('node:assert');
const { Reach } = require('../src/main/reach');

const press = (key, more = {}) => ({ type: 'keyDown', key, shift: false, control: false, alt: false, meta: false, ...more });

/** A desk with a bar that sees to its keyboard itself, two cards and a board. */
function desk() {
  const log = [], input = { on: 'word', foreground: () => input.on, focusOwn: (w) => (input.on = w.name), focusWindow: (id) => (input.on = id) };
  const reach = new Reach(input);
  const win = (name) => ({ name, gone: false, can: false, isDestroyed() { return this.gone; }, setFocusable(on) { this.can = on; }, setAlwaysOnTop() {} });
  const bar = { win: win('bar'), came: null }, card = win('card'), second = win('second'), board = win('board'), shown = new Set(['bar', 'card', 'board']);
  reach.add({ name: 'the bar', win: () => bar.win, shown: () => shown.has('bar'), before: (id) => (id ? (bar.came = id) : bar.came),
    take(on, { back = true } = {}) {
      if (on) return (bar.came = input.on), void (input.on = 'bar');
      if (back) input.on = bar.came;
      bar.came = null;
    } });
  for (const [name, w] of [['card', card], ['second', second], ['board', board]]) {
    reach.add({ name: `the ${name}`, win: () => w, shown: () => shown.has(name), away: () => log.push(`${name} away`), move: name === 'card' ? (x, y) => log.push([x, y]) : undefined });
  }
  return { reach, input, bar, card, second, board, shown, log, open: () => ((bar.came = 'word'), (input.on = 'bar')) };
}

test('F6 goes from the bar to each thing that can be seen and round again, and Shift F6 back', () => {
  const d = desk();
  d.open();
  assert.equal(d.reach.next(d.bar.win).name, 'the card');
  assert.ok(d.reach.key(d.bar.win, press('F6')));
  assert.deepEqual([d.input.on, d.card.can], ['card', true]);
  assert.ok(d.reach.key(d.card, press('F6')), 'the second card is not there, so it is passed over');
  assert.deepEqual([d.input.on, d.card.can, d.board.can], ['board', false, true], 'only one at a time can have the keyboard');
  d.reach.key(d.board, press('F6'));
  assert.equal(d.input.on, 'bar');
  d.reach.key(d.bar.win, press('F6', { shift: true }));
  assert.equal(d.input.on, 'board');
});

test('Escape puts a card away and gives the keyboard back to the program they came from, however far they went', () => {
  const d = desk();
  d.open();
  d.reach.key(d.bar.win, press('F6'));
  d.reach.key(d.card, press('F6'));
  assert.ok(d.reach.key(d.board, press('Escape')));
  assert.deepEqual([d.input.on, d.board.can, d.log], ['word', false, ['board away']]);
  assert.equal(d.reach.key(d.board, press('Escape')), false, 'it has the keyboard no more, so this one is not for it');
});

test('a card moves with Alt and the arrows, and a click elsewhere takes the keyboard from it', () => {
  const d = desk();
  assert.equal(d.reach.key(d.card, press('ArrowLeft', { alt: true })), false, 'not while the keyboard is elsewhere');
  d.open();
  d.reach.key(d.bar.win, press('F6'));
  d.reach.key(d.card, press('ArrowLeft', { alt: true }));
  d.reach.key(d.card, press('ArrowDown', { alt: true }));
  assert.deepEqual(d.log, [[-24, 0], [0, 24]]);
  d.input.on = 'excel';
  d.reach.lost(d.card);
  assert.deepEqual([d.input.on, d.card.can, d.reach.at], ['excel', false, null], 'and the keyboard is not fetched back');
});

test('with nothing else on the desktop F6 is left to the page', () => {
  const d = desk();
  d.shown.clear();
  d.shown.add('bar');
  d.open();
  assert.equal(d.reach.key(d.bar.win, press('F6')), false);
  assert.equal(d.reach.next(d.bar.win), null);
  for (const more of [{ control: true }, { meta: true }]) assert.equal(d.reach.key(d.bar.win, press('F6', more)), false);
});
