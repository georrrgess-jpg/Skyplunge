'use strict';
// One question with several answers: "There are two: HOLIDAY and drive F. Which one?" Whoever asks such a thing gives the
// answers there are, and gets back which was meant, however it is put: "the holiday one", "F", "the second", "the later
// one", "both", "not the installer", "yeah go on". What is not clear is said to be unclear and never taken for a yes; and
// what is no answer at all goes on its way as a new wish. Nothing is done in here.
const { classifyAnswer } = require('../risk');
const { plain, telling, near, place, ONES } = require('./words');

const ALL = /^(?:(?:yes|yeah|do|take|use|delete|remove|open|eject|stop|cancel|close)[, ]+)?(?:to )?(?:both|all|everything|every one|each(?: one)?|the (?:whole )?lot|all (?:two|three|four|five|\d+))(?: of (?:them|those|these|it))?$/i;
const NONE = /^(?:no[, ]+)?(?:neither|none|nothing|not any|never ?mind|forget (?:it|about it)|leave (?:it|them|everything)(?: (?:be|alone|as (?:it is|they are)))?|cancel(?: (?:it|that))?|skip (?:it|that)|no(?: thanks| thank you)?|nope|nah|don't(?: do (?:it|that))?|not now|stop)(?: (?:of (?:them|those|these)|one))?$/i;
const SHOW = /^(?:(?:show|tell) me (?:first )?)?(?:what(?:'s| is| would| will|'ll)?|which(?: ones)?|where) (?:would|will|goes?|are|is|happens?|that|they|it|you|exactly|did you find|files?|ones?).{0,40}$|^(?:show me(?: (?:them|the list|first|which))?|which(?: ones)?|like what|such as|what are they|what are those|details?)$/i;
const YES = /^(?=.*\b(?:yes|yeah|yep|yup|ya|sure|okay|ok|alright|right|fine|please|definitely|absolutely|of course|go|do|carry|make it so|good|why not)\b)(?:(?:oh|well|um+|uh+|ah|okay|ok|alright|right)[, ]+)*(?:(?:yes|yeah|yep|yup|ya|sure|okay|ok|alright|right|fine|please|definitely|absolutely|of course)[, ]*)*(?:go on(?: then)?|go ahead|go for it|do it|do that|do so|let's do (?:it|that)|please do|carry on|make it so|sounds good|why not|that's (?:fine|right|it|okay|good|correct))?[, ]*(?:then|please|thanks)?$/i;
const MAYBE = /\b(?:maybe|perhaps|i (?:guess|think|suppose)|not sure|dunno|don't know|probably|might|hm+|wait|hold on|but|if|unless|later|first)\b/i;
// Words that only go round the name.
const AROUND = /^(?:(?:i (?:mean|meant|said|want|think|'d like|would like)|it's|that's|make it|take|use|pick|choose|go (?:with|for)|let's (?:do|go with|take|use)|do|try|give me|with|the|my|just|only|for|on|to|please|no|yes|yeah|okay|ok|well|oh|and)[,\s]+)+/i;
const TIME = /^(?:(?:the|my|at|for|around|about) )*(half past |quarter past |quarter to )?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)(?::(\d\d)| (thirty|fifteen|forty five|forty-five|o'clock))?(?: ?([ap])\.?m\.?)?(?: (?:in the (morning|afternoon|evening)|at (night)))?(?: one)?$/i;
const PART = { morning: [0, 12], noon: [11, 14], afternoon: [12, 18], evening: [17, 24], night: [19, 30] };

/** Minutes of the day that a time may stand for: "seven" is 7:00 and 19:00. */
function clock(said) {
  const m = TIME.exec(said);
  if (!m) return null;
  const w = m[2].toLowerCase();
  let h = w === 'noon' ? 12 : w === 'midnight' ? 0 : ONES[w] || Number(w), min = Number(m[3] || { thirty: 30, fifteen: 15, 'forty five': 45, 'forty-five': 45 }[m[4]?.toLowerCase()] || 0);
  if (h > 24 || min > 59) return null;
  if (m[1]) (min = /half/i.test(m[1]) ? 30 : 15), /to/i.test(m[1]) && ((min = 45), h--);
  const pm = /^p/i.test(m[5] || '') || /afternoon|evening/i.test(m[6] || '') || !!m[7], am = /^a/i.test(m[5] || '') || /morning/i.test(m[6] || '');
  const at = (((h % 12) + 12) % 12) * 60 + min;
  return pm ? [at + 720] : am ? [at] : h > 12 ? [at + 720] : w === 'noon' ? [720] : w === 'midnight' ? [0] : [at, at + 720];
}
const minutes = (time) => { const d = new Date(time); return d.getHours() * 60 + d.getMinutes(); };

/**
 * @param question what he asks  @param options [{ label, words: more names for it, time: when it is, any: what the asker wants to have with it }]
 * @param many whether several may be taken, and a plain yes means all of them  @param verbs what may stand before a name: "eject"
 * @param refine whether "only the pictures" and "not the installer" take a part of them (when many, always)
 */
function choice({ question = '', options = [], many = false, refine = many, verbs = '' }) {
  const known = options.map((o) => ({ o, words: telling([o.label, ...[].concat(o.words || [])].join(' ')), label: plain(o.label).toLowerCase(), raw: [o.label, ...[].concat(o.words || [])].join(' ').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [] }));
  const verb = verbs && new RegExp(`^(?:${verbs}) `, 'i');
  const timed = options.filter((o) => Number.isFinite(o.time));

  /** Which of them one piece of the answer names. @returns options, [] for none of them */
  function named(said) {
    let s = said.toLowerCase().trim().replace(/[.,!?;:]+$/, '');
    // An answer in the very words that were given for it: "only that one", of which nothing would be left below.
    const exact = options.filter((o) => [].concat(o.words || []).some((w) => String(w).toLowerCase() === s));
    if (exact.length === 1) return exact;
    if (verb) s = s.replace(verb, '');
    s = (s.replace(AROUND, '').trim() || s).replace(/^(?:one|ones) (?:about|at|for|with|called|from|in|on|to|that(?:'s| is)?)(?: the)? /, '');
    const n = place(s) ?? place(`the ${s}`);
    if (n !== null && !known.some((k) => k.words.includes(s))) return [options.at(n)].filter(Boolean);
    const bare = s.replace(/ ones?$/, '').replace(/^(?:the|my) /, '');
    const same = known.filter((k) => k.label === bare || k.label === s);
    if (same.length) return same.map((k) => k.o);
    if (timed.length > 1) {
      const by = [...timed].sort((a, b) => a.time - b.time);
      if (/^(?:earl(?:y|ier|iest)|soon(?:er|est)|older|oldest|next)$/.test(bare)) return [by[0]];
      if (/^(?:late(?:r|st)?|newer|newest|most recent)$/.test(bare)) return [by.at(-1)];
      const part = PART[bare.replace(/^(?:in |at )?(?:the )?/, '')], at = clock(s) || clock(bare);
      const hits = part ? timed.filter((o) => { const h = minutes(o.time) / 60; return (h >= part[0] && h < part[1]) || h + 24 < part[1]; }) : at ? timed.filter((o) => at.includes(minutes(o.time))) : [];
      if (hits.length) return hits;
    }
    // "F", "drive F", "F:": a letter or a number is a name when it stands in one.
    const short = bare.replace(/^(?:drive|number|disk|option) /, '');
    if (/^[\p{L}\p{N}]$/u.test(short)) {
      const hits = known.filter((k) => k.raw.includes(short));
      return hits.length ? hits.map((k) => k.o) : /^[1-9]$/.test(short) ? [options[short - 1]].filter(Boolean) : [];
    }
    if (ONES[short] && options[ONES[short] - 1] && !/^an?$/.test(short) && !timed.length) return [options[ONES[short] - 1]];
    const want = telling(bare);
    if (!want.length) return [];
    const hits = known.filter((k) => want.every((w) => k.words.some((h) => near(w, h))));
    const best = hits.filter((k) => want.every((w) => k.words.includes(w)));
    return (best.length ? best : hits).map((k) => k.o);
  }

  /**
   * @returns { pick: [options], how: 'named' | 'all' | 'only' | 'not' | 'yes' } | { none: true } they want none of it
   *   | { show: true } they first want to hear more | { unclear: true, among } an answer, but not to be told which
   *   | null: it is something else
   */
  function read(text) {
    const t = plain(text).replace(/^(?:um+|uh+|well|oh)[, ]+/i, '');
    if (!t || t.length > 120) return null;
    if (ALL.test(t)) return many || options.length === 1 ? { pick: [...options], how: 'all' } : { unclear: true, among: options };
    if (NONE.test(t)) return { none: true };
    // "Yes" to one thing, or to all of them where all may be meant. To "which one?" it says nothing.
    const yes = classifyAnswer(String(text)) === 'yes' || (YES.test(t) && !MAYBE.test(t));
    if (yes) return many || options.length === 1 ? { pick: [...options], how: 'yes' } : { unclear: true, among: options };
    if (SHOW.test(t)) return { show: true };
    if (/^(?:the )?other(?: one)?$/i.test(t)) return { unclear: true, among: options };
    // "All but the first", "everything except the zip", "not the installer", "without the pictures"
    let m = /^(?:(?:yes|yeah|ok(?:ay)?|sure)[, ]+)?(?:(?:but |just )?(?:not|without|leave(?: out)?|skip|keep|except(?: for)?|don't (?:do|take|touch|move))|(?:all|everything|all of them|both)(?:,| of them)? (?:but|except(?: for)?|apart from|without|not)) (.+)$/i.exec(t);
    if (m) {
      const out = several(m[1]);
      if (!out) return null;
      if (out.unclear) return out;
      const rest = options.filter((o) => !out.includes(o));
      return !rest.length ? { none: true } : rest.length === 1 || (many && refine) ? { pick: rest, how: 'not' } : { unclear: true, among: rest };
    }
    m = /^(?:(?:yes|yeah|ok(?:ay)?|sure|no)[, ]+)?(?:but )?(?:just|only) (.+)$/i.exec(t) || /^(.+?) only$/i.exec(t);
    const only = !!m, got = several(m ? m[1] : t.replace(/^(?:yes|yeah|ok(?:ay)?|sure|no)[, ]+/i, ''));
    if (!got) return MAYBE.test(t) && t.split(' ').length < 5 ? { unclear: true, among: options } : null;
    if (got.unclear) return got;
    if (MAYBE.test(t) && !got.length) return { unclear: true, among: options };
    return got.length === 1 || many ? { pick: got, how: only ? 'only' : 'named' } : { unclear: true, among: got };
  }

  /** One name or several, each of which has to fit. @returns options in their order, { unclear, among } or null */
  function several(said) {
    const whole = named(said);
    if (whole.length === 1) return whole;
    const not = / (?:but )?not (?=\S)/i.exec(said); // "the first, not the second"
    const parts = (not ? said.slice(0, not.index) : said).split(/\s*(?:,\s*(?:and |plus )?|\s(?:and|plus|as well as|\+)\s)\s*/i).filter(Boolean);
    if (parts.length > 1 || not) {
      const each = parts.map(named);
      if (each.every((x) => x.length)) {
        const clear = each.every((x) => x.length === 1), out = options.filter((o) => each.some((x) => x.includes(o)));
        return clear ? out : { unclear: true, among: out };
      }
      return null;
    }
    return !whole.length ? null : many && / ones$|s$/.test(said) ? whole : { unclear: true, among: whole };
  }

  return { question, options, many, read };
}

module.exports = { choice, clock };
