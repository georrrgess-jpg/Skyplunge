'use strict';
// The other half of this is ../mended.js: that one only swaps like for like, in every sentence, also for the model.
// What is left of a sentence once they have changed their mind in the middle of it, or thought aloud:
// "an alarm for 7, wait, no, 7:30", "search for red shoes, um, no, blue shoes", "in like twenty minutes".
// It gives readings, the likeliest first, and decides nothing: one only counts when somebody understands
// all of it, see Session.reading(). The model always hears the sentence as it was said.
const { straight, VERBS, ONES, TENS } = require('../language');

// "let me think", "what was it": said while looking for the word. Between commas only, or before a number.
const THINKING = /(?:[\s,.]*[,.…]|^)\s*(?:(?:um+|uh+|erm?|hmm+|oh|ah|yeah|so|well)[\s,.]+)*(?:let me (?:think|see|remember)|let'?s (?:see|say)|what (?:was|is|'s) it(?: called)?(?: again)?|what(?:'s| is) (?:it|that|his name|her name) called|what do you call it|how do (?:i|you) (?:say|put) (?:it|this)|give me a (?:sec|second|moment)|you know(?: what i mean)?|oh yeah|oh yes|that'?s it)(?:[\s,.]+(?:um+|uh+|oh|yeah|yes|right|that'?s it|ah))*[\s,.]+(?=\w)/gi;
const NUMBER = `(?:\\d|an?\\b|half\\b|(?:${[...ONES, ...Object.keys(TENS), 'couple'].join('|')})\\b)`;
const ROUGHLY = new RegExp(`\\b(in|for|at|to|by|about|around) (?:like|um+|uh+|maybe|say|let'?s say|i don'?t know|i dunno|probably|roughly|just)(?:[\\s,]+(?:like|um+|uh+|maybe|say|about))*,? (?=${NUMBER})`, 'gi');

/** Without what they only said while thinking. */
function smooth(text) {
  const t = straight(text).replace(ROUGHLY, '$1 ').replace(THINKING, (m, at) => (at ? ' ' : '')).replace(/,?\s+(?:and|or),?\s+(and|or)\b/gi, ' $1').replace(/ {2,}/g, ' ').trim();
  return /\w/.test(t) ? t : text;
}

// The words between the first thought and the second. Several usually come together: "wait, no", "no sorry, I mean".
const TURN = "(?:no+|nope|nah|wait|sorry|actually|oops|rather|or rather|hang on|hold on|i mean(?:t)?(?: to say)?|scratch that|strike that|correction|my mistake|my bad|not that|on second thoughts?|changed my mind|better)", ALONG = "(?:um+|uh+|erm?|oh|well|or|just|yeah|please|make (?:it|that)|let'?s (?:say|make it|do)|let'?s go (?:with|for))";
const RUN = new RegExp(`(?:[\\s,.;!?…–-]+(?:${TURN}|${ALONG})(?![\\w']))+[\\s,.;:!?…–-]+(?=\\w)`, 'gi');
const TURNS = new RegExp(`(?:^|[^\\w'])${TURN}(?![\\w'])`, 'gi');
// Alone and without a comma before it, "no" or "sorry" may be a word of the sentence.
const FIRM = /\bi mean|scratch that|strike that|rather|correction|my (?:mistake|bad)|not that|second thought|changed my mind|(?:hang|hold) on/i;

const N = `(?:\\d+(?:[.:]\\d+)?|(?:an? )?(?:hundred|couple)|(?:${Object.keys(TENS).join('|')})(?:[ -](?:${ONES.slice(1, 10).join('|')}))?|${ONES.slice(1).join('|')})`;
const DAYS = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const CLOCK = `(?:half (?:past )?${N}|(?:a )?quarter (?:past|to) ${N}|${N} (?:past|to) ${N}|noon|midday|midnight|${N}(?: (?:thirty|fifteen|forty[ -]five))?)(?: ?(?:a\\.?m\\.?|p\\.?m\\.?|o'?clock))?`;
// What can stand in the place of something of its own kind.
const KINDS = [
  { re: `(?:for )?(?:an? |${N} )?(?:and a half )?${N}? ?(?:seconds?|minutes?|mins?|hours?|days?|weeks?)`, must: /\b(?:second|minute|min|hour|day|week)s?\b/i },
  { re: `(?:on |this |next )*${DAYS}(?: (?:morning|afternoon|evening|night))?|the day after tomorrow|the day after|(?:today|tomorrow|tonight)(?: (?:morning|afternoon|evening|night))?|next week|(?:at |this |next )?(?:the )?weekend`, day: true },
  { re: '(?:the )?(?:left|right|top|bottom|middle|cent(?:er|re))', bare: true }, { re: 'up|down', bare: true }, { re: `${N} ?(?:%|per ?cent)`, bare: true }, { re: `(?:at |to |by |from )?${CLOCK}`, clock: true },
].map((k) => ({ ...k, whole: new RegExp(`^(?:${k.re})$`, 'i'), first: new RegExp(`^(?:${k.re})(?![\\w':])`, 'i'), any: new RegExp(`(?<![\\w:'])(?:${k.re})(?![\\w':])`, 'gi') }));

/** "tomorrow at 5" into what it is made of, or null when there is something else in it. */
function parts(after) {
  const out = [];
  let rest = after;
  while (rest) {
    const hit = KINDS.map((k) => ({ k, m: k.first.exec(rest) })).filter(({ k, m }) => m && (!k.must || k.must.test(m[0]))).sort((a, b) => b.m[0].length - a.m[0].length)[0];
    if (!hit || out.length > 2) return null;
    out.push({ kind: hit.k, text: hit.m[0] });
    rest = rest.slice(hit.m[0].length).replace(/^[\s,]+(?:and )?/, '');
  }
  return out;
}

/** The last thing of this kind in what they said first gives way to this one. */
function swapped(before, { kind, text }) {
  const all = [...before.matchAll(kind.any)].filter((m) => m[0].trim() && (!kind.must || kind.must.test(m[0])));
  const last = all.at(-1);
  if (kind.day && /^the day after$/i.test(text)) text = /tomorrow/i.test(last?.[0] || '') ? 'the day after tomorrow' : 'tomorrow';
  const unit = kind.clock && /^\d+$|^[a-z -]+$/i.test(text) && !/\b(?:at|half|quarter|noon|midday|midnight|clock)\b/i.test(text);
  if (last) {
    // "at 5" for "at 6", "Friday" for "on Thursday": the little word before it stays unless they say another.
    const lead = /^(?:for|on|at|to|by|from|this|next|the)\b /i, own = lead.exec(text), had = lead.exec(last[0]);
    let to = !own && had ? had[0] + text : text;
    if (kind.clock && !/m\b|clock|noon|night/i.test(text)) to += / ?(?:a\.?m\.?|p\.?m\.?)$/i.exec(last[0])?.[0] || '';
    return `${before.slice(0, last.index)}${to}${before.slice(last.index + last[0].length)}`;
  }
  return kind.bare || unit ? '' : `${before} ${kind.clock && !/^(?:at|by|to|from) /i.test(text) ? `at ${text}` : text}`;
}

/** "At 6" in the place of the time in what they said first, or ''. */
function inPlace(before, after) {
  const made = parts(after);
  return (made && made.reduce((s, part) => s && swapped(s, part), before)) || '';
}

const WISH = new RegExp(`^(?:please )?(?:${[...VERBS, 'email', 'mail', 'message', 'call', 'remind', 'add', 'start', 'stop', 'tell', 'send', 'reply', 'cancel', 'turn', 'tick', 'create', 'check', 'translate', 'read', 'show'].join('|')})\\b`, 'i');
const DICTATED = /\b(?:type|write|say|saying|says|dictate|note|message|text|tell|reply)\b/i; // there, "sorry" and "no" may be words of theirs
const LONGEST = 200;

/** The last change of mind in it: { before, after }, or null. */
function turned(t) {
  let found = null;
  for (const m of t.matchAll(RUN)) {
    const said = m[0].match(TURNS) || [], before = t.slice(0, m.index), after = t.slice(m.index + m[0].length);
    if (!said.length || !/\w/.test(before) || !/\w/.test(after)) continue;
    const off = /^\s*[,.;!?…–-]/.test(m[0]) || /^\s+-/.test(m[0]);
    if (!off && said.length < 2 && !FIRM.test(m[0])) continue;
    if (/\b(?:say|says|saying|said|write|type|there(?:'s| is| are)|or|and|yes|is|was|have|has|got)$/i.test(before)) continue; // "there is no", "yes, no, maybe"
    if (/^(?:about|for|to|i|we|he|she|they|matter|problem|idea|longer|more|less|need|thanks|thank)\b/i.test(after) && !FIRM.test(m[0]) && said.length < 2) continue;
    found = { before: before.trim(), after: after.replace(/[.!?…\s]+$/, '').trim() };
  }
  return found;
}

const NARROWS = /^(?:undo|take back) (?:that|it|this)\b.*\b(?:only|just) the last (?:one|thing|item)\W*$/i;
/**
 * @returns the sentence as they want it in the end, the likeliest reading first; [] when they never changed their mind
 */
function mended(text) {
  if (NARROWS.test(text)) return []; // not the last thing he did, but the last one of what was put down by it: see ../hand/follow.js
  const heard = straight(text).replace(/[.!?…\s]+$/, '');
  if (!heard || heard.length > LONGEST) return [];
  const t = smooth(heard), out = [], add = (s) => s && s !== heard && !out.includes(s) && out.push(s.replace(/ {2,}/g, ' ').trim());
  const turn = turned(t);
  if (!turn) return t !== heard ? [t] : [];
  // "My boss is Karen, no wait, her name is Carol": it is the name that gives way.
  const after = turn.after.replace(/^(?:his|her|its|their|the) name(?:'s| is) (?=\S+(?: \S+)?$)/i, ''), before = mended(turn.before)[0] || turn.before;
  const theirs = DICTATED.test(before);
  // "Saturday was right. Leave it." is a sentence of its own, and nothing that could stand in the place of a word.
  if (/[.!?;]\s+\w|\b(?:was|were|is|are|isn't|wasn't)\b/i.test(after)) return [];
  // "Buy stamps, no, forget the stamps" takes something back and puts nothing in its place. What is left is for those who know the row: see ../widgets/amended.js.
  if (/^(?:forget|scrap|scratch|skip|drop|lose|leave|not|never ?mind|don't|do not) (?!(?:it|that|this)\b)/i.test(after)) return [];
  if (WISH.test(after)) return theirs ? [] : [after];
  const all = inPlace(before, after);
  if (all) return add(all), out;
  if (theirs) return [];
  const b = before.split(' '), a = after.split(' ');
  // "... the budget sheet, no, the invoice": from the same little word on, or from the same name.
  const same = b.findLastIndex((w, i) => i && w.toLowerCase().replace(/^an$/, 'a') === a[0].toLowerCase().replace(/^an$/, 'a'));
  if (same > 0) add([...b.slice(0, same), after].join(' '));
  // "red shoes, no, blue shoes": as many words as they say again.
  for (const n of [a.length, 1]) if (n < b.length) add([...b.slice(0, -n), after].join(' '));
  return out;
}

// What takes a wish back in the breath it was said in.
const LEAVE = "(?:(?:just |please )?leave (?:it|that|this|them|everything)(?: (?:alone|be|out|as it (?:is|was)|as is|like (?:it is|that|this)|the way it (?:is|was)))?|(?:just |please )?(?:keep|leave) (?:it|that) (?:as it (?:is|was)|as is|like (?:that|this|it was)|the way it (?:is|was))|as it (?:is|was)|never ?mind(?: that| it)?|(?:just |please )?forget (?:it|that|about (?:it|that))|(?:please )?(?:don't|do not)(?: do (?:it|that))?|scratch that|strike that|skip (?:it|that)(?: one)?|not that(?: one)?|leave (?:that|this) (?:one|bit|part) out|leave (?:that|this|it) out|that(?:'s| is) not needed|no need)";
const RIGHT = /^(?:the |my |our )?(.{1,40}?) (?:was|is|were) (?:right|correct|fine|good|okay|ok|better|all right)(?: (?:before|already|after all|as it (?:is|was)|all along|the first time))*$/i;
const WHOLLY = new RegExp(`^(?:(?:and|so|just|then|actually|please|no|oh|well)[\\s,]+)*(?:${LEAVE})(?: (?:then|please|after all|for now|thanks|thank you))*$`, 'i');
/**
 * "Put Sunday on the poster. No wait. Saturday was right. Leave it.": a wish that is taken back before it is done.
 * @returns null when nothing is taken back, { stays } with what was right before or '', or { text } when only the last of several wishes goes
 */
function takenBack(text) {
  const t = straight(text).replace(/[.!?…\s]+$/, ''), turn = t.length <= LONGEST && turned(t) || lastSaid(t);
  if (!turn || DICTATED.test(turn.before) || !WISH.test(turn.before.replace(/^(?:(?:and|also|then|so|now|okay|ok|can you|could you|would you|please|just|hey|bob)[\s,]+)+/i, ''))) return null;
  const said = turn.after.split(/[.!?;]+\s+|,\s+/).map((x) => x.replace(/[.!?\s]+$/, '')).filter(Boolean);
  let stays = '', back = false;
  for (const x of said) {
    const right = RIGHT.exec(x);
    if (right) { stays = /^(?:it|that|this|what (?:was|is) there|what it was)$/i.test(right[1]) ? '' : right[1].trim(); back = true; } else if (WHOLLY.test(x)) back = true;
    else if (!/^(?:no+|wait|sorry|oh|actually|okay|ok|thanks|thank you|hm+)$/i.test(x)) return null; // something new is said there as well
  }
  if (!back) return null;
  const cut = /\bone\b|\bbit\b|\bpart\b|^(?:scratch|strike|skip|not) that/i.test(turn.after) && new RegExp(`^(.+?)(?:,? and(?: then| also)?|[,;.] then|;) (?=(?:${[...VERBS, 'remind', 'add', 'start', 'set', 'turn', 'put', 'send', 'open', 'play'].join('|')}) (?!.* and (?:${[...VERBS].join('|')}) ))`, 'i').exec(turn.before);
  return cut ? { text: cut[1] } : { stays };
}
/** The same said as a sentence of its own: "Open Word. Leave it." */
function lastSaid(t) {
  const m = /^(.+?[.!?]) +(?:(?:no|oh|wait|actually|sorry)[\s,.!]+)*([^.!?]{2,60})$/i.exec(t);
  return m && WHOLLY.test(m[2]) ? { before: m[1], after: m[2] } : null;
}

const HALF_SAID = /\b(?:[ap]\.?m\b|morning|breakfast|noon|midday|midnight|afternoon|evening|night|tonight|alarms?|wake|get me up|up at|o'?clock (?:sharp|in)|\d{1,2}[:.]\d{2}\b.*\b(?:1[3-9]|2[0-3])[:.]\d{2}|half|quarter)\b|\d[ap]\.?m\b/i;
const AT_HOUR = new RegExp(`\\bat (\\d{1,2}|${ONES.slice(1, 12).join('|')})([:.]\\d{2}| thirty| fifteen| forty[ -]five)?(?![\\w:.]*\\d| (?:minutes?|hours?|percent)\\b| (?:past|to) (?:\\d|(?:${ONES.slice(1, 13).join('|')})\\b))`, 'gi');
/**
 * "Tomorrow at six, no, eight": six is in the evening for everybody, so the eight that takes its place is too, and not breakfast time.
 * It is the same when they say it a sentence later, see near in ../tasks/when.js.
 * @returns the reading, with "pm" behind the hour where that was meant
 */
function sameHalf(said, reading) {
  if (reading === said || HALF_SAID.test(said)) return reading;
  const hour = (m) => Number(m[1]) || ONES.indexOf(m[1].toLowerCase()), [was] = said.matchAll(AT_HOUR), now = [...reading.matchAll(AT_HOUR)];
  if (!was || now.length !== 1) return reading;
  const [a, b] = [hour(was), hour(now[0])], end = now[0].index + now[0][0].length;
  return a >= 1 && a < 7 && b >= 7 && b < 12 && b - a < 6 ? `${reading.slice(0, end)} pm${reading.slice(end).replace(/^ o'?clock\b/i, '')}` : reading;
}

module.exports = { sameHalf, takenBack, mended, smooth, inPlace };
