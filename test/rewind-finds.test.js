'use strict';
// Rewind finds the right thing first: a month of pages and documents, asked for as people do, with half a word,
// a slip of the pen or the wrong day; what is said after an answer; and a full store without a hitch.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/main/rewind/store');
const { rewindSkill, understand } = require('../src/main/rewind/skill');
const { seek, asking } = require('../src/main/rewind/find');
const { past } = require('../src/main/rewind/times');
const { NOW, ASKED, fill } = require('./rewind-world');

const safe = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s), decryptString: (b) => b.toString() };
const D = 86400e3;
function world(t, more = 340) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-finds-')), s = new Store({ dir, safe, now: () => NOW, days: () => 90 }), keys = fill(s, more), opened = [];
  t.after(() => (s.close(), fs.rmSync(dir, { recursive: true, force: true })));
  const bob = () => {
    const skill = rewindSkill({ store: s, watcher: { prove: async () => {}, pause() {}, forget() {} }, on: () => true, prefer() {}, page() {}, open: async (e) => opened.push(e.title), now: () => NOW });
    return async (text) => (await skill.match(text)?.run()) || null;
  };
  const key = (told) => {
    const title = /“([^”]+)”/.exec(told?.voice || told?.answer || '')?.[1] || '';
    return keys.get(title) || [...keys].find(([k]) => title.endsWith('…') && k.startsWith(title.slice(0, -1)))?.[1] || '';
  };
  return { s, bob, key, opened, keys };
}

test('the right one comes first', async (t) => {
  const { bob, key, opened, keys } = world(t), wrong = [];
  for (const [text, meant] of ASKED) {
    opened.length = 0;
    const told = await bob()(text), got = opened.length ? keys.get(opened[0]) : key(told);
    if (got !== meant) wrong.push(`${text}: ${got || told?.answer || 'not taken'}, not ${meant}`);
  }
  assert.ok(wrong.length <= 5, `${wrong.length} of ${ASKED.length} wrong:\n${wrong.join('\n')}`); // it was 18 before
});

test('said in thirty other ways, it is still understood', async (t) => {
  const { bob, key, opened, keys } = world(t);
  for (const [text, meant] of [
    ['where did I read about whales singing', 'whales'], ['I was reading something about yellow leaves the other week, what was it', 'plants'], ['I was looking at a flat in Lisbon on Saturday, can you find it', 'flatlisbon'],
    ['take me back to the essay I was writing', 'essay'], ['bring back that knitting tutorial I was on', 'knitting'], ['go back to the recipe I had up with the chickpeas', 'curry'], ['what was I just looking at', 'solar'],
    ['what was I doing before lunch', 'gmail'], ['where did I leave off with the cover letter', 'cover'], ['have I read anything about mortgages', 'bankrates'], ['where’s the pull request I was reviewing', 'github'],
    ['remind me of that artical about best hiking boots I read', 'bootsreview'], ['pull up the respiration chapter I was studying', 'biology'], ['what was the name of that dental place I looked up', 'teeth'], ['show me yesterday’s page about heat pumps', 'heat'],
    ['find that thing about dog and stairs I came across', 'redditdog'], ['do you remember what site I was on for the insurance premiums', 'insurance'], ['um what was that uh website with the star maps I was on', 'gift2'], ['what was that game I was playing on friday', 'steam'],
    ['which powerpoint did I have open last tuesday', 'pitch'], ['find the bergstrasse contract I was looking at', 'lease'], ['what was the laptop revue I was reading a week ago', 'laptop'], ['which expense file was I working on', 'invoiceact'],
    ['what was the recipie for bread I had open', 'bread'], ['what was that spannish page I had open', 'spanish'], ['what was I watching last night', 'jazz'], ['what was that heat pump calculator thing on google I searched', 'heatsearch'],
    ['what page did I have open about passports', 'passport'], ['find that guide for three days in lisbon I was reading on friday', 'lisbonguide'], ['which dentist did I look at', 'teeth'],
  ]) {
    opened.length = 0;
    const told = await bob()(text);
    assert.equal(opened.length ? keys.get(opened[0]) : key(told), meant, `${text}: ${told?.answer}`);
  }
});

test('what others are asked is left to them, also when Rewind knows a lot', async (t) => {
  const { bob } = world(t);
  for (const s of ['what did I ask you to do yesterday', 'what was the email I got from Dana about', 'what was the meeting I had yesterday', 'where did I park the car', 'what have I got today', 'did I have a meeting on monday', 'open the budget', 'what does the lease say about pets',
    'when did I last speak to Dana', 'did I send the invoice', 'show me yesterday’s emails', 'what was I supposed to do today', 'where did we leave off', 'i was reading a book, who wrote it', 'i saw a movie yesterday, it was great', 'i lost my keys, where are they', 'find a recipe for lasagna', 'what was that song', 'show me the pages I have open', 'open the file from yesterday', 'what have I spent this month', 'which file did you open']) assert.equal(await bob()(s), null, s);
});

test('a talk about it goes on: the other one, the one before that, the one about something else', async (t) => {
  const { bob, opened } = world(t), ask = bob(), said = async (text) => (await ask(text))?.answer || '';
  assert.match(await said('what did I have open yesterday'), /1\. general[^]*2\. Rainy night jazz[^]*3\. Meeting notes/);
  assert.match(await said('open the second one'), /Here is “Rainy night/);
  assert.match(await said('and the one before that'), /^Before that you had “YouTube”/);
  assert.match(await said('and after that'), /^After that you had “Rainy night/);
  assert.match(await said('when was that'), /yesterday at 10:06 PM/);
  assert.match(await said('how long was I on it'), /^About an hour|^About 55 minutes/);
  assert.match(await said('the one about heat pumps'), /^Then it was “Heat pump costs/);
  assert.match(await said('yes'), /^Here is “Heat pump/);
  assert.match(await said('what was that page about boots I had open on friday'), /^Not on Friday, but there was “Women's waterproof/);
  assert.match(await said('the one about lisbon'), /Lisbon/);
  assert.match(await said('no'), /^(?:Okay|Then maybe)/);
  assert.equal(opened.length, 2);
  assert.equal(await said('what is the capital of France'), '');
});

test('more times that people say', () => {
  const at = (text) => { const p = past(text, NOW); return p && [p.from, p.to].map((d) => new Date(d)).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('at the weekend'), '12/19 0:00 to 12/21 0:00');
  assert.equal(at('tuesday last week'), '12/15 0:00 to 12/16 0:00');
  assert.equal(at('last tuesday'), '12/15 0:00 to 12/16 0:00', 'the one of yesterday would be called yesterday');
  assert.equal(at('on the 14th'), '12/14 0:00 to 12/15 0:00');
  assert.equal(at('the 3rd of november'), '11/3 0:00 to 11/4 0:00');
  assert.equal(at('in november'), '11/1 0:00 to 12/1 0:00');
  assert.equal(at('before lunch'), '12/23 8:00 to 12/23 12:30');
  assert.equal(at('yesterday between 2 and 4'), '12/22 14:00 to 12/22 16:00');
  assert.equal(at('in the last 20 minutes'), '12/23 14:40 to 12/23 15:00');
  assert.equal(past('an hour and a half ago', NOW).at, NOW - 1.5 * 3600e3);
  for (const s of ['about 3 ways to save', 'the 3 best phones', 'iphone 15 review', 'may flowers']) assert.equal(past(s, NOW), null, s);
});

test('a day counted back keeps its part and its hour', () => {
  const at = (text) => { const p = past(text, NOW); return p && [p.from, p.to].map((d) => new Date(d)).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('what was open two days ago in the evening'), '12/21 17:00 to 12/22 0:00');
  assert.equal(at('what was I looking at 2 days ago at 9pm'), '12/21 20:20 to 12/21 21:40');
  assert.equal(at('three days ago before lunch'), '12/20 8:00 to 12/20 12:30');
  assert.equal(at('two days ago'), '12/21 0:00 to 12/22 0:00', 'the whole day, as before');
  assert.equal(at('a couple of days ago'), '12/20 0:00 to 12/23 0:00', 'a loose count stays loose');
  const p = past('what was open two days ago in the evening', NOW);
  assert.equal(p.label, 'two days ago in the evening');
  assert.equal(p.rest, 'what was open', 'the evening is no word to look for');
  assert.deepEqual(asking('what was open two days ago in the evening', p).words, []);
});

test('the last days counted, and the night and the week before last', () => {
  const at = (text) => { const p = past(text, NOW); return p && [p.from, p.to].map((d) => new Date(d)).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('what did I read in the last 3 days'), '12/20 0:00 to 12/23 15:00');
  assert.equal(at('what was I doing over the past two weeks'), '12/9 0:00 to 12/23 15:00');
  assert.equal(at('that video from the night before last'), '12/21 18:00 to 12/22 4:00');
  assert.equal(past('what did I open in the last two days of April', NOW), null); // those are days of April, not the days up to now
  assert.equal(at('what was I reading the week before last'), '12/7 0:00 to 12/14 0:00');
  assert.equal(past('that video from the night before last', NOW).rest, 'that video from');
  assert.equal(past('what did I read in the last 3 days', NOW).label, 'in the last 3 days');
  assert.equal(at('in the last few days'), '12/17 0:00 to 12/23 15:00', 'as before');
  assert.equal(at('last week'), '12/14 0:00 to 12/21 0:00', 'as before');
  assert.equal(past('the last 3 episodes', NOW), null);
});

test('half past and quarter to are times too', () => {
  const at = (text) => { const p = past(text, NOW); return p && [p.from, p.to].map((d) => new Date(d)).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('what did I look at this morning at half past nine'), '12/23 8:50 to 12/23 10:10');
  assert.equal(at('what was I doing at quarter to 3'), '12/23 14:05 to 12/23 15:00');
  assert.equal(at('yesterday around a quarter past 4'), '12/22 15:35 to 12/22 16:55');
  assert.equal(past('what did I look at this morning at half past nine', NOW).rest, 'what did I look at');
  assert.equal(past('the half past dead book', NOW), null);
});

test('a Monday of last week, the weekend before last, a fortnight, late yesterday and last year', () => {
  const at = (text) => { const p = past(text, NOW); return p && [p.from, p.to].map((d) => new Date(d)).map((d) => `${d.getMonth() + 1}/${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`).join(' to '); };
  assert.equal(at('what was I reading a week ago on monday'), '12/14 0:00 to 12/15 0:00');
  assert.equal(at('what did I do monday morning last week'), '12/14 5:00 to 12/14 12:00');
  assert.equal(at('that film from the weekend before last'), '12/12 0:00 to 12/14 0:00');
  assert.equal(at('what was open a fortnight ago'), '12/6 0:00 to 12/13 0:00');
  assert.equal(at('what was I watching late yesterday'), '12/22 18:00 to 12/23 0:00');
  assert.equal(at('late yesterday evening'), '12/22 17:00 to 12/23 0:00', 'a part that is named still counts');
  const year = past('the recipe from last year', NOW);
  assert.deepEqual([year.from, year.to].map((d) => new Date(d).toDateString()), ['Wed Jan 01 2025', 'Thu Jan 01 2026']);
  assert.deepEqual(['what was I reading a week ago on monday', 'what did I do monday morning last week', 'that film from the weekend before last', 'what was open a fortnight ago', 'what was I watching late yesterday', 'the recipe from last year'].map((s) => past(s, NOW)).map((p) => [p.label, p.rest]),
    [['on Monday last week', 'what was I reading'], ['on Monday last week in the morning', 'what did I do'], ['the weekend before last', 'that film from'], ['a fortnight ago', 'what was open'], ['late yesterday', 'what was I watching'], ['last year', 'the recipe from']]);
  assert.equal(at('last weekend'), '12/19 0:00 to 12/21 0:00', 'the last weekend is as before');
  assert.equal(at('a week ago'), '12/13 0:00 to 12/20 0:00', 'a week ago alone is as before');
});

test('three full months are searched without holding anybody up', async (t) => {
  const { s } = world(t, 0), text = 'energy guide with tables on prices, houses, travel and markets, and a long report about gardens and music by the river '.repeat(9);
  for (let d = 0; d < 90; d++) {
    const from = NOW - d * D - 5 * 3600e3, day = s.day(require('../src/main/rewind/store').dayOf(from));
    for (let i = 0; i < 200; i++) day.push({ id: `${d}-${i}`, kind: 'page', app: 'Chrome', title: `Report ${d} ${i} on gardens`, url: `https://garden.example.com/${d}/${i}`, text, spans: [[from + i * 60e3, from + i * 60e3 + 50e3]] });
  }
  let worst = 0, last = performance.now();
  const beat = setInterval(() => ((worst = Math.max(worst, performance.now() - last)), (last = performance.now())), 2);
  const words = 'find that article about gardens and landlord deposits I was reading', list = await seek(s, asking(understand(words, NOW) && words), 5, NOW);
  clearInterval(beat);
  assert.ok(list.length);
  assert.ok(worst < 400, `held up for ${worst.toFixed(0)} ms`); // it was all of the search, some two seconds
});

test('a full disk is told and tried again; a clock that is set back leaves nothing crooked', (t) => {
  const { s } = world(t, 0), page = { kind: 'page', app: 'Chrome', title: 'Late', url: 'https://late.org/' };
  assert.equal(s.add(page, NOW, NOW - 3600e3), null);
  s.add(page, NOW - 60e3, NOW);
  const { encryptString } = s.safe;
  s.safe = { ...safe, encryptString: () => { throw Object.assign(new Error('no space'), { code: 'ENOSPC' }); } };
  s.save();
  assert.match(s.trouble, /disk is full/);
  assert.ok(s.changed.size && s.saving, 'it is tried again');
  s.safe = { ...safe, encryptString };
  s.save();
  assert.equal(s.trouble, '');
  assert.equal(s.changed.size, 0);
});

test('the page folds what was looked at again and again, and marks the words that were asked for', async () => {
  const before = globalThis.document;
  globalThis.document = { querySelector: () => true }; // the style sheet is there
  const { folded, lit, dayName } = await import('../src/renderer/home/rewind.js').finally(() => (globalThis.document = before));
  const e = (id, title, ms, more = {}) => ({ id, title, ms, at: id * 1000, app: 'Word', ...more });
  const rows = folded([e(3, 'Budget', 60), e(2, 'Lease', 10), e(1, 'Budget', 40), e(4, 'Pumps', 5, { url: 'https://a.example/x' }), e(5, 'Pumps (2)', 5, { url: 'https://a.example/x' })]);
  assert.deepEqual(rows.map((r) => [r.title, r.ms, r.times, r.ids]), [['Budget', 100, 2, [3, 1]], ['Lease', 10, 1, [2]], ['Pumps', 10, 2, [4, 5]]]);
  assert.deepEqual(lit('Heat pumps explained', 'the heat pump yesterday'), [['Heat', true], [' ', false], ['pumps', true], [' explained', false]]);
  assert.deepEqual(lit('A pump', 'pumps yesterday'), [['A ', false], ['pump', true]]);
  assert.deepEqual(lit('a.b (c)', 'x+ (c'), [['a.b (c)', false]], 'signs are no patterns');
  const now = new Date(2026, 11, 9, 1);
  assert.deepEqual(['2026-12-09', '2026-12-08'].map((d) => dayName(d, now)), ['Today', 'Yesterday']);
  assert.match(dayName('2026-11-02', now), /Nov/);
});
