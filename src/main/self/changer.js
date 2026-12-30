'use strict';
// Changes Bob himself, and changes him back: the one way in which a word, a press on his bar or a job sets anything about
// him. It asks first where that is needed, looks whether it has really been set, and remembers what was before.
//
// What it did lies with everything else that can be undone, in the history (../parts/undo.js). So nothing new is kept, and
// deleting the history deletes this as well.
const { catalogue, reader } = require('./catalogue');
const { target } = require('./steps');

const MOST = 40; // changes that are remembered while he runs
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const same = (a, b) => a === b || (typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b));

module.exports = (ctx) => {
  const { talk, agent, settings } = ctx, read = reader(settings, new Proxy({}, { get: (_t, k) => ctx.parts?.[k] }));
  const by = (key) => catalogue().by.get(key);
  const history = () => ctx.parts?.undo?.inside;
  let quiet = 0; // he is changing something here, so what he hears of it is his own doing
  let changes = []; // newest first: { id, at, text, items: [{ k, was, now }], entry: in the history, undone }
  let ids = 0;

  // --- setting ----------------------------------------------------------------------------------------------------------
  /** Why the part that a setting belongs to can't go along with it, however it is asked for. */
  const cannot = (e, to, wishes) => {
    if (e.key === 'rewind' && to && ctx.parts.rewind?.store?.able === false) return 'This PC can’t encrypt what I would keep, so Rewind stays off.';
    if (e.key === 'conversation' && to === 'natural') return ctx.parts.talk?.cannot?.({ voice: wishes.find((w) => w.e.key === 'voice')?.to }) || '';
    return '';
  };
  /** Sets them all at once, whatever each of them needs beside the settings file. @param list [{ e, to }] */
  function put(list) {
    quiet++;
    try {
      let patch = {};
      for (const { e, to } of list) {
        if (e.part === 'guard') ctx.parts.guard?.turn?.(to);
        else if (e.key === 'barAt' && ctx.parts.bar?.put) ctx.parts.bar.put(to);
        else patch = read.put(e, to, patch);
      }
      if (Object.keys(patch).length) talk.emit('prefer', patch);
      if ('lanes' in patch) talk.jobs?.side?.(); // there may be room for one that waits
    } finally {
      quiet--;
    }
  }

  /**
   * @param wishes [{ e, to } | { e, by, deg, ... }] as ./understand.js gives them
   * @param who 'person' for somebody who says or presses it, 'job' for a job of theirs, '' for what runs by itself
   * @param back it is taken back, so also what is otherwise only put in by hand
   * @returns { did: [{ e, was, now }], same: [{ e, now, by }], left: [{ e, why }] }
   */
  async function set(wishes, { who = 'person', back = false } = {}) {
    const out = { did: [], same: [], left: [] }, free = [], risky = [], windows = ctx.system?.textScale || 100;
    for (const w of wishes) {
      const { e } = w, was = read.get(e), to = target(e, was, w, { windows }), why = !same(was, to) && cannot(e, to, wishes);
      if (e.kind === 'hand' && !back) out.left.push({ e, why: e.hand });
      else if (why) out.left.push({ e, why });
      else if (same(was, to)) {
        if (e.key === 'rewind' && to) ctx.parts.rewind?.resume?.(); // it may only have been looking away
        out.same.push({ e, now: was, by: w.by || 0 });
      }
      else (e.risk(was, to) ? risky : free).push({ e, was, to });
    }
    // “Your voice at its normal”: which voice it is, how fast and how loud.
    if (wishes.some((w) => w.usual && w.e.key === 'voice')) for (const key of ['voiceSpeed', 'voiceVolume']) {
      const e = by(key), was = read.get(e);
      if (!same(was, e.usual) && !free.some((x) => x.e === e)) free.push({ e, was, to: e.usual });
      if (free.length) out.same = out.same.filter((x) => x.e.key !== 'voice');
    }
    const check = (some) => {
      put(some);
      for (const { e, was, to } of some) {
        const now = read.get(e);
        if (same(now, to)) out.did.push({ e, was, now });
        else out.left.push({ e, why: `I couldn’t change ${e.is}.` });
      }
    };
    if (free.length) check(free);
    for (const x of risky) {
      if (!who) out.left.push({ e: x.e, why: `I leave “${x.e.name}” as it is. That is only changed when you tell me yourself.` });
      else if (who === 'person' && agent.running) out.left.push({ e: x.e, why: `I’m in the middle of a job. Tell me about “${x.e.name}” once it’s done.` });
      else {
        if (!agent.running) agent.halted = false; // an earlier stop is over
        const { yes } = await agent.askApproval(x.e.risk(x.was, x.to), { local: true });
        // Somebody may have changed it on the page while the question was open.
        if (yes && same(read.get(x.e), x.was)) check([x]);
        else out.left.push({ e: x.e, why: yes ? `“${x.e.name}” has been changed meanwhile, so I left it.` : `Okay, that stays as it was: ${x.e.brief(x.was)}.` });
      }
    }
    return out;
  }

  // --- remembering --------------------------------------------------------------------------------------------------------
  /** Notes what was changed, so that it can be taken back, also after he was closed. */
  function note(did, { text = '', said = '' } = {}) {
    if (!did.length) return null;
    const items = did.map(({ e, was, now }) => ({ k: e.key, was, now })), undo = history();
    // While a job runs its own history has it already, see parts/undo.js.
    const entry = undo && !agent.running && !(talk.busy > 0) ? undo.done({ op: 'self', items }, { text, said }) : null;
    const change = { id: entry?.id || `now-${++ids}`, at: Date.now(), text, items, entry, undone: 0 };
    changes = [change, ...changes].slice(0, MOST);
    ctx.home?.tell('self', {});
    return change;
  }
  /** Those of before he was last closed, from the history. */
  function all() {
    const known = new Set(changes.map((c) => c.id)), { journal } = history() || {};
    journal?.load();
    const earlier = (journal?.jobs || []).filter((j) => !known.has(j.id) && j.how === 'instant' && j.steps.some((s) => s.op === 'self'))
      .map((j) => ({ id: j.id, at: j.at, text: j.text, items: j.steps.flatMap((s) => (s.op === 'self' ? s.items : [])), entry: j, undone: j.undone || 0 }));
    return [...changes, ...earlier].filter((c) => !c.entry || !journal || journal.jobs.includes(c.entry)).map((c) => (c.entry?.undone && !c.undone ? Object.assign(c, { undone: c.entry.undone }) : c))
      .filter((c) => c.items.some((i) => by(i.k))).sort((a, b) => b.at - a.at);
  }
  /** What there is on it to read, for a card or the page. */
  const row = ({ e, was, now }) => ({ k: e.key, name: e.name, was: e.nameOf(was), now: e.nameOf(now), ...(e.color(was) && { from: was }), ...(e.color(now) && { to: now }) });
  const rows = (change) => change.items.filter((i) => by(i.k)).map((i) => row({ e: by(i.k), was: i.was, now: i.now }));

  /**
   * Takes a change back, or does it again. What has been set otherwise since stays as it is.
   * @param only the key of one setting in it
   */
  async function turn(change, { redo = false, only = '' } = {}) {
    const items = change.items.filter((i) => by(i.k) && (!only || i.k === only) && !!i.back === redo).map((i) => ({ i, e: by(i.k), from: redo ? i.was : i.now, to: redo ? i.now : i.was }));
    const still = items.filter((i) => same(read.get(i.e), i.from)), got = still.length ? await set(still, { back: true }) : { did: [], same: [], left: [] };
    const moved = items.length - still.length;
    if (got.did.length) {
      // What was refused or could not be changed is still open. What they have set otherwise since is theirs, and settled.
      const done = new Set([...got.did, ...got.same].map((x) => x.e)), theirs = new Set(items.filter((x) => !still.includes(x)).map((x) => x.i));
      for (const { i, e } of still) if (done.has(e)) i.back = !redo;
      change.undone = change.items.every((i) => i.back || theirs.has(i)) && change.items.some((i) => i.back) ? Date.now() : 0;
      const { journal } = history() || {}, { entry } = change;
      if (journal?.jobs.includes(entry)) {
        for (const s of entry.steps) if (s.op === 'self') journal.mark(entry, s, { items: s.items, undone: !!change.undone });
        journal.patch(entry, { undone: change.undone });
        journal.close(entry);
        ctx.home?.tell('history', {});
      }
    }
    ctx.home?.tell('self', {});
    return { ...got, moved };
  }
  /** The same for one step, as the history asks for it. See `others` in parts/undo.js. */
  function step({ items }, { redo }) {
    const list = items.filter((i) => by(i.k)).map((i) => ({ i, e: by(i.k), from: redo ? i.was : i.now, to: redo ? i.now : i.was })), still = list.filter((i) => same(read.get(i.e), i.from));
    if (!still.length) return { why: `you have changed ${list.length === 1 ? `“${list[0].e.name}”` : 'those settings'} since` };
    return { act: async () => {
      const { did, left } = await set(still, { back: true });
      for (const { i, e } of still) if (did.some((x) => x.e === e)) i.back = !redo;
      if (!did.length) throw new Error(left[0]?.why.replace(/\.$/, '') || 'that could not be changed');
    } };
  }

  // --- in words ------------------------------------------------------------------------------------------------------------
  /** What is true now, in a few words. */
  function told({ did, same: already, left }) {
    const out = [];
    if (did.length === 1) out.push(did[0].e.now(did[0].now));
    else if (did.length > 5) out.push(`Done. That’s ${did.length} settings at once.`);
    else if (did.length) out.push(`Done: ${list(did.map(({ e, now }) => e.brief(now)))}.`);
    // Of several, one may have been at its end already, or like that.
    const ends = did.length ? already.filter((x) => x.by) : [], so = did.length ? already.filter((x) => !x.by) : [];
    if (ends.length) out.push(`${cap(list(ends.map(({ e, now }) => e.brief(now))))}: that’s as far as it goes.`);
    if (so.length) out.push(so.length > 2 ? 'The rest was like that already.' : so.length > 1 ? 'The other two were like that already.' : 'The other was like that already.');
    if (!did.length && already.length === 1) {
      const [{ e, now, by: way }] = already;
      out.push(way ? `That’s as far as it goes: ${e.brief(now)}.` : now === false && e.already ? e.already : `It’s like that already: ${e.brief(now)}.`);
    } else if (!did.length && already.length) out.push('It’s all like that already.');
    return [...out, ...new Set(left.map((x) => x.why))].join(' ');
  }

  return {
    read, put, set, note, all, rows, row, turn, step, told, by,
    own: () => quiet > 0,
    last: () => all().find((c) => !c.undone) || null,
  };
};
module.exports.list = list;
module.exports.cap = cap;
