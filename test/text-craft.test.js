'use strict';
// "Highlight and ask", the finer points: what is understood, what is checked and mended, what is put together
// without asking again, how mistakes are corrected one by one, and how a text is read aloud.
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand, followUp, onReading } = require('../src/main/text/wishes');
const { demands, together, check, locate, sentences, countOf } = require('../src/main/text/demands');
const { tongueOf } = require('../src/main/text/tongue');
const { editsIn, apply, differences } = require('../src/main/text/mistakes');
const { cut, settled, spliced, without, swapped } = require('../src/main/text/craft');
const { toMarks, unmarked } = require('../src/main/text/marks');
const { fit } = require('../src/main/text/fit');
const { spoken, lines } = require('../src/main/text/spoken');
const { Reader, pieces } = require('../src/main/text/reader');
const { Voice } = require('../src/main/voice');
const { desk, slip, wanted, given } = require('./text-bench');
const bench = require('./corpus/text-bench.json');
const { slips, fine, LONG } = require('./corpus/text-slips');
const { sleep } = require('./rig');

test('many more ways to say it are understood, and what is meant for others is left alone', () => {
  const missed = ['What does that mean in plain English?']; // "that" may just as well be what Bob has said last
  for (const [s, want] of bench.wishes) if (!missed.includes(s)) assert.equal(understand(s)?.do ?? null, want, s);
  for (const [s, want] of bench['more wishes']) assert.equal(understand(s)?.do ?? null, want, s);
  for (const s of bench['not for a text']) assert.equal(understand(s), null, s);
  for (const [s, want] of bench['more follow']) assert.equal(followUp(s)?.do ?? 'none', want, s);
  for (const [s, want] of bench.follow) assert.equal(followUp(s)?.do ?? 'none', want, s);
  for (const [s, want] of bench.reading) assert.equal(onReading(s), want, s);
  assert.equal(understand('Make this shorter and more formal, and in German').to, 'German');
  assert.deepEqual(understand('Translate the second paragraph to Spanish').part, { unit: 'paragraph', from: 1, count: 1 });
  assert.deepEqual(understand('Rewrite this but keep the first line').spare, { unit: 'line', from: 0, count: 1 });
  assert.deepEqual(understand('Replace Sam with Anna in this').swap, ['Sam', 'Anna']);
});

test('the rules get ready only when a sentence begins like one of them', () => {
  const { exec } = RegExp.prototype, long = new Set();
  RegExp.prototype.exec = function (s) {
    if (this.source.length > 900 && !/hiya|mhm/.test(this.source)) long.add(this);
    return exec.call(this, s);
  };
  try {
    understand('What is the weather in Paris tomorrow');
    understand('Open Chrome and go to my mail');
  } finally {
    RegExp.prototype.exec = exec;
  }
  assert.ok([...long].filter((r) => /friendl|selected/.test(r.source)).length <= 1, `${long.size}`);
});

test('what can be checked of a wish', () => {
  const of = (w) => demands(w);
  assert.deepEqual([of('in two sentences').size.min, of('in two sentences').size.max], [2, 2]);
  assert.deepEqual([of('under 100 words').size.max, of('max 50 words').size.max, of('at least 3 paragraphs').size.min], [99, 50, 3]);
  assert.equal(of('rewrite the first two sentences').size, undefined, 'that is which, not how many');
  assert.deepEqual(of('rewrite this without the words very and really').without, ['very', 'really']);
  assert.deepEqual([of('make this half as long').than, of('a bit longer').than, of('no longer than 2 sentences').than], ['half', 'longer', undefined]);
  assert.equal(of('in German please').to, 'German');
  const both = together(of('under 50 words, in German'), of('longer'));
  assert.deepEqual([both.size, both.than, both.to], [undefined, 'longer', 'German'], 'what they say now goes before what they said');
  assert.equal(together(of('shorter'), of('friendlier')).than, undefined, '"shorter" was about the version before');
});

test('languages are told apart, and nothing is said where it is not sure', () => {
  const t = { en: 'We will send you the new contract when it is ready.', de: 'Wir schicken Ihnen den neuen Vertrag, wenn er fertig ist.', fr: 'Nous vous enverrons le nouveau contrat quand il est prêt.', es: 'Le enviaremos el nuevo contrato cuando esté listo para usted.', nl: 'Wij sturen u het nieuwe contract als het klaar is.', ja: '新しい契約書をお送りします。', cyr: 'Мы пришлём вам новый договор.' };
  for (const [code, text] of Object.entries(t)) assert.equal(tongueOf(text), code, text);
  for (const text of ['Acme Corp', 'OK', '12 March', 'Tokyo Paris London Rome Berlin']) assert.equal(tongueOf(text), '', text);
});

test('good answers pass: other forms of a number, a time or a date are no mistake', () => {
  for (const [text, wish, reply] of fine) {
    const w = understand(wish);
    assert.deepEqual(check(reply, text, w.demands), [], `${wish}: ${reply.slice(0, 60)}`);
  }
});

test('the slips that models make do not get into the document', async (t) => {
  for (const s of slips) {
    const b = await slip(s, t);
    assert.ok(s[5](b.e.text) && !b.card.shown, `${s[0]}: ${b.e.text}`);
    assert.ok(b.asked.length <= 2, `${s[0]}: asked at most once more`);
  }
});

test('what is still not met after a second try is said', async (t) => {
  const b = await desk({ t, text: LONG, answer: () => 'We move in spring. Each team packs. Take the stairs. Bye.' });
  await b.ask('Put this in two sentences');
  assert.equal(b.asked.length, 2);
  assert.match(wanted(b.asked[1]), /It has 4 sentences\. Exactly 2 sentences are wanted\./);
  assert.match(b.captions.at(-1), /^This is as close as I got: it’s 4 sentences\./);
});

test('spelling: only what is wrong is changed, and one can see what', async (t) => {
  const text = 'I recieve teh numbers on 14 March, see  you their.\n\n* a  list *\n';
  const b = await desk({ t, text, answer: () => 'recieve teh => receive the\nyou their => you there' });
  await b.ask('fix the spelling');
  assert.equal(b.e.text, 'I receive the numbers on 14 March, see  you there.\n\n* a  list *\n', 'the rest is letter for letter as it was');
  assert.match(b.captions.at(-1), /^Fixed 2 things: “receive the”, “there”\.$/);
  await b.ask('What did you change?');
  assert.match(b.cards.at(-1).text, /recieve teh → \*\*receive the\*\*/);
  assert.equal(b.asked.length, 1);
});

test('corrections find their place, or the text is written anew', async (t) => {
  assert.deepEqual(apply('the cat and the the dog', [['the the', 'the']]).text, 'the cat and the dog');
  assert.deepEqual(apply('teh one, tehran, teh two', [['teh two', 'the two'], ['teh', 'the']]).lost, [], 'never inside of another word');
  assert.equal(apply('It’s "their" book', [["It's \"their\"", 'It’s “there”']]).text, 'It’s “there” book', 'whatever the quotation marks look like');
  assert.equal(apply('a b', [['c', 'd']]).lost.length, 1);
  assert.deepEqual(['NOTHING', 'There are no mistakes.', 'It is already correct.'].map((x) => editsIn(x).none), [true, true, true]);
  assert.deepEqual(editsIn('teh => the (spelling)\n**a dog bark** => **a dog barks**').edits, [['teh', 'the'], ['a dog bark', 'a dog barks']], 'no remark or stars get into the text');
  assert.deepEqual(apply('isnt it', [['isnt it', 'isn’t it'], ['isnt', 'isn’t']]).lost, [], 'said twice');
  assert.deepEqual(differences('one two three', 'one too three four'), [['two', 'too'], ['three', 'three four']]);
  const b = await desk({ t, text: 'He go home.', answer: (body, n) => (n === 1 ? 'He goes hom => He goes home' : 'He goes home.') });
  await b.ask('fix the grammar');
  assert.equal(b.e.text, 'He goes home.');
});

test('back to a version, only a part, a part as it was, and a part out: without asking again', async (t) => {
  const text = 'Hi Sam,\n\nwe are late.\n\nCall me.';
  const b = await desk({ t, text, answer: (_, n) => ['Hello Sam,\n\nwe are a little late.\n\nDo call me!', 'Dear Sam,\n\nwe regret to be late.\n\nPlease call me.'][n - 1] });
  await b.ask('make this friendlier');
  await b.ask('more formal');
  await b.ask('The first one was better');
  assert.match(b.e.text, /^Hello Sam/);
  await b.ask('Use the second version');
  assert.match(b.e.text, /^Dear Sam/);
  await b.ask('Leave the greeting as it was');
  assert.equal(b.e.text, 'Hi Sam,\n\nwe regret to be late.\n\nPlease call me.');
  await b.ask('Only the last paragraph');
  assert.equal(b.e.text, 'Hi Sam,\n\nwe are late.\n\nPlease call me.');
  await b.ask('Drop the last paragraph');
  assert.equal(b.e.text, 'Hi Sam,\n\nwe are late.');
  assert.equal(b.asked.length, 2, 'two texts were written, the rest was put together');
  assert.equal(b.e.past.length, 1, 'and one undo is still enough');
  await b.ask('Mine was better');
  assert.equal(b.e.text, text);
});

test('only the part they mean goes out, and nothing else can change', async (t) => {
  const b = await desk({ t, text: 'Secret one.\n\nThe box is here.\n\nSecret two.', answer: () => 'Your box is here!' });
  await b.ask('Make the second paragraph friendlier');
  assert.equal(b.e.text, 'Secret one.\n\nYour box is here!\n\nSecret two.');
  assert.equal(given(b.asked[0]), 'The box is here.');
  assert.match(wanted(b.asked[0]), /Around it, not to be repeated:\n<around \w+>\nbefore it: Secret one\.\nafter it: Secret two\.\n/, 'the sentences beside it are only looked at');
  assert.equal(locate('one. two.', { unit: 'paragraph', from: 1, count: 1 }), null);
  assert.equal(sentences('Dr. Who came at 5 p.m. on Monday. He left! Really?').length, 3);
  assert.equal(spliced('a\n\nb', 'x', { unit: 'paragraph', from: 0, count: 1 }), null, 'not built alike');
  assert.equal(without('a\n\nb\n\nc', [3, 4]), 'a\n\nc');
});

test('names, lists, emojis and spaces need no model', async (t) => {
  for (const [text, wish, want] of [
    ['Sam and Sam’s dog', 'Replace Sam with Anna in this', 'Anna and Anna’s dog'], ['pear\nApple\nfig 10\nfig 9', 'Sort these lines alphabetically', 'Apple\nfig 9\nfig 10\npear'], ['a\nb', 'Number these lines', '1. a\n2. b'],
    ['Done 🎉 now 👍🏽', 'Remove the emojis from this', 'Done now'], ['one\ntwo-\nfold\n\nthree', 'Remove the line breaks from this', 'one twofold\n\nthree'], ['a  b   c', 'Remove the double spaces', 'a b c'], ['• a\n• b', 'Remove the bullet points', 'a\nb'],
  ]) {
    const b = await desk({ t, text, answer: () => assert.fail('no model') });
    await b.ask(wish);
    assert.equal(b.e.text, want, wish);
  }
  assert.equal(swapped('you are', ['you', 'we']), null, 'a pronoun takes the verb along, so that is for the model');
  const b = await desk({ t, text: 'One two three. Four.', readonly: true, answer: () => assert.fail('no model') });
  await b.ask('How many words is this?');
  assert.equal(b.captions.at(-1), 'It’s 4 words, in 2 sentences.');
});

test('a long text goes in parts at the same time, and all of it comes back', async (t) => {
  const text = Array.from({ length: 60 }, (_, i) => `Part ${i} begins. ${LONG}`).join('\n\n');
  assert.equal(cut(text).join(''), text);
  assert.ok(cut('x'.repeat(9000)).every((x) => x.length <= 4200));
  let now = 0, most = 0;
  const b = await desk({ t, text, answer: (body) => given(body).replace(/everybody/g, 'everyone') });
  const real = b.agent.socket.create;
  b.agent.socket.create = async (...x) => {
    most = Math.max(most, ++now);
    await sleep(5);
    return real(...x).finally(() => now--);
  };
  await b.ask('Make this more formal');
  assert.equal(b.e.text, text.replace(/everybody/g, 'everyone'));
  assert.ok(b.asked.length > 3 && most > 2, `${b.asked.length} parts, ${most} at a time`);
});

test('what is about the whole of a long text goes in one piece, and a part that cannot be done is told', async (t) => {
  const text = Array.from({ length: 24 }, (_, i) => `Part ${i} begins. ${LONG}`).join('\n\n');
  const one = await desk({ t, text, answer: (body) => `${given(body)}\n\nThank you!` });
  await one.ask('Add a thank you at the end of this');
  assert.equal(one.asked.length, 1, 'not a thank you after every part');
  assert.equal(one.e.text, `${text}\n\nThank you!`);
  const b = await desk({ t, text, answer: (body) => (given(body).includes('Part 0 ') ? 'CANNOT' : given(body).replace(/everybody/g, 'everyone')) });
  await b.ask('Make this more formal');
  assert.ok(b.e.text.startsWith(text.slice(0, 300)) && b.e.text.endsWith(text.slice(-300).replace(/everybody/g, 'everyone')));
  assert.match(b.captions.at(-1), /1 of \d parts could not be done and stayed as they were\.$/);
});

test('a language that is only named in passing is not asked for', () => {
  const of = (s) => understand(s).demands;
  assert.equal(of('Translate this but keep the product names in English').to, undefined);
  assert.deepEqual(check('Bitte schicken Sie uns die Zahlen, wenn Sie Zeit haben.', 'Please send us the numbers when you have time.', of('Translate this but keep the product names in English')), []);
  assert.deepEqual([of('Get this into proper German').to, of('Put this into simple English').to], ['German', 'English']);
  for (const s of ['Correct my French here', 'Clean up the grammar in this', 'Fix whatever is wrong with this sentence']) assert.equal(understand(s).fix, true, s);
});

test('the new words are seen while they are written, on the bar or on the card', async (t) => {
  const b = await desk({ t, text: LONG, step: 1, piece: 40, answer: () => LONG.replace('everybody', 'everyone') });
  await b.ask('Make this more formal');
  assert.ok(b.seen.at > 0);
  const c = await desk({ t, text: LONG, readonly: true, step: 1, piece: 40, answer: () => LONG.replace('everybody', 'everyone') });
  await c.ask('Make this more formal');
  assert.ok(c.cards[0].busy && !c.cards.at(-1).busy && c.cards.at(-1).text.includes('everyone'));
});

test('a table, underlined words and what is struck out keep their look, and a picture is never lost', async (t) => {
  const html = '<table><tr><th>Name</th><th>Age</th></tr><tr><td><p>Ann</p></td><td><b>31</b></td></tr></table><p>See <u>this</u> and <s>that</s></p>';
  const m = toMarks(html);
  assert.equal(m.text, '| Name | Age |\n| --- | --- |\n| Ann | **31** |\nSee <u>this</u> and ~~that~~');
  assert.equal(unmarked(m.text), 'Name\tAge\nAnn\t31\nSee this and that');
  assert.match(fit({ text: 'a\nb', font: '' }, m.text, { rich: true }).html, /<td[^>]*><b>31<\/b><\/td>.*<u>this<\/u> and <s>that<\/s>/);
  assert.deepEqual([toMarks('<p>Hi <img alt="😀" src="x"></p>').text, toMarks('<p>Hi <img src="x"></p>').pictures], ['Hi 😀', 1]);
  const b = await desk({ t, text: 'Look at this one here', html: '<p>Look at <img src="a.png"> this one here</p>', answer: () => 'Please look at this one here' });
  await b.ask('Make this more polite');
  assert.equal(b.e.text, 'Look at this one here');
  assert.match(b.captions.at(-1), /picture/);
  assert.equal(b.card.now.replace, true, 'they may still say so');
});

test('they click elsewhere in the same text meanwhile: it goes where it was, unless they type or it stands there twice', async (t) => {
  for (const [text, still, want] of [['Hi Sam.\n\nSend it now.\n\nAnn', 0, 'Hi Sam.\n\nPlease send it.\n\nAnn'], ['Hi Sam.\n\nSend it now.\n\nAnn', 5000, null], ['Send it now.\n\nSend it now.', 0, null]]) {
    const b = await desk({ t, text, selected: 'Send it now.', first: 30, answer: () => 'Please send it.' });
    b.selection.times.still = still;
    b.uia.again = async (words) => b.e.text.split(words).length === 2 && !!b.e.select(words);
    const going = b.ask('Make this friendlier');
    while (!b.asked.length) await sleep(1);
    b.e.select('');
    b.input.emit('user', { pressed: true });
    await going;
    assert.equal(b.e.text, want ?? text);
    assert.equal(b.card.shown, !want);
  }
});

test('it stands there as the old one did', () => {
  assert.equal(settled('The new figures.', 'the numbers now', { wish: 'reword this' }), 'the new figures');
  assert.equal(settled('Could you send it?', 'can you send it', { wish: 'more polite' }), 'Could you send it?');
  assert.equal(settled('Hello there', '“Hi there”', {}), '“Hello there”');
  assert.equal(settled('The meeting is about money.', 'The meeting is about', { wish: 'finish this sentence' }), 'The meeting is about money.');
  assert.equal(settled('a\nb', '1. x\n2. y', { shape: true }), 'a\nb', 'unless the shape is what they wanted');
});

// --- reading aloud ------------------------------------------------------------------------------------
test('a text is read as a person would', () => {
  for (const [text, want] of [
    ['It costs $1,250.50, i.e. approx. 12% more.', 'It costs 1,250 dollars and 50 cents, that is approximately 12 percent more.'],
    ['See https://www.example.org/a/b?c=1.', 'See a link to example dot org.'], ['Write to jo.lee@example.org', 'Write to jo dot lee at example dot org'],
    ['Pick 10-12 of them, e.g. No. 7', 'Pick 10 to 12 of them, for example number 7'], ['Call 555-123-4567', 'Call 555-123-4567'], ['On 2026-03-04, 5 km away', 'On March 4, 2026, 5 kilometers away'],
    ['Milk, eggs etc.', 'Milk, eggs et cetera.'], ['Great 🎉 & **bold** → next!!', 'Great and bold, then next!'], ['$3M and 1 km', '3 million dollars and 1 kilometer'], ['3/4 cup and/or 1 1/2 cups', 'three quarters cup and or 1 and a half cups'],
    ['Call +1 (415) 555-2671 @ noon', 'Call +1 (415) 555-2671 at noon'], ['Bake 25-30 min.', 'Bake 25 to 30 minutes.'], ['Mix 250g flour, 1/2 tsp salt', 'Mix 250 grams flour, half a teaspoon salt'], ['Chapter IV: -5°C', 'Chapter 4: minus 5 degrees Celsius'],
    ['*** IMPORTANT ***', 'IMPORTANT'], ['5 × 3 = 15, a 3 x 4 grid', '5 times 3 equals 15, a 3 by 4 grid'], ['12 Baker St., $45/month', '12 Baker Street, 45 dollars a month'], ['See vol. 2 of St. Mary', 'See volume 2 of Saint Mary'],
    ['It brings in $1.5M/year.', 'It brings in 1.5 million dollars a year.'],
  ]) assert.equal(spoken(text), want);
  assert.deepEqual(lines('# Q3 report\n\n1. Open it\n2. Close it\n\n| Name | Age |\n|---|---|\n| Ann | 31 |').map((l) => l.say), ['quarter 3 report.', '1. Open it.', '2. Close it.', 'Name, Age.', 'Ann, Age: 31.']);
  assert.deepEqual(lines('This line was broken by hand in the middle of the\nsentence. And so on.').map((l) => l.say), ['This line was broken by hand in the middle of the sentence.', 'And so on.']);
  assert.equal(lines('Das sind ca. 5 km bis nach Hause und nicht weiter.')[0].say, 'Das sind ca. 5 km bis nach Hause und nicht weiter.', 'other languages are left to the voice');
});

/** A reader with a voice that takes 50 ms for a letter, and a clock that is set by hand. */
function reading(t, text) {
  const said = [], talk = Object.assign(new (require('events'))(), { spoken: '', setState() {} }), speaker = new (require('events'))();
  let now = 1000, until = 0;
  Object.assign(speaker, { mode: () => 'natural', left: () => Math.max(0, until - now), stop: () => ((until = 0), speaker.emit('silence')), say: (words, how) => (said.push({ words, ...how }), (until = Math.max(now, until) + (words.length * 50) / (how.tempo || 1))) });
  const r = new Reader({ speaker, talk, agent: new (require('events'))(), settings: { get: () => 'natural' }, now: () => now });
  t.after(() => r.close());
  r.begin(text);
  return { r, said, later: (ms) => ((now += ms), r.feed()) };
}

test('a picture as text, or a page of blank lines, does not hold him up', () => {
  const { check, demands } = require('../src/main/text/demands'), { lines } = require('../src/main/text/spoken');
  for (const t of ['aB3+'.repeat(20000), `${'\n'.repeat(60000)}x`, '('.repeat(60000)]) {
    const from = process.cpuUsage().user;
    check(t, t.slice(0, -1), demands('make it shorter'));
    lines(t);
    assert.ok(process.cpuUsage().user - from < 3e6, `${JSON.stringify(t.slice(0, 4))} took ${Math.round((process.cpuUsage().user - from) / 1e3)} ms`);
  }
});

test('back a sentence, again, on to the next paragraph, and faster', (t) => {
  const text = 'One is the first sentence here. Two is the second sentence. Three is the third one. Four comes after it.\n\nFive begins a new paragraph and is a long sentence. Six ends it.';
  const { r, said, later } = reading(t, text);
  assert.match(said[0].words, /^One .* Four comes after it\.$/);
  later(32 * 50 + 1400); // in the middle of the second one
  assert.equal(r.at(), 1);
  r.act('back');
  assert.match(said.at(-1).words, /^Two/);
  later(1500);
  r.act('earlier');
  assert.match(said.at(-1).words, /^One/);
  later(1000);
  r.act('next paragraph');
  assert.match(said.at(-1).words, /^Five/);
  r.act('last paragraph');
  assert.match(said.at(-1).words, /^One/);
  later(1000);
  r.act('faster');
  assert.ok(said.at(-1).tempo > 1.1 && /^One/.test(said.at(-1).words), 'from the sentence he is in');
  r.act('normal');
  assert.equal(said.at(-1).tempo, undefined);
  r.act('pause');
  r.act('on');
  assert.match(said.at(-1).words, /^One/);
  assert.equal(pieces(text).join(' '), text.replace('\n\n', ' '));
});

test('"read from here" goes on to the end of the document', async (t) => {
  const b = await desk({ t, text: `Before.\n\nHere it begins now.\n\n${LONG}`, selected: 'Here it begins now.', answer: () => assert.fail('no model') });
  const said = [];
  Object.assign(b.voice, { say: (x) => said.push(x), left: () => 0 });
  await b.ask('Read from here');
  await sleep(300);
  assert.match(said.join(' '), /^Here it begins now\..*The new office opens/);
});

test('a line has its own speed: told to the voice before it, and kept apart from the same line at the usual one', async () => {
  const v = new Voice({ getKey: () => 'k', mode: () => 'natural', dir: '/nowhere' }), sent = [], line = { send: (x) => sent.push(JSON.parse(x)), readyState: 1 };
  v.ready = async () => line;
  v.say('Hello there you.', { tempo: 1.35 });
  await sleep(5);
  assert.deepEqual(sent.map((x) => x.type), ['session.update', 'response.create']);
  assert.ok(sent[0].session.audio.output.speed > 1.4);
  v.stop();
  v.say('Another line.');
  await sleep(5);
  assert.equal(sent.findLast((x) => x.type === 'session.update').session.audio.output.speed, 1.1, 'and back for the next one');
  v.stop();
  const heard = [];
  v.on('windows', (...x) => heard.push(x));
  v.say('Hello.', { as: 'windows', tempo: 0.85 });
  assert.deepEqual(heard, [['Hello.', false, 0.85]]);
  v.stop();
});
