// A press in the browser that leads to a page where Bob has no business: the press itself has worked.
'use strict';
require('./own-home');
const test = require('node:test');
const assert = require('node:assert/strict');
const { browser, A } = require('./fake-browser');
const { command } = require('../src/main/browser-link/host-wire');
const { bindAgent } = require('../src/main/browser-link/agent');

const EVERY = 'https://*/*';
for (const able of [false, true]) for (const where of [A, EVERY]) test(`a press that leads to another site has worked, and the job goes on (${where === EVERY ? 'all sites' : 'only this one'} allowed, extension ${able ? 'of 9.0' : 'from before'})`, async (t) => {
  const w = browser(t, {}), questions = [];
  const window = () => ({ id: 41, exe: 'chrome.exe', title: `${w.tabs.find((v) => v.active)?.title} - Google Chrome`, x: 0, y: 0, width: 900, height: 700 });
  const agent = { running: true, wish: '', request: '', front: window, refused: false, askApproval: async (q) => (questions.push(q), { yes: true }) };
  const ctx = { agent, settings: { get: () => 'risky' }, talk: { emit() {} }, input: { windowInfo: window, listWindows: () => [window()] },
    uia: { address: async () => ({ address: w.tabs.find((v) => v.active)?.url, hidden: false }) } };
  const host = { status: () => ({ connected: ['chrome'], supported: true }), async request(_name, body) {
    const { id, ...packet } = command(body), r = await w.s.request(packet);
    if (!r.ok) throw Object.assign(Error(r.error), { code: r.code });
    return r.result;
  } };
  const link = bindAgent(ctx, host, { add() {}, sites: () => [] }, () => {}, () => false, { patience: 1500 });
  t.after(() => link.finish());
  await w.allow(where, 'always');
  w.api.scripting.executeScript = async ({ args: [input] }) => {
    if (input.op === 'read') return [{ frameId: 0, documentId: 'document-1', result: { title: 'Work', text: 'Work', elements: [{ ref: 1, role: 'button', name: 'Sign in' }], tables: [], ...(able && { able: true }) } }];
    if (input.op === 'click') Object.assign(w.tabs.find((v) => v.active), { url: 'https://login.example.net/', title: 'Sign in' });
    return [{ frameId: 0, documentId: 'document-1', result: { ok: true, name: 'x' } }];
  };
  const batch = { signal: AbortSignal.timeout(20000), notes: [], acts: [], deny() {} };
  assert.equal(await link.step({ op: 'press', names: ['Sign in'] }, batch), true);
  assert.equal(questions.length, 1);
  assert.equal(agent.refused, false, 'nobody has said no');
  assert.deepEqual(w.panels, [], 'and nobody is asked about a site that he need not read');
});
