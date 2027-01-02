'use strict';
// What is said about the jobs beside the one in front: which of them is meant, and what should become of it. "How are they
// doing", "stop the second one", "do the hotel first", "add Lisbon to that comparison". Only when it is plain: what could as
// well be about the job in front is left to that.
const { Opened } = require('../opening');
const { meant } = require('./phrases');

const HI = '(?:(?:ok(?:ay)?|hey|and|so|now|oh|alright|bob|please|wait|actually|can you|could you|would you|just|also)[, ]+)*';
const tidy = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/,? (?:please|bob|thanks|thank you|for me|for now|right now|now|yet|by now|so far|then)$/i, '');
const re = (s) => new Opened(`^${HI}${s}$`, 'i');

const JOBS = '(?:jobs?|tasks?|things?|searche?s?|helpers?|ones?|bobs)';
const OTHERS = `(?:they|those|these|(?:the |all (?:the |of the )?|your |my )?(?:other |background )?${JOBS}(?: in the background| on the side| behind)?|the others?|the rest|everything(?: else)?|everyone|all of them|all that)`;
const ALL_OF = [
  `how(?:'s| is| are|'re) ${OTHERS} (?:doing|going|coming along|getting on|looking)`, `how(?:'s| is| are|'re) ${OTHERS.replace('they|', '')}`,
  `what(?:'s| is| are|'re) ${OTHERS} (?:doing|up to|at)`, `(?:is|are) ${OTHERS} (?:done|finished|ready|all done)`,
  `how many ${JOBS} (?:do you have|are (?:there|running|going|left)|have you got)(?: (?:going|running|left|on|at once))?`, `what (?:else )?(?:are|have) you (?:got )?(?:going|running|working on|doing) (?:in the background|on the side|alongside|at the same time)`,
  "what(?:'s| is) (?:going on|running|happening) (?:in the background|on the side|alongside)", `(?:any(?:thing)? |are there any )?(?:news|updates?|results?|progress)(?: (?:from|on|about|with) ${OTHERS})?`, `status(?: report| update)?(?: (?:of|on) ${OTHERS})?`, `(?:give me|what(?:'s| is)) (?:a|the) (?:status|update|status update|progress)(?: (?:of|on) ${OTHERS})?`,
  'what have you (?:got|done)',
].map(re);
const NAMED = '(?:the |that |my |your )?(.{2,50}?)(?: (?:job|task|one|search|research|thing|comparison|report))?';
const ONE_OF = [`how(?:'s| is| are|'re) ${NAMED} (?:doing|going|coming along|getting on|looking)`, `(?:is|are) ${NAMED} (?:done|finished|ready)`, `(?:any (?:news|updates?|progress)|what(?:'s| is) the (?:status|progress)) (?:from|on|about|with|of) ${NAMED}`, `what about ${NAMED}`, `(?:have|did) you (?:find|found|get|got) ${NAMED}`].map(re);

const NTH = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5, last: -1, 'second last': -2, other: 'other', next: 0 };
const ORDINAL = `(?:the |that )?(${Object.keys(NTH).sort((a, b) => b.length - a.length).join('|')})(?: (?:job|task|one|thing|search))?`;
const DOES = [['drop', '(?:stop|cancel|drop|forget(?: about)?|abort|kill|scrap|skip|leave|never ?mind|delete|remove|get rid of|don\'t (?:do|bother with|need|worry about))'], ['pause', '(?:pause|hold|suspend|freeze)'], ['resume', '(?:resume|unpause|continue|carry on with|go on with)']];
const COUNTED = [...DOES.map(([act, does]) => [act, re(`${does} ${ORDINAL}`)]), ['first', re(`(?:do|start|finish) ${ORDINAL} (?:first|next|before the (?:others?|rest))`)], ['first', re(`${ORDINAL} (?:is|has) (?:more |most )?(?:urgent|important|priority)`)]];
// "The one" and "it" are never enough: these go by a name.
const BY_NAME = [['drop', re(`(?:forget about|skip|leave|don't (?:do|bother with|worry about)|never ?mind|we don't need|i don't need) ${NAMED}(?: any ?more)?`)], ['first', re(`${NAMED} (?:is|has) (?:more |most |very |really )?(?:urgent|important|priority|top priority)`)], ['first', re(`(?:prioriti[sz]e|hurry(?: up)?(?: with)?) ${NAMED}`)]];

const LOOKED = '(?:comparison|search|research|results?|report|list|table|job|task|one|lookup)';
const ADDS = [
  re(`(?:(add|include|put|take in|throw in|leave out|remove|drop|exclude|skip) (.{2,80}?) (?:to|in|into|on|with|from|of|for) (that|the|your|this|my)(?: (.{2,50}?))? (${LOOKED})(?: (?:too|as well|also))?)`),
  re(`(?:(make|limit|keep|restrict|narrow|change|extend|filter) (that|the|your|my)(?: (.{2,50}?))? (search|comparison|research|job|report|lookup)((?: |,).{2,100}))`),
];

/**
 * @param of { sides: jobs that are not over and not in front, in the order in which they are shown; listed: the ids that he has just told, in his order; past: what is over, the latest first; running }
 * @returns { act: 'status', job?, past? } | { act: 'drop' | 'pause' | 'resume' | 'first', job } | { act: 'tell', job, text } | { act: 'more', past, text }, or null
 */
function about(text, { sides = [], listed = [], past = [], running = false } = {}) {
  const t = tidy(text), any = sides.length > 0;
  if (any && ALL_OF.some((r) => r.test(t))) return { act: 'status' };
  for (const r of any || past.length ? ONE_OF : []) {
    const m = r.exec(t), job = m && meant(m[1], sides), over = m && !job && past.find((p) => meant(m[1], [p]));
    if (job) return { act: 'status', job };
    if (over && any) return { act: 'status', past: over };
  }
  if (any) for (const [act, r] of COUNTED) {
    const m = r.exec(t), nth = m && NTH[m[1].toLowerCase()];
    if (!m) continue;
    // What he has just told them counts first, then what the list shows.
    const told = listed.map((id) => sides.find((j) => j.id === id)).filter(Boolean), list = told.length > 1 ? told : sides;
    if (nth === 'other' ? list.length !== 1 && !(running && list.length === 1) : list.length < 2) return null;
    const job = nth === 'other' ? list[0] : list.at(nth);
    return job ? { act, job } : null;
  }
  if (any) for (const [act, r] of BY_NAME) {
    const m = r.exec(t), job = m && meant(m[1], sides);
    if (job) return { act, job };
  }
  for (const [i, r] of ADDS.entries()) {
    const m = r.exec(t);
    if (!m) continue;
    // "Add eggs to my list" is about the one that they keep here, whatever is being looked for meanwhile.
    if ((i ? m[2] : m[3]).toLowerCase() === 'my' && /^list$/i.test(i ? m[4] : m[5]) && !(i ? m[3] : m[4])) continue;
    const name = i ? m[3] : m[4], kind = i ? m[4] : m[5], text2 = t.replace(new RegExp(`^${HI}`, 'i'), ''), find = (list) => pick(list, name || '', kind);
    const job = find(sides);
    if (job) return { act: 'tell', job, text: text2 };
    const over = !running || name ? find(past.filter((p) => p.state === 'done' && Date.now() - p.over < 30 * 60e3)) : null;
    return over ? { act: 'more', past: over, text: text2 } : null;
  }
  return null;
}

const COMPARES = /\b(?:compar\w+|versus|vs|against|best|cheapest|which)\b/i;
/** "That comparison" of one that compares, "the hotel search" by its name; null when more than one fits as well. */
function pick(list, name, kind) {
  if (name) return meant(name, list);
  const looks = list.filter((j) => j.kind === 'web' || j.kind === 'think');
  const fits = /^comparison$/i.test(kind) ? looks.filter((j) => COMPARES.test(`${j.title} ${j.text || j.ask}`)) : looks;
  return fits.length === 1 || (fits.length && fits[0].over) ? fits[0] : looks.length === 1 ? looks[0] : null;
}

module.exports = { about };
