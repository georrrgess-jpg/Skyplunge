'use strict';
// Everything that listens to the same sentence, and everything that counts the
// same money, put together as in the app: who gets what, and does it add up?
const test = require('node:test');
const assert = require('node:assert/strict');
const { whole, takers, sleep } = require('./whole');
const { everyone } = require('./all-parts');
const { event, scoreboard, service } = require('./live/board');
const { INSTRUCTIONS } = require('../src/main/prompt');
const { forPaint } = require('../src/main/art/paint-said');

const WORD = { id: 2, title: 'Letter - Word', exe: 'winword', front: true };
const CHROME = { id: 3, title: 'Inbox - Google Chrome', exe: 'chrome', front: false };
const at = (ms) => ({ type: 'at', at: Date.now() + ms });

async function ready(t, options) {
  const b = await whole(t, options);
  await b.talk.start();
  b.input.windows = [WORD, CHROME];
  return b;
}

/** A job that goes on until it is stopped. */
async function working(b, text = 'format the letter nicely') {
  b.script.push({ text: 'say On it.\n', ms: 60000 });
  b.talk.submit(text);
  await sleep(20);
  assert.ok(b.agent.running);
}

const BEFORE = {
  idle: async () => {},
  busy: working,
  /** He has just done something for which it took the model. */
  after: async (b) => {
    b.script.push({ text: 'key f5\nkey f6\ndone ok\n' });
    b.talk.submit('refresh both of the panels');
    await sleep(20);
    await b.idle();
  },
  /** He has just done something on the spot. */
  scrolled: (b) => b.talk.submit('scroll down'),
  rings: async (b) => b.runner.due(b.list.add({ title: 'Call Sam', when: at(0) }), Date.now()),
  'rings, busy': async (b) => {
    await working(b);
    b.runner.due(b.list.add({ title: 'Call Sam', when: at(0) }), Date.now());
  },
  /** A diagram on the board, which came just now. */
  board: async (b) => void (await b.board.show({ kind: 'diagram', title: 'Coffee order', svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>', source: 'diagram flow' })),
  'board, busy': async (b) => {
    await BEFORE.board(b);
    await working(b);
  },
  /** A list on the screen, which came just now. */
  list: async (b) => void (await b.talk.submit('make a shopping list with milk, eggs and bread')),
  approval: async (b) => {
    b.script.push({ text: 'confirm Send it?\nkey f5\n' });
    b.talk.submit('send the letter to Ana');
    await sleep(20);
    assert.ok(b.agent.approval);
  },
};

// What is said, and who takes it with nothing going on and while a job runs.
const TABLE = [
  // Stop comes before everything else.
  ['Stop.', 'stop', 'stop'], ['Never mind.', 'stop', 'stop'], ['Cancel that.', 'stop', 'stop'], ['Be quiet.', 'stop', 'stop'], ['Hold on.', 'stop', 'stop'],
  // The list, whatever else is going on.
  ['Remind me to call Sam at 3.', 'tasks', 'tasks'], ['In ten minutes, remind me to stretch.', 'tasks', 'tasks'], ['Set a timer for ten minutes.', 'tasks', 'tasks'],
  ['Add buy milk to my tasks.', 'tasks', 'tasks'], ['What’s on my list?', 'tasks', 'tasks'], ['What’s next on my list?', 'tasks', 'tasks'], ['Show my tasks.', 'tasks', 'tasks'],
  ['Delete the milk task.', 'tasks', 'tasks'], ['Mark milk as done.', 'tasks', 'tasks'], ['Every weekday at 9, check my email.', 'tasks', 'tasks'],
  // The widgets on the screen, which wait for nobody either.
  ['Make a shopping list with milk and eggs.', 'widgets', 'widgets'], ['Start a stopwatch.', 'widgets', 'widgets'], ['Start my day.', 'widgets', 'widgets'], ['Start a meeting.', 'widgets', 'widgets'], ['Help me focus on my report.', 'widgets', 'widgets'],
  ['Make a sticky note that says call Ana.', 'widgets', 'widgets'], ['Flip a coin.', 'widgets', 'widgets'], ['Track my water.', 'widgets', 'widgets'], ['Countdown to June 5.', 'widgets', 'widgets'], ['Keep score for Ana and Ben.', 'widgets', 'widgets'],
  ['Make me a packing list for a beach trip.', 'agent', 'agent'], ['Make a list of the ten largest cities in this document.', 'agent', 'agent'], ['Make a list in Word.', 'agent', 'agent'],
  // The jobs in hand.
  ['What are you doing?', 'question', 'jobs'], ['How far are you?', 'question', 'jobs'], ['What’s next?', 'question', 'jobs'], ['How’s it going?', 'quick', 'jobs'],
  ['Tell me when you’re done.', 'question', 'quick'], ['Remind me when you’re done.', 'agent', 'quick'], ['Forget what you learned.', 'jobs', 'jobs'],
  // Another job. When nothing runs any more, there is nothing to wait for.
  ['After that, open Spotify.', 'here', 'in line'], ['Then open Spotify.', 'here', 'in line'], ['Open Spotify after that.', 'here', 'in line'], ['Also open Spotify.', 'here', 'in line'],
  ['When you’re done, email Ana the summary.', 'agent', 'in line'], ['After that, remind me to call Sam.', 'tasks', 'in line'], ['After this, set a timer for five minutes.', 'tasks', 'in line'],
  ['In the background, research electric bikes.', 'alongside', 'alongside'], ['In the meantime, look up flights to Rome.', 'alongside', 'alongside'],
  // The books.
  ['How much have I spent today?', 'books', 'books'], ['How much are you costing me?', 'books', 'books'],
  // What can be done here. While a job has the mouse, only what needs none of it.
  ['Pause the music.', 'here', 'here'], ['Mute the sound.', 'here', 'here'], ['Turn the volume up.', 'here', 'here'], ['What time is it?', 'here', 'here'], ['What day is it?', 'here', 'here'],
  ['Scroll down.', 'here', 'agent'], ['Open Spotify.', 'here', 'between'], ['Switch to Word.', 'here', 'agent'], ['Undo that.', 'here', 'agent'], ['Take a screenshot.', 'here', 'weighed'], ['Go back.', 'here', 'agent'],
  // Pictures of things he draws himself; diagrams and what is on their screen are for the model.
  ['Draw a fox in the snow.', 'art', 'weighed'], ['Paint a sunset over the sea.', 'art', 'weighed'], ['Draw a flowchart of making tea.', 'agent', 'weighed'], ['Draw a circle around the save button.', 'agent', 'weighed'],
  ['Make a chart of these sales.', 'agent', 'agent'], ['Remind me to draw a fox.', 'tasks', 'tasks'], ['After that, draw a fox in the snow.', 'art', 'in line'],
  // Music: the player's buttons are instant commands, what is on needs no hands, and what only sounds like music goes on.
  ['Turn shuffle on.', 'here', 'here'], ['Repeat this song.', 'here', 'here'], ['Skip two songs.', 'here', 'here'], ['Shuffle this.', 'agent', 'agent'], ['What’s playing?', 'music', 'music'], ['Who sings this?', 'music', 'music'],
  ['Shuffle my gym playlist.', 'music', 'weighed'], ['Play my chill playlist on Spotify.', 'music', 'weighed'], ['Play Yellow by Coldplay.', 'music', 'weighed'], ['This is my gym playlist.', 'music', 'music'],
  ['Remind me to shuffle my playlist.', 'tasks', 'tasks'], ['After that, shuffle my gym playlist.', 'music', 'in line'],
  ['Shuffle the slides.', 'agent', 'weighed'], ['Play the video in this folder.', 'agent', 'agent'], ['Skip the meeting.', 'agent', 'agent'], ['Repeat the last paragraph.', 'agent', 'weighed'], ['Save this as my gym plan.', 'agent', 'agent'],
  // The quick lane.
  ['Hello Bob.', 'quick', 'quick'], ['Thanks.', 'quick', 'quick'], ['What is 12 times 9?', 'quick', 'quick'], ['What’s the weather?', 'quick', 'quick'],
  ['What is the capital of Portugal?', 'question', 'alongside'], ['Who wrote Hamlet?', 'question', 'alongside'],
  // All else takes the agent, also what only looks like something for the list, the line or the books.
  ['Summarize this page.', 'agent', 'agent'], ['Make it shorter.', 'agent', 'agent'], ['No, the blue one.', 'agent', 'agent'], ['Also mention the price.', 'agent', 'agent'], ['What does this error mean?', 'agent', 'alongside'],
  ['Add another row.', 'agent', 'agent'], ['Add a row to my table.', 'agent', 'agent'], ['Schedule a meeting with Ana at 3.', 'agent', 'weighed'], ['How much does it cost to fly to Rome?', 'agent', 'alongside'],
  ['Again.', 'agent', 'weighed'], ['Keep going.', 'agent', 'nobody'], ['Yes.', 'agent', 'nobody'], ['Okay.', 'agent', 'nobody'], ['Later.', 'agent', 'weighed'], ['Snooze.', 'agent', 'weighed'], ['How much did that cost?', 'agent', 'books'],
];

// Where it matters what came just before.
const MOMENTS = [
  ['after', 'Again.', 'again'], ['after', 'Three more times.', 'again'], ['after', 'Again but in blue.', 'agent'], ['after', 'Keep going.', 'agent'], ['after', 'How much did that cost?', 'books'],
  ['scrolled', 'Again.', 'here'], ['scrolled', 'Two more times.', 'here'], ['scrolled', 'Keep going.', 'here'], ['scrolled', 'How much did that cost?', 'books'],
  ['rings', 'Okay.', 'ringing'], ['rings', 'Later.', 'ringing'], ['rings', 'Remind me again in ten minutes.', 'ringing'], ['rings', 'Again.', 'agent'], ['rings', 'Open Spotify.', 'here'], ['rings', 'What’s on my list?', 'tasks'],
  ['rings, busy', 'Done.', 'ringing'], ['rings, busy', 'Snooze.', 'ringing'], ['rings, busy', 'Stop.', 'stop'], ['rings, busy', 'After that, open Spotify.', 'in line'], ['rings, busy', 'Make it shorter.', 'agent'],
  ['board', 'Close the diagram.', 'board'], ['board', 'Close it.', 'agent'], // it could be their document
  ['board', 'Save it.', 'board'], ['board', 'Copy the diagram.', 'board'], ['board', 'Make it bigger.', 'board'], ['board', 'Put it in my document.', 'board'],
  ['board', 'Open Spotify.', 'here'], ['board', 'Scroll down.', 'here'], ['board', 'Close this window.', 'here'], ['board', 'Save the document.', 'here'], ['board', 'Add buy milk to my tasks.', 'tasks'], ['board', 'Delete the milk task.', 'tasks'],
  ['board', 'Add a step for the milk.', 'agent'], ['board', 'Draw a fox in the snow.', 'art'], ['board', 'Stop.', 'stop'],
  ['board, busy', 'Close the diagram.', 'board'], ['board, busy', 'Make it shorter.', 'agent'], ['board, busy', 'How far are you?', 'jobs'],
  ['list', 'Tick off milk.', 'widgets'], ['list', 'Make it blue.', 'widgets'], ['list', 'Add butter to the shopping list.', 'widgets'], ['list', 'What’s left on the shopping list?', 'widgets'], ['list', 'Hide my widgets.', 'widgets'],
  ['list', 'Make it bold.', 'here'], ['list', 'Scroll down.', 'here'], ['list', 'Close this window.', 'here'], ['list', 'Undo that.', 'widgets'], ['list', 'Add buy milk to my tasks.', 'tasks'], ['list', 'Stop.', 'stop'], ['list', 'Set a timer for ten minutes.', 'tasks'],
  ['approval', 'Yes.', 'approval'], ['approval', 'No.', 'approval'], ['approval', 'Stop.', 'approval'], ['approval', 'Okay.', 'approval'], ['approval', 'Remind me to call Sam at 3.', 'weighed'], ['approval', 'Make it shorter.', 'agent'], ['approval', 'What about Paris?', 'weighed'],
];

test('one sentence, one taker: who gets what with nothing going on, during a job, and just after something', async (t) => {
  const all = [...TABLE.flatMap(([text, idle, busy]) => [['idle', text, idle], ['busy', text, busy]]), ...MOMENTS];
  // Each case boots an independent desktop. Bound concurrent fixtures and
  // release the shared Electron registrations as each case finishes.
  const check = async ([state, text, wanted]) => {
    const b = await ready(t);
    b.list.add({ title: 'Milk' });
    await BEFORE[state](b);
    const taker = takers(b);
    b.say(text);
    await sleep(60);
    const got = taker();
    b.talk.stopEverything();
    b.quit();
    return got !== wanted && `${state}: “${text}” went to ${got}, not ${wanted}`;
  };
  const wrong = [];
  for (let i = 0; i < all.length; i += 8) wrong.push(...await Promise.all(all.slice(i, i + 8).map(check)));
  assert.deepEqual(wrong.filter(Boolean), []);
});

test('the scores get what is about a game, and nothing that only sounds like it', { timeout: 60000 }, async (t) => {
  for (const busy of [false, true]) {
    const net = service({ 'basketball/nba/scoreboard': scoreboard([event({ home: 'suns', away: 'bucks', at: -3600e3, state: 'live', score: [78, 71] })]) });
    const b = await everyone(t, { busy, fetch: net.fetch });
    for (const text of ['What’s the score of the Suns game?', 'Who’s winning the Suns game?', 'How are the Suns doing?', 'Did the Suns win?', 'NBA scores', 'Hey Bob, what’s the score of the Bucks game?']) assert.equal((await b.route(text)).who, 'live', `${busy ? 'busy: ' : ''}${text}`);
    for (const text of ['What’s the score in the document?', 'Open the NBA website', 'Email the score to Sam', 'What is a good score on the SAT?', 'Write that the Suns won', 'Remind me to watch the Suns game at 8', 'How much is that in euros?', 'Convert the table to euros', 'Any news?', 'What’s the news from Dana?', 'What time is the meeting?', 'Who am I a fan of?', 'Close the score', 'Is the game on my calendar tomorrow?', 'Add the Suns game to my calendar']) assert.notEqual((await b.route(text)).who, 'live', `${busy ? 'busy: ' : ''}${text}`);
    b.talk.stopEverything();
    b.talk.end();
  }
});

test('of all the commands he does on the spot, none is taken by the list, the jobs, the books or the music', async (t) => {
  const b = await ready(t);
  for (const title of ['Milk', 'Call Sam']) b.list.add({ title });
  const said = ['tuned', 'held', 'fresh', 'everyday'].flatMap((f) => Object.values(require(`./corpus/${f}.json`)).flatMap((x) => (typeof x[0] === 'string' ? [x] : x)));
  const here = said.filter(([, want]) => want !== 'model' && !want.startsWith('='));
  assert.ok(here.length > 800, `${here.length} commands`);
  for (const running of [false, true]) {
    // While a job runs, "pause", "wait" and "keep going" are about that job.
    const his = (text) => running && ['pause', 'on'].includes(b.talk.during.sort(text)?.kind);
    // In Paint he draws by hand now: that is one wish, and no longer “open Paint” and the rest for the model.
    const drawn = (text) => /\bpaint\b.*\bdraw\b/i.test(text) && !!forPaint(text, {});
    const taken = here.filter(([text]) => !his(text) && !drawn(text) && b.talk.skills.some((s) => s.match(text, { running, wasAsked: false, spoken: true })));
    assert.deepEqual(taken.map(([text]) => text), []);
  }
});

test('“stop” silences a timer, leaves a reminder that is still to be done, and takes back his question', async (t) => {
  const b = await ready(t);
  const ring = (task) => (b.runner.due(b.list.add(task), Date.now()), b.list.items[0].id);
  ring({ title: 'Timer', when: { type: 'timer', ms: 1000, ends: Date.now(), left: null } });
  b.say('Stop.');
  assert.equal(b.runner.ringing().length, 0);
  const sam = ring({ title: 'Call Sam', when: at(0) });
  b.say('Stop.');
  assert.deepEqual([b.runner.ringing(), b.list.get(sam).done], [[sam], 0]);
  // With a job in hand it is the job that they mean.
  const second = ring({ title: 'Timer', when: { type: 'timer', ms: 1000, ends: Date.now(), left: null } });
  await working(b);
  b.say('Stop.');
  assert.ok(b.runner.ringing().includes(second));
  await b.idle();
  // What comes after "never mind" is no answer any more.
  await sleep(20);
  await b.talk.submit('remind me');
  assert.equal(b.captions.at(-1), 'What should I remind you about?');
  b.say('Never mind.');
  const n = b.list.items.length;
  await b.talk.submit('open Spotify');
  assert.equal(b.list.items.length, n);
  assert.equal(b.log.at(-1), 'launch spotify');
});

test('what one listener passes on still reaches the next, and later the agent', async (t) => {
  const b = await ready(t);
  b.list.add({ title: 'Call Sam' });
  const heard = [];
  b.talk.use({ order: 5, match: () => ({ run: async () => void heard.push('first') }) });
  b.talk.use({ order: 99, match: () => (heard.push('last'), null) });
  await b.talk.submit('what have I got to do about my reminders in this document');
  await b.idle();
  assert.deepEqual(heard, ['first', 'last']);
  assert.match(b.lastText(), /Their task list: \\"Call Sam/);
});

test('a job of the list waits in his real line, runs once, and is shown on the bar', async (t) => {
  const b = await ready(t);
  Object.assign(b.runner, { ANNOUNCE_MS: 100, LOOK_MS: 5 });
  const lines = [];
  b.talk.on('jobs', (j) => lines.push(j.items.map((x) => `${x.title}: ${x.state}`).join(', ')));
  const over = async () => {
    for (let i = 0; i < 1200 && (b.runner.current || b.runner.queue.length); i++) await sleep(5);
    assert.ok(!b.runner.current, 'over');
  };
  const daily = (title) => b.list.add({ title, prompt: title, when: { type: 'day', n: 1, times: [540], anchor: '2020-01-01' } });
  b.script.push({ text: 'wait 1\n', ms: 200 }, { text: 'done First is finished.\n' }, { text: 'done Two new messages.\n' });
  const first = b.talk.submit('sort out the budget sheet for me');
  await sleep(20);
  const mail = daily('Look at my email');
  b.runner.due(mail, Date.now());
  await sleep(30);
  assert.equal(lines.at(-1), 'Sort out the budget sheet: running, Look at my email: waiting');
  await first;
  await over();
  assert.deepEqual([mail.last.how, mail.last.text], ['done', 'Two new messages.']);
  assert.equal(b.requests.length, 3);
  // Taken out of the line on the bar, it does not run; stopped with all the others, it asks first.
  await working(b, 'tidy the budget sheet up for me');
  const news = daily('Read the news');
  b.runner.due(news, Date.now());
  await sleep(30);
  b.talk.dropJob(b.runner.line.id);
  b.agent.halt();
  await over();
  assert.equal(news.last.how, 'skipped');
  assert.equal(b.requests.length, 4);
});

test('what is done alongside counts towards the same limit, and is in the books', async (t) => {
  const b = await ready(t);
  // A thousand tokens in and a hundred out, at the ordinary speed, and one search.
  const usage = { input_tokens: 1000, output_tokens: 100 };
  const { create } = b.agent.socket;
  b.agent.socket.create = async (body, how) => {
    const r = await create(body, how);
    return how.aside ? { ...r, usage, output: [...r.output, { type: 'web_search_call' }] } : r;
  };
  const cents = () => Math.round(b.agent.spent * 1e5) / 1e3;
  const { cost } = b.agent.thrift;
  const each = cost.call(b.agent.thrift, 'gpt-6.1-terra', { usage }, 'default') * 100 + 1;
  b.chats.push('Electric bikes start at 900 dollars.\n\nMore of it.');
  await b.talk.submit('in the background, research electric bikes');
  await sleep(300);
  assert.equal(b.captions.at(-1), 'Electric bikes start at 900 dollars.');
  assert.ok(Math.abs(cents() - each) < 0.01, `${cents()} cents`);
  assert.equal(b.talk.cost, b.agent.spent);
  assert.deepEqual([b.books.last().bill.going, b.books.last().bill.searches], [false, 1], 'not something that was free');
  // A job's own research is part of what the job cost.
  const told = [];
  b.agent.on('spent', (s) => told.push(s));
  b.chats.push('Rome is 20 degrees.\n\nMore.');
  b.script.push({ text: 'aside Rome: find out about Rome\ngather\n' }, { text: 'done All in the letter.\n' });
  b.talk.submit('put something about Rome in the letter');
  await sleep(100);
  await b.idle();
  assert.equal(told.length, 1);
  assert.ok(told[0].usd * 100 > each, `${told[0].usd * 100} cents`);
  await b.talk.submit('how much did that cost');
  assert.match(b.captions.at(-1), /^That took 2 steps and cost about 1\.?\d* cents\.|^That took 2 steps and cost about a cent\./);
  // With the limit reached nothing more begins alongside.
  b.agent.limit = b.agent.spent;
  await b.talk.submit('in the background, research folding bikes');
  await sleep(50);
  assert.equal(b.talk.jobs.asides.at(-1).state, 'waiting');
});

test('a route that has proven itself costs nothing, and he says so', async (t) => {
  const b = await ready(t);
  const spent = () => b.agent.spent;
  b.agent.routines.ready = () => ({ text: 'refresh both of the panels', lines: ['key f5', 'key f6'], done: 'Both are fresh.', how: 'the way it went before' });
  await b.talk.submit('refresh both of the panels');
  await b.idle();
  assert.equal(b.captions.at(-1), 'Both are fresh.');
  assert.deepEqual([b.requests.length, spent()], [0, 0]);
  await b.talk.submit('how much did that cost');
  assert.match(b.captions.at(-1), /^Nothing\. I did that on this PC/);
});

test('what is rarely needed is only told when it applies, and the part that always goes along stays small', async (t) => {
  // 1.3.0 sent 12,724 characters every time, and knew nothing of tasks, repetition, diagrams or pictures.
  assert.ok(INSTRUCTIONS.length < 11600, `${INSTRUCTIONS.length} characters`);
  const RARE = { repeat: /The same thing many times: write/, more: /What they say while you work corrects the job/ };
  for (const re of Object.values(RARE)) assert.doesNotMatch(INSTRUCTIONS, re);
  for (const op of ['expect', 'if', 'each', 'repeat', 'aside', 'press #14', 'set', 'list', 'task']) assert.match(INSTRUCTIONS, new RegExp(`^${op} `, 'm'), `the model has to know of ${op}`);
  const b = await ready(t);
  const said = (i) => JSON.stringify(b.requests[i].input.filter((x) => x.role !== 'developer'));
  await b.talk.submit('make the title of this page bold');
  await b.idle();
  assert.doesNotMatch(said(0), RARE.repeat);
  await b.talk.submit('rename every file in this folder to its date');
  await b.idle();
  assert.match(said(1), RARE.repeat);
  await working(b);
  b.script.push({ text: 'later Trip: write to Ana about the trip\n' }, { text: 'done The letter is ready.\n' });
  b.say('Oh, and write to Ana about the trip.');
  for (let i = 0; i < 200 && b.requests.length < 4; i++) await sleep(5);
  await sleep(20);
  assert.match(said(3), RARE.more);
  assert.ok(b.talk.jobs.queue.concat(b.talk.jobs.current).some((j) => j?.title === 'Trip'), 'and it can put it in line');
  b.talk.stopEverything();
});
