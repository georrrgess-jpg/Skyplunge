'use strict';
// Faults that were found once in how things are made, each kind with its twins: what may be read for a picture, how long a
// maker may hold Bob up, and whether what was made says what is true and what was asked for.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { gather } = require('../src/main/craft/pictures');
const gif = require('../src/main/craft/motion/gif');
const png = require('../src/main/craft/picture/png');
const { handsFor } = require('../src/main/craft/motion/make');
const facts = require('../src/main/critic/facts');
const critic = require('../src/main/critic');
const NOW = new Date(2026, 5, 1);
const what = (list) => list.map((f) => f.what).join(' | ');
const picture = (w, h, at) => { const data = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) data.set([(i + at * 9) % 256, (i * 3) % 256, at * 20, 255], i * 4); return png.encode({ w, h, data: Buffer.from(data) }); };

test('a picture is read only when they have named it, gave it, or it lies beside the source', async () => {
  const at = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-making-')), dir = path.join(at, 'job'), file = path.join(at, 'passport.png');
  fs.mkdirSync(dir);
  for (const f of [file, path.join(dir, 'own.png')]) fs.writeFileSync(f, picture(60, 40, 1));
  const asked = [], was = fs.existsSync;
  fs.existsSync = (p) => { asked.push(String(p)); return was(p); };
  try {
    const take = async (line, o = {}) => { const { got, tells } = await gather([{ line, w: 16, h: 9 }], { dir, ...o }); return { file: !!got[0] && !got[0].drawn, tells: tells.join(' ') }; };
    const no = await take(file);
    assert.equal(no.file, false);
    assert.match(no.tells, /haven’t given me passport\.png/);
    for (const far of ['\\\\server\\share\\fox.png', '//server/share/fox.png', 'file://server/share/fox.png', 'C:\\Users\\x\\scan.png']) assert.equal((await take(far)).file, false, far);
    assert.ok(!asked.some((p) => /server|scan|passport/.test(p)), 'nobody even looked whether it is there');
    assert.equal((await take(file, { known: `a report with ${file} in it` })).file, true);
    assert.equal((await take('photo1.png', { inputs: [{ name: 'photo1.png', path: file }] })).file, true);
    assert.equal((await take('own.png')).file, true);
  } finally { fs.existsSync = was; fs.rmSync(at, { recursive: true, force: true }); }
});

test('a GIF is written beside Bob: the same file, no long wait, and it ends when he is stopped', async () => {
  const some = Array.from({ length: 24 }, (_, i) => picture(480, 270, i));
  let longest = 0, last = performance.now();
  const beat = setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last - 5); last = now; }, 5);
  const file = await gif.beside(some, { fps: 12 });
  clearInterval(beat);
  const began = performance.now(), here = gif.encode(some.map((p) => png.decode(p)), { fps: 12 }), takes = performance.now() - began;
  assert.ok(file.equals(here));
  assert.ok(longest < Math.max(50, takes / 3), `he stood still for ${Math.round(longest)} ms, and the work takes ${Math.round(takes)}`);
  const stop = new AbortController(), going = gif.beside(some, { fps: 12, signal: stop.signal });
  setTimeout(() => stop.abort(), 20);
  await assert.rejects(going, /stopped/);
  await assert.rejects(gif.beside([Buffer.from('no picture')], {}));
});

test('a film is drawn by as many windows as the PC can carry', () => {
  const free = 16e9;
  assert.ok(handsFor({ cpus: 8, free }) > handsFor({ cpus: 4, free }));
  assert.ok(handsFor({ cpus: 4, free }) > handsFor({ cpus: 2, free }));
  assert.ok(handsFor({ cpus: 16, free, sparing: true }) <= 2);
  assert.equal(handsFor({ cpus: 16, free: 3e8 }), 1);
});

test('a number counts the same in words and in figures', () => {
  const same = [['thirty-five each', 35], ['thirty five', 35], ['sets at twelve fifty', 12.5], ['two hundred and thirty', 230], ['ninety-nine euros fifty', 99.5], ['nineteen ninety nine', 19.99], ['a fee of twelve hundred', 1200], ['seven point five percent', 7.5]];
  for (const [said, n] of same) assert.ok(facts.numbers(said).includes(n), `${said}: ${facts.numbers(said)}`);
  for (const [n, words, digits] of [[43.2, 'sixteen hours at forty-eight, ten percent off', '16 hours at 48, 10% off'], [691.2, 'sixteen hours at forty-eight, ten percent off', '16 hours at 48, 10% off'], [150, 'three lessons at fifty', '3 lessons at 50'], [35, 'half price, it was seventy', 'half price, it was 70'], [119, 'one hundred plus nineteen percent', '100 plus 19%']]) for (const t of [words, digits]) assert.ok(facts.follows(n, t), `${n} from ${t}`);
  for (const [n, t] of [[61, 'two at thirty-five'], [69.5, '16 hours at 48, 10% off'], [250, 'three lessons at fifty'], [89, 'an invoice for the Petrov family']]) assert.ok(!facts.follows(n, t), `${n} does not follow from ${t}`);
});

test('a price that was spoken is not called invented on an invoice, and one that nobody gave is', () => {
  const { build } = require('../src/main/craft/document/build');
  const check = (request, a, b) => {
    const source = `type: invoice\ntitle: Invoice [[number]]\ndate: 2 March 2026\n\nFor the Petrakis family.\n\n== items\n| Description | Quantity | Unit price\n| Guitar lesson | 3 | ${a}\n| Set of strings | 2 | ${b}\n`;
    return critic.measure({ kind: 'document', request, source, made: { doc: build(source, { options: {}, request, us: false }).doc }, ready: {} }).findings;
  };
  const words = 'an invoice for the Petrakis family: three lessons at thirty-five each and two sets of strings at twelve fifty', digits = 'an invoice for the Petrakis family: 3 lessons at 35 each and 2 sets of strings at 12.50';
  for (const r of [words, digits]) {
    assert.doesNotMatch(what(check(r, '35', '12.50')), /nobody gave/i, r);
    assert.match(what(check(r, '35', '14')), /Prices that nobody gave: 14/, r);
  }
  const off = [`${words}, ten percent off the lessons`, `${digits}, 10% off the lessons`];
  for (const r of off) { assert.doesNotMatch(what(check(r, '31.50', '12.50')), /nobody gave/i, r); assert.match(what(check(r, '33', '12.50')), /nobody gave/, r); }
});

test('what is false on a design, a paper or a deck is seen whatever it is', () => {
  const of = (kind, request, text) => what(facts.measure({ kind, request, now: NOW, source: kind === 'picture' ? '<svg/>' : text, made: kind === 'picture' ? { seen: [{ texts: [{ text }] }] } : {} }));
  for (const kind of ['picture', 'document', 'slides']) {
    assert.match(of(kind, 'an invitation for 13 June', 'Friday, 13 June 2026, at seven'), /13 June 2026 is a Saturday, not “Friday”/, kind);
    assert.match(of(kind, 'an invitation for Friday the thirteenth of June', 'Friday, 13 June 2026'), /they said Friday/, kind);
    assert.equal(of(kind, 'an invitation for 13 June', 'Saturday, 13 June 2026, at seven'), '', kind);
    assert.match(of(kind, 'about our band Kaltwasser', 'Kaltwaser live'), /“Kaltwasser”, and here it says “Kaltwaser”/, kind);
    assert.equal(of(kind, 'about our band Kaltwasser', 'Kaltwasser live'), '', kind);
  }
  assert.match(of('picture', 'a pie chart of my spending', 'Rent 45%\nFood 30%\nFun 25%\nSavings 12%'), /112 percent/);
  assert.equal(of('picture', 'a pie chart of my spending', 'Rent 45%\nFood 30%\nRest 25%'), '');
  assert.equal(of('slides', 'how our sales grew', 'North 40%\nSouth 50%\nWest 60%'), '');
  assert.match(what(facts.measure({ kind: 'picture', request: 'a gig poster, no guitars', source: '<draw of="two guitars">', made: { seen: [{ texts: [] }] } })), /wanted no guitars/);
  assert.equal(what(facts.measure({ kind: 'picture', request: 'a gig poster, no rush', source: '<draw of="a drum">', made: { seen: [{ texts: [] }] } })), '');
  const again = (request) => what(facts.measure({ kind: 'picture', request, known: 'a gig poster, no guitars', source: '<draw of="guitar">', made: { seen: [{ texts: [] }] } }));
  assert.match(again('in blue'), /no guitars/);
  assert.equal(again('all right, add one guitar'), '');
  // Their own slip is mentioned, and nothing is held up by it.
  assert.ok(!facts.measure({ kind: 'slides', request: 'darker', known: 'slides for Friday, 13 June 2026', source: 'Friday, 13 June 2026', now: NOW })[0].grave);
  // The critic asks it for every one of them.
  for (const kind of ['picture', 'document', 'slides', 'motion']) assert.match(what(critic.measure({ kind, request: 'about our band Kaltwasser', source: '# Kaltwaser live', made: kind === 'picture' ? { seen: [{ texts: [{ text: 'Kaltwaser live' }], w: 100, h: 100 }] } : {} }).findings), /Kaltwaser”/, kind);
});

test('names that are near to one another are not taken for slips', () => {
  for (const [r, t] of [['a card for Anna and Hanna', 'Anna and Hanna'], ['a poster for the Green Market', 'The Green Markets'], ['invite Marisa to Lake Garda', 'Marisa, Lago di Garda'], ['a talk about Marx', 'What Marxism wanted'], ['a flyer for the Meyers', 'The Meyer family'], ['a menu for Christmas', 'Christmas dinner']]) assert.deepEqual(facts.misspelt(r, t), [], r);
});

test('the first word of a wish, the thing itself and an ordinary word are no names', () => {
  // As the critic asks: what was said before stands in front of it, here nothing.
  const slips = (r, t) => facts.misspelt(`\n${r}`, t).map((x) => `${x.said}>${x.is}`).join();
  for (const [r, t] of [['Slides about street food in Vietnam', 'Meat | thin slices'], ['Cards for Spanish verbs', 'Carts and horses'], ['Story about a fox', 'The store was dark'], ['Poster for the cake sale', 'Posted by the school'], ['Report about sleep', 'Repost this'],
    ['Website for Rosa’s bakery', 'Rose water buns'], ['a poster for Rosa', 'rose water buns'], ['a leaflet on sleep for Carl', 'Card games at night keep you awake'], ['Essay about owls.\nStory about a fox', 'The store'], ['I need some Cards for my verbs', 'Carts'],
    ['Make A Poster For The Cake Sale In Ghent', 'Posted by us\nCare for cakes'], ['slides about Belgium', 'Belgian beer'], ['a card for Lena', 'Lend me your ears']]) assert.equal(slips(r, t), '', r);
  for (const [r, t, is] of [['a poster for Rosa’s bakery', 'Rose’s Bakery\nFresh bread daily', 'Rosa>Rose'], ['invite everyone to the Petrakis wedding', 'The Petrarkis wedding', 'Petrakis>Petrarkis'], ['a card for Jonas, he is nine', 'Happy birthday, dear Jones, from all of us', 'Jonas>Jones'],
    ['a website for the café Morgenrot', 'Morgenrott\nCoffee and cake', 'Morgenrot>Morgenrott'], ['certificate for Mirela Novak', 'Mirella Novak', 'Mirela>Mirella']]) assert.equal(slips(r, t), is, r);
});

test('shares are added up also when percent is said only once', () => {
  const { shares } = require('../src/main/critic/facts');
  assert.equal(shares('pie chart: 45 percent tea, 40 coffee, 30 water'), 115);
  assert.equal(shares('a pie: fifty percent rent, thirty food and thirty-five for travel'), 115);
  for (const text of ['pie chart: 45 percent tea, 40 coffee, 15 water', 'a pie with 60 percent yes, 40 no, 30 people were asked', 'a pie chart, 70 percent tea and 30 coffee, in 3 colours', 'bars: 45 percent tea, 40 coffee, 30 water']) assert.equal(shares(text), 0, text);
});
