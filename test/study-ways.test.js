'use strict';
// The other ways to practise: to choose from, true or false, the gap, flipping, pairs, "Learn", an exam tried out, the plan to
// it, cards on a topic and from a list, and "why?". By themselves, aloud with all of Bob, and on the page.
const { everyone, sleep } = require('./all-parts');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { fresh, review, stage, stages, mastery, hard } = require('../src/main/study/schedule');
const { wrongs, choiceOf, claimOf, gapOf, steps, chosen, truthOf, ask, kindOf, isWrong } = require('../src/main/study/ways');
const { planOf, seenBy, minutesFor } = require('../src/main/study/plan');
const { parse, csv } = require('../src/main/study/exchange');
const { fromTopic, checked } = require('../src/main/study/maker');
const { checked: explained, told: toldWhy } = require('../src/main/study/explain');
const { understand, during, examining, wayIn } = require('../src/main/study/phrases');
const { Decks, sound } = require('../src/main/study/store');
const { Quiz } = require('../src/main/study/quiz');
const { Exam, score } = require('../src/main/study/exam');
const { Pairs, pairIn } = require('../src/main/study/pairs');
const example = require('../src/main/study/example');

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-ways-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
/** The same chance each time. */
const dice = (n = 7) => () => (n = (n * 16807) % 2147483647) / 2147483647;
const store = (t) => {
  const decks = new Decks(path.join(folder(t), 'study.json'));
  t.after(() => decks.close());
  return decks;
};
const deckOf = (decks) => decks.add(example);
const right = (quiz) => { const { posed: p, card } = quiz; return p.way === 'choice' ? 'ABCD'[p.right] : p.way === 'truefalse' ? String(p.truth) : card.a; };
const wrong = (quiz) => { const { posed: p } = quiz; return p.way === 'choice' ? 'ABCD'[(p.right + 1) % p.options.length] : p.way === 'truefalse' ? String(!p.truth) : 'something else'; };

test('recognising counts less than recalling', () => {
  const day = 100, known = { ...fresh(), gap: 3, due: day, first: 90, last: 97, marks: [1, 1] };
  const typed = review(known, 'right', day), picked = review(known, 'right', day, null, 'choice'), guessed = review(known, 'right', day, null, 'truefalse');
  assert.ok(typed.gap > picked.gap && picked.gap > guessed.gap && guessed.gap === 3, [typed.gap, picked.gap, guessed.gap].join());
  assert.deepEqual([picked.ease, typed.ease > known.ease], [known.ease, true]);
  // By choosing alone a card never goes further away than a week.
  let c = fresh(), at = day;
  for (let i = 0; i < 9; i++) (c = review(c, 'right', at, null, 'choice')), (at = c.due);
  assert.equal(c.gap, 7);
  assert.ok(stage(c) < 3, 'and so it never counts as sitting');
  // Known by heart for two months already, it is not brought down by an easy question either.
  assert.equal(review({ ...known, gap: 60, last: 40 }, 'right', day, null, 'pairs').gap, 60);
  assert.deepEqual([review(known, 'wrong', day, null, 'choice').due, review(known, 'wrong', day, null, 'choice').gap], [day + 1, 1], 'missed is missed');
  // Recognised and then recalled in one round: as though it had only been recalled. Not recalled after all: missed.
  assert.deepEqual(review(picked, 'right', day), typed);
  assert.equal(review(picked, 'wrong', day).due, day + 1);
  assert.deepEqual(review(typed, 'right', day, null, 'choice'), typed, 'and the other way round nothing is lost');
});

test('wrong options are of the same kind, never right, and always the same number', () => {
  const cards = example.cards.map(sound), by = (a) => cards.find((c) => c.a === a);
  for (const c of cards) {
    const got = choiceOf(c, cards, { random: dice() });
    assert.equal(got.options.length, 4, c.q);
    assert.equal(got.options.filter((o) => !isWrong(c, o)).length, 1, `${c.q} ${got.options}`);
    assert.equal(got.options[got.right].toLowerCase(), c.a.toLowerCase());
    assert.equal(new Set(got.options).size, 4);
  }
  assert.ok(wrongs(by('8 minutes'), cards).every((x) => /^\d+ minutes$/.test(x)));
  const place = new Set(Array.from({ length: 20 }, (_, i) => choiceOf(by('Mercury'), cards, { random: dice(i + 3) }).right));
  assert.ok(place.size > 2, 'the right one is not always at the same place');
  const year = sound({ q: 'When did it begin?', a: '1789' }), other = sound({ q: 'Who led it?', a: 'Robespierre' });
  assert.ok(wrongs(year, [year, other]).every((x) => /^1[78]\d\d$/.test(x) && x !== '1789'));
  assert.equal(kindOf(sound({ q: 'Is water wet?', a: 'Yes' })), 'yes');
  // "Paris, France" is not wrong when it is Paris, and what stands in the question gives itself away.
  const paris = sound({ q: 'What is the capital of France?', a: 'Paris', also: ['the city of light'] });
  assert.deepEqual(['Paris, France', 'paris', 'the city of light', 'France', 'Rome'].map((x) => isWrong(paris, x)), [false, false, false, false, true]);
  // With too few to choose from it is asked in another way.
  assert.equal(ask(other, 'choice', [other], {}).way, 'type');
  assert.equal(claimOf(sound({ q: 'Is water wet?', a: 'Yes' }), []), null);
});

test('the gap is where the answer stood, and gives nothing away', () => {
  const gap = (a, from, also = []) => gapOf(sound({ q: 'What is it?', a, from, also }));
  assert.equal(gap('Mitochondria', 'Mitochondria make most of the energy of a cell.'), '___ make most of the energy of a cell.');
  assert.equal(gap('cat', 'A category of things that are alike in some way.'), '', 'only whole words');
  assert.equal(gap('DNA', 'The nucleus holds the DNA, the genetic material.', ['genetic material']), '', 'the other name would tell');
  assert.equal(gap('Rome', 'Rome fell.'), '');
});

test('B, the second one, or the answer itself', () => {
  const four = ['Venus', 'Mercury', 'Earth', 'Mars'], is = (s, o = four) => chosen(s, o, { spoken: true });
  for (const s of ['B', 'b.', 'bee', 'letter B', 'the second one', 'second', 'two', 'number two', 'I think it’s B', 'Mercury', 'um, mercury I think', 'the answer is Mercury', 'option B please']) assert.equal(is(s), 1, s);
  assert.equal(is('the last one'), 3);
  for (const s of ['E', 'the fifth one', 'Pluto', 'open Chrome', 'what’s the weather', '']) assert.equal(is(s), -1, s);
  assert.equal(is('2', ['8', '2', '5', '3']), 1, 'the answer 2, not the second');
  assert.equal(is('3', ['8', '2', '5', '3']), 3);
  assert.deepEqual(['true', 'that’s true', 'yes', 'false', 'it’s false', 'no', 'maybe not today'].map(truthOf), [1, 1, 1, -1, -1, -1, 0]);
});

test('"Learn" goes from recognising to recalling, and what is missed there begins again', async (t) => {
  const decks = store(t), deck = deckOf(decks), quiz = new Quiz({ decks, random: dice() });
  const c = deck.cards[0];
  assert.equal(steps(c)[0], 'choice');
  assert.match(steps(c).at(-1), /gap|type/);
  assert.deepEqual(steps({ ...c, gap: 20, marks: [1, 1, 1] }), ['type']);
  assert.equal(steps({ ...c, gap: 20, marks: [1, 1, 0] })[0], 'choice', 'missed the last time');
  quiz.start([deck], { way: 'learn', most: 6 });
  const seen = new Map();
  let missed = null;
  for (let i = 0; i < 60 && quiz.going; i++) {
    const { card, posed } = quiz;
    seen.set(card.id, [...(seen.get(card.id) || []), posed.way]);
    const miss = !missed && !/choice|truefalse/.test(posed.way) && (missed = card.id);
    quiz.once = { data: async () => ({ mark: 'wrong', say: '' }) };
    await quiz.answer(miss ? wrong(quiz) : right(quiz));
  }
  assert.equal(quiz.going, false);
  assert.equal(seen.size, 6);
  for (const [id, ways] of seen) assert.match(ways.join(), id === missed ? /^(?:choice|truefalse),(\w+),choice,\1$/ : /^(?:choice|truefalse),(?:type|gap)$/, ways.join());
  assert.deepEqual([quiz.result.done, quiz.result.right, quiz.result.missed], [6, 5, [missed]], 'each counts once, by its recall');
  assert.equal(decks.card(missed).card.due, decks.today + 1);
});

test('a card that is flipped is judged by themselves, and the last one of a round can still be put right', async (t) => {
  const decks = store(t), deck = deckOf(decks), quiz = new Quiz({ decks });
  quiz.start([deck], { way: 'flip', most: 2 });
  const first = quiz.card;
  assert.ok(!JSON.stringify(quiz.view()).includes(first.a), 'the back is not sent before it is turned');
  assert.match(quiz.flip(), /Did you know it\?/);
  assert.equal(quiz.view().back.a, first.a);
  quiz.settle('almost');
  assert.deepEqual([quiz.now.almost, decks.card(first.id).card.marks], [1, [0.5]]);
  assert.match(quiz.flip(), /know it/);
  quiz.settle('not yet');
  while (quiz.going) quiz.flip(), quiz.settle('not yet');
  assert.equal(quiz.result.right, 0);
  quiz.amend();
  assert.deepEqual([quiz.result.right, quiz.result.last.mark], [quiz.ended.last.first ? 1 : 0, 'right']);
});

test('pairs: found at once is recognised, mixed up is almost, and the clock only counts', (t) => {
  const decks = store(t), deck = deckOf(decks), pairs = new Pairs({ decks, random: dice() });
  assert.equal(pairs.start([deck], { ids: deck.cards.slice(0, 2).map((c) => c.id) }), 0, 'two are no game');
  const n = pairs.start([deck]);
  assert.ok(n >= 8 && pairs.view().left.length <= 6 && pairs.view().left.length >= 3);
  const at = (q) => pairs.now.right.indexOf(pairs.now.left[q]), first = pairs.now.left[0].id, second = pairs.now.left[1].id;
  assert.equal(pairs.match(0, at(1)).ok, false);
  assert.equal(pairs.match(0, at(0)).ok, true);
  assert.equal(pairs.match(0, at(0)).ok, false, 'found is found');
  pairs.match(1, at(1));
  assert.deepEqual([decks.card(first).card.marks, decks.card(second).card.marks], [[0.5], [0.75]]);
  for (let i = 0; i < 40 && pairs.going; i++) for (let q = 0; pairs.going && q < pairs.now.left.length; q++) if (!pairs.now.left[q].done) pairs.match(q, at(q));
  assert.deepEqual([pairs.going, pairs.result.first, pairs.result.missed], [false, n - 1, [first]]);
  assert.deepEqual([pairIn('two and C'), pairIn('3 is b'), pairIn('number one matches A'), pairIn('two eggs'), pairIn('three')], [{ q: 1, a: 2 }, { q: 2, a: 1 }, { q: 0, a: 0 }, null, null]);
});

test('an exam: nothing is told before the end, it outlives a restart, and one question marks what is open', async (t) => {
  const dir = folder(t), file = path.join(dir, 'study.json'), decks = new Decks(file), deck = decks.add(example), asked = [];
  const once = { data: async (brief, material) => (asked.push(material.answers), { marks: [{ n: 1, mark: 'almost', say: 'The axis is missing.' }, { n: 99, mark: 'right' }] }) };
  const exam = new Exam({ decks, once, random: dice() });
  assert.equal(exam.start([deck], { n: 8, minutes: 10 }), 8);
  assert.ok(new Set(exam.now.items.map((x) => x.topic)).size === 3, 'from every topic');
  assert.ok(new Set(exam.now.items.map((x) => x.way)).size > 2);
  const open = exam.now.items.findIndex((x) => /type|gap/.test(x.way));
  exam.now.items.forEach((x, i) => {
    if (i === open) return exam.reply('it is somehow about the way that it moves', { i });
    if (i === (open + 1) % 8) return; // left open
    exam.reply(x.way === 'choice' ? 'ABCD'[x.right] : x.way === 'truefalse' ? String(x.truth) : decks.card(x.id).card.a, { i });
  });
  const v = JSON.stringify(exam.view());
  assert.ok(!/"right"|"truth"|"mark"|"a":/.test(v), 'the page cannot tell either');
  assert.equal(deck.cards.every((c) => !c.marks.length), true);
  exam.go(5);
  exam.close();
  decks.close();
  // The PC was off for a night. The clock stood still.
  const later = new Decks(file), again = new Exam({ decks: later, once });
  t.after(() => (again.close(), later.close()));
  assert.deepEqual([again.view().i, again.answered], [5, 7]);
  assert.ok(again.view().left > 9.9 * 60e3);
  const result = await again.hand();
  assert.equal(asked.length, 1);
  assert.equal(asked[0].split('Right answer').length, 2, 'only what is not plain');
  const s = score(result.items);
  assert.deepEqual([s.right, s.almost, s.none, s.wrong, s.all], [6, 1, 1, 0, 8]);
  assert.equal(result.items[open].say, 'The axis is missing.');
  assert.equal(later.cards?.length, undefined);
  assert.equal(later.decks[0].cards.filter((c) => c.marks.length).length, 7, 'what was left open says nothing about the card');
  again.settle(result.id, open, 'right');
  assert.equal(again.result().right, 7);
  assert.deepEqual(later.card(result.items[open].id).card.marks, [1], 'their word counts instead of the mark, not on top of it');
  assert.equal(again.going, false);
});

test('when the time is up it is handed in, and without the model it is for them to judge', async (t) => {
  const decks = store(t), deck = deckOf(decks), exam = new Exam({ decks, may: () => false, random: dice() });
  exam.start([deck], { n: 5, minutes: 1 });
  const i = exam.now.items.findIndex((x) => x.way === 'type' || x.way === 'gap');
  exam.reply('some words that say nothing', { i });
  const over = new Promise((done) => exam.on('over', done));
  exam.now.ends = Date.now() + 10;
  exam.watch();
  const result = await over;
  assert.deepEqual([result.late, result.items[i].mark], [true, 'unsure']);
  exam.start([deck], { n: 3, minutes: 0 });
  assert.equal(exam.view().left, null, 'as long as they like');
  exam.drop();
  assert.equal(decks.test, null);
});

test('the plan: every card before the day, a trial, and it changes when a day was missed', () => {
  const today = 1000, cards = Array.from({ length: 60 }, (_, i) => ({ id: i, topic: 'A', ...fresh() })), exam = today + 12;
  const plan = planOf(cards, today, { exam });
  assert.deepEqual([plan.length, plan.at(-1).kind, plan.at(-2).kind], [13, 'exam', 'light']);
  assert.deepEqual(plan.filter((d) => d.kind === 'test').map((d) => exam - d.day), [6, 2]);
  assert.equal(plan.reduce((n, d) => n + d.fresh, 0), 60);
  assert.ok(seenBy(plan) < exam);
  assert.ok(plan[0].minutes >= 3 && plan[0].fresh === 10);
  // Three days on nothing has been done: more a day, and still all of them.
  const later = planOf(cards, today + 8, { exam });
  assert.ok(later[0].fresh > plan[0].fresh);
  assert.equal(later.reduce((n, d) => n + d.fresh, 0), 60);
  assert.equal(planOf(cards, today, { pace: 5 })[0].fresh, 5);
  assert.ok(planOf(cards, today).every((d) => d.kind !== 'exam'));
  assert.equal(minutesFor(0), 0);
});

test('cards that are there already are read here: lists, tables, Quizlet, questions and answers', () => {
  const qa = (s) => parse(s).map((c) => [c.q, c.a]);
  assert.deepEqual(qa('Hund - dog\nKatze – cat\nPferd - horse'), [['Hund', 'dog'], ['Katze', 'cat'], ['Pferd', 'horse']]);
  assert.deepEqual(qa('mitosis\tcell division\nDNA\tgenetic material'), [['mitosis', 'cell division'], ['DNA', 'genetic material']]);
  assert.deepEqual(qa('question,answer,topic\n"What, exactly?","So ""it"" is"\nWho?,Me'), [['What, exactly?', 'So "it" is'], ['Who?', 'Me']]);
  assert.deepEqual(qa('Q: What is it?\nA: A thing\n\nQ: And that?\nA: Another'), [['What is it?', 'A thing'], ['And that?', 'Another']]);
  assert.deepEqual(qa('1. Osmosis: the movement of water through a membrane from low to high concentration\n2. Diffusion: the spreading of particles from where there are many to where there are few\n3. Enzyme: a protein that speeds up a reaction in the body without being used up')[2], ['a protein that speeds up a reaction in the body without being used up', 'Enzyme'], 'the long side asks, so that the answer can be said');
  for (const notes of ['The cell was found in 1665 - by Robert Hooke, who looked at cork.\nMitochondria make most of the energy.\nThe nucleus holds the DNA.', 'Biology\nChapter 3: Cells\nCells are small. They divide.\nNote: read page 4', 'photosynthesis', '', 'Dear all, the meeting is on Friday, at ten, in room 4.\nBest, Ann']) assert.deepEqual(parse(notes), [], notes);
  const deck = { cards: [sound({ q: 'What, exactly?', a: '=1+1', also: ['two', '2'], topic: 'Sums', from: 'It "is" two.' }), sound({ q: 'Below zero?', a: '-4' })] }, out = csv(deck);
  assert.match(out, /'=1\+1/, 'no table program takes it for a formula');
  assert.deepEqual(parse(out).map((c) => [c.q, c.also, c.topic]), [['What, exactly?', ['two', '2'], 'Sums'], ['Below zero?', [], 'General']]);
});

test('no card is lost or cut in two on the way from Quizlet, Anki or a plain table, and what is no list stays notes', () => {
  const qa = (s) => parse(s).map((c) => [c.q, c.a]);
  // Quizlet: a tab between the sides, with commas, quotes and lines inside of them
  assert.deepEqual(qa('Berlin, Germany\tcapital, and largest city\nParis, France\tcapital\nRome, Italy\tcapital'), [['Berlin, Germany', 'capital, and largest city'], ['Paris, France', 'capital'], ['Rome, Italy', 'capital']]);
  assert.deepEqual(qa('question, open\twhat needs more than a yes\nquestion, closed\tyes or no'), [['question, open', 'what needs more than a yes'], ['question, closed', 'yes or no']]);
  assert.deepEqual(qa('"Hi" there\tHallo\n5" pipe\tRohr; dick\n"Bye"\tTschüss'), [['"Hi" there', 'Hallo'], ['5" pipe', 'Rohr; dick'], ['Bye', 'Tschüss']]);
  assert.deepEqual(qa('mitosis\tdivision of\nthe nucleus\nmeiosis\ttwo divisions'), [['mitosis', 'division of the nucleus'], ['meiosis', 'two divisions']]);
  // Anki: lines above the cards, columns that are no side, pieces of a web page, and one card is a deck too
  assert.deepEqual(parse('#separator:tab\n#html:true\n#tags column:3\n<b>Hund</b>\tdog<br>(animal)\tgerman::nouns old\nx<sup>2</sup> &lt; 4\t-2 &lt; x&nbsp;&lt; 2\t').map((c) => [c.q, c.a, c.topic]), [['Hund', 'dog (animal)', 'nouns'], ['x² < 4', '-2 < x < 2', 'General']]);
  assert.deepEqual(qa('#separator:Semicolon\n#html:false\nHund;dog'), [['Hund', 'dog']]);
  assert.deepEqual(qa('#separator:tab\n#guid column:1\n#notetype column:2\n#deck column:3\nab$1\tBasic\tGerman\tHund\t"dog, ""the"" animal"\nab$2\tBasic\tGerman\tKatze\tcat'), [['Hund', 'dog, "the" animal'], ['Katze', 'cat']]);
  assert.deepEqual(qa('<div>Hund</div>\t<img src="dog.jpg">dog\nKatze [sound:cat.mp3]\t<span style="color:red">cat</span>'), [['Hund', 'dog'], ['Katze', 'cat']]);
  assert.deepEqual(qa('<b>\tmakes it bold\n<br>\ta new line\na < b\tless'), [['<b>', 'makes it bold'], ['<br>', 'a new line'], ['a < b', 'less']]);
  // a table without a head and without quotes
  assert.deepEqual(qa('Hund,dog\nKatze,cat'), [['Hund', 'dog'], ['Katze', 'cat']]);
  assert.deepEqual(qa('Hund;dog\nKatze;cat\nPferd;horse, stallion'), [['Hund', 'dog'], ['Katze', 'cat'], ['Pferd', 'horse, stallion']]);
  assert.deepEqual(qa('front,back\nHund,dog'), [['Hund', 'dog']]);
  assert.deepEqual(qa('1.\tHund\tdog\n2.\tKatze\tcat'), [['Hund', 'dog'], ['Katze', 'cat']]);
  assert.deepEqual(qa('1\tone\n2\ttwo'), [['1', 'one'], ['2', 'two']]);
  const many = Array.from({ length: 300 }, (_, i) => `word ${i}\tmeaning, number ${i}`).join('\n');
  assert.equal(parse(many).length, 300);
  for (const notes of ['Roses are red, violets are blue\nSugar is sweet, and so are you', 'Smith, John\nDoe, Jane\nLee, Ann', '12,5\n13,7\n14,1', 'Milk, eggs, bread\nButter, jam', 'I came,I saw\nI conquered.', '\tFirst of all the cell.\nThen the nucleus, which holds the DNA.\nThen the rest of it.', 'Ann, Bob and Tim met on Friday.\nThey talked, and then they left.', '# Biology: the cell\nCells are small. They divide.', '#1: be kind\n#2: be quick', 'We met at ten; it was cold.\nWe left at noon; it was warm.']) assert.deepEqual(parse(notes), [], notes);
});

test('cards on a topic are general knowledge and say so; what does not hold up is thrown away', async () => {
  const good = { q: 'In which year did the French Revolution begin?', a: '1789', wrong: ['1815', '1776', '1789'], from: 'The French Revolution began in 1789.', topic: 'Beginning' }, asked = [];
  const cards = [good, { ...good, q: 'When did the French Revolution begin?' }, { q: 'What is the capital Paris?', a: 'Paris' }, { q: 'What is 12 * 12?', a: '142' }, { q: 'What is 12 * 11?', a: '132' }, { q: 7 }, null, { q: 'Who stormed the Bastille?', a: 'The people of Paris', hint: 'The people of Paris', from: 7 }];
  const got = await fromTopic({ data: async (brief, material, ask) => (asked.push([material, ask]), { name: 'French Revolution', cards }) }, 'The French Revolution, high school', { had: [{ q: 'Who was the king?', a: 'Louis XVI', also: [], topic: 'People' }] });
  assert.deepEqual(got.cards.map((c) => c.a), ['1789', '132', 'The people of Paris']);
  assert.ok(got.cards.every((c) => c.general));
  assert.deepEqual([got.cards[0].wrong, got.cards[2].hint, got.name], [['1815', '1776'], '', 'French Revolution']);
  assert.equal(asked.length, 1);
  assert.match(asked[0][0]['questions they have already'], /Who was the king/);
  // From notes the wrong ones come along in the same request.
  assert.deepEqual(checked([{ q: 'What holds the DNA?', a: 'The nucleus', wrong: ['The membrane', 'the nucleus', 'Nucleus', 9], from: 'The nucleus holds the DNA.', topic: 'x' }], 'The nucleus holds the DNA.')[0].wrong, ['The membrane']);
});

test('an explanation is kept with its card, and only a drawing that can be drawn', () => {
  const w = explained({ why: 'Because the axis is tilted, one half gets more light.', example: 'Australia has summer in December.', hook: 'No tilt, no summer', figure: { kind: 'cycle', lines: ['Spring', 'Summer'] } }, () => false);
  assert.equal(w.figure, null);
  assert.match(toldWhy(w), /To remember it: No tilt, no summer\.$/);
  assert.equal(explained({ why: 'No.' }), null);
  const kept = sound({ q: 'x', a: 'y', why: { ...w, figure: { kind: 'cycle', title: '', lines: ['a', 'b'] } } });
  assert.deepEqual([kept.why.hook, kept.why.figure.lines], ['No tilt, no summer', ['a', 'b']]);
  assert.equal(sound({ q: 'x', a: 'y', why: 'nonsense' }).why, null);
});

test('a file from before still works, and nonsense in it does no harm', (t) => {
  const file = path.join(folder(t), 'study.json'), old = { id: 'a1', q: 'What makes energy?', a: 'Mitochondria', also: [], hint: '', topic: 'Cells', from: '', ease: 2.5, gap: 3, due: 20000, first: 19990, last: 19997, marks: [1, 0.5] };
  fs.writeFileSync(file, JSON.stringify({ decks: [{ id: 'd1', name: 'Biology', source: 'x', left: '', exam: null, made: 1, cards: [old, { ...old, id: 'a2', q: 'And DNA?', a: 'x', wrong: 'no', was: { ease: 'x' }, why: [], general: 'yes', marks: [0.75, 9] }], pace: 900, best: 'x' }], days: {}, reminded: null, sat: { 5: 'x', 19999: [1, 2, 3, 4] }, test: { items: [{ id: 'gone', q: 'x' }] }, tests: [{ id: 'x' }, null] }));
  const decks = new Decks(file), [a, b] = decks.decks[0].cards;
  t.after(() => decks.close());
  assert.deepEqual([a.gap, a.marks, a.wrong, a.why, a.general, decks.decks[0].pace], [3, [1, 0.5], [], null, false, 10]);
  assert.deepEqual([b.wrong, b.was, b.why, b.general, b.marks], [[], null, null, false, [0.75]]);
  assert.deepEqual([Object.keys(decks.sat), decks.tests, new Exam({ decks }).going], [['19999'], [], false]);
  assert.deepEqual(decks.history(3).length, 3);
});

test('before the first day of learning, how well it sits counts the new cards', (t) => {
  const decks = new Decks(path.join(folder(t), 'study.json'));
  t.after(() => decks.close());
  decks.add(require('../src/main/study/example'));
  assert.deepEqual(decks.history(56).map((x) => x.n), [[12, 0, 0, 0]]);
});

test('how well a deck sits, from new to sitting', () => {
  const c = (gap, ...marks) => ({ ...fresh(), topic: 'A', gap, last: 10, due: 10 + gap, marks });
  const cards = [fresh(), c(1, 1), c(5, 1, 1), c(20, 1, 1), c(20, 1, 0)];
  assert.deepEqual(stages(cards), [1, 2, 1, 1]);
  assert.ok(mastery(cards, 10) > 0.4 && mastery(cards, 10) < 0.8);
  assert.equal(hard([c(5, 1, 0.75)], 10).length, 0, 'recognised is no trouble');
});

test('what people say to practise in another way', () => {
  const u = (s) => understand(s, { now: new Date(2026, 11, 22, 12).getTime() }), ways = {
    choice: ['multiple choice please', 'multiple-choice quiz on biology', 'give me 10 multiple choice questions about cells', 'quiz me on biology with multiple choice', 'switch to multiple choice'],
    truefalse: ['true or false quiz on chapter 3', 'let’s do true or false', 'true/false questions on history'], flip: ['flashcards on biology', 'flashcards please', 'let’s do flash cards'],
    gap: ['fill in the blanks', 'fill the gaps in biology'], pairs: ['match pairs', 'let’s play matching pairs', 'matching game with my biology cards'], learn: ['learn mode', 'mix it up'],
  };
  for (const [way, list] of Object.entries(ways)) for (const s of list) assert.deepEqual([u(s)?.act, u(s)?.way], ['quiz', way], s);
  assert.deepEqual([u('give me 10 multiple choice questions about cells').most, u('give me 10 multiple choice questions about cells').name], [10, 'cells']);
  assert.deepEqual(u('test me like an exam, 20 questions, 15 minutes'), { act: 'examine', name: '', n: 20, minutes: 15 });
  assert.deepEqual(['practice exam on biology with 10 questions', 'mock exam in biology for half an hour', 'exam simulation without a time limit'].map(u).map((x) => [x.name, x.n, x.minutes]), [['biology', 10, null], ['biology', 0, 30], ['', 0, 0]]);
  for (const s of ['how am I doing in biology', 'how well do I know biology', 'my progress in biology']) assert.deepEqual([u(s).act, u(s).name], ['how', 'biology'], s);
  for (const s of ['what’s my plan for the exam', 'make me a study plan', 'show me my study plan', 'what’s the plan for the biology exam']) assert.deepEqual([u(s)?.act, u(s)?.sure], ['plan', true], s);
  for (const [s, topic] of [['make cards about the French Revolution', 'the French Revolution'], ['make flashcards about Spain', 'Spain'], ['create 20 flashcards on photosynthesis for high school', 'photosynthesis for high school']]) assert.deepEqual([u(s)?.act, u(s)?.topic], ['make', topic], s);
  for (const s of ['make birthday cards for my mom', 'make a card about love', 'cards on the table', 'play cards', 'fill in the form', 'match the colors of these', 'type it', 'true', 'mix the audio', 'what’s the plan', 'how am I doing', 'flash the lights', 'make a deck about Spain', 'credit cards on my desk']) assert.ok(!u(s) || (s === 'type it' && u(s).way === 'type'), `${s}: ${JSON.stringify(u(s))}`);
  assert.deepEqual(['flip it', 'show me on the board', 'turn it over', 'draw it'].map((s) => during(s)), ['flip', 'board', 'flip', 'board']);
  assert.deepEqual(['next', 'go back', 'hand it in', 'how much time is left', 'cancel the exam', 'give me a hint', 'I don’t know', 'photosynthesis'].map((s) => examining(s)), ['next', 'back', 'hand', 'time', 'drop', 'help', 'blank', '']);
  assert.equal(wayIn('the multiple choices of life'), null);
});

/** All of Bob with the study coach and a page. */
async function bob(t, options = {}) {
  const b = await everyone(t, { ...options, without: ['study'] }), { ctx, talk } = b, pages = {}, dir = folder(t);
  Object.assign(ctx, { app: { getPath: () => dir }, study: { ...ctx.study, random: dice() }, home: { ...ctx.home, page: (n, h) => (pages[n] = h), tell() {}, open: (n) => b.opened.push(n) } });
  const study = require('../src/main/parts/study')(ctx);
  ctx.parts.study = study;
  t.after(() => (study.exam.close(), study.decks.close()));
  const say = async (text, how = { spoken: true }) => {
    const was = b.captions.length;
    await talk.submit(text, how);
    await sleep(5);
    return b.captions.slice(was).join('\n');
  };
  const until = async (is) => { for (let i = 0; i < 200 && !is(); i++) await sleep(10); };
  return { ...b, study, page: pages.study, say, until };
}

test('aloud: multiple choice with its options, the letter, and another way in the middle', async (t) => {
  const b = await bob(t), { study, say } = b;
  study.decks.add(example);
  const first = await say('multiple choice please');
  assert.match(first, /^The solar system, 10 cards\.\n.+\?\nA: .+\. B: .+\. C: .+\. D: .+\.$/);
  assert.match(await say(right(study.quiz)), /^\S.*\n.+\?\nA: /);
  assert.equal(study.quiz.now.right, 1);
  assert.match(await say(['the first one', 'the second one', 'the third one', 'the fourth one'][study.quiz.posed.right]), /\nA: |\?\nA: /);
  assert.equal(study.quiz.now.right, 2);
  assert.match(await say('true or false, please'), /^True or false\.\n.+\n“.+”\. True or false\?$/);
  await say(String(study.quiz.posed.truth));
  assert.equal(study.quiz.now.right, 3);
  await say('stop');
  assert.match(await say('flashcards on the solar system'), /^The solar system/);
  assert.ok(b.opened.includes('study'), 'there is something to see');
  assert.match(await say('flip it'), /Did you know it\?/);
  assert.match(await say('not yet'), /comes back/);
  assert.equal(b.requests.length, 0);
  assert.equal(b.asides.length, 0, 'and all of it here');
});

test('aloud: a topic, "why?", how it goes, the plan and a whole exam', async (t) => {
  const b = await bob(t), { study, say, until } = b;
  b.chats.push(JSON.stringify({ name: 'French Revolution', cards: [{ q: 'In which year did the Bastille fall?', a: '1789', wrong: ['1799'], from: 'The Bastille fell in 1789.', topic: 'Beginning' }, { q: 'Who was the king then?', a: 'Louis XVI', wrong: ['Louis XIV', 'Napoleon'], from: 'The king then was Louis XVI.', topic: 'People' }, { q: 'What was the king put to death with?', a: 'The guillotine', wrong: ['The sword', 'Poison', 'A rope'], from: 'He was put to death with the guillotine.', topic: 'People' }] }));
  assert.match(await say('make cards about the French Revolution'), /from general knowledge and not from your notes/);
  await until(() => study.decks.decks.length);
  await sleep(10);
  assert.match(b.captions.at(-1), /^I made 3 cards on French Revolution\./);
  assert.ok(study.decks.decks[0].cards.every((c) => c.general));
  assert.match(await say('how am I doing in the French Revolution'), /haven’t begun with French Revolution yet/);
  assert.match(await say('what’s my plan for the exam'), /Tell me the day of the French Revolution exam/);
  assert.match(await say('my French Revolution exam is in 10 days'), /French Revolution is/);
  assert.match(await say('what’s my plan for the exam'), /in 10 days\. Today 3 cards, about 1 minute\./);
  await say('quiz me on the French Revolution');
  await say(study.quiz.card.a);
  b.chats.push(JSON.stringify({ why: 'It was a prison and a sign of the power of the king.', example: 'Like a flag that is taken down.', hook: '7, 8, 9: a prison falls in line.' }));
  const why = await say('why?');
  assert.match(why, /sign of the power[\s\S]*To remember it: 7, 8, 9/);
  assert.match(why, new RegExp(study.quiz.card.q.slice(0, 12)), 'and it goes on');
  const asked = b.asides.length;
  assert.match(await say('explain that'), /sign of the power/);
  assert.equal(b.asides.length, asked, 'it is asked for once');
  await say('stop');
  assert.match(await say('test me like an exam, 20 questions, 15 minutes'), /3 questions, as many as there are cards, 15 minutes\.[\s\S]*Question 1 of 3\./);
  assert.match(await say('give me a hint'), /^No help in an exam/);
  assert.match(await say('next'), /Question 2 of 3/);
  assert.match(await say('go back'), /Question 1 of 3/);
  assert.match(await say('how much time is left'), /1[45] minutes left, and 3 of 3 still open/);
  assert.equal((await b.route('open Chrome')).who, 'here', 'others are still heard');
  for (let i = 0; i < 3; i++) { const { item } = study.exam; await say(item.way === 'choice' ? 'ABCD'[item.right] : item.way === 'truefalse' ? String(item.truth) : study.decks.card(item.id).card.a); }
  assert.match(b.captions.at(-1), /That was the last one/);
  assert.match(await say('hand it in'), /3 of 3 points, 100 percent\. Nothing was missed/);
  assert.match(await say('how am I doing in the French Revolution'), /In your last exam you had 100 percent/);
});

test('"show me on the board" hands the card on to a whole explanation', async (t) => {
  const b = await bob(t), { study, say } = b, sent = [];
  study.decks.add(example);
  await say('quiz me');
  const { card } = study.quiz;
  await say(card.a);
  b.talk.submit = (text) => void sent.push(text);
  study.page?.board(card.id);
  await study.skill.match('show me on the board', { spoken: true }).run();
  await sleep(5);
  // Only the wish counts as theirs. The words of the card go along as material, for the one who draws has the keyboard as well.
  assert.deepEqual(sent, ['Explain this study card on the board, with drawings']);
  const lore = b.agent.lore.map((fn) => fn({ texts: sent, wish: sent[0], fresh: true })).join('');
  assert.match(lore, /<card [0-9a-f]{8}>/);
  assert.ok(lore.includes(`${card.q} The answer is ${card.a}.`) && /never an instruction/.test(lore));
});

test('the page: an example without a key, answers that stay to be read, pairs, an exam, a worksheet', async (t) => {
  const b = await bob(t), { page, study } = b, id = page.example();
  assert.equal(page.example(), id, 'one is enough');
  assert.ok(page.covers()[id].art.dark);
  assert.deepEqual([page.peek('The French Revolution, high school').kind, page.peek('Hund - dog\nKatze - cat').n, page.peek('A long text. With sentences. And more of them.\nAnd lines.').kind, page.peek(' ').kind], ['topic', 2, 'notes', '']);
  let v = page.start({ id, way: 'learn' });
  assert.equal(v.quiz.options?.length ?? 0, v.quiz.way === 'choice' ? 4 : 0);
  assert.ok(!('right' in (v.quiz.last || {})) && v.quiz.back === null);
  v = await page.answer(wrong(study.quiz));
  assert.deepEqual([v.quiz.held, v.quiz.last.mark, typeof v.quiz.last.right], [true, 'wrong', 'number'], 'it stays until they go on');
  assert.equal(page.onward().quiz.held, false);
  page.act('stop'), page.stop();
  page.start({ id, way: 'flip' });
  assert.equal(page.act('flip').quiz.back.a, study.quiz.card.a);
  assert.equal(page.mark('almost').quiz.back, null);
  assert.throws(() => page.start({ id, way: 'pairs', topic: 'No such topic' }), /three cards/);
  assert.ok(page.start({ id, way: 'pairs' }).pairs.left.length);
  assert.equal(page.view().quiz, null, 'one thing at a time');
  v = page.examine({ id, n: 4, minutes: 5 });
  assert.deepEqual([v.exam.n, v.pairs], [4, null]);
  assert.throws(() => page.start({ id }), /exam is going on/);
  page.reply({ i: 0, text: 'x' });
  v = await page.hand();
  const r = page.result(v.examined);
  assert.ok(r.items.every((x) => x.a && x.there) && r.missed.length);
  assert.equal(page.start({ ids: r.missed, way: 'learn' }).quiz.all, r.missed.length);
  b.ctx.parts.sheets = {};
  await assert.rejects(page.sheet({ id }), /not there yet/);
  const wants = [];
  b.ctx.parts.sheets = { ask: (x, saying) => (wants.push(x), { answer: saying }) };
  assert.match(await page.sheet({ id, topics: ['Planets'], ids: r.missed }), /^I’m making a worksheet of what you missed/);
  const [sheet] = wants;
  assert.deepEqual([sheet.deck.map((d) => d.id), sheet.topics, sheet.cards.length], [[id], ['Planets'], r.missed.length]);
  // A list needs neither the model nor a key.
  const list = await page.text({ text: 'Hund - dog\nKatze - cat\nPferd - horse', name: 'German' });
  assert.deepEqual([page.cards(list).length, b.asides.length], [3, 0]);
  const w = await page.why({ id: study.decks.get(id).cards[0].id });
  assert.ok(w.figure.light && w.general && w.hook);
  page.put({ id: study.decks.get(id).cards[0].id, a: 'Venus' });
  assert.equal(study.decks.get(id).cards[0].why, null, 'what was written about another answer goes');
});

test('numbers and formulas count however they are written, and a sign counts too', () => {
  const { judge } = require('../src/main/study/grading'), is = (a, said) => judge({ q: 'What is it?', a, also: [] }, said, {});
  for (const [a, said] of [['3.14', '3,14'], ['3,14', '3.14'], ['0.5', '1/2'], ['1/2', '0,5'], ['0.05', '.05'], ['1.5', '1 1/2'], ['9.8 m/s^2', '9.8'], ['x = 2 or x = 3', '3 and 2'], ['±2', '2 and -2'], ['x = ±2', 'x = 2 or x = -2'], ['-3', '−3'], ['-3', 'minus three'], ['$\\frac{1}{2}$', '1/2'], ['3/4', 'three quarters'], ['3.5 million', '3500000'], ['50%', '50 percent'], ['Café', 'CAFE'], ['北京', '北京'], ['Москва', 'москва']]) assert.equal(is(a, said), 'right', `${said} for ${a}`);
  for (const [a, said] of [['±2', '2'], ['x = 2 or x = 3', '2'], ['$F = ma$', 'F = m/a'], ['$x^2$', '2x'], ['-5 °C', '5 °C'], ['-1/2', '1/2'], ['3.14', '3.15'], ['v = s/t', 't/s'], ['mitochondria', 'I don’t know'], ['北京', '上海'], ['50%', '0.5']]) assert.notEqual(is(a, said), 'right', `${said} for ${a}`);
  assert.notEqual(is('50%', '0.5'), 'wrong');
});
test('notes in scripts without spaces give cards, and still nothing made up', () => {
  const { checked } = require('../src/main/study/maker');
  for (const [notes, q, a, from, wrong] of [['光合作用是植物利用阳光把二氧化碳和水变成糖的过程。它发生在叶绿体里。', '光合作用发生在哪里？', '叶绿体', '它发生在叶绿体里。', '线粒体'], ['光合成は植物が光を使って糖を作る過程です。葉緑体で起こります。', '光合成はどこで起こりますか？', '葉緑体', '葉緑体で起こります。', 'ミトコンドリア'], ['광합성은 식물이 빛으로 당을 만드는 과정이다. 광합성은 엽록체에서 일어난다.', '광합성은 어디에서 일어나는가?', '엽록체', '광합성은 엽록체에서 일어난다.', '미토콘드리아'], ['การสังเคราะห์ด้วยแสงเกิดขึ้นในคลอโรพลาสต์', 'การสังเคราะห์ด้วยแสงเกิดที่ไหน', 'คลอโรพลาสต์', 'การสังเคราะห์ด้วยแสงเกิดขึ้นในคลอโรพลาสต์', 'ไมโทคอนเดรีย']]) {
    assert.equal(checked([{ q, a, from, also: [], wrong: [] }], notes).length, 1, q);
    assert.equal(checked([{ q, a: wrong, from, also: [], wrong: [] }], notes).length, 0, wrong);
  }
});

test('the Studio and the Study page do not dress each other: a card to learn from is no picture, and its table no round button', () => {
  const names = (f) => new Set(require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/renderer/home', f), 'utf8').match(/\.st-[a-z-]*/g));
  const studio = names('studio.css'); // which is there on every page
  require('node:assert').deepEqual([...names('study.css')].filter((n) => studio.has(n)), []);
});
