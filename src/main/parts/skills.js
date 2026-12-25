'use strict';
// Teaching by showing: puts the watching, the list of skills, what is said
// about them, the sign on the screen and the page in Bob's window together.
// The pieces are in ../teach.
const fs = require('fs');
const path = require('path');
const { Watch } = require('../input/watch');
const { Recorder } = require('../teach/recorder');
const { Teacher } = require('../teach/teacher');
const { SkillTalk } = require('../teach/talk');
const { WatchPanel } = require('../teach/panel');
const { Skills, pack, unpack } = require('../teach/store');
const { linesOf, ready } = require('../teach/run');
const { explain, withValue, valueOf } = require('../teach/lines');
const { MONTH_FIRST } = require('../tasks/skill');
const skillPack = require('../packs/skills');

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
  const watch = new Watch();
  const recorder = new Recorder({
    watch, uia, input, place,
    paused: () => agent.running, // what Bob does himself is no lesson
    readClip: async () => ((await clip.isSecret()) ? null : clipboard.readText()),
  });
  const teacher = new Teacher({
    store, recorder, monthFirst,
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
  const skillTalk = new SkillTalk({ store, teacher, talk, agent, about, page: () => home?.open('skills') });
  talk.use(skillTalk);

  /** The model gives values in their order, or as "Label: value". */
  function given(skill, values) {
    const out = {}, open = [...skill.params].sort((a, b) => b.ask - a.ask);
    for (const v of values.filter(Boolean)) {
      const m = /^([^:]{1,40}):\s*([^]+)$/.exec(v), named = m && skill.params.find((p) => p.label.toLowerCase() === m[1].trim().toLowerCase());
      const p = named || open.find((x) => !(x.key in out));
      if (p) out[p.key] = named ? m[2] : v;
    }
    return out;
  }
  skillPack.skills = {
    find: (name) => store.named(name),
    names: () => store.items.map((s) => s.name).join(', ').slice(0, 400),
    lines(skill, values) {
      const got = ready(skill, given(skill, values), about());
      if (got.missing) throw new Error(`the skill needs “${got.missing.label}”${got.wrong ? `, and "${got.wrong}" is none` : ''}: skill ${skill.name} | ${skill.params.map((p) => p.label).join(' | ')}. If you don't know it, ask`);
      return linesOf(skill, got.values, { from: skill.from });
    },
    ran: (skill) => store.ran(skill.id),
  };

  // --- the page ------------------------------------------------------------------------------
  let incoming = null, gone = null; // a skill from a file that waits for a yes; the one deleted last
  const today = (p) => (p.kind === 'date' && p.value ? valueOf(p, undefined, about()) : null);
  const steps = (s) => s.lines.map((l) => explain(l, s.params));
  const shown = (s) => ({ id: s.id, name: s.name, about: s.about, wordings: s.wordings, from: s.from, runs: s.runs, last: s.last, params: s.params.map((p) => ({ ...p, today: today(p) })), steps: steps(s), better: s.better ? steps({ ...s, ...s.better }) : null });
  const view = () => {
    const { draft } = teacher, made = draft && teacher.made();
    return {
      skills: store.items.map(shown),
      ready: store.ready().map((r) => ({ name: r.name, about: r.about, steps: steps(r) })),
      watching: teacher.watching, missed: !!teacher.missed,
      draft: draft && { name: draft.name, questions: draft.questions.map((x) => ({ ...x, answer: draft.answers[x.key] || '' })), steps: steps(made), params: made.params.map((p) => ({ ...p, today: today(p) })) },
      incoming: incoming && { name: incoming.name, about: incoming.about, steps: steps({ ...incoming, params: incoming.params.map((p) => (p.value ? { ...p, label: `${p.label}: ${p.value}` } : p)) }), params: incoming.params },
      canWatch: process.platform === 'win32' || !!watch.pretend,
      file: store.file,
    };
  };
  let telling = null;
  function changed() {
    telling ||= setTimeout(() => ((telling = null), home?.tell('skills', view())), 30);
  }
  store.on('changed', changed);
  teacher.on('draft', changed);

  const words = (v, most = 600) => (typeof v === 'string' ? v.slice(0, most) : '');
  const one = (id) => {
    const s = store.get(words(id, 60));
    if (!s) throw new Error('This skill is no longer there.');
    return s;
  };
  const window = () => home?.window?.() || undefined;
  home?.page('skills', {
    list: view,
    async teach(name) {
      if (ctx.parts.tutorials?.filming()) throw new Error('I’m filming a tutorial. Finish that first, then teach me.');
      if (agent.running) throw new Error('Bob is busy. Try again when he is done.');
      if (!view().canWatch) throw new Error('Bob can only watch on Windows.');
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
    async run({ id, values = {} } = {}) {
      const skill = one(id);
      if (agent.running || teacher.watching) throw new Error('Bob is busy. Try again when he is done.');
      const said = Object.fromEntries(skill.params.map((p) => [p.key, words(values[p.key]).trim()]).filter(([, v]) => v));
      const got = ready(skill, said, about());
      if (got.missing) throw new Error(got.wrong ? `“${got.wrong}” is not a date Bob knows. Try “today” or “March 3”.` : `Fill in “${got.missing.label}” first.`);
      if (!talk.active) await ctx.wake?.({ quiet: true });
      if (!talk.active) throw new Error('Bob is not awake yet.');
      skillTalk.go(skill, said, `do my ${skill.name}`);
    },
    update({ id, name, wordings } = {}) {
      const s = one(id);
      store.update(s.id, { ...(name === undefined ? {} : { name: words(name, 60) }), ...(Array.isArray(wordings) ? { wordings: wordings.map((w) => words(w, 80)) } : {}) });
    },
    param({ id, key, value, ask } = {}) {
      const s = one(id), p = s.params.find((x) => x.key === key);
      if (!p) throw new Error('That is no longer there.');
      const next = { ...p, value: value === undefined ? p.value : words(value).trim(), ask: ask === undefined ? p.ask : !!ask };
      if (next.value && valueOf(next, undefined, about()) === null) throw new Error('Bob does not know that date. Try “today”, “last month” or “March 3”.');
      if (!next.value && !next.ask) throw new Error('Without a value, Bob has to ask each time.');
      store.update(s.id, { params: s.params.map((x) => (x === p ? next : x)) });
    },
    step({ id, at, value, remove } = {}) {
      const s = one(id);
      if (!Number.isInteger(at) || !s.lines[at]) throw new Error('That step is no longer there.');
      const lines = remove ? s.lines.filter((_, i) => i !== at) : s.lines.map((l, i) => (i === at ? withValue(l, words(value, 2000)) : l));
      store.update(s.id, { lines });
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
      await fs.promises.writeFile(filePath, pack(s));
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

  return { store, teacher, recorder, watch, talk: skillTalk, panel, view };
};
