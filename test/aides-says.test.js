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
test('with a project about photos and a calendar, everyday things stay what they are', () => {
  const { Projects } = require('../src/main/aides/projects'), book = new Projects({ file: '' }), items = [{ id: 'b', title: 'Bakery website', goal: 'A website with photos, prices, a calendar, music and an email form for the weekend', steps: [{ id: 1 }], done: false, at: 1, changed: 1 }];
  book.load = () => items; book.items = items;
  const project = (n, wide) => book.named(n, wide), at = (t, o = {}) => understand(t, { project, ...o });
  for (const t of ['open my calendar', 'open my email', 'open photos', 'show me my photos', 'open the bakery website', 'show me the prices', 'how is the music', 'how is the party going', 'continue with the music', 'go on with the email', 'what’s next on my calendar', 'what’s next for the weekend']) assert.equal(at(t), null, t);
  assert.equal(at('where are we with the bakery website')?.do, 'where');
  assert.equal(at('where are we with the calendar project')?.do, 'where');
  for (const t of ['we decided to go on Friday', 'I decided to stay home', 'remember the decision to call mom', 'how is it', 'how is that', 'how far is it', 'open it', 'show it', 'show me that']) assert.equal(at(t, { current: items[0] }), null, t);
  assert.equal(at('we decided to use blue', { current: items[0], deciding: true })?.do, 'decide');
});
test('people, the programs themselves and small things are no projects and no prompts', () => {
  for (const t of ['start a new chat with ChatGPT', 'set up a new account with ChatGPT', 'start recording with Copilot', 'start a game with Claude', 'plan the weekend with Claude', 'organize a trip with Claude', 'open ChatGPT and make a new chat', 'open Copilot and turn it off', 'go to Claude and find my last chat', 'find my chat with ChatGPT', 'check the mail in Copilot', 'check my subscription with ChatGPT', 'ask Claude to pick up the kids', 'ask Claude for the car keys', 'ask Claude where we meet tomorrow', 'have Claude do the dishes', 'get Claude to fix the sink', 'create an event with Claude', 'create a group with Claude and Anna', 'find a restaurant with Claude', 'make coffee with Claude', 'how do I ask Claude for a raise', 'find the picture by Claude', 'find the runway with Claude', 'what AI is in my phone', 'which AI company is worth most', 'write a prompt reply to Dana', 'write a prompt answer to the landlord']) assert.equal(understand(t, {}), null, `${t} ${JSON.stringify(understand(t, {}))}`);
  for (const t of ['write a follow up email', 'write a follow-up to Dana about the invoice', 'make a follow-up appointment']) assert.equal(understand(t, chat), null, t);
  assert.deepEqual([understand('help me write an email with Gemini', {})].map((w) => [w.do, w.aide, w.wish]), [['ask', 'gemini', 'write an email']]);
  assert.equal(understand('plan a trip to Rome with ChatGPT', {}).do, 'ask');
  assert.equal(understand('let Claude Code delete the old tests in my shop project', {}).aide, 'claude-code');
});
test('what is for an AI is understood, also when it is about people, chats or keys', () => {
  const ASKED = ['ask Claude to explain how public keys work', 'ask Claude to write a birthday poem for my mother', 'get Claude to name my coffee shop', 'have Claude design a menu for my restaurant', 'ask Claude how JavaScript event loops work', 'ask Claude how to raise my prices', 'ask Claude how to group rows in SQL', 'have Claude write a phone script for sales calls', 'ask Claude for restaurant name ideas', 'have Claude write a job ad for my home office', 'get Claude to write a home page for my bakery', 'ask Claude how pianos keep their keys in tune', 'have Claude fix his essay', 'ask Claude to proofread her letter', 'get Claude to write a party invitation', 'ask Claude to write a speech for my dad', 'write a poem about coffee with Claude', 'write a speech for the party with Claude', 'write an event description with Claude', 'draft a wedding speech with Claude', 'help me plan an event with Claude',
    'open ChatGPT and write a history essay', 'go to Claude and design a log cabin', 'open ChatGPT and research window cleaning prices', 'start ChatGPT and summarize this mail', 'find the best laptop with Perplexity', 'find the cheapest flight with Gemini', 'find my mistakes with Claude', 'find the bug in this code with Claude', 'check this mail with ChatGPT', 'ask ChatGPT to delete the last paragraph', 'get ChatGPT to delete the duplicates from this list'];
  for (const t of ASKED) assert.equal(understand(t, {})?.do, 'ask', t);
  for (const t of ['help me build a restaurant website with Claude', 'help me create an event app with ChatGPT', 'help me make a holiday video with Claude', 'help me build a chat app with Claude', 'help me build a game with Claude', 'help me create a timer app with ChatGPT', 'help me build a list app with ChatGPT', 'help me write a story note app with Claude']) assert.equal(understand(t, {})?.do, 'start', t);
  for (const t of ['write me a Claude prompt for a birthday party', 'give me a prompt to answer customer emails']) assert.equal(understand(t, {})?.do, 'prompt', t);
  assert.equal(understand('which AI is in the lead for coding', {})?.do, 'which');
  for (const t of ['what should I tell Claude if I want to leave', 'summarize my chat with Claude', 'ask ChatGPT to delete my account', 'ask Claude to call me back']) assert.equal(understand(t, {}), null, t);
  assert.equal(understand('take that answer', { waiting: 'codex' }).aide, 'codex');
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

test('“plan and make” several things is a project without the name of an AI, one thing is not', () => {
  for (const t of ['help me plan and make a small game with a 3D character, music and a presentation about it', 'Bob, can you help me plan and build a website for our school play with a poster and a trailer?', 'plan and write a lab report with an analysis of the data and slides for class', 'let’s plan and record a podcast about bees with a jingle'])
    assert.equal(understand(t, {})?.do, 'start', t);
  for (const t of ['help me plan and make dinner', 'plan and write my essay', 'make a poster and a flyer', 'help me plan and build a table', 'plan my day and make coffee', 'help me plan and do a birthday party with music'])
    assert.equal(understand(t, {}), null, t);
});

test('several steps at once', () => {
  const p = { id: 'g', title: 'Small game' }, about = { current: p, project: (n) => (/game/i.test(n) ? p : null) };
  for (const [t, n] of [['do the next two steps', 2], ['Start the next three steps at the same time', 3], ['do the next 2 steps of the game project', 2], ['do both next steps', 2], ['do all steps that can be done', 6]]) assert.deepEqual([understand(t, about)?.do, understand(t, about)?.count], ['step', n], t);
  assert.equal(understand('do the next step', about).count, undefined);
  assert.equal(understand('do the next two steps', {}), null, 'without a project it means something else');
});
