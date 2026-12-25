'use strict';
// How something is at the moment: cold or hot, full or empty, a lot or little. Said in one
// word, it is shown as a small gauge, and when a later scene says another word it changes.
const { rect, text, widthOf } = require('./scene');

const HEAT = ['#3f86e0', '#4bb6c9', '#e3a008', '#ee7a39', '#d8394c'];
// How much of five.
const HOT = { freezing: 0, frozen: 0, icy: 0, cold: 1, cooled: 1, cool: 2, chilled: 1, lukewarm: 3, warm: 3, warmed: 3, heated: 4, hot: 5, boiling: 5, burning: 5, glowing: 5, scorching: 5 };
const MUCH = {
  empty: 0, none: 0, off: 0, zero: 0, 'nearly empty': 1, little: 1, few: 1, low: 1, weak: 1, slow: 1, thin: 1, small: 1, tiny: 1, scarce: 1, rare: 1, less: 1, fewer: 2, smaller: 2, weaker: 2, lower: 2, slower: 2, quiet: 1, cheap: 1, light: 1, poor: 1,
  half: 3, 'half full': 3, medium: 3, normal: 3, average: 3, some: 3, moderate: 3, more: 4, bigger: 4, larger: 4, stronger: 4, higher: 4, faster: 4, strong: 5, high: 5, fast: 5, big: 5, large: 5, much: 5, 'a lot': 5, lots: 5, many: 5, full: 5, loud: 5, thick: 5, rich: 5, huge: 5, plenty: 5, dense: 5, expensive: 5, heavy: 5, on: 5, rising: 4, falling: 2,
};
const SIZE = { tiny: 0.66, small: 0.76, smaller: 0.84, bigger: 1.12, big: 1.18, large: 1.18, larger: 1.12, huge: 1.24 };
const BARE = /^(?:(?:now|still|very|quite|too|so|really|extremely) )*/;

/** @param s what stands in brackets behind a name @returns { kind, level: 0 to 5, word, grow } or null when it is no state */
function stateOf(s) {
  const word = String(s || '').toLowerCase().replace(/[.!]/g, '').replace(/\s+/g, ' ').trim(), core = word.replace(BARE, '').replace(/ (?:pressure|temperature|energy|speed|charge|supply|demand|price|amount)$/, ''), very = /^(?:very|too|extremely) /.test(word);
  if (!core || word.length > 26) return null;
  const heat = Object.hasOwn(HOT, core) ? HOT[core] : null, much = Object.hasOwn(MUCH, core) ? MUCH[core] : null;
  if (heat === null && much === null) return null;
  const v = heat ?? much, level = Math.max(0, Math.min(5, very ? (v > 2 ? 5 : v - 1) : v));
  return { kind: heat === null ? 'much' : 'heat', level, word: String(s).trim(), grow: SIZE[core] || 1 };
}

const SMALL = 16.4, BAR = 6, STEP = 8.5;
/** How large the gauge is with its word. */
const gauge = (s) => ({ w: 5 * STEP + 24 + widthOf(s.word, SMALL, 620), h: 25 });

/** The gauge around x, or from x on, with its middle at y. */
function drawGauge(t, s, hue, x, y, a = 'middle') {
  const { w, h } = gauge(s), left = a === 'middle' ? x - w / 2 : x, tone = s.kind === 'heat' ? HEAT[Math.max(0, s.level - 1)] : t.colour(hue), off = t.mix(t.raised, t.ink, 0.17);
  const bars = Array.from({ length: 5 }, (_, i) => rect(left + 10 + i * STEP, y + 7 - (7 + i * 1.7), BAR, 7 + i * 1.7, 2, { fill: i < s.level ? (s.kind === 'heat' ? HEAT[i] : tone) : off }));
  return [rect(left, y - h / 2, w, h, h / 2, { fill: t.mix(t.raised, tone, t.dark ? 0.22 : 0.12), stroke: t.mix(t.paper, tone, 0.5), sw: 1.2 }), ...bars, text(s.word, left + 10 + 5 * STEP + 6, y, SMALL, { a: 'start', b: 620, fill: t.mix(t.ink, tone, t.dark ? 0.12 : 0.1) })];
}

/** What the words on a line say of it: hot and cold have a colour, used and fresh blood as in every book, much and little a width. @returns { hue, k } */
function toneOf(words) {
  const s = ` ${String(words || '').toLowerCase()} `;
  const used = / (?:(?:used|blue|stale|dark|venous) blood|deoxygenated|(?:low in|poor in|without|little|no) oxygen|oxygen.poor) /.test(s), fresh = / (?:(?:fresh|red|bright|arterial) blood|oxygenated|(?:rich in|full of|with) oxygen|oxygen.rich) /.test(s);
  const hue = used ? 'blue' : fresh ? 'red' : / (?:hot|very hot|boiling|heated|heat|steam|burning) /.test(s) ? 'red' : / (?:warm|warmed) /.test(s) ? 'coral' : / (?:cold|cool|cooled|chilled|icy|freezing|frozen) /.test(s) ? 'blue' : / blood /.test(s) ? 'red' : null; // blood of which nothing is said is red, never the colour of the thing it comes from
  const k = / (?:strong|strongest|stronger|most|much|lots|a lot|huge|high|heavy|big|very hot|high pressure|all) /.test(s) ? 1.6 : / (?:weak|weaker|weakest|little|few|less|thin|low|slow|tiny|small|only some) /.test(s) ? 0.6 : 1;
  return { hue, k };
}

module.exports = { stateOf, gauge, drawGauge, toneOf, HEAT };
