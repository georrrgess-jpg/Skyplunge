'use strict';
// Lengths as people say them ("140 by 70", "55 inches wide", "5 foot 6", "20 cm wider") and as they are written on a plan.
// Everything is worked out in millimetres; inches are given in sixteenths, as they stand on a tape measure.
const MM = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 }, TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const WORD = [...Object.keys(ONES), ...Object.keys(TENS)].join('|');
const TIGHT = { w: 'wide|width|broad|across|wider|narrower|broader', h: 'high|height|tall|taller|higher|lower|shorter', d: 'deep|depth|deeper|shallower|front to back', l: 'long|length|longer' };
const AXIS = (word) => Object.keys(TIGHT).find((k) => new RegExp(`^(?:${TIGHT[k]})$`).test(word));

/** "a hundred and forty" to 140, "two and a half" to 2.5 */
function digits(text) {
  return String(text).toLowerCase().replace(/[’′]/g, "'").replace(/[”″]/g, '"').replace(/(\d) ?(?=[½¼¾])/g, '$1').replace(/½/g, '.5').replace(/¼/g, '.25').replace(/¾/g, '.75')
    .replace(new RegExp(`\\b(?:(${WORD}|an?|\\d+) hundred)(?: and)?(?: (${Object.keys(TENS).join('|')})(?:[ -](${Object.keys(ONES).slice(0, 9).join('|')}))?| (${Object.keys(ONES).join('|')}))?\\b`, 'g'), (_, n, t, o, u) => String((ONES[n] || Number(n) || 1) * 100 + (TENS[t] || 0) + (ONES[o] || 0) + (ONES[u] || 0)))
    .replace(new RegExp(`\\b(${Object.keys(TENS).join('|')})(?:[ -](${Object.keys(ONES).slice(0, 9).join('|')}))?\\b`, 'g'), (_, t, o) => String(TENS[t] + (ONES[o] || 0)))
    .replace(/\b(an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?= (?:and a (?:half|quarter) )?(?:mm|cm|centi|milli|met(?:er|re)|inch|f(?:oo|ee)t|m\b))/g, (w) => String(ONES[w] || 1))
    .replace(new RegExp(`\\b(${Object.keys(ONES).join('|')})(?= (?:by|x|times|${Object.values(TIGHT).join('|')})\\b)`, 'g'), (w) => String(ONES[w]))
    .replace(/(\d+) and a half/g, '$1.5').replace(/(\d+) and a quarter/g, '$1.25').replace(/\bhalf an? (met(?:er|re)|foot|inch)/g, '0.5 $1')
    .replace(/(\d+)(?:[ -]| and )(\d+)\/(\d+)/g, (_, n, a, b) => String(Number(n) + a / b))
    .replace(/(?<![\d./])(\d+)\/([2348]|16|32)(?![\d/])/g, (_, a, b) => String(Number((a / b).toFixed(5)))) // "3/4 inch"
    .replace(/(\d),(\d{1,2})\b/g, '$1.$2').replace(/(\d)\.(?=\.\d)/g, '$1');
}
const unitOf = (w) => (!w ? null : /^mm|^milli/.test(w) ? 'mm' : /^(?:cm|centi)/.test(w) ? 'cm' : /^(?:in|")/.test(w) ? 'in' : /^(?:f|')/.test(w) ? 'ft' : 'm');
const UNIT = '(?:mm|millimet(?:er|re)s?|cms?|centimet(?:er|re)s?|met(?:er|re)s?|m|inch(?:es)?|in|"|feet|foot|ft|\')';
const LENGTH = new RegExp(`(\\d+(?:\\.\\d+)?|\\.\\d+) ?(${UNIT})?(?![a-z])`, 'g'), REST = new RegExp(`^ ?(\\d+(?:\\.\\d+)?) ?(${UNIT})?(?![\\w.])`);
const COUNTED = /^ ?(?:%|percent|degrees?|shelves|shelf|boards?|people|persons?|books?|steps?|times|drawers?|layers|pieces?|of\b|years?|minutes?|hours?|days?|kg|kilos?|pounds?|lbs?)/;
/** What belongs to a length that is said in two parts: "5 foot 6", "1 metre 20", "1 m 05", "2 m 40 cm". @returns { mm, long: how many letters it takes } */
function second(unit, text) {
  const m = REST.exec(text), n = m && Number(m[1]), of = m && unitOf(m[2]);
  if (!m || (unit !== 'ft' && unit !== 'm') || COUNTED.test(text.slice(m[0].length))) return { mm: 0, long: 0 };
  if (unit === 'ft') return n < 12 && (!of || of === 'in') ? { mm: n * MM.in, long: m[0].length } : { mm: 0, long: 0 };
  // Behind a metre two figures are centimetres and three are millimetres. A single one is a tenth: 1 metre 5 is 1.5.
  const mm = of ? (of === 'cm' || of === 'mm' ? n * MM[of] : 1000) : n * [100, 10, 1][m[1].length - 1];
  return mm < 1000 ? { mm, long: m[0].length } : { mm: 0, long: 0 };
}

/**
 * The measures in a sentence.
 * @returns { list: [{ n, unit, axis, mm }], loose: whether no unit was said }; `mm` is missing without a unit
 */
function lengths(text) {
  const t = digits(text), list = [];
  let taken = 0;
  for (const m of t.matchAll(LENGTH)) {
    if (m.index < taken) continue;
    if (COUNTED.test(t.slice(m.index + m[0].length)) || /(?:step|part|number|page) $/.test(t.slice(0, m.index))) continue;
    const unit = unitOf(m[2]), n = Number(m[1]), { mm: more, long } = Number.isInteger(n) ? second(unit, t.slice(m.index + m[0].length)) : { mm: 0, long: 0 };
    taken = m.index + m[0].length + long;
    const after = t.slice(taken), before = t.slice(0, m.index);
    const word = new RegExp(`^ ?(?:in )?(${Object.values(TIGHT).join('|')})\\b`).exec(after)?.[1] || new RegExp(`\\b(${Object.values(TIGHT).join('|')})(?: (?:of|is|to|should be|about|:))* ?$`).exec(before)?.[1];
    list.push({ n, unit, axis: word ? AXIS(word) : null, ...(unit && { mm: n * MM[unit] + more }) });
  }
  // "140 by 70 cm": the unit is said once.
  const said = list.filter((l) => l.unit).at(-1)?.unit;
  // Next to "1 m 80" a bare "30" is centimetres, as nothing made here is thirty metres long.
  if (said) for (const l of list) if (!l.unit) (l.unit = said === 'm' && l.n >= 10 ? 'cm' : said), (l.mm = l.n * MM[l.unit]);
  return { list, loose: list.length > 0 && !said };
}

const near = (v, to) => Math.round(v / to) * to;
/** One way of writing lengths: 'cm' or 'in' */
class Units {
  constructor(kind = 'cm') {
    this.kind = kind === 'in' ? 'in' : 'cm';
  }
  get inches() {
    return this.kind === 'in';
  }
  /** What a saw and a tape can do: half a millimetre, or a sixteenth of an inch */
  round(mm) {
    return this.inches ? near(mm, 25.4 / 16) : near(mm, 0.5);
  }
  fraction(inch) {
    const all = Math.round(inch * 16), whole = Math.floor(all / 16);
    let part = all % 16, by = 16;
    while (part && part % 2 === 0) (part /= 2), (by /= 2);
    return part ? `${whole ? `${whole} ` : ''}${part}/${by}` : String(whole);
  }
  /** As it stands on the plan: 78.2 cm, 18 mm, 30 3/4" */
  len(mm) {
    if (this.inches) return `${this.fraction(mm / 25.4)}"`;
    return mm < 100 && mm % 10 ? `${Number(mm.toFixed(1))} mm` : `${Number((mm / 10).toFixed(1))} cm`;
  }
  /** As he says it */
  say(mm) {
    if (this.inches) { const n = mm / 25.4; return n >= 48 && Math.abs(n / 12 - Math.round(n / 12)) < 0.02 ? `${Math.round(n / 12)} feet` : `${Number(near(n, 0.25).toFixed(2))} ${n <= 1 ? 'inch' : 'inches'}`; }
    return mm >= 1000 && mm % 100 === 0 ? `${mm / 1000} ${mm === 1000 ? 'meter' : 'meters'}` : mm < 100 && mm % 10 ? `${Number(mm.toFixed(1))} millimeters` : `${Number((mm / 10).toFixed(1))} centimeters`;
  }
  /** "80 × 180 × 28 cm" */
  size(all) {
    return this.inches ? all.map((v) => `${this.fraction(v / 25.4)}"`).join(' × ') : `${all.map((v) => Number((v / 10).toFixed(1))).join(' × ')} cm`;
  }
}

module.exports = { lengths, digits, Units, MM, TIGHT };
