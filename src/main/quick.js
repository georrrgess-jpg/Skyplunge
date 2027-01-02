'use strict';
// Small talk, sums and weather questions that Bob answers by himself, and the
// test for which other questions can skip the screen.

const { figures, onceOver } = require('./language');
const { timeMaths } = require('./time-maths');
const { confides, reacts, waits, orders, ANYBODY, WONDER, HOLDS_ON } = require('./sense/talk');
const { sense } = require('./sense/kind');
const { advises } = require('./sense/advice');
const { judged, replies } = require('./sense/told');
const { question: asked } = require('./crew/conditions');
const { late } = require('./late');
const making = late(() => require('./craft/wish')); // most of what is said never asks it

/** One of them, and not the one they have just heard. */
const pick = (list) => {
  const left = list.length > 1 ? list.filter((x) => x !== pick.last) : list;
  return (pick.last = left[Math.floor(Math.random() * left.length)]);
};

const NAMES = "(?:bob|buddy|there|man|mate|friend|skydive|bobby|pal|dude|bro|love|dear|my friend)";
const TALK = [
  [new RegExp(`^(?:hi|hey|hello|hiya|howdy|yo|heya|what's up|whats up|sup|good (?:day|evening|afternoon))(?:[ ,]+${NAMES})*$`, 'i'), ['Hello. What can I do for you?', 'Hi. What are we working on?', 'Hello, good to see you. What’s first?'], 'wave'],
  [new RegExp(`^(?:good )?morning(?:[ ,]+(?:to you|${NAMES}))*$`, 'i'), ['Good morning. What’s first today?', 'Good morning. Ready when you are.'], 'wave'],
  [new RegExp(`^(?:(?:hi|hey|hello)[ ,]+(?:${NAMES}[ ,]+)?)?(?:how are you(?: doing)?(?: today)?|how's it going|how are things|you good)(?:[ ,]+${NAMES})?$`, 'i'), ['Doing well, thank you. What’s next?', 'Very well, thank you. What can I take off your hands?'], 'happy'],
  [new RegExp(`^(?:thanks|thank you|cheers|ta|ta very much|(?:thanks|cheers) very much|good (?:boy|lad|bot)|thanks a (?:lot|bunch|million)|thank you so much|many thanks|much appreciated|nice one|good job|well done|great job|awesome,? thanks?|(?:you're|you are) (?:the best|a star|a legend|a lifesaver|amazing|awesome|brilliant|great|so helpful))(?:[ ,]+(?:so much|${NAMES}))*$`, 'i'), ['You’re welcome.', 'My pleasure.', 'Any time.', 'Glad that helped.'], 'happy', true],
  [/^(?:who are you|what are you|what are you called|what's your name|introduce yourself)$/i, ['I’m Bob, your assistant on this PC. Tell me what you want done, and I do it on your screen or explain it.'], 'wave'],
  [/^(?:are you (?:a )?(?:robot|human|person|real(?: person)?|(?:an )?ai|machine|alive)|are you an ai)$/i, ['I’m software, not a person. I’m Bob, and I live at the top of your screen.'], 'happy'],
  [/^(?:(?:i'm |i am |so |very )?sorry(?: about that)?|my (?:bad|mistake)|oops|whoops)$/i, ['No harm done.'], 'happy'],
  [/^(?:(?:actually|no|oh)[ ,]+)*(?:don't|do not) worry(?: about (?:it|that))?$/i, ['Okay.'], 'happy', false, true],
  [/^(?:(?:no|sorry|oh)[ ,]+)*(?:not you|i (?:didn'?t|don'?t) mean you|(?:that|it) (?:wasn'?t|was not) (?:for|meant for) you)(?:[ ,.]+(?:i(?:'m| am| was| meant) (?:(?:talking|speaking|on the phone) (?:to|with) )?[\p{L}' ]{2,30}|(?:bob|sorry|thanks)))*$|^i(?:'m| am| was) (?:just )?(?:talking|speaking) (?:to|with) (?!you\b)[\p{L}' ]{2,30}$/iu, ['Okay.'], 'happy', false, true],
  [/^(?:(?:no|nah|nope)[ ,]+)?(?:no,? thanks|no thank you|nothing(?:,? (?:thanks|never ?mind))?|(?:it'?s|that'?s|i'?m) (?:fine|okay|ok|all right|alright|good)(?: thanks)?|leave it)$/i, ['Okay.'], 'happy', false, true],
  [/^(?:what (?:else )?(?:things )?can i ask(?: you)?(?: to do| for)?|what can you (?:do|help(?: me)? with)(?: for me)?|what do you do|help(?: me)?|how can you help(?: me)?|what are you able to do)$/i, ['I can work in your documents, spreadsheets, email, browser and code, look things up, and carry a whole job through from start to finish. Just tell me what you need.'], 'happy'],
  [/^(?:are you there|you there|can you hear me|are you (?:still )?(?:there|listening|awake|on|working)|(?:do|did) you hear me)$/i, ['Yes, I’m listening.', 'I’m here. What can I do for you?'], 'wave'],
  [new RegExp(`^(?:good night|goodnight|night night|night|bye|bye bye|goodbye|see you(?: later)?|see ya)(?:[ ,]+${NAMES})*$`, 'i'), ['Goodbye for now.', 'See you soon.'], 'wave'],
];
const WAITING = ['Take your time.', 'No rush.'], PLEASED = ['Glad you like it.', 'Good to hear.'];
/** Lines worth learning to say before they are needed. */
const LINES = [...TALK.flatMap((t) => t[1]), ...WAITING, ...PLEASED];

/** @param recent true when Bob just did something; "thanks" is only for him then */
function smallTalk(text, { recent = true, busy = false } = {}) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:hey |hi |ok |okay )?bob[,.!]+\s*(?=\w)/i, '');
  if (/^(?:hey |hi |ok |okay )?bob$/i.test(t)) return { answer: pick(TALK[0][1]), mood: 'wave' };
  for (const [re, answers, mood, afterwards, idle] of TALK) if (re.test(t) && !(idle && busy)) return afterwards && !recent ? null : { answer: pick(answers), mood };
  if (waits(t) || (!busy && HOLDS_ON.test(t))) return { answer: pick(WAITING), mood: 'wave' };
  if (recent && reacts(t)) return { answer: pick(PLEASED), mood: 'happy' };
  return null;
}

// --- sums --------------------------------------------------------------------
/** "a hundred and twenty", "two and a half", "one point five": all of them in figures. */
function digits(text) {
  const t = figures(text.toLowerCase().replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\bhalf of\b/g, '0.5 *').replace(/\b(?:a|one) third of\b/g, '(1/3) *').replace(/\b(?:a|one) quarter of\b/g, '0.25 *').replace(/\b(?:three|3) quarters of\b/g, '0.75 *').replace(/\b(?:two|2) thirds of\b/g, '(2/3) *'));
  return t.replace(/\b(\d+) and (a half|(?:a|1) quarter|3 quarters)\b/g, (_, n, part) => Number(n) + (/half/.test(part) ? 0.5 : /^3/.test(part) ? 0.75 : 0.25)).replace(/\b(\d+) point (\d(?: \d)*)\b/g, (_, a, b) => `${a}.${b.replace(/ /g, '')}`);
}

/** Works out + - * / ^ ( ) without ever running text as code. */
function calculate(s, { safe = false } = {}) {
  const tokens = s.match(/\d+(?:\.\d+)?|\.\d+|[-+*/^()√]/g) || [];
  if (tokens.join('') !== s.replace(/\s+/g, '')) return null;
  // A later reciprocal can turn an invalid intermediate into a finite
  // answer. For instance, 1 / (1 / 0) must not be reported as zero.
  const checked = (v) => {
    if (!Number.isFinite(v) || (safe && Math.abs(v) > Number.MAX_SAFE_INTEGER)) throw 0;
    return v;
  };
  let i = 0;
  const atom = () => {
    const t = tokens[i++];
    if (t === '(') {
      const v = sum();
      if (tokens[i++] !== ')') throw 0;
      return v;
    }
    if (t === '-') return -power();
    if (t === '√') return checked(Math.sqrt(atom()));
    if (t === undefined || !/\d/.test(t)) throw 0;
    return checked(Number(t));
  };
  const power = () => {
    const a = atom();
    return tokens[i] === '^' ? (i++, checked(a ** power())) : a;
  };
  const product = () => {
    let a = power();
    while (tokens[i] === '*' || tokens[i] === '/') a = checked(tokens[i++] === '*' ? a * power() : a / power());
    return a;
  };
  const sum = () => {
    let a = product();
    while (tokens[i] === '+' || tokens[i] === '-') a = checked(tokens[i++] === '+' ? a + product() : a - product());
    return a;
  };
  try {
    const v = sum();
    return i === tokens.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

function result(v) {
  if (!Number.isFinite(v)) return null;
  const n = Number(v.toPrecision(10));
  return { answer: `${n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) < 1 ? 6 : 3 })}.`, mood: 'happy' };
}

// Sharing a bill can leave a cent or two. Offer shares that add up to the
// original amount instead of rounding everyone's share the same way.
function splitAmount(t) {
  const m = /^(?:split (.+?)|(.+?) split) (?:(?:into )?(\d+) (?:equal )?(?:ways|parts)|(?:by|between|among) (\d+)(?: (?:people|persons|friends|of us|ways|kids|children))?)$/.exec(t);
  if (!m) return null;
  const n = Number(m[3] || m[4]);
  const amount = /^([£$€] ?)?(\d+(?:\.\d+)?)(?: (pounds?|dollars?|euros?|quid|bucks?))?$/.exec(m[1] || m[2]);
  if (!amount || !Number.isSafeInteger(n) || n < 1) return null;
  const [, sign, total, name] = amount;
  if (!sign && !name) return result(Number(total) / n);
  const [whole, fraction = ''] = total.split('.');
  if ((sign && name) || fraction.length > 2) return null;
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) return null;
  const extra = cents % n, each = Math.floor(cents / n);
  if (!extra) return result(each / 100);
  const currency = sign?.trim() || (/^(?:pound|quid)/.test(name) ? '£' : /^euro/.test(name) ? '€' : '$');
  const shares = (count, value) => `${count} share${count === 1 ? '' : 's'} of ${currency}${(value / 100).toFixed(2)}`;
  return { answer: `${shares(n - extra, each)} and ${shares(extra, each + 1)}.`, mood: 'happy' };
}

// Read number words together first. The "and" in "one hundred and five"
// belongs to one number. Only an explicit list accepts more than two values.
function wordSum(expression) {
  const t = digits(expression).replace(/\bminus (?=\d)/g, '-');
  if (/\bsplit\b/.test(t)) return splitAmount(t);
  const pair = /^(add|subtract|take|(?:the )?(?:sum of|product of|difference between)) (-?\d+(?:\.\d+)?) (and|to|from|away from) (-?\d+(?:\.\d+)?)$/.exec(t);
  if (pair) {
    const [, op, first, link, last] = pair, a = Number(first), b = Number(last);
    if (op === 'subtract') return link === 'from' ? result(b - a) : null;
    if (op === 'take') return link === 'away from' ? result(b - a) : null;
    if (link !== 'and' && !(op === 'add' && link === 'to')) return null;
    return result(/product/.test(op) ? a * b : /difference/.test(op) ? Math.abs(a - b) : a + b);
  }
  const single = /^(double|twice|triple|halve) (-?\d+(?:\.\d+)?)$/.exec(t);
  if (single) return result(Number(single[2]) * ({ double: 2, twice: 2, triple: 3, halve: 0.5 })[single[1]]);
  const list = /^(add up|(?:the )?(?:average(?: of)?|mean of|total of|sum of)) (.+)$/.exec(t);
  if (list) {
    const parts = list[2].replace(/,? and (?=[^,]+$)/, ', ').split(/, */);
    if (parts.length < 2 || parts.length > 20 || !parts.every((s) => /^-?\d+(?:\.\d+)?$/.test(s))) return null;
    const total = parts.reduce((v, s) => v + Number(s), 0);
    return result(/average|mean/.test(list[1]) ? total / parts.length : total);
  }
  return null;
}

function sums(text) {
  // Keep a leading minus sign. The general command cleaner also treats it
  // as punctuation, which changes the answer to "please, -5 plus two".
  text = text.trim().replace(/[‘’]/g, "'").replace(/[?.!=\s]+$/, '')
    .replace(/^(?:(?:hey|hi|ok|okay)[ ,]+)?bob[ ,.!]+/i, '')
    .replace(/^(?:please[ ,]+)?(?:(?:can|could|would|will) you (?:please )?)?(?:tell me )?/i, '')
    .replace(/(?:[ ,]+(?:for me|please|thanks|bob))+$/i, '');
  const time = timeMaths(text);
  if (time) return { answer: `${time}.`, mood: 'happy' };
  if (/(?:third|quarter)s? of/i.test(text) && !/of (?:£|\$|€)?(?:\d|[a-z -]*(?:ty|teen|ten|dred|sand|one|two|three|four|five|six|seven|eight|nine|twelve|eleven)\b)[^a-z]*[a-z -]*$/i.test(text)) return null;
  text = text.trim().replace(/^divide (?:[£$€])?(\S.*?)(?: (?:pounds|dollars|euros|quid|bucks))? (?:by|between|among) ([\w -]+?)(?: (?:people|persons|friends|of us|ways|kids|children))?$/i, (all, a, b) => (/^(?:\d[\d,.]*|[a-z -]+)$/i.test(a) ? `what is ${a} divided by ${b}` : all)).replace(/^multiply (.+) by (.+)$/i, 'what is $1 times $2');
  const question = text
    .replace(/^what does (.+) equal$/i, 'what is $1')
    .replace(/^(what(?:'s| is)|how much is) (.+) equal to$/i, '$1 $2');
  const m = /^(?:what(?:'s| is| are)|how much is|calculate|work out|compute)?\s*(.+)$/i.exec(question);
  if (!m) return null;
  const expression = m[1];
  if (/^(?:add|subtract|take|twice|double|triple|halve|(?:the )?(?:sum of|product of|difference between|mean of|average|total of)) |\bsplit\b/i.test(expression)) return wordSum(expression);
  if (!/\d|\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|\w+ty|half|hundred)\b/i.test(expression)) return null;
  // "555-1234", "9/11" and "one and two" are not sums. It takes a word, a sign that means nothing else, or spaces.
  const asks = /^(?:what|how|calc|work|comp)/i.test(text.trim());
  const clear = /\d ?[+*×÷^] ?\d|√|\d ?%|\b(?:plus|minus|less|take away|times|multiplied by|divided by|over|percent|per cent|square root|squared|cubed|to the power of|half of|(?:a|one|two|three|1|2|3) (?:thirds?|quarters?) of)\b/i;
  if (!clear.test(expression) && !(asks && /\d [-/x] \d/.test(expression))) return null;
  const s = digits(expression)
    .replace(/(\d+(?:\.\d+)?) ?(?:%|percent|per cent) of/g, '($1/100) *')
    .replace(/\b(?:the )?square root of\b/g, '√')
    .replace(/\bplus\b/g, '+') // an "and" that is left over could mean anything
    .replace(/\b(?:minus|less|take away)\b/g, '-')
    .replace(/\b(?:times|multiplied by)\b|[×x](?= ?\d)/g, '*')
    .replace(/\b(?:divided by|over)\b|÷/g, '/')
    .replace(/\bsquared\b/g, '^2')
    .replace(/\bcubed\b/g, '^3')
    .replace(/\bto the power of\b/g, '^');
  if (!/[-+*/^√]/.test(s) || /^\s*-?\s*[\d.]+\s*$/.test(s)) return null;
  return result(calculate(s));
}

// --- weather -------------------------------------------------------------------
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const WHEN = `(?:right now|now|outside|(?:later )?(?:today|tonight)|later(?: on)?|this (?:morning|afternoon|evening)|tomorrow(?: (?:morning|afternoon|evening|night))?|this week|this weekend|the weekend|(?:on |this )?(?:${DAYS.join('|')}))`;
const WEATHER = new RegExp(
  [
    "^(?:what(?:'s| is| will)|how(?:'s| is)|tell me|check|get|give me|show me)(?: the| me the)? (?:weather|temperature|temp|forecast)(?: forecast)?(?: be)?(?: like| looking| going to (?:be|do)| doing)*",
    '^(?:the )?(?:weather|forecast)(?: forecast)?',
    "^(?:is it(?: still)?|will it(?: be| still be)?|is it going to(?: be)?)(?: be)? (?:rain(?:ing|y)?|snow(?:ing|y)?|cold|hot|warm|sunny|windy|nice)",
    '^(?:will it|is it going to)(?: be| stay| get)? (?:wet|dry|icy|frosty|foggy|stormy|freez(?:e|ing)|slippery)|^is it (?:icy|frosty|foggy|freezing|slippery)(?= (?:outside|out|today|tonight|this|in)\\b)',
    "^(?:what(?:'s| is| will)|how(?:'s| is)) it (?:be )?(?:like |looking )?(?:outside|outdoors|out(?: there)?)(?![\\w ]*\\b(?:of|for|with|on the)\\b)",
    "^(?:do|will|should) i (?:need|bring|take|wear|get)(?: an| a| my)? (?:umbrella|brolly|jacket|coat|sunscreen)",
    '^how (?:hot|cold|warm) (?:is it|will it be|is it going to be)',
  ].join('|'),
  'i',
);

/**
 * "Will it rain in Paris tomorrow afternoon?" to { place, when, about, part } or null.
 * @param forBob false when they may be talking to someone else; then "is it cold?" doesn't count
 */
function weatherQuestion(text, { forBob = true } = {}) {
  let t = text.trim().replace(/[‘’]/g, "'").replace(/[?.!\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay)[ ,]+)?(?:bob|skydive)?[ ,]*/i, '').replace(/\s+(?:please|for me|bob)$/i, '');
  t = asked(t).replace(/\?$/, '') || t; // "check if it's raining tomorrow"
  const m = WEATHER.exec(t);
  const named = m && /weather|forecast|temp/i.test(m[0]);
  if (!m || !(named || forBob)) return null;
  let rest = t.slice(m[0].length).trim();
  let when = 'now', part = '';
  const w = new RegExp(`(?:^|\\s)(?:for |in )?(${WHEN})(?=\\s|$)`, 'i');
  for (let i = 0; i < 2; i++) {
    const hit = w.exec(rest);
    if (!hit) break;
    const said = hit[1].toLowerCase().replace(/^(?:on|this) (?=\w+day$)/, '').replace(/^later (?=to)/, '');
    const of = /^(?:this |tomorrow )(morning|afternoon|evening|night)$|^(tonight|later)/.exec(said);
    if (of) part = of[1] || of[2]; // of the day
    if (!['now', 'right now', 'outside'].includes(said)) when = /weekend/.test(said) ? 'weekend' : /week/.test(said) ? 'week' : of ? (/^tomorrow/.test(said) ? 'tomorrow' : 'today') : said;
    rest = `${rest.slice(0, hit.index)} ${rest.slice(hit.index + hit[0].length)}`.trim();
  }
  let place = '';
  if (rest) {
    const p = (/weather|forecast/i.test(m[0]) ? /^(?:in|for|at|over in|around|near) ([\p{L}][\p{L} .,'-]{1,40})$/iu : /^(?:in|over in|around|near) ([\p{L}][\p{L} .,'-]{1,40})$/iu).exec(rest);
    if (!p) return null;
    place = p[1].replace(/^(?:the )?(?:city of )?/i, '').trim();
    if (/^(?:here|my (?:area|city|town|location)|outside|town)$/i.test(place)) place = '';
    if (place && /^(?:the|my|this|that|your|our|his|her|a) /i.test(p[1])) return null; // "in the fridge"
  }
  const about = /icy|frosty|freez|slippery/i.test(m[0]) ? 'ice' : /\bdry\b/i.test(m[0]) ? 'dry' : /rain|umbrella|brolly|\b(?:wet|stormy)\b/i.test(m[0]) ? 'rain' : /snow/i.test(m[0]) ? 'snow' : /jacket|coat|cold|hot|warm|temp/i.test(m[0]) ? 'temperature' : 'all';
  return { place, when, about, ...(part && { part }) };
}

// --- which questions can skip the screen -------------------------------------------
const ASKS = /^(?:who|what|when|where|why|how|which|whose|is|are|was|were|do|does|did|can|could|should|would|will|has|have|am|tell me|explain|define|translate|convert|name|give me|recommend|suggest|say|spell|sing|tell|compare|describe|summari[sz]e the (?:book|movie|film|history)|what's|who's|where's|how's|i'm|i feel|i am|let's talk|any)\b/i;
const NEEDS_EYES = /\b(?:this|that|these|those|here|screen|page|tab|tabs|window|windows|click|button|menu|icon|cursor|mouse|selected|highlighted|clipboard|desktop|taskbar|my (?!name is|favou?rite)\w+|open|opened|close|closed|file|files|folder|document|spreadsheet|email|emails|inbox|calendar|show me|draw|circle|(?<!\b(?:nought|naught|zero|one|two|three|four|five|six|seven|eight|nine|ten|\w+teen|\w+ty) )point|drawing|bubble|install|installed|download|downloaded|settings?|turn (?:on|off|up|down)|see|look(?:ing)? at|read|it|them|mails?|emailed|texted|messaged|did i|(?<=^)do i have(?! to)|how (?:much|many) .{1,30} do i have|have i got|are we free|am i (?:free|busy|online|offline|connected)|(?:which|what) (?:printer|network|wi-?fi|account) am i|(?:storage|disk space|space) (?:is|do i|have i|left)|bluetooth (?:is )?(?:on|off)|the (?:meeting|appointment)|in the background|(?:slack|teams|whatsapp) messages?|messages? (?:on|in|from)|the (?:\w+ )?monitor|(?:wr[oi]te|written|replied|reply|answer(?:ed)?|respond(?:ed)?|got back)(?: to me| back| yet))\b|\b(?:did|has|have) .{2,30} (?:replied|answered|responded|written)\b/i;
// Theirs, though no such word is in it: a cell or a total in their sheet, what to press next, a paper they have, a connection, a rule for later.
const THEIRS = /\b(?:mistakes?|typos?|errors?|misspel\w+) in (?:there|it|this|that)$|\bremind me\b|\bthing i (?:just )?copied$|\bcell [a-z]{1,2}\d{1,4}\b|\b(?:is|are|was) in (?!g(?:7|8|20)\b)[a-z]{1,2}\d{1,4}$|^what's in (?!g(?:7|8|20)\b)[a-z]{1,2}\d{1,4}$|\bcolumn [a-z]$|\brow \d{1,4}$|^what(?:'s| is) the (?:grand |sub ?)?(?:total|sum|average)$|^i(?:'m| am) (?:done|finished) with (?:the|my)\b|^when(?:'s| is) (?:the|my|our) (?:dentist|doctor|appointment|interview|exam|test|call|meeting|flight|train|party|haircut|deadline|viewing|delivery)\W*$|\b(?:do|should|must) i (?:press|click|tap|choose|pick|do) (?:now|next|then)\b|\bwhere i (?:was|left off)\b|^when i (?:say|press|click|open|type)\b|\b(?:wi-?fi|internet|network|vpn|printer|microphone|webcam|camera) (?:on|off|down|working|connected|slow|online|offline)\b|^how (?:long|much)(?:'s| is) left$|^i(?:'ve| have| just)? (?:lost|deleted|closed) (?:the|a|an|all) (?:\w+ )?(?:letter|text|essay|report|message|note|picture|photo|table|sheet|draft|form)\b|^(?:when|what|how much|who)(?:'s| is| was) the (?:invoice|bill|receipt|contract|lease|letter|report|form|order)\b/i;
// "What does she want?", with nobody named: whoever it is was in a mail or is on the screen.
const WHO_IS_MEANT = /^(?:\w+ (?:does|did|is|was|has|will|would|should)|\w+'s|is|does|did|has|was|will) (?:he|she)\b|^what (?:just )?happened\W*$|^what(?:'s| is|’s) on(?:\W*$| (?:for |on )?(?:today|tomorrow|tonight|this|next|mon|tues|wednes|thurs|fri|satur|sun))/i;
const FOLLOW_UP = /^(?:and|what about|how about|why|really|are you sure|who|when|where|how|which|more|tell me more|go on|another one|in \w+)\b/i;

const MAKES = new Set(['timer', 'interval', 'pomodoro', 'stopwatch', 'countdown', 'clock', 'timetable', 'plan', 'cards', 'table', 'progress', 'score', 'note', 'habits', 'counter', 'diagram', 'chart', 'picture', 'hologram', 'sheet', 'slides']);

/** "I want a small picture that is moving. What do you call this, a gif?": they want it made, and the question is beside that. */
const WANTS = /^(?:(?:so|well|hi|hey|bob|and|now)[ ,]+)*(?:i|we)(?:'d| would)? (?:want|need|like) (?!to\b|you\b|help\b|advice\b)/i;
const WHAT_NAME = /\b(?:how|what)(?:'s|’s)? (?:do |does |is |would |did )?(?:you|one|people|they|it|this|that|these|those)\b.*\bcall(?:ed)?\b|\bwhat(?:'s|’s| is) the (?:word|name) for\b/i;
const wantsMade = (text) => WHAT_NAME.test(text) && making.sentences(text).some((s) => !/\?$/.test(s) && WANTS.test(s.replace(/[‘’]/g, "'")) && (making.described(s).length > 0 || making.named(s)));

// "Find out whether it's legal to park on grass": an order to look, and what is asked is a plain question. Who somebody is or what they did is not.
const FINDS = /^(?:(?:can|could|would|will) you )?(?:please )?(?:find out|look up(?= (?:if|whether)\b))(?: for me)? (?=(?:what|when|where|why|how|which|if|whether)\b)/i, SOMEBODY = /^(?:if|whether) \p{Lu}\p{L}+ (?:has|had|is|was|will|can|could|wants|did|does|got|needs|knows|\p{L}+ed)\b/u;
/** "whether it's legal" -> "is it legal" */
const asAsked = (t) => t.replace(/^(?:if|whether) (it|that|there|this)['’]s /i, 'is $1 ').replace(/^(?:if|whether) /i, 'is ');

/** "Is it a good price?", and that is all: nothing says what "it" is, so it stands before them. "Is it okay to freeze milk" says it. */
const WHATEVER_IT_IS = /^(?:is|was|are|were|isn't|aren't) (?:it|that|this|they) (?:really |actually |still |even |any |such )*(?:an? )?(?:too )?(?:good|bad|okay|ok|normal|fair|decent|better|worse|best|safe|weird|worth it)(?: (?!(?:to|if|when|for|that|idea|as|than|in|on|at|with|how)\b)[\w-]+)?(?=\s*(?:$|[,.?!]| and (?:what|how|does|is|should|why|would)\b))/i;
/** @param after true when the last thing Bob did was answer such a question */
function isQuestion(text, { after = false } = {}) {
  const t = text.trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|so|um|and)[ ,]+)*(?:bob[ ,.!]+)?(?:(?:can|could|would) you (?:please )?(?=tell|explain|define|translate|convert|name|give|recommend|suggest|say|spell|sing))?/i, '');
  if (!t || onceOver(t)) return false;
  if (!after && WHATEVER_IT_IS.test(t)) return false;
  const told = judged(text); // how things are, and then the question: what is asked decides, see sense/told.js
  if (told) return told === 'known' && !wantsMade(text);
  if (FINDS.test(t)) { const asks = t.replace(FINDS, ''); return !SOMEBODY.test(asks) && !/\band (?:then )?\w+ (?:it|them|that|me|the|my)\b/i.test(asks) && isQuestion(asAsked(asks)); }
  if (after && replies(text)) return true;
  if (t.length > (advises(t) ? 400 : 300)) return false;
  if (orders(text)) return false;
  // "Give me a checklist for moving out" is a thing to be made, "give me a list of planets" can be said.
  if (/^(?:give me|any|name) /i.test(t)) {
    const s = sense(t);
    if (s?.check || MAKES.has(s?.thing)) return false;
  }
  if (THEIRS.test(t.replace(/[.!?\s]+$/, ''))) return false;
  if (confides(text) || ANYBODY.test(t)) return true;
  if (WONDER.test(t)) return isQuestion(asAsked(t.replace(WONDER, '')), { after });
  if (after && (FOLLOW_UP.test(t) || /^and\b/i.test(text.trim())) && t.split(/\s+/).length <= 9 && !/\b(?:screen|page|click|open|tab|window)\b/i.test(t)) return true;
  // How something works is better shown than told, see packs/explain.js.
  if (/^(?:explain (?:to me )?(?:how|the process|what happens)\b|how (?:do|does) (?!you\b|i\b|we\b|one\b).{2,60}(?<!\bto) works?\??$|(?:describe|tell me) how .{2,60}(?<!\bto) works?\b)/i.test(t)) return false;
  // So is money that depends on a rate and a time: its numbers can be pulled on the board.
  if (/^(?:what if|what (?:would|will)|how much (?:would|will|do|can))\b.*\b(?:loan|mortgage|sav(?:e|ed|ings)|invest(?:ed)?|interest)\b.*\d|^(?:what|how much)\b.*\d.*\b(?:loan|mortgage|interest)\b/i.test(t)) return false;
  if (/^(?:do|have) (?!you\b|i\b|we\b|they\b|people\b|\w+s\b)/i.test(t)) return false; // "do the dishes" is an order
  // "Say hello in the letter" and "tell Sam I'm late" are to be written somewhere, "say hello in Spanish" and "tell a joke" are not.
  if (/^(?:say|spell)\b.*\b(?:in|into|on|to|at) (?:the|my|our|a|an|his|her|their) (?:\w+ )?(?:letter|chat|message|notes?|mail|text|box|doc|cell|sheet|table|form|field|group|meeting|reply|comments?|thread|channel|slide|line|end|top|bottom|card)\b/i.test(t) || /^tell (?!me\b|us\b|an?\b|the\b|another\b|one\b|some\b|jokes?\b|stories\b)\w/i.test(t)) return false;
  if (advises(t)) return true; // "my boss" and "my carpet" are not on the screen, see sense/advice.js
  return ASKS.test(t) && !NEEDS_EYES.test(t) && (after || !WHO_IS_MEANT.test(t));
}

module.exports = { smallTalk, sums, calculate, weatherQuestion, isQuestion, LINES };
