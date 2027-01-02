'use strict';
// Everyday English of many places, and the short words of offices and trades, for the PC to understand: "chuck that window in
// the bin", "gonnae turn it doon a wee bit", "remind me EOD". `readings` gives what everybody else would say for it. A reading
// counts only when nobody here understood the words as they were said and somebody understands the reading (see
// session.reading); whatever is still not understood goes to the model exactly as it was said.
//
// What never changes: what is to be typed, written, sent, translated, looked up or explained, whatever stands in quotes, and
// what a reminder or a list is to say. And no reading ends, deletes, sends or buys anything unless the words themselves were
// an order to do so (`ends` in ways.js).
const { layers } = require('./wrap');
const { spell } = require('./spell');
const { times, amounts, twoTimes } = require('./time');
const { ways } = require('./ways');

const LONGEST = 160, MOST = 24;
/** Words that are somebody's content, or are asked about: they stay as they are. */
const CONTENT = /["“”«»]|^(?:(?:please|can you|could you|would you|will you|now|just|kindly|ta|right|and|then)[ ,]+)*(?:type|dictate|write(?! (?:in|on|me a|a) (?:my |the |wee )?(?:list|note|post-?it))|write down|say|spell|reply|respond|answer|tell (?!me\b|us\b)|text (?!me\b|us\b)|message (?!me\b|us\b)|e-?mail (?!me\b|us\b)|send|draft|compose|post|caption|translate|rewrite|rephrase|reword|paraphrase|fix|correct|proofread|define|explain|make (?:this|that|it|the text|my \w+) sound|note (?:that|this|the|down)|quote|sing|read|who|whose|why|is (?:a |an |y['’]?all|it (?:ok|okay|rude|right|correct|bad|wrong)\b)|(?:what|which) (?:does|do (?:i |we |you )?(?:mean|call|say)|did|is the meaning|words?|are (?:some|the) )|what is (?:an? )?\w+ (?:mean|short for)|how (?:do|does|did|can|should) |where does the)/i;
const ABOUT = /\b(?:mean|means|meaning|stands? for|in (?:french|german|spanish|italian|english|polish|dutch|portuguese|scottish|irish|welsh)|the (?:word|phrase|term|expression|saying))\b/i;
/** "Remind me ... to ...": what comes after it is theirs. */
const REMIND = /^(.*?\b(?:remind|remainder|reminder|remember|mind|nudge|ping|holler|shout|bell|buzz|hit|prod|poke|intimate|wake)\b.*?)( (?:to|tae|about) )(.+)$/i;
/** "Add … to my list": what stands between is theirs as well. */
const LISTED = /^(.*?\b(?:add|put|pit|stick|pop|chuck|bung|jot|write|slap|whack|lob)\b(?: down)? )(.+?)( (?:to|on|onto|on to|in|tae|oan|pon) .{0,30}\blist\b.*)$/i;
/** What a reading would have him do that cannot be left to a guess. */
const HARD = /^(?:please )?(?:close|quit|exit|force|shut|turn (?:off|the \w+ off)|switch off|restart|reboot|sleep|put (?:the|my) (?:computer|pc)|lock|log|sign|delete|remove|erase|empty|clear|send|submit|post|publish|reply|forward|buy|order|pay|uninstall|cancel|discard|format|reset|kill|end|stop)\b/i;

const tidied = (t) => t.replace(/\s+([,.!?])/g, '$1').replace(/^[\s,.!-]+|[\s,]+$/g, '').replace(/ {2,}/g, ' ');

/** One sentence in everybody's spelling and times; what a reminder is about stays, but for the time at its end. */
function plain(text, now) {
  const m = REMIND.exec(text), on = !m && LISTED.exec(text);
  if (on) return tidied(`${spell(on[1])} ${on[2]} ${times(spell(on[3]), now)}`);
  if (!m) return tidied(times(spell(text), now));
  const end = times(m[3], now), kept = end !== m[3] && end.startsWith(m[3].slice(0, 3)) ? end : m[3];
  return tidied(times(spell(m[1]), now).replace(/\b(remind|wake|tell) us\b/i, '$1 me') + (/tae/i.test(m[2]) ? ' to ' : m[2]) + kept);
}

/**
 * Other ways to put a sentence, likeliest first. @param terms what they taught him: [{ says, means }], see parts/terms.js
 * @returns [string], at most a few; none for what is not to be touched
 */
function readings(text, { now = new Date(), terms = [] } = {}) {
  if (require('../crew/made').praises(text)) return []; // "nice jingle" is no wish for a jingle
  const said = tidied(String(text || '').normalize('NFC').replace(/[‘’]/g, "'"));
  if (!said || said.length > LONGEST || CONTENT.test(said) || ABOUT.test(said) || !/\p{L}/u.test(said)) return [];
  const own = termed(said, terms), out = [], hard = HARD.test(said) || (own !== said && terms.some((t) => HARD.test(t.means) && own.toLowerCase() === t.means.toLowerCase())); // all of it was a word that they have taught him for just that
  const give = (t, ends) => {
    const s = tidied(t);
    if (!s || out.length >= MOST || s.toLowerCase() === said.toLowerCase() || out.includes(s)) return;
    if (HARD.test(s) && !hard && !ends) return; // it did not say so by itself
    out.push(s);
  };
  for (const start of own === said ? [said] : [own, said]) {
    const p = plain(named(start), now), many = amounts(p), seen = new Set();
    for (const t of [start, p, ...(many === p ? [] : [many]), ...layers(p), ...layers(start).map((l) => plain(l, now))]) {
      if (seen.has(t.toLowerCase()) || CONTENT.test(t)) continue;
      seen.add(t.toLowerCase());
      // What is left when only a greeting went is their own order in their own words.
      for (const w of ways(t)) { give(w.text, w.ends); for (const again of ways(w.text)) give(again.text, w.ends && again.ends); }
      give(t, orders(said, t));
    }
  }
  return out;
}

// Taken for something else by somebody here, though they can only mean one thing: "put off the bluetooth" is no line for a list,
// "a screen photo" is not to be drawn, and "give us a shout in ten minutes" is not a task called "give you a shout".
const SURE = [/^(?:kindly |please )?put (?:on|off) (?:the |my )?(?:blue ?tooth|wi-?fi|sound|music|volume|mic|microphone|camera|night light|dark mode)\b|^(?:kindly |please )?put (?:the |my )?(?:blue ?tooth|wi-?fi|sound|music|volume|microphone|camera|night light) (?:on|off)$/i,
  /\b(?:screen (?:photo|picture|snap|capture|dump|image|grab)|(?:photo|picture|snap|pic|shot) of (?:my|the|this) screen)\b/i, /^(?:please |kindly )?(?:give|gie|gies|gimme|drop|shoot|send)(?: (?:us|me))? (?:a |an )?(?:wee |quick )?(?:shout|bell|buzz|nudge|holler|remainder|ping|heads[- ]up|poke) /i, /^(?:please )?(?:close|shut|open) (?:me|us) (?:the|that|this|a) /i,
  /^(?:please )?(?:close|shut|kill|bin|ditch|chuck) (?:this|that|the) (?:one|wee|little|yoke|here)\b/i, /^(?:please )?(?:hit|press|click) the (?:little |red |wee )?x\b/i, /^write (?:in|on) my list\b/i, /\bwith the x\b/i, /^have a (?:sticky beak|sticky|butcher'?s|gander|squiz|shufti|nosey|deek|geez|keek|wee look) at\b/i, /^(?:please |kindly )?(?:put|set|turn) (?:the )?(?:volume|sound) (?:to|on|at|softer|quieter|louder)\b/i, /^go back to the page i was/i, /^(?:lob|fling|whack|bung|chuck|carry|shove|scoot|park|sling|lash|hoy|hoof|punt) (?:this |that |the )?(?:window|.+ (?:on|on to|onto) (?:the |my )?(?:shopping |grocery |to-?do )?list\b)/i, /^(?:put|make|do|get) (?:the |this |that )?window (?:small|wee|tiny)$/i, /^(?:open|show|bring back) (?:me )?the (?:last|previous) (?:page|tab) (?:that )?i (?:have |just )*(?:closed|shut)/i];
/** What they can only mean, though somebody here takes the words for something else. @returns [string] */
function sure(text, about = {}) {
  const said = tidied(String(text || '').normalize('NFC').replace(/[‘’]/g, "'"));
  if (!said || said.length > LONGEST || CONTENT.test(said) || ABOUT.test(said)) return [];
  const whole = (about.terms || []).find((t) => t.says.toLowerCase().replace(/^(?:the|my|our) /, '') === said.toLowerCase().replace(/^(?:the|my|our) /, '').replace(/[.!?]+$/, ''));
  if (whole) return [whole.means]; // the word that they have taught him, and nothing else
  const p = plain(said, about.now || new Date()), all = [said, ...layers(p)].flatMap((t) => (SURE.some((r) => r.test(t)) ? ways(plain(t, about.now || new Date())) : []));
  const spelled = spell(said).toLowerCase() === said.toLowerCase() ? [] : [...ways(p), ...(/\b(?:timer|alarm)\b/i.test(p) ? [{ text: p }] : [])];
  if (/\bby (?:eod|cob|cop|eow|close of (?:business|play))\b/i.test(said) && REMIND.test(said)) spelled.unshift({ text: p }); // or "by" stays on its end
  return [...new Set([...spelled, ...all].filter((w) => w.ends || !HARD.test(w.text) || HARD.test(said)).map((w) => w.text))];
}

/** "I don't need this tab, close it", "this screen's blinding, tone it down": the "it" is what they have just named. */
function named(text) {
  const m = /^(.*?)[,;.] *(?:so |just |now |and |then |please )*(.*\bit\b.*)$/i.exec(text), what = m && /\b(?:(?:the|my|this|that) )?((?:(?!(?:the|my|this|that|whole|current|bloody|damn|stupid|old)\b)(?<=\b(?:the|my|this|that) )\S+ )?(?:tab|page|window|screen|volume|music|sound|app|program(?:me)?|timer|alarm|laptop|computer|pc))(?:'s)?\b/i.exec(m[1]); // "the chat window" is not the one in front
  return what && m[2].split(' ').length < 8 && !/\b(?:tab|page|window|screen|volume|music|sound)\b/i.test(m[2]) ? m[2].replace(/\bit\b/i, `the ${what[1].toLowerCase()}`) : text;
}

/** Whether `t` begins with the word that the sentence gave as an order itself: "ta-ra, lock the PC". */
function orders(said, t) {
  const first = /^\w+/.exec(t)?.[0] || '', whole = said.toLowerCase(), at = whole.indexOf(t.toLowerCase().slice(0, 12));
  if (!first) return false;
  if (at >= 0) return at === 0 || /(?:[,.!-]\s*|\b(?:and|then|please|kindly|now|just|to|you|me|would|could|can|will|so|gonna|gonnae|gonny|gon|finna|abeg|oya|or|that)\s+)$/i.test(said.slice(0, at)) && !/\b(?:not|don't|never|no|he|she|they|we|should i|if)\s+(?:\w+\s+)?$/i.test(said.slice(0, at));
  return new RegExp(`^${first}\\b`, 'i').test(spell(said)); // "shut yer tab"
}

/** Their own terms, put in for what they say: whole words only. */
function termed(text, terms) {
  let t = text;
  for (const { says, means } of terms) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:(?:the|my|our) )?${says.replace(/^(?:the|my|our) /i, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), () => means);
  return t;
}

module.exports = { readings, sure, termed, twoTimes, CONTENT };
