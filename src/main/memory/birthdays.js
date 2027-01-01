'use strict';
// "Mum's birthday is on June 12": told once, and it belongs to the answer about that day like anything in the calendar.
const { toYou } = require('./facts');
const { dayOf, clock } = require('../connect/days');

const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const MONTH = `(${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|')}|sept)\\.?`, DAY = '(\\d{1,2})(?:st|nd|rd|th)?';
const ON = new RegExp(`\\b${MONTH} (?:the )?${DAY}\\b(?!:)|\\b${DAY}\\.? (?:of )?${MONTH}(?![a-z])`, 'i');
const WHO = [/^(.{1,40}?)['’]s?\s+birthday\b/i, /^(my|your) birthday\b/i, /^(.{1,40}?)\s+(?:was|were|is) born\b/i, /^(.{1,40}?)\s+has (?:his|her|their|a)?\s*birthday\b/i, /\bbirthday of (.{1,30}?)(?: is\b|:|$)/i];

/** @returns { who, month: 0 to 11, day } of a remembered sentence, or null */
function birthday(text) {
  const t = String(text || '').trim();
  if (!/\bbirthday\b|\bborn\b/i.test(t)) return null;
  const on = ON.exec(t), who = WHO.map((re) => re.exec(t)).find(Boolean)?.[1];
  if (!on || !who) return null;
  const month = MONTHS.findIndex((m) => m.startsWith((on[1] || on[4]).toLowerCase().slice(0, 3))), day = Number(on[2] || on[3]);
  return month < 0 || day < 1 || day > 31 ? null : { who: toYou(who.replace(/^(?:the user)(?:['’]s)?\b/i, 'your')).trim().replace(/^you$/i, 'your'), month, day };
}

/** Those within [from, to), each with its day. 29 February is kept on the 28th where there is none. */
function within(facts, from, to) {
  const out = [];
  for (const f of facts) {
    const b = birthday(f.text ?? f);
    if (!b) continue;
    for (let d = dayOf(from), n = 0; +d < to && n < 32; n++, d = dayOf(d, 1)) {
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      if (d.getMonth() === b.month && d.getDate() === Math.min(b.day, last)) out.push({ ...b, at: +d });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/**
 * The sentence for the answer about a day, with one offer. It is no question: a “yes” to it would be heard by nobody.
 * @param events titles that are said already  @param dayName(ms) "tomorrow"
 */
function line(found, { events = [], now = Date.now(), one = true, dayName }) {
  const said = events.join('\n').toLowerCase(), plain = (w) => w.toLowerCase().split(/\s+/).at(-1); // “your sister Ines” stands there as “Ines”
  const fresh = found.filter((b) => !(b.who === 'your' ? /\b(?:my|your) birthday/.test(said) : said.includes(plain(b.who)) && /birthday/.test(said)));
  if (!fresh.length) return '';
  const name = (b) => (b.who === 'your' ? 'your birthday' : `${b.who}’s birthday`), all = fresh.slice(0, 3).map((b) => name(b) + (one ? '' : ` ${dayName(b.at)}`)), [b] = fresh;
  const text = ` It’s ${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]}.`;
  if (b.who === 'your' || fresh.length > 1) return text;
  const today = b.at <= now, call = [10, 18].map((h) => new Date(b.at).setHours(h)).find((t) => t > now + 30 * 60e3);
  return call ? `${text} For a reminder say “remind me ${today ? 'today' : dayName(b.at)} at ${clock(call)} to call ${b.who.replace(/^your /, 'my ')}”.` : text;
}

module.exports = { birthday, within, line };
