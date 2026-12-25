'use strict';
// Numbers on everything that can be pressed, the grid, holding and scrolling by voice: what is understood, where the labels
// go, and that the right thing is pressed, asked about first where it is risky, and found again when it has moved.
const test = require('node:test');
const assert = require('node:assert');
const { parse, holding, hands, things, place, part, middle } = require('../src/main/easier/numbers');
const { Outline } = require('../src/main/outline');
const { everyone } = require('./all-parts');

const NONE = { numbers: 0, grid: false }, SOME = { numbers: 30, grid: false }, GRID = { numbers: 0, grid: true };
const acts = (text, on) => parse(text, on)?.act;

test('numbers and the grid are asked for in many ways', () => {
  for (const s of ['show numbers', 'Show me the numbers.', 'number everything', 'show numbers everywhere', 'show numbers on the taskbar']) assert.strictEqual(acts(s, NONE), 'show', s);
  assert.strictEqual(parse('show numbers everywhere', NONE).where, 'everywhere');
  assert.strictEqual(parse('show numbers on the taskbar', NONE).where, 'taskbar');
  for (const s of ['show the grid', 'show grid', 'grid please']) assert.strictEqual(acts(s, NONE), 'grid', s);
  for (const s of ['hide the numbers', 'hide numbers']) assert.strictEqual(acts(s, SOME), 'hide', s);
});

test('a number presses only while numbers are to be seen', () => {
  for (const [s, n] of [['14', 14], ['press 14', 14], ['click fourteen', 14], ['number twenty two', 22]]) assert.deepStrictEqual([acts(s, SOME), parse(s, SOME).n], ['press', n], s);
  assert.strictEqual(parse('14', NONE), null);
  assert.strictEqual(acts('double click 3', SOME), 'double');
  assert.strictEqual(acts('right click 3', SOME), 'right');
  assert.deepStrictEqual({ ...parse('type hello world in 7', SOME) }, { act: 'type', text: 'hello world', n: 7 });
  assert.strictEqual(parse('drag 3 to 9', SOME).to, 9);
});

test('what only sounds like a number is something else', () => {
  for (const s of ['put milk on to', 'remind me at 3', 'what is 14 times 3', 'set a timer for 5 minutes', 'open the 2 files']) assert.strictEqual(parse(s, SOME), null, s);
});

test('in the grid a number goes closer, and a click is said by itself', () => {
  assert.strictEqual(acts('5', GRID), 'zoom');
  assert.strictEqual(acts('click', GRID), 'press');
  assert.strictEqual(acts('back', GRID), 'out');
  assert.strictEqual(acts('mark', GRID), 'mark');
  assert.strictEqual(acts('drop', GRID), 'drop');
  // The words Voice Access takes: "mark 5" picks up in that square, and "cancel" may name what it puts away.
  assert.deepStrictEqual(parse('mark 5', GRID), { act: 'mark', n: 5 });
  assert.strictEqual(parse('mark 12', GRID), null);
  for (const s of ['cancel grid', 'cancel the grid', 'dismiss the grid']) assert.strictEqual(acts(s, GRID), 'hide', s);
  for (const s of ['cancel numbers', 'cancel the numbers', 'dismiss numbers']) assert.strictEqual(acts(s, SOME), 'hide', s);
  assert.strictEqual(parse('cancel numbers', NONE), null);
  // More of them: "show window grid", "drag" to let go, "move mouse to 5", "double tap 5", "click 5 twice".
  assert.strictEqual(acts('show window grid', NONE), 'grid');
  assert.strictEqual(acts('drag', GRID), 'drop');
  assert.strictEqual(parse('drag', SOME), null);
  for (const [s, act] of [['move mouse to 5', 'point'], ['double tap 5', 'double'], ['click 5 twice', 'double'], ['tap on 5 twice', 'double']]) for (const on of [SOME, GRID]) assert.deepStrictEqual({ ...parse(s, on) }, { act, n: 5 }, s);
  assert.strictEqual(parse('click 12 twice', GRID), null);
  assert.strictEqual(parse('call mum twice', SOME), null);
  const box = { x: 0, y: 0, w: 900, h: 900 };
  assert.deepStrictEqual(part(box, 5), { x: 300, y: 300, w: 300, h: 300 });
  assert.deepStrictEqual(middle(part(part(box, 9), 1)), { x: 650, y: 650 });
});

test('holding, scrolling by itself and nudging the mouse', () => {
  assert.strictEqual(holding('press and hold shift')?.key?.toLowerCase(), 'shift');
  assert.strictEqual(holding('hold the mouse button for 3 seconds')?.s, 3);
  assert.strictEqual(holding('let go')?.act, 'letgo');
  assert.strictEqual(hands('start scrolling down', {})?.act, 'roll');
  const nudge = hands('move the mouse a bit left', {});
  assert.deepStrictEqual([nudge?.act, nudge?.way], ['nudge', 'left']);
  assert.strictEqual(hands('move the mouse to the save button', {}), null);
});

test('labels lie in the room, and never on each other', () => {
  const list = Array.from({ length: 60 }, (_, i) => ({ n: i + 1, x: 14 + (i % 10) * 38, y: 12 + Math.floor(i / 10) * 30, w: 24, h: 18 }));
  const out = place(list, { w: 400, h: 200 }, 14);
  assert.strictEqual(out.length, 60);
  for (const a of out) {
    assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= 400 && a.y + a.h <= 200, `label ${a.n} is outside`);
    for (const b of out) if (a.n < b.n) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `labels ${a.n} and ${b.n} lie on each other`);
  }
});

// --- on a pretend PC ---
const button = (name, x, y, more = {}) => ({ name, type: 50000, x, y, w: 60, h: 24, ...more });
async function bench(t, items) {
  const b = await everyone(t), done = [];
  b.items = items;
  b.uia.outline = async () => new Outline(b.items);
  Object.assign(b.input, {
    foreground: () => 2, windowInfo: () => ({ x: 0, y: 0, width: 1600, height: 1000 }), titleOf: () => 'Letter - Word', cursor: () => ({ x: 500, y: 500 }),
    click: async (x, y, how = {}) => void done.push(['click', x, y, how.button || 'left', how.count || 1]), glide: async (x, y) => void done.push(['glide', x, y]), type: async (text) => void done.push(['type', text]),
    drag: async (...at) => void done.push(['drag', ...at]), scroll: async (x, y, by) => void done.push(['scroll', by]), press: (key, down) => done.push([down ? 'down' : 'up', key]), button: (down) => done.push(['button', down]),
  });
  const signs = () => b.sent.filter((s) => /^signs:/.test(s.channel));
  return { ...b, done, signs, set: (list) => (b.items = list) };
}

test('"show numbers" and a number press what stands there', async (t) => {
  const b = await bench(t, [button('File', 100, 20), button('Bold', 300, 60), button('Italic', 400, 60)]);
  const r = await b.route('show numbers');
  assert.match(r.said, /^3 numbers\./);
  assert.strictEqual(b.ctx.parts.numbers.up.list.length, 3);
  await b.route('press 2');
  assert.deepStrictEqual(b.done, [['click', 300, 60, 'left', 1]]);
  assert.strictEqual(b.ctx.parts.numbers.up, null, 'the numbers go after one was pressed');
});

test('a button that has moved is pressed where it is now, and one that has gone is not pressed', async (t) => {
  const b = await bench(t, [button('File', 100, 20), button('Bullets', 300, 60)]);
  await b.route('show numbers');
  b.set([button('File', 100, 20), button('Bullets', 300, 460)]);
  await b.route('press 2');
  assert.deepStrictEqual(b.done, [['click', 300, 460, 'left', 1]]);
  await b.route('show numbers');
  b.set([button('File', 100, 20), button('Numbering', 700, 700)]);
  const r = await b.route('press 2');
  assert.strictEqual(b.done.length, 1, 'nothing else was pressed');
  assert.match(r.said, /moved|no longer/);
});

test('what is risky is asked about first, also by its number', async (t) => {
  const b = await bench(t, [button('Send', 100, 20), button('Bold', 300, 60)]);
  const asked = [];
  b.agent.askApproval = async (q) => (asked.push(q), { yes: false });
  await b.route('show numbers');
  await b.route('press 1');
  assert.strictEqual(asked.length, 1);
  assert.deepStrictEqual(b.done, []);
});

test('a window that says nothing about itself gets the grid', async (t) => {
  const b = await bench(t, []);
  const r = await b.route('show numbers');
  assert.match(r.said, /grid/);
  assert.strictEqual(b.ctx.parts.numbers.up.kind, 'grid');
  await b.route('1');
  await b.route('5');
  await b.route('click');
  assert.deepStrictEqual(b.done.at(-1).slice(0, 3), ['click', 320, 180]); // the middle of the middle of the first part
});

test('"mark 1" picks it up in that square, and "drop" lets it go where the grid stands then', async (t) => {
  const b = await bench(t, []);
  await b.route('show numbers');
  assert.match((await b.route('mark 1')).said, /Marked/);
  await b.route('9');
  await b.route('drop');
  assert.deepStrictEqual(b.done.at(-1), ['drag', 320, 180, 1600, 900]);
});

test('a number that is not there presses nothing and says how many there are', async (t) => {
  const b = await bench(t, [button('File', 100, 20)]);
  await b.route('show numbers');
  assert.match((await b.route('press 9')).said, /go up to 1/);
  assert.deepStrictEqual(b.done, []);
});

test('a key is held until "let go", and "stop" lets go too', async (t) => {
  const b = await bench(t, []);
  await b.route('press and hold shift');
  assert.strictEqual(b.done.at(-1)[0], 'down');
  await b.route('let go');
  assert.strictEqual(b.done.at(-1)[0], 'up');
  await b.route('start scrolling down');
  assert.ok(b.ctx.parts.numbers.inside.rolls());
  await b.route('stop');
  assert.ok(!b.ctx.parts.numbers.inside.rolls(), 'it still scrolls');
});
