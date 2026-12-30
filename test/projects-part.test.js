'use strict';
// What is said about the user's own code, from the sentence to the answer (src/main/parts/projects.js), and the commands
// of the model at the screen (src/main/packs/projects.js).
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { build } = require('./projects/builder');
const { bob, until } = require('./crew-rig');
const { everyone } = require('./all-parts');
const { understand } = require('../src/main/code/words');
const { parseLine } = require('../src/main/parser');
const pack = require('../src/main/packs/projects');

const FIX = 'file: src/cart/total.js\n```change\n<<<<\n  return Math.round(sum * coupon.percent / 10);\n====\n  return Math.round(sum * coupon.percent / 100);\n>>>>\n```\ntell The coupon was taken off ten times too much.';

/** Bob with the pretend projects, VS Code in front, and `yes` as the answer to each of his questions. */
async function coder(t, { yes = () => true, front = { exe: 'Code', title: 'total.js - corner-shop - Visual Studio Code' }, approval = 'risky' } = {}) {
  const b = build(), r = await bob(t), more = { approval }, { get } = r.ctx.settings, questions = [];
  t.after(b.gone);
  Object.assign(r.ctx.settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p), key: () => 'x' });
  r.ctx.code = { home: b.home, places: b.places, editors: [] };
  r.ctx.parts.undo ||= require('../src/main/parts/undo')(r.ctx);
  r.ctx.parts.projects = require('../src/main/parts/projects')(r.ctx);
  r.input.windows = front ? [{ id: 5, front: true, ...front }] : [];
  Object.assign(r.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  const tick = setInterval(() => { if (r.agent.approval) { const q = r.agent.approval.question; questions.push(q); r.agent.answer(yes(questions.at(-1))); } }, 5);
  t.after(() => clearInterval(tick));
  const say = async (text) => { const from = r.captions.length; await r.talk.submit(text); return r.captions.slice(from).join('\n'); };
  return { ...b, ...r, bobs: r, questions, say, projects: r.ctx.parts.projects, more, heard: () => r.captions.join('\n') };
}

test('sure sentences are taken, all others are left alone', () => {
  const none = ['undo that', 'commit to a plan', 'what branch of the bank is open on saturday', 'push the meeting to three', 'push the button', 'pull up my calendar', 'merge these PDFs', 'switch to dark mode', 'delete the branch office from my contacts', 'test me on French verbs', 'commit this to memory', 'what did I do today', 'where is my phone', 'run the numbers', 'tag this photo', 'build me a website', 'what is a merge conflict', 'restore my computer', 'why did my cake fail', 'find my keys', 'add milk to the list', 'history of Rome', 'stop the music', 'check out this video', 'what changed in version 8', 'rename this file', 'write a commit message for a pretend project', 'create a branch of mathematics quiz', 'explain this project to my boss'];
  for (const s of none) assert.equal(understand(s), null, s);
  const some = { 'What did I change?': 'today', 'which branch am I on': 'branch', 'Commit this, please.': 'commit', 'bob, run the tests': 'run', 'undo my last commit': 'undoCommit', 'where is the login handled in my project': 'where', 'why does this test fail': 'why', 'push my commits': 'push', 'resolve the merge conflicts': 'settle', 'I committed to the wrong branch': 'moveCommit', 'which commit broke the tests?': 'hunt', 'throw away my uncommitted changes': 'discard', 'explain this repo': 'look', 'fix the failing test': 'why', 'commit this in my repo': 'commit' };
  for (const [s, what] of Object.entries(some)) assert.equal(understand(s)?.do, what, s);
  assert.ok(understand('commit this').near && understand('run the tests').near && !understand('undo my last commit').near && !understand('commit this in my repo').near);
});

test('nobody else takes these sentences, and this part takes none of theirs', async (t) => {
  const e = await everyone(t), b = build();
  t.after(b.gone);
  for (const s of ['which branch am I on', 'undo my last commit', 'git status', 'commit this in my repo']) assert.equal((await e.route(s)).who, 'projects', s);
  for (const s of ['undo that', 'what did I change', 'commit this', 'run the tests', 'push it', 'switch to main', 'explain this error']) assert.notEqual((await e.route(s)).who, 'projects', `${s}, with Word in front`);
});

test('asked while VS Code is in front: answered at once, without the model', async (t) => {
  const b = await coder(t);
  assert.match(await b.say('which branch am I on?'), /You’re on main/);
  b.change(b.shop, 'src/lib/log.js', ['info', 'debug']);
  assert.match(await b.say('what did I change?'), /log\.js/);
  assert.match(await b.say('where is the login handled in my project'), /login\.js/);
  assert.equal(b.requests.length, 0);
  assert.equal(b.questions.length, 0);
});

test('a commit gets its words from the change, one question, and “undo that” takes it back', async (t) => {
  const b = await coder(t);
  b.change(b.shop, 'src/lib/log.js', ['info', 'debug']);
  b.answers.push({ re: /log\.js/, replies: ['Log for debugging only'] });
  await b.say('commit this');
  await until(() => b.git(b.shop, 'log', '-1', '--format=%s') === 'Log for debugging only');
  assert.equal(b.questions.length, 1);
  assert.match(b.questions[0], /Commit log\.js on main as “Log for debugging only”/);
  await until(() => /Committed/.test(b.heard()));
  assert.match(await b.say('undo that'), /commit/i);
  assert.equal(b.git(b.shop, 'log', '-1', '--format=%s'), 'Take the tax from the settings');
  assert.match(b.read('src/lib/log.js'), /debug/);
});

test('“why does this test fail”: run, found, shown, asked, mended, run again, and undone', async (t) => {
  const b = await coder(t), was = b.read('src/cart/total.js');
  b.answers.push({ re: /total\.js/, replies: [FIX] });
  await b.say('why does this test fail?');
  await until(() => /All tests pass/.test(b.heard()), 20000);
  assert.match(b.questions[0], /Run “npm run test”/);
  assert.match(b.questions[1], /Change src\/cart\/total\.js \(line \d+\) in corner-shop\?/);
  assert.match(b.heard(), /-  return Math\.round\(sum \* coupon\.percent \/ 10\);\n\+/);
  await until(() => !b.talk.jobs.asides.some((j) => j.kind === 'craft' && !j.end && j.status === 'running'));
  const said = await b.say('undo that');
  assert.equal(b.read('src/cart/total.js'), was, said);
});

test('a no changes nothing, and which project is asked when it is not clear', async (t) => {
  const b = await coder(t, { front: null, yes: () => false });
  assert.match(await b.say('undo my last commit'), /Which project do you mean/);
  await b.say('the corner shop');
  assert.match(b.questions[0], /commit/);
  assert.equal(b.git(b.shop, 'log', '-1', '--format=%s'), 'Take the tax from the settings');
  assert.match(b.heard(), /Okay, I left it/);
});

test('set to never ask, he still asks before what loses work', async (t) => {
  const b = await coder(t, { approval: 'never', yes: () => false });
  b.change(b.shop, 'src/lib/log.js', ['info', 'debug']);
  await b.say('throw away my uncommitted changes');
  assert.equal(b.questions.length, 1);
  assert.match(b.read('src/lib/log.js'), /debug/);
  await b.say('commit this as "Debug only"');
  assert.equal(b.questions.length, 1);
  assert.equal(b.git(b.shop, 'log', '-1', '--format=%s'), 'Debug only');
});

test('the commands of the model at the screen', async (t) => {
  const b = await coder(t), one = (line) => { return parseLine(line); }, asked = [], how = { signal: new AbortController().signal, ask: async (q) => (asked.push(q), true) };
  const go = async (line) => (await pack.desk.run(one(line), how)).known;
  assert.match(await go('code look corner-shop'), /src\/server\.js/);
  assert.match(await go('code find login'), /src\/auth\/login\.js:\d+/);
  assert.match(await go('code read src/cart/total.js:5-8'), /5.*subtotal|subtotal/);
  assert.match(await go('code change src/cart/total.js ==== coupon.percent / 10); ==== coupon.percent / 100);').catch((e) => e.message), /written|once|line/);
  assert.match(await go('code change src/lib/money.js ====   return (cents / 100).toFixed(2); ====   const s = cents / 100;\\n  return s.toFixed(2);'), /written/);
  assert.match(b.read('src/lib/money.js'), /const s = cents \/ 100;\r\n {2}return/);
  assert.match(await go('git diff'), /\+ {2}const s = cents/);
  assert.match(await go('git commit Money in two steps'), /Committed/);
  assert.ok(asked.length >= 2);
  await assert.rejects(go('code read .env'), /keys/);
  assert.throws(() => one('git reset'), /git here knows|./);
  assert.ok(pack.when.test('commit my changes') && pack.when.test('why does my test suite fail') && !pack.when.test('write a letter to the bank') && !pack.when.test('test the microphone'));
  assert.ok(pack.section.length < 1100, `${pack.section.length}`);
});
