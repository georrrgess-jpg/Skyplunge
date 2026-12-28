'use strict';
// What a person is told before Bob may read their tabs, and what leaves the PC afterwards.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { bindAgent } = require('../src/main/browser-link/agent');
const { controller } = require('../src/main/browser-link/controller');
const origin = 'https://work.invalid', doc = 'b5429595-986c-48e5-8c24-940a93cc30bf';
const front = { exe: 'chrome.exe', id: 41, title: 'Work' };

test('the page that asks for a site says that its text can go to OpenAI, above the choices', () => {
  const html = fs.readFileSync(path.join(__dirname, '../browser-extension/access.html'), 'utf8');
  assert.match(html.slice(html.indexOf('id="request"'), html.indexOf('id="choices"')), /send[^.<]*\bOpenAI\b/);
});
test('setup says that Bob sees the addresses of open sites, before anything is registered', async () => {
  const asked = [], setups = [];
  const c = controller({ talk: { emit() {} } }, { host: { status: () => ({ supported: true, connected: [], configured: [] }), setup: (b) => setups.push(b) },
    ledger: { sites: () => [] }, forms: { count: () => 0 }, check() {}, changed() {}, save() {}, confirm: async (...a) => { asked.push(a.join(' ')); return false; } });
  await c.run({ op: 'setup', browser: 'chrome', revision: c.view().revision });
  c.restart();
  assert.match(asked[0], /addresses of (?:your )?open sites/i);
  assert.match(asked[0], /OpenAI/);
  assert.deepEqual(setups, []);
});
test('secrets shown on a page stay out of what the model gets', async () => {
  const secret = 'sk-' + 'proj-' + 'Zz9Yy8Xx7Ww6Vv5Uu4Tt3Ss2Rr1Qq0', batch = { signal: new AbortController().signal, notes: [] };
  const agent = { front: () => front, outside: { hear() {} } };
  const host = { status: () => ({ connected: ['chrome'] }), request: async (b, { op }) => op === 'tabs' ? [{ tabId: 1, origin, permission: 'always', active: true }] :
    op === 'read' ? { tabId: 1, origin, doc, title: 'Work', text: 'Meeting at noon. The key is ' + secret + ' for now. Bring slides.', elements: [], tables: [] } : {} };
  const a = bindAgent({ agent, input: { windowInfo: () => front }, uia: { address: async () => ({ address: origin + '/x', hidden: false }) }, talk: {} }, host, { add() {} }, () => {}, () => false);
  for (const cmd of [{ op: 'read' }, { op: 'read', about: ['key'] }]) await a.step(cmd, batch);
  a.finish();
  assert.match(batch.notes[0], /Meeting at noon/);
  assert.ok(!batch.notes.join().includes(secret), 'the secret went out');
});
test('before a site, a private site or all sites are opened to Bob, they read what he may do, what he still asks, what stays out and where text goes', () => {
  const source = fs.readFileSync(path.join(__dirname, '../browser-extension/access.js'), 'utf8');
  const words = vm.runInNewContext(source.slice(source.indexOf('const ASKS'), source.indexOf('\n};', source.indexOf('const WORDS')) + 3) + ';WORDS');
  const html = fs.readFileSync(path.join(__dirname, '../browser-extension/access.html'), 'utf8');
  const said = (w) => w.name + '\n' + w.says.map(([, line]) => line).join('\n');
  const question = html.slice(html.indexOf('id="request"'), html.indexOf('id="answer"')).replace(/<[^>]+>/g, ' ');
  for (const text of [said(words.site('work.invalid')), said(words.all()), question]) {
    assert.match(text, /read.*(?:click|press).*fill in ordinary fields/s);
    assert.match(text, /asks.*before he sends, buys, publishes, deletes/s);
    assert.match(text, /stay(?:s)? out/);
    assert.match(text, /OpenAI/);
  }
  assert.match(said(words.site('work.invalid')), /without asking about each step/);
  assert.match(said(words.all()), /every https site, without asking about each step.*Banks, payments, health, password managers, government IDs and sign-in pages stay out.*private windows.*Never/s);
  assert.match(question, /Only this time.*asks before each press and each field.*Always here.*asks only before a step that matters/s);
  const bank = said(words.hand('river.invalid', 'a banking site'));
  assert.match(bank, /This is a banking site.*could then read them.*password, a card or a code is typed, he still stays out.*asks before every press and every field.*names or amounts, can go to OpenAI/s);
});
