'use strict';
// Whether somebody is done. A pause alone does not tell: people stop in the middle of a thought, and rush through the
// ends. So everything that is known goes into one judgement here: the words so far, how the voice sounded where it
// stopped (renderer/melody.js), how long this person usually stops inside a sentence (stops.js), and what is going on.
// The answer is how much quiet it takes. Nothing in here waits, asks or does anything: session.js does.
const { SURE_MS } = require('./breath');
const { waitsFor } = require('./local');
const { classifyAnswer } = require('./risk');
const { VERBS } = require('./asked');

const AT_ONCE = 0, KNOWN = 300, WHOLE = 520, OPEN = 800; // ms of quiet
const ANSWER_MS = 380, YES_MS = 480; // the second is before something is allowed: "yes, but to Anna instead"
const MAYBE_MS = 1000, LACKS_MS = 1500, BEGUN_MS = 1700; // the first half of something that has two
const LOOKS_UP_MS = 5000; // in the middle of what is to be written: they look something up, and a question would only throw them out
const LISTS_MS = 900, SPELLS_MS = 1050;
const COSTLY_MS = 800, WRITES_MS = 680;
const STAMMERS_MS = 1300;
const SLOW_MS = 700, MOST_PAUSED = 1150;
const HOLDS = 180; // ms of one sound at the same height: a word drawn out, or an "um"
const MOST_MS = 2600; // for the slowest, when nothing in the words says that more must come

const straight = (t) => String(t).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
const STAMMER = /(^|\s)([b-hj-np-z]|[b-df-hj-np-tv-z]{2})(?:[-–\s]+\2)*[-–\s]+(?=\2)/giu; // "c can you"
const bare = (t) => t.replace(/^(?:(?:hey|hi|ok|okay)[\s,]+)?bob\b[\s,.!]*/i, '').replace(/[\s,.…:;–-]+$/, '');
const count = (t) => (t.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu) || []).length;

// --- the words -------------------------------------------------------------------------------
const FILLED = /(?:^|[\s,.…])(?:u+h+|u+m+|e+r+m*|h+m+|ä+h+m*|e+h+m*|eu+h+|you know|i mean|how do you say|what is it called|what's it called|what's his name|what's her name)$/i;
// The half that has to have another: "if it rains", "when the download is done", "as soon as he writes".
const WHEN = /^(?:(?:and|so|then|but|okay|ok|well|please|can you|could you)[\s,]+)*(?:if|when(?:ever)?|once|after|before|while|as soon as|every time|unless|until|because|since|although|even though) (?!is\b|are\b|was\b|were\b|do\b|does\b|did\b|will\b|can\b|should\b|would\b|has\b|have\b|that\b|this$|it$|then\b|you're ready$|again\b)/i;
const THEN = /[,;.] ?\S|\bthen\b|\b(?:please|remind|tell|show|open|close|send|save|play|stop|turn|make|put|let|give|write|start|move|copy|delete|read|call|ask|do) (?:me|it|the|my|him|her|them|a|an|this|that|all|every|up|down|on|off)\b/i;
const FIRST = /\b(?:first(?:ly| of all)?|step one|number one|to start with)[\s,]+\p{L}/iu, SECOND = /\b(?:then|second(?:ly)?|next|after (?:that|this)|finally|and|step two|number two|last)\b/i;
// "The first one", "open the first email" is no beginning of a row.
const WHICH = /\b(?:the|my|your|a|that|this|his|her|our|their) first\b|\bfirst (?:one|page|tab|email|mail|result|link|file|name|item|picture|photo|video|row|column|line|slide|thing|time|of|two|three)\b/i;
const VERB = new RegExp(`^(?:${VERBS}|play|remind|pause)\\b`, 'i');
// What still needs to be said how, or of what: "make the first column", "turn it", "how big is", "is there a way".
const LACKS = /^(?:(?:please|can you|could you|and|then|now)[\s,]+)*(?:make (?:(?:the|my|these) (?:(?:first|second|third|last|next|top|bottom|left|right|whole|main|other|selected|new|old) )?\p{L}{2,}(?<!er|bold|red|blue|green|black|white|big|small|short|long|list|coffee|tea|bed)|it|this|that|him|her|them)|(?:turn|switch|put|move|set|send|give|take|bring|change) (?:it|this|that|them|him|her)|(?:show|give|get|bring|play) me|(?:how \p{L}+|what|where|who|when|why|which(?: \p{L}+)?|(?:how|what) (?:much|many|long|kind of) \p{L}+) (?:is|are|was|were|do|does|did|can|could|should|would|will)(?: (?:i|you|we|they|he|she|the|this|it))?|(?:is|are) there (?:a |any |another )(?:way|chance|reason|place|one)s?|(?:is|are|do you have|have you got) (?:there )?(?:any|some|another|a)|what(?:'s| is) the (?:best|easiest|fastest|quickest) (?:way|place|time)|(?:i|we) (?:want|need|would like|'d like)(?: you)?(?: to)?|please read|let me see|let's|the)$/iu;
// Often all of it, and often not: "Send it." is one, "Send it" and a breath and "to Anna" is the other.
const MAYBE = /^(?:(?:please|can you|could you|and|then|now|just)[\s,]+)*(?:(?:send|change|take|give|bring) (?:it|this|that|them)|show me|let me see)$/i;
// A verb that nobody ends with unless they have said before of what: "where did I put", "I can't find", "I want to have". "What did you find" has it in front.
const NEEDS = /^(?:(?:please|and|so|then|now|but|okay|well|bob)[\s,]+)*(?:(?:where|when|why|how) (?:did|do|can|could|should|would|will|have) (?:i|you|we)|(?:i|we) (?:can't|cannot|can not|couldn't|could not|(?:want|need|have|would like|'d like|am trying|are trying) to|wanna|gotta)|(?:i'm|we're) (?:trying|going) to|(?:can|could|will|would|did|should) (?:i|you|we)|let's|let me) (?:\p{L}+ly |just |also |please |even )?(?:find|put|get|have|bring|buy|take|make|give|show|send|open|use|add|remove|change|fix|need|want|delete|move|copy|replace|download|compare|rename)$|^(?:i|we) (?:want|need|have|would like|'d like) to (?:see|hear|play|watch|read|write|know|book|order)$/iu;
const WAY_TO = /\b(?:way|time|place|how|reason|chance|trick|key|steps?|need|try(?:ing)?) to$/i; // and then a verb
const POINTS = /^(?:what|who|where|how \p{L}+)(?:['’]s| is| are| was| were) (?:it|this|that|he|she|they|we)$/iu; // "What is this" lacks nothing
const LISTS = /\b(?:add|put|buy|get|pack|invite|include|list|need|take|bring|order|write down|note down|remember|compare|open|close|translate|ingredients|names?|columns?|check|with|for|are)\b/i;
const ONE = /^(?:(?:please|can you)\s+)?(?:add|buy|order|pack|invite) (?:some |the |a )?\p{L}+$/iu; // the first of a row, or the only one
const NUMBER = '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|\\d+)';
const READS = /\b(?:call|dial|phone|number|code|pin|ends in|account|extension|password|card|iban|zip|postcode|serial|digits)\b/i;
const DIGITS = new RegExp(`(?:${NUMBER}[\\s,.-]+){1,}${NUMBER}$`, 'i');
const UNITS = /\b(?:hundred|thousand|million|and|point|plus|minus|times|half past|quarter past|quarter to|quarter|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/i;
const SPELLS = /(?:^|\s)(?:\p{L}[\s,.-]+){2,}\p{L}$|\b(?:is|name|with) (?:\p{L}[\s,.-]+)+\p{L}$|\b(?:spelled|spelt|spell it|letters?|hint is|code is|plate is)\b(?:[\s,.:-]+\p{L}\b)+$/iu;
const LETTER = /(?:^|\s)(?:dot|underscore|hyphen|slash|www|double u|capital)(?:\s+\p{L}+)?$/iu;
const AT = /\b(?:e-?mail|address|send|forward|write|reply)\b.* \S+ at(?: (?!home|work|once|least|noon|night|the\b|my\b|school)\p{L}{3,}){1,2}$/iu, HOUR = /\bat (?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|midnight|half|quarter)\b/i;
const MAILS = /\b(?:e-?mail|mail|address|contact|send|forward|write|reply|go|visit)\b/i, ADDRESS = /\b(?:\p{L}|\d)+(?:@| at )[\p{L}\d-]+(?: (?:dot|\.) ?|\.)[\p{L}]{2,}(?:\.\p{L}{2,})?$/iu;
const DOMAIN = /(?:\.| dot )(?:com|org|net|edu|gov|info|io|co|ai|app|dev|me|tv|uk|us|ca|au|de|fr|es|it|nl|ch|at|se|eu|shop|blog)$/i;
const PART = /\b\p{L}+ (?:dot|underscore|dash|hyphen) \p{L}+$|\b\p{L}+[._]\p{L}+$/iu;
const TEXT = /\b(?:write|type|note|dictate|text|message|tell (?!me\b)|reply|say|saying|says)\b/i; // what follows may be sentences of its own
// "Write to Nadia that the meeting on Wednesday": what is to be told has somebody or something in it, and not yet what of it.
const TOLD = /\b(?:write|text|message|e-?mail|mail|tell|reply|answer|inform|let \S+ know|say|remind)\b(?:(?! (?:a|an|some|this|these) )[^.?!])*?(?<!\b(?:something|anything|everything|one|ones|(?:a|an|some) \p{L}+) )\bthat ((?:(?:the|my|our|his|her|their|your|this|a|an|all|both) |(?=\p{L}+(?:'s)? (?:on|at|in|for|from|of|with)\b))[^.?!,]+)$/iu;
const DOES = new RegExp(`(?:^|\\s)(?:${VERBS}|\\p{L}+(?:'s|'re|'ll|'ve|'d|n't|ed|es|[^s']s)|is|are|was|were|be|will|has|have|had|can|could|would|should|shall|may|might|must|do|did|goes|went|came|got|took|made|gave|left|lost|won|sold|bought|sent|broke|began|ran|met|paid|put|said|fell|felt|found|kept|knew|let|sat|saw|stood|told|thought|wrote|come|need|want|like|know|understand|see|hear|feel|love|hate|enjoy|read|speak|play|live|eat|drink|look|seem|start|begin|end|work|arrive|leave|stay|cost|fit|hurt|sucks?)(?=\\s|$)`, 'iu');
const lacksVerb = (s) => {
  const told = TOLD.exec(s)?.[1].split(/\s+/);
  if (!told || told.length > 9) return false;
  const subject = told.slice(/^(?:the|my|our|his|her|their|your|this|a|an|all|both)$/i.test(told[0]) ? 2 : 1);
  return !subject.length || (/^(?:on|at|in|for|from|of|with|about|between|next|this|last)$/i.test(subject[0]) && !DOES.test(subject.join(' ')));
};
const STUTTERS = /(?:^|\s)((?:the|a|an|my|your|to|i|and|in|on|of|for|is|it|he|she|we|with|what|why|how|can you|make (?:it|him|her|them)|i want)),? \1$|(?:^|\s)[b-hj-np-z]$/iu; // "the the", "for the p"
const CORRECTS = /(?:^|[\s,.…])(?:no|wait|no wait|sorry|actually|or rather|rather|i mean|or no|scratch that|make that|hold on)$/i;

// The little words that nothing ends with, for the other languages. Only when the rest is in that language as well.
const OTHERS = {
  de: [/[äöüß]|\b(?:ich|der|die|das|und|nicht|ist|mir|mich|mach|öffne|schreib|bitte|wie|ein|eine|zu|auf|den|such|stell|kannst|spiel|erinnere|dass|daran|du|es|im)\b/gi, /\b(?:und|oder|aber|der|die|das|den|dem|ein|eine|einen|einem|einer|mit|für|zu|zum|zur|nach|von|vom|im|ins|in|auf|an|am|bei|aus|über|dass|daran|weil|wenn|ob|mein|meine|meinen|meiner|dein|sein|ihr|ist|sind|noch|sehr|kannst du|ich möchte|ich will|sagen|daran dass)$/i],
  es: [/[ñ¿¡]|\b(?:el|los|las|una|por|para|que|qué|cuánto|cuanto|abre|busca|pon|escribe|quiero|mi|está|dime|manda|recuérdame|puedes|del|con)\b/gi, /\b(?:y|o|pero|el|la|los|las|un|una|unos|con|para|por|de|del|a|al|en|que|porque|si|mi|mis|tu|su|es|son|muy|quiero|quiero que|puedes|cuesta el|más)$/i],
  fr: [/[çœêèàù]|\b(?:le|les|une|des|est|je|tu|vous|pour|avec|quelle|quel|ouvre|mets|cherche|envoie|cette|voudrais|peux|dans|que|moi|du)\b/gi, /\b(?:et|ou|mais|le|la|les|un|une|des|du|de|avec|pour|à|au|aux|dans|sur|chez|que|parce que|si|mon|ma|mes|ton|ta|son|sa|est|sont|très|je voudrais|tu peux|est-ce que|un peu de)$/i],
  it: [/[ìòù]|\b(?:il|gli|una|che|per|con|apri|cerca|metti|scrivi|sono|voglio|più|della|mia|mio|non|ricordami|puoi|nel)\b/gi, /\b(?:e|o|ma|il|lo|la|i|gli|le|un|uno|una|con|per|di|del|della|a|al|alla|da|in|nel|nella|su|che|perché|se|mio|mia|è|sono|molto|voglio|puoi|ricetta per)$/i],
  pt: [/[ãõç]|\b(?:uma|os|para|com|não|abre|abra|procura|escreve|quero|você|meu|minha|está)\b/gi, /\b(?:e|ou|mas|o|a|os|as|um|uma|com|para|por|de|do|da|em|no|na|que|porque|se|meu|minha|é|são|muito|quero|pode)$/i],
  nl: [/\b(?:het|een|niet|ik|je|mijn|maak|zoek|stuur|naar|voor|van|wat|hoe|graag|zet)\b/gi, /\b(?:en|of|maar|de|het|een|met|voor|naar|van|in|op|aan|bij|uit|dat|omdat|als|mijn|jouw|zijn|is|heel|ik wil|kun je)$/i],
};
function foreign(s) {
  for (const [marks, tail] of Object.values(OTHERS)) if (tail.test(s) && (s.match(marks) || []).length >= 2 - (count(s) < 3)) return true;
  return false;
}

/**
 * What the words alone say.
 * @returns { wait, why, must }: ms of quiet, a word for the reason, and whether something has to follow
 */
function wording(text, { asked = false } = {}) {
  const t = straight(text).replace(STAMMER, '$1'), s = bare(t);
  if (!s) return { wait: KNOWN, why: 'nothing' };
  if (/\.$/.test(t) && MAYBE.test(s) && !asked) return { wait: MAYBE_MS, why: 'whole' };
  if (!/\?$/.test(t) && LACKS.test(s) && !POINTS.test(s) && !(asked && count(s) < 4)) return { wait: LACKS_MS, why: 'lacks', must: /^(?:how|what|where|who|when|why|which|is|are)\b/i.test(s) };
  if (!/\?$/.test(t) && !asked && (NEEDS.test(s) || WAY_TO.test(s))) return WAY_TO.test(s) ? { wait: SURE_MS, why: 'lacks', must: true } : { wait: LACKS_MS, why: 'lacks' };
  if (FILLED.test(s)) return { wait: SURE_MS, why: 'thinks', must: true };
  if (!asked && !/[?!]$/.test(t) && lacksVerb(s)) return { wait: LOOKS_UP_MS, why: 'lacks', must: true };
  const rest = waitsFor(t);
  // Whoever answers says "to Anna" or "the blue": only what can't end anything is no answer.
  if (rest && !(asked && rest < SURE_MS)) return { wait: rest, why: 'lacks', must: rest >= SURE_MS };
  if (CORRECTS.test(s) && count(s) > 1) return { wait: BEGUN_MS, why: 'corrects', must: true };
  if (foreign(s)) return { wait: SURE_MS, why: 'lacks', must: true };
  if (((t.match(/["“”]/g) || []).length % 2) || /[:(]$/.test(t)) return { wait: SURE_MS, why: 'opened', must: true };
  const ends = /[?!]["”']?$/.test(t);
  if (!ends && !asked && WHEN.test(s) && !THEN.test(s.replace(WHEN, ''))) return { wait: BEGUN_MS, why: 'half', must: true };
  if (ADDRESS.test(s) || DOMAIN.test(s)) return { wait: WHOLE, why: 'whole' };
  if ((MAILS.test(s) && (LETTER.test(s) || PART.test(s))) || (AT.test(s) && !HOUR.test(s))) return { wait: /(?:dot|underscore|hyphen|slash|at)$/i.test(s) ? SURE_MS : SPELLS_MS, why: 'spells', must: LETTER.test(s) };
  if (asked && count(s) < 4 && !READS.test(s) && !SPELLS.test(s)) return { wait: ANSWER_MS, why: 'whole' };
  if (SPELLS.test(s) || (/\bwww\b/i.test(s) && !DOMAIN.test(s))) return { wait: SPELLS_MS, why: 'spells' };
  if (UNITS.test(s) && count(s) > 1) return { wait: SPELLS_MS, why: 'number' };
  const read = READS.test(s) && ((/(?:\d[\s.,-]*)+$/.exec(s)?.[0].match(/\d/g) || DIGITS.exec(s)?.[0].match(/[a-z]+/gi))?.length || 0);
  // Ten or eleven are a telephone number, and that is all of it.
  if (read) return { wait: read === 10 || read === 11 ? WHOLE : SPELLS_MS, why: 'number' };
  if (ends) return { wait: ANSWER_MS, why: 'asks' };
  if (FIRST.test(s) && !WHICH.test(s) && !SECOND.test(s.slice(s.search(FIRST) + 6))) return { wait: BEGUN_MS, why: 'half' };
  // "Milk, eggs": the last one of a row comes with an "and".
  const row = s.split(/\s*[,.…]\s+|\s*,\s*/);
  if (row.length > 1 && LISTS.test(row[0]) && row.slice(1).every((x) => count(x) <= 3 && !VERB.test(x)) && !/\b(?:and|or) \S+(?: \S+){0,3}$/i.test(s)) return { wait: LISTS_MS, why: 'lists' };
  if (ONE.test(s)) return { wait: LISTS_MS - 200, why: 'lists' };
  if (STUTTERS.test(s)) return { wait: SURE_MS, why: 'stutters' };
  if (/(?:\.\.\.|…|,|[-–])\s*$/.test(t)) return { wait: OPEN + 200, why: 'open' };
  if (!/\.$/.test(t)) return { wait: OPEN, why: 'open' };
  return count(s) > 3 && TEXT.test(s) ? { wait: WRITES_MS, why: 'writes' } : { wait: WHOLE, why: 'whole' };
}

// --- what is at stake ------------------------------------------------------------------------------
const COSTLY = /\b(?:send|delete|remove|erase|wipe|buy|order|purchase|pay|transfer|post|publish|submit|reply|forward|cancel|unsubscribe|empty|format|uninstall|shut (?:down|it down)|restart|reboot|sign out|log out|overwrite)\b/i;

const ENDING = /\b(?:please|thanks|thank you|now|tomorrow|today|tonight|again|for me|as well|too|instead|right away|a (?:bit|little)(?: \p{L}+er| more)?|(?:at|by|before|after) (?:\d{1,2}|\p{L}+)|on (?:mon|tues|wednes|thurs|fri|satur|sun)day)$/iu;
const HALVES = new RegExp(`\\b(?:and|but|then) (?:then |also )?(?:${VERBS}|tell|ask|remind|play|keep|leave)\\b.+\\s\\S+`, 'i');

/**
 * @param text all that they have said, as it is written down so far
 * @param sound how the voice ended, see melody.js, or null
 * @param stops how long this person stops inside a sentence, in ms, see stops.js; 0 when they don't
 * @param about { stop, known: 'now' | 'soon' | 'certain' when it is understood here and complete, asked, approval, resumed: they have already stopped in it once, and went on, paused: for how long, in ms }
 * @returns { wait: ms of quiet after which they are done, why, must: something has to follow }
 */
function judge({ text, sound = null, stops: usual = 0, about = {} }) {
  if (about.stop) return { wait: AT_ONCE, why: 'stop' };
  const t = straight(text), says = wording(t, about), stammers = STAMMER.test(t);
  STAMMER.lastIndex = 0;
  if (about.approval && !says.must) return { wait: classifyAnswer(t) === 'no' ? KNOWN : YES_MS, why: 'answers' };
  let { wait, why } = says;
  const { must = false } = says, closed = !!about.known && !['lacks', 'thinks', 'corrects', 'opened', 'half', 'spells', 'stutters'].includes(why);
  if (about.asked && why === 'whole' && count(t) <= 6) [wait, why] = [ANSWER_MS, 'answers'];
  else if (closed) [wait, why] = [about.known === 'certain' ? ANSWER_MS : KNOWN, 'known'];
  // It can't be taken back, and it is short: "send it", "delete it all".
  const costly = COSTLY.test(t) && why !== 'answers' && !must && about.known !== 'now';
  const drawn = !must && sound?.held >= HOLDS, grows = ['spells', 'number', 'lists', 'lacks'].includes(why);
  // What an end is likely to have: the voice fell, a "please" or a "tomorrow", a second half, the rest of what was begun.
  let ripe = 1;
  if (!drawn && !grows && !must) {
    if (sound && sound.sinks > 3 && sound.bends < -1) ripe *= 0.87;
    if (ENDING.test(bare(t))) ripe *= 0.85;
    if (HALVES.test(t)) ripe *= 0.9;
    if (about.resumed && (closed || !(about.paused > SLOW_MS))) ripe *= 0.88;
  }
  wait = costly ? Math.max(wait, COSTLY_MS) : wait * ripe;
  if (drawn) wait = Math.max(wait * 1.5, closed ? 600 : 1100);
  // Whoever has stopped for long in this very sentence may do so again.
  if (about.paused > SLOW_MS && !closed && !['answers', 'asks'].includes(why)) wait = Math.max(wait, Math.min(MOST_PAUSED, about.paused * 0.8));
  if (stammers) wait = Math.max(wait, closed ? 700 : STAMMERS_MS); // never cut off somebody who has a hard time with it
  // Whoever stops long is given as long, and a little more. With something plain it is less likely that they do.
  if (usual && !['answers', 'asks'].includes(why)) wait = Math.max(wait, Math.min(MOST_MS, usual * (closed ? 0.7 : must ? 1.6 : 1.1)));
  return { wait: Math.round(wait), why, must };
}

// --- when nothing comes ----------------------------------------------------------------------------
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const THING = '(?:it|this|that|them|these|those|the \\p{L}+|my \\p{L}+|a \\p{L}+|an \\p{L}+)';
const ASKS = [
  [new RegExp(`^(send|forward|email|mail|give|show|text) (${THING}) to$`, 'iu'), (m) => `${cap(m[1])} ${mine(m[2])} to whom?`],
  [/^(?:write|reply|talk|send an? (?:e-?mail|message|text|mail)|write an? (?:e-?mail|message|text|mail|letter)|message|text|email) to$/i, () => 'To whom?'],
  [new RegExp(`^(move|copy|put|add|save|drag|take|bring) (${THING}) (?:to|into|in|on|onto)(?: the| my)?$`, 'iu'), (m) => `${cap(m[1])} ${mine(m[2])} where?`],
  [new RegExp(`^(rename|call|name) (?:${THING})(?: to| as)?$`, 'iu'), () => 'What should it be called?'],
  [/^(?:save (?:it|this|that)) as$/i, () => 'Under what name?'],
  [/^(?:translate) .+ (?:to|into)$/i, () => 'Into which language?'],
  [/^(?:search|look|search the web|google)(?: up)?(?: for)?(?: the| a| an| some)?$/i, () => 'Search for what?'],
  [/^remind me to$/i, () => 'Remind you to do what?'],
  [/^remind me$/i, () => 'Remind you of what?'],
  [/^(?:set|turn|change) (?:the |my )?(volume|brightness|sound|font size)(?: up| down)? (?:to|at|by)$/i, (m) => `Set the ${m[1].toLowerCase()} to what?`],
  [/^(?:set|start) (?:a|the|another) (?:timer|countdown)(?: for)?$/i, () => 'A timer for how long?'],
  [/^(?:set) (?:a|the|an|another) alarm(?: for| at)?$/i, () => 'An alarm for what time?'],
  [/^(?:book|schedule|reserve) .+ at$/i, () => 'Where, or at what time?'],
  [/^(?:tell|ask|text|message|write to|write|email) (\p{L}+)(?: and (?:tell|ask) (?:him|her|them))? (?:that|to|if|whether|saying)$/iu, (m) => `What should I tell ${/^(?:him|her|them)$/i.test(m[1]) ? m[1].toLowerCase() : m[1]}?`],
  [/^(open|close|delete|remove|print|download|find|draw|show me|read|copy|move|rename|send|play|create|make|explain|install|turn off|turn on|switch off|switch on|switch to|go to|zoom in on|click(?: on)?|select)(?: the| my| a| an| this| that)?$/i, (m) => `${cap(m[1].toLowerCase()).replace(/ me$/, ' you')} what?`],
];
const mine = (what) => what.replace(/^my\b/i, 'your').replace(/^(?:a|an)\b/i, 'the').toLowerCase();

/** @param must whether it is certain that something has to follow: then he asks for it, whatever it may be
 * @returns one short question for what is missing, or '' when nothing is, or nobody could say what */
function missing(text, { must = false } = {}) {
  const s = bare(straight(text)).replace(/^(?:(?:please|can you|could you|would you|and|then|so|okay|ok|um+|uh+|now|just)[\s,]+)+/i, '');
  for (const [re, ask] of ASKS) {
    const m = re.exec(s);
    if (m) return ask(m);
  }
  if (!must || count(s) < 3) return '';
  if (CORRECTS.test(s)) return 'What should it be instead?';
  const last = /\p{L}+$/u.exec(s)?.[0].toLowerCase() || '';
  if (/^(?:for|to|by|at|from|with|about|into|onto|of)$/.test(last)) return `${cap(last)} what?`;
  return last === 'and' ? 'And what else?' : `I have “${s.split(' ').slice(-5).join(' ')}”. How does it go on?`;
}

module.exports = { judge, wording, missing, COSTLY };
