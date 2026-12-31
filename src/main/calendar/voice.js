'use strict';
// Only a calendar request can turn a phrase into an event. Names, places and
// notes stay in the private page even if a date still needs clarification.
const { tidy } = require('../language');
const { pull, settle, dayKey, nextAfter, readSpan, cap, MINUTE } = require('../tasks/when');
const { hours, duration, options, consistent, period } = require('./dates');
const { at, event, alerts } = require('./events');

const local = /\b(?:on|in|into|to) (?:(?:the|my|your|local|bob'?s|own) )*calendar\b/i;
const open = /^(?:(?:open(?: up)?|show(?: me)?|pull up|bring up|go to|view|launch|display|see|pop up|take me to|switch to) )?(?:(?:the|my|your|local|bob'?s|own) )*calendar(?: up| page)?(?: (?:in |to )?(month|week|day|agenda)(?: view)?)?(?: (.*))?$/i;
const elsewhere = /\b(?:google|outlook(?:\.com)?|[\w.+-]+@[\w.-]+|icloud|microsoft|apple|windows|connected|shared|work|online|exchange|gmail|office 365) (?:\w+ )?calendar\b|\b(?:invite|email|send|text (?:him|her|them)|call me|remind me to|share|notify .+ that)\b/i;
const dateWords = /\b(?:today|tonight|tomorrow|yesterday|every|daily|weekly|weekdays?|monthly|yearly|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|\d{4}-\d\d-\d\d)\b/i;
const task = /\b(?:reminders?|alarms?|timers?|tasks?|to[ -]?dos?|checklist|shopping list|my list|grocery list|playlist|countdown|sticky note|note(?= ?:)|widget|spreadsheet|a (?:row|column|line|sentence|slide|paragraph))\b/i;
const computer = /\b(?:restart|shut ?down|reboot|hibernate|log off|sign out|launch|open|turn off|turn on|run a script|press enter|close the window|download|back up|delete|cancel|automate)\b/i;

function entry(words, now, color, length = 60) {
  let minutes = length, alert = null, place = '', timed = false;
  if (/\b(?:either|or|and then|instead|except|around|about \d|by \d|first available|next free|next available|when i|sometime|before noon|after noon|time zone|utc|gmt|[epcm][sd]t)\b/i.test(words) ||
      (words.match(/\b(?:today|tomorrow|yesterday|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{4}-\d\d-\d\d)\b/ig) || []).length > 1) return;
  let text = words.replace(/^(?:(?:my|an?|the|our) )+/i, '').replace(/^(?:new )?(?:calendar )?(?:event|entry) (?:called |named |for )?/i, '')
    .replace(/\bfor (?=(?:today|tonight|tomorrow|this|next|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:the )?\d+(?:st|nd|rd|th)?(?!\.\d| (?:min|hour|hr))|january|february|march|april|may|june|july|august|september|october|november|december)\b)/ig, 'on ')
    .replace(/[, ]+(?:and )?remind me (.+) (?:before(?:hand)?|early|in advance)$/i, (_, span) => {
      const size = readSpan(span);
      alert = size?.days === 1 ? 1440 : size?.ms / MINUTE;
      return '';
    });
  // Never interpret a duration as another date.
  text = text.replace(/ for ((?:[\w.-]+ ){1,4}(?:minutes?|mins?|hours?|hrs?)(?: and a half)?|(?:\d+)[- ]?(?:min|hr)s?)\b/i, (all, size) => {
    minutes = duration(size);
    timed = true;
    return '';
  });
  text = text.replace(/^(\d+)[- ](minute|hour)s? /i, (_, n, unit) => {
    minutes = timed ? null : duration(n + ' ' + unit);
    timed = true;
    return '';
  });
  if (!minutes) return;
  const allDay = /\ball[- ]day\b/i.test(text);
  text = text.replace(/\ball[- ]day\b/i, '').replace(/\s+/g, ' ').trim();
  const range = hours(text);
  if (range) {
    if (timed) return;
    minutes = range.to - range.from;
    text = text.replace(range.match, 'at ' + String(Math.floor(range.from / 60)).padStart(2, '0') + ':' + String(range.from % 60).padStart(2, '0'));
  }
  const opts = options(now);
  let got = pull(text.trim(), opts);
  const last = !got.found && /^(.+) (at|in|with) ([\p{L}][\p{L}\d'& .-]{1,90})$/iu.exec(text);
  if (last) {
    if (dateWords.test(last[3]) || /\b(?:noon|midnight|morning|afternoon|night|evening|at|minutes?|hours?)\b/i.test(last[3])) return;
    got = pull(last[1], opts);
    if (last[2].toLowerCase() === 'with') got.rest += ' with ' + last[3];
    else place = last[3];
  }
  const title = cap(got.rest.replace(/^(?:for|called|named) /i, '').replace(/ (?:on|for)$/i, '').trim());
  const { spec } = got;
  if (!got.found || !title || !alerts.includes(alert) || dateWords.test(title) || !consistent(spec, now, text) ||
      /^(?:it|this|that|something|called|named|an? event|event|entry|and|at|on|for)$/i.test(title) ||
      spec.clock?.length > 1 || (allDay && (spec.clock || spec.part || timed)) || (timed && !spec.clock && !spec.rel?.ms) ||
      (spec.part && !spec.clock) || (spec.end && !spec.rec) || ['nextweek', 'nextmonth', 'weekend', 'nextweekend'].includes(spec.date) ||
      /\b(?:at \d+|\d{1,2}:\d\d|\d{1,2}\s?[ap]\.?m|and then|last week|until|remind me|noon|midnight|from \d+|between|minutes?|hours?|calendar|tomorrow)\b/i.test(title)) return;
  if (!spec.part && /\b(dinner|party|supper)\b/i.test(title) && spec.clock?.length && !spec.clock[0].half && !spec.clock[0].sure) spec.part = 'evening';
  const { when, guessed } = settle(spec, opts);
  if (!when || when.times?.length > 1) return;
  const repeat = when.type === 'once' || when.type === 'at' ? 'once' :
    when.type === 'day' && when.n === 1 ? 'daily' :
    when.type === 'week' && when.n === 1 && when.days.length === 1 ? 'weekly' :
    when.type === 'week' && when.n === 1 && when.days.join() === '1,2,3,4,5' ? 'weekdays' :
    when.type === 'month' && when.n === 1 && when.dom > 0 ? 'monthly' :
    when.type === 'year' ? 'yearly' : null;
  const start = repeat && nextAfter(when, now);
  if (!start) return;
  const date = new Date(start);
  if (when.times && !guessed && when.times[0] !== date.getHours() * 60 + date.getMinutes()) return;
  if (range && (date.getHours() * 60 + date.getMinutes() !== range.from ||
      new Date(start + minutes * MINUTE).getTimezoneOffset() !== date.getTimezoneOffset())) return;
  return event({ title, place, day: dayKey(date), time: guessed || allDay ? '' : at(date), minutes, alert, color, repeat,
    until: when.until ? dayKey(new Date(when.until)) : '' });
}

// "Block an hour tomorrow at 3 for deep work". A connected calendar has its own way with it.
const BLOCK = /^(?:block|set aside|reserve)(?: off| out)? ((?:an?|half an|\w+)(?: and a half)? (?:minutes?|hours?)) ((?:(?:on|this|next) )?(?:today|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day),? at [\w:.' ]{1,12}?) (?:for|to) (.{2,60})$/i;

// Short replies are meaningful only during a recent, still open private visit.
// A provider name, guest action or a different app always belongs to its own route.
function command(text, { connected = false, recent = false, now = Date.now() } = {}) {
  if (typeof text !== 'string' || text.length > 600) return;
  let words = tidy(text).replace(/[?!.]+$/, '').trim().replace(/^whats /i, "what's ");
  if (!connected) words = words.replace(BLOCK, 'add $3 to my calendar $2 for $1');
  if (elsewhere.test(words) || task.test(words) || /\b(?:and then|then (?:add|open|go)|on (?:google|outlook|icloud)|in (?:outlook|icloud|google))\b/i.test(words)) return;
  const explicitLocal = /\b(?:local|bob'?s|own|private) calendar\b|\bcalendar (?:in bob|on this pc)\b/i.test(words);
  words = words.replace(/\b(?:local|bob'?s|own|private) calendar\b|\bcalendar (?:in bob|on this pc)\b/ig, 'calendar');
  const full = / (?:in )?full ?screen$/i.test(words);
  const page = open.exec(words.replace(/ (?:in )?full ?screen$/i, ''));
  if (page) {
    const suffix = / (?:in )?(day|week|agenda|month) view$/i.exec(page[2] || '');
    const mode = (page[1] || suffix?.[1])?.toLowerCase();
    if (!page[2]) return { mode, full };
    // A dated lookup may refer to a connected calendar. Leave that route
    // intact unless the user specifies a local display or a particular view.
    if (connected && !explicitLocal && !full && !mode && /^show\b/i.test(words)) return;
    const when = page[2].replace(suffix?.[0] || '', '').replace(/^(?:(?:for |on |to )?(?:the )?(?:week|day|month) )?of /i, '');
    if (!period(when, now) && !/^(?:(?:for|on|to) )?(?:\d|today|tomorrow|yesterday|next|this|last|january|february|march|april|may|june|july|august|september|october|november|december)/i.test(when)) return;
    return { kind: 'show', when, mode: mode || /^(?:for |on |to )?(?:the )?(week|month|day) of /i.exec(page[2])?.[1].toLowerCase(), full };
  }
  // Calendar creation was already local in 6.2, including on PCs with a
  // connected read-only overlay. Keep existing connector questions and edits.
  if (connected && !explicitLocal && !/^(?:add|schedule|put|create|make|set up|pencil in|enter) /i.test(words)) return;
  const jump = /^(?:go|jump|take me|switch) to (.+?) (?:on|in) (?:my |the )?calendar$/i.exec(words);
  if (jump) return { kind: 'show', when: jump[1] };
  const scope = /\bcalendar\b/i.test(words);
  const clean = words.replace(/\b(?:on|in|from|to) (?:my |the )?calendar\b/i, '').replace(/\s+/g, ' ').trim();
  let m = /^(?:what(?:'s| is) (?:(?:on|in) (?:my |the )?(?:calendar|schedule|agenda)|my (?:schedule|agenda))|(?:show(?: me)?|read(?: me)?|check|list) (?:my |the )?(?:schedule|agenda|(?:calendar )?events)|what (?:do i have|have i got)(?: (?:scheduled|planned))?(?: on(?: (?:my |the )?calendar)?)?|do i have (?:anything|any events)(?: scheduled)?)(?: (.+))?$/i.exec(words);
  if (m && (scope || (m[1] ? period(m[1], now) : /schedule|agenda|events/i.test(words)))) return { kind: 'list', when: m[1] || 'today' };
  m = /^(?:what(?:'s| is) on|do i have (?:anything|any events))(?: for)? (.+)$/i.exec(clean);
  if (m && period(m[1], now)) return { kind: 'list', when: m[1] };
  m = /^what (?:does|will) my (day|week|month|calendar|schedule) look like(?: (.+))?$/i.exec(words);
  if (m) return { kind: 'list', when: m[2] || (/^(week|month)$/i.test(m[1]) ? m[1] : 'today') };
  if (/^(?:what(?:'s| is)|when(?:'s| is)|show(?: me)?) (?:my |the )?next (?:calendar )?(?:event|appointment|meeting)$|^what(?:'s| is) next (?:on|in) my calendar$/i.test(words))
    return { kind: 'next', category: /\b(appointment|meeting)$/i.exec(words)?.[1].toLowerCase() };
  m = /^(?:when (?:am i|are we) (?:free|available)|(?:am i|is my calendar) (?:free|available|open)|(?:show|find)(?: me)? (?:an? )?(?:(?:free|open|available) (?:slot|time|space)|availability))(?: (.+))?$/i.exec(clean);
  if (m) {
    const tail = m[1] || '';
    const length = /(?:^| )for ([\w -]+? (?:minutes?|mins?|hours?))(?= |$)/i.exec(tail);
    const when = length ? tail.replace(length[0], '').trim() : tail;
    if (scope || !when || period(when, now)) return { kind: 'free', when: when || 'today', length: length && length[1] };
  }
  m = /^(?:find|show)(?: me)? (?:a )?(.+?(?:minutes?|mins?|hours?))(?: (?:of )?(?:free time|free|open|available|slot|gap))?(?: (.+))?$/i.exec(clean.replace(/(\d+)-(minute|hour)/i, '$1 $2'));
  if (m && duration(m[1]) && (!m[2] || period(m[2], now))) return { kind: 'free', length: m[1], when: m[2] || 'today' };
  m = /^(?:am i double[- ]booked|(?:show|find|check for|do i have)(?: me)? (?:any )?(?:calendar |scheduling )?(?:conflicts|overlaps|double bookings))(?: (.+))?$/i.exec(clean);
  if (m && (scope || /booked|scheduling/i.test(words) || m[1] && period(m[1], now))) return { kind: 'conflicts', when: m[1] || 'today' };
  if (recent) {
    m = /^make (it|that|that one) (.+?)(?: long)?$/i.exec(words);
    if (m && duration(m[2])) return { kind: 'resize', name: m[1], value: m[2] };
    m = /^(?:what about |how about |go to |show me )?(.+)$/i.exec(words);
    if (m && /^(?:today|tomorrow|yesterday|(?:this|next|last) (?:week|month)|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i.test(m[1])) return { kind: 'follow', when: m[1] };
  }
  const target = (name) => scope || /\b(?:meeting|appointment|event|dentist|doctor|lunch|dinner|breakfast|standup|stand-up|rehearsal|practice|haircut|lesson|checkup|interview)\b/i.test(name) ||
    (recent && /^(?:it|that|that one|this one|the first one|the second one|the third one)$/i.test(name));
  m = /^(?:cancel|delete|remove|edit|update|when is|when's|what time is|how long is|find|show me) (.+)$/i.exec(clean);
  if (m && target(m[1]) && !computer.test(m[1]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|all|every)\b/i.test(m[1])) {
    if (/^(cancel|delete|remove) /i.test(clean)) return { kind: 'cancel', name: m[1] };
    if (/^(edit|update) /i.test(clean) && !/ to /i.test(m[1])) return { kind: 'edit', name: m[1] };
    if (!/^update /i.test(clean)) return { kind: 'lookup', name: m[1] };
  }
  m = /^(move|reschedule|rename|change|update|make|extend|shorten|push) (.+?) (?:to|by|back by|last|for) (.+)$/i.exec(clean);
  if (m && target(m[2]) && !computer.test(m[2]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|location|duration|place|name|title|color|time of|date of)\b/i.test(m[2])) {
    const verb = m[1].toLowerCase(), name = m[2], value = m[3];
    if (verb === 'rename') return { kind: 'rename', name, value };
    if (/^(?:extend|shorten)$/.test(verb)) return { kind: verb, name, value, absolute: / to /i.test(clean) };
    if (duration(value)) return { kind: / by /i.test(clean) || verb === 'push' ? 'later' : 'resize', name, value };
    if (verb !== 'make') return { kind: 'move', name, value };
  }
  m = /^(?:set|change|update) (?:the )?(location|place|name|title|duration|time|date|color) (?:of|for) (.+?) to (.+)$/i.exec(clean);
  if (m && target(m[2])) return { kind: ({ location: 'place', place: 'place', name: 'rename', title: 'rename', duration: 'resize', date: 'move', time: 'move', color: 'color' })[m[1].toLowerCase()], name: m[2], value: m[3] };
  const add = /^(?:add|schedule|put|create|make|set up|pencil in|enter) (.+)$/i.exec(words);
  if (!add) return;
  const explicit = local.test(words) || /\bcalendar (?:event|entry)\b/i.test(words);
  const named = /\b(?:appointments?|meeting|event)\b/i.test(add[1]);
  if (!explicit) {
    if (computer.test(words) || /\b(?:on|to|in) (?:the |my )?(?:list|table|board|document|sheet|note|file|contacts?|shopping|cart|desktop|screen)\b/i.test(words)) return;
    if (!named && !(/^(?:add|schedule|pencil in) /i.test(words) && dateWords.test(words))) return;
    if (named && !dateWords.test(words) && !/\b(?:at|for|on|tomorrow|today|noon|midnight|\d{1,2}:\d\d)\b|\b(?:appointment|event|meeting)$/i.test(words)) return;
  }
  return { words: add[1].replace(local, '').replace(/\s+/g, ' ').trim() };
}
module.exports = { command, entry };
