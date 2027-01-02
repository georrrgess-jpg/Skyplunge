'use strict';
// What sort of thing do they want? "Make me a timer", "draw a clock", "make a chart in Excel" and "how
// do I make a timer" sound much alike and are four different things. This reads the sentence once, on
// this PC and in a blink, and says what the thing is, where it belongs and how sure that is. Pure: no
// screen, no list, no clock but the one it is given. ./skill.js does what is plain, ../prompt.js tells
// the model about the rest.
//
//   sense("set up a 25 minute study timer on my screen")
//     -> { thing: 'timer', where: 'screen', sure: 0.95, ms: 1500000, name: 'Study' }
//
//   thing  what it is, a key of THINGS, or 'question', 'chat', 'command'
//   where  'screen'  a card of Bob's own
//          'board'   his board, for diagrams, pictures and holograms
//          'program' in a program or a page that they named
//          'file'    a document of its own
//          'calendar', 'list' (his task list), or ''
//   sure   above SURE it may be done without asking anybody
//   short  what is missing before it can be made: 'length', 'date', 'names'
const { clean } = require('../local');
const { limits } = require('../mended');
const { readSpan, spanIn, readWhen, toNumber, NUMBER, cap } = require('../tasks/when');
const { dayOf } = require('../facts');
const { rxi } = require('../patterns');
const { mended } = require('../mended');
const { late } = require('../late');
const { handed, designed } = late(() => require('../craft/wish'));

const SURE = 0.8;
const DAY = 864e5;

// ------------------------------------------------------------------ the bare request ---
const FILLER = /\b(?:um+|uh+|erm?|hmm+|you know|kind of|sort of|kinda|sorta|basically|real quick|really quick|or something(?: like that)?|or whatever|if (?:you can|possible)|pls|plz|thx|thanks|thank you|for me|for us)\b/gi;
const LIKE = /\blike,? (?=(?:an?|the|make|set|start|put|give|create|show|some|my|another|\d)\b)|,\s*like\s*,/gi;
const BEFORE = /^(?:(?:ok(?:ay)?|so|now|and|also|then|right|alright|well|oh|hey|yes|yeah|just|maybe|quickly|actually|next)[, ]+)+/i;
const HOW_ABOUT = /^(?:how about|what about|let'?s (?:do|have|make|start|use|get)|(?:do you think )?(?:i|we) (?:could|can) (?:have|get|use)|is there (?:any )?(?:way|chance) (?:you (?:can|could)|to)|(?:i|we) (?:really |just )?(?:need|want|would like|'d like|could use|gotta have|have to have)(?: you)?(?: to)?|(?:i|we)'d (?:like|love)(?: you)?(?: to)?)(?= )/i;

/** Without fillers and politeness: "uh can you like make me a five minute timer thing" is "make me a five minute timer". */
function plainly(raw) {
  let t = clean(String(raw).replace(/[‘’]/g, "'").replace(/[“”]/g, '"')).replace(FILLER, ' ').replace(LIKE, ' ').replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
  t = t.replace(BEFORE, '').replace(/\b(?:some )?(?:sort|kind|type) of (?:an? )?/gi, '').replace(/\b(timer|clock|counter|widget|list|stopwatch) (?:thing(?:y|ie)?|deal)\b/gi, '$1');
  return t.replace(/[\s,.!?]+$/, '');
}

const VERB = "(?:make|create|write|paint|sketch|build|set up|set|start(?: up)?|begin|run|launch|give|show|display|put up|put|pull up|bring up|throw up|pop up|open up|open|add|get|do|draw|design|generate|prepare|whip up|have|need|want|new|kick off|fire up|turn on|use|try|spin up)";
const DREW = /^(?:draw|paint|sketch)$/;
const MAKING = new RegExp(`^(${VERB})(?: (?:me|us|myself))?(?: up| on| out)?(?: with)? (.+)$`, 'i');
/** @returns { verb, body }: what is asked for, and with which word. A bare "pasta timer eight minutes" has no verb. */
function wish(t) {
  const about = HOW_ABOUT.exec(t);
  const rest = about ? t.slice(about[0].length).trim() : t;
  const m = MAKING.exec(rest);
  return m ? { verb: m[1].toLowerCase(), body: m[2].trim() } : { verb: about ? 'want' : '', body: rest };
}

// ------------------------------------------------------------------- where it belongs ---
const PROGRAM = "word|excel|power ?point|outlook|one ?note|notepad|notion|google (?:docs?|sheets?|slides?|calendar|keep|tasks|forms?)|docs|sheets|slides|gmail|canva|figma|photoshop|illustrator|paint(?:\\.net| 3d)?|obsidian|evernote|trello|asana|jira|todoist|teams|slack|discord|whatsapp|vs ?code|visual studio(?: code)?|chrome|edge|firefox|brave|the browser|youtube|spotify|minecraft|roblox|scratch|tinkercad|arduino|matlab|desmos|airtable|libre ?office|blender|obs|zoom|kahoot|quizlet|anki";
const LANGUAGE = 'python|java ?script|java|typescript|html|css|react|c\\+\\+|c sharp|c#|php|ruby|rust|swift|kotlin|bash|power ?shell|sql|vba|arduino|scratch|processing';
const IN = '(?:in|into|on|onto|inside|using|with|via|from|to|through|within|for)';
const IN_PROGRAM = new RegExp(`\\b${IN} (?:(?:my|the|a|an|new|microsoft|ms|google|adobe|this|that|empty|blank|open) )*(${PROGRAM})\\b`, 'i');
const IN_CODE = new RegExp(`\\b(?:in|using|with) (?:${LANGUAGE})(?! (?:class|lesson|homework|course|club|exam|test))\\b|^(?:write|code|program|script|debug|fix|refactor|compile)\\b.*\\b(?:script|program|code|function|app|class|method|loop|game|website|page|${LANGUAGE})\\b|^(?:code|program|script) (?:me |up )?an? `, 'i');
// "The timer in the game", "the timer on this page": a thing that others have made.
const THERE = /\b(?:in|on|inside|from|at|to|of|into) (?:this|that|the|my|a|an|new) (?:\w+ ){0,2}?(?:game|page|web ?page|website|site|tab|window|browser|app|application|program|document|doc|file|spreadsheet|sheet|workbook|table|cell|column|row|slide|presentation|deck|email|mail|chat|message|video|stream|form|folder|phone|watch|oven|microwave|editor|terminal|project|search box|box|field)\b/i;
// Hands are wanted, not a new thing.
const HANDS = /^(?:click|press|tap|hit|type|enter|write (?!me\b|(?:an?|the|my|some) )|paste|copy|cut|select|scroll|search|google|look up|find|go to|switch|close|quit|exit|minimi[sz]e|maximi[sz]e|download|install|send|reply|e-?mail|text|message|call|play|read|save|print|rename|move|delete|remove|erase|check|fill|log|sign|drag|drop|zoom|undo|redo|refresh|reload|translate|summari[sz]e|fix|buy|order|book|stop|cancel|pause|resume|continue|skip|end|finish|reset|restart|hide|mute|unmute|snooze|change|extend|shorten|keep|wait|leave|listen|record|share|post|upload|attach|connect|turn off|switch off|clear|clean|empty|sort|count (?!down|up)|pick (?!er)|choose|roll|flip|spin|toss)\b/i;
const ASKS = /^(?:what|whats|what's|how(?! about)|why|who|whos|who's|when(?! (?:it|the|my|i|you)\b.*,)|where|which|whose|is|are|am|was|were|do(?! (?:an?|the|my|some|\d+|one|two|three|four|five|six|eight|ten)\b)|does|did|should|would|will|has|have (?:you|i|we|they)|explain|define|describe|tell me (?:about|what|how|why|who|where|which|if)|do you (?:know|think))\b/i;

// ------------------------------------------------------------------- what it is made as ---
// The first of these in the sentence is what they want, the others only belong to it: "a website with a countdown timer".
const HOLDS = [
  ['code', 'website|web ?page|web ?app|app|application|python script|script|program|code|function|browser extension|plug-?in|bot|macro|algorithm|component'],
  ['game', 'video ?game|game(?! night| day| time| clock| score| of)'],
  ['picture', 'pictures?|drawings?|paintings?|images?|sketch|illustrations?|photos?|logo|poster|icon|sticker|wallpaper|cartoon|coloring page|colouring page|doodle|emoji'],
  ['slides', 'power ?points?|presentation|slide ?show|slide ?deck|slides?'],
  ['document', 'documents?|word doc(?:ument)?|docs?|essay|report|letter|article|story|poem|pdf|paragraph|speech|resume|cv|worksheet'],
  ['sheet', 'spreadsheets?|excel (?:file|sheet|table|chart|workbook)|workbook|google sheet'],
  ['mail', 'e-?mails?|mail'],
  ['video', 'videos?|movie|song|playlist|animation'],
  ['hologram', 'holograms?|3 ?-?d model|holographic \\w+'],
];
const TIME_NOUN = '(?:timers?|time ?r|stop ?-?watch(?:es)?|count ?-?downs?|pomodoros?|clocks?|tabata)';
const OTHER_NOUN = '(?:check ?-?lists?|lists?|sticky(?: notes?)?|post-?its?|notes?|counters?|tally|score ?-?boards?|score ?-?keeper|habit trackers?|progress ?-?(?:bars?|rings?|meters?|trackers?)|time ?-?tables?|schedules?|tables?|charts?|graphs?|diagrams?|calendars?|flash ?-?cards?|dice|die|widgets?|weather|reminders?|alarms?|plans?|planner)';
const AFTER = '(?:with|of|that|for|about|which|saying|says|to|where|has|having|containing|showing|makes?|on|like|called|named)';
const HOLDER = HOLDS.map(([kind, words]) => [kind, new RegExp(`^(?:(?!${TIME_NOUN}\\b|${OTHER_NOUN}\\b)[\\w'%.+#-]+ ){0,5}?(?:${words})\\b(?=$|,| ${AFTER}\\b)`, 'i')]);
/** "A timer app", "a clock sound": the noun behind it is the thing. */
const WORN = new RegExp(`\\b${TIME_NOUN} (?:apps?|applications?|web ?sites?|programs?|scripts?|sounds?|songs?|icons?|logos?|functions?|components?|buttons?|settings?|videos?|games?|images?|pictures?|emoji|face|tower|class|pages?|tutorial|ringtone)\\b`, 'i');

const holder = (body) => HOLDER.find(([, re]) => re.test(body))?.[0] || '';

// ------------------------------------------------------------------------- the lengths ---
const NUM = `(?:${NUMBER}|an?)`;
const halves = (s) => s.replace(/(\w)-(?=(?:minute|second|hour|min|sec|hr)s?\b)/gi, '$1 ').replace(/\b(\d+) ?(m|min|h|hr|s|sec)\b(?!')/gi, (_, n, u) => `${n} ${{ m: 'minutes', min: 'minutes', h: 'hours', hr: 'hours', s: 'seconds', sec: 'seconds' }[u.toLowerCase()]}`)
  .replace(/\b(?:an? |one )?hour and a half\b/gi, '90 minutes').replace(/\b(\d+(?:\.\d+)?|one|two|three|four|five) (?:and a half|1\/2) (minutes?|hours?)\b/gi, (_, n, u) => `${(toNumber(n) || 0) + 0.5} ${/s$/i.test(u) ? u : `${u}s`}`)
  .replace(/\b(?:a )?half (?:a minute|minute)\b/gi, '30 seconds').replace(/\bfor (\d{1,2}):([0-5]\d)\b(?! ?[ap]\.?m)/gi, (_, m, s) => `for ${Number(m) * 60 + Number(s)} seconds`).replace(/\b(minutes?|hours?) and a half\b/gi, (_, u) => (/^h/i.test(u) ? 'hours 30 minutes' : 'minutes 30 seconds'));
const spans = (text) => {
  const low = (x) => x.toLowerCase().replace(/\s+/g, ' '), s = low(text), out = []; // as spanIn reads it, or what it found is not there to be taken out, and this never ends
  for (let rest = s, got; (got = spanIn(rest)) && got.ms; rest = low(rest.replace(got.said, ' '))) out.push(got);
  return out.sort((a, b) => s.indexOf(a.said) - s.indexOf(b.said));
};
const fits = (ms) => ms >= 1000 && ms <= DAY;

/** What they answer to "How long?", or say in passing about a timer that is on: "ten", "half an hour", "make it 25". @returns ms or 0 */
function lengthOf(raw) {
  const s = halves(plainly(raw).toLowerCase()).replace(/^(?:for|make (?:it|that)|set (?:it|that) (?:to|for)|about|around|like|let's say|say|maybe|i(?:'d)? (?:said|meant|think|say)|it should be|just|do|try|let's do|give me|to|an?(?= \d))\s+/gi, '').replace(/^(?:for|about|around|maybe|like|say) /i, '').replace(/ (?:or so|ish|long|sharp|exactly|in total|then|should do(?: it)?|is (?:fine|enough|good))$/i, '').trim();
  const whole = readSpan(s);
  if (whole?.ms) return fits(whole.ms) ? whole.ms : 0;
  if (rxi`^${NUMBER}$`.test(s)) return fits(toNumber(s) * 60e3) ? toNumber(s) * 60e3 : 0;
  return 0;
}

// --------------------------------------------------------------------------- the timer ---
const LOOK_WORDS = /\b(?:big|bigger|large|huge|giant|massive|full ?-?screen|small|little|tiny|mini|visible|visual|on-?screen|nice|good|proper|real|actual|simple|quick|basic|new|fresh|single|another|separate|second|extra|digital|floating|cute|cool|pretty|beautiful|easy|normal|regular|plain|custom)\b/gi;
const HERE = /,? ?\b(?:that )?(?:(?:stays?|sits?|shows?(?: up)?|is|appears?|up) )?(?:(?:right |up )?(?:on|to|onto|at|in) (?:the |my )?(?:(top|bottom|upper|lower|middle|center|centre)[ -]?)?(?:(left|right|middle|center|centre)(?: hand)?)?(?: ?(?:corner|side|part|edge))?(?: ?(?:of|on) (?:the |my ))? ?(?:screen|desktop|display)|(?:i|we) can (?:actually )?see(?: it)?(?: on (?:the|my) screen)?|(?:in|at|to|into|on) the (?:(top|bottom|upper|lower)[ -]?)?(?:(left|right)(?: ?-?hand)?)? ?(?:corner|side(?: of (?:my|the) screen)?)|(?:(?:in|at) the )?(top|bottom|upper|lower) (left|right)(?= *$)|on ?-?screen|as an? widget|(?:in|as) an? (?:widget|card))\b/i;
const placeIn = (s) => {
  const m = HERE.exec(s);
  if (!m) return { rest: s, here: false, corner: '' };
  m[1] = m[1] || m[3] || m[5];
  m[2] = m[2] || m[4] || m[6];
  const v = /^(?:top|upper)$/i.test(m[1] || '') ? 'top' : /^(?:bottom|lower)$/i.test(m[1] || '') ? 'bottom' : m[1] ? 'middle' : '', h = /left/i.test(m[2] || '') ? 'left' : /right/i.test(m[2] || '') ? 'right' : m[2] ? 'middle' : '';
  return { rest: `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ').trim(), here: true, corner: v || h ? `${v || 'top'} ${h || (v ? 'middle' : 'right')}` : '' };
};
const LATER = /,? ?\b(?:(?:but|and) )?(?:(?:don'?t|do not) (?:start|run|begin) (?:it|them|yet)(?: just)?(?: yet| now)?(?: until i (?:say|tell you)(?: so| go)?)?|without starting(?: it)?|not started(?: yet)?|(?:i'll|i will|let me) start it(?: myself| later)?|wait (?:for me|until i say(?: go| so)?)|paused|ready to (?:go|start)|start it when i say(?: so| go)?)\b/i;
const NOW = /,? ?\b(?:and )?(?:start it )?(?:right now|right away|immediately|straight away|now)\b|,? ?\b(?:and )?start it\b/i;
const LOOPS = /,? ?\b(?:that |which |and )?(?:(?:keeps? )?(?:repeat(?:s|ing)?|loop(?:s|ing)?|restart(?:s|ing)?)(?: itself)?(?: automatically)?(?: over and over(?: again)?| forever| again and again)?(?= every| each|$|,)|on (?:repeat|(?:a )?loop)|over and over(?: again)?|goes? off(?= every)|recurring|again and again)\b/i;
const NAMED = /,? ?\b(?:and )?(?:(?:call|name|label|title) (?:it|this|that)|called|named|label+ed|titled|with the (?:name|title|label)) (?:"([^"]+)"|(.+?))(?=,|$| for (?:\d|an? (?:hour|minute)|half))/i;
const NOISE = /\b(?:an?|the|my|me|it|its|it's|is|be|should|will|to|for|of|with|that|which|and|on|at|from|up|down|next|counts?|counting|count ?-?down|goes?|going|starts?|starting|lasts?|lasting|runs?|running|please|widgets?|cards?|clock|timer|timers|countdown|one|long|time|minutes?|seconds?|hours?|total|set|in|this|i|can|see|screen|so|just|only|some|now|there|here|about|around|exactly)\b/gi;

const nameOf = (s) => cap(s.trim().replace(/^(?:the|my|our|an?|some|making|doing) (?=\w)/i, '').replace(/\s+/g, ' ').slice(0, 40).trim());

/** A name holds a word: "5 and one" is what was left over of two lengths. */
const real = (name) => name.toLowerCase().split(/[^\p{L}\p{N}']+/u).some((w) => /\p{L}/u.test(w) && !rxi`^(?:${NUMBER}|ones?|and|or|no|not|then|other|another|first|second|third|timers?|minutes?|mins?|hours?|seconds?|wait|sorry|actually)$`.test(w));

/** Everything a sentence says about a timer. @returns { ms: [..], name, later, loop, corner, big, left } where `left` are the words nobody has understood */
function timerWords(body) {
  let s = ` ${halves(body)} `, name = '';
  const out = { ms: [], later: false, loop: false, corner: '', big: false, small: false };
  const cut = (re) => {
    const m = re.exec(s);
    if (m) s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`;
    return m;
  };
  const called = cut(NAMED);
  if (called) name = called[1] || called[2];
  out.later = !!cut(LATER);
  out.loop = !!cut(LOOPS);
  const place = placeIn(s);
  s = ` ${place.rest} `;
  Object.assign(out, { corner: place.corner, here: place.here });
  if (!/\bnow and\b/i.test(s)) cut(NOW);
  out.big = /\b(?:big|large|huge|giant|massive|full ?-?screen|big one)\b/i.test(s);
  out.small = /\b(?:small|little|tiny|mini)\b/i.test(s);
  if (/\bevery (?=\d|\w+ (?:minutes?|seconds?|hours?))/i.test(s) && !out.loop) out.every = true;
  s = s.replace(/\bevery\b/i, ' ');
  const all = spans(s);
  out.ms = all.map((x) => x.ms);
  for (const x of all) s = s.replace(new RegExp(`(?:\\b(?:for|of|to|from|at|in|with|every|each|lasting|about|around)(?: about| around| exactly)? )?${x.said.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i'), ' ¦ ');
  if (!all.length) {
    // "A timer for 10", "timer 15": minutes, when nothing else is said.
    const bare = rxi`\\b(?:timers?|for|of|to|from)(?: about)? (${NUMBER})(?= *$| (?:for|called|on)\\b)`.exec(s);
    if (bare) out.ms = [toNumber(bare[1]) * 60e3], (out.bare = true), (s = s.replace(bare[0], bare[0].replace(bare[1], ' ¦ ')));
  }
  s = s.replace(LOOK_WORDS, ' ').replace(/\s+/g, ' ');
  // What it is for: "for the pasta", "to boil eggs", "for my math homework".
  if (!name) {
    const why = /¦[ ,]*(?:for|to) (?!¦)([^¦,]+?)(?= *(?:¦|,|$))|\b(?:for|to) (?!¦)([^¦,]+?)(?= *(?:¦|,|$))/i.exec(s);
    const w = why && (why[1] || why[2]).trim();
    if (w && w.replace(NOISE, ' ').trim() && w.split(' ').length < 7) (name = w), (s = s.replace(why[0], ' ¦ '));
  }
  // What stands before the word: "a pasta timer", "study timer".
  const front = /^([^¦]*?|[^¦]*¦[^¦]*?)\b(?:timers?|count ?-?down)\b/i.exec(s);
  const before = front && front[1].replace(/¦/g, ' ').replace(NOISE, ' ').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (before && before.split(' ').length < 5) {
    if (!name) name = before;
    s = s.replace(front[1], ' ');
  }
  out.left = s.replace(NOISE, ' ').replace(/[^\p{L}\p{N}' ]/gu, ' ').replace(/\s+/g, ' ').trim();
  out.name = name && !spanIn(name) && real(name) ? nameOf(name.replace(LOOK_WORDS, ' ')) : '';
  return out;
}

// ------------------------------------------------------------ work and breaks in turn ---
const POMODORO = /\b(?:pomodoros?|pomo|focus (?:timer|session|block|clock|mode)|(?:study|work|homework|revision|reading|writing) (?:session|block|sprint)|deep work(?: session| timer)?)\b/i;
/** "Block an hour tomorrow at 3 for deep work" belongs in the calendar: a timer would start now. */
const ANOTHER_TIME = /^(?:(?:can|could|would) you |please )*(?:block|book|reserve|schedule|set aside|plan|put|add)\b.*\b(?:tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|next week|this weekend|every (?:day|morning|week)|at (?:\d{1,2}|noon))\b|\bat \d{1,2}(?::\d\d| ?[ap]\.?m\b| o'clock)/i;
const BREAKS = /\b(?:breaks?|rests?)\b/i;
function pomodoro(t) {
  const s = halves(t);
  const out = { work: 0, rest: 0, rounds: 0, goal: '', total: 0 };
  // The word may stand before or after the length: "50 minutes work", "work for 50 minutes".
  const near = (word) => {
    const a = new RegExp(`((?:${NUM}) (?:minutes?|hours?|seconds?))(?: of)?(?: long)? (?:${word})\\b`, 'i').exec(s) || new RegExp(`\\b(?:${word})\\b(?: (?:of|for|is|at|time|periods?))* ((?:${NUM}) (?:minutes?|hours?|seconds?))`, 'i').exec(s);
    return a ? readSpan(a[1].toLowerCase())?.ms || 0 : 0;
  };
  out.rest = near('breaks?|rests?|resting|off');
  out.work = near('work(?:ing)?|focus(?:ing)?|study(?:ing)?|on|sessions?|blocks?|sprints?|rounds?');
  // "25 5", "50/10", "25 and 5"
  const pair = /\b(\d{2,3}) ?(?:\/|-|,|and|by|minutes? and|minutes?,?| ) ?(\d{1,2})\b(?! (?:rounds?|times|sessions?|sets?|pomodoros?))/i.exec(s);
  if (pair && !out.rest && Number(pair[2]) < Number(pair[1])) (out.work = Number(pair[1]) * 60e3), (out.rest = Number(pair[2]) * 60e3), (out.pair = pair[0]);
  const n = rxi`\\b(${NUMBER}) (?:rounds?|times|sessions?|sets?|pomodoros?|cycles?|blocks?)\\b`.exec(s);
  if (n) out.rounds = Math.max(1, Math.min(12, toNumber(n[1])));
  const others = spans(s).map((x) => x.ms).filter((ms) => ms !== out.rest && ms !== out.work);
  if (others.length && !out.work) (BREAKS.test(s) && others[0] > 60 * 60e3 && !(out.rest && !/\bbreaks\b/i.test(s)) ? (out.total = others[0]) : (out.work = others[0]));
  else if (others.length && others[0] > out.work + out.rest) out.total = others[0];
  // "Study for two hours with breaks": all of it, not one sitting.
  if (!out.rest && !out.total && out.work >= 75 * 60e3) (out.total = out.work), (out.work = 0);
  const why = /\b(?:for|on|to|about) (?:studying |study |doing |do |working on |work on |finishing |finish |write |writing |read |reading )?(?:the |my |an? )?([a-z][\w' ]{1,60}?)(?= (?:with|for|\d|using|and|at|on my screen|on the screen)\b|,|$)/gi;
  for (const m of s.matchAll(why)) {
    const g = m[0].replace(/^(?:for|on|to|about) (?:the |my )?/i, '').replace(/ \d+$/, '').trim();
    if (spanIn(g) || rxi`^(?:${NUM}|screen|the screen|work|focus|focusing|studying|study|(?:do )?pomodoros?|breaks?|rounds?|start|minutes?|hours?|me)\\b *$`.test(g) || BREAKS.test(g) || rxi`^${NUM} `.test(g)) continue;
    out.goal = nameOf(g.replace(/ (?:on|for)$/i, ''));
    break;
  }
  if (!out.goal) {
    const m = /\b(?:an? |my |the )?((?!new|quick|long|short|good|big|little|another|start|make|set|do|give|begin|visible)[a-z]+) (?:study session|pomodoro)\b/i.exec(s);
    if (m && !/^(?:an?|me|my|the|up|minutes?|run|of)$/i.test(m[1]) && !new RegExp(`^${VERB}$`, 'i').test(m[1])) out.goal = nameOf(m[1]);
  }
  return out;
}

const INTERVAL = /\b(?:intervals?(?: timer| training)?|tabata|hiit|circuit (?:training|timer|workout|rounds?)|(?<=\b(?:start|begin|do|doing|run|set up|time) (?:an?|my|the|another|our) )circuit(?= (?:for|with|of) (?:\d|\w+ (?:rounds?|seconds?|minutes?))|[.!\s]*$)|(?:workout|work ?-?out|exercise|training|boxing|gym|plank) (?:timer|intervals?|rounds?|circuit))\b/i;
function interval(t) {
  const s = halves(t).replace(/\bseconds?\b/gi, 'seconds');
  const near = (word) => {
    const a = new RegExp(`((?:${NUMBER}|an?) (?:minutes?|seconds?))(?: of)? (?:${word})\\b`, 'i').exec(s) || new RegExp(`\\b(?:${word})(?: for| of)? ((?:${NUMBER}|an?) (?:minutes?|seconds?))`, 'i').exec(s) || new RegExp(`\\b(${NUMBER}) (?:${word})\\b`, 'i').exec(s);
    if (!a) return 0;
    return readSpan(a[1].toLowerCase())?.ms || toNumber(a[1]) * 1000 || 0;
  };
  let rest = near('off|rest(?:ing)?|breaks?|pause|recovery|easy'), work = near('on|work(?:ing)?|exercise|exercising|go|active|hard|rounds?(?= (?:with|and))|plank(?:ing)?');
  const n = rxi`\\b(${NUMBER}) (?:rounds?|times|sets?|cycles?|reps?|intervals?)\\b|\\b(?:rounds?|sets?) (?:of )?(${NUMBER})$`.exec(s) || rxi`\\b(?:repeat|x) ?(${NUMBER})\\b`.exec(s);
  const all = spans(s).map((x) => x.ms);
  if (!work && all.length) work = all.find((ms) => ms !== rest) || 0;
  if (!rest && all.length > 1) rest = all.find((ms) => ms !== work) || 0;
  const tabata = /\btabata\b/i.test(s);
  return { work: work || (tabata ? 20e3 : 0), rest: rest || (tabata ? 10e3 : 0), rounds: n ? Math.max(1, Math.min(99, toNumber(n[1] || n[2]))) : 0 };
}

// ----------------------------------------------------------------------- counting down ---
const OWN_DAYS = /^(?:my |our |the |his |her |[a-z]+'s )?(?:driving |math |science |history |english |final |big |next |job |piano |school |dance |family |ski |beach |wedding )?(?:birthday|bday|b-day|anniversary|wedding|graduation|exams?|finals|trip|vacation|holidays?|party|concert|game|match|test|quiz|flight|move|due date|deadline|project|launch|prom|surgery|interview|recital|performance|show|summer|spring|winter|fall|autumn|summer (?:break|vacation|holidays)|spring break|winter break|last day of school|first day of school|school|end of school)\b/i;
/** @returns { at, whole, title } , { short: 'date', title } when only they know the day, or null */
function countdownTo(said, c) {
  const now = c.now ?? Date.now(), s = said.replace(/^(?:to|until|till|til|for) /i, '').trim(), title = nameOf(s);
  if (!s) return null;
  if (/^(?:the )?(?:end of the )?(?:weekend)$/i.test(s)) {
    const d = new Date(now), day = d.getDay();
    return day === 6 || day === 0 ? null : { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 6 - day).getTime(), whole: true, title: 'Weekend' };
  }
  if (/^(?:midnight|the end of the day|tomorrow)$/i.test(s)) {
    const d = new Date(now);
    return { at: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(), whole: false, title };
  }
  // On Christmas Day itself a countdown to Christmas is to the next one.
  const feasts = [new Date(now), new Date(now + 864e5)].map((d) => dayOf(s.replace(/^(?:the|my) /i, ''), d)), feast = feasts[0]?.date && feasts[0].date.getTime() <= now && feasts[0].name && !feasts[0].plain && !/^(?:today|yesterday|the day before)/i.test(s) ? feasts[1] : feasts[0];
  if (feast?.date && feast.date.getTime() > now) return { at: feast.date.getTime(), whole: true, title: feast.name && !feast.plain ? feast.name : title };
  const cut = /^(.+?),? (?:which is |that is |that's )?(?:on|at|in) (.+)$/i.exec(s);
  for (const [name, when] of [...(cut ? [[cut[1], cut[2]], [cut[1], `at ${cut[2]}`]] : []), ['', s], ['', `at ${s}`]]) {
    const day = dayOf(when, new Date(now));
    if (day?.date && day.date.getTime() > now) return { at: day.date.getTime(), whole: true, title: nameOf(name) || title };
    const got = readWhen(when, { now, h24: c.h24, monthFirst: c.monthFirst });
    if (got.unsure || !got.when) continue;
    const at = got.when.type === 'at' ? got.when.at : got.when.type === 'once' ? new Date(`${got.when.day}T00:00:00`).getTime() + (got.when.times?.[0] || 0) * 60e3 : 0;
    if (at <= now) continue;
    const clock = /\d ?(?:am|pm|a\.m|p\.m|o'clock)|:\d\d|\bat \d|noon|midnight/i.test(when);
    return { at: clock ? at : new Date(at).setHours(0, 0, 0, 0), whole: !clock, title: nameOf(name) || title };
  }
  return OWN_DAYS.test(s) && s.split(' ').length < 7 ? { short: 'date', title: nameOf(s) } : null;
}

// ------------------------------------------------------------------ the other widgets ---
const several = (s) => s.split(/\s*[,;]\s*(?:(?:and|or) )?|\s+(?:and|or|versus|vs\.?|against)\s+/i).map((x) => x.replace(/^["']|["'.]$/g, '').trim()).filter(Boolean);
/** Names people give, "Anna, Ben and Carl". @returns [] when these are no names */
function names(s) {
  const list = several(s || '');
  if (list.length < 2 || list.length > 24) return [];
  return list.every((n) => n.split(' ').length < 5 && !/^(?:these|those|them|this|that|the (?:first|second|following|names|list)|my (?:friends|class|family|students|list)|it|his|her)\b/i.test(n)) ? list.map(cap) : [];
}

const DAYS = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
const CARD = '(?:widgets?|cards?|panels?)';
const TABLED = new RegExp(`^(?:(?:the|my|a|an|our|this|new|simple|blank|empty|class|school|college|work|weekly|week|daily|study|study|homework|lesson|training|workout|gym|chore|cleaning|meal|revision|exam|family|kids|personal|weekday|visible|nice|big|small) )*(?:time ?-?table|schedule|(?:week(?:ly)? )planner|week plan|planner)(?: ${CARD})?(?=$|,| )`, 'i');
const SCHEDULED = /\b(?:schedule|book) (?:an? |the |my |another )?(?:meeting|call|appointment|event|visit|session|lunch|dinner|interview|demo|class|lesson|time|reminder|task|email|post|tweet|flight|pickup|delivery)\b/i;

const NEEDS_THEM = /\b(?:this|these|that|those|it|them|here|above|below|selected|highlighted|clipboard|copied|attached|open (?:tab|file|document|page))\b/i;

/** The words of a widget that is no clock. @returns { thing, ... } or null */
function widget(body, verb, t, c) {
  const { rest, here, corner } = placeIn(body), s = rest.replace(/\s+/g, ' ').trim(), low = s.toLowerCase();
  const as = rxi`\\b${CARD}\\b`.test(s), base = { corner, big: /\b(?:big|large|huge|giant)\b/i.test(s), here: here || as }, drew = DREW.test(verb);
  let m;
  // --- dice, coins and names ---
  if (/^(?:(?:an?|the|some|two|three|\d) )*(?:virtual |digital |random )?(?:dice|die|d ?20|d ?6)(?: (?:roller|rolls?|roll|throw|widget|card|simulator|app))?(?: for (?:my|our|the|an?|this) (?:\w+ ){0,2}(?:game|night|party|campaign|d&d))?$/i.test(low) && !drew && !/^(?:die)$/i.test(low)) return { thing: 'pick', mode: 'dice', n: /^(?:two|2)\b/i.test(low) ? 2 : /^(?:three|3)\b/i.test(low) ? 3 : 1, sure: 0.95, ...base };
  if (/^(?:an? |the )?(?:virtual )?coin(?: ?-?(?:flipper|flip|toss|tosser|thrower))(?: widget| card)?$/i.test(low)) return { thing: 'pick', mode: 'coin', sure: 0.95, ...base };
  m = /^(?:(?:an?|the|my|random|spinning|lucky|prize|decision|name) )*(?:(?:random )?(?:name|student|person|winner|team|player|group|choice|item|option)s? ?(?:-?(?:picker|chooser|selector|generator|wheel|spinner|draw))|(?:spinner|wheel|spinning wheel|wheel of (?:names|fortune)|decision maker|random picker|picker|decider))(?: widget| card)?(?:,? (?:with|for|from|of|between|using|including|:)? ?(.+))?$/i.exec(low);
  if (m && !drew && !/\b(?:colou?r|date|file|emoji|image|password|username|baby|business|band|domain)\b/i.test(low.replace(m[1] || ' ', ' '))) {
    const from = m[1] ? names(s.slice(s.length - m[1].length)) : [];
    if (m[1] && !from.length && !/^(?:my |our |the )?(?:class|friends|family|team|game|party|raffle|group|kids|us|students)\b/i.test(m[1])) return { thing: 'pick', mode: 'choice', options: [], sure: 0.5, ...base };
    return { thing: 'pick', mode: 'choice', options: from, short: from.length ? '' : 'names', sure: 0.92, ...base };
  }
  // --- a score ---
  m = /^(?:(?:an?|the|our|my|new|live|big) )*score ?-?(?:board|keeper|card|sheet|counter|tracker)(?: widget| card)?(?:,? (?:for|between|with|of) (.+))?$/i.exec(s);
  if (m && !drew) {
    const who = m[1] ? names(m[1]) : [], teams = !who.length && m[1] && rxi`^(${NUMBER}) (?:teams|players|people|groups)$`.exec(m[1]);
    const rows = who.length ? who : teams ? Array.from({ length: Math.min(8, Math.max(2, toNumber(teams[1]))) }, (_, i) => `${/team|group/i.test(teams[0]) ? 'Team' : 'Player'} ${i + 1}`) : [];
    if (/\b(?:nba|nfl|mlb|nhl|lakers|yankees|tonight's|today's|live)\b/i.test(s)) return { thing: 'scores', sure: 0.5, ...base };
    return { thing: 'score', rows, sure: 0.95, ...base };
  }
  // --- how far they are ---
  m = /^(?:(?:an?|the|my|new|big|little|visual) )*(?:(.{2,30}?) )?progress ?-?(?:bar|ring|meter|tracker|wheel|widget|card)(?: widget| card)?(?:,? (?:for|of|on|about|to track|called) (?:the |my )?(.+?))?(?:,? (?:(?:that(?:'s| is)?|which is|and it's|and|set|starting) )?(?:(?:at|to|with|is at|to be at|out of|from|i'm at|we're at) |(?<=, )(?=\d))(\d{1,3}(?: ?%| percent)?.*|\d+ (?:out )?of \d+.*))?$/i.exec(s.replace(/\b(\d{1,3}) ?(?:%|percent)/gi, '$1 percent'));
  if (m && !drew) {
    const tail = m[3] || '', of = /\b(\d+) (?:out )?of (\d+)(?: (\w+))?/i.exec(tail), pct = /(\d{1,3}) percent/i.exec(tail);
    let name = (m[2] || m[1] || '').replace(/^(?:an?|the|my|new|big|little) /i, ''), goal = 0;
    const aim = /^(.{2,24}?) (?:goal )?of (\d{1,4} \w+)$/i.exec(name), amount = new RegExp(`^(?:reading |doing |finishing |writing )?(\\d{1,4}) (books|pages|chapters|questions|problems|words|miles|kilometers|km|steps|tasks|exercises|lessons|minutes|hours|push-?ups|dollars)$`, 'i').exec(aim ? aim[2] : name);
    if (amount) goal = Number(amount[1]);
    if (/^(?:download|install|loading|video|upload|css|html|the page)\b/i.test(name)) return null;
    return { thing: 'progress', name: nameOf(amount ? aim?.[1] || amount[2] : name), value: of ? Number(of[1]) : pct ? Number(pct[1]) : 0, goal: of ? Number(of[2]) : goal || 100, unit: of?.[3] || amount?.[2] || (goal ? '' : '%'), sure: 0.95, ...base };
  }
  // --- the week ---
  if (TABLED.test(s) && !drew && !SCHEDULED.test(t) && !/^(?:my|the)?\s*(?:schedule|calendar) for (?:today|tomorrow|next|this|mon|tues|wednes|thurs|fri|satur|sun)/i.test(s)) {
    const tail = s.replace(TABLED, '').trim(), own = /^(?:my|the|our)\b/i.test(s) && /^(?:show|open|put|pull up|bring up|display|get|give)/i.test(verb);
    const span = /\b(?:five|5)[- ]day|monday (?:to|through|till|-) friday|week ?days\b/i.test(s) ? 5 : /\b(?:seven|7)[- ]day|weekend|whole week|monday (?:to|through|till|-) sunday\b/i.test(s) ? 7 : /\b(?:class|school|lesson|college|work)\b/i.test(s) ? 5 : 7;
    const plain = !tail || /^(?:for|of) (?:the |my |this |next |a |our )?(?:whole |school |work ?|coming )?(?:week|weekdays|classes|class|school|work|family|kids|homework|studying|studies|chores|gym|workouts?)(?: days)?$/i.test(tail) || /^monday (?:to|through|till|-) (?:friday|sunday)$/i.test(tail);
    const kind = /\b(class|school|college|work|study|homework|lesson|training|workout|gym|chore|cleaning|meal|revision|exam|family)\b/i.exec(s)?.[1];
    return { thing: 'timetable', name: kind ? `${cap(kind.toLowerCase())} timetable` : 'My week', days: span, own, sure: plain ? 0.92 : 0.6, make: !plain, ...base };
  }
  if (/^(?:an? |my |the |new )*(?:study|revision|homework|workout|training|meal|diet|reading|lesson|cleaning|savings?|project|exam) plan(?:ner)?\b/i.test(s)) return { thing: 'plan', sure: 0.6, ...base };
  // --- cards to learn from ---
  m = /^(?:(?:a (?:set|deck|stack|bunch) of|an?|some|the|my|new|(?:\d+|ten|twenty)) )*(?:(?!(?:set|deck|stack|bunch) of)(.{2,30}?) )?flash ?-?cards?(?: (?:widget|set|deck))?(?:,? (.+))?$/i.exec(s);
  if (m && !drew) return { thing: 'cards', name: nameOf((m[1] || '').replace(/^(?:an?|some|new|\d+)$/i, '')), about: m[2] || '', short: !m[1] && !m[2] ? 'card' : '', make: !!(m[1] || m[2]), sure: !m[1] && !m[2] ? 0.9 : 0.6, ...base };
  // --- the sky ---
  if (/^(?:(?:an?|the|my|today's|current|live|local|little|small|big) )*(?:weather|forecast|temperature)(?: (?:widget|card|forecast|report|panel))?(?: (?:for|in) (?:today|[a-z .'-]{2,30}))?$/i.test(low) || (/^(?:an? )?(?:widget|card) (?:with|of|for|showing|that shows|about) (?:the |today's |my )?(?:local )?(?:weather|forecast|temperature)$/i.test(low))) {
    if (!base.here) return null;
    const place = /\b(?:for|in) (?!today|my|the screen)([\p{L} .'-]{2,30})$/iu.exec(s)?.[1] || '';
    return { thing: 'weather', place, sure: 0.92, ...base };
  }
  // --- rows and columns ---
  if (/\btables?\b/i.test(s) && !/\b(?:table (?:lamp|tennis|cloth|top|saw|salt|spoon)|coffee table|(?:dinner|dining|kitchen|picnic|pool|wooden|round) table|book a|reserve|periodic table|times tables?|table of contents)\b/i.test(s) && !drew) {
    const cols = /\b(?:with|has|having|columns?(?: for)?:?) (?:the )?(?:columns? (?:for |called |named )?)?(.+?)(?: columns?| as (?:the )?columns?)?$/i.exec(s.replace(/^.*?\btables?\b/i, ''))?.[1], heads = cols ? several(cols.replace(/^(?:columns? )?(?:for |called )?/i, '')) : [];
    const count = rxi`\\b(${NUMBER}) columns?\\b`.exec(s), rows = rxi`\\b(${NUMBER}) rows?\\b`.exec(s), by = /\b(\d) ?(?:by|x) ?(\d{1,2})\b/i.exec(s);
    const empty = count || rows || by, named = heads.length > 1 && heads.length < 7 && heads.every((x) => x.split(' ').length < 4 && !/\d/.test(x) && !/^(?:the|my|our|their|his|her|its|a|an|all|some)\b/i.test(x) && !NEEDS_THEM.test(x));
    const about = /\btables? (?:of|about|comparing|for|on) (.+)$/i.exec(s)?.[1] || '';
    if (named && !about) return { thing: 'table', cols: heads.map(cap), rows: 4, sure: 0.9, ...base };
    if (empty && !about && !named) return { thing: 'table', cols: Array(Math.max(1, Math.min(6, by ? Number(by[1]) : count ? toNumber(count[1]) : 3))).fill(''), rows: Math.max(1, Math.min(20, by ? Number(by[2]) : rows ? toNumber(rows[1]) : 4)), sure: 0.9, ...base };
    if (/^(?:an? |the |new |simple |blank |empty |small |big |little )*tables?(?: widget| card)?$/i.test(s)) return { thing: 'table', cols: ['', '', ''], rows: 4, sure: base.here || /blank|empty|simple/i.test(s) ? 0.88 : verb || /widget|card/i.test(s) ? 0.82 : 0.6, ...base };
    return { thing: 'table', make: true, sure: 0.6, ...base };
  }
  if (/\b(?:check ?-?list|to-?do list|list)\b/i.test(s) && !/^(?:playlist|the list|this list|that list)\b/i.test(s)) return { thing: 'list', check: /check/i.test(s), make: true, sure: 0.6, ...base };
  if (/\b(?:sticky(?: note)?|post-?it)\b/i.test(s)) return { thing: 'note', sure: 0.6, ...base };
  if (/\bhabits?(?: tracker)?\b/i.test(s)) return { thing: 'habits', sure: 0.6, ...base };
  if (/\b(?:counter|tally)\b/i.test(s)) return { thing: 'counter', sure: 0.6, ...base };
  if (/^(?:paint|sketch)$/.test(verb)) return null;
  if (/\bcalendar\b/i.test(s) && !/\b(?:my|the|our) calendar\b/i.test(s) && !drew && !/\b(?:add|put|event|appointment|meeting)\b/i.test(t)) return { thing: 'month', sure: 0.7, ...base };
  return null;
}

// ------------------------------------------------------------- what the board is for ---
const DIAGRAM = /\b(?:flow ?-?charts?|diagrams?|mind ?-?maps?|time ?-?lines?|org(?:ani[sz]ation)? charts?|venn|gantt|family tree|decision tree|road ?-?map|infographics?|concept map)\b/i;
const CHART = /\b(?:(?:bar|pie|line|column|donut|doughnut|area|scatter|radar) (?:charts?|graphs?|plots?)|charts?|graphs?|plots?|histograms?)\b/i;
const HOLO = /\b(?:holograms?|holographic|(?:in|with|using) 3 ?-?d|3 ?-?d (?:model|view|version|explanation|explainer|tour|lesson|demo\w*|walk-?through))\b/i;

/**
 * @param c { now, h24, monthFirst } for days and clocks
 * @returns { thing, where, sure, ... } or null when it is about nothing of the kind
 */
// The long way round, put the short way: "make something that flips a coin", "put ninety minutes on the clock".
const LONG = `(?:${NUM}(?: (?:and )?${NUM})?) (?:minutes?|hours?|seconds?)(?: (?:and )?${NUMBER} (?:minutes?|seconds?))?`;
const SHORTER = [
  [/^(?:throw|stick|chuck|slap|pop) (an? .+?) (?:up there|on there|up|there)$/i, 'put up $1'],
  [rxi`^time (${LONG})(?: for (?:me|us))?$`, 'set a timer for $1'],
  [rxi`^(?:put|give me|set|i want|i need) (${LONG}) on the clock$`, 'set a timer for $1'],
  [/^time (?:my|our|his|her) (?:\w+ ?){1,3}$/i, 'time this'],
  [/\b(timer),? go$/i, '$1'],
  [/^(?:the )?days (?:left |to go )?(?:until|till|til|to) (?=.+ on (?:my|the) screen$)/i, 'show how many days until '],
  [/^show (?:the )?([\p{L} ]{3,20}?) time and (?:the )?([\p{L} ]{3,20}?) time (?=on (?:my|the) screen)/iu, 'show a clock with $1 and $2 '],
  [/^see (?=an? )/i, 'make '],
  [rxi`^(?:start|set|run) (${LONG})(?= for\\b|$)`, 'set a timer for $1'],
  [/^(?:beep|buzz|ding|ring|alert)(?: me)? every (?=(?:\d|\w+ (?:minutes?|seconds?|hours?)\b|minute|hour))/i, 'set a timer that repeats every '],
  [/^who (?:(?:goes|starts|plays|gets to go|should go|is) (?:first|next)|starts|begins)[,:]? (?=[\w']+(?:,| or ))/i, 'pick one of '],
  [/\b(?:something|an? (?:\w+ )?(?:widget|thing|card|meter|bar|ring|tracker)) (?:that |which )?(?:shows?|showing|tells me|tracks?|tracking) how far (?:along )?(?:i am|we are|i'm|we're|i have come)(?: along)? (?:with|in|on|through) /i, 'a progress bar for '],
  [/\b(wheel|spinner)s? (?:(?:that )?(?:i|we) can spin|to spin)\b/i, '$1'],
  [/^(?:i(?:'d| would)? )?(?:want|need|like|love) to (?:see|have|get|make|set|start|use|put up) (?=(?:an?|my|some|\d)\b)/i, 'make '],
  [rxi`^(?:put|set) (${LONG}) on the clock$`, 'set a timer for $1'],
  [rxi`^((?:(?:set|start|put on|make)(?: me)? )?(?:an? |the )?timer) for ((?:the|my) [a-z][a-z' -]{1,28}?)(?:, ?| for )(${LONG})$`, '$1 for $3 for $2'],
  [rxi`^((?:show|give|start)(?: me)?) (${LONG}) (?:counting|ticking|running) down$`, '$1 a timer for $2'],
  [/\b(?:something|an? (?:widget|thing|card|clock|timer)|one) (?:that |which |to )(?:counts?|counting) down (?=(?:to|until|till|from) )/i, 'a countdown '],
  [/\b(?:something|an? (?:widget|thing|card|tool)) (?:that |which |to )(?:flips?|toss(?:es)?) (?:a coin|coins)\b/i, 'a coin flipper'],
  [/\b(?:something|an? (?:widget|thing|card|tool)) (?:that |which |to )(?:rolls?|throws?) (?:an? |the |some )?(?:dice|die)\b/i, 'a dice roller'],
  [/\b(?:something|an? (?:widget|thing|card|tool)) (?:that |which |to )(?:picks?|chooses?|selects?|draws?) (?:an? )?(?:random )?(?:names?|person|student|winner)(?: at random| randomly)?\b/i, 'a random name picker'],
  [/\b(?:something|an? (?:widget|thing|card|tool)) (?:that |which |to )keeps? (?:the )?score\b/i, 'a scoreboard'],
  [/^(?:track|show|follow|measure) (?:the |my )?(.{2,40}?) (?:with|on|in|as) an? progress (bar|ring|meter)$/i, 'make a progress $2 for $1'],
  [/^(?:keep|have|leave|pin) (?:the |a )?((?:current |local )?(?:time|weather|clock|forecast|date and time))(?: (?:visible|showing|shown|up|open))? (?=(?:up )?on (?:my|the) )/i, 'show the $1 '],
];
// "5 and 8 minutes" are two lengths; "while I do my essay" says what the timer is for.
const EACH = new RegExp(`\\b(${NUMBER})((?:, ?${NUMBER})*),? and (${NUMBER}) (minutes?|hours?|seconds?)\\b`, 'i');
const WHILE = /,? (?:while|as) (?:i|we)(?:'m|'re| am| are)? (?:do(?:ing)?|(?=(?:writ|mak|cook|bak|study|read|clean|work|revis|exercis|stretch|practic|nap|rest)))(?: |(?=\w))([^,]{2,40})$/i;
// "One for 5 and one for 10 minutes", "the first 5, the second 10 minutes": the number before has the same unit.
const LENT = new RegExp(`\\b(?!(?:one|an?|half)\\b)(${NUMBER})(?=(?:,? and|,|,? then|,? or)? (?:(?:an?|another|one|the (?:other|second|third|next)(?: one)?)(?: timer)? )?(?:for |of |at |is |with )?(?:the [\\w ]{2,20} )?(?:${NUMBER}) (minutes?|mins?|hours?|seconds?|secs?)\\b)(?! (?:minutes?|mins?|hours?|seconds?|secs?|timers?)\\b)`, 'gi');
const MORE_OF_IT = new RegExp(`(?:,| and| plus|, and)(?: then)? (?:one|another(?: one)?) (?:for|of) (?:${NUMBER})(?=,| and | plus |[.!]?$)`, 'gi');
// "12 minutes for the pasta and 20 for the bread": the unit is said once, and what each is for twice.
const LENDS = new RegExp(`\\b(minutes?|mins?|hours?|seconds?|secs?)( (?:for|on) [^,]{2,40}?)((?:,|,? and|,? plus)(?: then)?(?: (?:another|one))?(?: for)? ${NUMBER})(?= (?:for|on) (?!${NUMBER}))`, 'i');
function shorter(t) {
  let s = SHORTER.reduce((all, [re, to]) => all.replace(re, to), t);
  if (/\btimers?\b/i.test(s) && !/\band a half\b/i.test(s)) {
    s = mended(s); // "for 20, no, 25 minutes": 20 is neither a time nor a name
    for (let n = 0, was = ''; was !== s && n < 5; n++) (was = s), (s = s.replace(LENDS, '$1$2$3 $1'));
    const first = /\b(minutes?|mins?|hours?|seconds?|secs?)\b/i.exec(s)?.[1]; // "for 5 minutes, one for 10 and one for 15": the unit is said once
    if (first) s = s.replace(MORE_OF_IT, (all) => `${all} ${first.replace(/s?$/, 's')}`);
    if (/\btimers\b|\bone\b.*\bone\b|\b(?:another|other|second)\b/i.test(s)) for (let n = 0, was = ''; was !== s && n < 5; n++) (was = s), (s = s.replace(LENT, '$1 $2'));
    const unit = /\b(minutes?|mins?|hours?|seconds?|secs?)\b/i.exec(s)?.[1]; // "12 minutes for the rice and one for the fish 20"
    if (unit && rxi`\\b(?:and|also|plus)(?: then)? (?:one|another)\\b.{0,30} ${NUMBER}$`.test(s)) s += ` ${unit}`;
  }
  if (/\btimers\b/i.test(s)) s = s.replace(EACH, (_, a, more, z, unit) => [a, ...more.split(',').map((x) => x.trim()).filter(Boolean), z].map((n) => `${n} ${unit}`).join(' and '));
  if (/\b(?:timer|count ?-?down)\b/i.test(s) && !/\b(?:open|play|close|send|search|start) \w/i.test(s.replace(/^\w+ /, ''))) s = s.replace(WHILE, ' for $1');
  return s;
}

function sense(raw, c = {}) {
  if (!raw || String(raw).length > 400) return null;
  const t = shorter(plainly(raw));
  if (!t) return null;
  const got = read(t, String(raw), c);
  return got && { where: 'screen', sure: 0.6, short: '', ...got };
}

// "Don't set a timer", "I don't want a timer": the thing is named, and it is not wanted.
const NOT_WANTED = /^(?:(?:no|please|bob|oh|wait)[ ,]+)*(?:i )?(?:do(?:n'?t| not)|didn'?t|did not) (?:want|need|ask for|set|start|make|create|add|put|give|show|open|draw|build|run|begin)\b(?!.*\b(?:but|instead|just|want (?:a|an|the) .+ want)\b)/i;
// "Don't cancel the timer", "I never said set a timer", "no more timers", "not a timer"; and a joke about one.
const NOT_ONE = /^(?:(?:please|bob|oh|wait)[ ,]+)*(?:(?:i |you )?(?:do(?:n'?t| not)|never) (?:cancel|stop|touch|delete|remove|pause|reset|close|hide|said?|asked|wanted|told)\b|(?:kill|end|cancel|stop|delete|remove|get rid of) (?:the|my|that) timers?$|no (?:more|new) |not an? [\w -]+$)/i;
// "He said set a timer for ten minutes": somebody else's words, or what is done already.
const REPORTED = /^(?:(?:and|so|but|then|well)[ ,]+)*(?:he|she|they|somebody|someone|people|everybody|everyone)(?:'d|'s| had| has| have| just| always| only| even)* (?:said|says|say|told|tells|asked|asks|wrote|writes|goes|went|was like)\b|^(?:i(?:'ve| have)? (?:already|just) (?:set|made|started|got|used|had)|never ?mind)\b/i;
const ABOUT_ONE = /\b(?:joke|story|poem|song|haiku|limerick|riddle|essay|paragraph|sentence|fact|rap|quote|e-?mail|message|text)s? (?:about|on|with|for|describing) /i;

function read(t, raw, c) {
  let m;
  if (NOT_WANTED.test(t) || NOT_ONE.test(t) || REPORTED.test(t) || ABOUT_ONE.test(t)) return null;
  if (/^(?:set|lay|book) (?:the|a) table\b(?! (?:of|with|for) \w+ (?:and|by|x)\b)/i.test(t)) return null; // that is dinner
  // "How many days until Christmas, on my screen": a question by its words, and a wish by where it goes.
  m = /^how (?:many days|long|much time)(?: (?:is it|is left|left|are left|do i have))? (?:until|till|til|to) (.+?),? (?:(?:and )?(?:put|show|keep|pin|have) (?:it|that|this) )?(?:up )?on (?:my|the) screen$/i.exec(t) || /^(?:show|put|display|keep)(?: me)?(?: up)? how (?:many days|long|much time)(?: (?:is|it is|there are|is left|are left|left))* (?:until|till|til|to) (.+?)(?:,? (?:up )?on (?:my|the) screen)?$/i.exec(t);
  if (m) {
    const to = countdownTo(m[1], c);
    return to && { thing: 'countdown', sure: 0.9, ...to };
  }
  const asked = ASKS.test(t) && !HOW_ABOUT.test(t);
  if (asked) return { thing: 'question', where: '', sure: 0.85 };
  const { verb, body } = wish(t), timely = rxi`\\b${TIME_NOUN}\\b`.test(t);
  const maker = verb || !HANDS.test(t);

  // Chance, by what is done and not by a thing: these leave a card that can be asked again.
  m = /^(?:spin|turn) (?:the|a) (?:spinner|(?:\w+ )?wheel)$/i.exec(t);
  if (m) return { thing: 'pick', mode: 'choice', options: [], short: 'names', sure: 0.85 };
  m = /^(?:pick|choose|draw|select|give me) (?:(?:an?|one|me) )*(?:random )?(?:name|winner|person|student|player|one)(?: (?:at random|randomly))?(?:,? (?:from|out of|between|among|of)|:) (.+)$/i.exec(t);
  if (m && names(m[1]).length > 1) return { thing: 'pick', mode: 'choice', options: names(m[1]), sure: 0.93 };

  // --- a program, a page or some code is where it goes ---
  const prog = IN_PROGRAM.exec(t), code = IN_CODE.test(t);
  const inside = /\b(?:score|time|name|rules) of\b/i.test(body) ? '' : holder(body), about = widgetNoun(t) || timely || inside || DIAGRAM.test(t) || CHART.test(t);
  if (code && about) return { thing: 'code', where: 'file', sure: 0.85 };
  if (prog && about) return { thing: /calendar/i.test(prog[1]) ? 'event' : kindIn(t), where: 'program', program: prog[1].toLowerCase(), sure: 0.85 };
  if (inside && maker) {
    const holds = { code: ['code', 'file'], game: ['code', 'file'], picture: ['picture', 'board'], slides: ['slides', 'file'], document: ['document', 'file'], sheet: ['sheet', 'file'], mail: ['mail', 'program'], video: ['command', ''], hologram: ['hologram', 'board'] }[inside];
    return { thing: holds[0], where: holds[1], sure: 0.85 };
  }
  if (HOLO.test(t)) return { thing: 'hologram', where: 'board', sure: 0.85 };
  if (!verb && HANDS.test(t)) return about ? { thing: 'command', where: 'program', sure: 0.8 } : null;
  if (verb === 'add' && / to (?:my|the|this|our) (?:\w+ ){0,2}(?:presentation|power ?point|slides?|slide ?show|deck|video|recipe|game|web ?site|page|app|document|form|quiz|stream)$/i.test(t) && about) return { thing: 'command', where: 'program', sure: 0.85 };
  if (WORN.test(t)) return { thing: 'command', where: '', sure: 0.7 };
  if (/^(?:the|my|this|that) /i.test(body) && THERE.test(t) && about) return { thing: 'command', where: 'program', sure: 0.85 };

  // --- the family of the clock ---
  const span = spans(halves(t));
  // Their to-do list is the one with the reminders, a new one is a list to look at.
  if (/^(?:make|create|start|build|write|set up|begin|want|need)$/.test(verb) && /^(?:an? |new |quick |simple )*to[- ]?do list(?: (?:widget|for (?:today|me|the day)))?$/i.test(placeIn(body).rest)) return { thing: 'list', todo: true, sure: 0.9, corner: placeIn(body).corner };
  // "Remind me", "wake me", "every day at 9": the task list knows all about that.
  if (/\b(?:remind|reminder|wake me|alarm|to-?do list|task list|tasks?)\b/i.test(t)) return /\btimer\b/i.test(t) ? null : { thing: /alarm|wake/i.test(t) ? 'alarm' : 'reminder', where: 'list', sure: 0.7 };
  const time = clockish(t, verb, body, span, c);
  if (time) return time;
  if (DIAGRAM.test(t)) return { thing: 'diagram', where: 'board', sure: 0.85 };
  if (CHART.test(t) && !/\bchart (?:topp|hits)/i.test(t)) return { thing: 'chart', where: 'board', sure: 0.8 };
  if (THERE.test(t) && !/\b(?:widget|on my screen)\b/i.test(t)) return about ? { thing: kindIn(t), where: 'program', sure: 0.6 } : null;
  if (NEEDS_THEM.test(t) && !/\bthis (?:week|weekend|month)\b/i.test(t)) return widgetNoun(t) ? { thing: kindIn(t), make: true, sure: 0.6 } : null;
  const w = widget(body, verb, t, c);
  if (!w) return null;
  if (!verb) {
    // Without "make" it has to be short, or it is a piece of something else.
    if (body.split(' ').length > 9 || /^(?:the|my|this|that|these|those) /i.test(body)) return null;
    if (!w.here) w.sure = Math.min(w.sure, 0.85);
  }
  if (/^(?:open|show|get|run|use)$/.test(verb) && /^(?:the|my) /i.test(body) && !w.here) w.sure = Math.min(w.sure, 0.6); // one that is there already
  return w;
}

const widgetNoun = (t) => new RegExp(`\\b${OTHER_NOUN}\\b`, 'i').test(t);
/** For what goes into a program or takes the model: the plain name of the thing. */
function kindIn(t) {
  const names = [['pomodoro', /\bpomodoro/i], ['stopwatch', /\bstop ?-?watch/i], ['countdown', /\bcount ?-?down/i], ['timer', /\btimer/i], ['clock', /\bclock/i], ['cards', /\bflash ?-?cards?/i], ['timetable', /\btime ?-?table|\bschedule|\bplanner/i], ['chart', CHART], ['diagram', DIAGRAM], ['table', /\btable/i], ['list', /\blist/i], ['note', /\bnote|\bsticky/i], ['progress', /\bprogress/i], ['score', /\bscore/i], ['counter', /\bcounter|\btally/i], ['month', /(?<!\b(?:my|the|our) )\bcalendar/i]];
  return names.find(([, re]) => re.test(t))?.[0] || 'command';
}

function clockish(t, verb, body, span, c) {
  const drew = DREW.test(verb), low = body.toLowerCase();
  let m;
  // --- a stopwatch by any other name ---
  if (/^(?:time (?:me|this|how long (?:this|it|i|we)\b.*)|(?:see|track|measure|check) how long (?:this|it|i|we)\b.{0,40}|start (?:timing|the clock)(?: me| this| now)?|count up(?: from (?:zero|0))?)$/i.test(t) && !span.length) return { thing: 'stopwatch', sure: 0.92 };
  if (/\b(?:timer|clock|count)\b.*\b(?:count(?:s|ing)?|go(?:es|ing)?) (?:up|upwards?|forwards?)\b|\bcount ?-?up (?:timer|clock)\b/i.test(t) && !span.length) return { thing: 'stopwatch', sure: 0.95, ...placeIn(body).corner && { corner: placeIn(body).corner } };
  if (/\bstop ?-?watch\b/i.test(t)) return /^(?:(?:an?|the|my|new|another|big|digital|simple|little|quick|visible) )*stop ?-?watch(?: widget| card)?(?: for (?:my|the|our|an?|this) [\w ]{2,30})?$/i.test(placeIn(body).rest) ? { thing: 'stopwatch', sure: 0.95, show: /^(?:open|show|put|pull|bring|display)/.test(verb), big: /\bbig|large|huge\b/i.test(body), corner: placeIn(body).corner } : null;

  // --- work and rest in turn ---
  if (INTERVAL.test(t) || (/\b(?:seconds?|minutes?|\d+) (?:on|work)\b.*\b(?:off|rest)\b/i.test(t) && (/\btimer\b/i.test(t) || span.length > 1) && !POMODORO.test(t))) {
    const d = interval(t), short = Math.max(d.work, d.rest) < 5 * 60e3 && !/\b(?:study|homework|focus|working on)\b/i.test(t);
    // "A 20 minute workout timer" is simply a timer.
    if (short || /\b(?:tabata|hiit|interval)/i.test(t)) return { thing: 'interval', ...d, name: /tabata/i.test(t) ? 'Tabata' : /hiit/i.test(t) ? 'HIIT' : /work ?-?out|exercise|training|gym|circuit/i.test(t) ? 'Workout' : 'Intervals', corner: placeIn(body).corner, sure: 0.92 };
  }
  const breaks = BREAKS.test(t) && /\b(?:study|studying|work|working|focus|homework|revis\w+|reading|writing)\b/i.test(t) && span.length > 0 && !/\bbreak (?:timer|time)\b/i.test(t);
  if (POMODORO.test(t) && ANOTHER_TIME.test(t)) return null;
  if (POMODORO.test(t) || (breaks && /\b(?:with|and|then|between|in between|plus)\b/i.test(t))) {
    if (!/\b(?:stop|end|pause|skip|resume|cancel|finish|quit|leave)\b/i.test(t)) {
      const named = /\bpomo/i.test(t), d = pomodoro(t), other = /\b(?:meeting|record|zoom|open|website|app|music|playlist)\b/i.test(t);
      return { thing: 'pomodoro', ...d, corner: placeIn(body).corner, sure: other ? 0.5 : named || breaks || d.work || /\bfocus|deep work|study session/i.test(t) ? 0.95 : 0.7 };
    }
    return null;
  }

  // --- down to a day, or to nothing ---
  m = /^(?:(?:an?|the|my|new|big|another|visible|live) )*count ?-?down(?: (?:timer|clock|widget|card|app))?(?: (to|until|till|til|for|from|of|on|that ends(?: at| on)?) (.+))?$/i.exec(verb ? placeIn(body).rest : t.replace(HERE, '').replace(/^count down (?:the )?(?:days|hours|time|minutes|weeks) /i, 'count down ').trim());
  if (m && !WORN.test(t)) {
    const place = placeIn(body), base = { big: /\bbig|large|huge\b/i.test(body), corner: place.corner };
    if (!m[2]) {
      const w = timerWords(body);
      if (w.ms.length) return { thing: 'timer', all: [{ ms: w.ms[0], name: '' }], ms: w.ms[0], name: '', later: w.later, loop: false, ...base, sure: 0.92 };
      return { thing: 'countdown', short: 'date', title: '', ...base, sure: 0.85 };
    }
    const said = m[2], from = /^from$/i.test(m[1]), ms = lengthish(said, from);
    if (ms) return { thing: 'timer', ms, name: '', all: [{ ms, name: '' }], ...base, sure: 0.93 };
    if (from) return null;
    if (/^for\b/i.test(m[1])) {
      const w = timerWords(`timer ${m[1]} ${said}`);
      if (w.ms.length && !w.left) return { thing: 'timer', ms: w.ms[0], name: w.name, all: [{ ms: w.ms[0], name: w.name }], ...base, sure: 0.92 };
    }
    const to = countdownTo(said, c);
    return to ? { thing: 'countdown', ...base, ...to, sure: 0.93 } : { thing: 'countdown', title: nameOf(said), make: true, ...base, sure: 0.6 };
  }
  if (/(?:minutes?|hours?|seconds?) count ?-?down(?: for .+)?$/i.test(halves(placeIn(body).rest)) && span.length === 1) {
    const w = timerWords(body);
    if (!w.left && fits(w.ms[0])) return { thing: 'timer', ms: w.ms[0], name: w.name, all: [{ ms: w.ms[0], name: w.name }], corner: w.corner, big: w.big, later: w.later, sure: 0.93 };
  }
  m = /^(?:countdown|count ?down) (.+)$/i.exec(t);
  if (m && lengthish(m[1], false)) return { thing: 'timer', ms: lengthish(m[1], false), name: '', all: [{ ms: lengthish(m[1], false), name: '' }], sure: 0.93 };

  // --- a timer ---
  if (/\btimers?\b/i.test(t) || /^(?:time me|set (?:a |the )?time) for\b/i.test(t) || /^(?:tell me|let me know|say something|alert me|buzz(?: me)?|beep|ding|shout|give me a shout) (?:when|after|in|once)\b/i.test(t)) {
    if (/^(?:tell me|let me know|say|alert|buzz|beep|ding|shout|give me a shout)\b/i.test(t)) {
      const w = /^(?:tell me|let me know|say something|alert me|buzz(?: me)?|beep|ding|shout|give me a shout) (?:(?:when|once|after|in) )(.+?)(?: (?:are|is|have|has) (?:up|over|passed|gone by|gone|done)| pass| from now| later)?$/i.exec(halves(t)), ms = w && readSpan(w[1].toLowerCase().replace(/^(?:the|those) /, ''))?.ms;
      return ms && fits(ms) ? { thing: 'timer', ms, name: '', all: [{ ms, name: '' }], sure: 0.92 } : null;
    }
    // "The timer" without a length is one that is there.
    const theirs = /^(?:the|my|that|this) (?:[\w']+ ){0,3}timers?\b/i.test(body);
    if (theirs && !span.length) return null;
    if (!verb && !/^(?:(?:an?|another|new) )?(?:[\w']+[ -]){0,7}timers?\b/i.test(low) && !/^(?:time me|set)/i.test(t)) return null;
    if (/\b(?:when|while|if|unless|after|before)\b(?! (?:i say|that\b))/i.test(t.replace(LATER, ''))) return { thing: 'timer', make: true, sure: 0.6 };
    return timers(body.replace(/^me for\b/i, 'timer for').replace(/^(?:a |the )?time for\b/i, 'timer for'), t, drew, c);
  }

  // --- the time of day ---
  m = /^(?:(?:an?|the|my|new|big|large|huge|small|digital|analog(?:ue)?|live|world|another|visible|nice|wall) )*clocks?(?: (?:widget|card|face))?(?:,? (?:with|for|of|in|showing|that shows) (.+))?$/i.exec(placeIn(body).rest) || /^(the time|the current time|the date and time|the time and date)(?: (?:in|for) (.+))?$/i.exec(placeIn(body).rest);
  if (m && !drew && (verb || /^(?:an? |digital |big |world )*clock/i.test(low)) && !/\b(?:app|settings?|in|out)\b/i.test(t.replace(/\b(?:in|on|with|for|showing) .+$/i, ''))) {
    const time = /^the (?:current )?(?:time|date)/i.test(m[0]);
    if (time && !placeIn(body).here) return null;
    const where = time ? m[2] : m[1];
    return { thing: 'clock', zones: where ? several(where.replace(/^(?:the time in|times? (?:in|for)|the times? (?:in|for)|(?:the )?cities) /i, '')) : [], world: /\bworld\b/i.test(body), big: /\b(?:big|large|huge|giant)\b/i.test(body), corner: placeIn(body).corner, sure: 0.93 };
  }
  return null;
}

/** "10 minutes", "from ten", "thirty": for a count. Bare numbers of a countdown are seconds. */
function lengthish(said, from) {
  const s = halves(said.toLowerCase()).replace(/ (?:to (?:zero|0|one)|now|please)$/i, '').trim(), whole = readSpan(s);
  if (whole?.ms) return fits(whole.ms) ? whole.ms : 0;
  if (!rxi`^${NUMBER}$`.test(s) || !from) return 0;
  return fits(toNumber(s) * 1000) ? toNumber(s) * 1000 : 0;
}

function timers(body, t, drew, c) {
  // "A timer until 5 pm", "that ends at 3:30"
  const till = /\b(?:until|till|til|to|that ends at|ending at|that goes off at|for) ((?:\d{1,2}:\d\d(?: ?[ap]\.?m\.?)?|\d{1,2} ?(?:[ap]\.?m\.?|o'clock)|noon|midnight))(?=$| )/i.exec(body);
  if (till && !spanIn(body.toLowerCase().replace(till[0].toLowerCase(), ' '))) {
    const got = readWhen(`at ${till[1]}`, { now: c.now ?? Date.now(), h24: c.h24, monthFirst: c.monthFirst });
    const at = got.when?.type === 'at' ? got.when.at : got.when?.type === 'once' ? new Date(`${got.when.day}T00:00:00`).getTime() + (got.when.times?.[0] || 0) * 60e3 : 0, ms = at - (c.now ?? Date.now());
    if (fits(ms)) return { thing: 'timer', ms, until: till[1], ...one(timerWords(body.replace(till[0], ' ')), ms), sure: 0.88 };
  }
  // "Two timers", and one length was heard: better asked than half done.
  const counted = rxi`\\b(${NUMBER}) (?:[\\w-]+ )?timers\\b`.exec(body), wanted = counted ? toNumber(counted[1]) : 0;
  const w = timerWords(body), base = { later: w.later, corner: w.corner, big: w.big, small: w.small, here: w.here };
  if ((w.loop || w.every) && w.ms.length === 1) return { thing: 'interval', work: w.ms[0], rest: 0, rounds: 99, loop: true, name: w.name || 'Repeating timer', corner: w.corner, sure: w.left ? 0.6 : 0.92 };
  if (wanted > 1 && w.ms.length && w.ms.length !== wanted) return { thing: 'timer', make: true, sure: 0.6, ...base };
  if (w.ms.length > 1) {
    // Two of them, each with its own name: "one for 10 minutes for the rice and one for 5 minutes".
    const all = parts(body, w.ms), called = all.map((x) => x.name.toLowerCase());
    const each = called.every((n, i) => n && called.indexOf(n) === i) && (body.match(/\bfor (?:the |my |our )?\p{L}/giu) || []).length >= all.length; // each has something of its own to be for
    if (!(each || /\btimers\b|\b(?:and|also|plus)\b.*\b(?:an?|another|one)\b|\bone\b.*\bone\b/i.test(body)) || w.ms.length > 6) return { thing: 'timer', make: true, sure: 0.6, ...base };
    return { thing: 'timer', all, ms: all[0].ms, name: all[0].name, ...base, sure: 0.92 };
  }
  const many = rxi`\\b(${NUMBER}|several|multiple|a few) (?:\\w+ )?timers\\b`.exec(body);
  if (many && !w.ms.length) return { thing: 'timer', make: true, sure: 0.6, ...base };
  const left = w.left.split(' ').filter(Boolean).length;
  if (!w.ms.length) return { thing: 'timer', short: 'length', ms: 0, name: w.name, ...base, sure: left ? 0.6 : drew ? 0.85 : 0.93, ...(left ? { make: true } : {}) };
  if (!fits(w.ms[0])) return { thing: 'timer', make: true, sure: 0.6, ...base };
  return { thing: 'timer', ms: w.ms[0], name: w.name, all: [{ ms: w.ms[0], name: w.name }], ...base, sure: left ? 0.6 : 0.95, ...(left ? { make: true } : {}) };
}
const one = (w, ms) => ({ name: w.name, all: [{ ms, name: w.name }], corner: w.corner, big: w.big, later: false });

/** Which name goes with which length. */
function parts(body, lengths) {
  const s = halves(body), found = spans(s), all = [];
  let from = 0;
  found.forEach((x, i) => {
    const at = s.toLowerCase().indexOf(x.said, from), next = found[i + 1] ? s.toLowerCase().indexOf(found[i + 1].said, at + x.said.length) : s.length;
    const between = s.slice(at + x.said.length, next), cutAt = found[i + 1] ? /,? (?:and|also|plus)\b|,/i.exec(between) : null;
    const after = (cutAt ? between.slice(0, cutAt.index) : between), before = s.slice(from, at);
    const named = /^ ?(?:(?:timer|one) )?(?:for|called|named|to) (.+)$/i.exec(after.trim() ? ` ${after.trim()}` : '')?.[1] || /\b(?:one |timer )?(?:for|called) (?:the |my )?([\p{L}' ]+?),? (?:for|at)? ?$/iu.exec(before)?.[1] || /(?:^|\b(?:an?|one|the) )([\p{L}']+)(?: timer)?(?: for)? ?$/iu.exec(before)?.[1] || '';
    const name = named.replace(/\b(?:timers?|minutes?|one|for|and|an?|the|another|two|three|set|of|with|other)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    all.push({ ms: lengths[i], name: real(name) ? nameOf(name) : '' });
    from = at + x.said.length + (cutAt ? cutAt.index + cutAt[0].length : 0);
  });
  return all;
}

// ------------------------------------------------------------- "no, I meant a timer" ---
const NO = "(?:no+|nope|nah|wait|sorry|oh|ugh|hey|um|not (?:quite|really)|actually|that(?:'s| is| was)(?: not| wrong| n't)?[^,.]{0,40}?|this is(?: not| wrong)[^,.]{0,30}|(?:you (?:got|did|made)|i (?:didn'?t|did not)) [^,.]{0,40}?|wrong(?: thing| one)?|it(?:'s| is| was)(?: not| wrong)[^,.]{0,30}|stop)";
const MEANT = "(?:i (?:just |really |actually )?(?:meant|mean|wanted|want|said|asked (?:you )?for|was asking for|asked(?: you)? to|need|needed)(?: (?:you )?to)?(?: say)?|it(?:'s| is| should(?:'ve| have)? been| was supposed to be)|make (?:it|that|me)(?: into)?|turn (?:it|that) into|change (?:it|that) (?:in)?to|give me|do|try|should be|just)";
const RIGHT = new RegExp(`^(?:${NO}(?:[\\s,.!;:-]+(?:${NO}))*[\\s,.!;:-]+)?(?:(?:but|and|so)\\s+)?(${MEANT})\\s+(.+)$`, 'i');
const NOT_A = /^(?:(?:no|wait|oh|hey)[\s,.]+)*not (?:that(?: one)?|(?:an?|the|my|some) ([\w -]{2,30}?)|like that|this)[\s,.;:-]+(?:but |i (?:want|wanted|meant|mean|need) )?(.+)$/i;
const A_NOT = /^(?:(?:no|wait|oh|hey)[\s,.]+)*(?:i (?:want|wanted|meant|mean|said) )?((?:an?|the|my) .{2,60}?)[\s,]+(?:and )?not (?:an?|the|that|this)(?: ([\w -]{2,30}))?$/i;
const BARE_NO = /^(?:no+|nope|nah|wrong(?: one| thing)?|that(?:'s| is) (?:wrong|not (?:it|right|what i (?:wanted|asked for|meant|said))))[\s,.!;:-]+((?:an?|the|on|in|as|my|not|one|\d|for|with)\b.+|visible one|real one)$/i;
const THE_OTHER = /^(?:an?|the)? ?(?:visible|real|actual|proper|working|normal|big|onscreen|on-screen)(?: (?:one|widget|card))?(?: (?:that |which )?(?:i can (?:see|use)|works|on (?:my|the) screen))?$|^(?:an? |as an? |in an? |the )?(?:widget|card)(?: (?:one|on (?:my|the) screen))?$|^one (?:(?:that )?i can (?:see|use)|that (?:works|counts|stays)(?: down)?|on (?:my|the) screen)$|^on (?:my|the) screen$/i;
/**
 * They say that the last thing was wrong, and what it should be.
 * @returns { to: what it should be instead, in their words, not: what it was, widget: true when only its sort was wrong ("no, a visible one"), firm } or null
 */
function correction(raw) {
  const t = String(raw).replace(/[‘’]/g, "'").replace(/^\W+/, '').replace(/[\s.!?]+$/, '').replace(/\b(?:please|bob|thanks)\b,?/gi, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 200) return null;
  let m = NOT_A.exec(t), to = '', not = '', firm = true;
  if (m) [not, to] = [m[1] || '', m[2]];
  else if ((m = A_NOT.exec(t))) [to, not] = [m[1], m[2] || ''];
  else if ((m = RIGHT.exec(t))) {
    to = m[2];
    firm = /\b(?:meant|mean|wanted|said|asked|was asking|should|supposed)\b/i.test(m[1]) || t.length - m[2].length - m[1].length > 2;
    if (!firm && !/\b(?:into|to)$/i.test(m[1]) && !/ instead$/i.test(to)) return null; // "I want a timer", "make me a timer" are plain requests
  } else if ((m = BARE_NO.exec(t))) to = m[1];
  else return null;
  to = to.replace(/ instead$/i, '').replace(/^(?:but |to |an actual )/i, '').trim();
  if (!to) return null;
  return { to, not: not.toLowerCase(), widget: THE_OTHER.test(to), firm };
}

/** The wording, for remembering what it turned out to mean: no numbers, no names, no politeness. */
const wording = (raw) => plainly(raw).toLowerCase().replace(new RegExp(`\\b${NUMBER}\\b`, 'gi'), '#').replace(/\b(?:an?|the|my|me|us|please)\b/g, ' ').replace(/[^\p{L}\p{N}# ]/gu, ' ').replace(/\s+/g, ' ').trim();

// ------------------------------------------------------------------ a line for the model ---
const FOR_MODEL = {
  timer: 'a timer they can see running: `widget timer 8 min | NAME`',
  interval: 'a timer with work and rest in turn: `widget interval 30 sec / 15 sec x 8 | NAME`',
  pomodoro: 'work and breaks in turn: `widget pomodoro 25 / 5 x 4 | WHAT FOR`',
  stopwatch: 'a stopwatch: `widget stopwatch`',
  countdown: 'a count of the days left: `widget countdown TITLE | 2027-06-05`. If only they know the day, ask for it',
  clock: 'a clock: `widget clock | PLACE | PLACE`',
  list: 'a list to tick off or read: `widget list TITLE | item | item`, with what belongs on it already there',
  plan: 'a plan to follow: `widget list TITLE | step | step`, or `widget week` when it has days. Fill it yourself; ask only what you cannot guess',
  note: 'a sticky note: `widget note TITLE | text`',
  counter: 'a counter: `widget counter TITLE`',
  habits: 'a habit tracker: `widget habits | name | name`',
  score: 'a scoreboard: `widget counter Score | name | name`',
  progress: 'a progress bar: `widget progress TITLE | 40%`',
  timetable: 'a week at a glance: `widget week TITLE | 9:00: Mon Math, Wed Art | 10:00: Fri Gym`, filled with what they said or have in their calendar',
  month: 'a calendar to look at: `widget week TITLE` for a week, or a `diagram table` for a month',
  cards: 'cards to learn with: `widget cards TITLE | question = answer | question = answer`, 8 to 20 of them, right and short',
  table: 'a table: `widget table TITLE | head, head | cell, cell`. If only they know what belongs in it, ask, or leave the cells empty for them to fill',
  weather: 'the weather on their screen: `widget weather`',
  pick: 'something that picks at random: `widget pick | name | name`',
};
const BOARD = { diagram: 'a `diagram` on the board', chart: 'a `diagram` with their numbers on the board', picture: 'a picture: `picture WISH`', hologram: 'a hologram' };
// A noun alone does not say that a widget is wanted. It may be a piece of another word, they may want to do it themselves, or it
// goes to somebody else or onto paper, where nothing on this screen helps.
const PART_OF = /\b(?:pivot|periodic|kitchen|dining|pool|coffee|bedside|garden|changing|ping ?pong|tennis|truth|look-?up|data|water|round|seating|operating) tables?\b|\btables? (?:of contents|tennis|cloths?|legs?|mats?|lamps?|manners|for (?:two|three|four|five|six|seven|eight|\d+)\b)|\b(?:release|delivery|credit|sick|doctor['’]?s|promissory|bank|foot|end|voice|speaker|musical|high|low|quarter|half|one|love|ransom|suicide|thank[- ]you|cover|case|field|tasting) notes?\b|\bnotes? (?:books?|pads?)\b/i;
const SHOWN = /\b(?:show|teach|tell|explain(?: to)?|help|walk|take|guide) (?:me|us) (?:through )?(?:again )?(?:how|what to do|the steps|step by step|where)\b|\b(?:show|teach) (?:me|us)\.|\bhow (?:do|can|could|would|should) (?:i|you|we|one)\b|\blet me do it\b|\bby myself\b|\bi want to (?:learn|do it myself)\b/i;
const MOVED = new Set(['note', 'list', 'plan', 'table', 'timetable', 'month', 'cards', 'progress']);
/** @returns 'none' when there is no such line to say, 'paper' or 'design' when a maker fits and not a widget, or '' */
function otherwise(s, raw) {
  if (!raw || !s || s.where === 'program') return '';
  if (SHOWN.test(raw)) return 'none';
  if (s.where === 'screen' && /^(?:table|note|timetable)$/.test(s.thing) && PART_OF.test(raw)) return 'none';
  if (s.where === 'screen' && MOVED.has(s.thing) && handed(raw)) return 'paper';
  return s.where === 'board' && /^(?:picture|diagram|chart)$/.test(s.thing) && designed(raw) ? 'design' : '';
}
const ELSE = {
  none: '',
  paper: 'They want it on paper or for somebody else: `craft document: REQUEST`, with gaps for what you do not know and no name made up. Not a widget. Show it to them first, and print only after a yes.',
  design: 'They want something designed that has words or figures on it: `craft picture: REQUEST`, not `picture`, not a `diagram` and not a widget.',
};
// A thing that can be made, and the word is not enough: "drag it out of that list", "the picture sits too low", "the timetable tab".
const MAKABLE = '(?:check ?-?lists?|lists?|pictures?|photos?|images?|logos?|illustrations?|time ?tables?|notes?|tables?|diagrams?|charts?|graphs?|timers?|clocks?|calendars?|counters?|schedules?|cards?|plans?|planners?|holograms?|posters?|drawings?|sketch(?:es)?|paintings?|widgets?|trackers?)';
const KNOWN_ONE = new RegExp(`\\b(?:the|that|this|these|those|his|her|their|its|your|my|our|last|first|second|next) (?:(?!(?:and|or|a|an|into|to|as|of)\\b)[\\p{L}\\d'-]+ ){0,3}?${MAKABLE}\\b`, 'giu'), SUCH = new RegExp(`\\b${MAKABLE}\\b`, 'gi');
const ANEW = /\b(?:make|create|build|draw|paint|sketch|give|set ?up|put up|start|begin|need|want|like|write|design|prepare|plan|show|begin|do|have|get|generate|visuali[sz]e|turn|keep|track|run|into an?|as an?)\b/i;
const INTO_THEIRS = /\b(?:to|in|into|on|onto|at|after|under|beside|behind) (?:the|this|that|my|our|each|every) (?:[\w'-]+ ){0,2}(?:slides?|pages?|documents?|letter|e-?mail|mail|cells?|row|column|form|website|post|presentation|sheet|folder|title|heading|text|tabs?|window|box)\b/i;
/** Whether something new is asked for, and not only a thing of that name spoken of that is there already. */
function asksForOne(raw) {
  const t = plainly(raw);
  if (limits(raw) || INTO_THEIRS.test(t)) return false;
  const all = (t.match(SUCH) || []).length, there = [...t.matchAll(KNOWN_ONE)];
  return !all || there.length < all || there.some((m) => ANEW.test(t.slice(0, m.index)));
}
/** @param raw their sentence  @returns one short line about what they want, or '' */
function lineFor(s, raw = '') {
  if (!s || (raw && ['screen', 'board'].includes(s.where) && !asksForOne(raw))) return '';
  const other = otherwise(s, raw);
  if (other) return ELSE[other];
  if (s.where === 'program') return s.thing === 'command' ? '' : `They want this in ${s.program ? s.program.replace(/^\w/, (l) => l.toUpperCase()) : 'the program they named'}, not as a widget or a drawing of yours.`;
  if (s.thing === 'code') return 'They want code or a page that does this, not a widget of yours.';
  if (s.where === 'board') return BOARD[s.thing] ? `They want ${BOARD[s.thing]}, not a widget.` : '';
  if (s.where === 'screen' && FOR_MODEL[s.thing]) return `They want ${FOR_MODEL[s.thing]}. A widget on their screen, not a drawing and no program.`;
  return '';
}
// The notes of prompt.js that go with each place. What is not in here is nobody's rival and stays.
const RIVALS = new Set(['widgets.js', 'drawing.js', 'pictures.js', 'explain.js', 'holo.js', 'art.js', 'drawing', 'sheets', 'documents', 'code']);
function rightNotes(s, raw = '') {
  const other = otherwise(s, raw);
  if (other === 'none') return null;
  if (other) return { wants: '', drops: (key) => ['widgets.js', 'art.js', 'drawing.js'].includes(key) };
  if (s && (s.thing === 'command' || s.thing === 'question' || (s.where === 'file' && s.thing !== 'code'))) return { wants: '', drops: (key) => key === 'widgets.js' };
  if (!s || !lineFor(s, raw)) return null;
  const keep = s.where === 'screen' ? ['widgets.js'] : s.where === 'board' ? { diagram: ['drawing.js'], chart: ['drawing.js', 'pictures.js'], picture: ['art.js'], hologram: ['holo.js'] }[s.thing] || [] : s.thing === 'code' ? ['code'] : ['sheets', 'documents', 'drawing', 'code'];
  const grid = /excel|sheet/.test(s.program || ''), paper = /word|docs/.test(s.program || '');
  return { wants: s.where === 'screen' ? 'widgets.js' : grid ? 'sheets' : paper ? 'documents' : '', drops: (key) => RIVALS.has(key) && !keep.includes(key) };
}

/** Something is asked for, rather than said, answered or asked about. */
const begins = (raw) => {
  const t = plainly(raw), s = sense(raw);
  if (!t.includes(' ') || /^\w+(?: \w+)? (?:it|that|them)\b/i.test(t)) return !!s && s.thing !== 'question' && s.thing !== 'command'; // "pause it", "continue" go on with what is there
  return s ? s.thing !== 'question' : !!wish(t).verb || HANDS.test(t) || /^(?:open|launch|start)\b/i.test(t);
};
/** A wording that left room for two things. Whoever says "timer" and then wants an alarm has changed their mind, and taught him nothing. */
const vague = (raw) => {
  const s = sense(raw);
  return !!wish(plainly(raw)).verb && (!s || (s.thing !== 'question' && s.thing !== 'command' && s.where !== 'program' && (s.sure < SURE || s.where === 'board' || s.short === 'date' || s.short === 'card')));
};

// What the corrections have taught him counts for the notes to the model too. Set by ../parts/sense.js.
const taught = { read: null };
const meant = (text) => (taught.read || sense)(text);

module.exports = { ANOTHER_TIME, taught, meant, begins, vague, sense, plainly, wish, lengthOf, correction, wording, lineFor, rightNotes, names, countdownTo, placeIn, SURE };
