'use strict';
process.env.BOB_TEST ||= 'sense'; // the parts start sooner
// What sort of thing do they want? The sentences of ./corpus/sense.json go to Bob with all his parts:
// [sentence, who takes it, the widgets that come of it, the seconds of its timers]. "held" were written
// after the patterns for "tuned" were done; three in four of them came out right at first sight, and
// what the others showed has been put right since.
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone, sleep } = require('./all-parts');
const { sense, lengthOf, correction, lineFor, wording, vague } = require('../src/main/sense/kind');
const { confides, waits, orders } = require('../src/main/sense/talk');
const { notesFor } = require('../src/main/prompt');
const { learnt } = require('../src/main/sense/skill');
const widgets = require('../src/main/packs/widgets');
const corpus = require('./corpus/sense.json');

async function ready(t) {
  const b = await everyone(t, { without: ['holo'] }), cards = b.ctx.parts.widgets.inside, part = b.ctx.parts.sense;
  const fresh = () => {
    cards.store.items = [];
    Object.assign(cards.skill, { recent: null, asked: null, before: null });
    Object.assign(b.skill, { asked: null, touched: null });
    b.list.items.slice().forEach((x) => x.title !== 'Milk' && b.list.remove(x.id));
    Object.assign(b.talk, { asked: false, chatted: false, last: null, studio: null });
    b.agent.studio = null;
    part.reset();
  };
  const timers = () => b.list.items.filter((x) => x.when?.type === 'timer');
  const say = async (...all) => {
    let r; // in their own words, as it is in life: an appointment that was not said like that goes to the model
    for (const text of all) (r = await b.route(text, { direct: 'spoken' })), await sleep(2);
    return r;
  };
  // The timers get their cards a moment after the start.
  await sleep(400);
  return { ...b, ...cards, part, fresh, timers, say, up: () => cards.store.shown() };
}

test('every sentence goes to the right one, and the right thing comes of it', async (t) => {
  const b = await ready(t), wrong = [];
  for (const kind of ['tuned', 'held']) for (const [text, who, made = '', seconds = ''] of corpus[kind]) {
    b.fresh();
    const r = await b.say(text), got = b.store.items.map((w) => `${w.kind}:${w.title}`).join(' + '), ran = b.timers().map((x) => Math.round(x.when.ms / 1000)).sort((x, y) => x - y).join(',');
    if (!who.split('|').includes(r.who.replace('order 9', 'widgets')) || (made && got !== made) || (seconds && ran !== seconds)) wrong.push(`${text} => ${r.who} ${got} ${ran}, not ${who} ${made} ${seconds}`);
  }
  assert.deepEqual(wrong, []);
});

test('a timer without a length is asked for it in two words, and the answer is taken as a length', async (t) => {
  const b = await ready(t);
  for (const [answer, seconds, title] of [['ten', 600, 'Timer'], ['half an hour', 1800, 'Timer'], ['make it 25', 1500, 'Timer'], ['25 minutes for math', 1500, 'Math timer'], ['an hour and a half', 5400, 'Timer']]) {
    b.fresh();
    assert.equal((await b.say('make me a timer')).said, 'How long?');
    assert.ok(b.up()[0].data.choose, 'the lengths can be pressed as well');
    assert.equal(b.timers().length, 0);
    await b.say(answer);
    assert.deepEqual([b.timers().map((x) => x.when.ms / 1000), b.up().map((w) => w.title)], [[seconds], [title]], answer);
  }
  b.fresh();
  await b.say('make me a timer', 'what time is it');
  assert.equal(b.up().length, 0, 'a question nobody answers leaves no card behind');
  b.fresh();
  await b.say('start a timer for the pasta');
  b.part.length(b.up()[0].id, '10');
  assert.deepEqual([b.timers()[0].title, b.timers()[0].when.ms], ['Pasta timer', 600e3], 'pressed on the card');
  await b.say('make it 15 minutes');
  assert.equal(b.timers()[0].when.ms, 900e3, 'and what they say next is about the new timer');
});

test('what comes right after is about the timer they have just made', async (t) => {
  const b = await ready(t);
  const after = async (first, ...then) => (b.fresh(), await b.say(first, ...then), b.timers()[0]);
  const TEN = 'set a timer for 10 minutes';
  for (const [text, minutes] of [['make it 15 minutes', 15], ['no, 15 minutes', 15], ['no I said 15', 15], ['change it to 20 minutes', 20], ['add 5 minutes', 15], ['5 more minutes', 15], ['take a minute off', 9]]) {
    const x = await after(TEN, text);
    assert.equal(Math.round((x.when.ends - Date.now()) / 60e3), minutes, text);
  }
  for (const text of ['pause', 'pause it', 'stop it']) assert.equal((await after(TEN, text)).on, false, text);
  assert.equal((await after(TEN, 'pause', 'continue')).on, true);
  for (const text of ['cancel it', 'never mind', 'cancel the timer']) assert.equal(await after(TEN, text), undefined, text);
  await after(TEN, 'another one for 5 minutes');
  assert.deepEqual(b.timers().map((x) => x.when.ms / 60e3).sort((x, y) => x - y), [5, 10]);
  assert.equal((await after("a 5 minute timer for tea but don't start it yet")).on, false);
  assert.equal((await b.say('start it'), b.timers()[0]).on, true);
  await after('start a pomodoro', 'make it 50 minutes');
  assert.equal(b.up()[0].data.work, 50);
});

test('"no, I meant a timer" takes the wrong thing away and makes the right one', async (t) => {
  const b = await ready(t);
  const now = () => b.up().map((w) => w.kind).join();
  for (const [first, then, kind] of [['make a stopwatch', 'no, I meant a timer', 'timer'], ['set a timer for 10 minutes', 'no, I meant a pomodoro', 'focus'], ['set a timer for 10 minutes', "that's wrong, make it a countdown to Christmas", 'countdown'],
    ['draw a clock', 'not a drawing, a widget', 'clock'], ['make a stopwatch', 'not a stopwatch, a sticky note that says hi', 'note'], ['make a checklist', 'no, I wanted a sticky note', 'note'], ['make me a stopwatch', 'no, a timer', 'timer']]) {
    b.fresh();
    await b.say(first, then);
    assert.equal(now(), kind, `${first} > ${then}`);
    assert.equal(b.timers().length, 0, `${first} > ${then}`);
  }
  b.fresh();
  await b.say('make a stopwatch', 'no, a 10 minute timer for tea');
  assert.deepEqual([now(), b.timers()[0].title, b.timers()[0].when.ms], ['timer', 'Tea timer', 600e3]);
  b.fresh();
  await b.say('make me a timer', '5', 'make it 15 minutes', 'pause it', 'continue', 'make it bigger', 'no, I meant a stopwatch');
  assert.deepEqual([now(), b.timers().length], ['stopwatch', 0], 'also after a word or two about it');
  b.fresh();
  await b.say('open chrome', 'no, I meant edge');
  assert.equal(now(), '', 'other mistakes are not his');
});

test('a correction is remembered for a wording that was vague, and for no other', async (t) => {
  const b = await ready(t);
  b.fresh();
  await b.say('draw a clock', 'no, I meant a real clock');
  assert.equal(b.up()[0].kind, 'clock');
  b.store.remove(b.up()[0].id);
  assert.equal((await b.say('draw a clock')).who, 'sense', 'the next time at once');
  b.fresh();
  await b.say('set a timer for 10 minutes', 'no, I meant an alarm for 10', 'what time is it', 'no, a timer');
  assert.deepEqual(b.part.inside.skill.learnt, {}, 'they changed their mind, "timer" still means a timer');
  assert.ok(vague('make a countdown') && !vague('what time is it') && !vague('set a timer for 5 minutes'));
  assert.equal(wording('Please draw me a 5 minute timer'), wording('draw a ten minute timer'));
  assert.equal(Object.keys(learnt(Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`x${i}`, 'timer'])), 'new', 'clock')).length, 200);
});

test('a job under way keeps the words that may be meant for it', async (t) => {
  const b = await ready(t);
  b.fresh();
  await b.say('set a timer for 10 minutes');
  b.agent.running = true;
  const skill = b.part.inside.skill, takes = (text) => !!skill.find(text, { running: true });
  t.after(() => (b.agent.running = false));
  for (const text of ['continue', 'start over', 'stop', 'open the file']) assert.equal(takes(text), false, text);
  for (const text of ['pause it', 'add 5 minutes', 'another one for 5 minutes']) assert.equal(takes(text), true, text);
  assert.equal(b.talk.letGo('stop it'), null, '"stop it" is for the job');
});

test('progress, the week and flashcards go on by voice', async (t) => {
  const b = await ready(t);
  b.fresh();
  await b.say('put a progress bar on my screen for my essay at 40 percent', 'set my essay progress to 60 percent');
  assert.equal(b.up()[0].data.value, 60);
  await b.say('add 10');
  assert.equal(b.up()[0].data.value, 70);
  b.fresh();
  await b.say('make a weekly schedule', 'math on Monday at 9', 'gym on Tuesday and Friday at 5:30 pm');
  const { rows } = b.up()[0].data;
  assert.equal(rows[0][1], 'Math');
  const gym = rows.at(-1);
  assert.deepEqual([gym[2], gym[5]], ['Gym', 'Gym']);
});

test('the model hears what it is about and gets no rival notes', () => {
  const keys = (text) => notesFor({ text }).map((n) => n.key);
  assert.match(lineFor(sense('make flashcards about the French Revolution')), /widget cards/);
  assert.match(lineFor(sense('make a timer in Excel')), /Excel/);
  assert.equal(lineFor(sense('what is a timer')), '');
  assert.deepEqual(keys('make flashcards for the periodic table'), ['widgets.js']);
  assert.ok(keys('show the water cycle as a diagram').includes('drawing.js') && !keys('show the water cycle as a diagram').includes('widgets.js'));
  assert.ok(!keys('click the timer').includes('widgets.js'));
});

test('the widgets the model makes', async (t) => {
  const b = await ready(t), op = widgets.ops.widget;
  const make = async (line) => {
    const batch = { notes: [] };
    await op.run(b.agent, op.parse(line), { batch });
    return b.store.items.at(-1);
  };
  b.fresh();
  let w = await make('interval 30 sec / 15 sec x 8 | Core');
  assert.deepEqual([w.kind, w.title, w.data.work * 60, w.data.rest * 60, w.data.rounds], ['focus', 'Core', 30, 15, 8]);
  w = await make('week School | 9:00: Mon Math, Wed Art | 10:00: Fri Gym');
  assert.deepEqual(w.data.rows, [['9:00', 'Math', '', 'Art', '', ''], ['10:00', '', '', '', '', 'Gym']]);
  assert.deepEqual((await make('week School | 9:00: Tue Bio')).data.rows[0], ['9:00', 'Math', 'Bio', 'Art', '', '']);
  w = await make('cards Bones | femur = thigh | ulna = arm');
  assert.deepEqual(w.data.cards.map((c) => [c.front, c.back]), [['femur', 'thigh'], ['ulna', 'arm']]);
  w = await make('table Prices | item, price | tea, 3');
  assert.deepEqual([w.data.cols, w.data.rows], [['item', 'price'], [['tea', '3']]]);
  assert.deepEqual([(await make('progress Book | 120 of 300 pages')).data.goal, b.store.items.length], [300, 5]);
  for (const bad of ['cards X | what', 'interval', 'pick | one', 'bogus X']) assert.throws(() => op.parse(bad), /widget/, bad);
});

test('lengths, corrections and small talk by themselves', () => {
  for (const [text, minutes] of [['ten', 10], ['half an hour', 30], ['make it 25', 25], ['ninety seconds', 1.5], ['two hours', 120], ['hello', 0], ['the red one', 0]]) assert.equal(lengthOf(text), minutes * 60e3, text);
  assert.equal(correction('no, I meant a timer').to, 'a timer');
  assert.ok(correction('not a drawing, a widget').widget);
  for (const plain of ['I want a timer', 'make me a timer', 'no thanks', 'not now']) assert.equal(correction(plain), null, plain);
  for (const text of ["I'm tired", 'my dog died', 'I passed my test', "you're awesome"]) assert.ok(confides(text), text);
  for (const text of ['I lost my file', "I'm sick of this page", 'my mom is calling']) assert.ok(!confides(text), text);
  assert.ok(waits('give me a minute') && !waits('wait') && !waits('give me 5 minutes'));
  assert.ok(orders('could you play some jazz') && !orders('could you tell me who Einstein was'));
});

test('a length of time with a capital letter does not hold him up for ever', () => {
  const vm = require('node:vm');
  globalThis.senseOf = require('../src/main/sense/kind').sense;
  for (const said of ['A second', 'A second paragraph begins after a wider gap', 'Ten minutes', 'An hour or two', 'A minute, Bob']) {
    assert.doesNotThrow(() => vm.runInThisContext(`senseOf(${JSON.stringify(said)}, { now: ${Date.now()} })`, { timeout: 2000 }), said);
  }
  delete globalThis.senseOf;
});

test('a countdown to a feast works on the feast itself too: it is to the next one', () => {
  const title = (say, now) => { const s = sense(say, { now }); return s?.at && [s.title, new Date(s.at).toDateString()].join(' '); };
  for (const [hour, day] of [[0, 25], [23, 25], [9, 26]]) assert.equal(title('make a countdown to Christmas', new Date(2026, 11, day, hour, 20).getTime()), 'Christmas Sat Dec 25 2027');
  assert.equal(title('make a countdown to Christmas', new Date(2026, 11, 24, 23, 20).getTime()), 'Christmas Fri Dec 25 2026');
  assert.equal(title('how many days until Christmas on my screen', new Date(2026, 11, 25, 12).getTime()), 'Christmas Sat Dec 25 2027');
});

test('the word "table" or "note" alone is no order for a widget', () => {
  const line = (t) => lineFor(sense(t), t);
  // Part of another word, or they want to learn it: then nothing is said, rather than something that contradicts them.
  for (const t of ['make a pivot table of these sales', 'show me how to make a table, I want to do it myself', 'can you show me how to do a pivot table', 'make a table for four in the kitchen']) assert.equal(line(t), '', t);
  // For somebody else, or for a door: a file that is shown first.
  for (const t of ['make me a note like that that I can put through his door', 'I need a note for the teacher that Milo was ill', 'make a checklist for the babysitter', 'make a table of the prices, to print']) {
    assert.match(line(t), /craft document/, t);
    assert.match(line(t), /print only after a yes/, t);
  }
  for (const t of ['a poster for the fair', 'make an infographic of water use']) assert.match(line(t), /craft picture/, t);
  for (const [t, what] of [['make a table of the planets', /widget table/], ['make me a list of things to pack', /widget list/], ['make a picture of a fox', /`picture WISH`/]]) assert.match(line(t), what, t);
});
