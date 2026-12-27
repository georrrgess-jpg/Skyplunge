'use strict';
// What is in a sentence with several things to do, by its words alone: where one ends and the next begins, where each can be
// done, and which goes on from which. "Find a hotel in Rome, write to Sam which one it is, and remind me at five to book it"
// is a search, a letter that waits for it, and a reminder of "the hotel in Rome". Nothing is guessed: where the words leave
// a doubt, `sure` is false, and whoever asked takes a closer look.
const { ORDER } = require('../jobs');
const { clauses, unquoted } = require('./clauses');
const { kindOf, HERE, ONLINE, KNOWN } = require('./plan');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[ \t]+/g, ' ').replace(/[.!?\s]+$/, '');
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const HI = '(?:(?:ok(?:ay)?|hey|oh|so|and|now|alright|all right|great|cool|bob|please|um|uh|actually)[, ]+)*';
const POLITE = /^(?:(?:please|can you|could you|would you|will you|go ahead and|just|also|then|and|maybe|i(?:'d| would) like you to|i (?:want|need) you to|you can|quickly|you should)[, ]+)+/i;
const DOING = "(?:(?:do(?:ing)?|work(?:ing)?|at|on|busy|finish(?:ing)?|wait(?:ing)?)(?: (?:with|on|for))?(?: (?:that|this|it|the (?:rest|other|first)(?: one)?))?)";
const WHILE = `(?:while|as) (?:you(?:'re| are)? ${DOING}|(?:that|this|it)(?:'s| is)? (?:run(?:s|ning)|go(?:es|ing)(?: on)?|load(?:s|ing)|happen(?:s|ing)))`;
const PARALLEL = `(?:${WHILE}|meanwhile|in the meantime|in the meanwhile|at the same time|in parallel|simultaneously|separately)`;
const APART = `(?:${PARALLEL}|on the side|in the background|on another note|(?:one more|another|a different|a separate) (?:thing|job|task)|something else)`;
const STRONG = [new RegExp(`^${HI}(?:also[, ]+)?${APART}[,:]? +${HI}(?:also[, ]+)?(.+)$`, 'i'), new RegExp(`^${HI}(.+?),? (?:in the background|in the meantime|meanwhile|on the side|separately|while you(?:'re| are)? (?:work(?:ing)?|busy|do(?:ing)? (?:that|this|it)))(?: please)?$`, 'i')];
const WEAK = [/^(?:(?:ok(?:ay)?|oh|so|bob|please)[, ]+)*(?:(?:and|oh and|can you|could you)[, ]+)*(?:also|plus|by the way|btw|additionally|besides that)[, ]+(.+)$/i, /^(?:(?:ok(?:ay)?|oh|so|bob)[, ]+)*(.+?),? (?:too|as well|also|while you(?:'re| are) at it)$/i, /^(?:(?:can|could|would) you |please )also (.+)$/i, /^(?:oh |ok(?:ay)? |bob[, ]+)*and[, ]+(.+)$/i];

/** How it is said: 'strong' for "while you do that", 'weak' for "also", '' for nothing of the kind. @returns { how, text } */
function marked(text) {
  const t = straight(text);
  if (/\bin the background$/i.test(t) && /^(?:what|who|where|when|why|which|how)\b|\bwith (?:an?|the|some|lots of|two|three|my|our|us)\b/i.test(t)) return { how: '', text: t };
  for (const [how, list] of [['strong', STRONG], ['weak', WEAK]]) {
    const m = list.map((re) => re.exec(t)).find(Boolean);
    if (m) return { how, text: m[1].replace(POLITE, '') };
  }
  return { how: '', text: t.replace(new RegExp(`^${HI}`, 'i'), '') };
}

// --- cutting -------------------------------------------------------------------------------------
const FEW = '(?:(?:a )?(?:few|couple(?: of)?)|some|two|three|four|five|six|several|these|the following|[2-6])';
const LEAD = new RegExp(`^(?:(?:i (?:want|need|would like|'d like) you to|can you|could you|please|i(?:'ve| have)(?: got)?|there are|here are|i need|do|handle|take care of|work on|get|help me with)[, ]+)*(?:me )?${FEW}(?: \\w+)? (?:things|jobs|tasks|favou?rs)(?: (?:for (?:me|you)|to do|done|at once|at the same time|please|in parallel))*\\s*[.:;,-]\\s*`, 'i');
const COUNTED = /^(?:(?:and|then)[, ]+)?(?:(?:first|second|third|fourth|fifth|last)(?:ly)?(?: of all)?|finally|(?:number|thing) (?:one|two|three|four|five|\d)|\d+[.)]|[-*•]|after that|next)[,:]?\s+/i;
const JOINT = /(\s*[;\n]\s*|(?<!\b(?:a\.?m|p\.?m|st|dr|mr|mrs|ms|no|vs|etc)|\b\p{Lu})[.!?]\s+(?=\p{Lu})|\s*,\s*(?:(?:and|also|then|plus|as well as)\s+)*|\s+(?:and|plus)\s+(?:(?:also|then)\s+)*|\s+then\s+(?:also\s+)?)/iu;
const MAKES = /^(?:make|create|prepare|put together|give me|build|plan)(?: me)? (?:an?|the) (?:\w+ )?(?:plan|itinerary|summary|comparison|overview|table|list|recommendation|budget)\b/i;
const begins = (p) => ORDER.test(p) || MAKES.test(p) || /^(?:tell|show|let) (?:me|\p{Lu})/iu.test(p) || /^(?:plan|suggest|recommend|collect|gather|investigate|figure out|summari[sz]e|proofread|rename|zip|tidy|sort)\b/i.test(p);
const TOGETHER = new RegExp(`^(?:and )?${PARALLEL}(?:[, ]+|$)`, 'i');

/** The things to do, each with whether it was said to come after the one before. "Milk, bread and pears" stay together. */
function cut(text) {
  const out = [], pieces = clauses(straight(text).replace(LEAD, ''), JOINT);
  for (let i = 0; i < pieces.length; i += 2) {
    const joint = pieces[i - 1] || '';
    let p = pieces[i].trim().replace(POLITE, '');
    const rest = p.replace(TOGETHER, '').replace(POLITE, '');
    // Only consume "meanwhile" or "while that loads" between actual requests, never
    // as part of the title of a document or text that belongs in a draft.
    if (rest !== p && begins(rest || pieces[i + 2]?.trim() || '')) p = rest;
    const next = /\bthen\b/i.test(joint) || /^(?:after that|next|then|finally)\b/i.test(p);
    p = p.replace(COUNTED, '').replace(POLITE, '').trim();
    if (!p || /^while you(?:'re| are) at it$/i.test(p)) continue;
    if (begins(p)) out.push({ text: p, next });
    else if (out.length) {
      // "find a hotel in Rome and a flight to Rome": two searches with one word for both.
      const verb = /^(?:find|look up|search for)(?: me| us)?(?= (?:an?|some) .*\b(?:in|to|for|from|near|under) \S)/i.exec(out.at(-1).text);
      if (verb && /^(?:an?|some) (?:[\w-]+ ){1,3}(?:in|to|for|from|near|under) \S/i.test(p)) out.push({ text: `${verb[0]} ${p}`, next });
      else out.at(-1).text += joint + pieces[i].trim();
    }
    else return [];
  }
  return out;
}

// --- where each belongs ----------------------------------------------------------------------------
/** What is in front of them, which only the hand with the mouse can mean. */
const FRONT = /\b(?:this|these|here|(?:the|that|current|open) (?:document|page|sheet|slide|window|tab|form|cell|text|picture|image|file|selection|screen|title|table|paragraph|column|row|button|field|box|link|list|inbox|e?mail|message))\b/i;
const LEANS = /\b(?:it|its|them|they|their|that|those|these|this|ones?|which|both|results?|there|each|same|all of|whichever|everything|the (?:best|cheapest|winner|first|second|third|last|other))\b/i;
const LOOKUP = /^(?:find(?: out)?|look (?:up|for|into)|search|check|compare|research|get me|see (?:if|what|when|how)|investigate|what|who|when|where|which|how)\b/i;
const BARE = /^\S+(?: (?:up|for|me|out|into))* the \S+(?: \S+)?$/i; // "check the price": of what they have before them
const SENDS = /^(?:(?:e-?)?mail|send|text|message|forward|share|post|book|buy|order|reserve|pay|submit|publish|add|put|save) .*\b(?:it|them|that|those|both|one)\b/i;
const PAPER = /\b(?:(?:spread)?sheet|excel|word|document|power ?point|slides?|file|pdf|notepad|folder)\b/i;
const HANDS = /\b(?:draw|paint|sketch|drag|play (?:a |the )?(?:game|level|chess))\b/i;

const OF_THEIRS = /\b(?:summary of|summari[sz]e|translate|proofread|review|rewrite|shorten|edit|reply to|answer) (?:the|my|our|his|her)\b/i;

/** @returns 'web' | 'think' | 'pc' | 'hands', 'front' for what only the one at the screen can mean, or '' when the words do not say */
function place(p) {
  p = unquoted(p);
  if (HANDS.test(p)) return 'hands';
  if (FRONT.test(p)) return 'front';
  if (OF_THEIRS.test(p)) return ''; // written about something that he would have to read first
  if (HERE.test(p) || ONLINE.test(p) || KNOWN.test(p)) return kindOf(p);
  return MAKES.test(p) ? 'think' : /^(?:compare|find|search|look for|get me|recommend|suggest)\b/i.test(p) && p.split(' ').length > 3 ? 'web' : '';
}

const VERB = /^(?:find(?: out)?|look (?:up|for|into)|search(?: for)?|check|compare|research|get|book|reserve|write|draft|recommend|suggest|pick|choose|make|create|collect)(?: me| us)?\s+/i;
/** "Find me a hotel in Rome under 150" is about "the hotel in Rome". '' when it is about nothing with a name. */
function thing(p) {
  if (!VERB.test(p) || /^(?:write|draft|make)(?: me)? (?:to|back)\b/i.test(p)) return '';
  const what = p.replace(VERB, '').replace(/^(?:(?:an?|the|some|any|my|two|three|four|five|six|ten|\d+|good|cheap|nice|cheapest|best)\s+)+/i, '').split(/,| (?:under|below|over|for less|with|by|that|which|who|before|after|between|within|and|or|for (?:the|next|this|\d|\w+day|two|three|me|us))\b/i)[0].trim();
  return what && what.split(' ').length <= 6 && !LEANS.test(what) ? `the ${what}` : '';
}
const placeIn = (p) => /\b(?:in|to|at|near|around|from) (\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*)/u.exec(p)?.[1] || '';
// Resolve “there” and “it” only in the instruction. The draft itself must keep the user's words.
function resolveReference(text, pattern, replacement) {
  const match = pattern.exec(unquoted(text));
  return match ? text.slice(0, match.index) + replacement + text.slice(match.index + match[0].length) : text;
}

/**
 * @param known whether one of these is done on this PC at once, by its words: a reminder, a timer, the weather
 * @param several when trying to split an ordinary request, a single clause already rules that out
 * @returns { parts: [{ n, kind: 'now' | 'web' | 'think' | 'pc' | 'hands' | 'front' | '', text, after: [n] }], sure }
 */
function wishes(text, { known = () => false, several = false } = {}) {
  const requests = cut(text), parts = [];
  // Asking whether a clause is local can walk every skill again. No classification can turn one clause into two.
  if (several && requests.length < 2) return { parts, sure: false };
  let sure = true;
  for (const { text: said, next } of requests) {
    let p = said;
    const looked = parts.filter((x) => ['web', 'think', 'pc'].includes(x.kind)), before = looked.at(-1);
    // "Also find a hotel there": where the one before was about.
    const where = before && /\b(?:over )?there\b/i.test(p) && placeIn(before.text);
    if (where) p = resolveReference(p, /\b(?:over )?there\b/i, `in ${where}`);
    const sought = looked.filter((x) => LOOKUP.test(x.text)).at(-1) || before; // "book it" is about what was looked for, not about the letter after that
    // A reminder is told as it stands, so it has to say what "it" is.
    const name = before && /\b(?:it|them|that one|those)\b/i.test(p) ? thing(sought.text) : '';
    if (name && /^remind me\b/i.test(p)) p = resolveReference(p, /\b(?:it|them|that one|those)\b(?=(?: (?:at|on|by|tomorrow|today|tonight|before|in)\b.*)?$)/i, name);
    const now = known(p);
    if (now) {
      if (next && before) sure = false; // an immediate action can't be done ahead of its prerequisite
      parts.push({ n: parts.length + 1, kind: 'now', text: capital(p), after: [] });
      continue;
    }
    // "The hotel" of a later part is the one of an earlier part.
    const nouns = (s) => (s.toLowerCase().match(/\p{L}{4,}/gu) || []).map((w) => w.replace(/s$/, ''));
    const known1 = new Map(looked.flatMap((x) => nouns(x.text).map((w) => [w, x.n])));
    const instruction = unquoted(p);
    const again = [...instruction.toLowerCase().matchAll(/\bthe ((?:\p{L}+ ?){1,3})/gu)].flatMap((m) => m[1].trim().split(' ')).map((w) => known1.get(w.replace(/s$/, ''))).find(Boolean);
    const leans = LEANS.test(instruction) || !!again, many = /\b(?:them|both|all|those|these|each|everything|results|which)\b/i.test(instruction) || MAKES.test(instruction) || /^compare them/i.test(instruction);
    let kind = place(instruction);
    if (kind === 'front' && before && !/\b(?:this|here)\b/i.test(p) && again) kind = place(p.replace(FRONT, '')) || 'pc';
    // What only refines the search before it is the same job.
    if (before && before === parts.at(-1) && ['web', 'think'].includes(before.kind) && LOOKUP.test(before.text) && !PAPER.test(p) && looked.length === 1 && (/^(?:compare|summari[sz]e|list|rank)\b/i.test(p) || (leans && !again && /^(?:give me|tell me|show me|pick|choose)\b/i.test(p)))) {
      before.text += ` and ${p}`;
      continue;
    }
    const after = again && !many ? [again] : (leans || MAKES.test(p)) && looked.length ? (many ? looked.map((x) => x.n) : [before.n]) : next && before ? [before.n] : [];
    if (after.length && (!kind || kind === 'front')) kind = PAPER.test(p) ? 'pc' : SENDS.test(p) || /\bcalendar\b/i.test(p) ? 'hands' : MAKES.test(p) || /^compare|^summari|^tell|^write/i.test(p) ? 'think' : '';
    if (after.length && kind === 'pc' && /\b(?:calendar|inbox)\b/i.test(p)) kind = 'hands';
    if (!kind || kind === 'front' || (leans && !after.length) || (['web', 'think'].includes(kind) && BARE.test(p) && !after.length)) sure = false;
    // A timer or another local step is absent from looked, but “then” still requires it to succeed.
    if (next && parts.at(-1)?.kind === 'now') after.push(parts.at(-1).n);
    parts.push({ n: parts.length + 1, kind, text: capital(p), after });
  }
  if (parts.length > 8) sure = false;
  return { parts, sure: sure && parts.length > 0 };
}

const SMALL = new Set(['find', 'make', 'look', 'also', 'with', 'from', 'that', 'this', 'then', 'them', 'some', 'into', 'under', 'please', 'check', 'write', 'search', 'online', 'price', 'prices', 'cheap', 'best', 'good', 'three', 'compare', 'about', 'what', 'when', 'where']);
/** Whether two wishes are about the same things, so that the second may be a part of the first. */
function akin(a, b) {
  const words = (s) => new Set((String(s).toLowerCase().match(/\p{L}{4,}/gu) || []).filter((w) => !SMALL.has(w)).map((w) => w.replace(/(?:ies|es|s|ing)$/, '')));
  const one = words(a);
  return [...words(b)].some((w) => one.has(w));
}

// Waiting for a local shortcut says nothing about whether this job can use a background worker.
const needsWork = (p, parts) => p.after.some((n) => parts[n - 1].kind !== 'now');

/**
 * Whether something said during a job is a thing of its own, or several, that need not disturb it.
 * @param job what the running job is about
 * @param sure the caller already knows this is an independent request
 * @returns as wishes(), or null when it may be about the job: that is for whoever does it
 */
function apart(text, { job = '', known, room = true, sure = false } = {}) {
  const { how, text: rest } = marked(text), found = wishes(rest, { known });
  if (!found.parts.length) return null;
  // Reuse the reading for the local and explicit cases as well. A quick local answer needs no worker.
  const local = found.parts.every((p) => p.kind === 'now');
  if (local && found.sure && how && rest !== text) return found;
  if (!room) return null;
  if (sure && (found.sure || found.parts.length > 1)) return found;
  if (!found.sure || local) return null;
  for (const p of found.parts) {
    if (p.kind === 'now' || needsWork(p, found.parts)) continue;
    if (p.kind === 'hands') return null; // "after that" has been heard before; now is the turn of the other
    if (how === 'strong') {
      if (p.kind === 'pc' && !/\b(?:my|the|in|all) (?:\w+ )?(?:downloads|desktop|documents|pictures|photos|screenshots|videos|music|invoices|receipts)\b|\bnew \w+|\.\w{2,4}\b/i.test(p.text)) return null;
      continue;
    }
    if (akin(job, p.text)) return null;
    if (p.kind === 'pc') return null;
    if (!(LOOKUP.test(p.text) && !/^(?:what|who|when|where|which|how)\b/i.test(p.text)) && !(how === 'weak' && p.kind === 'think')) return null;
    if (p.text.split(' ').length < 4) return null;
  }
  return { ...found, how };
}

module.exports = { marked, cut, wishes, apart, akin, thing, place, needsWork, LEANS, FRONT };
