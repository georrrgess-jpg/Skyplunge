'use strict';
// "Undo that", "and the one before", "undo the last three things": what he did, in one order, whichever part of him did
// it. The cards, the task list, what he remembers and the volume are noted here; files, windows, settings and jobs are
// in the history of undo.js. See ../undo/last.js for what a sentence means and ../undo/deeds.js for what is said.
const { isDeepStrictEqual } = require('util');
const { Last, wish, decide, cannot } = require('../undo/last');
const deeds = require('../undo/deeds');
const { yours } = require('../tasks/words');
const { returning } = require('../local');

// Files, letters and the calendar: several of these at once only after a yes. The rest is back with a word.
const SMALL = new Set(['windows', 'setting', 'self', 'tasks', 'pc', 'window', 'own']);
const EDITS = /^(?:ctrl\+(?:v|x|b|i|u|k|d|z|y|enter|backspace|delete)|enter|tab|space|backspace|delete|shift\+enter|(?:shift\+)?alt\+.+|ctrl\+shift\+(?:v|x|z|l|n))$/i;
const GOES = /^(?:open|folder|focus|tab|page)$/;

const AWAY = ([s]) => (s.kind === 'tab' || s.combo === 'ctrl+w' ? 'open that tab again' : s.kind === 'window' ? `bring ${s.name || 'that window'} back` : 'bring the windows back');

module.exports = (ctx) => {
  const { talk, agent, input } = ctx, history = () => ctx.parts.undo?.inside, lists = () => ctx.parts.tasks?.inside, cards = () => ctx.parts.widgets?.inside;
  const small = (s) => (/^(?:\p{Lu}{2}|I\b)/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

  // Which request something belongs to that only says when it was. Every one counts: a carry into a sheet or a form is done before
  // "asked" is told, and without its number "undo that" right after it would be a question, and would mean the one before as well.
  const marks = [];
  talk.on('request', (n) => (marks.push({ at: Date.now(), n }), marks.splice(0, marks.length - 40)));
  const requestAt = (at) => marks.findLast((m) => m.at <= at)?.n ?? 0;

  const covered = new WeakSet(), told = new WeakSet(); // jobs of the history that are noted here as well, and those of which he has said that they cannot be taken back
  const quiet = (j) => j.steps.every((s) => s.failed || ['window', 'page'].includes(s.op)) && !j.asked;
  const jobs = () => {
    const h = history();
    if (!h) return [];
    return h.journal.jobs.filter((j) => (j.how === 'job' || j.steps.length) && !covered.has(j) && !(j.undone && !h.some(j)) && j !== h.current?.() && !told.has(j)).slice(0, 30).map((j) => ({
      at: j.end || j.at, request: requestAt(j.at), job: j, still: !!j.carried, closed: !h.some(j), quiet: quiet(j), big: !j.steps.every((s) => SMALL.has(s.op)),
      label: `take back “${(j.text || 'your last request').slice(0, 60)}”`, back: () => h.turnOne(j), again: () => h.again(j),
    }));
  };
  const last = new Last({ request: () => talk.request || 0, others: jobs });
  // While something is taken back, what changes by it is no new deed. What another job of his does meanwhile is noted there.
  let turning = false;
  const mine = () => !turning && !agent.running;

  // --- the cards ----------------------------------------------------------------------------------
  const nameOf = (w) => {
    const { skill } = cards(), name = skill.name(w);
    return w.kind === 'note' ? `the note${w.data.text ? ` “${w.data.text.replace(/\s+/g, ' ').slice(0, 30)}”` : ''}` : w.kind === 'list' ? name : /^“/.test(name) && new Set(['Counter', 'Habits', 'Clock', 'Countdown', 'Timer', 'Stopwatch']).has(w.title) ? `the ${w.title.toLowerCase()}` : name;
  };
  const noteCards = (was, now) => {
    const all = deeds.cards(was, now, nameOf);
    if (!all.length) return;
    const label = all.length > 2 ? `put those ${all.length} cards back` : all.map((c) => c.label).join(' and ');
    last.push({ label, adds: all.length === 1 && !!all[0].adds, back: async () => deeds.turnCards(cards().store, all), again: async () => deeds.turnCards(cards().store, all, true) });
  };
  // --- the task list ----------------------------------------------------------------------------
  const nameTask = (t) => {
    const title = yours(small(t.title));
    if (t.when?.type === 'timer') return /timer$/i.test(title) ? (/^timer$/i.test(title) ? 'the timer' : `the ${title}`) : `the timer “${title}”`;
    if (/^alarm$/i.test(t.title)) return 'the alarm';
    return t.when && /^[a-z]+ \S/i.test(title) && title.length < 50 && !t.prompt ? `the reminder to ${title}` : `“${t.title.slice(0, 50)}”`;
  };
  const noteTasks = (did, goneName) => {
    const { list, skill } = lists(), about = deeds.tasks({ ...did, goneName }, { name: nameTask, when: (rule) => skill.at(rule) });
    // The history knows it too, and is where it is taken back; without it, the list does that itself.
    let kept = null;
    setTimeout(() => {
      kept = history()?.journal.jobs.find((j) => j.how === 'instant' && j.steps.length === 1 && j.steps[0].op === 'tasks' && isDeepStrictEqual([j.steps[0].made, j.steps[0].gone], [did.made, did.gone]) && !covered.has(j)) || null;
      if (kept) covered.add(kept);
    }, 0);
    last.push({
      ...about,
      back: async () => {
        if (kept && !kept.undone) {
          const said = await history().turnOne(kept);
          skill.did = null;
          skill.touch([...did.gone, ...did.changed.map((t) => t.id)].filter((id) => list.get(id)));
          return /^Taken back/.test(said) ? about.told : said;
        }
        skill.did = did;
        const { answer } = skill.do_undo({});
        skill.did = null;
        return /changed since|nothing left/.test(answer) ? answer : about.told;
      },
      again: () => (kept?.undone ? history().again(kept).then((said) => (/^Done again/.test(said) ? 'Done again.' : said)) : null),
    });
  };
  let hooked = false;
  const hook = () => {
    if (hooked || !cards()?.skill || !lists()?.skill) return;
    hooked = true;
    const w = cards().skill, t = lists().skill, { act } = w, { track } = t;
    let deep = 0;
    w.act = async function (r) {
      if (deep || !mine() || r.act === 'undo') return act.call(this, r);
      const was = this.store.kept();
      deep++;
      try {
        return await act.call(this, r);
      } finally {
        deep--;
        try { noteCards(was, this.store.kept()); } catch (e) { console.error('Undo:', e.message); }
      }
    };
    t.track = function (change) {
      const { did } = this, names = new Map(this.list.items.map((x) => [x.id, nameTask(x)])), result = track.call(this, change);
      if (this.did && this.did !== did && mine()) try { noteTasks(this.did, names.get(this.did.gone[0])); } catch (e) { console.error('Undo:', e.message); }
      return result;
    };
  };
  // --- what he remembers -------------------------------------------------------------------------
  const watchMemory = () => {
    const memory = ctx.parts.memory?.memory;
    if (!memory || memory.noted) return;
    memory.noted = true;
    const { before } = memory, face = () => JSON.stringify(memory.items.map((f) => [f.id, f.text]));
    memory.before = function (how) {
      before.call(this, how);
      const { last: was } = this;
      // Changed on its page, or picked up by the way: nothing they have just asked him for.
      if (!mine() || !(Date.now() - (marks.at(-1)?.at || 0) < 4000)) return;
      const entry = last.push({
        label: how === 'removed' ? 'remember it again' : 'forget that again',
        back: async () => {
          if (face() !== entry.after) return 'What I know about you has changed since, so I left it.';
          memory.last = { ...was, at: Date.now() };
          const fresh = memory.items.filter((f) => !was.items.some((x) => x.id === f.id && x.text === f.text)).map((f) => f.text);
          memory.undo();
          memory.changed?.();
          return how === 'removed' ? 'I remember it again.' : how === 'added' && fresh.length === 1 ? `Forgotten: ${small(yours(fresh[0]))}.` : 'Forgotten.';
        },
      });
      queueMicrotask(() => (entry.after = face()));
    };
  };

  const { push } = last;
  last.push = (e) => push.call(last, { ...e, ...(talk.lettingGo && { apart: true }) });
  const typed = () => void (mine() && last.push({ keys: true })); // dictated: the program in front takes that back
  talk.on('wrote', typed);

  // --- what was done at once ----------------------------------------------------------------------
  talk.on('instant', ({ text, steps = [] } = {}) => {
    if (!steps.length || turning || steps.every((s) => s.answer || s.kind === 'nothing' || s.kind === 'clear')) return; // he only told them something, or took his drawing away
    const sound = steps.find((s) => s.kind === 'volume' || /^volume(?:up|down)$/.test(s.combo || '')), was = sound && (sound.was ?? ctx.parts.hand?.latest('volume')?.before);
    const light = steps.length === 1 && steps[0].kind === 'brightness' && steps[0];
    if (light?.was >= 0) return void last.push({ label: `set the brightness back to ${light.was}%`, back: () => shine(light.was), again: light.level === undefined ? null : () => shine(light.level) });
    // A program that was closed can be opened again. What was open in it is another matter, and not promised.
    const shut = steps.every((s) => s.kind === 'close' || s.shut) && [...new Set(steps.filter((s) => !s.leftOpen).map((s) => s.name || s.shut))].filter(Boolean);
    if (shut?.length) {
      const ways = shut.map((name) => ({ name, plan: talk.understand(`open ${name}`) })).filter(({ plan }) => plan?.complete && plan.steps.length === 1 && plan.steps[0].kind === 'open' && plan.steps[0].app);
      const names = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0]);
      return void last.push(ways.length === shut.length ? { text, label: `open ${names(shut)} again`, back: async () => {
        const { error } = await talk.run(ways.flatMap((w) => talk.understand(`open ${w.name}`).steps).map((s) => ({ ...s, doing: '' })));
        return error ? `I couldn’t open ${names(shut)} again.` : lower(`${names(shut)} ${shut.length > 1 ? 'are' : 'is'} open again.`);
      } } : { text, only: `I closed ${names(shut)}, and I can’t bring that back.` });
    }
    if (sound && Number.isFinite(was) && was >= 0) return void last.push({ label: `set the volume back to ${was}%`, back: () => louder(was), again: sound.kind === 'volume' ? () => louder(sound.level) : null });
    const mute = steps.length === 1 && steps[0].combo === 'volumemute' && (() => talk.run([{ ...steps[0], doing: '' }]).then(({ error }) => (error ? 'I couldn’t switch the sound.' : 'I’ve switched the sound back.')));
    if (mute) return void last.push({ label: 'switch the sound back', back: mute, again: mute });
    const typed = steps.some((s) => ['type', 'paste', 'replace', 'click', 'form'].includes(s.kind) || (s.kind === 'key' && EDITS.test(s.combo || '')));
    if (typed) return void last.push({ keys: true, text });
    // A tab that was closed, a window that was put down: gone, but known how to get back. Where he only went before that stays as it is.
    const away = steps.filter((s) => returning(s)), rest = steps.filter((s) => !away.includes(s));
    if (last.own[0]?.tab && last.own[0].request === last.request() && away.every((s) => s.kind === 'tab' || s.combo === 'ctrl+w') && away.length) return; // in-front.js knows which tab it was
    if (away.length && rest.every((s) => GOES.test(s.kind))) return void last.push({ text, label: AWAY(away), back: async () => {
      const ways = away.map(returning).reverse(), { error } = await talk.run(ways);
      return error ? 'I couldn’t bring that back.' : `${ways.at(-1).note}.`;
    } });
    const to = steps.length === 1 && GOES.test(steps[0].kind) && (steps[0].app?.name || steps[0].name || steps[0].title);
    const moved = steps.some((s) => /^win\+/.test(s.combo || ''));
    last.push({ text, moved, only: moved ? 'I don’t know how that window was before, so I left it.' : to ? `That only opened ${to}. Nothing was changed.` : sound ? 'I don’t know what the volume was before. Give me a number, such as 40.' : 'There’s nothing in that I could take back.' });
  });
  async function shine(level) {
    const { error } = await talk.run([{ kind: 'brightness', level, doing: '', note: `Brightness at ${level}%` }]);
    return error ? 'I couldn’t change the brightness.' : `The brightness is back at ${level}%.`;
  }
  async function louder(level) {
    const { error } = await talk.run([{ kind: 'volume', level, doing: '', note: `Volume at ${level}%` }]);
    return error ? 'I couldn’t change the volume.' : `The volume is back at ${level}%.`;
  }

  // --- what they say ---------------------------------------------------------------------------------
  const front = () => talk.windows?.().find((w) => w.front) || null;
  const writing = () => cards()?.skill.front?.() === 'writing';
  const title = (w) => String(w?.title || '').split(/\s[-–—|]\s/).at(-1).replace(/^(?:Microsoft|Google) /, '').trim().slice(0, 30);
  const state = () => ({ typedAt: input?.lastUserAt || 0, writing: writing() });
  const keys = async (n = 1) => {
    const plan = talk.understand(n > 1 ? `undo ${n} times` : 'undo');
    const { error } = plan.complete && plan.steps.length ? await talk.run(plan.steps) : { error: 'no' };
    return error ? null : `Undone in ${title(front()) || 'the program in front'}.`;
  };

  async function take(back) {
    const said = [];
    turning = true;
    try {
      for (const e of back) {
        said.push(await e.back());
        e.gone = true;
        if (e.job) for (const o of last.own) if (o.only && o.request === e.request) o.gone = true; // the same deed, of which only the history knew the way back
      }
    } finally {
      turning = false;
    }
    last.undone = { entry: back.at(-1), at: Date.now(), request: talk.request || 0 };
    const all = [...new Set(said.filter(Boolean))], text = all.length > 3 ? `${all.slice(0, 3).join(' ')} And ${all.length - 3} more.` : all.join(' ');
    if (!back.some((e) => e.job)) agent.note(`Since then the user took something back: ${text.slice(0, 200)}`);
    return text;
  }
  const lower = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Does what was decided. @returns what a skill gives back */
  async function go(want) {
    let d = decide(want, last, state());
    // A window that has just been opened is only known to the history a moment later.
    if (d?.tell && history()) {
      if (d.top?.moved) await new Promise((r) => setTimeout(r, Math.max(0, 700 - (Date.now() - d.top.at)))); // see movedBy() there
      await history().settled();
      d = decide(want, last, state());
      const top = last.all()[0];
      if (d?.top && top !== d.top) d = { back: [top], ask: '' };
    }
    if (!d) return null;
    if (d.tell) {
      // That is said once. What they say next is about the thing before it, and never goes as ctrl+z into their own program.
      if (d.top) {
        if (d.top.job) told.add(d.top.job);
        d.top.gone = true;
        last.undone = { entry: d.top, at: Date.now(), request: talk.request || 0 };
      }
      return { answer: d.tell };
    }
    if (d.again) {
      turning = true;
      const { entry } = last.undone;
      try {
        const told = await entry.again();
        entry.gone = false;
        Object.assign(entry, { at: Date.now(), request: talk.request || 0 });
        if (!entry.job) last.own = [entry, ...last.own.filter((e) => e !== entry)];
        last.undone = null;
        return told ? { answer: told } : null;
      } finally {
        turning = false;
      }
    }
    if (d.there !== undefined) return { answer: await keys() };
    if (want.kind === 'off') {
      // This was a wish of its own, so "undo that" after it puts the thing back on the list.
      const [e] = d.back, told = await take(d.back), put = e.label.replace(/^take (.+) off (.+?)$/, 'put $1 back on $2');
      last.push({ label: put, back: async () => {
        if ((await e.again()) !== 'Done again.') return 'You’ve changed that since, so I left it.';
        e.gone = false; // it is there again, and the next to be taken back
        if (!last.own.includes(e)) last.own.push(e);
        return `Okay, ${put.replace(/^put (.+) back on (.+)$/, '$1 back on $2')}.`;
      }, again: () => e.back() });
      return { answer: told };
    }
    const n = d.back.length, { stays = [], cut } = d, sorry = stays.length ? ` ${cannot(stays)}` : '';
    const few = `${sorry}${want.kind !== 'n' || n + stays.length >= want.n ? '' : cut ? ' What came before that was in the program itself, and I left it.' : ` That was all I did${n === 1 && !stays.length ? '' : ' in the last few minutes'}.`}`;
    if (!n) return { answer: few.trim() };
    if (!d.ask) return { answer: `${await take(d.back)}${few}` };
    const what = n > 1 ? d.back.slice(0, 4).map((e) => e.label).join('; ') + (n > 4 ? `; and ${n - 4} more` : '') : d.back[0].label;
    if (d.ask === 'which') {
      const there = title(front()) || 'the program in front';
      return ctx.parts.hand.ask({
        question: `Shall I ${what}, or undo what you did in ${there}?`,
        options: [{ label: 'the first', words: `${what} yours you bob`, mine: true }, { label: there, words: 'my mine typing typed text document i did there' }],
        then: async ([o]) => (o.mine ? take(d.back) : keys(want.n)),
      });
    }
    return ctx.parts.hand.ask({ question: `${sorry ? `${sorry.trim()} ` : ''}${lower(what)}?`, options: [{ label: what }], then: () => take(d.back) });
  }

  const known = (text, { running, wasAsked } = {}) => (running || wasAsked || !ctx.parts.hand || turning ? null : wish(text));
  /** "Undo that in Word", with Word in front. */
  const inFront = (place) => {
    const w = front();
    return !!w && (!place || /^(?:document|text|letter|file|page|sheet|spreadsheet|table|presentation|email|mail|here|there)$/i.test(place) || `${w.title} ${w.exe}`.toLowerCase().includes(place.toLowerCase()));
  };
  /** Before the parts, which each only know their own: for what was the newest thing of all. */
  talk.use({
    order: 4.42, brief: true, heeds: 'all',
    match(text, about) {
      hook(), watchMemory();
      const want = known(text, about), d = want && decide(want, last, state());
      if (!d || (d.there !== undefined && !inFront(d.there))) return null;
      const first = d.back?.[0];
      // What the history has is known best by the part that did it, straight after.
      if (first?.job && want.kind !== 'n' && d.ask !== 'which' && last.since(first) <= 1 && !(last.undone && last.request() - last.undone.request <= 1)) return null;
      if (d.ask === 'sure' && want.kind !== 'n') return null; // see below
      return { care: 'certain', run: () => go(want) };
    },
  });
  /** After the parts, before ctrl+z in what they are writing. */
  talk.use({
    order: 15.025, brief: true, heeds: 'all',
    match(text, about) {
      const want = known(text, about), d = want && decide(want, last, state());
      return !d || d.there !== undefined ? null : { care: 'certain', run: () => go(want) };
    },
  });
  setTimeout(() => (hook(), watchMemory()), 0);

  /** The history has taken a job back itself, or has said that it can't: "redo that" and "the one before" are about that one. */
  const taken = (j) => {
    if (!j.undone) told.add(j);
    last.undone = { entry: { job: j, label: '', again: j.undone ? () => history().again(j) : undefined }, at: Date.now(), request: talk.request || 0 };
  };
  return { last, typed, taken, note: (e) => last.push(e) };
};
