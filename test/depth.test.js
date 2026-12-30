'use strict';
require('./own-home');
// Explanations that are worked with: how deep, what a part is for, what happens without it, a guess before it is shown,
// any moment of it by hand, what the model forgot, and going on where one stopped.
const test = require('node:test');
const assert = require('node:assert');
const { Story } = require('../src/main/drawing/story');
const { LineStream } = require('../src/main/parser');
const { about, without, gistOf } = require('../src/main/explain/knows');
const { ideaOf, levelIn, pairIn, partIn, putBack } = require('../src/main/explain/levels');
const { missingOf, worth, setIn } = require('../src/main/explain/whole');
const { readEffect, follows } = require('../src/main/drawing/effect');
const { resumePhrase } = require('../src/main/drawing/wishes');
const { playwright, faint, look: words, nameless } = require('./access-checks');

const PUMP = `gist A heat pump carries heat into the house, because squeezing a gas makes it hot.
# The back of a fridge is warm
Fridge -> Coil at the back: heat
say The back of your fridge is warm. Why?
# Even cold air holds heat
Outside air -> Evaporator: heat
term evaporator: a coil in which a liquid boils
say The liquid in the evaporator is colder still, so heat flows into it.
# Squeezing makes it hot
guess What does squeezing do to a cool gas? | *It gets hot | It stays cool
Evaporator -> Compressor: cool gas
Compressor -> Radiators: hot gas
note Compressor: 5 °C goes in, 60 °C comes out
say Five degrees warm no room. So the compressor squeezes it, and squeezed gas gets hot.
# like A bicycle pump
Compressor = your hand on the pump
Hot gas = the warm end of it
breaks: a pump lets the air out, here it goes round
say Pump up a tyre and touch the end: it is warm.
# recap All of it
Compressor: squeezes the gas until it is hot
Radiators: give the heat to the house
say So heat is taken in outside and given off inside.
without Compressor: the gas stays cool, and the house with it
ask What does colder air do to the bill? | *It rises | It falls | why: more squeezing`.split('\n');
const LAZY = ['# Air', 'Air -> Fan', 'say The fan pulls in air.', '# Heat', 'Fan -> Coil: warm air', 'say The coil takes up the heat.', '# Room', 'Coil -> Room: heat', 'say The room gets warm.'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const storyOf = (lines, title = 'How a heat pump works') => lines.reduce((s, l) => (s.add(l), s), new Story(title));

/** The part itself, with a board that only writes down what it is told. */
function bench(t, parts = {}) {
  const { EventEmitter } = require('node:events'), heard = {}, shown = [], told = [], sent = [], spread = [], skills = [];
  let item = null;
  const board = { warm() {}, isDark: () => false, accent: () => '#ffb020', current: () => item, listen: (n, fn) => (heard[n] = fn), show: (s) => ((item = s), shown.push(s), s.id), close: () => (item = null), tell: (c, d) => (c === 'canvas:talk' ? told : spread).push(d), onChange() {}, onValue() {}, onLook() {} };
  const talk = Object.assign(new EventEmitter(), { active: true, epoch: 1, request: 1, use: (s) => skills.push(s), submit: (x) => (talk.emit('asked', x), sent.push(x)) });
  const agent = Object.assign(new EventEmitter(), { running: false, lore: [] });
  const api = require('../src/main/parts/explain')({ agent, talk, input: new EventEmitter(), windows: () => ({}), send() {}, parts: { canvas: board, ...parts } });
  t.after(() => talk.emit('stopped'));
  const say = async (text) => (await skills.filter((s) => s.order > 1 && s.order < 40).sort((a, b) => a.order - b.order).map((s) => s.match(text)).find(Boolean)?.run()) ?? null;
  const play = (lines, title = 'How a heat pump works') => (api.begin(title), lines.forEach((l) => api.add(l)), api.finish());
  return { api, talk, agent, board, shown, told, sent, spread, heard, say, play, last: () => told.at(-1), id: () => api.now().id };
}

test('the new lines belong to an explanation, are read, and are there again when it is opened once more', () => {
  const out = [], stream = new LineStream((l) => out.push(l));
  stream.push(`explain Pumps\n${PUMP.join('\n')}\nexplain end\n`);
  stream.end();
  for (const l of ['gist A heat', 'guess What does', 'without Compressor']) assert.ok(out.some((x) => x.startsWith(`| ${l}`)), l);
  const s = storyOf(PUMP), again = storyOf(s.source().split('\n').slice(1).map((l) => l.replace(/^\| ?/, '')));
  assert.equal(s.scenes.length, 5);
  assert.ok(/because squeezing/.test(s.gist) && s.without[0].of === 'Compressor' && /^What does/.test(s.scenes[2].guess));
  assert.equal(again.source(), s.source());
  // In a snippet of code they are only words.
  assert.equal(storyOf(['# code A list', 'without x: y', 'say So.']).without.length, 0);
});

test('a comparison shows thing for thing what it is like, and where it stops being true', () => {
  const f = storyOf(PUMP).frame(3, {}), words = f.scene.items.flatMap((it) => it.els.filter((e) => e.t === 'text').map((e) => e.v)).join(' ');
  assert.deepEqual(f.problems, []);
  assert.match(words, /Compressor.*your hand on.*Not the same.*here it goes round/);
  assert.ok(!f.parts.some((p) => /What you know|Not the same/.test(p.name)), 'captions are no parts');
});

test('what they turn moves all that hangs on it, and only the directions that were told', () => {
  const lines = ['Pressure: 1 to 8 bar, 2', 'Temperature: up a lot', 'Volume: down', 'above 7: the valve opens'], e = readEffect(lines);
  assert.deepEqual([e.knob.min, e.knob.max, e.knob.value, e.out.length, e.from[0].at], [1, 8, 2, 2, 7]);
  assert.ok(follows(e.out[0].way, 8, 2, 1, 8) > 0.9 && follows(e.out[1].way, 8, 2, 1, 8) < -0.5 && follows(e.out[0].way, 2, 2, 1, 8) === 0);
  const s = storyOf(['# effect Squeeze it', ...lines, 'say Pull it.']), said = (v) => JSON.stringify(s.frame(0, { values: { Pressure: v } }).scene.items);
  assert.match(said(7.5), /much hotter.*smaller.*The valve opens/);
  assert.doesNotMatch(said(2), /hotter|smaller|more|less|the valve opens/, 'before it is moved there is only the line');
  // "Up, then down": there is a best place in between.
  const w = readEffect(['Water: dry to flooded', 'Growth: up, then down']).out[0].way;
  assert.ok(follows(w, 60, 35, 0, 100) > 0 && follows(w, 100, 60, 0, 100) < 0);
  // Lines that say nothing of the kind are shown as something else.
  for (const bad of [['Just words'], ['Pressure: high'], []]) assert.ok(storyOf(['# effect Odd', ...bad, 'say So.']).frame(0, {}).scene.items.length > 2);
});

test('of each part the explanation itself knows what it is, what goes in and comes out', () => {
  const k = about(storyOf(PUMP), 'compressor');
  assert.match(k.what, /^Squeezes the gas until it is hot\. 5 °C goes in/);
  assert.deepEqual([k.takes, k.gives], [['cool gas (from Evaporator)'], ['hot gas (to Radiators)']]);
  assert.equal(about(storyOf(PUMP), 'Evaporator').what, 'A coil in which a liquid boils.');
});

test('without a part, what hung on it gets nothing, and what gets something another way still does', () => {
  const s = storyOf(LAZY), w = without(s, 'Fan');
  assert.deepEqual([w.cut, w.starved, w.sure], [['air>fan', 'fan>coil'], ['coil', 'room'], false]);
  assert.match(w.text, /“warm air” to Coil.*nothing reaches Room/);
  assert.match(without(storyOf([...LAZY, 'Sun -> Coil: light']), 'Fan').text, /Coil still gets “light” from Sun/);
  assert.equal(without(storyOf(PUMP), 'Compressor').text, 'The gas stays cool, and the house with it.');
  assert.equal(without(s, 'Moon'), null);
});

test('in a sentence, the idea, how it works: at once, and back to where they were', async (t) => {
  const b = bench(t);
  b.play(PUMP);
  b.api.act('go', 2);
  b.api.act('level', 1);
  assert.deepEqual([b.last().level, b.last().text], [1, 'A heat pump carries heat into the house, because squeezing a gas makes it hot.']);
  await b.say('just the idea');
  assert.deepEqual([b.last().level, b.last().way, b.last().i], [2, [0, 3, 4], 0]);
  b.api.act('next');
  assert.equal(b.last().i, 3);
  await b.say('how does it really work');
  assert.deepEqual([b.last().level, b.last().i], [3, 2]);
  assert.deepEqual(b.sent, [], 'none of it was asked of the model');
  // "Simpler" is there already as well, the first time.
  await b.say('simpler please');
  assert.deepEqual([b.last().level, b.sent.length], [2, 0]);
  // The details are written once, and come back for nothing.
  b.api.act('go', 2);
  b.api.act('level', 4);
  assert.equal(b.sent.length, 1);
  b.play(LAZY, 'Inside the compressor');
  assert.deepEqual([b.last().level, b.last().path], [4, ['How a heat pump works']]);
  b.api.act('level', 3);
  assert.deepEqual([b.last().title, b.last().i], ['How a heat pump works', 2]);
  b.api.act('level', 4);
  assert.deepEqual([b.last().title, b.sent.length], ['Inside the compressor', 1]);
});

test('without a sentence for all of it, it is made of what is there', () => {
  assert.equal(gistOf(storyOf([...LAZY, '# recap All', 'Fan: moves air', 'Coil: takes heat', 'say So heat goes from the air into the room. Then again.'])), 'Heat goes from the air into the room.');
  assert.deepEqual(ideaOf(storyOf(LAZY)), [0, 2]);
});

test('taken away it stays empty until it is put back, by hand and by voice', async (t) => {
  const b = bench(t);
  b.play(PUMP);
  b.api.act('go', 4); // the summary, which has no arrows
  b.heard.ask({ id: b.id(), how: 'without', name: 'Compressor' });
  assert.deepEqual([b.last().aside.kind, b.last().i, b.last().playing], ['without', 2, false]);
  const items = b.shown.at(-1).scene.items, of = (id) => items.find((it) => it.id === id);
  assert.ok(of('n:compressor').dim < 0.2 && of('decor:gone') && of('decor:tag:radiators') && of('e:compressor>radiators').dim < 0.2);
  assert.match(JSON.stringify(of('decor:tag:radiators')), /gets nothing/, 'said in words, not by a paler colour alone');
  await b.say('put it back');
  assert.deepEqual([b.last().aside, b.last().i], [null, 4]);
  b.api.act('go', 1);
  b.heard.point({ id: b.id(), name: 'Evaporator' });
  assert.match((await b.say('what is this')).answer, /^Evaporator: A coil in which a liquid boils/);
  assert.match((await b.say('take this away')).answer, /^Without Evaporator:/);
  assert.deepEqual(b.sent, []);
});

test('a guess before it is shown: one may answer, wait or go on, and it is no test', async (t) => {
  const b = bench(t);
  b.play(PUMP);
  b.api.act('go', 1);
  await sleep(b.last().ms + 500);
  assert.deepEqual([b.last().aside?.kind, b.last().i, b.last().aside.options.length], ['guess', 1, 2]);
  assert.ok(!('right' in b.last().aside), 'the page does not know the answer beforehand');
  assert.equal((await b.say('it stays cool')).answer, 'Let’s see.');
  await sleep(900);
  assert.deepEqual([b.last().i, b.last().guessed.right, b.last().guessed.answer], [2, false, 'It gets hot']);
  b.api.act('go', 1);
  b.api.act('next');
  assert.deepEqual([b.last().aside, b.last().i], [null, 2], 'who goes on by hand is not held up');
});

test('any moment of a step can be held, forwards and backwards', (t) => {
  const b = bench(t);
  b.play(PUMP);
  b.heard.play({ id: b.id(), name: 'scrub', i: { i: 2, k: 0.5 } });
  const s = b.last();
  assert.ok(s.i === 2 && !s.playing && Math.abs(s.at / s.ms - 0.5) < 0.01 && Object.keys(s.scrub).length, JSON.stringify(s.scrub));
  for (const bad of [null, {}, { i: 99, k: 0 }, { i: 1, k: NaN }, 'x']) b.heard.play({ id: b.id(), name: 'scrub', i: bad });
  assert.equal(b.last().i, 2);
});

test('two steps side by side', async (t) => {
  const b = bench(t);
  b.play(PUMP);
  await b.say('show steps two and three side by side');
  assert.deepEqual(b.spread.at(-1).pair, [1, 2]);
  assert.deepEqual([pairIn('compare step 1 and 4'), pairIn('compare Berlin and Rome'), pairIn('compare step 2 and 2')], [[0, 3], null, null]);
});

test('what they say of it is understood, and what is about something else is left alone', () => {
  for (const [said, n] of [['In one sentence', 1], ['just the idea please', 2], ['How does it really work?', 3], ['the details', 4], ['the idea of buying a car', 0], ['write it in one sentence to Dana', 0]]) assert.equal(levelIn(said), n, said);
  for (const [said, want] of [['take the compressor away', 'without compressor'], ['what happens if I take this away?', 'without '], ['remove the valve', 'without valve'], ['go into the compressor', 'deeper compressor'], ['what is this?', 'what '], ['take a screenshot', null], ['open Chrome', 'deeper chrome']]) {
    const p = partIn(said);
    assert.equal(p && `${p.how} ${p.name}`, want, said);
  }
  assert.ok(putBack('put it back') && !putBack('put the file back in the folder and close it'));
  assert.deepEqual([resumePhrase('go on with the explanation from yesterday'), resumePhrase('continue the explanation about tides'), resumePhrase('go on with my work')], [{ title: '', day: true }, { title: 'tides', day: false }, null]);
  assert.equal(resumePhrase('continue the explanation where we stopped').title, '');
});

const FILL = {
  gist: 'A fan and a coil bring the heat of the air into the room.', without: ['Fan: the air stands still and the coil gets cold'], guess: { step: 3, line: 'Where does the heat go? | *Into the room | Back outside' }, ask: 'What if the fan slows? | *Less heat | More heat | why: less air comes by',
  like: '# like A cold drink\nCoil = the cold glass\nWarm air = your hand\nbreaks: the glass warms up, the coil is kept cold\nsay A cold glass takes the warmth of your hand.',
  myth: '# myth Cold air\nthink: Cold air has no heat\nfact: It has plenty\nwhy: Only at -273 °C is there none\nsay Many think so, but it has.',
  recap: '# recap All of it\nFan: moves the air\nCoil: takes its heat\nsay Air in, heat out.',
};
test('what a lazy explanation lacks is asked for once, beside the talk, and set in where they have not been', async (t) => {
  const asked = [], b = bench(t, { learn: { once: { data: async (brief, material, ask) => (asked.push({ brief, material, ask }), FILL) } } });
  b.play(LAZY);
  assert.equal(b.last().n, 3, 'it begins without waiting for it');
  await sleep(20);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].brief.length < 2300 && /Only what is certainly true/.test(asked[0].brief));
  const { scenes } = b.api.now();
  assert.deepEqual([b.last().n, scenes[0].title, scenes.at(-1).kind, b.last().i], [6, 'Air', 'recap', 0]);
  assert.ok(scenes.some((s) => s.kind === 'like') && scenes.some((s) => s.guess) && scenes.some((s) => s.asks));
  // A whole one, a small one and one from the shelf cost nothing more.
  b.play(PUMP.concat(['# worked A year', 'given: 1 kWh', 'heat = 1 + 3: from outside', 'answer: 4 kWh', 'say So four.', '# myth Heater', 'think: It makes heat', 'fact: It moves heat', 'say It moves it.']));
  b.play(LAZY.slice(0, 6));
  b.api.reopen(storyOf(LAZY).source());
  await sleep(20);
  assert.equal(asked.length, 1);
});

test('nonsense that comes back changes nothing, and a failure is not noticed', async (t) => {
  for (const bad of [null, [], 'x', { like: 5, gist: {}, without: 'a', guess: { step: 99, line: 'x' }, ask: 'no question' }, { like: '# bar Not this\nA: 1\nsay x', myth: '# myth Half\nthink: only this', recap: '<script>' }]) {
    const s = storyOf(LAZY), was = (s.setting(), s.source());
    assert.equal(setIn(s, bad, 0), 0, JSON.stringify(bad));
    assert.equal(s.source(), was);
  }
  const late = storyOf(LAZY);
  setIn(late, FILL, 2);
  assert.deepEqual(late.scenes.slice(0, 3).map((s) => s.title), ['Air', 'Heat', 'Room'], 'where they have been nothing is moved');
  assert.ok(!worth(['gist', 'without']) && !worth(missingOf(storyOf(LAZY.slice(0, 6)))));
  const b = bench(t, { learn: { once: { data: async () => { throw new Error('offline'); } } } }), was = console.error;
  console.error = () => {};
  t.after(() => (console.error = was));
  b.play(LAZY);
  await sleep(10);
  assert.equal(b.last().n, 3);
});

test('there is a picture as soon as there is a title, and none is left when nothing follows', (t) => {
  const b = bench(t);
  b.api.begin('How a heat pump works');
  assert.ok(b.shown.length === 1 && b.shown[0].growing && b.shown[0].scene.items.length > 2);
  assert.equal(JSON.stringify(b.shown[0].scene.items).match(/heat/g).length, 1, 'the title once, not over itself');
  assert.throws(() => b.api.finish(), /scenes are missing/);
  assert.equal(b.board.current(), null);
});

test('it goes on tomorrow where they stopped today', async (t) => {
  const kept = [], b = bench(t, { shelf: { place: (id, step) => kept.push(step) } });
  b.play(PUMP);
  b.api.act('go', 2);
  b.api.act('pause');
  assert.deepEqual(kept.at(-1), { i: 2, n: 5 });
  b.api.reopen(storyOf(PUMP).source(), 2);
  assert.deepEqual([b.last().i, b.last().playing], [2, true]);
  b.api.act('go', 4);
  b.api.act('next');
  assert.equal(kept.at(-1).i, 0, 'told to its end it begins anew the next time');
});

test('the shelf keeps the step they stopped at, also when Bob starts anew, and forgets it once they are through', async (t) => {
  const fs = require('node:fs'), path = require('node:path'), dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'bob-step-')), opened = [], skills = [];
  t.after(() => fs.rmSync(dir, { recursive: true }));
  let done;
  const board = { onDone: (fn) => (done = fn), listen() {}, current: () => null, tell() {}, font: () => '', show() {}, handles: () => [] };
  const make = () => require('../src/main/parts/shelf')({ app: { getPath: () => dir }, agent: { explainer: { reopen: (source, from) => (opened.push([source, from]), 'x1') } }, talk: { use: (s) => skills.push(s) }, parts: { canvas: board } });
  const say = async (text) => (await skills.map((s) => s.match(text, {})).find(Boolean)?.run()) ?? null;
  const shelf = make();
  shelf.place('e1', { i: 2, n: 5 });
  done({ id: 'e1', kind: 'diagram', title: 'Heat pumps', source: 'explain Heat pumps\n| # A', svg: '<svg/>' });
  await shelf.list();
  skills.length = 0;
  const later = make();
  assert.deepEqual((await later.list())[0].step, { i: 2, n: 5 });
  assert.equal((await say('go on with the explanation about heat pumps')).answer, 'We were at step 3 of 5.');
  assert.deepEqual(opened.at(-1), ['explain Heat pumps\n| # A', 2]);
  await later.place('x1', { i: 0, n: 5 }); // until it is written, however slow the disk is
  assert.equal((await make().list())[0].step, undefined);
});

test('saved as a page or for the printer, the new scenes are in it, and their handle still works there', { skip: !playwright() && 'no browser here' }, async (t) => {
  const { webPage, printPage } = require('../src/main/drawing/takeaway'), s = storyOf([...PUMP.slice(0, -2), '# effect Squeeze it', 'Pressure: 1 to 8 bar, 2', 'Temperature: up a lot', 'above 7: the valve opens', 'say Pull the handle.']);
  const pages = s.scenes.map((x, i) => ({ ...s.frame(i, {}), text: s.spoken(i), marks: [], title: x.title }));
  assert.match(printPage({ title: s.title, pages }, ''), /your hand on/);
  const browser = await playwright().chromium.launch(), page = await browser.newPage({ reducedMotion: 'reduce' }), errors = [];
  t.after(() => browser.close());
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setContent(webPage({ title: s.title, talks: true, source: s.source(), pages }, ''));
  await page.click('.beads button:last-child');
  const knob = page.locator('[data-knob]').first(), at = await knob.boundingBox(), words = () => page.textContent('#stage');
  assert.doesNotMatch(await words(), /hotter/);
  await page.mouse.move(at.x + 4, at.y + at.height / 2);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width + 300, at.y + at.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.match(await words(), /much hotter.*The valve opens/);
  assert.deepEqual(errors, []);
});

test('a number and its unit stay on one line', () => {
  const { wrap } = require('../src/main/drawing/text');
  for (let max = 70; max < 200; max += 10) for (const l of wrap('5 °C goes in, 60 °C comes out, 12 km on', { max }).lines) assert.doesNotMatch(l, /\d$|^(?:°C|km)/, `${max}: ${l}`);
});

test('where the same can be tried by hand, they get there and back to the step they left', async (t) => {
  const opened = [], lab = { find: (w) => (/heat pump/.test(w) ? { id: 'pump', title: 'Heat pump' } : null), open: (o) => opened.push(o), here: () => null };
  const b = bench(t, { lab });
  b.play(LAZY, 'Tides');
  assert.equal(b.last().lab, false);
  assert.equal(await b.say('let me try it'), null, 'then it is for somebody else');
  b.play(PUMP);
  assert.equal(b.last().lab, true);
  b.api.act('go', 2);
  assert.equal((await b.say('let me try it')).answer, '');
  assert.deepEqual([opened[0].id, opened[0].from, b.last().playing], ['pump', { kind: 'explain', scene: 2, title: 'How a heat pump works' }, false]);
  b.play(LAZY, 'Tides'); // something else has been on the board meanwhile
  assert.ok(b.api.back(opened[0].from));
  assert.deepEqual([b.last().title, b.last().i], ['How a heat pump works', 2]);
  assert.equal(b.api.back({ title: 'Never told' }), false);
});

test('seen on the board: levels, the card of a part, taken away, a guess and the moments, by mouse and by keyboard', { skip: !playwright() && 'no browser here' }, async (t) => {
  const b = await require('./board-rig').open({ calm: true });
  t.after(() => b.close());
  const { page, api } = b, look = async () => (await b.settled(), page.waitForTimeout(150));
  b.write('How a heat pump works @machines', PUMP);
  api.act('go', 2);
  api.act('pause');
  await look();
  assert.deepEqual(await page.$$eval('#levels button', (all) => all.map((x) => [x.textContent, x.getAttribute('aria-pressed')])), [['In a sentence', 'false'], ['The idea', 'false'], ['How it works', 'true'], ['The details', 'false']]);
  // By keyboard to a part, its card, and what follows without it.
  await page.focus('[data-id="n:compressor"]');
  await page.keyboard.press('Enter');
  assert.match(await page.textContent('#part'), /Compressor.*Squeezes the gas.*Incool gas/);
  const reader = await page.context().browser().newPage(), pale = async () => faint(page, reader, (await page.evaluate(words)).words);
  assert.deepEqual((await nameless(page)).bad, []);
  assert.deepEqual(await pale(), []);
  await page.click('#part [data-ask="without"]');
  await look();
  assert.match(await page.textContent('.aside'), /Without Compressor.*the gas stays cool/i);
  // What is gone is only a shadow, and named in full below the picture.
  assert.deepEqual((await pale()).filter((x) => !/^“(?:Compressor|cool gas|hot gas)”/.test(x)), []);
  await page.click('.aside .pick');
  await look();
  assert.equal(await page.isHidden('.aside'), true);
  // The beads are pulled: what is not named yet at that moment is not there.
  const bead = await (await page.$('.beads button:nth-child(3)')).boundingBox();
  await page.mouse.move(bead.x + bead.width * 0.9, bead.y + 12);
  await page.mouse.down();
  await page.mouse.move(bead.x + 1, bead.y + 12, { steps: 3 });
  await page.waitForTimeout(80);
  await look();
  const seen = () => page.$eval('[data-id="n:radiators"]', (g) => g.style.visibility !== 'hidden');
  assert.deepEqual([api.now().i, await seen()], [2, false]);
  await page.mouse.move(bead.x + bead.width - 1, bead.y + 12, { steps: 3 });
  await page.waitForTimeout(80);
  await look();
  assert.equal(await seen(), true);
  await page.mouse.up();
  await page.keyboard.press('1');
  await look();
  assert.match(await page.textContent('.said'), /because squeezing a gas/);
  assert.deepEqual(b.errors, []);
});

test('on a small board with large letters the card of a part leaves the part in sight', { skip: !playwright() && 'no browser here' }, async (t) => {
  for (const [w, h, text] of [[700, 520, 1.4], [460, 400, 1], [1000, 700, 1.4]]) {
    const b = await require('./board-rig').open({ w, h, text, calm: true });
    t.after(() => b.close());
    b.write('How a heat pump works @machines', PUMP);
    b.api.act('go', 2);
    b.api.act('pause');
    await b.settled();
    await b.page.waitForTimeout(150);
    for (const id of await b.page.$$eval('[data-id^="n:"]', (all) => all.map((g) => g.dataset.id))) {
      await b.page.focus(`[data-id="${id}"]`);
      await b.page.keyboard.press('Enter');
      await b.page.waitForTimeout(260);
      const seen = await b.page.evaluate((id) => {
        const c = document.getElementById('part').getBoundingClientRect(), g = document.querySelector(`[data-id="${id}"]`).getBoundingClientRect(), s = document.getElementById('board').getBoundingClientRect();
        const over = Math.max(0, Math.min(c.right, g.right) - Math.max(c.left, g.left)) * Math.max(0, Math.min(c.bottom, g.bottom) - Math.max(c.top, g.top));
        return { hidden: over / (g.width * g.height), inside: c.bottom <= s.bottom + 1 && c.top >= s.top - 1 };
      }, id);
      assert.ok(seen.inside && seen.hidden < 0.6, `${w}x${h} ${text} ${id} ${JSON.stringify(seen)}`);
      await b.page.keyboard.press('Escape');
    }
  }
});
