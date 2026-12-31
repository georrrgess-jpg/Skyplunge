'use strict';
// One splitter for several wishes in one breath, asked before any skill sees the sentence. Reminders, notes, facts, lists, searches
// and dictated text take words of theirs along, and would swallow what comes after them: "remind me tomorrow to call the bank and
// set a timer for 10 minutes" was one reminder with all of it as its text.
//
// It cuts where three things hold: what follows begins as an order or a question, it is understood here by itself, and it cannot
// belong to what stands before it. Whether it can depends on what the first half is (kindOf), what the second is (sortOf) and how
// they are joined. "Remind me to call Mum and close the garage" is one reminder. Where both readings hold, the sentence stays whole,
// so that no word is lost, and he asks whether to do the second as well.
const { straight } = require('../language');
const { unquoted } = require('../crew/clauses');
const { NAMES } = require('../plainer');

const LONGEST = 300, MOST = 8;
const AT_IT = "(?:while|since|as) (?:you(?:'re| are)|your|ur) (?:at it|there|up|on it)|when(?:ever)? you(?:'re| are) (?:done|finished|ready)(?: with that)?|after that|afterwards?|on top of that|one more thing|another thing|and another thing";
/** What stands between two wishes: a full stop, a comma, "and", or more. */
const JOINT = new RegExp(`(?<!\\b(?:a\\.?m|p\\.?m|st|dr|mr|mrs|ms|no|vs|etc|e\\.g|i\\.e))(?:\\s*[.;!?…]+\\s+|\\s*,\\s*|\\s+(?=(?:and|oh|then|also|plus|${AT_IT})(?![\\w'])))(?:(?:and|oh|ah|um+|uh+|then|also|plus|${AT_IT})(?![\\w'])[\\s,:]*)*`, 'gi');
/** Said to him, so it is a wish of its own whatever stands before it. */
const TO_HIM = new RegExp(`^(?:(?:just|maybe|also|then) )*(?:(?:can|could|would|will) (?:you|u|ya)\\b|please\\b|${NAMES}[ ,]|(?:i(?:'d| would)? (?:want|need|like)) you to\\b|do me a favou?r\\b)|,? please$`, 'i');
const POLITE = new RegExp(`^(?:(?:just|maybe|also|then|please|kindly|quickly|real quick|(?:can|could|would|will) (?:you|u|ya)|${NAMES}|(?:i(?:'d| would)? (?:want|need|like)) you to|do me a favou?r and)[\\s,]+)+`, 'i');
const TAIL = new RegExp(`(?:[\\s,]+(?:please|pls|thanks|thank you|cheers|real quick|quickly|${NAMES}))+$`, 'i');

const ORDER = /^(?:open|close|start|launch|stop|quit|shut|exit|play|pause|resume|skip|mute|unmute|turn|switch|set|put|add|stick|chuck|pop|throw|remind|remember|note|make|take|create|write|jot|give|get|show|read|tell|find|search|google|look|check|go|pull|bring|cancel|clear|delete|remove|tick|cross|wake|lock|minimi[sz]e|maximi[sz]e|hide|move|snap|copy|paste|save|print|scroll|zoom|press|hit|type|say|send|reply|translate|convert|calculate|work out|flip|roll|toss|run|begin|raise|lower|increase|decrease|dim|enable|disable|connect|disconnect|log|empty|undo|redo|refresh|reload|louder|quieter|next|previous|volume|brightness|dark mode|light mode|night light|wi-?fi|bluetooth|don'?t|an? )\b|^\d+ (?:second|minute|hour)/i;
const QUESTION = /^(?:what|how|who|when|where|which|why|is|are|am|do|does|did|any|have|has|will)(?:'s|'re)?\b/i;

// --- what the second half is ------------------------------------------------------------------------------
const A_LIST = "(?:to|on|onto|in) (?:the|my|our|that) (?:[\\w'-]+ ){0,3}lists?";
const ENDS_ON_LIST = new RegExp(`${A_LIST}$`, 'i');
/** A clock or a line on a list: nobody's chore but his own. */
const HIS_CLOCK = new RegExp(`^(?:(?:set|start|put on|make|give me|create|run|begin|do|cancel|stop|pause) .{0,60}\\b(?:timers?|alarms?|stopwatch|countdown|pomodoro)\\b.*|(?:an? )?[\\w-]+(?: and a half)?[ -](?:second|minute|hour)s? (?:timer|countdown)\\b.*|wake me\\b.*|remind me\\b.*|(?:add|put|write|stick|chuck|pop|throw|jot|get) .+ ${A_LIST})$`, 'i');
const SOUND = /^(?:(?:un)?mute\b(?! (?:the )?(?:phone|tv|call|meeting)).*|(?:turn|switch) (?:it|that|this|(?:the |my )?(?:sound|volume|music|audio)) (?:up|down|off|on)\b.*|(?:turn|switch) (?:up|down|off) (?:the |my )?(?:sound|volume|music|audio)\b.*|(?:set |put )?(?:the )?volume\b.*|louder|quieter|(?:pause|resume|stop) (?:the |my )?(?:music|song|video|playback)|(?:play the )?(?:next|previous) (?:song|track)|skip (?:this|the) (?:song|track))$/i;
const NOW = /^(?:(?:dim|brighten) (?:the |my )?(?:screen|display)|(?:take|grab|make) a screenshot\b.*|(?:turn|switch) (?:on|off) (?:the )?(?:dark|light) mode|(?:turn|switch) (?:the )?(?:dark|light) mode (?:on|off)|(?:dark|light) mode(?: on| off)?)$/i;
const OPENS = /^(?:open|launch|start|go to|switch to|pull up|bring up|show me|close|quit|exit|google|search|look up|play|turn|switch|enable|disable|log)\b/i;
/** What cannot simply be taken back. */
const HARSH = /^(?:close|quit|exit|kill|shut|lock|log|sign|restart|reboot|sleep|delete|remove|clear|empty|cancel|send|reply|e-?mail|buy|order|pay|post|(?:turn|switch) (?:off )?(?:the |my )?(?:pc|computer|laptop|screen|monitor|wi-?fi|bluetooth|internet))\b/i;
const HANGS = /\b(?:it|that|this(?! (?:week|weekend|morning|afternoon|evening|month|year|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b)|them|these|those|(?<!\b(?:is|are) )there|(?:the|that|this|other|last|first|second) ones?|both|him|her)\b/i;
const hangs = (t) => HANGS.test(t.replace(/^(?:remember|note|know|keep in mind) that /i, ''));
const KEY = /^(?:(?:press|hit) (?:the )?(?:enter|return|tab|escape|esc|space(?: ?bar)?|backspace|delete|ctrl|control|alt|shift|f\d+)\b.*|save(?: (?:it|this|that|the (?:file|document)))?)$/i;
const ASKS = /\b(?:ask|asks|find out|wonder\w*|know|see|figure|tell (?:him|her|them|\p{Lu}\w+)|decide|explain|check)\b/iu;

/** @returns 'clock' | 'sound' | 'now' | 'question' | 'opens' | 'other' */
function sortOf(t) {
  if (HIS_CLOCK.test(t)) return 'clock';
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
 * Whether the second half is a wish of its own.
 * @param joint { strong, stop }: more than an "and"; a full stop and nothing else  @param own it is said to him: "can you", "please"
 * @returns 'cut', 'ask' when both can be meant, or 'keep'
 */
function verdict(kind, sort, tail, { strong, stop }, own) {
  const named = sort === 'opens' && !hangs(tail);
  if (kind === 'rule') return own && stop ? 'cut' : 'keep';
  if (kind === 'dictated' || kind === 'typed') return (KEY.test(tail) && kind === 'dictated') || (sort === 'clock' && (strong || own || kind === 'typed')) || (own && strong && named) ? 'cut' : 'keep';
  if (kind === 'timer' && !own && (hangs(tail) || (sort !== 'clock' && LENGTH.test(tail)))) return 'keep'; // "for the oven and turn it off", "called read and write for 10 minutes"
  if (kind === 'how') return sort === 'clock' || ((strong || own) && sort !== 'other' && !hangs(tail)) ? 'cut' : 'keep';
  if (kind === 'reminder' || kind === 'note') {
    if (sort === 'question') return strong || own ? 'cut' : 'question';
    if (['clock', 'sound', 'now'].includes(sort) || own) return 'cut';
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
const ofTheWorld = (p) => (WORLD.test(p) && !NOT_WORLD.test(p) && !hangs(p) && p.split(' ').length > 2 && p.split(' ').length < 14 ? p : '');

/** "Scratch that, open Notepad" is one wish: the first half only takes back what was said before it. */
const TAKES_BACK = /^(?:(?:no|oh|wait|actually|sorry)[\s,]+)*(?:scratch|strike|forget|never ?mind|ignore|leave)(?: (?:that|it|this|about (?:that|it)))?\s*[,.;]/i;

/** A greeting or a thank-you before the wish is no wish of its own: "ta mate, close Excel". */
const COURTESY = /^(?:good (?:morning|afternoon|evening)|morning|afternoon|evening|ta|cheers|thanks(?: a (?:lot|bunch|million))?|thank you(?: (?:so|very) much)?|hey|hi|hello|hiya)(?: (?:there|mate|pal|love|buddy|dude|man|friend|bob))*\s*[,.!]\s*(?=\S)/i;
/** The same thing said twice. */
const TWICE = /^(?:take (?:that|it) back|undo(?: (?:that|it))?)[\s,.;]+(?:and )?(?:take (?:that|it) back|undo(?: (?:that|it))?)$/i;

/** The places where a sentence may be cut, with what is said there. */
function joints(text) {
  const plain = unquoted(text), out = [];
  for (const m of plain.matchAll(JOINT)) {
    const from = m.index, to = from + m[0].length, rest = text.slice(to).replace(POLITE, '');
    if (from < 3 || to >= text.length || !/[\s,.;!?…]$/.test(m[0]) || !(ORDER.test(rest) || QUESTION.test(rest))) continue;
    const words = m[0].replace(/[\s,.;!?…:]+/g, ' ').trim().toLowerCase(), stop = /[.;!?…]/.test(m[0]);
    if (!words && !stop && !/,/.test(m[0])) continue;
    out.push({ from, to, strong: stop || !!words.replace(/\b(?:and|um+|uh+)\b/g, '').trim(), stop: stop && !words });
  }
  return out;
}

/**
 * @param about.known (piece) the words in which a piece that stands beside others is understood here, or ''
 * @param about.named (name) whether that is a program, a window or a page
 * @returns { parts } in their order, { whole, ask } when only the first is sure, or null when it is one wish or for somebody else
 */
function wishes(text, { known }) {
  const t = straight(text).replace(/[!…\s]+$/, '').replace(/(?<=\w\w)\.$/, '').replace(COURTESY, '');
  if (t.length > LONGEST || TWICE.test(t)) return null;
  const at = joints(t);
  if (!at.length || at.length > MOST) return null;
  const HANG = /^(?:if|when|whenever|once|unless|after|before|as soon as|until)\b/i;
  if (HANG.test(t.replace(POLITE, '')) || TAKES_BACK.test(t.replace(POLITE, ''))) return null;
  const ends = [...at, { from: t.length, to: t.length }], asks = [];
  const plain = (s) => s.replace(POLITE, '').replace(TAIL, '').trim();
  const understood = (s) => { const p = plain(s); return p && (known(p) || (p !== s.trim() && known(s.trim())) || ''); };
  /** The wishes from here on, or null when a piece of it is nobody's. `alone`: a question about the world that ends it is no part of what stands before. */
  const from = (start, alone) => {
    for (let i = ends.findIndex((j) => j.from > start); i < ends.length; i++) {
      const head = t.slice(start, ends[i].from).trim(), it = understood(head) || (i < ends.length - 1 && ORDER.test(plain(t.slice(ends[i].to))) && ofTheWorld(plain(head))) || (i === ends.length - 1 && alone && ofTheWorld(plain(head)));
      if (!it) continue;
      if (i === ends.length - 1) return [it];
      if (LIST.test(plain(head)) && !/\blists?\b/i.test(head) && ENDS_ON_LIST.test(plain(t.slice(ends[i].to, ends[i + 1].from))) && !LIST.test(plain(t.slice(ends[i].to)))) continue; // "add milk, get-well cards and tape to my list"
      const kind = kindOf(plain(head)), next = t.slice(ends[i].to), tail = plain(t.slice(ends[i].to, ends[i + 1].from)), last = plain(next);
      // What a piece is shows in its first words; whether it hangs on what stands before in all of it.
      const own = TO_HIM.test(next) || (kind !== 'dictated' && / please$/i.test(t.slice(ends[i].to, ends[i + 1].from))), sort = sortOf(tail), says = kind ? verdict(kind, sort === 'other' ? sortOf(last) : sort, tail, ends[i], own) : hangs(tail) && !own && sort !== 'clock' ? 'leave' : 'cut';
      if (says === 'keep' || (says === 'question' && ASKS.test(head))) continue;
      if (says === 'leave') return null;
      const rest = from(ends[i].to, !kind || kind === 'timer' || kind === 'play' || (ends[i].strong && !ASKS.test(head))) || (TO_HIM.test(next) && kind && !start && !hangs(last) && last.split(' ').length > 1 ? [last] : null); // "..., and can you open the second tab": whoever that is for, it is no part of the reminder
      if (!rest) continue;
      if (says === 'ask') {
        if (rest.length === 1 && !start) asks.push(rest[0]);
        continue;
      }
      return [it, ...rest];
    }
    return null;
  };
  const found = from(0), parts = found && [...found.filter((p) => !ofTheWorld(p)), ...found.filter(ofTheWorld)]; // the deed at once, and the answer when it is there
  // Music takes a while to begin, and a timer does not wait for that, unless they say "then".
  if (parts?.length > 1) return { parts: PLAYS.test(parts[0]) && !/\bthen\b/i.test(t) ? [...parts.filter((p) => /\btimer\b/i.test(p)), ...parts.filter((p) => !/\btimer\b/i.test(p))] : parts };
  if (parts && asks.length) return { whole: parts[0], ask: asks[0] };
  return null;
}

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
  for (let n = 0; n < parts.length - 1; n++) {
    const kind = kindOf(parts[n].replace(POLITE, '')), between = t.slice(at[n][1], at[n + 1][0]), next = parts[n + 1], tail = next.replace(POLITE, '').replace(TAIL, '');
    if (!kind || !['typed', 'dictated', 'rule', 'note', 'how', 'reminder'].includes(kind)) continue;
    const stop = /[.;!?]/.test(between), words = between.replace(/[^a-z']+/gi, ' ').replace(/\b(?:and|um+|uh+)\b/gi, '').trim();
    if (!['cut', 'question'].includes(verdict(kind, sortOf(tail), tail, { strong: stop || !!words, stop: stop && !words }, TO_HIM.test(next) || TO_HIM.test(between)))) return false;
  }
  return !/^\W*$/.test(parts[0]);
}

/** Whether these are their very words, only without what was wrapped around them. What was put together out of something else is not said to him directly. */
const theirWords = (text, original) => {
  const flat = (s) => ` ${straight(String(s)).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  return text === original || (flat(text).trim() !== '' && flat(original).includes(flat(text)));
};

module.exports = { holds, theirWords, wishes, joints, kindOf, sortOf, verdict };
