'use strict';
// "Only the pictures", to the question whether a folder may be tidied: the yes is for these, and for nothing else.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ToolSkill } = require('../src/main/toolkit/skill');

const options = ['Pictures', 'Documents', 'Installers'].map((label) => ({ label, words: { Pictures: ['photos'], Installers: ['programs'] }[label] || [] }));
function asking() {
  const said = [], agent = { running: false, settings: { get: () => 'risky' }, open: null, answer(yes) { const { resolve } = this.open; this.open = null; resolve({ yes }); }, askApproval(question, more) { return new Promise((resolve) => (this.open = { question, resolve, ...more })); } };
  const skill = Object.create(ToolSkill.prototype);
  Object.assign(skill, { agent, talk: { emit: (_, m) => said.push(m.text) } });
  return { agent, said, ask: () => skill.ask('Move 9 files?', { options, where: () => 'Pictures: a.png.' }) };
}

test('part of it, said in everyday words', async () => {
  for (const [text, want] of [['only the pictures', 'Pictures'], ['just the photos', 'Pictures'], ['not the installers', 'Pictures,Documents'], ['everything but the documents', 'Pictures,Installers'], ['the pictures and the documents', 'Pictures,Documents']]) {
    const a = asking(), got = a.ask();
    assert.equal(a.agent.open.each(text), true, text);
    assert.equal((await got).map((o) => o.label).join(), want, text);
  }
});

test('what is no clear part of it is left to the question', async () => {
  for (const text of ['yes', 'no', 'maybe the pictures', 'hm', 'what time is it', 'only the invoices', 'not now', 'open Chrome']) {
    const a = asking();
    a.ask();
    assert.equal(a.agent.open.each(text), false, text);
    assert.ok(a.agent.open, text);
  }
  const a = asking(), got = a.ask();
  assert.equal(a.agent.open.each('what would go where?'), true);
  assert.deepEqual(a.said, ['Pictures: a.png. Shall I?']);
  a.agent.answer(false);
  assert.equal(await got, false);
  const b = asking(), all = b.ask();
  b.agent.answer(true);
  assert.equal((await all).length, 3);
});
