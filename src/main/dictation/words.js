'use strict';
// What is said while Bob writes down every word: signs by their names ("comma", "new line", "open
// quote"), words about what has just been written ("scratch that", "make that bold"), and the rest is text.
const { spelled, letters } = require('../spelled');
const { mended } = require('../mended');
const { afterName } = require('../wake-words');

// --- signs --------------------------------------------------------------------
const SIGNS = [
  ['new paragraph|next paragraph', '\n\n'], ['new line|newline|next line|line break', '\n'], ['(?:new |next )?bullet(?: point)?', '\n- '], ['tab key|press tab|insert (?:a )?tab', '\t'],
  ['question mark', '?'], ['exclamation (?:mark|point)', '!'], ['semi ?colon', ';'], ['full stop|period', '.'], ['comma', ','], ['colon', ':'], ['dot dot dot|ellipsis', '…'],
  ['(?:em |long )dash|dash', ' – '], ['hyphen', '-'], ['forward slash|slash', '/'], ['back ?slash', '\\'], ['ampersand|and sign', ' & '], ['at sign', '@'], ['hash ?tag|hash sign|pound sign', '#'], ['percent sign', '%'], ['dollar sign', '$'], ['euro sign', '€'], ['underscore', '_'], ['asterisk', '*'], ['plus sign', ' + '], ['equals? sign', ' = '],
  ['(?:open|begin|start) (?:quotes?|quotation(?: marks?)?)', '“'], ['(?:close|end) (?:quotes?|quotation(?: marks?)?)|unquote', '”'], ['(?:open|left) (?:paren(?:thes[ie]s)?|brackets?|round brackets?)', '('], ['(?:close|right) (?:paren(?:thes[ie]s)?|brackets?|round brackets?)', ')'],
];
const SIGN = new RegExp(`([\\s,.;:…]*)(?<![\\p{L}\\d'’-])(?:(${SIGNS.map(([w]) => w).join(')|(')}))(?![\\p{L}\\d'’])([,.;:!?]*)`, 'giu');
// "The Victorian period", "a dash of salt": then it is a word.
const NOUN = /(?:^|[\s,])(?:an?|the|this|that|these|those|each|every|any|no|some|word|words|letter|short|long|brief|whole|entire|same|first|second|third|last|final|next|trial|grace|notice|waiting|holding|time|class|test|reporting|of|with|in|your|my|his|her|its|our|their|product|\p{L}+ian|\p{L}+ic|\p{L}+al)$/iu;
const LOOSE = new Set(['.', ',', ':', ' – ', '/', '-', '\n', '\n- ', '_', '*', '#', '…', ';']); // these names are words as well
const GOES_ON = /^\s+(?:of|between|for (?:the|a)|when|during|costume|drama|cancer|key|bar|separated|board|cam)\b/i;
// "A rough period", "we had to dash", "they will slash prices", "a big question mark over it": what stands beside a name tells as well.
const AN = '\\b(?:an?|the|another|such an?)', THE = `(?:${AN}|\\b(?:my|your|his|her|its|our|their)) (?:(?:very|really|pretty|quite|rather|extremely) )?`; // not "that" or "no": "is it that late?"
const COUNTED = '(?:\\d+|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|ninety)[ -](?:second|minute|hour|day|week|month|year)';
const beside = (before, after = '') => ({ before: new RegExp(`(?:${before})$`, 'i'), after: new RegExp(`^\\s+(?:${after})`, 'i') });
const MARK = beside(`${AN}(?: (?:big|bigger|huge|giant|large|real|major|serious))?`);
const WORD = {
  '.': beside(`${THE}(?:rough|tough|difficult|hard|good|great|busy|quiet|slow|happy|sad|golden|dark|early|late|new|old|recent|current|previous|limited|extended|fixed|cooling[- ]off|gestation|settling[- ]in|warranty|probation|probationary|transition|payment|billing|notice)|${COUNTED}`),
  ' – ': beside(`\\b(?:to|must|gotta|yards?|met(?:er|re)s?)|${THE}(?:mad|quick|sudden|last[- ]minute|final)`),
  '/': beside("\\b(?:to|will|would|could|should|must|might|may|can|gonna|let's|i|you|we|they)", "(?:the|his|her|their|our|my|your|its|it|them|prices?|costs?|jobs?|spending|budgets?|tax(?:es)?|rates?|wages|salaries|funding|t[iy]res|and burn)\\b"),
  '?': MARK, '!': MARK,
  '\n- ': beside(`${THE}(?:silver|speeding|magic|rubber|stray|single)`),
};
const FORMAT = /^(?:comma|dash|hyphen|period|colon)$/i;
// Said last, after a plain word, the name is the sign: "thank you for the letter period".
const ENDS = /\b(?:letter|(?:is|are|was|were|be|been|very|too|so|quite) (?:short|long|brief))$/i;

const COMMON = /^(?:a|an|the|and|or|but|so|then|to|of|in|on|at|for|from|with|without|by|into|onto|about|as|if|when|because|that|which|who|than|is|are|was|were|be|been|will|would|can|could|should|have|has|had|do|does|did|it|it's|its|he|she|we|we're|we'll|they|you|you're|my|your|his|her|our|their|this|these|those|me|him|us|them|please|also|not|no|yes|up|down|off|out|over|under|left|right|again|back|now|after|before|until|while|instead|too|how|what|where|why|there|here|thank|thanks|see|let|let's|just|very|all|some|any|more|most|many|one|two|three|maybe|however|since|even|only|still|never|always|well|good|great|looking|hope|best|kind)$/i;
const small = (t) => t.replace(/^(\p{L}[\p{L}'’]*)/u, (w) => (COMMON.test(w.replace('’', "'")) ? w.charAt(0).toLowerCase() + w.slice(1) : w));
const large = (t) => t.replace(/^(\s*["“(]?)(\p{Ll})/u, (_, before, c) => before + c.toUpperCase());

/** "cap", "capital" and "all caps" in front of a word */
const caps = (t) => t.replace(/\ball caps ([\p{L}\d'’-]+)/giu, (all, w) => (/^(?:on|off|that)$/i.test(w) ? all : w.toUpperCase())).replace(/(?<![\p{L}'’])(?:capital|cap)[\s-]+(\p{L})([\p{L}'’]*)/gu, (all, c, rest, at, whole) => (/^(?:city|letters?|gains?|punishment|of|is|and)$/i.test(c + rest) || NOUN.test(whole.slice(0, at).trimEnd()) ? all : c.toUpperCase() + rest))
  .replace(/(?<![\p{L}'’])no space (?=\p{L})/giu, '\u2060');

/** Signs for their names. What OpenAI has put around a name goes, since it was said out loud. */
function signed(text) {
  let t = '', from = 0;
  for (const m of text.matchAll(SIGN)) {
    const [, sign] = SIGNS[m.slice(2, 2 + SIGNS.length).findIndex((x) => x !== undefined)];
    const before = text.slice(from, m.index), prior = `${t}${before}`, after = text.slice(m.index + m[0].length);
    const by = !/[,.;:]/.test(m[1]) && WORD[sign];
    const noun = (by && by.before.test(prior.trimEnd()) && by.after.test(after || ' ')) || LOOSE.has(sign) && ((NOUN.test(prior) && !/[,.;:]/.test(m[1]) && !(!/[\p{L}\d]/u.test(after) && ENDS.test(prior.trimEnd()))) || (GOES_ON.test(after) && !/[,.;:]/.test(m[1])));
    if (noun) {
      t += before + m[0];
      from = m.index + m[0].length;
      continue;
    }
    t += before;
    from = m.index + m[0].length;
    if (/^[?!.]$/.test(sign)) t = t.replace(/[\s,.;:?!]+$/, '') + sign;
    else if (/^[,;:…]$/.test(sign)) t = t.replace(/[\s,.;:]+$/, '') + sign;
    else if (sign === '“') t += `${/,/.test(m[1]) ? ',' : ''}${t && !/\s$/.test(t) ? ' ' : ''}${sign}`;
    else if (/^\n/.test(sign)) t = `${t.replace(/[\s,]+$/, '')}${/[.!?]/.test(m[1]) && !/[.!?:,]$/.test(t) && before.trim() ? '.' : ''}${sign}`;
    else t += (sign === '(' || /^\s/.test(sign) ? (t && !/\s$/.test(t) && sign.trim() === sign ? ' ' : '') : '') + sign;
    // The next word goes on with the sentence, or begins one.
    const next = after.trimStart();
    from = text.length - next.length;
    const starts = /[.?!…]$/.test(t) || /\n(?:- )?$/.test(t);
    t += /[\s“(@#$\\/_-]$/.test(t) || !next || /^[,.;:?!)]/.test(next) ? '' : ' ';
    t += '\u0002' + (starts ? 'L' : 's');
  }
  t += text.slice(from);
  // The letter after each sign, now that the signs are in place.
  t = t.replace(/\u0002([Ls])(\s*)([^\u0002]*)/g, (_, how, gap, rest) => gap + (how === 'L' ? large(rest) : small(rest)));
  return t.replace(/ +([,.;:?!)”])/g, '$1').replace(/([“(]) +/g, '$1').replace(/ {2,}/g, ' ').replace(/ +\n/g, '\n').replace(/ ?\u2060/g, '').replace(/([,;:])([.?!])/g, '$2').replace(/([?!])\./g, '$1');
}

// --- words about it ---------------------------------------------------------------
const flat = (t) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:(?:okay|ok|um+|uh+|please|now|and|oh|no|wait|sorry|actually) )+(?=\w+ )/, '').replace(/ (?:please|now)$/, '');
const N = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const IT = '(?:that|it|this|the last (?:sentence|part|bit|line|one)|what i (?:just )?said)', LAST = '(?:the )?last';
const ORDERS = [
  ['stop', /^(?:hey bob |bob )?(?:stop|end|finish|quit|exit|leave|close|turn off|switch off) (?:the )?(?:dictation|dictating|writing(?: (?:this|it) down)?|taking (?:notes|dictation))(?: mode)?(?: bob)?$|^(?:i'm |i am |we're )?(?:done|finished) (?:dictating|with (?:the |this )?dictation)$|^(?:dictation (?:off|over|end)|that's all(?: bob| thanks| thank you| for now)*|that will be all(?: thank you| thanks)?)$/],
  ['undo', new RegExp(`^(?:scratch|delete|erase|strike|undo|remove|cancel|drop) ${IT}(?: again| out)?$|^take ${IT} (?:back|out|away)$|^get rid of ${IT}$`)],
  ['word', new RegExp(`^(?:delete|erase|remove|scratch|take out|undo) ${LAST} (?:(\\w+) )?words?$`)],
  ['bold', new RegExp(`^(?:make ${IT} bold|bold ${IT}|put ${IT} in bold)$`)], ['italic', new RegExp(`^(?:make ${IT} italics?|italici[sz]e ${IT}|put ${IT} in italics?)$`)], ['underline', new RegExp(`^(?:underline ${IT}|make ${IT} underlined)$`)],
  ['upper', new RegExp(`^(?:make ${IT} (?:all caps|upper ?case|all capitals|capitals)|all caps ${IT}|upper ?case ${IT})$`)], ['lower', new RegExp(`^(?:make ${IT} (?:lower ?case|all lower ?case)|lower ?case ${IT})$`)], ['title', new RegExp(`^(?:capitali[sz]e ${IT}|title case ${IT}|make ${IT} (?:title case|capitali[sz]ed))$`)],
  ['caps on', /^(?:all caps|caps lock|caps) on$/], ['caps off', /^(?:all caps|caps lock|caps) off$/],
  ['read', /^(?:read (?:that|it|this|it all|everything|what (?:i|you|we) (?:have |just )?(?:said|wrote|written|have))(?: back)?(?: to me)?|read (?:me )?back what (?:i|you) (?:have |just )?(?:said|wrote|written)|what (?:have i|did i) (?:said?|write|written|dictated?)(?: so far)?)$/],
  ['enter', /^(?:press|hit) (?:enter|return)$/], ['tab', /^(?:press|hit) tab$|^next (?:field|box)$/],
];
/** "He said, quote, measure twice, unquote, and left" */
const quoted = (t) => t.replace(/(?<!\b(?:open|opening|close|closing|end|a|the|this|that|my|your) )\bquote\b[,:]?\s+([^"“”]{1,300}?)[,.]?\s+(?:unquote|end (?:of )?quote|close quote)\b(?![\p{L}])/giu, '"$1"');
/** Something they have him write down: the words for signs become signs, if there are any. */
const SAID_SIGNS = /\bunquote\b|\b(?:open|close|end) quotes?\b|,\s*(?:comma|colon|semicolon|question mark|exclamation (?:mark|point)|full stop|period|new line|dash)\b|\b(?:question mark|exclamation (?:mark|point)|full stop|new line)[.\s]*$/i;
function asSaid(text) {
  if (!SAID_SIGNS.test(text)) return text;
  const h = heard(text, { whole: true });
  return h.text ? `${h.text}${h.ends ? '.' : ''}` : text;
}
const CHANGE = /^(?:change|replace|correct|swap|switch) (.{1,60}?) (?:to|with|by|for|into) (.{1,60}?)$/i, SPELLS = /^(?:(?:that's|that is|it's|it is|i|spell(?:ed)?(?: that| it)?|spelt)\s+)*(?:spelled|spelt|spell(?: that| it)?)\s+(.+)$/i;
const FILLERS = /(?:^|(?<=[.!?]\s)|(,)\s)(?:u+[hm]+|e+r+m+|h+m+)(?:,|\.{1,3}|…)(?:\s+|$)/gi; // "I like, um, cake". Without the commas it may be a word of another language
const NAMED = /^\W*(?:hey |okay |ok )?bob\b[\s,.!:-]+(?=\S)/i; // "Hi Bob, thanks for your letter" is how a letter begins

/**
 * @returns { order, n, from, to } for something about what is written, { aside } for what is said to Bob, or { text, ends }:
 *   what to write, without a full stop at its end that nobody has said; `ends` tells there was one
 * @param whole all of it is to be written, whatever it sounds like
 */
function heard(said, { whole = false } = {}) {
  const raw = String(said).trim().replace(FILLERS, (_, comma) => (comma ? ' ' : '')).replace(/^\p{Ll}/u, (c) => (/^\p{Lu}/u.test(String(said).trim()) ? c.toUpperCase() : c)), name = NAMED.exec(raw), named = name && afterName(`Bob, ${raw.slice(name[0].length)}`, { bare: true }) !== null && name;
  const t = flat(name ? raw.slice(name[0].length) : raw);
  if (!whole) for (const [order, re] of ORDERS) {
    const m = re.exec(t);
    if (m) return { order, n: order === 'word' ? N[m[1]] || Number(m[1]) || 1 : 1 };
  }
  if (named && !whole) return { aside: raw.slice(named[0].length) };
  const bare = raw.replace(/[.!?\s]+$/, ''), change = CHANGE.exec(bare), spell = SPELLS.exec(bare);
  if (spell && !whole) {
    const word = letters(spell[1], { name: true }).replace(/[^\p{L}\d'’ -]/gu, '');
    if (word !== spell[1] || !/ /.test(word)) return { order: 'spell', to: word };
  }
  const maybe = change && { from: spelled(change[1]), to: spelled(change[2]) };
  let text = signed(caps(letters(spelled(mended(quoted(raw)))))).replace(/[“”]/g, '"'); // programs turn them the right way themselves
  // Whoever says a sign at the end has ended the sentence himself.
  const ended = /(?:period|full stop|question mark|exclamation (?:mark|point)|comma|colon|quotes?|unquote|paren(?:thesis)?|brackets?|new (?:line|paragraph)|next (?:line|paragraph)|bullet(?: point)?|dash|hyphen|dot dot dot|ellipsis|slash|sign)[\s.,!?]*$/i.test(raw) && !FORMAT.test(raw);
  const ends = !ended && /[^.]\.$/.test(text);
  if (ends) text = text.slice(0, -1);
  return { text, ends, ...(maybe && { maybe }) };
}

module.exports = { heard, asSaid, signed, caps, small, large };
