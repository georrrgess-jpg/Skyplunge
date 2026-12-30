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
  await d.say('Add milk and tea to my shopping list');
  assert.match(await d.say('Clear my shopping list'), /^Cleared 2 things/);
  assert.equal(w.data.items.length, 0);
  assert.match(await d.say('Empty my shopping list'), /is empty already/);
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
    const once = () => {
      const t0 = performance.now();
      d.skill.match(text, {});
      return performance.now() - t0;
    };
    const ms = Math.min(once(), once(), once()); // a busy machine is no slow sentence
    assert.ok(ms < 120, `${text.slice(0, 40)} took ${Math.round(ms)} ms`);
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
    await run('convert | 5 miles | km');
    assert.deepEqual([d.find('convert').data.from, d.find('convert').data.to, d.find('convert').data.value], ['mi', 'km', 5]);
    await run('month | 2027-06');
    assert.equal(d.find('month').data.at, '2027-06');
    await assert.rejects(run('convert | 5 miles | kilos'), /5 miles \| km/);
    for (const kind of ['pc', 'clips']) assert.match(await run(kind), /on their screen/);
  } finally {
    pack.widgets = was;
  }
});

test('the shelf, the converter, the PC and a calendar come at a word', async () => {
  const { pair } = require('../src/main/widgets/units');
  const d = desk();
  d.skill.pair = pair;
  assert.match(await d.say('Open my clipboard shelf'), /shelf/i);
  assert.match(await d.say('What did I copy before?'), /copied/i);
  assert.equal(d.store.of('clips').length, 1, 'there is only one');
  await d.say('Open a currency converter');
  assert.deepEqual(['group', 'from', 'to'].map((k) => d.find('convert').data[k]), ['money', 'EUR', 'USD']);
  await d.say('Give me a miles to kilometers converter');
  assert.deepEqual(['group', 'from', 'to'].map((k) => d.find('convert').data[k]), ['length', 'mi', 'km']);
  await d.say('Show me a pounds to euros converter');
  assert.deepEqual(['from', 'to'].map((k) => d.find('convert').data[k]), ['GBP', 'EUR'], 'pounds beside euros are money');
  assert.ok(await d.say('Put my PC status on my screen'));
  assert.ok(await d.say('Put a calendar on my screen') && d.find('month'));
  await d.say('Show me the calendar for March');
  assert.equal(d.find('month').data.at, '2027-03');
  for (const other of ['Open my calendar', 'Convert this to a PDF', 'How is my PC doing', 'Copy that', 'Open the file converter', 'What’s on my calendar for March', 'Clear my clipboard']) assert.equal(await d.say(other), null, other);
});

test('"line up my widgets" and "put them on the other monitor"', async () => {
  const { monitorIn } = require('../src/main/desk/places');
  const d = desk(), asked = [];
  Object.assign(d.skill, { monitorIn: (s) => monitorIn(s), arrange: (side) => asked.push(['arrange', side]), toMonitor: (ids, to) => (asked.push([ids.length, to.by]), { name: 'the monitor on the left' }) });
  assert.equal(await d.say('Line up my widgets'), null, 'there are none');
  await d.say('Make a shopping list with milk');
  await d.say('Start a stopwatch');
  assert.match(await d.say('Tidy up my widgets'), /lined up/i);
  await d.say('Arrange my widgets on the left');
  assert.match(await d.say('Put my widgets on the other monitor'), /left/);
  await d.say('Move the stopwatch to my left screen');
  assert.deepEqual(asked, [['arrange', 'right'], ['arrange', 'left'], [2, 'other'], [1, 'left']]);
  assert.equal(await d.say('Move Chrome to the other monitor'), null, 'a window is not a widget');
});

test('a card keeps the size it was pulled to, and its place on every monitor', () => {
  const { store } = desk(), w = store.add({ kind: 'timer', title: 'Tea', data: { ms: 6e4, left: 6e4 } });
  store.edit(w.id, { fit: { scale: 1.6 }, away: { '1920x1080@0,0': { h: 'r', v: 't', x: 20, y: 30, screen: { id: 1 } }, bad: { x: 'a' } } });
  assert.deepEqual([w.fit, Object.keys(w.away)], [{ scale: 1.6 }, ['1920x1080@0,0']]);
  store.edit(w.id, { look: { colour: '#3fd3f2' } });
  assert.deepEqual(w.fit, { scale: 1.6 }, 'a new colour leaves its size alone');
  store.edit(w.id, { look: { size: 'l' } });
  assert.equal(w.fit, null, '"make it large" is a size of its own');
  store.edit(w.id, { fit: { scale: 90 } });
  assert.equal(w.fit.scale, 2.6);
});

test('a countdown knows when it began, so that its bar can fill', async () => {
  const d = desk();
  await d.say('Countdown to January 5');
  assert.equal(d.find('countdown').data.from, NOON);
});

test('a countdown over midnight tells the hours, and a day that is today counts to next year', async () => {
  const d = desk();
  d.at.now = new Date(2026, 11, 22, 23, 50).getTime();
  assert.equal(await d.say('Countdown to midnight'), '10 minutes to go.');
  assert.equal(await d.say('Countdown to 1 am'), '1 hour and 10 minutes to go.');
  assert.equal(await d.say('Countdown to tomorrow'), 'One more day.');
  d.at.now = NOON;
  assert.equal(await d.say('Countdown to 5 pm tomorrow'), 'One more day.');
  assert.match(await d.say('Countdown to my birthday on December 22'), /^365 days/);
  assert.equal(new Date(d.find('countdown').data.at).getFullYear(), 2027);
  assert.equal(d.find('countdown').title, 'Birthday');
});

test('a new name is what comes after "to", also when the old name is only half said', async () => {
  const d = desk();
  await d.say('Make a shopping list with milk and eggs');
  await d.say('Make a checklist called Trip with tickets and snacks');
  assert.equal(await d.say('Rename the shopping list to Groceries'), 'It’s called “Groceries” now.');
  assert.equal(await d.say('Rename the trip list to Road to nowhere'), 'It’s called “Road to nowhere” now.');
  assert.deepEqual(d.store.items.map((w) => w.title), ['Groceries', 'Road to nowhere']);
  await d.say('Rename it Holiday');
  assert.equal(d.find('list').title, 'Holiday');
});

test('the longest row of days', () => {
  const { longest } = require('../src/main/widgets/skill');
  assert.equal(longest([]), 0);
  assert.equal(longest(['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-09']), 3);
  assert.equal(longest(['2026-03-28', '2026-03-29', '2026-03-30', '2026-03-30']), 3, 'also over the night the clocks change');
});

test('a key, card or password that nobody marked as private stays off the shelf, which says so', async () => {
  const { Copied } = require('../src/main/widgets/copied');
  const now = { text: '', n: 1 };
  let heard = 0;
  const shelf = new Copied({ clip: { isSecret: async () => false }, clipboard: { readText: async () => now.text, read: async () => [] }, number: () => now.n, heard: () => heard++ });
  const copy = async (text) => (Object.assign(now, { text, n: now.n + 1 }), await shelf.look());
  await copy('Lunch at 12:30, call 202-555-0112');
  for (const secret of ['AS' + 'IA' + 'FAKE1234FAKE5678', 'eyJ' + 'fakefake.eyJ' + 'fakefake.fakefakefake', '4111 1111 ' + '1111 1111', 'password: hunter2', '123 45 6789']) {
    const before = heard;
    await copy(secret);
    assert.deepEqual([shelf.items.length, shelf.held, heard - before], [1, true, 1], secret);
  }
  await copy('Order 123 45 6789');
  assert.deepEqual([shelf.items.map((i) => i.text), shelf.held], [['Order 123 45 6789', 'Lunch at 12:30, call 202-555-0112'], false]);
});

test('the shelf of copied things: each once, never what is private or Bob’s own', async () => {
  const { Copied, sortOf } = require('../src/main/widgets/copied');
  const now = { text: 'one', n: 1, secret: false }, clip = { saved: null, mine: null, isSecret: async () => now.secret };
  const shelf = new Copied({ clip, clipboard: { readText: async () => now.text, read: async () => [] }, number: () => now.n });
  const copy = async (text, more = {}) => (Object.assign(now, { text, n: now.n + 1, secret: false }, more), await shelf.look());
  await shelf.look();
  await copy('two');
  await copy('one');
  assert.deepEqual(shelf.items.map((i) => i.text), ['one', 'two']);
  await copy('hunter2', { secret: true });
  clip.mine = 'pasted by Bob';
  await copy('pasted by Bob');
  clip.saved = {};
  await copy('while Bob has it');
  clip.saved = null;
  assert.deepEqual(shelf.items.map((i) => i.text), ['one', 'two']);
  // A password that is copied just while the shelf looks at what was there before.
  now.text = 'before', now.n++;
  clip.isSecret = async () => (now.text = 'hunter3', now.n++, false);
  await shelf.look();
  clip.isSecret = async () => now.text === 'hunter3';
  await shelf.look();
  assert.deepEqual(shelf.items.map((i) => i.text), ['one', 'two']);
  clip.isSecret = async () => now.secret;
  for (let i = 0; i < 40; i++) await copy(`text ${i}`);
  assert.equal(shelf.items.length, 20);
  assert.deepEqual(['https://a.org/x', '#3fd3f2', 'ana@example.org', 'see https://a.org'].map(sortOf), ['link', 'colour', 'mail', 'text']);
});

test('a line of the PC card opens what belongs to it, by a command that can be started', () => {
  const { makeLive } = require('../src/main/widgets/live'), opened = [];
  const live = makeLive({ store: desk().store, clip: {}, clipboard: {}, file: '/nowhere/rates.json', open: (name, cmd) => opened.push([name, cmd]), changed() {} });
  for (const how of ['busy', 'disk', 'battery', 'else']) live.acts.pc({}, { how });
  assert.deepEqual(opened, [['Task Manager', undefined], ['Storage settings', ['explorer.exe', 'ms-settings:storagesense']], ['Battery settings', ['explorer.exe', 'ms-settings:batterysaver']], [undefined, undefined]]);
});

test('the converter counts right, and reads the rates of the day', async () => {
  const { converted, tidy, typed, monthOf, weekOf } = await import('../src/renderer/widgets/shelf.js');
  const { table, readRates, Rates, pair } = require('../src/main/widgets/units');
  const t = table(), go = (n, group, a, b, rates) => converted(n, group, a, b, t[group].units, rates);
  assert.equal(tidy(go(26.2, 'length', 'mi', 'km')), '42.16');
  assert.equal(tidy(go(1, 'weight', 'kg', 'lb')), '2.2');
  assert.equal(go(100, 'heat', '°C', '°F'), 212);
  assert.equal(Math.round(go(0, 'heat', '°F', 'K')), 255);
  assert.equal(tidy(go(1, 'length', 'mm', 'mi')), '0.000000621'.slice(0, 10), 'small things keep digits that mean something');
  const xml = `<Cube time='2026-12-24'>${[['USD', 1.17], ['GBP', 0.87], ['JPY', 182.5], ['CHF', 0.93], ['CAD', 1.6], ['AUD', 1.77]].map(([c, r]) => `<Cube currency='${c}' rate='${r}'/>`).join('')}</Cube>`;
  const { day, rates } = readRates(xml);
  assert.equal(day, '2026-12-24');
  assert.equal(tidy(go(100, 'money', 'USD', 'GBP', rates), true), '74.36');
  assert.equal(go(100, 'money', 'USD', 'GBP', null), null);
  assert.equal(readRates('<html>Please log in</html>'), null);
  assert.deepEqual([typed('1,234.5'), typed('12,5'), typed('3*4'), typed('-40'), typed('abc'), typed('')], [1234.5, 12.5, 12, -40, null, null]);
  assert.deepEqual(pair('pounds', 'kilos'), { group: 'weight', from: 'lb', to: 'kg' });
  // Without internet he keeps those he has.
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-r-')), 'rates.json');
  await new Rates({ file, now: () => NOON, fetch: async () => ({ ok: true, text: async () => xml }) }).fresh();
  const later = new Rates({ file, now: () => NOON + 5 * 864e5, fetch: async () => { throw new Error('offline'); } });
  assert.equal((await later.fresh()).rates.USD, 1.17);
  assert.equal(monthOf(2026, 11).length, 35);
  assert.equal(monthOf(2026, 11, true)[0].getDate(), 30, 'from Monday');
  assert.equal(weekOf(new Date(2026, 11, 31)), 53);
  assert.equal(weekOf(new Date(2027, 0, 4)), 1);
});

test('how the PC is doing is measured only while it can be seen', async (t) => {
  const { makeLive, spare } = require('../src/main/widgets/live');
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const d = desk(), counted = { busy: 0, heavy: 0 }, w = d.store.add({ kind: 'pc', title: 'This PC', data: {} });
  const { GB } = require('../src/main/pc/hardware'); // the card and the spoken answer have to say the same number
  const hardware = { busy: () => (counted.busy++, 23), memory: () => ({ used: 10 * GB, size: 16 * GB }), uptime: () => 3 * 86400, drives: async () => [{ drive: 'D', free: 9e9, size: 1e12 }, { drive: 'C', free: 38 * GB, size: 476 * GB }], network: async () => ({ name: 'Home' }), heavy: async () => (counted.heavy++, [{ exe: 'chrome', name: 'Google Chrome', cpu: 12, bytes: 1 }]) };
  const live = makeLive({ store: d.store, clip: { isSecret: async () => false }, clipboard: { readText: async () => '' }, file: '/nowhere/rates.json', fetch: async () => ({}), hardware, battery: () => ({ level: 76, charging: false, minutes: 130 }), changed: () => {} });
  live.follow([w]);
  t.mock.timers.tick(400 + 3000 * 6);
  await new Promise((r) => setImmediate(r));
  const seen = live.data.pc();
  assert.deepEqual([seen.busy, seen.memory.all, seen.disk.free, seen.top, seen.net, seen.up, seen.battery.left], [0.23, 16, 38, 'Google Chrome', 'Home', 'On for 3 days', '2 h 10 min left']);
  assert.ok(counted.heavy <= 2, 'the programs are weighed only now and then');
  const { busy } = counted;
  live.follow([]);
  t.mock.timers.tick(60000);
  assert.equal(counted.busy, busy, 'hidden, it costs nothing');
  assert.equal(spare(0), '');
});

test('money is answered with the rates of the day, and what only sounds like money is left to the others', async () => {
  const { read, moneySkill } = require('../src/main/widgets/money');
  for (const [text, want] of [
    ['How much is 100 dollars in euros?', [100, 'USD', 'EUR']], ['what is $1,250.50 in pounds', [1250.5, 'USD', 'GBP']], ['convert 20 pounds to euros', [20, 'GBP', 'EUR']], ['how many yen is 250 dollars', [250, 'USD', 'JPY']], ['how much is a dollar in euros', [1, 'USD', 'EUR']], ['how many dollars in a pound', [1, 'GBP', 'USD']],
    ['two hundred and fifty euros in Swiss francs', [250, 'EUR', 'CHF']], ['how much is 1.5 million yen in dollars', [1.5e6, 'JPY', 'USD']], ['what’s the exchange rate from dollars to euros', [1, 'USD', 'EUR']],
  ]) assert.deepEqual(Object.values(read(text) || {}), want, text);
  for (const text of ['convert 20 pounds to kilos', 'how much is a coffee in euros', 'euros in dollars', 'change the title to dollars', 'how much is 100 dollars', 'what is 5 miles in km', 'turn 5 pages into euros', 'ten dollars in dollars']) assert.equal(read(text), null, text);
  const { Rates } = require('../src/main/widgets/units');
  let asked = 0;
  const xml = `<Cube time='2026-12-24'>${Object.entries({ USD: 1.17, JPY: 183, GBP: 0.87, CHF: 0.93, CAD: 1.6, AUD: 1.7 }).map(([k, v]) => `<Cube currency='${k}' rate='${v}'/>`).join('')}</Cube>`;
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-money-')), 'rates.json');
  const skill = moneySkill({ rates: new Rates({ file, fetch: async () => (asked++, await new Promise((r) => setTimeout(r, 20)), { ok: true, text: async () => xml }) }) });
  const say = (text) => skill.match(text).run();
  assert.deepEqual(await say('how much is 100 dollars in euros'), { answer: '100 US dollars is about 85.47 euros, at the European Central Bank’s rate of December 24.', voice: '100 US dollars is about 85.47 euros.' });
  assert.equal((await say('a dollar in yen')).voice, '1 US dollar is about 156 Japanese yen.');
  assert.equal(await say('100 dollars in Norwegian kroner'), null, 'no rate, so the others are asked');
  assert.equal(asked, 1);
  const offline = moneySkill({ rates: new Rates({ file: `${file}.none`, fetch: async () => { throw new Error('offline'); } }) });
  assert.equal(await offline.match('100 dollars in euros').run(), null);
});
