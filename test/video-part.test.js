'use strict';
// "Do what this video does", said to Bob: the list of steps, the copy of the file, the run in a pretend program, the skill
// that is kept, and doing it again. The real part, session, agent and skills, with a written video and a scripted model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, WORLD, STEPS } = require('./video-bob');
const { sleep } = require('./rig');

const until = async (yes, ms = 8000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(10)) if (yes()) return; assert.fail('it did not come to that'); };

test('from the sentence to the finished copy, and then to a skill that needs neither the model nor the user', async (t) => {
  const b = await bob(t), { lesson } = b;
  await b.say('do what this video does', () => lesson.phase === 'list');
  assert.match(b.last(), /“Crop and warm a photo”: 6 steps in Pixelroom; one is a matter of taste, there I stop for you\. I’ll work on a copy of harbor\.png\./);
  assert.ok(b.opened.includes('page video'));
  const v = await b.page('list');
  assert.deepEqual(v.lesson.steps.map((x) => x.press), ['Image > Crop to Selection', 'Set “Width” to 1200', 'Press “Apply”', 'Colors > Color Temperature', 'Set “Warmth” to 35', 'Press “OK”']);
  assert.equal(v.lesson.file.name, 'harbor.png');
  await b.say('start', () => lesson.phase === 'running' && lesson.waiting);
  assert.equal(b.opened.at(-1), 'harbor (copy).png');
  assert.equal(fs.readFileSync(b.file, 'utf8'), 'the photo');
  assert.equal(lesson.waiting.kind, 'taste');
  assert.match(b.last(), /the video takes 35/);
  await b.say('20', () => lesson.phase === 'done');
  await until(() => /keep this as a skill/.test(b.last()));
  b.settle();
  assert.deepEqual(b.deeds, ['press Image > Crop to Content', 'set Width 1200', 'press Apply', 'press Colors > Color Temperature', 'set Warmth 20', 'press OK']);
  assert.ok(b.heard.some((c) => /^Done, all 6 steps\. It’s in harbor \(copy\)\.png, which isn’t saved yet\. Your own file is as it was\./.test(c.text)), JSON.stringify(b.heard.map((c) => c.text)));
  assert.equal(lesson.stills.size, 0, 'the pictures are gone');
  await b.say('yes, call it warm photo');
  assert.match(b.last(), /Kept as “warm photo”/);
  const [skill] = b.store.items;
  assert.deepEqual(skill.how.steps[0].ways, [['Image', 'Crop to Content']]);
  const models = b.asked.length;
  for (const run of [2, 3, 4]) {
    b.deeds.length = 0;
    await b.say('do my warm photo', () => lesson.phase === 'done');
    b.settle();
    assert.deepEqual(b.deeds, ['press Image > Crop to Content', 'set Width 1200', 'press Apply', 'press Colors > Color Temperature', 'set Warmth 20', 'press OK'], `run ${run}`);
    if (run === 3) await until(() => b.heard.some((c) => /I know this by heart/.test(c.text)));
  }
  assert.deepEqual(fs.readdirSync(b.dir).filter((f) => /copy/.test(f)).length, 4, 'each run in a copy of its own');
  assert.equal(b.asked.length, models, 'no more questions to the model');
  assert.equal(b.store.items[0].how.clean, 3);
});

test('steps are taken out and values changed by voice, and a file can be named', async (t) => {
  const b = await bob(t), { lesson } = b;
  await b.say('do what this video does', () => lesson.phase === 'list');
  await b.say('take out steps 1 to 3');
  assert.match(b.last(), /3 steps\. 3 left/);
  await b.say('set the warmth to 12');
  assert.match(b.last(), /I’ll take 12/);
  fs.writeFileSync(path.join(b.dir, 'garden.png'), 'x');
  await b.say('use my photo garden.png');
  assert.match(b.last(), /copy of garden\.png/);
  await b.say('start', () => lesson.phase === 'done');
  b.settle();
  assert.deepEqual(b.deeds, ['press Colors > Color Temperature', 'set Warmth 12', 'press OK']);
  assert.ok(fs.existsSync(path.join(b.dir, 'garden (copy).png')));
});

test('without a model answer he asks, with the still, and stops when he is told to', async (t) => {
  const b = await bob(t, { model: ({ instructions }) => (/nothing goes by that name/.test(instructions) ? { pick: 0, sure: false } : null) }), { lesson } = b;
  await b.say('do what this video does', () => lesson.phase === 'list');
  await b.say('start', () => lesson.waiting);
  assert.equal(lesson.waiting.kind, 'missing');
  assert.match(lesson.waiting.still, /^data:image/);
  assert.match(b.last(), /I don’t find “Crop to Selection” here/);
  await b.say('it’s called crop to content now', () => lesson.waiting?.kind === 'taste');
  assert.deepEqual(b.deeds.slice(0, 1), ['press Image > Crop to Content']);
  await b.say('stop', () => !b.agent.running);
  assert.equal(lesson.phase, 'stopped');
  assert.match(lesson.note, /step 5/);
  assert.equal(b.agent.running, false);
  const from = b.deeds.length;
  await b.say('go on', () => lesson.waiting);
  assert.equal(lesson.waiting.kind, 'taste');
  await b.say('take the video’s value', () => lesson.phase === 'done');
  b.settle();
  assert.ok(b.deeds.slice(from).includes('set Warmth 35'));
});

test('a question about the video gets its answer, one in passing goes on when it is not in there', async (t) => {
  const b = await bob(t, { model: ({ instructions, text }) => (/You answer a question/.test(instructions) ? (/how warm/i.test(text) ? { found: true, answer: 'He sets the warmth to 35.', at: 1, quote: 'I set the warmth to 35 because I like it warm' } : { found: false }) : null) });
  await b.say('how warm does he make it in this video?');
  assert.match(b.last(), /He sets the warmth to 35\. That’s at 0:36\./);
  assert.equal(b.tape.did.filter((d) => d.do === 'seek').at(-1).at, 31);
  await b.say('what does he say about frames in the video?');
  assert.match(b.last(), /doesn’t answer that/);
  const r = await b.page('ask', { q: 'how warm is it?' });
  assert.match(r.answer, /35/);
  assert.equal(r.view.session.last.at, 36);
});

test('no key, no video, and nothing to press are said plainly', async (t) => {
  const a = await bob(t, { key: false });
  await a.say('do what this video does');
  assert.match(a.last(), /I need your OpenAI key/);
  const b = await bob(t, { film: { rows: [[1, 8, 'today I tell you about my holiday by the sea']] } });
  await b.say('do what this video does');
  assert.match(b.last(), /Nobody in this video names anything to press/);
  assert.equal(b.asked.length, 0);
  b.session.front = async () => { throw require('../src/main/video/player').problem('novideo', 'I don’t see a video in front. Open it, or give me its link.'); };
  b.session.close();
  await b.say('what are the main points of this video?');
  assert.match(b.last(), /I don’t see a video in front/);
});

test('a tutorial about a web page runs in the browser that shows it, never in what happens to be in front, or in his own', async (t) => {
  const page = { title: 'Plans - Boardly - Google Chrome', bar: WORLD.bar, windows: WORLD.windows };
  const web = ({ instructions }) => (/list of steps/.test(instructions) ? { title: 'Warm a board', program: 'Boardly', web: true, file: '', steps: [STEPS.steps[3], { ...STEPS.steps[4], taste: false }, STEPS.steps[5]] } : null);
  const a = await bob(t, { model: web, world: page, exe: 'chrome' });
  a.agent.input.windows[0].title = page.title;
  await a.say('do what this video does', () => a.lesson.phase === 'list');
  assert.match(a.last(), /It happens on a web page/);
  await a.say('start', () => a.lesson.phase === 'done');
  a.settle();
  assert.deepEqual(a.deeds, ['press Colors > Color Temperature', 'set Warmth 35', 'press OK']);

  const b = await bob(t, { model: web }), jobs = []; // here a photo program is in front, and no such page
  b.agent.web = { start: (text, o) => jobs.push([text, o.title]) };
  await b.say('do what this video does', () => b.lesson.phase === 'list');
  await b.say('start', () => b.lesson.waiting);
  assert.match(b.last(), /Please open Boardly in your browser, then say “next”\. Or say “use your own browser”/);
  await b.say('use your own browser', () => jobs.length && /in my own browser/.test(b.last()));
  assert.deepEqual(b.deeds, []);
  assert.match(jobs[0][0], /1\. .*Color Temperature[\s\S]*2\. .*Warmth.*35[\s\S]*3\. .*OK/);
  assert.equal(jobs[0][1], 'Warm a board');
});

test('when they go to another program between two steps, nothing is pressed there', async (t) => {
  const b = await bob(t), { lesson } = b;
  await b.say('do what this video does', () => lesson.phase === 'list');
  await b.say('start', () => lesson.waiting);
  const { front } = b.agent, before = b.deeds.length;
  b.agent.front = () => ({ id: 99, title: 'Inbox - Mail', exe: 'mail' });
  await b.say('20', () => lesson.phase === 'stopped');
  b.agent.front = front;
  b.settle();
  assert.equal(b.deeds.slice(before).filter((d) => !/Color Temperature/.test(d)).length, 0, b.deeds.join());
});

test('what comes of an answer before the first step is said as well', async (t) => {
  const b = await bob(t, { model: ({ instructions }) => (/list of steps/.test(instructions) ? { ...STEPS, program: 'Otherprog', file: '' } : null) });
  await b.say('do what this video does', () => b.lesson.phase === 'list');
  await b.say('start', () => b.lesson.waiting);
  await b.say('next', () => /isn’t in front, so I haven’t begun/.test(b.last()));
  assert.deepEqual(b.deeds, []);
  assert.equal(b.lesson.phase, 'list');
});
