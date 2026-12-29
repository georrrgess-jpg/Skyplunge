'use strict';
// All launches, windows, displays and accessibility reads are stand-ins.
// Never call Explorer or send keys or pointer input to a real desktop.
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { destinations, rejected } = require('./navigation-cases');
const { destination, pages, tools, folders } = require('../src/main/pc/destinations');
const { PcSkill } = require('../src/main/pc/skill');
const { understand } = require('../src/main/pc/phrases');

test('50 requests open exactly one declared destination with fixed arguments', async () => {
  const launches = [], env = {
    windows: () => [{ front: true, exe: 'explorer' }],
    open: async (name, cmd, to) => (launches.push({ name, cmd, to }), true),
  };
  const pc = new PcSkill({ agent: {}, env });
  for (const [text, key] of destinations) {
    const step = pc.read(text);
    assert.ok(['settings', 'destination'].includes(step?.act), text);
    const answer = await pc.run(step, text);
    const expected = key.startsWith('Microsoft.') ? ['control.exe', '/name', key] : ['explorer.exe', key.startsWith('shell:') ? key : 'ms-settings:' + key];
    assert.deepEqual(launches.map((x) => x.cmd), [expected], text);
    assert.ok(launches[0].to?.kind, text);
    assert.match(answer.answer, /^Opening /, text);
    launches.length = 0;
  }
  env.open = async () => false;
  assert.match((await pc.run(pc.read('open optional features'))).answer, /couldn’t open/);
});

test('the destination catalog can open pages, never issue commands or inject arguments', () => {
  for (const { name, cmd } of new Set(pages.values())) {
    assert.deepEqual(destination('Open Windows ' + name + ' settings', { front: 'chrome', browser: true })?.cmd, cmd, name);
    assert.equal(cmd.length, 2);
    assert.equal(cmd[0], 'explorer.exe');
    assert.match(cmd[1], /^ms-settings:[a-z0-9-]+$/);
    assert.doesNotMatch(cmd[1], /(?:-action|enroll|addaccount|launch|reset|repair|restartnow|checkforupdates)/);
  }
  for (const { cmd } of new Set(folders.values())) {
    assert.equal(cmd.length, 2);
    assert.equal(cmd[0], 'explorer.exe');
    assert.match(cmd[1], /^shell:[A-Za-z ]+$/);
  }
  for (const { cmd } of new Set(tools.values())) {
    assert.deepEqual(cmd.slice(0, -1), ['control.exe', '/name']);
    assert.match(cmd.at(-1), /^Microsoft\.[A-Za-z]+$/);
  }
});

test('quoted commands, requests for help, unrelated windows and extra instructions pass through', () => {
  for (const text of rejected) {
    assert.equal(destination(text, { front: 'explorer' }), undefined, text);
    assert.notEqual(understand(text, 0, { front: 'explorer' })?.act, 'destination', text);
  }
  for (const [front, text] of [['obs64', 'open display settings'], ['chrome', 'open privacy settings'], ['zoom', 'open camera settings'], ['discord', 'open sound settings'], ['powerpnt', 'open background settings'], ['winword', 'open fonts'], ['explorer', 'open camera'], ['explorer', 'open start menu']]) {
    assert.equal(understand(text, 0, { front }), null, front + ' / ' + text);
  }
  assert.equal(destination('open Windows camera settings', { front: 'zoom' })?.cmd[1], 'ms-settings:camera');
  assert.equal(destination('open camera settings in windows', { front: 'chrome', browser: true })?.cmd[1], 'ms-settings:camera');
  assert.equal(understand('open storage sense')?.destination?.cmd[1], 'ms-settings:storagepolicies');
  assert.equal(understand('delete temporary files')?.page, 'storagesense');
});

test('practice, pending questions and another account never start new navigation', () => {
  let match;
  const agent = { open: assert.fail }, talk = { use: (skill) => { match = skill.match; } };
  require('../src/main/parts/pc')({ agent, talk, settings: {}, pc: {}, mixer: {}, hardware: {} });
  const text = 'Open optional updates';
  assert.ok(match(text));
  for (const flags of [{ wasAsked: true }, { running: true }, { practice: true }]) assert.equal(match(text, flags), null);
  agent.approval = {};
  assert.equal(match(text), null);
  agent.approval = null;
  talk.fromPreviousAccount = () => true;
  assert.equal(match(text), null);
});

test('the speech router delivers fixed Windows destinations without a model or simulated input', async (t) => {
  const b = await require('./all-parts').everyone(t);
  b.input.windows = [{ id: 42, exe: 'explorer', title: 'Documents', front: true }];
  const calls = [], failures = [];
  // Intercept only the final operating-system call. The actual speech,
  // local-plan, agent.open and desktop hooks still run for Bluetooth.
  b.agent.apps.launch = async (app) => calls.push(app?.cmd?.at(-1)?.replace(/^ms-settings:/, ''));
  b.agent.openFolder = async (n) => calls.push(folders.get(n)?.cmd[1]);
  for (const [text, key] of destinations) {
    const reply = await b.route(text);
    if (key === 'bluetooth') {
      assert.equal(reply.who, 'here');
      assert.equal(reply.said, 'Opened Bluetooth settings');
    }
    if (calls.length !== 1 || calls[0] !== key) failures.push([text, key, reply.who, reply.said, [...calls]]);
    calls.length = 0;
  }
  assert.deepEqual(failures, []);
  for (const [text, name] of [['the downloads folder', 'downloads'], ['show me my photos', 'pictures']]) {
    const reply = await b.route(text);
    assert.equal(reply.who, 'here');
    assert.equal(reply.said, 'Opened your ' + name);
    assert.deepEqual(calls.splice(0), [folders.get(name).cmd[1]]);
  }
});
