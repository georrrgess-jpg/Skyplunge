'use strict';
// Goals: something large, carried over days. This part hears the wish, has it planned, asks once whether to begin, and is the one
// way in for every change, by voice, on the page or from a pack. What is understood is in ../goals/says.js, what is said in
// ../goals/tell.js, the running in ../goals/run.js. It never speaks up by itself but for one thing: a plan that they have just
// asked for is ready, and nobody has gone on to something else.
//
//   ctx.parts.goals = { list() → [{ id, name, at }], drop(id), restore(), get(id), about(text) → { id, lines } | null, dayLine() → '' | sentence,
//     waiting() → [{ id, title, sub }], start(wish) → the answer, alter(id, ops, { note }) → did, inside: { store, run, chores } }
const fs = require('node:fs');
const path = require('node:path');
const common = require('../daily/common');
const { Goals, stepOf, over, LIMITS } = require('../goals/store');
const { runner } = require('../goals/run');
const makeChores = require('../goals/chores');
const { making } = require('../goals/making');
const { apply, halts, asked, read } = require('../goals/change');
const { CHANGE, fill } = require('../goals/plan');
const { summary, whole, line: way, kindOf } = require('../goals/view');
const { understand, could, bare, spokenOf } = require('../goals/says');
const { batch, answers } = require('../goals/ask');
const { today } = require('../goals/when');
const { openMade } = require('../craft/opened');
const pack = require('../packs/goals');
const { classifyAnswer } = require('../risk');
const offRecord = require('../off-record');
const tell = require('../goals/tell');

const REPLY = 3 * 60e3, SPEAK = 60e3, FRESH = 2 * 60e3; // how long a question is open, a plan may still be spoken of, and "undo that" means a goal
const TOLD = 80, SHORT = 1500, SEEN = 30e3, WIDE = 640; // ms between two words to the page, for a plan that is nearly there, for the calendar of an open page; and the width of a picture there
const NONSENSE = /\bzorply\b/; // ../sense/covers.js asks this way whether all of a sentence has been read
const WRITTEN = /^\W*(?:(?:please|bob|can you|could you),? )*(?:write|draft|prepare) (?:an?|the|my|our) (?:\w+ )?(?:invitation|speech|toast|handout|leaflet|flyer|programme|program|welcome|talk)\b/i;
const NO_PLAN = /\bno (?:goal|plan)\b|\b(?:don['’]t|do not) plan\b|\bnot as a goal\b/i;
const LET_GO = /^(?:forget (?:it|that|about it)|never ?mind|stop(?: (?:it|that|planning(?: (?:it|that))?))?|cancel (?:it|that|the plan)|no goal)$/i;

module.exports = function goals(ctx, { now = Date.now, ask = null, times } = {}) {
  const { agent, talk, settings, home } = ctx, { jobs } = talk;
  const unsaid = offRecord(ctx), put = ask || ((instructions, payload, how) => common.ask(ctx, instructions, payload, how.signal, how.max, how.paid));
  let run = null, plans = null, closed = false;

  // --- telling the page, at most once in a while however much happens ------------------------------------------------------------
  const news = new Set();
  let soon = null, at = 0;
  function changed(id) {
    news.add(id);
    const flush = () => { soon = null; at = Date.now(); for (const x of [...news]) news.delete(x), home?.tell?.('goals', { id: x }); };
    if (!closed) soon ||= setTimeout(flush, Math.max(0, at + TOLD - Date.now()));
    soon?.unref?.();
  }
  const store = new Goals({ db: () => common.record(ctx, 'goals'), unsaid, now, changed });
  const chores = makeChores(ctx, { store, unsaid, now, changed: (id) => { changed(id); run?.tick(); } });
  run = runner(ctx, { store, chores, now, ...(ask && { ask }), ...(times && { times }) });
  plans = making(ctx, { run, store, now, ask, changed, over: (row, goal) => ready(row, goal) });
  const get = (id) => store.get(id), must = (id) => { const g = get(id); if (!g) throw new Error(tell.NO_GOAL); return g; };
  const open = () => store.list().filter((g) => g.state !== 'done'), more = (g) => ({ doing: run.doing(g.id), left: run.left(g.id), moved: run.moved(g.id), guess: run.guess, offline: run.offline() });

  // --- the one way in for every change -----------------------------------------------------------------------------------------------
  async function change(id, ops, { note = '', from = 'said' } = {}) {
    must(id);
    const lie = await run.lie(get(id)), was = must(id), { goal, did } = apply(was, ops, lie), told = tell.changed(was, goal, did, now(), { ops, from });
    if (did.refused.length < ops.length) {
      store.put(goal, { note: note || told.text.split(/(?<=[.!?]) /)[0] });
      run.halt(id, did.halt);
      chores.sync(get(id));
      run.tick();
      keep(id);
    }
    return { was, did, ...told };
  }
  const alter = async (id, ops, options) => (await change(id, ops, options)).did;
  /** For whatever has "that" and "undo that" for all of Bob. */
  const keep = (id) => ctx.parts.hand?.note?.({ kind: 'goal', name: get(id)?.title || '', id, can: { undo: () => undo(id), open: () => home?.open(`goals#${id}`) } });

  function undo(id) {
    const was = get(id), back = store.back(id);
    if (!back) return null;
    if (was) run.halt(id, halts(was, back));
    chores.sync(back);
    run.tick();
    return get(id);
  }
  /** The jobs first, then the record, then what it has put elsewhere: were the file to refuse, nothing else would be gone. */
  function drop(id) {
    if (plans.drop(id)) return true;
    const goal = get(id);
    if (!goal) return false;
    run.halt(id);
    if (!store.drop(id)) return false;
    chores.drop(goal);
    gone = id;
    return true;
  }
  let gone = '';

  // --- what is open between them ------------------------------------------------------------------------------------------------------
  let pending = null, offer = null, current = null, last = null, troubled = null, skip = '';
  const alive = (x, ms) => (x && now() - x.at < ms ? x : null), spoke = (id) => { current = { id, at: now(), request: talk.request }; };
  /** "It" is the goal only while nothing else has come between; "the trip" is for a while longer. */
  const spokenLast = () => (current && current.request !== talk.request ? { ...current, at: Math.min(current.at, now() - FRESH - 1) } : current);
  /**
   * An answer of Bob's. With a question, a yes to it is `act`: the session hears the yes, and gives back the request of the offer.
   * @param acts buttons on the bar
   */
  function answer(text, { question = '', act = null, request = '', acts = null } = {}) {
    const all = [text, question].filter(Boolean).join(' ');
    offer = act && { request, act, at: now(), of: { question: question || text, request, at: Date.now() } };
    agent.offered = offer?.of || null;
    if (!unsaid()) agent.remember?.('bob', all);
    return { answer: all, ...(acts && { acts }) };
  }
  const quote = (g) => `“${g.title}”`, see = (id) => ({ label: 'See the plan', send: 'island:home', data: id ? `goals#${id}` : 'goals' });
  const beginActs = (id) => [{ label: 'Begin', send: 'island:goals', data: { id, do: 'begin' } }, see(id)];
  const toBegin = (g) => ({ act: () => begin(g.id), request: `Begin the goal ${quote(g)}`, acts: beginActs(g.id) });
  /** What came of a change, with the question that it leaves. */
  function after(id, { text, question, act }) {
    const g = get(id);
    spoke(id);
    last = { id, at: now(), request: talk.request };
    if (!question || !act) return answer(text);
    return answer(text, { question, ...(act === 'begin' ? toBegin(g) : { act: async () => after(id, await change(id, act)), request: `Do that again for the goal ${quote(g)}` }) });
  }

  // --- a new one ----------------------------------------------------------------------------------------------------------------------------
  const words = () => (agent.history || []).slice(-3, -1).filter((h) => h.role === 'user').map((h) => h.text).join(' ').slice(0, 500);
  const full = () => open().length + plans.list().length >= LIMITS.OPEN;
  function plan(wish) {
    if (full()) throw new Error('Eight goals are open already. Finish or forget one, then I’ll take this on.');
    return plans.start(wish);
  }
  async function fresh(intent) {
    let row;
    try { row = plan({ ...intent, words: words() }); } catch (e) { return answer(e.message); }
    row.request = talk.request;
    spoke(row.id);
    home?.open?.(`goals#${row.id}`, { quiet: true }); // whoever types elsewhere keeps the keyboard
    await row.looked;
    if (row.trouble) return answer(row.trouble);
    if (row.question) pending = { kind: row.question, id: row.id, at: now() };
    return answer(row.question ? tell.ask(row.kind, row.question) : tell.PLANNING);
  }
  const wishOf = (text) => understand(text, { now: now() })?.do === 'new' ? understand(text, { now: now() }) : understand(`new goal: ${text}`, { now: now() });

  /** The plan is there: said, if they are still waiting for it, and shown on the page in any case. */
  function ready(row, goal) {
    if (row.listening || closed) return void (row.ended = true);
    const from = now(), text = goal ? tell.planned(goal, { now: now(), lay: row.lay }) : row.trouble;
    const speak = () => {
      if (closed || !talk.active || talk.request !== row.request || now() - from > SPEAK || (goal ? get(goal.id)?.state !== 'draft' : !plans.get(row.id))) return;
      if (!jobs.quiet() || jobs.saying || agent.approval || talk.asked || agent.offered || (agent.input?.userIdleFor?.() ?? 1e9) < 1200) return void setTimeout(speak, 200).unref?.();
      const said = goal ? (spoke(goal.id), answer(text, { ...toBegin(goal), question: '' })) : answer(text);
      if (pending?.id === row.id) pending = goal && pending.kind === 'due' ? { ...pending, planned: true, at: now() } : null;
      talk.lastTalk = Date.now();
      talk.cameUp?.();
      talk.emit('caption', { kind: 'done', text: said.answer, ...(said.acts && { acts: said.acts }), ...(jobs.inCall?.() ? { voice: '' } : {}) });
    };
    speak();
  }
  const planned = (g, row) => (spoke(g.id), answer(tell.planned(g, { now: now(), lay: row?.lay }), toBegin(g)));

  async function begin(id) {
    const g = must(id);
    if (g.state !== 'draft') return goOn([g]);
    pending = null;
    run.begin(id);
    // The first jobs start in a moment; what is said counts those that do.
    for (const end = Date.now() + 600; Date.now() < end && !run.doing(id).length; ) await new Promise((ok) => setTimeout(ok, 20));
    keep(id);
    spoke(id);
    last = { id, at: now(), request: talk.request };
    return answer(tell.began(must(id), now(), { runs: run.doing(id) }));
  }
  function goOn(list) {
    for (const g of list) g.state === 'draft' ? run.begin(g.id) : run.go(g.id);
    return one(list), answer(tell.GO(list));
  }
  const one = (list) => { if (list.length === 1) spoke(list[0].id), (last = { id: list[0].id, at: now(), request: talk.request }); };

  // --- decisions and what else waits ------------------------------------------------------------------------------------------------------
  const wants = (list) => list.filter((g) => g.state === 'on').flatMap((g) => {
    const { need } = whole(g, { now: now(), ...more(g) }), step = (id) => stepOf(g, id);
    return [...need.steps.map((x) => ({ ...tell.trouble(g, step(x.id)), id: g.id, step: x.id })), ...need.other.map((x) => ({ ...tell.other(g, x), id: g.id }))].filter((x) => x.text);
  });
  /** What a yes to one of them does. */
  async function settle({ id, step, act }) {
    const g = must(id);
    if (act === 'press') return run.press(id, step), spoke(id), answer(tell.PRESSED(tell.doing(g, stepOf(g, step))));
    const left = run.left(id);
    if (act === 'limit') act = [{ op: 'limit', usd: Math.ceil((Math.max(g.limit, g.spent) + Math.max(0.05, (left?.usd || 0) * 1.5)) * 20) / 20 }];
    return after(id, await change(id, act));
  }
  function needs(list) {
    const rows = batch(list), rest = wants(list), told = tell.needs(rows, rest, list), of = rows.length ? [...new Set(rows.map((r) => r.id))] : rest.slice(0, 1).map((w) => w.id);
    if (of.length === 1) spoke(of[0]);
    if (rows.length) {
      pending = { kind: 'batch', rows, at: now() };
      return answer(told.text, { question: told.question, act: () => decide(rows.map(({ id, step, pick }) => ({ id, step, pick }))), request: 'Take what you suggest for my goals', acts: [{ label: rows.length > 1 ? 'Take these' : 'Take it', send: 'island:goals', data: { do: 'take' } }, { ...see(of.length === 1 ? of[0] : ''), label: rows.length > 1 ? 'See them' : 'See it' }] });
    }
    if (rest[0]?.step) troubled = { id: rest[0].id, step: rest[0].step, at: now() };
    return answer(told.text, told.question ? { question: told.question, act: () => settle(rest[0]), request: `Go on with the goal ${quote(must(rest[0].id))}` } : {});
  }
  async function decide(list, left = []) {
    pending = null;
    const ids = [...new Set(list.map((x) => x.id))], got = [];
    for (const id of ids) got.push([id, await change(id, list.filter((x) => x.id === id).map(({ step, pick, text }) => ({ op: 'answer', step, ...(text ? { text } : { pick }) })))]);
    if (left.length) got.at(-1)[1].text += ` ${tell.LEFT(left.length)}`;
    if (got.length === 1) return after(ids[0], got[0][1]);
    return answer(got.map(([, x]) => x.text).join(' '));
  }

  // --- a change that only the model can read ------------------------------------------------------------------------------------------------
  async function inWords(id, text) {
    const goal = must(id);
    let got, usd = 0;
    try {
      const json = await put(CHANGE, asked(goal, text, now()), { signal: AbortSignal.timeout(45e3), max: 1600, paid: (x) => { usd += x || 0; } });
      got = read(json, goal, { said: text });
    } catch (e) {
      got = { trouble: /^(?:Add a key|The session spending)/.test(e.message) ? e.message : run.offline() ? tell.OFFLINE : tell.FROM_MODEL };
    }
    if (usd && get(id)) store.mark(id, '', {}, { spent: usd });
    return got.ops ? change(id, got.ops) : { text: got.ask || got.trouble || tell.FROM_MODEL, question: '', asks: !!got.ask };
  }
  async function reword(id, text) {
    const told = await inWords(id, text);
    if (told.did) return after(id, told);
    spoke(id);
    pending = told.asks ? { kind: 'change', id, text, at: now() } : null;
    return answer(told.text);
  }
  /** What makes it: a tool, 'text' for what is only written, or ''. "The poster" is as good as "a poster" when it is for a goal. */
  function toolFor(text) {
    const wanted = (t) => ctx.parts.craft?.craft?.wanted?.(t)?.key || '';
    return wanted(text) || wanted(text.replace(/^(\W*(?:(?:please|bob|can you|could you),? )*\p{L}+) (?:the|my|our|their|its) /iu, '$1 a ')) || (WRITTEN.test(text) ? 'text' : '');
  }
  /** "Make the poster for the project" is a step of his, and begins at once. */
  async function make(id, text) {
    const g = must(id), title = bare(text).replace(/ for (?:the |my |our |this )?[^,]{2,60}$/i, '');
    const told = await change(id, [{ op: 'add', step: { title: title.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), who: 'bob', make: toolFor(text) || 'text', what: `${text}. Go by what is known of ${g.title}.` } }]);
    if (!told.did.added.length || g.state !== 'on') return after(id, told);
    return after(id, { text: tell.made(g), question: '' });
  }

  const files = (g) => new Set(g.steps.flatMap((s) => s.out?.files || []).filter((f) => fs.existsSync(f))).size, tasks = (g) => (ctx.parts.tasks?.inside?.list?.items || []).filter((t) => t.goal === g.id && !t.done).length;
  async function forget(id) {
    const g = must(id), { yes } = await agent.askApproval(tell.forget(g, { tasks: tasks(g), files: files(g) }), { local: true });
    if (!yes) return answer(tell.KEEPS(g));
    drop(id);
    last = { id, at: now(), request: talk.request };
    current = null;
    return answer(tell.GONE);
  }

  // --- what is heard ----------------------------------------------------------------------------------------------------------------------------
  async function act(intent, text) {
    const { do: what, id } = intent, list = ['reply', 'undo'].includes(what) ? [] : id ? [must(id)] : open();
    switch (what) {
      case 'new': return fresh(intent);
      case 'of': {
        const before = (agent.history || []).filter((h) => h.role === 'user').at(-2)?.text || '', wish = before && wishOf(before);
        return wish ? fresh(wish) : answer(tell.TOPIC);
      }
      case 'just': {
        const { wish } = must(id);
        drop(id);
        gone = '';
        setTimeout(() => { skip = wish; Promise.resolve(talk.submit(wish, { direct: 'typed' })).finally(() => (skip = '')); }, 0);
        return { answer: '' };
      }
      case 'next': {
        const all = list.filter((g) => g.state !== 'draft' || id), only = all.length === 1 ? all[0] : null;
        if (!all.length) return answer(open().length ? tell.next(open()[0], now()) : tell.NONE);
        if (!only) return answer(tell.nexts(all, now()));
        spoke(only.id);
        return answer(tell.next(only, now(), more(only)), only.state === 'draft' ? toBegin(only) : {});
      }
      case 'far': if (id) spoke(id); return answer(tell.far(list, now(), more));
      case 'needs': return needs(list);
      case 'open': {
        if (id) spoke(id);
        home?.open?.(id ? `goals#${id}` : 'goals');
        return answer(id ? (intent.there ? tell.THERE(list[0]) : tell.OPEN(list[0])) : tell.GOALS);
      }
      case 'pause': case 'go': case 'begin': {
        const some = list.filter((g) => g.state === (what === 'pause' ? 'on' : what === 'go' ? 'paused' : 'draft') || (id && g.state !== 'done'));
        if (!some.length) return answer(tell.NOTHING_TO);
        if (what === 'begin' && some.length === 1) return begin(some[0].id);
        if (what !== 'pause') return goOn(some);
        for (const g of some) run.pause(g.id);
        return one(some), answer(tell.PAUSE(some));
      }
      case 'forget': return forget(id);
      case 'undo': {
        const lost = !get(id), back = undo(id);
        spoke(id);
        return answer(!back ? tell.NOTHING : lost ? tell.BACK : tell.UNDONE(back));
      }
      case 'calendar': return answer(tell.calendar(list.reduce((n, g) => n + chores.calendar(g), 0)));
      case 'limit': return after(id, await change(id, [{ op: 'limit', usd: intent.usd }]));
      case 'ops': return after(id, await change(id, intent.ops || intent.by[id]));
      case 'change': return reword(id, intent.text || text);
      case 'make': return make(id, intent.text || text);
      case 'which': pending = { kind: 'which', which: intent.ids, then: intent.then, at: now() }; return answer(tell.WHICH(intent.ids.map(must)));
      case 'reply': return reply(intent, text);
      default: return null;
    }
  }
  async function reply({ kind, id, then, due, text, none }) {
    const was = pending;
    pending = null;
    if (kind === 'which') return act(then, text);
    if (kind === 'change') return none ? answer(tell.REST) : reword(id, `${was.text}. ${text}`);
    const row = plans.get(id);
    if (!row) {
      if (due) { const told = await change(id, [{ op: 'due', day: due.day, last: due.last || '', sure: due.sure !== false, from: 'said' }]); return get(id).state === 'draft' && !told.did.refused.length ? planned(get(id), { lay: told.did.lay }) : after(id, told); }
      return get(id)?.state === 'draft' ? planned(get(id)) : answer(tell.NOTED);
    }
    row.request = talk.request;
    row.listening = true;
    plans.say(id, { due, text, none });
    spoke(id);
    if (row.question) pending = { kind: row.question, id, at: now() };
    // One that is nearly there is worth a moment: then the plan is the answer.
    const goal = kind === 'due' ? await plans.wait(id, SHORT) : null;
    row.listening = false;
    if (goal) return planned(get(id), row);
    if (row.trouble) return answer(row.trouble);
    if (row.ended && get(id)) return planned(get(id), row);
    return answer(row.question ? tell.ask(row.kind, row.question, { first: false }) : kind === 'about' ? tell.PLANNING : due ? tell.DAY(due.day, now()) : tell.GUESSED);
  }

  /** Whether another ability of Bob's has this sentence already. Those that search or explain take nearly everything, and give way. */
  function vetoed(text) {
    if (ctx.parts.craft?.craft?.wanted?.(text)) return true;
    const about = { wasAsked: false, direct: 'typed', running: false, practice: true };
    const takes = (s, info) => { try { return !!s.match(text, info); } catch { return false; } };
    if (Object.values(talk.daily || {}).some((s) => s !== skill && takes(s, about))) return true;
    return (talk.skills || []).some((s) => s !== skill && s.yields !== 'it' && (s.order ?? 50) < 60 && takes(s, about));
  }

  const skill = {
    order: 6.84, heeds: 'all', own: true, // the whole sentence goes into the plan, and a limit in it is read there
    match(text, { practice = false, direct = null, wasAsked = false } = {}) {
      if (typeof text !== 'string' || closed) return null;
      // The yes to what he has offered comes back as the request of the offer, whoever may have said it.
      const mine = alive(offer, REPLY);
      if (mine && text === mine.request) return { care: 'soon', run: () => go(mine.act, text) };
      if (practice || !direct || agent.approval || text === skip || talk.fromPreviousAccount?.()) return null;
      const list = store.list(), lost = [...store.gone.values()], waits = alive(pending, REPLY);
      if (!list.length && !lost.length && !waits && !plans.list().length && !could(text)) return null;
      if (wasAsked && !waits && !mine) return null; // it is the answer to something else
      if (current && plans.get(current.id) && now() - current.at < REPLY && LET_GO.test(bare(text))) { const { id } = current; return { care: 'soon', run: () => go(() => (plans.drop(id), (pending = null), answer(tell.NO_WISH)), text) }; }
      if (waits?.kind === 'batch') {
        const got = answers(text, waits.rows);
        if (got) return { care: 'soon', got, run: () => go(() => (got.list.length ? decide(got.list, got.open) : (pending = null, answer(tell.WAIT))), text) };
      }
      // “Just do it” is a yes to “Shall I begin?”; “no plan, just do it” is none.
      if (mine && !NO_PLAN.test(text) && text.trim().split(/\s+/).length < 5 && classifyAnswer(text) !== 'other') return null; // the session hears a yes or no to his question
      const lately = spokenLast(), near = alive(lately, FRESH), of = near && get(near.id), step = (x) => (x && of && x.id === of.id ? stepOf(of, x.step) : null);
      const intent = understand(text, { goals: list, lost, current: lately, pending: waits && waits.kind !== 'batch' ? waits : null, last: alive(last, FRESH) && last.request === talk.request ? last : null, now: now(), vetoed, maker: (t) => !!toolFor(t),
        trouble: step(alive(troubled, FRESH)), yours: of ? step({ id: of.id, step: whole(of, { now: now() }).next?.yours?.id }) : null });
      // “Not sure” to “Shall I begin?” is no word about the day.
      if (!intent || (intent.do === 'reply' && intent.none && waits?.planned)) return null;
      // What is said into a running job without a name is for that job: “make it blue”, “leave out the logo”.
      if (agent.running && !waits && !['new', 'next', 'far', 'needs'].includes(intent.do) && !spokenOf(text, list)) return null;
      if (NONSENSE.test(text) && ['new', 'change', 'make', 'reply'].includes(intent.do)) return null;
      return { care: 'soon', intent, run: () => go(() => act(intent, text), text) };
    },
  };
  /** Everything that is done for a sentence: what was open before is over, and what goes wrong is told in words. */
  async function go(what, text) {
    offer = null;
    agent.offered = null;
    if (!unsaid()) agent.remember?.('user', text);
    try {
      const said = await what();
      if (last) last.request = talk.request;
      if (current) current.request = talk.request;
      return said;
    } catch (e) {
      if (e?.name !== 'Error') console.error('Goals:', e);
      return answer(e?.name === 'Error' && e.message ? e.message : tell.OFFHAND);
    }
  }
  common.voice(talk, 'goals', skill);
  // First among those that answer before all others: a question of his about a goal is open, and what is no goal it lets by at once.
  const { goals: own, ...rest } = talk.daily;
  talk.daily = { goals: own, ...rest };

  // --- for the others ------------------------------------------------------------------------------------------------------------------------------
  function about(text) {
    const g = spokenOf(String(text || ''), store.list().filter((x) => x.state !== 'done'));
    return g ? { id: g.id, lines: tell.lore(g, now()) } : null;
  }
  agent.lore?.push?.(({ texts = [] } = {}) => about(texts.join(' '))?.lines || '');
  const dayLine = () => tell.dayLine(store.list(), now()), waiting = () => store.list().map((g) => tell.waiting(g, now(), more(g))).filter(Boolean);

  // --- the page --------------------------------------------------------------------------------------------------------------------------------------
  const seen = new Map(); // id → { at, changed, partial, cut }: what the calendar said about an open page
  async function fit(g) {
    const old = seen.get(g.id);
    if (old && old.goal === g.changed && now() - old.at < SEEN) return old;
    const { lay } = require('../goals/lay'), { days, fits, cut, partial } = lay(g, await run.lie(g)), got = { at: now(), goal: g.changed, partial, cut: fits || !days ? [] : cut.map((s) => stepOf(g, s)?.title).filter(Boolean) };
    seen.set(g.id, got);
    return got;
  }
  const result = ({ id, step, old = false }) => { const out = stepOf(get(id), step)?.[old ? 'old' : 'out']; if (!out) throw new Error('That result is not there any more.'); return out; };
  /** Only what stands in this result: an address in it, or one of its files. */
  function addresses(out) {
    return new Set([...out.sources.map((s) => s.url), ...(out.table?.rows || []).map((r) => r.href), ...[...out.text.matchAll(/https?:\/\/[^\s)<>"\]]+/g)].flatMap((m) => [m[0], m[0].replace(/[.,;:!?]+$/, '')])].filter(Boolean));
  }
  function small(file) {
    const { nativeImage } = ctx.electron?.nativeImage ? ctx.electron : require('electron');
    if (!nativeImage || !fs.existsSync(file)) return '';
    let image = nativeImage.createFromPath(file);
    if (!image || image.isEmpty()) return '';
    if (image.getSize().width > WIDE) image = image.resize({ width: WIDE, quality: 'good' });
    return image.toDataURL();
  }
  /** On the page they change what they see, so what stands open in the conversation is left alone unless it is about this one. */
  const byHand = (id) => { if (current?.id === id) spoke(id); };
  const handlers = {
    view: () => ({ goals: store.list().map((g) => ({ ...summary(g, now(), more(g)), ...way(g, now()) })), planning: plans.list().map(({ id, title, wish, kind, due, question, trouble }) => ({ id, title, wish, due: due && { day: due.day, text: require('../goals/when').nice(due.day, now()), left: require('../goals/when').between(today(now()), due.day), sure: due.sure, is: '' }, question: question ? tell.ask(kind, question, { first: false }).replace(/^And (\p{Ll})/u, (_, c) => c.toUpperCase()) : '', trouble })),
      kept: store.kept, trouble: store.trouble || '', key: !!settings.key?.(), awake: !!talk.active, offline: run.offline() }),
    get: async (id) => {
      let g = get(id);
      if (!g) return null;
      const { partial, cut } = g.state === 'done' ? { partial: false, cut: [] } : await fit(g).catch(() => ({ partial: false, cut: [] }));
      g = get(id);
      return g && { ...whole(g, { now: now(), ...more(g), back: store.can(id) }), partial, cut, now: run.seen(id) };
    },
    start: async ({ wish = '', id = '' } = {}) => {
      const old = id && plans.get(id), text = String(wish).trim().slice(0, 1000);
      if (old) return { id: plans.start({ id, wish: old.wish }).id };
      if (text.length < 3) throw new Error('Tell me what you want to get done.');
      const intent = wishOf(text);
      const row = plan(intent?.do === 'new' ? { ...intent, wish: text } : { wish: text });
      if (row.question) pending = { kind: row.question, id: row.id, at: now() };
      return { id: row.id };
    },
    begin: (id) => { const g = must(id); byHand(id); g.state === 'draft' ? run.begin(id) : run.go(id); if (offer) offer = null, (agent.offered = null); keep(id); },
    later: (id) => { must(id); if (offer) offer = null, (agent.offered = null); },
    pause: (id) => { must(id); byHand(id); run.pause(id); },
    go: (id) => { must(id); byHand(id); run.go(id); },
    drop: (id) => { if (!drop(id)) throw new Error(tell.NO_GOAL); last = { id, at: now(), request: talk.request }; },
    undo: (id) => { const back = undo(id); if (!back) throw new Error(tell.NOTHING); return { id }; },
    alter: async ({ id, ops } = {}) => { const did = await alter(id, ops, { from: 'page' }); byHand(id); last = { id, at: now(), request: talk.request }; return did; },
    say: async ({ id, text } = {}) => {
      const words = String(text || '').trim().slice(0, 600), row = plans.get(id);
      if (!words) throw new Error('Tell me what has changed.');
      const goals = store.list(), about = { goals, now: now(), current: { id, at: now() }, maker: (t) => !!toolFor(t) };
      if (row) {
        const got = understand(words, { ...about, pending: { kind: row.question || 'due', id, at: now() } }), kind = row.question;
        plans.say(id, got?.do === 'reply' ? got : kind === 'about' ? { text: words } : { none: true });
        return { said: kind === 'due' && got?.due ? tell.DAY(got.due.day, now()) : tell.PLANNING };
      }
      must(id);
      // The page is about this one, so what it can read of it needs no model. A question goes to nobody else from here.
      const got = understand(words, about), told = got?.id === id && ['ops', 'limit'].includes(got.do) ? await change(id, got.do === 'limit' ? [{ op: 'limit', usd: got.usd }] : got.ops)
        : got?.do === 'next' ? { text: tell.next(get(id), now(), more(get(id))) } : got?.do === 'far' ? { text: tell.far([get(id)], now(), more) } : await inWords(id, words);
      byHand(id);
      // A yes can be said, but the page has its own buttons for it.
      const question = told.question && told.act !== 'begin' ? ` ${told.question}` : '';
      if (told.did) last = { id, at: now(), request: talk.request };
      if (question && Array.isArray(told.act)) after(id, told);
      return { said: `${told.text}${question}`, ...(told.did && { did: told.did }) };
    },
    try: async ({ id, ops } = {}) => { const lie = await run.lie(must(id)); return apply(must(id), ops, lie).did; },
    answers: async ({ id, list = [] } = {}) => { const did = await alter(id, list.map(({ step, pick, text }) => ({ op: 'answer', step, ...(text ? { text } : { pick }) }))); if (pending?.kind === 'batch') pending = null, (offer = null), (agent.offered = null); return did; },
    press: ({ id, step } = {}) => { must(id); if (!run.press(id, step)) throw new Error('That step is not waiting any more.'); },
    withMe: ({ id, step } = {}) => {
      const g = must(id), s = stepOf(g, step);
      if (!s) throw new Error('That step is no longer there.');
      const text = [fill(s.title, g), s.what && s.what !== s.title ? fill(s.what, g) : ''].filter(Boolean).join('. ');
      skip = text; // an ordinary wish of theirs from here on, and no word about the goal
      Promise.resolve(talk.submit(text, { direct: 'typed' })).catch((e) => console.error('Goals, together:', e.message)).finally(() => (skip = ''));
    },
    open: async ({ id, step, n = -1, url = '', how = 'open', old = false } = {}) => {
      const out = result({ id, step, old });
      if (url) {
        if (!/^https?:\/\//i.test(url) || !addresses(out).has(url)) throw new Error('That address is not in the result.');
        return void (await (ctx.openLink || ((u) => ctx.shell.openExternal(u)))(url));
      }
      const file = out.files[n];
      if (!file || !fs.existsSync(file)) throw new Error('That file is not there any more.');
      if (how === 'folder') return void ctx.shell.showItemInFolder(file);
      const told = await openMade(ctx, file);
      if (told) throw new Error(told);
    },
    picture: ({ id, step, n = 0, old = false } = {}) => {
      try {
        const out = result({ id, step, old }), file = out.files[n], shelved = out.project && ctx.parts.craft?.get?.(out.project);
        if (!file) return '';
        return kindOf(file) === 'picture' && !/\.svg$/i.test(file) ? small(file) : n === 0 && shelved?.picture ? small(shelved.picture) : '';
      } catch { return ''; }
    },
    paper: async ({ id, step, as = 'docx' } = {}) => {
      const g = must(id), out = result({ id, step }), s = stepOf(g, step);
      const where = await require('../crew/save').save({ title: fill(s.title, g), line: out.line, result: out.text || out.line, text: out.text, table: out.table, sources: out.sources, at: s.at || now(), print: ctx.print }, { dir: path.join(ctx.app.getPath('documents'), 'Bob'), as });
      return path.basename(where);
    },
    calendar: ({ id } = {}) => chores.calendar(must(id)),
    redo: ({ id } = {}) => { const stale = must(id).steps.filter((s) => s.state === 'stale' && !s.redo); return stale.length ? alter(id, stale.map((s) => ({ op: 'again', step: s.id }))) : null; },
  };
  home?.page?.('goals', handlers);
  // The buttons on the bar do what the words would, and once: the offer they belong to is over then.
  ctx.listen?.(() => ctx.windows().island, 'island:goals', ({ id = '', do: what } = {}) => {
    const rows = alive(pending, REPLY)?.kind === 'batch' ? pending.rows : [], does = what === 'begin' && get(id)?.state === 'draft' ? () => begin(id) : what === 'take' && rows.length ? () => decide(rows.map((r) => ({ id: r.id, step: r.step, pick: r.pick }))) : null;
    if (what === 'take' && !rows.length) return void home?.open?.('goals'); // long ago: other ones may wait by now
    if (!does || agent.approval) return;
    offer = null;
    agent.offered = null;
    does().then((said) => said?.answer && talk.emit('caption', { kind: 'done', text: said.answer, voice: '', ...(said.acts && { acts: said.acts }) })).catch((e) => talk.emit('caption', { kind: 'error', text: e.message, voice: '' }));
  });

  // --- the end ----------------------------------------------------------------------------------------------------------------------------------------
  let account = settings.keyGeneration;
  ctx.onSettings?.(() => {
    if (account === settings.keyGeneration) return;
    account = settings.keyGeneration;
    plans.stop(); // what was asked with one key is not answered with another
  });
  ctx.onQuit?.(() => { closed = true; if (pack.goals === api) pack.goals = null; clearTimeout(soon); plans.stop(); run.stop(); chores.stop(); });
  run.tick();

  const api = {
    list: () => store.list().map((g) => ({ id: g.id, name: g.title, at: g.changed })), drop, restore: () => !!(gone && undo(gone)), get, about, dayLine, waiting,
    start: (wish) => { const intent = wishOf(String(wish)); return fresh(intent || { wish: String(wish) }); }, alter,
    /** A change that the model has read off a sentence, for the pack. @param name of the goal, or what of it was said */
    async change(name, text) {
      const list = open(), g = list.find((x) => x.title.toLowerCase() === String(name).toLowerCase()) || spokenOf(name, list) || (list.length === 1 && /^(?:(?:the|my|our|their|this) )?(?:goal|plan|project|trip|party|event|it)$/i.test(String(name).trim()) ? list[0] : null); // another name is another thing
      if (!g) throw new Error(list.length ? `there are only these goals: ${list.map((x) => x.title).join(', ')}` : 'there is no goal');
      const got = understand(`for ${g.title}, ${text}`, { goals: list, now: now(), current: { id: g.id, at: now() } }), told = got?.do === 'ops' && got.id === g.id ? await change(g.id, got.ops) : await inWords(g.id, text);
      return [told.text, told.question].filter(Boolean).join(' ');
    },
    offerOf: (wish) => { offer = { request: `Make a goal of “${wish}”`, at: now(), act: () => fresh(wishOf(wish)) }; return { question: tell.OFFER, request: offer.request, at: Date.now() }; },
    inside: { store, run, chores, plans },
  };
  pack.goals = api;
  return api;
};
