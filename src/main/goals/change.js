'use strict';
// Changes to a goal, by voice, by hand or as the model has read them: one list of ops for all three. What a new value touches is
// what goes by it, and nothing else. What builds on that waits, and is done again only when what it builds on has really become
// different, so that a wave stops where nothing changed. Pure: a new goal comes back, the old one is untouched.
//
//   apply(goal, ops, lie) → { goal, did }
//       lie: what lay() needs, and `tools` (keys that a new step may use) and `guess` (see price()) if they are at hand
//       ops: set { key, value, label?, type?, from? }   due { day, last?, from?, event?, is?, sure? } (day '' takes it away)   add { step }   drop { step }
//            edit { step, title?, what?, check?, minutes? }   move { step, day } (day '': where it fits)   give { step, who }   tick { step, on }
//            end {}: it is over, and what is still open is left out
//            answer { step, pick?, text?, assumed? }   take { step }   again { step }   skip { step, on }   limit { usd }   name { title }
//       did: { set: [keys], moved, stale, open, halt, added, dropped, look: [ids], refused: [{ op, why }], usd, redo, asks, lay }
//            moved: open steps of the user's and decisions whose day is another now;  stale: done, and what it goes by has changed
//            open: not done yet, and will go by the new value;  halt: their jobs have to stop now (also of steps that are dropped)
//            look: the user has done it, and something it used has changed
//            which: a decision that a tick has made needless to choose, but others go by what they took: it is asked for once
//            usd: what doing the stale steps again costs;  redo: they start by themselves, as that is little;  asks: this change needs a yes for them
//            why, of what is refused: gone, over, past, empty, sum, full, last, binds, hands, answer, first, no-result, same-day, wrong
//   take, for a `part`: it is good enough;  for a stale one or a `look`: it stays as it is
//   again, of a stale step: the yes to doing it again
//   settledBy(goal, stepId) → { skip: [ids], ask: id | '' }   what their own step, once done, leaves of the choice before it
//   asked(goal, said, now) → payload of CHANGE;  read(json, goal, { said }) → { ops } | { ask } | { other: true } | { wrong }
//   settle(goal, stepId, out, { state, why }) → { goal, stale, look, halt, usd, redo }
//       a result has come in. state 'part': something is missing, and what builds on it waits until take. The rest goes to store.mark()
//   halts(before, after) → [ids]   jobs to stop when a goal goes from one state to another, for undo
//   print(out)                     a hash of what others can go by: the table, or else the words, or else the files
//
// step.base is the print of the result, or of the answer, that those behind it have worked with.
const { createHash } = require('node:crypto');
const { refine, price, said: stands, binds, hands } = require('./plan');
const { place } = require('./lay');
const { isDay, today, add, between } = require('./when');
const { tidy } = require('./sums');
const { result, stepOf, factOf, over, straighten, line, KEY, LIMITS } = require('./store');

const BY_ITSELF = 0.1; // dollars: doing it again for less than that needs no question
const MOST = 50; // dollars, the highest limit that can be set
const TYPES = ['text', 'day', 'money', 'number'];

const flat = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, '');
const hash = (s) => (s ? createHash('sha1').update(s).digest('base64url').slice(0, 16) : '');
function print(out) {
  if (!out) return '';
  if (typeof out === 'string') return hash(flat(out));
  if (out.table?.rows?.length) return hash(JSON.stringify([...out.table.rows.map((r) => (r.cells || r).map(flat))]));
  return hash(flat(out.text) || flat(out.line) || (out.files || []).join('|'));
}
const same = (a, b) => flat(a) === flat(b);
const no = (why) => { throw Object.assign(new Error(why), { refused: true }); };

/** The working copy of a goal: its steps may be changed here. */
const copied = (goal) => ({ ...goal, due: goal.due && { ...goal.due }, names: [...goal.names], facts: goal.facts.map((f) => ({ ...f })), steps: goal.steps.map((s) => ({ ...s, needs: [...s.needs], uses: [...s.uses] })) });
const followers = (goal, id) => goal.steps.filter((s) => s.needs.includes(id));

/** What it goes by is another now. `what` says what has changed, `did` collects what follows. */
function touch(goal, s, what, did) {
  if (s.state === 'skipped') return;
  if (s.who === 'you') {
    if (s.state === 'done') { s.look = what; did.look.add(s.id); } else did.open.add(s.id);
  } else if (s.who === 'decide') {
    // Options that the plan itself had hold as before. The others came from results, which are looked at anew.
    if (!s.needs.length && s.options.length) return void (over(s) || did.open.add(s.id));
    if (over(s) || s.options.length) Object.assign(s, { state: 'open', options: [], pick: 0, answer: '', assumed: false, tries: 0, why: '' });
    did.open.add(s.id);
  } else if (s.state === 'done' || s.state === 'stale') {
    Object.assign(s, { state: 'stale', redo: false, tries: 0, why: what });
    did.stale.add(s.id);
  } else {
    if (s.state === 'going') did.halt.add(s.id);
    // What the user has stopped stays stopped, and a result that wants a word is worked on anew with the new value.
    if (s.state === 'held' && s.why !== 'press') return;
    if (s.state !== 'open') Object.assign(s, { state: again(s), redo: again(s) === 'stale', tries: 0, why: '', hold: 0 });
    did.open.add(s.id);
  }
}
/** Which state a step goes back to: one that others have worked with is done again, any other is simply done. */
const again = (s) => (s.out && s.base ? 'stale' : 'open');

/** A result, or an answer, is accepted: those that worked with another one before are no longer right. */
function accept(goal, s, now, did) {
  const before = s.base;
  s.base = now;
  if (before && before !== now) for (const f of followers(goal, s.id)) if (f.state !== 'open' || f.who === 'decide') touch(goal, f, s.title, did);
}

/** Little is done again by itself, for more there is a question. */
function redone(goal, did, guess) {
  const stale = goal.steps.filter((s) => s.state === 'stale' && !s.redo), usd = Math.round(stale.reduce((n, s) => n + price(s, guess), 0) * 1e4) / 1e4;
  const held = goal.steps.reduce((n, s) => n + (s.state === 'going' ? s.hold : 0), 0), fits = stale.length > 0 && usd <= BY_ITSELF && goal.spent + held + usd <= goal.limit;
  if (fits) for (const s of stale) s.redo = true;
  Object.assign(did, { usd, redo: fits, asks: did.stale.size > 0 && !fits });
}
const collector = () => ({ set: new Set(), stale: new Set(), open: new Set(), halt: new Set(), added: new Set(), dropped: new Set(), look: new Set(), refused: [] });

const OPS = {
  set(g, op, did, lie) {
    const name = String(op.key ?? '').trim(), key = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 31);
    let value = line(op.value, 300);
    if (key === 'due') return OPS.due(g, { ...op, day: value }, did, lie);
    const f = factOf(g, name) || g.facts.find((x) => same(x.label, name)) || factOf(g, key);
    // “2k” and “a thousand euros” are kept as figures, or no price could be held against them.
    if (value && (f?.type || op.type) === 'money') value = tidy(value, f?.value) || no('sum');
    if (!f) {
      if (!KEY.test(key) || !value) no('empty');
      if (g.facts.length >= LIMITS.FACTS) no('full');
      g.facts.push({ key, label: line(op.label, 60) || name.replace(/_/g, ' '), value, type: TYPES.includes(op.type) ? op.type : 'text', from: op.from === 'guess' || op.from === 'calendar' ? op.from : 'said' });
      return void did.set.add(key);
    }
    const old = f.value;
    if (!value && !g.steps.some((s) => s.uses.includes(f.key) || s.check?.max === f.key)) g.facts = g.facts.filter((x) => x !== f);
    Object.assign(f, { value, from: op.from === 'guess' || op.from === 'calendar' ? op.from : 'said', ...(op.label && { label: line(op.label, 60) }), ...(TYPES.includes(op.type) && { type: op.type }) });
    if (same(old, value)) return; // a guess that was right changes nothing
    did.set.add(f.key);
    for (const s of g.steps) if (s.uses.includes(f.key)) touch(g, s, f.label, did);
  },
  due(g, op, did, { now }) {
    const day = String(op.day ?? '');
    if (day && !isDay(day)) no('wrong');
    if (day && day < today(now)) no('past');
    const old = g.due, sure = op.sure !== false, stays = old?.last ? between(old.day, old.last) : 0, last = isDay(String(op.last ?? '')) && op.last > day ? op.last : stays && !op.last ? add(day, stays) : '';
    g.due = day ? { day, ...(last && { last }), sure, from: ['calendar', 'guess'].includes(op.from) ? op.from : 'said', is: line(op.is, 40) || old?.is || '', event: typeof op.event === 'string' ? op.event : op.from === 'calendar' ? old?.event || '' : '' } : null;
    if (last && last !== (old?.last || '')) { // how many nights that is follows by itself
      did.set.add('due');
      if (factOf(g, 'nights')) OPS.set(g, { key: 'nights', value: String(between(day, last)) }, did);
    }
    if ((old?.day || '') === day) return;
    did.set.add('due');
    for (const s of g.steps) if (s.uses.includes('due')) touch(g, s, g.due?.is || old?.is || 'day', did);
  },
  add(g, op, did, { tools, names }) {
    if (g.steps.length >= LIMITS.STEPS) no('full');
    // Never the name of one that was just dropped: its job may still be on its way.
    const id = `s${Math.max(0, ...[...names.taken].map((x) => Number(/^s(\d+)$/.exec(x)?.[1]) || 0)) + 1}`, raw = op.step && typeof op.step === 'object' ? op.step : no('wrong');
    // Several new steps may build on one another by the names that they came with.
    const { step } = refine({ ...raw, needs: (raw.needs || []).map((x) => names.given.get(String(x)) || x) }, { goal: g, tools, id });
    if (!step) no('empty');
    names.taken.add(id);
    if (raw.id) names.given.set(String(raw.id), id);
    g.steps.push({ ...step, day: isDay(raw.day || '') ? raw.day : '', fixed: raw.fixed === true && isDay(raw.day || '') });
    did.added.add(id);
  },
  drop(g, op, did) {
    const s = the(g, op);
    if (g.steps.length === 1) no('last');
    if (s.state === 'going') did.halt.add(s.id);
    g.steps = g.steps.filter((x) => x !== s);
    for (const f of g.steps) {
      if (!f.needs.includes(s.id)) continue;
      f.needs = [...new Set([...f.needs.filter((x) => x !== s.id), ...s.needs])];
      f.what = f.what.replaceAll(`{${s.id}}`, s.answer || s.title);
    }
    did.dropped.add(s.id);
    // A question that only this step hung on is no longer one.
    for (const n of s.needs) {
      const d = stepOf(g, n);
      if (d?.who === 'decide' && !over(d) && !followers(g, n).length && g.steps.length > 1) OPS.drop(g, { step: n }, did);
    }
  },
  edit(g, op, did, { tools }) {
    const s = the(g, op), title = line(op.title, 120), said = typeof op.what === 'string' && op.what.trim() ? op.what : '';
    if (!title && !said && !op.check && !(op.minutes > 0)) no('empty');
    if (op.minutes > 0) s.minutes = Math.min(1440, Math.round(op.minutes));
    if (title) s.title = title;
    if (!said && !op.check && !(title && s.who === 'bob' && binds(title))) return void (title && s.state === 'open' && did.open.add(s.id));
    const { step } = refine({ ...s, what: said || s.what, uses: said ? [] : s.uses, check: op.check ? { ...s.check, ...op.check } : s.check, needs: s.needs }, { goal: g, tools, id: s.id });
    const differs = !same(step.what, s.what) || JSON.stringify(step.check) !== JSON.stringify(s.check) || step.who !== s.who;
    if (step.who !== s.who) { theirs(s, did); s.who = step.who; }
    Object.assign(s, { what: step.what, check: step.check, uses: step.uses, needs: step.needs, make: step.who === 'bob' ? s.make : '' });
    if (differs) touch(g, s, s.title, did);
  },
  move(g, op, did, { now }) {
    const s = the(g, op), day = String(op.day ?? '');
    if (over(s)) no('over');
    if (!day) return void Object.assign(s, { day: '', fixed: false });
    if (!isDay(day)) no('wrong');
    if (day < today(now)) no('past');
    Object.assign(s, { day, fixed: true });
  },
  give(g, op, did, lie) {
    const s = the(g, op);
    if (s.who === 'decide') { // “You decide” is an answer
      if (op.who !== 'bob') no('answer');
      return OPS.answer(g, { step: s.id, assumed: true }, did, lie);
    }
    if (op.who !== 'bob' && op.who !== 'you') no('wrong');
    if (s.who === op.who) return;
    if (over(s)) no('over');
    if (op.who === 'bob') {
      if (binds(s.title) || binds(s.what)) no('binds');
      if (hands(s.title)) no('hands');
      Object.assign(s, { who: 'bob', make: 'text', what: s.what || s.title, check: { say: s.title, count: 0, fields: [], max: '' }, state: 'open', tries: 0, day: '', fixed: false, look: '' });
    } else {
      theirs(s, did);
      Object.assign(s, { who: 'you', make: '', check: null, day: '', fixed: false, minutes: Math.max(15, s.minutes) });
    }
    did.open.add(s.id);
  },
  tick(g, op, did, lie) {
    const s = the(g, op);
    if (op.on !== false) {
      if (s.who === 'decide') return over(s) ? undefined : OPS.answer(g, { step: s.id }, did, lie);
      if (s.state === 'part') return OPS.take(g, op, did);
      theirs(s, did, 'done');
      Object.assign(s, { look: '', at: lie.now });
      if (s.who === 'you') {
        const { skip, ask } = settledBy(g, s.id);
        for (const id of skip) theirs(stepOf(g, id), did, 'skipped');
        if (ask) did.which = ask;
      }
    } else if (s.who === 'bob' && s.out) OPS.again(g, op, did);
    else if (s.state !== 'open') Object.assign(s, { state: 'open', look: '', why: '', tries: 0, redo: false, ...(s.who === 'decide' && { answer: '', assumed: false }) });
  },
  skip(g, op, did) {
    const s = the(g, op);
    if (op.on === false) return s.state === 'skipped' ? void Object.assign(s, { state: 'open', why: '', tries: 0 }) : undefined;
    if (s.state === 'done') no('over');
    theirs(s, did, 'skipped');
  },
  answer(g, op, did, { now }) {
    const s = the(g, op), text = line(op.text, 200);
    if (s.who !== 'decide') no('wrong');
    let pick = Number.isInteger(op.pick) ? op.pick : text ? s.options.findIndex((o) => same(o.label, text)) : s.options.length ? s.pick : -1;
    if (pick >= s.options.length) pick = -1;
    const answer = pick >= 0 ? s.options[pick].label : text;
    if (!answer) no('answer');
    Object.assign(s, { state: 'done', answer, pick: Math.max(0, pick), assumed: op.assumed === true, why: '', look: '', at: now });
    accept(g, s, print(answer), did);
  },
  take(g, op, did) {
    const s = the(g, op);
    if (s.look) s.look = '';
    else if (s.state === 'stale') Object.assign(s, { state: 'done', redo: false, why: '' });
    else if (s.state === 'part') {
      Object.assign(s, { state: 'done', redo: false, why: '' });
      accept(g, s, s.out ? s.out.print || print(s.out) : '', did);
    } else if (!over(s)) no('no-result');
  },
  again(g, op, did) {
    const s = the(g, op);
    if (s.who === 'you') return OPS.tick(g, { ...op, on: false }, did, {});
    if (s.who === 'decide') Object.assign(s, { state: 'open', answer: '', assumed: false, tries: 0, why: '', ...(s.needs.length && { options: [], pick: 0 }) });
    else if (s.state !== 'going') Object.assign(s, { state: again(s), redo: again(s) === 'stale', tries: 0, why: '', hold: 0 });
    did.open.add(s.id);
  },
  limit(g, op, did) {
    const usd = Number(op.usd);
    if (!Number.isFinite(usd) || usd < 0.01 || usd > MOST) no('wrong');
    g.limit = Math.round(usd * 100) / 100;
    did.set.add('limit');
  },
  end(g, op, did) {
    for (const s of g.steps) if (!over(s)) theirs(s, did, s.state === 'part' || (s.state === 'stale' && s.out) ? 'done' : 'skipped');
    g.state = 'on'; // the store sees that nothing is left
    did.set.add('end');
  },
  name(g, op, did) {
    const title = line(op.title, 60);
    if (!title) no('empty');
    g.title = title;
    did.set.add('title');
  },
};
/** “I’ve booked the hotel”: nobody has to choose one any more, and nothing is looked up for the choice. */
function settledBy(goal, id) {
  const skip = [], out = (s) => over(s) || skip.includes(s.id), s = stepOf(goal, id), before = s.needs.map((n) => stepOf(goal, n)).filter((d) => d?.who === 'decide' && !over(d));
  const ask = before.find((d) => followers(goal, d.id).some((f) => f !== s && !over(f)))?.id || '';
  const leave = (x) => { skip.push(x.id); for (const n of x.needs) { const b = stepOf(goal, n); if (b && !out(b) && b.who !== 'you' && b.state !== 'part' && !b.out && followers(goal, n).every(out)) leave(b); } };
  for (const d of before) if (d.id !== ask && !out(d)) leave(d);
  return { skip, ask };
}
const the = (g, op) => stepOf(g, op.step) || no('gone');
/** The user has it in hand, or it is off: what Bob does for it stops. */
function theirs(s, did, state = 'open') {
  if (s.state === 'going') did.halt.add(s.id);
  Object.assign(s, { state, redo: false, hold: 0, why: '', tries: 0 });
}

function apply(goal, ops, lie) {
  const g = copied(goal), did = collector(), names = { taken: new Set(goal.steps.map((s) => s.id)), given: new Map() };
  for (const op of Array.isArray(ops) ? ops : [ops]) {
    const kept = copied(g), mark = structuredClone(did); // an op does all of what it says or nothing
    try {
      if (!Object.hasOwn(OPS, op?.op || '')) no('wrong');
      OPS[op.op](g, op, did, { ...lie, names });
    } catch (e) {
      if (!e.refused) throw e;
      Object.assign(g, kept);
      Object.assign(did, mark);
      did.refused.push({ op, why: e.message });
    }
  }
  straighten(g.steps);
  for (const s of g.steps) if (did.halt.has(s.id) && s.state === 'going') Object.assign(s, { state: again(s), redo: again(s) === 'stale', hold: 0 });
  redone(g, did, lie.guess);
  const { goal: laid, lay } = place(g, lie), was = new Map(goal.steps.map((s) => [s.id, s]));
  const moved = laid.steps.filter((s) => s.who !== 'bob' && !over(s) && was.get(s.id)?.day && !over(was.get(s.id)) && was.get(s.id).day !== s.day).map((s) => s.id), order = (set) => laid.steps.filter((s) => set.has(s.id)).map((s) => s.id);
  return { goal: laid, did: { set: [...did.set], moved, stale: order(did.stale), open: order(did.open), halt: [...did.halt], added: [...did.added], dropped: [...did.dropped], look: order(did.look), refused: did.refused, usd: did.usd, redo: did.redo, asks: did.asks, ...(did.which && !over(stepOf(laid, did.which)) && { which: did.which }), lay } };
}

function settle(goal, stepId, out, { state = 'done', why = '', guess } = {}) {
  const g = copied(goal), s = stepOf(g, stepId), did = collector(), got = result(out);
  if (!s) return { goal, stale: [], look: [], halt: [], usd: 0, redo: false };
  if (got) {
    got.print = print(got);
    // What stood there before is only what somebody has worked with, not a try that was not good enough.
    if (s.out && s.out.print === s.base) s.old = s.out;
    s.out = got;
  }
  Object.assign(s, { state, why: state === 'done' ? '' : line(why, 240), redo: false, hold: 0 });
  if (state === 'done' && got) accept(g, s, got.print, did);
  for (const f of g.steps) if (did.halt.has(f.id) && f.state === 'going') Object.assign(f, { state: again(f), redo: again(f) === 'stale', hold: 0 });
  redone(g, did, guess);
  const order = (set) => g.steps.filter((x) => set.has(x.id)).map((x) => x.id);
  return { goal: g, stale: order(did.stale), look: order(did.look), halt: [...did.halt], usd: did.usd, redo: did.redo };
}

const halts = (before, after) => (before?.steps || []).filter((s) => s.state === 'going' && stepOf(after, s.id)?.state !== 'going').map((s) => s.id);

// --- what the model reads ---------------------------------------------------------------------------------------------------------------------
function asked(goal, said, now) {
  return { today: `${today(now)}`, said: line(said, 500), goal: { title: goal.title, ...(goal.due && { due: goal.due.day }), facts: goal.facts.map(({ key, label, value, type }) => ({ key, label, value, type })),
    steps: goal.steps.map((s) => ({ id: s.id, title: s.title, who: s.who, ...(s.day && !over(s) && { day: s.day }), state: s.state, ...(s.uses.length && { uses: s.uses }), ...(s.needs.length && { needs: s.needs }), ...(s.answer && { answer: s.answer }) })) } };
}
const MODEL = ['set', 'due', 'name', 'add', 'edit', 'drop', 'move', 'give', 'tick', 'again', 'answer', 'end']; // never the limit
/** @param said their words: a value that does not stand in them is a guess */
function read(json, goal, { said = '' } = {}) {
  if (json?.other === true) return { other: true };
  if (typeof json?.ask === 'string' && json.ask.trim()) return { ask: line(json.ask, 160) };
  const raw = Array.isArray(json?.ops) ? json.ops.filter((o) => o && MODEL.includes(o.op)).slice(0, 12) : [];
  if (!raw.length) return { wrong: 'no change that can be made' };
  const ids = new Map(goal.steps.flatMap((s) => [[s.id, s.id], [s.title.toLowerCase(), s.id]])), fresh = new Set(raw.filter((o) => o.op === 'add').map((o) => String(o.step?.id || ''))), ops = [];
  for (const o of raw) {
    if (o.op === 'add') {
      if (!o.step || typeof o.step !== 'object' || !line(o.step.title)) return { wrong: 'a new step without a title' };
      ops.push({ op: 'add', step: { ...o.step, needs: (Array.isArray(o.step.needs) ? o.step.needs : []).map(String).filter((n) => ids.has(n) || fresh.has(n)), day: '', fixed: false } });
    } else if (o.op === 'end') {
      ops.push({ op: 'end' });
    } else if (o.op === 'set' && o.key === 'due') {
      if (!isDay(String(o.value))) return { wrong: 'a day that is none' };
      ops.push({ op: 'due', day: o.value });
    } else if (o.op === 'set') {
      if (!KEY.test(String(o.key || '')) || !line(o.value)) return { wrong: 'a fact without a key or a value' };
      ops.push({ op: 'set', key: o.key, value: line(o.value, 300), ...(o.label && { label: line(o.label, 60) }), ...(TYPES.includes(o.type) && { type: o.type }), from: !said || stands(o.value, said) ? 'said' : 'guess' });
    } else if (o.op === 'due') {
      if (!isDay(String(o.day))) return { wrong: 'a day that is none' };
      ops.push({ op: 'due', day: o.day });
    } else if (o.op === 'name') {
      if (!line(o.title)) return { wrong: 'no title' };
      ops.push({ op: 'name', title: line(o.title, 60) });
    } else {
      const step = ids.get(String(o.step)) || ids.get(String(o.step).toLowerCase());
      if (!step) return { wrong: `there is no step ${line(o.step, 40)}` };
      const { title, what, check, minutes, day, who, on, text } = o;
      ops.push({ op: o.op, step, ...(o.op === 'edit' ? { ...(title && { title }), ...(what && { what }), ...(check && { check }), ...(minutes && { minutes: Number(minutes) }) } : o.op === 'move' ? { day: String(day || '') } : o.op === 'give' ? { who } : o.op === 'tick' ? { on: on !== false } : o.op === 'answer' ? { text } : {}) });
    }
  }
  return { ops };
}

module.exports = { apply, settle, settledBy, halts, asked, read, print, BY_ITSELF, OPS: Object.keys(OPS) };
