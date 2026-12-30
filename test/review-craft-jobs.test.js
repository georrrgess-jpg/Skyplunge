'use strict';
// Trouble for the jobs that make things in other programs (src/main/parts/craft.js): stopped in every phase, changed while they
// run, two at once, the line down, the disk full, a program that vanishes. Each has to end, leave nothing behind, and the next one works.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { Craft } = require('../src/main/craft');
const planner = require('../src/main/crew/plan');
const { bob, until } = require('./crew-rig');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const pids = [];
const lives = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
/** Runs a real child process. “slow” in the source makes it stay until it is ended. */
const pretend = (more = {}) => ({
  key: 'pretend', name: 'Pretender', makes: 'pretend things', critic: 'pretend', brief: 'Write anything.',
  wants: (t) => /\bpretend thing\b/i.test(t), follows: () => true,
  async make({ source, dir, run: go }) {
    if (/broken/.test(source)) throw Object.assign(new Error('line 1: broken'), { mend: true });
    const file = path.join(dir, 'thing.txt'), shot = path.join(dir, 'look.png');
    await go(process.execPath, ['-e', `console.log(process.pid); require('fs').writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(source)}); ${/slow/.test(source) ? 'setInterval(()=>{},1000)' : ''}`], { onLine: (l) => pids.push(Number(l)) });
    fs.writeFileSync(shot, PNG);
    return { files: [{ path: file, what: 'the thing' }], pictures: [shot], facts: { letters: source.length }, notes: [] };
  },
  ...more,
});
async function withCraft(t, ...tools) {
  const b = await bob(t), { settings } = b.ctx, more = {}, { get } = settings;
  if (!tools.length) tools = [pretend()];
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p) });
  b.ctx.craft = new Craft({ tools: new Map(tools.map((x) => [x.key, x])) });
  b.craft = b.ctx.parts.craft = require('../src/main/parts/craft')(b.ctx);
  b.jobs = b.talk.jobs;
  Object.assign(b.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  b.docs = path.join(b.dir, 'Bob');
  b.temp = () => { try { return fs.readdirSync(path.join(b.dir, 'bob-craft')); } catch { return []; } };
  t.after(() => (planner.maker = null));
  return b;
}
const files = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }) : []);
const ONE = 'title: Fox\n```\none\n```', OK = 'done Your fox is ready.';
/** What must be true after a stop, whenever it came, and the next one is made. */
async function clean(b, job) {
  await until(() => !b.temp().length && !b.craft.craft.busy && !b.craft.craft.line.length);
  assert.deepEqual([files(b.docs), b.craft.list().length, job.ended, b.jobs.asides.length], [[], 0, 'stopped', 0]);
  assert.ok(!b.agent.approval, 'no question stays open');
  await until(() => pids.every((p) => !lives(p)));
  b.answers.unshift({ re: /the next one/, replies: ['title: Next\n```\nnext\n```', 'done Here is the next.'] });
  b.craft.start('pretend', 'the next one');
  await until(() => b.craft.list().length === 1);
  assert.equal(fs.readFileSync(b.craft.list()[0].files[0].path, 'utf8'), 'next');
  assert.ok(!b.captions.some((c) => /\bready\b/i.test(c) && /fox/i.test(c)), b.captions.join('\n'));
}
const never = (signal) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('stopped')), { once: true }));

test('a job that is stopped ends in every phase, and the next one can start', async (t) => {
  const phases = {
    'while the program is looked for': (b) => { let go; const { where } = b.craft.craft.finder; b.craft.craft.finder.where = () => new Promise((r) => (go = () => r({ file: process.execPath }))); return { tool: { find: {}, missing: 'It isn’t here.' }, at: () => go, then: () => { b.craft.craft.finder.where = async () => ({ file: process.execPath }); go(); } }; },
    'while it looks at what was named': () => { let at = false; return { tool: { prepare: ({ request, signal }) => (/next/.test(request) ? {} : (at = true, never(signal))) }, at: () => at }; },
    'while the question is open': (b) => ({ tool: { asks: 'May I start Pretender?' }, at: () => b.agent.approval, then: () => b.ctx.settings.set({ craftOk: ['pretend'] }) }),
    'while it thinks': (b) => { const { create } = b.agent.socket; let at = false; b.agent.socket.create = (body, how) => (/a fox/.test(JSON.stringify(body.input)) ? (at = true, never(how.signal)) : create.call(b.agent.socket, body, how)); return { at: () => at }; },
    'while the program runs': () => { const n = pids.length; return { first: 'title: Fox\n```\nslow\n```', at: () => pids.length > n }; },
    'while it is looked at': (b) => { let at = false; const { create } = b.agent.socket; b.agent.socket.create = (body, how) => (/It ran/.test(JSON.stringify(body.input)) && !/the next one/.test(JSON.stringify(body.input)) ? (at = true, never(how.signal)) : create.call(b.agent.socket, body, how)); return { at: () => at }; },
    'while it is mended': (b) => { let at = false; const { create } = b.agent.socket; b.agent.socket.create = (body, how) => (/did not work/.test(JSON.stringify(body.input)) ? (at = true, never(how.signal)) : create.call(b.agent.socket, body, how)); return { first: 'title: Fox\n```\nbroken\n```', at: () => at }; },
    'while the files are finished': () => { let at = false; return { tool: { finish: ({ signal, request, made }) => (/next/.test(request) ? made : (at = true, never(signal))) }, at: () => at }; },
    'while it is put away': () => { let at = false; const { copyFile } = fsp; t.mock.method(fsp, 'copyFile', async (...a) => { await copyFile(...a); if (!at) { at = true; await sleep(80); } }); return { at: () => at }; },
  };
  for (const [name, set] of Object.entries(phases)) await t.test(name, async (t) => {
    const tool = pretend(), b = await withCraft(t, tool), how = set(b);
    Object.assign(tool, how.tool);
    b.answers.push({ re: /a fox/, replies: [how.first || ONE, OK] });
    const job = b.craft.start('pretend', 'a fox');
    await until(() => how.at());
    b.jobs.drop(job.id);
    how.then?.();
    await sleep(120);
    await clean(b, job);
  });
});

test('a question that nobody needs an answer to any more goes away with its job', async (t) => {
  const b = await withCraft(t, pretend({ asks: 'May I start Pretender?' }));
  b.answers.push({ re: /a fox/, replies: ['cannot There are no foxes.'] });
  const job = b.craft.start('pretend', 'a fox');
  await until(() => b.agent.approval || job.ended);
  await until(() => job.ended);
  await sleep(150);
  assert.ok(!b.agent.approval);
});

test('what gets ready beside it ends with the job', async (t) => {
  const n = pids.length, b = await withCraft(t, pretend({ warm: ({ run }) => run(process.execPath, ['-e', 'console.log(process.pid); setInterval(()=>{},1000)'], { onLine: (l) => pids.push(Number(l)) }) }));
  b.answers.push({ re: /a fox/, replies: [ONE, OK] });
  b.craft.start('pretend', 'a fox');
  await until(() => b.craft.list().length === 1);
  await until(() => pids.length === n + 2 && pids.every((p) => !lives(p)));
});

test('a change that is asked for while the first is still made goes into that one, and none is lost', async (t) => {
  const b = await withCraft(t);
  b.answers.push({ re: /a pretend thing of a fox/, replies: ['title: Fox\n```\none\n```', 'title: Fox\n```\ntwo\n```', OK, OK, OK] });
  let go; const gate = new Promise((r) => (go = r)), tool = b.craft.craft.tools.get('pretend'), make1 = tool.make;
  tool.make = async (o) => { await gate; return make1(o); };
  await b.talk.submit('make me a pretend thing of a fox');
  await until(() => b.jobs.asides.length === 1);
  await b.talk.submit('make it bigger');
  assert.equal(b.jobs.asides.length, 1);
  go();
  await until(() => b.craft.list().length === 1 && !b.jobs.asides.length);
  assert.match(b.asides.map((a) => JSON.stringify(a.input)).join('\n'), /ake it bigger/);
});

test('two changes of one thing, one after the other by voice, are both in it', async (t) => {
  const b = await withCraft(t), tool = b.craft.craft.tools.get('pretend'), make1 = tool.make;
  b.answers.push({ re: /a fox/, replies: [ONE, OK] });
  b.craft.start('pretend', 'a fox');
  await until(() => b.craft.list().length === 1 && !b.jobs.asides.length);
  let go; const gate = new Promise((r) => (go = r));
  tool.make = async (o) => { await gate; return make1(o); };
  b.answers.length = 0;
  b.answers.push({ re: /./, replies: ['```\ntwo\n```', OK, '```\nthree\n```', OK, OK, OK] });
  await b.talk.submit('make it look like a cartoon');
  await until(() => b.jobs.asides.length === 1);
  await b.talk.submit('give it a long red tail');
  await sleep(50);
  assert.equal(b.jobs.asides.length, 1, 'not two at the same thing');
  go();
  await until(() => !b.jobs.asides.length);
  assert.match(b.asides.map((a) => JSON.stringify(a.input)).join('\n'), /long red tail/);
});

test('two jobs that change one thing at the same time keep both versions', async (t) => {
  const b = await withCraft(t);
  b.answers.push({ re: /a fox/, replies: [ONE, OK] });
  b.craft.start('pretend', 'a fox');
  await until(() => b.craft.list().length === 1 && !b.jobs.asides.length);
  const { id } = b.craft.list()[0];
  b.answers.length = 0;
  b.answers.push({ re: /red scarf/, replies: ['```\nred\n```', OK] }, { re: /blue hat/, replies: ['```\nblue\n```', OK] });
  b.craft.start('pretend', 'with a red scarf', { project: id });
  b.craft.start('pretend', 'with a blue hat', { project: id });
  await until(() => !b.jobs.asides.length);
  const p = b.craft.get(id), old = b.craft.shelf.before(id);
  assert.deepEqual([p.version, [...old.map((v) => v.source), p.source].sort()], [3, ['blue', 'one', 'red']]);
  for (const v of old.filter((x) => x.version)) assert.ok(b.craft.shelf.whereIs(p, v, v.files[0]), `version ${v.version} is still there`);
});

test('two different things at once do not mix', async (t) => {
  const b = await withCraft(t);
  b.answers.push({ re: /a fox/, replies: [ONE, OK] }, { re: /an owl/, replies: ['title: Fox\n```\nowl\n```', OK] });
  b.craft.start('pretend', 'a fox');
  b.craft.start('pretend', 'an owl');
  await until(() => b.craft.list().length === 2);
  assert.deepEqual(b.craft.list().map((p) => fs.readFileSync(p.files[0].path, 'utf8')).sort(), ['one', 'owl']);
  assert.equal(new Set(b.craft.list().map((p) => p.folder)).size, 2);
});

test('what goes wrong with the disk or the program is said in words that they understand', async (t) => {
  const cases = {
    ENOSPC: [(t) => t.mock.method(fsp, 'copyFile', async () => { throw Object.assign(new Error("ENOSPC: no space left on device, copyfile '/x' -> '/y'"), { code: 'ENOSPC', syscall: 'copyfile' }); }), /disk is full/i],
    EACCES: [(t) => t.mock.method(fsp, 'copyFile', async () => { throw Object.assign(new Error("EACCES: permission denied, copyfile '/x' -> '/y'"), { code: 'EACCES', syscall: 'copyfile' }); }), /not allowed|can’t write|couldn’t write/i],
    'no folder': [(t, b) => { const { mkdirSync } = fs; t.mock.method(fs, 'mkdirSync', (d, o) => { if (String(d).startsWith(b.docs)) throw Object.assign(new Error("ENOENT: no such file or directory, mkdir 'Z:\\\\'"), { code: 'ENOENT', syscall: 'mkdir' }); return mkdirSync(d, o); }); }, /documents/i],
    vanished: [(t, b) => (b.craft.craft.tools.get('pretend').make = ({ run }) => run('/nowhere/pretender', [])), /Pretender/],
  };
  for (const [name, [set, says]] of Object.entries(cases)) await t.test(name, async (t) => {
    const b = await withCraft(t);
    set(t, b);
    b.answers.push({ re: /a fox/, replies: [ONE, OK] });
    const job = b.craft.start('pretend', 'a fox');
    await until(() => job.ended);
    assert.equal(job.ended, 'failed');
    assert.match(job.problem, says);
    assert.doesNotMatch(job.problem, /E[A-Z]{4,}|copyfile|spawn|mkdir/);
    await until(() => !b.temp().length);
    assert.deepEqual(files(b.docs), []);
  });
});

test('a list of things from another version does not make Bob deaf', async (t) => {
  const b = await withCraft(t);
  b.craft.shelf.all = null;
  fs.mkdirSync(path.dirname(b.craft.shelf.file), { recursive: true });
  fs.writeFileSync(b.craft.shelf.file, JSON.stringify({ made: [{ id: 'a', tool: 'pretend', at: Date.now() }, { id: 'b', tool: 'gone', title: 7, at: Date.now(), files: null }, { id: 'c', tool: 'pretend', title: 'Fox', at: Date.now(), files: [null, {}] }] }));
  await b.talk.submit('make it bigger');
  await b.talk.submit('what time is it');
  assert.ok(b.captions.length);
  for (const { id } of b.craft.list()) { await b.craft.studio.handlers.view(); b.craft.studio.handlers.one(id); await b.craft.open(id); }
});

test('what lies beside a source keeps its name when something of the same name comes along', async (t) => {
  const seen = [], tool = pretend(), make1 = tool.make;
  tool.make = (o) => { seen.push(Object.fromEntries(o.inputs.map((i) => [i.name, fs.readFileSync(i.path, 'utf8')]))); return make1(o); };
  const b = await withCraft(t, tool), put = (d, text) => { const at = path.join(b.dir, d); fs.mkdirSync(at); fs.writeFileSync(path.join(at, 'Fox.txt'), text); return { path: path.join(at, 'Fox.txt') }; };
  b.answers.push({ re: /a fox/, replies: [ONE, OK] }, { re: /this one too/, replies: ['```\ntwo\n```', OK] });
  b.craft.start('pretend', 'a fox', { files: [put('a', 'old')] });
  await until(() => b.craft.list().length === 1 && !b.jobs.asides.length);
  b.craft.start('pretend', 'use this one too', { project: b.craft.list()[0].id, files: [put('b', 'new')] });
  await until(() => seen.length >= 2 && !b.jobs.asides.length);
  assert.deepEqual([seen[0], seen.at(-1)], [{ 'fox.txt': 'old' }, { 'fox.txt': 'old', 'fox-2.txt': 'new' }]);
});

test('a thing of last week whose folder was renamed or thrown away is gone on with all the same', async (t) => {
  for (const how of ['renamed', 'deleted', 'emptied']) {
    const b = await withCraft(t);
    b.answers.push({ re: /a fox/, replies: [ONE, OK] }, { re: /ake Fox/, replies: ['```\ntwo\n```', OK] });
    b.craft.start('pretend', 'a fox');
    await until(() => b.craft.list().length === 1 && !b.jobs.asides.length);
    const [p] = b.craft.list();
    p.at -= 7 * 24 * 3600e3;
    p.title = 'Fox Trot';
    if (how === 'renamed') fs.renameSync(p.folder, `${p.folder} mine`); else fs.rmSync(how === 'deleted' ? p.folder : p.files[0].path, { recursive: true });
    await b.talk.submit('make Fox Trot a bit wilder and give it a scarf');
    await until(() => b.craft.list()[0].version === 2);
    assert.equal(fs.readFileSync(b.craft.list()[0].files[0].path, 'utf8'), 'two');
  }
});

test('without a line the job waits, and without a key it says so', async (t) => {
  const b = await withCraft(t), { create } = b.agent.socket;
  b.agent.socket.create = async () => { throw Object.assign(new Error('That key does not work.'), { code: 'auth' }); };
  const job = b.craft.start('pretend', 'a fox');
  await until(() => job.ended);
  assert.equal(job.ended, 'failed');
  assert.match(job.problem, /key/);
  b.agent.socket.create = create;
});

test('what is said to Bob or about the room is no change of what was made last', async (t) => {
  const photo = require('../src/main/craft/tools/photo');
  for (const s of ['turn the music up', 'turn up the volume', 'turn it off', 'turn off the light', 'Turn on the lights, please.', 'it’s cold in here', 'turn the heating down', 'turn on dark mode']) assert.equal(photo.follows(s), false, s);
  for (const s of ['turn it to the left', 'make it brighter', 'turn the light up a bit', 'make it darker', 'turn it into black and white', 'crop it tighter', 'warmer', 'less contrast', 'put my name on it as text']) assert.equal(photo.follows(s), true, s);
  const b = await withCraft(t), started = [], { aside } = b.jobs;
  b.jobs.aside = function (text, o) { if (!o?.mark?.tool) return aside.call(this, text, o); started.push(text.charAt(0).toUpperCase() + text.slice(1)); return { id: 'x', over: Promise.resolve() }; };
  b.craft.shelf.all = [{ id: 'a', tool: 'pretend', title: 'Fox', source: '1', files: [], folder: '', version: 1, at: Date.now() }];
  await b.talk.submit('give it a long red tail');
  for (const s of ['take a break', 'take me to the settings', 'now play some music', 'another question', 'less talking please', 'merge the two pdf files', 'fix my printer']) await b.talk.submit(s), await b.idle();
  assert.deepEqual(started, ['Give it a long red tail']);
});

test('an answer of nothing but empty lines does not make Bob stand still', async (t) => {
  const b = await withCraft(t), run = b.craft.studio.during({ id: 'x' }, { key: 'pretend' }, { critic: {}, think: async () => '\n'.repeat(60000) }), from = Date.now();
  require('../src/main/craft/source').read(await run.think([], {}));
  b.craft.studio.over({ id: 'x' });
  assert.ok(Date.now() - from < 1500, `${Date.now() - from} ms`);
});

test('a change is for what is being made just now, and not for the thing before it', async (t) => {
  const b = await withCraft(t), tool = b.craft.craft.tools.get('pretend'), make1 = tool.make;
  let go; const gate = new Promise((r) => (go = r));
  tool.make = async (o) => { await gate; return make1(o); };
  b.craft.shelf.all = [{ id: 'a', tool: 'pretend', title: 'Snowy Owl', request: 'an owl', brief: 'an owl', source: '1', files: [], folder: '', version: 1, at: Date.now() - 60000 }];
  b.answers.push({ re: /a fox/, replies: [ONE, ONE, OK, OK, OK] }, { re: /scarf/, replies: ['```\ntwo\n```', '```\nthree\n```', OK, OK, OK] });
  await b.talk.submit('make me a pretend thing of a fox');
  await until(() => b.jobs.asides.length === 1);
  await b.talk.submit('now add a hat');
  assert.deepEqual(b.jobs.asides.map((j) => [j.project, j.said]), [['', ['Now add a hat']]]);
  // And by its name the other one all the same, but not twice at once.
  await b.talk.submit('give the snowy owl a scarf');
  await until(() => b.jobs.asides.length === 2);
  await b.talk.submit('give the snowy owl a longer beak');
  assert.deepEqual(b.jobs.asides.map((j) => j.project), ['', 'a']);
  assert.match(b.jobs.asides[1].said.join() + b.jobs.asides[1].text, /longer beak/);
  go();
  await until(() => !b.jobs.asides.length);
});

test('changes that are begun over and over and never closed do not make Bob stand still', () => {
  const { read } = require('../src/main/craft/source'), from = Date.now();
  assert.deepEqual(read('```change\n' + '<<<<\na\n====\n'.repeat(1300)).change, []);
  assert.ok(Date.now() - from < 1000, `${Date.now() - from} ms`);
  // What was closed before the answer broke off still counts.
  assert.deepEqual(read('```change\n<<<<\na\n====\nb\n>>>>\n<<<<\nc\n====\nd').change, [['a', 'b']]);
});
