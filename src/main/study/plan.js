'use strict';
// The way to an exam, day by day: how many cards, how long, when to try an exam and when to rest. It is worked out anew each
// time from what is known by then, so a day that was missed or went badly changes the days that follow.
const { allowance, isDue, dueOn, review, NEW_A_DAY } = require('./schedule');

const MOST = 42, WITHOUT = 14; // days ahead, with an exam and without one
const SECONDS = 20; // for a card
const minutesFor = (cards) => (cards ? Math.max(1, Math.round((cards * SECONDS) / 60)) : 0);

/** The days on which a whole exam is tried out. */
function trials(today, exam, cards) {
  const left = exam - today;
  return cards < 5 ? [] : left >= 9 ? [exam - 6, exam - 2] : left >= 3 ? [exam - 2] : [];
}

/**
 * @param o { exam: day or null, pace: new cards a day, done: cards answered today }
 * @returns [{ day, kind: 'cards' | 'test' | 'light' | 'free' | 'exam', back, fresh, all, minutes, done }]
 */
function planOf(cards, today, { exam = null, pace = NEW_A_DAY } = {}) {
  const ahead = exam !== null && exam >= today ? exam : null, end = ahead === null ? today + WITHOUT - 1 : Math.min(ahead, today + MOST - 1), tests = ahead === null ? [] : trials(today, ahead, cards.length), out = [];
  let now = cards;
  for (let day = today; day <= end; day++) {
    if (day === ahead) {
      out.push({ day, kind: 'exam', back: 0, fresh: 0, all: 0, minutes: 0 });
      break;
    }
    const due = dueOn(now, day, ahead, pace), test = tests.includes(day);
    let room = allowance(now, day, ahead, pace);
    // As if they were all known. Those that are not come back sooner, which the plan of the next day knows.
    now = now.map((c) => (isDue(c, day, ahead) || (c.due === null && room-- > 0) ? { ...c, ...review(c, 'right', day, ahead) } : c));
    out.push({ day, ...due, kind: test ? 'test' : ahead !== null && day === ahead - 1 && day > today ? 'light' : due.all ? 'cards' : 'free', minutes: minutesFor(due.all) + (test ? 10 : 0) });
  }
  if (out[0]) out[0].done = cards.filter((c) => c.last === today).length;
  return out;
}

/** The day by which every card has been seen once, or null when there is nothing new. */
const seenBy = (plan) => plan.findLast((d) => d.fresh > 0)?.day ?? null;

module.exports = { planOf, seenBy, minutesFor };
