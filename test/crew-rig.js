'use strict';
// The real session with the coordinator of the jobs (src/main/parts/crew.js) and the web hand, on a pretend desk.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { rig, sleep } = require('./rig');
const { Desk } = require('./pretend-windows');
const web = require('../src/main/parts/web'), crew = require('../src/main/parts/crew');

const until = async (ok, ms = 4000) => {
  for (const end = Date.now() + ms; Date.now() < end && !ok(); ) await sleep(5);
  assert.ok(ok(), String(ok));
};

/** @param ends whether he says that a background job is over, see src/main/crew/endings.js; the tests of how he says it take 'all' */
async function bob(t, { ends = '', desk = new Desk(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-crew-')) } = {}) {
  const r = rig(t), handlers = {}, told = [], quit = [];
  const page = { alive: true, url: 'about:blank', begun: 0, async go(u) { this.url = u; }, async settle() {}, async refuseCookies() { return ''; }, async look() { return [{ url: this.url, title: 'A page', y: 0, high: 900, room: 900, lines: [{ h: 0, z: '', p: ['Hotel Nova 90'] }] }]; }, async picture() { return 'data:image/jpeg;base64,w'; }, async run() { return []; }, show() {}, hide() {}, close() {} };
  const ctx = {
    desk, Browser: class { open() { return { ...page }; } close() {} }, ROOT: dir, app: { getPath: () => dir, isPackaged: true }, agent: r.agent, talk: r.talk, input: r.input, files: r.files, apps: r.apps, settings: Object.assign(r.agent.settings, { key: () => 'k' }), eyes: { current: () => ({ workArea: {} }) },
    home: { page: (n, h) => (handlers[n] = h), tell: (n, d) => told.push([n, d]), open: (n) => told.push(['open', n]), window: () => ({}) }, clipboard: {}, clip: r.agent.clip, parts: {}, onQuit: (f) => quit.push(f),
  };
  ctx.parts.crew = crew(ctx);
  ctx.parts.web = web(ctx);
  const lastToClose = require('./own-home').shareProfile(dir);
  t.after(async () => {
    quit.forEach((f) => f());
    await ctx.parts.crew.saving();
    await ctx.parts.web.saving();
    if (!lastToClose()) return;
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
  });
  if (ends) { const { settings } = r.agent, { get } = settings; settings.get = (k) => (k === 'ends' ? ends : get(k)); }
  await r.talk.start();
  r.captions.length = 0;
  // Replies by what is asked, as several ask at the same time.
  const answers = [], { create } = r.agent.socket;
  r.agent.socket.create = (body, how) => {
    if (!how.aside) return create.call(r.agent.socket, body, how);
    const text = JSON.stringify(body.input), hit = answers.find((a) => a.re.test(text) && a.replies.length);
    r.chats.unshift(hit ? hit.replies.shift() : 'done Nothing.');
    return create.call(r.agent.socket, body, how);
  };
  return { ...r, dir, ctx, crew: ctx.parts.crew, page: handlers.crew, told, desk, answers, quit: () => quit.forEach((f) => f()) };
}

module.exports = { bob, until };
