'use strict';
// Whole Bob with jobs that never end by themselves, and a list of what is done to them: for what people say in the middle of
// his work. The model never answers. Used by talk-jobs-100.test.js.
require('./own-home');
const { everyone, sleep } = require('./all-parts');
const { Desk } = require('./pretend-windows');

const EXES = { 'google chrome': 'chrome', word: 'winword', powerpoint: 'powerpnt' };
const forever = (signal) => new Promise((_, no) => signal?.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'aborted' })), { once: true }));

/** @param jobs [kind, what they asked for, title] @param window what is in front, as its title reads */
async function midway(t, jobs, { window = 'Inbox - Google Chrome', ago = 5 * 60e3 } = {}) {
  const b = await everyone(t, { real: true, bare: true }), { ctx, talk, agent } = b, did = [], told = [];
  const app = window.split(' - ').at(-1).toLowerCase();
  b.input.windows = [{ id: 10, title: window, exe: EXES[app] || app, front: true }];
  b.input.title = window;
  ctx.desk = new Desk();
  const { craft } = ctx.parts.craft;
  for (const k of craft.tools.keys()) craft.there.set(k, true);
  craft.finder.where = async (tool) => ({ path: `/pretend/${tool.key}`, exe: `/pretend/${tool.key}` });
  agent.socket.create = (body, how) => forever(how.signal);
  for (const [kind, text, title] of jobs) {
    if (kind === 'web') talk.jobs.aside(text, { title, kind, work: async (job, signal) => { for (;;) { await talk.jobs.hold(job, signal); await forever(signal); } } });
    else ctx.parts.crew.start({ kind, text, title }, { now: true });
  }
  await sleep(30);
  const all = () => [...talk.jobs.asides, ...talk.jobs.queue].filter((j) => !j.ended);
  for (const j of all()) j.at = Date.now() - ago;
  const name = (id) => talk.jobs.find(id)?.title || id, tap = (o, m, f) => { const was = o[m].bind(o); o[m] = (...a) => (did.push(f(...a)), was(...a)); };
  tap(talk.jobs, 'steer', (id, s) => `change ${name(id)}: ${s}`);
  tap(talk.jobs, 'drop', (id) => `drop ${name(id)}`);
  tap(talk.jobs, 'pause', (id, on = true) => `${on ? 'pause' : 'resume'} ${name(id)}`);
  tap(talk.jobs, 'first', (id) => `first ${name(id)}`);
  tap(agent, 'send', (s) => `model: ${s}`);
  tap(talk, 'answer', (s) => `chat: ${s}`);
  talk.on('caption', (c) => { if (c.text && c.kind === 'done') told.push(c); });
  return { ...b, ctx, talk, did, told, left: () => all().map((j) => `${j.paused ? '(paused) ' : ''}${j.title}`),
    async say(text) {
      did.length = told.length = 0;
      const going = Promise.resolve(talk.submit(text, { spoken: true })).catch(() => {});
      await Promise.race([going, sleep(1200)]);
      for (let still = 0, n = -1; still < 3; await sleep(30)) { const at = did.length + told.length; still = at === n ? still + 1 : 0; n = at; }
      const r = { did: [...did], said: told.map((c) => c.text).join(' '), voice: told.at(-1)?.voice, left: this.left() };
      if (/\?$/.test(r.said)) talk.asked = null;
      return r;
    } };
}

module.exports = { midway };
