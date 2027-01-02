'use strict';
// Understands what people say about their tasks, on this PC and in a blink. What it is
// not sure of it leaves alone, and then the model decides, who can save a task as well.
const { clean } = require('../local');
const { choice: answersTo } = require('../hand/choice');
const { rhythm } = require('../hand/words');
const { pull, settle, readWhen, readSpan, spanIn, spanText, whenText, nextAfter, matchesTime, referenceDay, dayKey, repeats, cap, MINUTE, NUMBER } = require('./when');
const { amended, corrects } = require('../widgets/amended');
const { forBob, canDo, atHome, isVerb, commanding, titleOf, isAlarm } = require('./words');
const { kindOf } = require('./list');
const { rx, rxi } = require('../patterns');
const { reasoned } = require('../talk/reason');
const { named } = require('../talk/call-it');

const FRESH_MS = 120000; // for this long "it" may be the task they just talked about
const NOUN = '(?:tasks?|to-?dos?|to dos?|reminders?|timers?|alarms?)';
const MINE = "(?:my|your|bob's|the|our)";
const MYLIST = `(?:(?:my|your|bob's|our) (?:to-?do |to do |task |reminders? )?list|(?:my|your|bob's|our) (?:tasks|to-?dos|to dos|reminders)|the (?:to-?do|to do|task) list)`;

// Programs that keep tasks of their own.
const TRACKER = /\b(?:in|on|to|into|onto|inside|using|with|via|from|through|for|under)\s+(?:my |the |our |an? )?(?:asana|jira|trello|todoist|to do ist|notion|click ?up|monday\.com|google (?:tasks|calendar|keep)|microsoft (?:to[- ]?do|planner|project)|ms (?:to[- ]?do|project)|planner|things(?: 3)?|tick ?tick|linear|basecamp|git ?hub|git ?lab|azure(?: devops)?|devops|wrike|airtable|smartsheet|any\.do|evernote|one ?note|omnifocus|hubspot|salesforce|zendesk|service ?now|confluence|backlog|sprint|kanban(?: board)?|project board|crm|outlook)\b/i;
// Right behind the word "task" these say where to put it: "a task in the spreadsheet".
const ELSEWHERE = /^(?:in|on|into|to|onto|inside|using|with|via|from|under|within)\s+/i;
const PLACE = /^(?:in|on|into|to|onto|inside|using|with|via|from|under|within)\s+(?:my |the |our |an? |this |that )?(?:[\w.]+ ){0,2}?(?:calendar|sheet|spreadsheet|document|doc|table|page|app|excel|word|teams|slack|board|project|notebook|file|folder|website|site|window|tab|column|cell|slide|chat|channel|clock|phone|outlook|windows)\b/i;
const NOT_A_TASK = /^(?:manager|bar|bars|view|scheduler|force|pane|board|tracker|tracking|management|group|runner|killer|master|sheet|template|flow|list|lists|table|name|names|type|status|id|number|row|column|field|button|app|assignment|description|summary|report|file|folder)\b/i;
// "This page" and "it" mean something on the screen or in the talk, which only the model knows.
const POINTS = /\b(?:this|these|those|here)\b/i;
const POINTS_BACK = /^(?:(?! and | then ).)*\b(?:it(?!'s)|them|that|him|her)\b/i;
// "Buy milk tomorrow or": what came before the time is no whole thing.
const HALF = /\b(?:or|before|after|until|till|between|from|than|if|unless|either)$/i;

const LEFT_OVER = /\b(?:once|twice|(?:\d+|two|three|four|five|several|a few) times) (?:a|an|per|every|each) \w+|\b(?:today|tomorrow|tonight) at \d|\bat (?:\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\b| o'clock)|\d{1,2}:\d\d)|\b(?:mon|tues|wednes|thurs|fri|satur|sun)days? (?:at|and) \w|\bevery (?:day|week|month|morning|evening|night|weekday|hour|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;

const ENOUGH = /^(?:mute|unmute|pause|screenshot|restart|back-?up|sync|hibernate)$/i; // one word that says it all
const MORE = /\bfrom now on\b|\bdo (?:it|this|that|the same)\b|\bremind me\b/i; // two requests in one, which the model can take apart
const ONLY_RUNS = '(?:runs?|repeats?|happens?|recurs?|occurs?|starts?|fires?|works?|goes? off)';

const SHOWN = /^remind me (?:about|of) (?:this|that|it) (?:today|tonight|tomorrow|next|on|at|in|later)\b/i; // what "this" is can only be seen on the screen

const care = { now: 'now', certain: 'certain' };

const CLOCKED = "(\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\.?)?|noon|\\w+)(?: o'clock)?";
const BEFORE_ONE = new RegExp(`\\bbefore (?:my|the|our) ${CLOCKED} (?:meeting|call|appointment|class|lesson|interview|flight|train|session|event)\\b`, 'i');
const NAMES_HOUR = /^(?:\d|noon$|one$|two$|three$|four$|five$|six$|seven$|eight$|nine$|ten$|eleven$|twelve$)/i;
/** The many ways to ask for a reminder, brought back to "remind me to ...". */
function asked(text) {
  let m = /^(?:i(?:'ve got| have got| have| need| must| should| want| gotta|'d better)(?: to)?|i'm supposed to|we (?:have|need) to) (.+?)[,.;]? (?:so |and |but )?(?:please |can you |could you )*(?:remind me|give me a (?:reminder|nudge|shout))(?: (?:about|of) (?:it|that)| then| to do (?:it|that)| please)*$/i.exec(text);
  if (m) return `remind me to ${m[1]}`;
  m = /^(?:i(?:'ve got| have| need| must| should)(?: to| to remember to)?) (.+?)[,.;] ?(?:so |and |but )?(?:please |can you |could you )*remind me ((?:at|in|on|tomorrow|tonight|when|before|after|every) ?.*)$/i.exec(text);
  if (m) return `remind me ${m[2]} to ${m[1].replace(/^(?:remember to|to) /i, '')}`;
  m = /^(?:(?:please )?make sure (?:that )?i (?!don'?t forget|remember|have|am|can|'m)|see to it that i |i (?:need|have|want) to remember to |i (?:can(?:'t|not)|must(?:n't| not)|shouldn't|don't want to) forget to |help me (?:to )?remember to |don'?t let me forget to |be sure to remind me to |i(?:'d| would) like (?:a|to get a) reminder to |(?:give|send) me (?:a|another) (?:reminder|nudge|shout|ping|heads[- ]?up) to )(.+)$/i.exec(text);
  if (m) return `remind me to ${m[1]}`;
  m = /^(?:give|send) me (?:a|another) (?:quick )?(?:reminder|nudge|shout|ping|heads[- ]?up|poke|buzz|alert) (.+)$/i.exec(text) || /^(?:poke|buzz|nudge|prod|holler at|shout at) me (.+)$/i.exec(text);
  if (m) return `ping me ${m[1]}`;
  if (/^alarms? (?:for|at|in) /i.test(text)) return `set an ${text.replace(/^alarms/i, 'alarm')}`;
  if (/^(?:set|create|make|add) (?:two|three|four|2|3|4|a couple of|some|my) alarms (?:for|at) /i.test(text)) return text.replace(/^\w+ (?:two|three|four|\d|a couple of|some|my) alarms/i, 'set an alarm');
  // “What else have I got you reminding me of tomorrow?”
  m = /^(?:and |so )?what(?: else| other things?| all)? (?:have i got you|have i asked you to be|are you(?: going to)?|will you(?: be)?|do i have you|did i have you|am i having you) remind(?:ing)? me (?:of|about)(?: (today|tonight|tomorrow|this \w+|next \w+|(?:on )?(?:mon|tues|wednes|thurs|fri|satur|sun)day))?\??$/i.exec(text);
  if (m) return `what are my reminders${m[1] ? ` for ${m[1].replace(/^on /i, '')}` : ''}`;
  // "Ten minutes before my 3 o'clock meeting"
  m = BEFORE_ONE.exec(text);
  return m && NAMES_HOUR.test(m[1]) ? text.replace(m[0], `before ${m[1]}`) : text;
}

/**
 * What the sentence wants done with a task, or null when it is about something else.
 * @param c {
 *   now, h24, monthFirst, list,
 *   recent    ids just talked about
 *   pending   the question Bob has asked about a task; `asked` and `askedAt`: he has asked something else
 *   ringing   ids that wait for an answer; `heard` are those that rang a moment ago
 *   soon      the id of a job that is about to begin
 *   open      the panel is open; `looking`: because they have just asked for it
 *   busy      a job is running, which "don't forget to..." may be about
 *   undo      what a bare "undo" would take back: 'made', 'gone' or 'changed'; 'said' when it takes more words
 * }
 */
function understand(raw, c) {
  let text = clean(raw.replace(/[‘’]/g, "'")).replace(/(\d|\d ?[ap]\.?m\.?|o'clock|noon|midnight) (?:sharp|exactly|on the dot)\b/gi, '$1');
  text = text.replace(/\b(at|around|about|by) like (?=\d)/gi, '$1 ').replace(/\b(\d{1,2}(?::\d\d)?) ?-?ish\b/gi, '$1');
  if (!text || text.length > 400 || SHOWN.test(text)) return null;
  if (TWO_WISHES.test(text)) return null;
  // "Call mum at five, no, at six": the second time is meant, and the first is no part of what is to be done.
  const twice = /^(.*?) (?:at|for|by) (?:\d[\d:]*(?: ?[ap]m)?|[a-z]+|half past [a-z]+|quarter (?:past|to) [a-z]+)[\s,.]+(?:(?:no|actually|sorry|wait|i mean|or rather)[\s,.]+)+(?:make (?:it|that) )?((?:at|for|by) .+)$/i.exec(text);
  if (twice && /^(?:remind|wake|set|don'?t let)\b/i.test(twice[1])) return understand(`${twice[1]} ${twice[2]}`, c);
  text = asked(text.replace(/[\s,]+(?:u+h+m*|u+m+|e+r+m*|hm+)[.…\s]*$/i, '')); // "remind me to, uh..."
  // "An alarm in the morning, six": the number behind the part of the day is the hour.
  if (/\balarm|\bwake\b/i.test(text)) text = text.replace(new RegExp(`\\b((?:tomorrow )?(?:in the |this |tomorrow )?(?:morning|afternoon|evening)|tomorrow|tonight)(?:,| -|\\.) ?(?:at |say |like )?(${HOURS})(?: o'?clock)?$`, 'i'), 'at $2 $1');
  const plain = withoutWhy(text, c);
  if (plain) return plain;
  const twiceOver = andAgain(text, c);
  if (twiceOver) return twiceOver;
  // "In an hour, and again an hour later"
  const again = /\b(in|after) (.+?),? and (?:then )?again (.+?) (?:later|after(?: that)?)( to .+)?$/i.exec(text), first = again && readSpan(again[2].toLowerCase()), next = first?.ms && readSpan(again[3].toLowerCase().replace(/^another /, 'one '));
  if (next?.ms && REMIND.test(text)) {
    const c1 = new Date(c.now + first.ms), c2 = new Date(c.now + first.ms + next.ms), at = (d) => `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'am' : 'pm'}`;
    if (c1.getDate() === c2.getDate()) text = `${text.slice(0, again.index)}at ${at(c1)} and again at ${at(c2)}${again[4] || ''}`;
  }
  // "In 45 minutes, and again in 55 minutes": both count from now.
  const both = /\bin ([^,]{2,24}?(?:minutes?|mins?|hours?))\b(.*?),? and (?:then )?again in ([^,]{2,24}?(?:minutes?|mins?|hours?))[.!]*$/i.exec(text), b1 = both && readSpan(both[1].toLowerCase()), b2 = both && readSpan(both[3].toLowerCase());
  if (b1?.ms && b2?.ms > b1.ms && REMIND.test(text)) {
    const one = understand(`${text.slice(0, both.index)}in ${both[1]}${both[2]}`, c);
    if (one?.act === 'add' && !one.ask && one.tasks.length === 1) return { ...one, tasks: [one.tasks[0], { ...one.tasks[0], when: { type: 'at', at: c.now + b2.ms } }] };
  }
  // "Set an alarm for 20 minutes" is in 20 minutes, not at 8 PM.
  const wait = /^((?:(?:set|put|make|give|start|create|add)(?: me)? )?(?:an?|another|my|the) (?:new |quick )?(?:alarm|wake-?up(?: call)?|reminder)) for (.+?)(?: from now)?$/i.exec(text.replace(/[.!]+$/, '')), span = wait && spanIn(wait[2]);
  if (span?.ms && span.said.trim().toLowerCase() === wait[2].toLowerCase()) text = `${wait[1]} in ${wait[2]}`;
  const reply = answering(text, c);
  if (reply) return c.pending.expected?.length ? { ...reply, expected: c.pending.expected } : reply;
  const got =
    goingOff(text, c) || panel(text, c) || timer(text, c) || byEvent(text, c) || remind(text, c) || errand(text, c) || create(text, c) || addTo(text, c) || about(text, c) || manage(text, c) || later(text, c) || absent(text, c) || null;
  return got?.act === 'add' && got.tasks.some((t) => t.when?.type !== 'timer' && torn(t.title)) ? null : got;
}
const HOURS = '(?:half past |quarter (?:past|to) )?(?:\\d{1,2}(?::\\d\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:thirty|fifteen|forty-?five))?';
const RINGS = /\b(?:alarms?|wake me|get me up|remind me|reminder)\b/i, HOUR = /\d|\b(?:noon|midday|midnight|half|quarter|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/i;
/** “An alarm for 6 and a gym alarm for 7”, “… and add milk to my list”: two wishes, which are read one by one. Read as one, the second became the name of the first. */
const TWO_WISHES = /^(?:set|create|make|add|start|put)(?: me)? (?:an?|another|the|my) (?:[\w-]+ )?(?:alarm|reminder|task|to-?do|timer)\b.*?(?:,|,? and) (?:then |also )?(?:(?:an?|another|my) (?:[\w-]+ ){0,2}(?:alarm|timer|reminder)\b(?! clock)|(?:add|put|set|start|create|make) .*\b(?:alarm|timer|reminder|(?:to|on|onto|in) (?:my|the|our) (?:[\w-]+ ){0,2}(?:list|calendar))\b)/i;
/**
 * "An alarm for 6, my train is at 6:10": the hour that stands with the alarm is when it rings, and the other one is why. A reminder keeps
 * the why in its words, as they will be glad of it then.
 */
/** “Wake me at 6, flight at 9”: what one gets up for, said without a verb. Only with an alarm, and only what has an hour of its own. */
const UP_FOR = new RegExp(`^(.*\\b(?:alarm|wake|get me up)\\b.*?)(?:[,;.:]| -)+ (?:(?:and|but|cause|as|since|because) )?(?:(?:my|the|our|an?|early|first|big) )*((?:[\\p{L}'’-]+ )?(?:flight|plane|train|bus|ferry|boat|taxi|cab|school|work|class|lessons?|lecture|exam|test|meeting|call|interview|shift|appointment|dentist|doctor|physio|check-?in|boarding|departure|kick-?off|race|match|tour|gym|practice|training)(?:'s|’s)? (?:is |are )?(?:at|from) (?:${HOURS})(?: ?[ap]\\.?m\\.?| o'?clock)?)[.! ]*$`, 'iu');
function withoutWhy(text, c) {
  const bare = RINGS.test(text) && !/\bremind/i.test(text) && UP_FOR.exec(text), got = bare ? { order: bare[1], why: bare[2] } : RINGS.test(text) && HOUR.test(text) && reasoned(text);
  if (!got || !RINGS.test(got.order)) return null;
  const loud = !/\bremind/i.test(got.order);
  if (!HOUR.test(got.why) && !loud) return null;
  const found = understand(got.order, c);
  if (found?.act !== 'add' || !found.tasks.every((t) => t.when) || loud) return found?.act === 'add' ? found : null;
  return { ...found, tasks: found.tasks.map((t) => ({ ...t, title: `${t.title}, ${got.why}`.slice(0, 140) })) };
}
const ONCE_MORE = /^(.+?),? and (?:then )?(?:(?:(?:remind|wake|tell|nudge|ping) me )?again|(?:another|a second|one more)(?: one| alarm| reminder)?) (.{3,30}?) (?:later|after(?:wards?| that| it)?)(?:,? (?:(?:just )?in case|if|so|because|as|since|when)\b.*)?$/i;
/** "Remind me at six to take the bread out, and again ten minutes after that in case I ignore the first one", "an alarm for 5:45 and another one ten minutes later": both of them. */
function andAgain(text, c) {
  const m = RINGS.test(text) && ONCE_MORE.exec(text), by = m && readSpan(m[2].toLowerCase().replace(/^(?:another|a further) /, 'one '))?.ms;
  const one = by && understand(m[1], c), t = one?.act === 'add' && !one.ask && one.tasks.length === 1 && one.tasks[0], at = t && t.when && !repeats(t.when) && nextAfter(t.when, c.now);
  return at ? { ...one, tasks: [t, { ...t, when: { type: 'at', at: at + by } }] } : null;
}
/**
 * A name that still holds half of when: "Take pills at 8 and". One of the times was not understood, and a reminder at the
 * wrong hour that sounds agreed is the worst that can come of it, so somebody else reads the sentence.
 */
const torn = (title = '') => /(?:\s(?:and|or|then|at|(?:and|then) again)|,)$/i.test(title) || /\b(?:mornings?|afternoons?|evenings?|nights?|noon|midnight|daily|every ?day) at \d|\bat \d[\d:]*(?: ?[ap]\.?m\.?)?(?: in the \w+| at night)?(?:,| and\b)/i.test(title);

/** Asked to cancel or snooze what is not there. All the others have looked first, so saying so takes no model. */
function absent(text, c) {
  const t = text.toLowerCase().replace(/[?.!]+$/, '');
  if (c.busy || c.asked || c.ringing?.length || c.heard?.length || c.soon) return null;
  // Nothing has rung, so there is nothing to snooze. The bare word is left to the others.
  if (/^snooze(?= )(?: it| that| this(?: one)?| (?:the|my|that) (?:alarm|timer|reminder))?(?: (?:for|by) .+)?$/.test(t)) return { act: 'noTimer', what: 'snooze', care: care.now };
  // A day that is over or an hour past 24 can never come, and saying so takes no model.
  if (/^(?:please )?remind me (?:yesterday|last (?:night|week|month|year))\b/.test(t)) return { act: 'past', care: care.now };
  if (/^(?:please )?remind me (?:.+ )?at (?:2[5-9]|[3-9]\d):\d\d\b/.test(t)) return { act: 'noTimer', what: 'time', care: care.now };
  const m = /^(?:cancel|delete|remove|clear|erase|drop|stop|turn off|switch off|get rid of) ((all (?:of )?)?(?:(?:the|my|that|those|every) )?(?:[\w'-]+ ){0,3}(reminder|alarm)s?(?: (?:to|about|for|at) (.+))?)$/.exec(t);
  // A to-do that is called a reminder is still found by its name.
  if (!m || refer(m[1], c, 'named') || (m[4] && refer(m[4], c, 'named'))) return null;
  const other = c.list.open().some((x) => KINDS[m[3]].includes(kindOf(x)));
  // With others on the list it may be one of them by another name, which the model can tell.
  return other ? null : { act: 'noTimer', what: m[3], care: care.now };
}

// ------------------------------------------------------------------ creating ---
const times = (c, extra) => ({ now: c.now, h24: c.h24, monthFirst: c.monthFirst, ...extra });
const both = (a, b) => ({ ...a, ...b });

/** Cuts the time out of a sentence, wherever it stands. @returns { rest, spec, middle } or null when two times contradict */
function cut(text, c, spec = {}, more = {}) {
  more = { ...more, day: spec }; // "tonight ... tomorrow": the first is when
  const back = pull(text, times(c, { ends: 'back', ...more }));
  if (back.found) return { rest: back.rest, spec: both(spec, back.spec) };
  // "Check my email every morning at 9 and summarize it"
  for (const m of text.matchAll(/,? (?:and then|and|then) (?=[a-z]+ )/gi)) {
    const right = text.slice(m.index + m[0].length);
    if (!isVerb(right)) continue;
    const left = pull(text.slice(0, m.index), times(c, { ends: 'back', ...more }));
    if (left.found && (left.spec.rec || left.spec.every || left.spec.clock)) return { rest: `${left.rest}${m[0]}${right}`, spec: both(spec, left.spec), middle: right };
  }
  return { rest: text, spec };
}

/**
 * Makes the task out of its words and its time.
 * @param how { job: Bob does it, ask: a time is expected, wake: prefer mornings, alarm, title }
 */
function made(content, spec, c, { job = false, ask = false, wake = false, alarm = false, title = '' } = {}) {
  const words = content.replace(/^["“]|["”]$/g, '').trim();
  if (LEFT_OVER.test(words) || HALF.test(words)) return null; // a time that is not understood must not be passed over
  if (alarm && /^(?:(?:and|then|,) )*(?:an?other|an? (?:second|third)|one(?: more)?|the (?:second|other|next))\b/i.test(words)) return null; // "alarm at 7 and another at 7:10": the first hour was lost
  if (/^(?:the|an?|my|our|this)$/i.test(words)) return null; // "for the 3 o'clock": the hour was the name of it
  if (POINTS.test(words) || (POINTS_BACK.test(words) && !title)) return null;
  if (job && ((!/\s/.test(words) && !ENOUGH.test(words)) || MORE.test(words))) return null; // "check" what?
  // "At 7 and 7:15" on one day are two of them.
  if (spec.clock?.length > 1 && !spec.rec && !spec.every && !spec.end && !job) {
    const each = spec.clock.map((x) => made(content, { ...spec, clock: [x] }, c, { job, ask, wake, alarm, title }));
    return each.every((x) => x?.act === 'add' && !x.ask) ? { ...each[0], tasks: each.flatMap((x) => x.tasks) } : null;
  }
  // "At 7 to have breakfast" is in the morning, and dinner never is.
  const meal = spec.clock?.length === 1 && !spec.part && !spec.clock[0].sure && !spec.clock[0].half && (/\bbreakfast\b/i.test(words) ? 'morning' : /\b(?:dinner|supper)\b/i.test(words) ? 'evening' : '');
  if (meal && spec.clock[0].h > 3 && spec.clock[0].h < (meal === 'evening' ? 10 : 12)) spec = { ...spec, part: meal };
  const t = spec.found ? settle(spec, { now: c.now, wake }) : { unsure: 'time' };
  if (['clash', 'repeats', 'words'].includes(t.unsure)) return null;
  const task = { title: titleOf(title || words), prompt: job ? words : '', when: t.when || null, ...(alarm && !job ? { alarm: true } : {}) };
  if (!task.title) return { act: 'askTitle', when: t.when || null, job, care: care.certain };
  if (task.title.length < 2) return null;
  return { act: 'add', tasks: [task], guessed: !!t.guessed, ask: t.unsure === 'past' ? 'past' : ask && t.unsure ? 'time' : '', care: care.certain };
}

const ADJECTIVE = '(?:new|quick|simple|small|little|daily|weekly|monthly|hourly|nightly|yearly|recurring|repeating|regular|one[- ]time|scheduled|automatic|personal|another)';
const OPEN_LAUNCHER = /^(?:(?:open|bring up) windows run|(?:open|show|bring up) (?:me )?(?:the )?windows (?:search(?: (?:box|bar|window))?|run (?:dialog(?: box)?|box|menu|window)))$/i;
const OPEN_APP = /^(?:open|launch|start) (?:the )?(?:file explorer|windows settings|(?:microsoft )?(?:excel|word|teams|outlook)|slack)$/i;
const CREATE = new RegExp(`^(?:create|make|add|set up|set|new|give me|schedule|start|put in|save|i need|i want|i'd like)(?: me)?(?: an?| another| one| the)?((?: ${ADJECTIVE})*) (task|to-?do(?: item)?|to do(?: item)?|reminder|alarm)\\b[ ]?(.*)$`, 'i');

function create(text, c) {
  // “Set my alarm for 6:30”: with one that is set it is that one, see manage(). With none there is only a new one to be meant.
  const mine = /^(?:set|put|make) my (alarm)(?: clock)? (?:for|to|at) (.+)$/i.exec(text);
  if (mine && !/\balarm/i.test(mine[2]) && !c.list.open().some(isAlarm)) text = `set an alarm for ${mine[2]}`;
  const short = /^(task|to-?do|reminder) ?[:,-] ?(.+)$/i.exec(text);
  // "Tomorrow at 9, remind me to..." and "every day at 9 create a task to..."
  let early = {};
  if (!short && !CREATE.test(text)) {
    const first = pull(text, times(c, { ends: 'front' }));
    if (!first.found || !CREATE.test(first.rest)) return null;
    [text, early] = [first.rest, first.spec];
  }
  const m = short ? [0, '', short[1], short[2]] : CREATE.exec(text);
  const noun = m[2].toLowerCase().replace(/ item$/, '');
  let rest = m[3].trim();
  if (NOT_A_TASK.test(rest) || TRACKER.test(text)) return null;
  const often = /daily|weekly|monthly|hourly|nightly|yearly/i.exec(m[1])?.[0];
  if (often) rest = `${often} ${rest}`.trim();
  rest = rest.replace(/^for (?=(?:every|each|weekdays|weekends)\b)/i, '');
  let who = '';
  const whose = () => (rest = rest.replace(/^for (me|myself|you|yourself|bob)(?= |$|,)[ ,]*/i, (_, w) => ((who = /me|my/i.test(w) ? 'me' : 'bob'), '')));
  whose();
  const front = pull(rest, times(c, { ends: 'front' }));
  let spec = both(early, front.spec);
  rest = front.found ? front.rest : rest;
  whose();
  if (!rest) return noun === 'alarm' ? made('Alarm', spec, c, { wake: true, ask: true }) : { act: 'askTitle', when: spec.found ? settle(spec, times(c)).when || null : null, noun, care: care.certain };
  if (ELSEWHERE.test(rest) && !/^to /i.test(rest)) return null;

  const link = /^(?:[:,-]|(that|which|where you|where bob|so (?:that )?you|for (?:you|bob) to|and have (?:you|bob))|(called|named|titled|labell?ed|saying|that says|with the (?:title|name))|(for me to|to|about|of|and|for))(?= |:|$)[ :,]*(.*)$/i.exec(rest);
  let content = rest, title = '', does = who === 'bob', plain = who === 'me' || noun !== 'task';
  if (link) {
    content = link[4];
    if (link[1] && !/^(?:says|is|are|will)\b/i.test(content)) {
      does = true;
      const at = pull(content, times(c, { ends: 'front' })); // "that every morning opens..."
      if (at.found) [content, spec] = [at.rest, both(spec, at.spec)];
      content = commanding(content.replace(/^(?:will|can|should|would|automatically|always) /i, ''));
    } else if (link[2]) {
      // "A task called Email check that reads my inbox"
      const both = /^(.{2,60}?),? (?:that|which|to|where you) (.+)$/i.exec(content);
      const job = both && commanding(both[2]);
      if (job && isVerb(job) && both[1].split(' ').length < 7) [title, content, does] = [both[1], job, forBob(job)];
      else [title, content] = ['', content];
    } else if (/^for$/i.test(link[3])) {
      if (noun !== 'reminder') return null; // "a task for the design team"
    }
  } else if (noun === 'task' && !isVerb(rest)) return null;
  if (!content) return { act: 'askTitle', when: spec.found ? settle(spec, times(c)).when || null : null, noun, care: care.certain };
  const got = cut(content, c, spec);
  spec = got.spec;
  // "To open Windows Search" names an action, while "to my Windows calendar"
  // says where the task belongs. Require a whole command and a usable schedule.
  if (noun === 'task' && /^to /i.test(rest) && spec.found && (OPEN_LAUNCHER.test(got.rest) || OPEN_APP.test(got.rest))) {
    if (spec.soft || spec.vague || /\b(every|each|in) .+ \1\b/i.test(text)) return null;
    const scheduled = made(got.rest, spec, c, { job: !plain });
    return scheduled?.tasks?.[0]?.when ? scheduled : null;
  }
  if (PLACE.test(rest)) return null;
  if (title) {
    const t = pull(title, times(c, { ends: 'back' }));
    if (t.found) [title, spec] = [t.rest, both(spec, t.spec)];
  }
  content = got.rest.replace(/^(?:to|that|which) /i, '').replace(rxi`^${ONLY_RUNS},? (?:and|to) (?=\\w)`, '');
  // "A task that runs every hour" says when, and not what.
  if (does && rxi`^${ONLY_RUNS}$`.test(content)) return { act: 'askTitle', when: spec.found ? settle(spec, times(c)).when || null : null, noun, care: care.certain };
  const job = does ? isVerb(content) : !plain && forBob(content);
  if (does && !job && noun === 'task' && !isVerb(content)) return null;
  // "Remind me at 5 and open Chrome" are two wishes.
  if (got.middle && !job) return null;
  return made(content, spec, c, { job, title, ask: noun !== 'task' && !/^to-?do|to do/.test(noun), wake: noun === 'alarm', alarm: noun === 'alarm' });
}

const REMIND = /^(remind me|don'?t let me forget|make sure (?:that )?i (?:don'?t forget|remember)|remember to remind me|i want to be reminded)\b ?(.*)$/i;
const NUDGE = /^(?:nudge|ping|alert|notify|tell|warn) me\b ?(.*)$/i;
const UP = /^(?:let me know|tell me|ping me|alert me|notify me|warn me|give me a (?:shout|ping)|say something) (?:when|once|as soon as) (?:(?:it's|it is|the time is|the clock (?:says|strikes)) (.+)|(.+?) (?:is|are|have|has) (?:up|over|passed|gone by|gone))$/i; // "let me know when it's 5", "when 20 minutes are up"

function remind(text, c) {
  // The time may come first: "in 20 minutes remind me to..."
  const lead = /\b(?:(?:remind|wake|nudge|ping|alert|notify) me\b|tell me to\b)/i.exec(text);
  let spec = {}, t = text;
  if (lead?.index) {
    const front = pull(text.slice(0, lead.index), times(c, { ends: 'front', terse: true }));
    if (!front.found || front.rest) return null;
    spec = front.spec;
    t = text.slice(lead.index);
  }
  let m = /^(?:wake me(?: up)?|get me up)\b ?(.*)$/i.exec(t);
  if (m) {
    const all = pull(m[1], times(c, { ends: 'front' }));
    if (all.rest || !(all.found || spec.found)) return m[1] ? null : { act: 'add', tasks: [{ title: 'Wake up', prompt: '', when: null }], ask: 'time', care: care.certain };
    return made('Wake up', both(spec, all.spec), c, { wake: true, ask: true });
  }
  if (/ instead$/i.test(t)) return null; // about one that is there: see manage()
  m = REMIND.exec(t);
  const weak = !m && NUDGE.exec(t);
  const up = UP.exec(t);
  if (!m && !weak && !up) return null;
  if (up) {
    const at = pull(up[1] ? `at ${up[1].replace(/^at /, '')}` : `in ${up[2].replace(/^(?:the )?(?:next )?/, '')}`, times(c, { ends: 'front' }));
    const got = at.found && !at.rest && settle(at.spec, { now: c.now });
    return got?.when && !repeats(got.when) ? { act: 'add', tasks: [{ title: up[1] ? `It’s ${cap(whenText(got.when, { now: c.now, h12: !c.h24 }).replace(/^.* at (?=\S+(?: [AP]M)?$)/, ''))}` : `${cap(up[2].replace(/^(?:the )?(?:next )?/, ''))} ${/s$/.test(up[2]) ? 'are' : 'is'} up`, prompt: '', when: got.when }], guessed: false, ask: '', care: care.certain } : null;
  }
  let rest = m ? m[2] : weak[1];
  if (/^(?:about|of) this (?=today|tonight|tomorrow|next|(?:mon|tues|wednes|thurs|fri|satur|sun)day)/i.test(rest)) return null; // what is before their eyes, which takes a look
  if (/^(?:of |about )?(?:what(?:'s| is) on )?(?:my|the) (?:tasks|list|to-?dos?(?: list)?|reminders)$/i.test(rest)) return { act: 'list', care: care.now };
  if (/^again\b/i.test(rest)) rest = rest.replace(/^again ?/i, '');
  const twice = (EACH.test(rest) || PARTS_OF_DAY.test(rest)) && atEach(rest, '', c);
  if (twice && m) return twice;
  const front = pull(rest, times(c, { ends: 'front' }));
  spec = both(spec, front.spec);
  rest = front.found ? front.rest : rest;
  // "Ping me in 20 minutes": that is all there is to say.
  if (weak && spec.found && !rest && !/^tell/i.test(t) && (spec.rel || spec.clock)) {
    const got = settle(spec, times(c));
    return got.when && !repeats(got.when) ? { act: 'add', tasks: [{ title: spec.rel ? `${cap(spanText(got.when.at - c.now || 0))} ${got.when.at - c.now === MINUTE ? 'is' : 'are'} up` : 'Time’s up', prompt: '', when: got.when }], guessed: false, ask: '', care: care.certain } : null;
  }
  if (weak && !(spec.found && /^(?:to|about|that|for) /i.test(rest))) return null;
  const link = /^(?:to|about|of|that(?: i (?:need|have|should|must)(?: to)?)?|i (?:need|have|should|must)(?: to)?|on|for)(?= )\s+(.+)$/i.exec(rest);
  // Straight after a task: "just remind me", "remind me at 5" about that one.
  const last = !rest && c.recent?.length === 1 && c.list.get(c.recent[0]);
  if (last && m[2] === '' && last.prompt) return { act: 'kind', ids: [last.id], job: false, care: care.certain };
  if (last && spec.found && !last.when) return { act: 'when', ids: [last.id], spec, care: care.certain };
  if (/^(?:to|about|of|that)$/i.test(rest)) rest = ''; // they stopped in the middle: “remind me to, uh...”
  if (!rest) return spec.found || !m[2] || /^(?:to|about|of|that)$/i.test(m[2].trim()) ? { act: 'askTitle', when: spec.found ? settle(spec, times(c)).when || null : null, noun: 'reminder', care: care.certain } : null;
  // "Remind me when it rains", "remind me how this works", "10 minutes before my flight"
  if (!link && !isVerb(rest) && !(/^don'?t let me forget/i.test(t) && /^(?:the|my|our) /i.test(rest))) return null; // "don't let me forget the milk"
  if (/^(?:in|on|with|using|via) (?:outlook|google|teams|slack|my calendar|the calendar|my phone)/i.test(rest)) return null;
  // "Remind me on my birthday to call mum": a day that only they know.
  if (/^(?:on|for)\b/i.test(rest) && link && new RegExp('^(?:my|the|our|[\\p{L}]+\'s) [\\p{L} ]{3,20} to (?=\\w)', 'iu').test(link[1])) return null;
  const all = link && (atEach(rest, link[1], c) || several(link[1], c, spec));
  if (all) return all;
  const got = cut(link ? link[1] : rest, c, spec);
  if (got.middle) return null;
  return made(got.rest, got.spec, c, { ask: true, wake: /^wake\b/i.test(got.rest) });
}

const CLOCK = '(?:\\d{1,2}(?::\\d\\d)?(?: ?[ap]\\.?m\\.?)?|noon|midnight|(?:half|quarter) (?:past|to) \\w+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?: (?:tonight|today|tomorrow|this (?:morning|afternoon|evening)|in the (?:morning|afternoon|evening|night)|at (?:night|lunch)|tomorrow (?:morning|night)))?';
const EACH = new RegExp(`,? ?(?:(?:twice|two times|three times|both)[,:]? ?)?\\bat (${CLOCK})((?:,? at |, )${CLOCK})?,? and (?:then |again |once more |once again )*(?:at )?(${CLOCK})(?= |,|$)[, ]*`, 'i');
// "Every morning and every evening"
const PARTS_OF_DAY = /\b(?:every|each) (morning|noon|afternoon|evening|night) and (?:(?:every|each) )?(noon|afternoon|evening|night)\b/i;
/** "At noon and again at 3 to drink water": the same thing at two or three times. */
function atEach(rest, what, c) {
  const all = c.said || rest, parts = PARTS_OF_DAY.exec(all), m = parts || EACH.exec(all);
  if (!m) return null;
  const hours = parts ? [`every ${m[1]}`, `every ${m[2]}`] : [m[1], m[2]?.replace(/^,? ?(?:at )?/i, ''), m[3]].filter(Boolean).map((h) => `at ${h}`), left = `${all.slice(0, m.index)} ${all.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim();
  const each = hours.map((h) => {
    const got = pull(`${left} ${h}`, times(c)), title = got.rest.replace(/^(?:to|about|of|that|for) /i, '').trim();
    return got.found && (parts || got.spec.clock) && title ? made(title, got.spec, c, { ask: true }) : null;
  });
  if (!each.every((x) => x?.act === 'add' && !x.ask && x.tasks[0].when)) return null;
  // What comes every day is one task with several times.
  if (each.some((x) => repeats(x.tasks[0].when))) {
    const [one] = each, same = (w) => JSON.stringify({ ...w, times: 0 });
    if (!each.every((x) => x.tasks.length === 1 && x.tasks[0].when.times?.length === 1 && same(x.tasks[0].when) === same(one.tasks[0].when))) return null;
    return { ...one, guessed: false, tasks: [{ ...one.tasks[0], when: { ...one.tasks[0].when, times: [...new Set(each.map((x) => x.tasks[0].when.times[0]))].sort((a, b) => a - b) } }] };
  }
  return { ...each[0], guessed: false, tasks: each.flatMap((x) => x.tasks) };
}

const HOW_LONG = '(?:an hour and a half|half an hour|an? (?:hour|half hour|quarter of an hour|minute|day|week|month|fortnight)|a (?:couple of|few) (?:minutes|hours|days|weeks)|the (?:day|week|night|evening)|[\\w-]+(?: and a half)? (?:minutes?|mins?|hours?|days?|weeks?|months?))';
const SPANS = `${HOW_LONG}(?: before)?(?:(?:,|,? and)(?: again| then)? ${HOW_LONG}(?: before)?)*`, AHEAD = '(?:before|after|ahead of|prior to|in advance of)';
const BY_EVENT = [
  new RegExp(`(?:^| )(?:(${SPANS}|right|just|shortly) )?(${AHEAD}) (?:my|the|our) (?:next )?(.+?)(?: (?:starts?|begins?|ends?|is over|finishes))?(?=,? (?:to|that|about) |$)`, 'i'),
  /(?:^| )(?:when|once|as soon as)() (?:my|the|our) (?:next )?(.+?) (starts?|begins?|ends?|is over|is done|finishes)(?=,? (?:to|that|about) |$)/i,
];
const A_SPAN = new RegExp(`^(?:(?:on|for|about|to) )?${SPANS}(?: and)?$`, 'i');
/** "The day before and two hours before" to [{ days: 1 }, { ms }]; null when one of them is none. */
function spansOf(said) {
  const all = said.toLowerCase().replace(/ before\b/g, '').split(/,? and (?:again |then )?(?!a half\b)|, (?:again |then )?/).map((one) => {
    if (/^the (?:night|evening)$/.test(one)) return { days: 1, at: 19 * 60 };
    const span = readSpan(one.replace(/^the /, 'a ').replace(/fortnight/, 'couple of weeks'));
    return span?.months ? { months: span.months } : span?.days ? { days: span.days } : span?.ms ? { ms: span.ms } : null;
  });
  return all.every(Boolean) ? all : null;
}
/** "Ten minutes before my dentist appointment", "a week before and the day before": the calendar knows when that is. What it does not know is taken as before. */
function byEvent(text, c) {
  const m = c.calendar && (REMIND.exec(text) || NUDGE.exec(text));
  if (!m) return null;
  const rest = ` ${m.length > 2 ? m[2] : m[1]}`, i = BY_EVENT.findIndex((r) => r.test(rest)), at = i >= 0 && BY_EVENT[i].exec(rest);
  if (!at || / (?:every|each|all) /i.test(rest)) return null;
  const words = i ? at[2] : at[3], after = i ? /end|over|done|finish/i.test(at[3]) : /after/i.test(at[2]), soon = /^(?:right|just|shortly)$/i.test(at[1] || ''), spans = !i && at[1] && !soon ? spansOf(at[1]) : [];
  if (words.split(' ').length > 6 || !spans) return null;
  const otherwise = remind(text, c);
  if (otherwise?.act === 'add' && !otherwise.ask) return null; // "before lunch" is a time by itself
  const what = `${rest.slice(0, at.index)} ${rest.slice(at.index + at[0].length)}`.replace(/\s+/g, ' ').trim().replace(/^(?:,? ?(?:to|that|about|of) )/i, '').trim();
  if (what && (A_SPAN.test(what) || !made(what, {}, c))) return null; // how long before is never what it is about
  return { act: 'byEvent', words: words.toLowerCase(), after, spans: spans.length ? spans : [{ ms: after || i ? 0 : soon ? 5 * MINUTE : 10 * MINUTE }], title: what && titleOf(what), otherwise, care: care.certain };
}

/** "Call Sam at 3 and to email Dana at 4", "the oven off in 20 minutes and the bread out in 30": two of them, each with its own time. */
function several(text, c, first = {}) {
  const DAYS = ['date', 'wd', 'md', 'dom', 'rec'], clocked = (x) => x.clock || x.rel?.ms || x.every, dated = (x) => DAYS.some((k) => x[k] !== undefined);
  for (const m of text.matchAll(/,? and (?:then )?(?:also )?(?:remind me )?/gi)) {
    // "Every Monday to water the plants and on Fridays to put the bins out": two days in front of two things need no hour.
    const days = dated(first) && pull(text.slice(m.index + m[0].length), times(c, { ends: 'front' })), timed = days?.found && dated(days.spec) && /^to /i.test(days.rest) ? (x) => clocked(x) || dated(x) : clocked;
    const left = timed(first) ? { found: true, rest: text.slice(0, m.index), spec: first } : pull(text.slice(0, m.index), times(c, { ends: 'back' })), right = text.slice(m.index + m[0].length);
    if (!left.found || !timed(left.spec) || !isVerb(left.rest)) continue;
    if (first.found && !timed(first)) left.spec = { ...first, ...left.spec };
    const early = pull(right, times(c, { ends: 'front' })), rest = (early.found ? early.rest : right).replace(/^to /i, '');
    const late = early.found ? { rest, spec: early.spec } : pull(rest, times(c, { ends: 'back' }));
    if (!timed(late.spec) || !isVerb(late.rest)) continue;
    // "Tomorrow at 3 and at 5": both are tomorrow, unless the second one says its own day.
    const day = Object.fromEntries(['date', 'wd', 'md', 'dom', 'nextWeek', 'rec'].filter((k) => left.spec[k] !== undefined).map((k) => [k, left.spec[k]]));
    const own = ['date', 'wd', 'md', 'dom', 'rec', 'rel', 'every'].some((k) => late.spec[k] !== undefined);
    const two = [made(left.rest, left.spec, c, { ask: true }), made(late.rest, own ? late.spec : { ...day, ...late.spec }, c, { ask: true })];
    return two.every((x) => x?.act === 'add' && !x.ask) ? { ...two[0], guessed: timed !== clocked && two.some((x) => x.guessed), tasks: two.flatMap((x) => x.tasks) } : null;
  }
  return null;
}

const AT_WORK = /\b(?:windows?|tabs?|pages?|files?|documents?|text|apps?|programs?|screen|slides?|sheets?|front|attention|heed)\b/i;
const ERRAND = /^(?:buy|feed|pay|pick up|drop off|call|ring|phone|water|walk|wash|vacuum|mow|clean|empty|lock|return|renew|take|bring|collect|turn (?:on|off))\b/i;
/** "Remember to call the dentist tomorrow at 9", "don't forget to feed the cat". "Remember to use British spelling" is for Bob himself, and takes the model. */
function errand(text, c) {
  const m = !c.busy && /^(?:remember|do(?:n't| not) forget) to (.+)$/i.exec(text);
  const got = m && cut(m[1], c);
  if (!got || got.middle || !isVerb(got.rest) || BELONGS.test(got.rest.replace(/^\S+ /, ''))) return null;
  const { rest, spec } = got;
  if (spec.found) return /\blater\b/i.test(text) ? null : made(rest, spec, c, { ask: true });
  return ERRAND.test(rest) && !AT_WORK.test(rest) && (atHome(rest) || /^(?:buy|feed|pay)\b/i.test(rest)) ? made(rest, {}, c) : null;
}

/** "Add milk to my list", "put call Sam on my to-dos for tomorrow" */
function addTo(text, c) {
  const time = pull(text, times(c, { ends: 'back', loose: true }));
  const t = time.found ? time.rest : text;
  const m = rxi`^(?:add|put|stick|write|jot|note|save|throw|pop)(?: down)?,? ?(.+?),? (?:to|on|onto|in|into) ${MYLIST}$`.exec(t) || rxi`^(?:add|put) (?:to|on) ${MYLIST}[:,]? (.+)$`.exec(t);
  if (!m || TRACKER.test(text)) return null;
  let thing = m[1].replace(/^(?:that i (?:need|have) to|a (?:task|to-?do|reminder)(?: to)?|to|down) /i, '');
  if (/^(?:an? |the |another )?(?:new |empty |blank )?(?:column|row|tab|section|table|header|heading|checkbox|bullet|line|link|picture|image|title|cell|space|filter|label)\b/i.test(thing)) return null;
  const early = pull(thing, times(c, { ends: 'back' }));
  const spec = both(early.found ? early.spec : {}, time.found ? time.spec : {});
  if (early.found) thing = early.rest;
  // "Milk, eggs and bread" are three things, "mac and cheese" is one.
  const parts = thing.split(/, and |, | and (?=\w+ )/i).map((s) => s.trim()).filter(Boolean);
  const several = parts.length > 1 && (parts.every((p) => isVerb(p)) || (/,/.test(thing) && parts.every((p) => p.split(' ').length < 5)));
  const mended = corrects(thing) ? amended(thing, (row) => row.split(/\s*,\s*(?:and )?| and (?=\w+ )/i).filter(Boolean)) : undefined; // "eggs, no, forget the eggs, butter"
  if (mended === null) return null;
  const each = mended || (several ? (/,/.test(thing) ? thing.split(/, and |, | and /i) : parts) : [thing]);
  const all = each.map((p) => made(p.trim(), spec, c));
  if (all.some((a) => a?.act !== 'add')) return null;
  return { ...all[0], tasks: all.flatMap((a) => a.tasks) };
}

/** What they add about it: "six minutes, I like them soft", "for the cake, it looked raw last time". It is no part of the name. */
const REMARK = /,\s*(?:(?:and|but|so|as|since|because|cause)\s+)?(?:i|i'(?:m|ve|ll|d)|it|it's|they|they're|we|we're|he|she|he's|she's|that|that's|this|there|there's|don't|(?:the|my|our) [\w' ]{2,20}? (?:is|are|was|were|has|have|needs?|likes?|takes?))\b.*$/i;
/** "12 minutes for the pasta and 20 for the bread": a second length is another timer, and never part of the name of the first. */
const SECOND_LENGTH = new RegExp(`(?:,|\\band\\b|\\bplus\\b) (?:(?:another|one|a) )?(?:(?:timer )?(?:for|of) )?${NUMBER}(?: (?:minutes?|mins?|hours?|seconds?|secs?)\\b.*| (?:more )?for\\b.*)$`, 'i');
/** "Set a pasta timer for 8 minutes" */
function timer(text, c) {
  if (!/\b(?:timer|count ?down)\b/i.test(text) || TRACKER.test(text) || /^(?:i )?(?:do(?:n'?t| not)|didn'?t|did not)\b/i.test(text)) return null;
  let t = text.replace(/(\w)-(?=(?:minute|second|hour)s?\b)/gi, '$1 ');
  const remark = REMARK.exec(t);
  if (remark && spanIn(t.slice(0, remark.index))) t = t.slice(0, remark.index);
  if (/^(?:add|give me|put) .+ (?:to|on|onto) (?:the|my) /i.test(t)) return null; // more time for one that runs already
  const said = /^(?:set|start|create|make|begin|run|add|give me|put on|i need|i want|new)(?: me)?(?: up)? (?:(an?|another|the|my) )?(.{0,60}?) ?\b(?:timer|count ?down)\b ?(.{0,80})$/i.exec(t);
  const m = said ? [said[0], said[2], said[3], said[1]] : /^(?:an? )?(.{0,30}?) ?\btimer\b ?(.{0,60})$/i.exec(t);
  if (!m) return null;
  const [, before, after] = m;
  const span = spanIn(before) || spanIn(after);
  if (!span) {
    // "Start the timer" on a page is not for Bob, "set a timer" is.
    if (said && !/^(?:the|my)$/i.test(m[3] || '') && !after && !before.replace(/^new$/i, '')) return { act: 'askSpan', care: care.certain };
    return null;
  }
  if (!said && !(before ? spanIn(before)?.at === 0 : /^(?:for |of )?/.test(after) && span.at < 5)) return null;
  if (span.ms < 1000 || span.ms > 24 * 3600e3) return null;
  const strip = (s) => s.toLowerCase().replace(span.said, ' ').replace(/\s+/g, ' ').trim();
  const name = strip(before).replace(/^(?:new|quick|another)\b ?/, '').trim();
  // "For tea, 4 minutes", "for the pasta for 8 minutes"
  const ends = after.toLowerCase().endsWith(span.said) && after.slice(0, -span.said.length).trim();
  const thing = ends && /^for (?:the |my )?([\p{L}' ]+?),?(?: for| of)?$/iu.exec(ends)?.[1];
  let label = thing && !before ? '' : strip(after).replace(/^(?:for|of|with)(?= |$) ?/, '').replace(/ ?(?:for|of|from)$/, '').trim();
  const link = /^(?:(?:called|named|labell?ed|saying) |(to) |for |(?:the|my) )(.+)$/.exec(label);
  if (label && !link) return null;
  if (label && (PLACE.test(label) || SECOND_LENGTH.test(label))) return null;
  label = link ? link[2].replace(/^(?:the|my) /, '') : thing && !spanIn(thing) && !name ? thing : '';
  const title = link?.[1] ? titleOf(label) : name || label ? `${cap((name || label).slice(0, 40))} timer` : 'Timer';
  return { act: 'add', tasks: [{ title, prompt: '', when: { type: 'timer', ms: span.ms, ends: c.now + span.ms, left: null } }], care: care.certain };
}

// What Bob can put off by himself, without wondering whether the time belongs to the thing: "book a table at 5".
const LATER = /^(?:open|launch|close|quit|play|pause|mute|unmute|lock|check|refresh|reload|take a screenshot|read|summari[sz]e|show me|search|look up|google|run|start|find|download|tell me|clean up|back up|update|go to|copy|draft|organi[sz]e|sort|turn|shut down|restart|empty|compare|collect|export)\b/i;
const BELONGS = /\b(?:calendar|meetings?|events?|appointments?|invit\w+|class(?:es)?|sessions?|calls?|shifts?|bookings?|reservations?|flights?|trains?|tables?|tickets?|formula|column|row|cell|cron|trigger|rule|schedule|says?|saying|that (?:we|i|he|she|they)|alarm|slot|show ?times?)\b/i;

/** Put off by Bob if it is for him, and otherwise a reminder: "at 7 run 5 km". */
const putOff = (text) => LATER.test(text) && forBob(text);
function laterOne(content, spec, c) {
  const job = putOff(content);
  if (!job && !/\s/.test(content.trim())) return null; // "every morning check"
  const r = made(content, spec, c, { job });
  // He could do some of these. When that is not clear its card says how to get it.
  return r?.act === 'add' && !job && r.tasks[0].when ? { ...r, offer: canDo(content) && !atHome(content) } : r;
}

/** "Every morning at 9 check my email", "open Spotify in 20 minutes": a task, although nobody called it that. */
function later(text, c) {
  if (!/\b(?:every|each|daily|weekly|weekdays?|weekends?|hourly|in|at|tomorrow|tonight|on|after|when|whenever)\b/i.test(text)) return null;
  const front = pull(text, times(c, { ends: 'front' }));
  if (front.found && front.rest) {
    const { spec } = front, job = front.rest.replace(/^(?:and |then |i want you to |i'd like you to |you should |have bob |bob should )/i, '');
    if (!LATER.test(job) || (BELONGS.test(job) && !(spec.rec || spec.every)) || TRACKER.test(text)) return null;
    const sure = spec.rec || spec.every || spec.rel?.ms || spec.clock || spec.start;
    const got = cut(job, c, spec);
    if (!sure && !got.spec.clock) return null;
    return laterOne(got.rest, got.spec, c);
  }
  const back = cut(text, c);
  const { spec } = back;
  if (!spec.found || !LATER.test(back.rest) || BELONGS.test(back.rest) || TRACKER.test(text)) return null;
  // At the end of a sentence a time may belong to the thing itself, so only what repeats or counts from now is clear.
  const repeating = (spec.rec && (spec.clock || spec.part)) || spec.every || spec.start;
  const soon = spec.rel?.ms && /^(?:open|launch|close|quit|play|pause|mute|unmute|lock|refresh|reload|shut down|restart|take a screenshot)\b/i.test(back.rest);
  return repeating || soon ? laterOne(back.rest, spec, c) : null;
}

// ------------------------------------------------------- which task is meant ---
const STOP = new Set("the a an my your our that this to for of about at on in and with me i it is one ones task tasks reminder reminders to-do to-dos todo todos timer timers alarm alarms item items please bob's saying called named some every now".split(' '));
const stem = (w) => w.replace(/'s$/, '').replace(/(?:ing|ed|es|s)$/, (e) => (w.length - e.length >= 3 ? '' : e)).replace(/(.)\1$/, '$1').replace(/e$/, '');
const tokens = (s) => (s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'-]*/gu) || []).filter((w) => !STOP.has(w)).map(stem);
const ORDER = { first: 0, top: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, fifth: 4, '5th': 4, last: -1, bottom: -1 };
const KINDS = { reminder: ['reminder'], 'to-do': ['todo'], timer: ['timer'], alarm: ['reminder'], task: null };
// One that is named may be called either: "the milk reminder" has no time, "the dentist to-do" may have one.
const EITHER = ['reminder', 'todo'];
// "This email" is on the screen. "Pause the music" is about what can be heard now.
const ON_SCREEN = /\b(?:this|these|those|here)\b|^that \w/;
const PLAYING = /\b(?:music|songs?|tracks?|album|videos?|movies?|playlists?|podcasts?|radio|sound|audio|spotify|youtube|netflix)\b/;

// Strip just the task noun. A time and a name, if both given, must both fit.
function timeRef(text, c) {
  const body = text.toLowerCase().replace(/^(?:the|my|that|this) /, '').replace(/\b(today|tomorrow|tonight)'s\b/, '$1').replace(rx` ?\\b${NOUN}\\b`, '').trim();
  if (!body) return null;
  const at = pull(body, times(c, { terse: true }));
  const s = at.spec;
  if (s.rec || s.every || s.rel || s.sooner) return null;
  const dated = s.wd !== undefined || s.date || s.md || s.dom;
  const day = dated ? referenceDay(s, c.now) : null;
  if (dated && !day) return null;
  return s.clock || day || s.part ? { ...at, day } : null;
}

function matchingTimes(t, { spec, day }, c) {
  const since = day ? day.getTime() - 1 : t.from;
  // One series can ring at several times. Check each separately, including
  // a later ring when the first one today hasn't happened yet.
  const multi = t.when?.times?.length > 1 && (spec.clock || spec.part);
  return (multi ? t.when.times : [null]).flatMap((minute) => {
    const item = multi ? { ...t, again: 0, when: { ...t.when, times: [minute] } } : t;
    const at = item.on ? c.list.next(item, since) : nextAfter(item.when, Math.max(c.now, since));
    return matchesTime(spec, at, day) ? [{ minute, at }] : [];
  });
}

/**
 * The tasks that "the email one", "it" or "my 3 o'clock reminder" stand for.
 * @param sure how much must fit: 'named' any fitting name will do, 'strict' it must be called a task or named almost in full
 * @returns { ids } one or, for "all my reminders", several; { many } when it is not clear which; or null
 */
const BUT = /^(.+?),? (?:except|but not|but|apart from|other than|save|excluding|bar)(?: for)? (?!if\b|when\b)(.+)$/;
function refer(said, c, sure = 'strict') {
  const r = said.toLowerCase().trim().replace(/^(?:just|only) /, '').replace(/[.,!?]+$/, '');
  const { list, recent = [] } = c;
  const pool = list.open();
  // "All the timers except the rice": without knowing which one is to stay, nothing goes.
  const but = BUT.exec(r), whole = but && /\b(?:timer|alarm|reminder|task|to-?do)s\b|^(?:all|everything|every)\b/.test(but[1]);
  if (whole) {
    const noun = /\b(timer|alarm|reminder|task|to-?do)s?\b/.exec(but[1])?.[1];
    const all = refer(/^(?:all|every)/.test(but[1]) ? but[1] : `all ${but[1]}`, c, sure), stays = but[2].split(/,? and |, /).map((x) => refer(noun ? x.replace(/\bones?$/, '').trim().replace(/^(.+?)$/, (said) => (new RegExp(`\\b${noun}s?\\b`).test(said) ? said : `${said} ${noun}`)) : x, c, 'named') || refer(x, c, 'named'));
    if (!all?.ids || !stays.every((x) => x?.ids?.length)) return null;
    const keep = new Set(stays.flatMap((x) => x.ids)), ids = all.ids.filter((id) => !keep.has(id));
    return ids.length && ids.length < all.ids.length ? { ids, all: true } : null;
  }
  if (/^(?:it|that|this|that one|this one|the last one|them|those)$/.test(r) && recent.length) return { ids: recent };
  if (/^(?:them|it|that|this|that one|this one|those)$/.test(r)) return null;
  if (/^(?:it|that|this) an? (?:task|reminder|to-?do)$/.test(r)) return recent.length ? { ids: recent } : null; // "make that a reminder for 6"
  const said1 = /\b(task|reminder|to-?do|to do|timer|alarm)(s?)\b/.exec(r);
  const noun = said1 && said1[1].replace(/^to ?-?do$/, 'to-do');
  if (!noun && ON_SCREEN.test(r)) return null;
  const kinds = noun && KINDS[noun];
  const fits = (t) => !kinds || (kinds.includes(kindOf(t)) && (noun !== 'alarm' || isAlarm(t)));
  const may = (t) => fits(t) || (noun !== 'alarm' && kinds && kinds !== KINDS.timer && EITHER.includes(kindOf(t)));
  if (/^(?:that|this) (?:task|reminder|to-?do|timer|alarm)$/.test(r) && recent.length) {
    const ids = recent.filter((id) => fits(list.get(id)));
    return ids.length ? { ids } : null;
  }
  const late = /^(?:everything|all|anything)(?: (?:that(?:'s| is)|which is))? (?:over ?due|late|past due)$|^(?:all )?(?:(?:the|my|those) )?(?:over ?due|late) (?:ones|tasks|reminders|things|stuff)$/.test(r);
  if (late || rx`^(?:everything|all(?: of it)?) (?:(?:that's|that is) )?(?:on|in) ${MYLIST}$`.test(r)) {
    const ids = late ? list.overdue().map((x) => x.t.id) : pool.filter((t) => kindOf(t) !== 'timer').map((t) => t.id);
    return ids.length ? { ids, all: true } : null;
  }
  const few = /^(?:the |my )?(first|last|top|bottom) (two|three|four|2|3|4)(?: (?:ones|tasks|reminders|to-?dos|things))?$/.exec(r);
  if (few && (noun || c.looking)) {
    const n = { two: 2, three: 3, four: 4 }[few[2]] || Number(few[2]);
    const some = pool.filter(fits);
    return some.length >= n ? { ids: (/first|top/.test(few[1]) ? some.slice(0, n) : some.slice(-n)).map((t) => t.id), all: true } : null;
  }
  if (/^(?:all|every|everything|each)\b/.test(r)) {
    if (!noun && !(/^(?:everything|all of them|all)$/.test(r) && recent.length)) return null;
    const rest = tokens(r.replace(/^(?:all|everything|every|each)(?: of)?/, ''));
    const ids = pool.filter((t) => (noun ? fits(t) : recent.includes(t.id)) && rest.every((w) => tokens(`${t.title} ${t.prompt}`).includes(w))).map((t) => t.id);
    return ids.length ? { ids, all: true } : null;
  }
  const place = /^(?:the |my )?(first|second|third|fourth|fifth|1st|2nd|3rd|4th|5th|last|top|bottom)(?: (?:one|task|reminder|to-?do|thing))$/.exec(r);
  if (place && (noun || c.looking)) {
    // "The first one" is the one he named first, which goes by the time, and not the one at the top of the list.
    const told = (c.toldOf || []).map((id) => pool.find((x) => x.id === id)).filter(Boolean);
    // "Delete the last reminder" is no wish to lose the milk that was put on the list after it.
    const own = pool.filter(fits);
    const t = (told.length && !(kinds && told.some((x) => !fits(x))) ? told : own).at(ORDER[place[1]]);
    return t ? { ids: [t.id] } : null;
  }
  const at = noun && noun !== 'timer' && timeRef(r, c);
  if (at) {
    const words = tokens(at.rest);
    const slots = {};
    const hits = pool.filter((t) => {
      if (!t.when || !fits(t) || !words.every((w) => tokens(`${t.title} ${t.prompt}`).includes(w))) return false;
      const times = matchingTimes(t, at, c);
      if (times.length && times[0].minute !== null) slots[t.id] = times;
      return times.length;
    });
    if (!hits.length) return null;
    const match = hits.length === 1 ? { ids: [hits[0].id] } : { many: hits.map((t) => t.id) };
    if (Object.keys(slots).length) match.slots = slots;
    if (at.day && hits.some((t) => repeats(t.when))) match.onDay = at.day;
    return match;
  }
  const wanted = tokens(r);
  if (!wanted.length) {
    if (!noun) return null;
    const some = pool.filter(fits);
    const one = some.filter((t) => recent.includes(t.id));
    if (!some.length) return null;
    if (some.length === 1 || said1[2]) return { ids: some.map((t) => t.id), all: some.length > 1 };
    if (one.length === 1 && noun !== 'alarm') return { ids: [one[0].id] };
    return { many: some.map((t) => t.id) };
  }
  const scored = pool
    .filter((t) => !noun || may(t) || noun === 'task')
    .map((t) => {
      const title = tokens(t.title), all = tokens(`${t.title} ${t.prompt}`);
      if (!wanted.every((w) => all.includes(w))) return null;
      return { t, score: title.filter((w) => wanted.includes(w)).length / Math.max(1, title.length) };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score);
  if (scored.length) {
    const best = scored.filter((s) => s.score === scored[0].score);
    if (sure === 'strict' && !noun) {
      const one = c.looking && / ones?$/.test(r); // "the milk one", with the list before them
      if (scored[0].score < (one ? 0.5 : 0.75)) return null;
      // One word may just as well be a thing on the screen: "delete the report".
      if (wanted.length < 2 && !c.looking && !best.some((s) => recent.includes(s.t.id))) return null;
    }
    return best.length > 1 ? { many: best.map((s) => s.t.id) } : { ids: [best[0].t.id] };
  }
  return null;
}

// ------------------------------------------------------------- asking about them ---
const PAST = { bought: 'buy', paid: 'pay', sent: 'send', took: 'take', taken: 'take', got: 'get', made: 'make', wrote: 'write', written: 'write', read: 'read', went: 'go', fed: 'feed', met: 'meet', told: 'tell', brought: 'bring', gave: 'give', given: 'give', rang: 'ring', rung: 'ring', ran: 'run', put: 'put', cut: 'cut', built: 'build', found: 'find', did: 'do', done: 'do', left: 'leave', spoke: 'speak', spoken: 'speak', swept: 'sweep', hung: 'hang', drove: 'drive', ate: 'eat', drank: 'drink' };
/** "Called" to the words it may have been written with: "call". */
const present = (w) => (PAST[w] ? [PAST[w]] : /ied$/.test(w) ? [w.replace(/ied$/, 'y')] : /(.)\1ed$/.test(w) ? [w.slice(0, -3), w.slice(0, -2)] : /ed$/.test(w) ? [w.slice(0, -2), w.slice(0, -1)] : []);

function about(text, c) {
  const t = text.replace(/[?.!]+$/, '');
  const status = /^is (?:my|the) ((?:.+ )?(alarm|reminder)(?: (?:for|to|about) .+?)?) (?:still )?(?:set|on|enabled|active|scheduled)$/i.exec(t);
  if (status) {
    const found = refer(status[1], c, 'named');
    return { act: 'whenIs', kind: status[2].toLowerCase(), ids: found?.ids || found?.many || [], yes: true, care: care.now };
  }
  if (!c.list.items.length) return null;
  // --- "I called Sam": the one that says so is done
  let m = !c.asked && /^(?:ok(?:ay)?,? |so,? )?i(?:'ve| have)? (?:just |already |finally )*([a-z]+) (.+?)(?: (?:already|now|today|this morning|earlier|yesterday|just now))*$/i.exec(t);
  if (m) {
    for (const verb of present(m[1].toLowerCase())) {
      const found = refer(`${verb} ${m[2]}`, c);
      if (found?.ids?.length === 1 && tokens(c.list.get(found.ids[0]).title)[0] === stem(verb)) return { act: 'tick', ids: found.ids, done: true, care: care.certain };
    }
    return null;
  }
  // "What's left?", straight after something was ticked off, or with things that are still to do
  if (/^(?:and |so )?what(?:'s| is| else is| else| have i) (?:still )?left(?: (?:to do|on it|on there|now|then))*$/i.test(t) && !c.busy && c.list.open().some((x) => kindOf(x) === 'todo')) return { act: 'list', kind: '', care: care.now };
  // --- what is late
  if (/^(?:what(?:'s| is| are| have i)?|which|anything|is anything|do i have anything|show me what(?:'s| is)|is there anything|which (?:tasks|reminders) are|what (?:tasks|reminders) are) ?(?:(?:is |still )?(?:over ?due|late|past due|still open|waiting(?: for me)?|outstanding)|missed|(?:did|have) i miss(?:ed)?)(?: (?:tasks|reminders|things|on my list|today))*$|^(?:did i miss|have i missed) (?:any(?:thing)?|a)(?: (?:reminders?|tasks?|things?))?$|^(?:is there |was there )?(?:anything|something) (?:that )?i(?:'ve| have)? (?:forgot(?:ten)?|missed)(?: to do| about)?$|^(?:did|have) i forg[eo]t(?:ten)? (?:anything|something)$|^what (?:did|have) i forg[eo]t(?:ten)?(?: to do)?$|^what (?:reminders?|tasks?) (?:did|have) i miss(?:ed)?$/i.test(t)) return { act: 'overdue', care: care.now };
  if (/^what(?:'s| is) (?:(?:the|my) )?next(?: (?:task|reminder|alarm|to-?do|thing|one|up))?(?: on my (?:list|to-?do list))?$|^(?:when(?:'s| is)|what time is|how long (?:until|till|before|is it until)) my next (?:task|reminder|alarm)$/i.test(t) && (/task|reminder|alarm|to-?do|list/i.test(t) || c.looking)) {
    return { act: 'next', kind: /\b(alarm|reminder)\b/i.exec(t)?.[1].toLowerCase(), care: care.now };
  }
  // --- what is done
  m = /^(?:what|which (?:tasks|things)|how (?:many|much)(?: (?:tasks|things|to-?dos))?)(?: all)? (?:did|have) i (?:finish(?:ed)?|complete[d]?|get done|got done|gotten done|tick(?:ed)? off|check(?:ed)? off|cross(?:ed)? off)(?: (?:so far|on my (?:to-?do )?list))*(?: (today|yesterday|this week|so far))?$/i.exec(t);
  if (m && (c.list.items.some((x) => x.done) || /\b(?:tasks?|list|to-?dos?)\b/i.test(t))) return { act: 'finished', since: (m[1] || 'today').toLowerCase(), care: care.now };
  // --- "when do I need to call Sam?", "did I set a reminder for the dentist?"
  m = /^(?:when|what time)(?:'s| is| are)? (?:my|the) (?:next )?((?:.+ )?(?:reminders?|alarms?|to-?dos?|tasks?)(?: (?:to|for|about) .+)?)(?: (?:set|due|going off)(?: for)?)?$/i.exec(t) || /^(?:when|what time) (?:do i (?:have|need) to|am i supposed to|should i|will you remind me (?:to|about)|are you (?:going to )?remind(?:ing)? me (?:to|about)) (.+)$/i.exec(t);
  if (m) {
    const sayTask = /\b(?:reminders?|alarms?|to-?dos?|tasks?|remind)/i.test(t), found = refer(m[1], c, 'named');
    // "When is my alarm": the same answer as to "is my alarm set".
    if (/^alarms?$/i.test(m[1])) return { act: 'list', kind: 'alarm', care: care.now };
    return found || sayTask ? { act: 'whenIs', kind: /\balarms?\b/i.test(m[1]) ? 'alarm' : 'reminder', ids: found?.ids || found?.many || [], care: care.now } : null;
  }
  m = /^(?:did i (?:set|make|add|have)|do i (?:already )?have|is there|have i (?:set|got|made)|have you got|did you (?:set|save|add)|are you (?:going to )?remind(?:ing)? me) ?(?:(?:a|an|any|my|the) (?:reminders?|alarms?|tasks?|to-?dos?) )?(?:set )?(?:to|for|about|of) (?:my |the )?(.+)$/i.exec(t);
  if (m && /remind|alarm|task|to-?do/i.test(t) && !rxi`^${WHICH}$`.test(m[1])) {
    const kind = /\b(alarm|reminder|task|to-?do)s?\b/i.exec(t.slice(0, -m[1].length))?.[1].toLowerCase() || 'reminder';
    const found = refer(`${kind} ${m[1]}`, c, 'named');
    return { act: 'whenIs', kind, ids: found?.ids || found?.many || [], yes: true, care: care.now };
  }
  return null;
}

// ------------------------------------------------------------------ managing ---
const FROM_LIST = `(?: (?:off|from|off of|on|in) ${MYLIST})`;

/** A skip ends just before the next permitted instant. Local midnights
 * may be 23 or 25 hours apart. A bare "until Friday" includes Friday again. */
function skipWindow(how, c) {
  const d = new Date(c.now), start = (more, h = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + more, h).getTime();
  if (how === 'today') return { at: start(1) - 1 };
  if (how === 'tonight') return { at: start(1) - 1, skipFrom: start(0, 17) };
  if (how === 'tomorrow') return { at: start(2) - 1, skipFrom: start(1) };
  if (how === 'this week') return { at: start(1 + (7 - d.getDay()) % 7) - 1 };
  const till = /^(?:un)?till? (.+)$/.exec(how);
  if (till) {
    const back = readWhen(till[1], times(c));
    if (repeats(back.when)) return null;
    const at = nextAfter(back.when, c.now);
    if (!at) return null;
    return { at: (back.guessed ? new Date(at).setHours(0, 0, 0, 0) : at) - 1 };
  }
  const span = /^for (?:the next )?(.+)$/.exec(how);
  if (span) {
    const long = readSpan(span[1]);
    return long?.days ? { at: start(long.days) - 1 } : null;
  }
  return {}; // "skip the next one" depends on which one they choose
}

/** "Only on weekdays", "every day, but Sunday no" straight after an alarm: written out, since they leave out what it is about. */
function onThat(t, c) {
  const one = c.recent?.length === 1 && c.list.get(c.recent[0]);
  if (!one || kindOf(one) === 'timer') return t;
  const s = t.replace(/[.!?]+$/, ''), days = /^(?:(?:but|and|so) )?(?:only|just) (?:on |for )?(weekdays|weekends)(?: please)?$/i.exec(s)?.[1];
  if (days) return `make it ${days} only`;
  const but = /^(?:(?:it|this|that)(?: is|['’]s) |is )?(?:for )?every ?day,? (?:but|only) (?:not )?(?:on )?(\w+day)s?(?: (?:no|not))?$/i.exec(s)?.[1];
  return but ? `make it every day except ${but}` : t;
}

function manage(text, c) {
  const t = onThat(text.replace(/\s+/g, ' '), c);
  const act = (name, ref, extra = {}, sure) => {
    const found = refer(ref, c, sure);
    if (found?.onDay && (name === 'remove' || (name === 'turn' && !extra.on))) {
      const day = found.onDay;
      return { act: 'notNow', ...found, single: name, skipFrom: day.getTime(), at: new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime() - 1, care: care.certain };
    }
    if (!found) {
      const noun = /\b(alarm|reminder)s?\b/i.exec(ref)?.[1].toLowerCase();
      // A wrong hour isn't a fuzzy title match for the model to guess at.
      if (noun && timeRef(ref, c) && c.list.open().some((t) => kindOf(t) === 'reminder' && (noun !== 'alarm' || isAlarm(t)))) {
        return { act: 'noTimer', what: noun, mismatch: true, care: care.now };
      }
    }
    return found && { act: name, ...found, ...extra, care: care.certain };
  };
  let m;

  if (rxi`^(?:clear|delete|remove|get rid of|clean up|hide)(?: up| out| away| all| my| the| of)* ?(?:finished|completed|complete|done|old|ticked(?: off)?|checked(?: off)?|crossed[- ]off)(?: (?:${NOUN}|items?|ones|things))?(?:${FROM_LIST})?$`.test(t) && (new RegExp(NOUN, 'i').test(t) || /list$/i.test(t) || c.looking || c.recent?.some((id) => c.list.get(id).done))) return { act: 'clearDone', care: care.now };
  if (rxi`^(?:clear|empty|wipe)(?: all| out)?(?: of)? (?:${MYLIST})$|^(?:delete|remove|clear) everything (?:on|in|from) (?:${MYLIST})$`.test(t)) return act('remove', 'all my tasks');
  // Said plainly it is about the tasks; a bare "undo" may be meant for the letter they are writing.
  if (c.undo && rxi`^(?:undo (?:the |that |my )?(?:last )?(?:delete|deletion|deleting|clearing)|(?:bring|put|get) (?:back )?(?:(?:all )?(?:of )?(?:the|my|that|those) )(?:\\w+ ){0,3}?${NOUN}(?: back)?|(?:restore|undelete|recover) .*\\b${NOUN})$`.test(t)) return { act: 'undo', gone: true, care: care.now };
  if (c.undo && c.undo !== 'said' && /^undo(?: that| it| this| the last (?:one|change|thing)| (?:that|the|this|my)(?: last)? (?:reminder|task|to-?do|alarm|timer))?$/i.test(t)) return { act: 'undo', care: care.now };
  if (c.undo === 'gone' && /^(?:(?:bring|put|get|take) (?:it|that|them|those) back|bring back (?:it|that|them|those)|restore (?:it|that|them|those))$/i.test(t)) return { act: 'undo', care: care.now };

  // --- finished
  m = /^(?:mark|set|check|tick|cross|strike)(?: off)? (.+?)(?: off)?(?: as| to| is)? (?:not done|undone|unfinished|incomplete|not finished|open again)$/i.exec(t) || /^(?:uncheck|untick|un-tick) (.+)$/i.exec(t);
  if (m) {
    const done = c.list.items.filter((x) => x.done && tokens(m[1]).every((w) => tokens(x.title).includes(w)));
    return done.length === 1 || (done.length && !tokens(m[1]).length) ? { act: 'tick', ids: [done[0].id], done: false, care: care.certain } : null;
  }
  const told = /^i(?:'ve| have)? (?:already |just |now )?(?:done|did|finished|completed|got|sorted|taken care of) (.+?),? (?:so |and )?(?:please |you can )?(?:tick|cross|check|take) (?:those|them|it|that|both|these)(?: two| both)? off(?: then)?$/i.exec(t); // "I've done the plants, so tick that off"
  m = told || /^(?:mark|set|check|tick|cross|put) (?:off )?(.+?)(?: off)?(?: as| to| is)? (?:done|complete|completed|finished)$/i.exec(t)
    || rxi`^(?:tick|check|cross|strike|scratch) (?:off (.+?)|(.+?) off)(?:${FROM_LIST}|(?: ${MYLIST}))?$`.exec(t)
    || /^(.+?) (?:is|are) (?:done|finished|complete|completed|taken care of)(?: now)?$/i.exec(t)
    || /^i(?:'ve| have)? (?:already |just )?(?:done|did|finished|completed|took care of|taken care of) (.+)$/i.exec(t)
    || /^(?:complete|finish) (.+ (?:task|to-?do|reminder))$/i.exec(t);
  if (m) {
    const ref = (m[1] || m[2]).replace(rxi`${FROM_LIST}$`, '');
    const weak = /^(?:.+ (?:is|are) |i\b)/i.test(t);
    const whole = act('tick', ref, { done: true }, weak && !told ? 'strict' : 'named');
    // "Tick off the plants and the gym": two of them, when there is one of each.
    const each = !whole && /,| and /.test(ref) && ref.split(/,? and |, /).map((r) => refer(r, c, weak && !told ? 'strict' : 'named'));
    return each && each.every((x) => x?.ids?.length === 1) ? { act: 'tick', ids: [...new Set(each.flatMap((x) => x.ids))], all: true, done: true, care: care.certain } : whole;
  }

  // --- another name
  const called = /^(?:call|name) (?:it|that|this)\b/i.test(t) && named(t);
  if (called?.off) return act('remove', 'it');
  m = /^(?:rename|retitle|relabel) (.+?) (?:to|as|into) (.+)$/i.exec(t) || (called?.title ? ['', 'it', called.title] : null) || /^change (?:the )?(?:name|title) of (.+?) to (.+)$/i.exec(t) || (/^change (?:its|the) (?:name|title) to (.+)$/i.exec(t) || []).flatMap((x, i) => (i ? ['it', x] : [x]));
  if (m?.length) return act('rename', m[1], { title: titleOf(m[2]) });

  // --- a kind of its own: Bob does it, or only reminds
  if (c.recent?.length === 1) {
    if (/^(?:no,? )?(?:just|only) remind me(?: (?:of|about) it)?(?: instead)?$|^(?:make|turn) (?:it|that) (?:into )?(?:just )?a reminder(?: instead)?$/i.test(t)) return { act: 'kind', ids: c.recent, job: false, care: care.certain };
    if (/^(?:no,? )?(?:you (?:should )?do (?:it|that)(?: for me)?|do (?:it|that) for me|(?:i want |i'd like )?you to do (?:it|that)|do it yourself)(?: instead)?$/i.test(text) || (/for me/i.test(text) && /^do it$/i.test(t))) return { act: 'kind', ids: c.recent, job: true, care: care.certain };
  }

  // --- not this time: something that repeats stays quiet for a while
  // "Skip tomorrow's standup reminder", "turn off my alarm for tomorrow"
  const once = /^(?:skip|cancel|drop|leave out|turn off|switch off) (?:my )?(today|tomorrow|tonight)'s (.+)$/i.exec(t) || (/^(?:turn|switch) off (.+?) (?:for |just for |only for )(today|tomorrow|tonight|this week)$/i.exec(t) || []).flatMap((x, i, a) => (i ? [a[3 - i]] : [x]));
  // "Cancel the standup reminder for tomorrow"
  const day = /^(?:cancel|drop|delete|skip) (?:my |the )?(.+? (?:reminder|alarm)) (?:for |just for |only for |just )?(today|tomorrow|tonight|this week)$/i.exec(t);
  if (day && !once.length) once.push('', day[2], day[1]);
  // "Not tomorrow", "turn it off for tomorrow", "tomorrow is a free day, so tomorrow also no": of the one of just now.
  const off = c.recent?.length === 1 && repeats(c.list.get(c.recent[0]).when) && (/^(?:(?:but|and|just|only) )*(?:not|skip|leave out|(?:turn|switch) (?:it|that) off(?: just| only)? for)(?: for)? (tomorrow|today|tonight)(?: (?:though|either|please))?[.!]*$/i.exec(t) || /^(?:tomorrow (?:is|i have|i['’]ve) .{2,40}?,? so )?(?:not |no )?(tomorrow|today|tonight)(?: (?:also|too))? (?:no|not)[.!]*$/i.exec(t))?.[1];
  const quiet = off && skipWindow(off.toLowerCase(), c);
  if (quiet?.at > c.now) return { act: 'notNow', ids: c.recent, ...quiet, single: 'turn', care: care.certain };
  m = /^(?:skip|leave out|(?:don'?t|do not|stop) remind(?:ing)? me (?:to|about|of)|(?:pause|mute|silence|no)) (.+?),? (?:for )?(today|tonight|tomorrow|this week|this time|(?:the |just the )?next (?:one|time)|once|until .+|till .+|for (?:the next )?.+ (?:days?|weeks?))$/i.exec(once.length ? `skip ${once[2]} ${once[1]}` : t);
  if (m) {
    const dated = /^(today|tonight|tomorrow)$/i.test(m[2]) && refer(`${m[1]} ${m[2]}`, c, 'named');
    const found = dated || refer(m[1], c, 'named');
    if (found && (found.ids || found.many).some((id) => repeats(c.list.get(id).when))) {
      const window = skipWindow(m[2].toLowerCase(), c);
      if (!window) return null;
      if (window.at <= c.now) return { act: 'past', care: care.now };
      return { act: 'notNow', ...found, ...window, single: /^(?:cancel|drop|delete)/i.test(t) ? 'remove' : 'turn', care: care.certain };
    }
  }
  m = /^(?:don'?t|stop|do not) remind(?:ing)? me (?:to |about |of )?(.+?)(?: any ?more| again)?$/i.exec(t);
  if (m) return act('turn', m[1], { on: false }, 'named');
  // "Remind me about Sam at 4 instead"
  m = /^remind me (?:to |about |of )?(.+) instead$/i.exec(t);
  if (m) {
    const at = pull(m[1], times(c)), found = at.found && at.rest && refer(at.rest.replace(/^(?:to|about|of) /i, ''), c, 'named');
    if (found) return { act: 'when', ...found, spec: at.spec, care: care.certain };
  }

  // --- on and off
  const task = rxi`\\b${NOUN}\\b`.test(t);
  m = /^(?:turn|switch) (on|off) (.+?)(?: again)?$/i.exec(t) || (/^(?:turn|switch) (.+?) (?:back )?(on|off)(?: again)?$/i.exec(t) || []).flatMap((x, i) => (i === 2 ? [] : i === 1 ? [/off$|off again$/i.test(t) ? 'off' : 'on', x] : [x]));
  if (m?.length) return !task && PLAYING.test(m[2].toLowerCase()) ? null : act('turn', m[2], { on: /on/i.test(m[1]) });
  m = /^put (.+) on (?:hold|pause)$/i.exec(t);
  if (m) return act('turn', m[1], { on: false });
  m = /^(disable|enable|pause|resume|unpause|continue|activate|deactivate|suspend|start|stop|restart) (.+?)(?: again)?$/i.exec(t);
  if (m && (task || !PLAYING.test(m[2].toLowerCase()))) {
    const on = /^(?:enable|resume|unpause|continue|activate|start|restart)$/i.test(m[1]);
    const found = refer(m[2], c);
    if (!on && found?.onDay) return act('turn', m[2], { on });
    if (found?.ids && /^(?:start|restart|stop|continue)$/i.test(m[1])) {
      // "Start the email check" runs it, "stop the timer" ends it.
      const timers = found.ids.every((id) => kindOf(c.list.get(id)) === 'timer');
      if (timers && /^restart$/i.test(m[1])) return { act: 'again', ...found, care: care.certain };
      if (timers && !/^stop$/i.test(m[1]) && found.ids.every((id) => c.list.get(id).on)) return null; // it runs already, so another one is meant
      if (timers) return { act: /^stop$/i.test(m[1]) ? 'remove' : 'turn', ...found, on: true, care: care.certain };
      if (/^stop$/i.test(m[1])) return { act: 'turn', ...found, on: false, care: care.certain };
    } else if (found) return { act: 'turn', ...found, on, care: care.certain };
    const doing = /^stop$/i.test(m[1]) && /^(?:remind\w+ me (?:to |about |of )?)?(\w+ing .+|.+)$/i.exec(m[2]);
    if (doing && /^\w+ing /i.test(m[2])) return act('turn', doing[1], { on: false });
  }

  // --- gone
  m = rxi`^(?:delete|remove|cancel|erase|get rid of|drop|scrap|trash|take|cross|clear|kill|strike|never ?mind(?: about)?(?= .*\\b(?:timer|reminder|alarm)$)) (.+?)(${FROM_LIST})?$`.exec(t);
  if (m && /^(?:everything|all|anything).* (?:over ?due|late|past due)$/i.test(m[1]) && !c.list.overdue().length) return { act: 'overdue', care: care.now };
  if (m && (m[2] || !/^(?:take|cross|strike)/i.test(t))) return act('remove', m[1], {}, m[2] ? 'named' : 'strict');

  // --- longer, sooner, another time
  m = c.recent?.length === 1 && kindOf(c.list.get(c.recent[0])) === 'timer' && /^(?:(?:and|give (?:me|it)|just|add|make (?:it|that)) )*(?:another (.+)|(.+?) (?:more|extra) (\w+))$/i.exec(t);
  const extra = m && readSpan(m[1] || `${m[2]} ${m[3]}`);
  if (extra?.ms) return { act: 'shift', ids: c.recent, ms: extra.ms, care: care.certain };
  m = /^(?:add|give me|put) (?:another )?(.+?) (?:to|on|onto) (?:the |my )?((?:.+ )?timer)$/i.exec(t);
  const span = m && readSpan(m[1].replace(/ more\b/, ''));
  if (span?.ms) return act('shift', m[2], { ms: span.ms });
  // "Push that back a bit"
  if (c.recent?.length === 1 && /^(?:push|move|put) (?:it|that|this) (?:back|out)?(?: ?(?:just )?a (?:bit|little|little bit|while))$/i.test(t)) return { act: 'shift', ids: c.recent, ms: (/while/.test(t) ? 60 : 15) * MINUTE, care: care.certain };
  m = /^(move|push|shift|delay|postpone|bring|make|put|do|set|snooze) (.+?)(?: (back|forward|up|out))?(?: by| for)? (?:another )?((?:an?|\d+|[a-z]+(?:[- ][a-z]+)?|half an|a couple of|an hour and a half)(?: and a half)? ?(?:seconds?|minutes?|mins?|hours?|days?|weeks?)?)(?: (later|earlier|back|forward|sooner))?$/i.exec(t);
  if (m && (m[3] || m[5] || /^(?:delay|postpone|snooze)$/i.test(m[1]) || / by /i.test(t))) {
    const s = readSpan(m[4]);
    const ms = s?.ms || (s?.days ? s.days * 86400e3 : 0);
    const sooner = /earlier|sooner/i.test(m[5] || '') || (/^bring$/i.test(m[1]) && /forward/i.test(`${m[3]}${m[5]}`)) || /^up$/i.test(m[3] || '');
    if (ms) return act('shift', m[2], { ms: sooner ? -ms : ms });
  }
  m = /^(?:move|change|reschedule|push|shift|set|switch|update|make|put|delay|postpone|snooze|bring|have|do|run) (.+)$/i.exec(t);
  if (m) {
    const later = /^(?:snooze|push|delay|postpone|move)/i.test(t);
    const body = m[1].replace(/ one(?= (?:every|each) )/i, '').replace(/ (?:until|till) (?=\S+(?: \S+){0,3}$)/i, (x) => (later ? ' to ' : x)).replace(/ instead(?: of .+)?$| from now on$/i, '').replace(/^the time (?:of|for) /i, '').replace(/^the time\b/i, 'it').replace(/^(?:it|that) (?:so (?:that )?it )?(?:repeats?|runs?|happens?|goes off|be) /i, 'it ');
    // "Make it 15" of a timer is its length. Three in the afternoon is not what they mean.
    const it = /^(?:it|that|the timer) (?:to |for |last )?(\d{1,3}|[a-z-]+)(?: (minutes?|mins?|seconds?|hours?))?$/i.exec(body);
    const long = it && c.recent?.length === 1 && kindOf(c.list.get(c.recent[0])) === 'timer' && readSpan(`${it[1]} ${it[2] || 'minutes'}`);
    if (long?.ms) return { act: 'when', ids: c.recent, ready: { type: 'timer', ms: long.ms, ends: c.now + long.ms, left: null }, care: care.certain };
    const at = pull(body, times(c, { ends: 'back', terse: true, loose: true }));
    const ref = at.rest.replace(/(?: (?:to|for|until|till|on|at|by|be|into|repeat|run|happen|go off|from|only|just|out to|back to|over to))+$/i, '').trim();
    if (at.found && ref) {
      const found = refer(ref, c, (at.spec.rec || at.spec.every) && !/^(?:do|have|run|set)$/i.test(t.split(' ')[0]) ? 'named' : 'strict');
      if (found) return { act: 'when', ...found, spec: at.spec, care: care.certain };
    }
  }

  // --- right now
  m = /^(?:run|do|start|execute|trigger|launch|perform|begin|go ahead with) (.+?)(?: (?:now|right now|right away|again|immediately|once|already))*$/i.exec(t);
  if (m) {
    const found = refer(m[1], c);
    if (found?.ids?.length === 1 && c.list.get(found.ids[0]).prompt) return { act: 'run', ...found, care: care.certain };
  }
  return null;
}

// -------------------------------------------------------- showing and hiding ---
const WHICH = '((?:on |for )?(?:this |next )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|weekend)|next week|this (?:morning|afternoon|evening)|today|tonight|tomorrow|now|right now|this week|at the moment)';

function panel(text, c) {
  const t = text.toLowerCase().replace(/[?.!]+$/, '');
  const any = c.list.open().length > 0;
  const kind = /\btimers?\b/.test(t) ? 'timer' : /\breminders?\b/.test(t) ? 'reminder' : /\balarms?\b/.test(t) ? 'alarm' : '';
  const day = /\b(?:today|tomorrow|(?:this |next )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|weekend)|next week|tonight|this (?:week|morning|afternoon|evening))\b/.exec(t)?.[0] || '';
  if (rx`^(?:do i have |is there |have i got )?anything due(?: (?:on |for )?${WHICH})?$|^what(?:'s| is) due(?: ${WHICH})?$`.test(t)) return any ? { act: 'list', kind: '', day: day || 'today', care: care.now } : null;
  const show = { act: 'list', kind, day, care: care.now };
  if (/^(?:open|show(?: me)?|bring up|pull up|display|toggle|go to) (?:(?:all )?(?:my|your|bob's|the) )?(?:tasks?|to-?do|to do|reminders?) ?(?:panel|window|pop-?up|menu)$/.test(t)) return { act: 'open', care: care.now };
  if (/^(?:open|show(?: me)?|bring up|pull up|display) (?:(?:all )?(?:my|your|bob's|all my) )?(?:tasks|to-?dos|to-?do list|task list|reminders|scheduled tasks|timers|alarms)$/.test(t)) return any ? show : { act: 'open', care: care.now };
  if (rx`^(?:what(?:'s| is| are)(?: (?:still |all )?left)?|read(?: me| out)?|tell me|list|check|go (?:over|through)|show(?: me)?|open|see|view|let me see)(?: me| out)?(?: what(?:'s| is))?(?: all)?(?: on| in| of)? (?:all )?(?:my|your|bob's) (?:open |current |active |remaining |upcoming |scheduled )?(?:to-?dos?(?: list)?|to do list|tasks?(?: list)?|reminders?(?: list)?|list|timers|alarms)(?: (?:look like))?(?: for)?(?: ${WHICH})?$`.test(t)) return show;
  if (rx`^(?:what|which|how many) (?:open |other )?(?:tasks|to-?dos|reminders|timers|alarms|things(?= .*list))(?: do i (?:still )?have| have i got| are there| are left| are on| did i set)?(?: (?:set|scheduled|left|open|coming up|running|on|on my list|to do))?(?: for)?(?: ${WHICH})?$`.test(t) || rx`^(?:do i have|have i got|are there|is there)(?: any| an?)? (?:open |other )?(?:tasks?|to-?dos?|reminders?|timers?|alarms?)(?: (?:set|scheduled|left|open|coming up|running|on my list|to do))?(?: for)?(?: ${WHICH})?$`.test(t)) return show;
  if (rx`^(?:is there |do i have )?(?:anything|something)(?: left)? (?:on|in) (?:${MYLIST})(?: (?:for )?${WHICH})?$`.test(t)) return show;
  if (any && rx`^(?:what (?:do|did) i (?:still )?(?:have|need) to (?:do|get done)|what do i still have to do|what(?:'s| is) (?:still )?left (?:to do|for me)|what(?:'s| is) still to do|what am i supposed to do|what tasks are due|what(?:'s| is) next to do)(?: ${WHICH})?$`.test(t)) return show;
  if (rx`^(?:close|hide|shut|dismiss|put away|get rid of|minimi[sz]e) (?:${MINE} )?(?:tasks?|to-?dos?|to do|reminders?|list)(?: (?:panel|list|window|pop-?up|menu))?$`.test(t)) return c.open ? { act: 'close', care: care.now } : null;
  if (/^(?:pin|keep) (?:(?:the|my|your) )?(?:tasks?|to-?dos?|task list|to-?do list|reminders)(?: (?:panel|list|window))?(?: open| there| on (?:the|my) screen)?$/.test(t)) return { act: 'pin', on: true, care: care.now };
  if (/^unpin (?:(?:the|my|your) )?(?:tasks?|to-?dos?|task list|to-?do list)(?: (?:panel|list|window))?$/.test(t)) return { act: 'pin', on: false, care: care.now };
  // A list with no reminder on it has none to cancel, and saying so takes no model either.
  const none = !c.busy && !c.ringing.length && /^(?:cancel|delete|remove|clear|erase|drop|stop|turn off|switch off|get rid of) (?:all (?:of )?)?(?:(?:the|my|that|those|every) )?(?:[\w'-]+ ){0,3}(reminder|alarm)s?(?: (?:to|about|for|at) .+)?$/.exec(t);
  if (none && !c.list.open().some((x) => kindOf(x) !== 'timer')) return { act: 'noTimer', what: none[1], care: care.now };
  // Nothing is running, and saying so takes no model and no look at the screen.
  if (!c.busy && !c.list.open().some((x) => kindOf(x) === 'timer') && !c.ringing.length && (/^(?:cancel|stop|pause|end|kill|turn off|switch off|resume|unpause|restart|reset|delete|remove|clear|never ?mind) (?:(?:the|my|that|all(?: of)?(?: the| my)?|every) (?:[\w'-]+ ){0,3}timers?|timers)$/.test(t) || /^(?:how much longer(?: (?:is )?left)?(?: (?:on|for) (?:the|my) timer)?|how (?:much time|long|much|many minutes)(?: is| do i have| have i got|'s)?(?: left| remaining| to go)? (?:(?:left|remaining) )?(?:on|in|for) (?:the|my) timer|how long (?:till|until|before) (?:the|my) timer (?:goes off|ends|is (?:up|done))|is (?:the|my) timer (?:still )?(?:running|on|going)(?: still)?|(?:check|how's) (?:the|my) timer)$/.test(t))) return { act: 'noTimer', care: care.now };
  if (c.list.open().some((x) => kindOf(x) === 'timer') && /^(?:how (?:much time|long|much|many minutes)(?: is| do i have| have i got|'s)?(?: left| remaining| to go)?(?: (?:is )?(?:left|remaining))?(?: (?:on|in|for|with) (?:the|my) (?:.+ )?timer)?|(?:check|how's|how is) (?:the|my) (?:.+ )?timer(?: doing)?|is (?:the|my) (?:.+ )?timer (?:still )?(?:running|on|going)(?: still)?|how long (?:till|until|before) (?:the|my) (?:.+ )?timer (?:goes off|ends|is (?:up|done))|(?:what|which|how many|any) timers(?: (?:are|do i have|have i got|is))?(?: (?:there|still|now|currently))*(?: (?:running|going|on|set|active|ticking|left))?(?: (?:right now|now|at the moment|still))?|(?:are|is) (?:there )?(?:any|my|the) timers? (?:still )?(?:running|going|on|set)|how long (?:is|are|do) (?:they|each|all of them|the timers|my timers)(?: (?:all|each|still))?(?: (?:left|got|have))*|what's (?:left )?on (?:the|my) timer|time left)$/.test(t)) return { act: 'left', care: care.now };
  return null;
}

// ---------------------------------------------------------- when Bob has asked ---
const AGAIN = /^(?:snooze|remind me (?:again|later)|later|not now|ask me (?:again|later)|give me)(?: it| that)?(?: for)?(?: (.+?))?(?: more)?$/;

/** Something is ringing, or about to start. */
function goingOff(text, c) {
  const t = text.toLowerCase().replace(/[?.!]+$/, '').replace(/\b(\w+) (?:more|extra) (minutes?|mins?|hours?)$/, '$1 $2 more');
  if (c.ringing?.length) {
    // "Okay" and "later" only count straight after it rang, and never when Bob has asked something: then they are the answer to that.
    const heard = c.asked ? [] : c.heard || [];
    const kind = /\b(alarm|timer|reminder)\b/.exec(t)?.[1];
    const ids = kind ? c.ringing.filter((id) => {
      const item = c.list.get(id);
      if (!item) return false;
      if (kind === 'alarm') return isAlarm(item) || (c.ringing.length === 1 && kindOf(item) === 'reminder');
      return kindOf(item) === kind && !isAlarm(item);
    }) : c.heard?.length ? c.heard : c.ringing;
    const target = kind && ids.length > 1 ? { many: ids } : { ids };
    if (/^(?:(?:turn|switch) (?:the|my) (?:alarm|timer) off|(?:turn off|switch off|stop|silence|dismiss) (?:(?:the|my|that) )?(?:alarm|timer|reminder|ringing|beeping)|dismiss(?: it| that)?)(?:,? (?:bob|thanks|now))*$/.test(t)) return ids.length ? { act: 'dismiss', ...target, care: care.now } : null;
    if (heard.length && /^(?:done|did it|i did(?: it)?|i'?m (?:on it|doing it|awake|up)|on it|ok(?:ay)?|got it|thanks|thank you|all done|finished|will do|alright|yes|yep|yeah|(?:turn|switch) (?:it|that) off)(?:,? (?:bob|thanks|thank you|now))*$/.test(t)) return { act: 'dismiss', ids: heard, care: care.now };
    const m = (heard.length || /^(?:snooze|remind me again)\b/.test(t)) && AGAIN.exec(t.replace(/^snooze (?:the |my |that )?(?:alarm|timer|reminder)\b/, 'snooze'));
    if (m) {
      if (!ids.length) return null;
      if (!m[1]) return { act: 'snooze', ...target, ms: 10 * MINUTE, care: care.now };
      const span = readSpan(m[1].replace(/^in /, ''));
      const at = span?.ms ? { ms: span.ms } : readWhen(m[1].replace(/^(?:until|till) /, ''), times(c));
      if (at.ms || (at.when && !repeats(at.when))) return { act: 'snooze', ...target, ...at, care: care.certain };
      if (/^snooze\b/.test(t)) return { act: 'noTimer', what: 'snoozeTime', care: care.now };
    }
    if (heard.length) {
      if (/^i(?:'ve| have)? (?:just |already )*(?:did|have|done|called|rang|phoned|sent|paid|took|taken|bought|finished|e-?mailed|texted|told|asked|made|fed|put|been|eaten|ate|left)(?: (?:it|him|her|them|that|those|there|already|just now|out))*$/.test(t)) return { act: 'dismiss', ids: heard, care: care.now };
      // "Tomorrow", "in an hour", "when I'm back", "ten more minutes": said to what has just rung.
      const more = /^(?:(?:just |another |give me )*)(.+?)(?: more)?$/.exec(t.replace(/^(?:ok(?:ay)?|no|yeah)[ ,]+/, '').replace(/^(?:remind|ask|tell|ping|try) me (?:again )?/, ''));
      const span = more && /\bmore\b|\banother\b|^give me/.test(t) && readSpan(/^\d+$|^(?:an?|half)\b/.test(more[1]) || /[a-z]+ [a-z]+/.test(more[1]) ? more[1] : `${more[1]} minutes`);
      const at = span?.ms ? { ms: span.ms } : more && readWhen(more[1], times(c));
      if (at?.ms || (at?.when && !repeats(at.when) && at.when.type !== 'timer')) return { act: 'snooze', ids: heard, ...at, care: care.certain };
    }
  }
  if (c.soon) {
    // A "no" stops it whatever else was asked; a "yes" may have been meant for that.
    if (/^(?:skip(?: it| that| this(?: one| time)?)?|not now|no(?: thanks)?|don'?t(?: do (?:it|that))?|not today|leave it|cancel the task)$/.test(t)) return { act: 'skip', ids: [c.soon], care: care.now };
    if (/^(?:start now|go for it|go(?: ahead)?|start(?: it)?|do it|yes|now|ok(?:ay)?|sure|yes please)$/.test(t)) return c.asked && t !== 'start now' ? null : { act: 'now', ids: [c.soon], care: care.now };
    const m = /^(?:later|(?:do|start|try) it (?:later|again)|remind me|ask me again|give me|wait)(?: (.+?))?(?: more)?$/.exec(t);
    if (m) {
      const span = m[1] ? readSpan(m[1].replace(/^in /, '')) : { ms: 30 * MINUTE };
      if (span?.ms) return { act: 'putOff', ids: [c.soon], ms: span.ms, care: care.now };
    }
  }
  return null;
}

const YES = /^(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|yes please|go ahead|do (?:it|them|that)|run (?:it|them)|go for it|(?:delete|remove|clear) (?:it|them|all of them|them all|all|everything)|that'?s (?:ok(?:ay)?|fine|right))(?: now)?$/i;
const NO = /^(?:no|nope|nah|no thanks|skip (?:it|them)|not now|leave (?:it|them)|don'?t|never)$/i;

/** The answer to a question Bob has just asked about a task. */
function answering(text, c) {
  const p = c.pending;
  if (!p) return null;
  const theirs = c.asked && !(c.askedAt <= p.at); // Bob has asked something else since, and a yes is for that
  if (theirs && (YES.test(text) || NO.test(text))) return null;
  if (p.ask === 'title') {
    if (/^(?:nothing|no|forget it|never ?mind)$/i.test(text)) return { act: 'drop', care: care.now };
    const whole = create(text, c) || remind(text, c) || timer(text, c);
    if (whole?.act === 'add') return whole;
    const t = text.replace(/^(?:to|that|it's|it is|about|call it) /i, '');
    const got = cut(t, c);
    const job = p.noun === 'task' && forBob(got.rest);
    const a = made(got.rest, got.spec, c, { job, ask: p.noun === 'reminder' && !p.when });
    if (a?.act === 'add' && p.when && !got.spec.found) Object.assign(a.tasks[0], { when: p.when }), (a.ask = '');
    return a;
  }
  if (p.ask === 'span') {
    const span = readSpan(text.toLowerCase().replace(/^(?:for|make it|about) /, '')) || spanIn(text);
    return span?.ms ? { act: 'add', tasks: [{ title: 'Timer', prompt: '', when: { type: 'timer', ms: span.ms, ends: c.now + span.ms, left: null } }], care: care.certain } : null;
  }
  if (p.ask === 'day') {
    const ref = timeRef(text, c);
    return ref?.day && !ref.rest && !ref.spec.clock ? { act: 'list', kind: p.kind, day: dayKey(ref.day), care: care.now } : null;
  }
  if (p.ask === 'which' || p.ask === 'slot') {
    const found = p.ids.map((id) => c.list.get(id)).filter(Boolean);
    if (!found.length) return null;
    const place = /^(?:the )?(first|second|third|last)(?: one)?$/i.exec(text);
    const choice = text.toLowerCase().replace(/^the /, '').replace(/ one$/, '');
    const half = /^(?:a\.? ?m\.?|morning)$/.test(choice) ? 'am' : /^(?:p\.? ?m\.?|afternoon|evening|night)$/.test(choice) ? 'pm' : null;
    const at = timeRef(choice, c);
    if (p.ask === 'slot') {
      const [id] = p.ids, times = p.intent.slots[id];
      const choices = place ? [times.at(ORDER[place[1].toLowerCase()])] : times.filter((x) => half
        ? (x.minute < 720) === (half === 'am')
        : at && !tokens(at.rest).length && matchesTime(at.spec, x.at, at.day));
      return choices.length === 1 && choices[0] ? { ...p.intent, slots: { [id]: choices } } : null;
    }
    if (/^(?:both|all|all of them|both of them)$/i.test(text)) return { ...p.intent, ids: found.map((t) => t.id), many: undefined };
    const one = place ? found.at(ORDER[place[1].toLowerCase()]) : found.filter((t) => {
      if (half) {
        const next = t.on ? c.list.next(t) : nextAfter(t.when, c.now);
        return next !== null && (new Date(next).getHours() < 12) === (half === 'am');
      }
      if (at) return !tokens(at.rest).length && matchingTimes(t, at, c).length;
      return tokens(text).length && tokens(text).every((w) => tokens(t.title).includes(w));
    });
    const t = Array.isArray(one) ? (one.length === 1 ? one[0] : null) : one;
    if (t) return { ...p.intent, ids: [t.id], many: undefined };
    // "The weekday one", "the earlier one", "not the dentist"
    const r = answersTo({ question: '', many: true, options: found.map((x) => ({ id: x.id, label: x.title, words: [x.when ? whenText(x.when) : '', rhythm(x.when)], time: (x.on ? c.list.next(x) : null) ?? undefined })) }).read(text);
    if (r?.none) return { act: 'drop', care: care.now };
    return r?.pick && r.how !== 'yes' ? { ...p.intent, ids: r.pick.map((o) => o.id), many: undefined } : null;
  }
  if (p.ask === 'missed') {
    if (YES.test(text)) return { act: 'catchUp', ids: p.ids, care: care.now };
    return NO.test(text) ? { act: 'letGo', ids: p.ids, care: care.now } : null;
  }
  if (p.ask === 'sure') {
    if (YES.test(text)) return { ...p.intent, sure: true, care: care.now };
    if (NO.test(text)) return { act: 'drop', care: care.now };
    if (!p.draft) return null; // or it is another time after all, "every hour then"
  }
  // A time, for the task that has just been added.
  if (/^(?:no|nope|no need|not needed|no time|never|whenever|any ?time|it doesn'?t matter|don'?t|just (?:add|keep) it|leave it|later)$/i.test(text)) return p.soft ? null : { act: p.draft ? 'drop' : 'noTime', care: care.now };
  const got = readWhen(text, times(c, { wake: p.wake, old: p.ids && c.list.get(p.ids[0])?.when })); // "at 11" keeps the day
  if (got.when && p.draft) return { act: 'add', tasks: [{ ...p.draft, when: got.when }], care: care.certain };
  if (got.when) return { act: 'when', ids: p.ids, ready: got.when, care: care.certain };
  return got.unsure === 'past' ? { act: 'past', care: care.now } : null;
}

const SPEAKS_OF = new RegExp(`\\b(?:(?:my|your)(?: [\\w':-]+){0,3}|(?:the|that)(?: [\\w':-]+){1,3}) (?:tasks?|to-?dos?|to-?do list|task list|reminders?|timers?|alarms?)\\b ?(.*)$`, 'i');
/** It is about the task list, though not in words that are understood here. */
const mentions = (text) => {
  const m = SPEAKS_OF.exec(text.replace(/[‘’]/g, "'")); // "the seven o’clock alarm"
  return !!m && !NOT_A_TASK.test(m[1]) && !TRACKER.test(text);
};

/** "Delete the milk" is not sure enough to do at once, but the model should know that there is such a task. */
const perhaps = (text, c) => {
  const m = /^(?:delete|remove|cancel|erase|get rid of|drop|scrap) (.+)$/i.exec(clean(text));
  return !!m && !!refer(m[1], c, 'named');
};

module.exports = { understand, mentions, perhaps, putOff, refer, made, cut, FRESH_MS };
