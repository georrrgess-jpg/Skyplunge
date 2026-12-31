'use strict';
// Teaching by showing: puts the watching, the list of skills, what is said
// about them, the sign on the screen and the page in Bob's window together.
// The pieces are in ../teach.
const fs = require('fs');
const { saveNew } = require('../save-once');
const path = require('path');
const { Watch } = require('../input/watch');
const { Recorder } = require('../teach/recorder');
const { Teacher } = require('../teach/teacher');
const { SkillTalk } = require('../teach/talk');
const { WatchPanel } = require('../teach/panel');
const { Skills, pack, unpack, keyOf } = require('../teach/store');
const { linesOf, ready } = require('../teach/run');
const { follows } = require('../master/relate');
const { prepare, rehearse } = require('../teach/rehearse');
const { explain, inFull, valueOf } = require('../teach/lines');
const { STEPS, reworded, moved, added } = require('../teach/edit');
const { MONTH_FIRST } = require('../tasks/skill');
const skillPack = require('../packs/skills');
const { Places } = require('../master/places');
const { Effects } = require('../master/effects');
const { Straight } = require('../master/straight');
const { Master } = require('../master/run');
const scene = require('../master/scene');
const { shownTo, asksOf, straightSteps } = require('../master/page');

const labelOf = (title) => title.split(/\s[-–—|]\s/).at(-1).trim();

module.exports = (ctx) => {
  const { app, input, uia, talk, agent, apps, home, clip, clipboard } = ctx;
  const store = new Skills(path.join(app.getPath('userData'), 'skills.json'));
  const monthFirst = MONTH_FIRST();
  const about = () => ({ now: new Date(), monthFirst });

  // --- watching ---------------------------------------------------------------------
  /** "at the top right", to help find what has no name. */
  function place(x, y) {
    const a = input.area?.(input.foreground());
    if (!a) return '';
    const [h, v] = [(x - a.x) / a.w, (y - a.y) / a.h];
    if (h < 0 || v < 0 || h > 1 || v > 1) return '';
    const side = h < 0.33 ? 'left' : h > 0.67 ? 'right' : '', level = v < 0.33 ? 'top' : v > 0.67 ? 'bottom' : '';
    return side || level ? `at the ${[level, side].filter(Boolean).join(' ')}` : 'in the middle';
  }
  // Where the user's own folders are, and which one File Explorer shows: what comes of a job is mostly a file in one of them.
  const places = new Places((name) => { try { return ctx.places?.[name] || app.getPath(name.toLowerCase()) || ''; } catch { return ''; } });
  const explorer = ctx.explorer || require('../toolkit/explorer').explorer;
  const effects = new Effects({ dirs: () => places.all(), open: async () => (await explorer()).map((w) => w.folder).filter((f) => f && places.short(f)) });
  const encode = ({ bits, w, h }) => { const { nativeImage } = require('electron'); return `data:image/jpeg;base64,${nativeImage.createFromBitmap(Buffer.from(bits), { width: w, height: h }).toJPEG(62).toString('base64')}`; };
  const spot = (x, y) => { const a = input.area?.(input.foreground()); return a && a.w && a.h ? { rx: (x - a.x) / a.w, ry: (y - a.y) / a.h } : null; };
  const watch = new Watch();
  const recorder = new Recorder({
    watch, uia, input, place,
    paused: () => agent.running, // what Bob does himself is no lesson
    readClip: async () => ((await clip.isSecret()) ? null : clipboard.readText()),
    spot, effects, ...(uia.outline ? { scene: () => scene.look({ uia, input }), picture: (seen) => scene.picture({ uia, input, encode: ctx.encode || encode }, seen) } : {}),
  });
  const teacher = new Teacher({
    store, recorder, monthFirst, places,
    appName: (s) => [labelOf(s.full || s.title || ''), s.exe].map((n) => n && apps.find(n, 80)?.name).find(Boolean) || '',
  });
  const panel = new WatchPanel(ctx, { stop: () => skillTalk.finish(), cancel: () => cancel() });
  teacher.on('watching', (on) => {
    on ? panel.show([]) : panel.hide();
    changed();
  });
  teacher.on('seen', (steps) => panel.seen(steps));
  watch.on('problem', (e) => {
    console.error('Bob cannot watch:', e.message);
    cancel();
    talk.emit('caption', { kind: 'done', text: 'I can’t watch on this PC just now. Close and open me once, then try again.', voice: '' });
  });
  async function cancel() {
    await teacher.cancel();
    if (talk.active && !agent.running) talk.setState('ready');
  }

  // --- talking and doing ------------------------------------------------------------------
  const undo = () => ctx.parts?.undo?.inside;
  const straight = new Straight({
    places, plan: () => { const disk = undo()?.diskOf?.(); return disk ? (cmd) => disk.plan(cmd) : require('../packs/disk').disk?.plan || null; },
    tools: () => require('../packs/toolkit').tools, ask: async (question) => (await agent.askApproval(question, { local: true })).yes,
  });
  const master = new Master({ store, agent, talk, places, straight, explorer, undo: (text) => undo()?.beside?.(text), aside: talk.jobs?.aside ? (text, options) => talk.jobs.aside(text, options) : null });
  agent.owed = (text, signal) => master.owed(text, signal);
  skillPack.stages = { play: master.play, called: (line) => master.called(line) };
  const skillTalk = new SkillTalk({ store, teacher, talk, agent, about, master, page: () => home?.open('skills') });
  talk.use(skillTalk);
  agent.taught = (text) => (master.play.telling(), skillTalk.offer(text));

  /** The model gives values in their order, or as "Label: value". */
  function given(skill, values) {
    const out = {}, open = skill.params.filter((p) => !p.made).sort((a, b) => b.ask - a.ask), like = (s) => keyOf(s).trim();
    const bare = (v) => v.trim().replace(/^["“'‘]([^]+)["”'’]$/, '$1').trim();
    const split = values.filter(Boolean).map((v) => {
      const m = /^([^:=]{1,40}?)\s*[:=]\s*([^]*)$/.exec(v), label = m && like(m[1]);
      const p = label && (open.find((x) => like(x.label) === label) || open.find((x) => like(x.label).startsWith(label) || label.startsWith(like(x.label))));
      return { v, p, m };
    });
    for (const { v, p, m } of split) {
      // Where the others have their names, one with a name that nobody knows is none of them: better to say so than to type it somewhere.
      if (!p && m && split.some((x) => x.p) && !/^(?:https?|\d+)$/i.test(m[1])) throw new Error(`“${skill.name}” has no value called “${m[1]}”. It has: ${open.filter((x) => !x.of).map((x) => x.label).join(', ')}`);
      const to = p || open.find((x) => !x.of && !(x.key in out)), value = bare(p ? m[2] : v);
      if (to && value && !/^(?:…|\?|\.\.\.)$/.test(value)) out[to.key] = value;
    }
    return out;
  }
  skillPack.skills = {
    find: (name) => store.named(name),
    names: () => store.items.map((s) => s.name).join(', ').slice(0, 400),
    lines(skill, values) {
      const got = ready(skill, follows(skill.params, given(skill, values)), about()); // “Certificate {Name}” is called after the new name here too
      if (got.missing) throw new Error(`the skill needs “${got.missing.label}”${got.wrong ? `, and "${got.wrong}" is none` : ''}: skill ${skill.name} | ${skill.params.map((p) => p.label).join(' | ')}. If you don't know it, ask`);
      return linesOf(skill, got.values);
    },
    ran: (skill) => store.ran(skill.id, { ok: true }),
    within: async (skill, values, batch) => (master.takes(skill) ? master.within(skill, given(skill, values), batch, about()) : false),
  };

  // --- the page ------------------------------------------------------------------------------
  let incoming = null, gone = null; // a skill from a file that waits for a yes; the one deleted last
  const today = (p) => (p.kind === 'date' && p.value ? valueOf(p, undefined, about()) : null);
  const steps = (s) => s.lines.map((l) => explain(l, s.params));
  const shown = (s) => ({ ...(s.master ? { master: shownTo(s, { whole: (x) => master.takes(x) && master.whole(x) }) } : {}), id: s.id, name: s.name, about: s.about, wordings: s.wordings, from: s.from, runs: s.runs, last: s.last, params: s.params.filter((p) => !p.made).map((p) => ({ ...p, today: today(p) })), steps: steps(s), changed: changes.some((c) => c.id === s.id), better: s.better ? steps({ ...s, ...s.better }) : null });
  const view = () => {
    const { draft } = teacher, made = draft && teacher.made();
    return {
      skills: store.items.map(shown),
      kinds: STEPS,
      ready: store.ready().map((r) => ({ name: r.name, about: r.about, steps: steps(r) })),
      watching: teacher.watching, missed: !!teacher.missed,
      draft: draft && { name: draft.name, questions: draft.questions.map((x) => ({ ...x, answer: draft.answers[x.key] || '' })), steps: steps(made), params: made.params.map((p) => ({ ...p, today: today(p) })), ...(made.master ? { master: shownTo({ ...made, name: draft.name }, {}) } : {}) },
      incoming: incoming && { name: incoming.name, about: incoming.about, steps: [...incoming.lines.map((l) => inFull(l, incoming.params.map((p) => (p.value ? { ...p, label: `${p.label}: ${p.value}` } : p)))), ...straightSteps(incoming)], params: incoming.params, ...(incoming.master ? { stages: shownTo(incoming, {}).stages.map((x) => ({ name: x.name, way: x.way, risky: x.risky })) } : {}), asks: asksOf(incoming) },
      canWatch: process.platform === 'win32' || !!watch.pretend,
      file: store.file,
    };
  };
  let telling = null;
  function changed() {
    telling ||= setTimeout(() => ((telling = null), home?.tell('skills', view())), 30);
  }
  store.on('changed', changed);
  store.on('removed', (gone) => ctx.parts?.undo?.inside?.done?.({ op: 'own', what: 'routine', name: gone.skill.name, gone }, { text: `Delete the routine ${gone.skill.name}`, said: `Deleted the routine “${gone.skill.name}”.` }));
  teacher.on('draft', changed);

  const words = (v, most = 600) => (typeof v === 'string' ? v.slice(0, most) : '');
  const one = (id) => {
    const s = store.get(words(id, 60));
    if (!s) throw new Error('This skill is no longer there.');
    return s;
  };
  const changes = []; // how the steps were before they were changed on the page: { id, lines, params }
  function change(s, next) {
    const was = { id: s.id, lines: [...s.lines], params: structuredClone(s.params), master: structuredClone(s.master) };
    store.update(s.id, next); // throws when it may not be
    changes.push(was);
    if (changes.length > 40) changes.shift();
  }
  const window = () => home?.window?.() || undefined;
  const answers = (skill, values) => Object.fromEntries(skill.params.map((p) => [p.key, words(values?.[p.key]).trim()]).filter(([, v]) => v));
  let starting = false;
  home?.page('skills', {
    list: view,
    async teach(name) {
      if (ctx.parts.tutorials?.filming()) throw new Error('I’m filming a tutorial. Finish that first, then teach me.');
      if (agent.running) throw new Error('I’m busy. Try again when I’m done.');
      if (!view().canWatch) throw new Error('I can only watch on Windows.');
      teacher.start({ name: words(name, 60).trim() });
      window()?.minimize?.(); // out of the way of what is to be shown
      if (talk.active) talk.setState('watching', 'Watching you');
    },
    async stop() { await skillTalk.finish(); },
    cancel,
    answer: ({ key, choice } = {}) => teacher.answer(words(key, 40), words(choice, 10)),
    call: (name) => teacher.call(words(name, 60)),
    save() {
      const skill = teacher.save();
      skillTalk.pending = null;
      return skill.name;
    },
    create({ name, kind, text } = {}) {
      const first = added({ lines: [], params: [] }, words(kind, 12), words(text, 2000));
      return store.add({ name: words(name, 60), ...first }).id;
    },
    rehearse({ id, values } = {}) {
      const skill = one(id);
      return rehearse(prepare(skill, answers(skill, values), about()));
    },
    async run({ id, values, version } = {}) {
      const busy = () => agent.running || teacher.watching;
      if (starting || busy()) throw new Error('I’m busy. Try again when I’m done.');
      const skill = one(id), said = answers(skill, values), prepared = prepare(skill, said, about());
      const stale = () => new Error('The steps or values changed. Rehearse again to see what will run.');
      if (version !== undefined && version !== prepared.version) throw stale();
      starting = true;
      try {
        if (!talk.active) {
          await ctx.wake?.({ quiet: true });
          if (!talk.active) throw new Error('I’m not awake yet.');
          if (busy()) throw new Error('I’m busy. Try again when I’m done.');
          if (one(id) !== skill || prepare(skill, said, about()).version !== prepared.version) throw stale();
        }
        // The builder itself contains labels such as “Save”, “Delete” and the
        // text of every checkpoint. Move it aside only for an actual run.
        const page = window();
        if (page?.isFocused?.()) page.minimize?.();
        if (master.takes(skill)) {
          const done = await skillTalk.goMaster({ skill, values: said }, `do my ${skill.name}`);
          if (done?.answer) skillTalk.say(done.answer);
        } else skillTalk.go(skill, said, `do my ${skill.name}`, prepared);
      } finally {
        starting = false;
      }
    },
    /** One stage: left out from now on, asked about first, or gone. */
    stage({ id, stage, skip, ask, remove } = {}) {
      const s = one(id), m = s.master, x = m?.stages.find((y) => y.id === stage);
      if (!x) throw new Error('That stage is no longer there.');
      if ((remove || skip) && m.stages.filter((y) => !y.skip && y !== x).length < 1) throw new Error('Then there is nothing left of it. Delete the skill instead.');
      if (remove) return change(s, { lines: s.lines.filter((_, i) => i < x.from || i >= x.to) });
      store.update(s.id, { master: { ...m, stages: m.stages.map((y) => (y === x ? { ...y, ...(skip === undefined ? {} : { skip: !!skip }), ...(ask === undefined ? {} : { ask: !!ask }) } : y)) } });
    },
    again(id) {
      if (agent.running) throw new Error('I’m busy. Try again when I’m done.');
      if (!view().canWatch) throw new Error('I can only watch on Windows.');
      const s = one(id);
      teacher.start({ name: s.name, again: s });
      window()?.minimize?.();
      if (talk.active) talk.setState('watching', `Watching: ${s.name}`);
    },
    /** Once on a copy, and not a step further than what would send, buy, delete or write over something. */
    async trial({ id, values } = {}) {
      if (agent.running || teacher.watching) throw new Error('I’m busy. Try again when I’m done.');
      const s = one(id);
      if (!master.takes(s)) throw new Error('This one has no try-out. Rehearse shows what it would do.');
      if (!talk.active) await ctx.wake?.({ quiet: true });
      const page = window();
      if (page?.isFocused?.() && !master.whole(s)) page.minimize?.();
      const done = await skillTalk.goMaster({ skill: s, values: answers(s, values) }, `try out my ${s.name}`, { trial: true });
      if (done?.answer) skillTalk.say(done.answer);
    },
    forget_pictures(id) {
      const s = one(id);
      if (s.master) store.update(s.id, { master: { ...s.master, stages: s.master.stages.map(({ pic, ...x }) => x) } });
    },
    forget_history(id) {
      const s = one(id);
      if (s.master) store.update(s.id, { master: { ...s.master, runs: [] } });
    },
    update({ id, name, wordings } = {}) {
      const s = one(id);
      store.update(s.id, { ...(name === undefined ? {} : { name: words(name, 60) }), ...(Array.isArray(wordings) ? { wordings: wordings.map((w) => words(w, 80)) } : {}) });
    },
    param({ id, key, value, ask } = {}) {
      const s = one(id), p = s.params.find((x) => x.key === key);
      if (!p) throw new Error('That is no longer there.');
      const loose = value === undefined && !ask ? {} : { of: undefined, like: undefined }; // said by hand, it no longer follows from another one
      const next = { ...p, ...loose, value: value === undefined ? p.value : words(value).trim(), ask: ask === undefined ? p.ask : !!ask };
      if (next.value && valueOf(next, undefined, about()) === null) throw new Error('I don’t know that date. Try “today”, “last month” or “March 3”.');
      if (!next.value && !next.ask) throw new Error('Without a value, I have to ask each time.');
      store.update(s.id, { params: s.params.map((x) => (x === p ? next : x)) });
    },
    /** One step: another text in it, one place up or down, or gone. */
    step({ id, at, value, remove, by, single } = {}) {
      const s = one(id);
      if (!Number.isInteger(at) || !s.lines[at]) throw new Error('That step is no longer there.');
      const next = remove ? { lines: s.lines.filter((_, i) => i !== at) } : by ? moved(s, at, Number(by), single === true) : reworded(s, at, words(value, 2000));
      if (next) change(s, next);
    },
    add_step({ id, kind, text, after } = {}) {
      const s = one(id);
      change(s, added(s, words(kind, 12), words(text, 2000), after));
    },
    /** Takes the last change to the steps back. */
    step_back(id) {
      const s = one(id), was = changes.findLast((c) => c.id === s.id);
      if (!was) throw new Error('There is nothing to take back.');
      store.update(s.id, { lines: was.lines, params: was.params, master: was.master && { ...was.master, runs: s.master?.runs || [] } });
      changes.splice(changes.indexOf(was), 1);
      changed();
    },
    remove(id) {
      gone = store.remove(one(id).id);
    },
    undo() {
      if (gone) store.putBack(gone);
      gone = null;
    },
    add(name) {
      const r = store.ready().find((x) => x.name === name);
      if (!r) throw new Error('That one is in your list already.');
      store.add(r, 'ready');
    },
    better: ({ id, yes } = {}) => void store.settleOffer(one(id).id, !!yes),
    async export(id) {
      const s = one(id), { dialog } = require('electron');
      const { canceled, filePath } = await dialog.showSaveDialog(window(), { title: 'Save this skill as a file', defaultPath: path.join(app.getPath('documents'), `${s.name.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.bobskill`), filters: [{ name: 'Bob skill', extensions: ['bobskill'] }] });
      if (canceled || !filePath) return false;
      const { file } = await saveNew(filePath, pack(s));
      if (file !== filePath) talk.emit('caption', { kind: 'done', text: `Saved as ${path.basename(file)}.` });
      return true;
    },
    /** Only shows what is in it. Nothing is kept before approve(). */
    async import() {
      const { dialog } = require('electron');
      const { canceled, filePaths } = await dialog.showOpenDialog(window(), { title: 'Open a skill', properties: ['openFile'], filters: [{ name: 'Bob skill', extensions: ['bobskill', 'json'] }] });
      if (canceled || !filePaths?.[0]) return false;
      const { size } = await fs.promises.stat(filePaths[0]);
      if (size > 400000) throw new Error('This file is too large to be a skill.');
      incoming = unpack(await fs.promises.readFile(filePaths[0], 'utf8'));
      changed();
      return true;
    },
    approve() {
      if (!incoming) throw new Error('There is nothing to add.');
      store.add(incoming, 'file');
      incoming = null;
      changed();
    },
    decline() {
      incoming = null;
      changed();
    },
  });

  ctx.onQuit?.(() => {
    watch.stop();
    panel.close();
    clearTimeout(telling);
    store.close();
  });

  return { store, teacher, recorder, watch, talk: skillTalk, panel, view, master, places };
};
