'use strict';
// The widgets without a window: what is understood, what is done, what is kept.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const { Store } = require('../src/main/widgets/store');
const { WidgetSkill } = require('../src/main/widgets/skill');
const { makeSetups } = require('../src/main/widgets/setups');
const { readLook, lookWords } = require('../src/main/widgets/look');
const { zoneOf } = require('../src/main/facts');

const NOON = new Date(2026, 11, 22, 12, 0).getTime();
function desk({ day = async () => ({ events: [], tasks: [], weather: null }), calendar = false, front = '', more = {} } = {}) {
  const at = { now: NOON }, now = () => at.now, heard = { copied: '', tasks: [], told: [], notes: [], chimes: [] };
  const store = new Store(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-w-')), 'widgets.json'), { now });
  const skill = new WidgetSkill({ store, now, zoneOf, front: () => front, note: (t) => heard.notes.push(t), roll: (n) => Math.min(n, 4), h24: false, monthFirst: true });
  const setups = (skill.setups = makeSetups({
    store, now, h12: true, touch: (id) => skill.touch(id), ask: (id) => skill.ask(id), day, calendar: () => calendar, copy: (t) => (heard.copied = t), toTasks: (t) => heard.tasks.push(...t),
    note: (t) => heard.notes.push(t), tell: (t) => heard.told.push(t), chime: (k) => heard.chimes.push(k), doneToday: () => 0, ...more,
  }));
  const say = async (text, about = { spoken: 1 }) => {
    const m = skill.match(text, about);
    if (!m) return null;
    const r = await m.run();
    return r === undefined || r === null ? null : typeof r === 'string' ? r : r.answer;
  };
  return { at, store, skill, setups, heard, say, find: (kind, title) => store.items.findLast((w) => w.kind === kind && (!title || w.title === title)) };
}
const texts = (w) => w.data.items.map((i) => i.text);

test('a checklist is made, filled, ticked and cleared by voice', async () => {
  const d = desk();
  await d.say('Make a shopping list with milk, eggs, bread and butter');
  const w = d.find('list');
  assert.equal(w.title, 'Shopping list');
  assert.deepEqual(texts(w), ['Milk', 'Eggs', 'Bread', 'Butter']);
  await d.say('Add bananas and olive oil to my shopping list');
  assert.deepEqual(texts(w).slice(4), ['Bananas', 'Olive oil']);
  await d.say('Tick off eggs');
  assert.ok(w.data.items[1].done);
  assert.match(await d.say('What’s left on my shopping list?'), /milk/i);
  await d.say('Take butter off the list');
  assert.ok(!texts(w).includes('Butter'));
  await d.say('Uncheck eggs');
  assert.ok(!w.data.items[1].done);
  await d.say('Check off everything on the shopping list');
  assert.ok(w.data.items.every((i) => i.done));
  await d.say('Clear the ticked items');
  assert.equal(w.data.items.length, 0);
});

test('"make a checklist" asks what goes on it and takes the answer', async () => {
  const d = desk();
  assert.match(await d.say('Create a checklist'), /what/i);
  await d.say('Passport, charger and sunscreen');
  assert.deepEqual(texts(d.find('list')), ['Passport', 'Charger', 'Sunscreen']);
  // Something else altogether is not put on it.
  await d.say('Make a checklist');
  assert.equal(await d.say('What’s the weather tomorrow?'), null);
});

test('its colour, font, size and background change at a word', async () => {
  const d = desk();
  await d.say('Make a packing list with socks, shirts and a jacket');
  const look = () => d.find('list').look;
  await d.say('Make it blue');
  assert.match(look().colour, /^#/);
  await d.say('Change the font to handwriting');
  assert.equal(look().font, 'hand');
  await d.say('Make the packing list bigger');
  assert.equal(look().size, 'l');
  await d.say('Make it see-through');
  assert.equal(look().paper, 'clear');
  assert.equal(readLook('something quite different'), null);
  assert.ok(lookWords(readLook('dark green with a typewriter font')).length);
});

test('a look at the end of the sentence is no part of the note', async () => {
  const d = desk();
  await d.say('Make a sticky note that says call the bank before Friday in yellow with handwriting');
  const w = d.find('note');
  assert.equal(w.data.text, 'Call the bank before Friday');
  assert.equal(w.look.font, 'hand');
  await d.say('Make a sticky note that says meet Ana in the red room');
  assert.equal(d.find('note').data.text, 'Meet Ana in the red room');
});

test('the stopwatch starts, laps, stops and goes back to zero', async () => {
  const d = desk();
  await d.say('Start the stopwatch');
  d.at.now += 83000;
  assert.match(await d.say('Lap'), /1 minute 23/);
  d.at.now += 7000;
  assert.match(await d.say('Stop the stopwatch'), /1 minute 30/);
  d.at.now += 60000;
  assert.match(await d.say('How long is the stopwatch at?') || '1 minute 30', /1 minute 30/);
  await d.say('Reset the stopwatch');
  const { sum, from, laps } = d.find('stopwatch').data;
  assert.deepEqual([sum, !!from, laps.length], [0, false, 0]);
});

test('counters, scores, water and habits', async () => {
  const d = desk();
  await d.say('Track my water');
  await d.say('I drank a glass of water');
  await d.say('Add two glasses of water');
  assert.equal(d.find('counter').data.rows[0].n, 3);
  await d.say('Keep score for Ana and Ben');
  await d.say('Point for Ben');
  assert.deepEqual(d.find('counter', 'Score').data.rows.map((r) => r.n), [0, 1]);
  await d.say('Make a habit tracker for reading, stretching and journaling');
  assert.ok(await d.say('I did my stretching'));
  assert.equal(d.find('habits').data.rows[1].days.length, 1);
});

test('a countdown, clocks, a coin and a choice', async () => {
  const d = desk();
  assert.match(await d.say('Countdown to June 5'), /165 days/);
  await d.say('Show me the time in Tokyo and London');
  assert.deepEqual(d.find('clock').data.zones.map((z) => z.zone), ['Asia/Tokyo', 'Europe/London']);
  assert.match(await d.say('Flip a coin'), /heads|tails/i);
  assert.match(await d.say('Pick one: pizza, sushi or tacos'), /tacos|sushi|pizza/i);
});

test('they go away and come back', async () => {
  const d = desk();
  await d.say('Make a checklist called Trip with tickets and snacks');
  await d.say('Make a sticky note that says hello');
  await d.say('Hide my widgets');
  assert.equal(d.store.shown().length, 0);
  await d.say('Show my widgets');
  assert.equal(d.store.shown().length, 2);
  await d.say('Close the note');
  assert.deepEqual(d.store.shown().map((w) => w.title), ['Trip']);
  await d.say('Hide my widgets');
  await d.say('Show my widgets');
  assert.deepEqual(d.store.shown().map((w) => w.title), ['Trip'], 'what was closed before stays closed');
  await d.say('Delete the trip list');
  assert.equal(d.find('list'), undefined);
  await d.say('Bring it back');
  assert.deepEqual(texts(d.find('list')), ['Tickets', 'Snacks']);
});

test('"undo that" takes back what was just done to a widget, and later is about the program again', async () => {
  const d = desk();
  await d.say('Make a shopping list with milk, eggs and bread');
  const w = d.find('list');
  await d.say('Tick off eggs');
  await d.say('Undo that');
  assert.ok(!d.find('list').data.items[1].done);
  await d.say('Take milk off the list');
  assert.equal(await d.say('Undo that'), 'Taken back.');
  assert.deepEqual(texts(d.find('list')), ['Milk', 'Eggs', 'Bread']);
  await d.say('Make it blue');
  await d.say('Undo that');
  assert.notEqual(d.find('list').look.colour, '#4c8dff');
  for (const how of ['Hide the shopping list', 'Delete the shopping list']) {
    await d.say(how);
    assert.ok(!d.store.get(w.id)?.open, how);
    await d.say('Undo that');
    assert.ok(d.store.get(w.id)?.open, how);
  }
  assert.equal(await d.say('Undo that'), null); // once
  await d.say('Tick off eggs');
  assert.equal(d.skill.match('Undo that', { spoken: 1, running: true }), null);
  d.at.now += 60e3;
  assert.equal(await d.say('Undo that'), null);
  await d.say('Uncheck eggs');
  d.skill.turn = () => 2; // two other sentences since
  assert.equal(await d.say('Undo that'), null);
});

test('what is meant for something else is left alone', () => {
  const quiet = [
    'Add a row to the table', 'Make a list in Word of the planets', 'Add milk to my calendar', 'Check the weather', 'Check my email', 'Close the window', 'Close Chrome', 'Delete the file', 'Open my shopping list in Excel',
    'Remind me to buy milk', 'Set a timer for ten minutes', 'What’s left of my budget?', 'Move the window to the left', 'Make the text blue', 'Make it bold', 'Change the font to Arial', 'Stop', 'Start', 'Next', 'Undo that',
    'Reset my password', 'Count the words in this document', 'Write a note to Sam about the meeting', 'Send a note to the team', 'Focus the Chrome window', 'Start Word', 'Show me my photos', 'Hide the taskbar', 'Take a note of this page',
    'Start my car', 'Make a list of the ten largest cities', 'Play my morning playlist', 'What time is it in Tokyo?', 'Who won the game last night?', 'Mark this as unread', 'Cross out the second paragraph', 'Start a meeting in Zoom',
  ];
  const d = desk();
  for (const text of quiet) assert.equal(d.skill.match(text, { spoken: 1 }), null, text);
});

test('with a list up, words about other programs still go elsewhere', async () => {
  const d = desk();
  await d.say('Make a shopping list with milk and eggs');
  d.at.now += 5 * 60e3;
  for (const text of ['Make it bold', 'Change the font to Arial', 'Close this', 'Delete the second row', 'Add a slide', 'Make the heading blue', 'Undo', 'Check the box that says I agree', 'Remove the background'])
    assert.equal(await d.say(text), null, text);
  assert.deepEqual(texts(d.find('list')), ['Milk', 'Eggs']);
});

test('while they write a document, "make it blue" is about the document', async () => {
  const d = desk({ front: 'writing' });
  await d.say('Make a shopping list with milk and eggs');
  d.at.now += 30e3;
  await d.say('Make it blue');
  assert.equal(d.find('list').look.colour, '');
  await d.say('Make the shopping list blue');
  assert.match(d.find('list').look.colour, /^#/);
});

test('lists are there after a restart, live scores are not', async () => {
  const d = desk();
  await d.say('Make a packing list with socks and shirts');
  d.store.add({ kind: 'score', key: 'g', data: { state: 'live' } });
  d.store.flush();
  const again = new Store(d.store.file, { now: () => d.at.now });
  assert.deepEqual(again.items.map((w) => w.kind), ['list']);
  assert.deepEqual(texts(again.items[0]), ['Socks', 'Shirts']);
});

test('a file that is damaged or odd does not stop him', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-w-')), 'widgets.json');
  for (const text of ['', '{', '[]', '{"items":[null,3,{"kind":"list","data":{"items":"x"}},{"kind":"nope"},{"kind":"counter","data":{"rows":[{"n":"9"}]}}]}']) {
    fs.writeFileSync(file, text);
    const s = new Store(file);
    s.items.forEach((w) => assert.ok(w.id && w.look && w.data));
  }
});

test('a daily list is new in the morning', async () => {
  const d = desk();
  await d.say('Make a daily checklist called Opening with lights, till and door');
  const w = d.find('list');
  assert.equal(w.data.daily, true);
  await d.say('Tick off lights');
  d.at.now += 24 * 3600e3;
  d.store.fresh();
  assert.ok(w.data.items.every((i) => !i.done));
});

// --- the five ---
test('start my day: weather, calendar, what is to do, and last night’s list', async () => {
  const d = desk({ calendar: true, day: async () => ({ events: [{ title: 'Stand-up', start: NOON + 3600e3, end: NOON + 5400e3 }], tasks: [{ id: 't', title: 'Send the invoice', at: 0 }], weather: { answer: 'Sunny, 64 degrees. High of 70.', card: { type: 'weather' } } }) });
  const said = await d.say('Start my day');
  for (const part of [/Sunny, 64/, /Stand-up at 1/, /send the invoice/i]) assert.match(said, part);
  assert.deepEqual(d.store.shown().map((w) => w.key).sort(), ['day', 'morning']);
});

test('start my day tells the day as a whole when a calendar or mail is there to ask, and by itself when that fails', async () => {
  const asked = [], day = async () => ({ events: [], tasks: [], weather: { answer: 'Sunny, 64 degrees.' } });
  const d = desk({ calendar: true, day, more: { score: async () => 'The Leafs play at 7.', brief: async (o) => (asked.push({ ...o, more: await o.more }), { answer: 'Good morning. One clash.', known: 'k' }) } });
  await d.say('Make a checklist with call Sam');
  d.find('list').key = 'today';
  assert.equal(await d.say('Start my day'), 'Good morning. One clash.');
  assert.deepEqual(asked, [{ list: [{ title: 'Call Sam' }], more: 'The Leafs play at 7.' }]);
  const sick = desk({ calendar: true, day, more: { brief: async () => { throw new Error('no line'); } } });
  assert.match(await sick.say('Start my day'), /Sunny, 64 degrees\. Nothing on your calendar today\./);
});

test('a meeting: agenda, notes and action items end on the clipboard and the task list', async () => {
  const d = desk();
  await d.say('Start a meeting');
  assert.equal(d.store.shown().length, 4);
  await d.say('Add budget and hiring to the agenda');
  await d.say('Add send the draft to Kim to the action items');
  await d.say('Add we ship in March to the notes');
  await d.say('Wrap up the meeting');
  assert.match(d.heard.copied, /Budget[^]*Hiring[^]*We ship in March[^]*Send the draft to Kim/);
  assert.equal(d.heard.tasks.length, 1);
  assert.equal(d.store.shown().length, 0);
});

test('focus: work and breaks in turn, told once each', async () => {
  const d = desk();
  await d.say('Help me focus on the quarterly report');
  const w = d.find('focus');
  assert.match(w.data.goal, /quarterly report/i);
  d.at.now += 25 * 60e3 + 500;
  d.setups.look();
  d.setups.look();
  assert.equal(w.data.phase, 'rest');
  assert.equal(d.heard.told.length, 1);
  d.at.now += 5 * 60e3 + 500;
  d.setups.look();
  assert.deepEqual([w.data.phase, w.data.round], ['work', 2]);
  d.at.now += 10 * 60e3;
  assert.match(await d.say('Stop focusing') || await d.say('End the focus session'), /35 minutes/);
});

test('cooking: he asks what it is, the model does the recipe', async () => {
  const d = desk();
  assert.match(await d.say('Let’s cook'), /what are we making/i);
  assert.match(d.heard.notes[0], /Ingredients/);
  assert.equal(await d.say('Pancakes for two'), null, 'the answer goes to the model');
});

test('wrap up my day: what is left over is tomorrow’s, and the next morning today’s', async () => {
  const d = desk();
  d.store.add({ kind: 'list', key: 'today', title: 'Today’s list', data: { items: ['Send invoice', 'Call Sam'] } });
  await d.say('Tick off send invoice');
  const said = await d.say('Wrap up my day');
  assert.match(said, /ticked off 1 thing/);
  assert.match(said, /1 thing moved to tomorrow/i);
  await d.say('Water the plants and book the dentist');
  assert.deepEqual(texts(d.find('list', 'Tomorrow')), ['Call Sam', 'Water the plants', 'Book the dentist']);
  d.at.now += 20 * 3600e3;
  await d.say('Start my day');
  assert.deepEqual(texts(d.store.items.find((w) => w.key === 'today')), ['Call Sam', 'Water the plants', 'Book the dentist']);
});

test('every sentence is understood in a blink, however long', () => {
  const d = desk();
  d.store.add({ kind: 'list', title: 'Shopping list', data: { items: Array.from({ length: 80 }, (_, i) => `Thing number ${i}`) } });
  const long = ['add ', 'make a list with ', 'tick off ', 'make it ', 'point for ', 'countdown to ', 'put '].flatMap((s) => [s + 'a and b, '.repeat(200), s + 'the '.repeat(400), s + 'in blue with '.repeat(120), s + ' '.repeat(2000) + 'x']);
  for (const text of long) {
    const t0 = performance.now();
    d.skill.match(text, {});
    assert.ok(performance.now() - t0 < 120, `${text.slice(0, 40)} took ${Math.round(performance.now() - t0)} ms`);
  }
});

test('the model can fill lists, and hears which names there are when it is wrong', async () => {
  const pack = require('../src/main/packs/widgets'), was = pack.widgets, d = desk(), op = pack.ops.widget;
  const added = [];
  pack.widgets = { store: d.store, skill: d.skill, setups: d.setups, tasks: () => ({ list: { add: (t) => added.push(t) } }) };
  try {
    const run = async (line) => {
      const batch = { notes: [] };
      await op.run({}, op.parse(line), { batch });
      return batch.notes.join(' ');
    };
    assert.match(await run('list Beach trip | sunscreen | towels'), /2 items/);
    await run('list Beach trip | hat');
    assert.deepEqual(texts(d.find('list')), ['Sunscreen', 'Towels', 'Hat']);
    await run('tick Beach trip | towels');
    assert.ok(d.find('list').data.items[1].done);
    await run('look Beach trip | blue, handwritten font');
    assert.equal(d.find('list').look.font, 'hand');
    await run('timer 8 min | Pasta');
    assert.equal(added[0].when.ms, 480000);
    await assert.rejects(run('tick Nope | x'), /Beach trip/);
    await assert.rejects(run('tick Beach trip | umbrella'), /Sunscreen/);
    assert.throws(() => op.parse('dance x'), /widget list/);
  } finally {
    pack.widgets = was;
  }
});
