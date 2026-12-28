'use strict';
// A hologram is changed by saying so: "make it taller", "make the roof red", "make it wood", "hollow it out", "add a door
// on the left", "put two next to each other", "take the chimney off", "undo". All that is worked out here, at once and for
// nothing. Only for what is not known here ("add a balcony with flowers") the model writes a few lines, see ../parts/holo.js.
const { readPart, keyOf, linesOf, COLOURS, BRINGS, FINISH } = require('./parse');
const { Body, boxOf, joinBox, spanOf, bulk, turnBy, out: turned, add } = require('./measure');

const NUM = { a: 1, an: 1, one: 1, two: 2, both: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, many = (w) => NUM[w] ?? Number(w);
const IT = '(?:it|this|that|the (?:hologram|model|thing|whole thing|building|object|@title))', HOW = '(?: (?<much>a (?:tiny |little )?(?:bit|little|touch)|slightly|a lot|much|way|even|far|twice as|half as|three times as|(?:\\d+|ten|twenty|thirty|fifty) ?(?:percent|%)))?';
const WAYS = { taller: ['y', 1.25], higher: ['y', 1.25], tall: ['y', 1.25], high: ['y', 1.25], shorter: ['y', 0.8], lower: ['y', 0.8], flatter: ['y', 0.75], wider: ['x', 1.25], wide: ['x', 1.25], broader: ['x', 1.25], narrower: ['x', 0.8], slimmer: ['xz', 0.82], thinner: ['xz', 0.82], slender: ['xz', 0.82], fatter: ['xz', 1.22], thicker: ['xz', 1.22], thick: ['xz', 1.22], rounder: ['xz', 1.15], longer: ['l', 1.25], long: ['l', 1.25], deeper: ['z', 1.25], deep: ['z', 1.25], bigger: ['xyz', 1.25], larger: ['xyz', 1.25], big: ['xyz', 1.25], large: ['xyz', 1.25], smaller: ['xyz', 0.8], small: ['xyz', 0.8], tinier: ['xyz', 0.7] };
const LOOKS = [...new Set([...Object.keys(COLOURS), ...FINISH, 'wooden', 'golden', 'metallic', 'stone', 'marble', 'pink', 'dark', 'light'])].filter((w) => w !== 'glow').sort((a, b) => b.length - a.length).join('|');
const SIDE = '(?:(?:to|on|at|in|onto) )?(?:the |its )?(?<side>left|right|front|back|rear|top|roof|bottom|middle)(?: (?:side|wall|hand side|of it|of the \\w+))?';
const RULES = [
  ['undo', /^(?:undo(?: (?:it|that|this|the last (?:change|one|thing)))?|(?:go |put it )?back (?:to )?(?:how|the way|what) it was(?: before)?|(?:change|put) it back(?: again)?|take that back|revert(?: it| that)?|i liked it better before)$/],
  ['redo', /^(?:redo(?: (?:it|that))?|do it again after all|put the change back)$/],
  ['hollow', new RegExp(`^(?:hollow (?:${IT}|the (?<part>[a-z ]+?)) out|hollow out (?:${IT}|the (?<part2>[a-z ]+))|make (?:${IT}|the (?<part3>[a-z ]+?)) hollow)(?<open>,? (?:and |with )?(?:an? )?open (?:at the |on )?top)?$`)],
  ['row', new RegExp(`^(?:put|place|show(?: me)?|make|set|line up|i want|give me|stand) (?<n>two|three|four|five|six|\\d)(?: of (?:them|these|those|it))?(?: @title| of the @title)?(?<how> (?:next to|beside|behind|on top of|in front of) (?:each other|one another)| side by side| in a row| in a line)?$`)],
  ['row', new RegExp(`^(?:put|place|add|show(?: me)?|make|give me)? ?(?:another|a second|a copy|one more|an identical)(?: one| copy| @title| of (?:it|them))*(?<how> (?:next to|beside|behind|on top of|in front of) ${IT}| on top)?$`)],
  ['size', new RegExp(`^(?:make|get|turn|build|can you make) (?:${IT}|(?:the |its )(?<part>[a-z ]+?))${HOW} (?<way>${Object.keys(WAYS).join('|')})$`)],
  ['size', new RegExp(`^(?:stretch|raise|lengthen|lower|shorten|widen|narrow) (?:${IT}|(?:the |its )(?<part>[a-z ]+?))${HOW}$`)],
  ['look', new RegExp(`^(?:make|turn|paint|colou?r|build|render|change|do|have) (?:${IT}|(?:the |its )(?<part>[a-z ]+?))(?: (?:colou?r|material))?(?: to| into| in| out of| from| of)?(?: (?:an? |some )?(?:bright |solid |plain |shiny |polished )?)?(?<look>#[0-9a-f]{6}|(?:dark |light )?(?:${LOOKS}))(?: (?:wood|colou?r|metal))?$`)],
  ['look', new RegExp(`^(?:i want|i'?d like|can i (?:have|get|see)|give me|show me|let'?s have) (?:${IT}|(?:the |its )(?<part>[a-z ]+?)) (?:in|made of|out of|made out of) (?<look>(?:dark |light )?(?:${LOOKS}))(?: wood)?$`)],
  ['add', new RegExp(`^(?:add|put|give (?:it|the @title)|attach|build|stick|place|i want|it needs|it should have)(?: on| in)? (?<what>(?<n>an?|one|two|three|four|five|six|some|\\d)? ?(?:[a-z-]+ )?(?<thing>doors?|windows?|chimneys?|flags?|flagpoles?|handles?|wheels?|legs?|feet|lamps?|lights?|antennas?|aerials?|balls?|roof|lids?|stand|base))(?: ${SIDE})?(?: (?:to|on|onto|of) ${IT})?(?: as well| too)?$`)],
  ['move', new RegExp(`^(?:move|shift|slide|push|bring|put) (?:the |its )(?<part>[a-z ]+?)${HOW}(?: further| more)? (?:to the )?(?<to>left|right|up|down|higher|lower|forward|forwards|back|backwards|to the front|to the back)(?: a (?:bit|little))?$`)],
  ['off', new RegExp(`^(?:remove|delete|take (?:off|away|out)|get rid of|lose|drop|leave (?:out|off)|without|i do(?:n'?t| not) want) (?:the |its |all the )(?<part>[a-z ]+?)(?: (?:from (?:it|the @title)|again))?$|^take (?:the |its )(?<part2>[a-z ]+?) (?:off|away|out)$`)],
];
const WISH = /^(?:please |can you |could you |now |and )*(?:add|give it|attach|put (?:an?|some|two|three|four|\w+s) |replace|swap|change the|turn the|make the|make it (?:look|have|into|more|less|a |an |with|without|open|closed|round|square|pointed|modern|old|like)|it (?:needs|should have)|build (?:an?|some) )/;
const OTHER = /\b(?:lists?|calendar|notes?|remind(?:er)?s?|timers?|alarm|e-?mails?|messages?|slides?|documents?|docs?|spreadsheets?|cells?|columns?|rows?|widgets?|songs?|playlist|music|volume|files?|folders?|tabs?|browser|windows? (?:on|to) (?:my|the) (?:screen|desktop|monitor)|cart|basket|contacts?|meetings?|appointments?|memory|workspace|board|text|paragraphs?|sentences?|captions?|clipboard|fonts?|headings?|headers?|background|desktop|mouse|cursor|pages?|images?|pictures?|letters|voice|title|sound|screen|brightness|taskbar|icons?|buttons?|dots?|events?|presentation|bob)\b/;
const SCREEN = /\b(?:windows?|tables?|presentation|events?|report|essay|answer|explanation|story|code|list|chart|graph|drawing|line|word|app|program|game|price|total|order)\b/;

// What is written, and how it sounds, and what a PC has: with a hologram beside the letter, a paid question about the hologram would be the wrong one.
const WRITTEN = /\b(?:letter|essay|report|reply|replies|answer|poem|story|recipe|introduction|conclusion|summary|paragraph|word|sentence|phrase|quote|joke|example|emojis?|comma|colon|hyphen|(?:question|exclamation|quotation) marks?|signature|greeting|new line|line break|(?:my|the|his|her|your|their) names?|dates?|subject|footer|footnotes?|bookmarks?|hyperlinks?|links?|margins?|formulas?|charts?|graphs?|language|password|theme|wi-?fi|bluetooth|bold|italics?|formal|informal|polite|politer|friendl\w+|funny|funnier|professional|casual|personal|persuasive|convincing|concise)\b/;

/** Something else in its place, and not another shape: "make the hologram a drawing" is for ../visual. */
const INSTEAD = /^(?:make|turn|put|change|show) .*\b(?:an?|the|into|as|to) (?:\w+ )?(?:drawing|diagram|sketch|painting|picture|photo|chart|explanation|animation)s?$/;

/** What a sentence wants changed. @param on { title, parts, fresh, near, changes: how many could be undone }  @returns { act, ... } or null */
function wanted(text, on) {
  if (!on || !text || text.length > 160 || INSTEAD.test(text.replace(/,? (?:please|for me|now|instead)$/, ''))) return null;
  const last = keyOf(on.title || '').replace(/^(?:an?|the) /, '').split(' ').at(-1) || 'hologram', esc = last.replace(/[^a-z0-9]/g, '');
  const t = text.replace(/,? (?:please|for me|now|instead|then)$/, '').replace(/^(?:please|can you|could you|would you|now|ok|okay|and|then|actually) /g, '').trim();
  const named = esc && new RegExp(`\\bthe ${esc}\\b`).test(t);
  if (!on.fresh && !(on.near && named)) return null;
  for (const [act, re] of RULES) {
    const m = new RegExp(re.source.replace(/@title/g, esc || 'hologram')).exec(t);
    if (!m) continue;
    const g = Object.fromEntries(Object.entries(m.groups || {}).filter(([, v]) => v).map(([k, v]) => [k.replace(/\d$/, ''), v.trim()]));
    if (g.part && keyOf(g.part) === esc) delete g.part;
    if ((act === 'undo' && !on.changes) || (act === 'redo' && !on.undone)) return null;
    if (act === 'size' && !g.way) g.way = { stretch: 'taller', raise: 'taller', lengthen: 'longer', lower: 'lower', shorten: 'shorter', widen: 'wider', narrow: 'narrower' }[t.split(' ')[0]];
    // Its size on the screen is something else, see phrases.js; that of a part is not.
    if (act === 'size' && !g.part && WAYS[g.way][0] === 'xyz') return null;
    if (act === 'row' && !g.n && !g.how && !/\b(?:one|copy|another|second)\b/.test(t)) return null;
    // A name that it has no part of may be another word for one, which the model knows, or something else on their screen.
    if (g.part && !partsOf(g.part, on.parts).length) return OTHER.test(t) || SCREEN.test(g.part) || WRITTEN.test(g.part) ? null : { act: 'wish', text: t };
    return { act, ...g };
  }
  return WISH.test(t) && !OTHER.test(t) && !WRITTEN.test(t) ? { act: 'wish', text: t } : null;
}

const bare = (s) => keyOf(s).replace(/\b(\p{L}{3,}?)(?:es|s)\b/gu, '$1');
/** All parts of that name: the four wheels, and the nameless ones that are written like it */
function partsOf(said, parts) {
  const want = bare(said.replace(/^(?:all|both|two|three|four) (?:the )?/, ''));
  if (want.length < 2) return [];
  let all = parts.filter((p) => bare(p.name) === want);
  if (!all.length) all = parts.filter((p) => bare(p.name).split(' ').includes(want));
  if (!all.length) all = parts.filter((p) => want.split(' ').length > 1 && want.split(' ').every((w) => bare(p.name).split(' ').includes(w)));
  const ids = new Set(all.map((p) => p.id)), like = all[0] && parts.filter((p) => p.quiet && p.shape === all[0].shape && p.colour === all[0].colour && String(p.size) === String(all[0].size) && !p.points && bare(p.name).split(' ')[0] === bare(all[0].name).split(' ')[0]);
  for (const p of [...(like || []), ...parts.filter((p) => ids.has(p.of))]) ids.add(p.id);
  return parts.filter((p) => ids.has(p.id));
}

const roomOf = (parts, list) => { const b = list.filter((p) => p.cuts === undefined && !p.orbit && p.shape !== 'dots').map((p) => (p.grid ? boxOf(p.grid.flat().map((q) => new Body(p, parts).world(q))) : new Body(p, parts).box)); return b.length ? joinBox(b) : { min: [0, 0, 0], max: [1, 1, 1] }; };
const calm = (v) => Number(v.toFixed(5)), geo = (...v) => Math.pow(v.reduce((a, b) => a * b, 1), 1 / v.length);
const WHEEL = /\b(?:wheels?|tyres?|tires?|gears?|cogs?|hubs?|rims?|dials?|clocks?|sun|moon|eyes?|buttons?|knobs?|balls?|bearings?)\b/i;
/** Makes one part larger along x, y and z of the model, true to its shape: a wheel stays round, and a wall gets no thicker. */
function stretch(p, s) {
  const m = turnBy(p.turn), k = [0, 1, 2].map((i) => Math.hypot(...[0, 1, 2].map((j) => s[j] * m[j][i]))), [a, b, c] = k, even = s[0] === s[1] && s[1] === s[2], size = p.size, by = (i, v) => size[i] !== undefined && (size[i] = calm(size[i] * v));
  if (p.copies?.step) p.copies = { ...p.copies, step: p.copies.step.map((v, i) => calm(v * s[i])), ...(p.copies.more && { more: { ...p.copies.more, step: p.copies.more.step.map((v, i) => calm(v * s[i])) } }) };
  if (!even && (WHEEL.test(p.name) || p.spin || ['ring', 'gear', 'star'].includes(p.shape))) return;
  const flat = geo(a, c);
  if (p.grid || p.join || p.places || p.arc) return void (p.stretch = (p.stretch || [1, 1, 1]).map((v, i) => calm(v * k[i])), p.places && !p.grid && (p.places = p.places.map((q) => [calm(q[0] * a), calm(q[1] * b), calm(q[2] * c), ...q.slice(3)])));
  switch (p.shape) {
    case 'ball': p.size = [size[0], size[1] ?? size[0], size[2] ?? size[1] ?? size[0]].map((v, i) => calm(v * k[i])); break;
    case 'box': case 'wedge': k.forEach((v, i) => by(i, v)); break;
    case 'pyramid': by(0, flat); by(1, b); break;
    case 'pipe': by(0, flat); by(1, b); by(2, flat); break;
    case 'helix': by(0, flat); by(1, b); break;
    case 'ring': case 'shell': case 'dome': case 'dots': by(0, geo(a, b, c)); if (p.shape !== 'dots') by(1, geo(a, b, c)); break;
    case 'path': p.points = p.points.map((q) => q.map((v, i) => calm(v * k[i]))); if (even) by(0, a); break;
    case 'limb': p.points = p.points.map((q) => q.map((v, i) => calm(v * (i < 3 ? k[i] : geo(a, b, c))))); break;
    case 'strip': p.points = p.points.map((q) => q.map((v, i) => calm(v * k[i]))); by(0, geo(a, c)); break;
    case 'turned': p.points = p.points.map(([r, y = 0]) => [calm(r * flat), calm(y * b)]); break;
    case 'blob': p.points = p.points.map((q) => q.map((v, i) => calm(v * (i < 3 ? k[i] : geo(a, b, c))))); break;
    case 'slab': p.points = p.points.map(([x, y = 0]) => [calm(x * a), calm(y * b)]); p.thick = calm((p.thick ?? 0.18) * c); if (p.holes) p.holes = p.holes.map((h) => (Array.isArray(h[0]) ? h.map(([x, y]) => [calm(x * a), calm(y * b)]) : [calm(h[0] * a), calm(h[1] * b), calm(h[2] * geo(a, b))])); break;
    default: by(0, flat); by(1, b); // all that stands upright and is round
  }
  if (p.bevel && even) p.bevel = calm(p.bevel * a);
  if (p.hollow && even) p.hollow = calm(p.hollow * a);
}

/** How much is meant by "a bit", "twice as", "20 percent" */
function measureOf(k, much = '') {
  const pc = /(\d+|ten|twenty|thirty|fifty) ?(?:percent|%)/.exec(much);
  if (pc) { const v = ({ ten: 10, twenty: 20, thirty: 30, fifty: 50 }[pc[1]] ?? Number(pc[1])) / 100; return k > 1 ? 1 + v : Math.max(0.1, 1 - v); }
  if (/twice/.test(much)) return k > 1 ? 2 : 0.5;
  if (/three/.test(much)) return k > 1 ? 3 : 1 / 3;
  if (/half/.test(much)) return k > 1 ? 0.5 : 0.5;
  if (/bit|little|touch|slight/.test(much)) return 1 + (k - 1) * 0.5;
  if (/lot|much|way|far/.test(much)) return k > 1 ? 1 + (k - 1) * 2.2 : k ** 2;
  return k;
}

const tone = (hex, by) => `#${[1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * by))).toString(16).padStart(2, '0')).join('')}`;
const clear = (p) => p.finish === 'glass' || p.finish === 'glow' || p.cuts !== undefined || p.skin || /\b(?:windows?|glass|ground|grass|lawn|soil|earth|sand|road|path|river|snow|water|sea|garden|tree|leaves|sky)\b/i.test(p.name);

/** Things that Bob can put on without being told how they are made. [height, width, depth] of the part they go on, as shares. @returns lines around 0 0 0: x to the side, y up, z out of the wall */
const THINGS = {
  door: (h, w) => { const a = Math.min(h * 0.6, w * 0.75), b = a * 0.5; return { low: true, lines: [`Door: box ${b} ${a} ${b * 0.08} at 0 ${a / 2} 0 walnut bevel ${b * 0.02}`, `(Door frame): box ${b * 1.16} ${a * 1.06} ${b * 0.05} at 0 ${a * 0.53} ${-b * 0.02} white matt`, `(Door knob): ball ${b * 0.05} at ${b * 0.36} ${a * 0.48} ${b * 0.07} brass`] }; },
  window: (h, w) => { const a = Math.min(h * 0.3, w * 0.3); return { lines: [`Window: box ${a} ${a} ${a * 0.06} at 0 0 ${a * 0.02} #a9d8ff glass`, `(Window frame): box ${a * 1.16} ${a * 0.09} ${a * 0.12} at 0 ${a * 0.54} 0 white x2 along 0 ${-a * 1.08} 0`, `(Window frame): box ${a * 0.09} ${a * 1.16} ${a * 0.12} at ${a * 0.54} 0 0 white x3 along ${-a * 0.54} 0 0`] }; },
  chimney: (h, w) => { const a = Math.min(h, w) * 0.13; return { top: true, off: 0.24, lines: [`Chimney: box ${a} ${a * 2.6} ${a} at 0 ${a * 0.9} 0 brick`, `(Chimney top): box ${a * 1.25} ${a * 0.25} ${a * 1.25} at 0 ${a * 2.25} 0 stone`] }; },
  flag: (h, w) => { const a = Math.max(h, w) * 0.42; return { top: true, lines: [`Flag: strip ${a * 0.36} ${a * 0.012} 0 0 0, ${a * 0.2} ${a * 0.03} 0, ${a * 0.4} ${-a * 0.02} 0, ${a * 0.6} ${a * 0.02} 0 at 0 ${a * 0.8} 0 turned 90 0 0 red cloth`, `(Flagpole): tube ${a * 0.018} ${a * 1.1} at 0 ${a * 0.5} 0 silver`, `(Knob): ball ${a * 0.035} at 0 ${a * 1.06} 0 gold`] }; },
  handle: (h, w) => { const a = Math.min(h, w) * 0.5; return { side: 'right', lines: [`Handle: path ${a * 0.09} 0 ${a * 0.45} ${-a * 0.12}, 0 ${a * 0.45} ${a * 0.3}, 0 ${a * 0.2} ${a * 0.48}, 0 ${-a * 0.2} ${a * 0.48}, 0 ${-a * 0.45} ${a * 0.3}, 0 ${-a * 0.45} ${-a * 0.12} silver`] }; },
  wheel: (h, w) => { const a = Math.min(h * 0.5, w * 0.22); return { four: true, lines: [`Wheel: tube ${a} ${a * 0.55} turned 90 0 0 #1c1e22 rough bevel ${a * 0.12}`, `(Hub): tube ${a * 0.55} ${a * 0.6} turned 90 0 0 silver`] }; },
  leg: (h, w) => { const a = Math.max(h, w) * 0.42; return { legs: a, lines: [`Leg: tube ${a * 0.07} ${a} walnut`] }; },
  lamp: (h, w) => { const a = Math.min(h, w) * 0.22; return { lines: [`Lamp: ball ${a * 0.32} at 0 0 ${a * 0.42} #ffe9a8 glow`, `(Lamp arm): path ${a * 0.06} 0 ${a * 0.3} ${-a * 0.05}, 0 ${a * 0.4} ${a * 0.25}, 0 ${a * 0.3} ${a * 0.42} #2a2d33 metal`] }; },
  antenna: (h, w) => { const a = Math.max(h, w) * 0.4; return { top: true, off: 0.2, lines: [`Antenna: tube ${a * 0.016} ${a} at 0 ${a / 2} 0 silver`, `(Tip): ball ${a * 0.04} at 0 ${a} 0 red glow`] }; },
  ball: (h, w) => { const a = Math.min(h, w) * 0.2; return { top: true, lines: [`Ball: ball ${a} at 0 ${a * 0.92} 0 gold`] }; },
  lid: () => ({ cover: 'lid', lines: [] }), roof: () => ({ cover: 'roof', lines: [] }), base: () => ({ cover: 'base', lines: [] }),
};
const SAME = { flagpole: 'flag', feet: 'leg', foot: 'leg', light: 'lamp', aerial: 'antenna', stand: 'base' };

/**
 * @param m the model { parts, title, open }  @param w what wanted() has found
 * @returns { parts, open?, say, part: the id of what is new or changed } or { say } when it cannot be done
 */
function change(m, w) {
  const parts = structuredClone(m.parts), named = w.part && partsOf(w.part, parts), solid = parts.filter((p) => p.cuts === undefined && !p.orbit && p.shape !== 'dots');
  if (w.act === 'size') {
    let [ways, k] = WAYS[w.way];
    k = measureOf(k, w.much);
    const list = named || parts.filter((p) => !(p.shape === 'dots' && p.smoke)), room = roomOf(parts, named || solid), all = roomOf(parts, solid), span = spanOf(room);
    if (ways === 'l') ways = named && span[1] > Math.max(span[0], span[2]) ? 'y' : span[2] > span[0] ? 'z' : 'x';
    if (named && ways === 'xz' && span[1] < Math.min(span[0], span[2]) * 0.4) ways = 'y'; // a thicker table top
    if (named && ways === 'y' && span[1] < Math.max(span[0], span[2]) * 0.12 && /thick|thin/.test(w.way)) ways = 'y';
    const s = ['x', 'y', 'z'].map((c) => (ways.includes(c) ? k : 1)), hangs = named && room.min[1] <= all.min[1] + spanOf(all)[1] * 0.02 && room.max[1] < all.max[1] - spanOf(all)[1] * 0.1;
    const from = [(room.min[0] + room.max[0]) / 2, hangs ? room.max[1] : room.min[1], (room.min[2] + room.max[2]) / 2], gone = new Set(list.map((p) => p.id));
    for (const p of list) {
      if (p.copies?.axis && named) { const o = [...p.at]; stretch(p, s); p.at = o.map((v, i) => (i === 1 ? calm(from[1] + (v - from[1]) * s[1]) : v)); continue; }
      stretch(p, s);
      if (p.in && gone.has(p.in)) p.at = p.at.map((v, i) => calm(v * s[i]));
      else p.at = p.at.map((v, i) => calm(p.points ? v * s[i] + from[i] * (1 - s[i]) : from[i] + (v - from[i]) * s[i]));
    }
    // What stands on a part that has grown goes up with it.
    if (named && ways.includes('y') && !hangs) for (const p of solid) if (!gone.has(p.id) && !p.in) { const b = roomOf(m.parts, [m.parts.find((q) => q.id === p.id)]); if (b.min[1] >= room.max[1] - span[1] * 0.2 && b.max[0] > room.min[0] && b.min[0] < room.max[0] && b.max[2] > room.min[2] && b.min[2] < room.max[2]) p.at = add(p.at, [0, span[1] * (k - 1), 0]).map(calm); }
    const done = { x: k > 1 ? 'wider' : 'narrower', y: k > 1 ? (/^thick|^tall|^high/.test(w.way) ? w.way.replace(/^(tall|high|thick)$/, '$1er') : 'taller') : w.way, z: k > 1 ? 'deeper' : 'less deep', xz: k > 1 ? 'thicker' : 'slimmer', xyz: k > 1 ? 'larger' : 'smaller' }, how = w.way === 'longer' || w.way === 'long' ? 'longer' : done[ways] || w.way;
    return { parts, say: `${w.part ? `The ${w.part} ${/s$/.test(w.part) ? 'are' : 'is'}` : 'It is'} ${amount(k)}${how} now.`, part: named?.[0].id };
  }
  if (w.act === 'look') {
    let word = w.look.replace(/^(?:dark|light) /, ''), shade = /^dark /.test(w.look) ? 0.62 : /^light /.test(w.look) ? 1.3 : 1;
    word = { wooden: 'wood', golden: 'gold', metallic: 'metal' }[word] || word;
    if (word === 'dark' || word === 'light') { for (const p of named || solid.filter((q) => !clear(q))) if (p.colour) p.colour = tone(p.colour, word === 'dark' ? 0.6 : 1.4); return { parts, say: `${w.part ? `The ${w.part}` : 'It'} is ${word}er now.` }; }
    const hex = word[0] === '#' ? word : COLOURS[word] || null, stuff = BRINGS[word] || (FINISH.has(word) ? word : null), skin = word === 'marble' ? 'marble' : null;
    if (named) for (const p of named) { if (hex) p.colour = tone(hex, shade); if (stuff) p.finish = stuff; else if (['wood', 'bone', 'flesh', 'cloth'].includes(p.finish)) p.finish = p.finish === 'wood' ? 'wood' : 'matt'; if (skin) p.skin = skin; else delete p.skin; }
    else {
      const list = solid.filter((p) => !clear(p)), sum = new Map();
      for (const p of list) sum.set(p.colour, (sum.get(p.colour) || 0) + bulk(roomOf(parts, [p])));
      const order = [...sum.keys()].sort((a, b) => sum.get(b) - sum.get(a));
      // As a stuff it is all of that, each colour a little lighter or darker than the last, or nobody could tell the parts apart. As a colour it is what has most of it.
      const steps = [1, 0.8, 1.14, 0.68, 0.92, 0.6];
      for (const p of list) {
        const i = order.indexOf(p.colour);
        if (stuff) { p.colour = tone(hex || p.colour, (hex ? steps[i % steps.length] : 1) * shade); p.finish = stuff; if (skin) p.skin = skin; else delete p.skin; }
        else if (!i && hex) p.colour = tone(hex, shade);
      }
    }
    return { parts, say: `${w.part ? `The ${w.part} ${/s$/.test(w.part) ? 'are' : 'is'}` : 'It is'} ${stuff && FINISH.has(word) && !['matt', 'rough', 'shiny', 'glass'].includes(word) ? `made of ${word}` : w.look} now.`, part: named?.[0].id };
  }
  if (w.act === 'hollow') {
    const can = (p) => ['box', 'ball', 'tube', 'turned', 'capsule', 'cone', 'dome', 'slab', 'pyramid', 'wedge', 'disc'].includes(p.shape) && !p.hollow && !p.copies, p = (named || solid).filter(can).sort((a, b) => bulk(roomOf(parts, [b])) - bulk(roomOf(parts, [a])))[0];
    if (!p) return { say: named?.[0]?.hollow || solid.some((q) => q.hollow) ? 'It is hollow already.' : 'I cannot hollow that one out.' };
    p.hollow = calm(Math.min(...spanOf(roomOf(parts, [p]))) * 0.07);
    if (w.open) p.lid = false;
    return { parts, open: !w.open, say: w.open ? 'It is hollow now, and open at the top.' : 'It is hollow now. I have cut it open so that you can see.', part: p.id };
  }
  if (w.act === 'row') {
    const n = Math.max(2, Math.min(9, w.n ? many(w.n) : 2)), room = roomOf(parts, solid), span = spanOf(room), way = /top/.test(w.how || '') ? 1 : /behind|front/.test(w.how || '') ? 2 : 0, step = span[way] * (way === 1 ? 1 : 1.18);
    if (parts.length * n > 480) return { say: `It has too many parts to show ${n} of them.` };
    const out = [];
    for (let i = 0; i < n; i++) for (const p of parts) {
      const q = structuredClone(p);
      if (i) { q.id = `${p.id}n${i}`; q.quiet = true; for (const k of ['in', 'cuts', 'of']) if (q[k]) q[k] = `${q[k]}n${i}`; if (q.orbit?.of) q.orbit.of = `${q.orbit.of}n${i}`; }
      if (!q.in && !(q.orbit?.of)) {
        const d = (i - (way === 1 ? 0 : (n - 1) / 2)) * step * (way === 2 ? -1 : 1);
        // What goes round the middle by itself would go round the old one.
        if (q.copies?.axis && 'xyz'[way] !== q.copies.axis) { out.push(...apart(q, way, d)); continue; }
        q.at[way] = calm(q.at[way] + d);
      }
      out.push(q);
    }
    return { parts: out, say: `${n === 2 ? 'Two of them' : `${n} of them`} now, ${way === 1 ? 'one on top of the other' : way === 2 ? 'one behind the other' : 'side by side'}.` };
  }
  if (w.act === 'off') {
    const ids = new Set(named.map((p) => p.id));
    for (let n = 0; n < 4; n++) for (const p of parts) if (ids.has(p.in) || ids.has(p.cuts) || ids.has(p.of) || ids.has(p.orbit?.of)) ids.add(p.id);
    const word = bare(w.part).split(' ')[0]; // its knob and its frame go as well
    for (const p of parts) if (p.quiet && bare(p.name).split(' ')[0] === word) ids.add(p.id);
    const rest = parts.filter((p) => !ids.has(p.id));
    if (!rest.some((p) => p.cuts === undefined)) return { say: 'Then nothing would be left.' };
    return { parts: rest, say: `The ${w.part} ${/s$/.test(w.part) ? 'are' : 'is'} gone.` };
  }
  if (w.act === 'move') {
    const all = spanOf(roomOf(parts, solid)), k = 0.12 * (measureOf(1.25, w.much) - 1) * 4, d = { left: [-1, 0, 0], right: [1, 0, 0], up: [0, 1, 0], higher: [0, 1, 0], down: [0, -1, 0], lower: [0, -1, 0], forward: [0, 0, 1], forwards: [0, 0, 1], 'to the front': [0, 0, 1], back: [0, 0, -1], backwards: [0, 0, -1], 'to the back': [0, 0, -1] }[w.to], ids = new Set(named.map((p) => p.id)), word = bare(w.part).split(' ')[0];
    for (const p of parts) if ((ids.has(p.id) || (p.quiet && bare(p.name).split(' ')[0] === word)) && !ids.has(p.in)) p.at = p.at.map((v, i) => calm(v + d[i] * all[i] * k));
    const where = { left: 'further to the left', right: 'further to the right', up: 'higher', higher: 'higher', down: 'lower', lower: 'lower' }[w.to] || (/front|forward/.test(w.to) ? 'further to the front' : 'further back');
    return { parts, say: `The ${w.part} ${/s$/.test(w.part) ? 'are' : 'is'} ${where} now.`, part: named[0].id };
  }
  if (w.act === 'add') return put(parts, w, solid);
  return { say: '' };
}
const amount = (k) => (Math.abs(k - 1) < 0.14 ? 'a little ' : k >= 1.6 || k <= 0.6 ? 'much ' : '');

/** The copies round an axis as parts of their own */
function apart(p, way, d) {
  const { n, axis } = p.copies, out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 360, q = structuredClone(p), r = (a * Math.PI) / 180, [x, y, z] = p.at;
    delete q.copies;
    q.at = (axis === 'y' ? [x * Math.cos(r) + z * Math.sin(r), y, z * Math.cos(r) - x * Math.sin(r)] : axis === 'x' ? [x, y * Math.cos(r) - z * Math.sin(r), y * Math.sin(r) + z * Math.cos(r)] : [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), z]).map(calm);
    q.at[way] = calm(q.at[way] + d);
    q.turn = p.turn.every((v) => !v) ? { x: [a, 0, 0], y: [0, a, 0], z: [0, 0, a] }[axis] : p.turn;
    if (i) (q.id = `${p.id}c${i}`), (q.quiet = true);
    out.push(q);
  }
  return out;
}

const halfOf = (line) => { const p = readPart(line.replace(/-?\d+e-\d+/g, '0')); return typeof p === 'string' ? 0 : Math.max(...p.size.slice(0, 2)) * 0.56; };
/**
 * Where on a wall there is still room for some things of a kind: as near as can be to where each was meant to go, and a
 * little smaller when they do not fit beside what is there.
 * @param make what it is made of, by how large it is  @returns {{ k: number, at: number[] }} how large, and where along the wall
 */
function beside({ parts, all, room, out, along, mid, y, wide, make }, wants) {
  const e = Math.abs(along[0]) > 0.5 ? 0 : 2, o = 2 - e, face = out[o] > 0 ? room.max[o] : room.min[o], deep = (room.max[o] - room.min[o]) * 0.06;
  const rooms = parts.map((p) => roomOf(all, [p])).filter((r) => r.max[o] > face - deep && r.min[o] < face + deep && r.max[e] - r.min[e] < wide * 0.8);
  for (const k of [1, 0.85, 0.7, 0.55]) {
    const half = halfOf(make(k).lines[0]), at = [], taken = rooms.filter((r) => r.max[1] > y - half && r.min[1] < y + half).map((r) => [r.min[e] - mid[e], r.max[e] - mid[e]].map((v) => v * along[e]).sort((a, b) => a - b));
    const ok = (x) => Math.abs(x) + half < wide * 0.5 && taken.every(([a, b]) => x + half < a || x - half > b) && at.every((q) => Math.abs(x - q) > half * 2);
    for (const want of wants) for (let d = 0; d < wide; d += wide / 80) { const x = [want + d, want - d].find(ok); if (x !== undefined) { at.push(x); break; } }
    if (at.length === wants.length) return { k, at };
  }
  return { k: 1, at: wants }; // the wall is full
}

/** Puts one of THINGS where it belongs on the largest part */
function put(parts, w, solid) {
  const thing = w.thing.replace(/s$/, ''), kind = SAME[w.thing] || SAME[thing] || thing, bodies = solid.filter((p) => !clear(p) && !p.quiet), body = (bodies.length ? bodies : solid).sort((a, b) => bulk(roomOf(parts, [b])) - bulk(roomOf(parts, [a])))[0];
  if (!body || !THINGS[kind]) return null;
  const room = roomOf(parts, [body]), all = roomOf(parts, solid), span = spanOf(room), mid = room.min.map((v, i) => (v + room.max[i]) / 2), make = (k) => THINGS[kind](span[1] * k, Math.max(Math.min(span[0], span[2]), span[1] * 0.2) * k), spec = make(1), n = Math.max(1, Math.min(6, w.n === 'some' ? 3 : w.n ? many(w.n) : /s$/.test(w.thing) && !['wheel', 'leg'].includes(kind) ? 2 : 1)), inside = new Body(body, parts), fresh = [];
  const next = (line) => { const p = readPart(line.replace(/-?\d+\.\d{5,}|-?\d+e-\d+/g, (v) => String(calm(Number(v))))); if (typeof p === 'string') throw new Error(p); p.id = `n${Date.now().toString(36)}${fresh.length}`; if (/\(/.test(line.split(':')[0]) || fresh.some((q) => q.name === p.name)) p.quiet = true; p.name = p.name.replace(/[()]/g, ''); return p; };
  /** @param yaw to which side it looks, for what is fixed to a wall */
  const add_ = (lines, at, yaw = 0) => {
    const m = turnBy([0, yaw, 0]);
    for (const l of lines) {
      const p = next(l);
      p.at = add(at, turned(m, p.at)).map(calm);
      if (yaw) p.turn = [0, yaw, 0];
      if (yaw && p.copies?.step) p.copies.step = turned(m, p.copies.step).map(calm);
      fresh.push(p);
    }
  };
  if (spec.cover) {
    const top = roomOf(parts, solid), [x, , z] = spanOf(room);
    if (spec.cover === 'base') add_([`Base: box ${x * 1.35} ${span[1] * 0.07} ${z * 1.35} walnut bevel ${span[1] * 0.012}`], [mid[0], top.min[1] - span[1] * 0.034, mid[2]]);
    else if (spec.cover === 'roof') add_([`Roof: wedge ${x * 1.12} ${span[1] * 0.4} ${z * 1.12} #b0503a rough`], [mid[0], room.max[1] + span[1] * 0.2, mid[2]]);
    else if (['tube', 'turned', 'cone', 'disc', 'ball'].includes(body.shape)) add_([`Lid: tube ${x * 0.53} ${span[1] * 0.06} ${body.colour || 'grey'} ${body.finish || ''}`, `(Knob): ball ${x * 0.06} at 0 ${span[1] * 0.07} 0 brass`], [mid[0], room.max[1] + span[1] * 0.031, mid[2]]);
    else add_([`Lid: box ${x * 1.05} ${span[1] * 0.06} ${z * 1.05} ${body.colour || 'grey'} ${body.finish || ''}`, `(Knob): ball ${Math.min(x, z) * 0.05} at 0 ${span[1] * 0.07} 0 brass`], [mid[0], room.max[1] + span[1] * 0.031, mid[2]]);
  } else if (spec.four || spec.legs) {
    const [dx, dz] = [span[0] * 0.34, span[2] / 2], y = spec.legs ? all.min[1] - spec.legs * 0.49 : room.min[1];
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) add_(spec.lines, [mid[0] + x * (spec.legs ? span[0] * 0.4 : dx), y, mid[2] + z * (spec.legs ? span[2] * 0.38 : dz)]);
  } else for (let i = 0, places = null; i < n; i++) {
    const side = spec.top && !['left', 'right', 'front', 'back', 'rear'].includes(w.side) ? 'top' : { rear: 'back', roof: 'top' }[w.side] || w.side || spec.side || 'front', off = (i - (n - 1) / 2) * 0.36;
    // The way out to that side, and there from far off to the skin
    if (side === 'top' || spec.top) {
      const shift = { left: [-0.28, 0], right: [0.28, 0], front: [0, 0.28], back: [0, -0.28] }[side] || [spec.off || 0, 0], x = mid[0] + span[0] * (shift[0] + off), z = mid[2] + span[2] * shift[1];
      let y = all.max[1] + span[1];
      const roofs = solid.map((p) => new Body(p, parts));
      for (let k = 0; k < 60; k++) { const d = Math.min(...roofs.map((b) => b.far([x, y, z]))); if (d < span[1] * 0.002) break; y -= Math.max(d * 0.9, span[1] * 0.002); }
      add_(spec.lines, [x, y, z]);
    } else {
      const yaw = { front: 0, right: 90, back: 180, left: -90 }[side] ?? 0, out = turnBy([0, yaw, 0]).map((r) => r[2]), along = turnBy([0, yaw, 0]).map((r) => r[0]), y = side === 'bottom' ? room.min[1] : spec.low ? room.min[1] : mid[1] + span[1] * 0.08, wide = yaw % 180 ? span[2] : span[0];
      places ||= beside({ parts: solid.filter((p) => p !== body), all: parts, room, out, along, mid, y, wide, make }, Array.from({ length: n }, (_, q) => (q - (n - 1) / 2) * 0.36 * wide));
      const at = [0, 1, 2].map((k) => (k === 1 ? y : mid[k] + along[k] * places.at[i])), probe = spec.low ? [at[0], y + span[1] * 0.15, at[2]] : at;
      let t = Math.max(...span) * 1.5;
      for (let k = 0; k < 60; k++) { const d = inside.far(add(probe, out, t)); if (d < span[1] * 0.002) break; t -= Math.max(d * 0.9, span[1] * 0.002); if (t < 0) { t = (yaw % 180 ? span[0] : span[2]) / 2; break; } }
      add_(make(places.k).lines, add(at, out, t + Math.min(...span) * 0.004), yaw);
    }
  }
  const one = fresh[0], count = spec.four || spec.legs ? 'Four' : n > 1 ? String(n) : '', word = kind === 'leg' ? 'legs' : kind === 'wheel' ? 'wheels' : n > 1 ? `${thing}s` : thing;
  return { parts: [...parts, ...fresh], part: one.id, side: w.side, say: count ? `${count === 'Four' ? 'Four' : ['', '', 'Two', 'Three', 'Four', 'Five', 'Six'][n]} ${word} added.` : `There is ${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}${['left', 'right', 'front', 'back'].includes(w.side) ? ` ${w.side === 'left' || w.side === 'right' ? 'on' : 'at'} the ${w.side}` : ''} now.` };
}

/** What the model writes for a wish that is not known here: lines to put in or in the place of others, and names to take out. */
const BRIEF = `You change a 3D model that is written in lines, one part a line, by what the person asks for. Reply {"set":["Name: shape numbers at x y z colour finish - note", ...],"remove":["Name", ...],"say":"six words at most on what is different"}.
"set" holds only lines that are new or different; a line with the name of a part takes the place of all parts of that name. Keep the rest as it is, keep the scale, and let each new part touch or overlap what it is fixed to. x right, y up, z to the viewer; "at" is the middle of the part; "turned" degrees round x y z.
Shapes: ball rx ry rz, box w h d, tube r h, pipe r h hole, cone r h, ring R thick, disc r h, dome r, capsule r h, helix r h turns thick, gear r h teeth, wedge w h d, pyramid w h; path THICK x y z, x y z; limb x y z r, x y z r; strip W THICK x y z, x y z; turned r y, r y; blob x y z r, x y z r; slab x y, x y thick T.
After that a colour or #hex, metal glass glow rough shiny wood cloth, bevel B, hollow T, mirror x, x6 around y, x5 along 1 0 0, cut from NAME. A name in brackets gets no sign.
If what they ask for cannot be about this model, but is about a text, a list, a program or anything else of theirs, reply {"other":true}.`;
/** @param got what came back  @returns { parts, say } or null */
function take(m, got) {
  if (!got || typeof got !== 'object' || Array.isArray(got)) return null;
  const set = (Array.isArray(got.set) ? got.set : []).filter((l) => typeof l === 'string').slice(0, 60), away = (Array.isArray(got.remove) ? got.remove : []).filter((l) => typeof l === 'string').slice(0, 60), fresh = [];
  for (const l of set) { const p = readPart(l.replace(/^\s*\|\s*/, '')); if (p && typeof p !== 'string') fresh.push(l.replace(/^\s*\|\s*/, '')); }
  if (!fresh.length && !away.length) return null;
  const { build } = require('./parse'), names = new Set([...fresh.map((l) => keyOf(l.split(':')[0].replace(/[()]/g, ''))), ...away.map((n) => keyOf(n))]);
  const kept = m.parts.filter((p) => !names.has(keyOf(p.name))), odd = kept.filter((p) => p.grid || p.join || p.places || p.stretch || p.arc); // these cannot be written as a line, and stay as they are
  const lines = linesOf(kept), made = build(m.title, [...lines, ...fresh]);
  for (const p of odd) { const i = made.parts.findIndex((q) => keyOf(q.name) === keyOf(p.name) && !q.done); if (i >= 0) made.parts[i] = { ...p, id: made.parts[i].id, done: true }; }
  // Whatever moves, shines or flows in a way of its own does so still
  for (const q of made.parts) { const p = kept.find((x) => keyOf(x.name) === keyOf(q.name) && x.shape === q.shape); if (p && !q.done) for (const [k, v] of Object.entries(p)) if (!(k in q) && !['id', 'of', 'mirror', 'pair', 'in', 'cuts', 'quiet'].includes(k)) q[k] = v; delete q.done; }
  return { parts: made.parts, say: String(got.say || '').replace(/[<>*_`]/g, '').slice(0, 90).trim(), problems: made.problems };
}

module.exports = { wanted, change, partsOf, stretch, take, BRIEF, THINGS };
