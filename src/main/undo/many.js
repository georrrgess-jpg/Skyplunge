'use strict';
// "Undo the last three things you did", "undo everything you did in the last ten minutes", "what can I undo",
// "what did you change today": which jobs are meant, understood without the model.

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|oh|no|wait|sorry|so|and|well|now|please|bob|actually|can you|could you|would you|will you|i want you to|i'd like you to|let's|just|go ahead and|tell me|remind me)[,.! ]+)+/i;
const AFTER = /(?:[, ]+(?:please|bob|for me|again|thanks|thank you))+$/i;
const COUNT = { one: 1, two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, couple: 2, 'couple of': 2, few: 3 };
const HOURS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, noon: 12, lunch: 12, midday: 12, midnight: 0 };
const N = '(\\d{1,3}|a|an|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty five|half an|a couple of|a few)';
const WHEN = `(?:today|this (?:morning|afternoon|evening)|tonight|yesterday|(?:in |within |over |during )?(?:the )?(?:last|past) (?:${N} )?(?:minutes?|hours?)|since (?:\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\.?)?|${Object.keys(HOURS).join('|')})(?: o'?clock)?)`;
const YOU = '(?:that |which )?you(?:\'ve| have)?(?: just)? (?:did|done|changed|made)(?: (?:on|to) (?:my|this|the) (?:pc|computer|files))?';

const LAST_N = new RegExp(`^(?:undo|reverse|revert|take back|roll back) (your|the|my)? ?(?:last|previous|latest) (\\d{1,2}|${Object.keys(COUNT).join('|')}) (things|jobs|requests|commands|changes|actions|steps)( ${YOU})?$`, 'i');
const SINCE = new RegExp(`^(?:undo|reverse|revert|take back|roll back) (?:everything|all|all of it|whatever|what|(?:all )?(?:the|your) (?:changes|things)|anything)(?: ${YOU})? (${WHEN})$`, 'i');
const CAN = /^(?:what (?:(?:all )?(?:can|could) (?:i|you|we|be) (?:still )?(?:undo|undone|take back|taken back|reverse|reversed)|is there to undo)|what things can (?:i|you|we|be) (?:still )?(?:undo|undone|take back|taken back)|(?:show me |list )?(?:what|everything|the things|all the things)(?: that)? (?:i|you) can (?:still )?(?:undo|take back)|is there anything (?:i|you) can (?:still )?undo)$/i;
const DID = new RegExp(`^(?:what (?:all )?(?:did|have) you (?:do|done|change|changed)(?: (?:on|to) my (?:pc|computer|files))?|(?:show me |list )?(?:everything|what|all) you(?:'ve| have)? (?:did|done|changed)) (${WHEN})$`, 'i');

const num = (s) => ({ a: 1, an: 1, fifteen: 15, twenty: 20, thirty: 30, 'forty five': 45, 'half an': 0.5, 'a couple of': 2, 'a few': 3 })[s] ?? COUNT[s] ?? Number(s);

/** What "this morning" and "the last ten minutes" are. @returns { from, to } or null */
function span(words, now = Date.now()) {
  const t = words.toLowerCase().replace(/\s+/g, ' ').trim(), at = (h, m = 0, days = 0) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d.setHours(h, m, 0, 0);
  };
  if (t === 'today') return { from: at(0), to: now };
  if (t === 'yesterday') return { from: at(0, 0, -1), to: at(0) };
  if (t === 'this morning') return { from: at(0), to: Math.min(now, at(12)) };
  if (t === 'this afternoon') return { from: at(12), to: Math.min(now, at(18)) };
  if (/^(?:tonight|this evening)$/.test(t)) return { from: at(17), to: now };
  let m = new RegExp(`(?:last|past) (?:${N} )?(minute|hour)`).exec(t);
  if (m) return { from: now - (m[1] ? num(m[1]) : 1) * (m[2] === 'hour' ? 36e5 : 6e4), to: now };
  m = /^since (?:(\d{1,2})(?::(\d\d))?(?: ?([ap])\.?m\.?)?|([a-z]+))/.exec(t);
  if (!m) return null;
  let h = m[4] ? HOURS[m[4]] : Number(m[1]);
  if (!(h >= 0 && h < 24)) return null;
  if (m[3]) h = (h % 12) + (m[3] === 'p' ? 12 : 0);
  // "Since three" is the last three that has been.
  else if (h > 0 && h < 12 && at(h + 12, Number(m[2] || 0)) <= now) h += 12;
  // At half past midnight, "since two" was yesterday afternoon.
  const early = !m[3] && h > 0 && h < 12 && at(h, Number(m[2] || 0)) > now, from = at(early ? h + 12 : h, Number(m[2] || 0), early ? -1 : 0);
  return from <= now ? { from, to: now } : null;
}

/**
 * @returns { act: 'last', n, sure: said to be Bob's own } | { act: 'since', words, from, to }
 *   | { act: 'can' } | { act: 'did', words, from, to } | null
 */
function several(text, now = Date.now()) {
  const t = text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(POLITE, '').replace(AFTER, '').trim();
  if (t.length > 120) return null;
  let m = LAST_N.exec(t);
  if (m) {
    const n = num(m[2].toLowerCase());
    return n >= 1 && n <= 20 ? { act: 'last', n, sure: /^your$/i.test(m[1] || '') || !!m[4], loose: !/^(?:changes|steps|actions)$/i.test(m[3]) } : null;
  }
  if (CAN.test(t)) return { act: 'can' };
  for (const [act, re] of [['since', SINCE], ['did', DID]]) {
    const words = re.exec(t)?.[1], when = words && span(words, now);
    // "The changes from today" may be those in a document; with "you did" they are Bob's.
    if (when && (act === 'did' || /\byou(?:r|'ve)?\b/i.test(t) || /^\w+(?: back)? everything since\b/i.test(t))) return { act, words: words.toLowerCase(), ...when };
  }
  return null;
}

module.exports = { several, span };
