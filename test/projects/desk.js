'use strict';
// Bob with the pretend projects on a pretend desk, VS Code in front: real git, real node, a model whose answers are written
// down, and every question answered as the test wants. Everything that went to the model is kept, to be counted.
const fs = require('node:fs');
const { build } = require('./builder');
const { bob, until } = require('../crew-rig');

async function coder(t, { yes = () => true, front = { exe: 'Code', title: 'total.js - corner-shop - Visual Studio Code' }, approval = 'risky', terminal = null, model = null } = {}) {
  const b = build(), r = await bob(t), more = { approval }, { get } = r.ctx.settings, questions = [], thought = [];
  t.after(b.gone);
  Object.assign(r.ctx.settings, { get: (k) => (k in more ? more[k] : get(k)), set: (p) => Object.assign(more, p), key: () => 'x' });
  r.ctx.code = { home: b.home, places: b.places, editors: [] };
  const { undo } = r.ctx.parts;
  r.ctx.shell = { ...r.ctx.shell, trashItem: async (f) => fs.rmSync(f) }; // the Recycle Bin
  if (!undo) r.ctx.parts.undo = require('../../src/main/parts/undo')(r.ctx);
  r.ctx.parts.projects = require('../../src/main/parts/projects')(r.ctx);
  r.input.windows = front ? [{ id: 5, front: true, ...front }] : [];
  if (terminal) r.ctx.uia = { ...r.ctx.uia, text: async () => terminal(b) };
  Object.assign(r.crew.asking.times, { look: 5, gather: 5, tell: 20 });
  const { think } = r.ctx.parts.web, left = [...(model || [])];
  r.ctx.parts.web.think = async (job, body, how) => {
    const sent = body.input.flatMap((m) => m.content.map((c) => c.text)).join('\n');
    const reply = model ? left.shift() : await think.call(r.ctx.parts.web, job, body, how);
    if (reply === undefined) throw new Error(`the model was asked once too often:\n${sent}`);
    thought.push({ sent, reply });
    return reply;
  };
  const tick = setInterval(() => { if (r.agent.approval) { questions.push(r.agent.approval.question); r.agent.answer(yes(questions.at(-1))); } }, 5);
  t.after(() => clearInterval(tick));
  const say = async (text) => { const from = r.captions.length; await r.talk.submit(text); return r.captions.slice(from).join('\n'); }, projects = r.ctx.parts.projects;
  return { ...r, ...b, questions, thought, left, say, projects, more, heard: () => r.captions.join('\n'), until, quiet: () => until(() => !r.talk.jobs.asides.some((j) => j.kind === 'craft' && !j.end && !j.done && j.status !== 'done'), 30000) };
}

/** One of the tasks from the sentence to the check. @returns what it took */
async function perform(t, task) {
  const front = task.python ? { exe: 'WindowsTerminal', title: 'weather-log - Windows Terminal' } : undefined;
  const b = await coder(t, { ...(front && { front }), terminal: task.terminal, model: task.model || [] });
  task.setup?.(b);
  const from = Date.now();
  let ended = null;
  const { start } = b.projects, { aside } = b.talk.jobs;
  b.talk.jobs.aside = (text, o) => aside.call(b.talk.jobs, text, { ...o, work: async (job, signal) => { try { return (ended = await o.work(job, signal)); } catch (e) { ended = `failed: ${e.message}`; throw e; } } });
  void start;
  let said = await b.say(task.say);
  if (task.job) { await until(() => ended !== null, 60000); said += `\n${ended}`; }
  task.check(b, said);
  if (b.requests.length) throw new Error(`${task.name}: the model at the screen was needed`);
  if (b.left.length) throw new Error(`${task.name}: ${b.left.length} answers of the model were not needed`);
  return { turns: b.thought.length, letters: b.thought.reduce((n, x) => n + x.sent.length + x.reply.length, 0), questions: b.questions, ms: Date.now() - from, said };
}

module.exports = { coder, perform, until };
