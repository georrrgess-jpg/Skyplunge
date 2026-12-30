'use strict';
// Working with other AIs in the real session (src/main/parts/aides.js), on a pretend desk: windows, clipboard and answers are
// made up, and the program that does a job is the stand-in of test/aides-stand-ins.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Tools } = require('../src/main/aides/tools');
const { run } = require('../src/main/craft/run');
const { bob, until } = require('./crew-rig');

const STAND = path.join(__dirname, 'aides-stand-ins', 'aide.js');
const CHATGPT = { id: 5, title: 'ChatGPT - Google Chrome', exe: 'chrome', front: true }, CLAUDE = { id: 6, title: 'Claude - Google Chrome', exe: 'chrome', front: true }, WORD = { id: 7, title: 'Letter.docx - Word', exe: 'winword', front: true };
/** @param o { state: of the stand-in, here: which programs are on this PC, yes: the answer to questions, key: a key for the model */
async function rigged(t, o = {}) {
  const b = await bob(t), { ctx } = b, more = { aidesOk: [], aidesPrefer: {}, ...o.settings }, { settings } = ctx, { get } = settings, asked = [], here = o.here || [];
  const names = { 'claude-code': 'claude', codex: 'codex', 'gemini-cli': 'gemini' };
  Object.assign(settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p), key: () => (o.key ? 'k' : '') });
  ctx.aideTools = new Tools({ env: {}, look: (key) => (here.includes(key) ? { file: process.execPath, args: [STAND], key } : null), run: (f, args, how) => run(f, args, { ...how, env: { ...how.env, AIDE_STANDS: o.state || '', AIDE_WHICH: names[here[0]] } }) });
  ctx.uia = b.uia;
  ctx.aideTimes = { box: 120, look: 5 };
  ctx.parts.crew.ask = async (q) => (asked.push(q), typeof o.yes === 'function' ? o.yes(q) : o.yes !== false);
  ctx.parts.text = { inside: { selected: { take: async () => (b.mark ? { text: b.mark } : null), copiedLines: async () => { const s = await b.clip(); return s ? { text: s } : null; } } } };
  ctx.openLink = async (u) => { b.log.push(`url ${u}`); if (b.next) b.input.windows = [b.next]; };
  ctx.shell = { openPath: async (f) => b.log.push(`open ${f}`) };
  b.clip = () => ctx.clip.clipboard.readText();
  b.aides = ctx.parts.aides = require('../src/main/parts/aides')(ctx);
  t.after(() => { require('../src/main/packs/aides').aides = null; });
  b.asked = asked; b.more = more;
  b.say = async (text) => { const n = b.captions.length; await b.talk.submit(text); await b.answered(); return b.captions.slice(n).join(' | '); };
  return b;
}
const enters = (b) => b.log.filter((l) => /enter|^type /.test(l));
const sums = (b) => {
  delete process.env.NODE_TEST_CONTEXT; // else the tests of the pretended project would be skipped as part of this run
  const d = path.join(b.dir, 'sums');
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, 'sum.js'), 'module.exports = (a, b) => a - b;\n');
  fs.writeFileSync(path.join(d, 'package.json'), '{"name":"sums","scripts":{"test":"node --test"}}');
  fs.writeFileSync(path.join(d, 'sum.test.js'), "require('node:test')('sum', () => require('node:assert').equal(require('./sum')(2, 3), 5));\n");
  return d;
};

test('a prompt goes into the box, or onto the clipboard, and is never sent', async (t) => {
  const b = await rigged(t);
  b.next = CHATGPT;
  assert.match(await b.say('ask ChatGPT how tides work'), /in the box at ChatGPT\. Read it over and press send yourself/);
  assert.match(b.pasted.at(-1)['text/plain'], /tides/);
  assert.ok(b.log.some((l) => /^url https:\/\/chatgpt\.com/.test(l)));
  // Without a certain place for the text it stays on the clipboard.
  b.uia.editable = false;
  const n = b.pasted.length;
  b.next = CLAUDE;
  assert.match(await b.say('ask Claude how tides work'), /on the clipboard/);
  assert.equal(b.pasted.length, n);
  // Midjourney allows no program at its page.
  b.uia.editable = true;
  b.next = { id: 8, title: 'Midjourney - Google Chrome', exe: 'chrome', front: true };
  assert.match(await b.say('make a picture of a fox in the snow with Midjourney'), /doesn’t allow programs/);
  assert.equal(b.pasted.length, n);
  assert.deepEqual(enters(b), []);
});

test('nothing is pasted into a window of somebody else, nor into a password', async (t) => {
  const b = await rigged(t);
  b.next = WORD;
  assert.match(await b.say('ask ChatGPT how tides work'), /on the clipboard/);
  b.next = CHATGPT;
  b.uia.focusedIsPassword = async () => true;
  assert.match(await b.say('ask ChatGPT how tides work'), /on the clipboard/);
  assert.equal(b.pasted.length, 0);
});

test('keys never go along, and what is personal only after a yes', async (t) => {
  let yes = false;
  const b = await rigged(t, { yes: () => yes });
  b.input.windows = [WORD];
  b.mark = `Call me at +1 613 555 0142 or dana@bakery.invalid. The key is sk-proj-${'a1B2'.repeat(10)}.`;
  await b.say('ask Claude to make this friendlier');
  const without = await b.clip();
  assert.equal(b.asked.length, 1);
  assert.doesNotMatch(without, /555 0142|dana@bakery|a1B2a1B2/);
  yes = true;
  await b.say('ask Claude to make this friendlier');
  assert.match(await b.clip(), /dana@bakery\.invalid/);
  assert.doesNotMatch(await b.clip(), /a1B2a1B2/);
});

test('his own hands are kept from sending there, and nowhere else', async (t) => {
  const b = await rigged(t), { guard } = b.aides.inside;
  for (const c of [{ op: 'key', combos: [['enter']] }, { op: 'press', name: 'Send prompt' }, { op: 'write', text: 'Hello\n' }, { op: 'wait', then: { op: 'key', combos: [['ctrl', 'enter']] } }]) {
    assert.match(guard(c, CHATGPT), /only the user sends/, JSON.stringify(c));
    assert.equal(guard(c, WORD), '');
  }
  assert.equal(guard({ op: 'write', text: 'Two\nlines' }, CHATGPT), '');
  assert.equal(guard({ op: 'press', name: 'New chat' }, CHATGPT), '');
  b.input.windows = [CLAUDE];
  await assert.rejects(b.agent.execute({ op: 'key', combos: [['enter']] }, { notes: [] }), (e) => e.pushedBack === true);
});

test('“take that answer”: marked, copied, or read once from the page, and said when unsure', async (t) => {
  const b = await rigged(t);
  b.next = CHATGPT;
  await b.say('ask ChatGPT for three names for a cat');
  b.input.windows = [CHATGPT];
  assert.match(await b.say('take that answer'), /can’t tell where the answer begins/, 'the prompt on the clipboard is not the answer');
  b.mark = 'Miso, Pixel and Juno are three good names for a cat.';
  assert.match(await b.say('take that answer'), /I have it: 11 words from ChatGPT/);
  assert.equal(b.aides.inside.state().got.get('chatgpt').text, b.mark);
  assert.deepEqual(enters(b), []);
});

test('two are asked the same, one after the other, and compared', async (t) => {
  const b = await rigged(t);
  b.next = CHATGPT;
  assert.match(await b.say('compare what ChatGPT and Claude say about the height of Mount Everest'), /Then it’s Claude’s turn/);
  const first = b.pasted.at(-1)['text/plain'];
  b.mark = 'Mount Everest is 8,849 metres high, as measured in 2020.';
  b.next = CLAUDE;
  assert.match(await b.say('take that answer'), /I have ChatGPT’s answer/);
  assert.equal(b.pasted.at(-1)['text/plain'], first, 'word for word the same');
  b.mark = 'Mount Everest is 8,848 metres high.';
  await b.say('take that answer');
  await until(() => b.captions.some((c) => /different figures/.test(c)));
  assert.equal(b.aides.inside.state().pair, null);
});

test('Claude Code does a job: one question, the files, the project’s own tests, and no question the next time', async (t) => {
  const b = await rigged(t, { here: ['claude-code'] }), d = sums(b);
  b.ctx.app.getPath = () => b.dir;
  assert.match(await b.say('let Claude Code fix the tests in my sums project'), /Claude Code gets that, in “sums”/);
  await until(() => b.aides.inside.tools && fs.readFileSync(path.join(d, 'sum.js'), 'utf8').includes('+') && b.captions.some((c) => /test/i.test(c) && /pass/i.test(c)), 15000);
  assert.equal(b.asked.length, 1);
  assert.match(b.asked[0], /May I give jobs to Claude Code\?.*sums.*tests.*your own plan/s);
  assert.deepEqual(b.more.aidesOk, ['claude-code']);
  await b.say('let Claude Code fix the tests in my sums project');
  await until(() => !b.talk.jobs.asides.some((j) => j.state === 'background'), 15000);
  assert.equal(b.asked.length, 1);
});

test('a no, a program that is missing, and one that is not signed in', async (t) => {
  const no = await rigged(t, { here: ['claude-code'], yes: false }), d = sums(no);
  await no.say('let Claude Code fix the tests in my sums project');
  await until(() => !no.talk.jobs.asides.some((j) => j.state === 'background'));
  assert.match(fs.readFileSync(path.join(d, 'sum.js'), 'utf8'), /a - b/);
  assert.deepEqual(no.more.aidesOk, []);
  assert.match(await (await rigged(t)).say('let Claude Code fix the tests in my sums project'), /isn’t on this PC/);
  assert.match(await (await rigged(t, { here: ['claude-code'], state: 'login' })).say('let Claude Code fix the tests in my sums project'), /isn’t signed in/);
});

test('Codex with a subscription is prepared for the user and not started', async (t) => {
  const b = await rigged(t, { here: ['codex'] }), d = sums(b);
  assert.match(await b.say('let Codex fix the tests in my sums project'), /on the clipboard/);
  assert.match(await b.clip(), /tests/);
  assert.match(fs.readFileSync(path.join(d, 'sum.js'), 'utf8'), /a - b/);
});

test('a project goes from step to step, with the answer kept as a file, and is there after a new start', async (t) => {
  const b = await rigged(t);
  b.next = CLAUDE;
  assert.match(await b.say('help me write a guide for new volunteers with Claude'), /is planned in \d steps/);
  const [p] = b.aides.projects();
  assert.ok(p.steps.some((s) => s.who === 'claude'));
  for (let i = 0; i < 8 && b.aides.get(p.id).steps.find((s) => s.state === 'open').who === 'you'; i++) await b.say('that step is done: for people of all ages');
  for (let i = 0; i < 3 && !b.aides.get(p.id).steps.some((s) => s.state === 'waiting'); i++) { await b.say('do the next step'); await until(() => !b.aides.get(p.id).steps.some((s) => s.state === 'going')); }
  assert.ok(b.aides.get(p.id).steps.some((s) => s.state === 'waiting'), JSON.stringify(b.aides.get(p.id).steps.map((s) => [s.who, s.state])));
  b.mark = 'Welcome to the team. '.repeat(40);
  const said = await b.say('take that answer');
  assert.match(said, /saved as/);
  const file = b.aides.get(p.id).files.at(-1).path;
  assert.match(fs.readFileSync(file, 'utf8'), /Welcome to the team/);
  const { Projects } = require('../src/main/aides/projects');
  assert.equal(new Projects({ file: path.join(b.dir, 'ai-projects.json') }).list()[0].title, p.title);
  assert.deepEqual(enters(b), []);
});

test('nothing of a private session is kept', async (t) => {
  const b = await rigged(t, { settings: { keepUndo: 0 }, here: ['claude-code'] });
  sums(b);
  await b.say('help me write a guide for new volunteers with Claude');
  assert.equal(b.aides.projects().length, 1);
  assert.doesNotMatch(fs.existsSync(path.join(b.dir, 'ai-projects.json')) ? fs.readFileSync(path.join(b.dir, 'ai-projects.json'), 'utf8') : '', /volunteer/i);
  await b.say('let Claude Code fix the tests in my sums project');
  await until(() => !b.talk.jobs.asides.some((j) => j.state === 'background'), 15000);
  assert.deepEqual(b.more.aidesOk, []);
});

test('the model hands over with one line, and only hears of it when an AI is spoken of', async (t) => {
  const b = await rigged(t), pack = require('../src/main/packs/aides'), batch = { notes: [] };
  assert.ok(pack.when.test('put this into ChatGPT') && !pack.when.test('write a letter to my landlord') && !pack.when.test('open Word'));
  b.next = CHATGPT;
  await pack.ops.aide.run(b.agent, pack.ops.aide.parse('chatgpt: explain tides to a child of 9'), { batch });
  assert.match(batch.notes.join(), /press send yourself/);
  await assert.rejects(pack.ops.aide.run(b.agent, { name: 'nobody', text: 'x' }, { batch }), /know no AI/);
  assert.throws(() => pack.ops.aide.parse('chatgpt'), /colon/);
});
