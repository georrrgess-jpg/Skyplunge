'use strict';
// What belongs to src/main/parts/aides.js and what does not: sixty wishes of each kind, first by themselves and then in the
// whole Bob, where a skill of somebody else could take them first.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { understand } = require('../src/main/aides/says');

const GAME = { id: 'g', title: 'Snake game' }, BAKERY = { id: 'b', title: 'Bakery website' };
const project = (n) => (/\b(?:game|snake)\b/i.test(n) && !/chess/i.test(n) ? GAME : /bakery/i.test(n) ? BAKERY : null);
const chat = { front: 'chatgpt', chat: 'chatgpt' }, open = { current: GAME };
/** [sentence, what it is, about] */
const FOR = [
  ['ask Claude to write a cover letter for a job at a bakery', 'ask claude'], ['Bob, ask ChatGPT how tides work', 'ask chatgpt'], ['get Gemini to summarize this page', 'ask gemini'], ['have Perplexity find the cheapest flights to Rome', 'ask perplexity'],
  ['could you ask Claude to look over my speech please', 'ask claude'], ['use Midjourney to make a picture of a fox', 'ask midjourney'], ['make a picture of a fox in the snow with Midjourney', 'ask midjourney'], ['write a song about rain with Suno', 'ask suno'],
  ['let Claude Code fix the tests in my project', 'ask claude-code'], ['let Claude Code fix the failing tests in the weather app', 'ask claude-code'], ['ask Codex to add a dark mode to my bakery website', 'ask codex'], ['hand the bug with the login to Claude Code', 'ask claude-code'],
  ['ask Claude Code what the function parse does in my shop project', 'ask claude-code'], ['have Gemini CLI write tests for my notes app', 'ask gemini-cli'],
  ['which AI should I use for logos?', 'which'], ['what’s the best AI for coding', 'which'], ['which AI is best for studying my lecture notes', 'which'], ['should I use Claude or ChatGPT for an essay', 'which'], ['who is better at math, ChatGPT or Gemini?', 'which'], ['recommend an AI for making videos', 'which'],
  ['write me a prompt for a poster about a summer festival', 'prompt'], ['write me a ChatGPT prompt to plan my week', 'prompt chatgpt'], ['make a prompt for Midjourney of a lighthouse at night', 'prompt midjourney'], ['give me a good prompt that explains black holes to children', 'prompt'], ['how do I ask Claude for a good summary', 'prompt claude'],
  ['improve this prompt', 'better'], ['make my prompt better for Claude', 'better claude'],
  ['take that answer', 'take chatgpt', chat], ['take Claude’s answer and put it into my document', 'take claude'], ['use what ChatGPT said for my essay', 'take chatgpt'], ['check that answer', 'check chatgpt', chat], ['is ChatGPT’s answer right?', 'check chatgpt'],
  ['write a follow-up: the second part is too long', 'follow chatgpt', chat], ['tell ChatGPT the prices are wrong', 'follow chatgpt', chat],
  ['compare what ChatGPT and Claude say about nuclear power', 'compare'], ['compare the two answers', 'compare', chat], ['ask both Claude and Gemini which laptop is better for students', 'compare'], ['let ChatGPT check Claude’s answer', 'onward'], ['give that to Claude to improve', 'onward', chat],
  ['which AI programs do I have', 'tools'], ['is Codex installed', 'tools codex'], ['always use Claude for writing', 'prefer claude'], ['I prefer ChatGPT for pictures', 'prefer chatgpt'], ['forget my AI preferences', 'unprefer'],
  ['help me plan and build a snake game with Claude and ChatGPT', 'start'], ['help me write a novel with Claude', 'start'], ['plan a video about bees with AI', 'start'], ['start a new project: a website for my choir', 'start'], ['show my projects', 'projects'],
  ['where are we with the game?', 'where'], ['how is the bakery website going', 'where'], ['what’s next in the game project', 'next'], ['what’s next?', 'next', open], ['do the next step', 'step', open], ['hand the next step to Claude Code', 'step claude-code', open], ['go on with the game project', 'step'],
  ['step two is done', 'done', open], ['that step is done: the player collects apples', 'done', open], ['skip step 3', 'skip', open], ['for the game project we decided to use pixel art', 'decide'], ['write the handover notes for the game project', 'notes'],
  ['add a step to the game project: make a sound for eating', 'add'],
];
const NOT = ['open ChatGPT', 'close Claude', 'what is ChatGPT', 'tell Claude I’ll be late', 'call Claude', 'text Claude that dinner is ready', 'ask Claude if he is coming tonight', 'email Claude about the budget', 'what’s next', 'what’s next on my calendar', 'where are we', 'show me a painting by Claude Monet',
  'play Clair de Lune by Claude Debussy', 'write an email to Claude', 'what AI are you', 'which AI do you use', 'what’s the best AI movie', 'how do I cancel my ChatGPT subscription', 'search for ChatGPT prices', 'is ChatGPT down', 'move the cursor to the left', 'make the cursor bigger', 'let the cursor blink', 'find my essay about AI',
  'start a new project in Visual Studio', 'open my project folder', 'show me the pictures', 'we decided to go on Friday', 'skip this song', 'the first step is done', 'take a screenshot', 'take that away', 'check my answer', 'compare these two files', 'compare the prices of ChatGPT and Claude', 'write a letter to my landlord', 'make a picture of a fox',
  'start a timer for ten minutes', 'continue with the music', 'go on with the video', 'open the runway website', 'what time does Gemini season start', 'who is a Gemini', 'read my horoscope for Gemini', 'how is the weather', 'how is my day going', 'delete the project folder', 'add a step to my recipe: salt the water', 'fix the tests', 'summarize this page',
  'use the camera', 'prefer dark mode', 'use Word for the letter', 'tell me about Claude Shannon', 'remind me to ask Claude to send the file', 'type hello into ChatGPT', 'switch to ChatGPT', 'translate this into French', 'plan my week', 'make a new folder called AI', 'which app should I use for notes', 'do the next step', 'let me ask you something', 'plan a dinner with Claude'];

test('sixty wishes about other AIs are understood, each as what it is', () => {
  assert.ok(FOR.length >= 60, String(FOR.length));
  for (const [text, is, about = {}] of FOR) {
    const w = understand(text, { project, ...about }), [does, aide] = is.split(' ');
    assert.equal(w?.do, does, text);
    if (aide) assert.equal(w.aide, aide, text);
  }
});
test('sixty others are left alone, also when a chat or a project was the subject of nothing', () => {
  assert.ok(NOT.length >= 60, String(NOT.length));
  for (const text of NOT) assert.equal(understand(text, { project }), null, `${text} ${JSON.stringify(understand(text, { project }))}`);
});
test('the details arrive, second part', () => {
  assert.equal(understand('can you use Claude Code?', {}).do, 'tools');
  assert.equal(understand('ask Codex to add a dark mode to my bakery website', {}).folder, 'my bakery website');
  assert.equal(understand('make my prompt better for Claude', {}).wish, '');
});
test('the details arrive', () => {
  const w = (t, o) => understand(t, { project, ...o });
  assert.deepEqual([w('let Claude Code fix the tests in my shop project').folder, w('ask Claude Code why the build fails in my shop project').look, w('ask Claude Code to find the bug in my shop project and fix it').look], ['my shop project', true, false]);
  assert.deepEqual(w('help me plan and build a snake game with Claude and ChatGPT').named, ['claude', 'chatgpt']);
  assert.equal(w('help me plan and build a snake game with Claude and ChatGPT').wish, 'a snake game');
  assert.deepEqual([w('step two is done: it works', open).step, w('step two is done: it works', open).result], [2, 'it works']);
  assert.deepEqual(w('should I use Claude or ChatGPT for an essay').only, ['claude', 'chatgpt']);
  assert.equal(w('always use Claude for everything').kind, 'any');
  assert.equal(w('make a picture of a fox in the snow with Midjourney').wish, 'make a picture of a fox in the snow');
});
test('in the whole Bob they get there, and the others do not', async (t) => {
  const { everyone } = require('./all-parts'), b = await everyone(t), { inside } = b.ctx.parts.aides, asked = [];
  // Only who takes it counts here; nothing is opened or written.
  for (const text of [...FOR.filter((x) => !x[2]).map((x) => x[0]), ...NOT]) {
    const skill = b.talk.skills.filter((s) => s.match).sort((x, y) => (x.order ?? 50) - (y.order ?? 50)).find((s) => { try { return s.match(text, { spoken: false }); } catch { return false; } });
    asked.push([text, skill?.part === 'aides']);
  }
  inside.book.add({ title: 'Snake game', steps: [{ title: 'Build it', who: 'claude', what: 'Build it.' }] });
  const needs = new Set(FOR.filter((x) => /^(?:projects|where|next|step|done|skip|decide|notes|add)/.test(x[1])).map((x) => x[0]));
  assert.deepEqual(asked.filter(([text, ours]) => !ours && FOR.some((x) => x[0] === text) && !needs.has(text)).map((x) => x[0]), []);
  assert.deepEqual(asked.filter(([text, ours]) => ours && NOT.includes(text)).map((x) => x[0]), []);
});
