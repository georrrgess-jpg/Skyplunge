'use strict';
// The picture, the keyboard and Bob's voice share one visit. No real files,
// speech, desktop or network are needed to exercise the handoffs.
require('./own-home');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { everyone } = require('./all-parts');
const { topics, start, command, opening } = require('../src/main/lessons/lesson');
const turnOf = require('../src/main/learn/turn');

test('deck numbers start a silent card review only while the same deck is in view', () => {
  const { page, match, parts, seen, lines } = setup();
  const deck = { id: 'one', name: 'Personal', cards: [{ q: 'City', a: 'Milan' }] };
  const decks = parts.study.decks = Object.assign(new EventEmitter(), { decks: [deck] });
  const { session } = page.here();
  const delayed = match('practice deck one');
  decks.decks.unshift({ ...deck, id: 'two' });
  assert.match(delayed.run().answer, /Choose a deck/);
  assert.equal(match('practice deck two').run(), true);
  assert.equal(seen().lesson.title, deck.name);
  assert.ok(!JSON.stringify(seen()).includes('Milan'));
  assert.equal(lines.length, 0);
  page.leave(session);
  assert.equal(match('practice deck two'), null);
});

test('the worked example and both questions are reachable in every topic', () => {
  assert.ok(topics.length >= 5);
  for (const t of topics) {
    const course = start(t.id);
    assert.equal(opening('Bob, could you teach me ' + t.title + ' visually?').id, t.id);
    assert.equal(course.act('previous').index, 0);
    assert.ok(course.act('help').help);
    assert.equal(course.act('next').help, false);
    assert.equal(course.act('example').index, 3);
    assert.equal(course.act('next').question, t.quiz[0].question);
    assert.equal(course.act('next').index, 4);
    assert.equal(course.act('hint').help, t.quiz[0].hint);
    assert.ok(course.act('answer-' + ((t.quiz[0].correct + 1) % 3)).feedback.includes('Try again'));
    const choice = command('option ' + 'ABC'[t.quiz[0].correct], course.view());
    assert.equal(course.act(choice).solved, 'correct');
    assert.equal(course.act('next').question, t.quiz[1].question);
    assert.equal(course.act('reveal').solved, 'revealed');
    assert.equal(course.act('answer-' + t.quiz[1].correct).solved, 'revealed');
    assert.equal(course.act('next').correct, 1);
    assert.equal(course.act('restart').index, 0);
    assert.ok(!course.act('quiz').solved);
  }
});

function setup() {
  const agent = {}, parts = { study: { quiz: {}, exam: {} } }, talk = new EventEmitter();
  let page, seen, focused = true;
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => focused, webContents: new EventEmitter() });
  const home = { window: () => win, page: (key, handlers) => { page = handlers; }, tell: (k, x) => { seen = x; } };
  const lines = [], speaker = { mode: () => 'natural', say: (...args) => lines.push(args), stop() {} };
  talk.use = () => {};
  const { skill } = require('../src/main/parts/lessons')({ home, talk, agent, speaker, parts });
  return { page, win, lines, talk, match: (text, info = {}) => skill.match(text, { direct: 'spoken', ...info }), parts, agent, focus: (x) => { focused = x; }, seen: () => seen };
}

test('only a focused, current lesson can take a short follow-up', () => {
  const { page, parts, focus, win, agent, match } = setup();
  assert.equal(match('next step'), null);
  const { session } = page.here();
  assert.equal(match('quiz me'), null);
  page.select({ session, id: 'water' });
  for (const s of ['next step', 'previous', 'help more', 'give me an example', 'quiz me']) assert.ok(match(s), s);
  for (const s of ['A', 'hint', 'next appointment', 'open chrome', 'reveal passwords']) assert.equal(match(s), null, s);
  for (const k of ['wasAsked', 'practice', 'running']) assert.equal(match('next step', { [k]: true }), null);
  const delayed = match('next step');
  focus(false);
  assert.equal(match('next step'), null);
  delayed.run();
  focus(true);
  assert.equal(page.act({ session, action: 'help' }).lesson.index, 0);
  for (const round of [parts.study.quiz, parts.study.exam]) {
    round.going = true;
    assert.equal(match('next step'), null);
    round.going = false;
  }
  turnOf(agent).add('explain', { at: () => Infinity, takes: (s) => s === 'next step' });
  assert.equal(match('next step'), null);
  const fresh = page.here();
  assert.throws(() => page.act({ session, action: 'quiz' }), /Reopen/);
  page.leave(session);
  page.select({ session: fresh.session, id: 'water' });
  assert.ok(match('help more'));
  win.webContents.emit('render-process-gone');
  assert.equal(match('help more'), null);
  assert.equal(win.listenerCount('blur'), 0);
});

test('deck practice reveals on request, never writes marks or repeats private answers in captions', () => {
  const { page, parts, lines, match, seen } = setup();
  const d = { id: 'deck', name: 'Revision', cards: [{ q: 'Which symbol?', a: '<private answer>', hint: 'Remember last week.', due: 3 }] };
  const before = JSON.stringify(d);
  const decks = parts.study.decks = Object.assign(new EventEmitter(), { decks: [d], get: () => d });
  const { session } = page.here();
  const x = page.select({ session, deck: d.id });
  assert.ok(!JSON.stringify(x).includes('private answer'));
  assert.deepEqual(x.lesson.lengths, [8, 7]);
  assert.equal(match('hint').run(), true);
  assert.equal(seen().lesson.help, d.cards[0].hint);
  assert.equal(match('reveal').run(), true);
  assert.equal(seen().lesson.feedback, d.cards[0].a);
  assert.equal(lines.length, 0);
  page.read(session);
  assert.deepEqual(lines[0], ['Answer. <private answer>', { as: 'windows' }]);
  assert.equal(JSON.stringify(d), before);
  decks.emit('change');
  assert.equal(seen().lesson, null);
  page.leave(session);
  assert.equal(decks.listenerCount('change'), 0);
});

test('queued, rewritten and previous-account requests cannot read or advance a lesson', () => {
  const { talk, page, lines, match, seen } = setup();
  const { session } = page.here();
  page.select({ session, id: 'slope' });
  for (const direct of [null, undefined, 'saved']) {
    assert.match(match('next step', { direct }).run().answer, /directly/);
    assert.match(match('read this step', { direct }).run().answer, /directly/);
  }
  talk.jobs = { starting: {} };
  assert.match(match('next step').run().answer, /directly/);
  assert.equal(page.read(session), false);
  assert.equal(page.act({ session, action: 'help' }).lesson.index, 0);
  talk.jobs = null;
  const earlier = match('show me how photosynthesis works step by step');
  const read = match('read this step');
  talk.emit('account-changed');
  assert.ok(seen().expired);
  assert.throws(() => page.read(session), /Reopen/);
  assert.match(earlier.run().answer, /directly/);
  read.run();
  assert.equal(lines.length, 0);
});

test('voice routes an entire local lesson with the other parts installed', async (t) => {
  const pages = new Map(), b = await everyone(t, { pages, bare: true });
  const win = Object.assign(new EventEmitter(), { isVisible: () => true, isFocused: () => true, webContents: new EventEmitter() });
  b.ctx.home.window = () => win;
  const submit = b.talk.submit.bind(b.talk);
  b.talk.submit = (text, options) => submit(text, { ...options, direct: 'spoken' });
  const route = async (s) => assert.equal((await b.route(s)).who, 'lessons', s);
  await route('teach me photosynthesis visually');
  const page = pages.get('lessons'), { session, lesson } = page.here();
  assert.equal(lesson.id, 'photosynthesis');
  for (const s of ['next step', 'help more', 'give me an example', 'previous', 'quiz me', 'hint', 'option B', 'next question', 'reveal']) await route(s);
  assert.equal(page.act({ session, action: 'next' }).lesson.correct, 1);
  page.leave(session);
});
