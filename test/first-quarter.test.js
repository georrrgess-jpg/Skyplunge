'use strict';
// What somebody meets in the first quarter of an hour with 9.0: no Blender, perhaps no key yet, and the examples on the page Studio.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { everyone } = require('./all-parts');
const { studio, until } = require('./studio-rig');
const { pageFor } = require('../src/main/self/pages');
const { trouble } = require('../src/main/talk/troubles');
const { telling } = require('../src/main/crew/telling');

test('“show me what you can make” leads to the Studio', () => {
  for (const s of ['show me what you can make', 'show me the things you can make', 'show me everything you can create for me', 'what can you make', 'what can you build for me']) assert.equal(pageFor(s)?.page, 'studio', s);
  for (const s of ['what\'s new', 'what is new in bob 9', 'what\'s new with you']) assert.equal(pageFor(s)?.page, 'news', s);
  for (const s of ['what\'s new in the world', 'what\'s new with anna', 'what\'s new on netflix']) assert.equal(pageFor(s), null, s);
  assert.equal(pageFor('which programs can you use')?.page, 'studio');
  for (const s of ['what can you make from eggs and rice', 'what can you make of this', 'show me how to make bread', 'what can i make']) assert.notEqual(pageFor(s)?.page, 'studio', s);
});

test('a program that is missing is said before the work, not promised', async (t) => {
  const b = await everyone(t, { real: true }), { craft } = b.parts.craft, lines = [];
  craft.finder.where = async () => null; // whatever is on this computer
  craft.there.set('blender', false);
  b.talk.on('caption', (c) => c.text && lines.push(c.text));
  await b.talk.submit('write an essay about foxes and make a 3D fox');
  await until(() => lines.some((l) => /Blender/.test(l)));
  assert.match(lines[0], /^Blender isn’t on this PC.* do the rest: “Essay about foxes”/);
  assert.ok(!lines.some((l) => /at once, with Blender/.test(l)));
});

test('“open it” right after something is ready opens it, without the model', async (t) => {
  const b = await everyone(t, {}), { shelf } = b.ctx.parts.craft, file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'bob-open-')), 'fox.png');
  fs.writeFileSync(file, 'x');
  t.after(() => fs.rmSync(path.dirname(file), { recursive: true, force: true }));
  shelf.list = () => [{ id: 'f', title: 'Low-poly fox', tool: 'picture', at: Date.now(), version: 1, files: [{ path: file }] }];
  const takes = async (text) => { const got = await b.route(text, { wait: 60 }); return /Here it is/.test(got.said || ''); };
  const fresh = () => (b.agent.history = [{ role: 'bob', text: '“Low-poly fox” is ready. It’s in Documents.' }]);
  for (const s of ['open it', 'Open it, please', 'show me that']) { fresh(); assert.ok(await takes(s), s); }
  fresh().push({ role: 'user', text: 'nice, thank you' }, { role: 'bob', text: 'You’re welcome.' });
  assert.ok(await takes('open it'), 'thanks are nothing else');
  fresh().push({ role: 'user', text: 'who was Ada Lovelace' }, { role: 'bob', text: 'A mathematician.' });
  assert.ok(!(await takes('open it')), 'something else was spoken of since');
});

test('without a key he says so and begins nothing', async (t) => {
  const b = await everyone(t, {}), was = b.ctx.settings.key;
  b.ctx.settings.key = () => '';
  t.after(() => (b.ctx.settings.key = was));
  const got = await b.route('make a lo-fi beat', { wait: 100 });
  assert.match([got.said, ...b.captions].join(' '), /need your OpenAI key .*Settings/);
  assert.equal(b.talk.jobs.asides.length, 0);
  const none = Object.assign(new Error('I need your OpenAI key for that. You can add it in Settings.'), { name: 'ApiError', code: 'auth' });
  assert.match(trouble(none, { title: 'Write a poem' }), /^I have no OpenAI key yet, so “Write a poem” is not done yet\. Add one in Settings/);
  assert.match(trouble(Object.assign(new Error('OpenAI rejected the API key.'), { name: 'ApiError', code: 'auth' })), /didn’t accept your key/);
});

test('no example that starts at a click needs a file of theirs', async (t) => {
  const b = await studio(t), { tools } = await b.studio.view();
  for (const x of tools) for (const s of x.starts) assert.doesNotMatch(s, /\b(?:my|recording|clips?|photos? (?:warmer|in))\b/i, s);
  assert.ok(tools.some((x) => x.starts.length === 3) && tools.some((x) => x.starts.length < 3));
});

test('a wish from the page that came to nothing says why on the page', async (t) => {
  const b = await studio(t);
  b.answers.push({ re: /low-poly fox/, replies: ['cannot I know no foxes.'] });
  await b.studio.begin({ text: 'make a low-poly fox' });
  await until(() => !b.ctx.talk.jobs.asides.length);
  await new Promise((r) => setTimeout(r, 20));
  const f = (await b.studio.view()).failed;
  assert.equal(f.text, 'Make a low-poly fox');
  assert.match(f.why, /foxes/);
  assert.ok(!/\.\./.test(telling([{ kind: 'craft', title: 'Fox', ended: 'failed', problem: 'I know no foxes.', line: '' }], { finished: () => false }) || ''));
});
