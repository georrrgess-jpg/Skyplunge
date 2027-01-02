'use strict';
// What Bob did and how to take it back: keeps the journal, understands "undo everything
// you just did", and fills the history page. The pieces are in ../undo.
const path = require('path');
const { AsyncLocalStorage } = require('async_hooks');
const { Journal } = require('../undo/journal');
const { Where } = require('../undo/where');
const { Disk } = require('../undo/disk');
const { Back, some, whole } = require('../undo/back');
const { Watch, faces, sleep } = require('../undo/watch');
const { understand } = require('../undo/phrases');
const { several } = require('../undo/many');
const { gist, restored, redone, reasons, short, list: listed, title, upper, money } = require('../undo/tell');
const { labelRisk } = require('../risk');
const bin = require('../undo/bin');

const FRESH_MS = 60 * 60e3; // older than this he makes sure that it is meant
const BACK_MS = 5 * 60e3; // "put it back" is about the last job for this long
const THAT_MS = 60e3; // and "undo that", which means the program in front at any other time, for this long
const REPLY_MS = 10 * 60e3;
/** Where ctrl+y does something else, such as deleting the line or showing the outlines, and ctrl+shift+z does again what was undone. */
const REDOES = /^(?:photoshop|illustrator|indesign|afterfx|adobe .*|krita|blender|inkscape|audacity|figma|resolve|idea|pycharm|webstorm|phpstorm|clion|rider|goland|rubymine|datagrip|rustrover|studio)(?:64|32)?$/i;
const MOST_KEYS = 60; // ctrl+z, until the text is as it was
const JUST_MS = 10 * 60e3; // "undo the last two things" is about his own for this long, and about the program in front after that
const MOVES = 25; // so many times of moving windows are kept, as they are many and soon of no use
const MOVED_MS = 450; // a window glides to its place for this long
const LATE_MS = 2500; // a program takes this long to show its window

const ago = (at, now = Date.now()) => {
  const m = Math.round((now - at) / 60e3), h = Math.round(m / 60), d = Math.round(h / 24);
  return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : h < 24 ? `${h} hour${h === 1 ? '' : 's'} ago` : `${d} day${d === 1 ? '' : 's'} ago`;
};

module.exports = (ctx) => {
  const { app, shell, settings, input, uia, agent, talk, files, home } = ctx;
  const folder = (name) => {
    try {
      return app.getPath(name);
    } catch {
      return null;
    }
  };
  const own = app.getPath('userData');
  bin.trash = (file) => shell.trashItem(file);
  const where = new Where({ folder: (n) => folder(n), home: folder('home') || undefined, never: [own] });
  const journal = new Journal(path.join(own, 'undo'), { days: () => settings.get('keepUndo') ?? 7 });
  const tasks = () => ctx.parts.tasks?.inside?.list || null;
  const watch = new Watch({ agent, input, uia, files, journal, where, tasks });
  const disk = new Disk({ where, note: (step) => journal.step(current(), step), mark: (step, m) => journal.mark(current(), step, m) });

  let job = null; // the one that is running
  const alongside = new AsyncLocalStorage(); // the one that something belongs to which is done beside it
  const patched = []; // settings that were changed before anything of a job was known
  let settling = Promise.resolve(); // the last look at what a job has changed
  let busy = false; // something is being taken back
  const changed = () => home?.tell('history', {});
  // Keep every access receipt visible, including in long, mixed jobs. The
  // normal six-group summary still applies to the ordinary work.
  const summary = (entry) => [
    ...entry.steps.filter((s) => s.assistAccess).map((s) => s.what),
    ...gist(entry.steps.filter((s) => !s.assistAccess), where.name.bind(where)).slice(0, 6),
  ];

  // --- noting down -------------------------------------------------------------------------
  /** Words that arrive while a job is finishing go on without a new beginning. */
  function current() {
    const own = alongside.getStore();
    if (own) return own;
    if (!job) {
      const last = journal.jobs.find((j) => !j.beside);
      job = agent.assistPrivate?.() ? journal.begin({ text: 'Administrator window access', how: 'job', assistAccess: true }) :
        last && Date.now() - (last.end || 0) < 5000 ? last : journal.begin({ text: agent.wish || 'Something you asked for', how: 'job' });
      watch.begin(job, windowsBefore());
    }
    return job;
  }

  /**
   * A job that is done next to the one with the mouse has an entry of its own in the history.
   * @returns { run(fn) whatever is noted in there belongs to it, over({ said, outcome, usd, turns }) }
   */
  function beside(text) {
    const mine = journal.begin({ text: String(text).slice(0, 300), how: 'job', beside: true });
    return {
      job: mine, // its steps are what was changed
      run: (fn) => alongside.run(mine, fn),
      over({ said = '', ...rest }) {
        journal.patch(mine, { end: Date.now(), said: short(said, 200), ...rest });
        journal.close(mine);
        changed();
      },
    };
  }
  /** The same rules for files, with a memory of its own for bare names. */
  const diskOf = () => new Disk({ where: Object.assign(Object.create(where), { last: null }), note: (step) => journal.step(current(), step), mark: (step, m) => journal.mark(current(), step, m) });

  /** Something that was done on the spot by another part of him, which can be taken back. */
  function done(step, { text = '', said = '' } = {}) {
    const own = alongside.getStore();
    if (own) { journal.step(own, step); changed(); return own; } // it belongs to that one, whether the agent rests or not
    if (agent.running) return void journal.step(current(), step);
    const at = journal.begin({ text: String(text).slice(0, 300), how: 'instant', said });
    journal.step(at, step);
    journal.patch(at, { end: Date.now(), said, outcome: 'done' });
    journal.close(at);
    if (step.op === 'windows') for (const old of journal.jobs.filter((j) => j.steps.length && j.steps.every((x) => x.op === 'windows')).slice(MOVES)) journal.drop(old);
    changed();
    return at;
  }
  const noted = done;
  /** What another part of him has taken back by itself is no longer there to be undone. */
  const forget = (entry) => entry && journal.jobs.includes(entry) && (journal.drop(entry), changed());

  let early = null; // the windows from before what was done on the spot
  const windowsBefore = () => {
    const known = early && Date.now() - early.at < 8000 ? early.ids : null;
    early = null;
    return known;
  };

  let opening = null; // what was opened on the spot just now, whose window may still be coming up: { done, ids }
  /** Something else begins, so what is new up to here belongs to that one. */
  const sortWindows = () => opening && watch.newWindows(opening.done, opening.ids);

  agent.on('begin', ({ text, by }) => {
    const guarded = agent.assistPrivate?.();
    if (!early && !guarded) sortWindows();
    const last = journal.jobs.find((j) => !j.beside);
    // The answer to a question of Bob's goes on with the same job.
    const goesOn = talk.jobs?.current?.reply && last?.outcome === 'ask' && Date.now() - last.end < REPLY_MS;
    job = guarded ? journal.begin({ text: 'Administrator window access', how: 'job', assistAccess: true }) :
      goesOn ? last : journal.begin({ text: String(text).slice(0, 300), how: 'job', ...(by ? { by: true } : {}) });
    where.last = null;
    changes(job);
    watch.begin(job, windowsBefore());
  });
  // Before a command, as afterwards it is too late to see how things were.
  const execute = agent.execute.bind(agent);
  agent.execute = async (cmd, batch) => {
    if (agent.running && !alongside.getStore() && !agent.assistPrivate?.()) {
      current();
      await watch.before(cmd).catch((e) => console.error('Undo:', e.message));
    }
    return execute(cmd, batch);
  };
  agent.on('did', ({ cmd }) => {
    try {
      watch.did(cmd);
    } catch (e) {
      console.error('Undo:', e.message);
    }
  });
  agent.on('filled', (step) => journal.step(current(), { op: 'field', ...step }));
  let asking = false; // about files, which can be taken back
  const askApproval = agent.askApproval.bind(agent);
  agent.askApproval = async (question, options) => {
    const files = agent.assistPrivate?.() || asking || /^(?:explorer|pcmanfm)$/.test(watch.front()?.exe || '') || /^(?:save|change|delete|switch (?:on|off)|tick off|only remind you of) (?:the |your |a )?task\b/i.test(question);
    // Keep private confirmations (including Run's Open field) off live speech.
    const answer = await askApproval(question, options);
    if (answer.yes && job && !files && !options?.about?.calendar && labelRisk(question)) watch.out(short(question.replace(/\?$/, ''), 90));
    return answer;
  };
  agent.on('caption', (c) => {
    if (job && !job.assistAccess && ['done', 'ask'].includes(c.kind) && c.text) job.said = short(c.text, 200);
  });
  agent.on('error', () => job && (job.problem = true));
  agent.on('spent', (s) => job && Object.assign(job, { usd: (job.usd || 0) + (s.usd || 0), turns: (job.turns || 0) + (s.turns || 0) }));
  agent.on('finished', () => {
    if (!job) return;
    const over = job, { said, usd, turns, problem } = over;
    job = null;
    // Local administrator requests emit no normal error or completion
    // caption. Only a confirmed result can count as completed.
    const failed = problem || (over.assistAccess && (agent.refused || agent.ended?.op !== 'done'));
    journal.patch(over, { end: Date.now(), said, usd, turns, outcome: agent.halted ? 'stopped' : failed ? 'failed' : agent.ended?.op || 'done' });
    settle(over);
  });

  /** Looks once more when everything has come to rest. */
  function settle(over, patience) {
    settling = Promise.all([settling, watch.finish(patience)]).catch((e) => console.error('Undo:', e.message)).then(() => {
      if (over !== job) journal.close(over);
      if (journal.days() > 0) journal.prune();
      changed();
    });
  }

  // What is done on the spot has no agent, so no beginning and no end.
  const run = talk.run.bind(talk);
  talk.run = (steps, options) => {
    if (!early && !agent.running && steps.some((s) => ['open', 'folder'].includes(s.kind))) {
      sortWindows();
      early = { ids: watch.ids(), at: Date.now() };
    }
    const done = run(steps, options);
    return steps.some((s) => /^win\+(?:left|right|up|down)$/.test(s.combo || '')) && !agent.running ? movedBy(done) : done;
  };
  /** "Put Word on the left" by the keys of Windows: where the windows were, so that it can be taken back like any other move. */
  function movedBy(done) {
    const mover = ctx.parts.desk?.mover, frames = () => (mover?.windows?.() || []).map((w) => ({ w, at: mover.where(w.id) })).filter((x) => x.at);
    let was = [];
    try { was = frames(); } catch { /* then it is not noted */ }
    return done.then((told) => {
      if (was.length && !told?.error) setTimeout(() => {
        try {
          const face = ({ w, at: { state, x, y, w: wide, h } }) => ({ id: w.id, exe: w.exe, name: title(w.title), state, x, y, w: wide, h }), now = new Map(frames().map((x) => [x.w.id, face(x)]));
          const moved = was.map(face).filter((f) => now.has(f.id) && JSON.stringify(now.get(f.id)) !== JSON.stringify(f));
          if (moved.length) noted({ op: 'windows', was: moved, after: moved.map((f) => now.get(f.id)) }, { text: talk.last?.text || 'Move a window', said: 'Moved a window' });
        } catch (e) {
          console.error('Undo:', e.message);
        }
      }, MOVED_MS).unref?.();
      return told;
    });
  }
  talk.prependListener('prefer', (patch) => {
    if (busy || !(agent.running || talk.busy > 0)) return;
    for (const [name, after] of Object.entries(patch)) {
      const step = { op: 'setting', name, before: settings.get(name), after };
      if (step.before === after) continue;
      if (agent.running) journal.step(current(), step);
      else patched.push({ step, at: Date.now() });
    }
  });
  const changes = (into) => {
    for (const p of patched.splice(0)) if (Date.now() - p.at < 10000) journal.step(into, p.step);
  };
  const instant = talk.jobs.instant.bind(talk.jobs);
  talk.jobs.instant = () => {
    instant();
    const { steps = [], text = '' } = talk.last || {};
    const done = journal.begin({ text: String(text).slice(0, 300), how: 'instant', said: listed(steps.map((s, i) => (i ? s.note.charAt(0).toLowerCase() + s.note.slice(1) : s.note))) });
    changes(done);
    for (const s of steps) if (s.kind === 'open' && s.target?.startsWith?.('http')) journal.step(done, { op: 'page', name: s.title || new URL(s.target).hostname });
    const opened = steps.some((s) => ['open', 'folder'].includes(s.kind) && !s.target?.startsWith?.('http'));
    const over = () => done.steps.length && journal.patch(done, { end: Date.now(), said: done.said, outcome: 'done' });
    if (!opened) {
      early = null;
      over();
      return journal.close(done);
    }
    const ids = windowsBefore() || watch.ids(), mine = (opening = { done, ids });
    settling = Promise.all([settling, sleep(LATE_MS)]).then(() => {
      if (!job && opening === mine && !journal.jobs.slice(0, journal.jobs.indexOf(done)).some((j) => j.how === 'job')) watch.newWindows(done, ids);
      if (opening === mine) opening = null;
      over();
      journal.close(done);
      changed();
    });
  };
  // Tasks that he changed because he was told to, without the model.
  let seen = null;
  talk.on('caption', (c) => {
    const did = ctx.parts.tasks?.inside?.skill?.did;
    if (!did || did === seen || agent.running) return;
    seen = did;
    if (c.kind !== 'done' || did.request !== talk.request || busy) return;
    const list = tasks(), done = journal.begin({ text: agent.history.at(-2)?.text?.slice(0, 300) || c.text, how: 'instant', said: c.text });
    journal.step(done, { op: 'tasks', made: did.made, gone: did.gone, changed: did.changed, after: faces(list, [...did.made, ...did.changed.map((t) => t.id)]) });
    journal.patch(done, { end: Date.now(), said: c.text, outcome: 'done' });
    journal.close(done);
    changed();
  });

  // --- taking back what is no file ------------------------------------------------------------------
  const no = (why) => ({ why });
  const windowOf = (step) => input.listWindows().find((w) => String(w.id) === step.win && (w.exe || '') === step.exe) || null;
  const others = {
    async calendar(step, { redo }) {
      if (redo) return no('ask me again to repeat the calendar change');
      return ctx.parts.connections?.calendars?.undoStep(step, agree) || no('the calendar is disconnected');
    },
    /** Only as long as the text in the window is exactly what Bob left there, and until it is exactly what it was before. */
    async typed(step, { redo }) {
      const name = title(step.title), w = windowOf(step), list = input.listWindows();
      if (!step.before || !step.after) return no(`${name} does not show me its text, so press ctrl+z there yourself`);
      const first = list.find((x) => x.front) || list[0]; // with Bob's own window on top, the one below it
      if (!w || first?.id !== w.id) return no(`${name} is not in front any more, so what I typed there stays`);
      const [from, goal] = redo ? [step.before, step.after] : [step.after, step.before];
      if ((await watch.textOf(w)) !== from) return no(`the text in ${name} has been changed since, so I left it`);
      return { act: async () => {
        await agent.bring(w.id);
        const undoes = ['ctrl', 'z'], redoes = REDOES.test(step.exe) ? ['ctrl', 'shift', 'z'] : ['ctrl', 'y'], [keys, back] = redo ? [redoes, undoes] : [undoes, redoes], seen = [from];
        let now = from, still = 0, n = 0;
        while (now !== goal && n < MOST_KEYS && still < 4) {
          if (String(input.foreground()) !== String(w.id)) break;
          await input.combo(keys);
          n++;
          await sleep(45);
          const next = await watch.textOf(w);
          still = next === now ? still + 1 : 0;
          if (next !== now) seen.push(next);
          now = next;
        }
        if (now === goal) return {};
        // Back the way it came, and each step has to be one of those texts: in a program where that key means something else, no more than once.
        for (let quiet = 0; n > 0 && now !== from && quiet < 4 && String(input.foreground()) === String(w.id); n--) {
          await input.combo(back);
          await sleep(45);
          const next = await watch.textOf(w);
          quiet = next === now ? quiet + 1 : 0;
          if (!seen.includes(next)) {
            if (!redo) await input.combo(undoes);
            break;
          }
          now = next;
        }
        throw new Error(now === from ? `${name} did not go back to the text from before, so I left it as it was` : `${name} did not go all the way back to the text from before. Please look at it there`);
      } };
    },
    office: async (step, how) => (step.app === 'photoshop' ? ctx.parts.photoshop?.inside.shop : ctx.parts.office?.inside.office)?.way(step, how) || no(`I can’t reach “${step.title}” any more`),
    /** Only as long as the box still holds what Bob put there. */
    async field(step, { redo }) {
      const w = windowOf(step), name = title(step.title), [from, to] = redo ? [step.before, step.after] : [step.after, step.before];
      if (!w) return no(`${name} is closed`);
      const box = 'x' in step.target ? await require('../carry-over/to/form').again(uia, w.id, step.target) : await uia.find(w.id, [step.target.name], { exact: true, types: new Set([step.target.type]) });
      if (!box || box.many || box.value !== from.slice(0, 300)) return no(`the box “${short(step.target.name, 40)}” in ${name} has been changed since, so I left it`);
      const same = (s) => String(s).replace(/\r\n?/g, '\n') === from.replace(/\r\n?/g, '\n');
      return { act: async () => {
        // Only the beginning of a long text is told with its box. Adding nothing to it tells the rest.
        if (from.length >= 300) {
          const all = await uia.setIn(w.id, box, '', { add: true });
          if (!all.quiet || !same(all.was ?? '')) throw new Error(`the box “${short(step.target.name, 40)}” in ${name} has been changed since, so I left it`);
        }
        if (!(await uia.setIn(w.id, box, to)).quiet) throw new Error(`${name} did not take the old text back`);
      } };
    },
    /** Dates in his calendar and entries in his lists, see ../carry-over/to/added.js. */
    added: async (step, how) => require('../carry-over/to/added').way(ctx, step, how),
    async setting(step, { redo }) {
      const [from, to] = redo ? [step.before, step.after] : [step.after, step.before];
      if (settings.get(step.name) !== from) return no('you have changed that setting since');
      return { act: async () => void talk.emit('prefer', { [step.name]: to }) };
    },
    /** Several of his settings at once, or one of those that lie deeper than the settings file shows: see ../self/changer.js. */
    self: async (step, how) => ctx.parts.self?.inside.step(step, how) || no('I can’t change my settings at the moment'),
    async pc(step, { redo }) {
      return { act: async () => {
        const why = await ctx.parts.pc.inside.back(step, redo);
        if (why) throw new Error(why);
      } };
    },
    /** Windows go back to where they were, as long as they are still open and nobody has moved them since. */
    async windows(step, { redo }) {
      const mover = ctx.parts.desk?.mover, open = mover?.windows() || [], [from, to] = redo ? [step.was, step.after] : [step.after, step.was];
      const here = to.filter((w) => open.some((o) => o.id === w.id && o.exe === w.exe)), name = to.length === 1 ? to[0].name : 'those windows';
      if (!here.length) return no(`${name} ${to.length === 1 ? 'is' : 'are'} closed`);
      const still = here.filter((w) => {
        const now = mover.where(w.id), then = from.find((f) => f.id === w.id);
        return now && then && now.state === then.state && (now.state !== 'normal' || ['x', 'y', 'w', 'h'].every((k) => Math.abs(now[k] - then[k]) < 12));
      });
      if (!still.length) return no(`you have moved ${name} since`);
      return { act: async () => {
        await mover.frames(still.map((w) => ({ id: w.id, name: w.name, goal: { state: w.state, x: w.x, y: w.y, w: w.w, h: w.h } })));
        mover.last = null; // or "put it back" would move them once more
      } };
    },
    /** A setup or a routine that was deleted. */
    async own(step, { redo }) {
      const part = step.what === 'setup' ? ctx.parts.spaces : ctx.parts.skills;
      if (!part?.store) return no(`the ${step.what} “${step.name}” cannot be brought back`);
      return { act: async () => (redo ? part.store.remove(step.gone.id || step.gone.skill?.id) : step.what === 'setup' ? part.store.bring(step.gone) : part.store.putBack(structuredClone(step.gone)), {}) };
    },
    async tasks(step, { redo }) {
      const list = tasks(), stay = no('your tasks have changed since, so I left them');
      if (!list) return no('the task list is not there');
      const same = (then) => Object.entries(then || {}).every(([id, face]) => faces(list, [id])[id] === face);
      const binned = (id) => list.bin.some((b) => b.some((g) => g.t.id === id));
      const ids = step.changed.map((t) => t.id);
      if (redo) {
        if (!same(step.reset) || !step.made.every(binned) || !step.gone.every((id) => list.get(id))) return stay;
        return { act: async () => {
          step.made.forEach((id) => list.undo(id));
          if (step.gone.length) list.remove(...step.gone);
          list.restore(step.later || []);
        } };
      }
      if (!same(step.after)) return stay;
      if (!step.gone.every(binned)) return no('the tasks that were deleted are no longer kept');
      return { act: async () => {
        const later = ids.map((id) => structuredClone(list.get(id)));
        ctx.parts.tasks.inside.runner?.quiet?.(step.made);
        if (step.made.length) list.remove(...step.made);
        step.gone.forEach((id) => list.undo(id));
        if (step.changed.length) list.restore(step.changed);
        return { later, reset: faces(list, ids) };
      } };
    },
    async window(step, { redo }) {
      if (redo) return { skip: true };
      const w = windowOf(step), name = title(step.title);
      if (!w) return { skip: true };
      const plain = (t) => title(t).replace(/\d+/g, '#').toLowerCase();
      if (plain(w.title) !== plain(step.title)) return no(`${name} shows something else now, so it stays open`);
      return { act: async () => {
        input.closeWindow(w.id); // it may ask whether to save, as with its own X
        for (let i = 0; i < 15 && windowOf(step); i++) await sleep(100);
        if (windowOf(step)) throw new Error(`${name} is still open; it may be asking you something`);
      } };
    },
  };
  const back = new Back(journal, others);

  // --- doing it -----------------------------------------------------------------------------------------------
  /** Takes a job back, or does it again. @returns { does, left, notes } */
  async function turn(target, redo = false) {
    if (busy) throw new Error('I’m still at the last one. Give me a moment.');
    busy = true;
    try {
      await settling;
      // "Put it back" while the files are still on their way: half of them would go back, and the rest go on.
      for (let i = 0; i < 200 && target.how === 'instant' && !target.end && Date.now() - target.at < 10 * 60e3; i++) await sleep(50);
      const got = await back.run(target, { redo });
      changed();
      return got;
    } finally {
      busy = false;
    }
  }

  const stays = (left) => (left.length ? reasons(left).slice(0, 4).map((s) => `${upper(s)}.`).join(' ') : '');
  /** What came of it, to say. */
  function tell(target, { does, left, notes }, redo) {
    const said = [...(redo ? redone(does, where.name.bind(where)) : restored(does)), ...notes];
    const rest = stays(left);
    if (!said.length) return left.length ? `I couldn’t ${redo ? 'redo' : 'take back'} anything there. ${rest}` : redo ? 'That is all done already.' : 'That is all taken back already.';
    return `${redo ? 'Done again' : 'Taken back'}: ${listed(said.slice(0, 5))}.${rest ? ` ${rest}` : ''}`;
  }

  const real = (j) => j.how === 'job' || j.steps.length > 0;
  const named = (j) => `“${short(j.text || 'your last request', 60)}”`;
  /** It changed nothing: something was asked, or a page or a program was opened to look at it. */
  const quiet = (j) => j.steps.every((s) => s.failed || ['window', 'page'].includes(s.op));
  /** The job that is meant, and whether something else has been done since. */
  function lastJob(but = null) {
    journal.load();
    // What was carried over into a sheet or a form is still the last thing he did, though they have asked for the time since.
    const all = journal.jobs.filter((j) => j !== but), last = all.find((j) => !quiet(j));
    if (last?.carried && last !== all[0] && some(last)) return { target: last, sure: all.slice(0, all.indexOf(last)).every((j) => !j.steps.length) && Date.now() - (last.end || last.at) < BACK_MS };
    const target = journal.jobs.find((j) => j !== but && real(j)) || null;
    return { target, sure: !!target && journal.jobs.filter((j) => j !== but)[0] === target && Date.now() - (target.end || target.at) < FRESH_MS };
  }
  const agree = async (question) => {
    if (!agent.running) agent.halted = false; // an earlier stop is over
    asking = true;
    try {
      return await agent.askApproval(question);
    } finally {
      asking = false;
    }
  };

  /** @param but the job that asks for it, when it is Bob himself */
  async function takeBack(redo = false, but = null, late = Infinity) {
    await settling;
    const { target, sure: near } = lastJob(but), sure = near && !(target.carried && Date.now() - (target.end || target.at) > late);
    if (!target) return 'There’s nothing yet that I could take back.';
    if (!some(target, redo)) {
      if (redo) return target.undone ? 'I can’t do that again by myself. Just ask me for it once more.' : `${named(target)} has not been taken back, so there is nothing to redo.`;
      if (target.undone) return `${named(target)} is taken back already.`;
      const { left } = await back.preview(target);
      if (!but) ctx.parts.last?.taken(target);
      return left.length ? `The last thing I did was ${named(target)}, and I can’t take that back. ${stays(left)}` : `The last thing I did was ${named(target)}. That changed nothing.`;
    }
    if (!sure) {
      const { yes, why } = await agree(`Do you mean ${named(target)}, ${ago(target.end || target.at)}? Shall I ${redo ? 'do that again' : 'take that back'}?`);
      if (!yes) return why ? '' : 'Okay, I’ll leave it.';
    }
    const got = await turn(target, redo);
    if (!redo && !but) ctx.parts.last?.taken(target);
    return tell(target, got, redo);
  }

  // --- more than one at once ---------------------------------------------------------------------------
  const didOf = (j) => gist(j.steps, where.name.bind(where));
  const face = (j) => didOf(j)[0] || named(j);
  /** Those that can be taken back, the newest first. */
  const takable = () => (journal.load(), journal.jobs.filter((j) => j !== job && j.steps.length && some(j)));
  const time = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

  /** Takes several back, the newest first, after saying which these are. */
  async function takeSeveral(all) {
    if (all.length === 1) {
      const { yes, why } = await agree(`Take back ${named(all[0])}, ${ago(all[0].end || all[0].at)}?`);
      if (!yes) return why ? '' : 'Okay, I’ll leave it.';
      return tell(all[0], await turn(all[0]), false);
    }
    const what = all.map((j) => face(j).replace(/^./, (c) => c.toLowerCase())), more = what.length - 4;
    const { yes, why } = await agree(`Take back these ${all.length}: ${more > 0 ? `${what.slice(0, 4).join('; ')}; and ${more} more` : listed(what)}?`);
    if (!yes) return why ? '' : 'Okay, I’ll leave everything as it is.';
    return turnAll(all);
  }
  /** Without a question, for the page, where it was a button. */
  async function turnAll(all) {
    const got = { does: [], left: [], notes: [] };
    for (const j of all) for (const [k, v] of Object.entries(await turn(j))) got[k]?.push(...v);
    const whole = all.filter((j) => j.undone && !some(j)).length, rest = stays(got.left);
    agent.note(`Since then the user took back: ${all.map(named).join(', ')}`);
    if (!got.does.length && !got.notes.length) return `I couldn’t take back any of them. ${rest}`;
    return `${whole === all.length ? `Taken back all ${all.length}` : `Taken back ${whole} of ${all.length}`}: ${listed([...restored(got.does), ...got.notes].slice(0, 5))}.${rest ? ` ${rest}` : ''}`;
  }

  /** What can still be undone, in a sentence, with the page beside it where each has its button. */
  function whatCan() {
    const all = takable();
    if (!all.length) return { answer: 'There’s nothing I could take back at the moment.' };
    home.open('history');
    const last = all.slice(0, 3).map((j) => `${face(j).replace(/^./, (c) => c.toLowerCase())} (${ago(j.end || j.at)})`);
    const answer = all.length === 1 ? `One thing: ${last[0]}. Say “undo the last thing you did”.` : `${all.length} things. The latest: ${last.join('; ')}. Each has an Undo button in my history, or say “undo the last two things you did”.`;
    return { answer, voice: all.length === 1 ? answer : `${all.length} things. They’re in my history, each with a button.` };
  }

  /** What was changed in a stretch of time. */
  function whatSince({ words, from, to }) {
    journal.load();
    const all = journal.jobs.filter((j) => j !== job && real(j) && j.at >= from && j.at <= to), did = all.filter((j) => didOf(j).length && !(j.undone && !some(j)));
    if (!all.length) return { answer: `Nothing ${words}.` };
    if (!did.length) return { answer: `Nothing that changed anything ${words}.` };
    const day = /yesterday/.test(words), lines = did.slice(0, 5).reverse().map((j) => `${didOf(j).slice(0, 2).join(', ')} at ${time(j.end || j.at)}`);
    if (did.length > 5) home.open('history');
    const answer = `${upper(words)}: ${lines.join('. ')}.${did.length > 5 ? ` And ${did.length - 5} more before that, in my history.` : ''}`;
    return { answer, voice: did.length > 2 ? `${did.length} things ${day ? 'yesterday' : words}. The last one: ${didOf(did[0])[0]}.` : answer };
  }

  function whatWasDone() {
    const { target } = lastJob(job);
    const did = (j) => {
      const g = gist(j.steps, where.name.bind(where));
      return g.length ? `${g.slice(0, 5).join('. ')}.` : j.said ? `${j.said.replace(/[.!?]$/, '')}.` : '';
    };
    if (job) return `I’m still on ${named(job)}. ${did(job) ? `So far: ${did(job)}` : ''}`.trim();
    if (!target) return 'There’s nothing in my history yet.';
    return `${upper(ago(target.end || target.at))}, for ${named(target)}: ${did(target) || 'nothing that changed anything.'}${target.undone ? ' And I took that back again.' : some(target) ? ' Say “undo everything you just did” to take it back.' : ''}`;
  }

  talk.use({
    order: 15.03, // after the tasks, which know best what was done to them
    match(text, { running, wasAsked }) {
      const more = several(text);
      if (more && !wasAsked) {
        if (more.act === 'can') return running ? null : { care: 'soon', run: async () => whatCan() };
        if (more.act === 'did') return { care: 'soon', run: async () => whatSince(more) };
        if (running) return null;
        const can = takable(), all = more.act === 'last' ? can.slice(0, more.n) : can.filter((j) => j.at >= more.from && j.at <= more.to);
        // Without "you did" it may be ctrl+z a few times, in what they are writing.
        if (more.act === 'last' && !more.sure && !(more.loose && all.length === more.n && Date.now() - (all[0].end || all[0].at) < JUST_MS)) return null;
        return { care: 'certain', run: async () => {
          if (!all.length) return { answer: more.act === 'since' ? `There’s nothing ${/^since/.test(more.words) ? '' : 'from '}${more.words.replace(/^(?:in|within|over|during) /, '')} that I could take back.` : 'There’s nothing yet that I could take back.' };
          talk.setState('acting', 'Taking it back');
          return { answer: await takeSeveral(all).catch((e) => e.message) };
        } };
      }
      const bare = /^undo[.!?]?$/i.test(text.trim()) && lastJob().target?.steps.some((s) => s.op === 'calendar' && !s.undone);
      const what = bare ? 'that' : understand(text);
      if (!what || (wasAsked && !/\b(?:undo|revert|reverse|take back)\b/i.test(text))) return null; // those are no answer to a question of his
      if (what === 'show') return { care: 'soon', run: async () => (home.open('history'), { answer: 'Here’s what I did lately.' }) };
      if (what === 'what') {
        // "What just happened?" may be about their screen, unless he has just done something himself.
        const { target, sure } = lastJob();
        if (/\bhappened\b|\bwas that\b/i.test(text) && !running && !(sure && Date.now() - (target.end || target.at) < BACK_MS)) return null;
        return { care: 'soon', run: async () => ({ answer: whatWasDone() }) };
      }
      if (what === 'clear') return { care: 'soon', run: async () => (home.open('history'), { answer: 'Here’s my history. Press “Clear” there to wipe it.' }) };
      if (what === 'redo' && (running || !lastJob().target?.undone)) return null;
      if (what === 'back' || what === 'that') {
        const { target, sure } = lastJob();
        const age = target ? Date.now() - (target.end || target.at) : Infinity;
        if (running || (target?.carried ? age > BACK_MS : !sure || age > (what === 'that' ? THAT_MS : BACK_MS)) || !target.carried && !target.steps.some((s) => ['move', 'bin', 'doc', 'pc', 'windows', 'own', 'self', 'calendar'].includes(s.op) && !s.undone && !s.failed)) return null;
      }
      return { care: 'certain', run: async () => {
        if (agent.running) {
          // All of it, so what is still going on ends first.
          const over = new Promise((resolve) => agent.once('finished', resolve));
          agent.halt();
          await Promise.race([over, sleep(4000)]);
        }
        talk.setState('acting', what === 'redo' ? 'Doing it again' : 'Taking it back');
        const answer = await takeBack(what === 'redo', null, what === 'that' ? THAT_MS : Infinity).catch((e) => e.message);
        return { answer };
      } };
    },
  });

  // --- for the model ---------------------------------------------------------------------------------------------
  Object.assign(require('../packs/disk'), { disk: {
    plan: (cmd) => disk.plan(cmd, () => watch.folderAhead() || Promise.resolve(null)),
    review: (plan, signal) => ctx.parts.review?.disk(plan, signal),
    ask: async (question, rounds) => {
      asking = true;
      try {
        return await agent.consent(question, rounds);
      } finally {
        asking = false;
      }
    },
  } });
  require('../packs/undo').undo = async (how) => {
    const redo = how === 'redo', mine = current();
    // What this job has done so far only counts once it has been looked at; after that he looks over his shoulder again.
    await watch.finish(150);
    watch.begin(mine);
    if (how === 'check') {
      const target = some(mine) ? mine : lastJob(mine).target;
      if (!target) return 'There is nothing to undo.';
      const { does, left, notes } = await back.preview(target);
      return `Undoing “${short(target.text, 80)}” would mean: ${[...restored(does), ...notes].join('; ') || 'nothing'}.${left.length ? ` Not possible: ${reasons(left).join('; ')}.` : ''}`;
    }
    if (!redo && some(mine)) return tell(mine, await turn(mine), false);
    return takeBack(redo, mine);
  };

  // --- the page ------------------------------------------------------------------------------------------------------
  const find = (id) => {
    const found = journal.get(String(id));
    if (!found) throw new Error('That job is no longer in the history.');
    if (found === job || agent.running) throw new Error('I’m in the middle of something. Try again when I’m done.');
    return found;
  };
  /** Takes back a job that is known, for other pages. @returns what came of it, to say */
  /** @param ids one job, or several that belong together, such as a folder that was carried over in two goes: they are told of in one sentence */
  async function undoJob(...ids) {
    const all = ids.map(find).filter((j) => some(j)), got = { does: [], left: [], notes: [] };
    if (!all.length) throw new Error('There is nothing left to take back.');
    for (const target of all) {
      const one = await turn(target);
      agent.note(`Since then the user took back the job ${named(target)}: ${[...restored(one.does), ...one.notes].join('; ') || 'nothing could be changed'}`);
      for (const k of Object.keys(got)) got[k].push(...(one[k] || []));
    }
    got.notes = [...new Set(got.notes)];
    return tell(all[0], got, false);
  }
  home?.page('history', {
    list(options) {
      journal.load();
      // Start needs aggregate dates and titles, but renders only five
      // summaries. Don't scan the undo directory or spell out every step.
      if (options?.overview === true) {
        const days = settings.get('keepUndo');
        return { days, jobs: days === 0 ? [] : journal.jobs.filter(real).map((j, i) => ({
          at: j.at, text: j.text, running: j === job, outcome: j.cut ? 'cut' : j.outcome || '',
          ...(i < 5 ? { id: j.id, said: j.said || '', did: summary(j), undo: some(j) } : {}),
        })) };
      }
      return {
        days: settings.get('keepUndo'), bytes: journal.size(), left: ctx.parts.recall?.page?.left() || [], // see recall.js, as are the next two
        jobs: journal.jobs.filter(real).map((j) => ({
          id: j.id, at: j.at, text: j.text, scheduled: !!j.by, instant: j.how === 'instant', running: j === job, said: j.said || '', did: summary(j),
          cost: j.usd > 0 ? money(j.usd) : j.how === 'instant' || !j.turns ? 'free' : '', outcome: j.cut ? 'cut' : j.outcome || '', undone: j.undone || 0, undo: some(j), whole: whole(j), redo: !!j.undone && some(j, true),
        })),
      };
    },
    async preview({ id, redo } = {}) {
      const target = find(id);
      await settling;
      const { does, left, notes } = await back.preview(target, { redo: !!redo });
      return { does: [...(redo ? gist(does, where.name.bind(where)) : restored(does)), ...notes].map(upper), stays: reasons(left).map(upper) };
    },
    async turn({ id, redo } = {}) {
      const target = find(id), got = await turn(target, !!redo);
      agent.note(`Since then the user ${redo ? 'did again' : 'took back'} the job ${named(target)} on Bob’s history page: ${[...(redo ? redone(got.does) : restored(got.does)), ...got.notes].join('; ') || 'nothing could be changed'}`);
      return tell(target, got, !!redo);
    },
    /** A job and all that came after it, so that things are as they were before it. */
    since({ id } = {}) {
      const target = find(id), all = takable().filter((j) => j.at >= target.at);
      if (!all.length) throw new Error('There is nothing left to take back.');
      return all.length === 1 ? undoJob(all[0].id) : turnAll(all);
    },
    goOn: ({ id } = {}) => ctx.parts.recall.page.goOn(id),
    leave: ({ id, back } = {}) => ctx.parts.recall.page.leave(id, !!back),
    remove({ id } = {}) {
      journal.drop(find(id));
      changed();
    },
    clear() {
      if (agent.running) throw new Error('I’m in the middle of something. Try again when I’m done.');
      journal.clear();
      talk.emit('history-cleared');
      changed();
    },
    keep({ days } = {}) {
      if (![0, 1, 7, 30].includes(days)) throw new Error('That is not one of the choices.');
      talk.emit('prefer', { keepUndo: days });
      journal.prune();
      changed();
    },
  });

  // “Keep less of your history”, by a word as on the page: what is older goes at once.
  let days = settings.get('keepUndo');
  ctx.onSettings?.(() => {
    if (days === (days = settings.get('keepUndo'))) return;
    journal.load();
    journal.prune();
    changed();
  });

  const starting = setTimeout(() => journal.load(), process.env.BOB_TEST ? 200 : 6000);
  starting.unref?.();
  ctx.onQuit(() => {
    clearTimeout(starting);
    if (job) journal.close(job);
  });

  return { inside: { turnOne: async (j) => tell(j, await turn(j), false), again: async (j) => tell(j, await turn(j, true), true), agree, busy: () => busy, face: (j) => face(j), journal, some, watch, disk, diskOf, beside, done, forget, undoJob, back, where, takeBack, whatWasDone, current: () => (agent.running || job || alongside.getStore() ? current() : null), settled: () => settling }, last: () => lastJob().target };
};
