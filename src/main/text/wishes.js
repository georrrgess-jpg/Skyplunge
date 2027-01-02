'use strict';
// "Make this friendlier", "what does this mean", "read it out loud": what somebody wants with
// the words they have selected. Only sentences that can hardly be about anything else, as the
// same "this" may be a picture, a file or a widget. Whether anything is selected is found out
// later, see lane.js; when nothing is, the sentence goes where it always went.
const { remembered } = require('../later');
const { tidy } = require('../language');
const { linear } = require('../linear');
const { lineWish } = require('./lines');
const { NUMBER, SCOPE, scopeIn, demands } = require('./demands');
const ways = require('./ways');
const manner = require('../manner');

const PART = '(?:text|part|bit|passage|paragraphs?|sentences?|words?|lines?|section|piece|selection|phrase|quote|wording|copy|draft)';
const NOTE = '(?:e-?mail|mail|message|letter|reply|note|post|comment|description|bio|intro(?:duction)?|title|headline|caption|essay|answer|text message)';
// What "this" is said in so many ways that all of them in every rule below would take seconds to get ready.
// So they are found first, and each stands there as one sign: see `signed`.
const CHOSEN = '\u0001', THIS_PART = '\u0002', THIS_NOTE = '\u0003', THIS_TERM = '\u0004', THAT_PART = '\u0005';
const WAYS = [
  [CHOSEN, new RegExp(`\\b(?:(?:(?:all )?(?:the|my|this|that) )?(?:selected|highlighted|marked) (?:${PART}|${NOTE}|one)|(?:the ${PART} |what |the thing |everything )(?:that )?(?:i|i've|i have)(?: just)? (?:selected|highlighted|marked)|(?:my|the|this) selection|(?:the|this) highlighted)\\b`, 'gi')],
  [THIS_NOTE, new RegExp(`\\b(?:this|that) (?:whole |entire |little |long |short )?${NOTE}\\b`, 'gi')],
  [THIS_PART, new RegExp(`\\b(?:all (?:of )?)?(?:this|these) (?:(?:one|two|three|four|few|whole|entire|last|little|long|short) )?${PART}\\b`, 'gi')],
  [THAT_PART, new RegExp(`\\b(?:all (?:of )?)?(?:that|those) (?:(?:one|two|three|four|few|whole|entire|last|little|long|short) )?(?:${PART}|claim|statement|quote|argument)\\b`, 'gi')],
  [THIS_TERM, /\b(?:this|these) (?:(?:whole|entire|little|long|short|two|three|last) )?(?:clause|term|expression|idiom|acronym|abbreviation|function|snippet|formula|equation|claim|statement|fact|argument|piece of (?:code|text)|code)\b/gi],
];
/** @returns { t: with the signs, back: puts the words there again } */
function signed(text) {
  if (!/\b(?:this|that|these|those|select\w*|highlighted|marked)\b/i.test(text)) return { t: text, back: (x) => x };
  const was = {};
  let t = text;
  for (const [sign, rule] of WAYS) t = t.replace(rule, (words) => ((was[sign] ||= words), sign));
  return { t, back: (x) => x?.replace(/[\u0001-\u0005]/g, (sign) => was[sign] || 'this') };
}
const THIS = '(?:[\u0001-\u0003\u0005]|this one|all (?:of )?(?:this|that|it)|this|these|that|those)';
const IT = '(?:[\u0001-\u0003\u0005]|this one|all (?:of )?(?:this|that|it)|this|these|that|those|it|them)';
/** What a question may be about: never a bare "it", which is what he has just said, nor a whole page. */
const ASKED = '(?:[\u0001\u0002\u0004\u0005]|all (?:of )?this|this|these)';

const BIT = "(?:(?:just |only |maybe |perhaps )?(?:a (?:little|bit|lot|touch|tad|whole lot)(?: bit)?|slightly|somewhat|much|way|far|even|still|really|very|super|so|as|too|not (?:so|too|as|that|quite so)|less|more|most|nice and|completely|totally|fully) )*";
const ADJ = "(?:friendl(?:y|ier)|warm(?:er)?(?! up)|nicer?|kinder|kind|polite(?:r)?|gentler?|softer(?! colou?rs?)|tactful|diplomatic|courteous|respectful|formal|informal|casual|relaxed|chatty|conversational|professional|business-?like|corporate|confident|assertive|persuasive|convincing|compelling|concise|succinct|brief(?:er)?|short(?:er)?|long(?:er)?|tight(?:er)?|snappy|snappier|punch(?:y|ier)|crisp(?:er)?|clear(?:er)?|simpler?|plain(?:er)?|easy to (?:read|understand|follow)|easier to (?:read|understand|follow)|easier|readable|understandable|wordy|verbose|detailed|specific|vague|descriptive|vivid|funn(?:y|ier)|humou?rous|witt(?:y|ier)|playful|serious|sarcastic|enthusiastic|excited|exciting|energetic|engaging|interesting|catch(?:y|ier)|natural|human|robotic|stiff|direct|blunt|honest|harsh|cold|rude|dry|dull|boring|repetitive|complicated|complex|long-?winded|rambling|clunky|awkward|fancy|flowery|dramatic|cheesy|soft|hard|heavy|like (?:ai|a robot|an? ai)|respectable|welcoming|encouraging|motivating|inspiring|reassuring|calm(?:er)?|harsh|aggressive|angry|angrier|firm(?:er)?|strict(?:er)?|strong(?:er)?|neutral|objective|academic|scholarly|technical|scientific|legal|poetic|romantic|dramatic|emotional|heartfelt|sincere|apologetic|grateful|thankful|empathetic|sympathetic|understanding|caring|positive|optimistic|negative|urgent|elegant|eloquent|sophisticated|fluent|grammatical|grammatically correct|correct|coherent|flowing|smooth(?:er)?|better|salesy|pushy|livel(?:y|ier)|upbeat|cheer(?:ful|y)|hopeful|thoughtful|considerate|patient|sweet(?:er)?|official|authoritative|trustworthy|credible|balanced|fair(?:er)?|precise|accurate|exact|logical|well[- ]structured|structured|accessible|relatable|memorable|powerful|impactful|touching|gripping|thrilling|suspenseful|careful|cautious|sober|factual|matter-of-fact|critical|presentable|polished|pleasant|appealing|intriguing|nostalgic|modest|humble|inclusive|gender[- ]neutral|personal|impersonal|creative|original|british|american|rhyme|flow(?: better)?|less wordy)";
const ADJS = `${BIT}${ADJ}(?:(?:,? and|,? but|,)(?: also)? ${BIT}${ADJ})*`;
const LIMIT = '(?:about |around |roughly |approximately |under |below |within |over |at most |at least |at |no more than |not more than |no longer than |less than |fewer than |more than |up to |a max(?:imum)? of |max(?:imum)?(?: of)? |between \\d+ and |exactly |only |just |(?:the )?(?:first |last )?)';
const SIZE = `(?:(?<=\\b(?:to|in|by) )half|${LIMIT}?(?:half (?:as long|(?:of )?(?:the |its )?(?:length|size))|twice (?:as long|the length)|a third (?:as long|of the length)|a (?:third|quarter|half) shorter|${NUMBER}(?: (?:or|to) ${NUMBER})? (?:short |long |single )?(?:words?|sentences?|lines?|paragraphs?|characters?|letters|bullets?|bullet[- ]?points?|points)(?: long| or (?:less|fewer|more)| at (?:most|least)| max(?:imum)?| tops)?)|fit (?:in|into|on) (?:a tweet|one (?:line|page|paragraph)|\\d+ (?:words|characters)))`;

const TONGUES = 'afrikaans|albanian|arabic|armenian|basque|belarusian|bengali|bosnian|bulgarian|cantonese|catalan|chinese|croatian|czech|danish|dutch|english|esperanto|estonian|farsi|filipino|finnish|flemish|french|gaelic|galician|georgian|german|greek|gujarati|hebrew|hindi|hungarian|icelandic|indonesian|irish|italian|japanese|kannada|kazakh|korean|kurdish|latin|latvian|lithuanian|luxembourgish|macedonian|malay|malayalam|maltese|mandarin|marathi|mongolian|nepali|norwegian|pashto|persian|polish|portuguese|punjabi|romanian|russian|serbian|slovak|slovenian|somali|spanish|swahili|swedish|tagalog|tamil|telugu|thai|turkish|ukrainian|urdu|uzbek|vietnamese|welsh|yiddish|zulu';
const TONGUE = `((?:(?:brazilian|european|mexican|latin american|canadian|swiss|austrian|simplified|traditional|british|american|australian|modern|old|plain) )?(?:${TONGUES}))`;

const A = '(?:an?|one|some|the|\\d+|two|three|a few)';
const KIND = '(?:short|shorter|quick|brief|nice|polite|formal|friendly|proper|professional|simple|numbered|bulleted|bullet|bullet-?point|ordered|clean|single|small|two-column|catchy|clear|complete|full|funny|linkedin|instagram|facebook|twitter|cover|press|product|blog|text|news|plain|passive|active|separate|smaller|longer|simpler|tidy|neat|bold|punchy|heartfelt|casual|warm|firm|apology|thank[- ]you|follow-?up|first|second|third|past|present|future|direct)';
const FORM = `(?:${A} )?(?:(?:${KIND},? )*(?:bullets?|bullet[- ]?points?|(?<!to-?do )lists?|tables?|e-?mails?|mails?|letters?|messages?|memos?|tweets?|threads?|posts?|captions?|headlines?|titles?|subject lines?|slogans?|taglines?|poems?|haikus?|limericks?|stor(?:y|ies)|songs?|raps?|speech|scripts?|paragraphs?|sentences?|questions?|summar(?:y|ies)|abstract|release|faqs?|outline|agenda|minutes|one-?liner|prose|recipe|dialogue|job description|(?:product )?description|person|tense|voice|english|legalese|rhymes?|markdown))`;
const NO_TEXT = /\b(?:to-?do|check ?list|shopping|sticky|chart|graph|diagram|pictures?|images?|photos?|drawing|slides?|presentation|spreadsheet|pdf|word document|document|files?|folder|widget|video|audio|sound|music|subtitles|ads|podcast|website|web ?page|calendar|event|reminder|task|playlist|mind ?map|flow ?chart|timeline)\b/i;

// The rest of the sentence may say more about how, but not ask for something else to be done with it.
const TAIL = `((?:,|;| -)? ?(?:(?:and|but|max(?:imum)?|at most|at least|no|not|${NUMBER}|one per|each|so(?: that)?|without|with|while|for|to|by|using|in|as|like|keep(?:ing)?|at|under|because|if|please|don't|do not|make sure|that|than|where|suitable)\\b.{1,200}))?`;
const ELSEWHERE = /\b(?:send|sends|sending|post it|post this|publish|submit|save|open|paste|print|upload|attach|search|google|look up|remind|schedule|share it|share this|close|delete the|new (?:tab|window|doc|document|file|page)|clipboard|copy (?:it|this|that|them)|put (?:it|this|that|them) (?:in|into|on|under|at)|write (?:it|this|that|them) (?:in|into|on|under|below)|add (?:it|this|that) to|reply (?:to|with)|forward|insert|draw|show me|read (?:it|this|that))\b|\b(?:and|then) (?:then |also )?(?:e-?mail|mail|text|message|call|tell|ask|go|click|press|do|move|select|remind)\b|\b(?:in|on|to|into|of|from) (?:the|my|our|his|her|their|another|each|every) (?:other )?(?:document|doc|file|page|slide|sheet|spreadsheet|cells?|table|chat|e-?mail|inbox|browser|tab|window|board|screen|desktop|word|excel|slack|teams|whatsapp|notes?)\b|\bin (?:word|excel|outlook|gmail|notepad|chrome|google docs|slack|teams|notion|a new)\b/i;

/**
 * A rule for a whole sentence. The long ones take a tenth of a second to get ready, so each is made only once
 * a sentence begins with one of its words. @param starts those words  @param about what has to be spoken of besides
 */
function re(source, starts, about = '') {
  const gate = new RegExp(`^(?:${starts})(?![a-z])${about && `(?=.* (?:${about}))`}`, 'i');
  let rule = null;
  const exec = remembered((t) => (!gate.test(t) ? null : (rule ||= new RegExp(`^(?:${source})$`, 'i')).exec(t)), 20);
  return { exec, test: (t) => !!exec(t) };
}
const SOME = '[\\u0001-\\u0005]|this|that|these|those|all|it|them', ASKABLE = '[\\u0001-\\u0005]|this|these';
const OBJECT = '[\\u0001-\\u0005]|this|that|these|those|all';
const MAKE = re(`(?:make|get|have) ${IT}(?: to)?(?: (?:sound|read|feel|look|seem|be|come across|come off))?(?: as)? (${ADJS}|${SIZE})(?: (?:as possible|enough|again|overall|please|though|now))?${TAIL}`, 'make|get|have', SOME);
/** Without a "make it", only what can hardly be said about anything else. */
const MORE = re(`((?:(?:a (?:bit|little|lot) |much |even )?(?:more|less) ${ADJ}|(?:a (?:bit|little|lot) |much |even )?(?:friendlier|shorter|simpler|clearer|politer))(?:,? and (?:more |less )?${ADJ})*)`, `a|much|even|more|less|friendlier|shorter|simpler|clearer|politer`);
const LIKE = re(`(?:make|get|have) ${IT}(?: to)? (?:sound|read) ((?:${BIT})?(?:like|as if|as though) .{2,120})`, 'make|get|have', SOME);
const FIX_WHAT = '(?:(?:any |all |all of |all the |the |my |its )*(?:grammar|grammatical|spelling|punctuation|typos?|typing|language|wording|phrasing|tone|english|sentence structure|capitali[sz]ation|commas|apostrophes|accents|(?:verb )?tenses?|word order)(?: (?:errors?|mistakes?|issues?|problems?))?|(?:any |all |all of |all the |the |my )*(?:grammar|spelling|writing|language) (?:errors?|mistakes?)|(?:any |all |the |my )+(?:mistakes|errors))';
const FIX = re(`(?:fix|correct|check(?: and (?:fix|correct))?|clean up|sort out|improve|repair) (${FIX_WHAT}(?:(?:,| and|, and) ${FIX_WHAT})*)(?: (?:in|of|on|for|from) ${IT}| here| up)?${TAIL}`, 'fix|correct|check|clean|sort|improve|repair');
const PROOF = re(`(?:proof-?read|spell-?check|grammar-?check|copy-?edit) ${IT}${TAIL}|(?:(?:do|run|make) (?:a |the )?(?:quick )?)?(?:spell(?:ing)?|grammar)(?: and (?:spelling|grammar))?[- ]?check(?: on| of| for)? ${IT}${TAIL}|(?:check|go over|look over|go through|scan) ${IT} for (?:any |all )?(?:(?:spelling|grammar|typing|punctuation)(?: and (?:spelling|grammar|punctuation))? )?(?:mistakes?|errors?|typos?|spelling|grammar|issues)${TAIL}`, 'proof-?read|spell|spelling|spellcheck|grammar|grammarcheck|copy-?edit|do|run|make|check|go|look|scan');
const CORRECT = re(`correct (?:${THIS})${TAIL}|(?:fix|repair|mend) (?:up )?[\u0001-\u0003\u0005]${TAIL}`, 'correct|fix|repair|mend', SOME);
/** "I want this to sound warmer", "this is too stiff", "this should be shorter". */
const WANTED = re(`(?:i(?:'d| would)? (?:want|need|like|prefer|love) ${THIS}(?: to)? (?:be|sound|read|feel|look|come across|seem)|${THIS} (?:needs? to|should|has to|have to|must|could|ought to) (?:be|sound|read|feel|look|come across|seem)|${THIS} (?:is|are|sounds?|reads?|feels?|looks?|seems?|comes across)(?: as)?(?: just| still| a bit| a little| way| much| far)*(?= (?:too|not .{1,20}enough)))(?: as)? (${ADJS}(?: enough)?|${SIZE}|too ${ADJ})(?:,? (?:so |please |can you |could you )*(?:${'(?:shorten|soften|simplify|fix|change|improve|reword|rewrite|rephrase|make|tone|cut|trim|tighten|condense|warm|loosen)'}) .{2,60})?${TAIL}`, `i|i'd|${OBJECT}`);
/** "Give me a shorter version of this." */
const VERSION = re(`(?:give me|write|make(?: me)?|create|i(?:'d)? (?:want|need|like)|come up with|suggest|do|show me|get me) (?:an?|another|some|\\d+|two|three) (?:(${ADJS}) )?(?:version|rewrite|rewording|rephrasing|variant|draft|wording)s? (?:of|for) ${IT}${TAIL}`, "give|write|make|create|i|i'd|come|suggest|do|show|get", SOME);
const WAY = '(?:politely|nicely|kindly|gently|softly|tactfully|diplomatically|professionally|formally|informally|casually|clearly|simply|plainly|briefly|concisely|succinctly|directly|firmly|confidently|persuasively|elegantly|eloquently|naturally|carefully|respectfully|positively|differently|better|smoother|clearer|simpler|shorter|nicer|friendlier|softer|warmer)';
const TERMS = "(?:(?:much |far |a bit )?(?:simpler?|plain(?:er)?|easy|easier|fewer|less|other|different|better|nicer|kinder|everyday|normal|clear(?:er)?|proper|good|correct|layman'?s|my own|your own|short(?:er)?|modern|natural|formal|fancier|strong(?:er)?|short and simple)(?:,? (?:and )?(?:simpler?|shorter|clearer|plain))? (?:terms|words|english|language|sentences|wording|phrases))";
const WORDED = re(`(?:write|say|put|phrase|word|express|state|formulate|explain|rewrite|re-?phrase|re-?word|frame) ${IT} (?:(${BIT}${WAY}(?:(?:,? and|,) ${BIT}${WAY})*)|(?:in|using|with) (?:${TERMS})|(?:in )?(?:another|a different|some other) way)(?: please)?${TAIL}|use ${TERMS}(?: (?:in|here|for|throughout)(?: ${IT})?)?${TAIL}|(?:dumb|water|tone|cut|slim|trim|boil) ${IT} down (?:a (?:bit|little|lot|touch)|slightly|some)${TAIL}`, 'write|say|put|phrase|word|express|state|formulate|explain|rewrite|re-?phrase|re-?word|frame|use|dumb|water|tone|cut|slim|trim|boil');
const SIZED = re(`(?:say|put|get|cut|keep|shorten|trim|write|make|rewrite|express|condense|bring|squeeze|fit|reduce|compress|limit|expand|extend|summari[sz]e|sum up) ${IT} (?:up |down )?(?:(?:in|into|to|at|by|under) )?(${SIZE})${TAIL}`, 'say|put|get|cut|keep|shorten|trim|write|make|rewrite|express|condense|bring|squeeze|fit|reduce|compress|limit|expand|extend|summari[sz]e|sum', SOME);
const FROM_IT = re(`(?:make|create|write|get|build|give me|do) (${FORM}) (?:out of|from|of|for|with|based on) ${THIS}${TAIL}`, 'make|create|write|get|build|give|do', SOME);
const TITLED = re(`(?:give|add|write|put|find|suggest|make|come up with) (?:(?:${THIS}) an? (?:(?:short|good|better|new|catchy|fitting|nice) )*(title|headline|heading|subject line)|an? (?:(?:short|good|better|new|catchy|fitting|nice) )*(title|headline|heading|subject line) (?:to|for|on top of|above|over) ${THIS})${TAIL}`, 'give|add|write|put|find|suggest|make|come', SOME);
const SUITED = re(`(?:make|get|adapt|adjust|rewrite|tailor|change) ${IT} (?:(?:more )?(?:suitable|appropriate|fit|ready|right|okay|ok|acceptable|good|interesting|understandable|clear|safe) )?(?:for|to) (?:an? |the |my |our )?(?:(?:[\\w-]+ ){0,4})(?:audience|readers?|customers?|clients?|kids?|child(?:ren)?|beginners?|students?|teachers?|boss|manager|colleagues?|team|recruiters?|linkedin|instagram|facebook|twitter|x|social media|web(?:site)?|newsletter|work|school|business|academia|old|public|professionals?|experts?|parents?|friends?)${TAIL}`, 'make|get|adapt|adjust|rewrite|tailor|change', SOME);
const SPOKEN_IN = re(`(?:i(?:'d)? (?:want|need|like) |have |get |give me |let me have |show me )?${THIS} in ${TONGUE}(?: (?:please|instead|now))*${TAIL}|in(?:to)? ${TONGUE}(?: (?:please|instead|now))*`, `i|i'd|have|get|give|let|show|in|into|${OBJECT}`);
const SWAP = re(`(?:replace|swap|change|substitute|switch|exchange) (?:(?:every|each|all(?: the)?|the word|the name) )?(.{1,60}?) (?:with|by|for|to|into) (.{1,60}?)(?: (?:in|throughout|within) (?:${IT}|the (?:whole )?text)| everywhere| throughout)`, 'replace|swap|change|substitute|switch|exchange');
const SORTED = re(`(?:sort|order|arrange|alphabeti[sz]e|put) (?:${IT}|(?:the|my|these|those) (?:lines|list|items|names|words|entries)(?: in ${THIS})?)(?: (?:in(?:to)? )?(?:alphabetical(?:ly)?(?: order)?|by name|(?:from )?a to z|by alphabet))|alphabeti[sz]e ${IT}`, 'sort|order|arrange|alphabeti[sz]e|put');
const NUMBERED = re(`number (?:${THIS}|the (?:lines|items|points|sentences|rows|paragraphs)(?: in ${THIS})?)|put numbers (?:before|in front of) (?:${THIS}|(?:the|each|every) (?:lines?|items?))`, 'number|put');
const TIDIED = re(`(?:remove|delete|take out|strip|drop|lose|get rid of|clear|kill) (?:out )?(?:all )?(?:of )?(?:the |any |those |these )?(emojis?|smileys?|(?:hard )?line ?breaks?|(?:double|extra|extra white|white|unnecessary|trailing) ?spaces?|(?:blank|empty|extra) lines?|bullet[- ]?points?|bullets|numbering|hashtags)(?: (?:from|in|out of|at the ends? of) (?:${IT}|the lines|each line))?`, 'remove|delete|take|strip|drop|lose|get|clear|kill');
const LOCAL = [['emoji', /emoji|smiley/, 'the emojis'], ['joined', /line ?break/, 'the line breaks'], ['spaces', /spaces?$/, 'the extra spaces'], ['blank', /lines?$/, 'the blank lines'], ['bullets', /bullet|numbering/, 'the list signs'], ['hashtags', /hashtag/, 'the hashtags']];
const REWRITE = re(`(re-?write|re-?word|re-?phrase|paraphrase|polish(?: up)?|improve|formali[sz]e|simplify|shorten|condense|tighten(?: up)?|trim(?: down)?|lengthen|expand(?: on)?|elaborate on|flesh out|soften|neutrali[sz]e|humani[sz]e|punctuate|translate|bullet[- ]?point) ${IT}(?: (?:up|down|out|a (?:bit|little)|slightly|some more))?${TAIL}`, 're-?write|re-?word|re-?phrase|paraphrase|polish|improve|formali[sz]e|simplify|shorten|condense|tighten|trim|lengthen|expand|elaborate|flesh|soften|neutrali[sz]e|humani[sz]e|punctuate|translate|bullet|bullet-?point', SOME);
const CUT = re(`(?:(?:cut|trim|slim|pare|boil|tone|dumb|water|bring) ${IT} down|(?:cut|trim|slim|pare|boil|tone|dumb|water) down ${IT}|jazz ${IT} up|jazz up ${IT}|spice ${IT} up|(?:smooth|clean|tidy|touch|polish|tighten|spruce) (?:up |out )?[\u0001-\u0003\u0005](?: up| out)?)${TAIL}`, 'cut|trim|slim|pare|boil|tone|dumb|water|bring|jazz|spice|smooth|clean|tidy|touch|polish|tighten|spruce', SOME);
const INTO = re(`(?:split|divide|separate|chop|turn|convert|change|transform|rewrite|re-?write|format|reformat|re-?phrase|make|put|rework|recast|restructure|write|express|say|break) ${IT}(?: up| out| down)? (?:in ?to|to|as|in|using|like|with) (${FORM})${TAIL}|(?:make|write) ${IT} (${FORM})${TAIL}`, 'split|divide|separate|chop|turn|convert|change|transform|rewrite|re-?write|format|reformat|re-?phrase|make|put|rework|recast|restructure|write|express|say|break', SOME);
const TRANSLATE = re(`(?:translate|convert|turn|change|put|rewrite|write|make|say|switch) ${IT}(?: back)?(?: over)? ?(?:in ?to|to|in|as)? ${TONGUE}${TAIL}`, 'translate|convert|turn|change|put|rewrite|write|make|say|switch', SOME);
const EMOJI = re(`(?:add|put) (?:some |a few |an? |more )?(?:emojis?|smileys?|emoticons?) (?:to|in|into) ${IT}|(?:remove|delete|take out|strip|drop|lose|get rid of) (?:all )?(?:the |any )?(?:emojis?|smileys?|hashtags?|filler words?|jargon|repetitions?|swear words|exclamation (?:marks|points)|adverbs|passive voice|line breaks?|extra (?:spaces|lines)|blank lines) (?:from|in|out of) ${IT}`, 'add|put|remove|delete|take|strip|drop|lose|get');
const EDITED = re(`(?:edit|change|adjust|adapt|revise|rework|update) [\u0001-\u0003\u0005] ((?:so (?:that )?|to |for |by |with ).{3,200})`, 'edit|change|adjust|adapt|revise|rework|update', SOME);
const CASES = re(`(?:make|turn|change|convert|put|write|set) ${IT}(?: all)?(?: (?:in ?to|to|in|as))?(?: all)? (upper ?case|capitals|capital letters|caps|all caps|lower ?case|small letters|title case|sentence case)(?: letters)?|(upper ?case|lower ?case|title case) ${IT}|(capitali[sz]e) (?:every|each) word(?: (?:in|of) ${IT})?`, 'make|turn|change|convert|put|write|set|upper|uppercase|lower|lowercase|title|capitali[sz]e');

const HOWEVER = "((?:,? ?(?:to me|for me|briefly|quickly|simply|shortly|please|again|(?:in|with) .{2,60}|like .{2,60}|as if .{2,60}|as .{2,60}|so (?:that )?.{2,60}|step by step|for (?:a|an|my|kids|children|beginners|dummies|someone|people)\\b.{0,50})){0,3})?";
const QUESTIONS = [
  ['explain', re(`(?:explain|clarify|break down|unpack|interpret) ${ASKED}(?: down)?${HOWEVER}|break ${ASKED} down${HOWEVER}|explain (?:to me )?what ${ASKED} (?:means?|says?|is(?: all)? about|stands? for)${HOWEVER}|help me (?:understand|make sense of) ${ASKED}|i (?:don't|do not|can't) (?:understand|get) ${ASKED}`, 'explain|clarify|break|unpack|interpret|help|i', ASKABLE)],
  ['sum up', re(`(?:summari[sz]e|sum up|recap) ${ASKED}(?: up)?${HOWEVER}|sum ${ASKED} up${HOWEVER}|(?:give me|i (?:want|need)|write) (?:a |the )?(?:quick |short |brief )?(?:summary|gist|tl;?dr|recap|main points|key points|bottom line|highlights)(?: of| for| from) ${ASKED}${HOWEVER}|what(?:'s| is| are) (?:the )?(?:gist|main points?|key points?|point|bottom line|takeaways?|key takeaways?|summary) (?:of|in|from|here in) ${ASKED}|tl;?dr ${ASKED}|(?:give me |tell me |what(?:'s| is) )(?:the )(?:short version|short of it|essence|essentials|main idea|key message|takeaway|important (?:bits|parts|points)|main message)(?: of| in| from)? ${ASKED}${HOWEVER}`, "summari[sz]e|sum|recap|give|i|write|what|what's|tl;?dr|tell", ASKABLE)],
  ['mean', re(`what (?:does|do|did|is|are) ${ASKED} (?:mean|means|meaning|say|saying|supposed to mean|stand for|about|trying to say|getting at)(?: exactly| really)?${HOWEVER}|what(?:'s| is) (?:the )?meaning of ${ASKED}${HOWEVER}|what(?:'s| is) ${ASKED} (?:saying|trying to say|supposed to mean|getting at|on about)${HOWEVER}|what is meant (?:by|with) ${ASKED}|tell me what ${ASKED} (?:means?|says?|is about|stands? for)${HOWEVER}`, "what|what's|tell", ASKABLE)],
  ['define', re(`define ${ASKED}${HOWEVER}|(?:what(?:'s| is)|give me) (?:the |a )?definition (?:of|for) ${ASKED}`, "define|what|what's|give", ASKABLE)],
  ['true', re(`(?:is|are) ${ASKED} (?:really |actually |even |still )?(?:true|right|correct|accurate|legit|factual|factually correct|a fact|a myth|a scam|fake|nonsense)(?: or not)?|fact[- ]?check ${ASKED}|(?:verify|double[- ]?check|confirm) (?:if |whether |that )?${ASKED}(?: is (?:true|right|correct))?|(?:does|do|will|would) ${ASKED} (?:really |actually |still )?(?:hold(?: up| true| water)?|check out|add up)|check (?:if|whether) ${ASKED} (?:is|are) (?:really |actually )?(?:true|right|correct|accurate)`, 'is|are|fact|factcheck|verify|double|doublecheck|confirm|does|do|will|would|check', ASKABLE)],
  ['count', re(`how (?:many (words|characters|letters|sentences|lines|paragraphs)|long) (?:is|are|does|do) (?:there )?(?:in )?${ASKED}(?: have| in total)?|count (?:the )?(words|characters|letters|sentences|lines|paragraphs)(?: (?:in|of) ${ASKED})?|(?:word|character) count(?: (?:of|for) ${ASKED})?`, 'how|count|word|character')],
  ['word', re(`(?:what(?:'s| is| are)|give me|find(?: me)?|suggest|tell me|i need|is there) (?:an?other|a better|a different|a nicer|a simpler|some other|other|better|an?|some|\\w+) (?:words?|synonyms?|terms?|phrases?|expressions?|way (?:to say|of saying))(?: (?:for|to|of))? ${ASKED}|(?:synonyms?|alternatives?) (?:for|to|of) ${ASKED}|how else (?:can|could|would) (?:i|you) say ${ASKED}`, "what|what's|give|find|suggest|tell|i|is|synonyms?|alternatives?|how", ASKABLE)],
  ['tone', re(`(?:is there |do you see |see |spot )?anything (?:wrong|off|odd|missing|rude)(?: with| in| about)? ${ASKED}|how does ${ASKED} (?:sound|read|look|come across|feel)(?: to you)?|(?:would|could|will|might) ${ASKED} (?:offend|upset|annoy|hurt|insult|confuse|bore|convince|sound) .{2,40}|(?:does|do|is|are) ${ASKED} (?:sound |come across (?:as )?|read )?(?:(?:too|a bit|a little|okay|very) )*(?:okay|ok|good|fine|rude|harsh|friendly|polite|professional|formal|clear|weird|natural|aggressive|passive aggressive|grammatically correct|well written|make sense)(?: to you)?|what(?:'s| is) (?:wrong with|the tone of) ${ASKED}|(?:are there |any |do you see )(?:any )?(?:mistakes|typos|errors) in ${ASKED}`, "is|do|see|spot|anything|how|would|could|will|might|does|are|what|what's|any", ASKABLE)],
  ['tongue', re(`what language is ${ASKED}(?: in| written in)?|(?:which|what) language (?:is|are) ${ASKED}(?: in)?`, 'what|which', ASKABLE)],
  ['translate', re(`translate ${ASKED}(?: for me)?|what(?:'s| is| does| would) ${ASKED} (?:say |mean |be )?in ${TONGUE}|how (?:do|would|can) (?:you|i) say ${ASKED} in ${TONGUE}|(?:how|what) (?:would|does|will) ${ASKED} (?:sound|be|read|look|say|mean) (?:like )?in ${TONGUE}`, "translate|what|what's|how", ASKABLE)],
];

const ALOUD = '(?:out loud|aloud|out|to me|for me|back to me|out loud to me|aloud to me|out to me|to me out loud|to me aloud)';
const READ = re(`(?:read|say|speak) ${IT} ${ALOUD}|read (?:out|aloud|out loud) ${IT}|read me ${THIS}|read [\u0001\u0002]|(?:can you )?read (?:to me|out loud|aloud) (?:what i(?:'ve| have)? (?:selected|highlighted)|${THIS})|(?:read|say) ${IT} with your voice|(?:read|say) ${IT} (?:${ALOUD} )?(?:aloud |out loud )?(?:slowly|quickly|fast|slow|at (?:normal|double) speed)`, 'read|say|speak|can');
const ONWARD = /^(?:(?:please )?(?:start |keep |go on |carry on |continue )?read(?:ing)?(?: (?:on|out|aloud|out loud|to me|it|this|everything|the rest))*|start|continue|go on) (?:from here|from this (?:point|line|sentence|paragraph|part|bit)|from (?:the selected|the highlighted) .{2,20}|everything (?:from here|after this))(?: (?:on|onwards?|out loud|aloud|to me|down))*$/i;

const LISTS = /\b(?:bullets?|bullet[- ]?points?|lists?|tables?)\b/;
const CORRECTS = linear(/^(?:(?:any|all|of|the|my|its|and|or|,|grammar|grammatical|spelling|punctuation|typos?|typing|capitali[sz]ation|commas|apostrophes|accents|(?:verb )?tenses?|word order|errors?|mistakes?|issues?|problems?|english)[ ,]*)+$/i);
/** These are never words in a text. */
const AWAY = /\b(?:volume|brightness|music|song|channel|screen|window|tab|font|colou?r|size|wallpaper|theme|voice|settings?|alarm|timer|language)\b/i;
const OTHER_THINGS = '(?:morning|afternoon|evening|night|day|week|weekend|month|year|time|summer|winter|spring|autumn|place|way|one|page|tab|window|screen|app|program|site|website|file|folder|song|track|album|video|movie|film|picture|image|photo|pdf|spreadsheet|slide|document|doc|chat|call|meeting|event|person|guy|man|woman|city|country|game|level|computer|pc|laptop|button|link|menu|setting|icon|symbol|sign|error|warning|popup|password|link|book|product|kind|sort|button)s?\\b';
const SCREENS = /\b(?:screens?|windows?|tabs?|volume|louder|quieter|brightness|brighter|darker|bigger|larger|smaller|wider|colou?rs?|font|bold|italic|underlined?|zoom|speakers?|headphones|browser|monitors?|desktop|wi-?fi|bluetooth|timer|alarm|lights?|music|song|google|youtube|spotify|sheets?|workbook|cells?|rows?|columns?|formula|poster|flyer|logo|banner|headings? (?:\d|one|two|three)|headings?$|italics?|strike ?through|highlight\w*|align\w*|cent(?:er|re)d?|indent\w*|margins?|red|blue|green|yellow|orange|purple|pink|white|black|gr[ae]y)\b/i;
const MEASURED = /\bby .{1,14}\b(?:minutes?|hours?|seconds?|days?|weeks?|pixels?|px|cm|mm|inch(?:es)?|percent|%)|\b(?:finished|done|ready|sent|open) (?:by|today|tomorrow|on|at)\b/i;
const unquoted = (s) => s.trim().replace(/^["“'](.+)["”']$/, '$1');
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const DOES = {
  rewrite: ['Rewriting', 'Rewrote'], reword: ['Rewording', 'Reworded'], rephrase: ['Rephrasing', 'Rephrased'], paraphrase: ['Paraphrasing', 'Paraphrased'], polish: ['Polishing', 'Polished'], improve: ['Improving', 'Improved'], formalize: ['Making it formal', 'Made it formal'],
  simplify: ['Simplifying', 'Simplified'], shorten: ['Shortening', 'Shortened'], condense: ['Condensing', 'Condensed'], tighten: ['Tightening', 'Tightened'], trim: ['Trimming', 'Trimmed'], lengthen: ['Lengthening', 'Lengthened'], expand: ['Expanding', 'Expanded'],
  soften: ['Softening', 'Softened'], punctuate: ['Punctuating', 'Punctuated'],
};
const spelled = (v) => v.toLowerCase().replace(/-/g, '').replace(/ise$/, 'ize').split(' ')[0];
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const language = (s) => s.split(' ').map((w) => (/^(?:simplified|traditional|modern|old|plain)$/i.test(w) ? w.toLowerCase() : upper(w.toLowerCase()))).join(' ');
/** How it is said on the bar while it is done, and when it is. */
const saying = (doing, done) => ({ doing, done: `${done}.` });
function make(how) {
  how = how.replace(/\s+/g, ' ').trim();
  if (/^half$/i.test(how)) return saying('Cutting it in half', 'Cut it in half');
  if (/^(?:not|too|as|so)\b|\btoo\b/i.test(how)) return saying('Changing it', 'Changed it');
  if (how.length > 44) return saying('Rewriting it', 'Rewrote it');
  return saying(`Making it ${low(how)}`, `Made it ${low(how)}`);
}

/**
 * Some say for whom it is, or what is wrong with it, and leave the wish itself open: "my grandma has to understand this",
 * "every sentence starts the same way, can you mix it up". The same in the words that the rules below know, or ''.
 */
const ASKS_TOO = '(?:(?:,|;| -)? ?(?:so |and |then |please )*(?:(?:can|could|will|would) you )?(?:please )?(?:redo|rewrite|change|fix|adapt|adjust|simplify|help me with|make) (?:it|this|that)(?: (?:for (?:her|him|them|me)|accordingly|please|work))*)?';
const OTHERWISE = [
  // "My boss has to read this", "has to get this" say what is to become of it, not how it is to be.
  [/\b(?:understand|follow|read)\b/i, new RegExp(`^(?!(?:i|we|you|they|he|she|it)\\b)((?:my|our|the|an?|some|even|any|every) [\\w' -]{2,40}?) (?:has to|have to|needs? to|should|must|ought to|is supposed to|are supposed to) (?:also |still )?(?:(?:be able to )?(?:understand|follow)|be able to read) (?:this|these)${ASKS_TOO}$`, 'i'), 'make this understandable for $1'],
  [/\bsomething\b/i, /^(?:turn|make|change|rewrite|write|put) (this|these|it|that) (?:into |as |to )?something (?:that )?(.{2,50}?) (?:(?:would|will|can|could|might) )?(?:actually )?(?:gets?|understands?|follows?|reads?|enjoys?)$/i, 'make $1 for $2'],
  [/\bsentences?\b/i, /^(?:break|split|cut|chop|divide) (?:up )?(?:this|that|the|those|these) (?:(?:one|very|really|super|huge|long|endless|giant|enormous|massive|monster|never-?ending|big|crazy|run-?on) )+(sentences?)(?: up)?(?: (?:in the middle|at the (?:start|beginning|end|top|bottom)|(?:in|of) (?:this|it|there|here)|here|there))*$/i, 'split the long sentences in this'],
  [/\bsame\b/i, /^say (?:exactly )?the same(?: thing)?,? (?:but|only|just) (?:in an? )?(.{3,60})$/i, 'say this $1'],
];
const otherwise = (t) => {
  for (const [gate, rule, same] of OTHERWISE) if (gate.test(t) && rule.test(t)) return t.replace(rule, same);
  return '';
};

/**
 * What the sentence says to do with a text, or null. @returns { do: 'change', wish, doing, done, local?, to?, choice?, step?, sentences?, versions?, live? } |
 *   { do: 'ask', about, wish, to? } | { do: 'read' }
 */
function understand(text) {
  const t = tidy(text);
  if (!t || t.length > 320) return null;
  // "Write this like a scientist" is for the rewriter, as ../parts/compose.js leaves it alone.
  if (/^write this like an? /i.test(t) && saysHow(t)) return understand(t.replace(/^write this/i, 'make this sound'));
  const same = otherwise(bare(t)), known = same && (whole(same, same) || beyond(same));
  if (known?.do === 'change') return { ...known, wish: t };
  const lines = lineWish(t);
  if (lines) return lines;
  const asked = manner.read(bare(t)); // "how hard is this to read" goes to no model
  if (asked && /^(?:level|dialect)$/.test(asked.asks) && objectOf(asked.left, t)) return { do: 'ask', about: asked.asks, wish: t };
  const unseen = ways.live(t), w = unseen && understand(unseen);
  if (w) return w.do === 'change' && !w.local && !w.swap ? { ...w, wish: t, live: true } : w;
  // "As if a fifth grader had written it" may be for readers of that age, or a voice in a story. He asks which.
  if (asked?.doubt && !asked.hold && objectOf(asked.left, t)) return { do: 'change', wish: t, doubt: asked.doubt, ...ways.saying({}) };
  return whole(t, text) || beyond(t, text);
}
function whole(t, text) {
  const of = scopeIn(bare(t)), some = signed(of ? bare(t).replace(of.words, 'this') : bare(t)), several = ways.several(some.t) || (HOW_ELSE.test(some.t) && !/^how (?:can|could|should|would|might) (?:i|you|we|one) \w+ [^ ]+$/i.test(some.t) ? { count: ways.many(/\b(?:two|four|2|4)\b/i.exec(some.t)?.[0]) } : null);
  if (several) {
    const one = several.rest ? whole(`make this ${several.rest.replace(/^[ ,;]*(?:that (?:is|are|sounds?)|which are|but|and)?\s*/i, '')}`.trim(), text) : null, part = scopeIn(t);
    return finished({ ...(one?.do === 'change' ? { choice: one.choice, step: one.step, sentences: one.sentences } : {}), do: 'change', wish: t, versions: several.count, ...(part ? { part: part.part } : {}), ...saying('Writing a few versions', 'Here are the versions') }, t);
  }
  const w = plainly(t, text);
  if (w && w.do !== 'change') return w;
  if (w && !scopeIn(t)) return finished(w, t);
  return partly(t, text) || (w && finished(w, t));
}

/**
 * "Write this more politely" says how, while "write this more milk" is to be written down. A colon or any words
 * that are no manner leave it with the dictation, see ../parts/compose.js.
 */
function saysHow(text) {
  const t = bare(tidy(text));
  if (!/^write this [^:]+$/i.test(t) || t.length > 140) return false;
  const r = manner.read(t), s = signed(t).t;
  if (r && !r.hold && !r.off && !r.asks && /^(?:this)?$/i.test(r.left) && (r.step || r.sentences || r.doubt || Object.keys(r.choice || {}).length)) return true;
  return WORDED.test(s) || SIZED.test(s) || /^write this (?:as if (?:it's |it is |it was )?(?:for |to |written by )|like (?:an? |the )|without (?:any |the |so much )?(?:jargon|slang|emojis?|contractions|buzzwords|clich[eé]s|filler|repetitions?))[\w' -]{0,40}$/i.test(t);
}

// --- beyond the rules below: what ../manner knows -------------------------------------------------------
const DOING = /^(?:please |can you |could you |let's |now )*(?:make|put|write|use|change|turn|switch|convert|rewrite|re-write|reword|rephrase|paraphrase|translate|fix|mend|correct|split|break|join|combine|merge|connect|link|tie|vary|mix|add|improve|work on|sort out|clean up|shorten|lengthen|simplify|raise|lower|restructure|reorgani[sz]e|re-?order|rearrange|begin|start|lead|open|anglici[sz]e|americani[sz]e|britishi[sz]e|canadiani[sz]e|dumb|bring|get|give|keep|adapt|adjust|set|say|word|have|cut|chop|swap|do|check|no|fewer|less|more|stop)\b/i;
const SENTENCES = /\b(?:sentences?|run-?ons?|paragraphs?|transitions?|wording|spelling|phrasing)\b/i;
const REBUILT = re(`(?:restructure|reorgani[sz]e|re-?build|re-?order|rearrange) ${IT}(?: (?:better|logically|properly|a (?:bit|little)|from scratch|completely))?|break ${IT} up(?: (?:a (?:bit|little)|more))?|(?:restructure|reorgani[sz]e|rearrange|re-?order) (?:the|my) (?:text|paragraph|sentences?|wording)`, 'restructure|reorgani[sz]e|re-?build|re-?order|rearrange|break');
/** "This sounds clunky", "this reads like a robot wrote it": what is wrong with it is what he is to mend. */
const COMPLAINT = re(`(?:[\u0001-\u0003\u0005]|this|these|that) (?:(?:still |just |all )?(?:sounds?|reads?|feels?|comes across(?: as)?|is|are)) ((?:${BIT})?(?:clunky|awkward|stilted|choppy|wordy|robotic|repetitive|long-?winded|rambling|wooden|stiff|jumbled|hard to (?:read|follow)|badly (?:written|worded)|poorly (?:written|worded))|like (?:a |an )?(?:(?:\\w+ ){0,2}(?:robot|machine|ai|a\\.i\\.|lawyer|textbook|contract|manual|brochure|advert|telegram|list))\\b.{0,40}|all over the place)(?:,? (?:and |so |please )*(?:fix|change|mend|improve|sort out) (?:this|that|it))?${TAIL}`, '[\u0001-\u0005]|this|these|that');
/** "They all begin with the same word". */
const ALIKE = /^(?:(?:all |most of )?(?:these|the|my|those) sentences|they|these|(?:every|each) sentence)(?: all| mostly)? (?:begins?|starts?|sounds?|(?:are|is) (?:built|made)) (?:with the same (?:words?|thing)|the same(?: way)?|alike)(?:,? (?:and |so |please )*(?:(?:can|could) you |please )?(?:(?:fix|change|mend|vary|improve) (?:this|that|it|them)|(?:mix|shake|break) (?:this|that|it|them) up))?$/i;
/** "How else could I put this?" wants to see some, not to have one in the text. */
const HOW_ELSE = re(`how (?:else )?(?:could|can|would|might|should) (?:i|you|we|one) (?:(?:also|otherwise) )?(?:say|put|phrase|word|write|express) ${THIS}(?: (?:differently|better|instead|another way|in other words))?(?:[?.,;]* (?:give|show) me (?:a few|some|two|three|four|several|\\d)(?: (?:options|versions|ways|ideas|alternatives|suggestions))?)?`, 'how');
const WHOLE_TEXT = /^(?:the|my|this|that) (?:whole |entire )?(?:text|paragraph|passage|wording|draft|selection|sentences?|lot)$/i;
/** What is left of a sentence once its manner was taken out: nothing, the text, a part of it, or something that is none of his. */
function objectOf(left, t) {
  const l = signed(left.trim()).t.trim();
  if (!l) return DOING.test(t) || SENTENCES.test(t) ? { all: true, bare: true } : null;
  if (/^(?:[\u0001-\u0003\u0005]|this|that|these|those|it|them|all(?: of (?:this|that|it))?)$/i.test(l) || WHOLE_TEXT.test(left)) return { all: true };
  if (/^(?:(?:this|that|it|these|those|they)(?: is| are|'s)? )?(?:(?:fix|change|mend|correct|improve|sort) (?:this|that|it)|(?:fix|mend|tie|join|link|connect|combine|merge|glue|split|break|cut|put) (?:this|that|it|them)(?: (?:together|up|apart))?)$|^(?:[\u0001-\u0005]|this|that|it)(?: (?:at|for|to|in|about|around|roughly|an?|the|level|more or less|please|now))+$/i.test(l)) return { all: true };
  const some = scopeIn(left);
  return some && !left.replace(some.words, '').replace(/\b(?:only|just|in|of|this|that|it|the|text|make|put|to)\b/gi, '').trim() ? { part: some.part, words: some.words } : null;
}
function beyond(t) {
  const u = bare(t), r = manner.read(u);
  const change = (about) => {
    const w = finished({ do: 'change', wish: t, ...about }, t);
    return { ...w, ...(about.doing ? {} : ways.saying(w)) };
  };
  if (r && !r.hold && !r.off) {
    const on = objectOf(r.left || '', u);
    if (r.asks) return null;
    if (on && (r.sentences || r.step || Object.keys(r.choice || {}).length) && !ELSEWHERE.test(r.choice?.level ? u.replace(/\bput (it|this|that|them) at\b/i, '$1') : u) && !SCREENS.test(u) && (!on.bare || r.sentences || r.choice?.dialect || SENTENCES.test(u))) {
      // "Merge the first two sentences" was understood whole, and still is about those two.
      const part = on.part || scopeIn(u)?.part;
      return change({ ...(part ? { part } : {}) });
    }
  }
  const s = signed(u);
  if (REBUILT.test(s.t)) return change({ sentences: [/^break/i.test(u) ? 'split' : 'order'] });
  if (ALIKE.test(u)) return change({ sentences: ['vary'] });
  const m = COMPLAINT.exec(s.t);
  if (m) return change({ sentences: ['flow'], ...saying('Smoothing it out', 'Smoothed it out') });
  return null;
}

/** "Make the second paragraph shorter" is "make this shorter", and only about that one. "But keep the first line" is about all the others. */
function partly(t, text) {
  const left = SPARED.exec(t), kept = left && scopeIn(left[0]);
  if (kept) {
    const rest = `${t.slice(0, left.index)}${t.slice(left.index + left[0].length)}`.trim(), w = plainly(rest, rest);
    if (w?.do === 'change') return finished({ ...w, spare: kept.part }, t);
  }
  const some = scopeIn(t);
  if (!some || kept) return null;
  const whole = `${t.slice(0, some.at)}this${t.slice(some.at + some.words.length)}`.replace(/\b(?:only|just) this\b/i, 'this'), w = plainly(whole, whole);
  if (w?.do !== 'change' || w.local === 'sort') return null;
  return finished({ ...w, wish: whole, part: some.part, said: some.words.toLowerCase().replace(/ (?:of|in) (?:this|it|the text|that|this text)$/, '') }, whole);
}
const finished = (w, t) => {
  const d = demands(t, { to: w.to }), kept = ways.stays(t);
  if (kept.length) d.keep = kept;
  const { left, ...how } = w.local || w.swap ? {} : ways.mannerOf(t);
  if (w.fix) delete how.choice?.change, delete how.step;
  if (d.size || d.than) delete how.choice?.length; // that is measured by ./demands.js
  // Nothing but a dialect: the words of it may well be enough, and those the PC knows.
  const only = how.choice?.dialect && Object.keys(how.choice).length === 1 && !how.step && !how.sentences && !Object.keys(d).some((k) => !/^(?:to|spoken|free|keep)$/.test(k)) && ((w.do === 'tweak' && !left) || objectOf(left, t));
  if (only) Object.assign(w = { ...w }, { dialectOnly: true }, d.to || w.versions ? {} : ways.saying(how));
  if (only || how.sentences) delete d.free; // "change this to British spelling" adds nothing
  const made = { ...how, ...w, ...(how.choice || w.choice ? { choice: { ...how.choice, ...w.choice } } : {}), ...(d.to ? { to: d.to } : {}), demands: d };
  for (const k of ['choice', 'step', 'sentences']) if (made[k] === undefined || (k === 'choice' && !Object.keys(made[k]).length)) delete made[k];
  return made;
};
const SPARED = new RegExp(`(?:,|;| -)? ?(?:(?:and|but|just|only) )*(?:keep|leave|don't (?:touch|change|alter)|do not (?:touch|change)|except(?: for)?|apart from|not|without (?:touching|changing)) (?:${SCOPE})(?: (?:alone|as (?:it is|it was|is)|the way it (?:is|was)|unchanged|untouched|the same|out of it))?`, 'i');

function plainly(said, text) {
  const { t, back } = signed(said);
  let m;
  const b = signed(bare(text));
  if (ONWARD.test(b.t)) return { do: 'read', from: 'here' };
  if (READ.test(t) || READ.test(b.t)) return { do: 'read', ...(/\bslow(?:ly)?$/i.test(b.t) ? { pace: 'slower' } : /\b(?:fast|quickly|double speed)$/i.test(b.t) ? { pace: 'faster' } : {}) };
  if ((m = CASES.exec(t))) {
    const to = `${m[1] || m[2] || m[3]}`.toLowerCase().replace(/ /g, ''), local = /^(?:upper|cap(?!italiz|italis)|allcaps)/.test(to) ? 'upper' : /^(?:lower|small)/.test(to) ? 'lower' : /^(?:title|capitali)/.test(to) ? 'title' : null;
    const name = { upper: 'capitals', lower: 'small letters', title: 'title case' }[local] || 'sentence case';
    return { do: 'change', wish: said, ...(local ? { local } : {}), ...saying(`Putting it in ${name}`, `It’s in ${name} now`) };
  }
  if (SORTED.test(t)) return { do: 'change', wish: said, local: 'sort', ...saying('Sorting the lines', 'Sorted from A to Z') };
  if (NUMBERED.test(t)) return { do: 'change', wish: said, local: 'number', ...saying('Numbering the lines', 'Numbered the lines') };
  if ((m = TIDIED.exec(t))) {
    const what = m[1].toLowerCase(), [local, , name] = LOCAL.find(([, r]) => r.test(what));
    return { do: 'change', wish: said, local, ...saying(`Taking out ${name}`, `Took out ${name}`) };
  }
  if ((m = SWAP.exec(t)) && !new RegExp(`^${IT}$`, 'i').test(m[1])) return { do: 'change', wish: said, swap: [back(unquoted(m[1])), back(unquoted(m[2]))], ...saying(`Changing it to ${back(unquoted(m[2]))}`, `It says ${back(unquoted(m[2]))} now`) };
  if (ELSEWHERE.test(said.replace(/^\S+ \S+ /, '').replace(/\b(?:each|every) word\b/i, 'all').replace(FOR_LATER, '')) || MEASURED.test(t)) return /^(?:what|who|whom|why|how|when|is|are|does|did|was|were)\b/.test(t.toLowerCase()) && !/\b(?:and|then) \w/i.test(t) ? wondered(t, said) : null; // "put this in French" begins like "put this in my notes"
  const change = (about) => ({ do: 'change', wish: said, ...about });
  if ((m = TRANSLATE.exec(t) || SPOKEN_IN.exec(t))) {
    const to = language(m[1] || m[3]);
    return change({ to, ...saying(`${/^plain /.test(to) ? 'Putting it in' : 'Translating it to'} ${to}`, `It’s in ${to} now`) });
  }
  for (const [about, rule] of QUESTIONS) {
    const q = rule.exec(t);
    if (!q) continue;
    if (about === 'count') return { do: 'ask', about, wish: said, unit: (q[1] || q[2] || 'words').toLowerCase() };
    const to = about === 'translate' && q.slice(1).find((x) => x && new RegExp(`^${TONGUE}$`, 'i').test(x));
    return { do: 'ask', about, wish: said, ...(to ? { to: language(to) } : {}) };
  }
  if ((m = MAKE.exec(t) || MORE.exec(t))) return change({ one: true, ...make(back(m[1])) }); // "but keep the names" need not be said back
  if ((m = LIKE.exec(t))) return change(m[1].length > 40 ? saying('Rewriting it', 'Rewrote it') : saying(`Making it sound ${low(back(m[1]))}`, `Made it sound ${low(back(m[1]))}`));
  if ((m = FIX.exec(t))) {
    const what = m[1].replace(/^(?:any|all(?: of)?(?: the)?|my|its|the) /i, '').replace(/^(?:the|my) /i, '');
    return change({ ...(CORRECTS.test(m[1]) && !/\b(?:and|but) (?!(?:the |any |all )*(?:spelling|grammar|punctuation|typos?|commas))/i.test(t.slice(t.indexOf(m[1]) + m[1].length)) ? { fix: true } : {}), ...(what.length > 40 ? saying('Correcting it', 'Corrected it') : saying(`Fixing the ${low(what)}`, `Fixed the ${low(what)}`)) });
  }
  if (PROOF.test(t)) return change({ fix: true, ...saying('Checking the spelling and grammar', 'Checked it and fixed the mistakes') });
  if (CORRECT.test(t)) return change({ fix: true, ...saying('Correcting it', 'Corrected it') });
  if ((m = WANTED.exec(t))) return change(/^too\b|\btoo\b/i.test(m[1]) ? saying('Changing it', 'Changed it') : make(back(m[1])));
  if ((m = VERSION.exec(t))) return change(m[1] ? make(back(m[1])) : saying('Rewriting it', 'Rewrote it'));
  if ((m = SIZED.exec(t))) return change(make(back(m[1])));
  if ((m = WORDED.exec(t))) return change(saying('Rewording it', 'Reworded it'));
  if (TITLED.test(t)) return change({ titled: true, ...saying('Finding a title', 'Gave it a title') });
  if (SUITED.test(t)) return change(saying('Rewriting it', 'Rewrote it'));
  if ((m = FROM_IT.exec(t)) && !NO_TEXT.test(m[1])) {
    const what = m[1].toLowerCase();
    return change({ ...(LISTS.test(what) ? { shape: true } : {}), ...saying(`Turning it into ${what}`, `Turned it into ${what}`) });
  }
  if ((m = INTO.exec(t)) && !NO_TEXT.test(m[1] || m[3])) {
    const what = (m[1] || m[3]).toLowerCase();
    return change({ ...(LISTS.test(what) ? { shape: true } : {}), ...saying(`Turning it into ${what}`, `Turned it into ${what}`) });
  }
  if ((m = REWRITE.exec(t)) && !(m[2] && /^ ?(?:to|in ?to|as|in) /i.test(m[2]) && NO_TEXT.test(m[2]))) {
    const verb = spelled(m[1]);
    if (verb === 'translate') return m[2] ? change(saying('Translating it', 'Translated it')) : null;
    const [doing, done] = DOES[verb] || ['Rewriting', 'Rewrote'];
    return change(/ it /.test(`${doing} `) ? saying(doing, done) : saying(`${doing} it`, `${done} it`));
  }
  if (CUT.test(t)) return change(/^(?:tone|dumb|water)|down/i.test(t) && !/\btone\b/i.test(t) ? saying('Cutting it down', 'Cut it down') : /\btone\b/i.test(t) ? saying('Toning it down', 'Toned it down') : saying('Polishing it', 'Polished it'));
  if (EMOJI.test(t) || EDITED.test(t)) return change(saying('Changing it', 'Changed it'));
  return broadly(t, said);
}

// Nobody can list all that people say. So a sentence is about a text as well when it begins with what one does to
// texts, speaks of "this", and has a word in it that only texts have.
const CRAFTS = /^(?:re-?writ|re-?word|re-?phras|re-?format|paraphras|proof-?read|punctuat|capitali[sz]|condens|simplif|shorten|lengthen|translat|correct|polish|tighten|elaborat|edit|re-?work|smooth(?:en)?\b|loosen|phrase\b|word (?:this|these)|jazz|spice|spruce|liven|neaten)/i;
const HANDS = /^(?:make|give|take|get|remove|delete|strip|add|put|cut|turn|change|switch|convert|clean|tidy|bring|leave out|use|write|start|begin|end|finish|complete|continue|mention|include|insert|replace|fix|keep|let|have|swap|fill|work|drop|lose|trim|break|merge|combine|join|restructure|reorder|adapt|adjust|tone|shift|move|highlight|expand|say|express)\b/i;
// "Finish this sentence", "take out the bit about money in this text"
const AT_WORDS = /^(?:finish|complete|continue|fix|merge|combine|join|restructure|work on|improve|repair|help|use|change|split|break|make|give(?! me)|turn|write|express|say|convert|get(?! rid)|trim|tone)\b.*[\u0001\u0002]|^(?:take out|remove|delete|drop|cut(?: out)?|leave out|lose|strip) (?!(?:of )?[\u0001-\u0005]).+ (?:in|from|of|out of) [\u0001\u0002\u0005]/i;
const OF_TEXT = /\b(?:sounds?|(?:in|into) an? (?:\w+ ){1,2}way|(?:like|into|as) an? (?:\w+ )?(?:story|speech|poem|joke|apology|invitation|complaint|question)|questions?|reads?|tone|wording|worded|wordy|jargon|typos?|spelling|grammar|punctuation|sentences?|words?|phrases?|phrasing|paragraphs?|text|greeting|salutation|closing|sign-?off|ending|opening|opener|intro(?:duction)?|conclusion|headline|subject line|call to action|formatting|exclamation|commas?|quotes?|quotation|contractions|passive|active|(?:past|present|future) tense|(?:first|second|third) person|perspective|point of view|voice|punch(?:ier|y)?|flows?|slang|fluff|filler|clich[eé]s?|repetitions?|repetitive|repeats?|buzzwords?|emphasis|humou?r|jokes?|examples?|metaphors?|style|register|readable|readability|understand|(?:capital|small|first|block) letters?|british|american|legalese|redundan\w+|adjectives?|adverbs?|pronouns?|synonyms?|apolog\w+|compliments?|transitions?|bullets?|numbering|in half|send to|as if|as though|so (?:that )?(?:\w+ ){1,3}(?:understands?|gets?|knows?|follows?|likes?|sees?)|(?:short|key|main) points|thank[- ]you|vocabulary|language|rhythm|as an? (?:voicemail|speech|headline|caption|quote|reply)|proper|emotions?|feelings?|(?:at|to) the (?:end|start|beginning|top) of|(?:first|last) in|summary|one-?liner|argument)\b/i;
const QUESTION = /^(?:what|who|whom|which|when|where|why|how|is|are|does|do|did|has|have|was|were|would|should|could|can|tell me|show me|give me|suggest|explain|find|list|name|any)\b/i;
const WORDS_THERE = /\b(?:this|these|selected|highlighted|marked) (?:sentences?|paragraphs?|words?|text|phrases?|passage|quote|wording|claims?|statements?|arguments?|facts?)\b|\b(?:part|bit|sentence|word|half|one) (?:of|in) this$|\b(?:part|bit|sentence|word) (?:of|in) this \w/i;
const OF_READING = /\b(?:read(?:ing)?|written|wrote|writer|author|write|says?|saying|said|means?|meaning|meant|reply|answer|respond|mistakes?|errors?|typos?|wrong|grammar|grammatical(?:ly)?|spelling|spelled|sentences?|words?|text|arguments?|points?|tone|polite|rude|formal|clear|sources?|conclusion|names?|dates?|deadlines?|numbers|mentioned|asking|asked|asks|implies|implying|sarcastic|joking|ironic|offensive|serious|summary|gist|context|in (?:short|a nutshell|other words|plain \w+)|commas?|misunder\w+|misread|quote|quotation|(?:first|last|second|middle) (?:part|bit|line|half)|(?:good|proper|correct|bad) english|cliches?|punctuation|too (?:long|short|formal|informal|harsh))\b/i;
const MEANT = new RegExp(`(?:[\\u0001-\\u0005]|\\b(?:this|these)\\b(?! (?:${OTHER_THINGS})))`, 'i');
const MY_WORDS = new RegExp(`\\bmy (?:${TONGUES}|writing|wording|spelling|grammar|punctuation|sentences?|text)\\b`, 'i');
const FOR_LATER = /\b(?:that |which )?(?:i|we) (?:can|could|may|might) (?:just )?(?:send|post|publish|share|paste|print|copy|forward|submit)\b.*$/i; // "something I can send to my boss"
// "Clean up the grammar in this", "fix whatever is wrong with this sentence"
const MENDS = new RegExp(`^(?:fix|correct|clean(?: up)?|get rid of|remove|take out|repair|mend|sort out|check) (?=.*\\b(?:typos?|spelling|grammar|punctuation|mistakes?|errors?|wrong|my (?:${TONGUES}))\\b)`, 'i');
const ANEW = /^(?:make|write|start|begin|do) (?:me )?(?:an?|some) /i; // "make a flyer from this text" is about something else than the text
function broadly(whole, said) {
  const t = whole.replace(/^help me (?:to )?|^let's |^can we |^could we /i, '');
  const pointed = MEANT.test(t), mine = (CRAFTS.test(t) || HANDS.test(t)) && (MY_WORDS.test(t) || / here$/i.test(t));
  if (t.split(' ').length > 40) return null;
  if (!pointed && !mine) return wondered(t, said);
  const from = t.replace(MEANT, ' ').replace(/^(\w+\s+)(?:to )?sound\b/i, '$1read').replace(FOR_LATER, 'to send to them');
  if (NO_TEXT.test(from) || SCREENS.test(from)) return null;
  if (MENDS.test(t) && !/\b(?:and|but|to|so|into) \w/i.test(t)) return { do: 'change', wish: said, fix: true, ...saying('Correcting it', 'Corrected it') };
  if (CRAFTS.test(t) || (!ANEW.test(t) && ((HANDS.test(t) && OF_TEXT.test(from)) || AT_WORDS.test(t)))) return { do: 'change', wish: said, ...saying('Changing it', 'Changed it') };
  return wondered(t, said);
}
/** Any question about what stands there. A whole mail is read by the one who sees the screen, unless they have marked it. */
function wondered(t, said) {
  const from = t.replace(MEANT, ' ');
  if (!QUESTION.test(t) || /:|^do (?:this|these|it|that|them)\b/i.test(t) || /\b(?:in|on|to|into) (?:the|my|our) (?:\w+ )?(?:chat|channel|group|form|box|field|cart|basket|list)\b/i.test(t) || /\u0003/.test(t) || NO_TEXT.test(from) || SCREENS.test(from)) return null;
  const words = WORDS_THERE.test(said) && !/^how (?:do|can|could|would|should) i\b/i.test(t), here = / here$/i.test(t) && !/^find/i.test(t) && /\b(?:author|writer|says?|saying|means?|word|sentence|text)\b/i.test(t);
  return words || here || (MEANT.test(t) && OF_READING.test(from)) ? { do: 'ask', wish: said } : null;
}

/** Without the name and the greeting only: "to me" and "for me" say here that it is to be read aloud. */
const bare = (text) => text.replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok(?:ay)?|so|and|now|please|just|bob|can you|could you|would you|will you)[,.! ]+)+/i, '').replace(/[, ]+(?:please|bob|thanks|thank you)$/i, '');

// --- right after he has changed a text ------------------------------------------------------------
const LEAD = /^(?:(?:no(?! (?:more )?(?:emoji|smiley|bullet|list|greeting|sign|jargon|buzz|slang|exclam|contract|adverb|heading|title|hashtag|abbrev|quotes|long|dash|semi|longer|more than))|nah|nope|hmm+|actually|well|sorry|wait|and|but|now|okay|ok|please|good|great|nice|perfect|maybe|or|then|i mean|i want it|i'd like it|can you make it|could you make it|make it|it should be|it's|that's|that is|it is|still|bob)[,. ]+)*/i;
const AGAIN = /^(?:(?:please )?(?:try|do|write|rewrite|redo) (?:it |that |this )?(?:again|once more|one more time|differently|another way|over)|again|once more|one more(?: time)?|(?:give me |try |show me |write |do |make )?(?:another|a different|a new|one more) (?:version|one|try|way|attempt|variation|take|option)|(?:something|try something) (?:else|different)|i (?:don't|do not) like (?:it|that|this)(?: one)?|not (?:like )?that|(?:a )?different version)$/i;
const ORIGINAL = /^(?:(?:go|change|switch|revert|get|take|put|bring|turn) ?(?:it |that |this |me )?back(?: (?:it|that))?(?: (?:to )?(?:how it was|the way it was|what it was|the (?:original|old|first|previous)(?: (?:text|version|one|wording))?|the original|my (?:text|version|original)|what i (?:had|wrote)))?|(?:restore|bring back|give me back|give me|put back|use|keep|i want|i prefer|i liked?)(?: back)? (?:the|my) (?:original|old|first|previous)(?: (?:text|version|one|wording))?(?: back| better| again)?|revert(?: (?:it|that|this))?|(?:the|my) (?:original|old one|old version) (?:was better|back|again|please))$/i;
// The versions he has made so far. "The original" and "mine" are what stood there before.
const ONES = '(?:one|version|draft|try|attempt|text|wording|suggestion)';
const VERSIONS = [
  [-2, new RegExp(`^(?:(?:go |switch |change |take me |return |revert )?(?:back|to|with)(?: to)? (?:the )?(?:previous|last|one before|version before)(?: ${ONES})?|(?:go )?back (?:one|a) (?:version|step)|(?:use |take |i want |i prefer |back to )?the (?:one|version) before(?: that| this| it)?|(?:i (?:like|liked|prefer|preferred|want)|use|take|keep|give me|restore) (?:the )?(?:previous|last|earlier) ${ONES}(?: (?:better|more|back|again|please))*|the (?:previous|last|earlier) ${ONES} (?:was|is) (?:better|nicer|good))$`, 'i')],
  [0, new RegExp(`^(?:(?:go |switch |change |return |revert )?(?:back )?to (?:your |the )?(?:very )?(first|second|third|fourth) ${ONES}|(?:i (?:like|liked|prefer|preferred|want)|use|take|keep|give me|restore|put back|bring back) (?:your |the )?(?:very )?(first|second|third|fourth) ${ONES}(?: (?:better|more|back|again|please|most|best))*|(?:your |the )(?:very )?(first|second|third|fourth) ${ONES} (?:was|is) (?:better|nicer|best|good|the best|perfect|fine))$`, 'i')],
];
const MINE = /^(?:(?:forget (?:it|that)|never ?mind|no)[, ]+(?:go back|put it back|(?:the|my) original)|(?:put|give me|get|bring|i want|restore|use|keep|take)(?: me)? (?:back )?(?:mine|my (?:own )?(?:text|version|words|wording|one))(?: back)?(?: (?:again|please|instead))*|(?:i (?:like|liked|prefer|preferred) )?(?:mine|my (?:own )?(?:text|version|wording|one))(?: (?:was|is))? (?:better|nicer|fine|good|more)|(?:go |change |switch )?back to (?:mine|my (?:own )?(?:text|version|wording|one|words))|i prefer(?:red)? mine|(?:i (?:like|liked|prefer|preferred) (?:it )?(?:better |more )?(?:what i (?:had|wrote)|how (?:it was|i had it)|the way (?:it was|i had it|i wrote it))|(?:what i (?:had|wrote)|how i had it) (?:was|is))(?: (?:better|nicer|fine|good|more|before))*)$/i;
const CHANGES = /^(?:(?:what|which) (?:words?|parts?|sentences?|bits?|things?) (?:did you|have you|has|have|was|were|is|are)(?: been)? (?:changed?|fix(?:ed)?|correct(?:ed)?|different|new)|what(?: all)? (?:did you|have you|has|was|got|is|'s)(?: been)? (?:just )?(?:changed?|fix(?:ed)?|correct(?:ed)?|do(?:ne)? to it|different)(?: (?:there|in it|about it|exactly))*|what's (?:changed|different|new)(?: (?:now|in it))?|what(?:'s| is| are| was| were) the (?:differences?|changes|mistakes|errors|typos)|(?:show|tell) me (?:what (?:you(?:'ve| have)? )?(?:changed|fixed|corrected|was wrong)|the (?:changes|differences?|mistakes|corrections))|what was (?:wrong|the mistake)(?: (?:with|in) (?:it|that|this))?|(?:what|which) (?:mistakes|errors|typos) (?:did you (?:find|fix|correct)|were there))$/i;
// Old and new beside each other. "Put them side by side" is said of windows.
const TWO = '(?:them|both|the two|it|this|both (?:versions|texts)|(?:the )?(?:old|before) and (?:the )?(?:new|after)(?: (?:one|version|text))?|mine and yours|yours and mine|my (?:text|version) and yours)';
const SIDE = new RegExp(`^(?:(?:(?:can|could|may) i|let me|i(?:'d| would)? (?:want|like) to) (?:see|compare|read)|show(?: me)?|compare) ${TWO} (?:side by side|next to each other|beside each other|together|(?:with|to|beside|next to) (?:mine|the original|my (?:text|version|original)|what i (?:had|wrote)))$|^(?:(?:can|could) i compare|compare|let me compare|show me) (?:both(?: versions)?|the two(?: versions)?|(?:the )?(?:old|before) and (?:the )?(?:new|after)(?: one)?|mine and yours|yours and mine)$`, 'i');
const ENDS = '(?:greeting|salutation|sign-?off|closing(?: line)?|ending|signature|title|headline|heading|subject line|thank[- ]you|thanks|apology|call to action|question(?: mark)?|emojis?|smileys?|ps|deadline|date)';
const SOME_ENDS = new RegExp(`\\b(?:it|this|that)\\b.*\\b${ENDS}\\b`, 'i');
const SOME_LINE = /^(?:add|include|mention) (?:a |an |one |some )?(?:(?:short|quick|little|more|final|last) )*(?:line|sentence|word|bit|something) (?:about|on|saying|that says) .{2,}/i;
const SOME_MARKS = /^(?:lose|drop|cut|remove|take out|use|add|include|avoid|skip) (?:(?:all|any|the|some|fewer|less|more|no|those) )*(?:exclamation (?:marks?|points?)|commas?|dashes|semicolons|adjectives?|adverbs?|contractions?|jargon|buzzwords|cliches|filler(?: words)?|repetitions?|slang|humou?r|jokes?|metaphors?|quotes|emotions?|details?|examples?)$/i;
const BANNED = '(?:emojis?|smileys?|bullets?|bullet[- ]?points?|lists?|greeting|sign-?off|jargon|buzzwords|slang|exclamation (?:marks?|points?)|contractions|adverbs|headings?|titles?|hashtags|abbreviations|quotes|long words|dashes|semicolons)';
const ONLY = new RegExp(`^(?:only|just)(?: (?:for|in|do|change))? (?:${SCOPE})(?: (?:please|then))?$`, 'i');
const SPARE = new RegExp(`^(?:(?:but )?not(?: (?:for|in))?|(?:but )?(?:leave|keep)|(?:but )?(?:don't|do not) (?:touch|change|alter)|everything (?:but|except)|except(?: for)?) (?:${SCOPE})(?: (?:alone|as (?:it is|it was|is)|the way it (?:is|was)|unchanged|untouched|the same|out of it|back))?$`, 'i');
const DROP = new RegExp(`^(?:drop|cut|remove|delete|take out|lose|leave out|get rid of|skip|kill|without) (?:out )?(?:${SCOPE})$`, 'i');
const MORE_TWEAKS = new RegExp(`^(?:(?:add|put|include|write|end with|start with|begin with) (?:an?|the|some|my|another) (?:(?:short|nice|friendly|polite|formal|little|quick|proper|warm) )*${ENDS}(?: .{2,40})?|(?:but )?(?:no|without)(?: any| more| the| so many)? ${BANNED}|fewer ${BANNED}|say (?:that .{3,120}|(?:it's|i'm|we're|he's|she's|they're|i|we) .{2,120}|sorry\\b.{0,60}|thank(?:s| you)\\b.{0,60}|please\\b.{0,30})|call (?:him|her|them|me|us|it) .{2,40}|use (?:(?:british|american|simpler?|plain(?:er)?|short(?:er)?|longer|fewer|less|more|other|different|active|passive|present|past|modern|formal) )+(?:spelling|english|words|sentences|language|voice|tense|wording|jargon)|use .{2,40} instead(?: of .{2,40})?|(?:a (?:bit|little) |way |far |still )?too much|a (?:bit|little) much|(?:the )?same(?: (?:thing|again|text))?(?:,? but)? (?:in|as|for|to) .{2,60}|(?:for|to) (?:a|an|my) (?:younger|older|different|general|professional|business) .{2,30})(?: (?:please|then|instead|now|again|too|as well|though))*$`, 'i');
const AFRESH = /^(?:(?:please )?(?:(?:try |do it |write it |once )?(?:again|more)|(?:give me |try )?(?:another|a new)(?: (?:one|version|try))?|redo it|same again),? (?:but|and|only|just|with it) )(?:(?:make|with) (?:it|this) )?(.+)$/i;
const TWEAK = new RegExp(`^(?:${ADJS}|${SIZE}|(?:in|to|down to|into) ${SIZE}|(?:much |way |far |a (?:bit|little) )?too ${ADJ}(?: now)?|(?:in|to|into) ${TONGUE}|(?:as|into) ${FORM}|(?:sound|like) .{2,60}|(?:but )?(?:without|leave out|leave in|don't (?:mention|say|use|change)|do not (?:mention|say|use|change)|stop saying|but keep|keep (?:the|my|it (?:short|formal|casual|simple|friendly|polite))|also (?:mention|say)|mention(?! (?:it|this|that) to\\b)) .{2,120})(?: (?:please|then|instead|now|again|though|this time|as possible))*${TAIL}$`, 'i');

/** As in `broadly`, but "it" is enough. What names a text by itself may also be a program ("switch to Word") or a new letter. */
function freely(core) {
  const t = core.replace(/^(?:can|could|shall) we |^let's /i, '');
  if (AWAY.test(t) || SCREENS.test(t) || NO_TEXT.test(t)) return false;
  return SOME_LINE.test(t) || SOME_MARKS.test(t) || (HANDS.test(t) && /^(?:\w+ )(?:\w+ )?(?:it|this|that|these|them|the (?:opening|opener|ending|closing|tone|wording|greeting|headline|title|conclusion|intro(?:duction)?))\b/i.test(t) && !/^(?:move|switch|start)\b/i.test(t) && (OF_TEXT.test(t.replace(/\b(?:to|in|into|from) word\b/i, '')) || SOME_ENDS.test(t)));
}
/** What only makes sense right after a change, and goes before all else: what went missing, a part once more, more versions. */
function later(t, core) {
  const part = ways.partAgain(t) || ways.partAgain(core);
  if (part) return { do: 'again', part, doing: 'Trying that part again', done: 'Here’s another version of that.' };
  const gone = ways.lost(t);
  if (gone) return { do: 'tweak', mend: true, wish: t, lost: gone, doing: 'Putting that back in', done: 'It’s in there again.' };
  if (ways.meaning(t)) return { do: 'tweak', mend: true, wish: t, doing: 'Going back to what yours says', done: 'I stayed closer to your text.' };
  const keep = ways.onlyStays(core).length ? ways.onlyStays(core) : ways.onlyStays(t);
  if (keep.length) return { do: 'tweak', mend: true, wish: t, demands: { keep }, doing: 'Keeping those', done: 'They’re all in there now.' };
  const more = ways.moreOnes(core) || ways.moreOnes(t);
  if (more) return { do: 'versions', versions: more.count, more: more.more, wish: t, ...saying('Writing a few versions', 'Here are the versions') };
  if (/^(?:do|show|make|write|put in) (?:it|that|this)(?: again)? live(?: (?:again|please|instead))*$/i.test(t)) return { do: 'live' };
  return null;
}
/** A level, a dialect or a wish about the sentences by itself: "grade 6", "Canadian instead", "merge the first two". */
function tweaked(t, core) {
  // "Not quite that simple": a bit back, and not all the way.
  const less = /^not (?:(?:quite|that|so|too|as|all that) )+([a-z]{4,14})(?:,? please)?$/i.exec(core);
  if (less && new RegExp(`^${ADJ}$`, 'i').test(less[1])) return { ...(tweaked(t, `a bit less ${less[1]}`) || { do: 'tweak', demands: {} }), wish: `a bit less ${less[1]} than that`, ...saying('Taking some of that back', `It’s less ${low(less[1])} now`) };
  core = core.replace(/^(?:could it be |can it be )?(?:a (?:bit|little) |much |some(?:what)? )?more (?:grown-?up|mature|adult)$/i, 'one level up');
  const two = /^(?:merge|join|combine|connect) the (?:first|last) (?:two|three)$/i.test(core) ? `${core} sentences` : core;
  const r = manner.read(two);
  if (r && !r.hold && !r.off && !r.asks && (r.sentences || r.step || Object.keys(r.choice || {}).length)) {
    const on = /^(?:that(?:'s| is))?$|^(?:(?:is |would be |will be |'s )?(?:enough|fine|ok(?:ay)?|plenty|better|right|good)|like an? would(?: \w+)? it)$/i.test(r.left) ? { all: true } : objectOf(r.left, two), some = scopeIn(two)?.part;
    if (!on) return null;
    const how = finished({ do: 'tweak', wish: two, ...(on.part || some ? { part: on.part || some } : {}) }, two);
    return { ...how, ...ways.saying(how) };
  }
  if (/^(?:it |that |this )?(?:still )?(?:sounds?|reads?) (?:like (?:a |an )?(?:\w+ ){0,2}(?:robot|machine|ai|a\.i\.|lawyer|textbook|contract|manual)\b|(?:a (?:bit|little) |very |too |so |rather |quite )?(?:stiff|clunky|awkward|choppy|robotic|wooden|stilted|jumbled|repetitive)$)/i.test(core) || ALIKE.test(core) || COMPLAINT.test(signed(core).t)) return finished({ do: 'tweak', wish: t, sentences: ['flow'], ...saying('Smoothing it out', 'Smoothed it out') }, t);
  if (/^(?:as if|like|so that it's|suitable|fit) (?:it's |it is |it was |meant )?for (?:an? |the |my |our )?[\w -]{2,40}$/i.test(core)) return finished({ do: 'tweak', wish: t, ...saying('Changing it', 'Changed it') }, t);
  return null;
}

/** What is said about the text that he has just changed or explained. @returns { do: 'again' | 'original' } or { do: 'tweak', wish, doing, done } or null */
function followUp(text) {
  const t = bare(text), core = t.replace(LEAD, '').trim();
  if (!t || t.length > 200) return null;
  const mine = later(t, core);
  if (mine) return mine;
  for (const [which, rule] of VERSIONS) {
    const m = rule.exec(t) || rule.exec(core);
    if (m) return { do: 'version', which: which || { first: 1, second: 2, third: 3, fourth: 4 }[(m[1] || m[2] || m[3]).toLowerCase()] };
  }
  if (MINE.test(t) || MINE.test(core)) return { do: 'original' };
  if (CHANGES.test(t.replace(/^(?:and|so|okay|ok|wait) /i, ''))) return { do: 'changes' };
  if (SIDE.test(t) || SIDE.test(core)) return { do: 'changes', beside: true };
  if (ORIGINAL.test(t) || ORIGINAL.test(core)) return { do: 'original' };
  if (AGAIN.test(t) || AGAIN.test(core)) return { do: 'again', doing: 'Trying another version', done: 'Here’s another version.' };
  const anew = AFRESH.exec(t);
  if (anew) {
    const f = followUp(anew[1]);
    return f && f.do === 'tweak' ? f : null;
  }
  const said = text.replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').trim(); // "just" is taken for a filler at other times
  const part = (rule) => (rule.test(core) && scopeIn(core).part) || (rule === ONLY && rule.test(said) && scopeIn(said).part);
  let p;
  if ((p = part(ONLY))) return { do: 'tweak', wish: t, only: p, ...saying('Changing only that', 'Only that is changed now') };
  // "But keep your first sentence", with their own text back: that one of his, and the rest stays theirs.
  const his = /^(?:but )?(?:(?:please )?(?:keep|use|take|leave|put in)|i (?:like|liked|prefer|preferred)) (?:your|the new) (.+)$/i.exec(t), one = his && scopeIn(`the ${his[1]}`)?.part;
  if (one) return { do: 'tweak', wish: t, only: one, mine: true, ...saying('Taking that from mine', 'That part is mine now, the rest is yours') };
  if ((p = part(SPARE)) || (p = /^but /i.test(core) && part(SPARE))) return { do: 'tweak', wish: t, spare: p, ...saying('Putting that back', 'That part is yours again') };
  if ((p = part(DROP))) return { do: 'tweak', wish: t, drop: p, ...saying('Taking that out', 'Took it out') };
  // "Put it in British English", "say it in simpler words": what is left is a choice and nothing else, so it is no place.
  const put = /^(?:(?:put|write|say|get|set|have) (?:it|this|that|them|the (?:text|whole thing|rest)) (?:all )?(?:back )?|(?:go )?back )(?=(?:in|into|at|to) )(.+)$/i.exec(core), asks = put && manner.read(put[1].replace(/^(?:into|to) /i, 'in '));
  if (put && ((asks && (asks.step || Object.keys(asks.choice || {}).length) && !asks.left && !asks.hold && !asks.off && !asks.sentences) || new RegExp(`^(?:in|into|to) ${TONGUE}$`, 'i').test(put[1]))) return followUp(put[1].replace(/^(?:into|to) /i, 'in ')) || tweaked(t, put[1]);
  if (/^make (?:the|its) (?:spelling|words) /i.test(core)) {
    const f = followUp(core.replace(/^make (?:the|its) (spelling|words) (.+)$/i, 'use $2 $1'));
    if (f?.dialectOnly) return f;
  }
  if (!core || ELSEWHERE.test(core.replace(/\b(?:read|send)\b.*$/i, (x) => (/^say |^mention /i.test(core) ? '' : x))) || NO_TEXT.test(core)) return null;
  const only = manner.read(core); // "in British English" by itself is no translation
  if (only?.choice?.dialect && !only.left && !only.hold && !only.off && !only.step && !only.sentences && Object.keys(only.choice).length === 1) return tweaked(t, core);
  const whole = understand(t);
  if (whole) return whole.do === 'change' && !(whole.swap && AWAY.test(whole.swap[0])) ? { ...whole, do: 'tweak' } : null;
  const swap = /^(?:change|replace|swap|make) (?!(?:it|this|that)\b)(.{1,50}?) (?:to|with|for|by|into) (.{1,50})$/i.exec(core);
  if (swap && !AWAY.test(swap[1])) return { do: 'tweak', wish: t, swap: [unquoted(swap[1]), unquoted(swap[2])], demands: { free: true }, ...saying(`Changing it to ${unquoted(swap[2])}`, `It says ${unquoted(swap[2])} now`) };
  const m = TWEAK.exec(core) || MORE_TWEAKS.exec(core) || freely(core) || freely(t);
  if (!m) return tweaked(t, core);
  const same = /^(?:the )?same .*?(?:in|to) (.+)$/i.exec(core);
  if (same && new RegExp(`^${TONGUE}$`, 'i').test(same[1])) return followUp(`in ${same[1]}`);
  const wants = demands(t), kept = ways.stays(t), { left: _, ...how } = ways.mannerOf(t);
  if (kept.length) wants.keep = kept;
  if (wants.size || wants.than) delete how.choice?.length;
  if (how.choice && !Object.keys(how.choice).length) delete how.choice;
  if (how.choice?.dialect && !how.step && Object.keys(how.choice).length === 1) return finished({ do: 'tweak', wish: t }, t);
  const tongue = new RegExp(`^(?:in|to|into) ${TONGUE}`, 'i').exec(core);
  if (tongue && !(how.choice?.level || how.choice?.tone)) return { do: 'tweak', wish: t, ...how, to: language(tongue[1]), demands: demands(t, { to: language(tongue[1]) }), ...saying(`Translating it to ${language(tongue[1])}`, `It’s in ${language(tongue[1])} now`) };
  return { do: 'tweak', wish: t, ...how, demands: wants, ...(LISTS.test(core) && !wants.flat ? { shape: true } : {}), ...(new RegExp(`^(?:${ADJS}|${SIZE})$`, 'i').test(core) ? make(core) : saying('Changing it', 'Changed it')) };
}

// --- while the card with a text is up, or he is reading one ------------------------------------------
const CARD = [
  ['close', /^(?:close|hide|dismiss|get rid of|remove|take away) (?:it|this|that|the card|this card|the text|your card)$/i],
  ['copy', /^copy (?:it|this|that|the (?:text|card|answer|result|new (?:text|version)))(?: (?:to (?:my |the )?clipboard|for me))?$/i],
  ['replace', /^(?:replace(?: (?:it|this|that|the text|mine|my text|the old one|the original))?(?: with (?:it|that|this|yours|the new one))?|use (?:it|that|this|this one|that one|yours)|(?:put|paste) (?:it|that|this)(?: in| there| in there| back)?)$/i],
];
const onCard = (text) => CARD.find(([, r]) => r.test(bare(text)))?.[0] || null;

const READING = [
  ['pause', /^(?:pause(?: (?:it|that|this|(?:the )?reading|there|for a (?:moment|second|sec|minute)))?|stop there|wait a (?:moment|second|sec|minute)|one (?:moment|second|sec)|hang on|hold on(?: a (?:moment|second|sec|minute))?|just a (?:moment|second|sec|minute))$/i],
  ['stop', /^(?:(?:stop|quit|end) (?:reading|speaking)(?: (?:it|that|this))?(?: (?:to me|out loud|aloud))?|(?:that's|that is|that'll be) (?:enough|all|plenty)|enough(?: (?:of that|now))?|i've heard enough|no more)$/i],
  ['on', /^(?:go on|go ahead|continue|carry on|keep going|keep reading|read on|resume|unpause|play|continue (?:the )?reading|carry on reading|go on reading|resume reading|read (?:the rest|further|more))(?: (?:reading|please|then|now|from there|where you (?:were|left off|stopped)))*$/i],
  ['faster', /^(?:(?:read |go |speak |talk |a (?:bit|little) |much |even |can you |make it )*(?:faster|quicker|more quickly)|speed (?:it )?up(?: a (?:bit|little))?|(?:that's |this is |you're )?(?:reading )?(?:a bit |way |much )?too slow(?:ly)?|hurry up(?: a bit)?)$/i],
  ['slower', /^(?:(?:read |go |speak |talk |a (?:bit|little) |much |even |make it )*(?:slower|more slowly)|slow (?:it )?down(?: a (?:bit|little))?|not so (?:fast|quick(?:ly)?)|(?:that's |this is |you're )?(?:reading )?(?:a bit |way |much )?too (?:fast|quick(?:ly)?))$/i],
  ['normal', /^(?:(?:read |go |back )*(?:at |to )?(?:the )?(?:normal|usual|regular|original) (?:speed|pace)(?: again)?|(?:read |go )?normally(?: again)?)$/i],
  ['last paragraph', /^(?:(?:go )?back (?:a|one|to the (?:last|previous)) paragraph|(?:the )?(?:last|previous) paragraph(?: again)?|(?:read|repeat|say) (?:the last|the previous|this|that) paragraph(?: again| once more)?)$/i],
  ['next paragraph', /^(?:(?:skip|jump)(?: (?:over|to))? (?:this|the|that|the next|one|a)? ?(?:whole )?(?:paragraph|section)|(?:go to |on to |jump to )?(?:the )?next (?:paragraph|section))$/i],
  ['earlier', /^(?:(?:go |jump |skip )?back(?:wards)? (?:a|one|1) (?:sentence|line|bit|little)|(?:go )?back(?: (?:a (?:bit|little)|one|to the (?:last|previous) (?:sentence|line)))?|(?:the )?previous(?: (?:sentence|line|one|bit))?|(?:the )?(?:sentence|bit|one) before(?: that)?|rewind(?: a (?:bit|little|sentence))?)$/i],
  ['back', /^(?:(?:(?:sorry|wait|what|hm+|huh|pardon)[,?! ]+)*(?:(?:say|read|repeat) (?:that|this|the last (?:bit|part|sentence|line|one))(?: (?:bit|part|sentence|line))?(?: (?:again|once more|one more time))?|repeat|what was that(?: again)?|what did you (?:just )?(?:say|read)|again|once more|one more time|come again|i (?:missed|didn't (?:hear|catch|get)) that)|pardon(?: me)?)$/i],
  ['start', /^(?:(?:start|read (?:it|this|that)?|go|begin) ?(?:again )?(?:over|(?:back )?(?:from|to) the (?:beginning|start|top))(?: again)?|from the (?:beginning|start|top)|start again|read it again|back to the (?:beginning|start|top))$/i],
  ['skip', /^(?:skip(?: (?:this|that|it|ahead|on|over (?:this|that|it)|this (?:bit|part|sentence|line)|a (?:bit|sentence|line)))?|next(?: (?:one|part|bit|sentence|line))?|(?:go|jump) (?:further|forward|ahead)(?: a (?:bit|sentence))?)$/i],
];
const onReading = (text) => READING.find(([, r]) => r.test(bare(text)))?.[0] || null;

module.exports = { understand, followUp, onCard, onReading, language, bare, saysHow };
