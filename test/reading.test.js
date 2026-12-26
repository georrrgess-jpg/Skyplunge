'use strict';
// What comes before and after the reader of pictures: hard pictures made easy, the shape of a page, mix-ups that the
// context proves, one thing out of a text, and what Bob says about what he could not read. How well a real reader does
// with it is measured by reading-bench.js here and by windows-reading.js on Windows.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { PICTURES, perfect, flat, score } = require('./reading-pictures');
const { page, reader } = require('./pretend-scan');
const { layout } = require('../src/main/ocr/layout');
const { mend: put } = require('../src/main/ocr/mend');
const { decode, encode, fromRaw } = require('../src/main/ocr/pixels');
const { look, mend, back, upright, missed, clipped, solid } = require('../src/main/ocr/improve');
const careful = require('../src/main/ocr/careful');
const { find, table, nth, html } = require('../src/main/ocr/find');
const { part } = require('../src/main/ocr/phrases');
const { OcrSkill } = require('../src/main/ocr/skill');
const { Recogniser, parse, pipeOf } = require('../src/main/ocr/recogniser');

test.after(() => careful.end());

test('every kind of page keeps its shape: paragraphs, columns, tables with empty and long cells, forms, lists, windows', () => {
  assert.ok(PICTURES.length >= 40);
  for (const p of PICTURES) for (const joined of [true, false]) assert.equal(flat(layout(perfect(p, { joined })).text), flat(p.truth), `${p.name}, ${joined ? 'told line by line over the columns' : 'told piece by piece'}`);
});

test('a box that came out too tall keeps its row, and the dots of a list are dots whatever they were read as', () => {
  const p = perfect(PICTURES.find((q) => q.name === 'form')), truth = PICTURES.find((q) => q.name === 'form').truth;
  Object.assign(p.lines[2][0], { h: p.lines[2][0].h * 1.5 });
  assert.equal(flat(layout(p).text), flat(truth));
  assert.equal(layout(page([['« Bring a coat', 60, 60], ['e Something to eat', 60, 90], ['* A ticket', 60, 120]])).text, '• Bring a coat\n\n• Something to eat\n\n• A ticket');
  assert.equal(layout(page([['© Harbour Tools', 60, 60]])).text, '© Harbour Tools');
});

test('a page of short pieces that lies crooked is a table all the same', () => {
  const p = PICTURES.find((q) => q.name === 'timetable');
  for (const tilt of [-11, -3, 6, 14]) assert.equal(flat(layout(perfect({ ...p, tilt }, { joined: false })).text), flat(p.truth), `${tilt} degrees`);
});

test('mix-ups are put right where the context proves it, and only there', () => {
  const is = {
    'Total $l2.5O': 'Total $12.50', 'Total\t16. 43': 'Total\t16.43', '€l,2O4.5O': '€1,204.50', 'Due O3/02/2O24 at 1O:30': 'Due 03/02/2024 at 10:30', 'since 2O19.': 'since 2019.', '(l5%)': '(15%)',
    'l have a question': 'I have a question', "l'm here": "I'm here", 'the rnost of the arnount': 'the most of the amount', 'the h0tel, a hotel': 'the hotel, a hotel', 'fr0m n0t': 'from not',
    'anna@example.corn': 'anna@example.com', 'name@grnail.com': 'name@gmail.com', 'Mail: anna@ example.com': 'Mail: anna@example.com', 'anna©example. com': 'anna@example.com',
    'IBAN: DE89 37O4 0044 0532 0l30 00': 'IBAN: DE89 3704 0044 0532 0130 00', 'GB82 WEST l234 5698 7654 32': 'GB82 WEST 1234 5698 7654 32', '4111 1111 1l11 1111': '4111 1111 1111 1111', '+49 3O 1234 5678': '+49 30 1234 5678',
  };
  for (const [was, right] of Object.entries(is)) assert.equal(put(was).text, right, was);
  for (const same of ['2.5l of milk, 10B, 5S, B2, SO2, H2O', 'A-1O1', 'passw0rd', 'modern corn in a barn, burn it', 'at 1 am', '0x8007O070', 'we meet @ example.com', 'an O and an l', 'DE89 3704 0044 0532 O13O 01', 'l0 l1 O0']) assert.equal(put(same).text, same, same);
  assert.deepEqual(put('IBAN: DE89 3704 0044 0532 0130 01').doubts, ['DE89 3704 0044 0532 0130 01']);
  assert.deepEqual(put('IBAN: DE89 3704 0044 0532 0130 00').doubts, []);
});

// --- pictures. Pretended letters are enough to see what becomes of them: dark blocks of the size and rhythm of a text.
function sheet({ w = 900, h = 300, size = 16, paper = 250, ink = 30, tilt = 0, shade = () => 1, rows = 6, noise = 0, left = 60, top = 40 }) {
  const gray = new Uint8Array(w * h), a = (tilt * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), step = size * 2;
  let n = 11;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const u = (x - w / 2) * c + (y - h / 2) * s + w / 2 - left, v = -(x - w / 2) * s + (y - h / 2) * c + h / 2 - top, row = Math.floor(v / step), k = Math.floor(u / size);
      const on = v >= 0 && row < rows && v % step < size && u >= 0 && u < w - 2 * left && u % size < size * 0.65 && (k * 7 + row * 3) % 6 && (v % step < size * 0.25 || u % size < size * 0.25);
      n = (n * 48271) % 2147483647;
      gray[y * w + x] = Math.max(0, Math.min(255, (on ? ink : paper) * shade(x / w, y / h) + (noise ? (n % (2 * noise)) - noise : 0)));
    }
  }
  return { w, h, gray };
}
const ends = ({ gray }) => {
  const list = [...gray].sort((a, b) => a - b);
  return [list[Math.floor(list.length * 0.02)], list[Math.floor(list.length * 0.6)]];
};

test('a PNG goes to shades of grey and back, however it is packed', () => {
  const pic = sheet({ w: 61, h: 47 }), again = decode(encode(pic));
  assert.deepEqual([again.w, again.h, Buffer.compare(Buffer.from(pic.gray), Buffer.from(again.gray))], [61, 47, 0]);
  assert.equal(decode(Buffer.from('this is no picture and never was one, whatever somebody says')), null);
  assert.deepEqual([...fromRaw(Uint8Array.from([255, 255, 255, 255, 0, 0, 0, 255]), 2, 1).gray], [255, 0]);
  assert.equal(fromRaw(new Uint8Array(4), 2, 2), null);
});

test('faint, dark, shadowed and speckled pictures become dark letters on white, crooked ones straight, small ones large', () => {
  const cases = { faint: { paper: 250, ink: 205 }, 'light on dark': { paper: 30, ink: 90 }, 'in a shadow': { shade: (x) => 1 - 0.8 * x }, grainy: { paper: 170, ink: 90, noise: 9 } };
  for (const [name, o] of Object.entries(cases)) {
    const about = look(sheet(o)), out = mend(sheet(o), about), [dark, light] = ends(out);
    assert.ok(dark < 60 && light > 225, `${name}: letters ${dark}, paper ${light}`);
  }
  assert.ok(look(sheet({ paper: 30, ink: 90 })).dark > 0.9 && look(sheet({})).dark === 0);
  for (const tilt of [-9, -3, 4, 12]) {
    const pic = sheet({ tilt, h: 400 }), about = look(pic);
    assert.ok(Math.abs(about.tilt - tilt) <= 0.4, `${tilt} was seen as ${about.tilt}`);
    assert.ok(Math.abs(look(mend(pic, about)).tilt) <= 0.4, 'straight now');
  }
  assert.equal(look(sheet({})).tilt, 0);
  const small = sheet({ size: 7, w: 400, h: 110 });
  assert.ok(mend(small, look(small)).scale > 1.8);
  assert.equal(look({ w: 300, h: 200, gray: new Uint8Array(60000).fill(240) }).letters.length, 0);
});

test('places in the readable picture lead back to the picture itself, and letters without a word are noticed', () => {
  const pic = sheet({ tilt: 8, h: 400 }), about = look(pic), easy = mend(pic, about);
  const letters = look(easy).letters.slice(0, 40), there = back([letters.map((p) => ({ ...p, text: 'x' }))], pic, easy)[0];
  for (const b of there) assert.ok(about.letters.some((p) => Math.hypot(p.x + p.w / 2 - b.x - b.w / 2, p.y + p.h / 2 - b.y - b.h / 2) < 4), JSON.stringify(b));
  const flatPic = sheet({}), seen = look(flatPic);
  assert.equal(missed(seen, [seen.letters]), 0);
  assert.ok(Math.abs(missed(seen, [seen.letters.filter((p) => p.x < 450)]) - 0.5) < 0.1);
  const word = (x, y, text) => ({ x, y, w: 60, h: 16, text });
  assert.deepEqual(solid(seen, [[word(62, 40, 'real'), word(62, 5, 'grain')], [word(10, 280, 'speck')]]).flat().map((b) => b.text), ['real'], 'a word that lies on no letter is none');
  // Two figures of a number, and a third beside them that nobody has read.
  const box = (x, w) => ({ x, y: 40, w, h: 16, n: w * 8 }), three = { high: 16, letters: [box(100, 9), box(111, 9), box(122, 9), box(300, 9), box(311, 9)] };
  assert.deepEqual(clipped(three, [[{ x: 111, y: 40, w: 20, h: 16, text: '.49' }, { x: 300, y: 40, w: 20, h: 16, text: '17' }]]), [[0, 0]]);
});

test('only a hard picture is read twice, the better reading counts, and what the two do not agree on is known', async () => {
  const line = (words, y = 40) => words.split(' ').map((text, i) => ({ x: 60 + i * 90, y, w: 80, h: 20, text }));
  const all = (y) => Array.from({ length: 6 }, (_, i) => line('The water is off on Friday from nine', 36 + i * 32)).slice(0, y), easy = { w: 900, h: 300, pages: 1, lang: 'en-US', angle: 0, lines: all(6) };
  let asked = 0;
  const ask = (answer) => async (png) => ((asked++, assert.ok(decode(png))), answer);
  let r = await careful.read(encode(sheet({})), ask(easy), { first: Promise.resolve(easy) });
  assert.deepEqual([asked, r.reason, r.missed < 0.1], [0, undefined, true], 'an easy one is read once');
  // Half of a shadowed page is missing.
  const dim = encode(sheet({ shade: (x) => 1 - 0.8 * x })), half = { ...easy, lines: all(6).map((l) => l.slice(0, 3)) };
  r = await careful.read(dim, ask({ w: 900, h: 300, lines: all(6) }), { first: Promise.resolve(half) });
  assert.deepEqual([asked, r.reason, r.mended], [1, 'missing', true]);
  assert.match(layout(r).text, /on Friday from nine/);
  assert.ok(r.missed < 0.1);
  // A word that is read in two ways is not certain; one of them being no word at all, it is.
  const faint = encode(sheet({ paper: 250, ink: 205 })), other = structuredClone(easy);
  (easy.lines[0][5].text = 'Monday'), (easy.lines[1][5].text = 'Fr|d;y');
  r = await careful.read(faint, ask(other), { first: Promise.resolve(easy) });
  assert.deepEqual(layout(r).unsure.length, 1);
  assert.match(layout(r).text, /off on Friday from nine/);
  // Whatever happens on the way, there is the first reading.
  r = await careful.read(faint, async () => { throw new Error('gone'); }, { first: Promise.resolve(easy) });
  assert.equal(r.lines.length, 6);
  r = await careful.read(Buffer.from('no picture'), ask(easy), { first: Promise.resolve(easy) });
  assert.equal(r.lines.length, 6);
  await assert.rejects(careful.read(faint, ask(easy), { first: Promise.reject(Object.assign(new Error('x'), { code: 'locked' })) }), { code: 'locked' });
  // A part of a picture that lies elsewhere on it, and one that was fetched at half its size.
  const at = (l, dx, dy, k) => l.map((w) => w.map((b) => ({ ...b, x: b.x * k + dx, y: b.y * k + dy, w: b.w * k, h: b.h * k })));
  r = await careful.read(dim, ask({ w: 900, h: 300, lines: all(6) }), { first: Promise.resolve({ ...half, lines: at(half.lines, 500, 100, 2) }), view: { x: 500, y: 100, k: 0.5 } });
  const [first] = r.lines[0];
  assert.deepEqual([first.x, first.y, first.w].map(Math.round), [620, 172, 160]);
});

test('a crooked page that the reader has set straight by itself is read once, and what a second reading adds is not said twice', async () => {
  const text = 'the water in the house is switched off on friday between nine and eleven because the old pipe in the cellar gets replaced please fill while bottles stand evening before keep them closed until somebody rings again then open every door slowly'.split(' ');
  // The words of the straight page, each over four letters of it, and the same where they lie on a crooked one.
  const of = { w: 1000, h: 700, rows: 9, left: 120, top: 200 }, { letters } = look(sheet(of)), rows = [];
  for (const p of [...letters].sort((a, b) => a.y - b.y || a.x - b.x)) (rows.find((r) => Math.abs(r[0].y - p.y) < 10) || rows[rows.push([]) - 1]).push(p);
  let n = 0;
  const straight = rows.map((r) => Array.from({ length: Math.ceil(r.length / 4) }, (_, i) => r.slice(i * 4, i * 4 + 4)).map((four) => {
    const x = Math.min(...four.map((p) => p.x)), y = Math.min(...four.map((p) => p.y));
    return { x, y, w: Math.max(...four.map((p) => p.x + p.w)) - x, h: 16, text: text[n++ % text.length] };
  }));
  const turned = (lines, deg, w = 1000, h = 700, k = 1) => lines.map((l) => l.map((b) => {
    const a = (deg * Math.PI) / 180, x = (b.x + b.w / 2 - 500) * k, y = (b.y + b.h / 2 - 350) * k;
    return { ...b, w: b.w * k, h: b.h * k, x: x * Math.cos(a) - y * Math.sin(a) + w / 2 - (b.w * k) / 2, y: x * Math.sin(a) + y * Math.cos(a) + h / 2 - (b.h * k) / 2 };
  }));
  const words = (lines) => layout({ w: 1000, h: 700, lang: 'en-US', lines }).text.replace(/\s+/g, ' '), whole = words(straight);
  for (const tilt of [-9, 5, 13]) {
    const png = encode(sheet({ ...of, tilt }));
    let asked = 0;
    // What it says about the picture that was made easier: all of it, straight, however large that one is.
    const again = async (bytes) => {
      const { w, h } = decode(bytes), a = (Math.abs(tilt) * Math.PI) / 180;
      return asked++, { w, h, angle: 0, lines: turned(straight, 0, w, h, w / (1000 * Math.cos(a) + 700 * Math.sin(a))) };
    };
    const first = (lines, angle) => ({ first: Promise.resolve({ w: 1000, h: 700, pages: 1, lang: 'en-US', angle, lines }) });
    let r = await careful.read(png, again, first(straight, tilt));
    assert.deepEqual([asked, r.reason, r.missed < 0.05, words(r.lines)], [0, undefined, true, whole], `${tilt} degrees: Windows had it straight`);
    r = await careful.read(png, again, first(turned(straight, tilt), 0));
    assert.deepEqual([asked, r.reason, words(r.lines)], [1, 'crooked', whole], `${tilt} degrees: it lay as it was`);
    // The ends of some lines were lost. They come from the second reading, and nothing else does.
    r = await careful.read(png, again, first(straight.map((l, i) => (i % 2 ? l.slice(0, 5) : l)), tilt));
    assert.deepEqual([asked, r.reason, words(r.lines)], [2, 'missing', whole], `${tilt} degrees: some of it was lost`);
  }
  const { together } = careful, plain = { lines: straight }, off = { lines: turned(straight, 0, 1000, 740) };
  assert.equal(words(together(plain, off, 'missing').lines), whole, 'two readings that do not lie on each other are not mixed');
  assert.ok(upright({ high: 16, letters }, { w: 1000, h: 700 }, 5).letters.every((p, i) => p.w === letters[i].w));
});

test('a page of a PDF is fetched from the helper when it was hard to read', async (t) => {
  const pic = sheet({ shade: (x) => 1 - 0.8 * x }), asked = [];
  const words = (list) => ['L', ...list.map((w, i) => `W\t${60 + i * 90}\t40\t80\t20\t${w}`)];
  const r = new Recogniser({ start: (pipe) => {
    const s = net.connect(pipeOf(pipe));
    let rest = '';
    s.write('READY\ten-US\ten-US\t2600\nEND\n');
    s.on('error', () => {}).on('data', (d) => {
      const all = (rest + d).split('\n');
      rest = all.pop();
      for (const l of all) {
        const f = l.split('\t');
        asked.push([f[0], f[7]]);
        const say = f[7] === '1' ? [`POINTS\t${pic.w}\t${pic.h}\t1\t0.5\t${Buffer.from(pic.gray).toString('base64')}`] : f[0] === 'pdf' ? ['OK\t1800\t600\t0\ten-US\t3\t0', ...words(['The', 'water'])] : ['OK\t900\t300\t0\ten-US\t1\t0', ...words(['The', 'water', 'is', 'off', 'on', 'Friday'])];
        s.write(`${say.join('\n')}\nEND\n`);
      }
    });
    return Object.assign(new (require('node:events'))(), { exitCode: null, kill: () => s.destroy() });
  } });
  t.after(() => r.end());
  const read = await r.read({ file: 'letter.pdf', page: 2 });
  assert.deepEqual(asked, [['pdf', '0'], ['pdf', '1'], ['data', '0']]);
  assert.equal(r.most, 2600);
  assert.equal(layout(read).text, 'The water is off on Friday');
  assert.deepEqual([read.pages, read.w, Math.round(read.lines[0][1].x)], [3, 1800, 300], 'the places are those of the page');
  asked.length = 0;
  await r.read({ file: 'letter.pdf', page: 2, plain: true });
  assert.equal(asked.length, 1);
  assert.equal(parse(['OK\t1\t2\t0\ten-US\t1\t1']).turned, true);
});

test('a letter in another language is read once more with the eyes for it, when Windows has them', async () => {
  const { tongueOf } = require('../src/main/ocr/sense'), german = 'Bitte raumen Sie die Mobel vor den Heizungen beiseite und sorgen Sie fur Platz', asked = [];
  const of = (text) => [text.split(' ').map((t, i) => ({ x: i * 90, y: 20, w: 80, h: 20, text: t }))];
  assert.deepEqual([german, 'The water in the house is switched off and you should fill a bottle', 'Le chat est dans la maison avec vous et nous', '12 34', 'Total 12.00'].map((t) => tongueOf(of(t))), ['de', 'en', 'fr', '', '']);
  const r = new Recogniser({ start: () => null });
  r.tongues = { first: 'en-US', all: ['en-US', 'de-DE'] };
  r.ask = async ({ lang = 'en-US' }) => (asked.push(lang), { w: 1400, h: 60, angle: 0, pages: 1, lang, lines: of(lang === 'de-DE' ? 'Bitte räumen Sie die Möbel vor den Heizungen beiseite und sorgen Sie für Platz' : german) });
  assert.match(layout(await r.read({ data: Buffer.from('x') })).text, /räumen Sie die Möbel/);
  assert.deepEqual(asked, ['en-US', 'de-DE']);
  asked.length = 0;
  await r.read({ data: Buffer.from('x'), lang: 'en-US' });
  assert.deepEqual(asked, ['en-US'], 'not when they have said which');
});

const RECEIPT = PICTURES.find((p) => p.name === 'receipt'), INVOICE = PICTURES.find((p) => p.name === 'invoice'), CARD = PICTURES.find((p) => p.name === 'card'), PARTS = PICTURES.find((p) => p.name === 'parts list');
test('one thing out of a text: only what stands there beyond doubt', () => {
  const of = (kind, p) => find(kind, layout(typeof p === 'string' ? page([[p, 60, 60]]) : perfect(p)));
  assert.deepEqual(of('total', RECEIPT), ['17.58'], 'and not the subtotal');
  assert.deepEqual(of('total', INVOICE), ['$65.27']);
  const is = (text) => find('total', { text, blocks: [{ text }] });
  assert.deepEqual(is('Total 12.00\nPaid 20.00\nTotal due $8.00'), ['$8.00']);
  assert.deepEqual(is('Gesamtbetrag 1.204,50 €'), ['1.204,50 €']);
  for (const none of ['Total 12.00\nTotal 14.00', 'Total items 4', 'Subtotal 4.00', 'the total was high', 'Total 20%']) assert.deepEqual(is(none), [], none);
  assert.deepEqual(of('phone', CARD), ['+44 20 7946 0958']);
  assert.deepEqual(of('mail', CARD), ['mia@example.com']);
  assert.deepEqual(of('link', CARD), ['www.example.com']);
  assert.deepEqual(of('phone', INVOICE), []);
  assert.deepEqual(find('phone', { text: 'IBAN DE89 3704 0044 0532 0130 00, 03/02/2024, 4111 1111 1111 1111, order 40018872' }), []);
  assert.deepEqual(find('iban', { text: 'IBAN: DE89 3704 0044 0532 0130 00 BIC X' }), ['DE89 3704 0044 0532 0130 00']);
  assert.equal(table(layout(perfect(PARTS)).blocks).length, 5);
  assert.match(html(layout(perfect(PARTS)).blocks), /^<p>.*<table.*<td>Hinge, brass<\/td>.*<\/table><p>Everything/s);
  assert.equal(html([{ text: 'a & b' }]), '');
  assert.equal(nth([{ text: 'Head', head: true }, { text: 'one' }, { text: 'two' }], 'paragraph', -1).text, 'two');
});

test('what people say when they want one thing out of it', () => {
  const is = { 'copy the table': ['copy', 'table'], 'Copy just the phone number please': ['copy', 'phone'], 'read me the second paragraph': ['read', 'paragraph'], "what's the total?": ['say', 'total'], 'what is the total on this receipt': ['say', 'total', 'this'], 'copy the table from this screenshot': ['copy', 'table', 'this'], 'grab the email address from the picture I copied': ['copy', 'mail', 'copied'], 'copy the last line': ['copy', 'line'] };
  for (const [text, [act, pick, from]] of Object.entries(is)) assert.deepEqual([part(text)?.act, part(text)?.pick, part(text)?.from], [act, pick, from], text);
  for (const text of ["what's the date?", 'what is the phone number of the dentist', 'what is the total in this spreadsheet', 'copy the table of contents', 'copy the table from this page', 'copy the table from this window', 'copy the link from this window', 'read the news', 'copy the file']) assert.equal(part(text), null, text);
});

test('the table, the number and the paragraph are answered without a model, and he says what he is not sure of', async () => {
  const copies = [], talk = { request: 1, epoch: 0, setState() {} }, book = { receipt: perfect(RECEIPT), parts: perfect(PARTS), card: perfect(CARD), two: page([['Total 4.00', 60, 60], ['and so on and on and on', 60, 90], ['Total 5.00', 60, 200]]) };
  let copied = 'parts';
  const skill = new OcrSkill({ reader: reader(book), talk, own: () => true, copy: (...a) => copies.push(a), copied: async () => Buffer.from(copied), latest: async () => null, look: { windows: () => [] } });
  const say = async (text) => {
    talk.request++;
    return (await skill.match(text, { spoken: true })?.run()) ?? null;
  };
  // A table is a moment on its way to the clipboard, and "Copied" is not said before it is there.
  let there = 0;
  skill.copy = () => new Promise((ok) => setTimeout(() => ok(there++), 40));
  for (const [i, text] of ['copy the table from this screenshot', 'copy the text from this screenshot', 'copy the table'].entries()) assert.deepEqual([/^Copied/.test((await say(text)).answer), there], [true, i + 1], text);
  skill.copy = async () => { throw new Error('held'); };
  assert.match((await say('copy the table from this screenshot')).answer, /^I couldn’t copy that\./);
  skill.copy = (...a) => copies.push(a);
  assert.match((await say('copy the table from this screenshot')).answer, /^Copied the table, 5 rows and 4 columns\.$/);
  assert.equal(copies[0][0].split('\n')[1], 'A-101\tHinge, brass\t4\t$12.00');
  assert.match(copies[0][1], /^<table[^>]*><tr><td>No\.<\/td><td>Part<\/td>/);
  await say('copy the text from this screenshot');
  assert.match(copies[1][1], /<table/, 'a table in a text stays one as well');
  copied = 'receipt';
  assert.equal((await say('what is the total on this screenshot')).answer, 'The total is 17.58.');
  assert.match((await say("what's the total?")).answer, /17\.58/);
  assert.match((await say('copy the total')).answer, /^Copied the total: 17\.58/);
  assert.equal(copies.at(-1)[0], '17.58');
  assert.equal(await say('copy the phone number'), null, 'none there, so somebody else is asked');
  assert.match((await say('copy the phone number from this picture')).answer, /^I see no phone number there\./);
  copied = 'card';
  assert.match((await say('copy just the phone number from this picture')).answer, /\+44 20 7946 0958/);
  assert.equal((await say('read me the first paragraph')).answer, 'Garden design');
  assert.match((await say('read me the ninth paragraph')).answer, /There are only 2 paragraphs/);
  copied = 'two';
  assert.match((await say('what is the total on this screenshot')).given, /want to know the total: answer only that/);
  talk.request += 5;
  assert.equal(await say("what's the total?"), null, 'long ago');
  // A window may hold more than what one sees of it, so what is not there is looked for by others.
  Object.assign(skill, { look: { windows: () => [{ id: 1, title: 'Mail', exe: 'mail', front: true }], shown: async () => '' }, input: { windowInfo: () => ({ x: 0, y: 0, width: 900, height: 600 }) }, uia: { address: async () => null }, screenOf: () => ({ bounds: { x: 0, y: 0, w: 900, h: 600 }, shot: async () => Buffer.from('parts') }) });
  assert.equal(await say('what is the total on this receipt'), null);
  assert.equal(await say('copy the phone number from this window'), null);
  book.two = { ...page([['The code is Friday', 60, 60]]), missed: 0.4 };
  book.two.lines[0][3].unsure = true;
  assert.match((await say('what does this picture say?')).answer, /“The code is Friday” A good part of it I could not make out\. I’m not sure of “Friday”\.$/);
  assert.match((await say('copy the text from this picture')).voice, /^Copied\. A good part/);
});

test('the measure itself: letters, words and order', () => {
  assert.deepEqual(score('one two three', 'one two three'), { chars: 0, words: 0, order: 1, shape: true });
  const s = score('three one two', 'one two three');
  assert.ok(s.words === 0 && s.order < 0.7 && s.chars > 0.5);
});

test('a picture that the other thread gets stuck on is let go, and the next one gets a new thread', async (t) => {
  const { Desk } = require('../src/main/ocr/careful'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-desk-')), file = path.join(dir, 'worker.js');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(file, "const { parentPort } = require('worker_threads'); parentPort.on('message', ({ id, what }) => { if (what === 'stuck') for (;;); parentPort.postMessage({ id, value: what }); });");
  const desk = new Desk({ file, ms: 400 });
  t.after(() => desk.end());
  assert.deepEqual(await Promise.all([desk.ask({ what: 'stuck' }), desk.ask({ what: 'behind it' })]), [null, null]);
  desk.ms = 10e3;
  assert.equal(await desk.ask({ what: 'fine' }), 'fine');
});
