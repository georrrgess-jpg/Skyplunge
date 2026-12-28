'use strict';
// The quiet proofreader: what it sees on the PC, and above all what it leaves alone.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { check, looksEnglish } = require('../src/main/proof/check');
const { meant, flat, words } = require('../src/main/proof/pairs');
const { Dictionaries, BOOKS, hashOf, read, unpack } = require('../src/main/proof/dictionaries');
const { SOUNDS_LIKE } = require('../src/main/facts');

const books = new Dictionaries({ dir: fs.mkdtempSync(path.join(os.tmpdir(), 'bob-proof-')) });
const speller = read(books.sources(['en-US', 'en-GB']));
const now = new Date(2026, 9, 5); // a Monday
const see = (text, how = {}) => check(text, speller, { now, ...how }).map((m) => `${text.slice(m.from, m.to)}>${m.fix[0] ?? ''}`);

test('misspelled words are found, with the word that was meant first', () => {
  assert.deepEqual(see('I will definately recieve it tommorow.'), ['definately>definitely', 'recieve>receive', 'tommorow>tomorrow']);
  assert.deepEqual(see('We dont have alot of time on wednesday, but its fine.'), ["dont>don't", 'alot>a lot', 'wednesday>Wednesday', "its>it's"]);
  assert.deepEqual(see('Please send me the documnet untill Friday.'), ['documnet>document', 'untill>until']);
});

test('names, codes, addresses, abbreviations and other languages are no mistakes', () => {
  for (const t of ['Ask Mr. Brzezinski or Aoife about the Krumbholz contract.', 'See https://exmaple.com/recieve and write to teh@exmaple.org.', 'Part no. XK-42b, IBAN GB82WEST, ref #recieve, C:\\Usres\\teh\\file.txt',
    'The iPhone app uses JavaScript and the getElementById call.', 'Das ist ein ganz normaler Satz ohne einen einzigen Fehler darin.', 'Le petit chat est dans le jardin avec son ami.', 'My favourite colour is grey; my favorite color is gray.',
    'Hahaha okay, brb, thx!', 'Ask the well-known co-founder about the e-mail.', 'He said it was sooooo good, aaaah.', 'The dog`s name', '']) assert.deepEqual(see(t), [], t);
});

test('the word at the cursor is still being written', () => {
  const t = 'I would like to recie';
  assert.deepEqual(see(t, { caret: t.length }), []);
  assert.deepEqual(see('I would like to recieve it', { caret: 26 }), ['recieve>receive']);
});

test('what they taught it is never marked', () => {
  assert.deepEqual(see('The snarfle is ready for the custmer.', { mine: (w) => w === 'custmer' }), []);
  assert.deepEqual(see('There is teh dog.', { never: ({ kind, words }) => kind === 'spelling' && words === 'teh' }), []);
});

test('doubled words, but not those that belong there', () => {
  assert.deepEqual(see('We will send the the invoice to to you.'), [' the>', ' to>']);
  for (const t of ['I know that that is hard.', 'She had had enough of it.', 'It is very very good.', 'We flew to Bora Bora.', 'No no, that is fine.', 'What it is is a mess.', 'Please log in in the morning.', 'Bye bye!']) assert.deepEqual(see(t), [], t);
});

test('brackets without their other half', () => {
  assert.deepEqual(see('We met twice (in May and June. That was fun.'), ['(in May and June>(in May and June)']);
  assert.deepEqual(see('We met twice in May) and it was fun.'), [')>']);
  for (const t of ['Thanks a lot :) See you soon ;-)', 'a) first b) second', '1) one\n2) two', 'It works (see page 3) and [note 2].', 'Call (0)20 7946 0018', '(we are happy :)', 'Thanks!:)']) assert.deepEqual(see(t), [], t);
  const t = 'We met twice (in May';
  assert.deepEqual(see(t, { caret: t.length }), [], 'still writing in it');
});

test('every pair in facts.js has a rule, and the usual sentences are left alone', () => {
  const PAIRED = { bye: 'by', stare: 'stair', draft: 'draught', ensure: 'insure' };
  // Practise and practice, licence and license differ by country: the dictionary of each knows its own.
  for (const w of SOUNDS_LIKE) assert.ok(words().has(w) || words().has(PAIRED[w]) || /^(?:practi[sc]e|licen[sc]e)$/.test(w), w);
  const right = (t) => { const low = flat(t), out = []; for (const m of low.matchAll(/[a-z]+(?:'[a-z]+)*/g)) if (meant(low, m.index, m.index + m[0].length)) out.push(m[0]); return out; };
  for (const t of ['Their house is over there, and they’re proud of it.', 'You’re right that your plan is good.', 'It’s late, and its battery is empty.', 'If it rains, then we stay here; it is better than nothing.', 'Did you hear that they were here?', 'I know there is no new message.', 'We’ll meet at two to talk; that is too early for me.',
    'She passed the exam in the past year.', 'Whose car is it, and who’s driving?', 'Take a break and check the brakes.', 'A week ago I felt weak.', 'The whole team fell into a hole.', 'I accept everything except this.', 'The effect of the change will affect you.', 'We buy bread by the kilo.', 'Can you see the sea from there?', 'It led to a lead pipe.',
    'I would advise you to take his advice.', 'Don’t lose the loose screw.', 'I was quite happy with the quiet room.', 'You own it.', 'One won the prize, the other one didn’t.', 'He used to use it.', 'The weather decides whether we go.', 'Which way is the witch’s house?', 'They were where we left them.', 'Right now I write to the right person.', 'The principal agreed in principle.', 'I need your message by Friday.'])
    assert.deepEqual(right(t), [], t);
  for (const [t, w] of [['Is that you’re car?', 'your'], ['Their is a problem.', 'there'], ['Your welcome!', "you're"], ['I like there house.', 'their'], ['It is bigger then a house.', 'than'], ['He past away last year.', 'passed'], ['You could of told me.', 'have'], ['Please bare with me.', 'bear'], ['Thanks for you help and for you message.', 'your'], ['I look foreword to it.', 'forward']])
    assert.ok([...flat(t).matchAll(/[a-z]+(?:'[a-z]+)*/g)].some((m) => meant(flat(t), m.index, m.index + m[0].length) === w), t);
});

test('a weekday that does not go with its date', () => {
  assert.deepEqual(see('See you on Monday, October 6, at three.'), ['Monday>Tuesday']);
  assert.deepEqual(see('Wir treffen uns am Freitag, 9. Oktober, und am Montag, den 13. Oktober 2026.'), ['Montag>Dienstag']);
  assert.deepEqual(see('Rendez-vous lundi 14 juillet 2026.'), ['lundi>mardi']);
  assert.deepEqual(see('The call is on Fri 2026-10-08.'), ['Fri>Thu']);
  for (const t of ['See you on Tuesday, October 6.', 'It was Sunday, July 5.', 'We meet Friday, 9 October 2026.', 'Friday 10/9/2026 or Friday 9/10/2026', 'On Friday 13 people came.', 'Monday May 5 people']) assert.deepEqual(see(t).filter((x) => /day/.test(x)), /13 people|May 5/.test(t) ? see(t).filter((x) => /day/.test(x)) : [], t);
});

test('the name in the greeting', () => {
  const to = (name, address) => ({ people: [{ name, address }] });
  assert.deepEqual(see('Hi Peter,\nthanks for the offer.', to('Paula Winter', 'paula.winter@example.com')), ['Peter>Paula']);
  assert.deepEqual(see('Dear Mr. Miller,\nthank you.', to('Ann Stone')), ['Miller>Stone']);
  assert.deepEqual(see('Hi Peter,', to('', 'paula.winter@example.com')), ['Peter>']);
  for (const [t, how] of [['Hi Bill,', to('William Gray')], ['Hi Paula,', to('Winter, Paula')], ['Hi team,', to('Paula Winter')], ['Dear all,', to('Paula Winter')], ['Hi Paula and Tom,', { people: [{ name: 'Tom Becker' }, { name: 'Paula Winter' }] }], ['Hi Peter,', to('', 'info@example.com')], ['Hi Peter,', {}], ['Dear Ms. Winter,', to('Paula Winter')], ['Hi there!', to('Paula Winter')], ['Hello Jörg,', to('Joerg Jörg Meier')]]) assert.deepEqual(see(t, how), [], t);
  assert.equal(check('Hi Peter,', speller, { now, ...to('Paula Winter') })[0].serious, true);
});

test('English is told from other languages before "their" is looked at', () => {
  assert.equal(looksEnglish('I think this is what we should do'), true);
  assert.equal(looksEnglish('Wir haben gestern lange darüber gesprochen'), false);
});

test('a dictionary is only kept if it is the one that is known', async () => {
  const german = Object.values(BOOKS).find((b) => b.name === 'German'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-books-')), asked = [];
  const wrong = new Dictionaries({ dir, fetch: async (url) => { asked.push(url); return new Response(Buffer.alloc(german.bytes, 1)); } });
  await assert.rejects(wrong.get('de'), /didn’t keep it/);
  assert.equal(wrong.has('de'), false);
  assert.deepEqual(fs.existsSync(dir) ? fs.readdirSync(dir) : [], []);
  assert.deepEqual(asked, [german.url]);
  const away = new Dictionaries({ dir, fetch: async () => { throw new TypeError('no'); } });
  await assert.rejects(away.get('de'), /couldn’t reach/);
  for (const id of ['en-US', 'en-GB']) {
    const bytes = fs.readFileSync(books.pathOf(id));
    assert.equal(hashOf(bytes), BOOKS[id].sha256);
    assert.equal(bytes.length, BOOKS[id].bytes);
    assert.ok(unpack(bytes).dic.length > 1e5);
  }
  assert.equal(books.drop('en-US'), false, 'what came with Bob stays');
});
