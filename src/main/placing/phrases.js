'use strict';
// "Move the flashcards that are in the top right of monitor 1 to the middle of the screen and make them bigger":
// what is meant, where it stands now, and what is to become of it. Only reads the words; ../parts/placing.js
// knows what is there. Nothing in here is a guess: what does not fit from end to end is null and goes to others.
const { remembered } = require('../later');
const { monitorIn } = require('../desk/places');

const POLITE = /^(?:(?:hey|hi|ok|okay|so|um+|uh+|and|now|then|actually|no|wait|bob|please|just|(?:can|could|would|will) you(?: please)?|i want you to|i'd like you to|i need you to|go ahead and|sorry|oh|hmm+|er+|yeah|yes|well|alright|right|maybe|you can|you should)\b[\s,]*)+/i;
// What people say in between and at the end: "make it, like, half the screen", "move it dude", "you know"
const FILLER = /[\s,]+(?:um+|uh+|er+|erm|like|you know|i mean|kind of|sort of|kinda|sorta)[\s,]+(?=(?:half|a|an|to|the|on|in|over|way|much|really|bigger|smaller|full|twice|double)\b)/gi;
const CLOSE = /(?:[\s,]+(?:please|bob|thanks|thank you|for me|now|instead|dude|man|bro|buddy|mate|pal|real quick|quickly|if you can|if possible|will you|would you|can you|ok|okay))+$/i;
// Speech and quick typing leave the apostrophe out: "its too big, i cant read it"
const MARKS = [[/\bits(?= (?:way|too|so|still|covering|blocking|hiding|overlapping|on top|in (?:the|my) way|huge|tiny|really)\b)/gi, "it's"], [/\bthats\b/gi, "that's"], [/\b(can|don|won|isn|doesn)t\b/gi, "$1't"], [/\btheyre\b/gi, "they're"]];
const tidy = remembered((s) => MARKS.reduce((t, [re, to]) => t.replace(re, to), String(s || '')).replace(/[‘’]/g, "'").replace(/[“”"]/g, '').replace(/[.!?\s]+$/, '').replace(/\s+/g, ' ').trim().replace(FILLER, ' ').replace(POLITE, '').replace(CLOSE, '').replace(/[\s,]+(?:so (?:that )?(?:i|we) can .{2,40}|so (?:that )?it(?:'s| is) .{2,40}|because i .{2,40})$/i, ''));

const V = '(top|upper|bottom|lower|middle|cent(?:er|re))', H = '(left|right|middle|cent(?:er|re))(?:[- ]hand)?';
const END = '(?: side| corner| edge| part| area| half| portion| section)?', FAR = '(?:(?:very|far|exact|dead|absolute|true|whole) )?';
const mid = (s) => /^(?:mid|cent)/i.test(s || ''), up = (s) => (/^(?:top|upper)/i.test(s) ? 'top' : /^(?:bottom|lower)/i.test(s) ? 'bottom' : mid(s) ? 'middle' : '');
const across = (s) => (mid(s) ? 'middle' : s.toLowerCase());
const SPOTS = [
  [new RegExp(`^${FAR}${V}[- ]?${H}${END}$`, 'i'), (m) => ({ v: up(m[1]), h: across(m[2]) })],
  [new RegExp(`^${FAR}(left|right)(?:[- ]hand)?[- ]${V}${END}$`, 'i'), (m) => ({ v: up(m[2]), h: across(m[1]) })],
  [new RegExp(`^${FAR}(?:middle|cent(?:er|re)|front and cent(?:er|re))$`, 'i'), () => ({ v: 'middle', h: 'middle' })],
  [new RegExp(`^${FAR}(left|right)(?:[- ]hand)?${END}$`, 'i'), (m) => ({ v: '', h: across(m[1]) })],
  [new RegExp(`^${FAR}(top|bottom)${END}$`, 'i'), (m) => ({ v: up(m[1]), h: '' })],
  [/^(?:far )?corner$/i, () => ({ v: 'bottom', h: 'right' })], // which one is not said: the one where the least of a window is
];
const SAME = /^(?:(?:the|my|this|that|its|same) )*(?:screen|monitor|display|desktop)$/i;

/** "the top right of monitor 1", "my other monitor", "the center" @returns { v, h, on: a monitor for monitors.js or null } or null */
function placeIn(said, names = []) {
  const s = said.trim().replace(/^(?:over|right|back|up|down|all the way|just) (?=\S)/i, '');
  const spot = (t) => {
    t = t.trim().replace(/^(?:the|my|a) /i, '');
    for (const [re, make] of SPOTS) {
      const m = re.exec(t);
      if (m) return make(m);
    }
    return null;
  };
  const alone = spot(s);
  if (alone) return { ...alone, on: null };
  if (SAME.test(s)) return null; // "on the screen" is no place
  const whole = monitorIn(s, names);
  if (whole) return { v: '', h: '', on: whole };
  for (const m of s.matchAll(/ (?:of|on|in|at|onto|for) /gi)) {
    const at = spot(s.slice(0, m.index)), rest = s.slice(m.index + m[0].length);
    const on = at && (SAME.test(rest) ? null : monitorIn(rest, names));
    if (at && (on || SAME.test(rest))) return { ...at, on };
  }
  // "monitor 2 in the top left", "my other screen's top right"
  for (const m of s.matchAll(/(?:,? (?:in|at|on|to) |'s )/gi)) {
    const on = monitorIn(s.slice(0, m.index), names), at = on && spot(s.slice(m.index + m[0].length));
    if (at) return { ...at, on };
  }
  return null;
}

const MADE = /[ ,]+(?:(?:that|which) )?(?:you(?:'ve| have)? (?:just |already )?(?:made|created|built|put (?:up|there|on)|set|added|opened|showed|drew|gave me|started|pulled up|brought up)(?: (?:for me|me|earlier|before|just now|there|up))?|i(?:'ve| have)? (?:just )?(?:asked (?:you )?for|made|set|opened))(?= |$)/i;
const ON_IT = /[ ,]+(?:(?:that|which)(?:'s| is| are|'re) )?(?:(?:currently|now|right now|still) )?(?:on|open on|up on|showing on) (?:the|my) (?:screen|desktop|display)$/i;
const THERE = /[ ,]+(?:(?:(?:that|which)(?:'s|'re| is| are)|(?:that|which)) )?(?:(?:currently|now|right now|sitting|located|placed|standing|showing|up|over|there|open) )*(?:in|on|at|from|to|near|by) /gi;

/** "the flashcards that are in the top right of monitor 1" @returns { name, from, made } */
function thingIn(said, names = []) {
  let s = said.trim(), made = false;
  const strip = () => {
    const was = s;
    s = s.replace(ON_IT, '').replace(MADE, () => ((made = true), ''));
    return s !== was;
  };
  while (strip());
  for (const m of s.matchAll(THERE)) {
    const from = placeIn(s.slice(m.index + m[0].length), names);
    if (!from) continue;
    s = s.slice(0, m.index);
    while (strip());
    return { name: s.trim(), from, made };
  }
  // "the top right timer", "the timer on the left"
  const front = new RegExp(`^(?:the |my |that )?(${V}[- ]${H}|left|right|top|bottom)(?:[- ]hand)?(?: corner)? (?=\\S)(.+)$`, 'i').exec(s), from = front && placeIn(front[1], names);
  return from ? { name: front.at(-1), from, made } : { name: s, from: null, made };
}

const MOVE = /^(?:move|put|drag|place|bring|send|shift|slide|stick|pin|take|get|relocate|reposition|push|pull|throw|have|set|scoo?ch|scoot|shove|nudge|bump|chuck|pop|park|toss|shuffle|i want|i need|i'd like) (.+)$/i;
const MUCH = '(?:(?:a )?(?:little|bit|lot|tad|touch|little bit|tiny bit)|much|even|way|somewhat|slightly|twice as|double)';
const MORE = `(?:${MUCH} )*`;
const SIZES = [
  [`${MORE}(?:bigger|larger|wider|taller|big enough to read|easier to (?:see|read))`, 1], [`${MORE}(?:smaller|tinier|narrower|shorter)`, -1],
  ['(?:really |very |super |extra )?(?:huge|giant|enormous|massive)|(?:really|very|super|extra) (?:big|large)|as (?:big|large) as (?:possible|you can|it gets)|full ?-?screen', 'xl'], ['big|large', 'l'], ['small|little', 's'], ['tiny|(?:really|very|super) small', 's'],
  ['(?:(?:the|its) )?(?:normal|usual|regular|original|default|medium)(?: sized?)?(?: again)?', 'm'],
];
const sizeIn = (s) => SIZES.find(([re]) => new RegExp(`^(?:${re})$`, 'i').test(s.trim()))?.[1];
const strong = (s) => (/\b(?:much|a lot|lot|way|twice|double)\b/i.test(s) ? 2 : 1);

/** One wish of the sentence. @returns { said: the words for the thing, to } | { said, size } | null */
function wish(clause, names) {
  const s = clause.trim()
    .replace(/^(?:resize|re-size|scale|size) (.+?) (?:to (?:be )?)?((?:just |a |little |bit |slightly |much )*(?:larger|bigger|smaller|tinier|narrower|wider|taller|shorter|small|large|normal size|full screen))$/i, 'make $1 $2')
    .replace(/^(?:make|resize|scale) (.+?) (?:take up|use|occupy) (more|less) (?:screen )?(?:space|room)$/i, (_, name, how) => 'make ' + name + (/more/i.test(how) ? ' bigger' : ' smaller'))
    .replace(/^((?:make|resize) .+?) (?:just )?(?:a (?:notch|hair|smidge|shade)|slightly|somewhat) (bigger|larger|smaller|taller|shorter|narrower|wider)$/i, '$1 a little $2');
  let m = /^(?:can|could) ((?:the|my|your|that|this|those) .+?) (?:be|get) (.+)$/i.exec(s);
  if (m && sizeIn(m[2]) !== undefined) return wish(`make ${m[1]} ${m[2]}`, names);
  m = /^(increase|decrease|reduce|double) (?:the size of (.+)|(.+?)(?:'s)? size)$/i.exec(s);
  if (m) return { said: m[2] || m[3], size: { increase: 1, double: 2 }[m[1].toLowerCase()] || -1 };
  // "Down a little", "a bit to the left": from where it is, and not to the edge.
  m = /^(?:move|nudge|shift|slide|push|drag|scoot|scoo?ch|shove|bump|shuffle|pull|bring|put) (.+?) (?:over )?(?:(?:just )?(?:slightly|(?:a |just a )?(?:(?:tiny |wee |small |teeny |little )?(?:little|bit|tad|touch|smidge|hair|tiny))(?: bit)?(?: (?:more|further|over))?) (?:to(?:wards?)? the |over to the )?(left|right|up|down|higher|lower|upwards?|downwards?)|(?:over |further )?(?:to(?:wards?)? the )?(left|right|up|down|higher|lower)(?: just)? (?:slightly|(?:a )?(?:little|bit|tad|touch|smidge)(?: bit)?(?: more)?))$/i.exec(s);
  if (m) {
    const way = (m[2] || m[3]).toLowerCase(), by = { left: [-1, 0], right: [1, 0], up: [0, -1], higher: [0, -1], down: [0, 1], lower: [0, 1] }[way.replace(/wards?$/, '')];
    return { said: m[1], to: { v: '', h: '', on: null, by } };
  }
  m = /^(?:make|get|turn|have|set|i (?:want|need)|i'd like) (.+)$/i.exec(s);
  if (m) {
    const words = m[1].split(' ');
    for (let i = 0; i < words.length; i++) {
      const size = sizeIn(words.slice(i).join(' '));
      if (size !== undefined) return { said: words.slice(0, i).join(' ').replace(/ (?:to be|be|look)$/i, ''), size: typeof size === 'number' ? size * strong(words.slice(i).join(' ')) : size };
    }
  }
  m = /^(enlarge|grow|blow up|scale up|increase the size of|zoom in on|shrink|scale down|reduce(?: the size of)?|decrease the size of) (.+)$/i.exec(s) || ((m = /^(blow|scale|size|shrink) (.+?) (up|down)(?: a (?:bit|little))?$/i.exec(s)) && [m[0], `${m[1]} ${m[3]}`, m[2]]);
  if (m) return { said: m[2].replace(new RegExp(` ${MUCH}$`, 'i'), '').replace(/^(it|that|this|them|the \S+) down$/i, '$1'), size: /^(?:shrink|scale down|size down|reduce|decrease)/i.test(m[1]) ? -1 : 1 };
  m = /^(.+?)(?: is| are|'s|'re| looks?) (?:(?:a (?:bit|little)|way|much|far) )?too (small|tiny|little|big|large|huge)(?: to (?:see|read))?$/i.exec(s);
  if (m) return { said: m[1], size: /^(?:s|t|l(?!a))/i.test(m[2]) ? 1 : -1 };
  const size = sizeIn(s);
  if (size !== undefined) return { said: '', size };
  m = /^cent(?:er|re) (.+)$/i.exec(s);
  if (m) {
    const on = / on (.+)$/i.exec(m[1]), to = on && (SAME.test(on[1]) ? { on: null } : placeIn(on[1], names));
    return { said: on && to ? m[1].slice(0, on.index) : m[1], to: { v: 'middle', h: 'middle', on: to?.on || null } };
  }
  m = MOVE.exec(s);
  if (!m) return null;
  // The first cut where the rest is a place, but "the timer on the right side of the screen to the left side" is cut at "to".
  let first = null;
  for (const c of m[1].matchAll(/ (?:(?:over|back|up|down|all the way|out|away) )*(?:to|in|into|in to|on|onto|on to|at|towards?|toward|near|by) /gi)) {
    const to = placeIn(m[1].slice(c.index + c[0].length), names);
    if (!to) continue;
    const said = m[1].slice(0, c.index), cut = { said, to };
    if (!first) first = cut;
    else if (/ (?:to|into|on ?to|towards?) $/i.test(c[0]) && thingIn(said, names).from) return cut;
  }
  if (first) return first;
  const high = /^(.+?) (?:(?:way )?up (?:top|high)|(?:way )?down (?:low|below))$/i.exec(m[1]);
  if (high) return { said: high[1], to: { v: / up /i.test(m[1].slice(high[1].length)) ? 'top' : 'bottom', h: '', on: null } };
  const over = /^(.+?) (?:over |all the way |further )?(?:to the )?(left|right|up|down)(?: a (?:bit|little))?$/i.exec(m[1]);
  return over && /^(?:it|them|that|this|the|my|your)\b/i.test(over[1]) ? { said: over[1], to: { v: { up: 'top', down: 'bottom' }[over[2].toLowerCase()] || '', h: /left|right/i.test(over[2]) ? over[2].toLowerCase() : '', on: null } } : null;
}

const IT = /^(?:it|them|that|this|those|these|(?:that|this|the) (?:one|thing)|the same|'em)$/i;
const NEXT = /(?:,? (?:and(?: then| also)?|then|also|but)|[,.?!;]) (?=(?:(?:and|then|please|also|just|(?:can|could|would|will) you(?: please)?) )*(?:make|move|put|bring|send|drag|place|shift|slide|scoo?ch|scoot|shove|nudge|stick|get|set|center|centre|enlarge|grow|shrink|blow|scale|(?:a (?:bit|little|lot) |much |even )?(?:bigger|larger|smaller))\b)/i;

const HOW_IT_IS = /^((?:the|my|that|your|this) .+?)(?: is|'s) (?:(?:way|much|far|really|so|very|a (?:bit|little)) )*(?:too )?(?:huge|big|large|enormous|small|tiny|little|wide|far (?:left|right|up|down))$/i;
/**
 * @param names those that they gave their monitors
 * @returns { name: 'the flashcards' or '' for "it", from: where it stands or null, made: "that you made", to: { v, h, on } or null, size: 1, -1, 2, 'l' ... or null } or null
 */
function understand(raw, { names = [] } = {}) {
  const text = tidy(raw).replace(/\bfront and cent(?:er|re)\b/i, 'in the middle');
  if (!text || text.length > 260) return null;
  const clauses = text.split(NEXT).map(tidy);
  // "Grab the timer and move it", "see the cards in the top right? Move them", "the cards on the left, make them bigger"
  const named = clauses.length > 1 && /^(?:(?:take|grab|get|pick(?: up)?|find|(?:do )?(?:you )?see|look at) )?((?:the|my|that|those|these|your|this) .+)$/i.exec(clauses[0]);
  // "The hologram is huge, shrink it"
  const found = clauses.length > 1 && !named && HOW_IT_IS.exec(clauses[0]);
  const wishes = clauses.map((c, i) => wish(c, names) || (!i && found ? { said: found[1] } : null) || (!i && named ? { said: named[1] } : null));
  if (!wishes.length || wishes.length > 3 || wishes.some((w) => !w)) return null;
  const out = { name: '', from: null, made: false, to: null, size: null };
  for (const [i, w] of wishes.entries()) {
    const said = w.said.trim(), it = !said || IT.test(said);
    if (!it && i) return null; // a second thing: two requests
    if (!it) Object.assign(out, thingIn(said, names));
    if (!i && !said) return null; // "bigger" alone may be about anything
    if (w.to) out.to = { ...(out.to || {}), ...w.to, ...(!w.to.on && out.to?.on ? { on: out.to.on } : {}) };
    if (w.size !== undefined) out.size = w.size;
  }
  if (IT.test(out.name)) out.name = '';
  return (out.to || out.size !== null) && out.name.split(' ').length <= 12 ? out : null;
}

module.exports = { understand, placeIn, thingIn, sizeIn, strong, wish, tidy, IT, NEXT, HOW_IT_IS };
