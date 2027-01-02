'use strict';
// A plan in the making: from the wish to a draft that waits for its yes. What is being planned has the id that the goal will get,
// so that the page stays on it. A question about the day holds nothing up, one about what it is all about does.
//
//   making(ctx, { run, store, now, ask, changed, over }) → {
//     start({ wish, words, title, kind, due, ask, facts, id }) → row, at once.  ask: '' | 'due' | 'about', what is to be asked
//         row = { id, wish, title, kind, due, facts, question: '' | 'due' | 'about', trouble, looked }
//         looked: a promise; after it the calendar has been asked, and `question` is what is really left to ask
//     say(id, { due, text, none, more })  what they have answered; more: something else to plan with, for which the plan is made anew       wait(id, ms) → the goal when it is there by then, else null
//     get(id)  list()  drop(id)  stop() }
//   over(row, goal | null): a plan is ready, or it has not worked out and row.trouble says why
const common = require('../daily/common');
const { BRIEF, payload, shape } = require('./plan');
const { place } = require('./lay');
const { newId } = require('./store');
const { occasion } = require('./busy');
const { add, today } = require('./when');
const { wordsOf } = require('./says');
const tell = require('./tell');

const TRIES = 2, LONGEST = 90e3, LETTERS = 4000, LOOK = 900; // ms that a calendar on the net may take before the question is put after all
const PLACE = /^(?:trip|event)$/; // what one may have in the calendar already

/** The first words of a wish, never half a one. */
const short = (s, most = 56) => (s.length <= most ? s : `${s.slice(0, most + 1).replace(/\s+\S*$/, '')}…`);

function making(ctx, { run, store, now = Date.now, ask = null, changed = () => {}, over = () => {} }) {
  const { settings } = ctx, rows = new Map(), put = ask || ((instructions, data, how) => common.ask(ctx, instructions, data, how.signal, how.max, how.paid));
  const dueOf = (d) => d && { day: d.day, last: d.last || '', is: '', from: d.from || (d.sure ? 'said' : 'guess'), event: d.event || '', sure: d.sure !== false, ...(d.took && { took: String(d.took).slice(0, 40) }) };

  /** One and the same event of the time they speak of answers the question by itself. */
  async function look(row) {
    if (row.question !== 'due' || !PLACE.test(row.kind)) return;
    const here = today(now()), near = row.due && row.due.day > here, from = near ? row.due.day : here;
    const names = [...wordsOf({ title: row.title, names: [] })].filter((w) => w.length > 2 && !/^(?:trip|holiday|vacation|party|event|plan|week|weekend|day)$/.test(w));
    if (!names.length) return;
    const found = await occasion(ctx, names, { from, to: near ? add(row.due.last && row.due.last > from ? row.due.last : from, 31) : add(here, 180) }, { wait: LOOK }).catch(() => null);
    if (!found || rows.get(row.id) !== row || row.question !== 'due') return;
    row.due = dueOf({ day: found.day, last: found.last === found.day ? '' : found.last, event: found.event, from: 'calendar', sure: true });
    row.question = '';
    changed(row.id);
  }

  function start({ wish, words = '', title = '', kind = 'other', due = null, ask: open = '', facts = [], id = '' }) {
    const was = id && rows.get(id);
    if (was) (was.trouble = ''), was.ctl?.abort(), (was.ctl = null);
    const row = was || { id: newId(), wish, words, title: title || short(wish), kind, due: dueOf(due), facts, more: [], question: open, trouble: '', usd: 0, at: now(), ctl: null };
    rows.set(row.id, row);
    changed(row.id);
    row.looked = was ? Promise.resolve() : look(row);
    if (row.question !== 'about') make(row);
    return row;
  }

  function make(row) {
    if (row.ctl) return row.done;
    const ctl = (row.ctl = new AbortController());
    row.done = Promise.resolve(row.looked).then(() => plan(row, ctl)).catch((e) => {
      if (ctl.signal.aborted || rows.get(row.id) !== row) return null;
      // What ask() says for people is told as it is: no key, or the limit of the session.
      row.trouble = /^Add a key/.test(e.message) ? tell.NO_KEY : /^(?:The session spending|Eight goals)/.test(e.message) ? e.message : ctx.talk.jobs?.line?.down ? tell.NO_LINE : tell.NO_PLAN;
      if (row.trouble === tell.NO_PLAN) console.error('Goals:', e.message);
      row.ctl = null;
      changed(row.id);
      return null;
    }).then((goal) => { if (!ctl.signal.aborted) over(row, goal); return goal; });
    return row.done;
  }

  /** What Bob knows of them that bears on it, as he uses it for any question: a plan for a journey needs the passport that the wish does not name. */
  const known = (text) => { try { const { memory } = ctx.parts.memory || {}; return memory?.words(memory.along(text, { fresh: false }).facts).slice(0, 700) || ''; } catch { return ''; } };

  async function plan(row, ctl) {
    if (settings.key && !settings.key()) throw new Error('Add a key in Settings to use this option.');
    const tools = ctx.parts.craft?.tools?.() || [], about = known(row.wish);
    let goal = null, wrong = '';
    for (let n = 0; n < TRIES && !goal; n++) {
      const signal = AbortSignal.any([ctl.signal, AbortSignal.timeout(LONGEST)]), data = payload({ wish: [row.wish, ...row.more].join('. '), due: row.due, facts: row.facts }, { words: row.words, about, tools, now: now() });
      let json;
      try {
        json = await put(BRIEF, wrong ? { ...data, wrong: `Your last plan could not be used: ${wrong}` } : data, { signal, max: LETTERS, paid: (usd) => { row.usd += usd || 0; } });
      } catch (e) {
        if (!(e instanceof SyntaxError)) throw e;
        wrong = 'It was no JSON.';
        continue;
      }
      const got = shape(json, { wish: row.wish, words: [row.words, ...row.more].join(' '), tools, now: now(), due: row.due, facts: row.facts, guess: run.guess });
      if (got.goal) goal = { ...got.goal, kind: got.goal.kind === 'other' ? row.kind : got.goal.kind };
      else wrong = got.wrong;
    }
    if (!goal) throw new Error(`no plan: ${wrong}`);
    // The day may be said while the plan is made, and once more while the calendar is looked at.
    let placed, lie, day;
    do {
      day = row.due;
      if (day && goal.due !== day) goal = { ...goal, due: { ...day, is: goal.due?.is || '' } };
      lie = await run.lie(goal);
      ctl.signal.throwIfAborted();
    } while (day !== row.due);
    placed = place(goal, lie);
    const made = store.add({ ...placed.goal, wish: row.wish, spent: row.usd }, { id: row.id });
    rows.delete(row.id);
    row.lay = placed.lay;
    return made;
  }

  function say(id, { due = null, text = '', none = false, more = '' }) {
    const row = rows.get(id);
    if (!row) return null;
    if (more) {
      row.more = [...row.more, String(more).slice(0, 300)].slice(-4);
      row.ctl?.abort(); // what is planned without it is no use
      row.ctl = null;
      row.trouble = '';
    }
    if (due) (row.due = dueOf(due)), (row.question = row.question === 'due' ? '' : row.question);
    else if (text && row.question === 'about') row.facts = [...row.facts, { key: 'topic', label: 'Topic', value: text.slice(0, 300), type: 'text', from: 'said' }];
    if (row.question === 'about' && (text || none)) row.question = !row.due && !none ? 'due' : '';
    else if (none) row.question = '';
    changed(id);
    if (row.question !== 'about') make(row);
    return row;
  }

  function drop(id) {
    const row = rows.get(id);
    if (!row) return false;
    rows.delete(id);
    row.ctl?.abort();
    changed(id);
    return true;
  }

  return {
    start, say, drop, get: (id) => rows.get(id) || null, list: () => [...rows.values()],
    wait: (id, ms) => { const row = rows.get(id); return row?.done ? Promise.race([row.done, new Promise((ok) => setTimeout(ok, ms, null))]) : Promise.resolve(null); },
    /** Of another account, or at the end of Bob. */
    stop() { for (const id of [...rows.keys()]) drop(id); },
  };
}

module.exports = { making };
