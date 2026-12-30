'use strict';
// What they like in the things that Bob makes, out of what they say afterwards: “too dark”, “simpler please”, “I like the
// round corners”. It is kept in their own words, for this kind of thing only, and becomes part of the rubric the next time.
// “Make the tail longer” is about this tail and is not kept; “bigger” counts from the second time on.

const MOST = 40, EACH = 6; // notes in all, and so many go along with one job
const LONG = 90; // letters of one note

/** Words that say the same or the opposite: [one side, the other side, whether once is enough]. */
const AXES = {
  light: ['dark|gloomy|dim', 'bright|light|washed[- ]out|pale', true], detail: ['simple|plain|minimal|clean|bare|empty|boring', 'busy|cluttered|detailed|complicated|complex|crowded|messy|fancy|elaborate', true],
  color: ['colou?rful|garish|loud colou?rs|saturated|bright colou?rs', 'gr[ae]y|colou?rless|dull|muted|monotone', true], tone: ['formal|stiff|academic|corporate|serious|dry', 'casual|informal|chatty|friendly|warm|playful|funny|silly|childish', true],
  words: ['long|wordy|long-winded|verbose', 'short|brief|concise|thin', true], real: ['cartoonish|cartoony|toy-?like|low[- ]poly', 'realistic|photorealistic|lifelike', true], heavy: ['loud|harsh|aggressive|hard|heavy', 'quiet|soft|gentle|weak|mellow', false],
  speed: ['fast|quick|rushed|hectic', 'slow|sluggish|dragging', false], size: ['big|large|huge|wide|tall', 'small|tiny|little|narrow|thin', false], round: ['round|rounded|smooth|soft-edged', 'sharp|edgy|angular|pointy', true], modern: ['old-fashioned|dated|vintage|retro', 'modern|sleek|futuristic', true], generic: ['generic|cliche|cliché|cheesy|salesy|robotic|like (?:a )?(?:robot|ai|chatgpt)', 'personal|original|human', true],
};
const NOUNS = 'colou?rs?|contrast|text|words?|details?|drums?|bass|reverb|echo|melody|effects?|animations?|transitions?|gradients?|shadows?|emojis?|exclamation (?:marks?|points?)|adjectives|jargon|bullet points|bullets|white ?space|space|pictures?|images?|icons?|charts?|examples?|humou?r|jokes?|commas|dashes|em dashes|headings|slides|comments|glow|texture|neon|purple|blue|red|green|yellow|orange|pink|black|white|gold|serifs?|fonts?|corners|borders|outlines?';
const START = '(?:(?:hmm+|no|nah|ok(?:ay)?|well|but|and|also|bob|please|sorry|actually|honestly|yes|good|nice|great)[,.!]? )*';
const IT = '(?:(?:it|that|this|they|these|those|everything|the (?:whole thing|result|picture|image|model|poster|slides?|text|essay|song|beat|colou?rs?|music|video|design|page|letter|tone|style|mood|look|font))(?:[’\']s|[’\']re| is| are| looks?| sounds?| reads?| feels?)?|looks?|sounds?|reads?|feels?)';
const SOFT = '(?:(?:still|just|all|a|way|far|much|a bit|a little|slightly|kind of|kinda|really|quite) )*';
const TOO = new RegExp(`^${START}(?:${IT} )?${SOFT}too ([a-zé][\\w’'-]*(?: [\\w-]+)?)(?: for (?:me|my taste)| now| still)?(?: and too ([\\w-]+))?$`, 'i');
const MAKE = new RegExp(`^${START}(?:can you |could you )?(?:(?:make|keep|do|write|draw|design) (?:it|this|that|them|everything|the (?:whole thing|text|colou?rs?|tone|style|mood|look)) |i(?:[’']d| would) (?:like|want|prefer) (?:it|this|that) |i want (?:it|this) |be |go )?${SOFT}((?:more |less |not (?:so|as) )?[a-zé][\\w-]*)(?: next time| from now on| please|,? (?:not so|less) [\\w-]+)?(?: please)?$`, 'i');
const AMOUNT = new RegExp(`^${START}(?:(?:it )?(?:needs|use|give (?:it|me)|put in|with|add|i(?:[’']d| would) (?:like|want)|there (?:is|are)|has) )?(?:way |much |a (?:bit|little|lot) |far )?((?:(?:too )?(?:many|much|few|little)|more|less|fewer|no|no more|without(?: any)?)) (?:of )?(?:the |those |these )?(${NOUNS})(?: (?:next time|from now on|at all|please|in (?:it|there)))*$`, 'i');
const LIKES = new RegExp(`^${START}(?:next time |from now on |in future )?(?:i (?:really |just |also )?(like|love|prefer|hate|dislike|don[’']t like|do not like|can[’']t stand|never want|always want)|(always|never|stop|don[’']t|do not|avoid|please use|use)(?: using| use| put(?:ting)?| writ(?:e|ing)| add(?:ing)?| mak(?:e|ing))?) (.{3,70}?)(?: (?:in (?:my|your) \\w+|next time|from now on|please))*$`, 'i');
const LATER = /\b(?:next time|from now on|in future|always|never)\b/i;

const plain = (s) => s.replace(/[“”"]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '');
/** "darker" and "too bright" want the same. @returns [axis, 0 | 1: the side that they want] or null */
function side(word, wants) {
  const w = word.toLowerCase().replace(/^(?:more|less|not (?:so|as)) /, ''), stems = [w, w.replace(/er$/, ''), w.replace(/ier$/, 'y'), w.replace(/er$/, 'e'), w.replace(/(\w)\1er$/, '$1')], less = /^(?:less|not)/i.test(word);
  for (const [axis, sides] of Object.entries(AXES)) for (const i of [0, 1]) if (stems.some((s) => new RegExp(`^(?:${sides[i]})$`, 'i').test(s))) return [axis, (wants !== less) === true ? i : 1 - i];
  return null;
}

/** @returns { key, say, sure } what is to be kept of these words, or null. `sure`: once is enough */
function heard(text) {
  const t = plain(text);
  if (!t || t.split(' ').length > 16) return null;
  let m = TOO.exec(t);
  const say = t.slice(0, LONG);
  if (m && !/^(?:late|bad|good|expensive|many|much|early|soon|kind|tired)\b/i.test(m[1])) { const s = side(m[1], false); return s ? { key: `${s[0]}:${s[1]}`, axis: s[0], say, sure: AXES[s[0]][2] } : null; }
  m = AMOUNT.exec(t);
  if (m) {
    const less = /^(?:too (?:many|much)|many|much|less|fewer|no|without)/i.test(m[1]) && !/^more/i.test(m[1]), noun = m[2].toLowerCase().replace(/colour/, 'color').replace(/s$/, '');
    return { key: `${noun}:${less ? 'less' : 'more'}`, axis: noun, say, sure: true };
  }
  m = MAKE.exec(t);
  if (m) {
    const word = m[1], s = /^(?:more|less|not (?:so|as)) /i.test(word) || /er$/i.test(word) || LATER.test(t) ? side(word, true) : null;
    if (s) return { key: `${s[0]}:${s[1]}`, axis: s[0], say, sure: AXES[s[0]][2] || LATER.test(t) };
  }
  m = LIKES.exec(t);
  // “I like it” says nothing about the next one, and “I love my dog” nothing about a poster.
  if (m && !/^(?:it|this|that|them|the (?:first|second|third|last|old|new|other) (?:one|version)|you|my|your|to |how you)\b/i.test(m[3]) && (LATER.test(t) || new RegExp(`\\b(?:${NOUNS}|${Object.values(AXES).flat().filter((x) => typeof x === 'string').join('|')})\\b`, 'i').test(m[3]))) {
    return { key: `said:${m[3].toLowerCase().replace(/\W+/g, ' ').slice(0, 40)}`, axis: `said:${m[3].toLowerCase().replace(/\W+/g, ' ').slice(0, 40)}`, say, sure: LATER.test(t) || !/^the [\w-]+$/i.test(m[3]) };
  }
  return null;
}

/** Puts a note into the list. What they say now takes the place of the opposite that they said before. @returns the list, or null when nothing was to be kept */
function keep(notes, text, kind, now = Date.now()) {
  const h = heard(text);
  if (!h || !kind) return null;
  const same = notes.find((n) => n.kind === kind && n.key === h.key);
  if (same) return notes.map((n) => (n === same ? { ...n, say: h.say, times: n.times + 1, at: now, sure: true } : n));
  const id = `t${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  return [{ id, kind, key: h.key, axis: h.axis, say: h.say, times: 1, sure: h.sure, at: now }, ...notes.filter((n) => !(n.kind === kind && n.axis === h.axis))].slice(0, MOST);
}

/** What goes along with a job of this kind, for maker and judge alike. */
const forKind = (notes, kind) => notes.filter((n) => n.kind === kind && n.sure).slice(0, EACH).map((n) => `- “${n.say}”${n.times > 1 ? ` (${n.times} times)` : ''}`).join('\n');

module.exports = { heard, keep, forKind, MOST };
