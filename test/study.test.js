'use strict';
// The study coach: when cards come back, whether an answer is right, what is said about it, how
// cards are made from notes, and whole quizzes with Bob, the page and a scripted model.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fresh, review, dueOn, allowance, round, topics, strength, dayOf, startOf } = require('../src/main/study/schedule');
const { judge, vocabulary, inDigits } = require('../src/main/study/grading');
const { understand, during } = require('../src/main/study/phrases');
const { make, cut, checked } = require('../src/main/study/maker');
const { Decks } = require('../src/main/study/store');
const { Quiz } = require('../src/main/study/quiz');

const DAY = 86400e3;
const card = (q, a, more = {}) => ({ q, a, topic: 'Cells', from: `${q} ${a}.`, hint: 'Think of energy', ...more });
const CARDS = [card('What makes most of a cell’s energy?', 'Mitochondria', { also: ['the mitochondrion'] }), card('When was the cell discovered?', '1665', { topic: 'History' }), card('What does the nucleus hold?', 'DNA', { also: ['genetic material'] })];
const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-study-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('a card comes back after a day, three, and then ever later, and the next day once it was not known', () => {
  let c = fresh(), day = 100;
  const gaps = [];
  for (let i = 0; i < 6; i++) (c = review(c, 'right', day)), gaps.push(c.due - day), (day = c.due);
  assert.deepEqual(gaps.slice(0, 2), [1, 3]);
  assert.ok(gaps.every((g, i) => !i || g > gaps[i - 1]), gaps.join());
  const ease = c.ease, missed = review(c, 'wrong', day);
  assert.deepEqual([missed.due - day, missed.ease < ease], [1, true]);
  const almost = review(c, 'almost', day);
  assert.ok(almost.due > day + 1 && almost.due < review(c, 'right', day).due);
  assert.equal(review(missed, 'right', day).due, day + 1, 'known in the same round: it still comes back tomorrow');
  assert.equal(review(c, 'right', c.due - 1).due, c.due, 'asked before its day changes nothing');
  assert.ok(review({ ...c, gap: 10, last: 90, due: 100 }, 'right', 140).gap > review({ ...c, gap: 10, last: 90, due: 100 }, 'right', 100).gap, 'known after a long time: it sits well');
  assert.ok(review({ ...c, gap: 360 }, 'right', day).gap <= 365);
});

test('all cards are seen before the exam, and come back before it', () => {
  const today = 1000, exam = 1004;
  let cards = Array.from({ length: 60 }, (_, i) => ({ id: i, topic: 'A', ...fresh() }));
  for (let day = today; day < exam; day++) {
    const list = round(cards, day, { exam, most: 99 });
    if (day === today) assert.equal(allowance(cards, day, exam), 15);
    cards = cards.map((c) => (list.includes(c) ? { ...c, ...review(c, 'right', day, exam) } : c));
    assert.ok(cards.every((c) => c.due === null || c.due <= exam), `day ${day}`);
  }
  assert.ok(cards.every((c) => c.last !== null));
  assert.equal(allowance(cards.map((c) => ({ ...c, ...fresh() })), today), 10, 'without one, ten a day');
  assert.equal(dueOn([{ ...fresh(), topic: 'A', due: 1050, gap: 60, last: 990, marks: [1] }], 1003, exam).back, 1, 'one that would come after it comes the day before');
  // A card brought forward for the exam keeps its gap: known after two days, it is not gone for weeks afterwards.
  const early = review({ ...fresh(), gap: 8, due: 1003, first: 990, last: 1001, marks: [1] }, 'right', 1003, exam), after = review(early, 'right', exam, exam);
  assert.deepEqual([early.gap, early.due, after.gap, after.due], [8, exam, 8, exam + 8]);
});

test('weak topics come first, and more often', () => {
  const good = { ...fresh(), due: 20, gap: 15, last: 5, marks: [1, 1], topic: 'Good' }, bad = { ...fresh(), due: 20, gap: 15, last: 5, marks: [0, 0], topic: 'Bad' };
  const cards = [{ ...good, id: 1, due: 10 }, { ...bad, id: 2, due: 10 }, { ...good, id: 3 }, { ...bad, id: 4 }];
  assert.deepEqual(round(cards, 10).map((c) => c.id), [2, 1, 4]);
  assert.deepEqual(topics(cards, 10).map((t) => [t.topic, t.weak]), [['Bad', true], ['Good', false]]);
  assert.deepEqual(round([{ ...good, id: 3 }], 10), [], 'nothing is due');
  assert.equal(round([{ ...good, id: 3 }], 10, { all: true }).length, 1);
  assert.ok(strength(good, 60) < strength(good, 10));
});

test('days are those of the calendar here, also when the clocks change', () => {
  const at = new Date(2026, 2, 8, 23, 59).getTime();
  assert.equal(dayOf(at + 60e3) - dayOf(at), 1);
  assert.equal(new Date(startOf(dayOf(at))).getHours(), 0);
});

test('what can be told here is told here, and the rest is unsure', () => {
  const is = (a, said, more = {}, o) => judge({ q: '', a, also: [], ...more }, said, o);
  for (const said of ['mitochondria', 'The mitochondria.', 'um, I think it’s the mitochondria', 'Mitochondrion', 'It’s the mitochondria, right?']) assert.equal(is('Mitochondria', said, { also: ['mitochondrion'] }), 'right', said);
  assert.equal(is('Mitochondria', 'mitochondira'), 'spelled');
  assert.equal(is('Mitochondria', 'mitochondira', {}, { spoken: true }), 'right');
  for (const [a, said] of [['1945', 'nineteen forty-five'], ['1945', 'in 1945'], ['206', 'two hundred and six'], ['206 bones', '206'], ['3 million', 'three million'], ['red, white and blue', 'blue, white, red'], ['The second law', '2nd law'], ['25 km', '25km']]) assert.equal(is(a, said), 'right', `${a}: ${said}`); // a number counts without the word behind it, too
  assert.equal(is('1945', '1939'), 'wrong');
  for (const [a, said] of [['Mitochondria', 'the nucleus'], ['Mitochondria', 'not the mitochondria'], ['Mitochondria', 'mitochondria or the nucleus'], ['The heart pumps blood into the lungs', 'the lungs pump blood into the heart'], ['1945', 'around 1945 to 1950'], ['DNA', ''], ['Photosynthesis', 'plants make sugar from light']]) assert.equal(is(a, said), 'unsure', said);
  const others = vocabulary([{ a: 'afferent', q: '' }, { a: 'effluent', q: '' }, { a: 'affluent', q: '' }]);
  assert.notEqual(is('effluent', 'affluent', {}, { others }), 'spelled');
  assert.notEqual(is('absorption', 'adsorption'), 'spelled');
  assert.deepEqual(inDigits('eighteen hundred and twelve'.split(' ')), ['1812']);
});

test('what people say about studying', () => {
  const now = new Date(2026, 11, 22, 12).getTime(), u = (t) => understand(t, { now }); // a Tuesday
  assert.deepEqual([u('Quiz me on my biology notes').act, u('Quiz me on my biology notes').name], ['quiz', 'biology notes']);
  for (const t of ['Quiz me', 'test me please', 'Let’s study', 'start my quiz', 'quiz me on what I copied', 'study my history cards', 'quiz me on chapter 3.pdf']) assert.ok(u(t)?.act === 'quiz' && u(t).sure, t);
  assert.equal(u('quiz me on what I copied').here, true);
  assert.equal(u('quiz me on the French Revolution').notes, false, 'for the model, unless there is such a deck');
  for (const t of ['make a deck of slides about whales', 'make me a deck for my pitch', 'create a slide deck from my notes', 'build a deck for the board meeting']) assert.equal(u(t), null, `${t}: that is for PowerPoint`);
  for (const t of ['make a deck from my biology notes', 'make a deck for my chemistry exam', 'make a study deck for my lecture on cells', 'make flashcards from my biology presentation']) assert.equal(u(t)?.act, 'make', t);
  for (const t of ['make flashcards from my biology notes', 'Turn this into study cards', 'make me some study cards from what I copied']) assert.equal(u(t)?.act, 'make', t);
  for (const t of ['review this email', 'test the microphone', 'study the screen', 'open Chrome', 'make a table', 'I have a meeting on Friday', 'test my code', 'practise']) assert.ok(!u(t) || (u(t).act === 'quiz' && !u(t).sure), t);
  assert.deepEqual(u('I have a biology exam on Friday'), { act: 'exam', name: 'biology', day: Date.UTC(2026, 11, 25) / DAY });
  assert.deepEqual([u('my history test is tomorrow').name, u('my history test is tomorrow').day], ['history', Date.UTC(2026, 11, 23) / DAY]);
  assert.equal(u('what should I study today').act, 'due');
  assert.equal(u('how many cards are due').act, 'due');
  assert.equal(u('what am I weak at').act, 'weak');
  const said = { hint: ['hint', 'Give me a hint', 'help'], repeat: ['say that again', 'What was the question?'], skip: ['skip it', 'next', 'pass'], blank: ['I don’t know', 'no idea', 'tell me the answer'], mine: ['I was right', 'that’s what I said', 'mark it as correct'], explain: ['why?', 'Explain that'], stop: ['stop the quiz', 'that’s enough for today', 'end quiz'], how: ['how am I doing?', 'how many are left'] };
  for (const [act, list] of Object.entries(said)) for (const t of list) assert.equal(during(t), act, t);
  for (const t of ['mitochondria', 'open Chrome', 'the right ventricle', 'next to the heart', 'help cells divide']) assert.equal(during(t), '', t);
});

const NOTES = `The cell was discovered by Robert Hooke in 1665, when he looked at cork under a microscope.\n\nMitochondria make most of the energy of a cell. The nucleus holds the DNA of the cell.\n\n${'Cells divide by mitosis in several steps that follow each other. '.repeat(4)}`;
const GOOD = [
  { q: 'Who discovered the cell?', a: 'Robert Hooke', also: ['Hooke'], hint: 'He looked at cork', topic: 'History', from: 'The cell was discovered by Robert Hooke in 1665' },
  { q: 'What makes most of a cell’s energy?', a: 'Mitochondria', also: [], hint: 'It is the Mitochondria', topic: 'Parts', from: 'Mitochondria make most of the energy of a cell.' },
];

test('only cards that rest on the notes are kept', async () => {
  const bad = [
    { ...GOOD[0], q: 'Who found the cell first?' }, // twice the same
    { q: 'When was it?', a: '1670', topic: 'x', from: 'The cell was discovered by Robert Hooke in 1665' },
    { q: 'What is ATP?', a: 'Adenosine triphosphate', topic: 'x', from: 'The nucleus holds the DNA of the cell.' },
    { q: 'What holds the DNA?', a: 'The nucleus', topic: 'x', from: 'The nucleus is where the DNA lives.' }, // nothing like that is there
    { q: 'Do mitochondria make energy?', a: 'mitochondria', topic: 'x', from: 'Mitochondria make most of the energy of a cell.' },
    { q: 7, a: null }, null,
  ];
  const kept = checked([...GOOD, ...bad], NOTES);
  assert.deepEqual(kept.map((c) => c.a), ['Robert Hooke', 'Mitochondria']);
  assert.equal(kept[1].hint, '', 'a hint that gives it away is none');
  const long = 'Water boils at 100 degrees. '.repeat(3000), asked = [];
  assert.equal(cut(long).pieces.length, 5);
  assert.ok(cut(long).pieces.every((p) => p.length <= 9000 && /\.$/.test(p)));
  const once = { data: async (brief, material) => (asked.push(material.notes), { cards: [{ q: 'At how many degrees does water boil?', a: '100 degrees', topic: 'Water', from: 'Water boils at 100 degrees.' }] }) };
  const { cards, left } = await make(once, `${long} My password is hunter22.`);
  assert.equal(cards.length, 1, 'the same card of every piece is one card');
  assert.match(left, /^I read the first 5\d% of the notes/);
  await assert.rejects(make(once, 'Too short'), /too little/);
  await make(once, `${NOTES} The password is hunter22.`);
  assert.doesNotMatch(asked.at(-1), /hunter22/);
});

test('the decks are there after a restart, a broken file is put aside, and what was deleted comes back', (t) => {
  const file = path.join(folder(t), 'study.json'), a = new Decks(file), deck = a.add({ name: 'Biology notes', cards: CARDS });
  assert.equal(a.named('my biology'), deck);
  assert.equal(a.named('the biology notes'), deck);
  assert.equal(a.named('history'), null);
  a.put(deck.cards[0].id, review(deck.cards[0], 'right', a.today));
  a.studied();
  a.remove(deck.cards[1].id);
  assert.equal(deck.cards.length, 2);
  a.undo();
  assert.equal(deck.cards[1].a, '1665');
  a.remove(deck.id);
  a.undo();
  assert.throws(() => a.put(deck.cards[0].id, { a: ' ' }), /needs a question/);
  a.close();
  const b = new Decks(file);
  assert.deepEqual([b.decks[0].cards.length, b.decks[0].cards[0].due, b.streak()], [3, b.today + 1, 1]);
  fs.writeFileSync(file, '{ broken');
  assert.equal(new Decks(file).decks.length, 0);
  assert.ok(fs.existsSync(`${file}.broken`));
});

test('a quiz: missed cards come again in it, "I was right" puts it right, and nobody is asked where it is clear', async (t) => {
  const decks = new Decks(path.join(folder(t), 'study.json')), deck = decks.add({ name: 'Biology', cards: CARDS }), asked = [];
  const quiz = new Quiz({ decks, once: { data: async (b, m) => (asked.push(m), { mark: 'almost', say: 'The word is missing' }) } });
  t.after(() => decks.close());
  assert.match(quiz.start([deck]), /energy/);
  assert.match(await quiz.answer('the mitochondria'), /\nWhen was/);
  assert.match(await quiz.answer('1700'), /It’s 1665\.\nWhat does the nucleus hold/);
  assert.equal(asked.length, 0);
  assert.equal(quiz.left, 2);
  assert.match(quiz.mine(), /^Okay, that counts/);
  assert.deepEqual([quiz.left, deck.cards[1].due, quiz.now.right], [1, decks.today + 1, 2]);
  assert.match(await quiz.answer('the stuff with the genes in it'), /^The word is missing\. It’s DNA\.\nThat’s it: 2 of 3 right, 1 almost\./);
  assert.equal(quiz.going, false);
  assert.equal(quiz.start([deck]), '', 'nothing is due any more');
  quiz.start([deck], { all: true });
  assert.equal(quiz.left, 3);
  const q = quiz.card.q;
  assert.match(quiz.blank(), /^No problem\. It’s/);
  assert.equal(quiz.now.queue.filter((x) => decks.card(x.id).card.q === q).length, 1);
  quiz.hint();
  assert.ok(quiz.view().hint);
  assert.match(quiz.explain(), /^Your notes say: /);
  quiz.once = null;
  assert.match(await quiz.answer('something about plants maybe'), /Did you have it\?/);
  assert.match(quiz.settle('no'), /^Okay, it comes back/);
  assert.equal(quiz.how().split(' ')[0], '0');
  // The answer comes when he has been stopped.
  quiz.once = { data: async () => (await sleep(20), { mark: 'right', say: '' }) };
  const late = quiz.answer('something else about plants');
  quiz.stop();
  assert.equal(await late, '');
});

/** All of Bob with the study coach, a page and the clock of the tasks. */
async function bob(t, options = {}) {
  const b = await everyone(t, { ...options, without: ['study'] }), { ctx, talk } = b, pages = {}, dir = folder(t);
  Object.assign(ctx, { app: { getPath: () => dir }, home: { ...ctx.home, page: (n, h) => (pages[n] = h), tell() {}, open: (n) => b.opened.push(n) }, clip: ctx.clip });
  const study = require('../src/main/parts/study')(ctx);
  ctx.parts.study = study;
  t.after(() => study.decks.close());
  const say = async (text, how = { spoken: true }) => {
    const was = b.captions.length;
    await talk.submit(text, how);
    await sleep(5);
    return b.captions.slice(was).join('\n');
  };
  return { ...b, study, page: pages.study, say };
}

test('aloud, with everything else of Bob going on as ever', async (t) => {
  const b = await bob(t), { study, say } = b;
  assert.match(await say('quiz me on my notes'), /nothing to ask you yet/);
  assert.match(await say('turn my notes into flashcards'), /^Which notes\?/);
  const deck = study.decks.add({ name: 'Biology', cards: CARDS });
  assert.match(await say('Quiz me on biology'), /^Biology, 3 cards\.\nWhat makes most/);
  // What is meant for others gets there.
  assert.equal((await b.route('open Chrome')).who, 'here');
  assert.equal((await b.route('what’s the weather')).who, 'quick');
  assert.equal((await b.route('add milk to my list')).who, 'tasks');
  for (const t of ['explain photosynthesis', 'why do cats purr', 'I want you to open Word', 'email my teacher that I’m sick', 'what does this error mean?', 'let’s open Discord', 'tell me a joke', 'time for a break, how about you open Spotify?']) assert.equal(study.skill.match(t, {}), null, t);
  b.chats.push('{"mark":"other","say":""}');
  assert.equal(study.skill.match('my dog died yesterday', {}), null, 'that is no answer, and nobody has to be asked about it');
  assert.equal(await study.skill.match('a taxi to the airport', {}).run(), null, 'a remark goes to the one who can answer it');
  assert.ok(study.quiz.going);
  assert.equal(study.quiz.now.done, 0);
  assert.match(await say('hint'), /Think of energy/);
  assert.match(await say('say that again'), /^What makes most/);
  assert.match(await say('um, the mitochondria'), /with a little help/);
  assert.match(await say('sixteen sixty-five'), /nucleus/);
  b.chats.push('{"mark":"right","say":"The genes are the DNA."}');
  assert.match(await say('the genes of the cell'), /^Right\. The genes are the DNA\.\nThat’s it/);
  const sent = JSON.stringify(b.asides.at(-1));
  assert.match(sent, /the genes of the cell/);
  assert.equal(b.asides.length, 2);
  assert.equal(b.requests.length, 0, 'the agent never heard of it');
  assert.match(await say('quiz me'), /Nothing is due today, so this is extra practice/);
  assert.match(await say('stop'), /Okay, another time/);
  assert.equal(study.quiz.going, false);
  assert.match(await say('I have a biology exam tomorrow'), /Biology is tomorrow/);
  assert.equal(deck.exam, study.decks.today + 1);
  assert.match(await say('when is my biology exam'), /tomorrow, in 1 day/);
  assert.match(await say('what should I study today'), /Nothing is due today/);
});

test('from a document by its name, and without the voice', async (t) => {
  const b = await bob(t), { study, say } = b, file = path.join(folder(t), 'Biology notes.txt');
  fs.writeFileSync(file, NOTES);
  b.files.found = [{ file, score: 3 }];
  b.ctx.files.find = async () => b.files.found;
  b.chats.push(JSON.stringify({ cards: GOOD }));
  const was = b.captions.length;
  assert.match(await say('quiz me on my biology notes', {}), /making cards from Biology notes\.txt\. .*OpenAI/);
  for (let i = 0; i < 100 && !study.quiz.going; i++) await sleep(10);
  assert.match(b.captions.slice(was).at(-1), /^2 cards from Biology notes\. Here’s the first\.\nWho discovered the cell\?/);
  assert.match(await say('Robert Hook', {}), /spelled “Robert Hooke”|What makes/);
  assert.match(await say('that’s enough', {}), /1 of 1 right/);
  b.ctx.files.find = async () => [];
  assert.match(await say('quiz me on my chemistry notes', {}), /no notes called “chemistry notes”/);
  b.ctx.clipboard.readText = async () => NOTES;
  b.chats.push('no json here', 'nor here');
  await say('make flashcards from what I copied', {});
  for (let i = 0; i < 100 && study.view().making; i++) await sleep(10);
  await sleep(10);
  assert.match(b.captions.at(-1), /nothing in it to ask about/);
});

test('the page: text in, a quiz by hand, cards changed and brought back, and what may not be', async (t) => {
  const b = await bob(t), { page, study } = b;
  b.chats.push(JSON.stringify({ cards: GOOD }));
  const id = await page.text({ text: NOTES, name: 'Cells' });
  assert.deepEqual([page.view().decks[0].name, page.view().decks[0].all, page.view().streak], ['Cells', 2, 0]);
  let v = page.start({ id });
  assert.equal(v.quiz.q, 'Who discovered the cell?');
  assert.ok(!JSON.stringify(v.quiz).includes('Hooke'), 'the page does not know the answer before they do');
  v = await page.answer('hooke');
  assert.deepEqual([v.quiz.last.mark, v.quiz.last.a, v.streak], ['right', 'Robert Hooke', 1]);
  v = page.act('blank');
  assert.equal(v.quiz.again, true);
  v = page.act('stop');
  v = page.stop();
  assert.match(v.result.text, /1 of 2 right/);
  b.chats.push(JSON.stringify({ cards: [{ q: 'What holds the DNA?', a: 'The nucleus', topic: 'Parts', from: 'The nucleus holds the DNA of the cell.' }] }));
  await page.drop({ name: '../more.txt', bytes: new TextEncoder().encode(NOTES), into: id });
  assert.equal(page.cards(id).length, 3);
  await assert.rejects(page.drop({ name: 'x.exe', bytes: new Uint8Array(3) }), /can’t read x\.exe/);
  page.remove(page.cards(id)[2].id);
  const [first] = page.cards(id);
  page.put({ id: first.id, a: 'Hooke' });
  assert.equal(study.decks.card(first.id).card.last, study.decks.today, 'what it knows about itself stays');
  page.remove(first.id);
  page.undo();
  assert.equal(page.cards(id)[0].a, 'Hooke');
  page.put({ deck: id, q: 'What divides cells?', a: 'Mitosis' });
  assert.equal(page.cards(id).length, 3);
  assert.throws(() => page.edit({ id, exam: '2001-01-01' }), /still to come/);
  assert.throws(() => page.cards('nope'), /no longer there/);
  await assert.rejects(page.answer('x'), /over/);
});

test('one reminder a day, only when they are there and something is due', async (t) => {
  const at = new Date(2026, 11, 22, 10).getTime();
  const b = await bob(t), { study } = b;
  study.decks.now = () => at;
  b.ctx.parts.tasks.inside.presence = () => 'here';
  const said = [];
  b.ctx.parts.tasks.inside.tell = (s) => said.push(s);
  b.agent.settings.get = ((was) => (k) => (k === 'studyRemind' ? true : was(k)))(b.agent.settings.get);
  const deck = study.decks.add({ name: 'Biology', cards: CARDS });
  assert.equal(study.remind(), false, 'new cards alone are no reason');
  study.decks.put(deck.cards[0].id, { due: study.decks.today, gap: 3, last: study.decks.today - 3, marks: [1] });
  b.ctx.parts.tasks.inside.presence = () => 'away';
  assert.equal(study.remind(), false);
  b.ctx.parts.tasks.inside.presence = () => 'here';
  assert.equal(study.remind(), true);
  assert.equal(study.remind(), false);
  assert.match(said.join(), /^3 study cards for today in Biology\. Say “quiz me”/);
});

test('two hundred answers as people give them: none is marked unfairly, and hardly any needs the model', () => {
  const answers = require('./answers'), others = vocabulary([...new Map(answers.map((x) => [x.q, x])).values()]);
  const settled = answers.filter((x) => x.mark !== 'unsure').length;
  let asked = 0;
  for (const x of answers) {
    const got = judge(x, x.said, { others }).replace('spelled', 'right');
    if (got === 'unsure') asked += x.mark !== 'unsure';
    else assert.equal(got, x.mark, `${x.q} ${x.said}`); // nine of them before
  }
  assert.ok(asked <= 4, `${asked} of ${settled} went to the model though they are plain`); // 51 before
});

test('while he asks, people say it in many ways, and steer him', async (t) => {
  const said = { hint: ['give me a little help', 'what does it start with', 'what’s the first letter'], repeat: ['one more time', 'I didn’t hear that', 'what did you ask'], skip: ['come back to it later', 'ask me something else'], blank: ['beats me', 'I have absolutely no idea', 'I can’t remember', 'you tell me'], mine: ['no that was right', 'I said that', 'that counts'], explain: ['why was that wrong', 'where is that from'], before: ['what was the last answer', 'and the one before that'], stop: ['that’s it for today', 'I need a break', 'let’s call it a day'], how: ['how many did I miss'],
    hard: ['ask me the hard ones', 'only the ones I got wrong', 'the ones I keep missing', 'this is too easy'], easy: ['give me easier ones', 'this is too hard'], '': ['the hard palate', 'the last ice age', 'later Roman empire', 'only in plants', 'the first law', 'no', 'nothing', 'slower', 'later', 'that’s it'] };
  for (const [act, list] of Object.entries(said)) for (const s of list) assert.equal(during(s), act, s);
  const u = (s) => understand(s, {});
  assert.deepEqual([u('quiz me on what I got wrong yesterday').pick, u('ask me the hard ones').pick, u('quiz me on the hard ones in biology').name, u('quiz me on five cards').most, u('test me on twenty questions about biology').most], ['hard', 'hard', 'biology', 5, 20]);
  for (const s of ['ask me tomorrow', 'ask me anything', 'ask me if I want tea', 'drill a hole']) assert.ok(!u(s)?.sure, s);

  const b = await bob(t), { study, say } = b, day = study.decks.today;
  assert.equal(study.skill.match('ask me ten questions', {}), null, 'without cards that is for a game');
  const deck = study.decks.add({ name: 'Biology', cards: [...CARDS, card('What copies DNA?', 'Polymerase', { topic: 'History' })] });
  assert.match(await say('ask me the hard ones'), /haven’t had trouble with any/);
  deck.cards.forEach((c, i) => study.decks.put(c.id, { due: day - 1, gap: 3, last: day - 4, first: day - 9, marks: [1, i === 2 ? 0 : 1] }));
  assert.match(await say('quiz me'), /4 cards/);
  assert.match(await say('ask me the hard ones'), /^The hard ones, 1 card\.\nWhat does the nucleus hold\?/);
  assert.match(await say('only the history ones'), /^History, 2 cards\.\nWhen was the cell discovered\?/);
  assert.match(await say('1665'), /What copies DNA/);
  assert.match(await say('what was the last answer'), /1665\.\nWhat copies DNA/);
  assert.match(await say('only the geography ones'), /.*/);
  await say('stop the quiz');
  assert.match(await say('quiz me on two cards'), /2 cards/);
});

test('questions that lean on what nobody sees are thrown away', () => {
  const from = 'Mitochondria make most of the energy of a cell.', q = (s) => checked([{ q: s, a: 'Mitochondria', topic: 'Parts', from }], NOTES).length;
  assert.deepEqual(['What makes most of a cell’s energy?', 'What does it do?', 'According to the notes, what makes energy?', 'Which of the following makes energy?', 'What is shown above?'].map(q), [1, 0, 0, 0, 0]);
});

test('a full disk is told on the page, and the answers are saved once there is room', (t) => {
  const decks = new Decks(path.join(folder(t), 'study.json')), was = fs.writeFileSync, log = console.error, told = [];
  t.after(() => decks.close());
  decks.add({ name: 'Biology', cards: CARDS });
  decks.on('change', () => told.push(decks.trouble));
  try {
    console.error = () => {};
    fs.writeFileSync = () => { throw Object.assign(new Error('no space left'), { code: 'ENOSPC' }); };
    decks.save();
  } finally {
    fs.writeFileSync = was;
    console.error = log;
  }
  assert.match(told.join(), /disk is full/);
  decks.save();
  assert.equal(decks.trouble, '');
  assert.equal(new Decks(decks.file).decks[0].cards.length, 3);
});

test('a minus, an age before Christ and half of a formula are no small matter', () => {
  const is = (q, a, said, also = []) => judge({ q, a, also }, said);
  for (const said of ['-3', 'minus three', 'negative 3', 'it’s −3']) assert.equal(is('What is 2 minus 5?', '-3', said), 'right', said);
  assert.deepEqual([is('What is 2 minus 5?', '-3', '3'), is('What is 5 minus 2?', '3', 'minus 3'), is('What is 5 minus 2?', '3', '3')], ['wrong', 'wrong', 'right']);
  assert.deepEqual([is('When did Rome fall?', '476 AD', '476 BC', ['476']), is('When did Caesar die?', '44 BC', '44 AD'), is('When did Caesar die?', '44 BC', '44 B.C.'), is('When did Caesar die?', '44 BC', '44')], ['wrong', 'wrong', 'right', 'right']);
  assert.deepEqual([is('Derivative of x squared?', '2x', '2'), is('Derivative of x squared?', '2x', 'two x'), is('How long is it?', '5 m', '5')], ['unsure', 'right', 'right']);
});

test('numbers as they are said aloud: halves, points, "oh" for a nought and the teens in order', () => {
  const is = (a, said) => judge({ q: 'How much is it?', a, also: [] }, said, { spoken: true });
  const right = [['3.5', 'three and a half'], ['1.5 million', 'one and a half million'], ['2500', 'two and a half thousand'], ['1.5 hours', 'one and a half hours'], ['3.14', 'three point one four'], ['3.14', '3 point 14'], ['0.5', 'zero point five'], ['0.5', 'point five'], ['1905', 'nineteen oh five'], ['206', 'two oh six'], ['18th century', 'the eighteenth century'], ['12th', 'the twelfth']];
  for (const [a, said] of right) assert.equal(is(a, said), 'right', `${said} for ${a}`);
  // Another number stays another number.
  const wrong = [['3.5', 'four and a half'], ['3.5', 'three'], ['3.14', 'three point four one'], ['1905', 'nineteen oh six'], ['206', 'two oh seven hundred']];
  for (const [a, said] of wrong) assert.notEqual(is(a, said), 'right', `${said} for ${a}`);
  assert.deepEqual([is('3.5', 'four and a half'), is('1905', 'nineteen oh six')], ['wrong', 'wrong']);
  assert.deepEqual([inDigits(['nineteen', 'oh', 'five']), inDigits(['oh', 'five']), inDigits(['the', 'eighteenth', 'century'])], [['1905'], ['oh', '5'], ['the', '18', 'century']]);
});

test('"I think so" and "that is true" are a yes, "I don\'t think so" and "that is false" a no', () => {
  const is = (a, said) => judge({ q: 'Is the sun a star?', a, also: [] }, said, { spoken: true });
  for (const said of ['I think so', 'I guess so.', "that's true", 'That is correct', "it's true"]) assert.deepEqual([is('Yes', said), is('True', said), is('No', said)], ['right', 'right', 'wrong'], said);
  for (const said of ["I don't think so", 'I do not think so', "that's false", 'that is not true', 'That is wrong.']) assert.deepEqual([is('Yes', said), is('False', said), is('No', said)], ['wrong', 'right', 'right'], said);
  // More than a yes or a no is still not judged here.
  assert.deepEqual([is('Yes', 'so it is a planet'), is('Yes', 'I think so but not always')], ['unsure', 'unsure']);
  // A unit the card does not have may make another number the same amount; a word of the question is no such unit.
  const many = (a, said) => judge({ q: 'How many chromosomes does a human cell have?', a, also: [] }, said, { spoken: true });
  assert.deepEqual([many('46', '23 pairs'), many('46', '46'), many('46', '47'), many('46', '47 chromosomes'), many('46 chromosomes', '23 pairs')], ['unsure', 'right', 'wrong', 'wrong', 'unsure']);
  // Amounts that are said in words are known without the model.
  const much = (a, said) => judge({ q: 'How much is it?', a, also: [] }, said, { spoken: true });
  assert.deepEqual([much('1/2', 'a half'), much('0.5', 'one half'), much('25%', 'a quarter'), much('0.25', "it's a quarter"), much('12', 'a dozen'), much('90 minutes', 'an hour and a half'), much('1.5 hours', 'An hour and a half.')], Array(7).fill('right'));
  assert.ok(![much('1/3', 'a half'), much('50%', 'a quarter'), much('24', 'a dozen'), much('2 hours', 'an hour and a half'), much('0.25%', 'a quarter')].includes('right'));
});
