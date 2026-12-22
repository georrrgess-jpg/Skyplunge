'use strict';
// How a widget may look, in the words people use for it: a colour, a typeface, a size and what it is made of.
//
// A look: { colour, font, size, paper }
//   colour  '#rrggbb', or '' for Bob's own
//   font    a key of FONTS, 'own:Name' for a typeface that Windows has, or '' for Bob's own
//   size    's' | 'm' | 'l' | 'xl'
//   paper   '' as Bob's panels are | 'dark' | 'light' | 'colour' filled with it | 'clear' nearly see-through

const COLOURS = {
  red: '#ff5a5f', crimson: '#d7263d', scarlet: '#ff3b30', maroon: '#a63a50', coral: '#ff7f6a', salmon: '#ff9a8b', orange: '#ff9f2e', peach: '#ffb48a', amber: '#ffb020', gold: '#f2b705', yellow: '#ffd84d', lemon: '#fff06a',
  lime: '#b4e34c', green: '#4fd27f', emerald: '#1fc48b', mint: '#6fe3b4', olive: '#a9b34a', teal: '#1cc7b8', turquoise: '#35d6d0', cyan: '#3fd3f2', aqua: '#4fe0e6', sky: '#62bdff', blue: '#4c8dff', navy: '#3f5fbf', indigo: '#6a6dff',
  violet: '#9a7bff', purple: '#a86bff', lavender: '#c3a9ff', lilac: '#d0aaff', magenta: '#f13cc8', pink: '#ff7ab8', rose: '#ff6f91', brown: '#b98058', beige: '#e6d3b3', cream: '#f5e9cf', grey: '#a6a9b1', silver: '#c9ccd3', white: '#f6f6f4', black: '#2a2c32',
  sunrise: '#ffb020', candy: '#ff8fb1', lagoon: '#5fd9a0', aurora: '#b79cff', // Bob's own, as in the settings
};
const SAME = { gray: 'grey', 'sky blue': 'sky', 'light blue': 'sky', 'baby blue': 'sky', 'dark blue': 'navy', 'navy blue': 'navy', 'royal blue': 'blue', 'light green': 'mint', 'dark green': 'emerald', 'forest green': 'emerald', 'hot pink': 'magenta', 'light pink': 'candy', 'dark red': 'crimson', 'light purple': 'lavender', 'dark purple': 'purple', golden: 'gold', tan: 'beige', fuchsia: 'magenta', 'bright green': 'lime', 'bright red': 'scarlet', 'bright yellow': 'yellow', 'pastel pink': 'candy', 'pastel blue': 'sky', 'pastel green': 'mint' };

const FONTS = {
  round: 'Round', hand: 'Handwritten', marker: 'Marker', serif: 'Bookish', mono: 'Code', type: 'Typewriter', tall: 'Poster', easy: 'Easy to read',
};
const FONT_WORDS = {
  round: 'round(?:ed)?|friendly|bubbly|soft|playful|nunito', hand: 'hand ?-?writ(?:ten|ing)|hand-?writing|cursive|script|caveat|pen|pretty', marker: 'marker|brush|felt[- ]tip|permanent marker', serif: 'serif|bookish|book|elegant|classic|classy|fancy|fraunces|old[- ]style|newspaper',
  mono: 'mono(?:space(?:d)?)?|code|coding|computer|terminal|digital|jetbrains(?: mono)?', type: 'type ?-?writer|typed|special elite|vintage|retro', tall: 'poster|tall|narrow|condensed|oswald|sporty', easy: 'easy[- ]to[- ]read|dyslexi[ac](?:[- ]friendly)?|readable|clear(?:er)?|simple|plain|lexend|sans(?:[- ]serif)?',
};
// Typefaces that come with Windows. By name only: a name from elsewhere never gets into a page.
const WINDOWS = ['Arial', 'Bahnschrift', 'Calibri', 'Cambria', 'Candara', 'Century Gothic', 'Comic Sans MS', 'Consolas', 'Constantia', 'Corbel', 'Courier New', 'Franklin Gothic Medium', 'Gabriola', 'Garamond', 'Georgia', 'Impact', 'Ink Free', 'Lucida Console', 'Palatino Linotype', 'Segoe Print', 'Segoe Script', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
const NICK = { 'comic sans': 'Comic Sans MS', times: 'Times New Roman', courier: 'Courier New', palatino: 'Palatino Linotype', trebuchet: 'Trebuchet MS', 'franklin gothic': 'Franklin Gothic Medium', segoe: 'Segoe UI', lucida: 'Lucida Console' };

const SIZES = ['s', 'm', 'l', 'xl'];
const PAPERS = ['', 'dark', 'light', 'colour', 'clear'];
const BOBS = /^(?:the )?(?:default|normal|original|usual|standard|regular|bob'?s(?: own)?(?: colou?r| font)?|your own|automatic)$/i;

const tidy = (s) => String(s || '').toLowerCase().replace(/[.!?]+$/, '').replace(/\s+/g, ' ').trim();

/** @returns '#rrggbb', '' for Bob's own, or null when it is no colour he knows */
function colourOf(said) {
  const s = tidy(said).replace(/^(?:an? |the )?(?:nice |lovely |pretty )?/, '').replace(/ (?:colou?r|one|theme|look)$/, '').replace(/ish$/, '');
  if (/^#?[0-9a-f]{6}$/.test(s)) return `#${s.replace('#', '')}`;
  if (/^#[0-9a-f]{3}$/.test(s)) return `#${[...s.slice(1)].map((c) => c + c).join('')}`;
  if (BOBS.test(s)) return '';
  const name = SAME[s] || s;
  if (Object.hasOwn(COLOURS, name)) return COLOURS[name];
  const plain = name.replace(/^(?:light|dark|bright|pale|soft|deep|pastel|warm|neon|hot) /, '');
  return Object.hasOwn(COLOURS, plain) ? COLOURS[plain] : null;
}
/** What a colour is called, for saying it. */
const colourName = (hex) => Object.keys(COLOURS).find((k) => COLOURS[k] === hex && !/sunrise|candy|lagoon|aurora/.test(k)) || '';

/** @returns a key as kept in a look, '' for Bob's own, or null */
function fontOf(said) {
  const s = tidy(said).replace(/^(?:an? |the |something )(?:more )?/, '').replace(/ (?:font|typeface|lettering|letters|style|one|look)$/, '');
  if (BOBS.test(s) || s === 'onest') return '';
  for (const [key, words] of Object.entries(FONT_WORDS)) if (new RegExp(`^(?:${words})$`).test(s)) return key;
  const own = NICK[s] || WINDOWS.find((w) => w.toLowerCase() === s);
  return own ? `own:${own}` : null;
}
const fontName = (font) => (font ? FONTS[font] || font.slice(4) : 'my own');

/** Only what may be there, whatever a file, a page or the model says. */
function sound(look = {}) {
  const { colour = '', font = '', size = 'm', paper = '' } = look || {};
  return {
    colour: /^#[0-9a-f]{6}$/i.test(colour) ? colour.toLowerCase() : '',
    font: Object.hasOwn(FONTS, font) || (String(font).startsWith('own:') && WINDOWS.includes(font.slice(4))) ? font : '',
    size: SIZES.includes(size) ? size : 'm',
    paper: PAPERS.includes(paper) ? paper : '',
  };
}

const COLOUR = `(?:(?:light|dark|bright|pale|soft|deep|pastel|neon|hot|baby|royal|sky|navy|forest) )?(?:${[...Object.keys(COLOURS), 'gray', 'golden', 'tan', 'fuchsia'].join('|')})|#[0-9a-f]{6}`;
const FONT = `${Object.values(FONT_WORDS).join('|')}|${[...WINDOWS, ...Object.keys(NICK)].join('|')}`;

/**
 * What of its look a few words change: "blue with a handwritten font", "bigger", "see-through".
 * @returns { look } what changes, with size as a step (+1) or a name, or null when something in it is not understood
 */
function readLook(said) {
  let s = ` ${tidy(said)} `;
  const look = {};
  const take = (re, fn) => {
    const m = new RegExp(re, 'i').exec(s);
    if (!m) return false;
    const got = fn(m);
    if (got === null) return false;
    Object.assign(look, got);
    s = `${s.slice(0, m.index)} , ${s.slice(m.index + m[0].length)}`;
    return true;
  };
  take(` (?:(?:in|to|with|using|use) )?(?:an? |the )?(?:(${FONT}|default|normal|your own)(?:[- ]?style)? (?:font|typeface|lettering|letters)|(?:font|typeface) (?:to |called |of )?(?:an? |the )?(${FONT}|default|normal))(?= )`, (m) => {
    const font = fontOf(m[1] || m[2]);
    return font === null ? null : { font };
  });
  // These say "font" by themselves.
  take(' (?:in |to |with |using )?(?:a |the )?(handwriting|handwritten|hand[- ]?written|cursive|typewriter|comic sans)(?: (?:style|look|letters))?(?= )', (m) => {
    const font = look.font === undefined ? fontOf(m[1]) : null;
    return font === null ? null : { font };
  });
  // "A blue background" fills the card, "in blue" is its colour.
  take(` (?:(?:in|to|with|on) )?(?:an? |the )?(${COLOUR}) (?:background|paper|card|fill)(?= )`, (m) => {
    const c = colourOf(m[1]);
    return /^(?:black|dark)/.test(m[1]) ? { paper: 'dark' } : /^white/.test(m[1]) ? { paper: 'light' } : c === null ? null : { colour: c, paper: 'colour' };
  });
  take(` (?:(?:in|to|with|on) )?(?:an? |the )?(?:background|paper) (?:to |in )?(${COLOUR})(?= )`, (m) => {
    const c = colourOf(m[1]);
    return m[1] === 'black' ? { paper: 'dark' } : m[1] === 'white' ? { paper: 'light' } : c === null ? null : { colour: c, paper: 'colour' };
  });
  take(' (?:(?:in|to|with) )?(?:a )?(?:see[- ]?through|transparent|glass|translucent|clear)(?: (?:background|look|paper))?(?= )', () => ({ paper: 'clear' }));
  take(' (?:solid|opaque|not (?:see[- ]?through|transparent))(?= )', () => ({ paper: '' }));
  take(' (?:in )?(?:a )?dark(?: (?:mode|background|look|theme|paper))?(?= [,]| $| and )', () => ({ paper: 'dark' }));
  take(' (?:in )?(?:a )?light(?: (?:mode|background|look|theme|paper))?(?= [,]| $| and )', () => ({ paper: 'light' }));
  take(` (?:(?:in|to|with) )?(?:an? |the )?(${COLOUR})(?: (?:colou?r|accent|theme|tones?|text|letters))?(?= )`, (m) => {
    const c = colourOf(m[1]);
    return c === null ? null : { colour: c };
  });
  take(' (?:in |to )?(?:the |your )?(?:default|original|normal|usual) (?:colou?rs?|look|style)(?= )', (m) => (/look|style/.test(m[0]) ? { colour: '', font: '', paper: '' } : { colour: '' }));
  take(' (?:a (?:bit|little) |even |much )?(?:bigger|larger)(?: (?:text|letters|font))?(?= )', () => ({ size: 1 }));
  take(' (?:a (?:bit|little) |even |much )?smaller(?: (?:text|letters|font))?(?= )', () => ({ size: -1 }));
  take(' (?:in |at )?(?:a )?(huge|giant|extra large|big|large|small|tiny|medium|normal)(?: (?:text|letters|size|font))?(?= )', (m) => ({ size: { huge: 'xl', giant: 'xl', 'extra large': 'xl', big: 'l', large: 'l', small: 's', tiny: 's', medium: 'm', normal: 'm' }[m[1].toLowerCase()] }));
  if (/[^\s,.]/.test(s.replace(/\b(?:and|with|in|it|a|an|the|please|colou?r|font|background|text|to)\b/g, ' ')) || !Object.keys(look).length) return null;
  return look;
}

/** A look with changes laid over it. */
function change(look, patch) {
  const next = { ...look, ...patch };
  if (typeof patch.size === 'number') next.size = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(look.size) + patch.size))];
  return sound(next);
}

/** The changes in words: "blue, with the Handwritten font" */
function lookWords(patch) {
  const out = [];
  if (patch.colour !== undefined) out.push(patch.colour ? colourName(patch.colour) || 'in that colour' : 'back in my own colour');
  if (patch.paper) out.push({ dark: 'dark', light: 'light', colour: 'filled in', clear: 'see-through' }[patch.paper]);
  else if (patch.paper === '' && patch.colour === undefined) out.push('solid');
  if (typeof patch.size === 'number') out.push(patch.size > 0 ? 'bigger' : 'smaller');
  else if (patch.size) out.push({ s: 'small', m: 'medium sized', l: 'large', xl: 'extra large' }[patch.size]);
  const last = patch.font === undefined ? '' : `in ${patch.font ? `the ${fontName(patch.font)} font` : 'my own font'}`;
  return [out.join(' and '), last].filter(Boolean).join(', ');
}

module.exports = { COLOURS, FONTS, WINDOWS, SIZES, PAPERS, COLOUR, FONT, colourOf, colourName, fontOf, fontName, readLook, lookWords, change, sound };
