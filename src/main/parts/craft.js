'use strict';
// Making things in other programs from the inside, as jobs beside all others: the window, the mouse and the keyboard stay the
// user's. What a tool can do is in ../craft/tools, the conversation in ../craft/maker.js, what was made in ../craft/shelf.js.
//
//   ctx.parts.craft.start('blender', 'a low-poly fox', { title, after, … })   a job like any other, see ../jobs.js
//   ctx.parts.craft.tools()                                                    what can be used on this PC
//   ctx.parts.craft.list(), .drop(id), .open(id)                               what was made
const fs = require('fs');
const path = require('path');
const { Craft } = require('../craft');
const { Finder } = require('../craft/find');
const { make } = require('../craft/maker');
const { Shelf } = require('../craft/shelf');
const traces = require('../craft/traces');
const critic = require('../critic');
const { levelOf } = require('../cost-level');
const planner = require('../crew/plan');
const { voice } = require('../daily/common');

const LOOK_MS = 25e3; // after the start, when nobody waits for anything
const ON = /^(?:(?:please|now|ok(?:ay)?|and|also|then|bob),? )*(?:make|give|add|remove|take|change|turn|put|move|scale|rotate|try|use|swap|replace|more|less|the|it|now|bigger|smaller|darker|brighter|faster|slower|shorter|longer|louder|quieter)\b/i;
const FRESH_MS = 20 * 60e3; // so long “make it bigger” is about what was made last

module.exports = (ctx) => {
  const { app, agent, talk, settings } = ctx, { jobs } = talk;
  const craft = ctx.craft || new Craft({ finder: new Finder({ known: settings.get('craftPlaces') || {} }) });
  const dir = path.join(app.getPath('userData'), 'craft'), shelf = new Shelf({ dir, home: () => path.join(app.getPath('documents'), 'Bob') });
  const work = path.join(app.getPath('temp') || dir, 'bob-craft');
  const timer = setTimeout(() => craft.look().catch(() => {}), LOOK_MS);
  timer.unref?.();
  ctx.onQuit?.(() => clearTimeout(timer));
  planner.maker = { tools: () => craft.here(), wanted: (text) => craft.wanted(text)?.key || '' };

  const step = (job, text) => { job.detail = text; (job.steps ||= []).push(text); jobs.show(); };
  const rounds = (job) => (job.fast ? 0 : { off: 0, strict: 4 }[settings.get('critic')] ?? critic.ROUNDS[levelOf(settings.get('pace'))]);

  /** Another program is started for the first time only after a yes, and from then on without a question. */
  async function permitted(tool, job, signal) {
    const always = settings.get('approval') === 'always', known = (settings.get('craftOk') || []).includes(tool.key);
    if ((!tool.asks || known) && !always) return;
    const yes = await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(always ? `Make “${job.title}” with ${tool.name}?` : tool.asks, signal, job));
    if (!yes) throw Object.assign(new Error(job.unanswered ? 'I needed your answer.' : 'You didn’t want that.'), { cancelled: true, refused: !job.unanswered });
    if (!known && tool.asks) settings.set({ craftOk: [...(settings.get('craftOk') || []), tool.key] });
  }

  /** A second question of a tool, such as sending sound away or switching something on in a program. A yes is remembered under its name. */
  const asking = (job, signal) => async (key, question) => {
    if ((settings.get('craftOk') || []).includes(key)) return true;
    const yes = await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(question, signal, job));
    if (yes) settings.set({ craftOk: [...(settings.get('craftOk') || []), key] });
    return !!yes;
  };
  /** What is said in a recording, see ../craft/audio/hear.js. Null without a key. */
  const hearing = (into) => (settings.key?.() ? require('../craft/audio/hear').hearing({ key: () => settings.key(), dir: into, fetch: ctx.fetch || ((url, how) => require('electron').net.fetch(url, how)), onCost: (usd) => talk.addCost(usd, true, null, 'think', agent.thrift?.session) }) : null);

  const doing = (tool, project) => async (job, signal) => {
    const program = await craft.program(tool);
    await permitted(tool, job, signal);
    const undo = ctx.parts.undo?.inside, book = undo?.beside(job.text), into = path.join(work, `${job.id}-${Date.now().toString(36)}`), entryOf = project ? shelf.get(project) : null;
    fs.mkdirSync(into, { recursive: true });
    job.program = tool.name;
    let entry = null;
    try {
      const go = () => make({
        tool, craft, program, critic, signal, dir: into, project: entryOf, request: job.text, given: jobs.givenTo(job), rounds: rounds(job), step: (text) => step(job, text),
        ask: asking(job, signal), files: ctx.parts.toolkit?.inside?.found || null, hear: hearing(into),
        think: (input, { stuck, first }) => ctx.parts.web.think(job, { input, reasoning: { effort: first || stuck ? 'low' : 'none' } }, { signal, asked: job.text, stuck, kind: 'craft' }),
      });
      const made = await (book ? book.run(go) : go());
      step(job, 'Putting it into your documents');
      entry = await shelf.put({ ...made, tool: tool.key, request: job.text }, {
        project: entryOf, note: async (to) => undo?.journal.step(book.job, { op: 'made', how: 'craft', time: Date.now(), to, stamp: await require('../undo/hands').stamp(to) }),
      });
      const more = await tool.placed?.(entry, made, { ask: asking(job, signal) }); // what can only be done once the files are where they stay
      job.changed = true;
      job.book = book?.job || null;
      job.made = entry.id;
      job.data = { table: null, text: '', files: entry.files.map((f) => f.path), picture: entry.picture };
      ctx.home?.tell?.('craft', { made: entry.id });
      return [tell(entry, made, tool), more].filter(Boolean).join('\n\n');
    } finally {
      book?.over({ said: entry ? `Made “${entry.title}”` : '', outcome: signal.aborted ? 'stopped' : entry ? 'done' : 'failed', usd: job.spent.usd, turns: 0 });
      // What it was made from is on the shelf; these are only Bob's own copies.
      fs.rm(into, { recursive: true, force: true, maxRetries: 3 }, () => {});
    }
  };

  function tell(entry, made, tool) {
    const main = entry.files[0], facts = Object.entries(entry.facts || {}).map(([k, v]) => `${k} ${v}`).join(', ');
    const line = made.said && made.said.length < 160 ? made.said.replace(/[.\s]*$/, '.') : `“${entry.title}” is ready.`;
    return [`${line} It’s in Documents, in Bob\\${path.basename(entry.folder)}.`, `**${entry.title}**, made with ${tool.name}${entry.version > 1 ? `, version ${entry.version}` : ''}\n${entry.files.map((f) => `- ${path.basename(f.path)}${f.what ? `: ${f.what}` : ''}`).join('\n')}`,
      facts && `Measured: ${facts}.`, made.turns ? `I looked it over ${made.turns === 1 ? 'once' : `${made.turns} times`}${made.score !== null && made.score !== undefined ? ` and give it ${made.score} out of 10` : ''}.` : '',
      made.findings?.length ? `Still not perfect: ${made.findings.slice(0, 3).join('; ')}.` : '', main ? '' : null].filter(Boolean).join('\n\n');
  }

  /** @param options as for crew.start, and project: the id of what is gone on with */
  function start(key, text, { title = '', project = '', now, ...options } = {}) {
    const tool = craft.tools.get(key);
    if (!tool) throw new Error('that is not possible here');
    return jobs.aside(text, { title: title || (project && shelf.get(project)?.title) || '', ...options, kind: 'craft', work: doing(tool, project) });
  }

  const last = () => { const p = shelf.list()[0]; return p && Date.now() - p.at < FRESH_MS ? p : null; };
  const open = async (id) => {
    const p = shelf.get(id), tool = p && craft.tools.get(p.tool), file = p && (tool?.open?.(p) || p.files[0]?.path);
    if (!file || !fs.existsSync(file)) return 'That file isn’t where I put it any more.';
    return (ctx.files?.open ? ctx.files.open(file) : ctx.shell.openPath(file));
  };

  voice(talk, 'craft', {
    order: 7.155, brief: 'make something in a program such as Blender',
    match(text, info = {}) {
      if (info.wasAsked || info.practice || info.running) return null;
      const gone = traces.wish(text);
      if (gone) return { care: 'certain', run: () => takeOut(gone) };
      const tool = craft.wanted(text), p = !tool && last();
      if (tool) return { care: 'certain', run: () => begin(tool, text) };
      if (p && (craft.tools.get(p.tool)?.knows || ON.test(text)) && craft.tools.get(p.tool)?.follows?.(text, p)) return { care: 'certain', run: () => begin(craft.tools.get(p.tool), text, p) };
      return null;
    },
  });
  /** His scripts and switches in other programs, see ../craft/traces.js. What is gone is asked about anew. */
  async function dropTrace(id) {
    const done = await traces.drop(id), key = id === 'audacity' ? 'audacity' : 'resolve-script';
    if (done) settings.set({ craftOk: (settings.get('craftOk') || []).filter((k) => k !== key) });
    return done;
  }
  async function takeOut(kind) {
    const here = traces.list(settings.get('craftOk') || []).filter((x) => x.id.startsWith(kind));
    if (!here.length) return { answer: kind === 'audacity' ? 'I haven’t switched that on in Audacity, so there’s nothing to switch off.' : 'I have no script in DaVinci Resolve.' };
    try { for (const x of here) await dropTrace(x.id); } catch (e) { return { answer: e.message }; }
    return { answer: kind === 'audacity' ? 'Audacity’s connection for scripts is off again.' : here.length > 1 ? `My ${here.length} scripts are out of DaVinci Resolve.` : 'My script is out of DaVinci Resolve.' };
  }
  async function begin(tool, text, project = null) {
    try { await craft.program(tool); } catch (e) { return { answer: e.message }; }
    start(tool.key, text, { project: project?.id || '' });
    return { answer: project ? `I’ll change “${project.title}”.` : `I’ll make it with ${tool.name}. You can go on meanwhile.` };
  }

  require('../packs/craft').craft = { here: () => craft.here(), start };
  return { start, open, tools: () => craft.here(), list: () => shelf.list(), get: (id) => shelf.get(id), drop: (id) => shelf.drop(id), traces: () => traces.list(settings.get('craftOk') || []), dropTrace, craft, shelf };
};
