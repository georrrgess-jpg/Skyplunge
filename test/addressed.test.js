'use strict';
// Is he spoken to? What speaks for it and against it, what he shows when he is in doubt, and what he learns from being told.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { everyone } = require('./all-parts');
const { judge, Habits } = require('../src/main/addressed');
const { NOT_YOU, YES_YOU } = require('../src/main/talk/for-him');

const HARD = 'Can you grab the milk on your way home?'; // could be for anybody, by its words
const at = (text, scene = {}, o) => judge(text, { bob: 'awake', quiet: 60e3, ...scene }, o);

test('the same words weigh differently in another moment', () => {
  const pairs = [ // what speaks for him, and the same without it or with something against it
    ['The green ones.', { bob: 'asked', question: 'Which one do you mean?', quiet: 2000 }, { quiet: 600e3 }],
    ['Yes.', { bob: 'yes', question: 'Shall I send it?', quiet: 2000 }, { quiet: 600e3 }],
    ['And what about tomorrow?', { quiet: 2000, his: 'It will rain today.' }, { quiet: 600e3, room: 3000, others: 'Did they say when they are coming?' }],
    ['Turn it down a bit.', { sound: 'music' }, { call: true, room: 3000, others: 'The neighbours have complained.' }],
    ['What do you think?', { quiet: 3000 }, { call: true }],
  ];
  for (const [text, his, not] of pairs) assert.ok(at(text, his).chance > at(text, not).chance + 0.1, `${text} ${at(text, his).chance} ${at(text, not).chance}`);
});

test('what is plainly for him, he does; what is plainly for others, he leaves', () => {
  for (const t of ['Set a timer for ten minutes.', 'Open my documents.', 'Bob, what time is it?', 'Make the title bigger.', 'Bob', 'I was asking Bob, not you. Bob, how long does rice take?', 'Evening Bob. Show me my mail.']) assert.equal(at(t).act, 'do', t);
  for (const t of ['She told me they had been married for twenty years.', 'Mum, where are my shoes?', 'Good evening and welcome to the six o’clock news.']) assert.equal(at(t, { room: 8000, others: 'And now the weather.' }).act, 'leave', t);
  for (const t of ['My brother Bob is coming over for dinner tonight.', 'I saw Bob. He looked tired.']) assert.notEqual(at(t).act, 'do', `about another Bob: ${t}`);
});

test('right after his answer the talk simply goes on', () => {
  const talks = [
    ['What do you think of the sea?', 'I like it a lot.', ['And of mountains?', 'What do you think of mountains then?', 'Why?', 'Have you ever seen it?', 'Would you live there?', 'Tell me more.', 'I like it too.', 'What else?']],
    ['How tall is the Eiffel Tower?', '330 metres.', ['And how old is it?', 'Who built it?', 'Is that taller than the Shard?', 'Can you book me a ticket?', 'Where is it again?', 'Are you sure?']],
    ['Move the lamp to the left.', 'Done.', ['A bit more.', 'Is it straight now?', 'No, too far.', 'Does that look right to you?', 'Now the chair.']],
  ];
  assert.equal(at('Bring them back.', { quiet: 3000, his: 'Forgotten. Say “bring them back” if that was too much.', grasp: { skill: true, known: true } }).act, 'do', 'words that he has told them to say');
  assert.notEqual(at('Honey, can you get the door?', { quiet: 7000, theirs: talks[0][0], his: talks[0][1] }).act, 'do', 'said to somebody else');
  for (const quiet of [2000, 8000, 20e3]) for (const [theirs, his, more] of talks) for (const text of more) assert.equal(at(text, { quiet, theirs, his }).act, 'do', `${text} after ${quiet} ms`);
});

test('what may be for him is never met with silence once his name was said, he has asked, is at work, or they have just talked', () => {
  const odd = 'The green ones over there.';
  for (const scene of [{ bob: 'asked', question: 'Which file?', quiet: 9000 }, { bob: 'works', job: 'Write a letter', quiet: 60e3 }, { bob: 'yes', question: 'Shall I send it?', quiet: 9000 }, { quiet: 5000, his: 'Here you are.' }]) assert.notEqual(at(odd, scene).act, 'leave', JSON.stringify(scene));
  assert.notEqual(at('Bob, the green ones over there.', { call: true, room: 3000, others: 'Which ones?' }).act, 'leave');
  assert.notEqual(at('Hang on, Mum. Open my calendar for me, please.', { call: true, room: 5000, others: 'When could you come?' }).act, 'leave', 'the second half is for him');
  assert.equal(at('Here is what I found about', { bob: 'talks', quiet: 0, his: 'Here is what I found about lemons.' }).act, 'leave', 'his own voice');
});

test('a question that begins like the one he has just answered goes on with it', () => {
  const text = 'What do you think of mountains then?', theirs = 'What do you think of the sea?';
  assert.equal(at(text, { quiet: 2000, theirs, his: 'I like it a lot.' }).act, 'do');
  assert.notEqual(at(text, { quiet: 600e3, theirs }).act, 'do', 'but not ten minutes later');
});

test('one wrong guess does not lead to the next: how sure he was that others spoke counts', () => {
  const text = 'Set the width to one thousand two hundred and eighty.', others = { room: 3000, others: 'Set a timer for one hour.' };
  assert.ok(at(text, { ...others, roomSure: 0.1 }).chance > at(text, { ...others, roomSure: 1 }).chance);
});

test('habits: a dozen numbers that lean a little, never a word, and none of it is left after forgetting', () => {
  const written = [], h = new Habits('x', { read: () => 'nothing yet', write: (f, t) => written.push(t) });
  const before = at(HARD, { quiet: 5000 });
  for (let i = 0; i < 6; i++) h.learn(at(HARD, { quiet: 5000 }, { habits: h.by }), false);
  const after = at(HARD, { quiet: 5000 }, { habits: h.by });
  assert.ok(after.chance < before.chance, `${before.chance} then ${after.chance}`);
  assert.equal(at('Bob, set a timer for ten minutes.', {}, { habits: h.by }).act, 'do', 'by his name he is always there');
  for (let i = 0; i < 400; i++) h.learn(at(HARD, { quiet: 5000 }), false);
  assert.ok(Object.values(h.by).every((v) => Math.abs(v) <= 1.6), JSON.stringify(h.by));
  assert.equal(at('Open my documents.', {}, { habits: h.by }).act === 'leave', false, 'and nobody can teach him to be deaf');
  for (const t of written) assert.doesNotMatch(String(t), /milk|home/);
  h.forget();
  assert.deepEqual([h.by, h.times], [{}, 0]);
});

test('how it is said that he was meant, or was not', () => {
  for (const t of ['I wasn’t talking to you', 'I wasn’t talking to you, Bob.', 'Not you.', 'That wasn’t for you.', 'I was talking to Priya', 'Sorry, I didn’t mean you.', 'Not talking to you, Bob']) assert.match(t.replace(/’/g, "'"), NOT_YOU, t);
  for (const t of ['Yes, you.', 'Yes you', 'I meant you.', 'Yeah, I was talking to you', 'You, Bob.', 'That was for you']) assert.match(t.replace(/’/g, "'"), YES_YOU, t);
  for (const t of ['I was talking to you about the garden and the roof', 'Not you again, printer', 'You are funny', 'I was talking to the bank about the loan yesterday']) assert.doesNotMatch(t, NOT_YOU, t);
});

/** Bob on a pretend PC, and somebody who says something that could be for him or for another. */
function room(t) {
  const r = rig(t), shown = [];
  r.talk.on('maybe', (m) => shown.push(m && m.text));
  return { ...r, shown, ears: r.talk.ears };
}
const DOUBT = 'What do you think about the blue ones?';

test('in doubt he shows it without a sound; one word goes on with it', async (t) => {
  const r = room(t);
  await r.talk.start();
  r.ears.found = at(DOUBT);
  r.ears.show(DOUBT, () => r.talk.submit('the blue ones'));
  assert.deepEqual(r.shown, [DOUBT]);
  assert.match(r.maybes.at(-1), /was that for me\?$/);
  assert.equal(r.spoken.length, 0, 'he does not barge in');
  assert.equal(r.requests.length, 0, 'and it costs nothing');
  r.script.push({ text: 'done Fine.\n' });
  r.say('Yes.');
  await r.answered?.();
  await sleep(30);
  await r.idle();
  assert.equal(r.shown.at(-1), null);
  assert.equal(r.requests.length, 1);
  assert.equal(r.ears.habits.times, 1);
});

test('a no, a click on No, or nothing at all: it goes away', async (t) => {
  const r = room(t);
  await r.talk.start();
  for (const no of [() => r.say('No.'), () => r.ears.no(), () => r.say('I wasn’t talking to you.')]) {
    let went = false;
    r.ears.show(DOUBT, () => (went = true));
    no();
    await sleep(20);
    assert.deepEqual([went, r.ears.open, r.shown.at(-1)], [false, null, null], String(no));
  }
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() });
  r.ears.show(DOUBT, () => assert.fail('nobody said yes'));
  t.mock.timers.tick(20e3);
  assert.equal(r.ears.open, null);
  assert.equal(r.requests.length, 0);
});

test('"I wasn’t talking to you" ends what came of it, and not the job from before', async (t) => {
  const r = room(t);
  await r.talk.start();
  r.script.push({ text: 'wait 9000\nclick 9 9 late\n' });
  r.say('Make the title of this bold.');
  for (let i = 0; i < 80 && !r.agent.running; i++) await sleep(5);
  assert.ok(r.agent.running);
  r.say('I wasn’t talking to you.');
  for (let i = 0; i < 80 && r.agent.running; i++) await sleep(5);
  assert.ok(!r.agent.running, 'what came of it stops');
  assert.match(r.captions.at(-1), /keep out of it/);
  assert.equal(r.ears.habits.times, 1);
});

test('said again, it was for him', async (t) => {
  const r = room(t), said = 'Well the blue ones then maybe';
  await r.talk.start();
  r.talk.lastTalk = Date.now() - 300e3;
  const first = r.ears.hear(said, {});
  if (first !== 'do') {
    r.ears.passed.found.chance = Math.max(r.ears.passed.found.chance, 0.2);
    assert.equal(r.ears.hear(said, {}), 'do');
  }
});

test('he rests: nothing of what was said or how it sounded is left', async (t) => {
  const r = room(t);
  await r.talk.start();
  r.ears.note('room', 'something private');
  r.ears.voices.push({ loud: -30, tone: 0 });
  r.ears.forget();
  assert.deepEqual([r.ears.lines, r.ears.voices, r.ears.last, r.ears.passed], [[], [], null, null]);
});

test('what the PC plays and who else has the microphone is looked at while somebody speaks, and only then', async (t) => {
  const b = await everyone(t), { ears } = b.ctx.parts, looks = [];
  if (!b.ctx.mixer) return; // nothing to look at on this computer
  const { mixer } = b.ctx, sees = (plays, listens = []) => (mixer.around = () => (looks.push(1), { plays, listens }));
  sees([]);
  await sleep(20);
  assert.equal(looks.length, 0);
  sees([{ exe: 'spotify', peak: 0.2 }]);
  b.talk.emit('hearing', true);
  await sleep(20);
  assert.equal(looks.length, 1);
  assert.deepEqual(b.talk.ears.room(), { sound: 'music', call: false, over: 1 });
  b.talk.emit('hearing', false);
  sees([{ exe: 'chrome', peak: 0.05 }], ['zoom']);
  ears.look();
  assert.equal(b.talk.ears.room().sound, 'video');
  assert.equal(b.talk.ears.room().call, true);
  sees([{ exe: 'chrome', peak: 0.0001 }], ['obs64']);
  ears.look();
  assert.deepEqual([b.talk.ears.room().sound, b.talk.ears.room().call], ['', false], 'silence is no video, and a recorder no call');
  mixer.around = () => { throw new Error('no sound card'); };
  ears.look();
  assert.deepEqual(b.talk.ears.room(), {});
});

test('what he learned can be seen and deleted, also by saying so', async (t) => {
  const b = await everyone(t), { ears } = b.ctx.parts, file = path.join(b.ctx.app.getPath('userData'), 'addressed.json');
  ears.habits.learn({ chance: 0.6, signs: { asks: 1, near: 1 } }, false);
  assert.equal(ears.list().length, 1);
  assert.ok(fs.existsSync(file));
  assert.doesNotMatch(fs.readFileSync(file, 'utf8').replace(/"[a-z*]+"/gi, ''), /[a-z]{4,}/i, 'numbers only');
  await b.route('forget what you learned about when I talk to you');
  await sleep(20);
  assert.equal(ears.list().length, 0);
  assert.ok(!fs.existsSync(file), 'really gone');
});

test('in a job he listens for the words of that job, whatever window is in front', async (t) => {
  const b = await everyone(t), { talk, agent } = b;
  b.input.windows = [{ id: 3, title: 'Holiday photos', exe: 'explorer', front: true }];
  assert.ok(!talk.hintNow().keywords.includes('pivot table'));
  Object.defineProperty(agent, 'running', { value: true, configurable: true });
  agent.goal = { words: () => 'add up the costs in Excel', text: 'add up the costs in Excel' };
  const { keywords } = talk.hintNow();
  assert.ok(keywords.includes('pivot table'), keywords.join());
  assert.ok(keywords.length <= 100);
});

test('a fifth of the moments written down for it, through the whole of him', { timeout: 90000 }, async () => {
  const { shared, read } = require('./addressed-bench'), out = await shared(read('addressed.jsonl').filter((_, i) => i % 5 === 0));
  const his = out.filter((r) => r.x.forHim), not = out.filter((r) => !r.x.forHim), n = (list, ...did) => list.filter((r) => did.includes(r.did)).length / list.length;
  assert.ok(n(not, 'acts') <= 0.06, `does what was not for him: ${n(not, 'acts')}`);
  assert.ok(n(not, 'acts', 'model') <= 0.2, `or asks the model about it: ${n(not, 'acts', 'model')}`);
  assert.ok(n(his, 'leaves') <= 0.1, `leaves what was: ${n(his, 'leaves')}`);
});
