'use strict';
// Only a calendar request can turn a phrase into an event. Names, places and
// notes stay in the private page even if a date still needs clarification.
const { remembered } = require('../later');
const { tidy, VERBS } = require('../language');
const { pull, referenceDay, settle, dayKey, nextAfter, readSpan, cap, MINUTE } = require('../tasks/when');
const { hours, duration, options, consistent, period } = require('./dates');
const { at, event, alerts } = require('./events');
const { named } = require('../talk/call-it');
const { figures } = require('../tasks/misfit');
const { ordered } = require('../hand/words');

const local = /\b(?:on|in|into|to) (?:(?:the|my|your|local|bob'?s|own) )*calendar\b/i;
const open = /^(?:(?:open(?: up)?|show(?: me)?|pull up|bring up|go to|view|launch|display|see|pop up|take me to|switch to) )?(?:(?:the|my|your|local|bob'?s|own) )*calendar(?: up| page)?(?: (?:in |to )?(month|week|day|agenda)(?: view)?)?(?: (.*))?$/i;
const elsewhere = /\b(?:google|outlook(?:\.com)?|[\w.+-]+@[\w.-]+|icloud|microsoft|apple|windows|connected|shared|work|online|exchange|gmail|office 365) (?:\w+ )?calendar\b|\b(?:invite|email|send|text (?:him|her|them)|call me|remind me to|share|notify .+ that)\b/i;
const dateWords = /\b(?:today|tonight|tomorrow|yesterday|every|daily|weekly|weekdays?|monthly|yearly|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}|\d{4}-\d\d-\d\d)\b/i;
const DATED = new RegExp(`${dateWords.source}|\\b\\d{1,2}(?:st|nd|rd|th)\\b`, 'i');
const task = /\b(?:wake me|get me up|reminders?|alarms?|timers?|tasks?|to[ -]?dos?|checklist|shopping list|my list|grocery list|playlist|countdown|sticky note|note(?= ?:)|widget|spreadsheet|a (?:row|column|line|sentence|slide|paragraph))\b/i;
const computer = /\b(?:restart|shut ?down|reboot|hibernate|log off|sign out|launch|open|turn off|turn on|run a script|press enter|close the window|download|back up|delete|cancel|automate)\b/i;

const LONG = "(?:about |around |roughly )?((?:an?|half an?|one|two|three|four|five|\\d+(?:\\.\\d+)?)(?: and a half)?[- ]?(?:hours?|hrs?|minutes?|mins?)(?: and a half)?)(?: long)?";
// "By phone", "online": how, which stands with the place and is no part of the name.
const HOW = /,? (?:\(?(?:by|via|over|on|in) (?:the )?(phone|zoom|teams|skype|google meet|facetime|whatsapp|video(?: call)?|person)\)?|(online))(?=$|,| (?:on|at|for|from|tomorrow|today|tonight|next|this|\w+day)\b)/i;
/** The one day that is said there and nothing else, as 2027-03-22, or ''. */
function dayIn(words, now) {
  const { spec, rest, found } = pull(`on ${words.replace(/^(?:on )?(?:this )?(?=\w)/i, '')}`, options(now)), day = found && !rest && !spec.rec && !spec.end ? referenceDay(spec, now) : null;
  return day ? dayKey(day) : '';
}
/** What people add to an event without more ado: the length behind a comma, "by phone", the date in words, "but not on the 22nd". */
function loosely(words, now) {
  let t = figures(words), how = '', but = [];
  const x = / (?:except|but not|apart from|other than)(?: for)? (?:on )?(.+)$/i.exec(t), days = x && /\b(?:every|each|daily|weekly|monthly)\b/i.test(t.slice(0, x.index)) ? x[1].split(/,? and |, | or /).map((d) => dayIn(d, now)) : null;
  if (days?.length && days.every(Boolean)) [but, t] = [days, t.slice(0, x.index)];
  t = t.replace(new RegExp(`,(?: and)?(?: (?:for|lasting|it takes|takes|which takes))? ${LONG}(?=$|,)`, 'i'), ' for $1').replace(new RegExp(` (?:lasting|that lasts|which lasts|taking) ${LONG}(?=$|,)`, 'i'), ' for $1');
  t = t.replace(/,(?: and)?(?: (?:it(?:['’]s| is| takes place)|we(?:['’]re| are)(?: meeting)?|that['’]s)) (at|in) (?=(?:the |my |our )?\p{L})(?!the (?:morning|afternoon|evening)\b)(?=[^,.;]{3,60}$)/iu, ' $1 '); // "…, it's at the Blue Cafe"
  const h = HOW.exec(t);
  if (h && /\S/.test(t.slice(0, h.index))) [how, t] = [cap((h[1] && /^(?:phone)$/i.test(h[1]) ? 'by ' : h[1] && /^person$/i.test(h[1]) ? 'in ' : '') + (h[1] || h[2])), t.slice(0, h.index) + t.slice(h.index + h[0].length)];
  return { t: t.trim(), how, but };
}
const UNREAD = /\b(?:on|for|by|until) the (?:\w+(?:st|nd|rd|th)|\w+first|second|\w+ second|third|\w+ third)$|\b(?:next|this) (?:week|month|weekend)\b|\bthe \d{1,2}(?:st|nd|rd|th)\b/i;
/** “Every other Tuesday, starting next week”: the Tuesday of next week, as a date. Weeks begin on Monday in such a sentence. */
function fromNextWeek(words, now) {
  const day = /\bevery (?:other |second |\w+ )?(mon|tues|wednes|thurs|fri|satur|sun)days?\b/i.exec(words), from = day && /,? (?:and )?(?:starting|beginning|from|as of)(?: from)? next week\b/i.exec(words);
  if (!from) return words;
  const d = new Date(now), want = ['mon', 'tues', 'wednes', 'thurs', 'fri', 'satur', 'sun'].indexOf(day[1].toLowerCase());
  d.setDate(d.getDate() - (d.getDay() + 6) % 7 + 7 + want);
  return words.replace(from[0], ' starting ' + d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }));
}
function entry(words, now, color, length = 60) {
  let minutes = length, alert = null, place = '', timed = false;
  const more = loosely(words, now);
  words = fromNextWeek(more.t, now);
  if (/\b(?:either|or|and then|instead|except|around|about \d+(?! ?(?:min|hour|hr))|by \d|first available|next free|next available|when i|sometime|before noon|after noon|time zone|utc|gmt|[epcm][sd]t)\b/i.test(words) ||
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
  if (more.how) place = place ? place + ', ' + more.how.toLowerCase() : more.how;
  const title = cap(got.rest.replace(/^(?:for|called|named) /i, '').replace(/ (?:on|for)$/i, '').trim());
  const { spec } = got;
  if (!got.found || !title || !alerts.includes(alert) || dateWords.test(title) || !consistent(spec, now, text) ||
      /^(?:it|this|that|something|called|named|an? event|event|entry|and|at|on|for)$/i.test(title) ||
      spec.clock?.length > 1 || (allDay && (spec.clock || spec.part || timed)) || (timed && !spec.clock && !spec.rel?.ms) ||
      (spec.part && !spec.clock) || (spec.end && !spec.rec) || ['nextweek', 'nextmonth', 'weekend', 'nextweekend'].includes(spec.date) ||
      /\b(?:at \d+|\d{1,2}:\d\d|\d{1,2}\s?[ap]\.?m|and then|last week|until|remind me|noon|midnight|from \d+|between|minutes?|hours?|calendar|tomorrow)\b/i.test(title)) return;
  if (UNREAD.test(title)) return; // a day that was not read is no part of a name, and never today
  if (!spec.part && /\b(dinner|party|supper)\b/i.test(title) && spec.clock?.length && !spec.clock[0].half && !spec.clock[0].sure) spec.part = 'evening';
  const { when, guessed } = settle(spec, opts);
  if (!when || when.times?.length > 1) return;
  const repeat = when.type === 'once' || when.type === 'at' ? 'once' :
    when.type === 'day' ? 'daily' :
    when.type === 'week' && when.days.length === 1 ? 'weekly' :
    when.type === 'week' && when.n === 1 && when.days.join() === '1,2,3,4,5' ? 'weekdays' :
    when.type === 'month' && when.dom > 0 ? 'monthly' :
    when.type === 'year' ? 'yearly' : null;
  const every = repeat !== 'once' && when.n > 1 ? when.n : 1;
  const start = repeat && nextAfter(when, now);
  if (!start) return;
  const date = new Date(start);
  if (when.times && !guessed && when.times[0] !== date.getHours() * 60 + date.getMinutes()) return;
  if (range && (date.getHours() * 60 + date.getMinutes() !== range.from ||
      new Date(start + minutes * MINUTE).getTimezoneOffset() !== date.getTimezoneOffset())) return;
  return event({ title, place, day: dayKey(date), time: guessed || allDay ? '' : at(date), minutes, alert, color, repeat,
    until: when.until ? dayKey(new Date(when.until)) : '', every, but: more.but });
}

const DAY_WORD = '(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)', IT = '(?:it|that|this|that one|this one|the (?:event|appointment|meeting))';
/** What is in calendars, so that “I have …” is no headache and “move …” no file. */
const KIND = /\b(?:meetings?|appointments?|event|call|interview|dentist|doctor|physio\w*|therap\w+|vet|optician|orthodontist|hairdresser|barber|haircut|check-?up|stand-?up|sync|review|lunch|dinner|breakfast|brunch|coffee|drinks|party|birthday|wedding|funeral|concert|gig|match|game|gym|yoga|class|lesson|lecture|seminar|exam|test|workshop|training|webinar|flight|train|rehearsal|practice|presentation|date|visit|viewing|session|surgery|scan|massage|show|play|movie|reservation|deadline)\b/i;
const EVERY = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly', year: 'yearly', daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly' };

/** What a short sentence does to the event that they have just made, moved or heard of. */
// “The 12th”, with an hour or without: which month is only known from the event, see monthOf() in requests.js.
const BARE_DAY = /^(?:the )?\d{1,2}(?:st|nd|rd|th)(?: (?:at|from) .+)?$/i;
/** @param near whether it was the very last thing: only then “this” and “that” are the event, and not what is in front of them  @param title what it is called */
function onIt(words, now, { near = true, title = '', raw = words } = {}) {
  const fixes = /^(?:(?:oh|hmm|um+|and|well|ok|okay)[, ]+)*(?:actually|no|nope|sorry|wait|rather|i mean(?:t)?|not that|better|make that)\b/i.test(raw) || /[, ]+(?:sorry|i mean(?:t)?|no|actually|wait)[, ]/i.test(raw);
  const t = words.replace(/^(?:(?:actually|no|oh|sorry|wait|and|ok|okay|then|hmm|also|please|better|rather|i mean(?:t)?|i said|make that|better make it|it['’]s)[, ]+)+/i, '').replace(/^.{2,30}?[, ]+(?:sorry|i mean(?:t)?|no|actually|wait)[, ]+(?=(?:on |at |next |this )?[\w ]+$)/i, '').replace(/,? (?:instead|then|please|actually)$/i, '').trim(), name = 'it';
  const clocked = (s) => {
    const { spec, rest, found } = pull(s, { ...options(now), terse: true });
    return found && !rest && (spec.clock?.length === 1 || !spec.clock) && !spec.rec && !spec.every && !spec.rel?.ms && !spec.sooner && !spec.soft && consistent(spec, now, s) ? spec : null;
  };
  if (/^(?:undo(?: (?:it|that))?|take (?:it|that) back|put (?:it|that) back)$/i.test(t)) return { kind: 'undo' };
  // “No, Saturday”, “actually sorry, next week”, “no, at 2”: a day or an hour behind a word of correction moves it.
  if (fixes && /^(?:the )?(?:next|following) week$/i.test(t)) return { kind: 'move', name, value: 'a week later' };
  if (fixes && !/^not /i.test(t) && (BARE_DAY.test(t) || clocked(t) || clocked('at ' + t))) return { kind: 'move', name, value: BARE_DAY.test(t) || clocked(t) ? t.replace(/^on /i, '') : 'at ' + t };
  // “No, Tom”, where it says “Lunch with Sam”
  const who = fixes && /^(?:with )?(\p{Lu}[\p{L}'’-]+)(?:,? not \p{L}+)?$/u.exec(t), whom = who && / with (\p{Lu}[\p{L}'’-]+)\b/u.exec(title);
  if (whom) return { kind: 'rename', name, value: title.replace(whom[1], who[1]) };
  let m = new RegExp('^(?:cancel|delete|remove|scrap|drop) ' + IT + '$', 'i').exec(t);
  if (m && !near && /(?:this|that)$/i.test(t)) return;
  if (m) return { kind: 'cancel', name };
  m = /^(?:remind|notify|alert|tell|warn) me (?:about it )?(.+?) (?:before(?:hand)?|earlier|ahead|early|in advance)(?: (?:it|that))?(?: (?:to|that|about) (.+))?$/i.exec(t);
  if (m) {
    const size = duration(m[1]), day = /^(?:an?|one|the) day$/i.test(m[1]), span = day ? { days: 1 } : readSpan(m[1].toLowerCase());
    if (!m[2] && (day || (size && alerts.includes(size)))) return { kind: 'alert', name, value: day ? '24 hours' : m[1] };
    // “Two days before to get her something”: an event itself rings a day ahead at most, so this is a reminder on the list, counted from it.
    return span ? { kind: 'ahead', name, span, value: m[2] || '' } : undefined;
  }
  // “Every week, actually” alone is about it as well, as long as it is the very last thing.
  m = new RegExp('^(?:repeat ' + IT + '|make ' + IT + ' repeat|make ' + IT + '|(?:it|that) (?:repeats|is))(?: (?:happen|repeat))? ?(?:every )?(day|weekday|week|month|year|daily|weekly|monthly|yearly)$', 'i').exec(t) || (near && /^every (day|weekday|week|month|year)$/i.exec(t));
  if (m && /every|ly$/i.test(t)) return { kind: 'repeat', name, value: EVERY[m[1].toLowerCase()] };
  const called = named(t);
  if (called?.off) return called.loose && !near ? undefined : { kind: 'cancel', name };
  if (called && (!called.loose || near)) return { kind: 'rename', name, value: called.title };
  m = /^(?:(?:it|that)(?:['’]s| is) called|(?:it|that) should be called) (.+)$/i.exec(t);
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

const VERB = new RegExp('^(?:' + VERBS.filter((v) => !/^(?:call|test|meet|visit)$/i.test(v)).join('|') + '|cancel|remind|wake|get me up|add|move|skip|change|pencil|block|schedule|reschedule|delete|remove|push|rename)\\b', 'i');
/** What stands before the word for an appointment without being a verb: “team meeting”, “piano lesson”, “eye test”. Whatever is not known here goes on to whoever understands it. */
const SORT = new RegExp('^(?:' + [
  'team|board|staff|client|customer|company|office|project|budget|design|sales|marketing|planning|status|progress|strategy|kick-?off|follow-?up|one-on-one|weekly|monthly|daily|quarterly|annual|yearly|regular',
  'parents?|teachers?|parent-teacher|school|nursery|kindergarten|university|college|kids?|family|birthday|anniversary|wedding|engagement|christmas|easter|halloween|farewell|leaving|retirement|housewarming|garden|dress|opening|closing',
  'piano|guitar|violin|cello|flute|drum|music|choir|band|orchestra|ballet|tennis|football|soccer|rugby|hockey|basketball|volleyball|handball|baseball|cricket|golf|judo|karate|chess|fencing|badminton|pilates|fitness|yoga|spin|theat(?:re|er)|cinema|jazz|rock|opera',
  'maths?|english|french|german|spanish|italian|latin|chemistry|physics|biology|history|geography|science|art|language|pottery|cookery',
  'eye|ear|teeth|dental|medical|health|blood|hearing|vision|mri|ct|x-ray|hospital|prenatal|antenatal|flu|hair|nail|back|job|driving|phone|video|zoom|skype|facetime|house|flat|apartment|business|working|early|late|quick|short|long|big|little|new|first|second|third|final|last|afternoon|morning|evening',
].join('|') + ')$', 'i');
const ONLY_KIND = new RegExp(`^${KIND.source}$`, 'i'), ARTICLE = /^(?:an?|the|my|our)$/i, WHOSE = /^\p{L}[\p{L}-]*(?:['’]s|s['’])$/iu, DOING = /^\p{L}+ing$/iu, TAUGHT = /^(?:lesson|class|practice|test|session|party|course|match|workshop|seminar|exam)$/i;
/** What is an order as well as a word for an appointment: “test call” is one, “visit dentist” and “review presentation” are not. */
const BOTH = /^(?:call|date|match|play|practice|review|show|sync|test|train|visit|scan|session)$/i, MEETS = /^(?:meetings?|sessions?|calls?|lesson|class|appointments?|event)$/i;
const SAYS = /\b(?:is|are|was|were|isn['’]t|has|have|had|got|gets?|wants?|needs?|says?|said|thinks?|works?|sounds?|suits?|looks?|seems?|comes?|goes|starts?|begins?|ends?|moved|can(?:['’]t|not)?|could|will|won['’]t|would|should|must|might|does|doesn['’]t|please|that|who|which|no|not|never)\b/i;
/**
 * Whether these words are the name of an appointment and not something to be done on that day: “dentist”, “the school concert”, “call with the bank”;
 * and neither “record the match” nor “tell Sam I can come”, for that is never written down in place of being done.
 * @param sure it was said that there is one (“I have …”, “my …”), so that any word may stand before it
 */
function appointment(name, sure = false) {
  const words = name.trim().split(/\s+/), headed = ARTICLE.test(words[0]), rest = headed ? words.slice(1) : words;
  if (SAYS.test(name.replace(/['’]s\b/g, ''))) return false;
  const at = rest.findIndex((w) => ONLY_KIND.test(w.replace(/,$/, '').replace(/['’]s$/i, '')));
  if (at < 0) return false;
  const before = rest.slice(0, at), after = rest.slice(at + 1);
  // An article in the middle has a verb in front of it, unless it belongs to a “for the”.
  if (rest.some((w, i) => i <= at && /^(?:an?|the|my|our|your|his|her|their|this|these|those|me|him|them|us|you|i|we|it)$/i.test(w) && !/^(?:for|to|of|at|with|from|in)$/i.test(rest[i - 1] || ''))) return false;
  if (!headed && !sure && !before.every((w, i) => SORT.test(w) || WHOSE.test(w) || (DOING.test(w) && TAUGHT.test([...before, rest[at]][i + 1])) || (i > 0 && WHOSE.test(before[i - 1])))) return false;
  if (!headed && !sure && !at && BOTH.test(rest[0]) && after.length && !/^(?:with|at|in|for|from|about|and|on|to)$/i.test(after[0]) && !MEETS.test(after[0])) return false;
  const next = after.findIndex((w) => !KIND.test(w) && !/^(?:night|evening|day|time|slot|prep)$/i.test(w)), then = next < 0 ? '' : after[next];
  return sure || !then || /^(?:with|at|in|for|from|about|and|of|near|by|[-–(,].*)$/i.test(then) || /,$/.test(rest[at]) || (/^to$/i.test(then) && /^(?:flight|train|visit)$/i.test(rest[at]));
}
/** “The school concert is on Friday at 7”: without the “is”. */
const placed = (words) => words.replace(/^(.+?) is (?=on |at |tomorrow|today|tonight|next |\w+day)/i, '$1 ');
/** The same for a whole sentence: what is left of it once the day and the hour are taken out. */
function appointed(words, now, sure) {
  const clean = placed(words), article = /^(?:an?|the|my|our) /i.exec(clean)?.[0] || '';
  let item;
  try { item = entry(clean, now, 'blue'); } catch {}
  return !!item && appointment(article + item.title, sure);
}

/** An appointment at the beginning of a gap that is free, an hour long when the gap has room for it. */
const inSlot = (name, { start, end }) => {
  const d = new Date(start), minutes = Math.floor((end - start) / 60e3), title = name.replace(/^(?:the|an?|my) /i, '').replace(/^(?=with )/i, 'time ');
  return { words: `${title} on ${dayKey(d)} at ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${minutes < 60 ? ` for ${minutes} minutes` : ''}` };
};
/** “Book the first”, “take the second one for the dentist”, straight after he has read out when they are free. */
function slotted(text, slots) {
  const m = /^(?:(?:ok|okay|yes|good|great|fine|then|so|please)[, ]+)*(?:(?:can|could) you )?(?:book|take|reserve|grab|use|block|put me (?:in|down) for|i['’]?ll take|let['’]?s (?:take|book|do)) (?:me )?(?:the )?(first|second|earlier|later|last)(?: (?:one|slot|gap|time|window))?(?: (?:for|as) (?!me$|now$)(.{2,60}?)| (with .{2,40}?))?(?:,? please)?[.! ]*$/i.exec(text.trim());
  const at = m && slots[/first|earlier/i.test(m[1]) ? 0 : /second/i.test(m[1]) ? 1 : slots.length - 1];
  if (!at) return null;
  const name = m[2] || m[3];
  return name && !/\b(?:minutes?|mins?|hours?)$/i.test(name) ? inSlot(name, at) : name ? null : { kind: 'slot', slot: at };
}
/** The answer to “What is it for?”. Only what can be the name of an appointment: whatever else they say now is a wish of its own. */
function called(text, slot) {
  const plain = text.trim().replace(/[.! ]+$/, '').replace(/[‘’]/g, "'"), told = /^(?:(?:it's|that's|this is) (?:for |called )?|for |call it |name it |put )(.{2,60})$/i.exec(plain), name = told ? told[1] : plain;
  if (/\?|,|\d/.test(text) || name.split(' ').length > 6 || (!told && ordered(name) && !/^(?:call(?: with .+)?|check-?up\b.*|run|review|visit)$/i.test(name)) || !(appointment(name, true) || (/^(?:call it|name it) /i.test(plain)) || /^with (?:\p{Lu}[\p{L}'-]+|my \w+)$/u.test(name))) return null;
  return inSlot(name, slot);
}

/** “I have a haircut Saturday at ten”, “put dinner with Tom on Friday at 7”, “block an hour tomorrow at 3 for deep work”: only when all of it is a day, an hour and a name. */
function stated(words, now, connected = false, known = () => false) {
  if (words.length > 140 || /[?;]|, (?:can|could|so|but|what|which|please|and)\b| (?:so|because|but|which|if|unless|or) |\b(?:last|yesterday|ago|did|had)\b/i.test(words)) return;
  // “I have a meeting in ten minutes, get everything out of the way” is the reason for something, and too late to be written down.
  if (/\bin (?:an?|half an?|\w+|\d+) (?:minutes?|mins?|hours?)\b/i.test(words)) return;
  // “My physio on Thursday is at seven now” moves the one that is there, and is no second one.
  const moved = /^(?:my |the |our )?(.+?)(?:['’]s| is| has| got| was| gets)(?: been| now)*(?: (?:moved|changed|pushed|shifted|put|rescheduled|brought forward|postponed))?(?: now)? (?:to|at|on|for|until) (.+?)((?: now| instead| from now on| then)*)$/i.exec(words);
  if (moved && (moved[3] || / now |moved|changed|pushed|shifted|rescheduled|brought|postponed/i.test(words)) && known(moved[1]) && (period(moved[2], now) || pull(`at ${moved[2]}`, options(now)).found && !pull(`at ${moved[2]}`, options(now)).rest)) {
    const only = pull(moved[2], options(now)), clock = only.found && !only.rest ? moved[2] : 'at ' + moved[2];
    return { kind: 'move', name: moved[1], value: clock };
  }
  let m = /^(?:block|reserve|set aside|keep|hold)(?: off| out)? (.+)$/i.exec(words);
  if (m) {
    if (connected) return; // a calendar that is connected has its own way with it
    const d = "((?:an?|half an?|\\d+|one|two|three|four)(?: and a half)?[- ](?:hours?|minutes?|mins?)(?: and a half)?)";
    const x = new RegExp('^' + d + ' (.+?) (?:for|to) (?!\\d)(.+)$', 'i').exec(m[1]), y = !x && new RegExp('^(.+?) (?:for|to) (?!\\d)(.+)$', 'i').exec(m[1]);
    const said = x ? x[3] + ' ' + x[2] + ' for ' + x[1] : y ? y[2] + ' ' + y[1] : '';
    // “An hour for deep work” is now, and a timer; with a day or an hour of its own it is an event.
    // “Keep the door open tomorrow at 3 for the plumber” holds no hour: nothing but the time may stand there.
    const when = said && pull(x ? x[2] : y[1], options(now));
    return said && when.found && !when.rest && (/\b(?:tomorrow|\w+day)\b/i.test(x ? x[2] : y[1]) || /\bat \d/i.test(x ? x[2] : y[1])) && sound(said, now, true) ? { words: said } : undefined;
  }
  m = /^(?:i(?:['’]ve got| have got| have| got)|we(?:['’]ve got| have got| have)|there(?:['’]s| is)|my) (?:(?:an?|my|the|our) )?(.+)$/i.exec(words);
  // “I have a test on Monday”: in what, and at what time? The model asks, and offers to study.
  if (m && /^(?:big |final )?(?:test|exam|quiz|midterm|final) (?:on |next |this )?\w+$/i.test(m[1])) return;
  if (m && KIND.test(m[1]) && appointed(m[1], now, true) && sound(placed(m[1]), now)) return { words: placed(m[1]) };
  // “I’m seeing the optician on Tuesday at 10”: with a day and an hour, for whom they see may be a film.
  m = /^(?:i(?:['’]m| am)|we(?:['’]re| are)) (seeing|meeting|visiting)( with)? ((?:the |my |our |an? )?)(.+)$/i.exec(words);
  if (m) {
    const said = (m[3] && /^seeing$/i.test(m[1]) ? '' : /^meeting$/i.test(m[1]) ? 'Meeting with ' : cap(m[1].toLowerCase()) + ' ') + m[4];
    return sound(said, now, true) ? { words: said } : undefined;
  }
  // “Dentist Wednesday at quarter past three”: what it is, the day and the hour, and nothing else.
  if (KIND.test(words) && !/^(?:when|what|who|whose|which|how|why|where|is|are|am|was|were|do|does|did|has|have|had|can|could|will|would|shall|should|may|might|must|if|no|not|i|we|call (?!with\b))\b/i.test(words) && !VERB.test(words) && dateWords.test(words) && words.split(' ').length < 12 && !known(words.replace(/ (?:on |at |next |this |tomorrow|today|tonight|\w+day\b).*$/i, '')) && sound(placed(words), now, true) && appointed(words, now)) return { words: placed(words) };
  m = /^(?:put|note|pop|stick) (?!(?:me|us|him|her|them|it|this|that) )(?:(?:an?|my|the|our) )?(.+)$/i.exec(words);
  if (m && !/\b(?:list|note|board|document|page|slide|sheet|table|screen|desktop|folder|volume|light|lights|heating|oven|music|on at|off at|on (?:today|tomorrow|tonight)$)\b/i.test(m[1]) && sound(m[1], now, true) && appointed((/^\w+ ((?:an?|my|the|our) )/i.exec(words)?.[1] || '') + m[1], now)) return { words: m[1] };
}
const MADE = /^(?:(?:me|us|an?|the|my|our|some|new|short|quick|nice|\d+|few|couple of) )*(?:\w+ )?(?:slides?|slide ?shows?|decks?|presentations?|posters?|flyers?|leaflets?|documents?|docs?|lists?|check ?lists?|spreadsheets?|tables?|charts?|diagrams?|pictures?|images?|photos?|drawings?|logos?|cards?|invitations?|invites?|videos?|songs?|playlists?|agenda|summar(?:y|ies)|notes?|minutes|reports?|plans?|handouts?|worksheets?|quiz(?:zes)?|templates?|letters?|e-?mails?|scripts?|web ?pages?|folders?|files?|banners?|menus?|budgets?)\b(?! (?:meeting|review|call|day|party|night|club|lesson|class)\b)/i;
/** Whether it is a whole event: a name of a few words, a day, and the hour where that is needed. */
function sound(words, now, hour = false) {
  let item;
  try { item = entry(words, now, 'blue'); } catch {}
  if (!item || item.title.split(' ').length > 7 || /^(?:to|question|idea|headache|feeling|problem|doubt|thought|chance|plan) /i.test(words) || / about the /i.test(words) || /\b(?:on|off|up|down|a lot|nothing|no|to)$/i.test(item.title)) return;
  return (!hour || item.time) && (item.time ? new RegExp('\\b(?:' + DAY_WORD + '|\\d{1,2}(?:st|nd|rd|th)|january|february|march|april|may|june|july|august|september|october|november|december|every)\\b', 'i').test(words) || KIND.test(item.title) : true);
}

/** The words that a calendar hangs on, as they are often typed. */
const spelled = (text) => text.replace(/\bcal(?:a|e|i)nd(?:e|a|o)r\b/gi, 'calendar').replace(/\bt(?:o|oo)m+[oa]r+[oa]w?\b/gi, 'tomorrow').replace(/\bw(?:ends|ensd|ednes|ednsd|edns|ensde|edness?)a?d?ay\b/gi, 'Wednesday').replace(/\bth(?:rus|urs|ues|rs|usr)day\b/gi, 'Thursday').replace(/\btu(?:es|se|rse|e|ese)day\b/gi, 'Tuesday').replace(/\bsat(?:er|u|ru)day\b/gi, 'Saturday').replace(/\bap+oint?ment\b/gi, 'appointment').replace(/\bme+ting\b/gi, 'meeting');
// “To next week, same time”: the hour stays, and says nothing about the day.
const SAME = /,? (?:and )?(?:(?:at |keep |with )?the |at )?same (?:time|hour)(?: as (?:before|now))?$/i;
/** "Two hours for the tax return, whenever it fits": that needs a look at what is free, and is no event for the whole day. */
const WHEREVER = /\b(?:whenever|when|wherever|where) (?:it|that|this)(?:'s| is)? (?:\w+ )?(?:fits?|suits?|works?|possible|free|convenient)\b|\bwhen(?:ever)? (?:i(?:'m| am| have| can| get)|there(?:'s| is)|you find) |\bwhere there(?:'s| is) (?:room|time|a gap)\b/i;
const MONTHS = '(?:january|february|march|april|may|june|july|august|september|october|november|december)', BIRTH = `(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS})|(?:on )?(${MONTHS}) (?:the )?(\\d{1,2})(?:st|nd|rd|th)?`;
const BORN = new RegExp(`^(?:(?:please )?(?:add|put|enter|write|note|save) )?(?:down )?([\\p{L}'-]+(?: [\\p{L}'-]+)?)'s birthday(?: (?:to|in|into|on) (?:the |my )?calendar)?,? (?:(?:she|he|they)(?: was|'s| were) born )?(?:${BIRTH}),? (?:in )?(?:19|20)\\d\\d$`, 'iu');
const BORN_FIRST = new RegExp(`^([\\p{L}'-]+(?: [\\p{L}'-]+)?) was born (?:${BIRTH}),? (?:in )?(?:19|20)\\d\\d[,.;]? (?:so |and |please )*(?:add|put|enter|write|note|save) (?:down )?(?:her|his|their|the|that) birthday(?: (?:to|in|into|on) (?:the |my )?calendar)?(?: down)?$`, 'iu');
/** "Parents' evening, Thursday the 14th, seven pm. Write it down.": said first, and what is to become of it behind that. */
const PUT_DOWN = /^(.{4,90}?)\s*[.,;:]\s*(?:(?:and|so|please|can you|could you)[ ,]+)*(?:(?:write|note|jot|put|get) (?:it|that|this) down|(?:note|add) (?:it|that|this)|put (?:it|that|this) (?:in|into|on)(?: (?:my|the) (?:calendar|diary|agenda))?)(?: please| for me)?$/i;
const HOURS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
function putDown(given) {
  const words = given.replace(new RegExp(`\\b(${HOURS.join('|')})(?= ?(?:[ap]\\.?m\\b|o'?clock))`, 'gi'), (w) => HOURS.indexOf(w.toLowerCase()) + 1);
  const m = PUT_DOWN.exec(words);
  return m && DATED.test(m[1]) && /\b\d{1,2}(?::\d\d)? ?(?:[ap]\.?m|o'?clock)\b|\bat \d|\d:\d\d|\bnoon\b/i.test(m[1]) && !VERB.test(m[1]) && !/\b(?:was|were|is|are|had|has|have|went|says?|said)\b/i.test(m[1]) && !/[.?!;]/.test(m[1].replace(/\b[ap]\.m\.?/gi, '')) ? `add ${m[1].replace(/,\s*(?=\d{1,2}(?::\d\d)? ?[ap]\.?m)/i, ' at ').replace(/,\s*/g, ' on ').replace(/ on (on|at) /gi, ' $1 ')} to my calendar` : given;
}
/** "Anna's birthday, she was born on the 3rd of May 1990": the year is hers, and the day comes back every year. */
function birthday(words) {
  const m = BORN.exec(words) || BORN_FIRST.exec(words);
  return m ? `add ${m[1]}'s birthday on ${m[2] || m[5]} ${cap(m[3] || m[4])} every year` : words;
}
const CHANGES = new Set(['cancel', 'move', 'later', 'earlier', 'resize', 'extend', 'shorten', 'rename', 'place']);
// Short replies are meaningful only straight after an event was made, moved or told of.
// A provider name, guest action or a different app always belongs to its own route.
/** The sentence as the calendar reads it, without what is only wrapped around it. */
const begin = remembered((text) => tidy(spelled(text)).replace(/[?!.]+$/, '').trim().replace(/^whats /i, "what's ")
  .replace(/^(?:(?:can|could|shall|should) (?:we|i|you)|let['’]?s|i (?:need|want|have) to|i['’]d like to)(?: please| just)? (?=(?:push|move|shift|bring|pull|put|make|cancel|skip|reschedule|call off|delete|extend|shorten)\b)/i, ''));
/** @param listed what day or days he has just told of, as it was said  @param of(name) → { day, ends } of the one event that is called so, or of “it”
 * @param recent one event was just spoken of  @param several more than one was, and he asked which  @param known(name) whether one that is called so is in the book */
function command(text, { connected = false, recent = false, several = null, known = () => false, now = Date.now(), near = true, title = '', day = '', listed = '', slots = null, slot = null, of = () => null } = {}) {
  if (typeof text !== 'string' || text.length > 600) return;
  const booked = slots?.length ? slotted(text, slots) : slot ? called(text, slot) : null;
  if (booked) return booked;
  let words = begin(text);
  if (elsewhere.test(words) || task.test(words) || /\b(?:and then|then (?:add|open|go)|on (?:google|outlook|icloud)|in (?:outlook|icloud|google))\b/i.test(words)) return;
  // "Put the dentist in for Friday at two", "pencil in lunch with Sam": the "in" belongs to the putting.
  words = putDown(birthday(figures(words).replace(/[‘’]/g, "'")));
  if (WHEREVER.test(words) && !/^(?:what|when|where|how|who|show)\b/i.test(words)) return;
  const before = words;
  words = words.replace(/^((?:can you |could you |please )*(?:put|pencil|stick|pop|slot|squeeze|pen|bung|chuck|get|write)) in (?=\S)/i, '$1 ')
    .replace(/^((?:put|pencil|stick|pop|slot|squeeze|pen|bung|chuck|get|write) .+?(?<!\b(?:check|sign|log|move|drop|sit|stand|sleep|plug|dial|call|stay|clock|tune)))(?:,? back)? in(?=$|,? (?:for|on|at|from|right|straight|just|after|today|tomorrow|tonight|this|next|(?:mon|tues|wednes|thurs|fri|satur|sun)day|the \d)\b)/i, '$1');
  // It was put in; but "put the chicken in on Friday at six" is about the oven: with these verbs it is "in for Friday", or the name of an appointment.
  const penned = words !== before && (!/^(?:can you |could you |please )*(?:put|stick|pop|bung|chuck|get)\b/i.test(before) || / in,? for /i.test(before) || KIND.test(before));
  // “To Friday as well, right after it”, “put a debrief in after the standup”: when that is over, which is known here.
  const behind = /^(?:(?:and|also|then)[, ]+)*(?:add|put|move|push|shift|schedule|pencil|slot|squeeze|(?:the|my) (?!(?:day|week|morning|evening|month|one)\b))/i.test(words) && /,? (?:(?:as well|too),? )?(?:(?:right|straight|just|directly|immediately) )?after (it|that|that one|(?:the |my )?[\p{L}][\p{L}'’ -]{2,40}?)(,? (?:as well|too))?$/iu.exec(words);
  const ended = behind && !/\b(?:at|from) (?:\d|noon)|\d:\d\d/i.test(words.slice(0, behind.index)) && of(behind[1]);
  if (ended) {
    const lead = words.slice(0, behind.index), own = DATED.test(lead);
    words = lead.replace(/ to$/i, '') + (/ to$/i.test(lead) ? ' to ' : ' ') + (own ? '' : (/^(?:move|push|shift)/i.test(lead) || / to$/i.test(lead) ? '' : 'on ') + ended.day + ' ') + 'at ' + ended.ends;
  }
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
  // “Anything after four?”, “and before noon?” after a day was told of: on that day.
  if (listed) {
    const m = /^(?:(?:and|so|ok|okay|but)[, ]+)*(?:(?:(?:is there |do i have |have i got |got )?(?:anything|something)(?: else)?|what(?:['’]s| is)(?: on)?|what about|how about|what do i have|am i free|who)(?: on| planned| going on)?(?: for)?,? )?((?:after|before|past|until|till|from|between|in the|at|around) .{1,40}|(?:that )?(?:morning|afternoon|evening|night))$/i.exec(words.replace(/ (?:that day|then|on that day)$/i, ''));
    const side = m?.[1].replace(/^(?:in the|that) /i, '').replace(/^around /i, 'at ');
    const then = side && !DATED.test(side) && [side + ' ' + listed, listed + ' ' + side].find((w) => period(w, now)?.window);
    if (then) return { kind: /\bam i free\b/i.test(words) ? 'free' : 'follow', when: then, on: listed };
    // “And the day after?”
    const next = /^(?:(?:and|so|ok|okay|but|then)[, ]+)*(?:(?:what about|how about|what(?:['’]s| is) on|what do i have) )?(?:on )?the (?:day after|next day|following day|day before)(?: that)?$/i.exec(words), told = next && period(listed, now);
    if (told) return { kind: 'follow', when: dayKey(/before/i.test(next[0]) ? new Date(told.from - 12 * 36e5) : new Date(told.to)), whole: true };
  }
  const after = recent && onIt(words, now, { near, title, raw: String(text).trim() });
  if (after) return { ...after, whole: true }; // it has read all of the sentence, the “actually” at its end as well
  if (!explicitLocal || !connected) {
    const said = stated(words, now, connected && !explicitLocal, known);
    if (said) return { ...said, told: true };
  }
  // Calendar creation was already local in 6.2, including on PCs with a
  // connected read-only overlay. Keep existing connector questions and edits.
  if (connected && !explicitLocal && !/^(?:add|schedule|put|create|make|set up|pencil in|enter) /i.test(words)) {
    // Something that stands in the book of this PC under that name is changed here all the same.
    const own = command(text, { recent, several, known, now, near, title, day, listed, of });
    return own?.name && CHANGES.has(own.kind) && known(own.name) ? own : undefined;
  }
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
  const dated = (said, value = said.replace(SAME, '')) => BARE_DAY.test(value) || !!period(value, now) || (/^[\w:.' ]{1,20}$/.test(value) && !!period('at ' + value, now));
  const target = (name, value) => scope || /\b(?:meeting|appointment|event|dentist|doctor|lunch|dinner|breakfast|standup|stand-up|rehearsal|practice|haircut|lesson|checkup|interview)\b/i.test(name) ||
    (recent && (near || !/^(?:that|this)(?: one)?$/i.test(name)) && /^(?:it|that|that one|this one|the (?:first|second|third|last) one)$/i.test(name) && (value === undefined || /^rename/i.test(clean) || dated(value) || !!duration(value))) ||
    (value === undefined ? /^(?:cancel|call off|delete|remove|when|what time)/i.test(clean) : dated(value) || !!duration(value)) && known(name);
  // “Skip yoga next Monday”, “no yoga this Friday”, “yoga is off on the 22nd”: that one date.
  m = /^(?:skip|leave out|miss|drop|call off|no|there(?:['’]s| is) no) (?:my |the )?(.+?) ((?:on |for |this |next |today\b|tonight\b|tomorrow\b|\w+day\b|the \d).*)$/i.exec(words) ||
    /^(?:my |the )?(.+?) (?:is|['’]s) (?:off|cancell?ed|not (?:on|happening)|called off) ((?:on |for |this |next |today\b|tonight\b|tomorrow\b|\w+day\b|the \d).*)$/i.exec(words);
  if (m && known(m[1]) && dayIn(m[2].replace(/^for /i, ''), now)) return { kind: 'cancel', name: m[1] + ' on ' + dayIn(m[2].replace(/^for /i, ''), now) };
  m = /^(?:cancel|delete|remove|stop|end|call off) (?:(?:all(?: of)?|every|the whole series of|the entire series of|the series of) (?:my |the )?(.+?)(?:['’]s)?|(?:my |the )?(.+?) (?:for good|altogether|completely|series|the whole series|every time|every week|every month|every day|from now on))$/i.exec(clean);
  if (m && known(m[1] || m[2])) return { kind: 'cancel', name: m[1] || m[2], all: true };
  m = /^(?:cancel|delete|remove|call off|edit|update|when is|when's|what time is|how long is|find|show me) (.+)$/i.exec(clean);
  if (m && /^(?:what time is|how long is) (?:it|that)$/i.test(clean) && !(/that$/i.test(clean) && near && recent)) return; // the clock
  if (m && target(m[1]) && !computer.test(m[1]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|all|every)\b/i.test(m[1])) {
    if (/^(cancel|delete|remove|call off) /i.test(clean)) return { kind: 'cancel', name: m[1] };
    if (/^(edit|update) /i.test(clean) && !/ to /i.test(m[1])) return { kind: 'edit', name: m[1] };
    if (!/^update /i.test(clean)) return { kind: 'lookup', name: m[1] };
  }
  // “And the project review to Friday as well”, after another one was moved
  m = recent && /^(?:and|also|then)\b/i.test(text.trim()) && /^(?:(?:and|also|then)[, ]+)*(?:(?:move|put|push) )?(?:the |my )?(.+?) to (.+?)(?:,? (?:as well|too|also|then))*$/i.exec(words);
  if (m && known(m[1]) && (dated(m[2]) || pull('at ' + m[2], options(now)).found)) return { kind: 'move', name: m[1], value: m[2] };
  m = /^(?:push|move|shift|bring|pull|put|make|start) (.+?) (?:back |forward |up |out |ahead )?(?:by )?((?:an?|half an?|\d+|one|two|three|four|five|ten|fifteen|twenty|thirty|forty-?five)(?: and a half)?[- ](?:minutes?|mins?|hours?|hrs?)(?: and a half)?)(?: (later|earlier|back|sooner|forward|ahead))?$/i.exec(clean);
  if (m && known(m[1]) && duration(m[2])) {
    const way = (m[3] || / (back|forward|up|ahead|out) (?:by )?(?:an?|half|\d|one|two|three|four|five|ten|fifteen|twenty|thirty|forty)/i.exec(clean)?.[1] || (/^(?:bring|pull)/i.test(clean) ? 'earlier' : /^make/i.test(clean) ? '' : 'later')).toLowerCase();
    if (way) return { kind: /earlier|sooner|forward|up|ahead/.test(way) ? 'earlier' : 'later', name: m[1], value: m[2] };
  }
  m = /^(move|reschedule|rename|change|update|make|extend|shorten|push) (.+?) (?:to|by|back by|(?<!\bthe )last|for) (.+)$/i.exec(clean);
  if (m && target(m[2], m[3]) && !computer.test(m[2]) && !/\b(?:file|document|folder|video|link|notes|recording|window|tab|app|location|duration|place|name|title|color|time of|date of)\b/i.test(m[2])) {
    const verb = m[1].toLowerCase(), name = m[2], value = m[3];
    if (verb === 'rename') return { kind: 'rename', name, value };
    if (/^(?:extend|shorten)$/.test(verb)) return { kind: verb, name, value, absolute: / to /i.test(clean) };
    if (duration(value)) return { kind: / by /i.test(clean) || verb === 'push' ? 'later' : 'resize', name, value };
    if (verb !== 'make') return { kind: 'move', name, value };
  }
  m = /^(?:set|change|update) (?:the )?(location|place|name|title|duration|time|date|color) (?:of|for) (.+?) to (.+)$/i.exec(clean);
  if (m && target(m[2])) return { kind: ({ location: 'place', place: 'place', name: 'rename', title: 'rename', duration: 'resize', date: 'move', time: 'move', color: 'color' })[m[1].toLowerCase()], name: m[2], value: m[3] };
  // “And dinner with Tom at 7”, “also a meeting with Dana at 3”: on the day of the event before
  m = day && (/^(?:and|also|then|plus)\b| (?:as well|too|also)\W*$/i.test(text.trim()) || /^(?:add|put) /i.test(words)) && /^(?:(?:and|also|then|plus)[, ]+)*(?:(?:add|put|schedule|make) )?(.+?)(?: as well| too| also)?$/i.exec(words);
  if (m && !DATED.test(m[1]) && KIND.test(m[1]) && !MADE.test(m[1]) && /\bat\b|\d|noon|o'?clock/i.test(m[1]) && sound(m[1] + ' on ' + day, now, true)) return { words: m[1] + ' on ' + day };
  const add = /^(?:add|schedule|put|create|make|set up|pencil(?: in)?|enter|pen|slot|squeeze|pop|stick) (.+)$/i.exec(words);
  if (!add) return;
  // Slides for a team meeting and a poster for the concert are made, and stand in no calendar.
  if (!local.test(words) && MADE.test(add[1])) return;
  const explicit = local.test(words) || /\bcalendar (?:event|entry)\b/i.test(words);
  const named = /\b(?:appointments?|meeting|event)\b/i.test(add[1]);
  if (!explicit) {
    if (computer.test(words) || /\b(?:on|to|in) (?:the |my )?(?:list|table|board|document|sheet|note|file|contacts?|shopping|cart|desktop|screen)\b/i.test(words)) return;
    if (!named && !((penned || /^(?:add|schedule|pencil in) /i.test(words)) && DATED.test(words))) return;
    // With neither a day nor an hour there is nothing to write down: that is for somebody else.
    if (!DATED.test(words) && !/\b(?:at|from) \d|\d{1,2}:\d\d|\b(?:noon|midnight|o'?clock)\b/i.test(words) && !/^(?:(?:an?|the|my|new|another) )*(?:calendar )?(?:appointments?|meetings?|events?|entry)\b/i.test(add[1])) return;
    if (named && !dateWords.test(words) && !/\b(?:at|for|on|tomorrow|today|noon|midnight|\d{1,2}:\d\d)\b|\b(?:appointment|event|meeting)$/i.test(words)) return;
  }
  const said = add[1].replace(local, '').replace(/\s+/g, ' ').trim();
  return { words: said, ...(several2(said, now) && { each: several2(said, now) }) };
}
/** “Lunch on Friday at 1 and dinner with Tom at 7”: two events, and the second is on the day of the first when it names none. @returns both, or null */
function several2(words, now) {
  const read = (w) => { try { return entry(w, now, 'blue'); } catch { return undefined; } };
  for (const m of words.matchAll(/,? (?:and(?: also| then)?|plus|then) /gi)) {
    const a = words.slice(0, m.index), b = words.slice(m.index + m[0].length), one = read(a);
    if (!one || !/\bat\b|\d|noon|o'?clock/i.test(b)) continue;
    const two = DATED.test(b) ? b : b + ' on ' + one.day;
    if (read(two)) return [a, two];
  }
  return null;
}
module.exports = { command, entry, dayIn, KIND };
