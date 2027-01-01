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

const DAY_WORD = '(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)', IT = '(?:it|that|this|that one|this one|the (?:event|appointment|meeting))';
/** What is in calendars, so that “I have …” is no headache and “move …” no file. */
const KIND = /\b(?:meetings?|appointments?|event|call|interview|dentist|doctor|physio\w*|therap\w+|vet|optician|orthodontist|hairdresser|barber|haircut|check-?up|stand-?up|sync|review|lunch|dinner|breakfast|brunch|coffee|drinks|party|birthday|wedding|funeral|concert|gig|match|game|gym|yoga|class|lesson|lecture|seminar|exam|test|workshop|training|webinar|flight|train|rehearsal|practice|presentation|date|visit|viewing|session|surgery|scan|massage|show|play|movie|reservation|deadline)\b/i;
const EVERY = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly', daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' };

/** What a short sentence does to the event that they have just made, moved or heard of. */
// “The 12th”, with an hour or without: which month is only known from the event, see monthOf() in requests.js.
const BARE_DAY = /^(?:the )?\d{1,2}(?:st|nd|rd|th)(?: (?:at|from) .+)?$/i;
function onIt(words, now) {
  const t = words.replace(/^(?:(?:actually|no|oh|sorry|wait|and|ok|okay|then|hmm|also|please|better)[, ]+)+/i, '').replace(/,? (?:instead|then|please|actually)$/i, '').trim(), name = 'it';
  const clocked = (s) => {
    const { spec, rest, found } = pull(s, { ...options(now), terse: true });
    return found && !rest && (spec.clock?.length === 1 || !spec.clock) && !spec.rec && !spec.every && !spec.rel?.ms && !spec.sooner && !spec.soft && consistent(spec, now, s) ? spec : null;
  };
  if (/^(?:undo(?: (?:it|that))?|take (?:it|that) back|put (?:it|that) back)$/i.test(t)) return { kind: 'undo' };
  let m = new RegExp('^(?:cancel|delete|remove|scrap|drop) ' + IT + '$', 'i').exec(t);
  if (m) return { kind: 'cancel', name };
  m = /^(?:remind|notify|alert|tell|warn) me (?:about it )?(.+?) (?:before(?:hand)?|earlier|ahead|early|in advance)(?: (?:it|that))?$/i.exec(t);
  if (m) return alerts.includes(duration(m[1])) || /^(?:a|one) day$/i.test(m[1]) ? { kind: 'alert', name, value: /day$/i.test(m[1]) ? '24 hours' : m[1] } : undefined;
  m = new RegExp('^(?:repeat ' + IT + '|make ' + IT + ' repeat|make ' + IT + '|(?:it|that) (?:repeats|is))(?: (?:happen|repeat))? ?(?:every )?(day|weekday|week|month|year|daily|weekly|monthly|yearly)$', 'i').exec(t);
  if (m && /every|ly$/i.test(t)) return { kind: 'repeat', name, value: EVERY[m[1].toLowerCase()] };
  m = new RegExp('^(?:(?:call|rename|name) ' + IT + '(?: to)?|(?:it|that)(?:[\'’]s| is) called|(?:it|that) should be called) (.+)$', 'i').exec(t);
  if (m) return { kind: 'rename', name, value: m[1] };
  // “An hour later”, “push it back 30 minutes”, “half an hour earlier”
  m = new RegExp('^(?:(?:make|move|push|shift|bring|put|have) ' + IT + ' )?(?:back |forward |up |out )?(?:by )?(.+? (?:minutes?|mins?|hours?))(?: (later|earlier|back|sooner|forward))?$', 'i').exec(t);
  if (m && duration(m[1])) {
    const verb = /^\w+/.exec(t)[0].toLowerCase(), way = (m[2] || '').toLowerCase();
    if (way) return { kind: /earlier|sooner|forward/.test(way) ? 'earlier' : 'later', name, value: m[1] };
    if (/^(?:make|have)$/.test(verb)) return { kind: 'resize', name, value: m[1] };
    if (/^(?:push|move|shift)$/.test(verb)) return { kind: 'later', name, value: m[1] };
    if (verb === 'bring') return { kind: 'earlier', name, value: m[1] };
    return;
  }
  m = new RegExp('^(?:make|have) ' + IT + ' (.+?)(?: long)$|^(?:it|that) (?:takes|lasts|will take|will last|goes on for)(?: about)? (.+)$|^(?:it[\'’]s |it is )?for (.+? (?:minutes?|mins?|hours?))$', 'i').exec(t);
  if (m && duration(m[1] || m[2] || m[3])) return { kind: 'resize', name, value: m[1] || m[2] || m[3] };
  m = new RegExp('^(?:(?:move|change|make|set|put|shift|push|reschedule|have|switch) ' + IT + '|(?:it|that)(?:[\'’]s| is| starts| begins)) (?:to |at |for |on |from )?(.+)$', 'i').exec(t);
  if (m && (BARE_DAY.test(m[1]) || clocked(m[1]) || clocked('at ' + m[1]))) return { kind: 'move', name, value: BARE_DAY.test(m[1]) || clocked(m[1]) ? m[1] : 'at ' + m[1] };
  // “Not tomorrow, the day after”, “not the 10th, the 12th”, “not at 3, at 4”
  m = /^not (?:on |at )?(.+?),? (?:but |make it |i meant? )?(?:on |to )?((?:the day after|the next day|(?:the )?\d{1,2}(?:st|nd|rd|th)|(?:at )?\d{1,2}(?::\d\d)?(?: ?[ap]m)?|today|tomorrow|(?:next )?\w+day)(?: at .+)?)$/i.exec(t);
  if (m && (BARE_DAY.test(m[1]) || clocked(m[1]) || clocked('at ' + m[1]))) return { kind: 'move', name, value: /^\d{1,2}(?::\d\d)?(?: ?[ap]m)?$/i.test(m[2]) ? 'at ' + m[2] : m[2] };
  m = /^not (?:on |at )?(.+)$/i.exec(t);
  if (m && (BARE_DAY.test(m[1]) || clocked(m[1]) || clocked('at ' + m[1]))) return { kind: 'move', name, value: t }; // he asks when, then
  // The hour alone: “at 3”, “3 pm”, “at half past two”
  m = /^(?:at |from )?(noon|\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\.?| o['’]?clock)?|(?:half|quarter) (?:past|to) \w+|\w+ (?:o['’]?clock|thirty|fifteen))$/i.exec(t);
  if (m && (/^(?:at|from) /i.test(t) || /[ap]\.?m|clock|noon|:/i.test(m[1])) && clocked('at ' + m[1])?.clock) return { kind: 'move', name, value: 'at ' + m[1] };
  m = /^(?:(?:it|that)(?:['’]s| is) (?:at|in)|(?:the )?(?:place|address|location) is) (.{3,120})$/i.exec(t);
  if (m && !clocked('at ' + m[1])) return { kind: 'place', name, value: m[1] };
}

/** “I have a haircut Saturday at ten”, “put dinner with Tom on Friday at 7”, “block an hour tomorrow at 3 for deep work”: only when all of it is a day, an hour and a name. */
function stated(words, now, connected = false) {
  if (words.length > 140 || /[?;]|, (?:can|could|so|but|what|which|please|and)\b| (?:so|because|but|which|if|unless|or) |\b(?:last|yesterday|ago|did|had)\b/i.test(words)) return;
  // “I have a meeting in ten minutes, get everything out of the way” is the reason for something, and too late to be written down.
  if (/\bin (?:an?|half an?|\w+|\d+) (?:minutes?|mins?|hours?)\b/i.test(words)) return;
  let m = /^(?:block|reserve|set aside|keep|hold)(?: off| out)? (.+)$/i.exec(words);
  if (m) {
    if (connected) return; // a calendar that is connected has its own way with it
    const d = "((?:an?|half an?|\\d+|one|two|three|four)(?: and a half)?[- ](?:hours?|minutes?|mins?)(?: and a half)?)";
    const x = new RegExp('^' + d + ' (.+?) (?:for|to) (?!\\d)(.+)$', 'i').exec(m[1]), y = !x && new RegExp('^(.+?) (?:for|to) (?!\\d)(.+)$', 'i').exec(m[1]);
    const said = x ? x[3] + ' ' + x[2] + ' for ' + x[1] : y ? y[2] + ' ' + y[1] : '';
    // “An hour for deep work” is now, and a timer; with a day or an hour of its own it is an event.
    return said && (/\b(?:tomorrow|\w+day)\b/i.test(x ? x[2] : y[1]) || /\bat \d/i.test(x ? x[2] : y[1])) && sound(said, now, true) ? { words: said } : undefined;
  }
  m = /^(?:i(?:['’]ve got| have got| have| got)|we(?:['’]ve got| have got| have)|there(?:['’]s| is)|my) (?:(?:an?|my|the|our) )?(.+)$/i.exec(words);
  // “I have a test on Monday”: in what, and at what time? The model asks, and offers to study.
  if (m && /^(?:big |final )?(?:test|exam|quiz|midterm|final) (?:on |next |this )?\w+$/i.test(m[1])) return;
  if (m && KIND.test(m[1]) && sound(m[1].replace(/^(.+?) is (?=on |at |tomorrow|today|tonight|next |\w+day)/i, '$1 '), now)) return { words: m[1].replace(/^(.+?) is (?=on |at |tomorrow|today|tonight|next |\w+day)/i, '$1 ') };
  // “I’m seeing the optician on Tuesday at 10”: with a day and an hour, for whom they see may be a film.
  m = /^(?:i(?:['’]m| am)|we(?:['’]re| are)) (seeing|meeting|visiting)( with)? ((?:the |my |our |an? )?)(.+)$/i.exec(words);
  if (m) {
    const said = (m[3] && /^seeing$/i.test(m[1]) ? '' : /^meeting$/i.test(m[1]) ? 'Meeting with ' : cap(m[1].toLowerCase()) + ' ') + m[4];
    return sound(said, now, true) ? { words: said } : undefined;
  }
  m = /^(?:put|note|pop|stick) (?!(?:me|us|him|her|them|it|this|that) )(?:(?:an?|my|the|our) )?(.+)$/i.exec(words);
  if (m && !/\b(?:list|note|board|document|page|slide|sheet|table|screen|desktop|folder|volume|light|lights|heating|oven|music|on at|off at|on (?:today|tomorrow|tonight)$)\b/i.test(m[1]) && sound(m[1], now, true)) return { words: m[1] };
}
/** Whether it is a whole event: a name of a few words, a day, and the hour where that is needed. */
function sound(words, now, hour = false) {
  let item;
  try { item = entry(words, now, 'blue'); } catch {}
  if (!item || item.title.split(' ').length > 7 || /^(?:to|question|idea|headache|feeling|problem|doubt|thought|chance|plan) /i.test(words) || / about the /i.test(words) || /\b(?:on|off|up|down|a lot|nothing|no|to)$/i.test(item.title)) return;
  return (!hour || item.time) && (item.time ? new RegExp('\\b(?:' + DAY_WORD + '|\\d{1,2}(?:st|nd|rd|th)|january|february|march|april|may|june|july|august|september|october|november|december|every)\\b', 'i').test(words) || KIND.test(item.title) : true);
}

// Short replies are meaningful only straight after an event was made, moved or told of.
// A provider name, guest action or a different app always belongs to its own route.
/** @param recent one event was just spoken of  @param several more than one was, and he asked which  @param known(name) whether one that is called so is in the book */
function command(text, { connected = false, recent = false, several = null, known = () => false, now = Date.now() } = {}) {
  if (typeof text !== 'string' || text.length > 600) return;
  let words = tidy(text).replace(/[?!.]+$/, '').trim().replace(/^whats /i, "what's ");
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
  if (several) {
    const which = /^(?:the )?(first|second|third|last)(?: one)?$/i.exec(words);
    if (which) return { ...several, name: 'the ' + which[1].toLowerCase() + ' one' };
    const at = /^(?:the (?:one )?)?(?:(?:on|at) )?(.{2,30}?)(?: one)?$/i.exec(words);
    if (at && period(at[1], now)) return { ...several, name: String(several.name).replace(/ (?:on|at) .*$/i, '') + ' ' + (/^\d/.test(at[1]) ? 'at ' : 'on ') + at[1] };
  }
  const after = recent && onIt(words, now);
  if (after) return after;
  if (!explicitLocal || !connected) {
    const said = stated(words, now, connected && !explicitLocal);
    if (said) return { ...said, told: true };
  }
  // Calendar creation was already local in 6.2, including on PCs with a
  // connected read-only overlay. Keep existing connector questions and edits.
  if (connected && !explicitLocal && !/^(?:add|schedule|put|create|make|set up|pencil in|enter) /i.test(words)) return;
  const jump = /^(?:go|jump|take me|switch) to (.+?) (?:on|in) (?:my |the )?calendar$/i.exec(words);
  if (jump) return { kind: 'show', when: jump[1] };
  const scope = /\bcalendar\b/i.test(words);
  const clean = words.replace(/\b(?:on|in|from|to) (?:my |the )?calendar\b/i, '').replace(/\s+/g, ' ').trim().replace(/^(\w+(?: \w+)?) ?: ?(?=\D)/, '$1 ');
  let m = /^(?:what(?:'s| is) (?:(?:on|in) (?:my |the )?(?:calendar|schedule|agenda)|my (?:schedule|agenda))|(?:show(?: me)?|read(?: me)?|check|list) (?:my |the )?(?:schedule|agenda|(?:calendar )?events)|what (?:do i have|have i got)(?: (?:scheduled|planned))?(?: on(?: (?:my |the )?calendar)?)?|do i have (?:anything|any events)(?: scheduled)?)(?: (.+))?$/i.exec(words);
  if (m && (scope || (m[1] ? period(m[1], now) : /schedule|agenda|events/i.test(words)))) return { kind: 'list', when: m[1] || 'today' };
  m = /^(?:what(?:'s| is)(?: happening| going)? on|what(?:'s| is) happening|(?:(?:do i have|have i got|i(?:'ve)? got|got|is there|are there|have we got) )?(?:anything|any events|something)(?: (?:on|planned|scheduled|happening|going on|in))?)(?: for)? (.+)$/i.exec(clean);
  if (m && period(m[1], now)) return { kind: 'list', when: m[1] };
  m = /^what (?:does|will) my (day|week|month|calendar|schedule) look like(?: (.+))?$/i.exec(words);
  if (m) return { kind: 'list', when: m[2] || (/^(week|month)$/i.test(m[1]) ? m[1] : 'today') };
  m = /^(?:how(?:'s| is)|what(?:'s| is)) my (.+?)(?: looking| look)?(?: like)?$/i.exec(words);
  if (m && /\b(?:day|week|weekend|month|morning|afternoon|evening|today|tomorrow|\w+day)$/i.test(m[1]) && !/\b(?:birthday|name|rate)\b/i.test(m[1]) && / (?:looking|look|like)\b/i.test(words) && period(m[1], now)) return { kind: 'list', when: m[1] };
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
  m = /^(?:so )?how (?:many (days|weeks)|much longer|much time|long)(?: is it| is there| do (?:i|we) have| are there)?(?: left| to go| still)*(?: until| till| til| before| to) (.+)$/i.exec(words);
  if (m && known(m[2])) return { kind: 'until', name: m[2], unit: m[1]?.toLowerCase() };
  m = /^when (?:am i|are we) (?:seeing|meeting|visiting|going to)(?: with)? (.+)$/i.exec(words);
  if (m && known(m[1])) return { kind: 'lookup', name: m[1] };
  m = /^make (.+?) ((?:an?|half an?|\d+|one|two|three)(?: and a half)?[- ](?:minutes?|mins?|hours?)(?: and a half)?)(?: long)?$/i.exec(clean);
  if (m && duration(m[2]) && known(m[1])) return { kind: 'resize', name: m[1], value: m[2] };
  // A name alone, without a word for an appointment, is an event only if one is called so and nothing else can be meant.
  const dated = (value) => BARE_DAY.test(value) || !!period(value, now);
  const target = (name, value) => scope || /\b(?:meeting|appointment|event|dentist|doctor|lunch|dinner|breakfast|standup|stand-up|rehearsal|practice|haircut|lesson|checkup|interview)\b/i.test(name) ||
    (recent && /^(?:it|that|that one|this one|the first one|the second one|the third one)$/i.test(name) && (value === undefined || /^rename/i.test(clean) || dated(value) || !!duration(value))) ||
    (value === undefined ? /^(?:cancel|when)/i.test(clean) : dated(value) || !!duration(value)) && known(name);
  m = /^(?:cancel|delete|remove|edit|update|when is|when's|what time is|how long is|find|show me) (.+)$/i.exec(clean);
  if (m && target(m[1]) && !computer.test(m[1]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|all|every)\b/i.test(m[1])) {
    if (/^(cancel|delete|remove) /i.test(clean)) return { kind: 'cancel', name: m[1] };
    if (/^(edit|update) /i.test(clean) && !/ to /i.test(m[1])) return { kind: 'edit', name: m[1] };
    if (!/^update /i.test(clean)) return { kind: 'lookup', name: m[1] };
  }
  m = /^(move|reschedule|rename|change|update|make|extend|shorten|push) (.+?) (?:to|by|back by|last|for) (.+)$/i.exec(clean);
  if (m && target(m[2], m[3]) && !computer.test(m[2]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|location|duration|place|name|title|color|time of|date of)\b/i.test(m[2])) {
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
module.exports = { command, entry, KIND };
