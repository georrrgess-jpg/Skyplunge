'use strict';
// A goal as the page, the voice and the start page are shown it: words, days and places on the path, and no paths to files.
// Pure, and made anew for each look.
//
//   summary(goal, now, { left, moved }) → { id, title, kind, state, private, due: { day, text, left, sure, is } | null, done, all, part, next, needs, late }
//       part: 0..1 by effort; next: 'Check your passport, by Friday'; needs: how many things wait for the user, 0 in a draft
//   whole(goal, { now, doing, left, moved, back, guess }) → summary and { aim, guess, spent, limit, path, need, next, made, steps, facts, log, undo, early }
//       doing: [stepId] whose jobs run; left: { usd, steps } | null, what the limit holds back; moved: { day } | null, where the
//       calendar has the event now; back: whether there is something to undo; guess: see price() in plan.js
//       span: { day: today, from, to, today: 0..1 }, the two ends of the path in words, and where on it today is (null when it is done)
//       early: of a finished one, how many days before the due day it was done (negative: after it), else null
//       The rest is described in section 5.6 of DESIGN-goals.md.
//   A step in `need.steps` has `lack`: what is missing or changed, as a sentence of Bob's, the same that he would say.
//   A step in `need.steps` has `state: 'look'` when the user has done it and something it used has changed.
const { win32 } = require('node:path');
const { nice, date, today, between, number, keyed } = require('./when');
const { progress, stepOf, over, free, holds, ready } = require('./store');
const { fill, worded, price } = require('./plan');
const { strain } = require('./lay');

const KINDS = [['picture', /\.(?:png|jpe?g|webp|gif|svg|bmp)$/i], ['document', /\.(?:docx?|odt|rtf|txt|md|tex)$/i], ['sheet', /\.(?:xlsx?|csv|ods)$/i], ['slides', /\.(?:pptx?|odp)$/i], ['pdf', /\.pdf$/i], ['sound', /\.(?:mp3|wav|mid|flac|ogg|m4a)$/i], ['film', /\.(?:mp4|mov|webm|mkv)$/i], ['model', /\.(?:blend|stl|step|obj|glb|3mf)$/i], ['page', /\.html?$/i]];
const kindOf = (file) => KINDS.find(([, re]) => re.test(file))?.[0] || 'file';
/** As fill(), with the day in the form that it has everywhere else on the page. */
const plainly = (text, goal) => fill(String(text ?? '').replace(/\{\s*due\s*\}/gi, () => (goal.due ? date(goal.due.day) : 'a day that is not set yet')), goal);
const byDay = (a, b) => (a.day || '9999').localeCompare(b.day || '9999');

/** "Check your passport, by Friday", as part of a line. */
const by = (s, now) => (!s.day ? '' : s.day === today(now) ? ', today' : s.day < today(now) ? `, was for ${nice(s.day, now)}` : `, by ${nice(s.day, now)}`);
const yours = (goal) => goal.steps.map((s, n) => ({ s, n })).filter(({ s }) => s.who === 'you' && !over(s) && free(goal, s)).sort((a, b) => byDay(a.s, b.s) || a.n - b.n)[0]?.s || null;
/** Bob's: what runs, then what would begin next. */
function mine(goal, now, doing) {
  const runs = goal.steps.filter((s) => doing.includes(s.id) || s.state === 'going');
  return [...runs, ...ready(goal, today(now)).filter((s) => !runs.includes(s))].slice(0, 2);
}
/** Decisions that can be taken: with options, or looked at and found to have none, which takes an answer in their own words. */
const decisions = (goal) => goal.steps.filter((s) => s.who === 'decide' && !over(s) && holds(goal, s) && (s.options.length || (free(goal, s) && (s.tries > 0 || !s.needs.length))));

const words = () => require('./tell'); // which needs this file as well
const lackOf = (goal, s) => (s.look ? words().trouble(goal, s)?.text || '' : ['part', 'failed'].includes(s.state) ? words().missing(s.why).replace(/(?<![.!?…])$/, s.why ? '.' : '') : '');

/** What of the steps wants a word. */
function wants(goal) {
  return goal.steps.flatMap((s) => {
    const row = (state, acts, why = s.why) => [{ id: s.id, title: s.title, why, lack: lackOf(goal, s), state, acts }];
    if (s.state === 'part') return row('part', ['take', 'again', 'mine']);
    if (s.state === 'failed') return row('failed', ['again', 'mine', 'skip']);
    if (s.state === 'held') return row('held', s.why === 'press' ? ['press', 'mine', 'skip'] : ['again', 'mine', 'skip']);
    if (s.look) return row('look', ['take', 'again'], s.look);
    return [];
  });
}
function others(goal, { left, moved, guess }, now) {
  const stale = goal.steps.filter((s) => s.state === 'stale' && !s.redo), end = goal.due && (goal.due.last || goal.due.day);
  return [...(end && end < today(now) && goal.state === 'on' ? [{ kind: 'over', text: nice(end, now), usd: 0, day: end }] : []), ...(left?.steps ? [{ kind: 'limit', text: String(left.steps), usd: left.usd, day: '' }] : []), ...(moved?.day && moved.day !== goal.due?.day ? [{ kind: 'day', text: nice(moved.day, now), usd: 0, day: moved.day }] : []),
    ...(stale.length ? [{ kind: 'redo', text: stale.map((s) => s.title).join(', '), usd: Math.round(stale.reduce((n, s) => n + price(s, guess), 0) * 1e4) / 1e4, day: '' }] : [])];
}

function summary(raw, now, more = {}) {
  const goal = worded(raw);
  const { done, all, part } = progress(goal), { late } = strain(goal, now), active = goal.state === 'on' || goal.state === 'paused', step = goal.state === 'done' ? null : yours(goal);
  const needs = active ? decisions(goal).length + wants(goal).length + others(goal, more, now).length : 0, bob = step || goal.state === 'done' ? null : mine(goal, now, more.doing || [])[0];
  return { id: goal.id, title: goal.title, kind: goal.kind, state: goal.state, private: goal.private, due: goal.due ? { day: goal.due.day, text: nice(goal.due.day, now), left: between(today(now), goal.due.day), sure: goal.due.sure, is: goal.due.is } : null,
    done, all, part, next: step ? `${step.title}${by(step, now)}` : bob?.title || '', needs, late: active && late.size > 0 };
}

/** Steps as dots on a line: where their day lies, never so near to one another that they cannot be told apart, and in order. */
function path(goal, now) {
  return way(goal, now).dots;
}
/** The same with its two ends and today, for a card in the list. */
const line = (goal, now) => { const { dots, span } = way(goal, now); return { path: dots, span }; };
function way(raw, now) {
  const goal = worded(raw);
  const start = today(goal.begun || goal.at || now), when = (s) => (over(s) && s.at ? today(s.at) : s.day) || '', here = today(now);
  const list = goal.steps.map((s, n) => ({ s, n, day: when(s) })).sort((a, b) => (a.day || '9999').localeCompare(b.day || '9999') || a.n - b.n), days = list.map((x) => x.day).filter(Boolean);
  const from = number([start, ...days].reduce((a, b) => (a < b ? a : b))), to = Math.max(from + 1, number(goal.due?.day || days.at(-1) || start), ...days.map(number)), gap = Math.min(0.05, 1 / Math.max(1, list.length - 1));
  const x = list.map(({ day }) => (day ? (number(day) - from) / (to - from) : 1));
  for (let i = 1; i < x.length; i++) x[i] = Math.max(x[i], x[i - 1] + gap);
  for (let i = x.length - 1, most = 1; i >= 0; i--, most -= gap) x[i] = Math.max(0, Math.min(x[i], most));
  // The dots have moved apart, so today goes between those before it and those after it.
  const before = x.filter((_, i) => list[i].day && list[i].day < here), after = x.filter((_, i) => list[i].day > here), at = Math.max(0, ...before, Math.min(1, ...after, (number(here) - from) / (to - from)));
  return { dots: list.map(({ s }, i) => ({ id: s.id, title: s.title, who: s.who, state: s.state, x: Math.round(x[i] * 1e4) / 1e4 })),
    span: { day: here, from: date(keyed(from)), to: date(keyed(to)), today: goal.state === 'done' ? null : Math.round(at * 1e4) / 1e4 } };
}

function weeks(goal, now, marks, doing) {
  const here = number(today(now)), monday = (n) => n - ((n + 3) % 7), groups = new Map(); // 1 January 1970 was a Thursday
  const put = (title, order, row) => { if (!groups.has(title)) groups.set(title, { title, order, list: [] }); groups.get(title).list.push(row); };
  for (const s of [...goal.steps].sort(byDay)) {
    const waits = over(s) ? null : s.needs.map((n) => stepOf(goal, n)).find((n) => n && !over(n));
    const row = { id: s.id, title: s.title, who: s.who, state: doing.includes(s.id) ? 'going' : s.state, day: s.day, dayText: s.day ? nice(s.day, now) : '', fixed: s.fixed, waits: waits?.title || '', what: plainly(s.what, goal), minutes: s.minutes,
      tight: marks.tight.has(s.id), late: marks.late.has(s.id), look: !!s.look, assumed: s.assumed, answer: s.answer, why: s.why === 'press' ? '' : s.why, lack: lackOf(goal, s), press: s.state === 'held' && s.why === 'press' };
    if (over(s)) { put('Done', 1e7, row); continue; }
    if (!s.day) { put('No day yet', 1e6, row); continue; }
    const week = (monday(number(s.day)) - monday(here)) / 7;
    if (week < 0) put('Earlier', -1, row);
    else put(week === 0 ? 'This week' : week === 1 ? 'Next week' : `Week of ${date(keyed(monday(number(s.day))))}`, week, row);
  }
  return [...groups.values()].sort((a, b) => a.order - b.order).map(({ title, list }) => ({ title, list }));
}

const shown = (out) => out && { line: out.line, text: out.text, table: out.table, files: out.files.map((f) => ({ name: win32.basename(f), kind: kindOf(f) })), sources: out.sources, checked: out.checked };

function whole(raw, { now, doing = [], left = null, moved = null, back = false, guess } = {}) {
  const goal = worded(raw);
  const marks = goal.state === 'done' ? { tight: new Set(), late: new Set() } : strain(goal, now), mineNow = goal.state === 'done' ? [] : mine(goal, now, doing), next = goal.state === 'done' ? null : yours(goal);
  const brief = (s) => s && { id: s.id, title: s.title, who: s.who, state: doing.includes(s.id) ? 'going' : s.state, day: s.day, dayText: s.day ? nice(s.day, now) : '', what: plainly(s.what, goal), minutes: s.minutes, tight: marks.tight.has(s.id), late: marks.late.has(s.id) };
  const walk = way(goal, now), uses = new Map(); // key -> how many steps go by it
  for (const s of goal.steps) for (const k of s.uses) uses.set(k, (uses.get(k) || 0) + 1);
  return { ...summary(goal, now, { left, moved, doing, guess }), aim: goal.done, guess: goal.guess, spent: goal.spent, limit: goal.limit, path: walk.dots, span: walk.span,
    need: goal.state === 'done' ? { decisions: [], steps: [], other: [] } : { decisions: decisions(goal).map((s) => ({ id: s.id, question: s.title, options: s.options, pick: s.pick })), steps: wants(goal), other: others(goal, { left, moved, guess }, now) },
    next: { yours: brief(next), mine: mineNow.map(brief) },
    made: goal.steps.filter((s) => s.out).sort((a, b) => b.at - a.at).map((s) => ({ id: s.id, title: s.title, at: s.at, state: s.state, ...shown(s.out), missing: s.state === 'part' ? lackOf(goal, s) : '', old: shown(s.old) })),
    steps: weeks(goal, now, marks, doing), facts: goal.facts.map((f) => ({ ...f, uses: uses.get(f.key) || 0 })), log: goal.log, undo: !!back,
    early: goal.state === 'done' && goal.due ? between(today(goal.changed), goal.due.day) : null };
}

module.exports = { summary, whole, path, line, kindOf };
