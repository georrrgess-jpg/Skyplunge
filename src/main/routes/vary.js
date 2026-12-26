'use strict';
// A route that worked, for something else of the same kind: "download the March statement" went so and so, and now
// it is April, or only "the same for April". What was named in the request takes its place in every line of the
// route and in the words that prove it. This is only gone without the model when the route has proven itself, and
// each stage is waited for; at the first surprise the model takes over, as with any route.
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split(' ');
const KINDS = [
  ['month', new RegExp(`^(?:${MONTHS.join('|')})$`, 'i')],
  ['day', new RegExp(`^(?:${DAYS.join('|')})$`, 'i')],
  ['year', /^(?:19|20)\d\d$/],
  ['number', /^\d{1,4}$/],
  ['file', /^[\p{L}\p{N}_-]+\.[a-z]{2,4}$/iu],
];
const kindOf = (word) => KINDS.find(([, test]) => test.test(word))?.[0] || '';

// "The same for May", "and now for June", "do that with report.docx", "now the June one".
const LEAD = '(?:(?:ok(?:ay)?|great|good|thanks|perfect|and|now|then|please|bob|can you|could you)[, ]+)*';
const TAIL = '(?:[, ]+(?:please|too|as well|now|next|also))*[.!?]*$';
const SHORT = [
  `(?:do |make |get |give me |open |show me |i (?:also )?(?:need|want) )?(?:exactly )?the same(?: (?:thing|one))?(?: again)? (?:for|with|but(?: (?:for|with))?) (.+?)`,
  `(?:do|repeat) (?:that|this|it)(?: (?:again|once more))? (?:for|with) (.+?)`,
  `(?:for|with) (.+?)`,
  `(?:what about |how about )?the (\\S+)(?: one)?`,
].map((s) => new RegExp(`^${LEAD}${s}${TAIL}`, 'i'));

/** What a short follow-up names, or ''. */
const named = (text) => {
  for (const one of SHORT) {
    const found = one.exec(text.replace(/[‘’]/g, "'").trim())?.[1];
    if (found) return found.replace(/^(?:the|my) /i, '').replace(/["“”']/g, '').trim();
  }
  return '';
};

const SMALL = /^(?:an?|the|my|me|our|us|please|just)$/i; // make no difference to what is asked
const split = (s) => s.replace(/[.!?]+$/, '').split(/\s+/).filter((w) => w && !SMALL.test(w));
const bare = (w) => w.toLowerCase().replace(/^["'“‘(]+|["'”’),;:]+$/g, '');
// With these in it, it is more than a name: another step, a choice, or something that has to be looked at first.
const MORE = /\b(?:and|or|then|but|not|all|every|each|both|any|other|another|latest|newest|last|first|next|previous|this|that|these|those|it|them|my|your|from|to|in|on|at|with|for|of|by|as|the|an?)\b|[,;:?\\{}|<>]/i;

/** "Download the March statement again" and "download the April statement": what stands in the one place where they differ. */
function slot(before, now) {
  const a = split(before), b = split(now);
  let from = 0, end = 0; // the first word says what to do, which is never what is changed
  while (from < Math.min(a.length, b.length) && bare(a[from]) === bare(b[from])) from++;
  while (end < Math.min(a.length, b.length) - from && bare(a.at(-1 - end)) === bare(b.at(-1 - end))) end++;
  const old = a.slice(from, a.length - end).map((w) => w.replace(/^["'“‘(]+|["'”’),;:]+$/g, '')).join(' '), neu = b.slice(from, b.length - end).map((w) => w.replace(/^["'“‘(]+|["'”’),;:]+$/g, '')).join(' ');
  if (!old || !neu || split(old).length > 4 || split(neu).length > 4 || !from || from + end < 2 || MORE.test(old) || MORE.test(neu)) return null;
  return kindOf(old) === kindOf(neu) ? { old, neu } : null;
}

/** The last request with this instead of what it had of the same kind, or ''. Only where there is one such place. */
function filled(last, value) {
  const kind = kindOf(value), at = kind ? split(last).filter((w) => kindOf(bare(w)) === kind) : [];
  return at.length === 1 ? last.replace(at[0], () => at[0].replace(bare(at[0]).length === at[0].length ? at[0] : new RegExp(bare(at[0]), 'i'), value)) : '';
}

const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** @returns the lines with the new words in the place of the old, and in how many of them they were */
function put(lines, { old, neu }) {
  let n = 0;
  const forms = [[old, neu], [encodeURIComponent(old), encodeURIComponent(neu)], [old.replace(/ /g, '+'), neu.replace(/ /g, '+')], [old.replace(/ /g, '-'), neu.replace(/ /g, '-')]];
  const same = (like, s) => (like === like.toLowerCase() ? s.toLowerCase() : s);
  const out = lines.map((l) => {
    for (const [from, to] of forms) {
      const one = new RegExp(`(?<![\\p{L}\\p{N}])${escaped(from)}(?![\\p{L}\\p{N}])`, 'giu');
      if (one.test(l)) return n++, l.replace(one, (was) => same(was, to));
    }
    return l;
  });
  return { lines: out, n };
}

/**
 * The route for a request that differs from a known one in a single name, date or number.
 * @param list of routes, see routines.js  @param last the request before this one, for "the same for May"
 * @returns { route, text: the whole request, lines, end, proofs: how often this route has worked, whatever stood in that place } or null
 */
function vary(list, text, last = '') {
  const value = last && named(text), whole = value ? filled(last, value) : text;
  if (!whole) return null;
  let best = null;
  for (const r of [...list].reverse()) {
    const gap = r.sure && slot(r.ask, whole);
    if (!gap) continue;
    const { lines, n } = put(r.lines, gap), end = put([r.end || ''], gap);
    // It has to be on the way, or nothing would be different, and what comes up in the end has to show it.
    if (!n || !(end.n || r.lines.some((l) => /^(?:press|open|file|tab)\b/.test(l) && put([l], gap).n))) continue;
    const alike = list.filter((x) => {
      if (x === r) return true;
      const g = x.sure && slot(r.ask, x.ask);
      return !!g && put(r.lines, g).lines.join('\n') === x.lines.join('\n');
    });
    const proofs = alike.some((x) => x.alone) ? 0 : alike.reduce((s, x) => s + x.wins, 0);
    if (!best || proofs > best.proofs) best = { route: r, text: whole, lines, end: end.lines[0], proofs, gap };
  }
  return best;
}

module.exports = { vary, slot, named, filled, put };
