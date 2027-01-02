'use strict';
// "Remember that Dana is my manager", "forget that", "what do you know about me?":
// understood and done on this PC, without the model. What is not plainly one of
// these goes on to it.
const { understood } = require('../later');
const { toYou, slotOf, against, endOf, swap, valueOf, cap, CANON, ROLE, lower, isOver } = require('./facts');
const { isSecret } = require('./secrets');
const { terms } = require('./words');
const { apostrophes, noNoise, secondThought, takenBack } = require('../language');

const POLITE = /^(?:(?:hey|hi|ok|okay|alright|so|and|oh|please|bob|also|now|by the way|btw|can you|could you|would you|will you|i want you to|i(?:'d| would) like you to|i need you to|well|actually|yeah|yes)[ ,]+)+/i;
const TAIL = /[ ,]+(?:please|bob|thanks|thank you|okay|for me|for (?:the )?(?:future|next time|later)|from now on)$/i;

const REMEMBER = /^(?:(?:please )?(?:always )?(?:remember|keep in mind|bear in mind|make a mental note|do(?:n't| not) forget)|for future reference,?(?: remember)?)\b[ ,:]*(that\b[ ,:]*)?(.+)$/i;
// The same in other words, all of which end up as "remember that ...".
const MEMORY = "(?:(?:your|the|my|bob's|his) )?(?:(?:long[- ]term|own|permanent) )?memor(?:y|ies)\\b(?! (?:card|stick|usage|leak|foam|lane|of|test|game|slot)\\b)";
const KEEP = '(?:add|save|put|store|write|commit|keep|log|record|stick|enter|note|file|lock|have|update|include)';
const INTO = new RegExp(`^${KEEP}(?: (?:this|that|it|the following|down|a note|something|one thing|the fact))?(?: down)? (?:to|in|into|on|with) ${MEMORY}(?: (?:bank|page|list))?(?: the fact)?[ ,:;.?!-]*(?:(?:that|with|to say|saying|this)\\b[ ,:]*)?(.+)$`, 'i');
const TO_IT = new RegExp(`^${KEEP} (?:the fact )?(?:that )?(.+?),? (?:to|in|into) ${MEMORY}$`, 'i');
const UPDATE = new RegExp(`^(?:update|change|correct|fix) ${MEMORY}[ ,:;.-]*(?:(?:to say|so that|because|with|and|that|to)\\b[ ,:]*)?(?:that )?(.+)$`, 'i');
const MEMORISE = /^(?:(?:please )?(?:memori[sz]e|(?:learn|note|take note|make (?:a )?note|store|save|record|register|know)(?= that\b)|make sure (?:that )?(?:you |to )(?:always )?(?:remember|know|keep in mind)|(?:always )?remember for (?:the future|next time|later)|never forget|you (?:should|need to|must|have to|can) (?:remember|know|keep in mind)|try to remember|remember (?:this|the following)(?=\s*[:,])))[ ,:]*(?:(?:that|this)\b[ ,:]*)?(.+)$/i;
const POINTS = /^(?:this|that|it|these|those|them)(?: (?:too|as well|for me|now))?$/i;

/** What they plainly want kept, or ''. "To always use Chrome" is a rule: "always use Chrome". */
function toKeep(t) {
  const m = INTO.exec(t) || UPDATE.exec(t) || TO_IT.exec(t) || MEMORISE.exec(t);
  const fact = (m?.[1] || '').replace(/^(?:that|the fact that) /i, '').replace(/^to (?=(?:always|never|not)\b)/i, '').replace(/^not /i, 'never ').replace(/^to (?=(?:use|open|call|keep|put|write|speak|answer)\b)/i, 'always ').trim();
  return POINTS.test(fact) ? '' : fact;
}

const REMEMBER_LAST = /^(.{8,}?)[,.;]+ (?:please )?(?:remember|keep) (?:that|this)(?: in mind)?$/i;
// "Remember to buy milk" is a task, "remember this page" is about the screen, "remember when we..." is talk.
const OTHER = /^(?:to|when|how|what|where|who|which|why|whether|if|the (?:last|next|first)|me|it|this|these|those|here|there|he|she|they|you|your|(?:i|we) (?:said|told|asked|mentioned|was|were))\b/i;
const HAS_VERB = /\b(?:lent|borrowed|gave|owes?|left|hid|lands?|falls?|runs?|expires?|leaves?|arrives?|gets? up|finish(?:es)?|closed|visits?|hosts?|comes?|stays?|enjoys?|collects?|park|parked|moved|born|married|graduated|switched|quit|stopped|started|met|bought|got|study|teach|walk|run|play|watch|read|wear|own|cook|train|commute|is|are|was|am|has|have|likes?|loves?|hates?|prefers?|wants?|needs?|go(?:es)?|belongs?|lives?|works?|uses?|flies|fly|drives?|eats?|drinks?|speaks?|sits?|starts?|ends?|opens?|closes?|costs?|pays?|calls?|call|means?|gets?|takes?|puts?|saves?|keeps?|sends?|signs?|writes?|always|never|usually|don't|doesn't|can't|cannot|won't|should|must|only)\b|\b\w+'(?:s|m|re|ve)\b/i;
const ABOUT_THEM = /^(?:i|i'm|i've|i'd|we|we're|my|our|call me|always|never)\b/i;
// An order hidden in the sentence, or something that takes a clock and not a memory.
const ORDER = /(?:\band\b|\bthen\b|,|\bso\b)\s+(?:then |please |also |now )*(?:open|send|e-?mail|write|call (?!me\b)|make|create|put|add|book|find|search|remind|set|tell|show|start|close|play|draw|move|delete|print|message|reply|schedule|order|buy|check)\b/i;
// It is about what they have in front of them: "remember that the second paragraph is too long".
const IN_FRONT = /\bthe (?:[\w-]+ )?(?:paragraph|sentence|column|row|cell|slide|page|title|heading|headline|table|chart|graph|button|tab|window|font)\b/i;
const DUE = /\bi(?:'ve got|'ve| have| need| must| should|'ve to| have to| gotta)\b.*\b(?:at \d|today|tonight|tomorrow|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|in (?:an?|\d+) (?:hours?|minutes?|days?))/i;

const FORGET_LAST = /^(?:no[ ,]+|actually[ ,]+)*(?:forget (?:that|this|that one|what i just (?:said|told you))(?: again)?|do(?:n't| not) (?:remember|keep|save) (?:that|this|it)|un-?remember (?:that|this|it))$/i;
// In plain words this is about the memory only when that is the very last thing that they had him do.
const UNDO = /^(?:no[ ,]+|actually[ ,]+)*(?:(?:undo|reverse|take back)(?: (?:that|this|it|(?:everything|what) you(?:'ve)?(?: just)? d(?:id|one)))?|take (?:that|it) back)$/i;
const FORGET_ALL = /^(?:forget|delete|erase|clear|wipe)(?: (?:everything|all(?: of it)?|all the things|anything|what)(?: that)? (?:you(?:'ve| have)? )?(?:know|knew|remember(?:ed)?|learn(?:ed|t)|saved?|kept|stored|noted)(?: down)?(?: about (?:me|us))| (?:everything|all) about me| (?:your|the|my|all your) memor(?:y|ies)(?: (?:about|of) me)?)$/i;
const FORGET = /^(?:forget|stop remembering|you can forget|delete (?:the (?:fact|memory)|your memory))(?: (that|about|what you know about|everything about|all about|everything you know about))? (.+)$/i;
const BACK = /^(?:bring|put|get) (?:it|that|them|those|my memor(?:y|ies))(?: all)? back$|^remember (?:it|them|that|those) again$/i;

const ALL = /^(?:what|which things) (?:do|did|have|can) you (?:know|remember(?:ed)?|learn(?:ed|t)?|saved?|stored?|got|keep|kept)(?: down)? (?:about|on|from) (?:me|us)(?: so far| now)?$|^(?:tell me |do you know )?(?:what|anything|everything) you (?:know|remember|have learned)?(?: |$)?(?:about|on) me$|^do you (?:know|remember) anything about me$/i;
const SHOW = /^(?:show|open|bring up|let me see)(?: me)? (?:(?:your|the|my|bob's) memor(?:y|ies)|(?:everything|what|all)(?: that)? you (?:know|remember) about me)(?: page)?$/i;
const ABOUT = /^(?:show me |tell me )?(?:what|do) (?:do |did )?you (?:know|remember)(?: anything)? about (.+)$|^what did i (?:tell|say to) you about (.+)$/i;
const ASKS = [
  [/^(?:who|what)(?:'s| is| are) (?:my|our) ([\p{L} -]+?)(?:'?s name)?$/u, (m) => `my ${canon(m[1])}`],
  [/^(?:when|what)(?:'s| is) my (birthday|anniversary)$/, (m) => `my ${canon(m[1])}`],
  [/^(?:when|what|who)(?:'s| is) ([\p{L}][\p{L} -]*?)'s ([\p{L} -]+)$/u, (m) => `${m[1].replace(/^my /, '')}'s ${canon(m[2])}`],
  [/^where (?:did (?:i|we) (?:park|leave the car)(?: the car| my car)?|(?:is|'s) (?:my|the) car(?: parked)?)$/, () => 'i parked'],
  [/^where do i (live|work)$/, (m) => `i ${m[1]}`],
  [/^where do (?:the |my )?(.+?) (?:go|belong)$/, (m) => `place ${m[1]}`],
];
// "Where's the spare key?" An answer only when they have told him so, in one plain fact. See recall().
const QUESTION = /^(?:(?:do you (?:know|remember) |remind me |tell me )(?=who|where|when|how))?(who(?:'s| is)|where(?:'s| is| are| did i (?:say|tell you|put|leave|park))|when (?:does|do|is|did i say)|how do i (?:take|like|have)) (?:(?:the|my|our) )?(?!(?:it|this|that|he|she|they|you|here|there)\b)([\p{L}\d][\p{L}\d' -]{1,50}?)(?: (?:is|was|are|were|again|run out|runs out|end|expire|start|finish))*$/u;
const PLACED = /\b(?:(?:in|on|at)(?! (?:the |a )?(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|mornings?|afternoons?|evenings?|weekends?|weekdays?|noon|night|\d{1,2}(?::\d\d)? ?(?:[ap]m|o)))|under|behind|by|beside|next to|inside|with|above|below|near)\b/i;
const DATED = /\b(?:january|february|march|april|may|june|july|august|september|october|november|december|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|20\d\d|\d{1,2}(?::\d\d)? ?[ap]m|at \d|the \d{1,2}(?:st|nd|rd|th))\b/i;
const canon = (w) => (CANON.get(w) || w).replace(/\b(favo|colo)r/g, '$1ur');

const list = (texts) => texts.map((t) => toYou(t)).join('. ').replace(/(^|\. )(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());

// --- putting right what he knows ---
const LEAD = /^(?:(?:no|nope|wait|sorry|oops|correction|wrong|actually|well|hey|bob)[,.! ]+|(?:that(?:'s| is)|you(?:'re| are|'ve| have)?(?: got)?)(?: (?:that|it))? (?:not (?:right|correct|true)(?: any ?more)?|wrong|incorrect|mistaken|out ?dated|old)[,.;! ]+|(?:that|it)(?:'s| has)? changed[,.;! ]+)+/i;
const TO = /^(?:update|change|correct|fix) (?:my|our) ([\p{L} -]+?) to (.+)$/iu;
const VALUE = /^(?:it(?:'s| is)|he(?:'s| is)|she(?:'s| is)|they(?:'re| are)|the (?:right|correct) (?:one|name|answer) is) (?:actually |now |really |called )?(.{2,60}?)(?: now)?$/i;
const NOT_THAT = /,? (?:and )?not (?:the )?([^,]{1,40})$/i;
const GAVE_UP = /^i (?:don't|do not|no longer|never) (.+?) any ?more$|^i (?:no longer|stopped|quit|gave up) (.+)$/i;
const DIET = /^i(?:'m| am) (?:a )?(?:vegan|vegetarian|pescatarian|left[- ]handed|right[- ]handed)$/i;
const PARKED = /^(?:i|we)(?:'ve| have)? (?:just )?parked (?:the car |my car )?(?:in|on|at|by|near|behind|under|next to|outside) /i;
const ALIAS = /^when i (?:say|ask for|talk about) .{2,40}?,? i(?:'m)? (?:mean|always mean|am talking about) .{2,80}$/i;
const RULE = /^from now on,? (?:please |always )?((?:save|put|store|keep|file) .+)$/i;
const MOVED = /^[Ii](?:'ve| have)? (?:just |recently )?moved to \p{Lu}/u;
const MISTAKEN = /^(?:you(?:'ve| have)? (?:got |have )?)?(?:my|our) ([\p{L} -]{3,30}?) (?:is |are )?wrong[,.;:! ]+(?:(?:it(?:'s| is| should be)|they are) )(.{2,60})$/iu;
const NEW = /^my new ((?:home |work |office |e-?mail |mail )?(?:address|e-?mail|(?:phone |mobile |cell )?number|manager|boss|job|doctor|dentist|landlord)) is \S/i;

// “Remember the bins go out on Thursdays”: how something is, always or for a while. What happens on one day belongs in the calendar.
const STATE = /^(?:the|our|\p{Lu}[\p{L}'-]+(?:'s)?)\b.{1,60}?\b(?:is|are|go(?:es)?|opens?|closes?|costs?|belongs?|lives?|works?|likes?|loves?|hates?|has|have|needs?|wants?|runs?|expires?|owes?|borrowed|keeps?)\b/u;
const ONE_DAY = /\b(?:meeting|appointment|event|call|flight|train|bus|deadline|party|game|match|today|tonight|tomorrow|this (?:morning|afternoon|evening|week)|now|next (?:week|month|\w+day))\b/i;
// “Remember where I put the passport: in the desk”
const WHERE_PUT = /^where (i|we) (?:have |'ve )?(parked|put|left|keep|kept|hid)( [^,:;]{2,40}?)?(?: ?[:;,]| -) ?(?:it(?:'s| is) |they(?:'re| are) )?((?:in|on|at|under|behind|by|beside|next to|inside|above|below) .{2,60})$/i;
// What is asked of a thing they have told him of, in the forms that name neither a place nor a day.
const WHO_HAS = /^who(?: has|'s| is| did i| did we| borrowed)(?: got| lend| give| gave)? (?:(?:the|my|our) )?([\p{L}\d][\p{L}\d' -]{1,40}?)(?: to| from)?$/u;
const CALLED = /^(?:what|who)(?:'s| is| are) (?:(?:the|my|our) )?([\p{L}\d][\p{L}\d' -]{1,40}?)(?:'s? name| called)$/u;
const NAMED = /\b\p{Lu}[\p{L}'’-]+/u;

// Said plainly and about nothing else, these are told to be known: a name, a number, a taste, a habit.
const TELLS = [
  /^(?:my|our) (?:(?!(?:file|folder|document|slide|sheet|page|project|program|game|product|band|channel|class|method|repo|branch|database|computer|screen|title|variable|function|app|table|column|report|presentation|character|chapter|essay|story)\b)[\p{L}'-]+ ){1,3}(?:name is|is (?:called|named)|are (?:called|named)) (?!(?:the|a|an|on|off|not|wrong|by|away|back|in|out|up|to|for|after|about|this|that)\b)\p{L}[\p{L}' -]{1,40}$/iu,
  /^(?:please )?call me (?!(?:back|later|when|if|at|on|in|an?|the|tomorrow|today|tonight|now|again|maybe|by|from|crazy|old|up|out|and)\b)\p{L}[\p{L}'-]{1,20}$/iu,
  /^(?:my|our) (?!(?:order|tracking|flight|case|ticket|reference|confirmation|page|issue|invoice|account|card|serial)\b)(?:[\p{L}]+ ){1,2}(?:number|size) is #?\d[\d -]{0,16}$/iu,
  /^i(?: (?:really|absolutely) )? ?(?:hate|love|can't stand|cannot stand|(?:'m|am) allergic to) (?!(?:it|this|that|these|those|you|your|the|to|when|how|what|him|her|them|my|an?|our|working|being|red|blue|green|yellow|orange|purple|pink|black|white|gr[ae]y)\b)\p{L}+(?: \p{L}+)?$/iu,
  /^(?:(?:my|our) (?:[\p{L}'-]+'s )?|\p{Lu}[\p{L}-]+'s )(?:birthday|(?:wedding )?anniversary|name day) is (?:on )?(?:the )?(?:(?:january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?|\d{1,2}(?:st|nd|rd|th)?(?: of)? (?:january|february|march|april|may|june|july|august|september|october|november|december))$/iu,
  /^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)? is (?:my|our) (?:(?:best|old|new|older|younger|big|little) )?(?:wife|husband|partner|girlfriend|boyfriend|son|daughter|brother|sister|mother|father|mom|mum|dad|aunt|uncle|cousin|niece|nephew|grand\p{L}+|boss|manager|assistant|colleague|co-?worker|neighbou?r|landlord|doctor|dentist|teacher|coach|friend|roommate|flatmate|accountant|lawyer|vet|dog|cat)(?:[ -]in[ -]law)?$/u,
  /^i (?:always |usually )?(?:take|drink|like|have) my (?:coffee|tea|eggs|steak|toast|matcha|latte|espresso|burgers?) (?!(?:at|on|now|today|here|back|away)\b).+$/i,
  /^i (?:work from home|work remotely|work late|go to (?:the )?\p{L}+|have \p{L}+(?: (?:practice|class|lessons?))?) (?:on|every) (?:mon|tues|wednes|thurs|fri|satur|sun)days?(?: and (?:(?:on|every) )?(?:mon|tues|wednes|thurs|fri|satur|sun)days?)*$/iu,
  /^my (?:dentist|doctor|gp|vet|landlord|landlady|plumber|electrician|gardener|cleaner|hairdresser|barber|accountant|lawyer|therapist|tutor|coach|teacher|manager|boss|professor|mechanic|nanny|babysitter|neighbou?r|roommate|flatmate) is (?:(?:dr|mr|mrs|ms|miss|prof(?:essor)?)\.? )?(?!(?:The|A|An|In|On|At|Not|So|Very|Really|Mine|Here|There)\b)\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)?$/u,
];
const telling = (t) => TELLS.some((r) => r.test(t)) && !(/^i have .* on \w+day$/i.test(t)); // "I have football on Friday" is this Friday's

// "Actually it's June 10", straight after he said June 9: only when it is the same sort of thing.
const NOT_SO = /^(?:(?:no|well|actually|sorry|wait|hm+)[, ]+)+(?:it|that)(?:'s| is| was)(?: actually| really)? (.{2,40})$/i;
const sort = (v = '') => (/\b(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(v) ? 'date' : /\d/.test(v) ? 'number' : /^\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*$/u.test(v) ? 'name' : '');
const PARK_ASKED = /^(?:do you (?:know|remember) )?where (?:(?:did i|i|have i) (?:park(?:ed)?(?: (?:my|the) car)?|(?:leave|left|put) (?:my|the) car)|(?:is|'s) (?:my|the) car(?: parked)?)$/i;

const shape = (v) => (/\S@\S| at \S+ dot \S/i.test(v) ? 'mail' : /\d/.test(v) ? 'number' : /^\p{Lu}/u.test(v) ? 'name' : '');
/** Whether this can stand in the place of what he knew: "my email is down" is no address, and "my name is missing here" no name. */
function answers(text, old) {
  const { slot = '' } = slotOf(text) || {}, now = shape(valueOf(text)), was = old && slotOf(old.text)?.slot === slot ? shape(valueOf(old.text)) : '';
  if (!/^(?:my|our|\p{L}[\p{L} -]*'s) /u.test(slot)) return true;
  if (/e-?mail$/.test(slot) || was === 'mail') return now === 'mail';
  if (/(?:phone|number|mobile)$/.test(slot)) return now === 'number';
  if (/ job$/.test(slot)) return !!now || /^(?:an?|at|as|in|with|the) /i.test(valueOf(text));
  return !!now || (was ? false : !(ROLE.has(slot.replace(/^\S+ /, '')) || / (?:name|address)$/.test(slot)));
}

/**
 * "Dana's birthday is actually March 13", "Dana isn't my manager anymore", "that's not right, it's Priya":
 * only when it puts something right that he has kept, or is plainly new about them.
 * @param last the fact they have just heard of
 * @returns { text, old } to keep instead, { gone } to forget, or null
 */
function correction(raw, items, last) {
  const c = meant(raw.replace(/\b(name(?:'s|’s| is)(?: actually| really)?) spelled (?=\p{Lu})/u, '$1 '), items, last);
  return c?.text && !answers(c.text, c.old) ? null : c;
}
function meant(raw, items, last) {
  if (/\?\s*$/.test(raw) || raw.length > 160) return null;
  const all = noNoise(raw.trim().replace(/[‘’]/g, "'")).replace(/[.!\s]+$/, ''), t = all.replace(LEAD, ''), wrong = t !== all && !/^(?:actually|well|hey|bob)[, ]+$/i.test(all.slice(0, all.length - t.length));
  if (!t || ORDER.test(t) || IN_FRONT.test(t) || DUE.test(t)) return null;
  let m = wrong && last && VALUE.exec(t.replace(NOT_THAT, ''));
  if (m) {
    const text = swap(last.text, m[1]);
    if (text && lower(text) !== lower(last.text)) return { text, old: last };
  }
  m = last && NOT_SO.exec(all);
  if (m && sort(m[1]) && sort(m[1]) === sort(last.text.split(/ (?:is|are|on|at|was) /).at(-1))) {
    const text = swap(last.text, m[1]);
    if (text && lower(text) !== lower(last.text)) return { text, old: last };
  }
  if (ALIAS.test(t)) return { text: t, old: items.find((f) => against(t, f.text) === 'instead') };
  const rule = RULE.exec(t);
  if (rule) return slotOf(rule[1]) ? { text: rule[1], old: items.find((f) => against(rule[1], f.text) === 'instead') } : null;
  const end = endOf(t), over = end ? items.filter((f) => against(end, f.text) === 'same') : [];
  if (over.length) return { gone: over };
  m = MISTAKEN.exec(t);
  if (m && !/\b(?:file|page|document|order|email|mail|spelling|grammar)\b/i.test(m[1])) return { text: `my ${m[1]} is ${m[2]}`, old: items.find((f) => against(`my ${m[1]} is ${m[2]}`, f.text) === 'instead') };
  m = TO.exec(t);
  const said = (m ? `my ${m[1]} is ${m[2]}` : t).replace(/ (?:now|from now on|these days)$/i, '').replace(/\b(?:actually|really|now) /i, '').replace(/^((?:my|our)) new /i, '$1 ');
  const plain = wrong || / not /.test(said) ? said.replace(NOT_THAT, '') : said, slot = slotOf(plain);
  if (m && !CANON.has(m[1].toLowerCase()) && !items.some((f) => slotOf(f.text)?.slot === slot?.slot)) return null; // "change my wallpaper to blue"
  if (!slot && !ABOUT_THEM.test(plain)) return null;
  let old = items.find((f) => against(plain, f.text) === 'instead');
  // "Anne, not Anna" names the one that goes, and "I don't drink coffee anymore" what is over.
  const not = !old && NOT_THAT.exec(t)?.[1], mine = !old && GAVE_UP.exec(t), about = terms(mine ? mine[1] || mine[2] : plain);
  if (not) old = items.find((f) => ((has) => terms(not).length && terms(not).every((w) => has.includes(w)) && about.some((w) => has.includes(w) && !terms(not).includes(w)))(terms(f.text)));
  if (mine) {
    const fits = items.filter((f) => /^(?:i|my)\b/i.test(f.text) && ((has) => about.slice(-1).every((w) => has.includes(w)))(terms(f.text)));
    if (fits.length === 1) old = fits[0];
  }
  // "My dog is called Max now": the same one under another name.
  if (!old && slot && / now$/i.test(t) && shape(valueOf(plain)) === 'name') {
    // “My sister is Anna” and “my sister’s name is Beth” speak of one person.
    const whom = (s = '') => s.replace(/^(?:my|our) /, '').replace(/'s name$/, ''), alike = items.filter((f) => slotOf(f.text) && whom(slotOf(f.text).slot) === whom(slot.slot));
    if (alike.length === 1 && shape(valueOf(alike[0].text)) === 'name') old = alike[0];
  }
  if (old) return { text: plain, old };
  if (wrong && items.some((f) => against(plain, f.text) === 'same')) return { text: plain };
  if (wrong && slot?.single && slotOf(plain)) return { text: plain };
  if (/^i (?:don't|do not) (?:eat|drink|smoke) .+ any ?more$/i.test(t)) return { text: t.replace(/ any ?more$/i, '') };
  return MOVED.test(t) || (slot && NEW.test(t)) || DIET.test(plain) || PARKED.test(t) || (m && slot) ? { text: plain } : null;
}

// --- questions about what they have told him ---
const WONDERS = /^(?:what|which|who|whose|where|when|how|do|does|did|am|is|are|have|has)(?:'s|'re)?\b/;
const WHOSE = /\b(?:i|my|mine|our|me|we)\b/;
// What is so at this moment is for the calendar, the mail and the PC to say.
const LIVE = /\b(?:schedule|calendar|agenda|meetings?|appointments?|events?|inbox|e-?mails?|messages?|tasks?|to-?dos?|to do list|reminders?|timers?|alarms?|battery|screen|volume|weather|free|busy|next|latest|newest|last|unread|today|tonight|tomorrow|yesterday|this (?:week|month|morning|afternoon|evening)|right now|open|running)\b/;
const LIVE_ALONE = /\b(?:my|our) (?:schedule|calendar|agenda|(?:meetings?|appointments?|tasks?|to-?dos?)|to-?do list|battery|volume|day|week|(?:next|latest|newest) .+)[?!. ]*$/;
const VAGUE = new Set(terms('time day date name names called kind type sort number again exactly currently now usually always'));

/** What somebody wants of the memory: { act, text } or null. */
const understand = understood((text) => {
  let t = noNoise(apostrophes(text.trim().replace(/[‘’]/g, "'"))).replace(/[.!?\s]+$/, '').replace(POLITE, '');
  if (SHOW.test(t)) return { act: 'show' };
  if (ALL.test(t)) return { act: 'all' };
  if (FORGET_LAST.test(t)) return { act: 'undo' };
  if (BACK.test(t)) return { act: 'back' };
  if (FORGET_ALL.test(t)) return { act: 'clear' };
  let m = ABOUT.exec(t);
  if (m) return { act: 'about', text: m[1] || m[2] };
  t = t.replace(TAIL, '');
  m = FORGET.exec(t);
  if (m && !OTHER.test(m[2])) return { act: 'forget', text: m[2].replace(/\b(?:old|former|previous) /i, ''), some: /about/.test(m[1] || ''), plainly: !!m[1] };
  const low = lower(t).replace(/^(?:do you (?:know|remember)|remind me|tell me) (who|where) (.+) (is|are)$/, '$1 $3 $2'); // "do you remember who Dana is"
  for (const [re, slot] of ASKS) if ((m = re.exec(low))) return { act: 'ask', slot: slot(m) };
  m = QUESTION.exec(low);
  if (m) return { act: 'recall', text: m[2], how: m[1].split(/[' ]/)[0] };
  const plain = toKeep(t);
  const last = !plain && REMEMBER_LAST.exec(t);
  m = plain ? [t, 'that', plain] : !last && REMEMBER.exec(t);
  const put = m && WHERE_PUT.exec(m[2]);
  if (put) return { act: 'add', text: `${put[1] === 'i' ? 'I' : put[1]} ${put[2].toLowerCase()}${put[3] || ''} ${put[4]}` };
  const fact = (last ? last[1] : m?.[2] || '').replace(/^(?:that|the fact that) /i, '');
  if (!fact || OTHER.test(fact) || ORDER.test(fact) || DUE.test(fact) || !HAS_VERB.test(fact) || fact.split(/\s+/).length < (/^i'm /i.test(fact) ? 2 : 3)) return null;
  // "... is Karen, no, Carol": what is left of it after a second thought, the model can tell.
  if (secondThought(fact.replace(/\brather\b/gi, 'sooner')) || takenBack(fact) || IN_FRONT.test(fact)) return null;
  if (isSecret(fact)) return { act: 'add', text: fact }; // which says why not
  // "Remember that" makes it plain. Without it, it has to be about them, or the kind of thing one knows.
  if (!m?.[1] && !ABOUT_THEM.test(fact) && !slotOf(fact) && !(STATE.test(fact) && !ONE_DAY.test(fact))) return null;
  return { act: 'add', text: fact };
});

/**
 * @param deps { memory, on(), own() false when Bob put the request in line himself, open() shows the page,
 *               routines the ways he has learned, request() the number of the request being handled }
 * @returns something for session.use()
 */
function memorySkill({ memory, on, own = () => true, open, routines, request = () => 0, sure = async () => '' }) {
  let mine = -10; // the request that last changed the memory; "forget that" is about it for as long as nothing else came in between
  const changed = () => void (mine = request());
  let told = -10; // the same, for what they asked for in so many words
  const does = (answer, care = 'soon') => ({ care, run: async () => (typeof answer === 'function' ? answer() : { answer }) });
  /** "The spare key is in the shed" in the middle of a sentence. */
  const within = (fact) => toYou(fact.text).replace(/^(?:The|An?|When|If|On|In|At|All|Every|Never|Always)\b/, (w) => w.toLowerCase());
  const wording = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
  const off = () => ({ answer: 'My memory is switched off. You can switch it on under Memory in my window.' });

  let spoken = null; // { id, at } the fact they have just heard of
  const speak = (fact) => ((spoken = { id: fact.id, at: request() }), fact);
  /** The one fact that has all the words of a question, or null. */
  const answerTo = (low) => {
    if (!WONDERS.test(low) || LIVE.test(low) || low.length > 90) return null;
    const names = new Set(memory.items.flatMap((f) => (f.text.match(/(?<=\S\s+)\p{Lu}[\p{L}’'-]+/gu) || []).flatMap((w) => terms(w))));
    const want = [...new Set(terms(low.replace(WONDERS, ' ')))].filter((w) => !VAGUE.has(w));
    if (!(WHOSE.test(low) || want.some((w) => names.has(w))) || !(want.length > 1 || (want.length && /^(?:how do i (?:take|like|drink|have)|(?:what|who)(?: are|'re| is|'s) (?:my|our))\b/.test(low)))) return null;
    const fits = memory.meant(want.join(' ')).filter((f) => !isOver(f, Date.now()));
    // What is asked for has to be in it, besides the words of the question.
    const more = fits.filter((f) => terms(f.text).length > want.length || /^(?:do|does|am|is|are|have|has)\b/.test(low));
    return more.length === 1 && fits.length === 1 && !(/^when\b/.test(low) && !DATED.test(more[0].text)) && !(/^where\b/.test(low) && !PLACED.test(more[0].text)) ? more[0] : null;
  };

  /** What they have told him of a thing, in whatever words: only when one fact alone has it, and has what is asked for. The car is where it was left last. */
  const heardOf = (low) => {
    if (LIVE.test(low)) return null;
    if (PARK_ASKED.test(low.replace(/^where's /, 'where is '))) {
      return memory.items.findLast((f) => /\b(?:car|parked)\b/i.test(f.text) && PLACED.test(f.text) && !/\b(?:wash|insurance|keys?|papers|seat|service|dealer|repair)\b/i.test(f.text)) || null;
    }
    const who = WHO_HAS.exec(low), name = CALLED.exec(low), said = (who || name)?.[1];
    const want = said ? [...new Set(terms(said))].filter((w) => !VAGUE.has(w)) : [];
    if (!want.length) return null;
    const fits = memory.meant(want.join(' ')).filter((f) => !isOver(f, Date.now()));
    const right = (t) => (who ? /\b(?:lent|gave|has|have|borrowed|got|keeps?|with|is|are|looks after)\b/i.test(t) : /\b(?:is|are|called|named)\b/i.test(t)) && NAMED.test(t.replace(/^(?:the|my|our|an?|i|we)\s+/i, '').replace(/^\p{Ll}/u, ''));
    return fits.length === 1 && right(fits[0].text) ? fits[0] : null;
  };

  const add = (text) => {
    if (!on()) return off();
    try {
      const { fact, instead, known } = memory.add(text);
      changed();
      speak(fact);
      if (!known || instead.length) told = mine;
      if (known && !instead.length) return { answer: `I know. ${cap(toYou(fact.text))}.` };
      if (/^call me /i.test(fact.text)) return { answer: `Got it. I’ll call you ${fact.text.slice(8)}.` };
      return { answer: `Got it. ${cap(toYou(fact.text))}.${instead.length ? ` That takes the place of “${toYou(instead[0])}”.` : ''}`, voice: `Got it. ${cap(toYou(fact.text))}.` };
    } catch (e) {
      return { answer: e.message };
    }
  };
  /** The new one in the place of the old one, whatever the rules make of the two. */
  const put = ({ text, old }) => {
    if (!memory.get(old.id)) return add(text);
    try {
      const { fact, instead } = memory.add(text, { but: [old.id] });
      changed();
      told = mine;
      speak(fact);
      return { answer: `Thanks, I’ve changed that. ${cap(toYou(fact.text))}${instead.length && valueOf(instead[0]) && slotOf(instead[0]).slot === slotOf(fact.text)?.slot ? `, not ${valueOf(instead[0])}` : ''}.`, voice: `Thanks, I’ve changed that. ${cap(toYou(fact.text))}.` };
    } catch (e) {
      return { answer: e.message };
    }
  };
  const drop = (facts) => {
    const gone = memory.remove(facts.map((f) => f.id));
    changed();
    told = mine;
    return { answer: gone.length === 1 ? `Forgotten: ${within(gone[0])}.` : `Forgotten, all ${gone.length} of them. Say “bring them back” if that was too much.` };
  };

  return {
    brief: true, // see Session.knows()
    heeds: 'limits', order: 15.02, // before the jobs, which also know a "forget what you learned"
    changed,
    match(text, { wasAsked = false, running = false } = {}) {
      if (!wasAsked && memory.last && request() - told <= 1 && own() && UNDO.test(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(POLITE, ''))) {
        const { how } = memory.last;
        return does(() => ({ answer: !memory.undo() ? 'There is nothing to take back any more.' : how === 'removed' ? 'It’s all back.' : 'Forgotten.' }));
      }
      const want = understand(text), plain = text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(POLITE, '');
      if (own() && on() && !wasAsked && !running) {
        const name = /^(?:what(?:'s| is) my (?:first )?name|who am i|do you (?:know|remember) my name)$/i.test(plain) && !memory.about('my name') && memory.about('call me');
        if (name) return does(`You’re ${name.text.slice(8)}.`);
        const known = !answerTo(lower(plain)) && heardOf(lower(plain));
        if (known) return does(() => ({ answer: `${cap(toYou(speak(known).text))}.` }));
        if (PARK_ASKED.test(plain.replace(/^where's /i, 'where is ')) && !memory.about('i parked') && !answerTo(lower(plain))) return does('You haven’t told me where you parked. Say “I parked on level 3” next time and I’ll remember it.');
      }
      if (!want && own() && on() && !wasAsked && !running && memory.items.length + 1) {
        const last = spoken && request() - spoken.at <= 2 ? memory.get(spoken.id) : null, c = correction(text, memory.items, last);
        if (c?.gone) return does(() => drop(c.gone));
        if (c) return does(() => (c.old ? put(c) : add(c.text)));
        if (!/\?\s*$/.test(text) && telling(plain)) return does(() => add(plain));
        const fact = answerTo(lower(text.replace(POLITE, '')));
        if (fact) return does(() => ({ answer: `${/^(?:do|am|is|are|have|does|has)\b/i.test(text.replace(POLITE, '')) && !/\b(?:not|never|n.t)\b/.test(fact.text) ? 'Yes. ' : ''}${cap(toYou(speak(fact).text))}.` }));
      }
      if (!want || !own()) return null;
      const { act } = want;
      if (act === 'show') return does(() => (open(), { answer: 'Here is what I know about you.', voice: '' }));
      if (act === 'add') return does(() => add(want.text));
      if (act === 'undo') {
        // Only straight after something was kept; else it is about whatever they were talking of.
        if (wasAsked || !memory.last || !['added', 'changed'].includes(memory.last.how) || request() - mine > 1) return null;
        return does(() => ({ answer: memory.undo() ? 'Forgotten.' : 'There is nothing left to forget.' }));
      }
      if (act === 'back') {
        if (memory.last?.how !== 'removed' || request() - mine > 2) return null;
        return does(() => ({ answer: memory.undo() ? 'It’s all back.' : 'That is too long ago, sorry.' }));
      }
      if (act === 'clear') {
        return does(async () => {
          const all = memory.items.length, jobs = routines?.list?.length || 0;
          const not = (all || jobs) && (await sure(`Forget ${[all && wording(all, 'the one thing I know', 'things I know about you'), jobs && wording(jobs, 'the one job I learned', 'jobs I learned')].filter(Boolean).join(' and ')}?`));
          if (not) return { answer: not };
          const n = memory.clear().length, ways = routines?.forget() || 0;
          changed();
          if (!n && !ways) return { answer: 'I had not kept anything about you.' };
          return { answer: `Done. I’ve forgotten ${[n && wording(n, 'the one thing I knew', 'things about you'), ways && wording(ways, 'one job I had learned', 'jobs I had learned')].filter(Boolean).join(' and ')}.${n ? ' Say “bring it back” if you didn’t mean that.' : ''}` };
        });
      }
      if (act === 'forget') {
        // "Forget the budget", without a "that" or "about", may just as well be said of the work in hand.
        if (!want.plainly && /^(?:the|a|an|his|her|their|its|our|\w+[’']s)\b/i.test(want.text)) return null;
        const kept = memory.meant(want.text), facts = kept.length || !/^(?:(?:where )?(?:my|the) car(?: is)?|where i(?:'ve| have)? parked.*)$/i.test(want.text) ? kept : memory.items.filter((f) => PARKED.test(f.text));
        if (facts.length === 1 || (facts.length && want.some)) return wasAsked && !want.plainly ? null : does(() => drop(facts));
        if (facts.length) return does(`That fits ${facts.length} things: ${facts.slice(0, 3).map(within).join('; ')}. Which one should I forget?`);
        return null;
      }
      if (!on()) return act === 'all' ? does(off) : null;
      if (act === 'all') {
        const { items } = memory;
        if (!items.length) return routines?.list?.length ? null : does('Nothing yet. Tell me things like “remember that Dana is my manager”.');
        const some = items.slice(-5).reverse();
        return does(`${list(some.map((f) => f.text))}.${items.length > 5 ? ` And ${items.length - 5} more. Say “show me your memory” to see them all.` : ''}`);
      }
      if (act === 'recall') {
        const said = want.text.replace(/^(?:the |my )/, ''), all = terms(said).length ? memory.meant(said) : [];
        const fits = all.filter(({ text: f }) => (want.how === 'where' ? PLACED.test(f) : want.how === 'when' ? DATED.test(f) : want.how === 'who' ? lower(f).startsWith(`${said} is `) || new RegExp(` is (?:called |named )?${said.replace(/[^\p{L}\p{N} ]/gu, '.')}$`, 'u').test(lower(f)) : /^i\b/i.test(f)));
        const one = (fits.length === 1 && fits.length === all.length && fits[0]) || (!wasAsked && answerTo(lower(text.replace(POLITE, ''))));
        return one ? does(() => ({ answer: `${cap(toYou(speak(one).text))}.` })) : null;
      }
      if (act === 'about') {
        // Only what bears their name: what else there is to know about it, the model says.
        const wanted = terms(want.text);
        const facts = wanted.length ? memory.meant(want.text) : [];
        if (facts.length) return does(`${list(facts.slice(-5).map((f) => f.text))}.`);
        return /\b(?:do you remember|did i (?:tell|say))\b/i.test(text) && wanted.length ? does(`You haven’t told me anything about ${toYou(want.text.replace(/[?.!]+$/, ''))} yet.`) : null;
      }
      if (LIVE_ALONE.test(lower(text))) return null;
      const fact = memory.about(want.slot);
      const one = fact || (!wasAsked && answerTo(lower(text.replace(POLITE, ''))));
      return one ? does(() => ({ answer: `${cap(toYou(speak(one).text))}.` })) : null;
    },
  };
}

module.exports = { memorySkill, understand, correction };
