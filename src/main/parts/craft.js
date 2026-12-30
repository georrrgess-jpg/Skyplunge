'use strict';
// Making things in other programs from the inside, as jobs beside all others: the window, the mouse and the keyboard stay the
// user's. What a tool can do is in ../craft/tools, the conversation in ../craft/maker.js, what was made in ../craft/shelf.js.
//
//   ctx.parts.craft.start('blender', 'a low-poly fox', { title, after, files, … })   a job like any other, see ../jobs.js
//   ctx.parts.craft.tools()                                                    what can be used on this PC
//   ctx.parts.craft.list(), .drop(id), .open(id)                               what was made
//   ctx.parts.craft.bring(id, 2 | 'before')                                    an earlier version once more, without the model
//
// While a job is at work it listens between two versions: whatever they add goes along with the next request, a pause holds it
// there, and its first request does not wait for their yes to the program, only the program does.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Craft } = require('../craft');
const { Finder } = require('../craft/find');
const { make, readied } = require('../craft/maker');
const { Shelf } = require('../craft/shelf');
const traces = require('../craft/traces');
const critic = require('../critic');
const { levelOf } = require('../cost-level');
const { laid } = require('../craft/ask');
const { collect, place, tell: listed, located } = require('../craft/inputs');
const { isSmall } = require('../craft/small');
const { LUNA } = require('../thrift');
const planner = require('../crew/plan');
const { voice } = require('../daily/common');

const LOOK_MS = 25e3; // after the start, when nobody waits for anything
const ON = /^(?:(?:please|now|ok(?:ay)?|and|also|then|bob|(?:can|could) you),? )*(?:in(?! \d| an? | \w+ (?:min|hour|day|week))|as|with(?:out)?|square|an?(?= (?:\w+ )?version| bit| little)|another|different|make|give|add|remove|take|change|turn|put|move|scale|rotate|try|use|swap|replace|fix|(?:can|could) you|more|less|the|it|now|bigger|larger|smaller|darker|brighter|lighter|simpler|faster|slower|shorter|longer|louder|quieter|fewer|dark|light|notes|speaker notes|insert|delete|drop|shorten|simplify|rewrite|translate|cut|split|merge|combine)\b/i;
const FRESH_MS = 20 * 60e3; // so long “make it bigger” is about what was made last
const LATE = 3; // so often something said while the last version was made is taken up before it is handed over
const SIDE = 1024; // pixels: a picture for the model is no larger, except where only the best will do
const CHANGES = 3; // answers of the small model before the large one takes a change over
const CLEAR = { off: 0, strict: 4 }; // the setting of the critic, where it is not the level that decides

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

module.exports = (ctx) => {
  const { app, agent, talk, settings } = ctx, { jobs } = talk, { thrift } = agent;
  const craft = ctx.craft || new Craft({ finder: new Finder({ known: settings.get('craftPlaces') || {} }) });
  const dir = path.join(app.getPath('userData'), 'craft'), shelf = new Shelf({ dir, home: () => path.join(app.getPath('documents'), 'Bob') });
  const work = path.join(app.getPath('temp') || dir, 'bob-craft');
  const timer = setTimeout(() => craft.look().catch(() => {}), LOOK_MS);
  timer.unref?.();
  ctx.onQuit?.(() => clearTimeout(timer));
  planner.maker = { tools: () => craft.here(), wanted: (text) => craft.wanted(text)?.key || '', part: (text) => craft.part(text)?.key || '', name: (key) => craft.tools.get(key)?.name || '', makes: (key) => craft.tools.get(key)?.makes || '' };

  // --- what the PC has to give --------------------------------------------------------------------------
  const onBattery = () => { try { return !!(ctx.electron || require('electron')).powerMonitor?.isOnBatteryPower?.(); } catch { return false; } };
  /** On battery, during a call, and on a small PC while they work on it: one program at a time, and no more than is needed of it. */
  const sparing = () => onBattery() || jobs.inCall() || (os.cpus().length <= 4 && (ctx.input?.userIdleFor?.() ?? Infinity) < 60e3);
  if (!ctx.craft) craft.heavy = () => (sparing() ? 1 : 2);

  const step = (job, text) => {
    const list = (job.steps ||= []);
    job.detail = text;
    if (list.at(-1)?.text !== text) list.push({ text, at: Date.now() });
    if (list.length > 40) list.shift();
    jobs.show();
  };
  const level = () => levelOf(settings.get('pace'));
  const rounds = (job) => (job.fast ? 0 : job.careful || job.once ? 4 : CLEAR[settings.get('critic')] ?? critic.ROUNDS[level()]);

  /** Another program is started for the first time only after a yes, and from then on without a question. */
  async function permitted(tool, job, signal) {
    const always = settings.get('approval') === 'always', known = (settings.get('craftOk') || []).includes(tool.key);
    if ((!tool.asks || known) && !always) return;
    const yes = await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(always ? `Make “${job.title}” with ${tool.name}?` : tool.asks, signal, job));
    if (!yes) throw Object.assign(new Error(job.unanswered ? 'I needed your answer.' : 'You didn’t want that.'), { cancelled: true, refused: !job.unanswered });
    if (!known && tool.asks) settings.set({ craftOk: [...(settings.get('craftOk') || []), tool.key] });
  }

  /** A second question of a tool, such as sending sound away. With a key a yes is remembered, without one it counts for this once. */
  const agreeing = (job, signal) => async (key, question) => {
    if (question && (settings.get('craftOk') || []).includes(key)) return true;
    const yes = await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(question || key, signal, job));
    if (yes && question) settings.set({ craftOk: [...(settings.get('craftOk') || []), key] });
    return !!yes;
  };

  /** What is said in a recording, see ../craft/audio/hear.js. Null without a key. */
  const hearing = (into) => (settings.key?.() ? require('../craft/audio/hear').hearing({ key: () => settings.key(), dir: into, fetch: ctx.fetch || ((url, how) => require('electron').net.fetch(url, how)), onCost: (usd) => talk.addCost(usd, true, null, 'think', agent.thrift?.session) }) : null);

  /** Pictures for the model are made smaller: it judges a shape and not a pixel, and pays by the pixel. */
  function shrink(url) {
    try {
      const { nativeImage } = ctx.electron || require('electron'), img = nativeImage.createFromDataURL(url), { width, height } = img.getSize();
      if (Math.max(width, height) <= SIDE * 1.15) return url;
      return `data:image/jpeg;base64,${img.resize(width >= height ? { width: SIDE, quality: 'better' } : { height: SIDE, quality: 'better' }).toJPEG(88).toString('base64')}`;
    } catch { return url; }
  }

  // --- one job ------------------------------------------------------------------------------------------
  /** What was handed on, where this version is made. A tool that opens files by their whole path finds them in its source, and is told that it may. */
  const laidOut = (tool, { dir: to, source, given = '' }, inputs = []) => {
    const list = place(inputs, to);
    return { inputs: list, source, ...(tool.paths && list.length && { source: located(source, list), given: [given, ...list.map((i) => `“${i.path}”`)].filter(Boolean).join('\n') }) };
  };
  const doing = (tool, { project = '', files = [] } = {}) => async (job, outer) => {
    const program = await craft.program(tool), entryOf = project ? (tool.reread ? shelf.newest(project, tool.reread) : shelf.get(project)) : null, words = [job.text, entryOf?.brief].filter(Boolean).join('\n');
    const undo = ctx.parts.undo?.inside, into = path.join(work, `${job.id}-${Date.now().toString(36)}`), ctl = new AbortController(), { signal } = ctl;
    const off = () => ctl.abort();
    if (outer.aborted) throw new Error('stopped');
    outer.addEventListener('abort', off, { once: true });
    fs.mkdirSync(into, { recursive: true });
    job.program = tool.name;
    job.tool = tool.key;
    let entry = null, book = null;
    try {
      // What others have made, what they named, and what lay beside it the last time.
      const inputs = collect([...jobs.handed(job), ...files, ...(entryOf?.inputs || [])], path.join(into, 'in'));
      // Some look first at what the user named, a table or their notes. What they find may also change the question, or spare it.
      const agree = agreeing(job, signal), about = { ctx, request: job.text, project: entryOf, signal, step: (text) => step(job, text), files: ctx.parts.toolkit?.inside?.found || null, hear: hearing(into) };
      const ready = await readied(tool, {
        ...about, given: jobs.givenTo(job), after: inputs.map((i) => i.was), inputs, dir: into, program, ask: agree,
        run: async (file, args, how) => { await permitted(tool, job, signal); return craft.run(file, args, { cwd: into, signal, ...how, who: job.id }); },
      });
      const asks = { ...tool, asks: ready.asks ?? tool.asks }, always = settings.get('approval') === 'always';
      const allowed = permitted(asks, job, signal);
      if (always) await allowed;
      let no = null;
      allowed.catch((e) => { no = e; ctl.abort(); }); // the thinking goes on while the question is open, the program does not
      book = undo?.beside(job.text);
      const more = (tool.more || []).filter((m) => m.when.test(words)).map((m) => m.text), notes = [], spare = sparing();
      const fitted = Object.assign(Object.create(tool), {
        check: (source, o) => tool.check?.(tool.paths ? located(source, inputs) : source, { ...o, inputs }) || [],
        make: async (o) => {
          await allowed;
          const made = await tool.make({ ...o, ...laidOut(tool, o, inputs), sparing: spare });
          return tool.eye === false ? { ...made, pictures: [], shown: made.pictures } : made; // for the user, and not for the model
        },
        ...(tool.finish && { finish: (o) => tool.finish({ ...o, ...laidOut(tool, o, inputs), sparing: spare }) }),
      });
      const seat = { run: (file, args, o) => craft.run(file, args, { ...o, who: job.id, rank: () => (job.sooner || 0) * 1e3 + jobs.behind(job) }) };
      const asking = ({ small = false, on = true } = {}) => {
        let turns = 0;
        return async (input, { stuck, first }) => {
          if (small && ++turns > CHANGES) throw Object.assign(new Error('That is more than a small change.'), { more: true });
          await jobs.hold(job, signal); // between two versions is where a pause takes hold
          notes.push(...jobs.heard(job));
          return ctx.parts.web.think(job, () => {
            const { refused } = thrift, marks = !refused.has('marks'), less = small || first || stuck || refused.has('updates') ? '' : 'none';
            return { ...(small && { model: LUNA }), input: laid(input, { more, notes, marks, on, effort: less, shrink: level() === 'best' ? null : shrink }), reasoning: { effort: 'low' }, ...(marks && { prompt_cache_options: { mode: 'explicit' } }) };
          }, { signal, asked: job.text, stuck, kind: 'craft' });
        };
      };
      // The examiner asks once for each version. Nothing of that is read again, so nothing of it is put into the cache.
      const examined = async (input, { judge, first, stuck = 0 } = {}) => {
        await jobs.hold(job, signal);
        return ctx.parts.web.think(job, () => ({ input, reasoning: { effort: judge || first || stuck ? 'low' : 'none' }, ...(!thrift.refused.has('marks') && { prompt_cache_options: { mode: 'explicit' } }) }), { signal, asked: job.text, stuck, kind: 'craft' });
      };
      const given = [jobs.givenTo(job), listed(inputs), ready.given].filter(Boolean).join('\n\n');
      const one = ({ think = asking({ on: rounds(job) > 0 }), ...o } = {}) => make({ ...ctx.parts.critic?.guide(job, tool, signal, entryOf), ask: examined, tool: fitted, craft: seat, program, agree, files: about.files, hear: about.hear, signal, dir: into, project: entryOf, request: job.text, given, ready, rounds: rounds(job), step: (text) => step(job, text), ...studio.during(job, tool, { critic, think }), ...o });
      const from = (n) => { const d = path.join(into, n); fs.mkdirSync(d, { recursive: true }); return d; };

      async function whole() {
        tool.warm && Promise.resolve(allowed).then(() => tool.warm({ program, run: (file, args, o) => craft.run(file, args, { signal, ...o, who: job.id }) })).catch(() => {});
        let made = null;
        if (entryOf && level() !== 'best' && !thrift.refused.has('luna') && !job.after?.length && isSmall(job.text, tool)) {
          made = await one({ rounds: 0, dir: from('small'), think: asking({ small: true, on: false }) }).catch((e) => {
            if (signal.aborted || e.cancelled || e.missing) throw e;
            return null;
          });
          // It counts when it ran, is another source than before, and nothing that can be measured is badly wrong.
          if (made && (made.source === entryOf.source || made.local?.findings.some((f) => f.grave))) made = null;
          job.small = !!made;
        }
        made ||= await one();
        // What they said while the last version was made has not been in any request yet.
        for (let n = 1, late; n <= LATE && (late = jobs.heard(job)).length; n++) {
          step(job, 'Taking up what you said');
          const text = late.join('\n'), before = made;
          made = await one({ request: text, project: { title: before.title, source: before.source, options: before.options, brief: job.text }, dir: from(`late${n}`), rounds: Math.min(1, rounds(job)) });
          made.versions = [...before.versions, ...made.versions].map((v, i) => ({ ...v, n: i + 1 }));
        }
        // "Use the second one", said while it was at work.
        const kept = job.keep && (job.keep === 'before' ? made.versions.at(-2) : made.versions[job.keep - 1]);
        return kept ? { ...made, ...kept, findings: kept.findings, versions: made.versions } : made;
      }
      const made = await (book ? book.run(whole) : whole()).catch((e) => { throw no || e; });
      step(job, 'Putting it into your documents');
      entry = await shelf.put({ ...made, ...(made.shown && { pictures: made.shown }), tool: tool.key, request: job.text, inputs }, { project: entryOf, whole: tool.whole, note: noting(undo, book) });
      const rest = await tool.placed?.(entry, made, { ask: agree }); // what can only be done once the files are where they stay
      brought(job, entry, tool);
      ctx.parts.critic?.keep(entry, made, { tool, job });
      await studio.finished(job, entry, made); // before the pictures of the versions go away with `into`
      const left = made.then?.length ? after(job, made.then) : '';
      return [tell(entry, made, tool), rest, left].filter(Boolean).join('\n\n');
    } finally {
      outer.removeEventListener('abort', off);
      studio.over(job);
      book?.over({ said: entry ? `Made “${entry.title}”` : '', outcome: outer.aborted ? 'stopped' : entry ? 'done' : 'failed', usd: job.spent.usd, turns: 0 });
      // What it was made from is on the shelf; these are only Bob's own copies.
      fs.rm(into, { recursive: true, force: true, maxRetries: 3 }, () => {});
    }
  };
  const noting = (undo, book) => async (to) => undo?.journal.step(book.job, { op: 'made', how: 'craft', time: Date.now(), to, stamp: await require('../undo/hands').stamp(to) });

  const dataOf = ({ files, picture, facts, score, version, title, folder }, tool) => ({
    table: null, text: '', files: files.map((f) => f.path), picture, facts: facts || {}, score, version, tool: tool.key, name: tool.name, title, folder,
    things: files.map(({ path: p, what, kind }) => ({ path: p, what, ...(kind && { kind }) })),
  });
  /** Something from the shelf as if its job had just ended, so that others can go on from it: "put the logo into the essay", a day later. */
  function asJob(entry) {
    const tool = craft.tools.get(entry.tool), files = entry.files.filter((f) => fs.existsSync(f.path)), line = `“${entry.title}” is ready.`;
    return tool && files.length ? { id: `made-${entry.id}`, kind: 'craft', tool: tool.key, title: entry.title, text: entry.brief || entry.request || entry.title, state: 'done', ended: 'done', endedAt: entry.at, line, result: line, made: entry.id, after: [], spent: { usd: 0 }, data: dataOf({ ...entry, files }, tool) } : null;
  }

  /** What the job has made, for its card and for those that go on from it, see ../crew/given.js. */
  function brought(job, entry, tool) {
    const { id } = entry;
    Object.assign(job, { changed: true, book: job.book || null, made: id, title: entry.title });
    job.data = dataOf(entry, tool);
    ctx.home?.tell?.('craft', { made: id });
  }

  /** What is left to be done in a window of their own. @returns what is said of it when the job in front does it itself */
  function after(job, list) {
    const say = list.map((t) => t.text).join(' ');
    if (job.own) return `Left to do in the user’s window: ${say}`;
    try {
      for (const t of list.slice(0, 3)) ctx.parts.crew.start({ kind: ['pc', 'hands', 'web'].includes(t.kind) ? t.kind : 'hands', title: t.title || '', text: t.text }, { after: [job], group: job.group });
      return '';
    } catch { return `Left to do: ${say}`; }
  }

  function tell(entry, made, tool) {
    const facts = Object.entries(entry.facts || {}).map(([k, v]) => `${k} ${v}`).join(', ');
    const line = made.said && made.said.length < 160 ? made.said.replace(/[.\s]*$/, '.') : `“${entry.title}” is ready.`;
    return [`${line} It’s in Documents, in Bob\\${path.basename(entry.folder)}.`, `**${entry.title}**${tool.find ? `, made with ${tool.name}` : ''}${entry.version > 1 ? `, version ${entry.version}` : ''}\n${entry.files.slice(0, 12).map((f) => `- ${path.relative(entry.folder, f.path)}${f.what ? `: ${f.what}` : ''}`).join('\n')}`,
      facts && `Measured: ${facts}.`, ctx.parts.critic?.of(entry.id) ? ctx.parts.critic.course(entry.id) : made.turns ? `I looked it over ${made.turns === 1 ? 'once' : `${made.turns} times`}${made.score !== null && made.score !== undefined ? ` and give it ${made.score} out of 10` : ''}.` : '',
      ...(made.tells || made.tell || []), made.findings?.length ? `Still not perfect: ${made.findings.slice(0, 3).join('; ')}.` : ''].filter(Boolean).join('\n\n');
  }

  /**
   * @param options as for crew.start, and project: the id of what is gone on with, files: [{ path, what }] that they named for it
   */
  function start(key, text, { title = '', project = '', files = [], now, ...options } = {}) {
    const tool = craft.tools.get(key);
    if (!tool) throw new Error('that is not possible here');
    const job = jobs.aside(text, { title: title || (project && shelf.get(project)?.title) || '', ...options, kind: 'craft', work: doing(tool, { project, files }), mark: { tool: key, program: tool.name, project, alone: !!tool.alone } });
    // Whether the program is there is known long before its turn: nobody should wait for an essay to hear that Blender is missing.
    if (tool.find) craft.program(tool).catch((e) => {
      if (!e.missing || job.ended || job.state !== 'waiting' || !jobs.asides.includes(job)) return;
      job.line = e.message;
      jobs.failWaiting(job, e.message);
      if (!job.own) jobs.report(job);
    });
    return job;
  }

  /** An earlier version once more: the files if they are still there, or else its source is run again. Neither asks the model. */
  async function bring(id, which) {
    const p = shelf.get(id), tool = p && craft.tools.get(p.tool), old = p && shelf.versionOf(id, which);
    if (!p || !tool) throw new Error('I don’t have that any more.');
    const name = which === 'before' ? 'the version before' : which === 'last' ? 'the newest version' : `version ${which}`;
    if (!old) throw new Error(`There is no ${name === 'the version before' ? 'version before this one' : name} of “${p.title}”.`);
    if (old === p) return { entry: p, same: true };
    return jobs.aside(`${p.title}: ${name}`, { title: p.title, kind: 'craft', work: async (job, signal) => {
      Object.assign(job, { tool: tool.key, program: tool.name });
      step(job, `Bringing back ${name}`);
      const undo = ctx.parts.undo?.inside, book = undo?.beside(`Back to ${name} of ${p.title}`), into = path.join(work, `${job.id}-${Date.now().toString(36)}`);
      let entry = null;
      try {
        const kept = (old.files || []).map((f) => ({ ...f, path: [path.join(p.folder, 'Earlier versions', `${path.parse(f.path).name} v${old.version}${path.extname(f.path)}`), f.path].find((x) => fs.existsSync(x)), name: path.basename(f.path) }));
        const again = async () => {
          const program = await craft.program(tool), at = path.join(into, 'v1');
          await permitted(tool, job, signal);
          fs.mkdirSync(at, { recursive: true });
          return tool.make({ title: p.title, options: old.options || {}, dir: at, program, signal, project: p, request: old.request || p.request, ready: {}, ...laidOut(tool, { dir: at, source: old.source }, p.inputs), sparing: sparing(), step: (t) => step(job, t), run: (file, args, how) => craft.run(file, args, { cwd: at, signal, ...how, who: job.id }) });
        };
        const made = !tool.whole && kept.length && kept.every((f) => f.path) && old.version ? { files: kept, pictures: [] } : await again();
        entry = await shelf.put({ facts: old.facts, score: old.score, ...made, tool: tool.key, title: p.title, source: old.source, options: old.options || {}, request: old.request || p.request, inputs: p.inputs || [] }, { project: p, whole: tool.whole, note: noting(undo, book) });
        brought(job, entry, tool);
        return tell(entry, { ...made, said: `“${p.title}” is back to ${name}.` }, tool);
      } finally {
        book?.over({ said: entry ? `Back to ${name} of “${p.title}”` : '', outcome: entry ? 'done' : 'failed', usd: job.spent.usd, turns: 0 });
        fs.rm(into, { recursive: true, force: true, maxRetries: 3 }, () => {});
      }
    } });
  }

  const last = () => { const p = shelf.list()[0]; return p && Date.now() - p.at < FRESH_MS ? p : null; };
  /** “Make Orchard Catch harder”, also a week later: whoever says its name means it. */
  const named = (text) => shelf.list().find((p) => p.title.length > 3 && new RegExp(`(?<![\\p{L}\\p{N}])${p.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text)) || null;
  const open = async (id) => {
    const p = shelf.get(id), tool = p && craft.tools.get(p.tool), file = p && (tool?.open?.(p) || p.files[0]?.path);
    if (!file || !fs.existsSync(file)) return 'That file isn’t where I put it any more.';
    return (ctx.files?.open ? ctx.files.open(file) : ctx.shell.openPath(file));
  };

  voice(talk, 'craft', {
    order: 7.155, brief: 'make something in a program such as Blender',
    match(text, info = {}) {
      if (info.wasAsked || info.practice || info.running || agent.running || ctx.parts.crew?.placed?.() || ctx.parts.crew?.minds?.(text)) return null;
      const gone = traces.wish(text);
      if (gone) return { care: 'certain', run: () => takeOut(gone) };
      const tool = craft.wanted(text), p = !tool && (named(text) || last());
      // "A model of a fox and an essay about them" is two things, and the first tool that knows one of them must not take all.
      if (tool) return ctx.parts.crew?.several?.(text) ? null : { care: 'certain', run: () => begin(tool, text) };
      if (p && (craft.tools.get(p.tool)?.knows || craft.tools.get(p.tool)?.sure || ON.test(text)) && !ctx.parts.crew?.several?.(text) && craft.tools.get(p.tool)?.follows?.(text, p)) return { care: 'certain', run: () => begin(craft.tools.get(p.tool), text, p) };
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
    return { answer: project ? `I’ll change “${project.title}”.` : `I’ll make it${tool.find ? ` with ${tool.name}` : ''}. You can go on meanwhile.` };
  }

  /** The tools that make something of what is said here, for those who would click it together otherwise. */
  const NOUNS = /\b(?:and|of|the|for|with|from|data|files?|edits?|new|own)\b/g, MAKING = /\b(?:make|create|build|design|model|render|compose|produce|develop|draw|animate|generate|record|program|put|add|insert|illustrate|need|want|with an?)\b/;
  function fits(text) {
    const t = String(text).toLowerCase(), parts = [text, ...String(text).split(/[,;.\n]|\b(?:and|then|for)\b/i).map((p) => p.trim()).filter((p) => p.length > 5)];
    return craft.here().filter((tool) => parts.some((p) => { try { return tool.wants?.(p); } catch { return false; } })
      || (tool.about ? tool.about.test(text) : MAKING.test(t) && (tool.makes || '').toLowerCase().replace(NOUNS, ' ').split(/[^\p{L}\d-]+/u).some((w) => w.length > 3 && new RegExp(`\\b${w.replace(/(?:ies|s|y)$/, '')}(?:ies|e?s|y)?\\b`).test(t))));
  }
  /** For the hand behind the windows: a tool makes the file that it needs, and it goes on with that. */
  function helping(job, signal) {
    const some = fits(job.text);
    return some.length ? { tools: some.map((t) => `${t.key} (${t.makes})`).join(', '), run: async (key, text) => {
      const tool = some.find((t) => t.key === key) || craft.here().find((t) => t.key === key);
      if (!tool) throw new Error(`there is no tool “${key}” here; there is ${some.map((t) => t.key).join(', ')}`);
      const inner = start(tool.key, text, { own: true, context: short(job.text, 400) }), stop = () => jobs.drop(inner.id);
      inner.awaited = true; // the hand tells of it, and nobody else
      signal?.addEventListener('abort', stop, { once: true });
      try { await jobs.duringWait(job, signal, () => inner.over, true); } finally { signal?.removeEventListener('abort', stop); }
      if (inner.ended !== 'done') throw new Error(inner.problem || inner.line || 'it did not work out');
      job.data = { ...job.data, files: [...(job.data?.files || []), ...(inner.data?.files || [])] };
      return `Ready: ${(inner.data?.files || []).join(', ') || inner.line}`;
    } } : null;
  }
  require('../packs/craft').craft = { here: () => craft.here(), fits, start };
  const studio = require('../craft/studio')(ctx, { craft, shelf, start, open }); // the page, and what it needs to know meanwhile
  const api = { start, begin, fits, helping, bring, asJob, open, last, tools: () => craft.here(), list: () => shelf.list(), get: (id) => shelf.get(id), drop: (id) => { ctx.parts.critic?.drop(id); return studio.drop(id); }, traces: () => traces.list(settings.get('craftOk') || []), dropTrace, craft, shelf, studio, sparing };
  return api;
};
