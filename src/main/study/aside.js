'use strict';
// What is plainly not an answer, though a quiz is open: an order, a question to Bob, a sum, the weather, something for the
// list or the day. An answer that is right is looked for before anybody asks here, so "open circuit" and "1945" still count.
const { sums, weatherQuestion, smallTalk } = require('../quick');

// How an order or a question begins.
const POLITE = `(?:(?:hey|ok|okay|so|now|please|and|also|just|quickly|can you|could you|would you|will you|let['’]?s|how about you|i (?:want|need) you to|i(?:['’]d| would) like (?:you )?to|help me(?: to)?) )*`;
const VERBS = 'open|close|play|pause|resume|turn|set|write|send|type|click|press|search|google|find|show|tell|give|explain|translate|summari[sz]e|remind|call|text|email|message|start|launch|switch|mute|unmute|delete|remove|erase|move|rename|draw|paint|graph|make|create|code|build|put|read|scroll|save|copy|paste|cut|undo|redo|print|add|log|note|cancel|snooze|go to|go back|order|buy|book|schedule|clean|organi[sz]e|sort|fix|check|do my|let me know|watch|look (?:up|at|for|into)|convert|calculate|work out|compute|define|spell|compare|reply|answer|forward|download|upload|install|update|restart|reboot|shut|lock|unlock|log (?:in|out|off)|sign (?:in|out|up)|minimi[sz]e|maximi[sz]e|zoom|dim|brighten|enlarge|raise|lower|rewind|hide|bring|empty|wake|stop|track|record|take|use|change|replace|highlight|underline|circle|bold|proofread|correct|shorten|rewrite|describe|recommend|suggest|get me|get the|roll|toss|flip a';
const ORDER = new RegExp(`^${POLITE}(?:bob\\b|(?:${VERBS})\\b(?= .)(?! (?:of|and|or|between|theory)\\b)|(?:split|divide|multiply|round|pick|choose|guess|skip|jump|rewind)\\b(?=.*(?:\\d|\\b(?:number|ten|twenty|thirty|two|three|four|five|seconds?|minutes?|songs?|ads?|track)\\b)))`, 'i');
const THANKS = /^(?:(?:ok(?:ay)?|great|cool|nice)[ ,]+)*(?:thanks|thank you|cheers)(?: (?:a lot|so much|very much|bob))*[.!\s]*$/i; // one that is right has been taken as the answer before
const MAYBE = /^(?:um+[ ,]+|uh+[ ,]+|hmm+[ ,]+)*(?:is|was) (?:it|that)(?: maybe| perhaps)? (?:the|an?) [\p{L}\d' -]{2,40}[?\s]*$/iu; // "is it the nucleus?", with some doubt
const ASKS = /\?\s*$|^(?:and |but |so )?(?:(?:what|who|whose|how|which|why|is|are|do|does|did|can|could|will|would|should|any idea|any new|anything|i wonder)(?:['’]s|['’]re)?\b|(?:when|where)(?:['’]s|['’]re| (?:is|are|was|were|do|does|did|will|can|could|should|would|am|my)\b))|^(?:good ?night|goodbye|bye|time for bed)\b/i;

// What people say in a few words, without a verb.
const NUMBER = '(?:\\d[\\d.,]*|an?|half an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|hundred|a hundred|thousand)';
const UNIT = '(?:(?:kilo|centi|milli|deci)?(?:met(?:er|re)s?|grams?|lit(?:er|re)s?)|kilos?|km|cm|mm|kg|ml|lbs?|oz|miles?|yards?|feet|foot|inch(?:es)?|pounds?|ounces?|stones?|cups?|tablespoons?|teaspoons?|tbsp|tsp|pints?|quarts?|gallons?|degrees?|celsius|fahrenheit|kelvin|dollars?|euros?|pounds|yen|francs?|pesos?|rupees?|crowns?|seconds?|minutes?|hours?|days?|weeks?|months?|years?|bytes?|[kmgt]b|(?:mega|giga|kilo|tera)bytes?|knots?|mph|kph|acres?|hectares?|square \\w+)';
const CONVERTS = new RegExp(`^${NUMBER}\\b.{0,30}?\\b${UNIT}(?: ${NUMBER})?(?: ${UNIT})?(?: is)? (?:in|into|to|as|equals?)(?: how many)? ${UNIT}$`, 'i');
const LISTED = /\b(?:on|to|from|off|onto) (?:the|my|our) (?:[\p{L}-]+ ){0,2}(?:list|calendar|schedule|agenda)$/iu;
const DAY = '(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|today|next week|this (?:evening|afternoon|morning|weekend)|the weekend';
const HOUR = '(?:\\d{1,2}(?::\\d\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight|half past \\w+|(?:a )?quarter (?:past|to) \\w+)(?: ?(?:[ap]\\.?m\\.?|o.?clock))?';
const DATED = new RegExp(`\\S+.*\\b(?:(?:on |this |next )?(?:${DAY})(?:,? (?:at|from|around) ${HOUR})?|at ${HOUR}(?: (?:on |this |next )?(?:${DAY}))?)$|^(?:${DAY})['’]s \\w+`, 'i');
const DEVICE = /^(?:(?:dark|light|night|airplane|focus|game|quiet|silent) mode(?: (?:on|off))?|(?:wi-?fi|bluetooth|sound|captions?|subtitles?|volume|brightness|lights?|caps lock|microphone|camera)(?: (?:on|off|up|down|please|to)\b.*| \d.*)|(?:a (?:bit|little) )?(?:louder|quieter|brighter|darker|softer)(?: please)?|(?:next|previous|last) (?:song|track|tab|window|slide|page|episode|video|email|message)|(?:new|private|incognito) (?:tab|window|document|doc|email|folder|file|note)|(?:full|split) screen|page (?:up|down)|back (?:\w+ )?(?:seconds?|minutes?)|(?:the )?(?:weather|news|headlines|scores?|traffic|forecast)(?: (?:today|now|please|in|for|on|to|near)\b.*)?|.{0,30}\btimer|stopwatch|.{2,30} (?:scores?|recipes?|near me|lyrics)|screenshot|(?:un)?mute|pause|play|snooze|undo|redo|battery|calculator|go home|not now|never ?mind)$/i;
const TELLS = /^(?:i(?:['’]m| am) (?!not sure\b)(?:\w+ )?(?:tired|hungry|cold|hot|bored|late|busy|sick|home|back|leaving|off|going|sad|happy|sleepy|hot)|i (?:have|need|want|spent|paid|drank|ate|bought|lost|have got|feel|love|hate) |i['’]ve got |it['’]s (?:too|so|really) (?:dark|bright|loud|quiet|hot|cold|small|big|slow|late)|my \w+ (?:is|are|has|won['’]t|doesn['’]t|hurts?|died|just)|you(?:['’]re| are) )/i;

/** @param answer what the card says: an answer with a number, a day or a measure in it may be tried with another one
 *  @returns whether a sentence is plainly for somebody else */
function forOthers(text, answer = '') {
  const t = text.trim().replace(/[.!\s]+$/, ''), bare = t.replace(/\?$/, '');
  if (!t) return false;
  if (ORDER.test(t) || THANKS.test(t) || (ASKS.test(t) && !MAYBE.test(t)) || LISTED.test(bare) || DEVICE.test(bare) || TELLS.test(bare)) return true;
  if (CONVERTS.test(bare) || (!/\d.*[-+*/^=×÷]|\bpercent\b|%/i.test(answer) && !!sums(bare))) return true;
  if (!/\d|day\b/i.test(answer) && DATED.test(bare)) return true;
  return !!weatherQuestion(bare) || (bare.split(/\s+/).length > 1 && !/^(?:it['’]?s|that['’]?s) /i.test(bare) && !!smallTalk(bare, { recent: false }));
}

module.exports = { forOthers };
