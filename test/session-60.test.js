'use strict';
// Session boundaries on a synthetic PC. No microphone, network or real desktop input.
require('./own-home');
const assert = require('node:assert/strict');
const test = require('node:test');
const { rig } = require('./rig');

async function ready(t) {
  const r = rig(t);
  await r.talk.start({ voice: false });
  t.after(() => r.talk.end());
  return r;
}

test('cold typed shortcuts use no speculative socket, voice or desktop capture', async (t) => {
  const { talk, agent, screen, log, requests } = rig(t);
  t.after(() => talk.end());
  const calls = [];
  agent.socket.ready = async () => { calls.push('network'); throw new Error('offline'); };
  screen.ensure = async () => { calls.push('capture'); throw new Error('desktop unavailable'); };
  talk.voice.warm = () => calls.push('voice');
  await talk.submit('Press Enter', { direct: 'typed' });
  talk.comes({ typing: true });
  assert.deepEqual(calls, []);
  assert.deepEqual(requests, []);
  assert.deepEqual(log, ['key enter']);
  assert.equal(talk.state, 'ready');
});

test('mute retires the in-flight turn and ignores capture events until a fresh start', async (t) => {
  const { talk, log, requests } = await ready(t);
  const commits = t.mock.method(talk.stt, 'commit');
  const cancelled = [];
  talk.stt.cancel = () => cancelled.push('stt');
  talk.speechStart();
  talk.live = { cancel: () => cancelled.push('live'), wanted: () => false, ends() {}, begins() {} };
  talk.held = { text: 'Open Notes' };
  talk.muted = true;
  assert.equal(talk.speaking, false);
  assert.equal(talk.listening, false);
  assert.equal(talk.held, null);
  assert.deepEqual(cancelled, ['stt', 'live']);
  talk.speechEnd(true);
  talk.speechStart();
  talk.onPartial('Open Notepad and');
  await talk.onFinal('Press Enter');
  talk.muted = false;
  talk.speechEnd(true); // a late end message is not a fresh utterance
  talk.onPartial('Open Chrome and');
  const discarded = {};
  await talk.onFinal('Press Enter', discarded);
  assert.equal(discarded.outcome, 'dropped');
  assert.equal(commits.mock.callCount(), 0);
  assert.equal(talk.spoken.length, 0);
  assert.deepEqual([log, requests], [[], []]);
  talk.live = null;
  talk.speechStart();
  talk.speechEnd(true);
  assert.equal(commits.mock.callCount(), 1);
  await talk.onFinal('Press Enter');
  assert.deepEqual(log, ['key enter']);
});

test('a partial Stop aborts a standalone Paint drawing and the capture tail cannot submit a stale command', async (t) => {
  const { talk, agent, requests } = await ready(t);
  const stop = new AbortController(), commits = t.mock.method(talk.stt, 'commit');
  const cancelled = [];
  talk.stt.cancel = () => cancelled.push('turn');
  agent.studio = { job: { stop } };
  talk.speechStart();
  talk.onPartial('Stop');
  assert.ok(stop.signal.aborted);
  talk.speechEnd(true);
  assert.equal(commits.mock.callCount(), 0);
  assert.equal(talk.spoken.length, 0);
  assert.deepEqual(cancelled, ['turn']);
  assert.deepEqual(requests, []);
  agent.studio = null;
});

test('Session Saver uses thrifty listening and does not prewarm a paid model', async (t) => {
  const { talk, agent } = await ready(t);
  const get = agent.settings.get.bind(agent.settings);
  agent.settings.get = (key) => key === 'listening' ? 'live' : get(key);
  const prepare = t.mock.method(agent, 'prepare', () => {});
  assert.equal(!!talk.stt.thrifty(), false);
  agent.settings.sessionSaver = true;
  talk.comes();
  assert.equal(talk.stt.thrifty(), true);
  assert.equal(prepare.mock.calls[0].arguments[0].speculate, false);
  agent.settings.sessionSaver = false;
  assert.equal(!!talk.stt.thrifty(), false);
  talk.comes();
  assert.equal(prepare.mock.calls[1].arguments[0].speculate, true);
  agent.settings.sparing = true;
  assert.equal(talk.stt.thrifty(), true);
});

test('changing accounts restarts only an active, unmuted voice session', async (t) => {
  const { talk } = await ready(t);
  const calls = [];
  talk.stt.stop = () => calls.push('retire');
  talk.stt.start = async () => calls.push('listen');
  talk.live = { cancel: () => calls.push('cancel'), wanted: () => false };
  await talk.keyChanged(false);
  assert.deepEqual(calls.splice(0), ['cancel', 'retire']);
  await talk.keyChanged(true);
  assert.deepEqual(calls.splice(0), ['cancel', 'retire', 'listen']);
  talk.muted = true;
  calls.length = 0;
  await talk.keyChanged(true);
  assert.deepEqual(calls.splice(0), ['cancel', 'retire']);
  talk.muted = false;
  talk.dozing = true;
  await talk.keyChanged(true);
  assert.deepEqual(calls, ['cancel', 'retire']);
  talk.live = null;
});
