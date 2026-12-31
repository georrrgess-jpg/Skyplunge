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
  const b = await bob(t), { ctx } = b, more = { aidesOk: [], aidesPrefer: {}, claudeCode: true, claudeCodeTold: false, ...o.settings }, { settings } = ctx, { get } = settings, asked = [], here = o.here || [];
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
  // As the reader of the model's lines really makes them.
  const { parseLine } = require('../src/main/parser');
  for (const l of ['press Send prompt', 'press Send message', 'key enter', 'key space', 'key ctrl+enter', 'type one\\ntwo']) assert.match(guard(parseLine(l), CHATGPT), /only the user sends/, `${l} ${JSON.stringify(parseLine(l))}`);
  assert.match(guard(parseLine('key enter'), { title: 'HuggingChat - Google Chrome', exe: 'chrome' }), /only the user sends/);
  assert.equal(guard({ op: 'write', text: 'Two\nlines' }, CHATGPT), '');
  assert.equal(guard({ op: 'press', name: 'New chat' }, CHATGPT), '');
  b.input.windows = [CLAUDE];
  await assert.rejects(b.agent.execute({ op: 'key', combos: [['enter']] }, { notes: [] }), (e) => e.pushedBack === true);
});

test('“take that answer”: marked or just copied, never read off the page, and else he says which button copies it', async (t) => {
  const b = await rigged(t);
  b.next = CHATGPT;
  await b.say('ask ChatGPT for three names for a cat');
  b.input.windows = [CHATGPT];
  assert.match(await b.say('take that answer'), /^(?:.*\| )?Press the copy button under ChatGPT’s answer.* say it again\.$/, 'the prompt on the clipboard is not the answer');
  const reads = [];
  b.uia.text = async (...a) => (reads.push(a), 'You said:\nthree names for a cat\nChatGPT said:\nMiso, Pixel and Juno.');
  assert.match(await b.say('take that answer'), /Press the copy button/);
  assert.match(await b.say('check that answer'), /Press the copy button/);
  assert.deepEqual(reads, [], 'what stands on the page is not looked at');
  await b.ctx.clip.clipboard.writeText('Miso is the best name of all.');
  assert.match(await b.say('take that answer'), /I have it: 7 words from ChatGPT/);
  b.mark = 'Miso, Pixel and Juno are three good names for a cat.';
  assert.match(await b.say('take that answer'), /I have it: 11 words from ChatGPT/);
  assert.equal(b.aides.inside.state().got.get('chatgpt').text, b.mark);
  assert.deepEqual(enters(b), []);
});

test('what was copied long ago, or is the answer of somebody else, is not taken for the new one', async (t) => {
  const b = await rigged(t), copy = (x) => b.ctx.clip.clipboard.writeText(x);
  await copy('My shopping list: milk and bread.');
  b.input.windows = [WORD];
  assert.match(await b.say('take ChatGPT’s answer'), /Press the copy button under ChatGPT/, 'nobody was asked anything');
  b.next = CHATGPT;
  await b.say('ask ChatGPT for a name for a cat');
  assert.match(await b.say('take that answer'), /Press the copy button under ChatGPT/);
  await copy('Miso would be a lovely name.');
  assert.match(await b.say('take that answer'), /6 words from ChatGPT/);
  b.next = CLAUDE;
  await b.say('ask Claude for a name for a dog');
  await copy('Miso would be a lovely name.');
  assert.match(await b.say('take that answer'), /Press the copy button under Claude/, 'that one was ChatGPT’s');
  await copy('Rex.');
  assert.match(await b.say('take that answer'), /1 words? from Claude/);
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
  const b = await rigged(t, { here: ['claude-code'], settings: { ends: 'all' } }), d = sums(b);
  b.ctx.app.getPath = () => b.dir;
  assert.match(await b.say('let Claude Code fix the tests in my sums project'), /Claude Code gets that, in “sums”/);
  await until(() => b.aides.inside.tools && fs.readFileSync(path.join(d, 'sum.js'), 'utf8').includes('+') && b.captions.some((c) => /test/i.test(c) && /pass/i.test(c)), 15000);
  assert.equal(b.asked.length, 1);
  assert.match(b.asked[0], /May I give jobs to Claude Code\?.*sums.*tests.*your own plan/s);
  assert.deepEqual(b.more.aidesOk, ['claude-code:change:plan']);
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

const quiet = (b) => until(() => !b.talk.jobs.asides.some((j) => j.state === 'background' || j.state === 'waiting'), 15000);
const broken = (d) => /a - b/.test(fs.readFileSync(path.join(d, 'sum.js'), 'utf8'));

test('while the name of a folder is asked for, only a name is one', async (t) => {
  const b = await rigged(t, { here: ['claude-code'], settings: { aidesOk: ['claude-code:change:plan'] } }), d = sums(b);
  assert.match(await b.say('let Claude Code fix the tests in my zebra project'), /can’t find a folder/);
  await b.say('no, forget the sums');
  await quiet(b);
  assert.ok(broken(d));
  await b.say('let Claude Code fix the tests in my zebra project');
  await b.say('sums');
  await quiet(b);
  assert.equal(broken(d), false);
  assert.match(b.asked.at(-1), /Let Claude Code work in .*sums\?/, 'it was found by its name, so it is shown once');
});

test('a yes to reading is none to changing, and not for another payer', async (t) => {
  const b = await rigged(t, { here: ['claude-code'] }), d = sums(b);
  await b.say('ask Claude Code why the tests fail in my sums project');
  await quiet(b);
  assert.match(b.asked[0], /only read/);
  assert.ok(broken(d));
  await b.say('let Claude Code fix the tests in my sums project');
  await quiet(b);
  assert.equal(b.asked.length, 2);
  assert.deepEqual(b.more.aidesOk, ['claude-code:look:plan', 'claude-code:change:plan']);
  const { state } = b.aides.inside.tools;
  b.aides.inside.tools.state = async function (...a) { return { ...(await state.apply(this, a)), pay: 'key' }; };
  await b.say('let Claude Code fix the tests in my sums project');
  await quiet(b);
  assert.match(b.asked[2], /paid per use/);
});

test('what came out of one step goes to the next AI without keys, and with personal details only after a yes', async (t) => {
  let yes = false;
  const b = await rigged(t, { yes: () => yes }), { book } = b.aides.inside;
  const p = book.add({ title: 'Flyer', goal: 'A flyer', steps: [{ title: 'Facts', who: 'claude', what: 'Collect the facts.' }, { title: 'Text', who: 'chatgpt', what: 'Write the text.', needs: [1] }] });
  await b.aides.go(p.id, 1);
  b.input.windows = [CLAUDE];
  b.mark = `Ring +1 613 555 0142. The key is sk-proj-${'a1B2'.repeat(10)}.`;
  await b.say('take that answer');
  b.mark = '';
  assert.equal(p.steps[0].state, 'done');
  await b.aides.go(p.id, 2);
  assert.match(b.asked.at(-1), /phone number.*ChatGPT/);
  assert.match(await b.clip(), /PHONE/);
  assert.doesNotMatch(await b.clip(), /555 0142|a1B2a1B2/);
});

test('“stop” while he asks: nothing is copied, opened or marked as given', async (t) => {
  const b = await rigged(t);
  let answer;
  b.ctx.parts.crew.ask = () => new Promise((r) => (answer = r));
  b.input.windows = [WORD];
  b.mark = 'Call +1 613 555 0142.';
  b.ctx.clip.clipboard.writeText('mine');
  const going = b.talk.submit('ask Claude to make this friendlier');
  await until(() => answer);
  b.talk.emit('stopped', true);
  answer(true);
  await going;
  await b.answered();
  assert.equal(await b.clip(), 'mine');
  assert.ok(!b.log.some((l) => /^url/.test(l)), b.log.join());
});

test('an answer finds its step after a new start, and an old comparison leaves it alone', async (t) => {
  const b = await rigged(t), { book } = b.aides.inside;
  const p = book.add({ title: 'Flyer', goal: 'A flyer', steps: [{ title: 'Text', who: 'claude', what: 'Write the text.' }, { title: 'Read it', who: 'you', what: 'Read it.', needs: [1] }] });
  book.step(p, 1, { state: 'waiting' });
  b.input.windows = [CLAUDE];
  b.mark = 'Come to our summer fair on the green.';
  assert.match(await b.say('take that answer'), /for “Text”, saved as/);
  assert.equal(p.steps[0].state, 'done');
  b.mark = '';
  b.next = CHATGPT;
  await b.say('compare what ChatGPT and Claude say about the height of Mount Everest');
  await b.say('ask ChatGPT for three names for a cat');
  b.mark = 'Miso, Pixel and Juno.';
  assert.match(await b.say('take that answer'), /I have it: 4 words from ChatGPT/);
});

test('“give it to Claude” right after a prompt means the prompt, and what they copied meanwhile is never pasted or taken', async (t) => {
  const b = await rigged(t);
  b.input.windows = [CHATGPT];
  b.mark = 'Miso, Pixel and Juno.';
  await b.say('take that answer');
  b.mark = '';
  await b.say('write me a prompt for Claude that explains black holes to children');
  b.next = CLAUDE;
  await b.say('give it to Claude');
  assert.match(b.pasted.at(-1)['text/plain'], /black holes/);
  const n = b.pasted.length;
  b.input.windows = [WORD];
  const { openLink } = b.ctx;
  b.ctx.openLink = async (u) => { await openLink(u); b.ctx.clip.clipboard.writeText('my private note'); };
  assert.match(await b.say('ask Claude how tides work'), /copied something else/);
  assert.equal(b.pasted.length, n);
});

test('a step that is only to look at things ends, and one that was left out stays out', async (t) => {
  const b = await rigged(t, { here: ['claude-code'], settings: { aidesOk: ['claude-code:change:plan'] } }), d = sums(b), { book } = b.aides.inside;
  const p = book.add({ title: 'Sums', goal: 'Sums', kind: 'code', steps: [{ title: 'Review', who: 'claude-code', what: 'Review the code. Change nothing.' }, { title: 'Fix', who: 'claude-code', what: 'Fix the sum.' }] }, { folder: d });
  await b.aides.go(p.id, 1);
  await quiet(b);
  assert.equal(p.steps[0].state, 'done');
  await b.aides.go(p.id, 2);
  assert.match((await b.aides.handOver('claude-code', 'fix the sum', { dir: d, sure: true })).answer, /job going on in “sums” already/);
  book.step(p, 2, { state: 'skipped' });
  await quiet(b);
  assert.equal(p.steps[1].state, 'skipped');
});

test('with a project from before, a private session leaves nothing on the disk', async (t) => {
  const b = await rigged(t), { book } = b.aides.inside, p = book.add({ title: 'Flyer', goal: 'A flyer', kind: 'code', steps: [{ title: 'Text', who: 'claude', what: 'Write the text.' }] });
  b.more.keepUndo = 0;
  await b.aides.go(p.id, 1);
  b.input.windows = [CLAUDE];
  b.mark = 'The secret garden party is on Monday.';
  await b.say('take that answer');
  assert.match(await b.say('write the handover notes for the flyer project'), /write nothing down/);
  const all = fs.readdirSync(b.dir, { recursive: true }).map((f) => path.join(b.dir, f)).filter((f) => fs.statSync(f).isFile() && !/History|history|jobs/.test(f));
  assert.deepEqual(all.filter((f) => /secret garden/.test(fs.readFileSync(f, 'utf8'))), []);
  assert.deepEqual(p.files, []);
  // A project of the private session itself goes when that has ended.
  await b.say('help me write a guide for new volunteers with Claude');
  assert.equal(b.aides.projects().length, 2);
  b.more.keepUndo = 30;
  assert.equal((await b.aides.view()).projects.length, 1);
});

test('what they copied stays theirs: “give it to ChatGPT” then brings the prompt, and only then does the step wait', async (t) => {
  const b = await rigged(t), { book } = b.aides.inside, { openLink } = b.ctx;
  const p = book.add({ title: 'Flyer', goal: 'A flyer', steps: [{ title: 'Text', who: 'chatgpt', what: 'Write about the summer fair.' }] });
  b.next = CHATGPT;
  b.ctx.openLink = async (u) => { await openLink(u); b.ctx.clip.clipboard.writeText('my private note'); };
  const r = await b.aides.go(p.id, 1);
  assert.match(r.answer, /copied something else/);
  assert.doesNotMatch(r.answer, /take that answer/);
  assert.equal(p.steps[0].state, 'open');
  b.ctx.openLink = openLink;
  await b.say('give it to ChatGPT');
  assert.match(b.pasted.at(-1)['text/plain'], /summer fair/);
  assert.ok(!b.pasted.some((x) => /private note/.test(x['text/plain'])));
  assert.equal(p.steps[0].state, 'waiting');
});

test('one that hangs is over at “stop”, and nothing waits in silence behind a question', async (t) => {
  const b = await rigged(t), { openLink } = b.ctx;
  b.next = CHATGPT;
  let hangs = false, answer;
  b.ctx.openLink = () => { hangs = true; return new Promise(() => {}); };
  const first = b.talk.submit('ask ChatGPT how tides work');
  await until(() => hangs);
  b.talk.emit('stopped', true);
  await first;
  b.ctx.openLink = openLink;
  assert.match(await b.say('ask ChatGPT how tides work'), /in the box/);
  b.ctx.parts.crew.ask = () => new Promise((r) => (answer = r));
  b.input.windows = [WORD];
  b.mark = 'Call +1 613 555 0142.';
  const second = b.aides.inside.run({ do: 'ask', aide: 'claude', wish: 'make this friendlier' });
  await until(() => answer);
  assert.match((await b.aides.inside.run({ do: 'ask', aide: 'claude', wish: 'explain tides' })).answer, /Answer my question first/);
  answer(false);
  await second;
});

test('a step that keeps a rule is still one that changes files, and a plain box may be clicked', async (t) => {
  const b = await rigged(t, { here: ['claude-code'], settings: { aidesOk: ['claude-code:change:plan'] } }), d = sums(b), { book, guard } = b.aides.inside;
  const p = book.add({ title: 'Sums', goal: 'Sums', kind: 'code', steps: [{ title: 'Sounds', who: 'claude-code', what: 'Correct the sum. Do not change the rules.' }] }, { folder: d });
  await b.aides.go(p.id, 1);
  await quiet(b);
  assert.equal(broken(d), false);
  const { parseLine } = require('../src/main/parser');
  for (const l of ['press Ask anything', 'press Create image']) assert.equal(guard(parseLine(l), CHATGPT), '', l);
});

test('a project planned beside a private window stays until Bob is closed, and is not written down', async (t) => {
  const b = await rigged(t);
  b.agent.assistPrivate = () => true;
  await b.say('help me write a guide for new volunteers with Claude');
  b.agent.assistPrivate = () => false;
  assert.equal((await b.aides.view()).projects.length, 1);
  assert.doesNotMatch(fs.existsSync(path.join(b.dir, 'ai-projects.json')) ? fs.readFileSync(path.join(b.dir, 'ai-projects.json'), 'utf8') : '', /volunteer/i);
});

test('Claude Code is started by himself only once its switch is on', async (t) => {
  const { DEFAULTS } = require('../src/main/settings'), { CLAUDE_CODE_AT_FIRST } = require('../src/main/aides/terms');
  assert.equal(DEFAULTS.claudeCode, CLAUDE_CODE_AT_FIRST);
  assert.equal(CLAUDE_CODE_AT_FIRST, false, 'off until the user switches it on');
  // Even a yes from before does not start it.
  const b = await rigged(t, { here: ['claude-code'], settings: { claudeCode: false, aidesOk: ['claude-code:change:plan'] } }), d = sums(b), before = fs.readFileSync(path.join(d, 'sum.js'), 'utf8');
  const first = await b.aides.handOver('claude-code', 'fix the failing test', { dir: d, sure: true });
  assert.match(first.answer, /on the clipboard.*paste it\. If I’m to start it myself, there is a switch for that under AI projects\.$/);
  assert.ok(!first.job);
  assert.match(await b.clip(), /failing test/);
  assert.doesNotMatch((await b.aides.handOver('claude-code', 'fix the failing test', { dir: d, sure: true })).answer, /switch/, 'said once');
  assert.equal(fs.readFileSync(path.join(d, 'sum.js'), 'utf8'), before);
  assert.deepEqual(b.asked, []);
  const shown = (await b.aides.view()).tools.find((s) => s.key === 'claude-code');
  assert.deepEqual([shown.allowed, shown.off], [false, true]);
});

test('switched off while the question for the folder stands there, it does not begin', async (t) => {
  const b = await rigged(t, { here: ['claude-code'], yes: () => { b.more.claudeCode = false; return true; } }), d = sums(b), before = fs.readFileSync(path.join(d, 'sum.js'), 'utf8');
  const { job } = await b.aides.handOver('claude-code', 'fix the failing test', { dir: d, sure: true });
  await until(() => !b.talk.jobs.asides.includes(job) || !['background', 'waiting'].includes(job.state), 15000);
  assert.equal(b.asked.length, 1);
  assert.equal(fs.readFileSync(path.join(d, 'sum.js'), 'utf8'), before);
});

test('“start Claude Code” is no word about the switch', () => {
  const e = require('../src/main/self/catalogue').catalogue().by.get('claudeCode'), on = (s) => e.wants.find(([re]) => re.test(s))?.[1];
  assert.deepEqual(['you may start claude code yourself', "don't start claude code any more", 'start claude code', "don't start claude code, just tell me what is wrong"].map(on), [true, false, undefined, undefined]);
  assert.match(e.risk(false, true), /your own sign-in, and Anthropic has terms/);
  assert.equal(e.risk(true, false), '');
});
