'use strict';
// One splitter for several wishes in one breath, asked before any skill sees the sentence. Reminders, notes, facts, lists, searches
// and dictated text take words of theirs along, and would swallow what comes after them: "remind me tomorrow to call the bank and
// set a timer for 10 minutes" was one reminder with all of it as its text.
//
// It cuts where three things hold: what follows begins as an order or a question, it is understood here by itself, and it cannot
// belong to what stands before it. Whether it can depends on what the first half is (kindOf), what the second is (sortOf) and how
// they are joined. "Remind me to call Mum and close the garage" is one reminder. Where both readings hold, the sentence stays whole,
// so that no word is lost, and he asks whether to do the second as well.
const { understood } = require('../later');
const { straight } = require('../language');
const { unquoted } = require('../crew/clauses');
const { WHERE: SCENE } = require('../crew/opening');
const { NAMES } = require('../plainer');

const LONGEST = 300, MOST = 8;
const AT_IT = "(?:while|since|as) (?:you(?:'re| are)|your|ur) (?:at it|there|up|on it)|when(?:ever)? you(?:'re| are) (?:done|finished|ready)(?: with that)?|after that|afterwards?|on top of that|one more thing|another thing|and another thing";
/** What stands between two wishes: a full stop, a comma, "and", or more. */
const JOINT = new RegExp(`(?<!\\b(?:a\\.?m|p\\.?m|st|dr|mr|mrs|ms|no|vs|etc|e\\.g|i\\.e))(?:\\s*[.;!?…]+\\s+|\\s*,\\s*|\\s+(?=(?:and|oh|then|also|plus|${AT_IT})(?![\\w'])))(?:(?:and|oh|ah|um+|uh+|then|also|plus|${AT_IT})(?![\\w'])[\\s,:]*)*`, 'gi');
/** Said to him, so it is a wish of its own whatever stands before it. */
const TO_HIM = new RegExp(`^(?:(?:just|maybe|also|then) )*(?:(?:can|could|would|will) (?:you|u|ya)\\b|please\\b|${NAMES}[ ,]|(?:i(?:'d| would)? (?:want|need|like)) you to\\b|do me a favou?r\\b)|,? please$`, 'i');
const POLITE = new RegExp(`^(?:(?:just|maybe|also|then|please|kindly|quickly|real quick|(?:can|could|would|will) (?:you|u|ya)|${NAMES}|(?:i(?:'d| would)? (?:want|need|like)) you to|do me a favou?r and)[\\s,]+)+`, 'i');
const TAIL = new RegExp(`(?:[\\s,]+(?:please|pls|thanks|thank you|cheers|real quick|quickly|${NAMES}))+$`, 'i');

const ORDER = /^(?:(?:at|in|on|every|tomorrow|tonight|after|by)\b.{0,30} (?:remind|wake) me|open|close|start|launch|stop|quit|shut|exit|play|pause|resume|skip|mute|unmute|turn|switch|set|put|add|stick|chuck|pop|throw|remind|remember|note|make|take|create|write|jot|give|get|show|read|tell|find|search|google|look|check|go|pull|bring|cancel|clear|delete|remove|tick|cross|wake|lock|minimi[sz]e|maximi[sz]e|hide|move|snap|copy|paste|save|print|scroll|zoom|press|hit|type|say|send|reply|translate|convert|calculate|re-?format|format|tidy|sort out|summari[sz]e|compare|research|re-?name|draw|design|explain|block (?:out |off )?(?:the |my |an? |\d|half|two|tomorrow|tonight|\w+day)|pencil|schedule|install|update|fix|finish|edit|rewrite|proofread|work out|flip|roll|toss|run|begin|raise|lower|increase|decrease|dim|enable|disable|connect|disconnect|log|empty|undo|redo|refresh|reload|louder|quieter|next|previous|volume|brightness|dark mode|light mode|night light|wi-?fi|bluetooth|don'?t|an? |(?:[\w'-]+ ){1,2}(?:timer|alarm)s? (?:for |at |of )?(?:\d|an? |half |quarter |(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty)\b))\b|^\d+ (?:second|minute|hour)/i;
// "Do my weekly invoice" and "have a look" are orders, "do I need a coat" and "have they won" are questions.
const QUESTION = /^(?:(?:what|how|who|when|where|which|why|is|are|am|does|did|any|has|will)(?:'s|'re)?|(?:do|have)(?= (?:i|you|we|they|any(?:one|body|thing)?|people|these|those)\b))\b/i;
/** A question is a wish of its own, whoever answers it. */
const asking = (t) => QUESTION.test(t.replace(/^(?:and|so) /i, ''));

// --- what the second half is ------------------------------------------------------------------------------
const A_LIST = "(?:to|on|onto|in) (?:the|my|our|that) (?:[\\w'-]+ ){0,3}lists?";
const ENDS_ON_LIST = new RegExp(`${A_LIST}$`, 'i');
/** A clock or a line on a list: nobody's chore but his own. */
const HIS_CLOCK = new RegExp(`^(?:(?:set|start|put on|make|give me|create|run|begin|do|cancel|stop|pause) .{0,60}\\b(?:timers?|alarms?|stopwatch|countdown|pomodoro)\\b.*|(?:an? )?[\\w-]+(?: and a half)?[ -](?:second|minute|hour)s? (?:timer|countdown)\\b.*|wake me\\b.*|remind me\\b.*|(?:add|put|write|stick|chuck|pop|throw|jot|get) .+ ${A_LIST})$`, 'i');
/** "Add a meeting with Sam tomorrow at ten" goes into their calendar; to book or to arrange one may be the chore that they want to be reminded of. */
const MEETS = /^(?:add|put) (?:an? |my |the )?(?:[\w'-]+ ){0,3}(?:meeting|appointment|event)\b(?=.*\b(?:at|on|tomorrow|today|tonight|next|this)\b)/i;
const SOUND = /^(?:(?:un)?mute\b(?! (?:the )?(?:phone|tv|call|meeting)).*|(?:turn|switch) (?:it|that|this|(?:the |my )?(?:sound|volume|music|audio)) (?:up|down|off|on)\b.*|(?:turn|switch) (?:up|down|off) (?:the |my )?(?:sound|volume|music|audio)\b.*|(?:set |put )?(?:the )?volume\b.*|louder|quieter|(?:pause|resume|stop) (?:the |my )?(?:music|song|video|playback)|(?:play the )?(?:next|previous) (?:song|track)|skip (?:this|the) (?:song|track))$/i;
const NOW = /^(?:(?:dim|brighten) (?:the |my )?(?:screen|display)|(?:take|grab|make) a screenshot\b.*|(?:turn|switch) (?:on|off) (?:the )?(?:dark|light) mode|(?:turn|switch) (?:the )?(?:dark|light) mode (?:on|off)|(?:dark|light) mode(?: on| off)?)$/i;
const OPENS = /^(?:open|launch|start|go to|switch to|pull up|bring up|show me|close|quit|exit|google|search|look up|play|turn|switch|enable|disable|log)\b/i;
/** What cannot simply be taken back. */
const HARSH = /^(?:close|quit|exit|kill|shut|lock|log|sign|restart|reboot|sleep|delete|remove|clear|empty|cancel|send|reply|e-?mail|buy|order|pay|post|(?:turn|switch) (?:off )?(?:the |my )?(?:pc|computer|laptop|screen|monitor|wi-?fi|bluetooth|internet))\b/i;
const HANGS = /\b(?:it|that|this(?! (?:week|weekend|morning|afternoon|evening|month|year|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)|them|these|those|(?<!\b(?:is|are) )there|(?:the|that|this|other|last|first|second) ones?|both|him|her)\b/i;
/** "What time is it", "is it going to rain": this "it" stands for nothing that was said before. */
const NO_IT = /\b(?:the (?:same )?way|like|how|as) (?:[\w'-]+ )?[\w'-]+ (?:likes?|wants?|needs?|does|did|had|has|prefers?) (?:it|them|that)\b|\b(?:what (?:time|day|date)|how (?:late|early|cold|warm|hot|windy|wet|humid)) (?:is|was|will) it(?: be)?\b|\b(?:is|was|isn't) it (?:really |still )?(?:normal|ok(?:ay)?|possible|safe|true|legal|healthy|allowed|bad|rude|better|worth it|too (?:late|early)) (?:that|to|if|for|when)\b|\bthis (?:loud|noisy|slow|hot|warm|cold|quiet|dark|bright|late|early|long|often|big|small|expensive)\b|\b(?:is|was|will|does) it (?:(?:be |going to |gonna )?(?:rain|snow|freez|hail|storm)\w*|(?:be )?(?:cold|warm|hot|sunny|windy|dry|wet|cloudy|icy|late|early|dark|light|morning|safe)\b)/gi;
const hangs = (t) => HANGS.test(t.replace(/^(?:remember|note|know|keep in mind|(?:write|note|jot) down|make a note) that /i, '').replace(NO_IT, ' ').replace(/[\s,]*(?:while|since|as) you(?:'re| are) at it$/i, ''));
const KEY = /^(?:(?:press|hit) (?:the )?(?:enter|return|tab|escape|esc|space(?: ?bar)?|backspace|delete|ctrl|control|alt|shift|f\d+)\b.*|save(?: (?:it|this|that|the (?:file|document)))?)$/i;
const ASKS = /\b(?:ask|asks|find out|wonder\w*|know|see|figure|tell (?:him|her|them|\p{Lu}\w+)|decide|explain|check)\b/iu;

/** @returns 'clock' | 'sound' | 'now' | 'question' | 'opens' | 'other' */
function sortOf(t) {
  if (HIS_CLOCK.test(t) || MEETS.test(t)) return 'clock';
  if (SOUND.test(t)) return 'sound';
  if (NOW.test(t)) return 'now';
  if (QUESTION.test(t.replace(/^(?:tell|show|read) me (?=(?:what|how|who|when|where|which)\b)/i, ''))) return 'question';
  return OPENS.test(t) ? 'opens' : 'other';
}

// --- what the first half is ---------------------------------------------------------------------------------
const REMINDS = /\b(?:remind me|reminder)\b|^(?:remember to|don'?t (?:let me )?forget)\b/i;
const HOW_TO = /\bhow (?:to|do|can|could|should|would|does)\b|\b(?:ways?|tips|steps|instructions|recipe|guide|tutorial) (?:to|for|on)\b/i;
const DICTATED = /^(?:type|dictate|say|spell)\b/i;
const TYPED = /^(?:tell|text|message|e-?mail|mail|reply|answer|translate|send|write (?!(?:down |me )?(?:an? )?(?:\w+ )?note\b))/i;
const NOTES = /^(?:(?:make|take|write|jot|leave|add|create|put up|quick|sticky)\b.{0,24}\bnotes?\b|notes?\b|(?:write|jot|note) (?:this |that |it )?down\b)/i;
const FACT = /^(?:please )?(?:remember|keep in mind|know that|note that)\b/i;
const LIST = /^(?:add|put|write|stick|chuck|pop|throw|get)\b/i;
const SEARCH = /^(?:google|search|look (?:up|for)|find|youtube|show me (?:videos?|pictures?|photos?|images?))\b/i;
const PLAYS = /^(?:play|put on|listen to)\b/i;
/** Its name is theirs: "a timer for the laundry" would be called "laundry and what's the capital of Norway". */
const NAMED_TIMER = /\btimer (?:for|called|named|to) (?!\d)(?:the |my )?\p{L}/iu;
/** “…, 4 minutes please”, “…, half past five please”: how long and when are said politely too, and are no wish of their own. */
const MEASURE = /^(?:(?:for|in|at|about|around|say|maybe|make it) )*(?:(?:[\w.:]+|an?|half an?)(?: [\w-]+){0,2} (?:seconds?|secs?|minutes?|mins?|hours?|o'?clock|percent)|\d{1,2}[:.]\d\d(?: ?[ap]\.?m\.?)?|\d{1,2} ?[ap]\.?m\.?|(?:half|quarter) (?:past |to )?\w+|(?:tomorrow|tonight|today)(?: \w+)?)$/i;
const LENGTH = /\bfor .*\b(?:seconds?|secs?|minutes?|mins?|hours?)$/i;
/** Something for later or for each time: what follows would happen then too. */
const RULE = /\b(?:every|each|whenever|daily|weekly|weekdays|weekends)\b|\b(?:when|once|as soon as|if|after|until|unless)\b|\b(?:in|after) (?:an?|half an?|\d+|\w+)(?: and a half)? (?:seconds?|minutes?|mins?|hours?|days?)\b|\bat (?:\d|noon|midnight|half|quarter|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b)|\b(?:tomorrow|tonight|later)\b/i;
/** "At 9 open Word", "mute the sound in 10 minutes": a deed, and when. "What's on tomorrow" has no deed. */
const LATER = /^(?:at|in|on|every|each|tomorrow|tonight|later|daily)\b|^(?:open|close|launch|start|quit|mute|unmute|play|pause|turn|switch|take|lock|shut|restart|dim)\b/i;
const TIMED = /\b(?:timer|alarm|stopwatch|countdown|wake me|calendar|meeting|appointment|weather|forecast|time)\b/i;

/** @returns what kind of words the first half takes along: '' when it takes none of theirs */
function kindOf(t) {
  if (REMINDS.test(t)) return 'reminder';
  if (/^(?:how (?:do|can|should|would|to)|(?:can|could|should) i|show me how|teach me)\b/i.test(t)) return 'how';
  if (NOTES.test(t)) return 'note';
  if (FACT.test(t)) return 'fact';
  if (DICTATED.test(t)) return 'dictated';
  if (TYPED.test(t)) return 'typed';
  if (SEARCH.test(t)) return HOW_TO.test(t) ? 'how' : 'search';
  if (PLAYS.test(t)) return 'play';
  if (LIST.test(t) && /\blists?\b/i.test(t)) return 'list';
  if (NAMED_TIMER.test(t)) return 'timer';
  if (LATER.test(t) && !TIMED.test(t) && RULE.test(t)) return 'rule';
  return '';
}

/**
 * After a full stop, what nobody would do but him: something on the PC, or a search, a booking or a letter with all its words.
 * "Close the windows", "Take the blue folder" and "Send her the photos" may well go on with the reminder.
 */
const ON_PC = "(?:browser|window|tabs?|app|program|programme|(?:word |excel |pdf )?(?:document|file)|spreadsheet|inbox|e-?mails?|mails?|recycle bin|downloads(?: folder)?|screenshots?|website|web ?page|volume|wi-?fi|bluetooth|taskbar|desktop)";
const FOR_HIM = new RegExp(`^(?:(?:shut|close|quit|exit|open|start|launch|minimi[sz]e|maximi[sz]e|hide|restart|refresh|reload|empty|clear|delete|move|rename|sort|print|save|check|read(?: me| out)?|go through) (?:the |my |all |this |up )*(?:[\\w'-]+ ){0,2}?${ON_PC}(?: down)?|find me .+|(?:search|look) (?:online|the (?:web|internet)) .+|(?:write|draft|compose) (?:me )?(?:an? |the )(?:[\\w'-]+ ){0,2}(?:e-?mail|message|letter|text|reply|post|speech|poem|summary|report) .+)$`, 'i');
const BOOKS = /^(?:book|reserve) (?:me |us )?(?:an? |the |two |three |four |some |\d+ )?(?:[\w'-]+ ){0,2}?(?:table|room|flights?|hotel|trains?|tickets?|seats?|taxi|cab|court|appointment|slot)\b/i;
/** Somebody or some place that the reminder is about, where the booking or the letter may be for. */
const ABOUT_ONE = /\b(?:ring|call|phone|e-?mail|text|write to|message|contact|see|visit|meet|ask|tell|speak (?:to|with)|talk (?:to|with)|go (?:to|by)|stop (?:at|by)|pop (?:in|into|to)) (?:(?:the|my|our) )?(?!back\b|up\b|again\b|(?:at|on|in|by|tomorrow|tonight|later)\b)\p{L}/iu;
/** @returns 'cut', 'ask' or '' */
function forHim(tail, head) {
  const writes = /^(?:write|draft|compose)\b/i.test(tail);
  if (hangs(writes ? tail.replace(/ (?:that|saying|to say) .*$/i, '') : tail)) return '';
  if (BOOKS.test(tail) || (writes && FOR_HIM.test(tail))) return ABOUT_ONE.test(head) ? 'ask' : 'cut';
  return FOR_HIM.test(tail) ? 'cut' : '';
}

/**
 * Whether the second half is a wish of its own.
 * @param joint { strong, stop }: more than an "and"; a full stop and nothing else  @param own it is said to him: "can you", "please"  @param head the words before it
 * @returns 'cut', 'ask' when both can be meant, or 'keep'
 */
function verdict(kind, sort, tail, { strong, stop }, own, head = '') {
  const named = sort === 'opens' && !hangs(tail);
  if (MEASURE.test(tail)) return 'keep';
  if (kind === 'rule') return own && stop ? 'cut' : 'keep';
  if (kind === 'dictated' || kind === 'typed') return (KEY.test(tail) && kind === 'dictated') || (sort === 'clock' && (strong || own || kind === 'typed')) || (own && strong && named) ? 'cut' : 'keep';
  if (kind === 'timer' && !own && (hangs(tail) || (sort !== 'clock' && LENGTH.test(tail)))) return 'keep'; // "for the oven and turn it off", "called read and write for 10 minutes"
  if (kind === 'how') return sort === 'clock' || ((strong || own) && sort !== 'other' && !hangs(tail)) ? 'cut' : 'keep';
  if (kind === 'reminder' || kind === 'note') {
    if (sort === 'question') return strong || own ? 'cut' : 'question';
    if (['clock', 'sound', 'now'].includes(sort) || own) return 'cut';
    if (kind === 'reminder' && stop && forHim(tail, head)) return forHim(tail, head);
    if (kind === 'note' && stop) return sort === 'opens' ? 'ask' : 'keep'; // the next line of what they dictate, or not
    if (HARSH.test(tail)) return sort === 'opens' && !hangs(tail) && !/ (?:the|my|all|every|our) /i.test(tail) ? 'ask' : 'keep'; // a program by its name, and not "close the windows"
    if (named) return strong || kind === 'note' ? 'cut' : 'ask';
    return 'keep';
  }
  if (sort === 'other' && hangs(tail) && !own) return 'keep'; // "google the recipe and print it"
  return 'cut';
}

/**
 * "What's the capital of Peru, and set a timer for 3 minutes": a plain question about the world, which has its own lane. Nothing
 * that hangs on theirs, and none that names a deed: "what's the shortcut to open Word and close it".
 */
const WORLD = /^(?:(?:what|who|when|where)(?:'s| is| are| was| were| did| does)|who (?!(?:will|can|could|should|would|has|have|do)\b)\p{L}+\b|how (?:old|many|much|far|tall|big|long|high|deep|fast|heavy) (?:is|are|was|were|does|do|did))\b/iu;
const NOT_WORLD = /\b(?:to|if|command|shortcut|keys?|button|way|open|close|press|mute|set|turn|i|i'm|me|my|mine|you|your|we|us|our)\b/i;
/** "Tell me what deadline means", "you say me what means deadline": asked the other way round. */
const straightOut = (p) => p.replace(/^(?:you )?(?:please )?(?:tell|say|explain|show)(?: to)? me (?=(?:what|who|when|where|how)\b)/i, '').replace(/^what (?:means|is meaning) (.+)$/i, 'what does $1 mean').replace(/^what (?!is\b|are\b|does\b)(.{2,40}) means$/i, 'what does $1 mean').replace(/^(what|who|where|when) ((?:the|a|an) .{2,40}) (is|was|are|were)$/i, '$1 $3 $2');
const ofTheWorld = (said) => {
  const p = straightOut(said);
  return WORLD.test(p) && !NOT_WORLD.test(p) && !hangs(p) && p.split(' ').length > 2 && p.split(' ').length < 14 ? p : '';
};

/** "Scratch that, open Notepad" is one wish: the first half only takes back what was said before it. */
const TAKES_BACK = /^(?:(?:no|oh|wait|actually|sorry)[\s,]+)*(?:scratch|strike|forget|never ?mind|ignore|leave)(?: (?:that|it|this|about (?:that|it)))?\s*[,.;]/i;

/** His name, a greeting or a thank-you before the wish is no wish of its own: "ta mate, close Excel", "Bob, a handout for my scouts". */
const COURTESY = /^(?:bob\s*[,.!:]\s*(?=\S))?(?:(?:good (?:morning|afternoon|evening)|morning|afternoon|evening|ta|cheers|thanks(?: a (?:lot|bunch|million))?|thank you(?: (?:so|very) much)?|hey|hi|hello|hiya)(?: (?:there|mate|pal|love|buddy|dude|man|friend|bob))*\s*[,.!]\s*(?=\S))?/i;
/** The same thing said twice. */
const TWICE = /^(?:take (?:that|it) back|undo(?: (?:that|it))?)[\s,.;]+(?:and )?(?:take (?:that|it) back|undo(?: (?:that|it))?)$/i;

/** "… and remind me to take the folder when it rings": with the alarm or the timer that they have just spoken of. */
const WHEN_IT_RINGS = /^(remind me (?:to|about|of|that) .+?),? (?:when|once|as soon as) (?:it|that|(?:the|my) (?:alarm|timer)) (?:rings|goes off|is up)$/i;
/** Such a reminder knows its moment: it rings with the timer, and nobody has to wait for that. */
const withRing = (p) => WHEN_IT_RINGS.test(String(p).trim());
/** "…, and in an hour put the computer to sleep": the order comes behind its time. */
const WHEN_FIRST = /^(?:in|after) (?:an?|half an|\d+|\w+)(?: and a half)? (?:seconds?|minutes?|mins?|hours?),? (?=\p{L})/iu;
/** The places where a sentence may be cut, with what is said there. */
const joints = understood((text) => {
  const plain = unquoted(text), out = [];
  for (const m of plain.matchAll(JOINT)) {
    const from = m.index, to = from + m[0].length, rest = text.slice(to).replace(POLITE, '').replace(WHEN_FIRST, '');
    if (from < 3 || to >= text.length || !/[\s,.;!?…]$/.test(m[0]) || !(ORDER.test(rest) || QUESTION.test(rest) || BOOKS.test(rest))) continue;
    const words = m[0].replace(/[\s,.;!?…:]+/g, ' ').trim().toLowerCase(), stop = /[.;!?…]/.test(m[0]);
    if (!words && !stop && !/,/.test(m[0])) continue;
    if (/\b(?:an?|one|two|three|four|five|six|\d+) (?:hours?|minutes?|mins?|years?|weeks?|months?|days?|metres?|meters?|miles?|cups?|kilos?)$/i.test(text.slice(0, from)) && /^(?:an? )?(?:half|quarter)\b(?! (?:past|to)\b)/i.test(rest)) continue; // "an hour and a half"
    out.push({ from, to, oh: stop && /\b(?:oh|also|another thing|one more thing|plus)\b/.test(words), strong: stop || !!words.replace(/\b(?:and|um+|uh+)\b/g, '').trim(), stop: stop && !words });
  }
  return out;
});

/** "You make for me the calculator open, and you say me what means deadline": the orders of somebody who thinks in another language. */
const ordered = (t) => t.replace(/(^|[,.;]\s*|\b(?:and|also|please|then)[\s,]+)you (?=(?:make|say|tell|open|close|put|set|play|show|write|give|find|search|start|stop|turn|remind|add) )/gi, '$1').replace(/\bsay me (?=what|who|when|where|how|the)/gi, 'tell me ');
const ITS_LIST = /\b(?:from|off|to|on|onto|in) ((?:the|my|our) (?:[\w'-]+ ){0,3}lists?)$/i;
/** "Take milk off my list, add eggs and tell me what's on it": one list all the way. Only where a piece means nothing without it. */
function sameList(t, known) {
  const at = /\blists?\b/i.test(t) ? joints(t) : [];
  if (!at.length || at.length > MOST) return t;
  let out = '', list = '';
  for (let i = 0, start = 0; i <= at.length; start = at[i++]?.to) {
    const end = at[i] ? at[i].from : t.length, said = t.slice(start, end), p = said.replace(POLITE, '').replace(TAIL, '').trim(), own = ITS_LIST.exec(p);
    let is = '';
    if (own) list = own[1];
    else if (list && /^(?:add|put|write|stick|chuck|pop|throw)\b/i.test(p) && !/\b(?:to|on|onto|in|into|from|off|up|down)\b/i.test(p) && !known(p)) is = `${p} to ${list}`;
    else if (list && /^(?:(?:tell|show|read) me )?what(?:'s| is) (?:still |now |left )?on (?:it|there)(?: now)?$/i.test(p)) is = `what's on ${list}`;
    out += (is && known(is) ? is : said) + (at[i] ? t.slice(end, at[i].to) : '');
  }
  return out;
}

/**
 * @param about.known (piece) the words in which a piece that stands beside others is understood here, or ''
 * @param about.named (name) whether that is a program, a window or a page
 * @returns { parts } in their order, { whole, ask } when only the first is sure, or null when it is one wish or for somebody else
 */
function wishes(text, { known }) {
  const t = sameList(uncounted(ordered(straight(text))).replace(/[!…\s]+$/, '').replace(/(?<=\w\w['\"”]?)\.$/, '').replace(COURTESY, ''), known);
  if (t.length > LONGEST || TWICE.test(t)) return null;
  const at = joints(t);
  if (!at.length || at.length > MOST) return null;
  if (withIt(t)) return { deep: true };
  const HANG = /^(?:if|when|whenever|once|unless|after|before|as soon as|until)\b/i;
  if (HANG.test(t.replace(POLITE, '')) || TAKES_BACK.test(t.replace(POLITE, ''))) return null;
  const ends = [...at, { from: t.length, to: t.length }], asks = [];
  const plain = (s) => s.replace(POLITE, '').replace(TAIL, '').trim();
  const understood = (s) => { const p = plain(s), rings = WHEN_IT_RINGS.exec(p), before = t.slice(0, Math.max(0, t.indexOf(s)));
    if (rings && /\b(?:alarm|timer|wake me)\b/i.test(before) && known(`${rings[1]} in 10 minutes`)) return p; // when that is will be known once it is set
    const bare = p.replace(/(?<![\p{L}\d])(['"])([^'"]+)\1(?![\p{L}\d])/gu, '$2'); // "delete 'buy stamps' from my list"
    return p && (known(p) || (p !== s.trim() && known(s.trim())) || (bare !== p && known(bare)) || ''); };
  /** The wishes from here on, or null when a piece of it is nobody's. `alone`: a question about the world that ends it is no part of what stands before. */
  const from = (start, alone) => {
    for (let i = ends.findIndex((j) => j.from > start); i < ends.length; i++) {
      const head = t.slice(start, ends[i].from).trim(), it = understood(head) || (i < ends.length - 1 && ORDER.test(plain(t.slice(ends[i].to))) && ofTheWorld(plain(head))) || (i === ends.length - 1 && alone && ofTheWorld(plain(head)));
      if (!it) continue;
      if (i === ends.length - 1) return [it];
      if (LIST.test(plain(head)) && !/\blists?\b/i.test(head) && ENDS_ON_LIST.test(plain(t.slice(ends[i].to, ends[i + 1].from))) && !LIST.test(plain(t.slice(ends[i].to)))) continue; // "add milk, get-well cards and tape to my list"
      const kind = kindOf(plain(head)), next = t.slice(ends[i].to), raw = plain(t.slice(ends[i].to, ends[i + 1].from)), read = hangs(raw) && understood(raw), tail = WHEN_IT_RINGS.test(raw) && read ? WHEN_IT_RINGS.exec(raw)[1] : read && !hangs(read) ? read : raw, last = plain(next); // "…, but no reminder for it" hangs on nothing
      // What a piece is shows in its first words; whether it hangs on what stands before in all of it.
      const own = TO_HIM.test(next) || ends[i].oh || (kind !== 'dictated' && / please$/i.test(t.slice(ends[i].to, ends[i + 1].from))), sort = sortOf(tail.replace(WHEN_FIRST, '')), says = kind ? verdict(kind, sort === 'other' ? sortOf(last) : sort, tail, ends[i], own, head) : hangs(tail) && !own && sort !== 'clock' ? 'leave' : 'cut';
      if (says === 'keep' || (says === 'question' && ASKS.test(head))) continue;
      if (says === 'leave') return null;
      const his = kind === 'reminder' && ends[i].stop && !!forHim(tail, head);
      const rest = from(ends[i].to, !kind || kind === 'timer' || kind === 'play' || (ends[i].strong && !ASKS.test(head))) || ((ends[i].oh || (TO_HIM.test(next) && !start) || his) && kind && (his || !hangs(last)) && last.split(' ').length > 1 ? [last] : null); // "..., and can you open the second tab": whoever that is for, it is no part of the reminder
      if (!rest) continue;
      if (says === 'ask') {
        if (rest.length === 1) asks.push(rest[0]);
        continue;
      }
      return [it, ...rest];
    }
    return null;
  };
  const found = from(0), parts = found && [...found.filter((p) => !ofTheWorld(p)), ...found.filter(ofTheWorld)]; // the deed at once, and the answer when it is there
  // Music takes a while to begin, and a timer does not wait for that, unless they say "then".
  // "Set a timer, remind me to call mum and look up the trains": the reminder has both, and he asks about the second here as well.
  const also = parts?.length > 1 && asks.find((a) => parts.at(-1).endsWith(a) && parts.at(-1) !== a);
  if (parts?.length > 1) return { ...(also && { ask: also }), parts: PLAYS.test(parts[0]) && !/\bthen\b/i.test(t) ? [...parts.filter((p) => /\btimer\b/i.test(p)), ...parts.filter((p) => !/\btimer\b/i.test(p))] : parts };
  if (parts && asks.length) return { whole: parts[0], ask: asks[0] };
  return null;
}

const COUNTED = [/(?:^|[\s,.;:!]+)(?:number )?(?:one|1|first(?:ly)?)[,.:)]\s+/i, /[\s,.;:!]+(?:and )?(?:number )?(?:two|2|second(?:ly)?)[,.:)]\s+/i, /[\s,.;:!]+(?:and )?(?:number )?(?:three|3|third(?:ly)?|last(?:ly)?|finally)[,.:)]\s+/i, /[\s,.;:!]+(?:and )?(?:number )?(?:four|4|fourth|last(?:ly)?|finally)[,.:)]\s+/i, /[\s,.;:!]+(?:and )?(?:number )?(?:five|5|fifth|last(?:ly)?|finally)[,.:)]\s+/i];
const IN_TURN = [/^(?:[\w' ]{0,20}[\s,])?first(?:ly)? /i, /[\s,.;]+(?:and )?second(?:ly)? /i, /[\s,.;]+(?:and )?(?:third|last)(?:ly)? /i, /[\s,.;]+(?:and )?(?:fourth|last)(?:ly)? /i];
const TELLS = /^(?:(?:ok(?:ay)?|right|so|hey|bob|well|good|please|i (?:have|need|want|'ve got)|there are|here are|do|can you do)[\s,]*)*(?:(?:these |a )?(?:two|three|four|five|couple of|few|2|3|4|5) (?:\w+ )?(?:things?|jobs?|wishes|favou?rs?|requests?|tasks)(?: for (?:you|me))?)?[\s,.:;!]*$/i;
/** "Three things. One, lock the door. Two, call Sam": the numbers are no words of the wishes. @returns the wishes as sentences, or the text as it is */
function uncounted(text) {
  const cuts = [];
  for (const re of COUNTED) {
    const from = cuts.at(-1)?.to || 0, m = re.exec(text.slice(from));
    if (!m) break;
    cuts.push({ from: from + m.index, to: from + m.index + m[0].length });
  }
  if (!cuts.length) for (const re of IN_TURN) { // "First delete this, second add that": without a pause, when an order follows each time
    const from = cuts.at(-1)?.to || 0, m = re.exec(text.slice(from));
    if (!m || !ORDER.test(text.slice(from + m.index + m[0].length).replace(POLITE, ''))) break;
    cuts.push({ from: from + m.index, to: from + m.index + m[0].length });
  }
  if (cuts.length < 2 || !TELLS.test(text.slice(0, cuts[0].from))) return text;
  return cuts.map((c, i) => text.slice(c.to, cuts[i + 1]?.from ?? text.length).replace(/[\s,.;:!]+$/, '').trim()).filter(Boolean).join('. ');
}

/** What the sky does depends on where and when, the time on where, and what is on on when. */
const SKY = /\b(?:weather|forecast|temperature|rain\w*|snow\w*|sunny|windy|warm|cold|hot|degrees|umbrella|coat|jacket)\b/i, CLOCK = /\b(?:sunrise|sunset|time)\b/i, DIARY = /\b(?:calendar|plans?|free|busy|appointments?|meetings?)\b/i;
const DAY = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|weekend|next (?:week|month|year|summer|winter|spring|autumn|fall)|(?:in|until|till|from|of) (?:january|february|march|april|may|june|july|august|september|october|november|december))\b/i;
/**
 * "I'm in Ghent on Saturday, what's the weather doing, …": there and then, and not here and now.
 * @returns the question with that in it, '' when nobody here can say it, or null when it stands by itself
 */
function there(question, scene, known) {
  if (!scene || ORDER.test(scene) || QUESTION.test(scene) || SCENE.test(question) || DAY.test(question)) return null;
  const near = SCENE.exec(scene), where = near && !/^(?:for|at)\b/i.test(near[0]) ? near : null, when = DAY.test(scene);
  if (!(SKY.test(question) ? where || when : CLOCK.test(question) ? where : DIARY.test(question) && when)) return null;
  const full = where && SKY.test(question) ? `${question.replace(/ there\b/i, '')} in ${where[1]}${where[2]}` : '';
  return full && known(full) ? full : '';
}

/**
 * "What's on tomorrow, and do I need an umbrella?": the sky of the day that they have just asked about, and not of today. An hour for
 * a reminder says nothing about it.
 * @returns the parts with the day in them, or null when nobody here can say it like that
 */
function sameDay(text, parts, known) {
  const t = straight(text).toLowerCase(), at = (p) => t.indexOf(straight(p).toLowerCase()), out = [];
  for (const q of parts) {
    const open = (SKY.test(q) || /\b(?:calendar|free|busy|appointments?|(?:anything|something|much|a lot) (?:on|planned)\W*$)/i.test(q)) && QUESTION.test(q.replace(POLITE, '')) && !DAY.test(q) && !/\b(?:now|today|outside|at the moment|currently|this (?:morning|afternoon|evening|week))\b/i.test(q);
    const before = open && parts.filter((p) => p !== q && at(p) >= 0 && at(p) < at(q) && !kindOf(p) && !/\b(?:alarm|timer|wake me)\b/i.test(p) && DAY.test(p)).sort((a, b) => at(b) - at(a))[0];
    if (!before) { out.push(q); continue; }
    const day = WHICH_DAY.exec(before)?.[0], full = day && `${q.replace(/[?\s]+$/, '')} ${/day$/i.test(day) && !/^(?:on|to|next|this)\b/i.test(day) ? `on ${day}` : day}`;
    if (!full || !known(full)) return null;
    out.push(full);
  }
  return out;
}
const WHICH_DAY = /\b(?:on )?(?:next |this )?(?:mon|tues|wednes|thurs|fri|satur|sun)day\b(?: (?:morning|afternoon|evening))?|\btomorrow(?: (?:morning|afternoon|evening|night))?\b|\btonight\b|\b(?:this |next )?weekend\b|\bnext week\b/i;

const HOW_IS_IT = /^(?:so |and )?(?:what|how)(?:'s| is| does| about)(?: (?:my|the))?(?: (?:day|diary|calendar))?(?: (?:look(?:ing)?|like|shaping up|going))*$/i;
const FULL = /\b(?:free|busy|appointments?|(?:anything|something|much|a lot) (?:on|planned|going on))$/i;
/** "What's Thursday like, am I free?": what stands in the calendar for that day answers both, an evening too. @returns the one question, or '' */
function howsTheDay(text, known) {
  const two = straight(text).trim().split(/\s*[,.;?!]+\s+(?:and |so )?/).map((s) => s.replace(/[.?!\s]+$/, ''));
  if (two.length !== 2 || !asking(two[1]) || DAY.test(two[1]) || !FULL.test(two[1])) return '';
  const day = WHICH_DAY.exec(two[0])?.[0], rest = day && two[0].replace(day, '').replace(/\s+/g, ' ').trim();
  if (!day || DAY.test(rest) || !HOW_IS_IT.test(rest.replace(/ (?:at )?the$/i, ''))) return '';
  const full = `what's on my calendar ${/^(?:mon|tues|wednes|thurs|fri|satur|sun)/i.test(day) ? 'on ' : /^weekend/i.test(day) ? 'at the ' : ''}${day}`;
  return known(full) ? full : '';
}

/** "… the boiler man comes on Wednesday. And put it in the calendar too": done with the note itself, so it is none of its words, and nobody here does both. */
const WITH_IT = /^(?:also |then |please )*(?:(?:put|add|enter|stick|write|save|pop|copy) (?:it|this|that) (?:down )?(?:in|on|to|into|onto) (?:the |my |our )?(?:(?:[\w'-]+ ){0,2}(?:calendar|diary|lists?|planner))|remind me (?:of|about) (?:it|this|that)\b.*|(?:e-?mail|send|text) (?:it|this|that) to .+|print (?:it|this|that)(?: out)?)(?: too| as well| also)?$/i;
const withIt = (t) => joints(t).some((j) => { const head = t.slice(0, j.from).replace(POLITE, ''); return ['note', 'fact'].includes(kindOf(head)) && head.split(' ').length > 3 && WITH_IT.test(t.slice(j.to).replace(POLITE, '').replace(TAIL, '').trim()); });

/** A reminder and a note have all that follows as their words, and "set an alarm for seven and look for flights" an alarm of that name. */
const swallows = (t) => ['reminder', 'note'].includes(kindOf(t)) || /^(?:please )?(?:set|start|make|put on)(?: me)? (?:an?|the|my) (?:[\w-]+ ){0,3}(?:alarm|timer)\b/i.test(t);

/** Over at once, and nothing else on the screen changes with it. */
const LIGHT = /^(?:(?:turn|switch) (?:on|off) (?:the )?(?:night light|do not disturb|focus assist|dark mode|light mode)|(?:turn|switch) (?:the )?(?:night light|do not disturb|dark mode) (?:on|off)|(?:set|lower|raise|turn (?:up|down)|put|turn) (?:the )?(?:screen )?brightness\b.*)$/i;

const IN_ORDER = /\b(?:then|after that|afterwards?|when (?:you|that|it)|once|first(?! thing)|until (?:you|that|it)|before (?:you|that|it|doing))\b/i;
/**
 * "Dim the screen a bit, put on Slow Sunday and stop the music in half an hour": nobody here knows one of them, and the others need
 * not wait for that. What is done at once comes first, and the rest goes on in one piece, in their words.
 * Only what stands on its own: a clock, the sound, a list, a question. Opening and pressing may belong to the steps of the rest.
 * @returns the parts, or null
 */
function some(text, { known }) {
  const t = uncounted(straight(text)).replace(/[!…\s]+$/, '').replace(/(?<=\w\w['\"”]?)\.$/, '').replace(COURTESY, '');
  if (t.length > LONGEST || IN_ORDER.test(t) || TAKES_BACK.test(t.replace(POLITE, '')) || /^(?:if|when(?:ever)?|once|unless|as soon as)\b/i.test(t.replace(POLITE, ''))) return null;
  const at = joints(t), ends = [...at, { from: t.length, to: t.length }], plain = (s) => s.replace(POLITE, '').replace(TAIL, '').trim(), pieces = [];
  if (!at.length || at.length > MOST) return null;
  for (let i = 0, start = 0; i < ends.length; start = ends[i++].to) {
    const said = t.slice(start, ends[i].from).trim(), p = plain(said), kind = kindOf(p), sort = sortOf(p);
    const does = !hangs(p) && (['clock', 'sound', 'question'].includes(sort) || ['list', 'reminder', 'note', 'fact'].includes(kind) || /^(?:the )?(?:volume|brightness)\b|^dim\b/i.test(p) || LIGHT.test(p) || SOUND.test(p.replace(/ (?:in|for|after) (?:an?|half an?|\d+|\w+)(?: and a half)? (?:seconds?|minutes?|mins?|hours?)$/i, ''))) && known(p);
    pieces.push({ said, kind, sort, tail: p, does: does || '', joint: ends[i], own: TO_HIM.test(said) });
  }
  // "I have to call Sam at 3, remind me": of that, and of nothing by itself.
  if (pieces.slice(1).some((x) => /^remind me(?: (?:about|of) (?:it|that|this))?(?: (?:please|then|again|(?:at|in|on|by|before|tomorrow|tonight|today|later)\b.{0,30}))?\W*$/i.test(x.tail))) return null;
  for (const x of pieces.slice(1)) {
    const full = x.sort === 'question' ? there(x.tail, pieces[0].does ? '' : pieces[0].said, known) : null;
    if (full === '') return null; // here and now would be the wrong answer
    if (full) x.does = full;
  }
  const rest = pieces.filter((x) => !x.does);
  if (!rest.length || rest.length === pieces.length || rest.some((x) => !/\s/.test(x.tail))) return null; // "done, what's next" is no two wishes
  // What takes words of theirs along keeps what may belong to it, and "print it" hangs on what stands before.
  for (let i = 1; i < pieces.length; i++) {
    const [a, b] = [pieces[i - 1], pieces[i]];
    if (!!a.does === !!b.does) continue;
    const says = a.kind ? verdict(a.kind, b.sort, b.tail, a.joint, b.own || !!a.joint.oh, a.said) : 'cut'; // in a long row each of them is one of the row
    if (says !== 'cut' && !(['ask', 'question'].includes(says) && pieces.length > 3)) return null;
    if (a.does && hangs(b.tail)) return null;
  }
  const about = (x) => /\b(calendar|list|reminder|alarm|timer|volume|weather)/gi.test(x) && new Set(x.toLowerCase().match(/\b(calendar|list|reminder|alarm|timer|volume|weather)/g));
  for (const q of pieces.filter((x) => x.does && x.sort === 'question')) for (const r of rest) if (about(q.tail) && about(r.tail) && [...about(q.tail)].some((w) => about(r.tail).has(w))) return null; // the answer may depend on it
  const left = pieces.reduce((out, x, i) => (x.does ? out : `${out}${out ? (/[.!?;]\s*$/.test(t.slice(pieces[i - 1].joint.from, pieces[i - 1].joint.to)) ? '. ' : pieces[i - 1].does ? ' and ' : t.slice(pieces[i - 1].joint.from, pieces[i - 1].joint.to)) : ''}${/[.!?]\s*$/.test(out) || (out && /[.!?;]\s*$/.test(t.slice(pieces[i - 1].joint.from, pieces[i - 1].joint.to))) ? x.said.charAt(0).toUpperCase() + x.said.slice(1) : x.said}`), ''); // a new sentence begins with a capital, by which the others know it
  return [...pieces.filter((x) => x.does).map((x) => x.does), left];
}

// “I like the jingle. Now make a flyer with it”: to like something is no order, whoever would take a note of it.
const LIKES = /^(?:i|we) (?:really |do |quite |just )*(?:like|love|liked|loved|enjoy(?:ed)?|prefer(?:red)?) |^(?:that|this|it|the [\w' -]{2,30}?)(?:'s| is| was| looks| sounds| turned out) (?:\w+ ){0,2}(?:good|great|nice|lovely|perfect|beautiful|fine|cool|brilliant|wonderful)$/i;
/** What a reading has left out, when that was an order as well: "volume to twenty, what time is it" is not only the question. */
function skips(text, reading, knows) {
  const flat = (s) => straight(String(s)).toLowerCase().replace(/[.!?…\s]+$/, '').replace(/\s+/g, ' ').trim(), t = flat(text), r = flat(reading), i = t.lastIndexOf(r);
  if (i < 0 || !r) return false;
  const left = [t.slice(0, i), t.slice(i + r.length)].map((s) => s.replace(/^[\s,.;:!?–-]+|[\s,.;:!?–-]+$/g, '').replace(/^(?:and|then|oh|also)[\s,]+|[\s,]+(?:and|then|oh|also)$/gi, '').trim());
  if (!/[,.;!?]|\band\b/.test(t)) return false;
  return left.some((s) => s && !LIKES.test(s) && (s.includes(' ') && knows(s) || s.split(/\s*[,.;!?]+\s+|\s+and\s+/).some((x) => x.includes(' ') && x !== s && knows(x.replace(/^(?:and|then|oh|also)[\s,]+/, '')))));
}

const WHETHER = /\b(?:when|if|unless|once|until|till|as soon as|after (?!that\b)|before|except|but not|only)\b(?! (?:possible|you can)\b)/i;
/**
 * Whether this way to cut a sentence leaves everybody his own words. For the others who cut (halves.js, plainer.js, the wish
 * itself), who do not look at what the first piece takes along.
 */
function holds(text, parts) {
  const t = straight(text), at = [];
  let from = 0;
  for (const p of parts) {
    const i = t.toLowerCase().indexOf(p.toLowerCase(), from);
    if (i < 0) return !parts.some((x) => ['typed', 'dictated', 'rule', 'note'].includes(kindOf(x.replace(POLITE, '')))); // put together out of the words
    at.push([i, (from = i + p.length)]);
  }
  // "Close Chrome when it is done": what is left over says when or whether, and nobody would hear it.
  const over = [t.slice(0, at[0][0]), ...at.map(([, end], n) => t.slice(end, at[n + 1]?.[0]))].map((x) => x.replace(new RegExp(AT_IT, 'gi'), ' '));
  if (over.some((x) => WHETHER.test(x))) return false;
  for (let n = 0; n < parts.length - 1; n++) {
    const kind = kindOf(parts[n].replace(POLITE, '')), between = t.slice(at[n][1], at[n + 1][0]), next = parts[n + 1], tail = next.replace(POLITE, '').replace(TAIL, '');
    if (!kind || !['typed', 'dictated', 'rule', 'note', 'how', 'reminder'].includes(kind)) continue;
    const stop = /[.;!?]/.test(between), words = between.replace(/[^a-z']+/gi, ' ').replace(/\b(?:and|um+|uh+)\b/gi, '').trim();
    if (!['cut', 'question'].includes(verdict(kind, sortOf(tail), tail, { strong: stop || !!words, stop: stop && !words }, TO_HIM.test(next) || TO_HIM.test(between), parts[n]))) return false;
  }
  return !/^\W*$/.test(parts[0]);
}

/** Whether these are their very words, only without what was wrapped around them. What was put together out of something else is not said to him directly. */
const theirWords = (text, original) => {
  const flat = (s) => ` ${straight(String(s)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  if (text === original || (flat(text).trim() !== '' && flat(original).includes(flat(text)))) return true;
  // "No, on Friday" that is read as "make it Friday", and "calender tomorow" with its spelling put right: every word that says something is theirs.
  const had = flat(original).trim().split(' '), want = flat(text).trim().split(' ');
  return want.some((w) => !LITTLE.test(w)) && want.every((w) => LITTLE.test(w) || had.some((h) => h === w || (w.length > 4 && h.length > 3 && h[0] === w[0] && off(h, w) < 3 && off(h, w) * 3 < w.length)));
};
/** What a sentence is only held together with. Nothing here sends, buys or deletes anything. */
const LITTLE = /^(?:add|and|also|at|a|an|the|to|on|it|that|make|set|put|move|change|in|for|of|my|is|with|instead)$/;
/** How many letters are wrong. */
function off(a, b) {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let k = 1; k <= b.length; k++) next[k] = Math.min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

const inTurn = (text) => IN_ORDER.test(text);

module.exports = { howsTheDay, sameDay, swallows, asking, inTurn, holds, some, skips, uncounted, theirWords, wishes, joints, kindOf, sortOf, verdict, withRing };
