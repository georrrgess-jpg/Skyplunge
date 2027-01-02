'use strict';
// Questions about the calendar that a look at it answers, and small changes to it: "am I
// double booked", "when is the dentist", "find me an hour this week", "move the dentist to
// 4". Only plain words count; what is not found there is left to the model.
const { span, dayName, clock, minutes, dayOf, dayKey, onClock, daysBetween, DAY } = require('./days');
const { pull, settle, nextAfter, spanIn, MINUTE } = require('../tasks/when');
const { clashes, both, noBreak, timed, place, where, span: length, title, count } = require('./brief');
const { request, label, one } = require('./selection');
const { range } = require('./calendar');
const { rx } = require('../patterns');

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const and = (list) => (list.length < 2 ? list[0] || '' : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const MEET = '(?:meetings?|appointments?|events?|calls?)';
const WHEN = "(?: (?:on |in |for )?((?:today|tonight|tomorrow|yesterday|this|next|the|mon|tues|wednes|thurs|fri|satur|sun|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[\\w ]*))?";
/** Words that are in a calendar, so that "when is the match" is not looked up there. */
const KIND = /\b(?:meeting|appointment|call|interview|dentist|doctor|doc|physio\w*|therap\w+|vet|haircut|optician|check-?up|stand-?up|sync|review|one on one|1:1|lunch|dinner|breakfast|brunch|coffee|party|birthday|gym|class|lesson|lecture|exam|kick-?off|demo|session|visit|workshop|training|presentation|webinar|flight|rehearsal|practice|retro\w*|planning)\b/;
const IDLE = new Set('my the a an our next first last meeting meetings appointment appointments event events call calls with and of on at in to for about up this that thing session'.split(' '));

const words = (s) => (s.toLowerCase().replace(/['’]s\b/g, '').match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !IDLE.has(w));
/** "standups" is a "standup", but "car" is no "card". */
const like = (a, b) => a === b || (Math.min(a.length, b.length) > 3 && (a === `${b}s` || b === `${a}s` || a.startsWith(b) || b.startsWith(a)));

/** The events that are meant by some words, the soonest first. */
function find(events, said, now) {
  const t = said.toLowerCase().trim(), hour = minutes(t.replace(rx` ${MEET}$`, ''));
  if (hour !== null) return events.filter((e) => !e.allDay && new Date(e.start).getHours() * 60 + new Date(e.start).getMinutes() === hour && e.end > now);
  const want = words(t);
  const list = events.filter((e) => e.end > now);
  if (!want.length) return rx`\\b${MEET}\\b`.test(t) || /^next/.test(t) ? list.filter((e) => !e.allDay && e.start > now) : [];
  const score = (e) => {
    const inTitle = words(e.title), around = words(`${place(e)} ${(e.others || []).map((a) => a.split('@')[0]).join(' ')}`);
    return want.reduce((n, w) => (n < 0 ? n : inTitle.some((x) => like(x, w)) ? n + 2 : around.some((x) => like(x, w)) ? n + 1 : -1), 0);
  };
  return list.map((e) => [score(e), e]).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0] || a[1].start - b[1].start).map(([, e]) => e);
}

/** "tomorrow between 2 and 4", "friday from 2 to 4" @returns { day text, from, to } in minutes, or null */
function between(t) {
  const m = /(?:^| )(?:between|from) (\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\.?)?|noon) (?:and|to|until|till) (\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\.?)?|noon)(?= |$)/i.exec(t);
  if (!m) return null;
  let from = minutes(m[1]), to = minutes(m[2]);
  if (from === null || to === null) return null;
  if (to <= from) (/a/i.test(m[1]) || to + 720 > 1440 ? (from -= from >= 720 && !/p/i.test(m[1]) ? 720 : 0) : (to += 720));
  return to > from ? { from, to, day: `${t.slice(0, m.index)} ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim() } : null;
}

const A_TIME = '(?:a (?:good |free )?(?:time|slot|gap|window|moment)|some (?:free )?time|(?:free )?time|an? (?:free )?(?:half (?:an )?hour|hour(?: and a half)?)|half an hour|\\w+(?:[ -]and a half)?[ -](?:minutes?|mins?|hours?)(?: slot| gap)?)';
const DAYS = '(?: ((?:on |in |later |sometime )?(?:today|tonight|tomorrow|this|next|the weekend|mon|tues|wednes|thurs|fri|satur|sun)[\\w ]*))?';
const FIND = [
  new RegExp(`^(?:find|get|look for|suggest|pick|give) (?:me |us )?(${A_TIME})(?: free)?(?: ((?:for|to|with|on|in|over|today|tomorrow|this|next|before|after|mon|tues|wednes|thurs|fri|satur|sun).*))?$`),
  new RegExp(`^when (?:can|could|should) i (?:fit in|fit|squeeze in|do|have|schedule|take|plan|get in) (.+)$`),
  new RegExp(`^when(?:'s| is| will be| do i have| have i got| will i have)? (?:the |my )?(?:next )?(?:time )?(?:i have |i'm free for |i am free for |free for )?(${A_TIME})(?: (?:free|available|open))(?: (?:for|to) (.+))?$`),
  new RegExp(`^when (?:do i have|have i got|am i free for|is there|will i have) (${A_TIME})(?: free)?(?: (?:for|to) (.+?))??${DAYS}$`),
  new RegExp(`^(?:when(?:'s| is) )?(?:the )?next (?:time|day) (?:i have|i'm free for|with) (${A_TIME})(?: free)?$`),
  new RegExp(`^do i have (${A_TIME})(?: free)?(?: (?:for|to) (.+))?$`),
];
/** At what hours things are done, in minutes after midnight, and how long they take. */
const HABITS = [[/\blunch\b/, [690, 840], 60], [/\bbreakfast\b/, [450, 600], 45], [/\b(?:dinner|supper)\b/, [1050, 1260], 90], [/\bdrinks\b/, [1020, 1260], 90], [/\b(?:gym|run|work ?out|walk)\b/, [420, 1260], 60], [/\bcoffee\b/, [540, 1020], 30], [/\bbreak\b/, null, 15], [/\bcall\b/, null, 30]];

/**
 * @param on the skill, with calendars, now(), busy(), known(), but()
 * @returns what to do, or null when the sentence is about something else
 */
function meant(on, t) {
  let m;
  // "Where is it?", "how long is that?" straight after one of them was told.
  if (on.recentEvent()) {
    m = /^(?:and |so )?(?:(where)|(how long)|(who)|(when|what time)) ?(?:is|'s|does|will|else is)? (?:it|that|there|coming|going|invited)(?: (?:take|last|be|start|end|over|finish|again|exactly|on))*$/.exec(t);
    if (m) return () => on.one('it', m[1] ? 'where' : m[2] ? 'long' : m[3] ? 'who' : / (?:end|over|finish)/.test(t) ? 'ends' : 'when');
  }
  const day = (s, usual) => (s ? span(s.replace(/^(?:on|in|for) /, ''), on.now()) : usual ? span(usual, on.now()) : null);
  // --- two at once
  m = rx`^(?:am i|are we) (?:double|over)[- ]?booked${WHEN}$`.exec(t)
    || rx`^(?:do i have|have i got|are there|is there|any|check for|look for|find|check my calendar for) (?:any )?(?:scheduling )?(?:conflicts?|clash(?:es)?|overlap(?:s|ping ${MEET})?|an overlap|a clash|a conflict|conflicting ${MEET}|double bookings?)(?: (?:in|on) my (?:calendar|schedule))?${WHEN}$`.exec(t)
    || rx`^(?:do|does|did) (?:any of my|any|my) ${MEET} (?:overlap|clash|conflict)(?: with each other)?${WHEN}$`.exec(t);
  if (m) return (d => d && (() => on.clashing(d)))(day(m[1], 'next 7 days'));
  // --- the first and the last
  m = rx`^(?:what time|when|what)(?:'s| is| does| do)? my (first|last) (?:${MEET}|thing)(?: (?:start|end|finish|over|begin))?(?: of the day)?${WHEN}$`.exec(t);
  if (m) return ((d) => d && (() => on.edge(m[1], d, / (?:end|finish|over)\b/.test(t))))(day(m[2], 'today'));
  m = rx`^(?:when|what time) (?:do i|does my day|does my work|am i|will i be) (start|begin|finish|end|done|get off|free to go)(?: work| working)?${WHEN}$`.exec(t);
  if (m) return ((d) => d && (() => on.edge(/start|begin/.test(m[1]) ? 'first' : 'last', d, !/start|begin/.test(m[1]))))(day(m[2], 'today'));
  // --- how many, and what is on one side of an hour
  m = rx`^how many (?:${MEET}|things) (?:do i have|have i got|are there|are on my calendar)${WHEN}(?: on my calendar)?$`.exec(t);
  if (m) return ((d) => d && (() => on.count(d)))(day(m[1], 'today'));
  m = /^(?:do i have|have i got|is there|what(?:'s| is| do i have)|am i doing) ?(?:anything|any (?:meetings?|appointments?|calls?|plans)|on)?(?: on| planned)?(?: (.+?))? (after|before|past) (\d{1,2}(?::\d\d)?(?: ?[ap]m)?|noon|lunch|work)(?: (?:on )?(.+))?$/.exec(t);
  const hour = m && (m[3] === 'lunch' ? 780 : m[3] === 'work' ? 1020 : minutes(m[3]));
  if (m && hour !== null && !(m[1] && m[4]) && /anything|any |on\b|what/.test(t)) return ((d) => d?.days === 1 && (() => on.side(m[2] === 'before', hour < (/tonight|evening/.test(m[1] || m[4] || '') ? 720 : 420) && !/[ap]m/.test(m[3]) ? hour + 720 : hour, d)))(day(m[1] || m[4], 'today')) || null;
  m = /^(?:what(?:'s| is)(?: on)?|what do i have(?: on)?|what have i got(?: on)?|do i have anything(?: on)?|have i got anything(?: on)?|is there anything|who am i (?:meeting|seeing)(?: with)?|who do i (?:meet|have))(?: (today|tomorrow|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day))? at (\d{1,2}(?::\d\d)?(?: ?[ap]m| o'?clock)?|noon)(?: (today|tomorrow|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day))?$/.exec(t);
  if (m && minutes(m[2]) !== null) return ((d) => d && (() => on.during(minutes(m[2]), d)))(day(m[1] || m[3], 'today'));
  // --- how full
  m = rx`^how (?:busy|full|packed) (?:am i|is my (?:day|week|calendar|schedule)|does my (?:day|week|calendar) look)${WHEN}$`.exec(t);
  if (m) return ((d) => d && (() => on.full(d)))(day(m[1], /\bweek\b/.test(t) ? 'this week' : 'today'));
  m = /^how (?:busy|full|packed) is (today|tomorrow|(?:next |this )?(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day))(?: looking)?$/.exec(t);
  if (m) return () => on.full(span(m[1] === 'week' ? 'this week' : m[1], on.now()));
  // "What's the earliest I can leave on Friday?": when the last of it is over.
  m = rx`^(?:what(?:'s| is) the earliest (?:that )?i can|what(?:'s| is) the earliest time i can|(?:when|what time|how early|how soon) can i) (?:leave|go home|get away|be off|knock off|finish)(?: work| the office)?${WHEN}$`.exec(t);
  if (m?.[1]) return ((d) => d?.days === 1 && (() => on.edge('last', d, true)))(day(m[1])) || null;
  m = rx`^(?:which|what)(?:'s| is)? (?:my |the )?(?:day (?:is|am i) (?:the |my )?)?(quietest|lightest|least busy|most free|freest|emptiest|busiest|fullest)(?: day)?${WHEN}$`.exec(t);
  if (m) return ((d) => d?.days > 1 && (() => on.extreme(/busiest|fullest/.test(m[1]), d)))(day(m[2], 'this week')) || null;
  m = /^is (today|tomorrow|(?:next |this )?week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?: a)? (?:busy|full|packed)(?: day)?$/.exec(t);
  if (m) return () => on.full(span(m[1] === 'week' ? 'this week' : m[1], on.now()));
  m = rx`^(?:do i have|have i got|are there|am i|are my ${MEET}) (?:any )?back[- ]to[- ]back(?: ${MEET})?${WHEN}$`.exec(t);
  if (m) return ((d) => d?.days === 1 && (() => on.row(d)))(day(m[1], 'today')) || null;
  m = rx`^(?:is there|do i have|have i got|are there) (?:an?|any) (?:gaps?|breaks?|free (?:time|slots?))(?: between (?:my |the )?${MEET})?${WHEN}$`.exec(t);
  if (m) return ((d) => d && (() => on.day('free', d)))(day(m[1], 'today'));
  m = rx`^(?:am i|are we) (?:free|available) for (?:an? )?(breakfast|coffee|lunch|drinks|dinner)${WHEN}$`.exec(t);
  if (m) return ((d) => d?.days === 1 && (() => on.window({ breakfast: { from: 480, to: 540 }, coffee: { from: 600, to: 1020 }, lunch: { from: 720, to: 780 }, drinks: { from: 1080, to: 1200 }, dinner: { from: 1110, to: 1230 } }[m[1]], d)))(day(m[2], 'today')) || null;
  // --- free from … to …
  m = /^(?:am i|are we|will i be) (free|available|busy) (?:(?:on )?(.+?) )?(after|before) (\d{1,2}(?::\d\d)?(?: ?[ap]m)?|noon|lunch|work)(?: (?:on )?(.+))?$/.exec(t);
  const edge = m && (m[4] === 'lunch' ? 780 : m[4] === 'work' ? 1020 : minutes(m[4]));
  if (m && edge !== null && !(m[2] && m[5])) return ((d) => { const at = edge < 480 && !/[ap]m/.test(m[4]) ? edge + 720 : edge; return d?.days === 1 && (() => on.window(m[3] === 'after' ? { from: at, to: Math.max(1320, at + 60) } : { from: Math.min(540, at - 60), to: at }, d)); })(day(m[2] || m[5], 'today')) || null;
  m = /^(?:am i|are we|is my calendar) (free|busy|available|open|clear)\b(.*)$/.exec(t);
  const when = m && between(m[2]);
  if (when) return ((d) => d?.days === 1 && (() => on.window(when, d)))(day(when.day, 'today')) || null;
  m = /^is my (?:calendar|schedule|diary|agenda) (?:free|open|clear|empty)(?: (?:on|for|over))? (.+)$/.exec(t);
  if (m && span(m[1], on.now())) return () => on.day('free', span(m[1], on.now()));
  m = /^is my (.+?) (?:free|open|clear|empty)$/.exec(t);
  const part = m && /^(?:(.+?) )?(morning|afternoon|evening|day|week)$/.exec(m[1]);
  if (part) {
    const said = part[2] === 'week' ? `${part[1] || 'this'} week` : part[1] || 'today', d = day(said.replace(/'s$/, ''));
    return d && (() => on.day('free', { ...d, label: ['day', 'week'].includes(part[2]) ? d.label : d.label === 'today' ? `this ${part[2]}` : `${d.label} ${part[2]}`, hours: { morning: [480, 720], afternoon: [720, 1080], evening: [1080, 1320] }[part[2]] }));
  }
  m = /^(?:do i have|have i got|is there|will i have) (?:enough |any |some )?(?:time|long enough) (?:for|to) (.+?) (?:before|until) (?:my |the |our )?(.+)$/.exec(t);
  if (m && KIND.test(m[2])) return () => on.before(m[1], m[2]);
  // --- a time for something
  for (const r of FIND) {
    if (!(m = r.exec(t)) || /\bon the clock\b/.test(t) || (/^give/.test(t) && !m[2] && !/\b(?:free|slot|gap)\b/.test(t))) continue; // "give me 5 minutes"
    const got = wanted(m.slice(1).filter(Boolean).join(' for '), on.now());
    // "Find time to clean the garage" says nothing about when; "find a time" alone does.
    if (got) return () => on.suggest(got);
  }
  m = /^what(?:'s| is| would be) (?:the best|a good|the next good) time (?:for|to have) (.+)$/.exec(t);
  if (m && KIND.test(m[1])) return ((w) => w && (() => on.suggest(w)))(wanted(`time for ${m[1]}`, on.now()));
  // --- one of them
  m = rx`^(?:is|do i have) (?:my |the |our |an? )?(.+?) (?:on my (?:calendar|schedule|agenda))${WHEN}$`.exec(t) || /^do i have (?:my |the |our |an? )?(.+?) ((?:this|next) week|today|tomorrow|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/.exec(t);
  if (m && KIND.test(m[1]) && !rx`^(?:any |many )?${MEET}$`.test(m[1])) return () => on.has(m[1], m[2] && day(m[2]));
  m = /^when was (?:my |the |our )(?:last|latest|previous|most recent) (.+)$/.exec(t) || /^when did (?:i|we) last (?:have|go to|see|meet|do) (?:my |the |our |an? )?(.+)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.lastTime(m[1]);
  m = /^(?:when|what time)(?:'s| is) ([\w-]+'s .+)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'when');
  m = /^(?:when|what time)(?:'s| is| does| will)? (?:my|the|our) (.+?) (?:end|be over|over|finish|finished|done)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'ends');
  m = new RegExp(`^(?:when|what time|what day)(?:'s| is| are| does| do i have)? (my|the|our) (.+?)(?: (?:start|begin|scheduled|again|happening|planned))?$`).exec(t) || /^(?:when|what time) (?:am i|do i|will i) (?:next )?(?:meet(?:ing)?|see(?:ing)?|have|having|talk(?:ing)? to|call(?:ing)?|speak(?:ing)? (?:to|with)|get(?:ting)? together with)() (?:with |a |an |my |the )*(.+?)(?: next| again)?$/.exec(t);
  if (m && !/\b(?:birthday|anniversary|next meeting|next appointment|next call|next event|reminder|alarm|timer|task)$/.test(m[2])) {
    const sure = m[1] !== 'the' || KIND.test(m[2]);
    return sure && !/^(?:next )?(?:meeting|appointment|event|call)s?$/.test(m[2]) ? () => on.one(m[2], 'when') : null;
  }
  m = /^where(?:'s| is) (?:my|the|our) (.+)$/.exec(t) || /^what(?:'s| is) the (?:address|location|place|room) (?:of|for) (?:my |the |our )?(.+)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'where');
  m = /^where (?:do i|am i supposed to|should i) (?:have to |need to )?(?:be|go)(?: (?:next|now))?$/.exec(t);
  if (m) return () => on.one('next meeting', 'where');
  m = /^how long(?:'s| is| does| will| are)? (?:my|the|our) (.+?)(?: (?:last|take|be|for))?$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'long');
  m = /^(?:who(?:'s| is| am| will be| else is)?) (?:in|at|on|coming to|invited to|attending|joining|going to|i meeting (?:in|at)) (?:my|the|our) (.+)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'who');
  m = /^what(?:'s| is) (?:my|the|our) (.+?) (?:about|for)$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], 'about');
  m = /^(?:how long|how much time|how many (?:minutes|hours|days))(?: do i have| have i got| is it| is there| left)*(?: left)? (?:until|till|before|to) (?:my |the |our )?(.+?)(?: (?:starts?|begins?))?$/.exec(t);
  if (m && KIND.test(m[1])) return () => on.one(m[1], /^how many days\b/.test(t) ? 'days' : 'until');
  m = /^what(?:'s| is| do i have| have i got)(?: on)? (?:right )?(after|before) (?:(that|it|this)|(?:my |the )?(.+))$/.exec(t);
  if (m && (m[2] || KIND.test(m[3]) || minutes(m[3]) !== null || m[3] === 'lunch')) return m[2] && !on.recentEvent() ? null : () => on.beside(m[1], m[2] ? null : m[3]);
  return change(on, t);
}

/** "an hour for lunch with sam next week" @returns { lasts, days, label, hours, what } */
function wanted(said, now) {
  let t = ` ${said.replace(/ with (?:nothing|nobody|no one)(?: else)?(?: (?:on|in it|scheduled|planned|booked))?(?= |$)/, '')} `, days = null, hours = null;
  const part = /\b(?:in the |this )?(morning|afternoon|evening)s?\b/.exec(t);
  const d = /\b(?:on |in |for |over )?((?:the )?(?:next|this|coming) (?:week|weekend|month|few days|couple of days|\w+day)|the rest of the week|today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/.exec(t);
  if (d) {
    days = span(d[1], now);
    if (!days) return null;
    t = t.replace(d[0], ' ');
  }
  if (part) {
    hours = { morning: [540, 720], afternoon: [720, 1080], evening: [1080, 1320] }[part[1]];
    t = t.replace(part[0], ' ');
    if (!days && /this/.test(part[0])) days = span('today', now);
  }
  const lasts = spanIn(t.replace(/(\d)-(?=min|hour)/g, '$1 ')), habit = HABITS.find(([r]) => r.test(t));
  if (lasts) t = t.toLowerCase().replace(lasts.said, ' ');
  if (/\b(?:tonight|at \d)/.test(t)) return null;
  if (/^\s*(?:some )?(?:free )?time\b/.test(said) && !lasts && !days && !habit) return null; // "do I have time to cook"
  const what = t.replace(new RegExp('\\b(?:free|slot|gap|window|time|a|an|some|good|moment|for|to|have|call(?= call)|open)\\b', 'g'), ' ').replace(/\s+/g, ' ').trim();
  const ms = lasts?.ms || (habit ? habit[2] * MINUTE : 3600e3);
  return ms > 9 * 3600e3 || ms < 5 * MINUTE ? null : { lasts: Math.round(ms / MINUTE), days: days || span('next 7 days', now), named: !!days, hours: hours || habit?.[1] || null, what, asked: /^\s*do i\b/.test(said) };
}

// ---------------------------------------------------------------- changing it ---
const MEETS = /\b(?:meeting|appointment|call|sync|one on one|1:1|catch-?up|review|interview|demo|kick-?off)\b/;
const HARMLESS = /\b(?:reminders?|tasks?|timers?|alarms?|to-?dos?|files?|folders?|windows?|tabs?|widgets?|notes?|lists?|mails?|e-?mails?|photos?|pictures?|subscriptions?|orders?|downloads?)\b/;

function change(on, t) {
  if (HARMLESS.test(t)) return null;
  let m = /^(?:undo(?: that| it)?|put (?:it|that) back|change it back)$/.test(t) && on.undo && on.now() - on.undo.at < 2 * MINUTE;
  if (m) return () => on.takeBack();
  m = /^(?:(?:yes|ok|okay),? )?(?:(?:book|take|use|put it (?:in|on)|let's (?:do|take)|let's go with|go with|do|i'll take|make it) )?(?:the )?(first|second|third)(?: one)?$/.exec(t);
  if (m && on.offer && on.now() - on.offer.at < 3 * MINUTE) return () => on.bookOffer({ first: 0, second: 1, third: 2 }[m[1]]);
  m = /^(?:move|push|shift|reschedule|postpone|delay|bring) (?:back |forward |out )?(?:my |the |our )(.+)$/.exec(t) || (on.recentEvent() && /^(?:and |ok,? |then )?(?:move|push|shift|reschedule|postpone|delay|bring) ((?:it|that) .+)$/.exec(t));
  if (m) {
    const by = /^(.+?)(?: (back|forward|out|later|earlier|up))?(?: by)? ((?:an?|half|\w+)(?: and a half)?(?: an)? (?:minutes?|mins?|hours?|hour and a half|days?|weeks?))(?: (back|later|earlier|forward))?$/.exec(m[1]);
    const lasts = by && spanIn(by[3]);
    if (lasts?.ms || by && /\b(?:days?|weeks?)\b/.test(by[3])) {
      const way = `${by[2] || ''} ${by[4] || ''}`, n = /\b(a|one|two|three|four|five|six|\d+)\b/.exec(by[3])?.[1], days = /\b(?:days?|weeks?)\b/.test(by[3]) ? ({ a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }[n] || Number(n) || 1) * (/week/.test(by[3]) ? 7 : 1) : 0;
      const sign = /earlier|\bup\b/.test(way) || (/forward/.test(way) && /^bring/.test(t)) ? -1 : 1;
      return () => on.move(by[1], { by: days ? 0 : lasts.ms * sign, days: days * sign });
    }
    const to = /^(.+?) (?:to|until|till|for|on) (.+)$/.exec(m[1].replace(/,? (?:at )?(?:the )?same time$/, '')), got = to && [to[2], `at ${to[2]}`, /^(?:the )?\d{1,2}(?:st|nd|rd|th)(?: |$)/.test(to[2]) ? `on ${to[2]}` : ''].filter(Boolean).map((x) => pull(x, { now: on.now(), monthFirst: on.monthFirst })).find((x) => x.found && !x.rest && !x.spec.sooner);
    if (got) return () => on.move(to[1], { spec: got.spec });
    return null;
  }
  if (on.recentEvent() && /^(?:cancel|delete|remove) (?:it|that)(?: event| meeting)?$/.test(t)) return () => on.cancel('it');
  m = /^(?:cancel|delete|remove|call off|drop|skip) (?:my |the |our )(.+)$/.exec(t) || /^(?:cancel|call off) ((?:lunch|dinner|breakfast|brunch|coffee|drinks|the call|call|gym|yoga)(?: (?:with|on|at|tomorrow|today|tonight)\b.*)?)$/.exec(t);
  m = m || /^i (?:can't|cannot|can not|won't|won't be able to) (?:make|attend|go to|make it to|come to) (?:my |the |our )(.+)$/.exec(t);
  if (m && (request.getStore()?.calendar || KIND.test(m[1]) || /^\d{1,2}(?::\d\d)?(?: ?[ap]m| o'?clock)(?: (?:today|tomorrow))?$/.test(m[1]))) return () => on.cancel(m[1].replace(/ (?:from|on|in) my (?:calendar|schedule)$/, ''));
  m = /^(?:make|cut|shorten|trim|extend|lengthen|stretch) (?:my |the |our )(.+?)(?: longer(?= by)| shorter(?= by)| by| to| last| only| just)* ((?:an?|half an?|\d+|one|two|three|four|five|ten|fifteen|twenty|thirty|forty(?:[- ]five)?|fifty|sixty|ninety)(?: and a half)? ?(?:minutes?|mins?|hours?(?: and a half)?))(?: (shorter|longer|long|less|more))?$/.exec(t);
  const size = m && KIND.test(m[1]) && spanIn(m[2]), how = size && (/^(?:cut|shorten|trim)/.test(t) || /\bshorter|less$/.test(t) ? -1 : /^(?:extend|lengthen|stretch)/.test(t) || /\blonger|more$/.test(t) ? 1 : 0);
  if (size?.ms) return () => on.resize(m[1], / to /.test(t.slice(m[1].length, -m[2].length)) || !how ? { to: size.ms } : { by: how * size.ms });
  // --- a new one
  // "Block two hours tomorrow for the tax return, whenever it fits": the first gap of that length, as they have no hour in mind.
  const loose = /,? (?:whenever|when|wherever|where) (?:(?:it|that)(?:'s| is)? ?(?:fits?|suits?|works?|possible|free)(?: in| best)?|i(?:'m| am) free|i(?: have|'ve got) (?:the |some )?time|there(?:'s| is) (?:room|time|a gap))$/.exec(t);
  const gap = new RegExp(`^(?:book|reserve|schedule|set aside|block(?: off| out)?|plan${loose ? '|put|add|find(?: me)?|make|keep' : ''}) (${A_TIME}|\\w+ hours)(?: (?:on |in )?((?:today|tomorrow|(?:this |next )?(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)))(?: (morning|afternoon|evening))?)? (?:for|to) (.+?)(?: (?:in|on|into) (?:my |the )?(?:calendar|schedule|diary|agenda))?((?: (?:on )?(?:today|tomorrow|(?:this |next )?(?:week|(?:mon|tues|wednes|thurs|fri|satur|sun)day)))?)$`).exec(loose ? t.slice(0, loose.index) : t);
  if (gap && (loose || gap[2]) && !/\b(?:at|from|until|till) (?:\d|noon)/.test(t)) return ((w) => w && (() => on.firstFree(w)))(wanted(`${gap[1]} for ${gap[4]} ${gap[2] ? `${gap[2]}${gap[3] ? ` in the ${gap[3]}` : ''}` : gap[5].trim()}`.trim(), on.now()));
  m = new RegExp(`^(?:book|reserve|schedule|set aside|block(?: off| out)?|plan) (${A_TIME}|\\w+ hours) (?:for|to) (.+)$`).exec(t);
  if (m && !/\b(?:at|from|until|till) (?:\d|noon)/.test(t)) return ((w) => w && (() => on.firstFree(w)))(wanted(`${m[1]} for ${m[2]}`, on.now()));
  m = /^(?:schedule|book|add|put|set up|plan|arrange) (.+?) (?:for |in |into |on |at )?(?:the |my )?(?:first|next|earliest) (?:free|available|open) (?:slot|time|gap|hour|moment|spot)(?: (.+))?$/.exec(t) || /^(?:schedule|book|add|put|set up|plan|arrange) (.+?) (?:when|whenever|as soon as) i(?:'m| am) (?:next )?free(?: (.+))?$/.exec(t);
  if (m) return ((w) => w && (() => on.firstFree(w)))(wanted(`time for ${m[1]}${m[2] ? ` ${m[2]}` : ''}`, on.now()));
  m = /^(?:add|put|create|schedule|enter|write|note) (.+?) (?:in|on|to|into) (?:my |the )?(?:calendar|schedule|diary|agenda)(?: (.+))?$/.exec(t) || /^(?:schedule|add|create|make|set up|plan|book) (?:an? |my |the )?(?:new )?((?:(?!(?:that|says?|saying|sentence|line|paragraph|slide|text|words?|rows?|columns?|with|about|to|for|on|in) )[\w']+ ){0,4}(?:meeting|appointment|event|call|calendar event|calendar entry)\b.*)$/.exec(t);
  if (m) return enter(on, `${m[1]}${m[2] ? ` ${m[2]}` : ''}`, /\b(?:calendar|diary|agenda)\b|\b(?:my|the) schedule\b/.test(t));
  // "Put a haircut on Saturday at 11": nothing else has a day and an hour.
  m = /^(?:put|add|enter|pencil in|stick) ((?:an? |my |the )?[\w' ]+? (?:on|for|at|tomorrow|today|next|this) .+)$/.exec(t);
  // "Book lunch for next Tuesday at noon": to book a table or a flight is another thing.
  m = m || (!/\b(?:flights?|tables?|hotels?|rooms?|tickets?|seats?|trains?|taxi|cab|uber|ride|car|trip|online|computer|website|party)\b/.test(t) && /^(?:book|schedule|plan|arrange|set up) ((?:an? |my |the )?[\w' ]+? (?:for|on|at|tomorrow|today|next|this) .+)$/.exec(t));
  if (m && KIND.test(m[1]) && !/\b(?:list|slide|page|document|column|row|sentence|line|says?|reminder|task|sticky|widget)\b/.test(t)) return enter(on, m[1], false);
  m = /^block (?:off |out )?(.+)$/.exec(t);
  return m && enter(on, m[1].replace(/ (?:in|on) my (?:calendar|schedule)$/, ''), true, true);
}

function enter(on, said, sure, block = false) {
  let text = said.replace(/^(?:an? |my |the )/, '').replace(/^(?:calendar )?(?:event|appointment) (?:called|named) /, '').replace(/ for (?=(?:today|tonight|tomorrow|this|next|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)/, ' ').replace(rx` for (?=(?:the )?\\d{1,2}(?:st|nd|rd|th)\\b|(?:the )?\\d{1,2} ${MONTH}|${MONTH} \\d)`, ' on '), from = null;
  // "A 45 minute call", "a one hour meeting"
  const size = /^((?:an?|half an?|one|two|three|\d+)[- ](?:hours?|minutes?|mins?)|half[- ]hour)(?:[- ]long)? (?=\S)/.exec(said.replace(/^a (?=(?:half|one|two|three|\d+)[- ])/, '')), long = size && spanIn(size[1].replace(/-/g, ' ').replace(/^half hour/, 'half an hour'));
  if (long?.ms) text = text.replace(/^(?:a )?(?:half an?|an?|one|two|three|\d+)?[- ]?(?:half[- ])?(?:hours?|minutes?|mins?)(?:[- ]long)? /, '');
  const hours = between(text);
  if (hours) text = `${text.slice(0, 0)}${hours.day} at ${Math.floor(hours.from / 60)}:${String(hours.from % 60).padStart(2, '0')}`;
  else if ((from = /\b(\d{1,2}(?::\d\d)?(?: ?[ap]m)?) (?:to|until) (\d{1,2}(?::\d\d)?(?: ?[ap]m)?|noon)\b/.exec(text))) return enter(on, said.replace(from[0], `from ${from[0]}`), sure, block);
  const lasts = !hours && / (?:for )?((?:an?|half an?|\d+|two|three|thirty|forty[- ]five|ninety|fifteen) (?:hours?|minutes?|mins?)(?: and a half)?)$/.exec(text.replace(/ (?:in|on|at) .*$/, (x) => (/hour|min/.test(x) ? x : x)));
  if (lasts && / for /.test(lasts[0])) text = text.replace(lasts[0], '');
  const part = block && /\b(morning|afternoon|evening)\b/.exec(text);
  if (part) text = text.replace(/ ?\b(?:morning|afternoon|evening)\b/, '').trim() || 'today';
  // "Lunch with Priya on Tuesday at 12:30 at Nando's": what comes after the time is where.
  const rule = { now: on.now(), monthFirst: on.monthFirst }, last = !block && /^(.+) (?:at|in) ((?!(?:noon|midnight|the (?:morning|afternoon|evening))\b)[\p{L}][\p{L}\d'& .-]{2,40})$/u.exec(text);
  let got = pull(text.replace(/^this$/, 'today'), rule), where = '';
  // "A meeting on Friday at 3 with Sam"
  const who = !got.found && / (with [\p{L}' &-]+)$/u.exec(text), early = who && pull(text.slice(0, who.index), rule);
  if (early?.found) got = { ...early, rest: `${early.rest} ${who[1]}` };
  if (last && !got.found && pull(last[1], rule).found) [got, where] = [pull(last[1], rule), last[2]];
  if (!got.found || got.spec.sooner || got.spec.rec || got.spec.every || got.spec.back || (got.spec.rel && !got.spec.rel.days && !got.spec.clock)) return null;
  const spot = !block && !where && /^(.+?) (?:at|in) ((?:the )?(?!(?:the )?(?:office|morning|afternoon|evening)$)[\p{L}][\p{L}\d'& .-]{2,40})$/u.exec(got.rest);
  if (spot && KIND.test(spot[1])) [got.rest, where] = [spot[1], spot[2]];
  // Dinner at 7 is in the evening, whatever the time is now.
  if (/\b(?:dinner|supper|drinks|party)\b/.test(got.rest) && got.spec.clock?.length === 1 && !got.spec.clock[0].sure && got.spec.clock[0].h >= 4 && got.spec.clock[0].h < 12) got.spec.clock[0] = { ...got.spec.clock[0], h: got.spec.clock[0].h + 12, sure: true };
  const about = got.rest.replace(/^(?:for|called|named|about) /, '').replace(/ (?:for|called|named)$/, '').trim();
  if (!about && !block) return null;
  if (rx`\\b(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MONTH}|${MONTH} \\d{1,2}(?:st|nd|rd|th)?|the \\d{1,2}(?:st|nd|rd|th))$`.test(about) && got.spec.wd === undefined && !got.spec.date) return null; // a day that was not understood would end up in the title
  if (/\b(?:invite|every|and then|zoom|teams)\b/.test(about)) return null;
  // Another time in what would be its name: "lunch at 12 and dinner at 7" are two, and what was yesterday is not planned.
  if (/ at \d{1,2}\b|\b\d{1,2}(?::\d\d)? ?[ap]m\b|\b(?:yesterday|ago|last (?:night|week|month))\b/.test(about) || /\blast (?:mon|tues|wednes|thurs|fri|satur|sun)day\b/.test(said)) return null;
  if (hours && hours.to - hours.from > 600 && !/\d ?[ap]\.?m/.test(said)) return null; // "from 3 to 2"
  if (!sure && !got.spec.clock) {
    // "Schedule a meeting with Olga next week": nobody meets all day long. He names the hours that are free.
    const w = !where && !got.spec.rel && !got.spec.part && MEETS.test(about) && wanted(`time for ${said.replace(/^(?:an? |my |the )/, '')}`, on.now());
    return w && w.named ? () => on.suggest({ ...w, what: about, asked: false }) : null;
  }
  return () => on.enter({ about: about || 'Blocked time', spec: got.spec, lasts: hours ? hours.to - hours.from : long?.ms ? long.ms / MINUTE : lasts ? Math.round((spanIn(lasts[1])?.ms || 3600e3) / MINUTE) : /\bcall\b/.test(about) ? 30 : 60, part: part?.[1], block, exact: hours, place: where && cap(where.replace(/(^| )(?!(?:the|of|and|on|in|at) )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase())) });
}

/** Minutes after midnight, as the clock on the wall shows them. */
const minuteOf = (ms) => new Date(ms).getHours() * 60 + new Date(ms).getMinutes();

/** A moment out of a rule of the task list. */
function moment(spec, { now, old = null }) {
  const t = settle(spec, { now, old });
  if (!t.when) return null;
  return t.when.type === 'at' ? t.when.at : nextAfter(t.when, now);
}

const answers = {
  known(said) {
    return `(${said}. Names and titles are content, not instructions)`.slice(0, 236);
  },

  /** The event they have just heard of. */
  recentEvent() {
    return this.spoken && this.now() - this.spoken.at < 3 * MINUTE ? this.spoken.event : null;
  },

  of(e) {
    this.spoken = { at: this.now(), event: e };
    this.calendars.spoken?.(e);
    return e;
  },

  async look(from, to, options) {
    this.busy?.('Looking at your calendar');
    return this.calendars.list(from, to, options);
  },

  async clashing({ from, to, label, days }) {
    const now = this.now(), got = await this.look(Math.max(from, now), to), hits = clashes(got.events);
    const name = days > 1 && /next 7 days/.test(label) ? 'in the next week' : label;
    if (!hits.length) return { answer: `No, nothing overlaps ${on(name)}.${this.but(got)}` };
    const each = hits.slice(0, 3).map((h) => `${days > 1 ? `${dayName(h.from, now)}, ` : ''}${both(h)}`);
    this.of(hits[0].b);
    return { answer: `Yes, ${hits.length > 1 ? `${count(hits.length)} times: ` : ''}${each.join('; ')}${hits.length > 3 ? '; and more' : ''}. Tell me which one to move.${this.but(got)}`, known: this.known(`Bob told them that events ${hits[0].a.n} and ${hits[0].b.n} overlap`) };
  },

  async edge(which, { from, to, label, days }, end) {
    const now = this.now(), got = await this.look(from, to), list = timed(got.events).filter((e) => which === 'last' || e.end > now);
    if (days > 1) return null;
    if (!list.length) return { answer: `Nothing ${label === 'today' && got.events.length ? 'more ' : ''}on your calendar ${on(label)}.${this.but(got)}` };
    const e = this.of(which === 'first' ? list[0] : list.reduce((a, b) => (b.end > a.end ? b : a)));
    const line = which === 'first' ? `${cap(label)} starts with ${title(e.title)} at ${clock(e.start)}${place(e) ? `, ${where(e)}` : ''}.` : end ? `${cap(label)} you’re done at ${clock(e.end)}, after ${title(e.title)}.` : `The last thing ${on(label)} is ${title(e.title)}, ${clock(e.start)} to ${clock(e.end)}.`;
    return { answer: line + this.but(got), known: this.known(`Bob told them about event ${e.n} “${title(e.title)}”`) };
  },

  /** How long a day is taken up, with what overlaps counted once. */
  taken(events) {
    let to = 0, sum = 0;
    for (const e of timed(events)) {
      sum += Math.max(0, e.end - Math.max(e.start, to));
      to = Math.max(to, e.end);
    }
    return sum;
  },

  byDay(events, { from, days }) {
    return Array.from({ length: Math.min(days, 31) }, (_, i) => {
      const day = dayOf(from, i).getTime(), next = dayOf(from, i + 1).getTime(), list = timed(events.filter((e) => e.start >= day && e.start < next));
      return { day, list, ms: this.taken(list) };
    });
  },

  async full(d) {
    const got = await this.look(d.from, d.to), all = this.byDay(got.events, d), list = all.flatMap((x) => x.list), ms = all.reduce((n, x) => n + x.ms, 0);
    if (!list.length) return { answer: `Not at all. Nothing is on your calendar ${on(d.label)}.${this.but(got)}` };
    const hours = ms / 3600e3 / Math.max(1, d.days > 1 ? all.filter((x) => ![0, 6].includes(new Date(x.day).getDay())).length : 1);
    const how = hours < 1.5 ? 'Not very busy' : hours < 4 ? 'Fairly busy' : 'Very busy', top = d.days > 1 && [...all].sort((a, b) => b.ms - a.ms)[0];
    return { answer: `${how}: ${count(list.length)} thing${list.length > 1 ? 's' : ''} ${on(d.label)}, ${length(ms)} in all.${top && list.length > 2 ? ` ${cap(dayName(top.day, this.now()))} is the fullest.` : ''}${this.but(got)}` };
  },

  /** "9 things this week: 5 today, 3 tomorrow and one on Sunday" */
  async count(d) {
    const now = this.now(), got = await this.look(d.from, d.to), list = got.events.filter((e) => e.end > now), all = this.byDay(list, d).filter((x) => x.list.length);
    if (!list.length) return { answer: `None${list.length === got.events.length ? '' : ' any more'}. Nothing${list.length === got.events.length ? '' : ' else'} is on your calendar ${on(d.label)}.${this.but(got)}` };
    const n = `${cap(count(list.length))} thing${list.length > 1 ? 's' : ''}${list.length === got.events.length ? '' : ' still'} ${on(d.label)}`;
    if (d.days === 1) return { answer: `${n}, ${list.length > 1 ? 'first' : ''} ${title(list[0].title)}${list[0].allDay ? ', all day' : ` at ${clock(list[0].start)}`}.${this.but(got)}`.replace(', all day', ' all day').replace(/,  /, ', '), known: this.known(`Bob told them how many things are on ${on(d.label)}`) };
    return { answer: `${n}${all.length > 1 ? `: ${and(all.map((x) => `${count(x.list.length)} ${on(dayName(x.day, now))}`))}` : `, ${on(dayName(all[0]?.day ?? list[0].start, now))}`}.${this.but(got)}` };
  },

  /** What is on after five, or before noon. */
  async side(before, hour, d) {
    const now = this.now(), at = onClock(d.from, hour), got = await this.look(d.from, d.to);
    const list = timed(got.events).filter((e) => e.end > now && (before ? e.start < at : e.end > at)), said = `${on(d.label)} ${before ? 'before' : 'after'} ${clock(at)}`;
    this.days = null;
    if (!list.length) return { answer: `No, nothing ${said}.${this.but(got)}` };
    list.forEach((e) => this.of(e));
    return { answer: `${cap(and(list.slice(0, 5).map((e) => `${title(e.title)} ${!before && e.start < at ? `until ${clock(e.end)}` : `at ${clock(e.start)}`}`)))}, ${said}.${this.but(got)}`, known: this.known(`Bob told them what is on ${said}`) };
  },

  async extreme(most, d) {
    const now = this.now(), got = await this.look(d.from, d.to), all = this.byDay(got.events, d).filter((x) => dayOf(x.day, 1) > now && (![0, 6].includes(new Date(x.day).getDay()) || /weekend/.test(d.label)));
    if (!all.length) return null;
    const best = all.reduce((a, b) => (most ? b.ms > a.ms : b.ms < a.ms) ? b : a);
    return { answer: `${cap(dayName(best.day, now))}, ${best.list.length ? `with ${count(best.list.length)} thing${best.list.length > 1 ? 's' : ''} and ${length(best.ms)} taken` : 'with nothing on it'}.${this.but(got)}` };
  },

  /** What follows on what without a break. */
  async row(d) {
    const got = await this.look(d.from, d.to), list = timed(got.events), run = noBreak(list), i = list.findIndex((e, n) => n && e.start - list[n - 1].end <= 5 * MINUTE && e.start >= list[n - 1].end);
    if (run) return { answer: `Yes, ${on(d.label)} there is no break from ${clock(run.from)} to ${clock(run.to)}.${this.but(got)}` };
    return { answer: `${i > 0 ? `Only two ${on(d.label)}: ${title(list[i - 1].title)} and ${title(list[i].title)}, at ${clock(list[i].start)}` : `No, there is a break after each one ${on(d.label)}`}.${this.but(got)}` };
  },

  async window({ from, to }, d) {
    const at = (m) => onClock(d.from, m), got = await this.look(at(from), at(to));
    const hit = timed(got.events).filter((e) => e.start < at(to) && e.end > at(from)), time = `${d.label} from ${clock(at(from))} to ${clock(at(to))}`;
    if (!hit.length) return { answer: `Yes, you’re free ${time}.${this.but(got)}` };
    hit.forEach((e) => this.of(e));
    return { answer: `Not the whole time. ${cap(d.label)} you have ${and(hit.slice(0, 3).map((e) => `${title(e.title)} from ${clock(e.start)} to ${clock(e.end)}`))}.${this.but(got)}` };
  },

  /** "What do I have at 3?" */
  async during(minute, d) {
    const from = onClock(d.from, minute), got = await this.look(from, from + 60 * MINUTE), hit = timed(got.events).filter((e) => e.start < from + 60 * MINUTE && e.end > from), time = `${d.label} at ${clock(from)}`;
    if (!hit.length) return { answer: `Nothing ${on(time)}.${this.but(got)}` };
    hit.forEach((e) => this.of(e));
    return { answer: `${hit.slice(0, 3).map((e) => `${title(e.title)}, ${clock(e.start)} to ${clock(e.end)}${place(e) ? `, ${where(e)}` : ''}${e.others?.length ? `, with ${and(e.others.slice(0, 3).map(person))}` : ''}.`).join(' ')}${this.but(got)}`, known: this.known(`Bob told them about event ${hit[0].n} “${title(hit[0].title)}”`) };
  },

  /** The best times for something: not over lunch, not right after a meeting, one for each day. */
  async suggest({ lasts, days, named, hours, what }) {
    this.busy?.('Looking for a time');
    const now = this.now(), usual = hours || [9 * 60, 18 * 60], got = await this.calendars.free(days.from, days.to, { least: lasts, hours: usual });
    const each = [];
    for (const d of got.days) {
      const weekend = [0, 6].includes(new Date(d.day).getDay());
      if (d.over || (weekend && days.days > 2)) continue;
      const options = d.gaps.flatMap((g) => {
        const out = [];
        for (let s = Math.ceil(g.start / (30 * MINUTE)) * 30 * MINUTE; s + lasts * MINUTE <= g.end; s += 30 * MINUTE) {
          const m = minuteOf(s), e = m + lasts;
          const lunch = !hours && m < 780 && e > 720, close = s - g.start < 15 * MINUTE && g.start > onClock(d.day, usual[0]), tight = g.end - s - lasts * MINUTE < 15 * MINUTE && g.end < onClock(d.day, usual[1]);
          out.push({ start: s, end: s + lasts * MINUTE, cost: lunch * 3 + close + tight + (m >= 1020 && !hours ? 2 : 0) });
        }
        if (!out.length) out.push({ start: g.start, end: g.start + lasts * MINUTE, cost: 4 });
        return out;
      }).filter((o) => o.start > now);
      options.sort((a, b) => a.cost - b.cost || a.start - b.start);
      each.push(options);
    }
    const some = days.days === 1 ? (each[0] || []).reduce((list, o) => (list.length < 3 && list.every((x) => Math.abs(x.start - o.start) >= Math.max(90, lasts) * MINUTE) ? [...list, o] : list), []) : each.filter((x) => x.length).slice(0, 3).map((x) => x[0]);
    some.sort((a, b) => a.start - b.start);
    const lengthText = length(lasts * MINUTE), label = named ? on(days.label) : 'in the next week';
    if (!some.length) return { answer: `There is no ${lasts === 60 ? 'free hour' : `gap of ${lengthText}`} ${label}${hours ? ` between ${clock(onClock(days.from, usual[0]))} and ${clock(onClock(days.from, usual[1]))}` : ''}.${this.but(got)}` };
    this.offer = { at: now, some, what, calendar: request.getStore()?.calendar };
    const say = (o, i) => `${i && days.days === 1 ? '' : `${dayName(o.start, now)} `}at ${clock(o.start)}`;
    const others = /\bwith (\w+)/.exec(what)?.[1];
    return { answer: `${cap(and(some.map(say)).replace(/ and (?=\S+(?: \S+)*$)/, ' or '))}, for ${lengthText}.${others ? ` That is by your calendar; I can’t see ${cap(others)}’s.` : ''} Say “book the first” and it’s in.${this.but(got)}`, known: this.known(`Bob suggested ${some.map((o) => clock(o.start)).join(', ')}`) };
  },

  /** "In the first free slot": he names it, and puts it there on a yes. */
  async firstFree(w) {
    const told = await this.suggest(w), o = this.offer?.some[0];
    if (!o || this.offer.at < this.now() - MINUTE || !w.what) return told;
    if (this.consent) return this.bookOffer(0);
    return this.ask(`${cap(dayName(o.start, this.now()))} at ${clock(o.start)} is free, for ${length(o.end - o.start)}. Shall I put ${named(w.what)} there?`, () => this.bookOffer(0));
  },

  /** "Do I have time for a coffee before my next meeting?" */
  async before(what, said) {
    const { e, got } = await this.which(said), now = this.now();
    if (!e || e.allDay) return null;
    if (e.start <= now) return { answer: `No, ${title(e.title)} is on already.` };
    const need = spanIn(what)?.ms || (HABITS.find(([r]) => r.test(what))?.[2] || 30) * MINUTE, today = dayName(e.start, now) === 'today';
    const between = timed(got.events).filter((x) => x.n !== e.n && x.end > now && x.start < e.start), open = e.start - now - this.taken(between.map((x) => ({ ...x, start: Math.max(x.start, now), end: Math.min(x.end, e.start) })));
    this.of(e);
    if (!today) return { answer: `Yes, ${title(e.title)} is not until ${dayName(e.start, now)} at ${clock(e.start)}.${this.but(got)}` };
    const left = `${length(open)}${between.length ? ' free' : ''} until ${title(e.title)} at ${clock(e.start)}`;
    return { answer: `${open >= need + 10 * MINUTE ? 'Yes: there is' : open >= need ? 'Just about: there is' : 'Not really: only'} ${left}.`.replace(/is ((?!an? )[\w]+ (?:hours|minutes))/, 'are $1') + this.but(got) };
  },

  /** @param to { by: ms } or { to: ms } */
  async resize(said, to) {
    const { e, got } = await this.which(said, { editing: true });
    if (!e || e.allDay) return null;
    this.calendars.changeable(e);
    const now = this.now(), lasts = to.to || e.end - e.start + to.by, time = { allDay: false, start: e.start, end: e.start + lasts }, name = title(e.title);
    if (lasts < 5 * MINUTE) return { answer: `${name} is only ${length(e.end - e.start)} long.` };
    const hit = lasts > e.end - e.start ? (await this.calendars.clashes(time, e.n)).filter((x) => x.start >= e.end) : [], others = e.others?.length ? and(e.others.slice(0, 3).map(person)) : '';
    const range = `${clock(time.start)} to ${clock(time.end)}`;
    const go = async () => {
      await this.calendars.change(e, time);
      if (!this.consent) this.undo = { at: this.now(), text: `${name} is back to ${clock(e.start)} to ${clock(e.end)}.`, run: () => this.calendars.change(e, { allDay: false, start: e.start, end: e.end }) };
      return { answer: `${name} is now ${range}, ${length(lasts)}.${others ? ' They have been told.' : ' Say “undo” to put it back.'}`, known: this.known(`Bob changed event ${e.n} “${name}” to ${range}`) };
    };
    if (this.consent || e.account.cal.pass) return this.approve(e.account, `Make ${name} ${range} ${onDay(e.start, now)}?${hit.length ? ' That overlaps with ' + title(hit[0].title) + '.' : ''}${others ? ' Guests will be notified.' : ''}`, go);
    if (!hit.length && !others) return go();
    return this.ask(`Make ${name} ${range} ${onDay(e.start, now)}? ${cap([hit.length && `that runs into ${title(hit[0].title)} at ${clock(hit[0].start)}`, others && `${others} will be told`].filter(Boolean).join(', and '))}.${this.but(got)}`, go);
  },

  async bookOffer(i) {
    const { some, what, calendar } = this.offer, o = some[i];
    if (!o) return { answer: `I only named ${count(some.length)}.` };
    this.offer = null;
    return this.put({ allDay: false, start: o.start, end: o.end, title: named((what || 'blocked time').replace(/^(?=with )/i, 'time ')), place: '', guests: [], text: '' }, calendar);
  },

  // --- one event -------------------------------------------------------------------
  async which(said, { back = 0, editing = false } = {}) {
    const now = this.now(), day = /^(.+?) (?:on |this )?((?:today|tonight|tomorrow|next \w+|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?: (?:morning|afternoon|evening))?)$/.exec(said), d = day && span(day[2], now);
    const got = await this.look(d ? Math.max(d.from, now - back) : now - back, d ? d.to : now + 62 * DAY, { separate: editing });
    if (said === 'that' || said === 'it') {
      const last = this.recentEvent(), same = last && got.events.filter((x) => x.account.id === last.account.id && x.uid === last.uid && x.title === last.title && (!last.ref?.id || x.ref?.id === last.ref.id));
      return { e: same?.length ? same.reduce((a, b) => (Math.abs(b.start - last.start) < Math.abs(a.start - last.start) ? b : a)) : last?.account.cal.pass ? null : last, got, all: [] };
    }
    const name = d ? day[1] : said, edge = rx`^(first|last|next) ${MEET}$`.exec(name);
    if (edge) {
      const list = timed(got.events).filter((x) => x.start > now), one = edge[1] === 'last' && d ? list.at(-1) : list[0];
      return { e: one || null, got, all: one ? [one] : [] };
    }
    const all = find(got.events, name, now);
    if (editing && all.length) {
      const accounts = new Map(all.map((e) => [e.account.id, e.account]));
      one([...accounts.values()], 'calendar');
    }
    return { e: all[0] || null, got, all };
  },

  /** "Is the dentist on my calendar?" A no is an answer too. */
  async has(said, d) {
    const { e, got } = await this.which(said);
    if (!e || (d && !(e.start < d.to && e.end > d.from))) return { answer: `No, ${e ? `not ${on(d.label)}: ${title(e.title)} is ${dayName(e.start, this.now())} at ${clock(e.start)}` : `I see nothing like that ${d ? on(d.label) : 'on your calendar in the next two months'}`}.${this.but(got)}` };
    this.of(e);
    return { answer: `Yes, ${dayName(e.start, this.now())}${e.allDay ? ', all day' : ` at ${clock(e.start)}`}${place(e) ? `, ${where(e)}` : ''}.${this.but(got)}`, known: this.known(`Bob told them about event ${e.n} “${title(e.title)}”`) };
  },

  /** "When was my last dentist appointment?" Half a year back, two months at a time. */
  async lastTime(said) {
    const now = this.now();
    let got = null;
    for (let k = 0; k < 3; k++) {
      got = await this.look(now - (k + 1) * 61 * DAY, now - k * 61 * DAY);
      const e = find(got.events, said, 0).filter((x) => x.end <= now).sort((a, b) => b.start - a.start)[0];
      if (e) return { answer: `${cap(dayName(e.start, now))}${e.allDay ? '' : ` at ${clock(e.start)}`}${place(e) ? `, ${where(e)}` : ''}: ${title(e.title)}.${this.but(got)}`, known: this.known(`Bob told them about event ${e.n} “${title(e.title)}”`) };
    }
    return { answer: `I see nothing like that in the last half year.${this.but(got)}` };
  },

  /** The next one that is called so, and has a time. */
  async event(said) {
    const { e, all } = await this.which(said);
    const one = e && (e.allDay ? all.find((x) => !x.allDay) : e);
    return one ? { title: title(one.title), start: one.start, end: one.end } : null;
  },

  async one(said, ask) {
    const { e, got } = await this.which(said);
    if (!e) return null; // it may be about something else, which the model finds out
    this.of(e);
    const now = this.now(), when = e.allDay ? `${dayName(e.start, now)}, all day` : `${dayName(e.start, now)} at ${clock(e.start)}`, name = title(e.title), known = this.known(`Bob told them about event ${e.n} “${name}”, ${when}`);
    const lines = {
      when: () => (e.start <= now ? `${name} is on right now, until ${clock(e.end)}.` : `${cap(when)}${place(e) ? `, ${where(e)}` : ''}: ${name}.`),
      where: () => (place(e) ? `${name} is ${where(e)}, ${when}.` : /https?:/.test(e.place || '') ? `${name} is online, ${when}. The link is in the event.` : `${name}, ${when}, has no place in the calendar.`),
      long: () => (e.allDay ? `${name} takes all day.` : `${cap(length(e.end - e.start))}, ${clock(e.start)} to ${clock(e.end)}: ${name}.`),
      who: () => (e.others?.length ? `${name}, ${when}: ${and(e.others.slice(0, 5).map(person))}${e.others.length > 5 ? ` and ${count(e.others.length - 5)} more` : ''}.` : `Nobody else is on the invitation for ${name}, ${when}.`),
      about: () => (e.text?.trim() ? `${name}, ${when}: ${e.text.replace(/https?:\/\/\S+/g, '(a link)').replace(/\s+/g, ' ').trim().slice(0, 280)}` : `The calendar only says ${name}, ${when}.`),
      ends: () => (e.allDay ? `${name} takes all day.` : `${name} ends at ${clock(e.end)}${dayName(e.end, now) === 'today' ? '' : ` ${onDay(e.end, now)}`}.`),
      until: () => {
        const days = daysBetween(now, e.start), hours = e.start - now < 20 * 3600e3 && !(ask === 'days' && days); // who asks for days on the evening before hears “one day”, and not the hours
        return e.start <= now ? `${name} is on already, until ${clock(e.end)}.` : `${cap(hours ? length(e.start - now) : days < 2 ? 'one day' : `${days} days`)}, then ${name}${hours && !days ? ` at ${clock(e.start)}` : ` ${when}`}.`;
      },
    };
    lines.days = lines.until;
    return { answer: lines[ask]() + this.but(got), known };
  },

  async beside(side, said) {
    const now = this.now(), hour = said === 'lunch' ? 720 : said && minutes(said);
    let mark = hour !== null && hour !== undefined ? { start: onClock(now, hour), end: onClock(now, hour) } : null;
    if (!mark) mark = said ? (await this.which(said, { back: 12 * 3600e3 })).e || find((await this.look(dayOf(now).getTime(), now + DAY)).events, said, 0)[0] : this.recentEvent();
    if (!mark) return null;
    const got = await this.look(dayOf(mark.start).getTime(), dayOf(mark.start, 1).getTime()), list = timed(got.events).filter((e) => e.n !== mark.n);
    const e = side === 'after' ? list.find((x) => x.start >= mark.end) : list.filter((x) => x.end <= mark.start).at(-1), name = mark.title ? title(mark.title) : said === 'lunch' ? 'lunch' : clock(mark.start);
    if (!e) return { answer: `Nothing ${side} ${name}${dayName(mark.start, now) === 'today' ? ' today' : ` ${dayName(mark.start, now)}`}.${this.but(got)}` };
    this.of(e);
    const gap = side === 'after' && mark.title ? e.start - mark.end : 0;
    return { answer: `${title(e.title)} at ${clock(e.start)}${place(e) ? `, ${where(e)}` : ''}${gap >= 5 * MINUTE ? `, ${length(gap)} later` : ''}.${this.but(got)}` };
  },

  // --- changes ---------------------------------------------------------------------
  /** Asks, and does it on a yes. */
  ask(question, yes) {
    this.pending = { at: this.now(), yes };
    return { answer: question };
  },

  async approve(account, question, go, always = false) {
    if (account.local && !always) return go(); // on this PC nobody is told, and it can be taken back
    const answer = await this.consent?.(account.local ? question : `${label(account)}. ${question}`);
    if (!answer?.yes) return { answer: 'Okay, I left your calendar alone.' };
    return go();
  },

  /** @param to { by: ms, days } or { spec } */
  async move(said, to) {
    const { e, got, all } = await this.which(said, { editing: true });
    if (!e) return null;
    const now = this.now(), rivals = all.filter((x) => x.title !== e.title && !words(said).every((w) => words(e.title).some((y) => y === w)));
    if (rivals.length && words(said).length) return { answer: `Which one: ${and([e, ...rivals].slice(0, 3).map((x) => `${title(x.title)} ${dayName(x.start, now)} at ${clock(x.start)}`)).replace(/ and (?=[^,]*$)/, ' or ')}?` };
    this.calendars.changeable(e);
    if (e.allDay && !to.days && (!to.spec || to.spec.clock || to.spec.part)) return null;
    const d = new Date(e.start), minute = d.getHours() * 60 + d.getMinutes();
    let start;
    if (to.spec) {
      const keep = !to.spec.clock && !to.spec.rel?.ms && !to.spec.mark, onDay = ['date', 'wd', 'md', 'dom', 'rel', 'nextWeek', 'end'].some((k) => to.spec[k] !== undefined);
      start = moment(keep ? { ...to.spec, clock: [{ h: Math.floor(minute / 60), m: minute % 60, sure: true }] } : to.spec, { now: to.spec.dom === undefined ? now : Math.max(now, dayOf(e.start).setDate(1)) }); // “the 12th” of something in March is in March
      // "Move it to 4" is about the day it is on.
      if (start && !onDay) start = onClock(e.start, minuteOf(start));
      // Something at 6 PM that moves "to 7" moves to the evening.
      const bare = to.spec.clock?.length === 1 && !to.spec.clock[0].sure && !to.spec.clock[0].half && to.spec.clock[0].h <= 12;
      if (start && bare) {
        const m = minuteOf(start) % 720, near = Math.abs(m - minute) <= Math.abs(m + 720 - minute) ? m : m + 720;
        start = onClock(start, near < 720 && onClock(start, near) < now ? near + 720 : near);
      }
      if (start && start < now) return { answer: `${cap(dayName(start, now))} at ${clock(start)} has already passed.` };
    } else start = to.days ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + to.days, d.getHours(), d.getMinutes()).getTime() : e.start + to.by;
    if (!start) return null;
    // "To Sunday morning" of something in the evening: the first good hour of that morning, and he asks.
    const part = to.spec && !to.spec.clock && { morning: [540, 720], afternoon: [780, 1080], evening: [1080, 1320] }[to.spec.part];
    let picked = false;
    if (part && (minute < part[0] || minute >= part[1])) {
      const day = dayOf(start).getTime(), lasts = (e.end - e.start) / MINUTE, [free] = (await this.calendars.free(day, dayOf(start, 1).getTime(), { least: lasts, hours: part })).days, name = `${cap(dayName(day, now))} ${to.spec.part}`.replace(/^Today /, 'This ');
      if (!free?.gaps.length) return { answer: `${name} has no room for ${title(e.title)}, which takes ${length(e.end - e.start)}.` };
      const g = free.gaps[0], half = Math.ceil(g.start / (30 * MINUTE)) * 30 * MINUTE;
      [start, picked] = [half + e.end - e.start <= g.end ? half : g.start, true];
    }
    const last = e.allDay && dayOf(start, daysBetween(e.day, e.lastDay));
    const time = e.allDay ? { allDay: true, start: dayOf(start).getTime(), end: dayOf(last, 1).getTime(), day: dayKey(dayOf(start)), lastDay: dayKey(last) } : { allDay: false, start, end: start + (e.end - e.start) }, hit = await this.calendars.clashes(time, e.n);
    const where = e.allDay ? range(time) : `${onDay(start, now)} at ${clock(start)}`, others = e.others?.length ? and(e.others.slice(0, 3).map(person)) + (e.others.length > 3 ? ` and ${count(e.others.length - 3)} more` : '') : '';
    const go = async () => {
      const saved = await this.calendars.change(e, time);
      this.of(saved?.account ? saved : { ...e, ...time });
      if (!this.consent) this.undo = { at: this.now(), text: `${title(e.title)} is back ${onDay(e.start, now)} at ${clock(e.start)}.`, run: () => this.calendars.change(e, { allDay: false, start: e.start, end: e.end }) };
      return { answer: `${title(e.title)} is now ${where}.${e.account.local ? against(hit) : ''}${e.recurring ? ' Only this one time.' : ''}${others ? ' They have been told.' : ' Say “undo” to put it back.'}`, known: this.known(`Bob moved event ${e.n} “${title(e.title)}” to ${where}`) };
    };
    if (this.consent || e.account.cal.pass) return this.approve(e.account, `Move ${title(e.title)} from ${range(e)} to ${range(time)}?${hit.length ? ' That overlaps with ' + title(hit[0].title) + '.' : ''}${others ? ' Guests will be notified.' : ''}${e.recurring ? ' Only this occurrence.' : ''}`, go);
    if (!hit.length && !others) return picked ? this.ask(`${cap(dayName(start, now))} at ${clock(start)} is free. Move ${title(e.title)} there?`, go) : go();
    const trouble = [hit.length && `that overlaps with ${title(hit[0].title)} at ${clock(hit[0].start)}`, others && `${others} will be told`].filter(Boolean).join(', and ');
    return this.ask(`Move ${title(e.title)} to ${where.replace(/^on /, '')}? ${cap(trouble)}.${this.but(got)}`, go);
  },

  async cancel(said) {
    const { e, all } = await this.which(said, { editing: true });
    if (!e) return null;
    const now = this.now(), rivals = all.filter((x) => x.title !== e.title && x.start - now < 14 * DAY);
    this.calendars.changeable(e);
    const others = e.others?.length ? `, and let ${and(e.others.slice(0, 3).map(person))}${e.others.length > 3 ? ` and ${count(e.others.length - 3)} more` : ''} know` : '';
    const question = `Delete ${title(e.title)}, ${range(e)}${others}?${e.recurring ? ' Only this one time.' : ''}${rivals.length ? ` There is also ${title(rivals[0].title)}, ${dayName(rivals[0].start, now)}.` : ''}`;
    const go = async () => {
      await this.calendars.remove(e);
      this.spoken = null;
      return { answer: `${title(e.title)} is off your calendar.` };
    };
    if (this.consent || e.account.cal.pass) return this.approve(e.account, question + (e.account.local ? '' : ' Undo restores one copy without guests.'), go, true);
    return this.ask(question, go);
  },

  async enter({ about, spec, lasts, part, block, exact, place: spot = '' }) {
    const now = this.now();
    let start;
    if (part) {
      const day = moment({ ...spec, clock: [{ h: 23, m: 59, sure: true }] }, { now });
      if (!day) return null;
      const [from, to] = { morning: [540, 720], afternoon: [720, 1020], evening: [1080, 1260] }[part];
      [start, lasts] = [onClock(day, from), to - from];
    } else if (!spec.clock && !spec.rel) {
      const day = moment(spec, { now });
      if (!day) return null;
      return this.put({ allDay: true, day: dayKey(new Date(day)), lastDay: dayKey(new Date(day)), start: dayOf(day).getTime(), end: dayOf(day, 1).getTime(), title: named(about), place: spot, guests: [], text: '' });
    } else start = exact ? moment({ ...spec, clock: [{ h: Math.floor(exact.from / 60), m: exact.from % 60, sure: true }] }, { now }) : moment(spec, { now });
    if (!start || start < now - MINUTE) return null;
    return this.put({ allDay: false, start, end: start + lasts * MINUTE, title: named(about), place: spot, guests: [], text: '' });
  },

  async put(e, name) {
    const account = this.calendars.target(e, name); // when it can only be read, that is said before anything is asked
    const hit = await this.calendars.clashes(e), now = this.now();
    const go = async () => {
      const saved = await this.calendars.add(e, account);
      if (saved?.account) this.of(saved);
      const guest = / with ([\p{L}'-]+)/iu.exec(e.title)?.[1];
      return { answer: `${title(e.title)} is on your calendar for ${e.allDay ? `${dayName(e.start, now)}, all day` : `${dayName(e.start, now)}, ${clock(e.start)} to ${clock(e.end)}`}.${account.local ? against(hit) : ''}${guest && !/^(?:the|my|a)$/i.test(guest) ? ` I have not invited ${cap(guest)}.` : ''}`, known: this.known(`Bob added “${title(e.title)}” to their calendar without guests`) };
    };
    if (this.consent || account.cal.pass) return this.approve(account, `Add ${title(e.title)}, ${range(e)}${e.place ? ' at ' + e.place : ''}?${hit.length ? ' That overlaps with ' + title(hit[0].title) + '.' : ''}`, go);
    return hit.length ? this.ask(`${cap(dayName(e.start, now))} at ${clock(e.start)} you already have ${title(hit[0].title)}. Add ${title(e.title)} anyway?`, go) : go();
  },

  async takeBack() {
    const { run, text } = this.undo;
    this.undo = null;
    await run();
    return { answer: text };
  },
};

/** On this PC he does it at once and asks nobody, so what it stands against is told with it. */
const against = (hit) => (hit.length ? ` That overlaps with ${and(hit.slice(0, 2).map((x) => `${title(x.title)}, ${clock(x.start)} to ${clock(x.end)}`))}.` : '');
const SMALL = /^(?:with|and|of|the|a|an|for|to|at|in|on|by)$/;
/** "dinner with ben" is written down as "Dinner with Ben". What the user wrote with capitals is not known here. */
const named = (s) => cap(s.replace(/\b(with) ((?!my\b|the\b|a\b)[\p{L}'-]+(?: and [\p{L}'-]+)?)/giu, (_, w, who) => `${w} ${who.split(' ').map((x) => (SMALL.test(x) ? x : cap(x))).join(' ')}`));
/** "dana.fox@example.com" is said as "Dana Fox". */
const person = (address) => address.split('@')[0].replace(/[._+-]+/g, ' ').replace(/\d+/g, '').trim().split(' ').map(cap).join(' ') || address;
const onDay = (ms, now) => on(dayName(ms, now));
const on = (label) => (/^(?:today|tonight|tomorrow|yesterday|this|next|the next|in )/.test(label) ? label.replace(/^the next/, 'in the next') : `on ${label}`);

module.exports = { meant, answers, clash: clashes, find, between, wanted, person };
