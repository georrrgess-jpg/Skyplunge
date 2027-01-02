'use strict';
// What people say about Bob himself, understood on this PC: “go dark”, “bigger text and a slower voice”, “are you set to ask
// before sending?”, “where do I change your voice?”, “put it back”. The names, choices and values come from ./catalogue.js;
// here is only how sentences about them are built. Nothing is changed here: ../parts/self.js does that.
//
// A wish is only taken when every word of it is accounted for. “Make your voice slower for the kids’ video” has words left
// over, so it goes to the model, which can ask or do more.
const { remembered, later, sieve } = require('../later');
const { Opened } = require('../opening');
const { unwrapped } = require('../plainer');
const { straight } = require('../language');
const { catalogue } = require('./catalogue');
const { lookFor } = require('./looks');
const { pageFor } = require('./pages');

const re = (s) => new Opened(`^(?:${s})$`, 'i');
const NUMBERS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, half: 0.5 };
const DEG = '(?:just )?(?:(?:a |the |one )?(?:(?:little|tiny|wee|small) )?(?:bit|touch|tad|notch|smidge|step|shade)(?: more)?|a little|slightly|somewhat|much|(?:quite )?a (?:whole )?lot|lots|way|far|even|still|really|very|quite|considerably|a good deal|so much|so|as far as (?:it|you) (?:goes|go|can)|all the way|right)';
const degrees = new RegExp(`(?<![\\w'])${DEG}(?![\\w'])`, 'gi');
const MUCH = /\b(?:much|lots?|way|far|very|really|quite|considerably|good deal)\b/i, BIT = /\b(?:bit|touch|tad|notch|smidge|little|slightly|somewhat|step|shade)\b/i, MOST = /\ball the way\b|\bas far as\b/i;
const VERB = "(?:set|change|switch|turn|make|put|move|bring|use|using|get|have|keep|go|be|become|look|show|give me|give|pick|choose|take|select|try(?: out)?|do|with|let|apply|i(?:'d)? (?:want|need|like|prefer)(?: to have| you to(?: be| have| use)?)?|i would like|i'd rather have|let me have|let's have|let's go with|wear|speak|talk|read|write|answer|work|start|begin|let me see|paint|dye|colou?r)";
const FILL = "(?:to|into|in|at|as|for|a|an|the|be|is|it|some|please|again|back to|of|only|by|onto|and|with|one|ones|more of|from now on|now|today|always|mode|size|instead)";
const lead = new RegExp(`^${VERB}(?![\\w'])\\s*`, 'i'), fillFirst = new RegExp(`^${FILL}(?![\\w'])\\s*`, 'i'), fillLast = new RegExp(`\\s*(?<![\\w'])${FILL}$`, 'i');
const OFF = re("off|out|disabled?|deactivated?|remove|drop|hide|hidden|kill|stop|quit|no|not|no more|never|don't|do not|without|lose|skip|cancel|get rid|cut|mute|silence|none|forget"), ON = re('on|enabled?|activated?|start|yes|active|unhide|bring back|back|back on|i want|add|allow|resume');
const USUAL = re('(?:back )?(?:to )?(?:(?:your|the|its|my) )?(?:normal|usual|default|standard|regular|original|factory)(?: (?:one|size|way|colou?r|speed|setting|place|look|self|state|value))?|reset|as (?:it|you) (?:was|were)(?: (?:before|at first|originally))?');
const HIGHER = re('up|higher|increased?|raised?|more|greater|stronger|longer|most|maximum|max|full'), LOWER = re('down|lower|decreased?|reduced?|less|fewer|weaker|shorter|least|minimum|min');
const ENDS = /\b(?:most|maximum|max|full|least|minimum|min)\b|\w+est\b/i;

const clean = (s) => s.replace(/\s+/g, ' ').trim();
/** A sentence down to what is meant, in small letters. */
const flat = remembered((text) => clean(unwrapped(straight(String(text))).toLowerCase().replace(/[“”"]/g, '').replace(/([.!?…])+$/, '').replace(/^(?:hey |ok(?:ay)? )?bob\b[,\s]+(?!'s)(?=\S)/, '')));

const said = new Map(); // a setting's name as it is looked for in a sentence, made once
function namesOf(e) {
  // Sentences come here in small letters, see flat(). Looking for both kinds takes several times as long, and there are hundreds.
  if (!said.has(e.key)) said.set(e.key, new RegExp(`(?<![\\w'])(?:(your(?: own)?|bob's) |(?:the|a|an|my|any|all|some|those|these|that) )?(${e.say})(?: (?:settings?|options?))?(?![\\w'])`, /[A-Z]/.test(e.say.replace(/\\./g, '')) ? 'gi' : 'g'));
  const r = said.get(e.key);
  r.lastIndex = 0;
  return r;
}
/** Most sentences name none of them, and are not held against each. */
const ANY = later(() => new RegExp(`(?<![\\w'])(?:${catalogue().list.map((e) => e.say).join('|')})(?![\\w'])`, 'i'));
const namesAny = remembered((s) => ANY().test(s));
/** Each place where a sentence names this setting. @returns [{ rest, owned, long }]: the sentence without the name */
function named(e, s) {
  if (!namesAny(s)) return [];
  if (!seen.has(s)) (seen.size >= 24 && seen.clear(), seen.set(s, new Map()));
  const there = seen.get(s);
  if (!there.has(e)) there.set(e, places(e, s));
  return there.get(e);
}
const seen = new Map(); // the same few words are gone through several times, once for each way to mean them
function places(e, s) {
  const out = [];
  for (const m of s.matchAll(namesOf(e))) {
    if (!m[2]) continue;
    const self = /^(?:yourself|you|self)$|\byour\b/.test(m[2]);
    let rest = clean(`${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`);
    // “Rows for the shortcuts on your start page”
    const there = e.kit && / ?\b(?:on|for|in) (?:your|the) (?:start|home)(?: page| screen)?\b/.exec(rest);
    if (there) rest = clean(rest.replace(there[0], ''));
    // “Use your natural voice”: whose it is stands before the value.
    const whose = /(?<![\w'])(?:your(?: own)?|bob's) (?=\S)/.exec(rest);
    if (whose) rest = clean(rest.replace(whose[0], ''));
    out.push({ rest, owned: !!there || self || !!whose || !!m[1] || e.own === true || !!(e.own && e.own.test(m[2])), long: m[2].length, name: m[2] });
  }
  return out;
}

/** “120 percent”, “two dollars”, “5 minutes” @returns { n, unit } */
function number(w) {
  const m = /^(?:\$ ?)?(\d+(?:[.,]\d+)?|[a-z]+)(?: ?(%|percent|per cent|dollars?|bucks?|cents?|pixels?|px|points?|minutes?|mins?|days?|x|times))?(?: (?:a day|per day|each day|daily|tall|high))?$/i.exec(w);
  if (!m) return null;
  const n = /^\d/.test(m[1]) ? Number(m[1].replace(',', '.')) : NUMBERS[m[1].toLowerCase()];
  return n === undefined || Number.isNaN(n) ? null : { n, unit: (m[2] || (w.startsWith('$') ? '$' : '')).toLowerCase() };
}
const within = (e, v) => (e.max === undefined ? v : Math.min(e.max, Math.max(e.min, v)));
function amount(e, { n, unit }) {
  if (e.kind === 'switch') return undefined;
  if (e.money) return /^cent/.test(unit) ? within(e, n / 100) : /^(?:\$|dollar|buck|)/.test(unit) && !/^(?:%|percent|per cent|pixel|px|minute|min|day|x|times|point)/.test(unit) ? (e.more[0] && n === 0 ? 0 : within(e, n)) : undefined;
  if (e.kind === 'one') return e.values.find((x) => x.v === n)?.v;
  if (e.key === 'doze') return /^(?:|minutes?|mins?)$/.test(unit) ? e.steps.filter(Boolean).reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)) : undefined;
  if (e.max <= 2) return /%|cent/.test(unit) || n > 3 ? within(e, Math.round(e.usualIs * n) / 100) : /x|times/.test(unit) ? within(e, Math.round(e.usualIs * n * 100) / 100) : within(e, n);
  if (e.unit !== 'pixels' && e.max > 100 && n < 50) return undefined; // “size 12” is that of a letter
  return /^(?:|%|percent|per cent|pixels?|px|points?)$/.test(unit) ? within(e, n) : undefined;
}

/** What is left of a sentence without the name of the setting: which value is meant. @returns { to } | { by, deg } | null */
function value(e, rest, name = '') {
  if (e.kind === 'hand') return null;
  let w = rest.toLowerCase();
  const up = e.up && re(`(?:more )?(?:${e.up})`), down = e.down && re(`(?:${e.down})|less (?:${e.up || 'x'})`);
  const steps = e.kind === 'number' || !!e.order, any = !e.plainly || e.plainly.test(name);
  const way = (x) => (up?.test(x) || (any && HIGHER.test(x)) ? 1 : down?.test(x) || (any && LOWER.test(x)) ? -1 : 0);
  if (steps) {
    // “Your text is too small”, “your voice isn't loud enough”
    const wrong = new RegExp(`^(?:is|are|was|looks?|sounds?|seems?)(n't| not)? (?:${DEG} )*(too |so )?(.+?)( enough)?(?: (?:for me|to (?:read|hear|see|follow)))?$`).exec(w);
    const dir = wrong && (wrong[2] || wrong[4]) && (way(wrong[3]) || (any && (/^(?:high|long)$/.test(wrong[3]) ? 1 : /^(?:low|short)$/.test(wrong[3]) ? -1 : 0)));
    if (dir) return { by: wrong[1] ? dir : -dir, deg: '' };
    // “20 percent faster”, “twice as fast”, “double”
    const part = /^(?:(?:make|set|turn) )?(\S+) ?(?:%|percent|per cent) (\S+)$/.exec(w), n = part && number(part[1]), side = part && way(part[2]);
    if (n && side && e.max <= 200) return { by: side, times: 1 + (side * n.n) / 100 };
    const twice = /^(?:make |set |go )?(double|twice(?: as \S+)?|halve|half(?: (?:as \S+|the))?)$/.exec(w);
    if (twice && e.kind === 'number') return { by: /^(?:double|twice)/.test(twice[1]) ? 1 : -1, times: /^(?:double|twice)/.test(twice[1]) ? 2 : 0.5 };
  }
  const by = /(?:^| )by (.+)$/.exec(w);
  let deg = '';
  const ways = [];
  const look = (x) => x && !ways.includes(x) && ways.push(x);
  look(w);
  // “turn ... off”, “don't use ...”: the verb is the value.
  w = clean(w.replace(/^(?:turn|switch|put|set) (?:(?:it )?)(on|off|up|down)\b/, '$1').replace(/^(?:don't|do not|never|stop|quit|no longer|no more|no|without)(?: (?:us(?:e|ing)|show(?:ing)?|hav(?:e|ing)|mak(?:e|ing)|do(?:ing)?|giv(?:e|ing)(?: me)?|put(?:ting)?|with|need|want))?\b/, 'off')
    .replace(/^(?:i )?(?:don't|do not) (?:want|need|like)\b/, 'off').replace(/^get rid of\b/, 'off'));
  look(w);
  w = w.replace(/^(?:raise|lower|increase|decrease|reduce|cut|limit|bump)(?: up| down)? (?=to\b|at\b)/, '');
  if (degrees.test(w)) {
    degrees.lastIndex = 0;
    const words = (w.match(degrees) || []).join(' ');
    deg = MOST.test(words) ? 'most' : BIT.test(words) ? 'bit' : MUCH.test(words) ? 'much' : '';
    const bare = clean(w.replace(degrees, ' '));
    look(bare);
    if (!bare) return null;
    w = bare;
  }
  degrees.lastIndex = 0;
  for (let was = ''; was !== w;) {
    was = w;
    w = clean(w.replace(lead, ''));
    look(w);
    for (let same = ''; same !== w;) look((same = w, (w = clean(w.replace(fillFirst, '').replace(fillLast, '')))));
  }
  if (e.verbs) look(clean(w.replace(new RegExp(`\\b(?:${e.verbs})\\b`, 'gi'), ' ')));
  if (e.verbs) look(clean((ways.at(-1) || '').replace(fillFirst, '').replace(fillLast, '')));

  if (by && e.kind === 'number') {
    const n = number(clean(by[1])), dir = way(clean(rest.replace(by[0], '').replace(lead, ''))) || way(clean(rest.replace(by[0], '')));
    if (n && dir) return /%|per/.test(n.unit) ? { by: dir, times: 1 + (dir * n.n) / 100 } : { by: dir, exactly: /^cent/.test(n.unit) ? n.n / 100 : n.n };
  }
  for (const x of ways) {
    const v = e.values.find((c) => c.say.test(x));
    if (v) return { to: v.v };
    for (const [k, more] of Object.entries(e.more)) if (e.kind === 'number' && re(more).test(x)) return { to: Number(k) };
  }
  for (const x of ways) if (USUAL.test(x)) return { to: e.usual, usual: true };
  if (steps) for (const x of ways) {
    const dir = way(x);
    if (dir) return { by: dir, deg: deg === 'most' || ENDS.test(x) ? 'most' : deg };
  }
  if (steps || e.kind === 'one') for (const x of ways) {
    const n = number(x), to = n && amount(e, n);
    if (to !== undefined && to !== null) return { to };
  }
  if (e.kind === 'switch') for (const x of ways) {
    if (e.off && re(e.off).test(x)) return { to: false };
    if (e.on && re(e.on).test(x)) return { to: true };
    if (OFF.test(x)) return { to: false };
    if (ON.test(x)) return { to: true };
  }
  return null;
}

const QUESTION = /^(?:what|what's|which|how|are|is|does|did|has|am i|where|where's|when|why|who|(?:do|will|would|can|could|have|may|should) (?:you|i|we|your|the)|tell me(?! what you(?:'re| are)? (?:do|doing)\b.* (?:again|always|now on)$)|remember (?:when|that))\b/;
const LOOKING = new Set(['accent', 'look', 'window', 'windowColor', 'scene', 'frame', 'marker', 'pointer']);
const SWITCHED = /^(?:use|show|have|with|i (?:want|need)|give me|keep|do)$/; // “use captions”: on, though no word says so
const ORDERS = /^(?:listen|start|launch|run|search|look|keep|go on|carry on|share|split|describe|offer|learn|remind|read|remember|show|mark|flash|wake|answer|react|light)\b(?!ing)/; // “start with Windows”: the name is the order
/** On, where only the name and the like of “use” is said. */
const plainly = (e, n) => e.kind === 'switch' && (SWITCHED.test(n.rest) || (!n.rest && e.plain && ORDERS.test(n.name))) ? { to: true } : null;

/** Which of several fits best: one whose own name it is before one that shares it, and the longer name. */
const rank = (e, n) => (n.rest ? 0 : -200) + (e.named ? 100 : 0) - n.long;

const HOLDS = new Set(['memory', 'keepUndo', 'learning', 'rewind']); // what these have gathered is more than a setting
const WANTS = later(() => catalogue().list.flatMap((e) => e.wants.map(([re, v]) => [e, v, re]))), wanting = later(() => sieve(WANTS().map(([, , re]) => re)));
/** One wish for one setting. @param loose in a list: “dark mode, bigger text” need not say each time whose @returns { e, to } | { e, by, deg } or null */
function wish(s, { loose = false } = {}) {
  if (QUESTION.test(s)) return null;
  const { list } = catalogue();
  const wanted = wanting()(s).next().value;
  if (wanted) {
    const [e, v] = WANTS()[wanted[0]];
    return v === '+' || v === '-' ? { e, by: v === '+' ? 1 : -1, deg: '', sole: true } : { e, to: v, sole: true };
  }
  // “Go dark”, “turn blue”, “make yourself purple”
  const bare = /^(\w+)(?: (?:yourself|bob))? (.+)$/.exec(s), whose = /^\w+ (?:yourself|bob) /.test(s);
  if (bare) for (const e of list) {
    if (!e.bare || !(e.bare.test(bare[1]) || (whose && /^(?:make|turn|paint|colou?r|dye|dress|get|set)$/.test(bare[1])))) continue;
    const w = clean(bare[2].replace(degrees, ' ').replace(/^(?:in|all|to|into|a|an) /, ''));
    degrees.lastIndex = 0;
    const v = e.values.find((x) => x.say.test(w) || x.say.test(w.replace(/ (?:mode|theme|colou?r|look|again|instead|one)$/, '')));
    if (v && (e.key !== 'units' || /^(?:use|switch|show|tell)$/.test(bare[1]))) return { e, to: v.v, sole: whose || e.key !== 'units' };
  }
  // “Use a green colour”
  const colour = /^(?:use|pick|choose|take|go with|switch to|change to|wear) (?:a |an |the )?(.+?) colou?rs?$/.exec(s), dyed = colour && list[0].values.find((x) => x.say.test(clean(colour[1].replace(degrees, ' '))));
  degrees.lastIndex = 0;
  if (dyed) return { e: list[0], to: dyed.v, sole: true, colour: true };
  const found = [];
  for (const e of list) for (const n of named(e, s)) {
    // “Rewind to the start” is for a film, and “mute the sounds” for the PC.
    if ((e.key === 'rewind' && /^rewind (?!on\b|off\b)/.test(s)) || (e.key === 'sounds' && /^mute\b/.test(s) && !/\byour\b/.test(s))) continue;
    if (!n.owned && (!loose || e.elsewhere?.test(n.name))) continue;
    const v = value(e, n.rest, n.name) || plainly(e, n);
    // “Reset your memory” may mean all that is in it, which this does not do.
    if (v?.usual && HOLDS.has(e.key) && /^(?:reset|restore|clear|empty)\b/.test(s)) continue;
    if (v) found.push({ e, ...v, sole: n.owned, rank: rank(e, n) });
  }
  found.sort((a, b) => a.rank - b.rank);
  return found[0] || null;
}

// --- where it is in his window, and what it is at -------------------------------------------------------------
const WHERE = re("(?:where|how) (?:do|can|could|would|should|may|might) (?:i|we|you) (?:go to )?(?:change|set(?: up)?|find|turn (?:on|off)|switch(?: (?:on|off))?|adjust|edit|pick|choose|see|get to|put(?: in)?|enter|type(?: in)?|paste|control|look at|make|alter|configure|manage|read|have)(?: the settings? (?:for|of))? (.+?)(?: (?:on|off|bigger|smaller|louder|quieter|slower|faster))?|(?:where(?:'s| is| are)|show me|open|take me to|go to|bring up|find|point (?:me )?(?:to|at)) (?:the |your )?(?:settings?|switch|option|options|control|controls|slider|place|page) (?:for|of|to change|where i (?:can )?change) (.+)|where(?:'s| is| are) (.+?)(?: (?:settings?|options?|switch|control))?|(?:show me|open|take me to|go to|bring up) (.+?) (?:settings?|options?|switch|control|slider)");
const ALTER = re("(?:change|adjust|alter|edit|set(?: up)?|choose|pick|customi[sz]e|configure|let me (?:change|pick|choose|set)|i (?:want|need|would like|'d like) to (?:change|pick|choose|set)|let's change|give (?:yourself|you)) (?:(?:a |an )?(?:new|another|different|other) )?(.+)|(?:i (?:want|need)|use|get|pick|choose|try|wear|have) (?:a |an )?(?:new|another|different) (.+)");
const ASKS = /^(?:what|which|how|are|is|do|does|did|will|would|have|has|can|tell me|am i|say)\b/;
const ASK_FILL = /\b(?:what's|what're|what|which|how's|how|are|is|do|does|will|would|have|has|can|tell me|kind of|sort of|you|your|bob|he|set to|set|to|at|on|in|a|an|the|of|right now|now|at the moment|currently|just now|these days|today|like|using|use|have|got|there|it|much|big|large|loud|long|fast|many|or not|or|and|as|with|for me|for|i|me|my|if|whether|present|current|running|working|be|value|when you work|when you answer|still|first|always)\b/gi;

const like = (x) => x.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"?.]/g, '').replace(/\bi am\b/g, 'you are').replace(/\bmy\b/g, 'your').replace(/\bi\b/g, 'you').replace(/^(?:the|your|a|an) /, '').replace(/ (?:that|which) /g, ' ').trim();
const calls = later(() => catalogue().list.map((e) => [e, [like(e.name), like(e.is)]]));
/** The setting that a few words name, without a value. */
function which(words, { loose = true } = {}) {
  const s = clean(words.replace(/^(?:the|a|an) /, '')), found = [];
  for (const e of catalogue().list) for (const n of named(e, s)) if (!n.rest && (n.owned || loose)) found.push({ e, rank: rank(e, n) - (n.owned ? 10 : 0) });
  found.sort((a, b) => a.rank - b.rank);
  if (found.length) return found[0].e;
  // What the page or he himself calls it, word for word: “Think ahead”, “Offer to type live”.
  const said = like(s);
  return calls().find(([, names]) => names.includes(said))?.[0] || null;
}

/** “Are you set to ask before sending?”, “what's your voice speed?”, “how large is your text?” */
function asked(s) {
  // “Are there any updates?” wants to know that, not whether he looks for them.
  // “What is a rewind?” wants to know what that is.
  if (!ASKS.test(s) || /^(?:are|is) there\b/.test(s) || /^what(?:'s| is| are) an? /.test(s) || /^how (?:much|many) (?:space|files|storage)\b/.test(s)) return null;
  // "How much is he asking?" is about the plumber.
  if (/\b(?:he|she|they)\b/.test(s) && !/\b(?:you(?:rs?|'re|'ve)?|bob)\b/.test(s)) return null;
  for (const e of catalogue().list) if (e.asks?.test(s)) return { do: 'ask', e, yes: !/^(?:what|which|how)\b/.test(s), flip: /\bwithout (?:asking|my permission|a yes|checking)\b/.test(s) };
  const t = s.replace(/\b(?:set|configured) (?:up )?(?:so (?:that )?you|to)\b/, 'set to'), found = [];
  const yes = /^(?:are|is|do|does|will|would|have|can|am)\b/.test(t);
  for (const e of catalogue().list) for (const n of named(e, t)) {
    // “How big are you?” is about his size, “which one are you?” is not about a setting.
    if (!n.owned && !(e.key !== 'units' && /\byou(?:r|rs)?\b/.test(n.rest))) continue;
    const left = clean(n.rest.replace(ASK_FILL, ' ').replace(/colou?rs?/, (w) => (/^#/.test(e.values.at(-1)?.v) ? ' ' : w)));
    if (!left) { found.push({ e, rank: rank(e, n) }); continue; }
    const v = value(e, left, n.name);
    if (v && 'to' in v) found.push({ e, is: v.to, rank: rank(e, n) - 5 });
  }
  found.sort((a, b) => a.rank - b.rank);
  // “Is it dark or light”, “are you in dark mode”: his look by its values alone.
  if (!found.length && yes) {
    const w = clean(t.replace(/^(?:are|is) (?:you|bob)\b/, '').replace(/^ ?(?:in|on) /, ''));
    for (const k of ['look', 'accent']) {
      const e = catalogue().by.get(k), v = /^(?:are|is) (?:you|bob)\b/.test(t) && e.values.find((x) => x.say.test(w.replace(/ mode$/, '')));
      if (v) return { do: 'ask', e, is: v.v, yes: true };
    }
  }
  return found.length ? { do: 'ask', e: found[0].e, ...('is' in found[0] && { is: found[0].is }), yes } : null;
}

const THERE = /^(?:(?:show me|and|so|tell me) )?where (?:is that|that is|it is|is it|(?:do|can|could|would) (?:i|we) (?:change|find|set|see|turn|switch|adjust) (?:it|that|this))(?: (?:on|off|back|again|setting|in your settings|myself|later))?$/;
const LIST = re("(?:what(?:'s| is| are)|which|show me|list|tell me|read(?: me)?|go through|give me|let me (?:see|hear)) (?:all )?(?:your|the|bob's) (?:current |present |own |other )?(?:settings?|preferences|options|configuration)(?: (?:right now|now|at the moment|at|currently|like|set to|do you have|are there))?|(?:what|which) (?:settings|options|preferences|things) (?:do you have|can i (?:change|set)|are there|have you got)(?: (?:about|on|with|for) you)?|what can (?:i|be) (?:change|changed|set|adjust)(?: (?:about|on|with|for|in) (?:you|bob))?|how are you (?:set(?: up)?|configured)(?: (?:right now|now|at the moment))?|how(?:'ve| have) i (?:set|got) you(?: (?:up|set up))?|all your settings");
const MENU = re("(?:open|show(?: me)?|go to|take me to|bring up) (?:all )?your (?:main )?(?:menu|pages|sidebar|list of pages)|(?:what|which) (?:pages|sections|screens|parts) (?:do you have|are there(?: in (?:you|bob|your window))?|have you got|can (?:i|you) open)|what(?:'s| is)(?: all)? (?:in|on) your (?:menu|sidebar|window)|what can (?:i|you) open in (?:your (?:menu|window)|you|bob)");
const MINE = re("(?:what|which) (?:(?:settings|things|options) )?(?:have|did|'ve) (?:i|we) (?:change|changed|set|adjusted)(?: (?:about|on|with|in|for) (?:you|bob|your settings))?|what(?:'s| is) (?:different|not (?:as )?usual)(?: (?:about|with) you)?(?: (?:from usual|from the start|than usual))?|what (?:settings )?(?:are|is) (?:changed|not usual|not default)");
const CHANGED = re("what(?:'d| did|'ve| have)? you (?:just |last |recently )?(?:change|changed|do to yourself|done to yourself)(?: (?:just now|now|just then|there|about yourself|about you|on yourself|in your settings|today|lately|recently))?|what (?:just )?changed(?: (?:just now|there))?|what(?:'s| is) (?:new|different)(?: about you)? now|how did (?:it|you) look (?:before|like before)|what was (?:it|that|your (?:colou?r|look|text|voice)) (?:before|like before)");
const UNDO = re("(?:no,? |ok(?:ay)?,? )?(?:undo|revert|take back|reverse)(?: (?:it|that|this|them|(?:every ?thing|all)(?: (?:of )?(?:it|that|them|those|(?:the|those|these|your) changes|(?:that )?you (?:just )?(?:did|changed)))?|(?:the |that |this )?(?:last )?(?:one|change|setting)|your last change|what you (?:just )?(?:did|changed)|the (?:last )?changes?))?(?: again)?|(?:no,? )?(?:put|change|turn|set|switch|bring) (?:it|that|this|them|everything|things|yourself|those) back(?: (?:again|(?:to )?(?:how|the way|what|as|like) (?:it|they|you|that|things) (?:was|were|looked)(?: before)?|to before|to normal|please))*|(?:go |change |switch )?back to (?:before|the way (?:it|you|things) (?:was|were)|how (?:it|you|things) (?:was|were|looked))(?: before)?|(?:i|we) (?:liked|preferred) (?:it|you|that) (?:better |more )?(?:before|the way (?:it|you) (?:was|were)|as (?:it|you) (?:was|were))(?: better| more)?|(?:it|you|that) (?:was|were|looked) (?:better|nicer|fine) before|i (?:don't|do not) like (?:it|that|this)(?: (?:at all|so much|like that|like this))?|the way (?:it|you) (?:was|were)(?: before)?|as (?:it|you) (?:was|were)(?: before)?|like before");
const UNDO_ONE = re("(?:undo|revert|take back|reverse) (?:the |your )?(?:change (?:to|of|in) )?(.+?)(?: change)?|(?:put|change|turn|set|switch|bring) (.+?) back(?: (?:again|(?:to )?(?:how|the way|what|as|like) (?:it|they|you|that) (?:was|were)(?: before)?|to before))*|go back to (?:the |your )?(?:old|previous|last|other) (.+)|(?:use |i want |give me |i (?:liked?|preferred|prefer) )?(?:the |your )?(?:old|previous|last) (.+?)(?: (?:back|again|better|more))?");
const REDO = re("redo(?: (?:it|that|this|the change))?|(?:no,? )?(?:do it again|change it again|put it on again|(?:it|that|this) was better|i (?:do )?(?:liked?|prefer) (?:it|that)(?: better)? after all)");
const RESET_LOOK = re("(?:reset|restore|clear) (?:your |the |bob's )?(?:whole )?(?:look|appearance|style|looks|design|interface|theme|colou?rs? and (?:look|style)|personali[sz]ation|(?:look|appearance) settings)(?: (?:to (?:normal|default|(?:the|your) (?:usual|default|original)(?: one| look)?|how it was at first)))?|(?:go |put yourself |change )?back to (?:your |the )?(?:normal|usual|original|default|standard|first|old) (?:look|appearance|style|looks|self|design|bob)|look (?:normal|usual|like yourself|like bob|as usual|like you used to)(?: again)?|be yourself again|(?:your |the )?(?:normal|usual|default|original) look(?: again)?|(?:forget|drop|undo) (?:all )?(?:the |your )?(?:look|personali[sz]ation|styling|style changes)");
const RESET_ALL = re("(?:reset|restore) (?:yourself|bob|all(?: of)?(?: your)? settings|(?:all )?your settings|every ?thing(?: about (?:you|yourself))?|(?:the )?(?:factory|default) settings|your defaults|(?:yourself|your settings|bob) to (?:(?:the )?(?:factory|default)(?: settings| state)?|defaults?|normal))(?: to (?:(?:the )?(?:factory|default)(?: settings)?|defaults?|normal|usual))?|factory reset(?: yourself| bob)?|(?:put|set|change) (?:all(?: of)? your settings|every setting|everything) (?:back )?to (?:the )?(?:default|usual|normal|standard)(?: settings)?");
const RESET_ONE = re("(?:reset|restore) (.+?)(?: (?:to )?(?:(?:the |its |your )?(?:normal|default|usual|standard|original)(?: (?:one|value|setting))?))?|back to (?:your |the )?(?:normal|usual|default|standard|regular|original) (.+)");
const EXPLAIN = re("what does (.+?) (?:do|mean|change|stand for)(?: exactly)?|what(?:'s| is| are) (.+?) (?:for|good for|about)|explain (?:your |the )?(.+?)(?: (?:setting|option))?(?: to me)?|what happens (?:when|if) i (?:turn (?:on|off)|change|switch(?: (?:on|off))?|use) (.+)");

const MONITOR = re("(?:make|let|have|keep|leave) (yourself|bob|your(?: tool)?bar|your bar|the bar) (?:stay |sit |live |stand |be |go |appear )?(?:on|at|in) (?:the |my |your )?(.+?) (?:monitor|screen|display)(?: (?:from now on|always))?|(?:stay|live) (?:on|at) (?:the |my |your )?(.+?) (?:monitor|screen|display)(?: (?:from now on|always))?|(?:move|go|jump|switch|hop|come|slide|shift|put|bring|send|show)(?: (yourself|bob|your(?: tool)?bar|your bar|the bar))?(?: over| back)? (?:to|on|onto|in) (?:the |my |your )?(.+?) (?:monitor|screen|display)(?: (?:instead|over there|please))?|(?:come|move|go|bring yourself) (?:over )?(?:here|over here|to (?:me|where i am|this (?:monitor|screen|display)))");
const PIN = re("(?:pin|add|put) (?:a shortcut (?:to|for) )?(.+?) (?:to|on|onto) (?:your|bob's) (?:start|home|first)(?: page| screen)?|(?:pin|add) (.+?) (?:to|in) your (?:shortcuts|favou?rites|pins)|(?:unpin|remove|take|delete) (.+?) (?:from|off) (?:your|bob's) (?:start|home|first|shortcuts|favou?rites|pins)(?: page| screen)?");

const MORE = re(`(?:no,? |ok(?:ay)?,? |and )?(?:(?:${DEG}|make it|go|and|now|that's|it's|that is|it is|this is|still|too|not|enough|again|please) )*(more|further|again|less|bigger|larger|smaller|louder|quieter|softer|faster|quicker|slower|higher|lower|longer|shorter|too much|too little|too (?:big|large|small|loud|quiet|soft|fast|slow|high|low|long|short)|not enough|that's too much|the other way)(?: (?:please|again|still|now|than that|for me))*`);
const SIZE = /^(?:too )?(?:big|bigger|large|larger|small|smaller|loud|louder|quiet|quieter|soft|softer|fast|faster|quicker|slow|slower|long|longer|short|shorter)$/;
/** Whether this word goes with that setting: “too loud” with his voice, and not with his text. */
const sized = (e, word) => SIZE.test(word || '') && [e.up, e.down].some((w) => w && re(w).test(word.replace(/^too /, '')));
const LESS_WORDS = /^(?:less|smaller|quieter|softer|slower|lower|shorter|too much|that's too much|too (?:big|large|loud|fast|high|long)|the other way)$/;

const BACK = re('(?:go|step|take me|move|switch)? ?back(?: (?:a page|one page|to the (?:last|previous) (?:page|one)|one|again))?|(?:the )?(?:previous|last) page|(?:back )?to where (?:i|we) (?:was|were)');
const FORTH = re('(?:go |step )?forward(?: (?:a page|one page|again))?|(?:the )?next page');
const CLOSE = re("(?:close|hide|shut|get rid of|dismiss)(?: down)? (?:your|bob's|the bob|bob|this) ?(window|page|settings?|settings (?:window|page)|panel|menu|app)?(?: (?:again|now))?|(?:close|hide) (?:the )?(?:settings|personali[sz]e)(?: (?:page|window))?");

const BEING = /^(make yourself) ((?:(?:a (?:bit|little)|much|way|far|more) )?\w+)$/;
/** A sentence cut into wishes of their own: at commas and “and”, with the verb of the one before where a part has none. */
function several(s) {
  const bits = s.replace(/^(?:be|get|become) (?=[\w ]+(?:,| and ))/, 'make yourself ').split(/\s*(?:,|;|\.(?=\s))\s*(?:and |then |also |plus )*|\s+(?:and(?: also| then)?|then|plus|also|as well as)\s+/).map(clean).filter(Boolean);
  if (bits.length < 2 || bits.length > 8) return null;
  const out = [];
  let verb = '', about = ''; // “your voice is too fast and too quiet”: of whom it is said, for the second half
  for (let i = 0; i < bits.length;) {
    let got = null, used = 0;
    // “Be bigger, darker and slower”: said of him, so that each word is one wish, and how fast or loud he is means his voice
    const being = BEING.exec(bits[i])?.[1] || (i && bits[i].split(' ').length < 4 && BEING.test(`${verb} x`) ? verb : '');
    for (let n = Math.min(3, bits.length - i); n >= 1 && !got; n--) {
      const part = bits.slice(i, i + n).join(' and ');
      if (n > 1 && !wish(part, { loose: true })) continue;
      got = wish(part, { loose: true }) || (verb && wish(`${verb} ${part}`, { loose: true })) || (about && /^(?:still )?(?:a (?:bit|little) |much |way |far )?too /.test(part) && wish(`${about} ${part}`, { loose: true }));
      used = n;
    }
    if (!got && being) (got = wish(`talk ${bits[i].replace(BEING, '$2')}`, { loose: true })), (used = 1);
    if (!got) {
      // “Turn off the sounds and the captions”
      // “Your text is too small, make it bigger”
      const before = out.at(-1), it = before && /\b(?:it|that|them)\b/.test(bits[i]) && value(before.e, bits[i].replace(/\b(?:it|that|them)\b/, ' ').replace(/\s+/g, ' ').trim());
      if (it) {
        out[out.length - 1] = { ...before, ...it };
        i++;
        continue;
      }
      const e = verb && which(bits[i]);
      got = e?.kind === 'switch' && /^(?:turn|switch) (?:on|off)|^(?:stop|hide|show|enable|disable|no)\b/.test(verb) ? { e, to: !/off|stop|hide|disable|no\b/.test(verb) } : null;
      used = 1;
    }
    if (!got) return null;
    out.push(got);
    about = /^(?:your .+?|you) (?:is|are|talk|speak)(?= )|^you're(?= )/.exec(bits[i])?.[0] || about;
    verb = BEING.exec(bits[i])?.[1] || /^(?:(?:turn|switch) (?:on|off)|make|set|use|turn|switch|stop|hide|show|enable|disable|no|have|give me|i want|don't use)\b/.exec(bits[i])?.[0] || verb;
    i += used;
  }
  // Two or more in one breath, and none that can only be his: “dark mode and bigger text” is about him, “the text” may be theirs.
  if (!out.some((x) => x.sole) && (new Set(out.map((x) => x.e.key)).size < 2 || /\b(?:the|this|that|my) \w+/.test(s))) return null;
  // The same thing twice: the last word counts.
  const last = new Map(out.map((x) => [x.e.key, x]));
  return [...last.values()];
}

/** What is said in a roundabout way, in the words that are looked for above: “be a bit bigger”, “I can’t read your text”. */
const HOW_MUCH = `(?:(?:${DEG}) )*`;
const OTHERWISE = [
  [/^(your .+?) (?:should|could|must|needs? to|has to|have to|ought to) be (?=\S)/, 'make $1 '],
  [/\ball (?:of )?(?=your\b)/, ''],
  [/\bthe (background|colou?r|style|look) of your windows?\b/, 'your window $1'],
  [/^give your windows? (?:a |an )?(.+?) tint$/, 'make your window $1'],
  [re('(?:make|turn|set|paint) your (?:window )?background (dark(?:er)?|light(?:er)?|black|white|brighter)'), 'make yourself $1'],
  [/ (?:when|while)(?:ever)? you(?:'re| are)? work(?:ing)?$/, ''],
  [/^(?:and|now|then|also|so|but|oh|well|actually|maybe) (?=\S)/, ''],
  [/^(.+?),? when(?:ever)? you(?:'re| are)? (?:talk|speak)(?:ing)?$/, 'talk $1'],
  [re(`(?:be|become|get|grow) (${HOW_MUCH}(?:bigger|larger|smaller|tinier|darker|lighter|brighter))`), 'make yourself $1'],
  [/^i (?:can't|cannot|can not|can (?:barely|hardly)) (?:really )?(?:read|see) (?:your|the) (?:text|writing|letters|words|font)(?: (?:very |that |so )?well| properly| anymore| any more)?$|^(?:your (?:text|writing|font) is|you are|you're) (?:too )?(?:hard|difficult) to read$/, 'make your text bigger'],
  [/^(?:you(?:'re| are)|it(?:'s| is)) (?:much |way |far |a (?:bit|little) )?too bright$/, 'make yourself dark'],
  [/^(?:you(?:'re| are)|it(?:'s| is)) (?:much |way |far |a (?:bit|little) )?too dark$/, 'make yourself light'],
  [/^(?:you(?:'re| are)) (?:much |way |far |a (?:bit|little) )?too (?:big|large)$/, 'make yourself smaller'],
  [/^(?:you(?:'re| are)) (?:much |way |far |a (?:bit|little) )?too (?:small|tiny)$/, 'make yourself bigger'],
];
/** @param more is it about him already? “It’s too bright” may be their screen */
function otherwise(s, more) {
  for (const [r, to] of OTHERWISE) if (r.test(s) && (more || !/^it(?:'s| is)/.test(s))) return clean(s.replace(r, to));
  return s;
}

/** “Open your settings and go dark”, or the other way round. */
function both(s, how) {
  const at = /^(.+?),? and (?:then )?(.+)$/.exec(s);
  for (const [a, b] of at ? [[at[1], at[2]], [at[2], at[1]]] : []) {
    const page = GOES.test(a) && pageFor(a, how), items = page && (several(b) || [wish(b, { loose: !!page })]);
    if (items?.[0]) return { do: 'set', items, then: page.place };
  }
  return null;
}
const GOES = /^(?:open|show|go to|take me to|bring up)\b/;

/** “I want you in purple”: the start is more than politeness here, which `flat` would take off. */
const WANTED = /^\W*(?:(?:bob|hey|no|please|now)\W+)*(?:i(?:['’]?d| would)? (?:want|like|love|prefer|need)|i(?:['’]?d| would) rather have|let(?:['’]s| me) (?:have|see)) you (?:(?:to (?:be|go|look)|all|dressed) )*in (?:an? )?/i;
/**
 * @param how { here: his window is in front, last: { e } the setting that was changed just now and `ago` how long since, lately: those changed together, inked: he has just written on the screen, previewing: a look is being shown, talking: the sentence before was about him }
 * @returns what is meant, or null when it is not about him, or not clear enough
 */
/** What nobody gets by a word: he opens the place, and says why. [what is said, where, what he says] */
const HANDS = [
  // Their key, said or typed along with it, must not go to a model either.
  [/\bkey\b.*\bsk-[\w-]{3,}|^sk-[\w-]{12,}$/, 'settings#key', 'Your key is for your hands only. Put it in here, where nobody else sees it.'],
  [re("(?:you (?:can|may) |let yourself |allow yourself to )?(?:(?:use|open|read|visit|access|work on|go (?:on|to|onto)) )?(?:all|every|any) (?:of )?(?:the |my )?(?:web ?)?(?:sites?|pages?) without asking(?: me)?|(?:allow|permit|unblock)(?: yourself)?(?: on)? (?:all|every|any) (?:of )?(?:the |my )?(?:web ?)?sites?(?: in (?:my |the |every )?browsers?)?|(?:have|get) (?:full )?access to (?:all|every) (?:my |the )?(?:web ?)?sites?"), 'browserlink', 'Which sites I may use is only yours to choose. You can do it here, for each browser.'],
  [re("(?:remove|delete|drop|lift|turn off|switch off|take away) (?:your |the |my )?(?:spending|session|money) (?:limit|cap|budget)|no (?:more )?(?:spending|session) (?:limit|cap)|spend (?:as much|whatever|all) (?:as )?(?:you (?:want|like|need|wish))"), 'settings#budget', 'Some limit always stays, so that nothing runs away. Set it here, or say for example “set your limit to 10 dollars”.'],
];
/** What uses, takes or fills the memory, how full it is and how it gets free again: that is the memory of the PC, unless they say “your”. */
const OF_THE_PC = re("(?=.*\\b(?:memory|ram)\\b)(?!.*\\b(?:your|bob's|remember)\\b)(?:how much .*|.*\\b(?:uses|using|usage|takes|taking|eats?|eating|hogs?|hogging|fills?|filling|full|used|consum\\w+|leak\\w*|left|high|low on|out of|short of|enough|more|gigs?|gigabytes|gb)\\b.*|(?:please |can you |could you )?(?:free|clear|release|save|clean)(?: up| out)? (?:up )?(?:some |more |a bit of )?(?:of )?(?:the |my )?(?:memory|ram)(?: up)?(?: .*)?)");
// "What have I got to remember?" asks for what they are to remember, and not whether I do.
const THEIR_OWN = /^(?:what|which|who|when|how)\b(?:(?!\byou(?:r)?\b).)*\b(?:i|we)\b(?:(?!\byou(?:r)?\b).)*\bremember\b/;
const HIS = /^(.+?),? (?:for (?:yourself|bob)|on yourself|(?:in|on|of) your (?:own )?(?:windows?|interface|app))$/;
function understand(text, how = {}) {
  let s = flat(String(text).replace(WANTED, 'make yourself '));
  if (!s || s.length > 220 || OF_THE_PC.test(s) || THEIR_OWN.test(s)) return null;
  for (let i = 0; i < 3; i++) {
    const his = !how.here && HIS.exec(s); // “use high contrast for yourself”: whose it is stands at the end
    const got = meaning(s, how) || (his && meaning(his[1], { ...how, here: true })) || both(s, how), next = got ? s : otherwise(s, how.here || how.talking);
    if (got || next === s) return got;
    s = next;
  }
  return null;
}

/** One way of saying it. For `how` and what comes back see understand(). */
function meaning(s, { here = false, last = null, lately = [], ago = Infinity, inked = false, previewing = false, talking = false } = {}) {
  // After several at once, “that’s too big” is about the one that can be too big.
  const word = MORE.exec(s)?.[1], other = ago < 120e3 && !(last && sized(last.e, word)) && lately.find((e) => sized(e, word));
  if (other) last = { e: other };
  const fresh = last && ago < 120e3;
  const hands = HANDS.find(([r]) => r.test(s));
  if (hands) return { do: 'hands', place: hands[1], says: hands[2] };
  if (MENU.test(s) || (here && /^(?:open|show(?: me)?) (?:the |all (?:the )?)?(?:menu|pages)$/.test(s))) return { do: 'menu', open: /^(?:open|show|go|take)/.test(s) };
  if (LIST.test(s)) return { do: 'list' };
  if (MINE.test(s)) return { do: 'mine' };
  if (CHANGED.test(s)) return { do: 'changed' };
  if (UNDO.test(s)) return { do: 'undo' };
  if (REDO.test(s)) return { do: 'redo' };
  if (RESET_LOOK.test(s)) return { do: 'reset', what: 'look' };
  if (RESET_ALL.test(s)) return { do: 'reset', what: 'all' };
  if (here && BACK.test(s)) return { do: 'step', by: -1 };
  if (here && FORTH.test(s)) return { do: 'step', by: 1 };
  if (CLOSE.test(s) && (here || !/^(?:\w+|get rid of) (?:down )?this\b/.test(s))) return { do: 'close' };

  // “A bit more”, “even bigger”, “too much”, right after something was changed
  const more = fresh && MORE.exec(s);
  if (more) {
    const d = (s.match(degrees) || []).join(' '), steps = last.e.kind === 'number' || last.e.order;
    // “Faster” goes on with his voice, not with how often he asks.
    const fits = !SIZE.test(more[1]) || sized(last.e, more[1]);
    if (steps && fits) {
      const less = LESS_WORDS.test(more[1]), over = /^(?:too much|that's too much|the other way)$/.test(more[1]);
      const plainly = /^(?:more|further|again|less|too much|too little|not enough|that's too much|the other way)$/.test(more[1]);
      // “More” goes on in the direction that was taken; “bigger” says it itself.
      const way = plainly ? (last.by || 1) * (over || less ? -1 : 1) : less ? -1 : 1;
      return { do: 'set', items: [{ e: last.e, by: /^too (?:small|quiet|soft|slow|low|short)$/.test(more[1]) ? 1 : way, deg: over ? 'bit' : MUCH.test(d) ? 'much' : BIT.test(d) ? 'bit' : '' }] };
    }
  }

  // “Twice as fast”, “80 percent”: of what was changed just now.
  const share = fresh && last.e.kind === 'number' && !last.e.money && /^(?:twice|half|double|halve|\S+ ?(?:%|percent|per cent))(?: .+)?$/.test(s) && value(last.e, s);
  if (share) return { do: 'set', items: [{ e: last.e, ...share }] };

  // “I’m green now.” – “Show me where that is.”
  if (fresh && THERE.test(s)) return { do: 'where', e: last.e };

  // “Turn it off”, “switch it back on”: what was switched just now.
  const turned = fresh && last.e.kind === 'switch' && /^(?:(?:no|ok(?:ay)?|now|please|and),? )?(?:turn|switch|put) (?:it|that|this) (?:back )?(on|off)(?: (?:again|please|now))*$|^(?:turn|switch) (?:it|that|this|them) (?:right )?back (on|off)$/.exec(s);
  if (turned) return { do: 'set', items: [{ e: last.e, to: (turned[1] || turned[2]) === 'on' }] };

  // “Dark mode” alone is that of Windows, unless it was about him just now.
  const shade = talking && /^(?:the )?(dark|light)(?: mode| look| one)?$/.exec(s);
  if (shade) return { do: 'set', items: [{ e: catalogue().by.get('look'), to: shade[1], sole: true }] };

  // “Move to the other screen” may be about their window: it has to say who, or “come”.
  const m = MONITOR.exec(s);
  if (m && (m[1] || m[3] || m[4] || /^(?:come|hop|jump over|bring yourself)\b/.test(s))) return { do: 'monitor', to: m[2] || m[3] || m[5] || 'this' };
  const pin = PIN.exec(s), tool = pin && pageFor(`open your ${(pin[1] || pin[2] || pin[3]).replace(/^(?:your|the|my) /, '')}`);
  if (tool?.page) return { do: 'pin', page: tool.page, name: tool.name, on: !pin[3] };

  const list = several(s);
  if (list) return { do: 'set', items: list };
  const one = wish(s, { loose: here });
  // “Your text” is what he has just written on the screen, when he has, and “green” the colour of his pen.
  if (one && !(inked && (one.e.key === 'textSize' || one.colour))) return { do: 'set', items: [one] };

  const look = lookFor(s, { previewing, about: here || talking || !!(fresh && LOOKING.has(last.e.key)) });
  if (look) return { do: 'look', ...look };

  const back = UNDO_ONE.exec(s), whose = back && which(back[1] || back[2] || back[3] || back[4], { loose: /\byour\b/.test(s) || (fresh && s.includes('the ')) });
  if (whose) return { do: 'undo', e: whose };
  const reset = RESET_ONE.exec(s), whole = reset && which(reset[1] || reset[2], { loose: /\byour\b/.test(s) });
  if (whole && !HOLDS.has(whole.key)) return { do: 'reset', what: whole };

  const says = EXPLAIN.exec(s), words = says?.slice(1).find(Boolean) || '', about = says && which(words, { loose: /\byour\b/.test(s) }), chosen = says && !about && wish(words);
  if (about?.help) return { do: 'explain', e: about };
  if (chosen && 'to' in chosen && chosen.e.helpOf(chosen.to)) return { do: 'explain', e: chosen.e, v: chosen.to };
  const q = !/^(?:what|how) (?:do|can|could|would|should) (?:i|we)\b/.test(s) && asked(s);
  const where = WHERE.exec(s), spot = where && (where[1] || where[2] || where[3] || where[4]);
  // “The settings for my mouse” are those of Windows.
  if (spot && !(where[2] && /^my\b/.test(spot))) {
    const page = pageFor(s, { here });
    const e = which(spot, { loose: /\byour?\b/.test(s) || !!where[1] || !!where[2] });
    // “Where is your calendar”: a page has its name first, a setting only what no page is called.
    if (page && !(e && (where[1] || where[2]))) return { do: 'open', page };
    if (e) return { do: 'where', e };
  }
  const page = pageFor(s, { here });
  if (page) return { do: 'open', page };
  if (q) return q;
  // “Change your name” is no wish about how he listens for it.
  const alter = !/\byour name$/.test(s) && ALTER.exec(s), it = alter && which(alter[1] || alter[2], { loose: /\byour?(?:self)?\b/.test(s) });
  if (it) return { do: 'alter', e: it };
  // What is only ever put in by hand: “delete your key”, “read me your key”.
  const own = /^(?:delete|remove|replace|update|forget|clear|enter|add|show(?: me)?|reveal|read(?: me| out)*|give(?: me)?|tell me|open|type(?: in)?|save|check|test) (.+)$/.exec(s), by = own && which(own[1], { loose: /\byour\b/.test(s) });
  if (by?.kind === 'hand') return { do: 'where', e: by };
  return null;
}

// What makes “grammar check” the switch and not the wish for one: that it is his, or that it is turned, set or stopped.
const TURNS_IT = /\b(?:turn|switch|enabl|disabl|activat|deactivat|set(?! up)|chang|adjust|allow|let you|stop|don't|do not|no longer|never|always|your|bob's|settings?)\w*\b/, ON_OFF = /^ (?:\w+ )?(?:on|off)(?: again| please| for good| from now on)?(?=$|[,.;!?]| and\b)/;
/** Whether a sentence speaks of this setting at all. */
function speaksOf(e, text) {
  const t = flat(text), hits = named(e, t);
  if (e.wants.some(([r]) => r.test(t)) || (hits.length > 0 && !e.task)) return true;
  return hits.some(({ name }) => {
    const at = t.indexOf(name), before = t.slice(0, at).split(/[,.;!?]| and | then | but /).at(-1);
    return TURNS_IT.test(before + name) || ON_OFF.test(t.slice(at + name.length));
  });
}

module.exports = { understand, wish, several, which, asked, flat, value, speaksOf };
