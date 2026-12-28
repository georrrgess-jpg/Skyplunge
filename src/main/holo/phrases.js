'use strict';
// What people say to and about a hologram: "show me a hologram of the solar system", "take it
// apart", "cut it open", "what's the mantle?", "blueprint", "spin faster".
//
// Without the word hologram or "in 3D" nothing here begins one. With one on the screen, words that
// only fit such a thing ("cut it open") hold for minutes, and those that fit anything ("close it",
// "make it bigger") only while they are looking at it.
const { tidy, loose } = require('../language');
const { keyOf } = require('./parse');

const SHOW = "(?:(?:show|give|get|make|build|draw)(?: me| us)?|see|look at|have|create|generate|open|bring up|pull up|put up|project|display|render|beam up|load|let me see|let me have|(?:i|we)(?: want| would like| need|'d like)(?: to (?:see|have|look at))?|can (?:i|we) (?:see|have|get|look at)|how about|what about|now|try)";
const HOLO = '(?:3-?d |live |interactive |moving )?holograms?(?: model)?';
const START = [
  `(?:${SHOW} )?(?:(?:an?|the|another|one more|some|your) )?${HOLO} (?:of|for|showing|with|about) (.+)`,
  `${SHOW} (.+?) (?:as|in|like) (?:an? |the )?${HOLO}`,
  `${SHOW} (?:(?:an?|the|another) )?(?!3|holo)(.+?) hologram`,
  `(?:${SHOW} )?(?:(?:an?|the|another) )?(?:3-?d|three dimensional) (?:model|view|picture|version|image) of (.+)`,
  `(?:show|give|let|build|project|see|look at)(?: me| us)?(?: see| look at)? (.+?) in (?:3-?d|three dimensions)`,
  `(?:can i|i want to|i would like to|i'd like to|let me) (?:see|look at) (.+?) in (?:3-?d|three dimensions)`,
  `(?:show|give|build)(?: me| us)? (?:an? |the )?3-?d (?!model|print|movie|film|chart|glasses|view|printer|effect|text|paint|touch)(.+)`,
].map((p) => new RegExp(`^${p}$`));
// Asked to be explained, it is told part by part as well.
const D3 = "(?:3-?d|three dimensions|three dimensional|an? hologram|holograms?|holographic(?: form)?)", TEACH = "(?:explain|describe|teach me(?: about)?|tell me(?: more)? about|talk me through|walk me through|take me through|help me understand|demonstrate|show(?: me)?|let me see)(?: to me)?";
const TOLD = [
  `${TEACH} (.+?),? (?:in|with|using|as|through) ${D3}`,
  `(?:in|with|using) ${D3},? ${TEACH} (.+)`,
  `(?:${SHOW} )?(?:(?:an?|the|another|your) )?(?:3-?d|three dimensional|holographic) (?:explanation|explainer|tour|walk-?through|lesson|demo|demonstration)s? (?:of|for|about|on) (.+)`,
].map((p) => new RegExp(`^${p}$`));
const HOW = /^(?:to me )?(?:about )?(?:how|what|why) (?:does |do |is |are |the inside of )?|^(?:the )?(?:parts|inside|insides|anatomy|structure|workings) of /, WORKS = / (?:works?|is made|are made|is built|are built|functions?|operates?|looks? like|is|are|does|beats?|runs?|fl(?:y|ies)|turns?|spins?|moves?|erupts?)$/;
const NOT = /\b(?:movie|film|chart|graph|printer|excel|word|powerpoint|blender|paint 3d|google|maps?|website|video|youtube|game|this|that|these|those|it|here|my screen|picture i|photo)\b/;
const WHAT = /^(?:what|which)(?: kinds? of| other| ready-?made)? (?:holograms?|3-?d models?) (?:can you|do you|could you|are there|have you).*$|^(?:list|show me)(?: all)?(?: of)? (?:your|the) holograms$|^what can you show (?:me )?(?:as|in) (?:an? )?(?:hologram|holograms|3-?d)$/;

const IT = '(?:it|this|that|the (?:hologram|model|thing|3-?d model|@title))', BIT = '(?: a (?:bit|little|lot)| (?:some|much|way|even))?', LOOKS = { real: 'real', realistic: 'real', normal: 'real', solid: 'real', coloured: 'real', colored: 'real', hologram: 'light', holographic: 'light', light: 'light', 'see through': 'light', transparent: 'light', glowing: 'light', blueprint: 'blueprint', technical: 'blueprint', 'line drawing': 'blueprint', plan: 'blueprint' };
const LOOK = Object.keys(LOOKS).join('|');

// [what they say, what to do, its value, how sure one must be that they mean it: 2 any time it is up, 1 for some minutes, 0 while they look at it]
const RULES = [
  [`(?:take|pull|break) ${IT} (?:all )?apart(?: again)?|explode ${IT}|exploded view|disassemble ${IT}|dismantle ${IT}|(?:show me )?(?:all )?(?:its|the) parts(?: of ${IT})?|take ${IT} to pieces|spread ${IT} out`, 'apart', 1, 1],
  [`(?:put|bring|fit) ${IT} (?:all )?(?:back )?together(?: again)?|assemble ${IT}|reassemble ${IT}|build ${IT} (?:back )?up again|collapse ${IT}`, 'apart', 0, 1],
  [`(?:cut|slice|open) ${IT} (?:open|in half|up|through)|(?:cut|slice) ${IT}|open ${IT} up|(?:show me|let me see|look|what is|can i see) (?:the )?inside(?: of)?(?: ${IT})?|(?:show me|let me see) what(?: i|')s inside(?: ${IT})?|cross section|cutaway`, 'open', 1, 1],
  [`close ${IT} (?:up|back up)(?: again)?|(?:show me |back to )?the outside|make ${IT} whole again|undo the cut`, 'open', 0, 1],
  [`(?:spin|rotate|turn) ${IT}(?: around)?(?: again)?|let ${IT} (?:spin|turn|rotate)|(?:start|keep) (?:spinning|turning|rotating)(?: ${IT})?`, 'turn', true, 0],
  [`stop (?:spinning|turning|rotating|the (?:spin|rotation))(?: ${IT})?|stop ${IT} (?:spinning|turning|rotating|from (?:spinning|turning))|hold ${IT} still|(?:hold|stand|keep) still`, 'turn', false, 0],
  [`(?:freeze|pause) ${IT}|freeze`, 'freeze', true, 0],
  [`(?:unfreeze|resume|unpause) ${IT}|let ${IT} (?:run|move)(?: again)?`, 'freeze', false, 0],
  [`(?:(?:spin|turn|rotate|run|make|go|move)(?: ${IT})?(?: go| spin| run| move| turn)?${BIT} )?(?:faster|quicker)|speed ${IT} up`, 'speed', 2, 0],
  [`(?:(?:spin|turn|rotate|run|make|go|move)(?: ${IT})?(?: go| spin| run| move| turn)?${BIT} )?slower|slow ${IT} down|in slow motion`, 'speed', 0.4, 0],
  [`(?:make|get) ${IT}${BIT} (?:bigger|larger)|enlarge ${IT}`, 'size', 1.25, 0],
  [`(?:make|get) ${IT}${BIT} smaller|shrink ${IT}`, 'size', 0.8, 0],
  [`(?:move |come |go |get |bring ${IT} )?${BIT} ?closer|zoom in(?: on ${IT})?${BIT}`, 'zoom', 1.4, 0],
  [`(?:move |go )?(?:further|farther) away|zoom out${BIT}`, 'zoom', 0.7, 0],
  [`(?:turn|flip|spin) ${IT} (?:all the way )?(?:around|over)|(?:show me|let me see|what does) (?:the )?(?:back|other side|rear|far side)(?: look like)?(?: of ${IT})?|from (?:behind|the back)`, 'around', 180, 0],
  [`(?:turn|rotate|spin) ${IT}${BIT} (?:to the )?left`, 'around', -50, 0],
  [`(?:turn|rotate|spin) ${IT}${BIT} (?:to the )?right`, 'around', 50, 0],
  [`(?:show (?:me )?${IT} |look at ${IT} |view )?from (?:above|the top)|top view|bird'?s eye view|view from (?:above|the top)`, 'view', 'top', 0],
  [`(?:show (?:me )?${IT} |look at ${IT} |view )?from (?:below|underneath|the bottom)|bottom view`, 'view', 'below', 0],
  [`(?:show (?:me )?${IT} |look at ${IT} |view )?from the side|side view`, 'view', 'side', 0],
  [`(?:show (?:me )?${IT} |look at ${IT} |view )?from the front|front view`, 'view', 'front', 0],
  ['(?:show|turn on|bring back|with)(?: me)?(?: the)? (?:labels|names)(?: on)?|label (?:it|everything|the parts)', 'names', true, 1],
  ['(?:hide|turn off|remove|no|without|lose)(?: the)? (?:labels|names)|turn the (?:labels|names) off', 'names', false, 1],
  [`(?:(?:make|show(?: me)?|turn|render) ${IT} )?(?:look )?(?:as |in |into |like |more )?(?:an? |the )?(${LOOK})(?: (?:look|style|mode|view|version))?(?: (?:instead|again|please))?`, 'look', null, 0],
  [`(?:explain|describe) ${IT}(?: to me)?|(?:walk|talk|take) me through (?:${IT}|the parts)|(?:give me (?:a|the)|start the|do a) tour(?: of ${IT})?|how does ${IT} work|what am i (?:looking at|seeing)|what are (?:the|its|all the|these) parts|explain (?:the|its|all the) parts`, 'tour', null, 1],
  [`(?:tell me|talk) (?:more )?about ${IT}`, 'tour', null, 0],
  [`(?:put|move|slide|shift) ${IT} (?:over )?(?:to|on|onto) the (left|right|middle|center|centre)(?: side)?|(?:put|move) ${IT} (left|right)`, 'place', null, 0],
  [`(?:save|keep|export) (?:the|this|that) (?:hologram|model)|(?:save|keep|export) ${IT} (?:as )?(?:an? )?(?:picture|image|photo)|(?:take|save) (?:a|this) (?:picture|photo|snapshot|screenshot) (?:of ${IT})`, 'save', null, 0],
  [`reset(?: ${IT}| the view)?|(?:back to )?normal (?:view|size|speed)`, 'reset', null, 0],
];
const SURE = [ // named as what it is, at any time
  ['(?:close|hide|dismiss|remove|clear|turn off|switch off|put away|get rid of|stop|end) (?:the|this|that|your) (?:hologram|3-?d model|model|projector|projection)|(?:hologram|projection) off|no more holograms?', 'close', null, 2],
];
const CLOSE = [`(?:close|hide|dismiss|put away|turn off|get rid of|remove|clear) (?:it|this|that|the @title)|put (?:it|that) away|(?:i'?m|we'?re) (?:done|finished)(?: with (?:it|this|that|the hologram))?|that'?s enough`, 'close', null, 0];
const ABOUT = /^(?:(?:and )?what(?: is|'s|s| are| does| do)|what about|how about|and|show me|where(?: is|'s| are)|point (?:to|at)|zoom (?:in )?(?:on|to|into)|focus on|highlight|light up|tell me (?:more )?about|explain|find|which (?:one|part) is|go to|look at) (?:the |an? |this |that |its )?(.+?)(?: (?:do|for|here|there|again|does|part|called|on (?:it|this|the hologram)|in (?:it|this|the hologram|here)))?$/;

const SKIP = [[/^(?:(?:go )?(?:on )?to the )?next(?: (?:one|part))?$|^skip(?: (?:this|that|it|this part|this one))?$/, 1], [/^(?:go )?back$|^(?:the )?(?:last|previous) (?:one|part)$/, -1], [/^(?:again|say that again|repeat that|once more)$/, 0]];
const compile = (rules, title) => rules.map(([p, act, value, sure]) => [new RegExp(`^(?:${p.replace(/@title/g, title)})$`), act, value, sure]);
let made = { title: null, rules: [] };
const rulesFor = (title) => {
  const name = keyOf(title || '').replace(/^(?:(?:an?|the|human|inside the) )+/, ''), last = name.split(' ').at(-1); // "the engine" is the four-cylinder one
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), safe = !name ? 'hologram' : last !== name && last.length > 2 ? `(?:${esc(name)}|${esc(last)})` : esc(name);
  if (made.title !== safe) made = { title: safe, rules: compile([...SURE, ...RULES, CLOSE], safe) };
  return made.rules;
};

const NAMED = /\bthe (?:hologram|3-?d model)\b/;
const words = (text) => loose(tidy(String(text))).toLowerCase().replace(/[’`]/g, "'").replace(/[.!?,]+$/, '').replace(/\bthree[- ]d\b/g, '3d').replace(/,? (?:please|for me|now|right now|bob)$/, '').replace(/\s+/g, ' ').trim();

// As a file for other programs. "3D file" alone is one with colours; a printer wants the other kind.
const AS = '(?:3-?d (?:file|model file|print(?:ing)? file|object)|stl(?: file)?|glb(?: file)?|gltf(?: file)?|(?:model )?file for (?:my |a |the )?3-?d print(?:er|ing)|file (?:that )?i can (?:3-?d )?print)';
const SOLID = new RegExp(`^(?:(?:save|export|store|download|convert|turn|write|get|give me|make)(?: me)?(?: ${IT})? ?(?:as|to|into|in)? ?(?:an? )?${AS}(?: of ${IT})?|(?:3-?d )?print ${IT} in 3-?d|3-?d print ${IT}|(?:make|get) ${IT} ready (?:for|to) (?:my |a |the )?(?:3-?d )?print(?:er|ing)?)(?:,? (?:and |at |make it )?(?<n>\\d+(?:[.,]\\d+)?) ?(?<unit>mm|millimet(?:er|re)s?|cm|centimet(?:er|re)s?|inch(?:es)?|in|m|met(?:er|re)s?)(?: (?<side>high|tall|long|wide|deep|big|large))?)?$`.replace(/@title/g, '[a-z0-9 -]{2,30}'));
function asFile(t) {
  const m = SOLID.exec(t);
  if (!m) return null;
  const { n, unit, side } = m.groups, by = !unit ? 0 : /^mm|^milli/.test(unit) ? 1 : /^c/.test(unit) ? 10 : /^in/.test(unit) ? 25.4 : 1000;
  return { act: 'solid', value: /\bstl\b|print/.test(t) ? 'stl' : 'glb', ...(n && { mm: Math.min(5000, Math.max(5, Number(n.replace(',', '.')) * by)), side: { high: 'y', tall: 'y', wide: 'x', deep: 'z' }[side] }) };
}

/** The same thing in other words: "crankshafts" and "crank shaft" */
const close = (s) => keyOf(s).replace(/\b(\p{L}{3,}?)(?:es|s)\b/gu, '$1').replace(/ /g, '');
function partOf(said, parts) {
  const want = close(said);
  if (want.length < 2) return null;
  const all = parts.filter((p) => !p.quiet);
  return all.find((p) => close(p.name) === want) || (want.length > 3 && all.find((p) => keyOf(p.name).split(' ').some((w) => close(w) === want))) || null;
}

/**
 * @param on what is up: { title, parts, near, fresh, touring } or null
 * @returns { act: 'show', what } | { act: 'which' } | { act, value } | { act: 'part', id } | null
 */
function understand(text, on = null) {
  const t = words(text);
  if (!t || t.length > 120) return null;
  if (WHAT.test(t)) return { act: 'which' };
  for (const re of TOLD) {
    const m = re.exec(t);
    if (!m || NOT.test(m[1])) continue;
    const told = !/^(?:show|let me)\b/.test(t) || HOW.test(m[1]) || /\b(?:explanation|explainer|tour|walk-?through|lesson|demo|demonstration)s?\b/.test(t);
    return { act: 'show', what: m[1].replace(HOW, '').replace(WORKS, '').trim(), ...(told ? { told } : {}) };
  }
  for (const re of START) {
    const m = re.exec(t);
    if (!m || (NOT.test(m[1]) && !/^(?:computer|video) game/.test(m[1]))) continue;
    return { act: 'show', what: m[1].replace(/ (?:on (?:my|the) (?:desktop|screen|desk)|(?:floating|hovering).*|above my desktop)$/, '').trim() };
  }
  if (!on) return null;
  const file = (on.near || on.fresh || NAMED.test(t)) && asFile(t);
  if (file) return file;
  if (on.touring) for (const [re, value] of SKIP) if (re.test(t)) return { act: 'skip', value };
  const least = on.fresh ? 0 : on.near ? 1 : 2, rules = rulesFor(on.title), named = NAMED.test(t) || new RegExp(`\\bthe ${made.title}$|\\bthe ${made.title} (?!in|on|of|from|for)`).test(t); // called by its name it can be nothing else
  for (const [re, act, value, sure] of rules) {
    const m = sure >= (named && on.near ? 0 : least) && re.exec(t);
    if (!m) continue;
    const got = m.slice(1).find(Boolean);
    if (act === 'look') return { act, value: LOOKS[got] };
    if (act === 'place') return { act, value: got === 'left' || got === 'right' ? got : 'center' };
    return { act, value };
  }
  if (least > 1) return null;
  const m = ABOUT.exec(t), part = m && partOf(m[1], on.parts);
  if (part) return { act: 'part', id: part.id };
  const bare = on.fresh && partOf(t.replace(/^the /, ''), on.parts);
  return bare ? { act: 'part', id: bare.id } : null;
}

/** Is it to be explained, and not only looked at? */
const wantsTold = (text) => /\b(?:expla(?:in|nation|iner)\w*|teach|describe|walk ?-?through|(?:walk|talk|take) me through|tour|lesson|help me understand|demonstrat\w+|tell me (?:more )?about|how (?:does|do|is|are|an?|the|it|they)\b.{2,60})/i.test(String(text || ''));

module.exports = { understand, wantsTold, partOf, words };
