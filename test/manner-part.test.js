'use strict';
// The choices that hold for good or for one program: on one sentence, off one sentence, seen and deleted with everything
// else that he keeps, and kept to in what he writes himself. The model is scripted.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { everyone } = require('./all-parts');
const { rig } = require('./rig');
const pack = require('../src/main/packs/manner');
const { notesFor } = require('../src/main/prompt');

async function set(t, kept = {}) {
  const b = await everyone(t), { settings } = b.ctx, own = { ...kept }, { get } = settings;
  settings.get = (k) => (Object.hasOwn(own, k) ? own[k] : get(k));
  settings.set = (o) => Object.assign(own, structuredClone(o));
  return { ...b, own, manner: b.parts.manner, say: (s) => b.route(s) };
}
const note = (text) => notesFor({ text }).find((n) => n.key === 'manner.js')?.text || '';

test('on one sentence, off one sentence, and told when asked', async (t) => {
  const b = await set(t), is = async (said, want, answer) => {
    const r = await b.say(said);
    assert.equal(r.who, 'manner', said);
    assert.match(r.said, answer, said);
    assert.deepEqual(b.own.manner, want, said);
  };
  assert.match((await b.say('How do you write my texts?')).said, /^Nothing is set\./);
  await is('From now on, write in British English', { always: { dialect: 'en-GB' }, programs: {} }, /^From now on, British English\. Say “stop that” to end it\.$/);
  await is('In Outlook, write professionally', { always: { dialect: 'en-GB' }, programs: { outlook: { level: 'professional' } } }, /^In Outlook, professional from now on\.$/);
  assert.equal((await b.say('How do you write?')).said, 'British English. In Outlook: professional.');
  assert.deepEqual(b.manner.inForce({ app: 'outlookweb' }), { choice: { level: 'professional', dialect: 'en-GB' }, from: { level: 'program', dialect: 'always' } });
  assert.deepEqual(b.manner.inForce({ app: 'word', said: { level: 'simple' } }).choice, { level: 'simple', dialect: 'en-GB' });
  assert.deepEqual(b.manner.inForce({ app: 'outlook', open: false }).choice, { dialect: 'en-GB' }, '“friendlier” is no wish for a level');
  assert.equal((await b.say('Stop that')).said, 'Done. Still set: British English.');
  assert.deepEqual(b.own.manner.programs, {});
  await is('Stop writing in British English', { always: {}, programs: {} }, /^Done\. Each text keeps its own level and dialect again\.$/);
  await is('No more Canadian English', { always: {}, programs: {} }, /^That isn’t set/);
  await is('Set my writing level to grade 8', { always: { level: 'grade-8' }, programs: {} }, /^From now on, grade 8\./);
  await is('Write normally again', { always: {}, programs: {} }, /^Done\./);
});

test('one dialect for each language, and a program of its own', async (t) => {
  const b = await set(t);
  await b.say('Always write in Canadian English');
  assert.match((await b.say('Always write in Canadian French')).said, /That is for French texts\./);
  assert.deepEqual(b.own.manner.always, { dialect: 'fr-CA', dialects: { en: 'en-CA', fr: 'fr-CA' } });
  assert.equal(b.manner.inForce({ tongue: 'en' }).choice.dialect, 'en-CA');
  assert.equal(b.manner.inForce({ tongue: 'fr' }).choice.dialect, 'fr-CA');
  assert.equal(b.manner.inForce({ tongue: 'de' }).choice.dialect, undefined);
  assert.equal(b.manner.finish('We will meet at the center of the town on Monday.'), 'We will meet at the centre of the town on Monday.');
  assert.equal(b.manner.finish('Wir treffen uns am Montag in der Straße.'), 'Wir treffen uns am Montag in der Straße.');
  const { goal } = b.agent, running = Object.getOwnPropertyDescriptor(b.agent, 'running');
  Object.assign(b.agent, { running: true, goal: { text: 'Type a letter live in American English' } });
  assert.equal(b.manner.finish('We will meet at the centre of the town on Monday.'), 'We will meet at the center of the town on Monday.', 'what was said for this one text goes first');
  Object.assign(b.agent, { goal });
  running ? Object.defineProperty(b.agent, 'running', running) : delete b.agent.running;
  await b.say('Stop writing in Canadian French');
  assert.deepEqual(b.own.manner.always, { dialect: 'en-CA' });
});

test('one program is normal again, and what was written there is never meant', async (t) => {
  const programs = { word: { level: 'grade-6' }, outlook: { level: 'professional' } }, b = await set(t, { manner: { always: { dialect: 'en-GB' }, programs } });
  for (const s of ['Forget everything I wrote in Word', 'Delete everything I have written in Word', 'Write normally in Excel', 'What do you remember about me']) assert.notEqual((await b.say(s)).who, 'manner', s);
  assert.deepEqual(b.own.manner.programs, programs);
  assert.equal((await b.say('What do you remember about how I write?')).said, 'British English. In Word: grade 6. In Outlook: professional.');
  assert.equal((await b.say('Write normally in Word again')).said, 'Done. Still set: British English. In Outlook: professional.');
  assert.equal((await b.say('Forget how I want texts to sound in Outlook')).said, 'Done. Still set: British English.');
  assert.deepEqual(b.own.manner, { always: { dialect: 'en-GB' }, programs: {} });
});

test('what is for one text, for something else, or to deceive, is not taken', async (t) => {
  const b = await set(t);
  for (const s of ['Make this grade 6 level', 'Put it in British English', 'Always speak British English', 'In Outlook, write a formal mail to Dana', 'Stop that', 'Go back to normal', 'Open Word', 'From now on write it so that my teacher thinks I wrote it in simple English'])
    assert.notEqual((await b.say(s)).who, 'manner', s);
  assert.equal(b.own.manner, undefined);
});

test('the setting holds keys and nothing else, whatever was in the file', async (t) => {
  const b = await set(t, { manner: { always: { dialect: 'en-GB', level: 'a secret', tone: 7, note: 'my text' }, programs: { outlook: { tone: 'formal' }, '<b>': { tone: 'formal' }, word: 'x' } } });
  assert.deepEqual(b.manner.inForce({ app: 'outlook' }).choice, { tone: 'formal', dialect: 'en-GB' });
  assert.deepEqual(Object.keys(b.manner.view().programs), ['outlook']);
  assert.equal(b.manner.set({ level: 'grade-99' }).always.level, undefined);
});

test('seen and deleted with everything else that he keeps, and brought back', async (t) => {
  const b = await set(t);
  await b.say('From now on, write in British English');
  const kept = b.parts.saved.kept().filter((x) => x.kind === 'manner');
  assert.deepEqual(kept.map((x) => x.name), ['how I write for you (British English)']);
  b.manner.drop('always');
  assert.deepEqual(b.own.manner.always, {});
  b.manner.restore();
  assert.deepEqual(b.own.manner.always, { dialect: 'en-GB' });
});

test('the model hears of it only when it writes something, and then in a line', async (t) => {
  const b = await set(t);
  for (const s of ['Write Tom an email that I am ill', 'Open my mail', 'Write a script that renames files', 'What does this letter say?', 'Write a text about British history']) assert.equal(note(s), '', s);
  assert.match(note('Write an email to Tom in British English that I am ill'), /^In British English: spelling, words, punctuation\.$/);
  assert.match(note('Draft a story for third graders'), /^For readers of grade 3: /);
  assert.match(note('Write a 500 word text about cats'), /^Settle one line per paragraph first/);
  b.manner.set({ dialect: 'en-AU', tone: 'friendly' });
  assert.equal(note('Write Tom an email that I am ill'), 'In Australian English: spelling, words, punctuation.\nWarm and friendly.');
  assert.equal(note('Open my mail'), '');
  b.manner.set({ dialect: null, tone: null });
});

test('what he has written himself is in the dialect, and a level that was missed is told without a request', async (t) => {
  const b = await rig(t), { manner } = pack;
  t.after(() => (pack.manner = manner));
  pack.manner = { inForce: () => ({ choice: { dialect: 'en-GB' } }) };
  b.script.push({ text: 'write The color of the center is gray.\ndone ok\n' });
  b.agent.send('Put the sentence about the color into the document');
  await b.idle();
  assert.match(JSON.stringify(b.pasted), /The colour of the centre is grey\./);
  const text = require('../src/main/packs/text'), { adopt } = text, adopted = [];
  t.after(() => (text.adopt = adopt));
  text.adopt = (about) => adopted.push(about);
  b.script.push({ text: 'write We will meet at the center of the town on Monday morning.\ndone ok\n' }, { text: 'write Dana Reed\ndone ok\n' });
  b.agent.send('Write a simple sentence about the meeting');
  await b.idle();
  b.agent.send('Put the name into the box');
  await b.idle();
  assert.deepEqual(adopted.map((x) => x.text.trim()), ['We will meet at the centre of the town on Monday morning.'], 'a text is the last text from then on, a name in a box is not');
  pack.manner = null;
  const notes = [], hard = 'Notwithstanding considerable methodological limitations, the investigation demonstrates that institutional characteristics significantly influence organizational performance. '.repeat(5);
  assert.equal(pack.finish({ goal: { text: 'Write a letter at a grade 6 level' } }, hard, notes), hard);
  assert.match(notes.join(), /^The text reads at grade [\d.]+; grade 6 was wanted\. Hardest: “Notwithstanding/);
  assert.equal(pack.finish({ goal: { text: 'Write a letter' } }, hard, notes), hard);
  assert.equal(notes.length, 1);
});
