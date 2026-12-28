'use strict';
// "Do what this video does", said to Bob: the list of steps, the copy of the file, the run in a pretend program, the skill
// that is kept, and doing it again. The real part, session, agent and skills, with a written video and a scripted model.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { studio } = require('./video-desk');
const { Tape } = require('./video-tape');
const { Skills } = require('../src/main/teach/store');
const { SkillTalk } = require('../src/main/teach/talk');
const { sleep } = require('./rig');

const WORLD = {
  title: 'harbor.png - Pixelroom',
  bar: [{ name: '&File', key: 'Alt+F', sub: [{ name: 'Export As...' }, { name: 'Close' }] }, { name: '&Image', key: 'Alt+I', sub: [{ name: 'Crop to Content...' }, { name: 'Invert' }] }, { name: '&Colors', key: 'Alt+C', sub: [{ name: 'Color Temperature...' }] }],
  windows: {
    crop: { on: 'Image > Crop to Content', head: 'Crop', fields: { Width: '640' }, buttons: { Apply: 'ok', Cancel: 'ok' } },
    warm: { on: 'Colors > Color Temperature', head: 'Color Temperature', fields: { Warmth: '0' }, buttons: { OK: 'ok', Cancel: 'ok' } },
  },
};
const SAID = [
  [1, 'hi there in this video I show you how to make a photo warmer and smaller'],
  [12, 'open the image menu and choose crop to selection'],
  [18, 'set the width to 1200 and press apply'],
  [30, 'now go to colors, color temperature'],
  [36, 'I set the warmth to 35 because I like it warm'],
  [44, 'and press OK'],
  [50, 'that is it, thank you'],
];
const STEPS = { title: 'Crop and warm a photo', program: 'Pixelroom', version: '2.8', web: false, file: 'photo', steps: [
  { at: 12, does: 'menu', path: ['Image', 'Crop to Selection'], label: 'Crop to Selection', words: 'Open the crop window', meaning: 'cuts the photo', changes: 'the crop window opens', see: ['Width'], still: 1 },
  { at: 18, does: 'set', label: 'Width', value: '1200', words: 'Make it 1200 wide', see: [] },
  { at: 20, does: 'press', label: 'Apply', words: 'Apply the crop', see: [] },
  { at: 30, does: 'menu', path: ['Colors', 'Color Temperature'], label: 'Color Temperature', words: 'Open the color temperature', see: ['Warmth'] },
  { at: 36, does: 'set', label: 'Warmth', value: '35', words: 'Make it warmer', taste: true, why: 'it depends on the light in your photo' },
  { at: 44, does: 'press', label: 'OK', words: 'Close the window', see: [] },
] };

async function bob(t, { model = () => null, film = {}, world = WORLD, key = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-video-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'harbor.png');
  fs.writeFileSync(file, 'the photo');
  const s = await studio(t, structuredClone(world)), { r } = s, { talk, agent, input } = r, asked = [], opened = [], pages = new Map(), heard = [], cards = [];
  r.agent.socket.once = async (body) => {
    asked.push(body);
    const text = body.input[0].content.map((c) => c.text || '').join('\n');
    const data = model({ instructions: body.instructions, text, images: body.input[0].content.filter((c) => c.type === 'input_image').length }) ?? (/list of steps/.test(body.instructions) ? STEPS : /nothing goes by that name/.test(body.instructions) ? { pick: Number(/(\d+) Image > Crop to Content/.exec(text)?.[1] || 0), sure: true } : { found: false });
    return { usage: { input_tokens: 100, output_tokens: 20 }, output: [{ type: 'message', content: [{ text: JSON.stringify(data) }] }] };
  };
  const { settings } = r.agent, { get } = settings;
  settings.get = (k) => (k === 'videoJump' || k === 'videoStills' ? true : get(k));
  settings.key = () => (key ? 'k' : '');
  r.files.found = [];
  r.files.find = async (name) => fs.readdirSync(dir).filter((f) => f.toLowerCase().includes(name.toLowerCase())).map((f) => ({ file: path.join(dir, f), score: f.toLowerCase() === name.toLowerCase() ? 9 : 5 }));
  const show = (f) => { opened.push(path.basename(f)); world = { ...world }; s.retitle?.(path.basename(f)); input.title = `${path.basename(f)} - Pixelroom`; input.windows[0].title = input.title; };
  r.files.open = async (f) => show(f);
  input.programOf = () => ({ pid: 1, path: '' });
  input.windows[0].title = world.title;
  input.windows[0].exe = 'pixelroom';
  const store = new Skills(path.join(dir, 'skills.json')), teacher = Object.assign(new (require('node:events'))(), { watching: false, draft: null });
  const skillTalk = new SkillTalk({ store, teacher, talk, agent });
  talk.use(skillTalk);
  talk.on('caption', (c) => c.kind !== 'clear' && c.kind !== 'stream' && heard.push(c));
  const ctx = { talk, agent, input, settings, apps: r.apps, files: r.files, uia: r.uia, parts: { skills: { store, talk: skillTalk } }, onSettings() {}, onQuit() {}, listen() {}, send: (_w, channel, d) => channel === 'video:show' && cards.push(d), screen: { getCursorScreenPoint: () => ({ x: 0, y: 0 }) }, eyes: { current: () => ({ workArea: { x: 0, y: 0, width: 1600, height: 900 } }) }, FLOATING: {},
    makeWindow: () => ({ isDestroyed: () => false, setAlwaysOnTop() {}, setContentProtection() {}, setIgnoreMouseEvents() {}, setBounds() {}, showInactive() {}, hide() {} }),
    home: { page: (n, h) => pages.set(n, h), tell() {}, open: (n) => opened.push(`page ${n}`), window: () => null } };
  const part = require('../src/main/parts/video')(ctx);
  await sleep(5);
  const tape = new Tape({ title: 'Warm photos in Pixelroom', length: 55, rows: SAID.map(([at, x]) => [at, at + 6, x]), ...film });
  const { session, lesson } = part.inside.core();
  session.front = async () => tape;
  session.visit = async () => tape;
  lesson.visit = async () => tape;
  lesson.patience = 400;
  const say = async (text, until = null) => { const from = heard.length; until ||= () => heard.slice(from).some((c) => c.kind !== 'say'); r.say(text); await sleep(20); for (let i = 0; i < 2400 && !until(); i++) await sleep(5); if (!until()) throw new Error(`“${text}” came to nothing: ${JSON.stringify(heard.slice(from).map((c) => c.text))}`); await sleep(20); };
  const page = (name, data) => pages.get('video')[name](data);
  return { ...s, dir, file, asked, opened, heard, page, part, session, lesson, tape, store, say, talk, agent, last: () => heard.at(-1)?.text || '' };
}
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
