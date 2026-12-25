'use strict';
// When a card comes back. Each has a gap in days that grows with every time it was known and an ease that
// says by how much; one that was not known comes back in the same round and the next day. Days are whole
// days of the user's own calendar, counted from 1970, so that neither the hour nor summer time matters.
const DAY = 86400e3;
const NEW_A_DAY = 10; // cards never seen before, unless an exam needs more
const ROUND = 20; // cards in one quiz
const EASE = 2.5, LEAST = 1.3, MOST = 2.8, LONGEST = 365;
const WEAK = 0.6; // of a topic's answers; below that it comes up more often

const WORTH = { right: 1, almost: 0.5, wrong: 0 };

const dayOf = (at = Date.now()) => {
  const d = new Date(at);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
};
/** The first moment of such a day. */
const startOf = (day) => {
  const d = new Date(day * DAY);
  return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()).getTime();
};

const fresh = () => ({ ease: EASE, gap: 0, due: null, first: null, last: null, marks: [] });

/** No later than the day before the exam, while there is one to come. */
function before(due, today, exam) {
  return exam && exam > today ? Math.min(due, Math.max(today + 1, exam - 1)) : due;
}

/**
 * What a card knows about itself after an answer.
 * @param c { ease, gap, due, first, last, marks }  @param mark 'right' | 'almost' | 'wrong'  @returns the same, anew
 */
function review(c, mark, today, exam = null) {
  const marks = [...c.marks, WORTH[mark]].slice(-8);
  const next = { ...c, marks, first: c.first ?? today, last: today };
  // Once a day counts. What is asked again in the same round is for learning, not for the calendar.
  if (c.last === today) return { ...c, marks: mark === 'wrong' ? marks : c.marks };
  if (mark === 'wrong') return { ...next, ease: Math.max(LEAST, c.ease - 0.2), gap: 1, due: today + 1 };
  if (c.due !== null && c.due > today) return next; // asked before its day: that it was known says little
  // Brought forward for an exam it has not waited its gap: the gap stays, or two days would count as weeks.
  if (mark === 'right' && c.last !== null && today - c.last < c.gap) return { ...next, due: before(today + c.gap, today, exam) };
  const waited = c.last === null ? 0 : today - c.last, gap = c.gap + Math.max(0, waited - c.gap) / 2; // it was known longer than planned
  const grown = mark === 'almost' ? Math.max(1, Math.round(gap * 1.2)) : c.gap === 0 ? 1 : c.gap === 1 ? Math.max(3, Math.round(gap)) : Math.max(c.gap + 1, Math.round(gap * c.ease));
  const ease = mark === 'almost' ? Math.max(LEAST, c.ease - 0.1) : Math.min(MOST, c.ease + 0.05);
  return { ...next, ease, gap: Math.min(LONGEST, grown), due: before(today + Math.min(LONGEST, grown), today, exam) };
}

/** How many cards never seen before may come today, so that all of them have been before the exam. */
function allowance(cards, today, exam = null) {
  const seenToday = cards.filter((c) => c.first === today).length, left = cards.filter((c) => c.due === null).length;
  const days = exam && exam > today ? exam - today : 0;
  return Math.min(left, Math.max(0, Math.max(NEW_A_DAY, days ? Math.ceil((left + seenToday) / days) : 0) - seenToday));
}

const isDue = (c, today, exam = null) => c.due !== null && (exam && exam > today ? Math.min(c.due, exam - 1) : c.due) <= today && c.last !== today;
/** @returns { back, fresh, all }: cards that come back today, those that are new, and both */
function dueOn(cards, today, exam = null) {
  const back = cards.filter((c) => isDue(c, today, exam)).length, fresh = allowance(cards, today, exam);
  return { back, fresh, all: back + fresh };
}

/** Between 0 and 1: how well it sits, by the last answers and by how long ago that was. null for one never seen. */
function strength(c, today) {
  if (!c.marks.length) return null;
  let sum = 0, all = 0;
  c.marks.forEach((m, i) => ((sum += m * (i + 1)), (all += i + 1)));
  const late = Math.max(0, today - (c.last ?? today) - Math.max(1, c.gap));
  return (sum / all) * 0.9 ** (late / Math.max(1, c.gap));
}

/** @returns [{ topic, cards, seen, strength or null, weak }], the weakest first and those never seen last */
function topics(cards, today) {
  const by = new Map();
  for (const c of cards) by.set(c.topic, [...(by.get(c.topic) || []), c]);
  return [...by].map(([topic, list]) => {
    const known = list.map((c) => strength(c, today)).filter((s) => s !== null);
    const mean = known.length ? known.reduce((a, b) => a + b, 0) / known.length : null;
    return { topic, cards: list.length, seen: known.length, strength: mean, weak: mean !== null && mean < WEAK };
  }).sort((a, b) => (a.strength ?? 2) - (b.strength ?? 2) || a.topic.localeCompare(b.topic));
}

/**
 * The cards of one quiz, in their order.
 * @param all also those whose day has not come, the weakest first, for whoever wants to practise all the same
 */
function round(cards, today, { exam = null, most = ROUND, all = false } = {}) {
  const how = new Map(topics(cards, today).map((t) => [t.topic, t.strength ?? 1]));
  const weakFirst = (a, b) => how.get(a.topic) - how.get(b.topic) || (a.due ?? 0) - (b.due ?? 0);
  const back = cards.filter((c) => isDue(c, today, exam)).sort(weakFirst).slice(0, most);
  const fresh = cards.filter((c) => c.due === null).slice(0, Math.min(allowance(cards, today, exam), most - back.length));
  // One of every four that come back is followed by a new one, so that neither all the hard nor all the new ones come at once.
  const out = [], step = fresh.length ? Math.max(1, Math.floor(back.length / fresh.length)) : Infinity, rest = [...fresh];
  back.forEach((c, i) => (out.push(c), (i + 1) % step === 0 && rest.length && out.push(rest.shift())));
  out.push(...rest);
  const others = cards.filter((c) => !out.includes(c) && c.last !== today), room = most - out.length;
  const weak = others.filter((c) => c.due !== null && how.get(c.topic) < WEAK).sort(weakFirst);
  const more = all ? [...others.filter((c) => c.due !== null).sort((a, b) => strength(a, today) - strength(b, today)), ...others.filter((c) => c.due === null), ...cards.filter((c) => c.last === today && !out.includes(c)).sort((a, b) => strength(a, today) - strength(b, today))] : out.length ? weak.slice(0, 3) : [];
  return [...out, ...more.slice(0, Math.max(0, room))];
}

/** Those they had trouble with, the worst first: missed at the last try, or known less than two times in three. */
function hard(cards, today) {
  const trouble = (c) => c.marks.length > 0 && (c.marks.at(-1) < 1 || strength(c, today) < 0.66);
  return cards.filter(trouble).sort((a, b) => strength(a, today) - strength(b, today));
}

module.exports = { hard, dayOf, startOf, fresh, review, allowance, isDue, dueOn, strength, topics, round, ROUND, NEW_A_DAY, WEAK };
