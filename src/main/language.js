'use strict';
// How people really talk: "um, Bob, could you maybe open Word, no, Excel for me".
// This file takes a sentence down to what was meant and matches it against
// phrases with gaps in them. What the phrases do is in phrases.js.

const { later, remembered } = require('./later');

// --- what is said around a request ------------------------------------------------
const NAME = "(?:bob|bobby|buddy|mate|man|bro|dude|pal|friend)";
const LEAD = new RegExp(`^(?:(?:${[
  'hey', 'hi', 'hiya', 'hello', 'yo', 'okay', 'ok', 'alright', 'alrighty', 'all right', 'right', 'so', 'well(?: then)?', 'um+', 'uh+', 'erm?', 'hmm+', 'ah', 'oh', 'oops', 'yeah', 'yep', 'yes', 'and', 'also', 'then', 'now', 'just', 'please', 'kindly', 'maybe', 'perhaps', 'possibly', 'basically', 'quickly', 'quick', 'real quick', 'actually', 'listen', 'look(?=,)', 'you know(?: what)?', 'like(?=,)', 'i mean', 'sorry(?=,)', 'sorry to (?:bother|interrupt|trouble) you(?: but)?', "if you don't mind", 'if you (?:can|could)(?=,)', 'be so kind as to',
  '(?:can|could|would|will) (?:you|u|ya)(?: be (?:a dear|so kind|an angel|kind enough)(?: and| as to| to)?)?', 'can (?:i|we)(?: get you to)', '(?:can|could|may) (?:i|we)(?= (?:get|have|see) )', '(?:can|could|shall) we(?= (?:go|open|close|see|switch))', 'please could you',
  'i was (?:just )?wondering if you (?:can|could|would)', "i'?d (?:really )?appreciate it if you(?: could| would)?", 'would it be (?:possible|okay|ok|alright) (?:to|for you to)', 'is it possible (?:to|for you to)', '(?:is there )?any chance (?:that )?you (?:could|can)', '(?:do|would) you mind', 'mind(?= \\w+ing\\b)',
  "(?:what )?(?:i|we)(?: really| just)?(?:'d| would)? (?:need|want|like)(?: is for)?(?: you)?(?: to(?: do is)?)?(?= (?:you |to )*(?:open|close|shut|launch|start|run|go|switch|take|turn|mute|make|put|set|see|minimi|maximi|scroll|refresh|reload|undo|redo|save|copy|paste|use|have|play|pause|skip|zoom|search|look|google|find|get|bring|move|snap|press|bookmark|select|print|show))",
  "what i'?d like is for you to", 'to(?= (?:open|close|launch))', 'i think i (?:want|need) to', "let'?s", 'let me(?= (?:see|have))', 'go ahead(?: and)?', 'go on(?=,)(?: and)?', 'do me a (?:favou?r|solid)(?: and)?', 'be a (?:dear|darling|star|good man)(?: and)?', 'how about(?: you)?(?= \\w)', "why don'?t you", 'try(?= \\w+ing\\b)', "(?:it'?s )?time to", 'you can(?= \\w+ (?:this|that|the|it|down|up)\\b)', 'feel free to', 'i guess(?=,)', 'then',
  `(?:${NAME})(?=[ ,.!]|$)`,
].join('|')})(?:[\\s,.!-]+|$))+`, 'i');

const TAIL = new RegExp(`(?:[\\s,.!]+(?:${[
  'please', 'pls', 'plz', 'for me', 'thanks(?: a lot| so much)?', 'thank you(?: very much| so much)?', 'cheers', 'ta', NAME, '(?:real |really )?(?:quick|quickly|fast)', "if you (?:could|would|can|don'?t mind|please|like)", '(?:would|will|could|can) (?:you|ya)', 'shall we', "won'?t you", 'ok(?:ay)?', 'i guess', 'i think', 'will do', 'when you (?:get|have) a (?:chance|moment|minute|sec|second)',
].join('|')}))+[.!?\\s]*$`, 'i');
// Said at the end of an order, but part of the words when something is searched for or written.
const LOOSE_TAIL = /(?:[\s,.!]+(?:now|right now|right away|straight away|at once|immediately|asap|then|too|as well|also|again|already|instead|one|here|there|in here|over there|for a (?:moment|second|sec|minute)))+[.!?\s]*$/i;

const VERBS = 'open launch start close shut quit exit take grab capture copy paste cut select scroll go switch swap show search google look type write press hit play pause mute unmute skip minimise minimize maximise maximize refresh reload undo redo save find put turn zoom move delete bring pull give set download print change remove snap dock hide restore reopen bookmark duplicate rewind raise lower increase decrease reduce make get have use run dim jump resume highlight underline kill fire load pop'.split(' ');
// "Would you mind opening", "if you opened": back to the plain verb.
const PLAIN = new Map();
for (const v of VERBS) {
  const e = v.endsWith('e'), short = /^(?:shut|quit|cut|grab|hit|put|set|snap|skip|stop|scroll|get|run|dim|swap|pop)$/.test(v) && v !== 'scroll';
  const stem = e ? v.slice(0, -1) : short ? v + v.at(-1) : v;
  PLAIN.set(`${stem}ing`, v);
  if (!/^(?:go|take|write|find|give|bring|have|get|run|make|put|set|cut|shut|hit)$/.test(v)) PLAIN.set(e ? `${v}d` : `${stem}ed`, v);
}
for (const [a, b] of Object.entries({ went: 'go', took: 'take', wrote: 'write', found: 'find', gave: 'give', brought: 'bring', got: 'get', ran: 'run', made: 'make', put: 'put', set: 'set', shut: 'shut' })) PLAIN.set(a, b);
const ASKED_ABOUT = /\b(?:mind|appreciate it if you|try|how about(?: you)?|wondering if you)[\s,]+$/i;

const SHORT = { wanna: 'want to', gimme: 'give me', lemme: 'let me', gotta: 'have to' };
const straight = remembered((text) => text.replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/…/g, '...').replace(/\s+/g, ' ').replace(/\b(?:wanna|gimme|lemme|gotta)\b/gi, (w) => SHORT[w.toLowerCase()]).trim());

// "It's too loud, turn it down": the second half says it all.
const WHY = "(?:i can'?t (?:hear|see) (?:it|this|that|a thing|anything|you|much)|(?:it|this|that)(?:'s| is) (?:(?:way |much )?too|so|very|really) (?:loud|quiet|bright|dark|dim|small|big))";
const WHY_FIRST = new RegExp(`^${WHY}[\\s,.;!-]+(?:(?:so|and|can you|could you|please)[\\s,]+)*(?=\\w+ )`, 'i'), WHY_LAST = new RegExp(`(?<=\\w \\w.*)(?:\\s*[,.;!-]\\s*|\\s+(?:because|cause|cos|as|since)\\s+)${WHY}[\\s.!]*$`, 'i');

const NOISES = /(?:^|[\s,]+)(?:um+|uh+|uhm|erm?|hmm+)(?=[\s,.!?]|$)[,.]*/gi;
const NOISE_FIRST = /^((?:(?:hey|hi|ok|okay|so|and|well|oh|yeah|bob|please)[\s,]+)*)(?:um+|uh+m?|erm|hmm+)(?=[\s,.!?…-]|$)[\s,.!?…-]*/i;
// Typed in a hurry, or written down by ears that know no apostrophes.
const BARE = { im: "i'm", ive: "i've", youre: "you're", theyre: "they're", lets: "let's", dont: "don't", cant: "can't", wont: "won't" };
for (const w of ['what', 'who', 'where', 'when', 'how', 'that']) BARE[`${w}s`] = `${w}'s`;
for (const w of ['does', 'did', 'is', 'are', 'was', 'were', 'has', 'have', 'had', 'could', 'would', 'should']) BARE[`${w}nt`] = `${w}n't`;
const likeIt = (w, to) => (/^\p{Lu}/u.test(w) ? to.charAt(0).toUpperCase() + to.slice(1) : to);
/** "dana doesnt eat meat" to "dana doesn't eat meat" */
const apostrophes = (text) => text.replace(/(?<![\w'’.-])[a-z]+(?![\w'’-])/gi, (w) => (Object.hasOwn(BARE, w.toLowerCase()) ? likeIt(w, BARE[w.toLowerCase()]) : w));
/** Without "um", wherever it was said. */
const noNoise = (text) => text.replace(/(?:^|[\s,]+)(?:[Uu]m+|[Uu]h+|[Uu]hm|[Ee]rm|[Hh]mm+)(?=[\s,.!?]|$)[,.]*/g, ' ').replace(/ {2,}/g, ' ').trim();
/** The beginning put right, which says what a sentence is: "um whats on today" to "what's on today". The rest may be words to be written down, and stays as it is. */
function begun(text) {
  let t = text, was;
  do [was, t] = [t, t.replace(NOISE_FIRST, '$1')]; while (t !== was);
  t = t.replace(/^(\W*(?:(?:hey|hi|ok|okay|so|and|well|oh|yeah|bob|please)[\s,]+)*)([a-z]+)(?![\w'’-])/i, (_, first, w) => first + apostrophes(w));
  return /\w/.test(t) ? t : text;
}

/** Takes the "um", "Bob", "could you" and "please" off, and leaves what is asked. */
const tidy = remembered((text) => {
  let t = straight(text).replace(NOISES, ' ').replace(/ {2,}/g, ' ').replace(/,\s*(?:like|you know|i guess|basically|honestly|obviously|if (?:that's|it's) (?:ok|okay|possible|alright)|if you don't mind|please)\s*,/gi, ' ')
    .replace(/,\s*like,? (?=(?:maybe )?(?:around|about|at|in|by) (?:\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|an?|noon|midday|midnight|lunch|dinner)\b))/gi, ' ').trim(); // "…, like around ten"
  t = t.replace(/^[\s,.!?-]+/, '').replace(WHY_FIRST, '').replace(WHY_LAST, '');
  const lead = LEAD.exec(t);
  if (lead) {
    let rest = t.slice(lead[0].length);
    if (ASKED_ABOUT.test(lead[0])) rest = rest.replace(/^[a-z]+/i, (w) => PLAIN.get(w.toLowerCase()) || w);
    t = rest;
  }
  t = t.replace(TAIL, '').replace(/[.!?\s,]+$/, '');
  // "open open Chrome", "the the": said twice while thinking.
  return t.replace(/^((?:\w+ )?\w+)(?:[ ,]+\1\b)+(?= )/i, (all, w) => (VERBS.includes(w.split(' ')[0].toLowerCase()) || PLAIN.has(w.toLowerCase()) ? w : all)).replace(/\b(the|a|to|my|this)(?: \1\b)+/gi, '$1').trim();
});

/** The same without a trailing "now", "again" or "instead", for phrases where those say nothing. */
const loose = (t) => t.replace(LOOSE_TAIL, '').trim();

// --- what the ears make of it --------------------------------------------------
// Slips of the transcriber, tried only when a sentence makes no sense as it stands.
const SLIPS = [
  [/^(?:clothes?|closed|clothe|clothed|closes|chose) (?=(?:the|this|that|my) )/i, 'close '],
  [/^(?:opened|opens|openly|hope and|oh pen) (?=\w)/i, 'open '],
  [/\b(?:tap|tabs|cab|tad|stab|tub)$/i, 'tab', /^(?:open|close|new|next|previous|reopen|switch|go|shut|duplicate|another|a new|last)\b/i],
  [/^(?:under|on do|undue|and do|undid|onto|undo it) that$/i, 'undo that'],
  [/^(?:on do|undue)$/i, 'undo'],
  [/^(?:read do|re do|reduce|we do)( that| it)?$/i, 'redo$1'],
  [/^(?:coffee|coffey|copied|cappy|cop he) (?=(?:that|this|it|dat)$)/i, 'copy '],
  [/^(?:safe|saves?|saved|safes) (?=(?:this|that|it|the|my)\b)/i, 'save '],
  [/^(?:mini ?mice|mini ?mi[sz]es?|mini my[sz]e|minimum eyes|minimi[sz]ed|minimi[sz]es) /i, 'minimize '],
  [/^(?:maxi ?mi[sz]es?|maximum eyes|maximi[sz]ed|maxim eyes) /i, 'maximize '],
  [/^(?:scroll|scrawl|stroll|school|crawl|scroll's|squirrel) (?:town|dawn|don|down)\b/i, 'scroll down'],
  [/^(?:scrawl|stroll|squirrel) up\b/i, 'scroll up'],
  [/\b(?:screen|scream|green|screens) ?(?:shots?|shut|shop|shocked|short|shout)\b/i, 'screenshot'],
  [/\b(?:volume|sound|brightness) (?:of|too|two|2)(?: to)? (?=\S+$)/i, (m) => `${m.split(' ')[0]} to `],
  [/\b(?:hear|heer)$/i, 'here'],
  [/\bdat\b/i, 'that'], [/\bdis\b(?! ?cord)/i, 'this'], [/\bda\b/i, 'the'],
  [/^(?:switch|go|move|jump|back|take me|change) (?:two|too|2)(?= (?!\w+ (?:tab|window)))|^(?:go|jump|back|take me) the(?= (?!\w+ (?:tab|window)))/i, (m) => m.replace(/ \S+$/, ' to')],
  [/\bblue ?tooth\b/i, 'bluetooth'], [/\bwh?y ?-?fi(?:gh)?\b|\bwi-? ?fi\b/i, 'wifi'], [/\bwed ?cam\b/i, 'webcam'],
  [/\btask ?(?:manger|manage her|manage|major)\b/i, 'task manager'], [/\bfile (?:explore|explores|explorers)\b/i, 'file explorer'],
  [/\bin ?cog ?(?:nito|neato|need oh)\b/i, 'incognito'], [/\bbook ?mark\b/i, 'bookmark'], [/\bfull ?screened\b/i, 'full screen'],
  [/\b(?:desk ?tops)\b/i, 'desktop'], [/^(?:pores|paws|pours|pose)( |$)/i, 'pause$1'], [/^(?:moot|mewt|mutes|new it)( |$)/i, 'mute$1'], [/^next (?:sung|son|zone)$/i, 'next song'],
  [/^(?:lets|let us) /i, ''],
];

/** The sentence with likely slips put right, or null when there are none. */
const repaired = remembered((t) => {
  let s = t;
  for (const [re, to, only] of SLIPS) if (!only || only.test(s)) s = s.replace(re, to);
  return s !== t ? s : null;
});

// --- second thoughts ---------------------------------------------------------
const FIRM = "no,? wait|wait,? no|wait,? make that|i mean(?:t)?(?: to say)?|sorry,? i mean(?:t)?|scratch that|strike that|or rather|make (?:that|it)(?= )|actually,? no|no,? sorry|sorry,? no|no,? actually|or,? no|oh,? wait|oh,? no|no,? hang on|hang on|hold on|no,? make (?:that|it)|correction|rather|oops|not that,?";
const SOFT = 'no|sorry|actually|wait|well|uh no';
const SECOND = new RegExp(`(?:[\\s,.;!?-]+(?:${FIRM})[\\s,.!-]+|(?:\\s*[,.;!?]|\\s-)+\\s*(?:${SOFT})(?!\\s+(?:about|for|to|i|we|he|she|they|it|matter|one|problem|idea|longer|more|less)\\b|,\\s+(?:i|we|he|she|they|it)\\b)[\\s,.!-]+)`, 'gi');
const FORGET_IT = /(?:[\s,.;!?-]+|^)(?:(?:no|oh|wait|sorry|actually|or|on second thoughts?|you know what)[\s,.]+)*(?:never ?mind(?: that| it)?|forget (?:it|that|about it)|(?:actually )?(?:no )?don'?t(?: do (?:that|it)| bother)?|cancel(?: that| it)|scratch that|leave it|skip it|no need)(?:[\s,.]+(?:bob|thanks|sorry|please))*[\s,.!]*$/i;

/** "Open Word, never mind": true when the request was taken back in the same breath. */
const takenBack = (t) => FORGET_IT.test(t) && t.replace(FORGET_IT, '').trim().length > 2;

/**
 * "Open Word, no, Excel" as { before: 'Open Word', after: 'Excel' }, at the last change of mind.
 * @returns null when there is none
 */
function secondThought(t) {
  let last = null;
  for (const m of t.matchAll(SECOND)) if (m.index > 1 && m.index + m[0].length < t.length) last = m;
  if (!last) return null;
  const before = t.slice(0, last.index).trim(), after = t.slice(last.index + last[0].length).trim();
  if (/\byes$/i.test(before)) return null; // "yes, no, maybe" is the thing itself
  return before && after ? { before, after } : null;
}

/** What "no, Excel" could turn "open Word" into, most likely first. */
function amended(before, after) {
  const a = before.split(' '), n = after.split(' ').length;
  const cuts = [...new Set([n, 1, 2, 3, 4, 5])].filter((k) => k < a.length);
  return cuts.map((k) => `${a.slice(0, -k).join(' ')} ${after}`);
}

/** "When the speech is finished read it to me": that begins like a question, and is something to be done then. */
const ONCE_OVER = /^(?:(?:and|ok(?:ay)?|so|bob|please)[, ]+)*(?:when|once|as soon as|after) (?:the|my|our|this|that) [\w' -]{2,40}? (?:is|are|has|have)(?: been)? (?:finished|done|over|ready|ended|through|complete|there),? (?!(?:at|on|in|by|for|or|and|today|tomorrow)\b)\w+ \w/i;
const onceOver = (t) => ONCE_OVER.test(straight(t).replace(/[‘’]/g, "'")) && !/\?\s*$/.test(t);

// --- numbers --------------------------------------------------------------------
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

// Numbers in words, put together the way people say them, so that "two hundred and fifty" is one number and "five and six" are two.
const TEENS = ONES.slice(1).join('|'), NOT_MORE = '(?! (?:hundred|thousand|million))';
const TO_99 = `(?:(?:${Object.keys(TENS).join('|')})(?:[ -](?:${ONES.slice(1, 10).join('|')}))?|${TEENS}|\\d+(?:\\.\\d+)?)\\b`;
const HUNDRED = `(?:(?:a|${TO_99}) )?hundred\\b`, HUNDREDS = `${HUNDRED}(?:(?: and)? ${TO_99}${NOT_MORE})?`, HUNDREDS_OF = `${HUNDRED}(?:(?: and)? ${TO_99})?`; // the last is for "a hundred and fifty thousand"
const THOUSANDS = `(?:${HUNDREDS_OF}|a|${TO_99}) thousand\\b(?:(?: and|,)? (?:${HUNDREDS}|${TO_99}${NOT_MORE}))?`;
const MILLIONS = `(?:${HUNDREDS_OF}|a|${TO_99}) million\\b(?:(?: and|,)? (?:${THOUSANDS}|${HUNDREDS}|${TO_99}${NOT_MORE}))?`;
const IN_WORDS = new RegExp(`(?<![\\w.])(?:${MILLIONS}|${THOUSANDS}|${HUNDREDS}|${TO_99}|zero\\b)`, 'g'); // in small letters only, which takes less than half the time to make ready

function worth(words) {
  let total = 0, part = 0;
  for (const w of words.toLowerCase().split(/[\s,-]+/)) {
    if (w === 'and') continue;
    if (w === 'hundred') part = (part || 1) * 100;
    else if (w === 'thousand' || w === 'million') [total, part] = [total + (part || 1) * (w === 'thousand' ? 1000 : 1e6), 0];
    else part += w === 'a' ? 1 : Object.hasOwn(TENS, w) ? TENS[w] : ONES.includes(w) ? ONES.indexOf(w) : Number(w);
  }
  return total + part;
}

/** "a hundred and twenty divided by four" to "120 divided by 4" */
const figures = (text) => text.replace(IN_WORDS, (m) => (/^[\d.]+$/.test(m) ? m : String(worth(m))));

/** "forty five", "a hundred", "3" to a number, or null. */
function number(text) {
  const t = figures(String(text).toLowerCase().replace(/\s*(?:%|per ?cent)$/i, '').replace(/(?<=[a-z])-(?=[a-z])/gi, ' ').trim());
  return /^\d+(?:\.\d+)?$/.test(t) ? Number(t) : null;
}

/** "twice", "three times", "a couple of times" to a count, or null. */
function count(text) {
  const t = text.toLowerCase().replace(/ (?:more|times?|over|in a row)\b/g, '').trim();
  if (t === 'once') return 1;
  if (t === 'twice' || /^a couple(?: of)?$/.test(t)) return 2;
  if (t === 'thrice') return 3;
  const n = number(t);
  return n !== null && Number.isInteger(n) && n > 0 && n <= 30 ? n : null;
}

/** "seventy percent", "half", "max" to 0-100, or null. */
function level(text) {
  const t = text.toLowerCase().trim();
  if (/^(?:half|halfway|half way|the middle|medium)$/.test(t)) return 50;
  if (/^(?:(?:the )?max(?:imum)?|full|top|all the way up)$/.test(t)) return 100;
  if (/^(?:nothing|the minimum|minimum|min|all the way down)$/.test(t)) return 0;
  if (/^(?:a )?quarter$/.test(t)) return 25;
  const n = number(t);
  return n !== null && n >= 0 && n <= 100 ? Math.round(n) : null;
}

// --- phrases with gaps ------------------------------------------------------------
// "(open|launch) [the|my] {name}": one of these, maybe one of those, then
// anything. <win> stands for a group that many phrases share.
const NUMBER = `(?:\\d+(?:\\.\\d+)?|(?:a |${Object.keys(TENS).join('|')}|${ONES.join('|')}|hundred|thousand|and|[ -])+)(?: ?%| per ?cent)?`;
const GAPS = {
  n: `${NUMBER}`,
  level: `(?:${NUMBER}|half ?way|half|max(?:imum)?|the max(?:imum)?|full|minimum|nothing|a quarter|all the way (?:up|down))`,
  times: `(?:once|twice|thrice|a couple of times|(?:\\d+|${ONES.slice(1).join('|')})(?: more)? times?)`,
  ord: `(?:${ORDINALS.join('|')}|\\d+(?:st|nd|rd|th))`,
  side: '(?:left|right)',
};
const WORD = /\[|\]|\(|\)|\||\{\w+(?::\w+)?\}|<\w+>|[^\s[\]()|{}<>]+/g;

const shared = new WeakMap(); // groups that many phrases have in common are read once
function group(name, groups) {
  const known = shared.get(groups) || shared.set(groups, new Map()).get(groups);
  return known.get(name) || known.set(name, parse(groups[name], groups)).get(name);
}

function parse(template, groups) {
  const tokens = template.match(WORD);
  let i = 0;
  const either = (end) => {
    const options = [[]];
    while (i < tokens.length && tokens[i] !== end) {
      const t = tokens[i++];
      if (t === '|') options.push([]);
      else if (t === '(') options.at(-1).push({ any: either(')') });
      else if (t === '[') options.at(-1).push({ any: either(']'), maybe: true });
      else if (t[0] === '<') options.at(-1).push({ any: group(t.slice(1, -1), groups) });
      else if (t[0] === '{') {
        const [name, type = name] = t.slice(1, -1).split(':');
        options.at(-1).push({ gap: name, type });
      } else options.at(-1).push({ word: t });
    }
    i++;
    return options;
  };
  return either();
}

/** One phrase as a regular expression and the words it can begin with ('*' for any). */
function compile(template, groups = {}) {
  const tree = parse(template, groups);
  const source = (options, names) => options.map((seq) => seq.map((x) => {
    if (x.word) return `${x.word.replace(/[.*+?^$\\]/g, '\\$&')}(?![\\w'])[\\s,]*`;
    if (x.gap) return names.push(x.gap), `(${GAPS[x.type] || '.+?'})(?![\\w'])[\\s,]*`;
    return `(?:${source(x.any, names)})${x.maybe ? '?' : ''}`;
  }).join('')).join('|');
  const first = (options) => {
    const out = new Set();
    let empty = false;
    for (const seq of options) {
      let open = true;
      for (const x of seq) {
        if (x.word) out.add(x.word.toLowerCase());
        else if (x.gap) out.add('*');
        const inner = x.any && first(x.any);
        if (inner) for (const w of inner.out) out.add(w);
        if (!(x.any && (x.maybe || inner.empty))) {
          open = false;
          break;
        }
      }
      if (open) empty = true;
    }
    return { out, empty };
  };
  const read = later(() => {
    const names = [], re = new RegExp(`^(?:${source(tree, names)})$`, 'i');
    return { re, names };
  });
  return { read, first: first(tree).out, get re() { return read().re; } };
}

/** A list of phrases that finds the one a sentence fits, looking only at those that begin the same way. */
class Phrases {
  constructor(groups = {}) {
    this.groups = groups;
    this.byWord = new Map();
    this.size = 0;
  }

  /** Small jobs that make the phrases quick from the first sentence on: a pattern is only built when it is first used, and built for good at the second. */
  warmUp(words = this.byWord.keys(), queued = new Set()) {
    const jobs = [];
    for (const word of words) for (const { read } of this.byWord.get(word) || []) {
      if (queued.has(read)) continue; // a pattern may start with several different words
      queued.add(read);
      jobs.push(read, () => read().re.test('a') || read().re.test('a'));
    }
    return jobs;
  }

  /** @param act (gaps, env) => steps, or null when it means something else after all */
  add(templates, act, about = {}) {
    for (const template of [].concat(templates)) {
      const { read, first } = compile(template, this.groups);
      const entry = { read, act, order: this.size++, template, ...about };
      for (const w of first) this.byWord.get(w)?.push(entry) || this.byWord.set(w, [entry]);
    }
    return this;
  }

  /** Tries the phrases in the order they were added. */
  match(t, env) {
    if (this.size !== this.held) Object.assign(this, { held: this.size, fitting: remembered((text) => this.candidates(text), 200) }); // more have been added
    const seen = this.fitting(t);
    for (let i = 0; ; i++) {
      while (i >= seen.hits.length) {
        if (seen.at >= seen.entries.length) return null;
        const entry = seen.entries[seen.at++], { re, names } = entry.read(), m = re.exec(t);
        if (m) seen.hits.push({ entry, gaps: Object.fromEntries(names.flatMap((n, k) => (m[k + 1] !== undefined ? [[n, m[k + 1].trim()]] : []))) });
      }
      const { entry } = seen.hits[i], gaps = { ...seen.hits[i].gaps }, steps = entry.act(gaps, env, t);
      if (steps) return { steps: [].concat(steps), entry, gaps };
    }
  }

  /** Those that begin like this, in the order they were added. */
  candidates(t) {
    const word = /^[\w'%+#]+/.exec(t)?.[0].toLowerCase();
    return { at: 0, hits: [], entries: [...(this.byWord.get(word) || []), ...(this.byWord.get('*') || [])].sort((a, b) => a.order - b.order) };
  }
}

module.exports = { onceOver, GAPS, straight, apostrophes, noNoise, begun, tidy, loose, repaired, takenBack, secondThought, amended, number, figures, count, level, ORDINALS, ONES, TENS, compile, Phrases, VERBS, PLAIN };
