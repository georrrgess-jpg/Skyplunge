'use strict';
// Words for places: "on my main monitor", "where my cursor is", "the left half", "top right
// corner". Each is taken out of a sentence and becomes a small thing that monitors.js or
// layout.js understands. What is left of the sentence is for phrases.js.
const { number, ORDINALS } = require('../language');

const N = '(?:monitors?|screens?|displays?|moniters?|scream|monitor screen)';
const PRE = '(?:(?<!\\b(?:the|my|top|bottom|upper|lower) )(?:(?:right|back|over|up|down|across|out|off|away|round|around|full on|all) )*(?:on ?to|on|to|in|into|at|of|over) )';
const MOUSE = '(?:(?:mouse|cursor|curser|pointer|mouse cursor|mouse pointer|courser|arrow))';
const NOW = '(?: (?:right now|now|currently|at the moment|just now))?';
const ONE = `(?:${N}|one)`;

const ADJ = {
  main: 'main|primary|mane|maine|usual|normal|principal',
  other: 'other|opposite|another',
  second: 'second|2nd|secondary|side|spare|extra',
  first: 'first|1st',
  last: 'last',
  left: 'left|left hand|left most|leftmost|far left|left side',
  right: 'right|right hand|right most|rightmost|far right|right side',
  middle: 'middle|center|centre|central',
  top: 'top|upper|topmost|highest',
  bottom: 'bottom|lower|lowest',
  big: 'big|bigger|biggest|large|larger|largest',
  small: 'small|smaller|smallest|little|tiny',
  wide: 'wide|ultrawide|ultra wide|widescreen|wide screen|widest|curved',
  tall: 'vertical|portrait|upright|tall|rotated|turned|sideways|tallest',
  laptop: "laptop|laptop's|laptops|notebook|built in|builtin|internal",
  external: 'external|plugged in',
  tv: 'tv|television|telly|projector',
  cursor: 'this|current|active|present',
};
const kindOf = (word) => Object.keys(ADJ).find((k) => ADJ[k].split('|').includes(word.toLowerCase().replace(/-/g, ' ').trim()));
const ANY = Object.values(ADJ).join('|').split('|').sort((a, b) => b.length - a.length).join('|').replace(/ /g, '[ -]');
const by = (what) => () => ({ by: what });

/** What a monitor is called, without "on" or "to" before it. The longer and surer ones first. */
const MONITORS = [
  // where my cursor is, on the screen that my mouse is on, the monitor with my cursor
  [`(?:(?:the|that|whichever|whatever|any) )?(?:${ONE} )?(?:where ?ever|where|that|which|whichever|what) (?:my|the) ${MOUSE}(?: is(?: at)?|'s(?: at)?| currently is| sits| is sitting| is right now)?(?: (?:on|at|in|hovering))?${NOW}`, by('cursor'), true],
  [`(?:the|whichever|whatever) ${ONE} (?:my|the) ${MOUSE}(?: is|'s) (?:on|in|at)${NOW}`, by('cursor')],
  [`(?:the|that) ${ONE} (?:with|has|having|containing) (?:my|the) ${MOUSE}(?: (?:on it|in it|there))?${NOW}`, by('cursor')],
  [`(?:my|the) ${MOUSE}(?:'s)?(?: (?:position|location|place|${N}))?${NOW}`, by('cursor')],
  [`(?:(?:the|that|whichever|whatever) ${ONE} (?:that |which |where )?|where ?ever |where )(?:i(?:'m| am)|we(?:'re| are))(?: (?:currently|right now|now))?(?: (?:on|at|in|using|looking|looking at|looking on|working|working on|working at|sitting at|facing|staring at))?${NOW}`, by('cursor'), true],
  [`(?:the|my) ${ONE} (?:i(?:'m| am)|we're) (?:on|at|in|using|looking at|working on|facing)${NOW}`, by('cursor')],
  // the screen on the left, the monitor to my right
  [`(?:the|my) ${ONE} (?:on|to|at|in) (?:the |my )?(left|right|top|bottom|middle)(?: hand side| hand| side)?`, (m) => ({ by: m[1].toLowerCase() })],
  // one monitor to the left, the next screen over
  [`(?:one|1|a) ${N}(?: over| across)*(?: to)?(?: the)? (left|right)`, (m) => ({ by: `to${m[1].toLowerCase()}` }), true],
  [`(?:the )?next (?:${ONE} )(?:over )?(?:to )?(?:the )?(left|right)`, (m) => ({ by: `to${m[1].toLowerCase()}` })],
  [`(?:the )?next ${ONE}(?: over| along)?`, by('other')],
  // monitor 2, screen number three
  [`(?:the |my )?${N} (?:number |no )?(\\d|one|two|too|three|four|five|six)(?: (?:on|to|at) the (?:left|right))?`, (m) => ({ by: 'number', n: number(m[1].toLowerCase() === 'too' ? 'two' : m[1]) })],
  [`(?:the |my )?(third|fourth|fifth|sixth|3rd|4th|5th|6th) ${ONE}`, (m) => ({ by: 'number', n: ORDINALS.indexOf(m[1].toLowerCase()) + 1 || parseInt(m[1], 10) })],
  // my main menu: what the ears make of it
  ['my (?:main|mane|maine) (?:menu|minute|minutes|money|man|mon|manager|mother|motor|monetary|meter|monster|money tour|mini tour)', by('main')],
  [`(?:the |my |your |our |that |a )?(${ANY})[ -](?:pc |computer |desktop |samsung |dell |lg )?${ONE}`, (m) => ({ by: kindOf(m[1]) })],
  [`(?:the |my |your )(laptop|notebook|tv|television|telly|projector)`, (m) => ({ by: kindOf(m[1]) })],
  ['my (?:main|primary)', by('main')],
];
const PLAIN = MONITORS.map(([source, make]) => [new RegExp(`^${source}$`, 'i'), make]);
// With a word before it that says "there". "Where my cursor is" needs none.
const THERE = MONITORS.map(([source, make, bare]) => [new RegExp(`(?<![\\w'])(?:${PRE}${bare ? '|(?:over )?' : ''})(?:${source})(?![\\w'])`, 'i'), make]);
const HERE = /(?<![\w'])(?:(?:right |over |back )*(?:here|over here|to me|to where i am))(?=\s*(?:$|[,{]|and\b))/i;
const RESERVED = new Set(Object.values(ADJ).join('|').split('|').concat(ORDINALS, ['new', 'whole', 'full', 'entire', 'half', 'next', 'previous', 'same', 'start', 'home', 'lock', 'split', 'blank', 'black', 'empty', 'touch', 'green', 'login', 'settings', 'welcome']));

/** "the left one", "my laptop screen" to what monitors.js can look up, or null. @param names those that the user gave their monitors */
function monitorIn(text, names = []) {
  const t = text.trim().replace(/[.?!]+$/, '');
  if (/^(?:this|here|this one|this one here)$/i.test(t)) return { by: 'cursor' };
  for (const n of names) if (new RegExp(`^(?:the |my )?${escaped(n)}(?: ${ONE})?$`, 'i').test(t)) return { by: 'name', name: n };
  for (const [re, make] of PLAIN) {
    const m = re.exec(t);
    if (m) return make(m);
  }
  return null;
}
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// --- places on a monitor ----------------------------------------------------------------
const TO = '(?:(?:over|back|up|down|out|off|all the way|right|just|way|hard|along) )*(?:to|on|onto|on to|in|into|at|against|across|along|over|as|(?:to )?(?:(?<=[\\w}] )take|fill|filling|take up|takes up|taking up|occupy|occupying|cover|covering|use|using))(?: up)?(?: (?:the|my|its|a|one))? ';
const OF = '(?: (?:of|on) (?:the|my|this|that|its) (?:whole |entire |same )?(?:monitor|screen|display|desktop))?';
const LR = '(left|right)(?:[ -]hand)?', TB = '(top|upper|bottom|lower)';
const up = (w) => (/^(?:top|upper)$/i.test(w) ? 'top' : 'bottom');
const SPOTS = [
  [`corner,? (?:on |at |in )?(?:the )?${TB}[ -]${LR}`, (m) => up(m[1]) + m[2].toLowerCase()],
  [`${TB}[ -]${LR}(?:[ -](?:corner|quarter|quadrant|side|part|hand corner|hand side))?`, (m) => up(m[1]) + m[2].toLowerCase()],
  [`${LR}[ -]${TB}[ -](?:corner|quarter|quadrant)`, (m) => up(m[2]) + m[1].toLowerCase()],
  [`${LR}[ -]two[ -]thirds?`, (m) => `${m[1].toLowerCase()}23`],
  [`two[ -]thirds?(?: of the (?:screen|monitor|display))? (?:on|to|at) the ${LR}(?: side)?`, (m) => `${m[1].toLowerCase()}23`],
  [`${LR}[ -]three[ -]quarters?`, (m) => `${m[1].toLowerCase()}34`],
  [`${LR}[ -](?:one[ -])?quarter`, (m) => `${m[1].toLowerCase()}14`],
  [`${LR}(?: side)?[ -](?:one[ -])?third`, (m) => `${m[1].toLowerCase()}13`],
  [`(?:middle|cent(?:er|re)|central)[ -](?:one[ -])?third`, () => 'middle13'],
  [`${LR}(?: (?:half|side|edge|part|hand side|hand half|half side))?`, (m) => m[1].toLowerCase()],
  [`${TB}(?: (?:half|side|edge|part))?`, (m) => up(m[1])],
  [`(?:dead |very )?(?:middle|cent(?:er|re))`, () => 'centre'],
  ['(?:whole|entire|full) (?:screen|monitor|display|thing)', () => 'max'],
];
const FULL = /(?<![\w'])(?:(?:in|to|as|at|go|and|so it's|so it is) )*(?:full[ -]?screen(?:ed)?|maximi[sz]ed|full[ -]size[d]?|(?:as )?(?:big|large) as (?:possible|it (?:goes|gets|can)|you can)|to (?:the )?(?:max|maximum size))(?: (?:mode|size))?(?![\w'])/i;
const SPOT_RE = SPOTS.map(([source, make]) => [new RegExp(`(?<![\\w'])${TO}${source}${OF}(?![\\w'])`, 'i'), make]);
// Every one of those patterns holds one of these words. Most sentences hold none, and are not held against each of them.
const SOME_MONITOR = /monit|scre|display|one|mouse|curs|courser|pointer|arrow|where|laptop|notebook|tv|television|telly|projector|main|mane|primary/i;
const SOME_SPOT = /left|right|top|upper|bottom|lower|middle|cent|whole|entire|full/i;
// "Snap left" has no "to".
const SPOT_BARE = SPOTS.map(([source, make]) => [new RegExp(`(?<=^|[\\s,])${source}${OF}(?=$|\\s*[,{])`, 'i'), make]);

/**
 * Takes the places out of a sentence: "put Chrome {s0} {m0}" is left of "put Chrome on the left of my main monitor".
 * @returns { text, monitors: [ref], spots: [name] }
 */
function takeOut(sentence, names = []) {
  const monitors = [], spots = [];
  let text = ` ${sentence} `.replace(/\b(?:fill(?:ing)?|cover(?:ing)?|(?:take|takes|taking) up) (?:up )?(?:the whole of |all of |the entire |the whole )?(?=(?:my|the) [\w -]{2,20}(?:monitor|screen|display|one)\b(?<!(?:whole|entire|full) \w+))/i, 'full screen on ');
  const put = (re, fn) => {
    for (let m; (m = re.exec(text)); ) text = `${text.slice(0, m.index)} ${fn(m)} ${text.slice(m.index + m[0].length)}`;
  };
  const mon = (ref) => `{m${monitors.push(ref) - 1}}`, spot = (s) => `{s${spots.push(s) - 1}}`;
  for (const n of names) put(new RegExp(`(?<![\\w'])${PRE}(?:the |my )?${escaped(n)}(?: ${ONE})?(?![\\w'])`, 'i'), () => mon({ by: 'name', name: n }));
  // "The left side of the left screen": the side is no monitor, though it stands before one.
  if (SOME_MONITOR.test(text)) for (const [re, make] of THERE) put(re, (m) => mon(make(m)));
  put(HERE, () => mon({ by: 'cursor' }));
  put(FULL, () => spot('max'));
  if (SOME_SPOT.test(text)) for (const [re, make] of SPOT_RE) put(re, (m) => spot(make(m)));
  if (/^\s*(?:snap|dock|pin|tile)\b/i.test(text) || /\}/.test(text)) for (const [re, make] of SPOT_BARE) put(re, (m) => spot(make(m)));
  return { text: text.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim(), monitors, spots };
}

/** For the model's short way of saying it: "left half, main", "2", "top right on the left monitor". @returns { to, spot } or null when a part of it means nothing */
function placeOf(text, names = []) {
  const out = {};
  for (const part of text.split(/\s*,\s*|\s+(?:on|of|at)\s+(?=(?:the |my )?(?:main|left|right|monitor|screen|other|top|bottom|\d|cursor|here|middle|laptop|tv)\b)/i).map((s) => s.trim()).filter(Boolean)) {
    const p = part.replace(/^(?:on|to|at|in|of|onto) /i, ''), n = /^(?:monitor |screen )?#?(\d)$/i.exec(p);
    const word = p.toLowerCase().replace(/^(?:the|my) /, '');
    if (n) out.to = { by: 'number', n: Number(n[1]) };
    else if (/^(?:cursor|here|mouse|pointer)$/.test(word)) out.to = { by: 'cursor' };
    else if (/^(?:max|maximi[sz]ed?|full|full ?screen)$/.test(word)) out.spot = 'max';
    else {
      const ref = monitorIn(p, names), sure = ref && (ref.by === 'name' || /\b(?:monitor|screen|display|one)\b/i.test(p));
      const { spots, text: rest } = takeOut(`put {x} to the ${word}`), spot = /^put \{x\} \{s0\}$/.test(rest) && spots.length === 1 ? spots[0] : null;
      const bare = kindOf(word);
      if (sure) out.to = ref;
      else if (spot && !(out.spot && ['left', 'right', 'top', 'bottom'].includes(word))) out.spot = spot;
      else if (ref) out.to = ref;
      else if (bare) out.to = { by: bare };
      else return null;
    }
  }
  return out.to || out.spot ? out : null;
}

module.exports = { monitorIn, takeOut, placeOf, kindOf, RESERVED, ADJ, N, ONE, MOUSE };
