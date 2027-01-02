// The words of the page "Goals" that are put together from numbers and days. Without anything of the page, so that they can
// be tried by themselves. What Bob says aloud about goals stands in main/goals/tell.js.

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export const upper = (s) => String(s || '').replace(/^\p{L}/u, (c) => c.toUpperCase());
const number = (n) => NUMBERS[n] || String(n);
export const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
/** "2 steps" in the middle of a sentence is "two steps". */
const some = (n, one, more = `${one}s`) => `${number(n)} ${n === 1 ? one : more}`;
const listed = (all) => (all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
/** By name up to two, else by number. */
const named = (titles) => (titles.length > 2 ? some(titles.length, 'step') : listed(titles.map((t) => `“${t}”`)));

/** 0.42 → "42 cents", 1.2 → "$1.20" */
export function cents(usd) {
  const n = Math.round((Number(usd) || 0) * 100);
  return n >= 100 ? `$${(n / 100).toFixed(2).replace(/\.00$/, '')}` : !n && usd > 0 ? 'less than a cent' : many(n, 'cent');
}
/** "42 of 50 cents", "$1.20 of $2" */
export const share = (spent, limit) => (limit < 0.995 ? `${Math.round(spent * 100)} of ${cents(limit)}` : `${cents(spent)} of ${cents(limit)}`);
export function minutes(n) {
  if (!n) return '';
  if (n === 1) return 'about a minute';
  return n < 60 ? `about ${n} minutes` : n % 60 ? `about ${Math.floor(n / 60)} h ${n % 60} min` : `about ${many(n / 60, 'hour')}`;
}
/** The limits that can be chosen: a few round ones, the one that holds, and none below what has been spent. */
export function limits({ limit, spent }) {
  const all = [0.25, 0.5, 1, 2, 5, 10].filter((x) => x > spent + 0.02);
  return [...new Set([...all, limit])].sort((a, b) => a - b);
}
/** What it takes for the steps that the limit holds back, up to the next five cents. The runner wants half as much again in reserve. */
export const enough = ({ limit, spent }, usd) => Math.max(Math.ceil((spent + usd * 1.6) * 20 - 1e-6) / 20, Math.round((limit + 0.05) * 100) / 100);

/** { big, small }: "19 days", "to the departure · 9 March" */
export function dueWords(due) {
  if (!due) return { big: 'No day yet', small: '' };
  const what = due.is ? `the ${due.is}` : 'the day', date = /\d/.test(due.text) ? ` · ${due.text}` : '';
  if (due.left < 0) return { big: many(-due.left, 'day'), small: `since ${what}${date}` };
  if (due.left < 2) return { big: due.left ? 'Tomorrow' : 'Today', small: due.is ? `is ${what}` : 'is the day' };
  return { big: many(due.left, 'day'), small: `to ${due.is ? what : 'go'}${date}` };
}
/** The same on a card, in one line. */
export const dueLine = (due) => (!due ? 'No day yet' : due.left < 0 ? `was ${due.text}` : due.left < 2 ? upper(due.text) : `in ${due.left} days`);

const NOT = {
  past: 'That day has gone by.', binds: 'That needs your name or your money, so it stays yours.', hands: 'That takes your own hands. “Do it with me” is what I can offer.', sum: 'That can’t be a budget. How much is it?', gone: 'That step is no longer there.', over: 'That step is done already.', empty: 'There is nothing to keep yet.',
  full: 'There is no room for more.', last: 'It is the only step. Forget the goal instead.', answer: 'Write what you decide.', first: 'What it builds on has to come first.', 'no-result': 'There is no result yet.', 'same-day': 'It is on that day already.', wrong: 'I can’t read that.',
};
/** Why a change was not made. */
export const refusal = (did) => (did?.refused?.length ? NOT[did.refused[0].why] || NOT.wrong : '');

/** What a change would touch: "I move two steps, and do one again for about 7 cents." @param title (id) => the title of a step
 *  @param before ids of those that are late already, which is no news
 *  @param room dollars that are left of the limit, when that is known;  made: it has been kept, and is no longer a "would" */
export function touches(did, title = () => '', before = [], { room = Infinity, made = false } = {}) {
  if (!did) return '';
  if (did.refused?.length) return refusal(did);
  const names = (ids) => ids.map(title).filter(Boolean), moved = names(did.moved || []), again = names(did.stale || []), look = names(did.look || []), late = names([...(did.lay?.late || [])].filter((id) => !before.includes(id)));
  const parts = [moved.length && `I ${made ? 'have moved' : 'move'} ${named(moved)}.`, again.length && (did.asks
    ? `${again.length === 1 ? `The result of ${named(again)}` : upper(named(again))} ${made ? (again.length === 1 ? 'is' : 'are') : 'would be'} out of date. Doing ${again.length === 1 ? 'that' : 'them'} again costs about ${cents(did.usd)}${did.usd > room ? ', more than the limit has left' : ''}; I ${made ? 'wait for your word' : 'ask first'}.`
    : `I do ${named(again)} again, for about ${cents(did.usd)}.`), look.length && `Please look at ${named(look)} again.`].filter(Boolean);
  const first = parts.length ? parts.join(' ') : 'Nothing else changes.';
  return late.length ? `${first} Then ${named(late)} ${late.length === 1 ? 'is' : 'are'} late.` : first;
}

/** "Done, two days early" */
export const ended = (early) => (early === null || early === undefined ? 'Done' : early > 0 ? `Done, ${some(early, 'day')} early` : early === 0 ? 'Done, just in time' : `Done, ${some(-early, 'day')} late`);

/** Why a step wants a word, as a sentence. */
export function why({ state, why: what, lack = '' }) {
  if (state === 'look') return `${lack || 'You have done this, but something has changed since.'} Does it still hold?`;
  if (state === 'part') return lack || 'Something is missing.';
  if (state === 'failed') return `It didn’t work. ${lack ? `${lack} ` : ''}The rest goes on.`;
  if (what === 'press') return 'It needs a program that I start only when you say so.';
  return `${upper(what || 'You stopped it')}.`;
}
/** What the buttons for it say. */
export const WAYS = { take: ['It’s good enough', 'It still holds'], again: ['Try again', 'Open it again'], mine: ['Take it over'], press: ['Start it'], skip: ['Leave it out'] };

/** How a goal stands, the same in the list, on its page and in what he says: { text, tone } */
export function standing(g, { awake = true, offline = false, key = true } = {}) {
  if (g.state === 'done') return { text: 'Done', tone: 'good' };
  if (g.state === 'draft') return { text: 'Not begun yet', tone: '' };
  if (g.state === 'paused') return { text: 'Paused', tone: '' };
  const waits = g.needs ? `${some(g.needs, 'thing waits', 'things wait')} for you` : '';
  if (g.late) return { text: `A step is late${waits && `, ${waits}`}`, tone: 'late' };
  if (waits) return { text: upper(waits), tone: 'ask' };
  if (!awake) return { text: 'Resting', tone: '' };
  if (offline || !key) return { text: offline ? 'Offline' : 'Needs a key', tone: 'ask' };
  return { text: g.due ? 'On time' : 'Going well', tone: 'good' };
}
/** The day after, for "Not today". Counted by the calendar, never by 24 hours. */
export function dayAfter(day, by = 1) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + by);
  return d.toISOString().slice(0, 10);
}
/** The first lines of a text, without the marks of its writing. */
export const plain = (md, most = 220) => {
  const text = String(md || '').split('\n').filter((l) => !/^\s*\|/.test(l)).join(' ').replace(/^#+\s*|\*\*|(?:^|\s)[-•]\s(?=\S)|\[([^\]]*)\]\([^)]*\)/g, (m, t) => t ?? ' ').replace(/\s+/g, ' ').trim();
  return text.length > most ? `${text.slice(0, most).replace(/\s+\S*$/, '')}…` : text;
};
