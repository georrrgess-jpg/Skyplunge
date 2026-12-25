'use strict';
// Whether somebody is done. A pause alone does not tell: people stop in the middle of a thought, and rush through the
// ends. So everything that is known goes into one judgement here: the words so far, how the voice sounded where it
// stopped (renderer/melody.js), how long this person usually stops inside a sentence (stops.js), and what is going on.
// The answer is how much quiet it takes. Nothing in here waits, asks or does anything: session.js does.
const { SURE_MS } = require('./breath');
const { waitsFor } = require('./local');
const { classifyAnswer } = require('./risk');

const AT_ONCE = 0, KNOWN = 260, WHOLE = 420, OPEN = 900; // ms of quiet
const YES_MS = 450; // before something is allowed: "yes, but to Anna instead"
const BEGUN_MS = 1700; // the first half of something that has two
const LISTS_MS = 1250, SPELLS_MS = 1500;
const COSTLY_MS = 850;
const HOLDS = 180; // ms of one sound at the same height: a word drawn out, or an "um"
const MOST_MS = 2600; // for the slowest, when nothing in the words says that more must come

const straight = (t) => String(t).replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim();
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
const LISTS = /\b(?:add|put|buy|get|pack|invite|include|list|need|take|bring|order|write down|note down|remember|compare|open|close|translate|ingredients|names?|columns?|check|with|for|are)\b/i;
const NUMBER = '(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|\\d+)';
const READS = /\b(?:call|dial|phone|number|code|pin|ends in|account|extension|password|card|iban|zip|postcode|serial|digits)\b/i;
const DIGITS = new RegExp(`(?:${NUMBER}[\\s,.-]+){1,}${NUMBER}$`, 'i');
const UNITS = /\b(?:hundred|thousand|million|and|point|plus|minus|times|half past|quarter past|quarter to|quarter|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)$/i;
const SPELLS = /(?:^|\s)(?:\p{L}[\s,.-]+){2,}\p{L}$|\b(?:spelled|spelt|spell it|letters?|hint is|code is|plate is)\b(?:[\s,.:-]+\p{L}\b)+$/iu;
const LETTER = /(?:^|\s)(?:dot|underscore|dash|hyphen|slash|at|www|double u|capital)(?:\s+\p{L}+)?$/iu;
const MAILS = /\b(?:e-?mail|mail|address|contact|send|forward|write|reply|go|visit)\b/i, ADDRESS = /\b(?:\p{L}|\d)+(?:@| at )[\p{L}\d-]+(?: (?:dot|\.) ?|\.)[\p{L}]{2,}(?:\.\p{L}{2,})?$/iu;
const PART = /\b\p{L}+ (?:dot|underscore|dash|hyphen) \p{L}+$|\b\p{L}+[._]\p{L}+$/iu;
const TEXT = /\b(?:write|type|note|dictate|text|message|tell|reply|answer|say|saying|says|email|letter|story|poem)\b/i; // what follows may be sentences of its own
const STUTTERS = /(?:^|\s)(\p{L}{1,3})[-\s]+\1\p{L}*$|(?:^|\s)(\p{L}+(?: \p{L}+)?),? \2$|\b[b-hj-np-z]$/iu;
const CORRECTS = /(?:^|[\s,.…])(?:no|wait|no wait|sorry|actually|or rather|rather|i mean|or no|scratch that|make that|hold on)$/i;

// The little words that nothing ends with, for the other languages. Only when the rest is in that language as well.
const OTHERS = {
  de: [/[äöüß]|\b(?:ich|der|die|das|und|nicht|ist|mir|mich|mach|öffne|schreib|bitte|wie|ein|eine|zu|auf|den|such|stell|kannst|spiel)\b/gi, /\b(?:und|oder|aber|der|die|das|den|dem|ein|eine|einen|einem|einer|mit|für|zu|zum|zur|nach|von|vom|im|ins|in|auf|an|am|bei|aus|über|dass|daran|weil|wenn|ob|mein|meine|meinen|meiner|dein|sein|ihr|ist|sind|noch|sehr|kannst du|ich möchte|ich will|sagen|daran dass)$/i],
  es: [/[ñ¿¡]|\b(?:el|los|las|una|por|para|que|qué|cuánto|cuanto|abre|busca|pon|escribe|quiero|mi|está|dime|manda)\b/gi, /\b(?:y|o|pero|el|la|los|las|un|una|unos|con|para|por|de|del|a|al|en|que|porque|si|mi|mis|tu|su|es|son|muy|quiero|quiero que|puedes|cuesta el|más)$/i],
  fr: [/[çœêèàù]|\b(?:le|les|une|des|est|je|tu|vous|pour|avec|quelle|quel|ouvre|mets|cherche|envoie|cette|voudrais|peux|dans)\b/gi, /\b(?:et|ou|mais|le|la|les|un|une|des|du|de|avec|pour|à|au|aux|dans|sur|chez|que|parce que|si|mon|ma|mes|ton|ta|son|sa|est|sont|très|je voudrais|tu peux|est-ce que|un peu de)$/i],
  it: [/[ìòù]|\b(?:il|gli|una|che|per|con|apri|cerca|metti|scrivi|sono|voglio|più|della|mia|mio|non)\b/gi, /\b(?:e|o|ma|il|lo|la|i|gli|le|un|uno|una|con|per|di|del|della|a|al|alla|da|in|nel|nella|su|che|perché|se|mio|mia|è|sono|molto|voglio|puoi|ricetta per)$/i],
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
  const t = straight(text), s = bare(t);
  if (!s) return { wait: KNOWN, why: 'nothing' };
  if (FILLED.test(s)) return { wait: SURE_MS, why: 'thinks', must: true };
  const rest = waitsFor(t);
  // Whoever answers says "to Anna" or "the blue": only what can't end anything is no answer.
  if (rest && !(asked && rest < SURE_MS)) return { wait: rest, why: 'lacks', must: rest >= SURE_MS };
  if (CORRECTS.test(s) && count(s) > 1) return { wait: BEGUN_MS, why: 'corrects', must: true };
  if (foreign(s)) return { wait: SURE_MS, why: 'lacks', must: true };
  if (((t.match(/["“”]/g) || []).length % 2) || /[:(]$/.test(t)) return { wait: SURE_MS, why: 'opened', must: true };
  const ends = /[?!]["”']?$/.test(t);
  if (!ends && !asked && WHEN.test(s) && !THEN.test(s.replace(WHEN, ''))) return { wait: BEGUN_MS, why: 'half', must: true };
  if (ADDRESS.test(s)) return { wait: WHOLE, why: 'address' };
  if ((MAILS.test(s) || / at /.test(s)) && (LETTER.test(s) || (PART.test(s) && !ADDRESS.test(s)))) return { wait: SPELLS_MS, why: 'spells', must: LETTER.test(s) };
  if (SPELLS.test(s)) return { wait: SPELLS_MS, why: 'spells' };
  if (UNITS.test(s) && count(s) > 1) return { wait: SPELLS_MS, why: 'number' };
  if (DIGITS.test(s) && READS.test(s)) return { wait: SPELLS_MS, why: 'number' };
  if (ends) return { wait: WHOLE, why: 'asks' };
  if (FIRST.test(s) && !WHICH.test(s) && !SECOND.test(s.slice(s.search(FIRST) + 6))) return { wait: BEGUN_MS, why: 'half' };
  // "Milk, eggs": the last one of a row comes with an "and".
  const row = s.split(/\s*[,.…]\s+|\s*,\s*/);
  if (row.length > 1 && LISTS.test(row[0]) && row.slice(1).every((x) => count(x) <= 3) && !/\b(?:and|or) \S+(?: \S+){0,3}$/i.test(s)) return { wait: LISTS_MS, why: 'lists' };
  if (STUTTERS.test(s)) return { wait: SURE_MS, why: 'stutters' };
  if (/(?:\.\.\.|…|,|[-–])\s*$/.test(t)) return { wait: OPEN + 250, why: 'open' };
  if (count(s) > 3 && TEXT.test(s)) return { wait: OPEN, why: 'writes' };
  return { wait: count(s) > 2 || /\.$/.test(t) ? WHOLE : WHOLE + 80, why: 'whole' };
}

// --- what is at stake ------------------------------------------------------------------------------
const COSTLY = /\b(?:send|delete|remove|erase|wipe|buy|order|purchase|pay|transfer|post|publish|submit|reply|forward|cancel|unsubscribe|empty|format|uninstall|shut (?:down|it down)|restart|reboot|sign out|log out|overwrite)\b/i;

/**
 * @param text all that they have said, as it is written down so far
 * @param sound how the voice ended, see melody.js, or null
 * @param stops how long this person stops inside a sentence, in ms, see stops.js; 0 when they don't
 * @param about { stop, known: 'now' | 'soon' | 'certain' when it is understood here and complete, asked, approval, running, paused: the longest stop in this very sentence }
 * @returns { wait: ms of quiet after which they are done, why, must: something has to follow }
 */
function judge({ text, sound = null, stops: usual = 0, about = {} }) {
  if (about.stop) return { wait: AT_ONCE, why: 'stop' };
  const t = straight(text), says = wording(t, about);
  if (about.approval && !says.must) return { wait: classifyAnswer(t) === 'no' ? KNOWN : YES_MS, why: 'answers' };
  let { wait, why } = says;
  const { must = false } = says, closed = !!about.known && !['lacks', 'thinks', 'corrects', 'opened', 'half', 'spells', 'stutters'].includes(why);
  if (about.asked && why === 'whole' && count(t) <= 6) [wait, why] = [KNOWN, 'answers'];
  else if (closed) [wait, why] = [about.known === 'certain' ? WHOLE : KNOWN, 'known'];
  // It can't be taken back, and it is short: "send it", "delete it all".
  if (COSTLY.test(t) && why !== 'answers' && !must) wait = Math.max(wait, about.known === 'now' ? KNOWN : COSTLY_MS);
  if (sound && !must) {
    if (sound.held >= HOLDS) wait = Math.max(wait * 1.6, closed ? 700 : 1300);
    else if (sound.sinks > 3 && sound.bends < -1 && !['spells', 'number', 'lists'].includes(why)) wait *= 0.85; // it fell, the way an end does
  }
  // Whoever stops long is given as long, and a little more. With something plain it is less likely that they do.
  const stops = Math.max(about.paused || 0, usual);
  if (stops && why !== 'answers') wait = Math.max(wait, Math.min(MOST_MS, stops * (closed ? 0.75 : must ? 1.6 : 1.15) + 60));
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

/** @returns one short question for what is missing, or '' when nothing is, or nobody could say what */
function missing(text) {
  const s = bare(straight(text)).replace(/^(?:(?:please|can you|could you|would you|and|then|so|okay|ok|um+|uh+|now|just)[\s,]+)+/i, '');
  for (const [re, ask] of ASKS) {
    const m = re.exec(s);
    if (m) return ask(m);
  }
  return '';
}

module.exports = { judge, wording, missing, COSTLY };
