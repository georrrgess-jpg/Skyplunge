'use strict';
// One thing Bob knows about the user: what it is about, whether it takes the
// place of another one, and how it is said back to them.
const { understood } = require('../later');
const { split, stem, EMPTY } = require('./words');
const { rx } = require('../patterns');

const LONGEST = 240; // letters

// Of these one has a single one at a time. A second sister is no reason to forget the first.
const ROLES = [
  ['manager', 'boss', 'supervisor', 'line manager', 'team lead'], ['wife', 'husband', 'spouse'], ['partner'], ['girlfriend', 'boyfriend'], ['fiancee', 'fiance'], ['landlord', 'landlady'], ['doctor', 'gp', 'physician'], ['dentist'], ['accountant', 'bookkeeper'],
  ['lawyer', 'solicitor'], ['assistant', 'secretary'], ['mother', 'mom', 'mum', 'mama'], ['father', 'dad', 'papa'], ['therapist'], ['trainer'], ['bank'], ['employer', 'company'], ['team'],
];
const TRAITS = [
  ['name', 'full name'], ['first name'], ['last name', 'surname', 'family name'], ['nickname'], ['address', 'home address'], ['work address', 'office address'], ['birthday', 'date of birth', 'birth date'], ['phone number', 'phone', 'mobile number', 'mobile', 'cell number', 'cell phone number', 'number'], ['email', 'email address', 'e-mail', 'e-mail address', 'mail address'],
  ['work email', 'work email address'], ['job', 'profession', 'job title', 'title'], ['age'], ['shoe size'], ['shirt size', 't-shirt size'], ['size', 'clothing size'], ['timezone', 'time zone'], ['home town', 'hometown'], ['anniversary'], ['signature'], ['native language', 'mother tongue'],
];
const CANON = new Map([...ROLES, ...TRAITS].flatMap((same) => same.map((w) => [w, same[0]])));
const SINGLE = new Set(ROLES.map((r) => r[0]).concat(TRAITS.map((r) => r[0])));
const IS_ROLE = new Set(ROLES.map((r) => r[0]));

// Tastes of which "always" and "prefer" mean one at a time, and the words that go with them.
const TASTES = [
  { one: [/\baisle\b/, /\bwindow\b/, /\bmiddle seat\b/], about: 'fly seat plane flight sit airplane' },
  { one: [/\btea\b/, /\bcoffee\b/], about: 'drink have cup' },
  { one: [/\bdark (?:mode|theme)\b/, /\blight (?:mode|theme)\b/], about: 'use mode theme' },
  { one: [/\bgoogle docs?\b/, /\b(?:microsoft )?word\b/], about: 'use write in document' },
  { one: [/\bgoogle sheets?\b/, /\b(?:microsoft )?excel\b/], about: 'use in spreadsheet' },
  { one: [/\bchrome\b/, /\bedge\b/, /\bfirefox\b/, /\bbrave\b/, /\bopera\b/, /\bvivaldi\b/], about: 'use browser' },
  { one: [/\bspotify\b/, /\bapple music\b/, /\byoutube music\b/, /\btidal\b/, /\bdeezer\b/], about: 'use listen music' },
  // `ever`: nobody is both, whether they say "always" or not
  { one: [/\bmetric\b/, /\bimperial\b/], about: 'use unit', ever: true }, { one: [/\bcelsius\b/, /\bfahrenheit\b/], about: 'use temperature', ever: true },
  { one: [/\bvegan\b/, /\bvegetarian\b/, /\bpescatarian\b/, /\beat (?:meat|everything)\b/], about: 'eat food am', ever: true },
  { one: [/\bmornings?\b/, /\bafternoons?\b/, /\bevenings?\b/], about: 'meet call in the' },
  { one: [/\beconomy\b/, /\bpremium economy\b/, /\bbusiness class\b/, /\bfirst class\b/], about: 'fly travel class' },
  { one: [/\bformal\b/, /\b(?:informal|casual)\b/], about: 'write email tone' },
];
const ONLY = /\b(?:always|only|prefer|prefers|rather|usually|favou?rite|switched to|now use|now drink|am|i'm)\b/;
const NOT = /\b(?:not|never|no longer|don't|doesn't|isn't|aren't|can't|cannot|won't|hates?|dislikes?|stopped|quit)\b/;

// "My manager is annoying" names nobody.
const HOW = /(?:ing|\w{3}ed|ful|ous|ish|ive|able|ible|less|ic)$|^(?:nice|great|good|bad|mean|strict|kind|smart|busy|late|sick|ill|new|old|young|tall|short|here|there|mad|angry|happy|sad|funny|cool|fine|right|wrong|pregnant|back|free|so|really|too|quite|pretty)\b/;
const LIKES = /^(?:likes?|loves?|enjoys?|adores?)$/;
const HOUR = "(?:\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\.?)?|noon|midnight|half past \\w+)";
const HAPPENS = 'closes?|opens?|starts?|begins?|ends?|finish(?:es)?|leaves?|arrives?|costs?|weighs?|is (?:called|named)|are (?:called|named)';
const COUNTED = '(\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)';

const lower = (s) => s.normalize('NFKC').replace(/[‘’]/g, "'").toLowerCase().replace(/[.!?\s]+$/, '');
const bare = (s) => s.replace(/^(?:the|a|an|our|my) /, '').trim();
const cap = (s) => s.replace(/^(\W*)(\p{Ll})/u, (_, a, b) => a + b.toUpperCase());

/** As it is kept: one line, in the user's own person, whoever wrote it down. */
function tidy(text) {
  const t = String(text).replace(/[\p{Cc}\p{Zl}\p{Zp}<>[\]]+/gu, ' ').replace(/\s+/g, ' ').trim().replace(/^["“](.*)["”]$/, '$1')
    .replace(/^(?:that|also|please|bob)[, ]+/i, '')
    .replace(/\bthe user[’']s\b/gi, 'my').replace(/\bthe user is\b/gi, 'I am').replace(/\bthe user has\b/gi, 'I have').replace(/\bthe user (always |usually |never )?(\w+?)(?:ies|(s))\b/gi, (m, how = '', verb, s) => `I ${how || ''}${s ? verb : `${verb}y`}`).replace(/\bthe user\b/gi, 'I')
    .replace(/[\s.,;:!]+$/, '').replace(/(\p{L})'(?=\p{L}|$|\s)/gu, '$1’');
  return cap(t);
}

/** "I always fly aisle" to "you always fly aisle", for saying it back. */
function toYou(text) {
  const map = { "i'm": 'you’re', "i've": 'you’ve', "i'd": 'you’d', "i'll": 'you’ll', i: 'you', me: 'you', my: 'your', mine: 'yours', myself: 'yourself', we: 'you', us: 'you', our: 'your', ours: 'yours', "we're": 'you’re', "we've": 'you’ve' };
  return text
    .replace(/\b(I) am\b/g, 'you are').replace(/\bI was\b/g, 'you were').replace(/\bam I\b/gi, 'are you')
    .replace(/\b(?:I|we|i)[’'](?:m|ve|d|ll|re)\b|\b(?:I|me|my|mine|myself|we|us|our|ours)\b/gi, (w) => map[w.toLowerCase().replace('’', "'")] ?? w)
    .replace(/^(Your?)\b/, (w) => w.toLowerCase())
    // Days and months come out of a transcript in small letters. "March" and "may" are words too.
    .replace(/\b(?:january|february|april|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)days?)\b|(?<=\b(?:of|\d(?:st|nd|rd|th)?|in) )(?:march|may)\b/g, (w) => w.charAt(0).toUpperCase() + w.slice(1));
}

const NAME = "[\\p{L}][\\p{L}.'-]*(?: (?:van|de|von|der|la|al|bin|[\\p{L}][\\p{L}.'-]*)){0,3}";
const kindOf = (v) => {
  if (/^\d{1,2}(?::\d\d)? ?(?:am|pm|o'clock)$|^\d{1,2}:\d\d$|^(?:noon|midnight)$/.test(v)) return 'time';
  if (/\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b/.test(v)) return 'date';
  if (/^(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)days?$/.test(v)) return 'day';
  if (/^(?:dark |light )?(?:red|orange|yellow|green|teal|blue|purple|pink|white|black|brown|gr[ae]y|silver|gold|beige)$/.test(v)) return 'colour';
  if (/^[\d.,]+(?: ?\w+)?$/.test(v)) return 'number';
  if (/\S@\S/.test(v)) return 'email';
  return /^an? /.test(v) ? 'thing' : '';
};

/**
 * What a fact is about, if it is the kind that has one answer.
 * @returns { slot, value, kind, single } or null
 */
const slotOf = understood((text) => {
  const t = lower(text).replace(/\b(favo|colo)r/g, '$1ur').replace(/ (?:now|currently|these days|at the moment|from now on)$/, '').replace(/\b(is|are) (?:now|currently|actually) /, '$1 ');
  let m;
  const fresh = (r) => r.replace(/^(?:new|current) /, ''), role = (r) => CANON.get(fresh(r));
  if ((m = new RegExp(`^(${NAME}) is (?:my|our) ([\\p{L} -]+)$`, 'u').exec(t)) && IS_ROLE.has(role(m[2]))) return { slot: `my ${role(m[2])}`, value: m[1], single: true };
  if ((m = /^(?:my|our) ([\p{L} -]+?)(?:'s name)? is (?:called |named )?(.+)$/u.exec(t)) && IS_ROLE.has(role(m[1]))) return new RegExp(`^${NAME}$`, 'u').test(m[2]) && m[2].split(' ').length < 4 && !/^(?:an?|the|in|on|at|very|not|from|away|out|going|coming|always)(?: |$)/.test(m[2]) && !(HOW.test(m[2]) && !new RegExp(`(?<=\\s)\\p{Lu}[^\\s]*(?:\\s\\S+)*$`, 'u').test(text.trim())) ? { slot: `my ${role(m[1])}`, value: m[2], single: true } : null;
  if ((m = /^i(?: live|'m living| am living|'m based| am based|'ve moved| have moved| moved) (?:in|to|at) (.+)$/.exec(t))) return { slot: 'i live', value: bare(m[1]), single: true };
  if ((m = /^i(?: work|'m working| am working) (?:at|for) (.+)$/.exec(t))) return { slot: 'i work', value: bare(m[1]), single: true };
  if ((m = /^(?:my|our) (?:home|house|apartment|flat|place) is in (.+)$/.exec(t))) return { slot: 'i live', value: bare(m[1]), single: true };
  if ((m = /^i was born on (.+)$/.exec(t))) return { slot: 'my birthday', value: m[1], kind: kindOf(m[1]), single: true };
  if ((m = /^i drive (an? .+)$/.exec(t))) return { slot: 'my car', value: m[1], kind: 'thing' };
  if ((m = /^i (?:wear|take|am|need) (?:a )?(?:size )?(\d+(?:[.,]\d)?) (?:in )?shoes?$/.exec(t))) return { slot: 'my shoe size', value: m[1], kind: 'number', single: true };
  if ((m = /\b(short|brief|long|detailed)\b(?:er)? .*\banswers?$|\banswers? (?:to be |are )?(short|brief|long|detailed)$/.exec(t)) && /^(?:i|always|please|keep|give|answers?|we)\b/.test(t) && !NOT.test(t)) return { slot: 'how to answer', value: /short|brief/.test(m[1] || m[2]) ? 'short' : 'long', single: true };
  if ((m = new RegExp(`^(?:i|we) have ${COUNTED} ([\\p{L}]+(?: [\\p{L}]+)?)(?:[,:] .+)?$`, 'u').exec(t)) && !/^an?$/.test(m[1])) return { slot: `i have ${stem(m[2])}`, value: m[1], single: true };
  if ((m = new RegExp(`^i (?:always |usually )?((?!live|work)[\\p{L}]+(?: [\\p{L}]+){0,3}) (?:at|by|around) (${HOUR})$`, 'u').exec(t))) return { slot: `i ${m[1]} at`, value: m[2], kind: 'time', single: true };
  if ((m = rx`^(.{2,50}?) (${HAPPENS}) (?:at |on |around |by )?(.+)$`.exec(t)) && !/^(?:i|we|my name)$/.test(m[1]) && (/called|named/.test(m[2]) || /^(?:time|number|date|day)$/.test(kindOf(m[3])))) {
    const kind = /called|named/.test(m[2]) ? 'name' : rx`^${HOUR}$`.test(m[3]) && !/^(?:cost|weigh)/.test(m[2]) ? 'time' : kindOf(m[3]);
    const own = /^(?:my|our) ([\p{L} -]+)$/u.exec(m[1]);
    // "My cat is called Milo" may be one of two; "the wifi is called ..." is not.
    if (kind !== 'name') return { slot: `${bare(m[1])} ${m[2].replace(/(?:es|s)$/, '')}`, value: m[3], kind };
    if (!own) return { slot: `${bare(m[1])} is called`, value: m[3], single: true };
  }
  if ((m = /^(?:always )?call me (?!(?:back|later|when|if|at|on|in|an?|the|tomorrow|today|tonight|now|again|maybe|by|from|once|as soon)\b)(.+)$/.exec(t))) return { slot: 'call me', value: m[1], single: true };
  if ((m = /^i(?:'m| am) (\d+)(?: years old)?$/.exec(t))) return { slot: 'my age', value: m[1], single: true };
  if ((m = /^i(?:'ve| have)? parked (?:the car |my car )?(.+)$/.exec(t))) return { slot: 'i parked', value: m[1], single: true };
  if ((m = /^when i (?:say|ask for|talk about) (.{2,40}?),? i(?:'m)? (?:mean|always mean|am talking about) (.+)$/.exec(t))) return { slot: `by ${bare(m[1])}`, value: bare(m[2]), single: true };
  // "I drink my coffee black", "I take my coffee with milk": one way at a time.
  if ((m = /^i (?:always |usually )?(?:drink|take|like|have|eat|prefer|want) my ([\p{L}]+(?: [\p{L}]+)?) (black|white|plain|strong|weak|decaf|hot|cold|iced|neat|rare|medium rare|medium|well done|spicy|mild|(?:with|without) (?!me\b|you\b).+)$/u.exec(t))) return { slot: `how i take ${m[1]}`, value: m[2], single: true };
  if ((m = /^(.+?) (?:always |usually )?(?:go(?:es)?|belongs?|(?:are|is|get|gets) (?:kept|saved|stored|filed)) (?:in|into|to|under|on) (.+)$/.exec(t)) && !/^(?:i|we|you)$/.test(m[1])) return { slot: `place ${bare(m[1])}`, value: bare(m[2]).replace(/ (?:folder|directory)$/, ''), single: true };
  if ((m = /^(?:i )?(?:always |usually )?(?:save|put|keep|store|file) (.+?) (?:in|into|to|under|on) (.+)$/.exec(t))) return { slot: `place ${bare(m[1])}`, value: bare(m[2]).replace(/ (?:folder|directory)$/, ''), single: true };
  if ((m = /^(.+) (?:is|are) in (.+ (?:folder|directory|drive))$/.exec(t))) return { slot: `place ${bare(m[1])}`, value: bare(m[2]).replace(/ (?:folder|directory)$/, ''), single: true };
  if ((m = /^(?:(?:my|our)|([\p{L}][\p{L} -]*?)'s) ([\p{L} -]+?) (?:is|are) (?:on |at )?(.+)$/u.exec(t))) {
    const trait = CANON.get(fresh(m[2])) || fresh(m[2]), who = m[1] ? `${bare(m[1])}'s` : 'my';
    return { slot: `${who} ${trait}`, value: m[3].replace(/^(?:called|named) /, ''), kind: kindOf(m[3]), single: SINGLE.has(trait) || /^(?:favourite|preferred|usual|default)\b/.test(trait) };
  }
  return null;
});

const FILLERS = new Set('always usually now really actually currently often prefer'.split(' '));
const core = (text) => split(lower(text).replace(NOT, ' ')).filter((w) => (!EMPTY.has(w) || ['my', 'need', 'want'].includes(w)) && !FILLERS.has(w) && !LIKES.test(w)).map(stem);
const same = (a, b) => a.length === b.length && a.every((w) => b.includes(w));

// Two ways to ask for the same.
const slotName = (slot) => ({ 'my employer': 'i work' })[slot] || slot;
/** What the new one means for an old one: 'same' says nothing new, 'instead' takes its place, '' has nothing to do with it. */
function against(fresh, old) {
  const a = lower(fresh), b = lower(old);
  const sa = slotOf(fresh), sb = slotOf(old);
  if (sa && sb && slotName(sa.slot) === slotName(sb.slot)) {
    if (sa.value === sb.value) return 'same';
    // "Her birthday is on Friday" is said of this year, and takes nothing from "May 4".
    if (/(?:birthday|anniversary)$/.test(sa.slot) && isPassing(fresh) && !isPassing(old)) return '';
    if (sa.single || (sa.kind && sa.kind === sb.kind)) return 'instead';
  }
  const ca = core(a), cb = core(b);
  if (ca.length && same(ca, cb)) return NOT.test(a) === NOT.test(b) ? 'same' : 'instead';
  if (/^(?:i|we)\b/.test(a) && /^(?:i|we)\b/.test(b) && !NOT.test(a) && !NOT.test(b)) {
    for (const { one, about, ever } of TASTES) {
      if (!ever && !ONLY.test(a)) continue;
      const ia = one.findIndex((re) => re.test(a)), ib = one.findIndex((re) => re.test(b));
      if (ia < 0 || ib < 0 || ia === ib) continue;
      const loose = new Set(about.split(' ').map(stem));
      const rest = (s, re) => core(s.replace(re, ' ')).filter((w) => !loose.has(w) && w !== 'seat');
      const ra = rest(a, one[ia]), rb = rest(b, one[ib]);
      // "Coffee in the morning" and "tea in the evening" get along.
      if (ra.every((w) => rb.includes(w)) || rb.every((w) => ra.includes(w))) return 'instead';
    }
  }
  return '';
}

/** "Dana is no longer my manager": the fact that is over, without a new one. */
function endOf(text) {
  const t = lower(text).replace(/\b(is|are)n't\b/, '$1 not');
  const m = /^(.+?) (?:is|are) (?:no longer|not) (.+?)(?: any ?more)?$/.exec(t);
  return m && /no longer|any ?more$/.test(t) ? `${m[1]} is ${m[2]}` : null;
}

/** The same fact with another answer: "Dana's birthday is March 3" and "March 13". @returns the new text, or '' */
function swap(text, value) {
  const was = slotOf(text), old = was?.value, at = old ? lower(text).lastIndexOf(old) : -1;
  if (at < 0) return '';
  const plain = text.normalize('NFKC'), out = cap(`${plain.slice(0, at)}${value.trim().replace(/[.!?]+$/, '')}${plain.slice(at + old.length)}`), now = slotOf(out);
  // "It's blue" is no other name for a manager.
  return now && now.slot === was.slot && (now.kind || '') === (was.kind || '') ? out : '';
}
/** "March 3", as it is written there. */
function valueOf(text) {
  const old = slotOf(text)?.value, at = old ? lower(text).lastIndexOf(old) : -1;
  return at < 0 ? '' : text.normalize('NFKC').slice(at, at + old.length);
}

// "My flight is tomorrow" is no use next week.
const SOON = /\b(?:today|tonight|tomorrow|this (?:morning|afternoon|evening|week|weekend)|(?:on |this |next )(?:mon|tues|wednes|thurs|fri|satur|sun)day|next week)\b/i;
const LATER = /\b(?:this|next) month\b/i;
const DAY = 86400e3;
const isOver = ({ text, at }, now) => (SOON.test(text) && now - at > 10 * DAY) || (LATER.test(text) && now - at > 62 * DAY);
const isPassing = (text) => SOON.test(text) || LATER.test(text);

module.exports = { tidy, toYou, slotOf, slotName, against, endOf, swap, valueOf, isOver, isPassing, lower, cap, CANON, ROLE: IS_ROLE, LONGEST };
