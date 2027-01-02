'use strict';
// Small things of a day as people say them: signs that are spoken, two songs at once, a saying about the sound, who nags, how
// many rounds are left.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const dialect = require('../src/main/dialect');
const { readings } = require('../src/main/plainer');
const { spokenName, offSaid } = require('../src/main/library/spoken-name');
const { asSaid } = require('../src/main/dictation/words');
const { understand } = require('../src/main/widgets/phrases');
const { rig, sleep } = require('./rig');

test('the words for signs become signs in a name, and what Windows allows in none becomes the nearest', () => {
  for (const [said, name, off] of [
    ['Invoice May slash June, colon, paid, question mark', 'Invoice May-June - paid', '/:?'], ['Plan B underscore final', 'Plan B_final', ''], ['Minutes colon board', 'Minutes - board', ':'],
    ['What now?', 'What now', '?'], ['AC slash DC', 'AC-DC', '/'], ['Smith, comma, John', 'Smith, John', ''],
    ['Colon cancer study', 'Colon cancer study', ''], ['My dash to the coast', 'My dash to the coast', ''], ['Tom & Jerry v2.1', 'Tom & Jerry v2.1', ''],
  ]) {
    const got = spokenName(said);
    assert.equal(got.name, name, said);
    assert.equal(got.off.join(''), off, said);
  }
  assert.equal(offSaid([]), '');
  assert.match(offSaid(['/', '?']), /no \/ and \? in names/);
});

test('a note has the signs that were spoken, and everyday words stay words', () => {
  assert.equal(asSaid('Aunt May said, quote, never wash a good pan, unquote, and she was right.'), 'Aunt May said, "never wash a good pan", and she was right.');
  assert.equal(asSaid('Call at nine, full stop'), 'Call at nine.');
  for (const s of ['Ask for a quote for the roof.', 'The Victorian period was long.', 'Add a dash of salt, and stir']) assert.equal(asSaid(s), s);
});

test('other ways to say it that are plainly the same', () => {
  const one = (t) => dialect.readings(t)[0];
  assert.equal(one('Bit quieter.'), 'a bit quieter');
  assert.equal(one('Skip this song and the next one as well.'), 'skip the next two songs');
  assert.equal(one('I have to feed the cat at six every single day, weekends too. Can you nag me?'), 'remind me to feed the cat at six every single day');
  assert.equal(one('Pester me at four to call the vet'), 'remind me at four to call the vet');
  assert.equal(one('Shopping list: mac and cheese, salt and vinegar crisps, and bread.'), 'add mac and cheese, salt and vinegar crisps, and bread to my shopping list');
  for (const t of ['Bob please, you make free the disc, is all full, computer very slow.', 'Can you make more space on my disk?', 'you make empty the disk']) assert.equal(one(t.replace(/^Bob please, /, '')), 'what\'s taking up space on my pc', t);
  for (const t of ['Make a disk image', 'make the disk', 'make the disc spin faster', 'format the disk']) assert.ok(!dialect.readings(t).includes('what\'s taking up space on my pc'), t);
  for (const t of ['He always nags me.', 'Don’t bug me until six.', 'Stop nagging me.', "Shopping list: what's on it?"]) assert.ok(!dialect.readings(t).some((r) => /^(?:remind|add)/.test(r)), t);
  assert.ok(readings('The letters are far too small for me here.', { browser: true }).includes('zoom in a lot'));
  assert.ok(!readings('The letters are far too small for me here.', { browser: false }).some((r) => /zoom/.test(r)), 'only a page is made larger like that');
});

test('"up to eleven" is louder, and a figure that goes the other way is done and said', async (t) => {
  const b = rig(t), set = [];
  let level = 40;
  b.uia.sound = async () => ({ level, muted: false });
  b.talk.system = { ...b.talk.system, setVolume: (n) => (set.push(n), (level = n), true) };
  await b.talk.start();
  const say = async (text) => { b.say(text); await b.idle(); for (let i = 0; i < 60 && !/Volume at/.test(b.captions.at(-1) || ''); i++) await sleep(20); return b.captions.splice(0).join(' '); };
  assert.match(await say('Turn it up to eleven!'), /70%.*[Ee]leven percent would have been quieter/);
  assert.match(await say('Turn it up to 20.'), /20%. It was 70% before/);
  assert.doesNotMatch(await say('Turn it down to 11.'), /before|quieter/);
  assert.deepEqual(set, [70, 20, 11]);
});

test('how many more: only while rounds are running, and bare only for sport', () => {
  const now = Date.now(), at = (text, data) => understand(text, { now, recent: null, shown: data ? [{ id: 'f', kind: 'focus', data }] : [], items: [] });
  const sport = { mode: 'interval', rounds: 8, round: 2, phase: 'work', ends: now + 9e4 }, work = { rounds: 4, round: 1, phase: 'work', ends: now + 9e5 };
  for (const t of ['How many more?', 'how many rounds are left', 'how many to go', 'what round am i on']) assert.equal(at(t, sport)?.how, 'left', t);
  assert.notEqual(at('how many more?', work)?.how, 'left');
  assert.equal(at('how many more rounds', work)?.how, 'left');
  assert.notEqual(at('how many more?', null)?.how, 'left');
});

test('"do my invoice" and "have a look" are orders and no questions', () => {
  const { asking } = require('../src/main/talk/wishes');
  for (const t of ['do I need a coat', 'have they won', 'do you know the way', 'what’s on today', 'and is it cold', 'do any of my files have a tax number']) assert.equal(asking(t), true, t);
  for (const t of ['do my weekly invoice', 'do the backup', 'do that again', 'have a look at my mail', 'have him call me']) assert.equal(asking(t), false, t);
});

test('three questions in one breath: those that are known here are answered at once, the third goes to the model alone', () => {
  const { some } = require('../src/main/talk/wishes');
  const known = (p) => (/weather|umbrella|laptop|time is it/i.test(p) ? p : '');
  assert.deepEqual(some('Do I need an umbrella today, what do you write in a card for a teacher, and is it normal that the laptop’s this loud?', { known }).length, 3);
  assert.equal(some('Is it safe to sleep with a fan on, and what time is it in Rome', { known }).at(-1), 'Is it safe to sleep with a fan on');
  assert.equal(some('What do you write in a card for a teacher, and is it still that loud on the laptop', { known }), null, 'this “it” is something they have spoken of');
});

test('a picture of the screen that is only saved: he says where it is', async (t) => {
  const b = rig(t);
  b.talk.saveScreenshot = async () => '/home/me/Pictures/Bob/Screenshot 1.png';
  await b.talk.start();
  const say = async (text) => { b.captions.length = 0; b.say(text); await b.idle(); for (let i = 0; i < 80 && !/^Took/.test(b.captions.at(-1) || ''); i++) await sleep(20); return b.captions.at(-1); };
  assert.equal(await say('Take a screenshot, then minimise everything.'), 'Took a screenshot and minimized everything. The picture is in Pictures, in the folder Bob.');
  assert.equal(await say('take a screenshot'), 'Took a screenshot. The picture is in Pictures, in the folder Bob.');
  assert.equal(await say('take a screenshot and paste it'), 'Took a screenshot and pasted it');
});

test('a note is written once with its quotation marks, and read back on "read it back to me"', () => {
  const now = Date.now(), a = { id: 'a', kind: 'note', data: { text: 'Buy stamps' } }, b = { id: 'b', kind: 'note', data: { text: 'Call Theo' } };
  const at = (text, more = {}) => understand(text, { now, shown: [a, b], items: [a, b], recent: { id: 'b', at: now - 2000 }, ...more });
  const down = at('Write this down word for word: Aunt May said, quote, never wash a good pan, unquote, and she was right.');
  assert.equal(down.act, 'note');
  assert.match(down.text, /^Aunt May said, "never wash a good pan", and she was right/);
  assert.deepEqual([at('Read it back to me.'), at('read that out')].map((r) => [r?.act, r?.id]), [['say', 'b'], ['say', 'b']]);
  assert.equal(at('what’s my latest note', { recent: null })?.id, 'b');
  assert.equal(at('read it back to me', { recent: null }), null, 'nothing was just written');
});
