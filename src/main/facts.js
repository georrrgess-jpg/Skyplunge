'use strict';
// Small facts Bob works out by himself: units, percentages, dates, the time
// somewhere else, spelling, a coin. Whatever needs knowledge of the world
// or has two right answers is left to the model.
const { number, ONES, TENS } = require('./language');

const show = (n) => Number(n.toPrecision(Math.abs(n) >= 1000 ? 8 : 4)).toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 1000 ? 1 : Math.abs(n) >= 1 ? 2 : 4 });
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// --- units ----------------------------------------------------------------------
// [one, many, what people say, how much of the first unit in the group, and how much in Britain where that is something else]
// Not here: gigabytes, which are 1,000 or 1,024 megabytes depending on whom you ask.
const UNITS = {
  length: [['meter', 'meters', 'meters?|metres?|m', 1], ['centimeter', 'centimeters', 'centimet(?:er|re)s?|cms?', 0.01], ['millimeter', 'millimeters', 'millimet(?:er|re)s?|mms?', 0.001], ['kilometer', 'kilometers', 'kilomet(?:er|re)s?|kms?|k', 1000], ['inch', 'inches', 'inch(?:es)?', 0.0254], ['foot', 'feet', 'foot|feet|ft', 0.3048], ['yard', 'yards', 'yards?|yds?', 0.9144], ['mile', 'miles', 'miles?', 1609.344]],
  weight: [['gram', 'grams', 'gram(?:me)?s?|g', 1], ['kilo', 'kilos', 'kilo(?:gram(?:me)?)?s?|kgs?', 1000], ['milligram', 'milligrams', 'milligram(?:me)?s?|mgs?', 0.001], ['pound', 'pounds', 'pounds?|lbs?', 453.59237], ['ounce', 'ounces', 'ounces?|oz', 28.349523125], ['stone', 'stone', 'stones?', 6350.29318], ['tonne', 'tonnes', 'tonnes?|metric tons?', 1e6]],
  volume: [['liter', 'liters', 'lit(?:er|re)s?|l', 1], ['milliliter', 'milliliters', 'millilit(?:er|re)s?|mls?', 0.001], ['cup', 'cups', 'cups?', 0.2365882365], ['tablespoon', 'tablespoons', 'tablespoons?|tbsps?', 0.01478676478], ['teaspoon', 'teaspoons', 'teaspoons?|tsps?', 0.00492892159], ['pint', 'pints', 'pints?', 0.473176473, 0.56826125], ['quart', 'quarts', 'quarts?', 0.946352946, 1.1365225], ['gallon', 'gallons', 'gallons?', 3.785411784, 4.54609], ['fluid ounce', 'fluid ounces', '(?:fluid |fl )?(?:ounces?|oz)', 0.02957352956, 0.0284130625]],
  time: [['second', 'seconds', 'seconds?|secs?', 1], ['minute', 'minutes', 'minutes?|mins?', 60], ['hour', 'hours', 'hours?|hrs?', 3600], ['day', 'days', 'days?', 86400], ['week', 'weeks', 'weeks?', 604800], ['fortnight', 'fortnights', 'fortnights?', 1209600]],
  speed: [['kilometer an hour', 'kilometers an hour', '(?:kilomet(?:er|re)s?|kms?) (?:per|an) hour|kph|kmh|km/h', 1], ['mile an hour', 'miles an hour', 'miles? (?:per|an) hour|mph', 1.609344], ['meter a second', 'meters a second', '(?:meters?|metres?) (?:per|a) second|m/s', 3.6], ['knot', 'knots', 'knots?', 1.852]],
  area: [['square meter', 'square meters', 'square (?:meters?|metres?)', 1], ['square foot', 'square feet', 'square (?:foot|feet|ft)', 0.09290304], ['acre', 'acres', 'acres?', 4046.8564224], ['hectare', 'hectares', 'hectares?', 10000], ['square kilometer', 'square kilometers', 'square (?:kilomet(?:er|re)s?|kms?)', 1e6], ['square mile', 'square miles', 'square miles?', 2589988.110336]],
  heat: [['degree Celsius', 'degrees Celsius', '(?:degrees? )?(?:celsius|centigrade|c)', 1], ['degree Fahrenheit', 'degrees Fahrenheit', '(?:degrees? )?(?:fahrenheit|f)', 1]],
};
const FOUND = Object.entries(UNITS).flatMap(([group, list]) => list.map(([one, many, said, worth, british = worth]) => ({ group, one, many, worth, british, re: new RegExp(`^(?:${said})$`, 'i') })));
const unitsNamed = (said) => FOUND.filter((u) => u.re.test(said.trim().replace(/^°/, '')));

const WORD = `(?:an?|half|${Object.keys(TENS).join('|')}|${[...ONES].reverse().join('|')}|hundred|thousand|million)`;
const NUMBER = `(?:(?:-|minus )?\\d[\\d,]*(?:\\.\\d+)?(?: and a (?:half|quarter))?|(?:minus )?${WORD}(?:[ -](?:${WORD}|and|point|quarter))*)`;
/** "5", "minus 10", "two and a half", "half a", "one point five" */
function amount(said) {
  let t = String(said).toLowerCase().trim().replace(/(\d),(?=\d{3})/g, '$1');
  const sign = /^(?:minus |-)/.test(t) ? -1 : 1;
  t = t.replace(/^(?:minus |-)/, '');
  if (/^(?:a|an)$/.test(t)) return sign;
  if (/^half(?: an?)?$/.test(t)) return sign / 2;
  const half = / and a half$/.test(t) ? 0.5 : / and a quarter$/.test(t) ? 0.25 : 0;
  t = t.replace(/ and a (?:half|quarter)$/, '');
  const point = /^(.+) point (.+)$/.exec(t);
  if (point) {
    const after = point[2].split(' ').map((w) => ONES.indexOf(w));
    const whole = number(point[1]);
    return whole === null || after.some((n) => n < 0 || n > 9) ? null : sign * Number(`${whole}.${after.join('')}`);
  }
  const n = number(t);
  return n === null ? null : sign * (n + half);
}

/** A pint of 16 ounces or of 20? Cups and spoons are American anyway. */
const twoSizes = (a, b) => ![a, b].some((u) => /^(?:cup|tablespoon|teaspoon)$/.test(u.one)) && Math.abs((a.british / b.british) * (b.worth / a.worth) - 1) > 0.001;

function converted(n, from, to) {
  if (from.group !== 'heat') return (n * from.worth) / to.worth;
  return from.one === to.one ? n : /Celsius/.test(to.one) ? ((n - 32) * 5) / 9 : (n * 9) / 5 + 32;
}

const CONVERT = [
  // [pattern, which group holds the number, what it is in, what they want]
  [`^how many (.+?) (?:are |is )?(?:there )?(?:in|to|make|makes|make up) (${NUMBER}) (.+)$`, 2, 3, 1],
  [`^how many (.+?) (?:is|are|does) (${NUMBER}) (.+?)(?: make)?$`, 2, 3, 1],
  [`^(?:convert|change|turn) (${NUMBER}) (.+?) (?:to|into|in) (.+)$`, 1, 2, 3],
  [`^(?:what(?:'s| is| are)|how much (?:is|are)|how (?:long|far|heavy|hot|cold|tall|big) (?:is|are)|and)? ?(${NUMBER}) (.+?) (?:in|to|into|as) (.+)$`, 1, 2, 3],
  [`^(${NUMBER}) (.+?) (?:is|equals|makes) how many (.+)$`, 1, 2, 3],
].map(([re, ...at]) => [new RegExp(re, 'i'), ...at]);

/** "5 feet 11 inches", for how tall somebody is. */
function feet(metres) {
  const inches = Math.round(metres / 0.0254);
  return `${Math.floor(inches / 12)} feet ${inches % 12 || ''}`.trim() + (inches % 12 ? ` ${inches % 12 === 1 ? 'inch' : 'inches'}` : '');
}

function units(t) {
  let label = '';
  // Typed without a space: "180cm", "70kg", "10k".
  t = t.replace(/(\d)(?=(?:k|kms?|cms?|mms?|m|kgs?|g|lbs?|oz|ft|mph|kph|mls?|l)\b)/gi, '$1 ');
  // "5 foot 10 in centimetres", "5 feet and 10 inches"
  t = t.replace(/\b(\d+|\w+) ?(?:foot|feet|ft|')(?: and)? (\d+|\w+)(?: ?(?:inch(?:es)?|"))?(?= (?:in|to|into) )/i, (all, a, b) => {
    const f = amount(a), i = amount(b);
    if (f === null || i === null || i >= 12) return all;
    label = `${show(f)} foot ${show(i)}`;
    return `${f * 12 + i} inches`;
  });
  for (const [re, n, from, to] of CONVERT) {
    const m = re.exec(t);
    if (!m) continue;
    const much = amount(m[n]);
    if (much === null) continue;
    for (const a of unitsNamed(m[from])) {
      const b = unitsNamed(m[to]).find((u) => u.group === a.group && u.one !== a.one);
      if (!b || twoSizes(a, b)) continue;
      const v = converted(much, a, b);
      // "About" whenever the number he says is not the exact one: 176.37 is said as 176.4.
      const about = b.group === 'time' ? '' : Math.abs(v - Number(show(v).replace(/,/g, ''))) > 0.0002 && Math.abs(v) >= 1 ? 'about ' : '';
      const tall = b.one === 'foot' && a.group === 'length' && a.one !== 'inch' && v >= 3 && v < 9 ? `, or ${feet(much * a.worth)}` : '';
      return { answer: `${label || `${show(much)} ${Math.abs(much) === 1 || Math.abs(much) === 0.5 ? a.one : a.many}`} is ${about}${show(v)} ${show(v) === '1' ? b.one : b.many}${tall}.` };
    }
  }
  return null;
}

// --- percentages ------------------------------------------------------------------
const MONEY = '(?:[$£€] ?)?', CASH = '(?: ?(?:dollars?|pounds?|euros?|bucks|quid))?', PC = '(?: ?%| per ?cent)', BILL = '(?: (?:bill|check|cheque|tab|meal))?';
const SHARES = [
  // "20 percent of 50 dollars": the plain sum is done elsewhere, and the word for the money is in its way.
  [`^${NUMBER_('p')}${PC} of (?=.*(?:[$£€]|dollars?|pounds?|euros?|bucks|quid))${MONEY}${NUMBER_('n')}${CASH}$`, (p, n) => `${show((n * p) / 100)}.`],
  [`^${NUMBER_('p')}${PC} off(?: of)? ${MONEY}${NUMBER_('n')}${CASH}$`, (p, n) => `${show(n * (1 - p / 100))}. That’s ${show((n * p) / 100)} off.`],
  [`^(?:an? )?${NUMBER_('p')}${PC} tip (?:on|for|of) (?:an? |my |the )?${MONEY}${NUMBER_('n')}${CASH}${BILL}$`, (p, n) => `${show((n * p) / 100)}. With the tip that makes ${show(n * (1 + p / 100))}.`],
  [`^(?:the |a )?tip on (?:an? |my |the )?${MONEY}${NUMBER_('n')}${CASH}${BILL} at ${NUMBER_('p')}${PC}$`, (p, n) => `${show((n * p) / 100)}. With the tip that makes ${show(n * (1 + p / 100))}.`],
  [`^${MONEY}${NUMBER_('n')}${CASH} (?:plus|and|with|add) (?:an? )?${NUMBER_('p')}${PC}(?: (?:tax|vat|tip|on top))?$`, (p, n) => `${show(n * (1 + p / 100))}.`],
  [`^${MONEY}${NUMBER_('n')}${CASH} (?:minus|less|take away|with) (?:an? )?${NUMBER_('p')}${PC}(?: (?:discount|off))?$`, (p, n) => `${show(n * (1 - p / 100))}.`],
].map(([re, say]) => [new RegExp(re, 'i'), say]);
function NUMBER_(name) {
  return `(?<${name}>${NUMBER})`;
}
const PARTS = { half: 0.5, third: 1 / 3, quarter: 0.25, fifth: 0.2, tenth: 0.1, 'two thirds': 2 / 3, 'three quarters': 0.75 };
const PART = new RegExp(`^(?:a |one )?(${Object.keys(PARTS).reverse().join('|')}) of ${MONEY}${NUMBER_('n')}${CASH}$`, 'i');
const OF = [
  new RegExp(`^(?:percentage|percent|per cent) of ${NUMBER_('n')} is ${NUMBER_('k')}$`, 'i'),
  new RegExp(`^${NUMBER_('k')} is (?:what|which) (?:percentage|percent|per cent) of ${NUMBER_('n')}$`, 'i'),
  new RegExp(`^(?:percentage|percent|per cent) is ${NUMBER_('k')} (?:of|out of) ${NUMBER_('n')}$`, 'i'),
  new RegExp(`^${NUMBER_('k')} (?:out of|of) ${NUMBER_('n')} (?:as|in) (?:a )?(?:percentage|percent|per cent)$`, 'i'),
];

function shares(t) {
  const q = t.replace(/^(?:what(?:'s| is| would be| would)?|which|how much(?: is|'s| would be)?|calculate|work out|and) (?:be )?/i, '');
  for (const [re, say] of SHARES) {
    const m = re.exec(q);
    const p = m && amount(m.groups.p), n = m && amount(m.groups.n);
    if (m && p !== null && n !== null) return { answer: say(p, n) };
  }
  const part = PART.exec(q), whole = part && amount(part.groups.n);
  if (part && whole !== null) return { answer: `${show(whole * PARTS[part[1].toLowerCase()])}.` };
  for (const re of OF) {
    const m = re.exec(q);
    const k = m && amount(m.groups.k), n = m && amount(m.groups.n);
    if (m && k !== null && n) return { answer: `${show((k / n) * 100)}%.` };
  }
  return null;
}

// --- dates ------------------------------------------------------------------------
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const ORDINAL = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth'.split(' ');
const DAY = 864e5;
const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const apart = (a, b) => Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / DAY);

/** Easter Sunday (the Gregorian one). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(y, Math.floor(n / 31) - 1, (n % 31) + 1);
}
// Only those that fall on the same day everywhere. Mother's Day and Thanksgiving depend on where you live.
const HOLIDAYS = [
  [/^christmas(?: day)?|xmas$/, 'Christmas', (y) => new Date(y, 11, 25)], [/^christmas eve$/, 'Christmas Eve', (y) => new Date(y, 11, 24)], [/^boxing day$/, 'Boxing Day', (y) => new Date(y, 11, 26)],
  [/^new year'?s?(?: day)?$/, 'New Year’s Day', (y) => new Date(y, 0, 1)], [/^new year'?s? eve$/, 'New Year’s Eve', (y) => new Date(y, 11, 31)], [/^(?:st\.? |saint )?valentine'?s?(?: day)?$/, 'Valentine’s Day', (y) => new Date(y, 1, 14)],
  [/^halloween$/, 'Halloween', (y) => new Date(y, 9, 31)], [/^(?:st\.?|saint) patrick'?s?(?: day)?$/, 'St Patrick’s Day', (y) => new Date(y, 2, 17)], [/^april fools?'?s?(?: day)?$/, 'April Fools’ Day', (y) => new Date(y, 3, 1)],
  [/^easter(?: sunday)?$/, 'Easter', easter], [/^good friday$/, 'Good Friday', (y) => plus(easter(y), -2)], [/^easter monday$/, 'Easter Monday', (y) => plus(easter(y), 1)],
].map(([re, name, on]) => [new RegExp(`^(?:${re.source.replace(/^\^|\$$/g, '')})$`), name, on]);

const nth = (said) => {
  const m = /^(\d{1,2})(?:st|nd|rd|th)?$/.exec(said);
  if (m) return Number(m[1]);
  const [a, b] = said.split(/[ -]/);
  if (said === 'thirtieth') return 30;
  return b ? (TENS[a] || NaN) + ORDINAL.indexOf(b) + 1 : ORDINAL.indexOf(a) + 1 || NaN;
};
const ON = `(\\d{1,2}(?:st|nd|rd|th)?|(?:(?:twenty|thirty)[ -])?(?:${ORDINAL.join('|')}|thirtieth))`;
const DATED = [new RegExp(`^(?:the )?(${MONTHS.join('|')}) (?:the )?${ON}(?:,? (\\d{4}))?$`), new RegExp(`^(?:the )?${ON} (?:of )?(${MONTHS.join('|')})(?:,? (\\d{4}))?$`)];

/**
 * A day by name, or null when it could be two.
 * @returns { date, name, plain } where `plain` means that the name says the date already
 */
function dayOf(said, now) {
  const t = said.toLowerCase().trim(), today = day(now);
  if (t === 'today') return { date: today, name: 'Today' };
  if (t === 'tomorrow') return { date: plus(today, 1), name: 'Tomorrow' };
  if (t === 'yesterday') return { date: plus(today, -1), name: 'Yesterday' };
  if (t === 'the day after tomorrow') return { date: plus(today, 2), name: 'The day after tomorrow' };
  if (t === 'the day before yesterday') return { date: plus(today, -2), name: 'The day before yesterday' };
  let m = /^(?:in )?(.+?) (days?|weeks?|months?)(?:'? time| from (?:now|today)| (ago))?$/.exec(t);
  const n = m && (t.startsWith('in ') || /(?:time|from (?:now|today)|ago)$/.test(t)) ? amount(m[1]) : null;
  if (n !== null && n % 1 === 0 && !/month/.test(m[2])) return { date: plus(today, (m[3] ? -1 : 1) * n * (/week/.test(m[2]) ? 7 : 1)), name: '' };
  const about = /^(.+?)(?: (this year|next year|last year|\d{4}))?$/.exec(t), year = !about[2] ? 0 : about[2] === 'this year' ? now.getFullYear() : about[2] === 'next year' ? now.getFullYear() + 1 : about[2] === 'last year' ? now.getFullYear() - 1 : Number(about[2]);
  const coming = (on) => {
    const y = year || now.getFullYear(), date = on(y);
    return year || date >= today ? date : on(y + 1);
  };
  m = /^(?:this |the coming )?(\w+day)$/.exec(t);
  if (m && DAYS.includes(m[1])) {
    const k = (DAYS.indexOf(m[1]) - today.getDay() + 7) % 7;
    return k ? { date: plus(today, k), name: upper(m[1]) } : null; // today, or in a week?
  }
  // "Next Tuesday" is the one of next week, on which people do not agree when it is less than a week off: the answer names both.
  m = /^next (\w+day)$/.exec(t);
  if (m && DAYS.includes(m[1])) {
    const k = (DAYS.indexOf(m[1]) - today.getDay() + 7) % 7 || 7, date = plus(today, k);
    return { date, name: upper(m[1]), after: k < 7 ? plus(date, 7) : null };
  }
  for (const [re, name, on] of HOLIDAYS) if (re.test(about[1])) return { date: coming(on), name };
  for (const [k, re] of DATED.entries()) {
    m = re.exec(about[1]);
    if (!m) continue;
    const month = MONTHS.indexOf(k ? m[2] : m[1]), d = nth(k ? m[1] : m[2]);
    const on = (y) => new Date(y, month, d);
    const date = m[3] ? on(Number(m[3])) : coming(on);
    return date.getMonth() === month && d >= 1 ? { date, name: `${upper(MONTHS[month])} ${d}`, plain: true } : null;
  }
  return null;
}

const long = (d, now) => `${upper(DAYS[d.getDay()])}, ${upper(MONTHS[d.getMonth()])} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`}`;
const verb = (d, now) => (day(d) < day(now) ? 'was' : 'is');

/** "How long until 5": to the next time the clock shows that. */
function until([, at, min = '0', half = ''], now) {
  const named = { noon: 12, midday: 12, midnight: 0 }[at.toLowerCase()], h = named ?? Number(at), part = /^[ap]/i.exec(half)?.[0].toLowerCase();
  if (h > 23 || Number(min) > 59 || (part && (h < 1 || h > 12))) return null;
  const open = named === undefined && !part && h >= 1 && h <= 12, hour = part ? (h % 12) + (part === 'p' ? 12 : 0) : h;
  const next = (x) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), x, Number(min));
  const then = (open ? [h % 12, (h % 12) + 12, (h % 12) + 24] : [hour, hour + 24]).map(next).find((d) => d > now);
  const left = Math.ceil((then - now) / 60000), hours = Math.floor(left / 60), minutes = left % 60;
  const say = [hours && `${hours} ${hours === 1 ? 'hour' : 'hours'}`, minutes && `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`].filter(Boolean).join(' and ');
  return { answer: `${say} until ${named !== undefined ? at.toLowerCase() : then.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.` };
}

function dates(t, now) {
  let m;
  t = t.replace(/^what(?:'s| is| was) (yesterday|tomorrow)'s (?:date|day)$/i, "what's the date $1");
  if (/^(?:what|which) year is (?:it|this)(?: now)?$/i.test(t)) return { answer: `It’s ${now.getFullYear()}.` };
  if (/^(?:what|which) month is (?:it|this)(?: now)?$/i.test(t)) return { answer: `It’s ${upper(MONTHS[now.getMonth()])}.` };
  // Weeks are counted from Monday, and the first has the first Thursday of the year in it.
  if (/^(?:what|which) (?:calendar )?week(?: number)?(?: (?:of the year )?(?:is (?:it|this)|are we in))?(?: now)?$|^what(?:'s| is) the week number$/i.test(t)) {
    const monday = plus(day(now), -((now.getDay() + 6) % 7)), thursday = plus(monday, 3), date = (d) => `${upper(MONTHS[d.getMonth()])} ${d.getDate()}`;
    return { answer: `It’s week ${Math.floor(apart(new Date(thursday.getFullYear(), 0, 1), thursday) / 7) + 1}, Monday, ${date(monday)}, to Sunday, ${date(plus(monday, 6))}.` };
  }
  m = /^how (?:long|many (?:hours|minutes))(?:'s| is)?(?: (?:are there|is it|is there|is left|do i have|have i got))?(?: left)? (?:until|till|til|to|before) (?:it's )?(\d{1,2}|noon|midday|midnight)(?:[:. ](\d{2}))?(?: ?(o'clock|[ap]\.?m\.?))?$/i.exec(t);
  if (m) return until(m, now);
  m = /^how many (days|weeks|sleeps) (?:are there |is it |are left |left |do i have |have i got )*(?:until|till|til|to|before) (.+)$/i.exec(t) || /^how (long|far)(?:'s| is)?(?: it)? (?:until|till|til|to|before|away is|off is) (.+)$/i.exec(t);
  if (m) {
    // "Until June" is until it begins.
    const month = MONTHS.includes(m[2].toLowerCase().replace(/^the (?:start|beginning) of /, '')), to = dayOf(month ? `${m[2].replace(/^the (?:start|beginning) of /i, '')} 1` : m[2].replace(/ from (?:now|today)$/, ''), now), n = to && apart(now, to.date);
    if (!to || !to.name || to.after || n < 0) return null;
    if (n === 0) return { answer: `${to.name} is today.`, mood: 'happy' };
    const weeks = /week/i.test(m[1]) ? Math.floor(n / 7) : 0, left = n % 7;
    const days = `${n} ${n === 1 ? 'day' : 'days'}`;
    return { answer: weeks ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'}${left ? ` and ${left} ${left === 1 ? 'day' : 'days'}` : ''} until ${to.name}.` : `${days} until ${to.name}.` };
  }
  // Someone's age by the year they were born in. The birthday may be over or still to come.
  m = /^how old (?:is|am|are|would|will)(?: (?:someone|somebody|a person|anyone|i|you|be))*(?: (?:if|when|who|that))*(?: i)?(?: (?:is|was|were|am))? born in (1[89]\d\d|20\d\d)(?: now| today| this year)?$/i.exec(t) || /^(?:i|he|she) was born in (1[89]\d\d|20\d\d),? how old (?:am|is) (?:i|he|she)$/i.exec(t);
  if (m && Number(m[1]) <= now.getFullYear()) {
    const age = now.getFullYear() - Number(m[1]);
    return { answer: age < 1 ? 'Not one year old yet.' : `${age}, or ${age - 1} if the birthday is still to come this year.` };
  }
  m = /^how many days (?:are )?(?:there )?(?:in|has) (january|february|march|april|may|june|july|august|september|october|november|december)$/i.exec(t);
  if (m) {
    const k = MONTHS.indexOf(m[1].toLowerCase());
    return { answer: `${upper(MONTHS[k])} has ${new Date(now.getFullYear(), k + 1, 0).getDate()} days${k === 1 ? ' this year' : ''}.` };
  }
  m = /^how many days (?:are )?(?:there )?between (.+) and (.+)$/i.exec(t);
  if (m) {
    const a = dayOf(m[1], now), b = dayOf(m[2], now);
    if (!a?.name || !b?.name || a.after || b.after) return null;
    return { answer: `${Math.abs(apart(a.date, b.date))} days.` };
  }
  m = /^(?:(?:what|which) (?:day|weekday|day of the week|date)(?:'s| is| was| will| does| did)|when(?:'s| is| was)|what(?:'s| is| was| will) the (?:date|day)(?: be)?(?: for)?|on (?:what|which) day (?:is|does)) (?:it )?(.+?)(?: (?:fall|be|land)(?: on)?)?$/i.exec(t);
  if (!m) return null;
  const said = m[1].replace(/^(?:be )?(?:on )?/i, '');
  const to = dayOf(said, now);
  if (!to || /^today$/i.test(said)) return null; // the clock on this machine says that
  // "When was Easter" means the one gone by, and only the coming one is worked out here.
  if (/^when was\b/i.test(t) && day(to.date) > day(now)) return null;
  if (to.after) return { answer: `This ${to.name} is ${long(to.date, now).replace(/^\w+, /, '')}, and the one after is ${long(to.after, now).replace(/^\w+, /, '')}.` };
  if (to.plain) return { answer: `${to.name}${to.date.getFullYear() === now.getFullYear() ? '' : `, ${to.date.getFullYear()}`} ${verb(to.date, now)} a ${upper(DAYS[to.date.getDay()])}.` };
  return { answer: `${to.name && !DAYS.includes(to.name.toLowerCase()) ? `${to.name} ${verb(to.date, now)}${/^(?:the day|tomorrow|yesterday)/i.test(to.name) ? '' : ' on'} ` : `${verb(to.date, now) === 'was' ? 'That was' : 'That’s'} `}${long(to.date, now)}.` };
}

// --- the time somewhere else ---------------------------------------------------------
// Cities that have no zone of their own, and countries with one time for all.
const PLACES = {
  'America/New_York': 'new york city|nyc|boston|washington dc|miami|atlanta|philadelphia|orlando|florida|eastern time|the east coast|montreal|ottawa', 'America/Chicago': 'dallas|houston|austin|texas|new orleans|minneapolis|central time', 'America/Denver': 'colorado|salt lake city|mountain time',
  'America/Los_Angeles': 'la|san francisco|san diego|seattle|california|las vegas|vegas|silicon valley|pacific time|the west coast', 'Pacific/Honolulu': 'hawaii', 'America/Mexico_City': 'mexico city', 'America/Sao_Paulo': 'sao paulo|são paulo|rio|rio de janeiro', 'America/Argentina/Buenos_Aires': 'buenos aires|argentina',
  'Europe/London': 'england|the uk|uk|britain|great britain|scotland|wales|manchester|edinburgh|glasgow|liverpool', 'Europe/Dublin': 'ireland', 'Europe/Paris': 'france|lyon|marseille|nice', 'Europe/Berlin': 'germany|munich|hamburg|frankfurt|cologne', 'Europe/Madrid': 'barcelona|seville|valencia', 'Europe/Rome': 'italy|milan|venice|florence|naples',
  'Europe/Amsterdam': 'the netherlands|netherlands|holland|rotterdam', 'Europe/Brussels': 'belgium', 'Europe/Zurich': 'switzerland|geneva', 'Europe/Vienna': 'austria', 'Europe/Stockholm': 'sweden', 'Europe/Oslo': 'norway', 'Europe/Copenhagen': 'denmark', 'Europe/Helsinki': 'finland', 'Europe/Warsaw': 'poland|krakow', 'Europe/Athens': 'greece', 'Europe/Kiev': 'kyiv|ukraine', 'Europe/Istanbul': 'turkey', 'Europe/Prague': 'the czech republic', 'Europe/Budapest': 'hungary', 'Europe/Bucharest': 'romania',
  'Asia/Tokyo': 'japan|osaka|kyoto', 'Asia/Seoul': 'south korea|korea', 'Asia/Shanghai': 'china|beijing', 'Asia/Calcutta': 'kolkata|india|mumbai|delhi|new delhi|bangalore|bengaluru|chennai|hyderabad', 'Asia/Dubai': 'abu dhabi|the uae|uae', 'Asia/Jerusalem': 'israel|tel aviv', 'Asia/Karachi': 'pakistan|lahore', 'Asia/Bangkok': 'thailand|phuket', 'Asia/Manila': 'the philippines|philippines', 'Asia/Saigon': 'ho chi minh city|vietnam|hanoi', 'Asia/Taipei': 'taiwan', 'Asia/Riyadh': 'saudi arabia', 'Asia/Dhaka': 'bangladesh',
  'Australia/Sydney': 'canberra', 'Pacific/Auckland': 'new zealand|wellington', 'Africa/Cairo': 'egypt', 'Africa/Johannesburg': 'south africa|cape town', 'Africa/Lagos': 'nigeria', 'Africa/Nairobi': 'kenya', 'Africa/Casablanca': 'morocco|marrakech', UTC: 'utc|gmt|greenwich',
};
// There are two of these, and people mean the other one often enough. Some are names in the list of time zones.
const TWICE = /^(?:washington|portland|birmingham|san juan|san luis|cordoba|merida|petersburg|center|knox|easter)$/;
let zones = null;
function zoneOf(place) {
  if (!zones) {
    zones = new Map();
    // "Louisville" and such are the last part of the name, and a city can be there once only.
    for (const z of Intl.supportedValuesOf('timeZone')) if (/^(?:Africa|America|Asia|Atlantic|Australia|Europe|Pacific|Indian)\//.test(z)) zones.set(z.split('/').at(-1).replace(/_/g, ' ').toLowerCase(), z);
    for (const [z, names] of Object.entries(PLACES)) for (const n of names.split('|')) zones.set(n, z);
  }
  const name = place.toLowerCase().replace(/[.]/g, '').trim();
  return (!TWICE.test(name) && zones.get(name)) || null;
}

function elsewhere(t, now) {
  const m = /^(?:what(?:'s| is) the (?:current |local )?time(?: right now)?|what time(?: is it| it is|'s it)?(?: right now)?|(?:the |current )?time|(?:tell|show|give) me the (?:current |local )?time|do you know what time it is) (?:over )?in (.{2,30}?)(?: (?:right )?now| at the moment| currently| today)?$/i.exec(t);
  const zone = m && zoneOf(m[1]);
  if (!zone) return null;
  const there = new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', minute: '2-digit', hourCycle: undefined }).format(now);
  const dayThere = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'long' }).format(now), here = upper(DAYS[now.getDay()]);
  const name = m[1].replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()).replace(/^The /, 'the ').replace(/^(?:Uk|Uae|Nyc|La|Utc|Gmt)$/i, (w) => w.toUpperCase()).replace(/ (?:Dc)$/, ' DC');
  return { answer: `It’s ${there}${dayThere === here ? '' : ` on ${dayThere}`} in ${name}.` };
}

// --- the rest -------------------------------------------------------------------------
const NOT_SPELLED = /^(?:it|that|this|them|these|those|check|checker|my|his|her|your|their name|a|the|out|cast|bound|correctly|right|better|so|well|casters?)\b/i;
// Bob spells what he heard, and nobody can hear which of these was meant.
const SOUNDS_LIKE = new Set('their there they\'re your you\'re its it\'s here hear where wear ware which witch whether weather write right rite know new knew see sea buy bye principal principle affect effect stationery stationary compliment complement piece peace break brake weak week meet meat mail male pair pear pare bare bear stair stare flour flower hole whole threw through allowed aloud capital capitol council counsel desert dessert sight site cite waist waste steel steal sell cell sent scent cent son sun tail tale plain plane rain reign rein role roll heal heel mourning morning practice practise licence license idle idol lesson lessen course coarse board bored cereal serial patience patients presence presents accept except berry bury bold bowled fair fare great grate knight night knot not made maid one won pole poll road rode rowed sauce source sore soar steak stake tide tied vain vein vane waive wave who\'s whose led lead past passed cue queue current currant discreet discrete draft draught ensure insure foreword forward hoard horde pedal peddle profit prophet storey story than then to too two'.split(' '));
function spelling(t) {
  const m = /^(?:how (?:do|would|should) (?:you|i|we) spell|how(?:'s| is)|spell|what's the spelling of|what is the spelling of|how to spell) (?:the word )?["“]?([\p{L}'’-]+(?: [\p{L}'’-]+)??)["”]?(?: (spelled|spelt))?$/iu.exec(t);
  if (!m || (/^how(?:'s| is) /i.test(t) && !m[2]) || NOT_SPELLED.test(m[1]) || SOUNDS_LIKE.has(m[1].toLowerCase())) return null;
  // Caitlin or Kaitlyn? A name is spelled the way its owner does.
  if (/^\p{Lu}/u.test(m[1]) && ![...DAYS, ...MONTHS].includes(m[1].toLowerCase())) return null;
  const letters = m[1].toUpperCase().replace(/[^\p{L} ]/gu, '');
  if (letters.length < 3 || letters.length > 30) return null;
  return { answer: `${upper(m[1])}: ${letters.split(' ').map((w) => [...w].join(', ')).join('; ')}.` };
}

const roll = (n) => 1 + Math.floor(Math.random() * n);
function chance(t) {
  if (/^(?:flip|toss) (?:me )?a coin$|^heads or tails$/i.test(t)) return { answer: roll(2) === 1 ? 'Heads.' : 'Tails.', about: 'coin', mood: 'happy' };
  const dice = /^(?:roll|throw) (?:me )?(?:(a|one|two|the) )?(die|dice)$/i.exec(t);
  if (dice) {
    if (!/two/i.test(dice[1] || '')) return { answer: `${roll(6)}!`, about: 'dice', mood: 'happy' };
    const [a, b] = [roll(6), roll(6)];
    return { answer: `${a} and ${b}, that’s ${a + b}.`, about: 'dice', mood: 'happy' };
  }
  const m = new RegExp(`^(?:(?:pick|choose|give me|say|tell me|think of) (?:a|any|me a) (?:random )?|(?:a )?random )number (?:between|from) (${NUMBER}) (?:and|to) (${NUMBER})$`, 'i').exec(t);
  const [a, b] = m ? [amount(m[1]), amount(m[2])] : [];
  return m && Number.isInteger(a) && Number.isInteger(b) && a < b ? { answer: `${a + roll(b - a + 1) - 1}.`, about: 'number', mood: 'happy' } : null;
}

// What Bob himself has used up. parts/spending.js keeps the books and answers.
const SPENT = /^(?:how much|what) (?:money )?(?:(?:have|did|do) you cost(?: me)?|(?:have i|did i|have we|am i|are we) (?:spent|spend|spending)(?: on (?:you|bob))|(?:has|did) (?:talking to you|this session|this chat|using you) cost(?: me)?)(?: (?:so far|today|now|already|until now|this time|to (?:run|use)))*$/i;
// "This" may just as well be the kitchen on screen, so it counts only right after a job.
const JUST_NOW = /^(?:and )?(?:how much|what) (?:did|has) (?:that|this)(?: (?:job|one|last one|request))? cost(?: me| us)?(?: so far)?$/i;

/** Cuts the sentence down to its question. */
const bare = (text) => text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|and|well|oh)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you (?:please )?(?:tell me |work out |calculate |check )?|(?:please )?tell me |do you know |quickly |please )?/i, '').replace(/(?:[\s,]+(?:please|for me|bob|thanks|again|exactly|roughly))+$/i, '');

/** Whether they ask what Bob has cost: 'all' of it, 'that' last thing, or ''. */
function aboutCost(text) {
  const t = bare(text);
  return SPENT.test(t) ? 'all' : JUST_NOW.test(t) ? 'that' : '';
}

/**
 * An answer that takes no more than arithmetic, a calendar or a clock, or null.
 * @param spoken when typed, "how do you spell" comes with a guess that may be wrong
 */
function facts(text, { now = new Date(), spoken = false } = {}) {
  const t = bare(text);
  if (t.length < 4 || t.length > 90) return null;
  const found = shares(t) || units(t) || dates(t, now) || elsewhere(t, now) || (spoken && spelling(t)) || chance(t);
  return found ? { mood: 'happy', ...found } : null;
}

module.exports = { facts, SOUNDS_LIKE, aboutCost, units, dates, dayOf, easter, zoneOf, amount };
