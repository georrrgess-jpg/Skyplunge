'use strict';
// The names of their own world are written right: what they have told him about, and spellings they have taught him.
const test = require('node:test');
const assert = require('node:assert/strict');
const names = require('../src/main/parts/names');
const { vocabulary } = require('../src/main/hearing');
const { Listener } = require('../src/main/listen');

function part(over = {}, parts = {}) {
  const values = { spellings: {}, memory: true, ...over };
  let skill;
  const talk = { use: (s) => (skill = s), stt: new Listener(() => 'k') };
  const api = names({ talk, parts, settings: { get: (k) => values[k], set: (p) => Object.assign(values, p) } });
  const say = async (t, about) => (await skill.match(t, about)?.run())?.answer || null;
  return { api, talk, values, say };
}

test('a spelling is taught once, and from then on the name is written like that', async () => {
  const b = part(), got = [];
  assert.match(await b.say('Shivon is spelled S-I-O-B-H-A-N.'), /Siobhan/);
  b.talk.stt.on('final', (t) => got.push(t));
  b.talk.stt.final('Send an email to Shivon about SHIVON’s dog.', {});
  assert.deepEqual(got, ['Send an email to Siobhan about Siobhan’s dog.']);
  assert.match(await b.say('When I say Kayla, I mean Cayla'), /Cayla/);
  assert.match(await b.say('My last name is spelled O-K-A-F-O-R.'), /Okafor/);
  assert.ok(b.talk.theirNames().includes('Okafor'), 'he listens for it as well');
  assert.match(await b.say('Forget how Siobhan is spelled'), /Forgotten/);
  assert.equal(b.values.spellings.shivon, undefined);
  for (const t of ['The report is written in English.', 'The word is written on the wall.', 'My name is spelled with a C.', 'How is Siobhan spelled?', 'When I say go, I mean start.', 'When I say there I mean Their']) assert.equal(await b.say(t), null, t);
  assert.equal(await b.say('Shivon is spelled S-I-O-B-H-A-N.', { running: true }), null);
});

test('a name of three letters is a name too, and not written in big letters', async () => {
  const b = part(), got = [];
  assert.match(await b.say('Lin is spelled L Y N.'), /Lyn\b/);
  b.talk.stt.on('final', (t) => got.push(t));
  b.talk.stt.final('Write to Anne, A N N, about lunch.', {});
  assert.deepEqual(got, ['Write to Ann about lunch.']);
});

test('spelled in passing, it is one name and not two, and he keeps it', () => {
  const b = part(), got = [];
  b.talk.stt.on('final', (t) => got.push(t));
  for (const t of ['Send an email to Shivon, S-I-O-B-H-A-N, about lunch.', 'Call Shivon.', 'Write to Kathryn, that’s K-A-T-H-R-Y-N.', 'We have Tom, D-A-D and me.']) b.talk.stt.final(t, {});
  assert.deepEqual(got, ['Send an email to Siobhan about lunch.', 'Call Siobhan.', 'Write to Kathryn.', 'We have Tom, D-A-D and me.']);
});

test('he listens for the people and places he has been told about, before the names of programs', () => {
  const items = [{ text: 'Dana is my manager' }, { text: 'Dr. Okafor works on Fern Street' }, { text: 'I drink my coffee black' }, { text: 'Always write in English' }, { text: 'I have Crohn disease' }, { text: 'My therapist is Lindqvist' }];
  const parts = { memory: { memory: { items } }, tasks: { list: () => [{ title: 'Call Priya about the Mercer contract' }, { title: 'Milk' }] } };
  const b = part({}, parts), theirs = b.talk.theirNames();
  assert.deepEqual(['Priya', 'Mercer', 'Dana', 'Okafor', 'Fern Street'].filter((n) => !theirs.includes(n)), []);
  assert.ok(!theirs.some((n) => /Milk|Always|coffee|Call|Crohn|Lindqvist/.test(n)), theirs.join());
  const words = vocabulary({ theirs, apps: Array.from({ length: 90 }, (_, i) => ({ name: `Program${String.fromCharCode(65 + (i % 26))}${i}x` })) });
  assert.ok(words.length <= 80 && words.indexOf('Dana') < 12);
  assert.ok(!part({ memory: false }, parts).talk.theirNames().includes('Dana'), 'not what is not to be remembered');
});
