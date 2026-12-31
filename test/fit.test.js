'use strict';
// What is not fit to be handed over is caught before "done": gaps, broken cells, empty boxes, a budget without a total, a promised
// file, a question that was passed over. And, which counts as much, nothing is said about work that is in order.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { Fit, passedOver } = require('../src/main/fit');
const { scene } = require('./steady-scene');

const EXCEL = { exe: 'excel', title: 'Book1 - Excel' }, WORD = { exe: 'winword', title: 'Letter - Word' }, MAIL = { exe: 'outlook', title: 'RE: Dinner - Outlook' }, SLIDE = { exe: 'powerpnt', title: 'Presentation1 - PowerPoint' };
/** @param before the commands that came before the text */
async function look(front, wish, text, { seen = text, words = 'It is ready.', before = [] } = {}) {
  const f = new Fit();
  before.forEach((c) => f.did(c));
  f.did({ op: 'write', text });
  const bob = { front: () => front, uia: { text: async () => seen }, input: { foreground: () => 1 } };
  return { out: (await f.open(bob, words, wish)).join('; '), again: (await f.open(bob, words, wish)).join('; ') };
}

test('what is still there when he says it once more is told to them', async () => {
  const f = new Fit(), raised = [], bob = { front: () => WORD, uia: { text: async () => 'I would love to work at [Company Name].' }, input: { foreground: () => 1 }, doneSoFar: 3, qualms: { raise: (...a) => raised.push(a) } };
  f.did({ op: 'write', text: 'I would love to work at [Company Name].' });
  assert.equal((await f.open(bob, 'It is ready.', 'write a cover letter')).length, 1);
  assert.equal(raised.length, 0);
  assert.deepEqual(await f.open(bob, 'It is ready.', 'write a cover letter'), []);
  assert.match(raised[0][2].says, /“\[Company Name\]” is still in it/);
  await f.open(bob, 'It is ready; only the [Company Name] is yours to fill in.', 'write a cover letter');
  assert.equal(raised.length, 1);
});

test('a gap in brackets, a broken cell, an empty box and a missing total are found, and told once', async () => {
  const letter = await look(WORD, 'write a cover letter for the barista job', 'Dear Hiring Manager,\nI would love to work at [Company Name]. I have [X] years of experience.\n[Your Name]');
  assert.match(letter.out, /“\[Company Name\]”, “\[X\]”, “\[Your Name\]”/);
  assert.equal(letter.again, '');
  assert.match((await look(WORD, 'make a table of my classes', '| Maths | TBD |')).out, /“TBD”/);
  assert.match((await look(EXCEL, 'add a total under the amounts', '=SUM(B2:B8)', { seen: 'Rent 1200 Total #VALUE!' })).out, /#VALUE! is in the sheet/);
  assert.match((await look(EXCEL, 'add a total under the amounts', '=SUM(B2:B8)', { seen: 'Rent 1200 Total ######' })).out, /too narrow/);
  assert.match((await look(SLIDE, 'make a slide about our bakery', 'Our bakery', { seen: 'Our bakery Click to add text Click to add notes' })).out, /empty box/);
  assert.match((await look(EXCEL, 'make a budget for my trip', 'Item\tCost\nFlight\t420\nHotel\t380\nFood\t150')).out, /not added up/);
});

test('work that is in order goes through', async () => {
  for (const [front, wish, text, more] of [
    [WORD, 'write a letter template', 'Dear [Name],\nThank you for [reason].'],
    [WORD, 'write a cover letter', 'Dear [Company Name],\nI am Sam.', { words: 'The letter is there. Only the name of the company is still missing.' }],
    [WORD, 'write up the sources', 'See [the plan](https://example.com) and [1], as they wrote [sic].\n- [ ] milk\n- [x] eggs'],
    [WORD, 'write a note about the maths class', 'The room is not known yet.'],
    [EXCEL, 'make a budget for my trip', 'Item\tCost\nFlight\t420\nHotel\t380\nFood\t150\nTotal\t=SUM(B2:B4)'],
    [EXCEL, 'make a list of my grades', 'Maths\t12\nArt\t15\nMusic\t17'],
    [SLIDE, 'make a slide about our bakery', 'Our bakery', { seen: 'Our bakery Fresh bread every day Click to add notes' }],
    [{ exe: 'code', title: 'app.js - Visual Studio Code' }, 'write a loop', 'for (const x of list[TBD]) {}'],
  ]) assert.equal((await look(front, wish, text, more)).out, '', wish);
});

test('a mail that speaks of a file has one, and what was asked is answered or named', async () => {
  const asks = 'From: Sam. Could you tell me whether you come, how many you are and whether anybody is vegetarian? Need help?';
  const short = 'Hi Sam,\nYes, I will come. I have attached the menu.\nBest';
  const r = await look(MAIL, 'answer this mail and say that I can come', short, { seen: `${short.replace(/\n/g, ' ')} ${asks}` });
  assert.match(r.out, /speaks of an attachment/);
  assert.match(r.out, /<<<how many you are \| whether anybody is vegetarian>>>/);
  const whole = 'Hi Sam,\nYes, I will come. There are four of us, two of them vegetarian.\nBest';
  assert.equal((await look(MAIL, 'answer this mail', whole, { seen: `${whole.replace(/\n/g, ' ')} ${asks}` })).out, '');
  assert.equal((await look(MAIL, 'answer this mail', 'Please find the menu attached.', { before: [{ op: 'press', names: ['Attach file'] }] })).out, '');
  assert.equal((await look(MAIL, 'answer this mail', 'I have not attached anything yet, that comes tomorrow.')).out, '');
  assert.deepEqual(passedOver('Hi! Can you bring the cake on Friday? Thanks', 'Yes, I will bring the cake.'), []);
});

test('Bob is sent back once with it, and then may insist', async () => {
  const doc = () => ({ title: 'Letter - Word', exe: 'winword', id: 5, text: 'Dear [Company Name], I am Sam and would love to work with you.', items: [], types: (x, t) => ((x.s.t = (x.s.t || '') + t), x.version++), pastes: (x, t) => ((x.s.t = (x.s.t || '') + t), x.version++) });
  const r = await scene({ ask: 'write a short cover letter in this document', start: 'doc', state: {}, screens: { doc } }, ['type Dear [Company Name], I am Sam and would love to work with you.', 'done The letter is there.', 'done The letter is there.']);
  assert.match(r.told.join('\n'), /Not said to the user yet: it still has “\[Company Name\]”/);
  assert.ok(r.told.length <= 3);
  assert.match(r.captions.at(-1), /The letter is there/);
});
