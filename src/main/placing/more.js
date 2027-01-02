'use strict';
// What is said about the place and size of Bob's things beyond "move it to the left": next to another thing, out of the way
// of one, in percent, a bit more, back again, all of them, a part of one, and several of these in one sentence.
// Only reads the words, as ./phrases.js does: what does not fit from end to end is null and goes to others.
const { sieve } = require('../later');
const { wish, tidy, thingIn, placeIn, IT, NEXT, HOW_IT_IS } = require('./phrases');
const { monitorIn } = require('../desk/places');

const PUT = '(?:move|put|place|bring|set|stick|get|shift|slide|drag|show|have|keep|pin|scoo?ch|scoot|shove|pop|park)';
const NTH = { first: 1, one: 1, second: 2, two: 2, third: 3, three: 3, fourth: 4, four: 4, fifth: 5, five: 5, sixth: 6, six: 6, seventh: 7, seven: 7, eighth: 8, eight: 8, last: -1 };
const nth = (s) => NTH[s] || Number(s) || 0;
const N = `(\\d{1,2}|${Object.keys(NTH).join('|')})`, SCENE = '(?:scenes?|steps?|slides?|pages?)';
const SCREEN = /^(?:the |my |this |whole |entire )*(?:screen|monitor|display|desktop)$/i;
const RATIO = { twice: 2, 'two times': 2, double: 2, 'three times': 3, triple: 3, half: 0.5, 'a third': 1 / 3, 'a quarter': 0.25 };
const SHARE = [[/^(?:the |my )?(?:whole|entire|full|all(?: of)?)\b/, 0], [/^two thirds/, 0.66], [/^three quarters/, 0.75], [/^half/, 0.5], [/^(?:a |one )?third/, 0.33], [/^(?:a |one )?quarter/, 0.25], [/^most/, 0.8]];
const EACH = '(?:side by side|next to each other|beside each other|one beside the other|in a row)';
const SMALLER = /smaller|shrink|reduce|decrease/;

// [what is said, what comes of it: { said: the words for the thing, ... } or null when it is something else after all]
const RULES = [
  // a part of the explanation
  [`(?:spread(?: out)?|lay out|fan out) (?:all )?(?:the |its |your )?(?:\\w+ )?${SCENE}(?: out)?(?: ${EACH})?|(?:show|let)(?: me)?(?: see)? all (?:of )?(?:the |its |your )?(?:\\w+ )?${SCENE}(?: (?:at once|together|on one page|${EACH}))?|(?:show|let)(?: me)?(?: see)? (?:the |its |your )?${SCENE} (?:at once|${EACH})`, () => ({ said: '', scenes: 'spread' })],
  [`(?:stack|collapse|fold)(?: up)? (?:all )?(?:the |its |your )?${SCENE}(?: (?:again|up|back up))?|put (?:all )?(?:the |its )?${SCENE} (?:back )?(?:together|on top of each other|on each other)(?: again)?|back to (?:one|a single) ${SCENE}`, () => ({ said: '', scenes: 'stack' })],
  [`(?:put|move|make|show|bring) (?:the )?(?:${SCENE} (?:number )?${N}|${N} ${SCENE}) (?:to the |the |at the )?(first|front|start|beginning|last|end)`, (m) => ({ said: '', scenes: { from: nth(m[1] || m[2]), to: /last|end/.test(m[3]) ? -1 : 1 } })],
  [`(?:put|move|show|bring) (?:the )?(?:${SCENE} (?:number )?${N}|${N} ${SCENE}) (before|after) (?:the )?(?:${SCENE} )?(?:number )?${N}(?: ${SCENE})?`, (m) => ({ said: '', scenes: { from: nth(m[1] || m[2]), [m[3]]: nth(m[4]) } })],
  [`(?:swap|switch|exchange) (?:the )?${SCENE} ${N} (?:and|with) (?:${SCENE} )?${N}(?: around)?`, (m) => ({ said: '', scenes: { swap: [nth(m[1]), nth(m[2])] } })],
  // back again
  [`(?:put|move|bring|take|send|set|get) (.+?) back(?: again)? (?:(?:to )?(?:where|how) (?:it|they|that) (?:was|were)|(?:to|in|into) (?:its|their|the) (?:old|previous|original|last|former) (?:place|spot|position|size))(?: (?:before|again))?`, (m) => ({ said: m[1], back: true })],
  ['(?:put|move) (.+?) back(?: again)?', (m) => ({ said: m[1], back: true })],
  ['(?:make|get) (.+?) (?:the size (?:it was|that it was)|as (?:big|large|small) as it was|its (?:old|original|previous) size)(?: (?:before|again))?', (m) => ({ said: m[1], back: true })],
  ['(?:no,? )?(?:(?:can you )?(?:go|change it|put it) )?back (?:to )?(?:where|how) it was(?: before)?|(?:undo|reverse|revert) (?:that|it|the (?:move|resize|last (?:move|change)))|no,? put it back', () => ({ said: '', back: true, now: true })],
  // in numbers
  ['(?:make|get|scale|resize|enlarge|shrink|reduce|increase|decrease|set|turn) (.+?) (?:(up|down) )?(?:(to|by|at) )?(\\d{1,3}) ?(?:%|percent|per cent)(?: (bigger|larger|smaller|of (?:the |my )?(?:screen|monitor|display)(?:\'s width)?|of (?:its|the) (?:usual |normal |current )?(?:size|original)|(?:the )?size))?', (m, t) => {
    const p = Number(m[4]) / 100;
    if (!p || p > 4) return null;
    // "Set my essay progress to 60 percent", "increase the volume by 10 percent": a number of something, and not how large it is.
    if (!m[5] && (/^(?:set|turn|increase|decrease|reduce) /.test(t) ? !/\b(?:size|explanation|hologram|model|diagram|picture|drawing)\b/i.test(m[1]) : /\b(?:progress|volume|brightness|opacity|goal|bar)$/.test(m[1].toLowerCase()))) return null;
    if (/screen|monitor|display/.test(m[5] || '')) return { said: m[1], share: p };
    m[1] = m[1].replace(/^(?:the )?size of /i, '');
    if (/smaller/.test(m[5] || '') || (m[3] === 'by' && (SMALLER.test(t) || m[2] === 'down'))) return p < 1 ? { said: m[1], k: 1 - p } : null;
    return { said: m[1], k: /bigger|larger/.test(m[5] || '') || m[3] === 'by' ? 1 + p : p };
  }],
  [`(?:make|get|scale) (.+?) (${Object.keys(RATIO).join('|')}) (?:as (?:big|large|wide)(?: as (?:it is|now))?|(?:the|its)(?: current)? size|bigger|larger)`, (m) => ({ said: m[1], k: RATIO[m[2]] })],
  ['(double|triple|halve) (?:the size of )?(.+?)(?: in size)?', (m) => ({ said: m[2], k: { double: 2, triple: 3, halve: 0.5 }[m[1]] })],
  ['(?:make|let|have) (.+?) (?:fill|cover|take up|use)(?: up)? (.+?) (?:of )?(?:the |my )?(?:screen|monitor|display)', (m) => {
    const hit = SHARE.find(([re]) => re.test(`${m[2]} `.trim() || 'whole'));
    return /^(?:the|my)$/.test(m[2]) || (hit && !hit[1]) ? { said: m[1], full: true } : hit ? { said: m[1], share: hit[1] } : null;
  }],
  // "Make it half the screen", "make it half of my screen wide"
  ['(?:make|get|have|size) (.+?) (?:about |around |roughly )?((?:a |one )?(?:half|third|quarter)|two thirds|three quarters|most|the (?:whole|entire|full)|all) (?:of )?(?:the |my )?(?:screen|monitor|display)(?: wide)?', (m) => {
    const hit = SHARE.find(([re]) => re.test(m[2]));
    return hit?.[1] ? { said: m[1], share: hit[1] } : { said: m[1], full: true };
  }],
  ['fill the (?:whole |entire )?screen with (.+)', (m) => ({ said: m[1], full: true })],
  ['(?:move|shift|nudge|scoot|shove|slide|push|drag|put) (.+?) (?:over )?(?:by )?(\\d{1,4}) ?(?:px|pixels?) (?:to(?:wards?)? the )?(left|right|up|down)', (m) => ({ said: m[1], px: { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[m[3]].map((n) => n * Number(m[2])) })],
  ['(?:make|get|shrink|scale) (.+?) (?:down )?(?:as (?:small|little|tiny) as (?:possible|you can|it (?:gets|goes)|it can (?:be|get|go))|the smallest(?: size)?(?: possible| it can be)?)', (m) => ({ said: m[1], k: 0.05 })],
  // "It's way too small, I can't read it": by itself that is a wish; with "make it bigger" after it, only the reason.
  ["(it|that|this|(?:the|my|your|that|this) .{2,40}?)(?:'s| is) (?:(?:way|much|far|a (?:bit|little)|still|just) )*too (small|tiny|little|big|large|huge)(?:[, ]+(?:i can'?t|i cannot|to) (?:read|see)(?: (?:it|this|that|anything|a thing|the (?:text|words|writing)))?(?: .{0,20})?)?", (m) => ({ said: m[1], size: /small|tiny|little/i.test(m[2]) ? 1 : -1, seen: true, reason: true })],
  [`${PUT} (.+?) (?:(?:a (?:bit|little)|much|slightly) )?(?:closer|nearer) to (?:the )?(left|right|top|bottom)(?: edge| side| corner| border)?(?: of (?:the|my) screen)?`, (m) => ({ said: m[1], to: { v: '', h: '', on: null, by: { left: [-1, 0], right: [1, 0], top: [0, -1], bottom: [0, 1] }[m[2].toLowerCase()] } })],
  [`${PUT} (.+?) (?:out of|away from) (the (?:middle|cent(?:er|re)))(?: of (?:the|my) screen)?`, (m) => ({ said: m[1], clear: m[2] })],
  // by another thing
  [`${PUT} (.+?) (?:right |just |directly |over )?(?:(next to|beside|besides|alongside)|(?:to |on )?(?:the )?(left|right)(?: side)? of|(above|over(?! (?:to|there|here|by)\\b))|(below|under|underneath|beneath)) (.+)`, (m, _t, names) => (SCREEN.test(m[6]) || monitorIn(m[6], names) || /^(?:screen|monitor|display|desktop) \w+$/.test(m[6]) ? null : { said: m[1], by: m[6], side: m[2] ? '' : m[3] || (m[4] ? 'above' : 'below') })],
  [`(?:move|get|put|push|take|keep|bring|pull) (.+?) (?:(?:further |far |well )?away (?:from)|off(?: of)?|clear of|out of the way of) (.+)`, (m) => (/^(?:it|that|this|them) (?!(?:big |3-?d )?(?:hologram|model|explanation|diagram|drawing|picture|board|widget|card|timer|thing)$)/i.test(m[1]) ? null : { said: m[1], clear: m[2] })],
  ['(?:move|get|put|push|take|keep|bring) (.+?) (?:out of (?:the|my) way|to the side(?: a bit)?|aside)', (m) => ({ said: m[1], clear: '' })],
  ["(.+?)(?: is| are|'s|'re) (?:still |now |always )?(?:covering|blocking|hiding|obscuring|overlapping|in front of|on top of|in the way of)(?: up)? (?!each other)(.+?)(?: now| again)?", (m) => ({ said: m[1], clear: m[2] })],
  ["(.+?)(?: is| are|'s|'re) (?:still |now |always )?in (?:the|my) way(?: again)?", (m) => ({ said: m[1], clear: '' })],
  ["i (?:can'?t|cannot|can not) (?:see|read) (.+?) (?:because of|behind|under|underneath|through) (.+)", (m) => ({ said: m[2], clear: m[1] })],
  ["(?:don'?t|do not|stop) (?:cover|covering|block|blocking|hide|hiding)(?: up)? (.+?) with (.+)", (m) => ({ said: m[2], clear: m[1] })],
  ["(?:(?:please )?don'?t|do not|stop) (?:cover|covering|block|blocking)(?: up)? (.+)", (m) => ({ said: '', clear: m[1] })],
  ["i (?:can'?t|cannot|can not) see (?:anything |a thing |what'?s |what is )?(?:behind|past|around|under|underneath|through|over|because of) (.+?)", (m) => ({ said: m[1], clear: '' })],
  ['(?:just )?move (?:it|this|that|this thing|that thing)(?: (?:away|out of here|somewhere else|elsewhere|over))?|(?:get|take) (?:it|this|that|this thing|that thing) (?:away|out of here|somewhere else)', () => ({ said: '', clear: '', seen: true })], // `seen`: only what they have just been looking at
  // several
  ["(?:they|these|those|the two|both)(?: of them)?(?:'re| are)? (?:still |now |all )*(?:on top of each other|on each other|over each other|overlapping(?: each other)?|covering each other|in each other'?s way|overlap)(?:(?:,| and)? (?:can you )?(?:please )?(?:fix|sort|change) (?:that|it|this))?", () => ({ said: '', tidy: 'them' })],
  ['(?:swap|switch|exchange|trade)(?: (?:them|these|those|both|the two|those two|these two))?(?: (?:places|positions|sides|around))?(?: around)?|have them (?:swap|switch|trade) (?:places|sides)', (m, t) => (/^(?:swap|switch|exchange|trade)$/.test(t) ? null : { said: '', swap: '' })],
  ['(?:swap|switch|exchange) (.+?) (?:and|with|for) (.+?)(?: around| over)?', (m) => ({ said: m[1], swap: m[2] })],
  [`(?:tidy|arrange|organi[sz]e|line|lay|rearrange|straighten|space|spread|clean|sort) (?:(?:up|out) )?(everything|it all|them(?: all)?|all of (?:them|it|that)|(?:all )?your (?:things|stuff)|(?:the|your|my) .+? and (?:the |your |my )?.+?)(?: (?:up|out|neatly|nicely|properly|${EACH}|on (?:the|my) screen|so (?:that )?i can see (?:them|it|everything|both)(?: all)?))*`, (m) => ({ said: '', tidy: m[1] })],
  [`(?:put|place|show|have|set|show me) (them|everything|both(?: of them)?|them (?:both|all)|.+? and .+?) ${EACH}`, (m) => ({ said: '', tidy: m[1] })],
  ['(?:(?:can|could) i |let me |i (?:want|need) to |i wanna |show me |so i can )?(?:see |have |show )?(?:both(?: of (?:them|those|these))?|them both|them all|everything|all of (?:them|it)|the two(?: of them)?) (?:at once|at the same time|together|on (?:the|my|one) screen(?: at once| together)?)', () => ({ said: '', tidy: 'them' })],
  // before the others
  ['(?:bring|put|move|pull|get) (.+?) (?:(?:to|in|into) (?:the )?(?:front|foreground)(?: of (?:everything|all|the others?))?|forwards?|on top(?: of everything)?)', (m) => ({ said: m[1], front: true })],
];
const READY = RULES.map(([re, make]) => [new RegExp(`^(?:${re})$`, 'i'), make]);

const fitting = sieve(READY.map(([re]) => re));
/** One clause. @returns { said, ... } or null */
function special(clause, names = []) {
  const s = tidy(clause);
  for (const [at, m] of fitting(s)) {
    const got = READY[at][1](m, s.toLowerCase(), names);
    if (got) return got;
  }
  return null;
}

// Said right after something was done, about the same thing: what it is does not have to be said again.
const AGAIN = /^(?:(?:and |even |still )?(?:a )?(?:little |tiny |bit |touch )*(?:more|further)|(?:and )?(?:once )?(?:more|again)|keep going|same again|not (?:quite |yet )?enough|(?:a )?(?:lot|much) more|way more)$/i;
const LESS = /^(?:(?:no,? )?(?:that(?:'s| is| was) )?(?:a (?:bit|little) |way |far )?too (?:much|big|large|small|far)|(?:no,? )?not (?:that|so|as|quite (?:that|so)) (?:much|big|large|small|far)|(?:a )?(?:bit |little |little bit )?less|not (?:so|that) much)$/i;
const BARE = /^(?:(?:and |now |even |still |just )?(?:(?:a )?(?:little|bit|tad|touch|little bit|lot) |much |way )?(?:bigger|larger|smaller|higher|lower|(?:further |more )?(?:to the )?(?:left|right|up|down)|(?:up|down|left|right)(?: a (?:bit|little)(?: more)?)?))$/i;
/** @returns { more: how much of the same again } or a step about '' or null */
function after(raw) {
  const s = tidy(raw).replace(/^(?:no|yes|yeah|ok|okay|good|nice|perfect|great)[, ]+/i, '');
  if (AGAIN.test(s)) return { said: '', more: /\b(?:little|tiny|bit|touch|further)\b/i.test(s) ? 0.6 : /\b(?:lot|much|way)\b/i.test(s) ? 2 : 1 };
  const much = LESS.test(s) && /\b(big|large|small)\b/i.exec(s);
  if (much) return { said: '', k: /small/i.test(much[1]) ? 1.18 : 0.85 };
  if (LESS.test(s)) return { said: '', more: -0.5 };
  if (!BARE.test(s)) return null;
  const t = s.replace(/^(?:and|now|just|still) /i, '');
  if (/bigger|larger|smaller/i.test(t)) return wish(`make it ${t}`, []);
  const way = /left|right|up|down|higher|lower/i.exec(t)[0].toLowerCase();
  return { said: '', to: { v: '', h: '', on: null, by: { left: [-1, 0], right: [1, 0], up: [0, -1], higher: [0, -1], down: [0, 1], lower: [0, 1] }[way] } };
}

const AND = /,? and (?=(?:the|my|your|that|this|it|them) )/i, VERB = /^(?:move|put|place|bring|set|drag|shift|slide|make|get)\b/i;
/**
 * A whole sentence with one or more of these in it.
 * @returns [{ name: '' for the one before or what was handled last, from, made, to, size, k, share, ... }] in the order of the words, or null
 */
function steps(raw, { names = [], just = false } = {}) {
  const text = tidy(raw);
  if (!text || text.length > 260) return null;
  const next = just && after(text);
  if (next) return [finish(next, names)];
  const clauses = text.split(NEXT).map(tidy), whole = clauses.length === 1 && special(text, names); // "put the model and the explanation side by side" is one
  if (whole) return [finish(whole, names)].filter((s) => !s.now || just);
  // "The hologram is huge, shrink it"
  const found = clauses.length > 1 && HOW_IT_IS.exec(clauses[0]);
  if (found) clauses.splice(0, 2, clauses[1].replace(/\b(?:it|that|this|them)\b/i, found[1]));
  const out = [];
  for (const clause of clauses) {
    const own = special(clause, names), one = own || wish(clause, names);
    if (own?.reason && clauses.length > 1) continue;
    if (!own && one && !one.said && !out.length) return null; // "bigger" alone may be about anything
    // "Put the model on the left and the explanation on the right": the verb is said once.
    const two = clause.split(AND), verb = VERB.exec(clause)?.[0], both = two.length > 1 && verb && two.map((c, i) => wish(i ? `${verb} ${c}` : c, names) || special(i ? `${verb} ${c}` : c, names));
    if (both && both.every(Boolean)) out.push(...both);
    else if (one) out.push(one);
    else return null;
  }
  const done = out.map((s) => finish(s, names));
  return done.length && done.length <= 6 && done.every((s) => s.name.split(' ').length <= 12) ? done : null;
}
function finish({ said = '', ...step }, names) {
  const s = String(said).trim(), it = !s || IT.test(s);
  return { name: '', from: null, made: false, to: null, size: null, ...(it ? {} : thingIn(s, names)), ...step };
}

/** From the model, a word of `place NAME: ...`. @returns a step, or null */
function word(raw, names = []) {
  const s = raw.trim().replace(/^(?:to |at |on )(?=the |my |\w+ (?:left|right)|\d)/i, ''), at = placeIn(s, names), on = !at && monitorIn(s, names);
  if (at || on) return { to: at || { v: '', h: '', on } };
  let m = /^(\d{1,3}) ?%(?: wide| of the screen)?$/.exec(s);
  if (m) return { share: Number(m[1]) / 100 };
  if ((m = /^(?:x|times) ?(\d(?:\.\d+)?)$|^(\d(?:\.\d+)?)x$/i.exec(s))) return { k: Number(m[1] || m[2]) };
  if ((m = /^(?:a (?:little|bit) )?(?:to the )?(left|right|up|down)(?: a (?:little|bit))$/i.exec(s) || /^(?:a (?:little|bit) )(?:to the )?(left|right|up|down)$/i.exec(s))) return { to: after(m[1]).to };
  if ((m = /^part (.+?)(?:[ :]+(bigger|larger|forward|(?:to the )?front|back))?$/i.exec(s))) return { part: /back/i.test(m[2] || '') ? '' : m[1] };
  if (/^parts? back$/i.test(s)) return { part: '' };
  if ((m = /^(?:scenes?|steps?) (spread|stacked?|together)$/i.exec(s))) return { scenes: /spread/i.test(m[1]) ? 'spread' : 'stack' };
  if (/^(?:tidy|side by side|next to each other)$/i.test(s)) return { tidy: 'them' };
  if ((m = /^swap(?: places)? with (.+)$/i.exec(s))) return { swap: m[1] };
  if (/^(?:(?:to |in )?(?:the )?front|forward|on top)$/i.test(s)) return { front: true };
  for (const t of [`put it ${s}`, `move it ${s}`, `put ${s}`, `make it ${s}`]) {
    const got = special(t, names) || wish(t, names);
    if (got) return { ...got, said: undefined };
  }
  return null;
}

module.exports = { steps, special, word, after };
