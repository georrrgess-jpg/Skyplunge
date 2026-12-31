'use strict';
// Where the strip and the full view put things, how they move and what they are called, without any page.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { minute } = require('./deck-minute');

const code = import('../src/renderer/deck-logic.js');
const inside = (r, w) => r.x >= -0.01 && r.x + r.w <= w + 0.01;
const apart = (a, b) => a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;

test('a job has one colour wherever it is seen, and neighbours have different ones', async () => {
  const { hueOf, HUES, DEEP } = await code;
  assert.equal(hueOf('side-3'), hueOf('side-3'));
  for (const kind of ['a', 'side-']) for (let i = 1; i < 30; i++) assert.notEqual(hueOf(kind + i), hueOf(kind + (i + 1)));
  assert.equal(new Set(Array.from({ length: 8 }, (_, i) => hueOf(`a${i}`))).size, 8, 'eight questions, eight colours');
  assert.deepEqual(Object.keys(DEEP).sort(), [...HUES].sort(), 'each has one for the light look as well');
});

test('a spring takes a new goal with the speed it has, arrives, and then costs nothing', async () => {
  const { Spring } = await code, s = new Spring(0);
  s.to = 100;
  for (let i = 0; i < 6; i++) s.step(1 / 60);
  const at = s.at, v = s.v;
  assert.ok(at > 5 && at < 100 && v > 0);
  s.to = -50; // turned round on its way
  s.step(1 / 240);
  assert.ok(s.at > at, 'it goes on a little in the old direction instead of jumping');
  assert.ok(Math.abs(s.at - at) < 4);
  let n = 0;
  while (s.step(1 / 60)) assert.ok(++n < 240, 'it comes to rest within four seconds');
  assert.equal(s.at, -50);
  assert.equal(s.step(1 / 60), false);
  // A picture that comes late does not throw it across the screen.
  const late = new Spring(0);
  late.to = 100;
  late.step(3);
  assert.ok(late.at < 100 * 1.2);
  // Where pictures come seldom, it is there as soon as elsewhere, and does not crawl.
  const slow = new Spring(0), quick = new Spring(0);
  slow.to = quick.to = 100;
  for (let i = 0; i < 3; i++) slow.step(0.16);
  for (let i = 0; i < 29; i++) quick.step(1 / 60);
  assert.ok(Math.abs(slow.at - quick.at) < 2, `${slow.at} beside ${quick.at}`);
});

test('under the bar nothing leaves the window and nothing covers another, at any size of the words', async () => {
  const { layStrip } = await code;
  for (const k of [1, 1.25, 1.5, 2]) for (const w of [420, 620, 930]) for (let beads = 0; beads <= 7; beads++) for (let cards = 0; cards <= 6; cards++) for (const spread of [false, true]) {
    const room = { w, h: 460 }, at = layStrip({ beads, cards: Array.from({ length: cards }, (_, i) => ({ h: 120 + i * 14, pinned: i === 2 })), count: 2, spread, room, k }), what = JSON.stringify({ k, w, beads, cards, spread });
    for (const r of [...at.beads, ...at.cards]) assert.ok(inside({ x: r.x, w: r.w * (r.s || 1) }, w), what); // those behind are drawn a little smaller
    at.beads.forEach((a, i) => at.beads.slice(i + 1).forEach((b) => assert.ok(apart(a, b), what)));
    if (spread) at.cards.filter((c) => c.seen).forEach((a, i, all) => { all.slice(i + 1).forEach((b) => assert.ok(apart(a, b), what)); assert.ok(i === 0 || a.y + a.h <= room.h + 0.01, what); });
    assert.ok(at.cards.filter((c) => c.seen).length <= (spread ? cards : 6));
    if (cards) assert.equal(at.cards.filter((c) => c.behind).length, spread ? 0 : cards - (at.cards.filter((c) => !c.behind).length), what);
  }
});

test('with the list of his steps open a card comes before those that are at it, and none is cut off', async () => {
  const { layStrip } = await code;
  for (let h = 40; h < 500; h += 6) for (const beads of [0, 1, 3]) for (const spread of [false, true]) {
    const at = layStrip({ beads, cards: [{ h: 148 }, { h: 120 }], count: 1, spread, room: { w: 620, h } }), all = [...at.beads, ...at.cards].filter((r) => r.seen !== false && !r.behind);
    for (const r of all) assert.ok(r.y >= 0 && r.y + r.h <= Math.max(h, 46) + 0.01, JSON.stringify({ h, beads, spread, r }));
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(apart(a, b))));
    if (h >= 148) assert.equal(at.cards[0].seen, true, 'whoever has little room sees the answer');
    else assert.equal(at.beads.filter((b) => b.seen !== false).length, beads);
  }
});

test('held cards: the newest is in front, two look out below it, and a pinned one stands beside them', async () => {
  const { layStrip } = await code, room = { w: 640, h: 500 };
  const five = layStrip({ cards: Array(5).fill({ h: 130 }), room });
  assert.deepEqual(five.cards.map((c) => c.seen), [true, true, true, false, false]);
  assert.ok(five.cards[0].z > five.cards[1].z && five.cards[1].z > five.cards[2].z);
  assert.ok(five.cards[1].y + five.cards[1].h * five.cards[1].s > five.cards[0].y + five.cards[0].h);
  const pinned = layStrip({ cards: [{ h: 130 }, { h: 130, pinned: true }], room });
  assert.ok(apart(pinned.cards[0], pinned.cards[1]));
});

test('what hangs there keeps its words as long as there is room, and then only the one that is looked at', async () => {
  const { beadWidths } = await code;
  assert.ok(beadWidths(2, 590).every((w) => w > 190));
  const six = beadWidths(6, 590, { open: 2 });
  assert.equal(six.filter((w) => w > 100).length, 1);
  assert.ok(six[2] > 190);
  assert.ok(six.reduce((a, b) => a + b, 0) + 50 <= 590);
});

test('the whole minute: the large job leads, each thing is in one place, and what needs a yes is found', async () => {
  const { joined } = await code;
  for (let s = 0.2; s < 62; s += 0.4) {
    const m = minute(s, { at0: 0 }), all = joined({ ...m, main: 'job-1', began: [0], asks: s >= 26 && s < 33 ? { 'side-4': { question: 'May I?' } } : {}, now: s * 1000, since: 0 });
    const ids = [all.main, ...all.questions, ...all.beside, ...all.waits].filter(Boolean).map((t) => t.id);
    assert.equal(new Set(ids).size, ids.length, `twice at ${s}`);
    assert.equal(ids.length, new Set([...m.threads, ...m.jobs].map((t) => t.id)).size, `one is missing at ${s}`);
    assert.equal(all.main?.id, 'job-1');
    assert.equal(all.stages.length, s < 60 ? 7 : all.stages.length);
    if (s >= 26.1 && s < 32.9) assert.deepEqual(all.needs.map((t) => t.id), ['side-4']);
    if (s < 60) assert.equal(all.stages.filter((x) => x.state === 'now').length, 1);
  }
});

test('without a plan the line is made of what he has done, with its end left open', async () => {
  const { joined } = await code;
  const job = { id: 'job-1', title: 'A letter', state: 'working', step: 'Writes it', steps: ['Read the mail', 'Opened Word'], at: 1000 };
  const all = joined({ jobs: [job], main: 'job-1', now: 9000 });
  assert.deepEqual(all.stages.map((s) => [s.name, s.state]), [['Read the mail', 'done'], ['Opened Word', 'done'], ['Writes it', 'now']]);
  assert.equal(all.open, true);
  assert.ok(all.stages.at(-1).x < 1, 'there is a place for what comes next');
});

test('a question hangs from the moment at which it came', async () => {
  const { placeOnLine } = await code;
  const stages = [{ x: 0, at: 1000, state: 'done' }, { x: 0.5, at: 5000, state: 'now' }, { x: 1, at: 0, state: 'later' }];
  assert.equal(placeOnLine(stages, 500, 9000), 0);
  assert.equal(placeOnLine(stages, 3000, 9000), 0.25);
  assert.equal(placeOnLine(stages, 7000, 9000), 0.5, 'during the present stage it hangs from Bob himself');
});

test('on the sheet nothing covers another, and the line lies between questions and jobs', async () => {
  const { laySheet } = await code;
  const some = (n, h) => Array.from({ length: n }, (_, i) => ({ x: (i * 0.37) % 1, h: h + (i % 3) * 20, over: i % 2 === 0 }));
  let laid = 0;
  for (const [w, h] of [[1366, 560], [1536, 660], [1920, 860], [2560, 1200]]) for (const k of [1, 1.25, 1.5, 2]) for (let up = 0; up <= 7; up++) for (let low = 0; low <= 5; low++) {
    const at = laySheet({ w, h, line: 130 * k, n: 7, upper: some(up, 110 * k), lower: some(low, 130 * k), waits: low % 2 ? { w: 262 * k, h: 150 * k } : null, k });
    if (!at) continue; // then all of it stands one below the other
    laid++;
    const line = { ...at.line, h: 130 * k }, all = [...at.upper, ...at.lower, line, ...(at.waits ? [{ ...at.waits, w: 262 * k, h: 150 * k }] : [])];
    all.forEach((a, i) => { assert.ok(inside(a, w) && a.y >= -0.01 && a.y + a.h <= h + 0.01); all.slice(i + 1).forEach((b) => assert.ok(apart(a, b))); });
    assert.ok(at.upper.every((o) => o.y + o.h < line.y) && at.lower.every((o) => o.y > line.y + line.h));
  }
  assert.ok(laid > 200);
  assert.equal(laySheet({ w: 800, h: 900, line: 130 }), null, 'a narrow sheet is another matter');
});

test('those that have little room give way: first what is over, and never what needs an answer', async () => {
  const { shareRow } = await code;
  const w = shareRow([{ over: true }, { over: true }, {}, { w: 380, keep: true }], 900, { wide: 256, least: 214, small: 54, gap: 14 });
  assert.equal(w[0], 54);
  assert.equal(w[3], 380);
  assert.ok(w[2] >= 214);
  assert.ok(w.reduce((a, b) => a + b, 0) + 42 <= 900.5);
});

test('prices and times in everyday words', async () => {
  const { cents, priceOf, took, wordsOf } = await code;
  assert.deepEqual([cents(0), cents(0.002), cents(0.034), cents(1.5)], ['', 'Under 1¢', '3¢', '$1.50']);
  assert.equal(priceOf({ free: true }), 'Free');
  assert.equal(took({ started: 0, ended: 3200 }), '3 s');
  assert.equal(took({ started: 0, ended: 130000 }), '2 min');
  assert.equal(wordsOf({ state: 'failed', kind: 'answer', text: '' }), 'That didn’t work.');
});

test('a stage that he had to leave out is not ticked off, not even when all is over', async () => {
  const { stagesOf } = await import('../src/renderer/deck-logic.js');
  const plan = { steps: ['Name', 'Photo', 'Send it off'], at: 3, left: [2] };
  assert.deepEqual(stagesOf({ plan, t: { state: 'working' } }).map((x) => x.state), ['done', 'left', 'now']);
  assert.deepEqual(stagesOf({ plan, t: { state: 'done', ended: 5 } }).map((x) => x.state), ['done', 'left', 'done']);
});
