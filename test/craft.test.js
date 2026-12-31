'use strict';
// The core for making things inside other programs (src/main/craft), with a pretend program instead of a real one.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { read, amend } = require('../src/main/craft/source');
const { run, surroundings } = require('../src/main/craft/run');
const { Finder, matching } = require('../src/main/craft/find');
const { Craft, TOOLS } = require('../src/main/craft');
const { make } = require('../src/main/craft/maker');
const { Shelf } = require('../src/main/craft/shelf');
const critic = require('../src/main/critic');
const planner = require('../src/main/crew/plan');
const { bob, until } = require('./crew-rig');

const folder = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-craft-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
/** A program that writes down its source, and fails on the word “broken”. */
const pretend = (more = {}) => ({
  key: 'pretend', name: 'Pretender', makes: 'pretend things', critic: 'pretend', brief: 'Write anything.',
  wants: (t) => /\bpretend thing\b/i.test(t), follows: () => true, check: (s) => (/forbidden/.test(s) ? ['forbidden is not allowed'] : []),
  async make({ source, dir, run: go }) {
    if (/broken/.test(source)) throw Object.assign(new Error('line 1: broken'), { mend: true });
    const file = path.join(dir, 'thing.txt'), shot = path.join(dir, 'look.png');
    const { out } = await go(process.execPath, ['-e', `require('fs').writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(source)}); console.log('ok')`]);
    assert.match(out, /ok/);
    fs.writeFileSync(shot, PNG);
    return { files: [{ path: file, what: 'the thing' }], pictures: [shot], facts: { letters: source.length }, notes: [] };
  },
  ...more,
});

test('a source is read whole or as changes, and a change has to fit in one place', () => {
  const r = read('title: Red fox\noptions: size=2 m, format=glb\n```python\na = 1\nb = 2\n```\n');
  assert.deepEqual([r.title, r.options, r.source], ['Red fox', { size: '2 m', format: 'glb' }, 'a = 1\nb = 2']);
  const c = read('score: 6.5\nwrong: ears too small | too dark\n```change\n<<<<\nb = 2\n====\nb = 3\n>>>>\n```');
  assert.deepEqual([c.score, c.wrong, c.change], [6.5, ['ears too small', 'too dark'], [['b = 2', 'b = 3']]]);
  assert.equal(amend(r.source, c.change), 'a = 1\nb = 3');
  assert.equal(amend('a = 1  \nb = 2', [['a = 1\nb = 2', 'c']]), 'c');
  assert.throws(() => amend('x\nx', [['x', 'y']]), /more than once/);
  assert.throws(() => amend('x', [['z', 'y']]), (e) => e.mend && /not in the source/.test(e.message));
  assert.equal(read('done Your fox is ready.').done, 'Your fox is ready.');
  assert.equal(read('points: wish 4\ndone: no').done, '');
  assert.equal(read('done: not yet.').done, '');
  assert.equal(read('done No screw is missing now.').done, 'No screw is missing now.');
  assert.equal(read('cannot There is no such thing.').cannot, 'There is no such thing.');
  assert.equal(read('```js\ndone = true\n```').done, '');
});

test('a program is run without a shell, can be stopped, and hears nothing of keys', async () => {
  const lines = [], r = await run(process.execPath, ['-e', 'console.log(process.argv[1]); console.error("e"); process.exit(3)', 'a b; echo c'], { onLine: (l, of) => lines.push([of, l]) });
  assert.equal(r.code, 3);
  assert.deepEqual(lines.sort(), [['err', 'e'], ['out', 'a b; echo c']]);
  assert.deepEqual(Object.keys(surroundings({ x: '1' }, { PATH: 'p', BOB_OPENAI_KEY: 'k', MY_TOKEN: 't', OPENAI_API_KEY: 'k' })), ['PATH', 'x']);
  const ctl = new AbortController(), going = run(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { signal: ctl.signal });
  setTimeout(() => ctl.abort(), 60);
  await assert.rejects(going, /stopped/);
  await assert.rejects(run(process.execPath, ['-e', 'setInterval(()=>{},1000)'], { ms: 120 }), (e) => e.late);
  await assert.rejects(run(path.join(os.tmpdir(), 'nobody-here'), []), /ENOENT/);
});

test('the newest version of a program is found', async (t) => {
  const d = folder(t);
  for (const v of ['4.9', '4.10', '4.2']) { fs.mkdirSync(path.join(d, `Blender ${v}`)); fs.writeFileSync(path.join(d, `Blender ${v}`, 'blender.exe'), ''); }
  assert.match(matching(path.join(d, 'Blender *', 'blender.exe'))[0], /4\.10/);
  const f = new Finder({ known: { x: path.join(d, 'Blender 4.2', 'blender.exe') } });
  assert.match((await f.where({ key: 'x', find: {} })).file, /4\.2/);
  assert.equal(await f.where({ key: 'y', find: { path: ['surely-not-here'] } }), null);
});

test('what does not run is given back, what is not good enough is bettered, and the best version stays', async (t) => {
  const d = folder(t), craft = new Craft({ tools: new Map([['pretend', pretend()]]) }), asked = [];
  const replies = ['title: Fox\n```\nbroken\n```', '```\nforbidden\n```', '```\none\ntwo\n```', 'score: 6\nwrong: too short\n```change\n<<<<\ntwo\n====\ntwo and three\n>>>>\n```', 'score: 9\nwrong: nothing\ndone Your fox is ready.'];
  const made = await make({ tool: craft.tools.get('pretend'), request: 'a fox', dir: d, rounds: 3, critic, craft, think: async (input) => { asked.push(input); return replies.shift(); } });
  assert.deepEqual([made.title, made.source, made.score, made.said, made.rounds], ['Fox', 'one\ntwo and three', 9, 'Your fox is ready.', 2]);
  assert.match(JSON.stringify(asked[1]), /broken/);
  assert.match(JSON.stringify(asked[2]), /forbidden is not allowed/);
  assert.match(JSON.stringify(asked[3]), /input_image/);
  assert.ok(asked[4].length <= 4, 'older versions do not go along');
  // A change that made it worse does not count.
  const worse = ['title: Fox\n```\ngood\n```', 'score: 8\nwrong: a little\n```\nbad\n```', 'score: 3\nwrong: all\ndone Fine.'];
  const kept = await make({ tool: craft.tools.get('pretend'), request: 'a fox', dir: folder(t), rounds: 2, critic, craft, think: async () => worse.shift() });
  assert.equal(kept.source, 'good');
  await assert.rejects(make({ tool: craft.tools.get('pretend'), request: 'a fox', dir: folder(t), critic, craft, think: async () => '```\nbroken\n```' }), /couldn’t get it to work/);
});

test('a thing is gone on with, and what the user has changed is not written over', async (t) => {
  const d = folder(t), shelf = new Shelf({ dir: path.join(d, 'own'), home: () => path.join(d, 'Bob') }), file = (text) => { const f = path.join(fs.mkdtempSync(path.join(d, 'x')), 'fox.txt'); fs.writeFileSync(f, text); return [{ path: f, what: 'it' }]; };
  const one = await shelf.put({ tool: 'pretend', title: 'Fox: red?', request: 'a fox', source: '1', files: file('one') });
  assert.equal(path.basename(one.folder), 'Fox red');
  const two = await shelf.put({ tool: 'pretend', title: 'x', request: 'bigger', source: '2', files: file('two') }, { project: one });
  assert.deepEqual([two.id, two.version, two.title, fs.readFileSync(two.files[0].path, 'utf8')], [one.id, 2, 'Fox: red?', 'two']);
  assert.equal(fs.readFileSync(path.join(one.folder, 'Earlier versions', 'fox v1.txt'), 'utf8'), 'one');
  fs.writeFileSync(two.files[0].path, 'their own work');
  const three = await shelf.put({ tool: 'pretend', title: 'x', request: 'smaller', source: '3', files: file('three') }, { project: two });
  assert.equal(path.basename(three.files[0].path), 'fox v3.txt');
  assert.equal(fs.readFileSync(two.files[0].path, 'utf8'), 'their own work');
  assert.equal(new Shelf({ dir: path.join(d, 'own'), home: () => d }).get(one.id).source, '3');
  assert.ok(shelf.drop(one.id) && fs.existsSync(three.files[0].path));
});

async function withCraft(t, tool = pretend()) {
  const b = await bob(t);
  const { settings } = b.ctx, more = {}, { get } = settings;
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map([[tool.key, tool]]) });
  b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  t.after(() => (planner.maker = null));
  return b;
}

test('“make a pretend thing” is a job beside the others, and its file is in Documents', async (t) => {
  const b = await withCraft(t);
  b.answers.push({ re: /expert for Pretender/, replies: ['title: Fox\n```\none\n```', 'score: 9\nwrong: nothing\ndone Your fox is ready.'] });
  await b.talk.submit('make me a pretend thing of a fox');
  await until(() => b.ctx.parts.craft.list().length);
  const [p] = b.ctx.parts.craft.list();
  assert.equal(fs.readFileSync(p.files[0].path, 'utf8'), 'one');
  assert.deepEqual([p.title, p.score], ['Fox', 9]);
  assert.equal(b.requests.length, 0, 'the model that works the screen was not needed');
});

test('“make it darker” is about what came up last, for every tool', async (t) => {
  const b = await withCraft(t), shelf = () => b.ctx.parts.craft.list(), skill = b.talk.daily.craft;
  b.answers.push({ re: /expert for Pretender/, replies: ['title: Fox\n```\none tail\n```', 'score: 9\nwrong: nothing\ndone Your fox is ready.'] });
  await b.talk.submit('make me a pretend thing of a fox');
  await until(() => shelf().length && !b.ctx.parts.crew?.placed?.() && skill.match('make it darker', {}));
  const [p] = shelf(), mine = (text) => !!skill.match(text, {});
  assert.ok(skill);
  assert.ok(mine('make it darker'), 'nothing else came up');
  // A hologram that was up before stays out of it; one that they had to do with afterwards is what “it” means.
  let seen = p.at - 60e3;
  b.ctx.agent.holo = b.ctx.parts.holo = { current: () => ({ title: 'A beating heart' }), attention: () => ({ fresh: seen > p.at, near: true }), lately: () => seen };
  assert.ok(mine('make it darker'));
  seen = p.at + 1;
  assert.ok(!mine('make it darker'), 'the hologram came later');
  assert.ok(mine('make the tail longer'), 'only the fox has a tail');
  assert.ok(mine(`make ${p.title} thing darker`) || p.title.length < 4, 'its name is enough');
  // They look at the fox again.
  b.ctx.shell ||= {};
  b.ctx.files = { ...b.ctx.files, open: () => '' };
  await new Promise((r) => setTimeout(r, 5));
  await b.ctx.parts.craft.open(p.id);
  assert.ok(mine('make it darker'), 'it was opened after the hologram');
  // The same with a picture on the board.
  b.ctx.agent.holo = b.ctx.parts.holo = null;
  b.ctx.parts.canvas = { current: () => ({ kind: 'picture', title: 'A dog', at: Date.now() + 5 }) };
  b.ctx.agent.sketch = null;
  assert.ok(!mine('make it darker'), 'the picture came later');
});

test('a wish is split into things that are made and other jobs', async (t) => {
  await withCraft(t);
  assert.match(planner.brief(), /craft:TOOL .*pretend \(pretend things\)/);
  assert.deepEqual(planner.parse('1 think | Essay | Write an essay on foxes\n2 craft:pretend | Fox | Make a fox\n3 craft:nobody | X | Something').map((j) => j.kind), ['think', 'craft:pretend']);
  assert.equal(planner.kindOf('make a pretend thing'), 'craft:pretend');
  planner.maker = null;
  assert.equal(planner.brief(), planner.BRIEF);
});

test('a program is started for the first time only after a yes', async (t) => {
  const b = await withCraft(t, pretend({ asks: 'May I start Pretender out of sight?' }));
  b.answers.push({ re: /expert for Pretender/, replies: ['title: Fox\n```\none\n```', 'done Ready.', 'title: Owl\n```\ntwo\n```', 'done Ready.'] });
  Object.assign(b.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  b.ctx.parts.craft.start('pretend', 'a fox');
  await until(() => b.agent.approval);
  assert.equal(b.ctx.parts.craft.list().length, 0);
  b.agent.answer(true);
  await until(() => b.ctx.parts.craft.list().length === 1);
  assert.deepEqual(b.ctx.settings.get('craftOk'), ['pretend']);
  b.ctx.parts.craft.start('pretend', 'an owl');
  await until(() => b.ctx.parts.craft.list().length === 2);
});

test('a tool looks first, asks its second question once, and says what else was done with the files', async (t) => {
  const seen = [], tool = pretend({
    prepare: async ({ request, ask }) => ({ given: `Heard: ${request}`, heard: await ask('May I listen?', { key: 'pretend-hear' }), options: { from: 'x.wav' } }),
    placed: async (entry, made) => { seen.push(path.basename(entry.files[0].path), fs.existsSync(entry.files[0].path)); return `And it is in the menu, ${made.title}.`; },
  }), make1 = tool.make;
  tool.make = (o) => { seen.push(o.ready.heard, o.options.from); return make1(o); };
  const b = await withCraft(t, tool);
  b.answers.push({ re: /Heard: a fox/, replies: ['title: Fox\n```\none\n```', 'done Ready.'] }, { re: /Heard: an owl/, replies: ['title: Owl\n```\ntwo\n```', 'done Ready.'] });
  Object.assign(b.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  b.ctx.parts.craft.start('pretend', 'a fox');
  await until(() => b.agent.approval);
  b.agent.answer(true);
  await until(() => seen.length === 4);
  assert.deepEqual(seen, [true, 'x.wav', 'thing.txt'.replace('thing', path.basename(b.ctx.parts.craft.list()[0].files[0].path, '.txt')), true]);
  assert.deepEqual(b.ctx.settings.get('craftOk'), ['pretend-hear']);
  b.ctx.parts.craft.start('pretend', 'an owl');
  await until(() => seen.length === 8);
  assert.equal(seen[4], true, 'not asked again');
});

test('a no holds for the whole job, and a yes to free photos can be taken back', async (t) => {
  const seen = [], tool = pretend({ prepare: async ({ ask }) => ({ given: 'Heard', all: [await ask('Photos?', { key: 'photos' }), await ask('Photos?', { key: 'photos' })] }) }), make1 = tool.make;
  tool.make = (o) => { seen.push(o.ready.all); return make1(o); };
  const b = await withCraft(t, tool);
  b.answers.push({ re: /Heard/, replies: ['title: Fox\n```\none\n```', 'done Ready.'] });
  Object.assign(b.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  b.ctx.parts.craft.start('pretend', 'a fox');
  await until(() => b.agent.approval);
  b.agent.answer(false);
  await until(() => seen.length);
  assert.deepEqual(seen, [[false, false]]);
  const skill = b.ctx.talk.skills.find((x) => x.part === 'craft') || b.ctx.talk.daily.craft, says = (text) => skill.match(text, {});
  assert.ok(!says('don’t look for free photos any more')?.care, 'nothing to take back');
  b.ctx.settings.set({ craftOk: ['photos', 'pretend'] });
  assert.ok(!(says('don’t use photos')?.care === 'certain' && /ask before/.test((await says('don’t use photos').run()).answer)));
  assert.match((await says('don’t look for free photos any more').run()).answer, /ask before/);
  assert.deepEqual(b.ctx.settings.get('craftOk'), ['pretend']);
});

test('which sentences want something out of another program again', () => {
  const traces = require('../src/main/craft/traces');
  for (const [text, kind] of [['switch off Audacity’s connection for scripts', 'audacity'], ['turn the script module in Audacity off', 'audacity'], ['turn off the connection to Audacity', 'audacity'], ['remove your scripts from DaVinci Resolve', 'resolve'], ['take the script out of Resolve again', 'resolve'], ['write a script for DaVinci Resolve', ''], ['switch off the light', ''], ['how do I delete a clip in Resolve', '']]) assert.equal(traces.wish(text), kind, text);
});

test('each tool says what it is', () => {
  for (const t of TOOLS.values()) {
    for (const k of ['key', 'name', 'makes', 'brief', 'critic']) assert.ok(t[k], `${t.key} has no ${k}`);
    assert.equal(typeof t.make, 'function', t.key);
    if (t.find) assert.ok(t.missing && t.asks, `${t.key} starts a program, so it has to ask, and to say when there is none`);
    assert.ok(t.makes.length < 90 && t.brief.length < 14000, `${t.key} says too much`);
  }
});
