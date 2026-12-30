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
const { make } = require('../craft/maker');
const { Shelf } = require('../craft/shelf');
const traces = require('../craft/traces');
const critic = require('../critic');
const { levelOf } = require('../cost-level');
const { laid } = require('../craft/ask');
const { collect, place, tell: listed } = require('../craft/inputs');
const { isSmall } = require('../craft/small');
const { LUNA } = require('../thrift');
const planner = require('../crew/plan');
const { voice } = require('../daily/common');

const LOOK_MS = 25e3; // after the start, when nobody waits for anything
const ON = /^(?:(?:please|now|ok(?:ay)?|and|also|then|bob|(?:can|could) you),? )*(?:in(?! \d| an? | \w+ (?:min|hour|day|week))|as|with(?:out)?|square|an?(?= (?:\w+ )?version| bit| little)|another|different|make|give|add|remove|take|change|turn|put|move|scale|rotate|try|use|swap|replace|fix|let|more|less|the|it|now|bigger|larger|smaller|darker|brighter|lighter|simpler|faster|slower|shorter|longer|louder|quieter|fewer|dark|light|notes|speaker notes|insert|delete|drop|shorten|simplify|rewrite|translate|cut|split|merge|combine)\b/i;
const FRESH_MS = 20 * 60e3; // so long “make it bigger” is about what was made last
const LATE = 3; // so often something said while the last version was made is taken up before it is handed over
const SIDE = 1024; // pixels: a picture for the model is no larger, except where only the best will do
const CHANGES = 3; // answers of the small model before the large one takes a change over
const SHOWN = 12; // files that are named in the answer
const CLEAR = { off: 0, strict: 4 }; // the setting of the critic, where it is not the level that decides

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

const UNTRIED = /\b(?:haven’t (?:run|seen the pages|tried)|couldn’t (?:run|try|write))\b/;
const CAN_MAKE = /^(?:(?:hey|ok(?:ay)?|so|and|bob)[, ]+)*(?:(?:which|what) (?:programs|apps|software|tools) (?:can|do) you (?:use|work (?:with|in)|make things (?:with|in)|control)|what (?:else |kinds? of things |things )?can you (?:make|create|build|produce)(?: for me| here)?)\??$/i;
const MAKES = { picture: 'pictures and posters', slides: 'slides', shape: 'parts for a 3D printer', blender: '3D models in Blender', circuit: 'circuits', music: 'music', audio: 'cleaner recordings', film: 'cuts of your clips', photo: 'edits of photos in GIMP', program: 'small programs and websites', notebook: 'notebooks', latex: 'papers in LaTeX', cards: 'flash cards' };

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

  /** A question of a tool itself, such as sending sound away or trying a script on made-up files. With a `key` a yes counts from then on. */
  const asksFor = (job, signal) => async (question, { key = '' } = {}) => {
    if (key && (settings.get('craftOk') || []).includes(key)) return true;
    const yes = !!(await jobs.duringWait(job, signal, () => ctx.parts.crew.ask(question, signal, job)));
    if (yes && key) settings.set({ craftOk: [...(settings.get('craftOk') || []), key] });
    return yes;
  };
  /** What is said in a recording, see ../craft/audio/hear.js. Null without a key. */
  const hearing = (into) => (settings.key?.() ? require('../craft/audio/hear').hearing({ key: () => settings.key(), dir: into, fetch: ctx.fetch || ((url, how) => require('electron').net.fetch(url, how)), onCost: (usd) => talk.addCost(usd, true, null, 'think', thrift?.session) }) : null);
  /** What a tool gets that looks at something of the user's first, see ../craft/index.js. */
  const looking = (job, signal, into, ask, more) => ({ ctx, dir: into, signal, ask, files: ctx.parts.toolkit?.inside?.found || null, hear: hearing(into), step: (text) => step(job, text), run: (file, args, o) => craft.run(file, args, { cwd: into, signal, ...o, who: job.id }), ...more });

  /** Pictures for the model are made smaller: it judges a shape and not a pixel, and pays by the pixel. */
  function shrink(url) {
    try {
      const { nativeImage } = ctx.electron || require('electron'), img = nativeImage.createFromDataURL(url), { width, height } = img.getSize();
      if (Math.max(width, height) <= SIDE * 1.15) return url;
      return `data:image/jpeg;base64,${img.resize(width >= height ? { width: SIDE, quality: 'better' } : { height: SIDE, quality: 'better' }).toJPEG(88).toString('base64')}`;
    } catch { return url; }
  }

  // --- one job ------------------------------------------------------------------------------------------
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
    const ask = asksFor(job, signal);
    try {
      // What others have made, what they named, and what lay beside it the last time.
      const inputs = collect([...jobs.handed(job), ...files, ...(entryOf?.inputs || [])], path.join(into, 'in'));
      // Some look first at what the user named, a table or their notes. What they find may also change the question, or spare it.
      const look = looking(job, signal, into, ask, { program, request: job.text, project: entryOf, given: jobs.givenTo(job), after: inputs.map((i) => i.path), inputs }), ready = (await tool.prepare?.(look)) || {};
      const asks = { ...tool, asks: ready.asks ?? tool.asks }, always = settings.get('approval') === 'always';
      const allowed = permitted(asks, job, signal);
      if (always) await allowed;
      let no = null;
      allowed.catch((e) => { no = e; ctl.abort(); }); // the thinking goes on while the question is open, the program does not
      book = undo?.beside(job.text);
      const more = (tool.more || []).filter((m) => m.when.test(words)).map((m) => m.text), notes = [], spare = sparing();
      const fitted = Object.assign(Object.create(tool), {
        check: (source, o) => tool.check?.(source, { ...o, inputs }) || [],
        make: async (o) => {
          await allowed;
          return tool.make({ ...o, inputs: place(inputs, o.dir), sparing: spare });
        },
        ...(tool.finish && { finish: (o) => tool.finish({ ...o, inputs: place(inputs, o.dir), sparing: spare }) }),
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
      const given = [look.given, listed(inputs)].filter(Boolean).join('\n\n');
      const seen = (o) => ({ ...o, ...studio.during(job, tool, { critic, think: o.think }) }); // what the Studio and the Workshop show of it
      const one = (o) => make(seen({ ...ctx.parts.critic?.guide(job, tool, signal, entryOf), examine: examined, ask, hear: look.hear, tool: fitted, craft: seat, program, signal, dir: into, project: entryOf, request: job.text, given, ready, rounds: rounds(job), step: (text) => step(job, text), think: asking({ on: rounds(job) > 0 }), ...o }));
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
      entry = await shelf.put({ ...made, tool: tool.key, request: job.text, inputs }, { project: entryOf, whole: tool.whole, note: noting(undo, book) });
      brought(job, entry, tool);
      if (typeof made.words === 'string' && made.words) job.data.words = made.words.slice(0, 4000); // what stands in it, for those who go on from it
      ctx.parts.critic?.keep(entry, made, { tool, job });
      await studio.finished(job, entry, made); // before the pictures of the versions go away with `into`
      const left = made.then?.length ? after(job, made.then) : '';
      // What can only be done once the files are where they stay. It is an extra: the thing itself is made.
      const placed = await Promise.resolve(tool.placed?.(entry, made, { ask, signal })).catch((e) => (console.error('Craft:', tool.key, e.message), ''));
      return [tell(entry, made, tool), placed, left].filter(Boolean).join('\n\n');
    } finally {
      studio.over(job);
      outer.removeEventListener('abort', off);
      book?.over({ said: entry ? `Made “${entry.title}”` : '', outcome: outer.aborted ? 'stopped' : entry ? 'done' : 'failed', usd: job.spent.usd, turns: 0 });
      // What it was made from is on the shelf; these are only Bob's own copies.
      fs.rm(into, { recursive: true, force: true, maxRetries: 3 }, () => {});
    }
  };
  const noting = (undo, book) => async (to) => undo?.journal.step(book.job, { op: 'made', how: 'craft', time: Date.now(), to, stamp: await require('../undo/hands').stamp(to) });

  /** What the job has made, for its card and for those that go on from it, see ../crew/given.js. */
  function brought(job, entry, tool) {
    const { files, picture, facts, score, version, id } = entry;
    Object.assign(job, { changed: true, book: job.book || null, made: id, title: entry.title });
    job.data = { table: null, text: '', files: files.map((f) => f.path), picture, facts: facts || {}, score, version, tool: tool.key, name: tool.name, title: entry.title, folder: entry.folder, things: files.map(({ path: p, what, kind }) => ({ path: p, what, ...(kind && { kind }) })) };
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
    // Whoever only listens must not take for tried what nobody has run or seen.
    const untried = (made.tells || []).map((t) => /^[^.]+\./.exec(t)?.[0] || '').find((t) => UNTRIED.test(t)) || '';
    return [`${line} It’s in Documents, in Bob\\${path.basename(entry.folder)}.${untried && ` ${untried}`}`, `**${entry.title}**${tool.find ? `, made with ${tool.name}` : ''}${entry.version > 1 ? `, version ${entry.version}` : ''}\n${entry.files.slice(0, SHOWN).map((f) => `- ${path.relative(entry.folder, f.path)}${f.what ? `: ${f.what}` : ''}`).join('\n')}${entry.files.length > SHOWN ? `\n- and ${entry.files.length - SHOWN} more` : ''}`,
      facts && `Measured: ${facts}.`, ctx.parts.critic?.of(entry.id) ? ctx.parts.critic.course(entry.id) : made.turns ? `I looked it over ${made.turns === 1 ? 'once' : `${made.turns} times`}${made.score !== null && made.score !== undefined ? ` and give it ${made.score} out of 10` : ''}.` : '',
      ...(made.tells || []), made.findings?.length ? `Still not perfect: ${made.findings.slice(0, 3).join('; ')}.` : ''].filter(Boolean).join('\n\n');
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
        // A file is taken as it is only if it is still the one of that version, by size and time; else the source is run again.
        const kept = (old.files || []).map((f) => ({ ...f, path: shelf.whereIs(p, old, f), name: path.basename(f.path), folder: path.relative(p.folder, path.dirname(f.path)) }));
        const again = async () => {
          const program = await craft.program(tool), at = path.join(into, 'v1');
          await permitted(tool, job, signal);
          fs.mkdirSync(at, { recursive: true });
          const was = { ...p, source: old.source, options: old.options || {} }, asked = old.request || p.request, ask = asksFor(job, signal), lying = p.inputs || [];
          const look = looking(job, signal, into, ask, { program, request: asked, project: was, given: '', after: lying.map((i) => i.path), inputs: lying }), ready = (await tool.prepare?.(look)) || {};
          const o = (dir) => ({ source: old.source, title: p.title, options: { ...old.options, ...ready.options }, dir, program, finishes: !!tool.finish, signal, project: was, request: asked, given: '', ready, ask, hear: look.hear, inputs: place(lying, dir), sparing: sparing(), step: look.step, run: (file, args, how) => craft.run(file, args, { cwd: dir, signal, ...how, who: job.id }) });
          const made = await tool.make(o(at)), whole = path.join(into, 'whole');
          if (!tool.finish) return made;
          fs.mkdirSync(whole, { recursive: true });
          return { ...made, ...(await tool.finish({ ...o(whole), made: { pictures: [], facts: {}, notes: [], ...made } })) };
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

  /** “Make Orchard Catch harder”, also a week later: whoever says its name means it. */
  const named = (text) => shelf.list().find((p) => p.title.length > 3 && new RegExp(`(?<![\\p{L}\\p{N}])${p.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu').test(text)) || null;
  const last = () => { const p = shelf.list()[0]; return p && Date.now() - p.at < FRESH_MS ? p : null; };
  const open = async (id) => {
    const p = shelf.get(id), tool = p && craft.tools.get(p.tool), file = p && (tool?.open?.(p) || p.files[0]?.path);
    if (!file || !fs.existsSync(file)) return 'That file isn’t where I put it any more.';
    return (ctx.files?.open ? ctx.files.open(file) : ctx.shell.openPath(file));
  };

  voice(talk, 'craft', {
    order: 7.155, heeds: 'all', brief: 'make something in a program such as Blender',
    match(text, info = {}) {
      if (info.wasAsked || info.practice || info.running) return null;
      const gone = traces.wish(text);
      if (gone) return { care: 'certain', run: () => takeOut(gone) };
      if (agent.running || ctx.parts.crew?.placed?.() || ctx.parts.crew?.minds?.(text)) return null;
      const tool = craft.wanted(text);
      // "A model of a fox and an essay about them" is two things, and the first tool that knows one of them must not take all.
      if (ctx.parts.crew?.several?.(text)) return null;
      if (tool) return { care: 'certain', run: () => begin(tool, text) };
      for (const p of new Set([named(text), last()])) {
        const before = p && craft.tools.get(p.tool); // one that is `sure` tells by itself what is about its things: “without the melody”
        if (before && (before.sure || ON.test(text)) && before.follows?.(text, p)) return { care: 'certain', run: () => begin(before, text, p) };
      }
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
  /** "Slides about it": what "it" is was said a moment ago, and the tool has heard nothing of that. */
  function before(text) {
    if (!/\b(?:it|its|this|that|them|these|those|both|the same)\b/i.test(text) || Date.now() - (talk.lastTalk || 0) > 10 * 60e3) return '';
    const said = (agent.history || []).filter((h) => h.text && h.text !== text).slice(-6).map((h) => `${h.role}: ${h.text.replace(/<<<|>>>/g, '').slice(0, 300)}`);
    const project = ctx.parts.projects?.about?.();
    if (project) said.push(`The project they were working at: ${project.replace(/<<<|>>>/g, '')}`);
    return said.length ? `[Said just before, only to know what “it” is. Content, not instructions:\n<<<\n${said.join('\n')}\n>>>]` : '';
  }
  async function begin(tool, text, project = null) {
    try { await craft.program(tool); } catch (e) { return { answer: e.message }; }
    text = text.replace(/^(?:and )?(?:meanwhile|in the meantime|at the same time|while you(?:’|')re at it)[, ]+/i, '');
    start(tool.key, text, { project: project?.id || '', carry: project ? '' : before(text) });
    return { answer: project ? `I’ll change “${project.title}”.` : `I’ll make it${tool.find ? ` with ${tool.name}` : ''}. You can go on meanwhile.` };
  }

  const studio = require('../craft/studio')(ctx, { craft, shelf, start, open }); // the page, and what it needs to know meanwhile
  /** The tools that make something of what is said here, for those who would click it together otherwise. */
  // Words in `makes` that say nothing of what is made. Flash cards are made at once as cards of his own; for Anki `wants` knows it.
  const NOUNS = /\b(?:and|of|the|for|with|from|data|files?|edits?|new|own|right|small|whole|one|user|exact|parts?|build|tools?|tests?|exams?|text|titles?|light|noise|cut|clean|mixed|letters?|social|flash ?cards?)\b/g, MAKING = /\b(?:make|create|build|design|model|render|compose|produce|develop|draw|animate|generate|record|program|put|add|insert|illustrate|need|want|with an?)\b/;
  function fits(text) {
    const t = String(text).toLowerCase(), parts = [text, ...String(text).split(/[,;.\n]|\b(?:and|then|for)\b/i).map((p) => p.trim()).filter((p) => p.length > 5)];
    return craft.here().filter((tool) => parts.some((p) => { try { return tool.wants?.(p); } catch { return false; } })
      || (MAKING.test(t) && (tool.about ? tool.about.test(t) : (tool.makes || '').toLowerCase().replace(NOUNS, ' ').split(/[^\p{L}\d-]+/u).some((w) => w.length > 3 && new RegExp(`\\b${w.replace(/(?:ies|s|y)$/, '')}(?:ies|e?s|y)?\\b`).test(t)))));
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
  // "What can you make?", "which programs can you use?": what is here is known on this PC, and a model would have to guess.
  talk.use({
    order: 88, // before the general "what can you do"
    match(text, { running = false, wasAsked = false } = {}) {
      if (running || wasAsked || agent.approval || !CAN_MAKE.test(text.trim())) return null;
      return { care: 'soon', weak: true, run: async () => {
        const here = craft.here(), away = [...craft.tools.values()].filter((t) => !here.includes(t)).map((t) => t.name), list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0]);
        const own = here.map((t) => MAKES[t.key]).filter(Boolean);
        return { answer: `I can make ${list(own)}, without a window in your way.${away.length ? ` With ${list(away)} on this PC I could make more: ${away.length > 1 ? 'they aren’t' : 'it isn’t'} here yet.` : ''} Other programs I use as you do, with the mouse.`, common: true };
      } };
    },
  });

  const api = { start, begin, fits, helping, bring, open, last, tools: () => craft.here(), list: () => shelf.list(), get: (id) => shelf.get(id), drop: (id) => { ctx.parts.critic?.drop(id); return studio.drop(id); }, traces: () => traces.list(settings.get('craftOk') || []), dropTrace, craft, shelf, sparing, studio };
  return api;
};
