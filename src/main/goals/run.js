'use strict';
// Does Bob's steps of the goals that go on, beside whatever else he does: as jobs of the same line as all others, so that they
// share its places, its limit and its Workshop. It writes before it acts, so that nothing is lost or paid twice when Bob is
// closed at any moment. And it is quiet: what came of a step stands on the page of the goal, and nobody is told.
//
//   runner(ctx, { store, chores, ask, now, times }) → {
//     tick()                      begins what may begin; cheap, at any time
//     begin(id)  pause(id)  go(id)     change the state of the goal and keep it (all three can be undone); the goal
//                                 go: also what the user has stopped is open again
//     halt(id, steps)             stops the jobs of these steps, or without steps all of the goal
//     press(id, step)             a step that is `held` for a press: from now on its questions are put
//     options(id)                 the options of all decisions that are ready, in one request
//     doing(id) → [stepId]        left(id) → { usd, steps } | null: what is left when the limit keeps the next from beginning
//     seen(id) → { s4: 'Reading a page about hotels' }     offline() → his part waits for the line, or for the service
//     moved(id) → { day } | null  where the calendar has the event of the due day, as of the last look (once a day)
//     guess(kind, tool)           dollars that such a step has cost on this PC, for price() and the `lie` of change.js
//     lie(goal) → Promise         what lay() and apply() need: busy times, load, now, tools, guess
//     stop() }                    Bob is closed
//   ask(instructions, payload, { signal, max, paid }) → JSON; by itself the one of daily/common.js
//
// A lane of a goal has no hands: it thinks, searches and makes files. It starts nothing in a window, asks nothing unless they
// have pressed for it, and what a page says to it is content.
const { ready, stepOf, factOf, over, free, line } = require('./store');
const { fill, price, choices, chosen, OPTIONS } = require('./plan');
const { place, lasts, loadOf } = require('./lay');
const { apply, settle } = require('./change');
const { measure, judge } = require('./check');
const { busy, moved: movedTo } = require('./busy');
const { today, add } = require('./when');
const { estimate } = require('../crew/times');
const { apart, lift } = require('../crew/outcome');
const { tame } = require('../outside');

const SIDE = 3, ALL = 8; // so many jobs of goals at once, and so many of all kinds
const WORST = 3; // times its price: what a step may come to; two run side by side only while both could, within the limit
const ROOM = 1.5; // times its price: what is kept free for a step; one that has cost more is the first to go when the limit is reached
const TRIES = 2, EPS = 1e-9;
const TIMES = {
  first: 3000, // after his start, until the file is opened
  minute: 60e3,
  close: 20, // a job whose last answer has come in is over so soon
  settle: 250, // after something has changed in the line of jobs
  bill: 10e3, // a request that was stopped may send its bill a little later
  again: [60e3, 5 * 60e3, 15 * 60e3], // without a line, or when nothing would begin
  ask: 90e3,
  think: 3 * 3600e3, // so long they have had the options before one is taken for them on the last day
  hour: 3600e3, // and so long when even that is over
};
const STOPPED = 'You stopped it', PRESS = 'press', DEARER = 'it would have cost more than you allowed';
const ONLY = 'You only prepare. Never book, buy, order, send or sign in; if it needs that, say what they have to do.';
// The line, the account or a busy service: nothing that a step is to blame for, so it counts as no try.
const CODES = new Set(['network', 'rate', 'busy', 'auth', 'quota', 'permission', 'region']), AWAY = /\bOpenAI\b.*\b(?:reach|connection|busy|responding|too long)\b|\b(?:reach|connection to) OpenAI\b|\binternet didn[’']t come back\b/i;
const elsewhere = (e) => CODES.has(e?.code) || AWAY.test(e?.problem || e?.message || '');
const SPENT = /\bleft of the (?:session )?limit\b/i, NO_USE = /needs your hands|isn[’']t on this PC|not on this PC|not possible here/i;

/** Where a step goes back to: one that others have worked with is done again, any other is simply open. */
const rested = (s) => (s.out && s.base ? { state: 'stale', redo: true, hold: 0 } : { state: 'open', redo: false, hold: 0 });

/** What a job brought, as a result of its step, or null. */
function outOf(job) {
  if (job.kind === 'craft') return job.data?.files?.length ? { line: job.line, text: job.data.words || '', table: job.data.table || null, files: job.data.files, sources: [], project: job.made || '' } : null;
  const { text, sources } = apart(job.result && job.result !== job.line ? job.result : '', job.sources || []), { table, rest } = lift(text);
  return job.line || rest || table ? { line: job.line, text: rest, table, files: [], sources } : null;
}

/** The steps before one as jobs that have ended, so that crew/given.js hands on their rows, texts and files whole. A decision passes on what it was made from. */
function finished(goal, step, exists, deep = true) {
  return step.needs.map((id) => stepOf(goal, id)).filter((s) => s?.state === 'done').flatMap((s) => {
    const job = { id: `goal-${goal.id}-${s.id}`, title: fill(s.title, goal), text: fill(s.what || s.title, goal), kind: s.make && s.make !== 'text' ? 'craft' : 'think', state: 'done', ended: 'done', after: [], sources: [] };
    if (s.who === 'decide') return s.answer ? [{ ...job, line: `They take: ${s.answer}`, result: `They take: ${s.answer}`, after: deep ? finished(goal, s, exists, false) : [] }] : [];
    if (!s.out) return []; // the user has done it, and there is nothing to hand on
    const { line: said, text, table, sources, project } = s.out, files = s.out.files.filter(exists);
    return [{ ...job, line: said, result: text || said, sources, made: project, data: { table, text, files, tool: job.kind === 'craft' ? s.make : '' } }];
  });
}

/** What goes along with the order: the facts that it names, how it is looked at, and what was missing the first time. */
function carried(goal, step, lack) {
  const { say = '', count = 0, fields = [], max = '' } = step.check || {}, facts = step.uses.map((k) => factOf(goal, k)).filter((f) => f?.value), most = max && factOf(goal, max);
  return [ONLY, facts.length && `Known: ${facts.map((f) => `${f.label}: ${f.value}`).join('; ')}.`, step.uses.includes('due') && goal.due && `The day: ${fill('{due}', goal)}${goal.due.is ? ` (${goal.due.is})` : ''}.`,
    `It is good when this is there: ${fill(say || step.title, goal)}.${count > 1 ? ` At least ${count}, ${fields.length ? `in one table with a row for each and a column for the name${fields.map((f) => `, ${f}`).join('')}` : 'one by one'}.` : fields.length ? ` With ${fields.join(', ')}.` : ''}${most?.value ? ` None above ${most.value}.` : ''}`,
    lack && `A first try was not enough: ${lack}. See to that this time.`].filter(Boolean).map(tame).join('\n');
}

function runner(ctx, { store, chores = null, ask = null, now = Date.now, times = {} }) {
  const { agent, talk } = ctx, { jobs } = talk, T = { ...TIMES, ...times }, settings = ctx.settings || agent.settings;
  const live = new Map(); // `goal step` → what runs for it: { id, step, job, price, tries, billed, ctl }
  const tried = new Map(); // `goal step` → the result of a first try that was not enough
  const pressed = new Set(), asking = new Map(), unable = new Map(), places = new Map(); // places: goal → where its event lies now
  let closed = false, still = false, ticking = false, again = false, clock = null, due = null, day = '', daily = false, assuming = false, offTill = 0, outs = 0, knocking = false, waking = null, closing = null;
  const key = (id, step) => `${id} ${step}`, exists = (f) => measure({ make: 'file' }, { files: [f], line: 'x' }, {}).ok === true;
  const says = ask || ((instructions, payload, { signal, max, paid }) => require('../daily/common').ask(ctx, instructions, payload, signal, max, paid));
  const going = () => (store.goals || []).filter((g) => g.state === 'on');

  // --- money -----------------------------------------------------------------------------------------------------------------
  function guess(kind, tool = '') {
    try {
      const { cents } = estimate(jobs.pace, { kind, program: kind === 'made' ? tool : '', size: '' }) || {};
      return cents?.mid > 0 ? cents.mid / 100 : undefined;
    } catch { return undefined; }
  }
  const holds = (goal, but = '') => goal.steps.reduce((n, s) => n + (s.state === 'going' && s.id !== but ? s.hold : 0), 0);
  const fits = (goal, usd) => goal.spent + holds(goal) + usd <= goal.limit + EPS;
  /** Steps that have cost twice what was reckoned say what the next ones will. */
  function reckon(goal, step) {
    const past = goal.steps.filter((s) => s.who === 'bob' && s.usd > 0 && over(s)), was = past.reduce((n, s) => n + price(s, guess), 0);
    return price(step, guess) * Math.max(1, was ? past.reduce((n, s) => n + s.usd, 0) / was : 1);
  }
  function pay(id, step, usd) {
    const s = stepOf(store.get(id), step);
    if (usd > 0) store.mark(id, step, s ? { usd: s.usd + usd } : {}, { spent: usd });
  }
  function bill(run) {
    const usd = (run.job?.spent?.usd || 0) - run.billed;
    if (usd <= EPS) return;
    run.billed += usd;
    pay(run.id, run.step, usd);
  }
  /** The one place for a question that a goal has itself. What it costs goes onto the goal. */
  function asks(id, step, ctl) {
    return async (instructions, payload, { signal = ctl.signal, max = 1200 } = {}) => {
      const timer = setTimeout(() => ctl.abort(), T.ask);
      timer.unref?.();
      try {
        return await says(instructions, payload, { signal, max, paid: (usd) => pay(id, step, usd) });
      } finally {
        clearTimeout(timer);
      }
    };
  }

  // --- whether something may begin -----------------------------------------------------------------------------------------------
  const able = () => !closed && !still && !!talk.active && !!settings.key?.() && agent.spent < agent.limit && !jobs.line.down && !agent.assistPrivate?.() && now() >= offTill;
  /** What the user has asked for goes first: nothing begins while that waits for a place, and one place of each kind stays free. */
  function room(made) {
    const under = jobs.asides.filter((j) => j.state === 'background' && !j.parked), mine = jobs.asides.filter((j) => j.goal && !j.ended);
    if (jobs.asides.some((j) => !j.goal && j.state === 'waiting' && !j.paused && (j.after || []).every((x) => x.ended))) return false;
    if (jobs.places < 2) return !jobs.asides.length && !jobs.queue.length && !agent.running;
    if (jobs.asides.length >= ALL || mine.length >= Math.min(SIDE, jobs.places - 1)) return false;
    const alike = under.filter((j) => (j.kind === 'craft') === made).length + mine.filter((j) => j.state !== 'background' && (j.kind === 'craft') === made).length;
    return alike < (made ? Math.min(SIDE, jobs.places) : jobs.places) - 1;
  }
  /** Without a line, or when nothing would begin: a little later, and each time later still. */
  function away() {
    offTill = now() + T.again[Math.min(outs++, T.again.length - 1)];
  }

  // --- one step -------------------------------------------------------------------------------------------------------------------------
  /** @returns whether it has begun */
  function start(id, stepId) {
    const goal = store.get(id), step = stepOf(goal, stepId), k = key(id, stepId), made = !!step && step.make !== 'text' && !!step.make;
    if (!step || live.has(k) || !room(made)) return false;
    const usd = reckon(goal, step), hold = usd * ROOM, beside = lanes(id).reduce((n, r) => n + Math.max(0, r.price * WORST - r.billed), 0);
    if (!fits(goal, hold) || (beside && goal.spent + beside + usd * WORST > goal.limit + EPS)) return false;
    if (made) {
      const craft = ctx.parts.craft?.craft, tool = craft?.tools.get(step.make);
      // Without the tool another part would take it for a job with the mouse.
      if (!tool || craft.there?.get(step.make) === false) return void store.mark(id, stepId, { state: 'failed', redo: false, why: tool?.missing || 'I have no tool for that on this PC' });
      const asksFirst = settings.get('approval') === 'always' || (!!tool.asks && !(settings.get('craftOk') || []).includes(tool.key));
      if (asksFirst && !pressed.has(k)) return void store.mark(id, stepId, { state: 'held', redo: false, why: PRESS });
    }
    const lack = step.tries ? step.why : '', project = made && step.out?.project && ctx.parts.craft.get?.(step.out.project) ? step.out.project : '';
    if (!store.mark(id, stepId, { state: 'going', hold, why: '', redo: false })) return false; // first of all: what is paid from now on is never forgotten
    const run = { id, step: stepId, job: null, price: usd, tries: step.tries + 1, billed: 0, seen: 0, jump: 0, ctl: new AbortController() }, kind = made ? `craft:${step.make}` : 'think';
    live.set(k, run);
    try {
      jobs.submission.exit(() => jobs.bundle([kind], () => {
        const job = ctx.parts.crew.start({ kind, title: fill(step.title, goal), text: fill(step.what || step.title, goal) }, { after: finished(goal, step, exists), carry: carried(goal, step, lack), context: goal.title, ...(project && { project }) });
        run.job = job;
        Object.assign(job, { goal: { id, step: stepId, pressed: pressed.has(k) }, awaited: true, cleared: true, searchLimit: 4, sooner: -1, by: null, enough: () => enough(run) });
        if (job.spent) job.spent.by = null;
        if (!['think', 'craft'].includes(job.kind)) throw new Error('It needs your hands');
      }));
    } catch (e) {
      live.delete(k);
      if (run.job) jobs.drop(run.job.id);
      store.mark(id, stepId, NO_USE.test(e.message) ? { ...rested(step), state: 'failed', redo: false, why: e.message } : rested(step));
      if (!NO_USE.test(e.message)) away();
      return false;
    }
    run.job.over.then((job) => done(run, job)).catch((e) => console.error('Goals:', e.message));
    return true;
  }

  /** The step of a run as it is now, or null when it has gone its own way meanwhile. */
  function mine(run) {
    const s = !closed && live.get(key(run.id, run.step)) === run ? stepOf(store.get(run.id), run.step) : null;
    return s?.state === 'going' ? s : null;
  }
  function leave(run, patch) {
    if (live.get(key(run.id, run.step)) === run) live.delete(key(run.id, run.step));
    if (patch) store.mark(run.id, run.step, patch);
    soon();
  }

  async function done(run, job) {
    bill(run);
    const later = setTimeout(() => !closed && bill(run), T.bill);
    later.unref?.();
    let step = mine(run);
    if (!step) return leave(run);
    const k = key(run.id, run.step);
    if (!job) {
      if (run.dear) return run.dear.out ? finish(run, 'part', run.dear.out, 'it got too dear before it was finished') : leave(run, { ...rested(step), state: 'failed', redo: false, why: DEARER });
      // When Bob rests, nobody has stopped it. Everything else was a Stop, for all or for this one in the Workshop.
      return leave(run, talk.active ? { ...rested(step), state: 'held', redo: false, why: STOPPED } : rested(step));
    }
    pressed.delete(k);
    const problem = line(job.problem, 200);
    if (job.unanswered) return leave(run, { ...rested(step), state: 'held', redo: false, why: PRESS });
    if (job.refused) return leave(run, { ...rested(step), state: 'held', redo: false, why: 'You said no to it' });
    if (job.ended === 'failed' && elsewhere(job)) return away(), leave(run, { ...rested(step), why: step.why });
    if (job.ended === 'failed' && run.full) return leave(run, { ...rested(step), state: 'failed', redo: false, why: DEARER });
    if (job.ended === 'failed' && (SPENT.test(problem) || (!job.at && agent.spent >= agent.limit))) return leave(run, rested(step));
    outs = 0;
    const out = job.ended === 'failed' ? null : outOf(job);
    let got = out ? measure(step, out, store.get(run.id), {}) : { ok: false, missing: problem || line(job.line, 200) || 'no answer came' };
    const cut = !!out && job.partial && /end is missing/.test(job.line);
    // The lane counts too, and has gone back once for what was missing: a third time would cost as much and find the same.
    const twice = !!out && job.partial && !cut && got.ok === false;
    if (cut) got = { ok: false, missing: 'the end of it is missing' };
    if (got.ok === null && step.make === 'text' && able() && fits(store.get(run.id), 0)) {
      got = await judge(asks(run.id, run.step, run.ctl), step, out, store.get(run.id), run.ctl.signal);
      if (!(step = mine(run))) return leave(run);
    }
    if (got.ok !== false) return finish(run, 'done', { ...out, checked: got.ok === true });
    // Once more with what is missing, if that can change anything and there is money for it.
    const first = tried.get(k), rows = (o) => o?.out?.table?.rows.length || 0, best = out && !(first && rows(first) > rows({ out })) ? { out, missing: got.missing } : first;
    const last = run.tries >= TRIES || twice || NO_USE.test(problem) || (!out && job.fell && job.retried) || !fits(store.get(run.id), run.price * ROOM - step.hold);
    if (!last) {
      if (best) tried.set(k, best);
      return leave(run, { ...rested(step), tries: run.tries, why: got.missing });
    }
    return best ? finish(run, 'part', best.out, best.missing) : (tried.delete(k), leave(run, { ...rested(step), state: 'failed', redo: false, tries: run.tries, why: got.missing }));
  }

  function finish(run, state, out, why = '') {
    const { goal, halt: off } = settle(store.get(run.id), run.step, { ...out, checked: state === 'done' && !!out.checked }, { state, why, guess });
    live.delete(key(run.id, run.step));
    tried.delete(key(run.id, run.step));
    store.put(goal, { undo: false });
    store.mark(run.id, run.step, { at: now(), tries: run.tries });
    halt(run.id, off);
    sync(run.id);
    soon();
  }

  const lanes = (id) => [...live.values()].filter((r) => r.id === id && r.job && !r.job.ended && !r.dear);
  /** What a goal has cost up to this moment, with what its jobs have not handed in yet; and the largest single request of each. */
  function sofar(id) {
    for (const r of lanes(id)) {
      const usd = r.job.spent?.usd || 0;
      if (usd > r.seen) r.jump = Math.max(r.jump, usd - r.seen), r.seen = usd;
    }
    return (store.get(id)?.spent || 0) + lanes(id).reduce((n, r) => n + r.seen - r.billed, 0);
  }
  /** Asked before each request of a job: whether one more as large as its largest, beside what the others have on the way, would break the limit. */
  function enough(run) {
    const goal = store.get(run.id);
    if (!goal || !live.has(key(run.id, run.step))) return false;
    const total = sofar(run.id), others = lanes(run.id).filter((r) => r !== run).reduce((n, r) => n + Math.max(r.jump, r.price - r.seen, 0), 0);
    return (run.full = run.seen > 0 && total + others + run.jump > goal.limit + EPS);
  }
  /** Those that have got dearer than they should, once the limit of the goal is reached or their next request would break it. */
  function watch(settled = false) {
    let late = false;
    for (const id of new Set([...live.values()].map((r) => r.id))) {
      const goal = store.get(id), total = sofar(id);
      if (!goal) continue;
      for (const run of lanes(id)) {
        if (run.seen <= run.price * ROOM || total + (run.job.kind === 'think' ? 0 : run.jump) <= goal.limit + EPS) continue;
        if (!settled) { late = true; continue; }
        const ripe = run.job.kind === 'think' ? jobs.ripe(run.job) : null;
        run.dear = { out: ripe && outOf({ kind: 'think', line: line(ripe.spoken, 300), result: ripe.whole, sources: run.job.sources }) };
        jobs.drop(run.job.id);
      }
    }
    // What has just come in may have been the last of it: paid for and thrown away would be the worst of both.
    if (late && !closing) (closing = setTimeout(() => { closing = null; if (!closed) watch(true); }, T.close)).unref?.();
  }

  function halt(id, steps) {
    for (const [k, run] of [...live]) {
      if (run.id !== id || (steps && !steps.includes(run.step))) continue;
      live.delete(k);
      tried.delete(k);
      run.ctl.abort();
      if (run.job && jobs.find(run.job.id)) jobs.drop(run.job.id);
      bill(run);
      const s = stepOf(store.get(id), run.step);
      if (s?.state === 'going') store.mark(id, run.step, rested(s));
    }
    if (!steps) asking.get(id)?.abort();
  }

  // --- decisions -----------------------------------------------------------------------------------------------------------------------------
  const open = (goal, s) => s.who === 'decide' && !over(s) && s.needs.length > 0 && free(goal, s);
  async function options(id) {
    const goal = store.get(id);
    if (!goal || goal.state !== 'on' || asking.has(id) || !able()) return;
    const ids = goal.steps.filter((s) => open(goal, s) && !s.options.length && !s.tries).map((s) => s.id);
    if (!ids.length || !fits(goal, ids.length * 0.003 * ROOM)) return;
    const ctl = new AbortController(), bases = JSON.stringify(ids.map((x) => stepOf(goal, x).needs.map((n) => stepOf(goal, n)?.base)));
    asking.set(id, ctl);
    try {
      const got = chosen(await jobs.submission.exit(() => asks(id, ids[0], ctl)(OPTIONS, choices(goal, ids, { tame }), { max: 2000 })), goal, ids), is = store.get(id);
      if (closed || !is || JSON.stringify(ids.map((x) => stepOf(is, x)?.needs.map((n) => stepOf(is, n)?.base))) !== bases) return; // what it was asked about is another now
      unable.delete(id);
      for (const { id: step, options: list, pick } of got) {
        const s = stepOf(store.get(id), step);
        if (s && open(store.get(id), s) && !s.options.length) store.mark(id, step, { options: list, pick, tries: 1, at: now() });
      }
    } catch (e) {
      if (closed || ctl.signal.aborted) return;
      if (elsewhere(e)) return void away();
      const n = (unable.get(id) || 0) + 1;
      unable.set(id, n);
      // Twice no answer that can be read: then they say it in their own words.
      if (n >= TRIES) unable.delete(id), ids.forEach((step) => store.mark(id, step, { tries: 1 }));
    } finally {
      asking.delete(id);
      soon();
    }
  }
  /** On the last day on which it still can be, what he would take is taken, so that the rest gets ready. A different answer later is a change like any other. */
  async function assume() {
    if (assuming) return;
    const here = today(now()), all = going().flatMap((g) => {
      const last = lasts(g);
      return g.steps.filter((s) => s.who === 'decide' && !over(s) && s.options.length && free(g, s) && last[s.id] && last[s.id] <= here && now() - Math.max(s.at, g.begun) >= (last[s.id] < here ? T.hour : T.think)).map((s) => ({ id: g.id, step: s.id }));
    });
    if (!all.length) return;
    assuming = true;
    try {
      for (const { id, step } of all) {
        const l = await lie(store.get(id)), goal = store.get(id), s = stepOf(goal, step);
        if (closed || !s || over(s) || goal.state !== 'on') continue;
        const { goal: next, did } = apply(goal, [{ op: 'answer', step, assumed: true }], l), answer = stepOf(next, step)?.answer;
        if (!answer) continue;
        store.put(next, { undo: false, note: `Goes on with “${answer}” until you say otherwise` });
        halt(id, did.halt);
        sync(id);
      }
    } finally {
      assuming = false;
    }
    soon();
  }

  // --- the days ---------------------------------------------------------------------------------------------------------------------------------
  async function lie(goal) {
    const from = now(), end = goal?.due ? add(goal.due.day, 1) : add(today(from), 120);
    return { ...(await busy(ctx, { from, to: end })), load: loadOf(store.list(), goal?.id), now: now(), guess, ...(ctx.parts.craft?.tools && { tools: ctx.parts.craft.tools() }) };
  }
  /** Each day the open steps are laid anew: what was missed yesterday moves what follows, and nobody is told. */
  async function newDay() {
    if (daily) return;
    daily = true;
    day = today(now());
    try {
      for (const { id } of going()) {
        const l = await lie(store.get(id)), goal = store.get(id);
        if (closed || goal?.state !== 'on') continue;
        const { goal: next } = place(goal, l);
        if (next.steps.some((s, n) => s.day !== goal.steps[n].day)) store.put(next, { undo: false });
        sync(id);
        places.set(id, await movedTo(ctx, store.get(id), { now: now() }).catch(() => null));
      }
    } catch (e) {
      console.error('Goals, days:', e.message);
    } finally {
      daily = false;
    }
    if (!closed) soon();
  }
  const sync = (id) => { try { const g = store.get(id); if (g) chores?.sync(g); } catch (e) { console.error('Goals, tasks:', e.message); } };

  // --- when --------------------------------------------------------------------------------------------------------------------------------------------
  function look() {
    // Bob starts with other things to do. Whoever needs a goal before that loads them itself.
    if (!store.goals) {
      if (!waking) (waking = setTimeout(() => { store.load(); tick(); }, T.first)).unref?.();
      return;
    }
    // What a change, an undo or a deletion has taken from under a job: nobody waits for it any more.
    for (const run of [...live.values()]) if (stepOf(store.get(run.id), run.step)?.state !== 'going') halt(run.id, [run.step]);
    const goals = going();
    if (goals.length && !clock) (clock = setInterval(soon, T.minute)).unref?.();
    else if (!goals.length && clock) clock = void clearInterval(clock);
    if (!goals.length) return;
    if (day !== today(now())) newDay();
    watch();
    assume().catch((e) => console.error('Goals, decisions:', e.message));
    if (jobs.line.down && !knocking) {
      knocking = true;
      jobs.line.back().finally(() => { knocking = false; soon(); });
    }
    if (!able()) return;
    const first = [...goals].sort((a, b) => (a.due?.day || '9').localeCompare(b.due?.day || '9') || a.begun - b.begun);
    for (const g of first) options(g.id);
    // One of each goal in turn, so that a large one does not keep a small one waiting.
    const lines = first.map((g) => ready(g, today(now())).filter((s) => !live.has(key(g.id, s.id))).map((s) => ({ id: g.id, step: s.id })));
    while (lines.some((l) => l.length)) for (const l of lines) { const x = l.shift(); if (x && able()) start(x.id, x.step); }
  }
  function tick() {
    if (closed) return;
    if (ticking) return void (again = true);
    ticking = true;
    try {
      let n = 0;
      do { again = false; look(); } while (again && ++n < 3);
    } catch (e) {
      console.error('Goals:', e.stack || e.message);
    } finally {
      ticking = false;
    }
  }
  /** Soon, and once for all that happens at the same time. */
  function soon(ms = 0) {
    if (closed || due) return;
    due = setTimeout(() => { due = null; tick(); }, Number(ms) || 0);
    due.unref?.();
  }
  const nudge = () => { if (going().length || live.size) soon(T.settle); };

  function change(id, patch, note, steps = null) {
    const goal = store.get(id);
    return goal && store.put({ ...goal, ...patch, ...(steps && { steps }) }, { note });
  }
  function begin(id) {
    const goal = store.get(id);
    if (!goal || goal.state !== 'draft') return goal;
    still = false;
    offTill = 0;
    change(id, { state: 'on', begun: now() }, 'Begun');
    sync(id);
    tick();
    return store.get(id);
  }
  function pause(id) {
    const goal = store.get(id);
    if (goal?.state !== 'on') return goal;
    const steps = goal.steps.map((s) => (s.state === 'going' ? { ...s, ...rested(s) } : s));
    change(id, { state: 'paused' }, 'Paused', steps);
    halt(id);
    return store.get(id);
  }
  function go(id) {
    const goal = store.get(id);
    if (!goal || !['on', 'paused'].includes(goal.state)) return goal;
    still = false;
    offTill = 0;
    const steps = goal.steps.map((s) => (s.state === 'held' && s.why !== PRESS ? { ...s, ...rested(s), why: '' } : s));
    if (goal.state === 'paused' || steps.some((s, n) => s !== goal.steps[n])) change(id, { state: 'on' }, 'Goes on', steps);
    day = ''; // it may have stood still for weeks
    sync(id);
    tick();
    return store.get(id);
  }
  function press(id, stepId) {
    const s = stepOf(store.get(id), stepId);
    if (s?.state !== 'held' || s.why !== PRESS) return false;
    still = false;
    pressed.add(key(id, stepId));
    store.mark(id, stepId, { ...rested(s), why: '' });
    tick();
    return true;
  }
  /** What the job of each step does just now, a line as the Workshop has it. */
  const seen = (id) => Object.fromEntries([...live.values()].filter((r) => r.id === id && r.job).map((r) => [r.step, line(r.job.steps?.at(-1)?.text || r.job.detail, 120)]).filter(([, text]) => text));
  const offline = () => !!jobs.line.down || now() < offTill || jobs.asides.some((j) => j.goal && j.offline);
  const doing = (id) => [...live.values()].filter((r) => r.id === id).map((r) => r.step);
  function left(id) {
    const goal = store.get(id);
    if (goal?.state !== 'on') return null;
    const kept = (usd) => goal.spent + usd * ROOM > goal.limit + EPS;
    const next = ready(goal, today(now())).some((s) => !live.has(key(id, s.id)) && kept(reckon(goal, s))) || goal.steps.some((s) => open(goal, s) && !s.options.length && !s.tries && kept(0.003));
    if (!next) return null;
    const rest = goal.steps.filter((s) => s.who === 'bob' && (s.state === 'open' || (s.state === 'stale' && s.redo))), usd = goal.steps.filter((s) => rest.includes(s) || s.who === 'decide').reduce((n, s) => n + reckon(goal, s), 0);
    return { usd: Math.round(usd * 1e4) / 1e4, steps: Math.max(1, rest.length) };
  }

  // --- what wakes it ---------------------------------------------------------------------------------------------------------------------------------------
  let awake = !!talk.active;
  const onState = () => {
    if (awake === !!talk.active) return;
    awake = !!talk.active;
    if (!awake) return;
    still = false; // a Stop is for this time, and not for tomorrow
    offTill = 0;
    nudge();
  };
  /** “Stop” is for all that runs, so nothing takes its place by itself. The line has let go of the jobs already, and done() writes it down. */
  const onStopped = () => {
    if (!live.size) return;
    still = true;
    for (const run of live.values()) run.ctl.abort();
    for (const ctl of asking.values()) ctl.abort();
  };
  const onResume = () => { offTill = 0; nudge(); };
  const onCost = () => { if (live.size) watch(); };
  const power = () => { try { return (ctx.electron || require('electron')).powerMonitor; } catch { return null; } };
  const wires = [[talk, 'state', onState], [talk, 'stopped', onStopped], [talk, 'cost', onCost], [agent, 'jobs', nudge], [power(), 'resume', onResume]].filter(([on]) => on?.on);
  for (const [on, name, fn] of wires) on.on(name, fn);

  function stop() {
    if (closed) return;
    // What it has cost so far is known now, so nothing has to be guessed at the next start.
    for (const { id } of [...live.values()]) halt(id);
    closed = true;
    clearInterval(clock);
    clearTimeout(due);
    clearTimeout(waking);
    for (const ctl of asking.values()) ctl.abort();
    for (const [on, name, fn] of wires) (on.off || on.removeListener)?.call(on, name, fn);
  }
  return { tick, begin, pause, go, stop, halt, press, options, doing, seen, offline, left, moved: (id) => places.get(id) || null, guess, lie };
}

module.exports = { runner, finished, carried, outOf };
