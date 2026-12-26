'use strict';
// Keep evidence of launches for this listening session only. An after-job request
// follows the task through instant steps, a question, and work handed to the crew.
const { AsyncLocalStorage } = require('async_hooks');
const { Items, same } = require('../workspace/items');
const { clean } = require('../workspace/clean');

module.exports = (ctx) => {
  const { talk, agent, input } = ctx, { jobs } = talk;
  const items = new Items(ctx), scope = new AsyncLocalStorage(), owners = new WeakMap();
  const touched = new WeakMap();
  const work = () => [...jobs.queue, ...jobs.asides, jobs.starting, jobs.current?.source].filter(Boolean);
  const group = () => ({ epoch: talk.epoch, waiting: new Set(), submitting: 0 });
  const here = () => active || scope.getStore();
  let active, reply, early, pending, cleaning, instant;
  const note = (answer) => ({ answer, other: true });

  // While the question is up, a queued job mustn't start using one of these windows.
  async function perform(g) {
    if (cleaning) return note('I’m already cleaning up.');
    talk.busy = (talk.busy || 0) + 1;
    try {
      cleaning = clean(ctx, items, g).catch(() => note('I couldn’t check everything. I left the rest alone.'));
      return await cleaning;
    } finally {
      cleaning = null;
      talk.busy--;
    }
  }

  async function finish(g) {
    if (!g?.armed || g === active || g === reply || g.submitting || g.waiting.size) return;
    g.armed = false;
    if (g.epoch !== talk.epoch || !talk.active) return;
    const result = g.failed ? note('The job didn’t finish, so I left the workspace alone.') : await perform(g);
    if (g.epoch !== talk.epoch || !talk.active) return;
    talk.emit('caption', { kind: 'done', text: result.answer, more: true });
    if (!agent.running && !agent.approval) talk.setState('ready');
  }

  async function request(text = '') {
    if (text) {
      const g = here() || group();
      if (!here()) pending = { text, g };
      g.armed = true;
      return null;
    }
    const busy = active || early || instant || reply || work().map((job) => owners.get(job)).find(Boolean);
    if (busy || agent.running || work().length) {
      const g = busy || group();
      if (agent.running && !active) active = g;
      for (const job of work()) if (!owners.has(job)) attach(job, g);
      g.armed = true;
      return note('I’ll clean up what I opened when I’m done.');
    }
    return perform(null);
  }

  function attach(job, g) {
    owners.set(job, g);
    g.waiting.add(job);
    job.over?.then((result) => {
      // A dropped worker resolves with null. A helper owned by the foreground
      // job can also hand back to that job without a separate whenOver.
      if (owners.get(job) !== g || !g.waiting.has(job)) return;
      if (!result) cancel(job);
      else if (job.own && !job.ended) {
        g.waiting.delete(job);
        void finish(g);
      }
    });
  }

  function transfer(from, to) {
    const g = owners.get(from) || (jobs.current === from && active);
    if (!g) return;
    g.waiting.delete(from);
    owners.delete(from);
    if (active === g && jobs.current?.moved) active = null;
    attach(to, g);
  }

  // Canceled jobs are removed without a whenOver notification. A later job
  // with the same words is still a different job and cannot inherit consent.
  const drop = jobs.drop.bind(jobs), clear = jobs.clear.bind(jobs);
  function cancel(job) {
    touched.delete(job);
    const g = owners.get(job) || (jobs.current === job && active);
    if (g) {
      g.armed = false;
      g.waiting.delete(job);
    }
    owners.delete(job);
  }
  jobs.drop = (id) => {
    const job = jobs.find(id);
    if (job) cancel(job.source || job);
    return drop(id);
  };
  jobs.clear = () => {
    work().forEach(cancel);
    if (active) active.armed = false;
    pending = reply = early = null;
    return clear();
  };

  // Session.submit can return before the agent or an entire group of jobs does.
  // Keep the group on the call itself, so a second request can't inherit its flag.
  const submit = talk.submit.bind(talk);
  talk.submit = (text, options) => {
    const g = owners.get(jobs.starting) || (options?.whole && scope.getStore()) || early || group();
    if (jobs.starting && !owners.has(jobs.starting)) attach(jobs.starting, g);
    pending = null;
    early = null;
    const before = new Set(work());
    g.submitting++;
    return scope.run(g, async () => {
      try {
        return await submit(text, options);
      } catch (e) {
        g.failed = true;
        throw e;
      } finally {
        for (const job of work()) if (!before.has(job) && !owners.has(job)) attach(job, g);
        g.submitting--;
        await finish(g);
      }
    });
  };
  const run = talk.run.bind(talk);
  talk.run = (steps, options) => {
    if (options?.early && !scope.getStore()) return scope.run(early ||= group(), () => run(steps, options));
    const g = scope.getStore();
    instant = g;
    return run(steps, options).finally(() => { if (instant === g) instant = null; });
  };
  jobs.whenOver.push((job, state) => {
    touched.delete(job);
    const g = owners.get(job);
    if (!g) return;
    g.waiting.delete(job);
    if (state !== 'done') g.failed = true;
    void finish(g);
  });
  agent.on('begin', ({ text }) => {
    active = (jobs.current?.reply && reply) || (pending?.text === text && pending.g) || scope.getStore() || group();
    pending = reply = null;
  });
  agent.on('finished', () => {
    if (!active || (agent.inbox?.length && !agent.halted)) return;
    const g = active;
    active = null;
    if (agent.halted || agent.refused || !agent.ended) g.failed = true;
    else if (agent.ended.op === 'ask') reply = g;
    void finish(g);
  });
  talk.on('stopped', () => { pending = reply = early = active = null; });
  talk.on('state', ({ state }) => {
    if (state === 'off') {
      items.all = [];
      pending = reply = early = active = null;
    }
  });

  // A background hand can be reading a newly launched window for a while
  // before it reports the launch. Retain only handles for that live task.
  function remember(win, { target, job } = {}) {
    if (job && !owners.has(job)) attach(job, scope.getStore() || group());
    const mark = items.remember(owners.get(job) || here(), win, target);
    const used = touched.get(job);
    if (used?.has('*') || used?.has(String(win.id))) mark();
    return mark;
  }

  // The normal open path serves both the model and the instant lane. Desk also
  // keeps a reference to the original open for things placed on another monitor.
  function watch(obj, method, name) {
    if (!obj?.[method]) return;
    const open = obj[method].bind(obj);
    obj[method] = (...args) => {
      const { epoch } = talk;
      return items.launch(here(), name(...args), () => {
        if (epoch !== talk.epoch || args[2]?.aborted) throw Object.assign(new Error('stopped'), { name: 'Aborted' });
        return open(...args);
      });
    };
  }
  const target = (name, app) => app?.name || name;
  watch(agent, 'open', target);
  watch(agent, 'openFolder', (name) => name);
  watch(ctx.parts.desk?.desk, 'open', target);
  watch(ctx.parts.desk?.desk, 'fresh', (key, url) => url || key);

  const undo = ctx.parts.undo?.inside;
  if (undo?.done) {
    const done = undo.done;
    undo.done = (step, ...args) => {
      const result = done(step, ...args);
      if (step.op === 'windows') {
        const list = input.listWindows();
        for (const was of step.was) {
          const w = items.stamp(list.find((win) => same(win.id, was.id) && win.exe === was.exe));
          const after = step.after.find((now) => same(now.id, was.id));
          if (w && after) Object.assign(items.add(here()), { w, move: { was, after, step } });
        }
      }
      return result;
    };
  }

  // A page with the very same title and URL may contain a reply being written.
  // If either person interacted with it, don't try to infer what's been saved.
  const touch = () => items.touch(input.foreground());
  function physical(id) {
    items.touch(id);
    for (const job of jobs.asides) {
      if (job.kind !== 'pc' || job.state !== 'background') continue;
      const used = touched.get(job) || new Set();
      if (used.has('*')) continue;
      used.add(!id || same(id, 0) || used.size >= 80 ? '*' : String(id));
      touched.set(job, used);
    }
  }
  input.on('physical', physical);
  // Simpler input providers only report 'user', without monitor sharing.
  if (!input.noteUser) input.on('user', (e) => { if (e?.pressed) physical(input.foreground()); });
  agent.on('filled', ({ win }) => items.touch(win));
  const edit = /^(?:type|write|live|paste|fill|set|insert|cell|key|keys|click|double|right|middle|drag|press|menu|stroke|find)$/;
  const performStep = talk.perform.bind(talk);
  talk.perform = (step) => {
    if (items.all.length && edit.test(step.kind)) touch();
    return performStep(step);
  };
  const execute = agent.execute.bind(agent);
  agent.execute = (cmd, batch) => {
    if (items.all.length && edit.test((cmd.then || cmd).op)) touch();
    return execute(cmd, batch);
  };
  return (talk.workspace = { request, remember, transfer, settled: () => cleaning || Promise.resolve() });
};
