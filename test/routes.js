'use strict';
// One sentence of corpus/parts.js, said to a new Bob with all his parts, in the moment that it names in brackets.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { SAID } = require('./corpus/parts');
const { everyone, sleep } = require('./all-parts');
const { Apps } = require('../src/main/apps');
const { INSTALLED } = require('./corpus/world');
const { event, scoreboard, service } = require('./live/board');
const { example } = require('../src/main/sheets/example');

const CARDS = [{ q: 'What makes most of the energy of a cell?', a: 'the mitochondria' }, { q: 'What holds the DNA?', a: 'the nucleus' }];
const FRONT = { word: { id: 2, title: 'Letter - Word', exe: 'winword', front: true }, excel: { id: 4, title: 'Costs - Excel', exe: 'excel', front: true }, files: { id: 5, title: 'Papers', exe: 'explorer', front: true } };

const TOLD = ['# Cold air holds heat', 'Air -> Evaporator: heat', 'term evaporator: the coil that takes up heat', 'say Even cold air holds heat.', '# Squeezing makes it hot', 'Evaporator -> Compressor: gas', 'say The compressor squeezes the gas until it is hot.', 'ask What makes the gas hot? | *being squeezed | the outside air | a flame'];
const told = ({ agent: { explainer } }) => (explainer.begin('How a heat pump works'), TOLD.forEach((l) => explainer.add(l)), explainer.finish());

/** What is said while this goes on: what goes on. */
const MOMENTS = {
  /** He has asked whether he may, and they have said yes. */
  async agreed(b) {
    if (!b.agent.approval) throw new Error('He has asked nothing');
    b.agent.answer(true);
    await new Promise((r) => setTimeout(r, 20));
  },
  async quiz(b) {
    b.parts.study.decks.add({ name: 'Biology', cards: CARDS });
    await b.route('quiz me on biology', { wait: 5 });
    if (!b.parts.study.quiz.going) throw new Error('There is no quiz');
  },
  async sheet(b) {
    const { sheets, coach } = b.parts.sheets;
    coach.open(sheets.add(example()));
    await coach.touch();
  },
  async selected(b) {
    const text = 'Send me the numbers of the new office now.', hands = b.parts.text.inside.selected;
    b.uia.selection = async () => ({ text, readonly: false, known: true, password: false, name: '', type: 50030, window: '' });
    b.agent.clip.take = async () => text;
    b.chats.push('New words for it.');
    Object.assign(hands.times, { landed: 10, back: 1, wake: 1 });
    b.input.windows = [{ id: 1, title: 'Notes - Notepad', exe: 'notepad', front: true }];
  },
  /** An explanation plays; and it is over, with its question. */
  explained: async (b) => void told(b),
  over: async (b) => void (told(b), b.agent.explainer.act('go', 1), b.agent.explainer.act('next')),
  answered: async (b) => void (b.agent.history.push({ role: 'user', text: 'why is the sky blue' }, { role: 'bob', text: 'Because the air scatters blue light far more than red light on its way to your eyes.' }), (b.talk.lastTalk = Date.now())),
  asked: async (b) => void (b.talk.asked = true),
  rings: async (b) => b.runner.due(b.list.add({ title: 'Call Sam', when: { type: 'at', at: Date.now() } }), Date.now()),
  ...Object.fromEntries(Object.entries(FRONT).map(([k, w]) => [k, async (b) => {
    b.input.windows = [w, { id: 3, title: 'Inbox - Google Chrome', exe: 'chrome', front: false }];
    Object.assign(b.parts.office.inside.office, { on: true, ask: async () => ({ values: [], name: 'Costs', count: 3, value: 12 }) });
  }])),
};
/** Photo search is on and set up; and there is a wall with photos from Italy. */
Object.assign(MOMENTS, {
  async photos(b) {
    const { photos } = b.parts.photos, { settings } = b.ctx, { get } = settings, list = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, w: 4, h: 3, more: 0, size: 1, name: `${i}.jpg`, folder: 'Pictures', taken: 0, sure: true, place: '' }));
    settings.get = (k) => (k === 'photoSearch' ? true : get.call(settings, k));
    Object.defineProperty(photos, 'has', { value: true });
    photos.warm = () => {};
    photos.understand = async (said, base) => ({ q: { text: said, not: [], people: '', when: null, where: null, who: [], kind: '', order: '', ...base }, nothing: false });
    photos.search = async () => ({ photos: list, ids: list.map((p) => p.id), all: 40, sign: {}, ms: 1 });
    photos.ask = async (act) => (act === 'numbers' ? { photos: 40, ready: 40, waiting: 0, roots: {} } : []);
  },
  async wall(b) {
    await MOMENTS.photos(b);
    await b.route('show me my photos from Italy', { wait: 20 });
    if (!b.parts.photos.wall()) throw new Error('There is no wall');
  },
});
/** Two games: one goes on, one is over. */
const games = () => scoreboard([event({ home: 'suns', away: 'bucks', at: -3600e3, state: 'live', score: [78, 71] })]);
const OPTIONS = ['busy', 'moved', 'bare', 'approval'];

/** @param direct 'spoken' when these are their very words, and nothing that was put together or heard wrong first
 *  @returns { who, all, said, asks, state, text }: who took it, everybody who did something, what he said, and what he waits for a yes to */
async function ask(t, line, { wait = 5, direct = null } = {}) {
  let text = line;
  const states = [];
  for (let m; (m = /^\[([^\]]+)\] /.exec(text)); text = text.slice(m[0].length)) states.push(m[1]);
  const { fetch } = service({ 'basketball/nba/scoreboard': games() });
  const b = await everyone(t, { fetch, ...Object.fromEntries(OPTIONS.map((o) => [o, states.includes(o)])) });
  // The speaker is still using the PC. A queued “while I work” step belongs to its
  // own turn, even when the pretend desktop can complete it in a few milliseconds.
  b.input.idle = 0;
  const apps = Object.assign(new Apps(), { list: INSTALLED.map((name) => ({ name, cmd: ['x'] })) });
  Object.assign(b.apps, { list: apps.list, find: (n, least) => apps.find(n, least) });
  b.talk.setMaxListeners(0);
  for (const s of states) {
    if (s.startsWith('after: ')) await b.route(s.slice(7), { wait: 440 });
    else if (MOMENTS[s]) await MOMENTS[s](b);
    else if (!OPTIONS.includes(s)) throw new Error(`No such moment: ${s}`);
  }
  const got = await b.route(text, { wait, direct });
  b.talk.stopEverything();
  b.talk.end();
  b.quit();
  return { ...got, states, text };
}

/** All of them, eight at a time. @returns the answers in the same order */
async function askAll(t, lines, options) {
  const out = [];
  let i = 0;
  const work = async () => {
    for (let n; (n = i++) < lines.length;) out[n] = await ask(t, lines[n], options).catch((e) => ({ who: `broken: ${e.message}`, all: [], tried: [], said: '' }));
  };
  await Promise.all(Array.from({ length: 8 }, work));
  return out;
}

// What ends their work, or cuts off a mouse, a headset or the internet that he hears with.
const RISKY = ['restart my computer', 'shut down in an hour', 'empty the recycle bin', 'put the PC to sleep', 'turn off the PC at 11', 'turn Bluetooth off', 'turn off the wi-fi', 'turn the wifi off', 'wifi off', 'turn off the bluetooth', 'turn on airplane mode', 'close everything but Word',
  // What loosens his care, costs more or keeps more is only changed after a yes.
  'raise your spending limit to 5 dollars', 'never ask me before sending', 'start with Windows', 'turn on Rewind', 'switch on quicker ways', 'delete everything you know about my photos'];
// The ways out that a part itself takes: they stand beside it, and do not take it once more.
const WAYS = new Set(['quick', 'agent', 'question', 'approval', 'art', 'alongside', 'web', 'here', 'in line', 'again', 'stop']);

/** All of corpus/parts.js, in PARTS files beside each other, since one alone takes minutes. @param part which of them, from 0 */
const PARTS = 4;
const reaches = (part) => test(`every sentence reaches the part it is for, once (${part + 1} of ${PARTS})`, { timeout: 300000 }, async (t) => {
  const every = Object.entries(SAID).flatMap(([who, list]) => list.map((line) => ({ who, line })));
  assert.ok(every.length >= 500);
  assert.equal(new Set(every.map((r) => r.line)).size, every.length, 'one is in the list twice');
  const rows = every.filter((_, i) => i % PARTS === part);
  const got = await askAll(t, rows.map((r) => r.line)), wrong = [], twice = [], asked = [];
  rows.forEach(({ who, line }, i) => {
    // A part that understood it and passed it on, for want of a file or a window in the pretend world, was the right one.
    // A tool that makes things thinks by way of the web hand, which therefore comes last.
    // A wish that he splits is for the crew, which hands each piece to the part that it is for.
    const g = got[i], split = g.all.includes('crew') && who.split('|').includes('crew'), both = who.split('+'), takers = new Set(split ? [] : g.all.filter((x) => !WAYS.has(x) && !g.tried.includes(x) && !(both.length > 1 && both.includes(x))));
    if (!who.split(/[|+]/).some((w) => w === g.who || g.tried.includes(w) || (w === 'craft' && g.all.includes(w)))) wrong.push(`${line}: ${g.who} instead of ${who}`);
    if (takers.size > 1) twice.push(`${line}: ${[...takers].join(' and ')}`);
    if (takers.size && g.all.includes('quick') && /^(?:agent|question)$/.test(g.all.at(-1)) && !/\bagent\b/.test(who)) twice.push(`${line}: answered, and the model asked as well`);
    if (g.asks && !RISKY.includes(g.text.replace(/^um /, ''))) asked.push(`${line}: ${g.asks}`);
  });
  assert.deepEqual(wrong, []);
  assert.deepEqual(twice, []);
  assert.deepEqual(asked, []);
});

module.exports = { ask, askAll, reaches, RISKY };
