'use strict';
// A wish for something to be made, wherever in what they say it stands. The makers know sentences that begin with the order:
// "make a gig poster, A3". People also say what it is for first ("we're playing cards, can you make us something to keep
// score"), or only the thing ("gig poster, A3, for the print shop", "worksheet please, adding fractions"). Here such a
// sentence is turned into the plain order, which is then asked of the same makers, so that there is one set of rules for all.
//
//   orders(text)     [{ text: 'Make a gig poster A3', sure }]   the plain orders in it; sure: nothing but a new thing can be meant
//   described(text)  ['document']   makers for a thing that has no name: "something on paper so that we both sign it"
//   facts(text)      whether something has to stand on it: a date, a time, a place, a name in quotes, figures
//   designed(text)   whether it is for the design desk and not for the painter, who writes no words and no numbers
const { late } = require('../late');
const { numbers } = late(() => require('../critic/facts'));

const ARTICLE = '(?:an?|one|another|one more|two|three|four|five|six|\\d{1,2}|a couple of|a few|some)', FRESH = '(?:new|quick|simple|nice|little|small|short)';
const DO = '(?:make|create|design|draw(?: up)?|write(?: up)?|build|compose|produce|generate|prepare|draft|put together|come up with|whip up|knock up|lay out|set up|do|animate|model|record|program)';
const SAY = "(?:hey|hi|ok|okay|so|well|now|and|also|then|please|alright|right|great|cool|thanks|actually|oh|um+|uh+|hmm?|bob|yes|yeah|listen|quickly|but|just)";
const LEADS = new RegExp(`^(?:${SAY}\\b[,.!:]?\\s+)+`, 'i');
const PLEASE = /(?:,?\s*\b(?:please|for me|thanks|thank you|bob)\b)+(?=[\s.,!?]*$)/i;
/** Asking, and how it goes on: the clause may begin anywhere in the sentence. */
const ASK = new RegExp(`(?:^|[,;:–—-]\\s*|\\b(?:and|so|but|because|that['’]?s why)\\s+)(?:(?:and|so|but|then|now|please|bob|maybe|also)[, ]+)*(?:(?:can|could|would|will) you (?:please |maybe |perhaps |quickly |just |kindly |also )*(${DO})|(?:please |kindly )(${DO})|(?:let['’]?s |i(?:['’]d| would) like you to |i want you to |i need you to )(${DO})|((?:i|we)(?:['’]d| would) (?:like|love|need)(?: to have)?|(?:i|we) (?:also |really |still |just |urgently )?(?:need|want|could use|could do with)|(?<=^|[,.;] )could (?:do with|use)|(?:can|could|may) (?:i|we) (?:please )?(?:have|get)|(?<=\\band )(?:want|need|would like)|(?:(?:the|my|our) [\\w'’-]+|she|he|they) (?:wants?|needs?|would like)))\\s+(?:me |us |my \\w+ |him |her |them )?(.+)$`, 'i');
/** Out of something of theirs: the makers may fit, but what it is made of has to be found first, so none begins by itself. */
const OUT_OF = /\b(?:turn|make|convert|change) (?:it|this|that|them|these|those|(?:the|my|our)(?: [\w'’-]+){1,4}?) (?:all )?into (.+)$/i, AND_MAKE = new RegExp(`(?:,|\\band\\b|\\bthen\\b) ?(?:then |also )?${DO} (?:me |us )?(${ARTICLE} .+)$`, 'i');
const IN_BLENDER = /^(?:in|with|using) blender[,:]?\s+(?:please\s+)?(.+)$/i;
const QUESTION = /^(?:how|what|why|when|where|who|whose|which|is|are|am|do|does|did|should|shall|have|has|had|was|were|if|there(?:['’]?s| is| are| was))\b/i;
// A thing that is there already, or that somebody else has: "the poster fell down", "my CV is old", "his invoice came".
const THERE = /^(?:the|my|our|his|her|their|your|its|this|that|these|those|all|every|each|both|no|any|any ?body|some ?body|some ?one|every ?body|nobody|i|we|you|he|she|they|it)\b/i;
// What is said of a thing and does not describe it: then the sentence tells something and asks for nothing.
const TELLS = /^\s*(?:is|are|was|were|isn['’]?t|aren['’]?t|has|have|had|does|did|do|can|could|would|should|will|won['’]?t|came|comes|come|fell|falls|arrived|arrives|got|gets|looks?|looked|needs?|costs?|takes?|took|went|goes|hangs?|hung|works?|worked|disappeared|wants?|says\b(?! ["“])|said|sounds?|seems?|crashed|opened|closed|broke|broken|again|from (?:the |my |our )?(?:bank|landlord|telekom|vodafone|amazon|tax|doctor|insurance|electrician|plumber|\p{Lu}))\b/iu;
/** Said of a day it is an appointment, and not a deck. */
const DATED = /\b(?:presentation|talk|exam|test|quiz|game|concert|photo|recording|interview)s?\s+(?:(?:is |was )?(?:on|at|this|next|tomorrow|today|tonight)\b)/i;
const OTHERS = /\b(?:fell|fallen|arrived|came|come in|lost my|found (?:an?|the)|got an?|received|paid|sent me|was sent|already|yesterday|last (?:week|night|month|year))\b/i;
const SIZES = /\b(?:a[2-6]|letter size|portrait|landscape|upright|square|(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|forty[- ]five|sixty|ninety|\d{1,3})[- ](?:pages?|slides?|seconds?|minutes?|sides?|columns?|questions?|sums|verses)|half a (?:page|minute)|to print|printable|low[- ]poly|in (?:english|german|french|italian|spanish) and)\b/i;

/** Sentences; "Krume & Co. Could you" and "Dr. Meyer" are known by what follows, a colon and a dash stay inside. */
function sentences(text) {
  return String(text).replace(/\s+/g, ' ').split(/(?<=[.!?\n])(?<!\b(?:Mr|Mrs|Ms|Dr|St|No|vs|e\.g|i\.e|approx)\.)\s+(?=\S)/u).map((s) => s.trim()).filter(Boolean);
}
/** The same wish in fewer words, as what comes behind a comma is mostly a detail that no rule can know. */
function shorter(s) {
  const out = [s], parts = s.split(/\s*[,;:–—]\s+|\s+-\s+/);
  if (parts.length > 1) { const two = parts.slice(0, 2).join(' '); out.push(two, parts[0]); if (parts.length > 2) out.push(`${parts[0]} ${parts.slice(1).find((p) => /^(?:for|about|on|of|with|in|to|that|saying|a\d)\b/i.test(p)) || ''}`.trim()); }
  return [...new Set(out)];
}
/** "There are pictures of her in my pictures": where the photos lie, which ./named.js looks for. It does not make the wish one about the screen. */
const PHOTOS = /[,;.–—-]?\s*(?:and )?(?:there(?:['’]s| are| is)|you(?:['’]ll| will)? find|i have|we have) (?:some |lots of |a few |\w+ )?(?:pictures|photos|photographs|pics) of (?:her|him|it|them|us)\b(?:,? \p{Lu}[\p{L}'’-]+,?)?(?: (?:in|on) (?:my|our|the) [\w ]{3,20}?)?(?=[.,;!]|$)/giu;
/** A file by its name, or photos by who is on them: it is looked for and comes along, so nothing on the screen is meant. */
const GIVEN = /,?\s*\b(?:with|using|from|out of|like|same as|based on|on the basis of|and)\s+(?:(?:the|my|our|an?|this) )?(?:(?:photos?|pictures?|images?|pics?|logo|file|document|notes?|table|spreadsheet|sheet|letter|invoice|drawing)s? )?(?:(?:\p{Lu}[\p{L}\d'’-]* )?[^\s\\/:"<>|,;()]+\.(?:png|jpe?g|webp|svg|heic|tiff?|pdf|docx?|xlsx?|csv|txt|md|pptx?)\b|(?<=(?:photos?|pictures?|images?|pics) )(?:of|from) \p{Lu}[\p{L}'’-]+(?: in (?:my|our|the) [\w ]{3,20})?)/gu;
const settled = (text) => String(text).replace(PHOTOS, '').replace(GIVEN, '');

function orders(given) {
  const text = settled(given).replace(/\b(want|need|like|love) to have (?=(?:an?|some|two|three|\d+)\b)/gi, '$1 '), all = sentences(text), out = [], put = (t, sure) => { for (const s of shorter(t)) if (!out.some((o) => o.text === s)) out.push({ text: s, sure }); };
  if (!all.length || String(text).length > 1500) return out;
  for (const [at, raw] of all.entries()) {
    let s = raw.replace(/[.!?\s]+$/, '');
    for (let n = 0; n < 2; n++) s = s.replace(PLEASE, '').replace(LEADS, '').trim();
    if (!s || (/\?$/.test(raw) && !/\b(?:can|could|would|will) you\b|\b(?:can|could|may) (?:i|we)\b/i.test(s))) continue;
    const ask = ASK.exec(s), blender = IN_BLENDER.exec(s);
    if (blender && !THERE.test(blender[1]) && !QUESTION.test(blender[1])) { const t = blender[1].replace(LEADS, ''); put(`${new RegExp(`^${DO}\\b`, 'i').test(t) ? '' : 'Make '}${t.split(/\s*,\s*/)[0]} in Blender`, new RegExp(`^(?:${ARTICLE}\\b|${DO}\\b)`, 'i').test(t)); continue; }
    // "Dad retires on Friday and I haven't got a card": nobody has asked for it yet, and the one who answers should know that it can be made.
    const lacks = /\b(?:i|we) (?:have|['’]ve|still have) ?(?:not got|no|n['’]t got) (?:an?|any)? ?(.+)$|\b(?:i|we) (?:haven['’]?t (?:got )?|don['’]?t have )(?:an?|any) (.+)$/i.exec(s);
    if (lacks) { put(`Make a ${lacks[1] || lacks[2]}`, false); continue; }
    const other = OUT_OF.exec(s) || (!ask && AND_MAKE.exec(s));
    if (other) put(`Make ${new RegExp(`^(?:${ARTICLE}|the)\\b`, 'i').test(other[1]) ? '' : 'some '}${other[1]}`, false);
    if (ask) {
      const [, a, b, c, need, rest] = ask, verb = a || b || c;
      // "I need the invoice from March" is there already. With a verb it is an order, however the sentence began.
      if (verb ? !/^(?:it|that|this|them|these|those|up)\b/i.test(rest) : !THERE.test(rest)) put(`${verb ? 'Make' : need.replace(/^we/i, 'I').replace(/^(?:the|my|our|she|he|they)\b.*/i, 'I need').replace(/^(?:can|could|may|want|need|would) ?.*/i, 'I need')} ${rest}`, !!verb || (/^(?:i|we|can|could|may|want|need|would)\b/i.test(need) && new RegExp(`^${ARTICLE}\\b`, 'i').test(rest))); // what somebody else wants is no order yet
      if (verb || ask.index > 0) continue;
    }
    if (new RegExp(`^${DO}\\b`, 'i').test(s)) { if (!QUESTION.test(s) || /^do (?:me|us)\b/i.test(s)) put(s, true); continue; }
    if (QUESTION.test(s) || THERE.test(s) || told(s) || TELLS.test(s) || DATED.test(s) || OTHERS.test(s)) continue;
    // Only the thing: "poster for the school fair", "worksheet please, adding fractions".
    const t = s.replace(/\bplease\b,?\s*/gi, ''), known = new RegExp(`^(?:${ARTICLE}\\b|${FRESH}\\b)`, 'i').test(t), more = SIZES.test(raw) || /\bplease\b/i.test(raw) || all.length > 1 || numbers(raw).length > 1 || /\bfor (?:my|our|the|a|his|her|their)\b.*\b(?:birthday|wedding|party|fair|anniversary|sale|class|school)\b/i.test(raw);
    put(`Make ${new RegExp(`^${ARTICLE}\\b`, 'i').test(t) ? '' : 'a '}${t}`, (known && !/^(?:the|my|our)\b/i.test(t)) || (more && !at));
  }
  return out.slice(0, 24);
}
/** What only names a thing must describe it, and not tell of it: "a poster fell off the wall". */
const ORDERS = /^(?:open|send|read|find|show|print|delete|close|move|turn|play|put|look|check|search|go|remind|call|tell|ask|save|copy|pay|add|take|give|bring|get|start|stop|help|explain|translate|edit|change|fix|rename|share|e-?mail|mail|post|upload|download|cancel|order|buy|book|sign|scan|fill|sort|compare|count|select|click|scroll|type|paste|cut|remove|replace|use|try|keep|let|leave|switch|insert|attach|forward|reply|archive|summari[sz]e|proof ?read|correct|finish|continue|wait|say|hide|zoom|mark|highlight|underline|convert|export|install|update|run|test|review|no|not|never|don['’]?t|maybe|nothing|everything)\b/i;
const told = (s) => { const words = s.split(/[,:;]|\b(?:for|about|on|of|with|that|to|saying|called|where|which|from|between)\b/i)[0].trim().split(' '), head = words.slice(1); return ORDERS.test(s) || /\b(?:the|my|our|his|her|their|your|this|these|those)\b/i.test(head.join(' ')) || head.some((_, i) => TELLS.test(head.slice(i).join(' '))); };

// --- things without a name ------------------------------------------------------------------------------------------
const NAMELESS = [
  ['document', /\bwork ?sheets?\b(?! (?:in|of) (?:excel|the workbook))|\b(?:something|anything) (?:[\w-]+ ){0,3}?(?:on paper|in writing|written|to sign|we (?:can |could |both |can both )*sign|people can (?:take|keep)|to (?:hand out|take home|leave behind))\b|\b(?:write|put|type) (?:that|this|it|all that) (?:all )?(?:up|down)\b.*\b(?:sign|paper|print|agreement|contract)|\b(?:both|all) (?:of us )?sign\b|\bwrite up that\b|\b(?:have to|need to|must|should) (?:write(?: up)?|hand in|do|fill in) (?:an?|the|my) (?:[\w-]+ ){0,3}?(?:report|letter|application|essay|statement|complaint)\b|\b(?:old|my|the|our) (?:cv|resume|résumé|invoice|letter|contract)\b.*\b(?:up to date|update|renew|redo)\b|\b(?:update|redo|renew|modernise|modernize) (?:my|the|our) (?:[\w-]+ )?(?:cv|resume|résumé|letter|contract)\b/i],
  ['motion', /\b(?:pictures?|images?|photos?|drawings?) (?:that (?:is |are )?|which (?:is |are )?)?(?:moves?|moving)\b|\bmoving (?:pictures?|images?)\b|\b(?:jif|gif)s?\b|\bsomething (?:[\w-]+ ){0,2}?(?:playing|moving|running|to (?:play|run|loop)) on (?:it|the (?:screen|tv|monitor|wall))\b|\b(?:an? )?(?:[\w-]+ ){0,3}?(?:films?|videos?|clips?|animations?) (?:that|which|where|to|about|explaining|showing)\b(?! (?:i|we|you|he|she|they) (?:made|took|shot|recorded|saw|sent))/i],
  ['program', /\b(?:something|a way|an? (?:little |small |simple )?(?:thing|tool|page|app)) (?:to|that|for|where|which) (?:[\w-]+ ){0,4}?(?:keep(?:s|ing)? (?:the )?scores?|count(?:s|ing)?|track(?:s|ing)?|order|book|sign up|vote|choose|pick|calculate|convert|remember|time|click)\b|\bkeep(?:ing)? (?:the )?scores?\b|\bpages? where (?:people|guests|customers|everyone|they|we)\b/i],
  ['music', /\b(?:seconds?|minutes?) of (?:[\w-]+ ){0,3}?(?:music|piano|guitar|strings|drums|beats?|jazz|ambient|lo-?fi|techno|melody)\b|\b(?:a (?:bit|piece|little) of|some|own) music\b.*\b(?:for|then|intro|start|podcast|video|film|show)\b|\b(?:for|at the start of) (?:my|our|the) (?:podcast|show|channel|stream)\b.*\b(?:music|tune|sound)\b|\b(?:music|tune|sound)\b.*\b(?:for|at the start of) (?:my|our|the) (?:podcast|show|channel|stream)\b/i],
  ['blender', /\b(?:see|show|look at|have) (?:me )?(?:my|the|our|a) (?:[\w-]+ ){0,3}?in 3-?d\b|\bin blender\b/i],
  ['picture', /\b(?:pictures?|images?|graphics?|drawings?|posters?) (?:that|which|to) (?:shows?|explains?|compares?|tells?) (?:where|how|what|who|when|which)\b|\b(?:charts?|graphs?)\b(?=.*(?:\d.*\b\d|\b(?:for the (?:board|notice ?board|wall|class|meeting)|to print|on paper|a[345])\b))|\bsomething (?:[\w-]+ ){0,6}?(?:to hang up|to (?:stick|pin|put|tape|post|hang) (?:up|on|through|onto) |for (?:the|my|our) (?:[\w'’-]+ )?(?:notice ?board|wall|fridge|door|window))\b/i],
];
const PAPERS = /\b(?:make|write|draft|do|need|want|type|have)\b.*\b(?:notes?|lists?|check ?lists?|plans?|tables?|rotas?)\b/i;
const described = (text) => [...NAMELESS.filter(([, re]) => re.test(text)).map(([key]) => key), ...(PAPERS.test(text) && handed(text) ? ['document'] : [])];

/** For somebody else, or for a door, a wall or a folder: nothing that lies on this screen is of use there. */
const HANDED = /\b(?:to|for) print(?:ing|out)?\b|\bprint(?:able|ed)\b|\bon paper\b|\b(?:through|under|on|onto|at|for) (?:his|her|their|the|my|our) (?:[\w'’-]+ )?(?:doors?|letter ?box(?:es)?|wind(?:screen|shield)|fridge|notice ?board)\b|\b(?:to|can|i|we|and) (?:hand (?:out|over|in)|give (?:to )?(?:him|her|them)|hang up|leave (?:for|with) (?:him|her|them))\b|\b(?:for|to) (?:the|my|our|his|her|their) (?:[\w'’-]+ ){0,1}?(?:neighbou?rs?|teachers?|landlord|landlady|postman|baby ?sitters?|guests?|customers?|clients?|patients?|tenants?|cleaners?|colleagues?|boss|doctor|dentist|school|staff|employees|parents|class|pupils|students|visitors|plumber|electrician)\b(?! (?:report|meeting|is|are|was|calls?|comes?))/i;
const handed = (text) => HANDED.test(text);

// --- painter or design desk -----------------------------------------------------------------------------------------
const WORDED = /\b(?:invit(?:ation|e)s?(?: cards?)?|fl[iy]ers?|leaflets?|logos?|business cards?|certificates?|vouchers?|menus?|save[- ]the[- ]dates?|programmes?|tickets?|infographics?)\b/i;
const MAY = /\b(?:posters?|cards?|banners?|covers?|signs?|placards?|stickers?|labels?|thumbnails?|(?:pictures?|images?|graphics?) (?:that|which) (?:shows?|explains?|compares?|tells?))\b/i;
const WEEK = '(?:mon|tues|wednes|thurs|fri|satur|sun)day', MONTH = '(?:january|february|march|april|june|july|august|september|october|november|december)';
const FACTS = new RegExp(`\\b${WEEK}\\b(?! (?:morning|evening|night)? ?(?:mood|feeling|blues|vibes))|\\b(?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?|first|second|third|${'four fif six seven eigh nin ten eleven twelf thirteen fourteen fifteen sixteen seventeen eighteen nineteen twentie'.split(' ').map((w) => `${w}th`).join('|')}|twenty[- ]\\w+) (?:of )?${MONTH}\\b|\\b${MONTH} (?:the )?\\d|\\b(?:at|from|by|doors(?: open)?(?: at)?) (?:\\d{1,2}(?::\\d\\d)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|noon|midnight)\\b(?! (?:\\w+ )?(?:trees|cats|dogs|people|birds|animals))|\\b\\d{1,2}(?::\\d\\d)? ?(?:am|pm|o'?clock)\\b|[€$£]|\\b\\d+(?:[.,]\\d+)? ?(?:%|(?:percent|euros?|dollars?|pounds?|lit(?:er|re)s?|kg|km)\\b)|\\b(?:at|in) (?:our|my) (?:place|house|garden|school|shop|church|club|hall|office)\\b|\\bat ours\\b|\\b(?:phone|telephone|mobile)(?: number)?\\b|\\bwww\\.|\\.\\w{2,3}/\\b|\\S+@\\S+|\\b(?:is |it['’]s |they['’]re |band['’]s )?called \\p{Lu}|["“][^"”]{2,}["”]`, 'iu');
const facts = (text) => FACTS.test(text) || numbers(text).filter((n) => n > 9).length > 1;
const NAMED_FILE = /[^\s\\/:"<>|,;()]+\.(?:png|jpe?g|webp|svg|heic|gif|tiff?|pdf|docx)\b/i;
/** One for an occasion or a cause has to say what it is for; one for a wall may be a picture only. */
const FOR_WHAT = /\b(?:posters?|banners?|placards?) for (?!(?:(?:my|our|the|his|her|a|an) )?(?:[\w'’-]+ )?(?:rooms?|bedrooms?|walls?|kitchen|nursery|hallway|living room|birthday of)\b)/i;
/** Photos of their own belong on it, which the painter cannot put there. */
const THEIR_PHOTOS = /\b(?:pictures?|photos?|pics?|images?) (?:of (?:her|him|it|them|us|me)\b|(?:\w+ ){0,3}?(?:from|in|on) (?:my|our) )|\b(?:in|from) (?:my|our) (?:pictures|photos|camera roll|phone)\b/i;
/** "Our cat is gone, I need a poster": what hangs on a lamp post says who is missing and whom to ring. */
const MISSING = /\b(?:cat|kitten|dog|puppy|parrot|budgie|tortoise|rabbit|pet|bike|bicycle|she|he)(?:'s| is| has| went| ran) (?:been )?(?:gone|missing|lost|stolen|away|run away|disappeared)\b|\b(?:lost|missing) (?:cat|dog|pet|bike|person)\b/i;
const designed = (text) => WORDED.test(text) || FOR_WHAT.test(text) || (MAY.test(text) && (facts(text) || NAMED_FILE.test(text) || THEIR_PHOTOS.test(text) || MISSING.test(text)));

const NOUN = new RegExp(`^(?:${DO}|i need|i want|i['’]d like|i would like) (?:me |us )?(?:${ARTICLE} |my |our |the )?(?:(?!(?:of|for|from|about|with|on|in|to|and|that)\\b)[\\w'’-]+ ){0,5}?(?:${WORDED.source}|${MAY.source})`, 'i');
/** An order for a design with something that has to stand on it, as it is told to begin. */
const forDesk = (order, whole) => {
  const head = NOUN.exec(order)?.[0];
  return !!head && designed(whole) && (whole.replace(head, '').match(/[\p{L}\d]{3,}/gu) || []).length > 2; // "make a flyer": about what? That is a question back
};
/** Something designed is named in it, whether or not it is plain what is to stand on it. */
const named = (order) => NOUN.test(order);

module.exports = { orders, described, handed, facts, designed, forDesk, named, settled, sentences };
