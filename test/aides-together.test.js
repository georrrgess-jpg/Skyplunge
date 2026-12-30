'use strict';
// Projects that several of Bob's tools, other AIs and the user make together (src/main/aides/planner.js, src/main/parts/aides.js):
// ten wishes from school, study, research, engineering, music and making, from the plan to the end. The tools are stand-ins that
// write a small file and note what they were given; the windows, the clipboard and the answers of the AIs are made up.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { bob, until } = require('./crew-rig');
const planner = require('../src/main/aides/planner');
const { Tools } = require('../src/main/aides/tools');
const { shape } = require('../src/main/aides/projects');

const TOOLS = fs.readdirSync(path.join(__dirname, '..', 'src', 'main', 'craft', 'tools')).map((f) => { const { key, name, makes } = require(`../src/main/craft/tools/${f}`); return { key, name, makes }; });
const MAKES = { program: 'index.html', blender: 'hero.glb', music: 'theme.wav', slides: 'talk.pptx', latex: 'report.pdf', notebook: 'chart.png', circuit: 'wiring.png', shape: 'case.stl', film: 'film.mp4', audio: 'episode.mp3', picture: 'poster.png', cards: 'deck.apkg', photo: 'photo.png' };
const PAGES = { claude: 'Claude', chatgpt: 'ChatGPT' };

/** A pretend desk with stand-ins for all thirteen tools. `made` says what each was given. */
async function rigged(t, { slow = 0, fails = '' } = {}) {
  const b = await bob(t), { ctx } = b, more = { aidesOk: [], aidesPrefer: {} }, { settings } = ctx, { get } = settings, { jobs } = ctx.talk, made = [];
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p), key: () => '' });
  ctx.app.getPath = () => b.dir;
  ctx.aideTools = new Tools({ env: {}, look: () => null });
  ctx.uia = b.uia;
  ctx.aideTimes = { box: 120, look: 5 };
  ctx.parts.crew.ask = async () => true;
  ctx.parts.text = { inside: { selected: { take: async () => (b.mark ? { text: b.mark } : null), copiedLines: async () => null } } };
  ctx.openLink = async (u) => { b.input.windows = [{ id: 5, title: `${/claude/.test(u) ? 'Claude' : 'ChatGPT'} - Google Chrome`, exe: 'chrome', front: true }]; };
  let now = 0;
  b.most = 0;
  ctx.parts.craft = { craft: { tools: new Map(TOOLS.map((x) => [x.key, x])) }, tools: () => TOOLS, list: () => [], start: (tool, text, { files = [], ...o } = {}) => jobs.aside(text, { ...o, kind: 'craft', mark: { tool }, work: async (job) => {
    b.most = Math.max(b.most, ++now);
    const given = { tool, title: job.title, text, words: jobs.givenTo(job), files: [...jobs.handed(job), ...files].map((f) => path.basename(f.path || f.name)) };
    made.push(given);
    await new Promise((r) => setTimeout(r, slow || 5));
    now--;
    if (tool === fails) throw new Error('it broke');
    const file = path.join(b.dir, `${made.length} ${MAKES[tool]}`);
    fs.writeFileSync(file, `made by ${tool}`);
    job.data = { table: null, text: '', files: [file], facts: { size: tool.length }, things: [{ path: file, what: tool }] };
    return `The ${tool} part is ready.`;
  } }) };
  b.aides = ctx.parts.aides = require('../src/main/parts/aides')(ctx);
  t.after(() => { require('../src/main/packs/aides').aides = null; });
  b.made = made;
  b.say = async (text) => { const n = b.captions.length; await b.talk.submit(text); await b.answered(); return b.captions.slice(n).join(' | '); };
  return b;
}

// What is said, who has to be in it, and [from, to]: what the first makes, the second must get.
const TEN = [
  ['school', 'help me plan and make a small game with a 3D character, music and a presentation about it', ['program', 'blender', 'music', 'slides'], [['blender', 'program'], ['music', 'program'], ['program', 'slides'], ['blender', 'slides']]],
  ['school', 'help me plan and make a website for our school play with a poster and a trailer', ['program', 'picture', 'film'], [['picture', 'program'], ['film', 'program'], ['picture', 'film']]],
  ['study', 'help me plan and write a lab report about my pendulum measurements with an analysis of the data and slides for class', ['notebook', 'latex', 'slides'], [['notebook', 'latex'], ['latex', 'slides']]],
  ['study', 'help me plan and make study cards and a presentation about the French Revolution', ['cards', 'slides'], [['slides', 'cards']]],
  ['research', 'help me plan and write a paper on traffic noise with data analysis and a talk at the conference', ['notebook', 'latex', 'slides'], [['notebook', 'latex'], ['notebook', 'slides']]],
  ['engineering', 'help me plan and build a plant watering system with an ESP32, a 3D printed case for it and a short video about it', ['circuit', 'shape', 'film'], [['circuit', 'shape'], ['shape', 'film']]],
  ['engineering', 'help me plan and make a 3D model of a bridge, a simulation of its load and a presentation', ['blender', 'program', 'slides'], [['blender', 'program'], ['program', 'slides']]],
  ['music', 'help me plan and make a song with lyrics about the sea, a cover and a video', ['music', 'picture', 'film'], [['music', 'film'], ['picture', 'film']]],
  ['music', 'help me plan and make a podcast episode about bees with a jingle and a cover', ['audio', 'music', 'picture'], [['music', 'audio']]],
  ['making', 'help me plan and make a 3D printed lamp stand for my desk, a label and a short video', ['shape', 'picture', 'film'], [['shape', 'film'], ['picture', 'film']]],
];

for (const [where, wish, tools, hands] of TEN) test(`${where}: “${wish.replace('help me plan and ', '')}”, from the plan to the end`, async (t) => {
  const b = await rigged(t);
  assert.match(await b.say(wish), /is planned in \d+ steps, with /);
  const [p] = b.aides.inside.book.list(), step = (key) => p.steps.filter((s) => s.who === `craft:${key}`);
  for (const k of tools) assert.ok(step(k).length, `${k} is missing: ${p.steps.map((s) => s.who)}`);
  assert.deepEqual([...new Set(p.steps.map((s) => s.who).filter((w) => w.startsWith('craft:')))].sort(), tools.map((k) => `craft:${k}`).sort(), 'and no tool that nobody needs');
  assert.ok(p.steps.some((s) => s.who === 'you'));
  assert.ok(p.steps.length <= 12);
  fs.writeFileSync(path.join(b.dir, 'results.csv'), 'a,b\n1,2\n');
  const sent = () => b.log.filter((l) => /enter|^type /.test(l));
  for (let round = 0; round < 30 && !p.done; round++) {
    const mine = p.steps.find((s) => s.state === 'open' && s.who === 'you' && s.needs.every((n) => /done|skipped/.test(p.steps.find((x) => x.id === n).state)));
    if (mine) { const said = await b.say(`step ${mine.id} is done, it is in results.csv`); assert.equal(mine.state, 'done', said); continue; }
    const chat = p.steps.find((s) => s.state === 'waiting');
    if (chat) { b.input.windows = [{ id: 5, title: `${PAGES[chat.who]} - Google Chrome`, exe: 'chrome', front: true }]; b.mark = `The answer to ${chat.title}. ${'It says a good deal about it. '.repeat(12)}`; await b.say('take that answer'); b.mark = ''; continue; }
    await b.say('do the next two steps');
    await until(() => !p.steps.some((s) => s.state === 'going'), 8000);
  }
  assert.ok(p.done, JSON.stringify(p.steps.map((s) => [s.id, s.who, s.state])));
  for (const [from, to] of hands) {
    const got = b.made.filter((m) => m.tool === to).at(-1);
    assert.ok(got.files.some((f) => f.endsWith(MAKES[from])), `${to} did not get what ${from} made, only: ${got.files}`);
  }
  for (const m of b.made) assert.equal(new Set(m.files).size, m.files.length, 'nothing goes along twice');
  if (tools.includes('notebook')) assert.ok(b.made.find((m) => m.tool === 'notebook').files.includes('results.csv'), 'the table of the user goes along');
  assert.deepEqual(sent(), [], 'nothing was sent');
});

test('“do the next two steps” runs them side by side, and what builds on another waits for its files', async (t) => {
  const b = await rigged(t, { slow: 120 });
  await b.say(TEN[0][1]);
  const [p] = b.aides.inside.book.list();
  assert.match(await b.say('do the next two steps'), /yours/, 'the first is the user’s');
  await b.say('step 1 is done: for children, funny, in bright colours');
  assert.match(await b.say('do the next two steps'), /I’m on “Build one playable level” and “Model it in 3D” now, side by side/);
  await until(() => b.most === 2);
  assert.match(await b.say('do the next two steps'), /I’m on “Make the music” now, and “Put it all together” follows as soon as that is there/);
  await until(() => !p.steps.some((s) => s.state === 'going'), 8000);
  assert.deepEqual(p.steps.filter((s) => s.state === 'done').map((s) => s.id), [1, 2, 3, 4, 5]);
  const last = b.made.at(-1);
  assert.equal(last.title, 'Put it all together');
  assert.match(last.words, /for children, funny, in bright colours/);
  assert.match(last.words, /What “Model it in 3D” brought/);
  assert.deepEqual(last.files.map((f) => f.replace(/^\d+ /, '')).sort(), ['hero.glb', 'index.html', 'theme.wav']);
});

test('what has failed leaves the steps after it open, and it can be begun again', async (t) => {
  const b = await rigged(t, { slow: 40, fails: 'blender' }), { book } = b.aides.inside;
  const p = book.add({ title: 'Trailer', goal: 'A trailer', steps: [{ title: 'Model it', who: 'craft:blender', what: 'Make the model of the ship.', needs: [] }, { title: 'Cut it', who: 'craft:film', what: 'Cut the film from it.', needs: [1] }] });
  const r = await b.aides.go(p.id, 0, '', undefined, 2);
  assert.match(r.answer, /I’m on “Model it” now, and “Cut it” follows as soon as that is there/);
  await until(() => !p.steps.some((s) => s.state === 'going'), 8000);
  assert.deepEqual(p.steps.map((s) => s.state), ['open', 'open']);
  assert.ok(!b.made.some((m) => m.tool === 'film'));
});

test('after a restart the files of the steps before still go along, and a chat is told which to drag in', async (t) => {
  const b = await rigged(t), { book } = b.aides.inside, file = path.join(b.dir, 'ship.png');
  fs.writeFileSync(file, 'x');
  const p = book.add({ title: 'Ship', goal: 'A ship', steps: [{ title: 'Draw it', who: 'craft:picture', what: 'Draw the ship.', brings: 'a picture' }, { title: 'Show it', who: 'craft:slides', what: 'Make the slides about the ship.', needs: [1] }, { title: 'Judge it', who: 'chatgpt', what: 'Name the weakest place of the picture.', needs: [1] }] });
  book.step(p, 1, { state: 'done', result: 'Ready.' });
  book.made(p, 1, [file, path.join(b.dir, 'gone.png')]);
  await b.aides.go(p.id, 2);
  await until(() => p.steps[1].state === 'done');
  assert.deepEqual(b.made[0].files, ['ship.png']);
  assert.match((await b.aides.go(p.id, 3)).answer, /Drag “ship.png” into it as well/);
});

test('a plan of the model names what each step takes, and a tool that is not here is not in it', () => {
  const raw = { title: 'X', steps: [{ title: 'Model the fox', who: 'craft:blender', what: 'Make the fox in 3D.', needs: [] }, { title: 'Show the fox', who: 'craft:slides', what: 'Show the render of the fox.', needs: [1, 7] }] };
  const p = shape(planner.read(raw, { craft: [{ key: 'slides' }] }));
  assert.deepEqual(p.steps.map((s) => [s.who, s.needs]), [['bob', []], ['craft:slides', [1]]]);
  assert.match(planner.BRIEF, /made at the same time/);
});
