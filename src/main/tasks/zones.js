'use strict';
// “Thursday at four, Toronto time”, “the Toronto people want the call at four, their time”: which hour that is here. It is worked out for that
// very date from the time zones that Windows knows, as the clocks change on other days there, and never from “six hours behind” that somebody
// once said. Where the place, the day or the hour is not certain nothing is worked out, and the sentence must not be read as an hour of here.
const { momentIn } = require('../crew/moment');
const { zoneOf } = require('../facts');
const { local, instant } = require('../trips/time');
const { clockText, dayKey } = require('./when');

const HOUR = 3600e3, DAY = 24 * HOUR;
/** Three letters behind an hour, as they stand in an invitation. CST and IST mean several things and are not among them. */
const SHORT = { ET: 'America/New_York', EST: 'America/New_York', EDT: 'America/New_York', PT: 'America/Los_Angeles', PST: 'America/Los_Angeles', PDT: 'America/Los_Angeles', CET: 'Europe/Berlin', CEST: 'Europe/Berlin', GMT: 'UTC', UTC: 'UTC', JST: 'Asia/Tokyo' };
const PARTS = '(?: (?:in the (?:morning|afternoon|evening)|at night))?', WEEKDAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day';
const NUMBER = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d{1,2})', CLOCK = `(?:\\d{1,2}(?::\\d\\d)? ?[ap]\\.?m\\.?|\\d{1,2}:\\d\\d|noon|midday|midnight|${NUMBER}(?: (?:fifteen|thirty|forty-?five))?(?: o'?clock)?)`;
/** An hour, perhaps the day behind it, and then whose time it is. */
const WHOSE = new RegExp(`\\b(${CLOCK}${PARTS}(?:,? (?:on |this |next )?(?:${WEEKDAY}|today|tomorrow|tonight)${PARTS}(?: (?:morning|afternoon|evening))?)?),? ?(?:(?:in |by )?((?:(?:their|his|her|local|the local)|(?:the )?[\\p{L}.'-]+(?: [\\p{L}.'-]+){0,2})) time\\b|\\(?(${Object.keys(SHORT).join('|')})\\b\\)?)(?! (?:for|of|to (?!(?:my|the|our|a|an|join|call|ring|ask|tell|text|watch)\\b)|i|we|he|she|they)\\b)`, 'iu');
const OFTEN = /\b(?:every|each|daily|weekly|weekdays|weekends|monthly|(?:mon|tues|wednes|thurs|fri|satur|sun)days)\b/i;
const NO_PLACE = /^(?:my|our|your|this|that|the|same|same the|a|an|any|no|some|what|which|next|last|first|one|every|each|good|bad|big|all|play|show|lunch|dinner|tea|bed|nap|story|break|school|work|opening|closing|summer|winter|prime|free|spare|half|extra|long|short|in|on|at|about|or|and|by|just|right|real|quality|family)\b/i;

/** The places that are named in the sentence, as far as their zone is known. @returns [{ zone, name }], each zone once */
function places(text, narrow) {
  const all = new Map(), words = [...text.matchAll(/[\p{L}.'-]+/gu)];
  for (let i = 0; i < words.length; i++) for (let n = 3; n; n--) {
    const last = words[i + n - 1];
    if (!last) continue;
    const from = words[i].index, name = text.slice(from, last.index + last[0].length).replace(/[.'-]+$/, '').replace(/'s$/, ''), zone = /\s{2}|[,;:]/.test(name) || !/^\p{Lu}/u.test(name) ? null : zoneOf(name);
    if (!zone) continue;
    if (!narrow || /\b(?:in|from|over in) (?:the )?$/i.test(text.slice(0, from))) all.set(zone, name);
    i += n - 1;
    break;
  }
  return [...all].map(([zone, name]) => ({ zone, name }));
}

const offset = (at, zone) => Math.round((Date.parse(`${local(at, zone)}Z`) - at) / 60e3);
const wall = (at, zone) => new Date(local(at, zone)); // what the clock shows there, as if it were shown here
const span = (minutes) => { const h = Math.floor(Math.abs(minutes) / 60), m = Math.abs(minutes) % 60; return `${h}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h === 1 && !m ? 'hour' : 'hours'}`; };
const day = (d) => d.toLocaleDateString('en-US', { weekday: 'long' });

/**
 * @returns null when no other place's time is meant; { unsure: true } when one is and it cannot be worked out with certainty;
 *   else { at, text: the sentence with the day and hour of here, theirs and here: the two hours in words, odd: a remark when the gap is not the usual one }
 */
function elsewhere(said, { now = Date.now(), here = Intl.DateTimeFormat().resolvedOptions().timeZone } = {}) {
  const text = String(said).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), m = WHOSE.exec(text);
  if (!m || (m[3] && m[3] !== m[3].toUpperCase())) return null;
  const whose = (m[2] || '').replace(/^the (?!local)/i, '').trim(), loose = /^(?:their|his|her|(?:the )?local)$/i.test(whose);
  let place;
  if (m[3]) place = { zone: SHORT[m[3]], name: '' };
  else if (loose) {
    const all = places(text, !/^their$/i.test(whose));
    if (!all.length && /local/i.test(whose)) return null; // with no other place named that is the time here
    if (all.length !== 1) return { unsure: true };
    [place] = all;
  } else {
    if (NO_PLACE.test(whose)) return null;
    const zone = zoneOf(whose) || zoneOf(`${whose} time`);
    // “At 3 pm London time” is known by its name; “at 3 half time” is none, and a name that is not known may still be a place.
    if (!zone) return /^\p{Lu}/u.test(whose) ? { unsure: true } : null;
    place = { zone, name: /^(?:eastern|central|mountain|pacific)$/i.test(whose) ? '' : whose.replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) };
  }
  if (OFTEN.test(text)) return { unsure: true }; // the clocks change in between, on other days there
  const plain = `${text.slice(0, m.index)}${m[1]}${text.slice(m.index + m[0].length)}`, there = wall(now, place.zone);
  let t = plain, moment = null;
  try {
    const same = dayKey(there) === dayKey(new Date(now)), from = same ? +there : there > now ? now : new Date(now).setHours(0, 0, 0, 0), dated = new RegExp(`\\b(?:${WEEKDAY}|today|tomorrow|tonight|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* \\d|\\d(?:st|nd|rd|th))`, 'i').test(plain);
    if (dated) moment = momentIn(t, from);
    else {
      // No day: the next time that it is so late there.
      const cut = m.index + m[1].length;
      for (const word of [' today', ' tomorrow']) {
        t = plain.slice(0, cut) + word + plain.slice(cut);
        moment = momentIn(t, +there);
        if (moment?.clock) break;
      }
    }
    if (!moment?.clock || moment.loose || moment.to - moment.from !== HOUR) return { unsure: true };
    const d = new Date(moment.from), at = instant(`${dayKey(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, place.zone);
    if (at <= now) return { unsure: true };
    const home = new Date(at), [a, b] = moment.spans, clock = `${String(home.getHours()).padStart(2, '0')}:${String(home.getMinutes()).padStart(2, '0')}`;
    // The later of the two places first, so that the earlier one stays where it is.
    let out = t;
    for (const [i, j, put] of [[...a, `on ${dayKey(home)}`], [...b, `at ${clock}`]].sort((x, y) => y[0] - x[0])) {
      out = `${out.slice(0, i).replace(/\b(?:on|at|for|from|around|about) $/i, (w) => (/^for/i.test(w) ? 'for ' : ''))}${put}${out.slice(j).replace(/^(?: (?:in the |this |at )?(?:morning|afternoon|evening|night)\b)/i, '')}`;
    }
    out = out.replace(/\bfor on\b/g, 'on').replace(/\bfor at\b/g, 'at').replace(/\s+/g, ' ').trim();
    const gap = offset(at, here) - offset(at, place.zone), year = home.getFullYear(), usual = [0, 6].map((month) => +new Date(year, month, 15)).map((x) => offset(x, here) - offset(x, place.zone));
    const odd = gap && usual[0] === usual[1] && usual[0] !== gap ? ` It is ${span(gap)} apart then, not the usual ${span(usual[0]).replace(/ hours?$/, '')}, as the clocks change on other days there.` : '';
    const theirs = `${clockText(d.getHours() * 60 + d.getMinutes())}${dayKey(d) === dayKey(home) ? '' : ` on ${day(d)}`}${place.name ? ` in ${place.name}` : ` ${m[3] || `${whose} time`}`}`;
    return { at, text: out, same: !gap, theirs, here: `${clockText(home.getHours() * 60 + home.getMinutes())}${dayKey(d) === dayKey(home) ? '' : ` on ${day(home)}`}`, odd };
  } catch {
    return { unsure: true }; // an hour that comes twice or never on the night when the clocks change
  }
}

const HERE = '(?:here|over here|at home|for (?:me|us)|(?:in )?(?:my|our) time)', IN = `(${CLOCK}${PARTS})(?: (today|tomorrow|(?:on |next )?${WEEKDAY}))?,? (?:over )?in (?:the )?([\\p{L}.' -]{2,30}?)`;
const ASKS = [`what time (?:is|will|would) (?:it|that)(?: be)? ${HERE} (?:when|if|once) it(?:'s| is) ${IN}`, `(?:when|if) it(?:'s| is) ${IN},? what time (?:is|will|would) (?:it|that)(?: be)? ${HERE}`, `what(?:'s| is|(?: time)? (?:is|would be)) ${IN}(?:,? ${HERE})`, `what(?:'s| is|(?: time)? (?:is|would be)) ${IN.replace('(?:over )?in (?:the )?', '')} time(?:,? ${HERE})?`].map((s) => new RegExp(`^(?:and |so )?${s}[?. ]*$`, 'iu'));
/** “What time is it here when it is 3 pm in Tokyo?” @returns the answer, or '' */
function asked(text, options) {
  const plain = String(text).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), m = ASKS.map((re) => re.exec(plain)).find(Boolean), zone = m && zoneOf(m[3]);
  const got = zone && elsewhere(`at ${m[1]}${m[2] ? ` ${m[2]}` : ''} ${m[3].replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase())} time`, options);
  return got?.at ? `${got.theirs.replace(/^\p{Ll}/u, (c) => c.toUpperCase())} is ${got.same ? 'the same here' : `${got.here} here`}.${got.odd}` : '';
}

module.exports = { elsewhere, asked };
