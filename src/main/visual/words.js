'use strict';
// What was said, made plain enough to be understood: without the chatter around it, and with the words that a microphone
// gets wrong put right. Only words of seeing and showing are mended here; everything else stays as it was said.
const { understood } = require('../later');

const MISHEARD = [
  [/\b(?:visual (?:eyes?|ize|lies|ice)|vizuali[sz]e|visuali[sz]e|visualice)\b/gi, 'visualize'],
  [/\b(?:hollow|hallow|holo|hollo|hole a|whole a|hello) ?-?gra(?:m|ham|mm)(s?)\b/gi, 'hologram$1'],
  [/\b(?:three|3|free|tree|the re) ?-?d(?:ee?)?\b(?! ?[-'])/gi, '3D'], [/\b(?:three|3)[- ]dimension(?:al|s)\b/gi, '3D'],
  [/\b(?:die|dye|dia|dire) ?-?a? ?-?grams?\b/gi, 'diagram'], [/\bflow ?-?charts?\b/gi, (s) => (/s$/i.test(s) ? 'flowcharts' : 'flowchart')], [/\btime ?-?lines?\b/gi, 'timeline'], [/\binfo ?-?graphics?\b/gi, 'infographic'], [/\bmine ?-?maps?\b/gi, 'mind map'],
  [/\bref+[eao]?r[ea]nce?s\b/gi, 'references'], [/\bref+[eao]?r[ea]nce\b/gi, 'reference'], [/\b(?:ref|reff) (?=(?:pic|photo|image|sheet))/gi, 'reference '],
  [/\bmock ?-?ups?\b/gi, 'mock up'], [/\bskech\b/gi, 'sketch'], [/\bcut ?-?away\b/gi, 'cutaway'],
  [/\bgimme\b/gi, 'give me'], [/\blemme\b/gi, 'let me'], [/\bwanna\b/gi, 'want to'], [/\bgonna\b/gi, 'going to'], [/\bkinda\b/gi, 'kind of'], [/\bi would (like|love)\b/gi, 'i\'d $1'], [/^would (like|love) to\b/i, 'i\'d $1 to'],
  [/\bgo[- ]?[ck]art(s?)\b/gi, 'go-kart$1'], [/\bbook ?shel(f|ves)\b/gi, 'bookshel$1'],
];
/** "Bill me a rocket": only at the beginning, where nothing is billed. */
const BUILD = /^(?:bill|built|billed|guild|field) (?=me an? |us an? )/i;

const LEAD = new RegExp(`^(?:${[
  'u+m+', 'u+h+', 'e+r+m*', 'h+m+', 'like', 'so', 'well', 'okay', 'ok', 'alright', 'all right', 'right', 'yeah', 'yep', 'yes', 'sure', 'oh', 'ah', 'hey', 'hi', 'hello', '(?:hey |ok |okay )?bob', 'now', 'and', 'then', 'but', 'please', 'sorry', 'actually', 'great', 'nice', 'cool', 'perfect', 'thanks', 'thank you',
  'you know(?: what)?', 'i mean', 'i was thinking', 'i was wondering(?: if)?', 'maybe', 'perhaps', 'just', 'quickly', 'also', 'basically', 'honestly',
  '(?:can|could|would|will) you(?: please| maybe| just| also| kindly| possibly| quickly| like| actually| go ahead and)*(?= [a-z])', 'can we(?: please| maybe| just)*(?! (?:get|have|see))', 'could we(?: please| maybe| just)*(?! (?:get|have|see))', '(?:i want|i\'d like|i would like|i need|i\'d love) (?:for )?you to', 'do you think you could', '(?:would|do) you mind', 'mind', 'is there (?:a|any) way (?:to|for you to)', 'is it possible (?:to|for you to)', 'are you able to', 'why don\'t you', 'go ahead and', 'try to', 'try and', 'you can', 'i (?:kind of|sort of) (?=need|want)',
].join('|')})(?:[ ,.!]+|$)`, 'i');
const TAIL = new RegExp(`[ ,]+(?:${[
  'please', 'for me', 'for us', 'to me', 'thanks', 'thank you', 'bob', 'now', 'right now', 'if you can', 'if you could', 'if possible', 'if that\'s ok(?:ay)?', 'real(?:ly)? quick(?:ly)?', 'quickly', 'or something(?: like that)?', 'or whatever', 'you know', 'i guess', 'though', 'okay', 'ok', 'again', 'some ?time', 'somehow', 'then', 'maybe', 'would you', 'could you', 'will you', 'can you',
].join('|')})$`, 'i');
const FILLER = /(?:^|(?<=[ ,]))(?:um+|uh+|erm*|hmm+|you know,|i mean,|like,|kind of like|sort of like)[ ,]+/gi;

/**
 * @returns { text, no }: the wish itself, and whether it began by turning something down ("no, a drawing")
 */
const clean = understood((said) => {
  let t = String(said || '').replace(/[’‘]/g, '\'').replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?…,;:\s]+$/, ''), no = false, before;
  for (const [re, to] of MISHEARD) t = t.replace(re, to);
  t = t.replace(FILLER, '');
  do {
    before = t;
    if (/^(?:no|nope|nah|not that)\b[ ,.]+/i.test(t)) (no = true), (t = t.replace(/^(?:no|nope|nah|not that)\b[ ,.]+/i, ''));
    t = t.replace(LEAD, '').replace(TAIL, '').replace(/[.!?…,;:\s]+$/, '').trim();
  } while (t !== before && t);
  return { text: t.replace(BUILD, 'build ').replace(/^(?:showing|drawing|sketching|building|making|visualizing|picturing|explaining) (?=me|it|that|this|a |an |the )/i, (s) => VERBS[s.trim().toLowerCase()] + ' '), no };
});
const VERBS = { showing: 'show', drawing: 'draw', sketching: 'sketch', building: 'build', making: 'make', visualizing: 'visualize', picturing: 'picture', explaining: 'explain' };

/** The thing itself, from the words that stood where it was named. */
function subject(words) {
  let t = String(words || '').trim(), before;
  do {
    before = t;
    t = t.replace(TAIL, '').replace(/^(?:of|for|about|on|like|kind of|sort of|some|basically|just|maybe|a (?:picture|photo|visual|model|hologram|thing) of) +(?=\S)/i, '').replace(/[ ,]+(?:(?:for|to) me|(?:floating )?(?:above|over|on|across|onto) (?:my|the) (?:desk(?:top)?|screen)|in (?:my|your) (?:own )?(?:hand|head)|myself|this (?:weekend|week|summer|spring|winter)|together|(?:some|one) day|from scratch|at home|(?:so|because) (?:i|that) .*|looks?|step by step|visually)$/i, '').trim();
  } while (t !== before && t);
  return t;
}

module.exports = { clean, subject, MISHEARD };
