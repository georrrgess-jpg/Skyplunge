'use strict';
// More of an explanation: what they mean, what the model is told of it, the questions at the end and what can be kept.
const test = require('node:test');
const assert = require('node:assert/strict');
const EventEmitter = require('node:events');
const { moreOf, supposed, telling } = require('../src/main/explain/wishes');
const { briefOf, spokenBrief, PLANS } = require('../src/main/explain/plans');
const { readAsk, optionIn, markOpen } = require('../src/main/explain/ask');
const { pointsOf, asksOf, cardsOf, textOf } = require('../src/main/explain/ending');
const { Story } = require('../src/main/drawing/story');
const { tourPhrase } = require('../src/main/drawing/tour');
const { LineStream } = require('../src/main/parser');
const pack = require('../src/main/packs/explain');
const { startsElsewhere } = require('../src/main/asked');
const { everyone } = require('./all-parts');
const { rig } = require('./rig');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PUMP = `# Even cold air holds heat
Outside air -> Evaporator: heat
term evaporator: the coil in which a liquid boils and takes up heat
say Even cold air holds some heat, and the evaporator soaks it up.
# Squeezing makes it hot
Evaporator -> Compressor: gas
Compressor -> Radiators: heat
term compressor: the pump that squeezes the gas
note Compressor: about 60 degrees at its end
say The compressor squeezes the gas, and that makes it hot enough for the radiators.
ask What makes the gas hot? | *being squeezed | the outside air | a flame | why: its molecules are pushed together
ask What does the pump move? | heat`.split('\n');
const storyOf = (lines = PUMP, title = 'How a heat pump works @house') => {
  const s = new Story(title);
  lines.forEach((l) => s.add(l));
  return s;
};

const WISHES = {
  deeper: ['explain more', 'elaborate', 'Can you elaborate on that?', 'could you go into more detail please', 'explain that in more detail', 'go deeper', 'I want to understand this better', 'I’d like to know more about that', 'expand on that', 'explain it better', 'how does that actually work', 'um can you maybe explain that a bit more', 'be more specific', 'give me more information', 'okay Bob, can you please elaborate a little more', 'go deeper on step 3', 'explain step two in more detail'],
  simpler: ['simpler please', 'explain it like I’m five', 'eli5', 'can you make that simpler', 'that’s too complicated', 'explain that in plain English', 'dumb it down', 'explain it to a five year old', 'that’s way too technical', 'explain step two more simply', 'can you simplify that?'],
  lost: ['I still don’t understand', 'I don’t get it', 'I’m confused', 'you lost me', 'that makes no sense', 'sorry, I don’t follow', 'that went over my head', 'I don’t understand that part', 'it’s not clicking'],
  example: ['give me an example', 'can you give me a real example', 'for example?', 'like what', 'show me an example with numbers', 'what does that look like in practice', 'how would I use that in real life', 'give me an example for step 2'],
  analogy: ['give me an analogy', 'compare it to something I know'],
  steps: ['walk me through it step by step', 'step by step please', 'break it down for me'],
  another: ['explain it again', 'explain that differently', 'is there another way to explain it', 'in other words', 'rephrase that'],
  compare: ['how is that different from a fridge', 'compare it with a gas boiler', 'what’s the difference between that and a virus'],
  exam: ['explain it in detail for my exam', 'I have an exam on this tomorrow', 'explain that at university level', 'what do I need to know for the exam'],
  meaning: ['what do you mean by that', 'what do you mean?', 'what does that mean'],
  why: ['why?', 'but why is that', 'how come'],
  on: ['tell me more', 'go on', 'what else', 'is there more to it'],
};
const OTHERS = ['give me an example of a haiku', 'I don’t understand this error', 'explain the theory of relativity', 'explain photosynthesis', 'open Notepad', 'make it bigger', 'make the text simpler to read in Word', 'compare the prices of these flights', 'go into the settings', 'expand the window', 'walk me through setting up my printer', 'why is my computer so slow', 'more volume', 'next song', 'say it to Anna', 'step by step instructions for resetting a router', 'try again with Chrome', 'continue the download', 'show me the details of the order', 'can you help me', 'show me more photos', 'put it in my calendar for my exam', 'how is this file different from the other one', 'turn it down'];

test('what they want more of is understood in many words, and nothing else is taken for it', () => {
  for (const [kind, list] of Object.entries(WISHES)) for (const s of list) assert.equal(moreOf(s)?.kind, kind, s);
  for (const s of OTHERS) assert.equal(moreOf(s), null, s);
  assert.equal(moreOf('go deeper on step 3').i, 2);
  assert.equal(moreOf('how is that different from a fridge').about, 'a fridge');
  assert.equal(supposed('What would happen if there was no gas in it?'), 'there was no gas in it');
  assert.equal(supposed('what would happen without the compressor'), 'without the compressor');
  assert.equal(telling('open spotify', 'Opened Spotify.'), false);
  assert.equal(telling('why is the sky blue', 'Because air scatters blue light far more than red light on its way to us.'), true);
});

test('the plan says what they know, where they stand and what this one has to do, in few words', () => {
  const scenes = storyOf().scenes.map((s, i) => ({ title: s.title, say: s.say, parts: i ? ['Compressor', 'Radiators'] : [] }));
  const b = briefOf({ title: 'How a heat pump works', world: 'house', scenes, i: 1, part: 'Compressor', trail: ['Warm houses'], asked: ['simpler please'], level: 'beginner', kind: 'deeper' });
  for (const w of ['“How a heat pump works” @house', 'Warm houses', '1 Even cold air holds heat', 'squeezes the gas', 'They mean “Compressor” in step 2', 'simpler please', 'new to this', 'second level down', 'Never say again', '| ask']) assert.ok(b.includes(w), `${w} is missing in\n${b}`);
  assert.ok(b.length < 1700, `${b.length} characters`);
  assert.equal(new Set(Object.values(PLANS)).size, Object.keys(PLANS).length, 'each wish has a plan of its own');
  for (const [kind, plan] of Object.entries(PLANS)) assert.ok(plan.length < 560, `${kind}: ${plan.length}`);
  assert.match(briefOf({ title: 'T', scenes, i: -1, kind: 'whatif', about: 'there was no gas' }), /what if there was no gas\?/);
  const s = spokenBrief({ asked: 'why is the sky blue', answer: 'Air scatters blue light more.', kind: 'example' });
  for (const w of ['why is the sky blue', 'Air scatters blue', PLANS.example, '`explain`', '`done`']) assert.ok(s.includes(w), w);
});

test('a question at the end is read, and one whose answer is not certain is never asked', () => {
  const a = readAsk('What makes the gas hot? | *being squeezed | the outside air | being squeezed | why: its molecules are pushed together');
  assert.deepEqual([a.options.length, a.options[a.right], a.why], [2, 'Being squeezed', 'Its molecules are pushed together.']);
  assert.deepEqual(readAsk('Which way? | up* | down').answer, 'Up');
  assert.deepEqual(readAsk('Why a pump? | it moves heat uphill | why: that costs work'), { q: 'Why a pump?', options: [], right: -1, answer: 'it moves heat uphill', why: 'That costs work.' });
  assert.equal(readAsk('Which? | a thing | another'), null, 'none is marked');
  assert.equal(readAsk('Which? | *a thing | *another'), null, 'two are');
  assert.equal(readAsk('Which?'), null);
  const right = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => readAsk(`Is it ${x} here? | *yes it is | no way | perhaps`).right);
  assert.ok(new Set(right).size > 1, 'the right one is not always at the same place');
});

test('an answer is understood as it is spoken, and marked only when that is certain', () => {
  const o = ['Being squeezed', 'The outside air', 'A flame'];
  for (const [s, i] of [['B', 1], ['bee.', 1], ['see', 2], ['I think it is the outside air', 1], ['the last one', 2], ['being squeezed', 0], ['number two', 1], ['is it a flame?', 2], ['open Notepad', -1], ['what is the weather outside', -1], ['D', -1]]) assert.equal(optionIn(s, o), i, s);
  assert.equal(markOpen({ q: 'What does the pump move?', answer: 'heat' }, 'it moves heat'), 'right');
  assert.equal(markOpen({ q: 'Why is it called a pump?', answer: 'it moves heat uphill' }, 'because warmth goes against the flow'), 'unsure');
  assert.equal(markOpen({ q: 'How many chambers has the heart?', answer: 'four' }, 'three'), 'wrong');
});

test('the lines for questions, words and callouts stay with an explanation, also when it is opened again', () => {
  const s = storyOf(), again = new Story('x');
  assert.deepEqual([s.scenes.length, s.scenes[1].asks.length, s.scenes[1].lines.length, s.problems.length], [2, 2, 2, 0]);
  s.source().split('\n').slice(1).forEach((l) => again.add(l.replace(/^\| ?/, '')));
  assert.deepEqual(again.scenes, s.scenes);
  const out = [], p = new LineStream((l) => out.push(l));
  p.push('explain Heat\n| # One\nA -> B\nterm coil: a pipe\nask Which one? | *a | b\nsay Two.\ndone\n');
  p.end();
  assert.deepEqual(out, ['explain Heat', '| # One', '| A -> B', '| term coil: a pipe', '| ask Which one? | *a | b', '| say Two.', 'explain end', 'done']);
});

test('what to keep, cards and a text come from what is there', () => {
  const s = storyOf();
  assert.deepEqual(pointsOf(s).map((p) => p.i), [0, 1]);
  assert.match(pointsOf(s)[1].text, /squeezes the gas/);
  s.add('# All of it');
  Object.assign(s.scenes.at(-1), { kind: 'recap', lines: ['Evaporator @coil: takes up heat', 'Radiators: give it off'] });
  assert.deepEqual(pointsOf(s), [{ of: 'Evaporator', text: 'Takes up heat', i: 0 }, { of: 'Radiators', text: 'Give it off', i: 1 }]);
  const cards = cardsOf(s);
  assert.ok(cards.length >= 5);
  for (const c of cards) assert.ok(c.q && c.a && !c.q.toLowerCase().includes(c.a.toLowerCase()), `${c.q} / ${c.a}`);
  assert.equal(asksOf(s).length, 2);
  const text = textOf(s);
  for (const w of ['# How a heat pump works', '## 2. Squeezing makes it hot', 'Evaporator → Compressor: gas', '**compressor**: The pump that squeezes the gas.', '## Check yourself', 'What makes the gas hot? Being squeezed.']) assert.ok(text.includes(w), `${w} is missing in\n${text}`);
});

// ------------------------------------------------------------------------------- the player ---
function bench(t, { mode = 'off', parts = {}, chat } = {}) {
  const heard = {}, told = [], sent = [], work = [], skills = [], said = [], captions = [];
  let item = null;
  const board = { warm() {}, isDark: () => false, accent: () => '#ffb020', current: () => item, listen: (n, fn) => (heard[n] = fn), show: (s) => ((item = s), s.id), tell: (c, d) => told.push(d), onChange() {}, onValue() {}, onLook() {} };
  const speaker = Object.assign(new EventEmitter(), { next: 1, playedBy: 0, mode: () => mode, say: (text, o) => (said.push([text, o]), speaker.next++), stop() {} });
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, chat, use: (s) => skills.push(s), submit: (x) => (talk.emit('asked', x), sent.push(x)), work: (x) => work.push(x), answer: (x) => work.push(`? ${x}`) });
  const agent = Object.assign(new EventEmitter(), { running: false, lore: [], guided: new Set(), history: [], onBoard: () => 'the source' });
  talk.on('caption', (c) => captions.push(c));
  const api = require('../src/main/parts/explain')({ agent, talk, speaker, input: new EventEmitter(), windows: () => ({}), send() {}, home: { open: (n) => captions.push({ page: n }) }, parts: { canvas: board, ...parts } });
  t.after(() => talk.emit('stopped'));
  const by = (text) => skills.filter((s) => s.order > 1).sort((a, b) => a.order - b.order).map((s) => s.match(text)).find(Boolean) || null;
  return { api, agent, talk, told, sent, work, said, skills, captions, heard, last: () => told.at(-1), say: async (text) => (await by(text)?.run()) ?? null, lore: (text) => agent.lore.map((fn) => fn({ texts: [text] })).filter(Boolean).join('\n') };
}
const write = (b, lines = PUMP) => (b.api.begin('How a heat pump works @house'), lines.forEach((l) => b.api.add(l)), b.api.finish());

test('a wish for more goes out with the plan, once, and is not seen in the words', async (t) => {
  const b = bench(t);
  write(b);
  b.api.act('go', 1);
  await b.say('can you give me an example');
  const text = b.sent.at(-1);
  assert.equal(text, 'Give me an example for step 2, “Squeezing makes it hot”, of the explanation “How a heat pump works”');
  assert.ok(pack.when.test(text), 'it brings what he knows about explaining');
  const brief = b.lore(text);
  assert.ok(brief.includes(PLANS.example) && brief.includes('Even cold air holds heat'));
  assert.equal(b.agent.onBoard(), '', 'the board is not told twice');
  assert.ok(b.agent.unseen([text]), 'it takes no picture of the screen');
  assert.equal(b.lore('open Notepad'), '');
  b.talk.emit('asked', 'open Notepad');
  assert.equal(b.lore(text), '', 'nothing of it is left for later');
  assert.equal(b.agent.onBoard(), 'the source');
  // The next one knows how they wanted it, and where it came from.
  await b.say('simpler please');
  write(b);
  assert.deepEqual(b.last().path, ['How a heat pump works']);
  b.api.act('deeper');
  assert.match(b.lore(b.sent.at(-1)), /a level below “How a heat pump works”/);
  assert.match(b.lore(b.sent.at(-1)), /Before this they asked: .*simpler please/);
});

test('words are explained at once, and the pace, the last step and the way back are a word away', async (t) => {
  const b = bench(t, { chat: {} });
  write(b);
  b.api.act('go', 1);
  assert.deepEqual(b.last().terms.map((x) => x.of), ['compressor']);
  assert.equal((await b.say('what does that word mean')).answer, 'Compressor: the pump that squeezes the gas.');
  assert.match((await b.say('what’s an evaporator')).answer, /^Evaporator: the coil/);
  const { ms } = b.last();
  await b.say('slower');
  assert.equal(b.last().speed, 0.75);
  assert.ok(b.last().ms > ms * 1.2);
  await b.say('normal speed');
  assert.equal(b.last().speed, 1);
  await b.say('show me the last step again');
  assert.equal(b.last().i, 0);
  await b.say('go to squeezing makes it hot');
  assert.equal(b.last().i, 1);
  await b.say('what do you mean by that');
  assert.equal(b.work.at(-1), '? what do you mean by that');
  assert.match(b.talk.chat.lore('what do you mean by that'), /step 2, “Squeezing makes it hot”/);
  assert.equal(b.talk.chat.lore('who won the match yesterday'), '');
});

test('spoken at another pace, the voice is told so', (t) => {
  const b = bench(t, { mode: 'natural' });
  write(b);
  assert.equal(b.said.at(-1)[1].tempo, undefined);
  b.api.act('faster');
  assert.equal(b.said.at(-1)[1].tempo, 1.25);
  assert.equal(b.last().playing, true);
});

test('at the end there is what to keep and a question, answered by a click or a word', async (t) => {
  const b = bench(t);
  write(b);
  b.api.act('go', 1);
  b.api.act('next');
  const { end } = b.last();
  assert.deepEqual([end.points.length, end.n, end.ask.options.length, end.got], [2, 2, 3, null]);
  assert.ok(!JSON.stringify(end).includes('molecules'), 'the answer is not given away');
  const right = end.ask.options.indexOf('Being squeezed');
  assert.match((await b.say('being squeezed')).answer, /^Right\. Its molecules/);
  assert.deepEqual([b.last().end.got.state, b.last().end.got.right, b.last().end.right], ['right', right, 1]);
  await b.say('next question');
  assert.equal(b.last().end.ask.q, 'What does the pump move?');
  assert.match((await b.say('no idea')).answer, /The answer: heat\./);
  assert.equal((await b.say('next question')).answer, 'That was the last question.');
  b.heard.play({ id: b.last().id, name: 'go', i: 0 });
  assert.equal(b.last().end, null);
  // "Go on" when all is told means more of it, not the same again.
  b.api.act('go', 1);
  b.api.act('next');
  await b.say('go on');
  assert.match(b.sent.at(-1), /^What comes after the explanation/);
  assert.equal(await b.say('open Notepad'), null);
});

test('an open answer he can not judge is left to them', async (t) => {
  const b = bench(t);
  write(b, [...PUMP.slice(0, 4), 'ask Why is it called a pump? | it moves heat uphill | why: against its own way']);
  b.api.act('next');
  assert.match((await b.say('because warmth goes from cold to warm')).answer, /^I can’t tell for sure, so compare it yourself/);
  assert.equal(b.last().end.got.state, 'unsure');
  await b.say('I had it');
  assert.deepEqual([b.last().end.got.state, b.last().end.right], ['right', 1]);
});

test('cards, a guide and exercises are offered only where there is a part for them', async (t) => {
  const made = [], study = { quiz: { going: false, start: ([d]) => (made.push(['start', d.name]), d.cards[0].q) }, decks: { named: () => null, add: (d) => (made.push(d), d) } };
  const b = bench(t, { parts: { study, 'study-guides': { from: async (o) => (made.push(o), { answer: 'It is in your guides.' }) } } });
  write(b);
  b.api.act('go', 1);
  b.api.act('next');
  assert.deepEqual(b.last().end.can, { quiz: true, guide: true, practise: false, try: false, print: true });
  await b.say('quiz me on this');
  assert.deepEqual([made[0].name, made[0].cards.length >= 3, made[1][0]], ['How a heat pump works', true, 'start']);
  assert.ok(b.captions.some((c) => c.page === 'study') && /cards on “How a heat pump works”/.test(b.captions.at(-1).text));
  await b.say('save this as a study guide');
  assert.match(made.at(-1).text, /^# How a heat pump works/);
  assert.equal(b.captions.at(-1).text, 'It is in your guides.');
  assert.equal(await b.say('give me a worksheet on this'), null);
});

test('what he only said can be explained further as well, with what he knows about explaining', async (t) => {
  const b = bench(t, { chat: {} });
  b.agent.history.push({ role: 'user', text: 'why is the sky blue' }, { role: 'bob', text: 'Because the air scatters blue light far more than red light on its way to your eyes.' });
  assert.equal(await b.say('elaborate'), null, 'long ago it may be about something else');
  b.talk.lastTalk = Date.now();
  await b.say('can you elaborate on that');
  assert.equal(b.work.at(-1), 'can you elaborate on that');
  const lore = b.lore('can you elaborate on that');
  for (const w of ['why is the sky blue', 'scatters blue light', PLANS.deeper, pack.section.slice(0, 40)]) assert.ok(lore.includes(w), w);
  assert.ok(b.agent.guided.has('explain.js'));
  assert.equal(await b.say('why?'), null, 'that is a small question for the quick lane');
  await b.say('what do you mean by that');
  assert.match(b.talk.chat.lore('what do you mean by that'), /what you meant by your last answer: “Because the air/);
  b.agent.history.push({ role: 'user', text: 'open spotify' }, { role: 'bob', text: 'Opened Spotify.' });
  assert.equal(await b.say('elaborate'), null, 'there is nothing to explain about that');
});

test('with all his other parts there, such sentences come to the explanation and the others go where they went', async (t) => {
  const to = async (line, { over = false, before = null } = {}) => {
    const b = await everyone(t, {});
    if (before) b.agent.history.push({ role: 'user', text: before[0] }, { role: 'bob', text: before[1] }), (b.talk.lastTalk = Date.now());
    else {
      b.agent.explainer.begin('How a heat pump works @house');
      PUMP.forEach((l) => b.agent.explainer.add(l));
      b.agent.explainer.finish();
      if (over) b.agent.explainer.act('go', 1), b.agent.explainer.act('next');
    }
    const work = [], was = b.talk.work.bind(b.talk);
    b.talk.work = (x, o) => (work.push([x, b.agent.lore.map((fn) => fn({ texts: [x], wish: x, fresh: true })).join('')]), was(x, o));
    const got = await b.route(line, { wait: 5 });
    b.talk.stopEverything();
    b.talk.end();
    b.quit();
    return { who: got.who, planned: /Never say again what they have heard|It is about the same thing/.test(work[0]?.[1] || ''), said: got.said };
  };
  for (const s of ['elaborate', 'simpler please', 'give me an example', 'I still don’t understand', 'how is that different from a fridge', 'what if there was no gas in it', 'what if the gas leaks', 'what would happen without the compressor']) assert.ok((await to(s)).planned, s);
  for (const s of ['go on', 'explain it in detail for my exam']) assert.ok((await to(s, { over: true })).planned, s);
  assert.equal((await to('B', { over: true })).who, 'explain');
  assert.equal((await to('what does that word mean')).who, 'explain');
  const sky = ['why is the sky blue', 'Because the air scatters blue light far more than red light on its way to your eyes.'];
  for (const s of ['elaborate', 'can you go into more detail', 'I still don’t get it', 'explain it like I’m five', 'give me an example']) assert.ok((await to(s, { before: sky })).planned, s);
  for (const s of ['open Notepad', 'what time is it', 'pause the music']) assert.ok(!(await to(s, { over: true })).planned, s);
});

test('through the real agent: one request with the brief and the guide, without a picture, and the next goes on as ever', async (t) => {
  const r = rig(t), bodies = () => r.requests.map((q) => JSON.stringify(q.input));
  await r.talk.start({ voice: false });
  r.agent.history.push({ role: 'user', text: 'why is the sky blue' }, { role: 'bob', text: 'Because the air scatters blue light far more than red light on its way to your eyes.' });
  r.talk.lastTalk = Date.now();
  require('../src/main/explain/more')({ agent: r.agent, talk: r.talk });
  r.agent.explainer = { begin() {}, add() {}, writing: () => true, finish() {}, now: () => ({ title: 'Blue', scenes: [{ title: 'One' }] }) };
  r.script.push({ text: 'explain Blue\n| # One\n| Sun -> Air: light\n| say Light.\n' });
  const settle = async (n) => { for (let i = 0; i < 100 && (r.requests.length < n || r.agent.running); i++) await sleep(20); };
  await r.talk.submit('can you elaborate on that');
  await settle(1);
  assert.equal(r.requests.length, 1);
  const [first] = bodies();
  for (const w of ['Never say again what they have heard', 'Explaining, animated and spoken', 'No screenshot']) assert.equal(first.split(w).length, 2, w);
  assert.ok(!/"input_image"/.test(first), 'no picture');
  r.script.push({ text: 'done Okay.\n' });
  await r.talk.submit('press the F6 key in Word and then type hello there');
  await settle(2);
  assert.ok(!bodies()[1].includes('Never say again what they have heard'));
});

test('an explanation of the world begins without a look at the screen, one of something in front does not', () => {
  const blind = (s) => pack.noScreen.test(s) && pack.when.test(s) && startsElsewhere(s, { byWords: (x) => pack.noScreen.test(x) });
  for (const s of ['explain how a heat pump works', 'Can you explain how photosynthesis works step by step?', 'explain why ice floats', 'explain how compound interest works']) assert.ok(blind(s), s);
  for (const s of ['explain how this works', 'explain how the formula in B2 works', 'explain why my computer is slow', 'explain why that happens', 'explain the chart', 'explain how it works']) assert.ok(!blind(s), s);
});

test('words for the player, and only while it plays or is over', () => {
  for (const [s, act] of [['slow down', 'slower'], ['a bit faster', 'faster'], ['the last step again', 'earlier'], ['go back up', 'home'], ['previous step', 'back']]) assert.equal(tourPhrase(s, { steps: 3 })?.act, act, s);
  assert.equal(tourPhrase('I don’t know', { steps: 3 }), null);
  assert.equal(tourPhrase('I don’t know', { steps: 3, asks: true }).act, 'skip');
  assert.equal(tourPhrase('go on', { over: true }), null);
  assert.deepEqual(tourPhrase('go back to the valves', { titles: ['The heart', 'Valves'] }), { act: 'go', i: 1 });
  assert.equal(tourPhrase('go to google', { titles: ['The heart', 'Valves'] }), null);
});

test('the page shows no more than it is told, and puts nothing into itself as markup', () => {
  for (const f of ['canvas-player.js', 'canvas-finale.js']) assert.doesNotMatch(require('fs').readFileSync(require('path').join(__dirname, '../src/renderer', f), 'utf8'), /innerHTML|insertAdjacentHTML|outerHTML/, f);
});
