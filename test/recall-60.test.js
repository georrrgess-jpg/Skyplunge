'use strict';
// Synthetic examples only. No account, network, clipboard or desktop is used.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('./bar-page');

const dummy = 'synthetic-example-only';
const protectedText = [
  'API key: ' + dummy, 'OPENAI_API_KEY=' + dummy, 'X-API-Key: ' + dummy,
  'ＡＰＩ＿ＫＥＹ＝' + dummy, 'my access token is ' + dummy, 'refresh\u200bToken=' + dummy,
  JSON.stringify({ access_token: dummy }), 'refresh-token: ' + dummy,
  'client_secret=' + dummy, 'privateKey: ' + dummy, '-----BEGIN RSA PRIVATE KEY-----',
  'refresh token ' + dummy, 'oauth_token=' + dummy, 'apiKey ' + dummy,
  '-----BEGIN OPENSSH PRIVATE KEY-----', '-----BEGIN ENCRYPTED PRIVATE KEY-----',
  'Authorization: Bearer ' + dummy, 'Bearer ' + dummy, 'Authorization: Basic ' + dummy,
  'sk-' + dummy, 'sk-proj-' + dummy, 'ghp_' + dummy, 'github_pat_' + dummy,
  'eyJ' + [dummy, dummy, dummy].join('.'), 'AccountName=demo;AccountKey=' + dummy,
  'SharedAccessKey=' + dummy, 'Server=localhost;UID=demo;Pwd=' + dummy,
  'Host=localhost;Database=demo;Pass=' + dummy, 'postgres://demo:fake@example.invalid/table',
  'https://example.invalid/object?sig=' + dummy, 'https://example.invalid/?token=' + dummy,
];

test('neither composer may recall credential values or credential-bearing connection strings', async () => {
  const { canRecall } = await import('../src/renderer/bar.js');
  for (const value of protectedText) assert.equal(canRecall(value), false, value);
});

test('ordinary cost, keyboard, setup and developer questions remain recallable', async () => {
  const { canRecall } = await import('../src/renderer/bar.js');
  for (const value of [
    'Where can I get an API key?', 'Open the API key settings', 'What is an access token?',
    'Explain refresh tokens', 'How many tokens did this use?', 'Press the Windows key',
    'What does the private key do?', 'How does authentication work?', 'Open the server settings',
    'Explain a database connection string', 'Visit https://example.invalid/?query=paper',
    'Open the private window', 'Update my token budget', 'What does pwd mean?',
    'Press Win+S', 'Open Windows Search', 'Open File Explorer', 'Open the dinner planner', 'Set a timer for 10 minutes',
  ]) assert.equal(canRecall(value), true, value);
});

test('toolbar history skips sensitive messages and a Windows shortcut enters the editor for review', async (t) => {
  const p = await open(t);
  p.tell('mode', { typing: false, voice: true, muted: false });
  p.tell('state', { state: 'ready', detail: '' });
  p.keyboard();
  for (const value of ['Open my Downloads', 'API key: ' + dummy, 'refresh_token=' + dummy, 'Server=demo;Pwd=' + dummy]) {
    p.type([...value, 'Enter']);
  }
  p.type(['ArrowUp']);
  assert.equal(p.text.value, 'Open my Downloads');
  p.type(['ArrowDown']);
  p.type([...'/run menu', 'Enter']);
  assert.equal(p.text.value, 'Open the Run dialog');
  assert.equal(p.messages.length, 4);
});

test('old approval reminders, step announcements and notices cannot return after a key change', async (t) => {
  const p = await open(t);
  p.tell('state', { state: 'ready' });
  p.keyboard();
  p.type([...'Oldcase request', 'Enter']);
  p.tell('asked', 'Oldcase request');
  p.tell('caption', { kind: 'done', text: 'Oldcase result' });
  p.tell('caption', { kind: 'say', text: 'Oldcase notice' });
  p.tell('plan', { at: 1, steps: ['Oldcase first', 'Oldcase second'] });
  p.tell('plan', { at: 2, steps: ['Oldcase first', 'Oldcase second'] });
  p.ask(5, 'Send the Oldcase report?');
  p.wait(90);
  assert.match(document.body.textContent, /Oldcase/);
  p.tell('account-changed');
  p.tell('state', { state: 'ready' });
  p.keyboard();
  p.tell('caption', { kind: 'done', text: 'Fresh answer' });
  p.type(['ArrowUp']);
  for (const ms of [100, 550, 5000, 15000, 60000]) {
    p.wait(ms);
    assert.doesNotMatch(document.body.textContent, /Oldcase/);
    assert.doesNotMatch(JSON.stringify(p.own.last), /Oldcase/);
    assert.equal(p.text.value, '');
  }
  p.tell('caption', { kind: 'keep' });
  assert.equal(p.words('caption'), 'Fresh answer');
  assert.deepEqual(p.answers, []);
});
