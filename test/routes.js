'use strict';
// One sentence of corpus/parts.js, said to a new Bob with all his parts, in the moment that it names in brackets.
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
/** Two games: one goes on, one is over. */
const games = () => scoreboard([event({ home: 'suns', away: 'bucks', at: -3600e3, state: 'live', score: [78, 71] })]);
const OPTIONS = ['busy', 'moved', 'bare', 'approval'];

/** @returns { who, all, said, asks, state, text }: who took it, everybody who did something, what he said, and what he waits for a yes to */
async function ask(t, line, { wait = 5 } = {}) {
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
  const got = await b.route(text, { wait });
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

module.exports = { ask, askAll };
