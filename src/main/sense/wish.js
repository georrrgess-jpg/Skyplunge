'use strict';
// A wish taken apart, by its words alone: what is to be done, thing by thing; under which condition and within which limits; what
// waits for what; and what they took back while they spoke. "Export the beat as a wav, but not the vocals, um, and then mail it
// to Jonas, no wait, to Mira" is two things to do, a limit on the first, and Jonas gets nothing.
//
// Three make use of it: the session, which does not leave a sentence to a skill that hears only a part of it (./covers.js), the
// agent, which gives the outline to the model once, and the goal of a job, which is held against what was done at the end.
// It never decides what a wish means. Where it is not sure, a piece stays with the one before it, so that no word is lost.
const { straight } = require('../language');
const { remembered } = require('../later');
const { unquoted } = require('../crew/clauses');
const { VERB, TWOFOLD } = require('./verbs');
const { takeOut, numbered } = require('./items');

const LONGEST = 1500, MOST = 12;
const i = (s) => new RegExp(s, 'i');

const NUMBER = '(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|\\d+)';

const NUMBERS = `${NUMBER}(?:[ -]${NUMBER})*`, A_NUMBER = new RegExp(`(?<![\\w'-])${NUMBERS}(?![\\w'-])`, 'gi'), ONLY_NUMBER = new RegExp(`^${NUMBERS}$`, 'i');
/** "Make that twenty five", "say seven": a number in the place of a number. */
const MAKE_IT = new RegExp(`^(?:(?:make|call) (?:it|that)|(?:let'?s |better )?say|better|(?:it|that|they)'(?:s|re)(?: only)?) (?=${NUMBERS}(?![\\w'-]))`, 'i');

// --- the little words ----------------------------------------------------------------------------
const FILL = "(?:um+|uh+|uhm|erm?|h+m+|ooh+|ugh|aw+|oi|(?:good )?morning(?=[!.,])|right(?= (?:i|we|so|let)\\b)|oh|ah|well|yeah|yep|yes|okay|ok|alright|all right|right(?=,)|so|now|hey|hi|hello|bob|please|just|maybe|perhaps|basically|kindly|you know|i guess|i think|i mean(?=,? (?:and|then|also))|quickly|real quick|also|too|as well|again|by the way|btw|while you(?:'re| are) at it|one more thing|another thing|the other thing)";
const THEN = '(?:(?:only )?then|after that|afterwards?|after which|next(?! \\w+(?:$|,| please| in))|finally|lastly|last(?:ly| of all|(?=,))|at the end|in the end|when (?:that|it|this)(?:\'s| is) done|once (?:that|it|this|you)(?:\'s|\'re| is| are) (?:done|finished|ready|through)(?! \\w+ing)(?: with (?:that|it))?|when you(?:\'re| are) (?:done|finished|ready)(?: with (?:that|it|this))?|secondly|thirdly|second(?=,)|third(?=,)|from there)';
const FIRST = `(?:but )?(?:first(?:ly)?(?: of all| off)?(?! (?:${NUMBER}|one|\\w+(?:$|,)))|before (?:that|this(?=,)|anything else|all that)|to start(?: with)?|start by|begin by)`;
const HEAD = i(`^(?:(?:(and|but|plus|or)|(${THEN})|(${FIRST})|${FILL})(?![\\w'])[\\s,.:]*)+`);
/** Said before what they want, and no part of it. */
const ASKS = i("^(?:(?:please|just|maybe|also|then|kindly|quickly|now) )*(?:(?:i(?:'d| would| do)?(?: really| just| also| actually| still)? (?:want|need|like|love|prefer)(?: it if)?(?: for)?(?: you)?(?: to)?|we (?:need|want|have) to|i (?:have|got) to|i'?ve got to|(?:can|could|would|will|won't) you(?: please| maybe| just| also| kindly| quickly| possibly)*(?: be (?:so kind|a dear)(?: as)?(?: and| to)?)?|(?:can|could|may|shall) we|you (?:can|could|should|may|might|need to|have to|want to)|do you (?:think|reckon) you (?:can|could)|do you mind|would you mind|let'?s|go ahead and|go and|make sure(?: that)?(?: to| you)?|be sure to|remember to|don'?t forget to|feel free to|try(?: to| and)?|help me(?: to)?|i was (?:wondering|hoping)(?: if)?(?: you (?:can|could|would))?|is it possible (?:to|for you to)|any chance (?:you )?(?:can|could)|do me a favou?r(?: and)?|i'?m (?:after|looking for)|it(?:'?d| would) be (?:great|nice|good|lovely|cool|brilliant|helpful) (?:if you(?: could| can| would)?|to)|if you (?:can|could)|manage to|start to|you know what|i'?m going to need(?: you)?(?: to)?|the (?:next|other|last|first) thing(?: i (?:want|need))?(?: you)? (?:is )?to(?: do)?(?: is)?(?: to)?)(?: |$))+(?:(?:please|just|maybe|also|then|kindly|quickly) )*");
const DOES = i(`^(${VERB})(?![\\w'-])`), DOING = i(`^(?:${VERB.replace(/^\(\?:/, '').replace(/\)$/, '')})ing\\b`);
/** What a deed is done to, or how: after a word that may be a thing as well this shows that it is none. */
const OBJECT = /^\s+(?:(?:the|a|an|my|your|our|his|her|their|its|this|that|these|those|it|them|me|us|him|all|both|each|every|everything|everyone|any|some|another|one|two|three|four|five|six|ten|\d+|up|down|off|on|out|in|into|to|for|over|back|with|as|at|by|only|just|between|through|again|whatever|what|which|how|new|louder|quieter)(?![\w-])|\p{Lu}|["“'_])/u, COUNTED = new RegExp(`^\\s+${NUMBER}\\b`, 'i');
const NO_DEED = /^(?:(?:set|run|end|start) of|go by|go with|see you|double sided|print files?|do (?:not|n't|you|we|i|they)|work(?:s|ing)?$|like (?:the|a|an|it|that|this|last|in|on|before|we|you|i|he|she|they|always|usual)\b|time(?:s)?\b|(?:right|left|back|down|up)\b|open (?:source|questions?|tabs|windows)\b|clean (?:and|look)|cut(?:s)? (?:and paste)|start (?:to|date|time)|end (?:to|date|time)|stop (?:words|motion)|watch (?:out|time)|test (?:data|results?|suite|cases?)|mix ?down\b(?! the)|post (?:it|production)|print (?:quality|preview|bed|head|time)s?\b(?! (?:the|it|a|my))|key (?:points?|words?|frames?|signature|findings?)|layer (?:height|mask|one|two|\d)|note (?:pad|book)|let me know|(?:change|update|test|error|git) ?logs?\b|group chat|call (?:notes|log)|check ?list|book (?:list|cover|club)|text (?:size|box|file|colou?r|layer|message)s?\b|mail (?:merge|address)|sign (?:language|off)|screen ?shots?$|report (?:card|tab)|share price|order (?:number|by|history))/i;
/** "Tell Anna to open the door and call Mum", "remind me to buy milk and post the letter": what follows is for them. */
const THEIRS = /^(?:remind(?:er)?\b|(?:tell|ask|text|message|dm|e-?mail|mail|write(?: to)?|reply(?: to)?|let|warn|ping|whatsapp)\b.{1,40}?\b(?:that|to say|saying|know|to|if|whether)\b|(?:write|type|jot|note|say|dictate|send|post|make|add|leave|put|draft|answer|reply)\b.*\b(?:that says?|saying|says?|note that|down that|with the (?:words|text|title))\b|(?:note|remember|write down|jot down)\b)/i;

const UNDER = "(?:if|unless|until|till|once(?! more| again|,)|when(?!'s| is (?:the|my)| are (?:the|my)| do(?:es)? )|whenever|before(?! that(?:$|[,.]))|after(?!$|[,.])|while|as soon as|as long as|so long as|the moment|the minute|in case(?!$|[,.])|provided(?: that)?|assuming|otherwise|or else|even if|only (?:if|when|once|after)|not (?:before|until)|except (?:if|when)|every time|by the time|during|depending on)";
const SUB = i(`^${UNDER}(?![\\w'])`);
const WHY = /^(?:because|cause|cos|coz|since|as (?:i|it|the|we|there)|so (?:that|i|it|we|the|they|he|she|people|everyone)|given (?:that|how)|seeing (?:that|as)|in order to|that way)\b/i;
const NOT = /^(?:don'?t|do not|never|no need to|(?:you )?(?:don'?t|do not) (?:have|need) to|not|neither|nor|without|except(?: for)?|excluding|apart from|other than|besides|minus|but not|leave (?:out|alone)|leave .{2,40}\b(?:alone|as (?:it|they) (?:is|are)|untouched|out(?: of (?:it|this))?|where (?:it|they) (?:is|are))$|skip(?! (?:to|ahead|forward|back|this (?:song|track)|the (?:song|track|next|first))\b)|ignore|no (?!wait|sorry|actually|what|who|no\b|not\b|make|i\b|the\b|to\b|in\b|on\b|for\b|it\b|that\b|scratch|hang|hold)[\w-]+)\b/i;
const ONLY = /^(?:only|just (?:the|for|in|on|one|two)|at (?:most|least|the (?:most|latest|earliest))|no (?:more|less|fewer|longer|later|earlier) than|(?:maximum|minimum|max|min|up to|under|over|less than|more than|around|about|roughly|exactly|ideally|preferably|as (?:short|small|long|big|simple|few|many|much|quietly|close) as)\b.*|not (?:more|less|longer|later) than|within|like (?:half|double|a|an|really|super)|bar (?:the|any|a)|by (?:\w+day|tomorrow|tonight|noon|\d)|(?:the )?same (?:as|way|style|settings?|format|thing)|(?:exactly |just )?like (?:last|the last|the|before|we|you|i|always|usual|it|in)|the way|as (?:usual|always|before|last time)|and (?:only|nothing) |nothing (?:else|more|fancy)|instead of|rather than|keep(?:ing)? (?:it|the (?:rest|others?|original|same))|make sure)\b/i;
/** "Keep the bit about Grandma", after something else: no deed of its own, but what must not be touched by it. */
const KEEPS = /^(?:leave|keep|retain|preserve|spare)\s+(?!(?:going|on \w+ing|an eye|track|me (?:posted|updated)|a (?:note|message|comment|copy))\b)\S/i;
/** What a letter is to say belongs to the letter. */
const LETTER = /^(?:write|reply|answer|respond|send|mail|e-?mail|message|text|dm|draft|tell|post)\b/i, SAYING = /^(?:say|ask (?:him|her|them|if|whether|for)|tell (?:him|her|them)|thank|apologi[sz]e|mention|sign (?:it|off)|cc|bcc)\b/i;
/** "Next tab", "timer twelve minutes", "volume to half", "Word left": a wish without a verb. */
const NOUNS = new RegExp(`\\b(?:${NUMBER}|left|right|up|down|on|off|to|next|previous|louder|quieter|brighter|darker|timers?|alarm|volume|brightness|list|everywhere|every|same|half|full screen|more|less|again|new)\\b|^(?:mute|next|back)`, 'i');
const SWITCH = new RegExp(`^(?:(?:the|system|my) )*(?:volume|brightness|sound|music|timer|alarm|wi-?fi|bluetooth|dark mode|mic(?:rophone)?|(?!\\w+days? )\\p{Lu}[\\w ]{2,20}(?! (?:to|at|for) (?!${NUMBER}\\b|half|full|max|zero|mute|the |my ))) (?!on \\p{Lu})(?:(?:up|down|on|off|left|right|to|at|for|full screen|louder|quieter)\\b|${NUMBER}\\b)`, 'u');
/** "It should be in blue", "they have to fit on one page": how the thing before is to turn out. */
const STATE = new RegExp(`^(?!(?:with|like|for|from|in|on|at|and|of|as|to|not|no|the one|it|them|that|this)\\b)(?:(?:the|my) )?(?:[\\w-]+ ){1,3}(?:on|off|up|down|louder|quieter|(?:on|to) (?:the|my) (?:left|right|top|bottom)|to (?:${NUMBER}|half|full|max|zero|mute)(?: \\w+){0,2})$`, 'i');
/** "The totals need to be checked", "the installers can be deleted": what is to be done to something, without saying who. */
const SWITCHED = /^(?:turn|dim|set|switch|lights?)\b/i;
const PASSIVE = /^(?!(?:it|they|that|this|these|those|which|everything|each)\b)[\w' -]{2,45}? (?:(?:needs?|has|have|ought|wants?|got) to (?:be \w+(?:ed|en|t|wn|id|de)|go (?:in|into|to|on|under))|(?:should|can|must|could) (?:be \w+(?:ed|en|t|wn|id|de)|go (?:in|into|to|on|under)))\b/i;
const SHOULD = /^(?:it|they|that|this|these|those|the [\w ]{2,30}?|everything|nothing|each(?: \w+)?|all of (?:it|them)|my [\w ]{2,20}?)(?:'s| is| are)? ?(?:should(?:n'?t)?|must(?:n'?t)?|has to|have to|needs? to|can(?:'?t| ?not| only)?|supposed to|ought to|got to|doesn'?t (?:have|need) to|don'?t (?:have|need) to|may(?: not)?|will (?:need|have) to)\b/i;
/** "In this Word thing here add a column": where, and then what. */
const WITHIN = i(`^(?:in|from|on|for|at|under|inside) (?:the|this|that|my|our|all|every|\\w+'s) [\\w' -]{2,40}? ${VERB} (?:the|a|an|my|all|only|it|them|every|whatever|who|what|how|up|out|\\d+)\\b`);
const SAYS = /^(?:i(?:'m|'ve|'ll|'d)?|we(?:'re|'ve|'ll)?|he(?:'s)?|she(?:'s)?|they(?:'re|'ve)?|it(?:'s|'ll)?|there(?:'s)?|that(?:'s)?|this(?: \w+)?(?: is|'s| looks| sounds| has)|these are|those are|you(?:'re|'ve)?|my [\w' ]{1,30}? (?:is|are|was|has|have|needs|wants|said|says|just|keeps)|(?:the|our|his|her|their) [\w' ]{1,40}? (?:is|are|was|were|has|have|looks?|sounds?|seems?|feels?|keeps?|needs?|wants|won'?t|doesn'?t|isn'?t|aren'?t|says|said|came|went|got|fell|broke|stopped|started|crashed|did|didn'?t)|(?:the|our|his|her|their|that|this) [\w ]{1,30}?'s (?=\w)(?!\w+ (?:\w+ )?(?:to|and|in|on|for|from)\b)|nobody|everyone|everybody|someone|somebody)(?![\w'])/i;
const QUESTION = /^(?:what(?:'s|'re)?|who(?:'s)?|where(?:'s)?|why(?:'s)?|how(?:'s| (?:\w+ (?:is|are)|many|much|long|far|do|does|did|is|are|can|come|about))|which|when(?:'s| is| are| do| does)|is|are|do|does|did|am|has|have (?:i|we|you)|can i|should i|was|were|will (?:it|the)|any)(?![\w'])/i;

// --- where a sentence may be cut ---------------------------------------------------------------------
const JOINT = new RegExp(`(\\s*[;\\n]\\s*|(?<!\\b(?:a\\.?m|p\\.?m|st|dr|mr|mrs|ms|no|vs|etc|e\\.g|i\\.e|approx|fig|vol)|\\b\\p{Lu})[.!?…]+\\s+|\\s*,(?!(?<=\\d,)\\d)\\s*|\\s+[–—-]+\\s+|\\s+(?=(?:and(?! (?:an? )?(?:half|quarter|${NUMBER})\\b)|(?<!\\bonly )then|but|plus|or)\\s)|(?<!\\b(?:ask|asks|asked|see|check|know|wonder|out|look|look up|sure|decide|tell|say|says|remember|explain|show|not|only|even|just|or|and|but|wait|watch|exactly|right|shortly|minutes?|hours?|days?|weeks?|soon|long|ever)(?: (?:me|him|her|them))?)\\s+(?=(?:${UNDER})(?![\\w']))|\\s+(?=(?:because|so (?:that|i can|we can|it)|except|excluding|without|don't|do not|no wait|wait no|scratch that|actually|i mean|no sorry|sorry no|also|finally|afterwards?)(?![\\w'])))`, 'iu');
const HARD = /[.!?;\n…]/;

/** The pieces, with what stood before each. What is in quotes is cut nowhere. */
function pieces(t) {
  const plain = unquoted(t), out = [];
  let at = 0, joint = '';
  const list = plain.split(JOINT);
  for (let n = 0; n < list.length; n += 2) {
    const piece = list[n] || '';
    out.push({ joint, text: t.slice(at, at + piece.length), at });
    at += piece.length;
    joint = list[n + 1] || '';
    at += joint.length;
  }
  return out.filter((p) => /[\p{L}\p{N}]/u.test(p.text));
}

// --- changes of mind ----------------------------------------------------------------------------------
/** "No API and no save" is a limit; only "no, save" changes anything. */
const BARE = '\\s+(?:sav(?:e|ing)|print(?:ing|out)?|cop(?:y|ies)|export|preview|repeats?|edits?|changes?|undo|questions?)\\s*(?:$|[,.!]|and\\b)';
const TURN = `(?:no+(?!${BARE})(?=\\s*[,.!–—-]|\\s+(?:the|a|an|to|for|from|in|on|at|by|with|as|it|that|this|those|these|not|wait|sorry|actually|make|i|my|let's|hang|hold|scratch|only|just|don't|what's|what is|${VERB})\\b(?!\\s+(?:is|are))|$)|eh|nope|nah|wait(?! (?:for|until|till|\\d))|hang on|hold on(?! to)|sorry|oops|whoops|scratch that|strike that|forget (?:that|it)(?! |$)|correction|my (?:bad|mistake)|on second thoughts?|change of plans?|i changed my mind|or rather|rather|not that(?: one)?|never ?mind(?: that)?|i mean(?:t)?|actually|i take that back|let me rephrase(?: that)?)`;
const TURNED = i(`^(?:(?:and|but|or|oh|um+|uh+|hmm+|so|well|yeah)[\\s,]+)*(${TURN})(?![\\w'])(?:[\\s,.!:–—-]+(?:${TURN}|oh|um+|uh+|and|please|it'?s|that'?s|let'?s (?:do|say|make it|go with)|make (?:it|that)|do|rather|say(?= ${NUMBER}))(?![\\w']))*[\\s,.!:–—-]*`);
const FIRMLY = /scratch|strike|forget|take that back|changed? (?:my mind|of plan)|never ?mind|rephrase|no|wait|hang on|hold on|sorry|mean|correction|rather|second thought|not that/i;
const INSTEAD = /[\s,]+(?:instead|rather)$/i;

const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’.:%#+-]*/gu) || []);
const SMALL = new Set("a an the this that these those it its it's them they their there here i me my you your we us our he she him her his and or but so if then than to of in on at for with from by as is are was be been do does did can could will would should have has had not no yes please just also too very really now up down out off over into onto about all any some one ones thing things stuff okay ok um uh well like maybe again only want need let make get put go new".split(' '));
const root = (w) => w.replace(/'s$/, '').replace(/(?:ing|ed|es|s|e)$/, '');
/** The words that carry the meaning, without their endings. */
const telling = (s) => words(s).map((w) => w.replace(/[.:-]+$/, '')).filter((w) => !SMALL.has(w)).map(root);

/**
 * "to Mira" in the place of "to Jonas", "the blue one" for "the red one": only what is of the same kind gives way.
 * @returns { text, gone } or null when it is not plain what it replaces
 */
function giveWay(text, to) {
  const lead = /^(to|for|from|in|on|at|with|as|by|into|onto|under|of|about|after|before|between) /i.exec(to)?.[1];
  if (lead) {
    const all = [...text.matchAll(new RegExp(`(?<=\\s|^)${lead} (?:(?!\\b(?:to|for|from|in|on|at|with|as|by|into|and|but|under)\\b)[^,]){1,40}(?=\\s|,|$)`, 'gi'))], last = all.at(-1);
    if (last) return { text: `${text.slice(0, last.index)}${to}${text.slice(last.index + last[0].trimEnd().length)}`, gone: last[0].slice(lead.length + 1).trim() };
    return { text: `${text} ${to}`, gone: '' };
  }
  const count = ONLY_NUMBER.test(to) && [...text.matchAll(A_NUMBER)].at(-1);
  if (count) return { text: `${text.slice(0, count.index)}${to}${text.slice(count.index + count[0].length)}`, gone: count[0] };
  const mine = /^(the|a|an|my|this|that|his|her|our|their) (.+)$/i.exec(to);
  // "Bar chart, sorry no, a box plot": what was said last, between commas.
  const tail = /,\s*([^,]+)$/.exec(text)?.[1], small = (x) => x.split(' ').length <= 4;
  if (tail && small(tail) && to.split(' ').length <= 6 && !begins(tail, true) && (!/^(?:the|this|that|my) /i.test(to) || /^(?:the|this|that|my) /i.test(tail))) return { text: `${text.slice(0, text.length - tail.length)}${to}`, gone: tail };
  // "First eight" for "first six", "two and four" for "two and three": from the same word on, as many words as they say now.
  const old = text.split(' '), now = to.split(' '), from = old.findLastIndex((w, n) => n && w.toLowerCase() === now[0].toLowerCase());
  if (from > 0 && now.length > 1 && !mine && from + now.length <= old.length) return { text: [...old.slice(0, from), to, ...old.slice(from + now.length)].join(' '), gone: old.slice(from, from + now.length).join(' ') };
  if (!mine) {
    const end = old.findLastIndex((w, n) => n >= now.length && w.toLowerCase() === now.at(-1).toLowerCase());
    // "Wake me at six, no, half past six": what leads to it stays.
    const led = old.slice(Math.max(0, end - now.length + 1), end).findLastIndex((w) => /^(?:at|to|for|from|in|on|by|with|of|me|us|him|her|them|it)$/i.test(w)), start = end - now.length + 2 + led;
    if (end > 0 && now.length > 1) return { text: [...old.slice(0, start), to, ...old.slice(end + 1)].join(' '), gone: old.slice(start, end + 1).join(' ') };
    // One number for another, one name for another.
    const like = (w) => (new RegExp(`^${NUMBER}$`, 'i').test(w) ? 1 : /^\p{Lu}/u.test(w) ? 2 : 0), kindOf = now.length === 1 && like(to), at = kindOf ? old.findLastIndex((w, n) => n && like(w.replace(/[,.]$/, '')) === kindOf) : -1;
    if (at > 0) return { text: [...old.slice(0, at), to, ...old.slice(at + 1)].join(' '), gone: old[at] };
  }
  // "The walls sage, no, cream"
  if (!mine && now.length === 1 && old.length > 3 && /^[a-z]{3,}$/.test(to) && !ONLY_NUMBER.test(to) && !/^(?:the|a|an|my|this|that|to|for|in|on|at|it|them)$/i.test(old.at(-2)) && /^[a-z]{3,}$/.test(old.at(-1)) && !SMALL.has(old.at(-1))) return { text: [...old.slice(0, -1), to].join(' '), gone: old.at(-1) };
  // "Start Audible, no, the recording program, Audacity"
  if (old.length <= 4 && DOES.test(text)) return { text: `${old[0]} ${to}`, gone: old.slice(1).join(' ') };
  const kind = to.split(' ').at(-1).toLowerCase(), same = kind.length > 2 && [...text.matchAll(new RegExp(`(?<![\\w'-])(?:(?:the|a|an|my|this|that|his|her|our) )?(?:(?!(?:on|for|to|with|in|from|of|and|at|into)\\b)[\\w'-]+ ){0,3}?${kind.replace(/[^\w]/g, '\\$&')}\\b`, 'gi'))].at(-1);
  // "The red shoes, no, the blue shoes"
  if (same && same[0].toLowerCase() !== to.toLowerCase() && !DOES.test(same[0])) return { text: `${text.slice(0, same.index)}${to}${text.slice(same.index + same[0].length)}`, gone: same[0] };
  if (mine) {
    const name = /\p{Lu}[\w'-]*/u.exec(mine[2])?.[0], other = name && /\p{Lu}[\w'-]*$/u.exec(text);
    if (other && other.index) return { text: `${text.slice(0, other.index)}${to}`, gone: other[0] };
    // "A dog" takes the place of "a cat", and not that of "the bed".
    const sort = (w) => (/^(?:a|an)$/i.test(w) ? 1 : 2);
    const all = [...text.matchAll(/\b(?:the|a|an|my|this|that|his|her|our|their) (?:(?!(?:to|for|from|in|on|at|with|as|by|into|and|but|of|under|called|named)\b)[^\s,]+ ?){1,4}/gi)], last = all.filter((m) => sort(m[0].split(' ')[0]) === sort(mine[1])).at(-1) || (all.length === 1 ? all[0] : null);
    if (last) return { text: `${text.slice(0, last.index)}${to}${/ $/.test(last[0]) ? ' ' : ''}${text.slice(last.index + last[0].length)}`, gone: last[0].trim() };
  }
  return null;
}

// --- putting it together ---------------------------------------------------------------------------------
const clean = (s) => s.replace(/(?:^|[\s,]+)(?:um+|uh+m?|erm|hmm+)(?=[\s,.!?]|$)[,.]*/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s,.;:!–—-]+|(?:[\s,.;:!–—-]+(?:please|bob|thanks|thank you|and|then|but|or|also|cheers|(?<=,\s*)you know))*[\s,.;:!–—-]*$/gi, '').trim();

// Any language has more verbs than a list. A word in front of what it is done to, "nudge the bass", "frost it", is one by its
// place, when it is none of the little words that stand there as well and doesn't end like something else.
const PLACED = /^([a-z]{3,})(?: (?:up|down|out|off|back|over|away))? (?:the|it|them|this|that|these|those|my|your|our|his|her|their|me|us|him|everything|all|each|every|both|a|an)(?![\w'-])/;
const NO_VERB = /^(?:with|for|from|into|onto|about|like|just|only|both|all|than|that|this|these|those|what|when|where|which|who|whom|whose|why|how|because|and|but|not|also|maybe|even|after|before|under|over|near|inside|outside|without|within|during|until|till|since|while|plus|minus|except|via|per|are|was|were|has|had|have|does|did|can|could|should|would|will|may|might|must|the|his|her|its|our|your|their|they|you|she|one|two|three|four|five|six|seven|eight|nine|ten|once|twice|half|quite|such|then|there|here|around|above|below|behind|beside|between|against|across|along|through|towards?|upon|off|out|down|back|now|soon|later|still|too|very|rather|instead|always|never|often|again|ever|yet|if|unless|though|although|whether|whatever|whoever|wherever|enough|more|less|most|least|much|many|some|any|none|each|every|other|another|same|next|last|first|yes|yeah|nope|okay|sorry|thanks|please|well|sure|fine|good|great|nice|right|left|unlike|given|considering|regarding|said|says|told|got|gone|made|took|gave|came|went|sent|kept|left|mean|means|guess|think|know|hope|wish|believe|suppose|reckon|bet|need|want|love|hate|prefer)$/, NO_VERB_END = /(?:ing|ly|ed|ness|tion|ment|ity|[^s]s|er|est|ous|ful|ible|able|al|ic|n't)$/;
const placed = (rest) => { const m = PLACED.exec(rest) || /^([a-z]{3,}) (?:up|down|out|off|over) (?=\p{Lu})/u.exec(rest); return !!m && !NO_VERB.test(m[1]) && !NO_VERB_END.test(m[1]); };

/** Whether a number belongs where another one stands: "ten days" is none for "four people". */
function fits(text = '', rest = '') {
  const own = /^ (\w+)/.exec(rest)?.[1];
  return [...text.matchAll(A_NUMBER)].length > 0 && (!own || /^(?:to|now|with|for|please|at|in|on|because|since|if|so|as|and|but)$/i.test(own) || telling(text).includes(root(own)));
}

const ACTS = /^(?:play|open|start|stop|close|save|print|mail|send|copy|call|show|text|message)$/i;
/** Whether something to do begins here. @param firm it stands after a full stop or "then", where no thing is in a list */
function begins(rest, firm, joined) {
  if (/^(?:have a (?:look|go|read|listen)|think (?:up|of)|take a look)\b/i.test(rest)) return true;
  const m = DOES.exec(rest);
  if (!m) return placed(rest) && !NO_DEED.test(rest);
  if (NO_DEED.test(rest)) return false;
  const after = rest.slice(m[0].length);
  if (/^(?:'s|\s+(?:is|are|was|were|has|should|looks?|sounds?)\b)/i.test(after)) return false; // "the mix is", "export looks"
  return !TWOFOLD.test(m[1]) || firm || OBJECT.test(after) || (joined && ACTS.test(m[1]) && /^\s+\S/.test(after)) || COUNTED.test(after) || (/^\s*$/.test(after) ? joined === true : /^\s+[\p{L}\p{N}'-]+\s+\S/u.test(after) && !/^\s+(?:of|and|or|is|are|for)\b/i.test(after));
}

/** "Once that's exported close Blender": the condition, and where what is to be done begins, without a comma between them. */
function inner(rest) {
  if (!SUB.test(rest) || /^(?:otherwise|or else|else)\b/i.test(rest)) return -1;
  for (const m of rest.matchAll(new RegExp(`(?<=\\s)(?:just |please |then |also )?${VERB}(?= (?:the|my|it|me|this|that|a|an|them|everything|all|to|up|down|off|on|\\w+ \\w+)\\b)|(?<=\\s)(?:please|(?:can|could|would) you) `, 'gi'))) {
    if (/^(?:please|c|w)/i.test(m[0]) && /you $|please $/i.test(m[0])) return m.index;
    const before = rest.slice(0, m.index).trim(), last = before.split(' ').at(-1).toLowerCase();
    if (before.split(' ').length < 3 || !/(?:'s|'re|\b(?:is|are|has|have|does|goes|gets|ends?|done|finish\w*|starts?|stops?|comes?|looks?|sounds?|rings?|fails?|passes|\w+ed|\w+s))\b/i.test(before.split(' ').slice(1).join(' '))) continue;
    if (/^\w+ (?:those|these|the|my|all|both|your)(?: \w+)?$/i.test(before) && !/'s$/.test(before)) continue;
    if (/^(?:to|you|i|we|they|he|she|and|or|the|a|an|my|not|don't|can|could|will|would|should|must|just|never|n't|is|are|'s|of|your|their|his|her)$|'(?:ll|d|t)$/.test(last)) continue;
    return m.index;
  }
  // "Once you've got them they ought to go into Zotero"
  const falls = /(?<=\s\S+\s\S+\s)(?:they|it|those|these|that) (?:should|must|ought to|can|needs? to|has to|have to|goes?) (?!be\b)\w/i.exec(rest);
  if (falls && !/(?:that|if|and|or|because)$/i.test(rest.slice(0, falls.index).trim())) return falls.index;
  const so = /^(?:(?:if|when) (?:so|not|(?:it|he|she|they|that|there)(?: (?:is|are|has|have|does|do|did|hasn't|haven't|isn't|aren't|doesn't|don't|didn't)|'s not|'re not))|before you do (?:that|it|so)),? /i.exec(rest);
  if (so && begins(rest.slice(so[0].length).replace(ASKS, ''), true)) return so[0].length;
  // "If I pick it up myself what do I save"
  const asks = /(?<=\s\S+\s\S+\s)(?:what|how|where|who|which)(?:'s| (?:do|does|is|are|much|many|long|would|can|will)\b)/i.exec(rest);
  return asks ? asks.index : -1;
}

/** "Yellow's ugly", "thirty is too much": why it was taken back. */
const REASON = /^(?:(?:the|that|this) )?[\w-]+(?:'s| is| are| looks?| sounds?| runs?) (?:too|not|a bit|so|very|risky|ugly|cheesy|plenty|enough|fine|good|better|wrong|boring|\w+y$)/i;
const MORE = i("^(?:(?:bar|barring|except|excluding|minus|apart from|other than|say,|give or take) |(?:ask|check with|tell) me (?:first|before(?:hand)?)\\b)");
const GREETS = /^(?:okay|ok|right|hey|hi|hello|good|sorry|thanks?|yes|no|yeah|well|so|honestly|listen|bob|end of the day|for (?:today|now)|last (?:thing|one)|one (?:more|last) thing|quick (?:one|thing|question)|first (?:thing|of all))\b/i;
const SEEKS = /^i need (?!to |you )/i, LOOKS = /^(?:compare|look (?:for|around|round)|have a look|find|search|browse|check out|shop) ?/i;
const COMPLAINS = i("^(?:my|our|the|this) (?:\\S+ ){0,2}?\\S+(?:'s| is| are| keeps?) (?:\\S+ ){0,3}?(?:\\w+ing|slow|broken|full|wrong|gone|dead|a mess|a dump)(?: again| up)?$");
const HAS = /(^|, )i(?:'ve got| have|'ve) ((?:the|a|an|my|this) (?:(?!that\b|to\b|and\b)[^\s,]+ ?){1,6}?)(?: ?(?:now|today|tomorrow|soon|later|tonight|at [^,]+|on [^,]+))?$/i, THAT = /^(?!do |put |keep |leave |mail |send )[a-z]+ (?:that|it)(?= |$)/i;
/**
 * ", and either way colour the holidays yellow", ", and whatever we need goes on the list", ", and Yusuf should get a copy", ", and in half
 * an hour give me a shout": something to do that does not begin with its verb. Only after a comma and "and", where no thing is in a list.
 */
const ANYWAY = /^(?:either way|in any case|anyway|while you're (?:at it|there)|on top of that|for (?:the|that) \w+)[, ]+/i;
const FALLS = i(`^(?:any(?:thing|one)?|whatever|whichever|whoever|everything|everyone|every|each|all) .*(?:\\b(?:goes?|gets?|belongs?|needs?|wants?|should|must|can go|ought to)\\b|\\b(?:just )?${VERB} (?:it|them|that|those|into?|to|on|up|out|away|aside)\\b)`);
const OWES = /^(?!(?:i|we|you|he|she|it|they|that|this|which|who|what|the one)\b)(?:(?:the|my|our|a|every|each) )?[\w'-]+(?: [\w'-]+)? (?:should (?:get|have|go|come)|needs? (?:a|an|its|their|to (?:go|get|be|have))|gets? (?:a|an|the|its|their)|goes (?:in|on|to|into|under|at)|wants? (?:a|an|to be)) ?\S/i;
const LATER = i(`^in (?:an?|half an?|about|${NUMBERS}) [^,]*? ${VERB} (?:the|a|an|my|me|it|them|us|him|her|everything)\\b`);
const elsewise = (s) => FALLS.test(s) || OWES.test(s) || LATER.test(s);

/** What came out as a step of its own and is none: "bar the Easter weeks", "I need a new kettle … compare three", "my laptop's crawling again". */
function tidy(out) {
  const all = out.parts;
  if (out.hint) return;
  // "For each region below a hundred put a hundred in", "in the speech, bigger letters, sixteen": wishes without a verb that is known. Left out of
  // the list they would look as if they had been heard and set aside.
  const lost = all.length && (out.early || []).filter((c) => !SAYS.test(c) && !WHY.test(c) && !COMPLAINS.test(c) && !GREETS.test(c));
  if (lost?.length && telling(lost.join(' ')).length > 2) all.unshift({ text: lost.join(', '), then: false, not: [], when: [], loose: true });
  for (const p of all) p.text = p.text.replace(/^actually /i, '');
  for (const { part, item, had } of out.less || []) if (all.includes(part) && telling(item).length && (!telling(item).some((w) => telling(part.text).includes(w)) ? !had : !without(part, item)) && !/ not /.test(part.text)) part.text += `, but not ${clean(item)}`;
  for (let n = 0; n < all.length; n++) {
    const p = all[n], next = all[n + 1], prior = all[n - 1];
    // "Order paper, pens and a stapler, forget the pens": no step, but one thing less in an earlier one.
    const less = prior && !p.when.length && DROPS.exec(p.text), from = less && all.slice(0, n).findLast((x) => telling(less[1]).length && telling(less[1]).every((w) => telling(x.text).includes(w)));
    const gone = from && without(from, less[1]);
    if (gone) { out.off.push(gone); all.splice(n--, 1); continue; }
    if (from && (/^(?:\w+ )*(?:forget|scratch|strike)\b/i.test(p.text) || / (?:thing|bit|part|one)$/i.test(less[1]))) { out.off.push(from.text); all.splice(n, 1); all.splice(all.indexOf(from), 1); n -= 2; continue; }
    if (prior && !p.when.length && MORE.test(p.text)) { prior.text += `, ${p.text}`; prior.not.push(p.text, ...p.not); all.splice(n--, 1); continue; }
    if (next && !next.when.length && SEEKS.test(p.text) && LOOKS.test(next.text)) { next.text = `${p.text}, ${next.text}`; next.not.unshift(...p.not); next.when = p.when; all.splice(n--, 1); continue; }
    if (next && !p.when.length && !p.not.length && COMPLAINS.test(p.text)) { out.context.push(p.text); all.splice(n--, 1); continue; }
    // "I have the call with Tom now, and move that to three": what they have is no step, and says what "that" is.
    const has = next && !p.when.length && HAS.exec(p.text), points = has && THAT.exec(next.text);
    if (points) {
      next.text = `${points[0]} (${has[2].trim()})${next.text.slice(points[0].length)}`;
      next.points = true;
      p.text = p.text.slice(0, has.index);
      if (!p.text) { all.splice(n--, 1); continue; }
    }
    if (prior && !next && /^i need (?:the|some|more) (?:space|room|money|time|quiet|rest|desk|disk space)$/i.test(p.text)) { prior.why = p.text; out.context.push(p.text); all.splice(n--, 1); }
  }
}

/**
 * Takes one thing out of a part that names several. Where they stand in no row, the limit is written beside it.
 * @returns what was taken out, or null when it is all that the part is about
 */
function without(part, item) {
  const name = clean(item), about = telling(name), left = takeOut(part.text, name);
  if (left) { part.text = left; return name; }
  if (!about.length || !about.some((w) => telling(part.text).includes(w))) return null;
  // "Forget the printing", "forget the mail to Kim": the deed itself, or everything that it is done to.
  const [deed, ...rest] = telling(part.text.replace(/,? but not .*$/, ''));
  if (about.includes(deed) || (rest.length && rest.every((w) => about.includes(w))) || new RegExp(`^\\w+ (?:(?:the|a|an|my|this|that) )?${name.replace(/^(?:the|a|an|my|this|that) /i, '').replace(/[^\w ]/g, '\\$&')}(?= |$)`, 'i').test(part.text)) return null;
  part.text += `, but not ${name}`;
  return name;
}

const DROPS = /^(?:(?:no|actually|oh|and) )*(?:forget(?: about)?|scratch|skip|drop|strike|cross (?:off|out)|leave out|lose|cancel) ((?:(?:the|my|that) )?[^,]{2,40}?)(?: again| after all)?$/i;

/** @returns { text, parts: [{ text, then, when, not: [], theirs }], keep: [], off: [], said: [] , turned, asks } */
function read(text) {
  const plain = straight(text), whole = plain.length > LONGEST ? plain.slice(0, LONGEST) : plain, counted = numbered(whole), put = counted?.join('. ') || whole, out = { text: put, counted: !!counted, parts: [], keep: [], off: [], context: [], turned: false, first: false };
  const { parts } = out;
  let waiting = [], lead = '', then = false, first = false, open = null, carried = false, either = null, before = null, mild = false; // conditions that come before what they are for
  const last = () => parts.at(-1);
  const add = (s, o = {}) => {
    const part = { text: `${lead ? `${lead} ` : ''}${clean(s)}`, then: then && parts.length > 0, not: [], when: waiting.splice(0), ...o };
    if (!part.text && !part.when.length) return;
    if (first && parts.length) parts.splice(parts.length - 1, 0, { ...part, then: false }), (last().then = true), (out.first = true), (open = parts.at(-2));
    else parts.push(part), (open = part);
    then = first = false;
    lead = '';
  };
  const goOn = (joint, s) => {
    if (waiting.length) return void waiting.push(`${waiting.pop()}${joint}${s}`);
    if (!open) return void add(s, { loose: true });
    before = { part: open, text: open.text, said: s };
    open.text = `${open.text}${/^\s*[.!?]/.test(joint) ? '. ' : joint || ' '}${s}`.replace(/\s+/g, ' ');
  };
  const spare = (item) => ((out.less ||= []).push({ part: open, item: item.replace(/,? (?:actually|after all|though|i mean|now)$/i, ''), had: telling(item).some((w) => telling(open.text).includes(w)) }), before = null);
  const all = pieces(put);
  let mended = false; // a number or a name has just been put in the place of another
  for (const [at, { joint, text: raw }] of all.entries()) {
    const just = mended;
    mended = false;
    const hard = !joint || HARD.test(joint);
    let rest = raw.trim(), head = null;
    // --- they change their mind ---
    const turn = TURNED.exec(rest), marks = turn?.[0] || '';
    // "Two and four, I mean": that has been heard already.
    if (just && turn && !joint.trim() && /^(?:i mean(?:t)?|actually|rather)\W*$/i.test(rest)) continue;
    if (turn && (parts.length || waiting.length) && (FIRMLY.test(marks) || joint) && !(/^no\s$/i.test(marks) && NOT.test(rest)) && !(/^(?:actually|sorry)\W*$/i.test(marks) && /^(?:also|and|can you also|one more)\b/i.test(rest.slice(marks.length)))) {
      const what = rest.slice(marks.length).trim();
      out.turned = true;
      // "Four and a half, actually": what was just said is itself the correction.
      if (!what && before && before.part === open && !joint.trim() && /^(?:actually|i mean|rather)$/i.test(marks.trim())) {
        const change = giveWay(before.text, before.said.replace(/^(?:it|that) (?:was|is) /i, ''));
        if (change) { open.text = change.text; if (change.gone) out.off.push(change.gone); }
        continue;
      }
      if (!what) { then = then || false; open = open || last(); out.pending = /that|forget|never|scratch|strike|plan|mind/i.test(marks) ? 'all' : 'some'; continue; }
      rest = what;
      out.pending = /scratch|strike|forget|take that back|chang|never ?mind/i.test(marks) ? 'all' : 'some';
    }
    // "GitLab, uh, GitHub I mean", "four and a half, actually"
    if (parts.length && !/^not /i.test(rest) && /\S,? (?:i mean(?:t)?|actually)$/i.test(rest) && rest.split(' ').length <= 7 && !begins(rest.replace(HEAD, ''), true) && !SUB.test(rest) && !out.pending) (out.pending = 'some'), (out.turned = true);
    head = HEAD.exec(rest);
    // "And" alone does not make a new thing; "then" and "first" say where it belongs.
    const said = head?.[0] || '', isThen = i(`(?:^|[\\s,])${THEN}(?![\\w'])`).test(said), isFirst = new RegExp(`(?:^|[\\s,])${FIRST}(?![\\w'])`, 'i').test(said) && !isThen, isOr = /^or\b/i.test(said), isAlso = /\b(?:also|too|as well|one more|another|by the way|btw|while you)\b/i.test(said);
    const bare = rest.slice(said.length).trim(), joined = /^and\b/i.test(said) || carried;
    carried = !bare && /^and\b/i.test(said);
    if (!bare) { then ||= isThen; first ||= isFirst && parts.length > 0; if (out.pending && !isAlso) out.pending = out.pending; continue; }
    const wish = bare.replace(ASKS, ''), asked = wish !== bare, firm = hard || isThen || isFirst || isAlso || asked;
    const pending = out.pending;
    delete out.pending;
    then ||= isThen;
    first ||= isFirst && parts.length > 0;
    const when = isThen && i("(?:^|[\\s,])(only then|at the end|in the end|(?:when|once) [^,]*?(?:done|finished|ready|through)(?: with (?:that|it|this))?)(?![\\w'])").exec(said)?.[1];
    if (when) lead = when;
    // --- what follows a change of mind ---
    if (pending && (parts.length || waiting.length)) {
      const wasMild = mild;
      mild = false;
      const to = clean(wish).replace(INSTEAD, '').replace(/,? (?:i mean(?:t)?|actually)$/i, '').replace(/^(?:and )?(?:it|that) (?:was|is) /i, '').replace(MAKE_IT, ''), kind = pending;
      // "No, nine is the timeline, so six to eight": the reason first, and then what they want.
      if ((SAYS.test(to) || REASON.test(to)) && !asked && !(/^(?:it|that)'s (?:the|a|an|my) /i.test(to) && open && giveWay(open.text, to.replace(/^\w+'s /, '')))) { if (/ (?:is|are|was|were) (?:fine|good|okay|ok|great|perfect|right)$|'s (?:fine|good|okay|great|perfect)$/i.test(to)) out.keep.push(to); out.context.push(to); out.pending = kind; out.why = to; continue; }
      // "Close the Ableton window, no, not that one, the other"
      if (/^the other(?: one)?$/i.test(to) && open) { open.text = /\b(?:the|this|that) (?!other)/i.test(open.text) ? open.text.replace(/\b(?:the|this|that) (?!other)/i, 'the other ') : `${open.text}, the other one`; out.unsure = true; continue; } // which one that is can only be seen on the screen
      if (/^(?:nothing|wrong|rubbish|what(?:'s| is| was) (?:it|that|the name).*|how do you say)$/i.test(to) || QUESTION.test(to) && /called|name|again$/i.test(to)) { out.pending = kind; continue; }
      const neither = /^not (.+)$/i.exec(to);
      if (neither) { if (open) spare(neither[1]); if (!/^(?:that|this|those|these|them|it)(?: ones?)?$/i.test(neither[1])) out.off.push(neither[1]); out.pending = kind; out.why = to; mild = true; continue; }
      if (first && begins(wish, true)) { add(wish); continue; } // "no wait, first save it"
      if (isAlso) { add(wish); continue; }
      const cancel = /^(?:don'?t(?: do (?:that|it))?|leave (?:it|that|out)|skip|forget(?: about)?|never ?mind|no need to|not) ?(.*)$/i.exec(to);
      if (cancel && !/^not /i.test(to)) {
        const about = telling(cancel[1]), at = about.length ? parts.findLastIndex((p) => telling(p.text).some((w) => about.includes(w))) : parts.length - 1;
        // "Forget the butter" takes one thing out of "put butter and oat milk on the list", and not all of it.
        const one = at >= 0 && about.length ? without(parts[at], cancel[1]) : null;
        if (one) out.off.push(one), (open = parts[at]);
        else if (at >= 0) out.off.push(parts[at].text), parts.splice(at, 1), (open = last() || null);
        else out.keep.push(to);
        continue;
      }
      // "Actually leave Marlene off", "no, leave the logo where it is": a limit on it, and it stays.
      const spared = KEEPS.test(to) && telling(to.replace(/^\w+ /, '')), at0 = parts.indexOf(open || last());
      // "Take the second verse out, no, keep the second verse": nothing is left of it.
      if (spared && at0 >= 0 && spared.length && telling(parts[at0].text.replace(/^\w+ /, '')).every((w) => spared.includes(w))) { out.off.push(parts[at0].text); parts.splice(at0, 1); open = last() || null; out.keep.push(to); continue; }
      if (KEEPS.test(to) && last() && / /.test(to.replace(/^\w+ /, ''))) { (open || last()).not.push(to); (open || last()).text += `, but ${to}`; continue; }
      if (SUB.test(to) && !begins(to, true)) { (open || last()).text += `, ${to}`; continue; }
      // "To Jonas and Mira, no, just Mira": of what they had named one is left, so that one gives way to nothing.
      const named = open || last(), core = /\b(?:just|only)\b/i.test(said) || /^(?:just|only)\s/i.test(to) ? to.replace(/^(?:just|only)\s+/i, '') : '';
      if (core && named && ` ${named.text.toLowerCase()} `.includes(` ${core.toLowerCase()} `)) { named.text += `, or rather only ${core}`; out.unsure = true; continue; }
      const number = new RegExp(`^${NUMBERS}(?= |$)`, 'i').exec(to)?.[0], counted = number && fits((open || last())?.text, to.slice(number.length)) && to !== clean(wish) && last() && giveWay((open || last()).text, number);
      if (counted) { (open || last()).text = `${counted.text}${to.slice(number.length)}`; out.off.push(counted.gone); mended = true; continue; }
      if (begins(to, true) || QUESTION.test(to)) {
        // "Make it warm instead": the thing itself was only named before.
        if (last() && !hard && !isThen && /^(?:make|do|have|call|name) (?:it|that|them|this) /i.test(to) && !/^(?:make|do|have|call|name) (?:it|that|them|this)\b/i.test(last().text)) { last().text += `, or rather ${to}`; open = last(); continue; }
        const old = last(), [a, b] = [old, { text: to }].map((p) => DOES.exec(p?.text || '')?.[1].toLowerCase());
        // The same deed on another thing, or all of it another way: the one before is off.
        if (old && (pending === 'all' || a === b || INSTEAD.test(clean(wish)) || telling(to).some((w) => telling(old.text).includes(w)) || !(isThen || wasMild))) {
          out.off.push(old.text);
          parts.pop();
          then = then || old.then;
          waiting.push(...old.when);
        }
        add(to);
        continue;
      }
      const old = open || last(), change = old && giveWay(old.text, to.replace(/^(?:(?:it|that)(?:'s| is)|the one is) /i, ''));
      if (change) (old.text = change.text), change.gone && out.off.push(change.gone), (mended = true);
      else if (old) (old.text += `, or rather ${to}`), (out.unsure = true);
      continue;
    }
    // "I'm ten minutes late, make it fifteen", and "size thirty eight, they run small, thirty nine". "They're ten or eleven" says how old they are.
    const more = open && (MAKE_IT.test(bare) || (!isOr && ONLY_NUMBER.test(clean(bare)) && at && SAYS.test(all[at - 1].text.trim()))) && new RegExp(`^${NUMBERS}(?= |$)`, 'i').exec(bare.replace(MAKE_IT, ''))?.[0];
    const named = more && clean(bare).replace(MAKE_IT, ''), own = named && fits(open.text, named.slice(more.length)), instead = named && (own || !/^say /i.test(bare)) && giveWay(open.text, own ? more : named);
    if (instead) { open.text = `${instead.text}${own ? named.slice(more.length) : ''}`; out.off.push(instead.gone); out.turned = true; continue; }
    // --- "not that one, the other one" ---
    if (NOT.test(bare) && !(begins(bare, false) && !/^(?:skip|ignore|leave)/i.test(bare))) {
      const s = clean(bare), no = (/^not (.+)$/i.exec(s)?.[1] || '').replace(/,? (?:actually|after all|though)$/i, ''), about = telling(no);
      if (no && open && takeOut(open.text, no)) { spare(no); out.off.push(no); out.turned = true; continue; } // one of several that they named
      // "Not those, the USB ones", "in the channel, not the channel, straight to Bruno": something else follows in its place.
      if (no && open && (/^(?:that|this|those|these|the)(?: one| ones)?$/i.test(no) || (about.length && about.every((w) => telling(open.text).includes(w))))) {
        Object.assign(out, { pending: about.length ? 'all' : 'some', turned: true, why: s });
        continue;
      }
      if (waiting.length && !open) { waiting.push(s); continue; }
      if (open && !(hard && /^(?:don'?t|do not|never)/i.test(s))) (open.not.push(s), (open.text += !/\b(?:so|because|as|that) (?:i|you|we|they|he|she|it)$|\bto$/i.test(open.text) && /^(?:don'?t|do not|never|not|leave|no (?!i|you|he|she|it|we|they|that)\w)/i.test(s) ? `, but ${s}` : `${joint.includes(',') || joined ? ', ' : ' '}${s}`));
      else out.keep.push(s);
      continue;
    }
    // --- conditions ---
    if (/^otherwise\W*$/i.test(bare) && open) { open.text += ' otherwise'; continue; }
    if (SUB.test(bare)) {
      const cut = inner(bare);
      if (cut > 0) { waiting.push(clean(bare.slice(0, cut))); if (isThen) then = true; add(bare.slice(cut).replace(ASKS, '')); continue; }
      // At the beginning it is for what comes, and in the middle for what came.
      const next = all[at + 1], onward = next && /,/.test(joint) && /^(?:if|when|once|as soon as|whenever)\b/i.test(bare) && /,/.test(next.joint) && begins(next.text.replace(HEAD, '').replace(ASKS, ''), true);
      if (!open || hard || isThen || onward || joined || /^(?:otherwise|else|or else|if not|if so)\b/i.test(bare) || (isAlso || /^and\b|^but\b/i.test(said))) waiting.push(clean(bare));
      else (open.under = true), (open.text += ` ${clean(bare)}`);
      if (/^(?:otherwise|else|or else)\s/i.test(bare)) {
        const s = bare.replace(/^(?:otherwise|or else|else),?\s*/i, '').replace(ASKS, '');
        if (begins(s, true)) { waiting.splice(-1, 1, 'otherwise'); add(s); }
      }
      continue;
    }
    if (/^so i can\b/i.test(rest) || (open && !hard && !joined && !isThen && !isAlso && /^i(?:'ve)? (?:need|want|have|got|'d like) to\b/i.test(bare))) { open && (open.why = clean(bare)); out.context.push(clean(bare)); continue; }
    if (WHY.test(bare) && !asked) { if (open) open.why = clean(bare); out.context.push(clean(bare)); continue; }
    // --- something to do ---
    if (open && KEEPS.test(wish) && !isThen) { open.not.push(clean(wish)); open.text += `, ${/^but\b/i.test(said) ? 'but ' : ''}${clean(wish)}`; continue; }
    if (open && !hard && /^(?:watch|look at) (?:me|what i|how i)\b/i.test(open.text) && /^(?:learn|remember|memori[sz]e|note) (?:it|this|that|how)\b/i.test(wish)) { goOn(' and ', clean(wish)); continue; } // one thing: he is to learn it by watching
    if (open && LETTER.test(open.text) && SAYING.test(wish) && !isThen) { goOn(/^and\b/i.test(said) ? ' and ' : ', ', clean(wish)); continue; }
    const both = open && LETTER.test(open.text) && /^and\b/i.test(said) && / (?:at|for|on) /i.test(bare); // "mail Mia, Tom and Zoe at five"
    if (open && joint && !both && (SWITCH.test(bare) || PASSIVE.test(bare) || (STATE.test(clean(bare)) && (!DOES.test(open.text) || SWITCHED.test(open.text))))) { add(bare); continue; }
    // "A cat, or a dog, yeah, dog": of two, the one they come back to.
    if (either && open === either.part && telling(bare)[0] && telling(either.to).includes(telling(bare)[0])) {
      const change = giveWay(either.before, either.to);
      if (change) (open.text = change.text), out.off.push(change.gone), (out.turned = true);
      either = null;
      if (change) continue;
    }
    either = open && isOr && clean(bare).split(' ').length < 5 ? { part: open, before: open.text, to: clean(bare) } : null;
    const free = open && THEIRS.test(open.text), verb = begins(wish, firm, joined);
    const apart = open && /[,;.]/.test(joint) && joined && !isOr && !open.text.startsWith('watch');
    if (apart && !verb) {
      const s = wish.replace(ANYWAY, ''), later = s !== wish && begins(s, true);
      if (later || (!LETTER.test(open.text) && !/\b(?:that|say(?:ing)?)\b/i.test(open.text) && elsewise(wish))) { add(later ? s : wish); continue; }
      if (QUESTION.test(bare) && !THEIRS.test(open.text) && clean(bare).split(' ').length > 3) { add(bare, { question: true }); continue; }
    }
    if (verb && !isOr && !(free && !hard && !isThen && !asked && !/,/.test(joint))) { add(wish); continue; }
    if (isThen && /\b(?:then|after that|afterwards?|finally)\b/i.test(said) && open && !verb && / /.test(clean(bare)) && !/^(?:by|to|for|from|in|on|at|with|of|into|the (?:rest|others?))\b/i.test(bare) && !SAYS.test(bare) && !ONLY.test(bare) && !QUESTION.test(bare) && !/^(?:only )?then$/i.test(bare) && !free) { add(bare); continue; } // "then a fade", "and then once more, properly"
    if (asked && !verb && /^(?:i|we|it)\b/i.test(bare) && !SAYS.test(wish)) { add(bare); continue; } // "I need three slides"
    if (QUESTION.test(bare) && !isOr && (firm || !open || open.question)) { add(bare, { question: true }); continue; }
    if ((ONLY.test(bare) || SHOULD.test(bare)) && open && !isOr) { (open.text += `, ${clean(bare)}`); continue; }
    if (PASSIVE.test(bare)) { add(bare); continue; }
    if (SAYS.test(bare) && !asked) { out.context.push(clean(bare)); if (open && !hard) goOn(', ', clean(bare)); continue; }
    if ((!open || firm) && WITHIN.test(bare)) { add(bare); continue; }
    if (!open && !waiting.length) { if ((!out.context.length || SWITCH.test(bare) || STATE.test(clean(bare)) || /^(?:timer|alarm|reminder|volume|brightness)\b/i.test(bare)) && NOUNS.test(bare) && !/^(?:too|so|very|good|great|nice|sorry|thanks?|morning|yes|no|right$)\b/i.test(bare) && !/^right$/i.test(bare)) add(bare, { loose: true }); else { out.context.push(clean(bare)); if (!parts.length) (out.early ||= []).push(clean(bare)); } continue; }
    if (waiting.length && !open) { waiting.push(`${waiting.pop()}, ${clean(bare)}`); continue; }
    goOn(/^(?:and|or|but)\b/i.test(said) ? `${joint.trim() ? joint : ' '}${said.trim().split(/[\s,]+/)[0]} ` : joint, clean(bare));
  }
  if (waiting.length && last()) (last().under = true), (last().text += `, ${waiting.join(', ')}`);
  if (out.pending && out.why && last()) last().text += `, ${out.why}`;
  // Nothing was asked for in so many words: what they said is itself the wish.
  if (!parts.length && out.context.length) (out.parts = [{ text: clean(put), not: [], when: [], hint: true }]), (out.hint = true);
  for (const p of out.parts) p.text = clean(p.text);
  tidy(out);
  out.parts = out.parts.filter((p) => p.text).slice(0, MOST);
  return out;
}

/** As read(), kept for next time: one sentence is asked about many times. */
const wish = remembered(read);

module.exports = { wish, telling, begins, words, root, SUB, NOT, THEIRS, QUESTION };
