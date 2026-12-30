'use strict';
// What he says when the jobs of a wish are over: short, and true to the count. What needs them comes first, what is not
// complete is never called done, and what was not begun because of something else is said along with that.
const { aloud, lower } = require('../tasks/words');

const WORDS = 45; // that much is listened to. More than this is told as a list of what is done
const NAMES = 4; // and of a longer list so many are named
const COUNT = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const num = (n) => COUNT[n] || String(n);
const big = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] || '');
const whole = (s) => `${s.replace(/[.\s]+$/, '')}${/[!?…]$/.test(s) ? '' : '.'}`;
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const named = (list) => and(list.length > NAMES ? [...list.slice(0, NAMES - 1).map((j) => `“${aloud(j.title)}”`), `${num(list.length - NAMES + 1)} more`] : list.map((j) => `“${aloud(j.title)}”`));

/** 'done', 'yours' (the last step is theirs), 'part' (not all of it, or it could not be checked), 'left' (never begun, as it needed another) or 'bad' */
function kindOf(j, finished) {
  if (j.card?.ready) return 'yours';
  if (j.leftOut) return 'left';
  if ((!j.result && j.kind !== 'hands') || j.fell || j.ended === 'failed') return 'bad'; // the one with the mouse has told itself what came of it
  return !j.ended || finished(j) ? 'done' : 'part';
}

/** What came of one job, in its own words. */
function said(j, kind) {
  const line = j.line || `I couldn’t finish “${j.title}”: ${(j.problem || 'no answer came').replace(/[.\s]+$/, '')}.`;
  const more = kind === 'part' && !/\b(?:missing|incomplete|not complete|broke off|cut off|not all|only what)\b/i.test(line) ? ` That one isn’t complete, so please check it.` : '';
  const left = j.left?.length ? ` So I haven’t begun ${named(j.left)}.` : '';
  return more || left ? `${whole(line)}${more}${left}` : line;
}

const WRITES = /^(?:please )?(?:write|draft|compose)\b/i;
/** What there is to look at now, and needs no sentence of its own: something made in a program, a text, a document. */
const isThing = (j) => !!j.data?.tool || !!j.data?.files?.length || (j.kind === 'think' && WRITES.test(j.text || ''));
/** Several things were made: what they are and where they lie, in one breath, instead of one sentence for each. */
function things(list, kind, { done, of, open }) {
  const good = list.filter((j) => kind.get(j) === 'done' && isThing(j)), rest = list.filter((j) => !good.includes(j));
  if (good.length < 2 || !good.some((j) => j.data?.tool)) return '';
  const all = done === of && !open && !rest.length, filed = good.filter((j) => j.data?.files?.length).length;
  const where = filed === good.length ? ' You’ll find them in Documents, in the folder Bob.' : filed ? ' The files are in Documents, in the folder Bob.' : '';
  return [`${all ? (good.length === 2 ? 'Both are ready' : `All ${num(good.length)} are ready`) : 'Ready'}: ${named(good)}.${where}`, ...rest.map((j) => whole(said(j, kind.get(j))))].join(' ');
}

/**
 * @param jobs those that are told now, in the order in which they are to be told  @param all of the same wish that are over, also those that others went on from
 * @param open how many of the wish are still to come  @param finished (job) => whether others may build on it
 * @returns { title, text, done, of }
 */
function telling(told, { all = told, open = 0, finished }) {
  // One that another went on from is a part of that by now: the essay is in the document with the picture.
  const last = told.filter((j) => !told.some((x) => x !== j && x.after?.includes(j) && kindOf(x, finished) === 'done')), jobs = last.length ? last : told;
  const kind = new Map([...new Set([...jobs, ...all])].map((j) => [j, kindOf(j, finished)])), is = (k, list = jobs) => list.filter((j) => kind.get(j) === k);
  const every = [...kind.keys()], done = is('done', every).length, yours = is('yours', every).length, of = every.length + open;
  const title = jobs.length === 1 && of === 1 ? jobs[0].title : yours ? `${big(num(done))} done, ${yours} need${yours > 1 ? '' : 's'} you` : done === of ? `${of} jobs done` : `${done} of ${of} jobs done`;
  if (jobs.length === 1) {
    const line = said(jobs[0], kind.get(jobs[0]));
    // What was made on the way is a thing of its own, too: the model whose picture is in the essay now.
    const also = every.filter((j) => !jobs.includes(j) && j.data?.tool && kind.get(j) === 'done');
    if (also.length && done === of && kind.get(jobs[0]) === 'done') return { title, done, of, text: `${whole(line)} ${named(also)} ${also.length > 1 ? 'are' : 'is'} there, too.` };
    // Of the others nothing is told any more, so how the wish as a whole went is said here.
    return { title, done, of, text: every.length > 2 && !open && done < of ? `${whole(line)} ${tally({ done, yours, of })}` : line };
  }
  const made = things(jobs, kind, { done, of, open });
  if (made) {
    // What one of them grew out of was asked for as well: the model whose picture is in the essay now.
    const also = every.filter((j) => !jobs.includes(j) && j.data?.tool && kind.get(j) === 'done');
    return { title, done, of, text: also.length && done === of ? `${made} ${named(also)} ${also.length > 1 ? 'are' : 'is'} there, too.` : made };
  }
  // Where a tool has failed at one thing, the others are named as things, too, as they are when all is ready.
  const fell = jobs.some((j) => kind.get(j) === 'bad' && j.kind === 'craft'), lines = jobs.map((j) => (fell && kind.get(j) === 'done' && isThing(j) ? `“${aloud(j.title)}” is ready.` : whole(said(j, kind.get(j))))), short = jobs.length <= 3 && lines.reduce((n, l) => n + words(l), 0) <= WORDS;
  const good = is('done'), rest = jobs.filter((j) => !good.includes(j)), count = done < of && every.length > 2 && !open ? tally({ done, yours, of }) : '';
  if (short) return { title, done, of, text: [count, ...lines].filter(Boolean).join(' ') };
  // The one that the others were for has something to say; of the rest it is enough that they are done.
  const first = good.filter((j) => j.after?.length).slice(0, 1), list = [...good, ...is('done', every).filter((j) => !good.includes(j))].map((j) => lower(aloud(j.title)));
  const what = list.length > NAMES ? [...list.slice(0, NAMES - 1), `${num(list.length - NAMES + 1)} more`] : list;
  const head = !good.length ? '' : count ? `${count.slice(0, -1)}: ${and(what)}.` : `${of > done ? `${big(num(done))} of ${num(of)}` : done === 2 ? 'Both' : `All ${done}`} are done: ${and(what)}.`;
  return { title, done, of, text: [...first.map((j) => whole(said(j, 'done'))), head || count, ...rest.map((j) => whole(said(j, kind.get(j))))].filter(Boolean).join(' ') };
}

/** "Three of four are done", "Three are done and one needs you". */
function tally({ done, yours, of }) {
  if (yours) return `${big(num(done))} ${done === 1 ? 'is' : 'are'} done and ${num(yours)} need${yours > 1 ? '' : 's'} you.`;
  return done ? `${big(num(done))} of ${num(of)} ${done === 1 ? 'is' : 'are'} done.` : 'None of it is done.';
}

module.exports = { telling, kindOf, num, isThing };
