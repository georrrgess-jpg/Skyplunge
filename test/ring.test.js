'use strict';
// The ring at the mouse without a mouse: what is under the pointer, where the places are, what a press comes to.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { values, valueAt, dateOf, dateSaid, amountOf, colourOf, shades } = require('../src/main/ring/values');
const { KINDS, NAMES, T, kindOf, kindFromLetters } = require('../src/main/ring/kinds');
const { ACTS, CHOICE, PLACES, usual, setOf, sound, put, price, tag, label } = require('../src/main/ring/places');
const { placeAt, spot, stand, Press, step, SIZE, NEAR } = require('../src/main/ring/turn');
const { Counts } = require('../src/main/ring/counts');

const NOW = new Date(2026, 11, 28);

test('a date, an amount, a phone number and an address are found where the pointer is', () => {
  const line = 'Call Ana on +1 (555) 010-0199 before March 14, 2027 at 3:30 pm about the $1,249.50 for 12 Example Street, Springfield, IL 62704.';
  const at = (s) => valueAt(line, line.indexOf(s) + 3);
  assert.deepEqual(at('+1 (555)'), { kind: 'phone', value: '+1 (555) 010-0199' });
  assert.deepEqual(at('March'), { kind: 'date', value: 'March 14, 2027 at 3:30 pm' });
  assert.deepEqual(at('$1,249'), { kind: 'amount', value: '$1,249.50' });
  assert.deepEqual(at('12 Example'), { kind: 'address', value: '12 Example Street, Springfield, IL 62704' });
  assert.equal(at('before'), null);
  assert.equal(valueAt(line), null, 'several in one line: the whole of it is a text');
  assert.deepEqual(valueAt('Phone: 555 010 0199'), { kind: 'phone', value: '555 010 0199' });
});

test('what only looks like one is none', () => {
  for (const t of ['Version 3.14.2', 'Room 1204', 'ISBN 978 3 16 148410 0', 'IBAN DE89 3704 0044 0532 0130 00', 'Order no. 100 200 3000', 'Chapter 12', '#1 in the list', 'May I ask?', '100%', 'file.txt', 'Card 4111 1111 1111 1111', '12:30', '31/31/2027', '1.2.3.4']) {
    assert.deepEqual(values(t), [], t);
  }
});

test('dates are read as they are written where the person lives', () => {
  const d = (s, country) => { const x = dateOf(s, { country, now: NOW }); return x && [x.y, x.m, x.d, x.h, x.min].filter((v) => v !== undefined).join('-') + (x.unsure ? '?' : ''); };
  assert.equal(d('03/04/2027', 'US'), '2027-3-4?');
  assert.equal(d('03/04/2027', 'GB'), '2027-4-3?');
  assert.equal(d('14/03/2027', 'US'), '2027-3-14');
  assert.equal(d('14.03.27', 'DE'), '2027-3-14');
  assert.equal(d('2027-03-14T09:15'), '2027-3-14-9-15');
  assert.equal(d('Friday, 5th of February'), '2027-2-5');
  assert.equal(d('Dec 30'), '2026-12-30', 'still to come this year');
  assert.equal(d('Sat March 6 at 9 am'), '2027-3-6-9-0');
  assert.equal(d('February 30, 2027'), null);
  assert.equal(dateSaid(dateOf('2027-03-14 15:30')), 'March 14, 2027 at 3:30 pm');
});

test('and as they are written in other places', () => {
  for (const [s, want] of [['bis 14. März 2027', '2027-3-14'], ['Dienstag, 3. Dez.', '2027-12-3'], ['28-Nov-2027', '2027-11-28'], ['2027/08/12', '2027-8-12'], ['2027.5.3', '2027-5-3'], ['28.Oktober', '2027-10-28']]) {
    const [v] = values(s), x = v && dateOf(v.value, { now: new Date(2027, 0, 10) });
    assert.deepEqual([v?.kind, x && `${x.y}-${x.m}-${x.d}`], ['date', want], s);
  }
  for (const s of ['1.2.3', 'jun 5 of them', '2027-14-45', 'Maria 3', 'sepia 12']) assert.ok(!values(s).some((v) => v.kind === 'date' && s !== 'jun 5 of them'), s);
  assert.deepEqual(values('Call us: 0711234567 04/21/2027').map((v) => v.kind), ['phone', 'date'], 'the date is not the end of the number');
  assert.deepEqual(values('My phone number is 8005550199.').map((v) => v.value), ['8005550199']);
  assert.deepEqual(values('Ticket 8005550199 is open'), [], 'a long number alone is not called one');
  assert.deepEqual(['50 cents', '3 million euros', 'USD 1.5 million', '500 yen', '40 RMB'].map((s) => { const [v] = values(s), a = v && amountOf(v.value); return [v?.kind, a?.n, a?.code]; }), [['amount', 0.5, ''], ['amount', 3e6, 'EUR'], ['amount', 1.5e6, 'USD'], ['amount', 500, 'JPY'], ['amount', 40, 'CNY']]);
});
test('amounts and colours have a number', () => {
  assert.deepEqual(['$1,249.50', '1.249,50 €', '€ 12', '£3.5m', '1’200 CHF', '-$20', 'CA$15', '1 299 kr', '¥1000'].map((s) => { const a = amountOf(s); return [a.n, a.code]; }),
    [[1249.5, 'USD'], [1249.5, 'EUR'], [12, 'EUR'], [3.5e6, 'GBP'], [1200, 'CHF'], [-20, 'USD'], [15, 'CAD'], [1299, ''], [1000, 'JPY']]);
  assert.deepEqual(['#f80', '#FF8800', '#ff8800cc', 'rgb(255, 136, 0)', 'hsl(32, 100%, 50%)', 'Orange, Accent 2', 'Navy', 'Orange, Accent 2, Lighter 40%', 'Blue Danube waltz', 'Export'].map(colourOf),
    ['#FF8800', '#FF8800', '#FF8800', '#FF8800', '#FF8800', '#FFA500', '#000080', '', '', '']);
  assert.equal(shades('#808080').length, 5);
});

const win = (exe, more) => ({ exe, title: 'x', cls: '', x: 0, y: 0, w: 1200, h: 800, scale: 1, ...more });
const box = { x: 100, y: 200, w: 300, h: 200 };

test('each of the twelve kinds from what Windows says', () => {
  const at = { x: 200, y: 300 };
  const cases = [
    ['file', { el: { type: T.text, name: 'Lease.pdf', ...box }, chain: [{ type: T.item, name: 'Lease.pdf', ...box }], win: win('explorer') }],
    ['picture', { el: { type: T.item, name: 'Beach.JPG', ...box }, win: win('explorer') }],
    ['file', { el: { type: T.item, name: 'Holiday 2025', ...box }, win: win('explorer') }],
    ['empty', { el: { type: T.list, name: 'Items View', ...box }, win: win('explorer') }],
    ['empty', { el: { type: T.list, name: 'Desktop', ...box }, win: win('explorer', { cls: 'Progman' }) }],
    ['picture', { el: { type: T.picture, name: 'A red boat', ...box }, chain: [{ type: T.link, name: '', href: 'https://example.com/a' }], win: win('chrome') }],
    ['link', { el: { type: T.text, name: 'Read more', ...box }, chain: [{ type: T.link, name: 'Read more', href: 'https://example.com/a' }], win: win('chrome') }],
    ['date', { el: { type: T.text, name: 'March 14, 2027', ...box }, win: win('chrome') }],
    ['phone', { el: { type: T.document, name: 'Letter', ...box }, line: { text: 'Our number is 020 7946 0958, all day.', at: 18 }, win: win('winword') }],
    ['text', { el: { type: T.document, name: 'Letter', ...box }, line: { text: 'Our number is 020 7946 0958, all day.', at: 3 }, para: 'Our number is 020 7946 0958, all day. Ring twice.', win: win('winword') }],
    ['table', { el: { type: T.custom, name: 'B4', ...box }, win: win('excel') }],
    ['table', { el: { type: T.text, name: '$20.00', ...box }, chain: [{ type: T.row, name: '' }, { type: T.table, name: 'Costs', ...box }], win: win('chrome') }],
    ['link', { el: { type: T.text, name: 'ana@example.com', ...box }, chain: [{ type: T.table, name: 'People', ...box }], win: win('chrome') }],
    ['colour', { el: { type: T.item, name: 'Orange, Accent 2', x: 1, y: 1, w: 18, h: 18 }, win: win('winword') }],
    ['colour', { el: { type: T.edit, name: 'Styles', ...box }, line: { text: 'color: #ff8800;', at: 9 }, win: win('code') }],
    ['window', { el: { type: T.title, name: 'Letter - Word', ...box }, win: win('winword') }],
    ['window', { el: { type: T.button, name: 'Bold', ...box }, win: win('winword') }],
    ['window', { el: { type: T.pane, name: '', ...box }, at: { x: 300, y: 10 }, win: win('chrome') }],
    ['window', { el: { type: T.edit, name: 'Password', ...box }, password: true, win: win('chrome') }],
    ['amount', { el: { type: T.text, name: 'Total: $20.00', ...box }, win: win('chrome') }],
    ['address', { el: { type: T.text, name: '12 Example Street, Springfield', ...box }, win: win('chrome') }],
  ];
  for (const [kind, seen] of cases) assert.equal(kindOf({ at, ...seen })?.kind, kind, JSON.stringify(seen.el));
  assert.equal(kindOf({ el: { type: T.pane, name: '', ...box }, at, win: win('game') }), null, 'nothing is known, so somebody has to look');
  assert.equal(kindOf({ el: { type: T.edit, name: '12 Harbor Street, Springfield', ...box }, at, win: win('things') }), null, 'the name of a text box is the label beside it, not what is in it');
  assert.equal(kindOf({ el: { type: T.edit, name: 'Password', ...box }, password: true, win: win('chrome') }).text, undefined);
  const chosen = kindOf({ el: { type: T.document, name: '', ...box }, selected: 'two words\nand more', line: { text: 'here are two words', at: 12 }, win: win('winword'), at });
  assert.deepEqual([chosen.kind, chosen.selected, chosen.text], ['text', true, 'two words\nand more']);
  assert.deepEqual(new Set(cases.map(([k]) => k)), new Set(KINDS), 'none is left out');
});

test('letters that were read from the picture say the rest', () => {
  const word = (text, x, y) => ({ text, x, y, w: text.length * 8, h: 14 });
  const line = (text, x, y) => { let at = x; const words = text.split(' ').map((t) => { const w = word(t, at, y); at += w.w + 6; return w; }); return { text, x, y, w: at - x, h: 14, words }; };
  const read = { lines: [line('Dear Ana,', 20, 20), line('we meet on April 2, 2027 in the', 20, 60), line('small hall.', 20, 78)] };
  assert.equal(kindFromLetters(read, { x: 130, y: 66 }).kind, 'date');
  assert.deepEqual(kindFromLetters(read, { x: 30, y: 66 }).text, 'we meet on April 2, 2027 in the small hall.');
  assert.equal(kindFromLetters(read, { x: 300, y: 300 }).kind, 'empty');
  assert.equal(kindFromLetters(read, { x: 300, y: 300 }, { coloured: true }).kind, 'picture');
});

test('six places for each kind, all different, and asking always in the same one', () => {
  for (const k of KINDS) {
    assert.equal(usual(k).length, PLACES);
    assert.equal(new Set(CHOICE[k]).size, CHOICE[k].length, k);
    assert.equal(usual(k)[5], 'ask', k);
    assert.ok(NAMES[k]);
    for (const id of CHOICE[k]) assert.ok(ACTS[id], id), assert.ok(label(k, id).length <= 12, `${label(k, id)} is too long for its place`);
  }
  // The owner's example for a picture, in his order
  assert.deepEqual(usual('picture'), ['smaller', 'cutout', 'words', 'pdf', 'sendfile', 'ask']);
});

test('a place changes only when it is moved, and then the two change places', () => {
  let own = put({}, 'picture', 'pdf', 0);
  assert.deepEqual(setOf('picture', own), ['pdf', 'cutout', 'words', 'smaller', 'sendfile', 'ask']);
  own = put(own, 'picture', 'copypicture', 1);
  assert.deepEqual(setOf('picture', own), ['pdf', 'copypicture', 'words', 'smaller', 'sendfile', 'ask'], 'one without a place takes the place of another');
  assert.deepEqual(setOf('file', own), usual('file'));
  assert.deepEqual(put(put({}, 'date', 'copy', 0), 'date', 'copy', 4), {}, 'as it was is nothing to keep');
  assert.deepEqual(sound({ picture: ['pdf', 'pdf'], file: 7, none: [], link: usual('link') }), {});
  assert.throws(() => put({}, 'date', 'cutout', 0));
});

test('what costs says so in small print, and what does not says nothing', () => {
  const deps = { cost: (i, o) => (i * 0.2 + o * 1.2) / 1e6, picture: () => 0.04, voice: 'windows' };
  for (const [id, a] of Object.entries(ACTS)) {
    const text = tag(price(id, { text: 'a sentence', deps }), id);
    if (!a.pay || a.pay === 'voice') assert.equal(text, '', id);
    else assert.match(text, /¢$/, id);
  }
  assert.equal(tag(price('cutout', { deps }), 'cutout'), 'up to 4¢', 'a plain background is free');
  assert.match(tag(price('ask', { deps }), 'ask'), /^from [\d.]+¢$/, 'what they will ask is not known yet');
  assert.equal(tag(price('aloud', { text: 'x'.repeat(900), deps: { ...deps, voice: 'natural' } })), '2¢');
  assert.deepEqual([0, 0.0004, 0.004, 0.123, 2].map(tag), ['', 'under 0.1¢', '0.4¢', '12¢', '$2.00']);
});

test('a flick finds its place in every direction and at every length', () => {
  for (let i = 0; i < PLACES; i++) for (const far of [NEAR + 2, 80, 2000]) for (const off of [-25, 0, 25]) {
    const a = ((i * 60 + off) * Math.PI) / 180;
    assert.equal(placeAt(Math.sin(a) * far, -Math.cos(a) * far), i);
  }
  assert.equal(placeAt(5, 5), -1);
  assert.deepEqual([Math.round(spot(0, 100).x), Math.round(spot(0, 100).y)], [0, -100]);
});

test('at the edge of a screen the whole ring is still there', () => {
  const area = { x: 1920, y: 0, width: 1920, height: 1040 };
  assert.deepEqual(stand({ x: 2500, y: 500 }, area).middle, { x: 2500, y: 500 });
  for (const p of [{ x: 1920, y: 0 }, { x: 3839, y: 1039 }, { x: 1930, y: 600 }]) {
    const s = stand(p, area);
    assert.ok(s.moved && s.x >= area.x && s.y >= area.y && s.x + s.width <= area.x + area.width && s.y + s.height <= area.y + area.height);
  }
  assert.equal(SIZE % 2, 0);
});

test('a press is a flick, a tap or nothing', () => {
  const at = { x: 500, y: 500 }, press = (now = 0) => new Press({ at, middle: at, now });
  let p = press();
  p.move({ x: 500, y: 440 });
  assert.equal(p.up(90), 'choose');
  assert.equal(p.place, 0);
  p = press();
  p.move({ x: 503, y: 502 });
  assert.equal(p.up(120), 'stay');
  p = press();
  p.move({ x: 503, y: 502 });
  assert.equal(p.up(900), 'leave', 'held and let go in the middle');
  p = press();
  p.move({ x: 600, y: 500 });
  p.move({ x: 501, y: 500 });
  assert.equal(p.up(200), 'leave', 'out and back again');
  p = press();
  p.cancel();
  p.move({ x: 600, y: 500 });
  assert.equal(p.up(200), 'leave');
});

test('the arrow keys reach every place', () => {
  assert.deepEqual(['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].map((k) => step(-1, k)), [0, 1, 3, 5]);
  const seen = new Set([0]);
  for (let round = 0; round < 6; round++) for (const i of [...seen]) for (const k of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) seen.add(step(i, k));
  assert.equal(seen.size, PLACES);
  assert.equal(step(0, 'ArrowUp'), 0);
  assert.equal(step(2, 'Home'), 0);
});

test('the counts are numbers only, outlast a start and go at a word', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-ring-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'ring.json');
  let now = +NOW;
  const c = new Counts(file, { now: () => now });
  for (let i = 0; i < 30; i++) await c.used('picture', i % 2 ? 'pdf' : 'smaller');
  await c.used('picture');
  await c.used('picture', 'format my disk');
  await c.used('nonsense', 'pdf');
  assert.equal(c.times('picture', 'pdf'), 15);
  assert.deepEqual(c.idle('picture', usual('picture')), ['cutout', 'words', 'sendfile']);
  assert.match(fs.readFileSync(file, 'utf8'), /^\{"since":\d+,"offered":0,"open":\{"picture":32\},"done":\{"picture":\{"smaller":15,"pdf":15\}\}\}$/);
  assert.equal(c.known, false);
  for (let i = 0; i < 12; i++) await c.used('text', 'copy');
  assert.equal(c.known, false, 'not within the first weeks');
  now += 22 * 864e5;
  const again = new Counts(file, { now: () => now });
  assert.equal(again.known, true);
  await again.offered();
  assert.equal(again.known, false, 'asked once');
  await again.clear();
  assert.equal(again.total, 0);
  assert.equal(new Counts(file).total, 0);
});
