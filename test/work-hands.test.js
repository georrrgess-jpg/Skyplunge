'use strict';
// Small buttons, moving lists and several things marked at once: the hand goes to what is called so, and nowhere else.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { world } = require('./precise-world');
const { el, KINDS } = require('./aim-rig');
const { hands } = require('./hands-world');
const { pretend } = require('./pretend-uia');
const { placeOf } = require('../src/main/slider');
const { pick } = require('../src/main/outline');

const { BUTTON, EDIT, ITEM, WORDS, GROUP, ROW } = KINDS;
const but = (name, x, y, more) => el(BUTTON, name, x, y, { key: name, ...more }), words = (name, x, y, more) => el(WORDS, name, x, y, { w: 160, h: 20, ...more });
const play = async (t, wish, lines, scene, before) => {
  const r = await world(t, { wish, lines, scene });
  hands(r);
  r.over = [];
  const glide = r.input.glide;
  r.input.glide = async (x, y, ...more) => (r.over.push(pretend.at(x, y)?.name), glide(x, y, ...more));
  before?.(r);
  await r.run();
  return r;
};
const told = (r) => r.requests.slice(1).map((q) => JSON.stringify(q.input)).join('\n');

const chat = (type, says) => () => ({
  exe: 'ms-teams',
  things: [...says.map((s, i) => el(type, s, 900, 300 + i * 90, { w: 900, h: 80, key: s, rolls: true, nofile: true })), el(EDIT, 'Type a message', 900, 980, { w: 900, h: 40, value: '' }), but('Send', 1380, 980, { w: 40 })],
  meanwhile: (r) => r.things.filter((e) => e.rolls).forEach((e) => (e.y -= 90)),
});
const SAYS = ['Room is booked for ten by Devi', 'I can bring the cake! by Tom', 'Who has a projector? by Devi', 'Not me sorry by Lena'];

for (const [kind, type] of [['entries', ITEM], ['plain words', WORDS], ['groups', GROUP], ['rows', ROW]]) {
  test(`a list that has moved on, its messages are ${kind}: pointer and click go to the message of that name`, async (t) => {
    for (const op of ['move', 'click', 'right']) {
      const r = await play(t, 'like what Tom wrote', (w) => [`${op} ${w.toShot(900, 390)} I can bring the cake! by Tom`], chat(type, SAYS));
      if (op === 'move') assert.equal(r.over.at(-1), SAYS[1], op);
      else assert.ok(r.log.some((l) => l.includes(SAYS[1])) && !r.log.some((l) => /projector/.test(l)), `${op}: ${r.log}`);
    }
    const r = await play(t, 'like what Tom wrote', ['move I can bring the cake!'], chat(type, SAYS));
    assert.equal(r.over.at(-1), SAYS[1], 'by its name alone');
  });
}

const basket = () => {
  const n = { 'Oat milk': 1, Eggs: 2, Bread: 1 };
  return { exe: 'chrome', things: Object.keys(n).flatMap((name, i) => [words(name, 400, 300 + i * 60), but('−', 860, 300 + i * 60, { w: 24, h: 24, key: `- ${name}` }), words(String(n[name]), 900, 300 + i * 60, { w: 30 }), but('+', 940, 300 + i * 60, { w: 24, h: 24, key: `+ ${name}` })]) };
};
test('plus and minus are more and less, in the row that was named', async (t) => {
  for (const [line, hit] of [
    ['press plus in Eggs', '+ Eggs'], ['press Increase in Eggs', '+ Eggs'], ['press plus | + in Bread', '+ Bread'], ['press minus in Eggs', '- Eggs'], ['press Decrease in Oat milk', '- Oat milk'],
  ]) assert.deepEqual((await play(t, 'change the basket', [line], basket)).hits, [hit], line);
  for (const label of ['plus', 'increase eggs', '+ button for Eggs', 'one more Eggs', '+ Eggs']) assert.deepEqual((await play(t, 'one more', (w) => [`click ${w.toShot(940, 360)} ${label}`], basket)).hits, ['+ Eggs'], label);
});

const mail = () => {
  const tag = (name, x) => {
    const of = but(name, x, 200, { w: 150, h: 26, key: `name ${name}` });
    return [of, but('Remove', x + 64, 200, { w: 14, h: 14, key: `x ${name}`, in: of })];
  };
  return { exe: 'outlook', things: [...['Ann Berg', 'Ann Bergmann', 'Milo Feld'].flatMap((n, i) => tag(n, 320 + i * 170)), el(EDIT, 'Subject', 500, 330, { w: 500, value: 'Rota' })] };
};
test('the X of a name takes out that name, and needs no question while the mail has not gone', async (t) => {
  for (const line of ['press Remove in Ann Berg', 'press Remove Ann Berg', (w) => `click ${w.toShot(384, 200)} x of Ann Berg`, (w) => `click ${w.toShot(387, 200)} Remove Ann Berg`]) {
    const r = await play(t, 'take Ann Berg out', (w) => [typeof line === 'string' ? line : line(w)], mail);
    assert.deepEqual([r.hits, r.questions.length], [['x Ann Berg'], 0], String(line));
  }
  const list = () => ({ exe: 'chrome', things: ['Plan', 'Notes'].flatMap((n, i) => [el(ROW, n, 700, 200 + i * 50, { w: 1200, h: 44, key: n }), but('Delete', 1200, 200 + i * 50, { w: 20, h: 20, key: `x ${n}` })]) });
  const r = await play(t, 'remove the plan', ['press Delete in Plan'], list);
  assert.match(r.questions[0]?.question || '', /Delete.*Plan/, 'a row of a list is no tag: that one is asked, and which one');
});

const files = (names, on) => () => ({
  exe: 'explorer',
  things: names.map((n, i) => Object.defineProperty(el(ITEM, n, 600, 200 + i * 30, { w: 500, h: 24, key: n, marked: on.includes(n) }), 'selected', { get() { return !!this.marked; }, enumerable: true })),
});
const FOUR = ['a.pdf', 'b.pdf', 'c.pdf', 'd.pdf'];
test('marking several lets go of what was marked before, and the question before deleting names them', async (t) => {
  const r = await play(t, 'mark b and c, then delete them', ['click b.pdf | c.pdf +ctrl', 'key delete'], files(FOUR, ['a.pdf']));
  assert.deepEqual(r.marked(), ['b.pdf', 'c.pdf']);
  assert.match(r.questions[0].question, /^Delete 2 files: “b\.pdf” and “c\.pdf”\?$/);
  const own = await play(t, 'mark a, b and c', ['press a.pdf', 'click b.pdf | c.pdf +ctrl'], files(FOUR, ['d.pdf']));
  assert.deepEqual(own.marked(), ['a.pdf', 'b.pdf', 'c.pdf'], 'what he has marked himself stays');
  const more = await play(t, 'and c and d too', ['click c.pdf | d.pdf +ctrl'], files(FOUR, ['a.pdf']));
  assert.deepEqual(more.marked(), ['a.pdf', 'c.pdf', 'd.pdf']);
  assert.match(told(more), /Also marked, from before: “a\.pdf”/);
});

test('a percentage goes by what the slider itself counts in', () => {
  const at = (text, name, min, max, value = min) => placeOf(text, { value, min, max }, name);
  assert.equal(at('50%', 'Zoom', 10, 500), 50);
  assert.equal(at('150%', 'Zoom', 10, 500), 150);
  assert.equal(at('+10%', 'Zoom', 10, 500, 100), 110);
  assert.equal(at('150%', 'Page zoom', 0.5, 3), 1.5);
  assert.equal(at('50%', 'Opacity', 0, 255), 127.5);
  assert.equal(at('50%', 'Volume', 0, 1), 0.5);
  assert.equal(at('30%', 'Price', 0, 400), 120);
  assert.deepEqual(at('50%', 'Speed', 10, 500), { either: [50, 255] }, 'nobody can say which, so nothing is moved');
});

test('a file said without its ending is that file, and a question only when two differ in the ending', () => {
  const list = (...names) => names.map((name, i) => ({ id: i + 1, type: ITEM, name, x: 100, y: i * 30, w: 200, h: 20 }));
  assert.equal(pick(list('budget.xlsx', 'budget-old.xlsx', 'budget plan.docx'), ['budget']).item.name, 'budget.xlsx');
  assert.equal(pick(list('budget.xlsx', 'budget.pdf', 'budget-old.xlsx'), ['budget']).many.length, 2);
});

test('the search of the page is not the address bar', () => {
  const bar = { id: 1, type: EDIT, name: 'Address and search bar', x: 500, y: 40, w: 800, h: 30 }, own = { id: 2, type: EDIT, name: 'What are you looking for?', x: 500, y: 200, w: 500, h: 40 };
  assert.equal(pick([bar, own], ['Search']).item, own);
  assert.equal(pick([bar, own], ['Address bar'])?.item, bar);
});
