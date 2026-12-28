'use strict';
// "Last summer", "in July 2019", "at Christmas", "before 2015": which photos a time stands for. Spans are in the time
// that the clock of the camera showed (see facts.js). A month or a feast without a year stands for that of every year.
const { past } = require('../rewind/times');
const { wall } = require('./facts');

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const BIG = MONTHS.map((m) => m[0].toUpperCase() + m.slice(1));
const MONTH = MONTHS.map((m) => (m.length > 4 ? `${m}|${m.slice(0, 3)}` : m)).join('|') + '|sept';
const SEASON = { spring: [2, 5], summer: [5, 8], autumn: [8, 11], fall: [8, 11], winter: [11, 14] };
const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'], QUARTER = { first: 1, second: 2, third: 3, fourth: 4, last: 4 };
const DAY = 864e5, Y = '((?:19|20)\\d\\d)';
const at = (y, m, d = 1) => Date.UTC(y, m, d);
/** Easter Sunday, after Gauss. */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7, f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114;
  return at(y, Math.floor(f / 31) - 1, (f % 31) + 1);
}
// Feasts: the words for one, and its days in a year.
/** "A Christmas tree" is something to see, and hangs in many a November. */
const THINGS = 'trees?|lights?|markets?|decorations?|presents?|gifts?|cookies|cakes?|eggs?|bunn(?:y|ies)|baskets?|costumes?|pumpkins?|sweaters?|jumpers?|stockings?|ornaments?|cards?|wreaths?|turkeys?|parades?|fireworks';
const FEASTS = [
  ['Christmas', "christmas(?: (?:time|eve|day|season))?|xmas", (y) => [at(y, 11, 20), at(y, 11, 28)]],
  ['New Year', "new year'?s?(?: (?:eve|day))?", (y) => [at(y, 11, 31), at(y + 1, 0, 2)]],
  ['Halloween', 'halloween', (y) => [at(y, 9, 29), at(y, 10, 2)]],
  ['Easter', 'easter(?: (?:sunday|monday|weekend))?', (y) => [easter(y) - 3 * DAY, easter(y) + 2 * DAY]],
  ['Valentine’s Day', "valentine'?s(?: day)?", (y) => [at(y, 1, 14), at(y, 1, 15)]],
  ['Thanksgiving', 'thanksgiving', (y) => { const d = at(y, 10, 1), first = d + ((4 - new Date(d).getUTCDay() + 7) % 7) * DAY; return [first + 21 * DAY, first + 25 * DAY]; }],
];

/**
 * @param south their photos are mostly from below the equator, where summer is in January
 * @returns { spans: [[from, to]], label, rest: the text without it } or null
 */
function when(text, now = Date.now(), { south = false } = {}) {
  const today = new Date(now), year = today.getFullYear(), t = ` ${text} `;
  const season = (name) => (south ? [[2, 5], [5, 8], [8, 11], [11, 14]] : [[8, 11], [11, 14], [2, 5], [5, 8]])[['autumn', 'winter', 'spring', 'summer'].indexOf(name === 'fall' ? 'autumn' : name)];
  const BEFORE = "(?:\\b(?:only |just )?(?:taken |shot |made )?(?:from|in|of|during|over|on|at|back in|around|dated)(?: the)?(?: year)? )?";
  const find = (body, fn) => {
    const re = new RegExp(`${BEFORE}\\b(?:${body})\\b(?:'s)?(?! ?[%$€°])`, 'i'), m = re.exec(t), got = m && fn(m);
    return got && { ...got, rest: `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() };
  };
  const years = (fn) => { const out = []; for (let y = 1990; y <= year; y++) out.push(fn(y)); return out.filter(([a]) => a <= now + DAY); };
  const mo = (s) => MONTHS.findIndex((m) => m.startsWith(s.toLowerCase().slice(0, 3)));
  const last = (from) => (from(year)[0] > now ? from(year - 1) : from(year)); // the one that there has been
  const which = (word, from, name) => {
    const w = (word || '').toLowerCase(), y = /last|past|previous/.test(w) ? (from(year)[1] > now ? year - 1 : year) : null;
    return y ? { spans: [from(y)], label: name === 'Winter' ? cold(new Date(from(y)[0]).getUTCFullYear()) : `${name} ${new Date(from(y)[0]).getUTCFullYear()}` } : /this/.test(w) ? { spans: [last(from)], label: `This ${name[0].toLowerCase()}${name.slice(1)}` } : null;
  };
  const cold = (y) => (south ? `Winter ${y}` : `Winter ${y}–${String(y + 1).slice(2)}`);
  const cap = (s) => s[0].toUpperCase() + s.slice(1).toLowerCase();

  /** One day by its numbers, or null when there is no such day. */
  const one = (y, m, d) => { const from = at(y, m, d), x = new Date(from); return x.getUTCMonth() === m && x.getUTCDate() === d ? { spans: [[from, from + DAY]], label: `${BIG[m]} ${d}, ${y}` } : null; };
  const full = (y) => (+y < 100 ? (+y > 50 ? 1900 : 2000) + +y : +y);
  /** From the first of one month to the end of another, which may lie in the next year. */
  const months = (a, b, y1, y2) => { const [m, n] = [mo(a), mo(b)], from = y1 ? +y1 : y2 && m > n ? +y2 - 1 : +y2; return { m, n, span: (y) => [at(y, m), at(y2 ? +y2 : m > n ? y + 1 : y, n + 1)], from }; };
  const D = '(\\d{1,2})(?:st|nd|rd|th)?', TO = ' ?(?:-|–|to|and|until|till|through) ?';

  const numbers = find(`${Y}-(\\d\\d)-(\\d\\d)`, (m) => one(+m[1], m[2] - 1, +m[3]))
    // 24.12.2019 begins with the day. 12/24/2019 begins with the month, unless there is no such month.
    || find('(\\d{1,2})([./])(\\d{1,2})\\2(\\d{4}|\\d{2})', (m) => { const [a, b, y] = [+m[1], +m[3], full(m[4])]; return m[2] === '.' || a > 12 ? one(y, b - 1, a) : one(y, a - 1, b); });
  if (numbers || /(?<!\d)\d{1,2}([./])\d{1,2}\1(?:\d{4}|\d{2})(?!\d)/.test(t)) return numbers; // the 31st of February is no day, and not the whole year either
  return find(`(?:between |from )?(${MONTH})\\.? ${D}(?:,? ${Y})?${TO}(?:(${MONTH})\\.? )?${D},? ${Y}`, (m) => { const b = one(+m[6], mo(m[4] || m[1]), +m[5]), a = one(+(m[3] || m[6]), mo(m[1]), +m[2]); return a && b && { spans: [[a.spans[0][0], b.spans[0][1]]], label: `${BIG[mo(m[1])]} ${+m[2]}${m[3] && m[3] !== m[6] ? `, ${m[3]}` : ''} to ${m[4] ? `${BIG[mo(m[4])]} ` : ''}${+m[5]}, ${m[6]}` }; })
    || find(`(?:between |from )?(${MONTH})\\.?(?: ${Y})?${TO}(${MONTH})\\.?,? ${Y}`, (m) => { const { span, from } = months(m[1], m[3], m[2], m[4]); return { spans: [span(from)], label: `${BIG[mo(m[1])]}${from === +m[4] ? '' : ` ${from}`} to ${BIG[mo(m[3])]} ${m[4]}` }; })
    || (/\b(?:between|from|in|during)\b/i.test(t) ? find(`(?:between |from )?(${MONTHS.join('|')})${TO}(${MONTHS.join('|')})`, (m) => { const { span } = months(m[1], m[2]); return { spans: years(span), label: `${BIG[mo(m[1])]} to ${BIG[mo(m[2])]}` }; }) : null)
    || find(`(?:Q([1-4])|(?:the )?(first|second|third|fourth|last) quarter)(?: of)?,? ${Y}`, (m) => { const q = +m[1] || QUARTER[m[2].toLowerCase()]; return { spans: [[at(+m[3], q * 3 - 3), at(+m[3], q * 3)]], label: `${BIG[q * 3 - 3]} to ${BIG[q * 3 - 1]} ${m[3]}` }; })
    || find(`(?:the )?(${NTH.join('|')}) (?:of )?(${MONTH})\\.?,? ${Y}|(${MONTH}) the (${NTH.join('|')}),? ${Y}`, (m) => one(+(m[3] || m[6]), mo(m[2] || m[4]), NTH.indexOf((m[1] || m[5]).toLowerCase()) + 1))
    || find(`(?:between |from )?${Y} ?(?:-|–|to|and|until|till|through) ?${Y}`, (m) => ({ spans: [[at(+m[1], 0), at(+m[2] + 1, 0)]], label: `${m[1]} to ${m[2]}` }))
    || find(`(?:before|until|up to|older than|prior to) ${Y}`, (m) => ({ spans: [[0, at(+m[1], 0)]], label: `Before ${m[1]}` }))
    || find(`(?:since|after|newer than) ${Y}`, (m) => ({ spans: [[at(+m[1] + (/after|newer/i.test(m[0]) ? 1 : 0), 0), Infinity]], label: `${/after|newer/i.test(m[0]) ? 'After' : 'Since'} ${m[1]}` }))
    || find(`(${MONTH})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (?:of )?${Y}|(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTH})\\.?,? ${Y}`, (m) => {
      const [name, d, y] = m[1] ? [m[1], m[2], m[3]] : [m[5], m[4], m[6]], from = at(+y, mo(name), +d);
      return { spans: [[from, from + DAY]], label: `${BIG[mo(name)]} ${+d}, ${y}` };
    })
    // "December 24" without a year is that day of every year. "May 5" needs a word before it, or it is "may".
    || find(`(${MONTH})\\.? ${D}(?! ?(?:${MONTH}|\\d))|(?<![\\d.] ?)${D}(?: of)? (${MONTH})(?!\\.?,? (?:of )?(?:19|20)\\d\\d)`, (m) => {
      const name = m[1] || m[4], d = +(m[2] || m[3]);
      if (d < 1 || d > 31 || (/^ma[yr]/i.test(name) && !/\b(?:on|from|of|taken|every)\b/i.test(m[0]))) return null;
      return { spans: years((y) => [at(y, mo(name), d), at(y, mo(name), d + 1)]), label: `${BIG[mo(name)]} ${d}` };
    })
    || find(`(${MONTH})\\.?(?: of)?,? ${Y}`, (m) => ({ spans: [[at(+m[2], mo(m[1])), at(+m[2], mo(m[1]) + 1)]], label: `${BIG[mo(m[1])]} ${m[2]}` }))
    || find(`(?:the )?(spring|summer|autumn|fall|winter)(?: of)?,? ${Y}`, (m) => { const [a, b] = season(m[1].toLowerCase()); return { spans: [[at(+m[2], a), at(+m[2], b)]], label: /winter/i.test(m[1]) ? cold(+m[2]) : `${cap(m[1])} ${m[2]}` }; })
    || FEASTS.reduce((had, [name, said, days]) => had || find(`(?:${said})(?: (?:of |in )?${Y})`, (m) => ({ spans: [days(+m[1])], label: `${name} ${m[1]}` })) || find(`(last|this|past) (?:year'?s )?(?:${said})`, (m) => which(m[1], days, name)), null)
    || find(`(last|this|past|previous) (spring|summer|autumn|fall|winter)`, (m) => { const [a, b] = season(m[2].toLowerCase()); return which(m[1], (y) => [at(y, a), at(y, b)], cap(m[2])); })
    || find(`(last|this|past) (${MONTH})(?! ?\\d)`, (m) => which(m[1], (y) => [at(y, mo(m[2])), at(y, mo(m[2]) + 1)], BIG[mo(m[2])]))
    || find(`(?:the )?(?:last|past) (two|three|four|five|six|seven|eight|nine|ten|\\d{1,2}) years`, (m) => ({ spans: [[wall(now) - (COUNT[m[1].toLowerCase()] || +m[1]) * 365.25 * DAY, Infinity]], label: `Last ${m[1].toLowerCase()} years` }))
    || find(`(?:last|this|past|previous) year`, (m) => { const y = year - (/this/i.test(m[0]) ? 0 : 1); return { spans: [[at(y, 0), at(y + 1, 0)]], label: String(y) }; })
    || find(`(an?|one|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2}) years? ago`, (m) => { const y = year - (COUNT[m[1].toLowerCase()] || +m[1] || 1); return { spans: [[at(y, 0), at(y + 1, 0)]], label: String(y) }; })
    || find(`${Y}`, (m) => ({ spans: [[at(+m[1], 0), at(+m[1] + 1, 0)]], label: m[1] }))
    || find(`the ((?:19|20)?[89012]0)'?s`, (m) => { const y = +m[1] < 100 ? (+m[1] > 30 ? 1900 : 2000) + +m[1] : +m[1]; return { spans: [[at(y, 0), at(y + 10, 0)]], label: `The ${y}s` }; })
    || FEASTS.reduce((had, [name, said, days]) => had || find(`(?:every )?(?:${said})(?! (?:${THINGS}))`, () => ({ spans: years(days), label: name, soft: true })), null)
    || (/\b(?:from|in|during|taken|every|over|only)(?: the)? (?:last |every )?(?:spring|summer|autumn|fall|winter)\b/i.test(t) ? find(`(?:every )?(spring|summer|autumn|fall|winter)`, (m) => { const [a, b] = season(m[1].toLowerCase()); return { spans: years((y) => [at(y, a), at(y, b)]), label: cap(m[1]), soft: true }; }) : null)
    || (/\b(?:from|in|during|taken|every)(?: every)? (?:january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(t) ? find(`(?:every )?(${MONTHS.join('|')})`, (m) => ({ spans: years((y) => [at(y, mo(m[1])), at(y, mo(m[1]) + 1)]), label: BIG[mo(m[1])] })) : null)
    || recent(text, now);
}

/** Yesterday, last week, on Sunday, three weeks ago: as Rewind understands them. Only where a time is plainly meant. */
function recent(text, now) {
  if (!/\b(?:today|yesterday|last (?:night|week|weekend|month)|this (?:week|weekend|month|morning|afternoon|evening)|(?:day|week|weekend) before (?:last|yesterday)|(?:days?|weeks?|months?) ago|the (?:last|past) (?:few |\w+ )?(?:days|weeks)|(?:last|on|from|this) (?:mon|tues|wednes|thurs|fri|satur|sun)day|the other day|recently|lately|(?:from|over|at) the weekend)\b/i.test(text)) return null;
  const months = /\b(?:the )?(?:last|past) (two|three|four|five|six|\d{1,2}) months\b/i.exec(text);
  const p = months ? { from: now - (COUNT[months[1].toLowerCase()] || +months[1]) * 30.4 * DAY, to: now, label: months[0], rest: text.replace(months[0], ' ') } : past(text, now);
  if (!p) return null;
  const said = /\b(?:last|this) (?:weekend|week|month)\b/i.exec(text), label = said && said[0].toLowerCase().endsWith(p.label.toLowerCase().split(' ').at(-1)) ? said[0].toLowerCase() : p.label.replace(/^(?:on|in|at) (?:the )?(?=\p{L})/iu, '');
  return { spans: [[wall(p.from), wall(p.to)]], label: label[0].toUpperCase() + label.slice(1), rest: p.rest.replace(/\b(?:only |just )?(?:taken |shot )?(?:from|in|on|of|during|at)\s*$/i, '').replace(/\s+/g, ' ').trim() };
}

/** What is left in a sentence and is plainly meant as a time, though nobody could say which. @returns { said, rest } or null */
function unread(text) {
  const m = /\b(?:(?:taken |shot )?(?:from |in |on |between |before |after |since |until )(?:the )?)?(?:\d{1,4}[./-]\d{1,2}(?:[./-]\d{1,4})?|(?:19|20)\d\d|q[1-4])\b/i.exec(text)
    || /\b(?:before|after|since|until|during) (?:(?:my|our|the) (?:\p{L}+ ){0,2}?(?:trip|holidays?|vacation|wedding|birthday|birth|move|surgery|baby|graduation|party|visit|war|pandemic|lockdown|accident|exams?|job)\b|(?:i|we|he|she|they) \p{L}+).*$/iu.exec(text)
    || new RegExp(`\\b(?:between|from|since|until) (?:${MONTHS.join('|')})\\b(?:.*\\b(?:${MONTHS.join('|')}))?`, 'i').exec(text);
  return m && { said: m[0].trim(), rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() };
}

const within = (taken, { spans }) => spans.some(([a, b]) => taken >= a && taken < b);

module.exports = { when, within, unread };
