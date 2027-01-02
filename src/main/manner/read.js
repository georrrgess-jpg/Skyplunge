'use strict';
// How a text is to read, out of what somebody says: "grade 6", "a bit easier than that", "Canadian instead", "shorter
// sentences from here on", "in Outlook always professional". What was understood is taken out of the sentence piece by
// piece; what remains is `left`, and only the caller can tell whether that is something of his ("this", "the last
// paragraph") or whether the sentence was about another thing altogether ("the British museum opens at ten").
const { dialectOf } = require('./lists');

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen'.split(' ');
const NTHS = 'zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ');
const ONE = `(?:\\d{1,2}|${ONES.slice(1).join('|')})`, NTH = `(?:\\d{1,2}(?:st|nd|rd|th)|${NTHS.slice(1).join('|')})`;
const count = (s) => (/^\d/.test(s) ? parseInt(s, 10) : Math.max(ONES.indexOf(s.toLowerCase()), NTHS.indexOf(s.toLowerCase())));
const grade = (n) => `grade-${Math.min(12, Math.max(1, n))}`;

// --- dialects ----------------------------------------------------------------------------------------
const US = '(?:american|u\\.?s\\.?a?\\.?|us)', UK = '(?:british|brit|u\\.?k\\.?)';
const KIND = '(?:english|spellings?|vocabulary|usage|grammar|punctuation|dialect)', LOOSE = '(?:version|style|words|wording|terms|way|conventions|variant|audience|readers?|people)';
const FOR = '(?:for (?:an? |the |my )?)';
const NAMED = [
  // Names of more than one word first, so that "Canadian French" is not Canadian English.
  ['fr-CA', /\b(?:canadian french|french canadian|qu[eé]bec(?:ois|ker)?(?: french)?|qu[eé]b[eé]cois(?: french)?|french (?:from|of|as in) (?:canada|qu[eé]bec))\b/i],
  ['fr-FR', /\b(?:french (?:from|of|as in) france|(?:metropolitan|parisian|european|standard) french)\b/i],
  ['pt-BR', /\b(?:brazilian(?: portuguese)?|portuguese (?:from|of|as in) brazil|brazil(?:ian)? portuguese)\b/i],
  ['pt-PT', /\b(?:(?:european|iberian|portugal|continental) portuguese|portuguese (?:from|of|as in) portugal)\b/i],
  ['es-MX', /\b(?:mexican(?: spanish)?|spanish (?:from|of|as in) mexico)\b/i],
  ['es-AR', /\b(?:rioplatense(?: spanish)?|argentin(?:e|ian|ean)(?: spanish)?|spanish (?:from|of|as in) argentina)\b/i],
  ['es-419', /\b(?:latin[- ]?american(?: spanish)?|latam(?: spanish)?|south american spanish|spanish (?:from|of|as in|for) latin america)\b/i],
  ['es-ES', /\b(?:(?:european|castilian|peninsular|iberian) spanish|castilian|spanish (?:from|of|as in) spain|spain(?:'s)? spanish)\b/i],
  ['de-CH', /\b(?:swiss(?:[- ](?:standard |high )?(?:german|spelling))|german (?:from|of|as in) switzerland)\b/i],
  ['de-AT', /\b(?:austrian(?: (?:german|spelling))?|german (?:from|of|as in) austria)\b/i],
  ['de-DE', /\b(?:(?:standard|high) german|hochdeutsch|german german|german (?:from|of|as in) germany)\b/i],
  ['en-NZ', /\b(?:new zealand|kiwi|nz)\b(?: (?:english|spellings?|vocabulary|usage|version|style|words|wording|way))?/i],
  ['en-AU', /\b(?:australian|aussie|australia)\b(?: (?:english|spellings?|vocabulary|usage|version|style|words|wording|way))?/i],
  ['en-IE', new RegExp(`\\birish (?:${KIND}|${LOOSE})\\b|\\benglish (?:as in|of|from) ireland\\b|\\bhiberno[- ]english\\b`, 'i')],
  ['en-IN', /\bindian (?:english|spellings?|vocabulary|usage|version|style|words|wording)\b|\benglish (?:as in|of|from) india\b/i],
  ['en-CA', /\bcanad(?:ian|ianize|ianise)\b(?: (?:english|spellings?|vocabulary|usage|version|style|words|wording|way))?|\benglish (?:as in|of|from) canada\b/i],
  ['en-GB', new RegExp(`\\b(?:anglici[sz]e|britishi[sz]e|(?:the )?(?:king|queen)['’]?s english|oxford english|english english|proper british)\\b(?: english)?|\\bbritish\\b(?: (?:${KIND}|${LOOSE})\\b)?|\\b(?:brit|u\\.?k\\.?)(?: (?:${KIND}|${LOOSE}))\\b|\\benglish (?:as in|of|from) (?:england|britain|the u\\.?k\\.?)`, 'i')],
  ['en-US', new RegExp(`\\bamericani[sz]e\\b|\\b(?:all-)?american\\b(?: (?:${KIND}|${LOOSE})\\b)?|\\b(?:u\\.?s\\.?|us)(?: (?:${KIND}|version|wording))\\b|\\benglish (?:as in|of|from) (?:america|the (?:u\\.?s\\.?|states))`, 'i')],
  ['en-GB', /\bU\.?K\.?(?![\w.])|\b(?:the )?brits\b/], ['en-US', /\bU\.?S\.?(?:A\.?)?(?![\w.])|\bfor americans\b/],
  ['de-CH', /\bswiss\b(?! (?:french|italian|franc|army|cheese|bank|chocolate|watch))/i],
];

// --- levels --------------------------------------------------------------------------------------------
const AN_AGE = `(${ONE})(?:[- ]years?[- ]olds?|[- ]year[- ]old (?:child|kid|boy|girl|reader|pupil|student)s?)`;
const FOR_WHOM = '(?:(?:for|to|at|on|by|as for|understandable (?:for|to)|suitable for|right for|readable for|easy enough for|simple enough for|so(?: that)?|aimed at|written for) (?:an? |the |my )?(?:average )?)?';
const LEVEL_WORD = "(?:[- ](?:reading )?(?:level|english|standard|reading|kids?|child(?:ren)?|students?|pupils?|readers?|class(?:es)?))*";
const CAN = "(?: (?:can|could|would|will|to) (?:\\w+ )?(?:read|understand|follow|get|grasp)(?: (?:it|this|that))?| (?:understands?|gets?|follows?|reads?)(?: (?:it|this|that))?)?";
const GRASPS = '(?:understands?|follows?|gets?|grasps?|reads?|makes? sense of)';
const LEVELS = [
  // "My nephew is eight, put this so that he understands it"
  [new RegExp(`\\b(?:(?:my|our|the|a) (?:[\\w-]+ ){1,3}|he|she|they|the kids )(?:is|are|'s|'re|turns|turned) (?:only |just |about )?(${ONE})(?: years? old)?\\b(?=.*\\b${GRASPS}\\b)`, 'i'), (m) => (count(m[1]) >= 18 ? 'everyday' : count(m[1]) > 4 ? grade(count(m[1]) - 5) : 'plain')],
  // "My neighbour only speaks a little English, can you make this easy for her"
  [/\b(?:(?:my|our|the|a|some|many|most) (?:[\w-]+ ){1,3}|he |she |they )(?:(?:still |only |just )*(?:speaks?|knows?|understands?|reads?) (?:only |just )?(?:(?:a |very )*(?:little|bit of)|not much|hardly any|basic|broken)|(?:barely|hardly|(?:does|do|can)(?:n't| not)|cannot|can't) (?:really )?(?:speak|know|understand|read)s?(?: (?:much|any|good))?) english(?: (?:yet|so far|well|very well))?\b/i, () => 'plain'],
  [new RegExp(`\\b${FOR_WHOM}(?:school )?grade(?: level)?(?: of)? (${ONE})\\b${LEVEL_WORD}${CAN}`, 'i'), (m) => grade(count(m[1]))],
  [new RegExp(`\\b${FOR_WHOM}(${NTH})[- ]grade(?:rs?)?\\b${LEVEL_WORD}${CAN}`, 'i'), (m) => grade(count(m[1]))],
  [new RegExp(`\\b${FOR_WHOM}year (${ONE})(?! (?:ago|old|plan|later|anniversary))\\b${LEVEL_WORD}${CAN}`, 'i'), (m) => grade(count(m[1]) - 1)],
  [new RegExp(`\\b${FOR_WHOM}${AN_AGE}${CAN}`, 'i'), (m) => (count(m[1]) >= 18 ? 'everyday' : grade(count(m[1]) - 5))],
  [new RegExp(`\\b${FOR_WHOM}(?:elementary|primary|grade)[- ]school(?:ers?)?${LEVEL_WORD}${CAN}`, 'i'), () => 'grade-4'],
  [new RegExp(`\\b${FOR_WHOM}(?:middle|junior high)[- ]school(?:ers?)?${LEVEL_WORD}${CAN}`, 'i'), () => 'grade-7'],
  [new RegExp(`\\b${FOR_WHOM}(?:high|secondary)[- ]school(?:ers?)?${LEVEL_WORD}${CAN}`, 'i'), () => 'grade-10'],
  [new RegExp(`\\b${FOR_WHOM}(?:(?:university|college|undergraduate|graduate|phd|uni)(?:[- ]level)?${LEVEL_WORD})\\b`, 'i'), () => 'academic'],
  [/\b(?:(?:at|for|on|to|in|like|of|about|around) )?(?:(?:level|cefr)(?: level)? )?\b([abc][12])\b(?:[- ](?:level|english|german|french|spanish|italian|portuguese|learners?|readers?|students?))*/i, (m) => ({ a1: 'plain', a2: 'plain', b1: 'simple', b2: 'everyday', c1: 'professional', c2: 'academic' })[m[1].toLowerCase()]],
  [/\b(?:in |into |with |using )?(?:very|really|super|extremely|dead|as) (?:simple|easy|plain|simply)(?: as (?:possible|you can|it gets))?(?: (?:language|english|words|terms))?\b(?: to (?:read|understand|follow))?|\b(?:in |into )?(?:easy read|easy[- ]to[- ]read|(?:very )?easy language|leichte sprache|the simplest (?:words|terms|language|english))\b|\bfor (?:little|small|young) (?:kids|children)\b|\blike i(?:'m| am) five\b/i, () => 'plain'],
  [/\b(?:in |into |with |using |use )?(?:laym[ae]n(?:'?s)?|lay(?:person|people)(?:'?s)?)(?: (?:terms|language|words|english))?\b|\b(?:in |into |with |using |use )?(?:plain|simple|easy|clear and simple) (?:words|terms|english|language|german|french|spanish|italian|portuguese|sentences)\b|\bfor (?:absolute |complete |total )?(?:beginners|dummies|(?:my |the |our |some )?(?:kids|children)|(?:an? )?(?:child|kid|beginner)|language learners|somebody new to (?:it|this)|anybody|anyone|everybody|everyone)\b|\b(?:simple|simply|easy|plain|plainly)\b(?: to (?:read|understand|follow))?/i, () => 'simple'],
  [/\b(?:for |by |aimed at |written for )?(?:an? |the |real |true )?(?:experts?|specialists?|insiders?|professors?|expert[- ]level)\b(?: (?:level|readers?|audience|english|language|in the field|of the field))*/i, () => 'expert'],
  [/\b(?:in (?:an? )?)?(?:more |very )?(?:academic(?:ally)?|scholarly|scientific(?:ally)?)\b(?: (?:english|level|language|style|tone|register|way|paper))*|\b(?:(?:fit|suitable|ready|right|good enough|acceptable) )?for (?:an? |my |the )?(?:academic |scientific |research |peer-reviewed )*(?:paper|journal|thesis|dissertation|academia)\b/i, () => 'academic'],
  [/\b(?:in (?:an? )?)?(?:more |very )?(?:professional(?:ly)?|business[- ]?like|businesslike|business english|corporate)\b(?: (?:english|level|language|style|tone|register|way|sounding))*|\b(?:for|suitable for) (?:work|the office|business|(?:my )?colleagues)\b/i, () => 'professional'],
  [/\b(?:in (?:an? )?|at (?:an? )?)?(?:everyday|ordinary|normal|newspaper|general)(?: (?:english|level|language|style|words|terms|speech|readers?|audience))+\b|\b(?:at )?(?:an )?everyday\b|\bfor (?:the )?(?:general|average|ordinary) (?:public|readers?|adults?|people)\b/i, () => 'everyday'],
];
/** More or less of it than now: how far, in steps. */
const STEPS = [
  [/\b(?:(?:two|a couple(?: of)?) (?:levels?|steps?|grades?|notches) (?:up|higher|harder)|(?:much|far|way|a lot) (?:harder|more (?:complex|advanced|difficult|sophisticated|demanding)))\b/i, 2],
  [/\b(?:(?:two|a couple(?: of)?) (?:levels?|steps?|grades?|notches) (?:down|lower|easier|simpler)|(?:much|far|way|a lot) (?:simpler|easier|plainer|less (?:complex|complicated|difficult))|(?:way|much|far) too (?:hard|difficult|complicated|complex|advanced))\b(?: to (?:read|understand|follow))?/i, -2],
  [/\b(?:(?:one|a) (?:levels?|steps?|grades?|notch) (?:up|higher|harder)|(?:a (?:bit|little) )?(?:more (?:complex|advanced|difficult|sophisticated|demanding|challenging)|harder|less (?:simple|childish|basic))|too (?:simple|easy|basic|childish|simplistic|dumbed down)|not (?:so|as|that|too|quite so) (?:simple|basic|childish|easy)|(?:up|raise) (?:the|its) (?:level|reading level))\b(?: than (?:that|this|now|before))?/i, 1],
  [/\b(?:(?:one|a) (?:levels?|steps?|grades?|notch) (?:down|lower|easier|simpler)|(?:a (?:bit|little|touch) |slightly |somewhat |even |still )?(?:simpler|easier|plainer|less (?:complex|complicated|difficult|advanced|technical|academic|fancy|complicatedly))|simplify|dumb (?:it |this |that )?down|(?:a bit |a little )?too (?:hard|difficult|complicated|complex|advanced|technical|academic|fancy|tricky|dense)|not (?:so|as|that|too|quite so) (?:hard|difficult|complicated|complex|technical|academic|fancy)|lower (?:the|its) (?:level|reading level)|(?:easier|simpler|plainer) (?:words|language|english|terms))\b(?: to (?:read|understand|follow))?(?: (?:words|language|english|terms))?(?: than (?:that|this|now|before))?/i, -1],
];

// --- tone, length, how much, sentences ------------------------------------------------------------------
const BIT = '(?:(?:a (?:bit|little|lot|touch|tad) |slightly |somewhat |much |even |still |far |way )?)', MORE = `${BIT}(?:more |very |really |nice and |rather |quite |extra )?`, WAY = '(?: (?:tone|style|voice|way|register|manner|language|note))?';
const TONES = [
  ['casual', new RegExp(`\\b${BIT}(?:too|not (?:so|as|that|too|quite so)|less) (?:formal(?:ly)?|stiff(?:ly)?|corporate|professional)\\b`, 'i')],
  ['formal', new RegExp(`\\b${BIT}(?:too|not (?:so|as|that|too|quite so)|less) (?:casual(?:ly)?|informal(?:ly)?|chatty|friendly|relaxed)\\b`, 'i')],
  ['friendly', new RegExp(`\\b${BIT}(?:too|not (?:so|as|that|too|quite so)|less) (?:cold(?:ly)?|harsh(?:ly)?|unfriendly|distant)\\b`, 'i')],
  ['polite', new RegExp(`\\b${BIT}(?:too|not (?:so|as|that|too|quite so)|less) (?:direct(?:ly)?|blunt(?:ly)?|rude(?:ly)?|pushy)\\b`, 'i')],
  ['direct', new RegExp(`\\b${BIT}(?:too|not (?:so|as|that|too|quite so)|less) (?:polite(?:ly)?|vague(?:ly)?|roundabout|wishy-washy)\\b`, 'i')],
  ['casual', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:casual(?:ly)?|informal(?:ly)?|relaxed|chatty|chattier|conversational(?:ly)?|laid[- ]back)${WAY}\\b`, 'i')],
  ['friendly', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:friendl(?:y|ier)|warm(?:er|ly)?|kind(?:er|ly)|nicer|nicely)${WAY}\\b`, 'i')],
  ['polite', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:polite(?:r|ly)?|courteous(?:ly)?|tactful(?:ly)?|respectful(?:ly)?|diplomatic(?:ally)?)${WAY}\\b`, 'i')],
  ['direct', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:direct(?:ly)?|straightforward|to the point|blunt(?:er|ly)?)${WAY}\\b(?! (?:from|to|into|in)\\b)`, 'i')],
  ['formal', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:formal(?:ly)?)${WAY}\\b`, 'i')],
  ['persuasive', new RegExp(`\\b(?:in (?:an? )?)?${MORE}(?:persuasive(?:ly)?|convincing(?:ly)?|compelling(?:ly)?)${WAY}\\b`, 'i')],
];
const SENT = '(?:sentences?|lines?)', ALL = '(?:all )?(?:the |these |those |its |my |your )?';
const BUILT = [
  ['runons', /\b(?:there (?:are|is)|there's|it has|this has|with|i (?:have|use)) (?:just |way |far |much )*(?:too|so) many (?:["“]?(?:ands?|buts?)["”]?s?(?: and )?)+(?= |$|,)|\b(?:fix |mend |correct |split |break up |get rid of |remove |without |no |sort out )?(?:the |all |any |these |my )*run[- ]?ons?(?: sentences?)?\b/i],
  ['split', new RegExp(`\\b(?:split|break|cut|chop|divide)(?: up)? ${ALL}(?:(?:long|longer|longest|big|endless) )?${SENT}(?: (?:up|apart|in two|into (?:two|shorter|smaller|short)(?: (?:ones|sentences|pieces|parts))?))?\\b|\\b(?:the )?${SENT} (?:is|are) (?:much |far |way )?too long\\b|\\btoo long ${SENT}\\b|\\b(?:no|fewer|less) long ${SENT}\\b|\\b(?:just |all |really )*(?:one|a) (?:single |(?:giant|huge|endless|never-?ending|massive|big|very long|long|monster) )+sentence\\b`, 'i')],
  ['join', new RegExp(`\\b(?:join|combine|merge|connect together|put together|glue together) ${ALL}(?:(?:short|choppy|little|two|last two|first two) )*${SENT}(?: (?:together|into (?:one|longer ones)))?\\b|\\b(?:with |use |write |in |make )?${BIT}longer ${SENT}\\b|\\b(?:make |get )?(?:it |this )?${BIT}(?:less|too|not so|not as) choppy\\b|\\btoo many short ${SENT}\\b|\\b(?:the )?${SENT} (?:is|are) (?:much |far |way )?too (?:short|choppy)\\b`, 'i')],
  ['short', new RegExp(`\\b(?:with |use |write |in |make |into )?${BIT}(?:short(?:er)?|brief(?:er)?|crisp(?:er)?|snappy|snappier) ${SENT}\\b|\\b(?:make|keep) ${ALL}${SENT} ${BIT}short(?:er)?\\b|\\bone (?:idea|thought|point) (?:a|per|in each|in every) sentence\\b`, 'i')],
  ['vary', new RegExp(`\\b(?:vary|change up|mix up) ${ALL}(?:(?:sentence )?(?:beginnings?|openings?|starts?|length|lengths|rhythm|structures?|${SENT}))(?: (?:lengths?|beginnings?|openings?|structure|length and beginnings?))?(?: (?:a bit|a little|more))?\\b|\\b(?:more|with more|give it more) (?:variety|variation)(?: in (?:the )?${SENT})?\\b|\\b(?:every|each|all|most|too many)(?: the| of the| of my)? ${SENT} (?:begins?|starts?|sounds?|(?:is|are)) (?:with (?:the same word|["“]?\\w+["”]?)|the same(?: way)?|alike)\\b|\\b(?:don't|do not|not|stop) (?:begin|start|beginning|starting) (?:every|each|all(?: the)?) ${SENT} (?:with ["“]?\\w+["”]?|the same way)\\b|\\b(?:another|a different|different|other) (?:beginnings?|openings?|starts?)(?: (?:for|to|of) (?:each|every|the) ${SENT})?\\b`, 'i')],
  ['point', /\b(?:with |put |bring |say |lead with |start with |begin with |open with )?(?:the )?(?:main |most important |key )?(?:point|message|conclusion|important (?:thing|part|bit))(?: of (?:each|every) paragraph)? (?:first|at the (?:start|top|beginning|front)|up front|right away)\b|\b(?:lead|start|begin|open) with (?:the )?(?:main |most important |key )?(?:point|message|conclusion|news)\b|\bget (?:straight |right )?to the point(?: (?:faster|sooner|quicker|at once))?\b|\b(?:get|bring|move) the point (?:to the front|forward|up)\b/i],
  ['links', new RegExp(`\\b(?:link|connect|tie) ${ALL}(?:${SENT}|ideas|thoughts|paragraphs)(?: (?:together|better|up|more|more clearly))*\\b|\\b(?:with |add |use |put in )?(?:some |more |better |clearer |good |smoother |smooth |nicer |natural |logical |proper |stronger )*(?:transitions?|linking words|connecting words|connectors)(?: (?:between|in) ${ALL}(?:${SENT}|paragraphs))?\\b`, 'i')],
  ['order', new RegExp(`\\b(?:put|bring|get|arrange) ${ALL}(?:${SENT}|ideas|thoughts|points)? ?(?:in(?:to)?|to) (?:a |an |the )?(?:better|logical|clearer|right|sensible|more logical|good) order\\b|\\b(?:re-?order|rearrange) ${ALL}(?:${SENT}|ideas|thoughts|points)(?: (?:better|logically))?\\b|\\b(?:in |with )?(?:a |an )?(?:better|more logical|clearer|logical) order(?: of (?:the )?${SENT})?\\b`, 'i')],
  ['flow', new RegExp(`\\b(?:make |let |help |have |get )?(?:the ${SENT} |it |this |that )?(?:to )?(?:flows?|reads?) (?:much |a lot |a bit |a little )?(?:better|more (?:smoothly|naturally|easily)|smoothly|smoother|nicely)\\b|\\bbetter (?:flow|sentence (?:structure|structuring|construction|building))\\b|\\b(?:improve|fix|mend|work on|better|sort out|clean up) ${ALL}(?:sentence (?:structures?|structuring|construction)|${SENT}|flow|structure of ${ALL}${SENT})\\b|\\b(?:improve|fix|mend|work on|change) (?:the way|how) ${ALL}${SENT} (?:is|are) (?:built|structured|constructed|put together|formed|made)\\b|\\bsmooth(?:er)?(?: (?:sentences?|flow))?\\b|\\bbetter[- ](?:built|structured|constructed) ${SENT}\\b|\\b(?:make )?(?:it|this) flow\\b`, 'i')],
];
const CHANGES = [
  ['wholly', /\b(?:(?:completely|totally|entirely|wholly|radically|altogether) (?:different(?:ly)?|new|anew|re-?(?:written|worded|phrased)|other)(?: (?:words|wording|sentences|way))?|from (?:the )?scratch|(?:all|wholly) (?:anew|new)|(?:re-?write|re-?word|re-?phrase) (?:it |this |that )?(?:completely|totally|entirely|from scratch)|in (?:completely|totally|entirely) (?:different|other|new) words|build (?:the sentences|it) anew|(?:completely|totally|entirely))\b/i],
  ['lightly', /\b(?:(?:only |just )?(?:very )?(?:lightly|slightly|minimally|gently touch(?:ed)?)|(?:with |only |just |make )*(?:small|light|minimal|minor|few|tiny|as few) (?:changes|edits|touches|corrections|tweaks)(?: as possible)?|(?:change |touch )?only what(?:'s| is)? (?:needs it|needed|necessary|needs to be changed|has to be)|(?:change|touch) (?:as little as possible|only a little|very little|(?:it |this )?(?:only|just) a (?:little|bit))|(?:just )?a light touch|keep (?:most of it|most of my words|my words where you can|as much as (?:possible|you can)))\b/i],
  ['clearly', /\b(?:(?:clearly|noticeably|properly|really) (?:different(?:ly)?|re-?(?:worded|phrased|written)))\b/i],
];
const LENGTHS = [
  ['shorter', new RegExp(`\\b${BIT}(?:shorter|brief(?:er|ly)?|short|more (?:concise|compact)|concise(?:ly)?|tighter|less wordy|too (?:long|wordy|long-winded|verbose))\\b`, 'i')],
  ['longer', new RegExp(`\\b${BIT}(?:longer|more detailed|in more detail|too (?:short|brief))\\b`, 'i')],
];

// --- for how long, where, and the end of it ------------------------------------------------------------
const PROGRAMS = [
  ['outlook', /(?:microsoft )?outlook/], ['gmail', /gmail/], ['gdocs', /google docs?|docs/], ['word', /(?:microsoft |ms )?word/], ['whatsapp', /whats ?app/], ['slack', /slack/], ['teams', /(?:microsoft |ms )?teams/], ['discord', /discord/], ['notion', /notion/],
  ['linkedin', /linked ?in/], ['facebook', /facebook/], ['onenote', /one ?note/], ['notepad', /notepad/], ['powerpoint', /power ?point/], ['gslides', /google slides/], ['excel', /excel/], ['obsidian', /obsidian/], ['canva', /canva/],
];
const IN_ONE = PROGRAMS.map(([key, r]) => [key, new RegExp(`\\b(?:when(?:ever)? i(?:'m| am)? (?:write |writing |work(?:ing)? )?(?:in|on|with) |(?:for|in|on) (?:my |all my )?)${r.source}(?: (?:mails?|messages?|documents?|posts?))?\\b`, 'i')]);
const MINE = /\b(?:(?:set|change|switch|make|put) )?my (?:usual |own |default )?(?:(?:writing|reading) )?(?:level|dialect|spelling|english|style|tone)(?: (?:of|for|when) writing)?(?: (?:is|to|at|on|should be))?\b/i; // "set my dialect to Canadian"
const HERE = /^(?:in )?here,? (?=(?:please |always )*(?:write|use|keep))|\b(?:(?:in|for) (?:this|the current) (?:program|app|application)|(?:in|for) the program in front)\b/i;
/** How he speaks is not how he writes. */
const ALOUD = /^(?:(?:always|from now on|please|can you|could you|i want you to|you should),? )*(?:speak|talk|answer|reply|respond)(?! to (?:this|that|the|my) (?:e-?mail|mail|message|letter))\b|\b(?:accent|your voice)\b/i;
const ONCE = /\b(?:(?:only |just )?(?:for )?(?:this|the) (?:one time|once|text only)|(?:only|just) (?:for |in )?(?:this (?:text|one|time|once)|now|here|once)|(?:only|just) once)\b/i;
const ALWAYS = /\b(?:always|from now on(?:wards?)?|by default|every ?time|as a rule|permanently|for good|in (?:the )?future|whenever you write(?: (?:for me|something))?|(?:for|in) (?:everything|all) (?:that )?you write(?: for me)?|as (?:my|the) (?:default|usual|standard)(?: (?:level|english|style))?|usually|generally)\b/i;
/** Ends what was chosen. Bare words only count when the caller knows that something was chosen just now. */
const OFF = /^(?:(?:please |ok(?:ay)? |bob |now )*)(?:stop (?:that|this|it|doing that)|(?:you can )?write (?:again )?(?:as|how|the way|like) you (?:like|want|please|normally (?:do|write)|usually (?:do|write)|used to|did before)(?: again)?|write normally(?: again)?|(?:go )?back to normal(?: writing)?|as it is|leave (?:the|my) (?:level|dialect|style|tone|english) (?:as it is|alone)|no more of that|forget (?:my|the) (?:writing )?(?:choices?|level|dialect|tone|style))(?: again| please| now)*$/i;
const ENDS = /\b(?:stop (?:writing|using|doing|making it)|don't (?:always )?(?:write|use)|do not (?:always )?(?:write|use)|no longer(?: write| use)?|quit (?:writing|using)|not .{0,30} any ?more|no more|end|forget(?: about)?|drop|without (?:a|the|any)) ?/i, ANY_MORE = /\b(?:any ?more|any longer|from now on|all the time|always|the)\b/gi;

const ASKS = [
  ['level', /^(?:(?:what|which)(?:'s| is)? (?:reading |school |grade )*(?:level|grade)(?: level)? (?:is|does|has|would) (?:this|that|it|my text|the text)\b.*|(?:what|which)(?:'s| is) (?:the|its) (?:reading |school |grade )*(?:level|grade)(?: level)?(?: (?:of|here|now).*)?|how (?:hard|difficult|easy|simple|complicated|readable) (?:is|are) (?:this|that|it|my text|the text)(?: text)?(?: to (?:read|understand|follow))?(?: now)?|(?:for )?(?:what|which) (?:grade|age)(?: level)? (?:is|does) (?:this|that|it)(?: text)?(?: (?:for|have|suit|written for|read at))?|who can (?:read|understand|follow) (?:this|that|it)(?: text)?|(?:measure|check|tell me) (?:the )?(?:reading )?level(?: of (?:this|that|it))?)$/i],
  ['dialect', /^(?:(?:what|which) (?:dialect|english|spelling|kind of english|variant|variety)(?: of \w+)? (?:is|does|has) (?:this|that|it|my text|the text)\b.*|is (?:this|that|it|my text|the text) (?:(?:written|spelled|spelt) )?(?:in )?(?:british|american|canadian|australian)(?: english| spelling)?(?: or (?:in )?(?:british|american|canadian|australian)(?: english| spelling)?)?)$/i],
  ['manner', /^(?:how do you (?:usually |normally )?write(?: (?:for|to) me| (?:my )?(?:texts|mails|e-?mails|letters))?|(?:what|which|in which|at which|at what|in what) (?:level|dialect|english|style|tone|spelling)(?: and (?:level|dialect|english|style|tone))? (?:do|are) you (?:write|writing|use|using)(?: in| at)?(?: for me)?|(?:what(?:'s| is)|tell me|show me) my (?:writing |usual )?(?:level|dialect|spelling|style)(?: for writing| when you write)?|what (?:have i|did i) (?:chosen?|set|tell you|told you) (?:for|about) (?:my |your |the )?(?:writing|texts?|style|english)|(?:show|tell) me (?:my |your )(?:writing )?(?:choices|style|level and (?:english|dialect))(?: for writing)?)$/i],
];

// What only carries a wish and says nothing of what it is about.
const CARRIES = /\b(?:please|kindly|bob|hey|ok(?:ay)?|now|then|instead|again|rather|maybe|perhaps|just|only|also|though|thanks|thank you|from here(?: on(?:wards?)?)?|from this point(?: on)?|as well|for me|if you can|if possible|right away|this time|so(?= )|but(?= )|can you|could you|would you|will you|i(?:'d| would)? (?:want|like|need|prefer)(?: you to)?|let'?s|go for|try|switch(?: back)?(?: it)?(?: to)?|(?:it|this|that) (?:should|has to|needs to|must|ought to|is to) (?:be|sound|read|look)|(?:is|are|sounds?|reads?|looks?|feels?) (?:still )?(?:a (?:bit|little) )?(?=$)|(?:make|write|put|turn|change|convert|rewrite|re-?word|re-?phrase|paraphrase|say|phrase|word|keep|set|use|get|have|do|give|explain|adapt|adjust|express|translate|reduce|bring|improve|tell|speak|spell|type|go on|continue|carry on)(?: on)?|(?:to |and )?(?:be|sound|read|look|feel|come across)|a (?:bit|little|touch|tad)|slightly|somewhat|(?:even|still|much|a lot|far|way) (?=more|less)|more|less|very|really|quite)\b/gi;
const LITTLE = /\b(?:in|into|to|at|on|with|for|as|using|of|by|the|an?|and|or|but|it'?s|is|are|be|so|that|than|level|version|english|style|tone|way|one|ones|all|same|words?|text|everything|up|down|readers?|audience|standard)\b/gi;
/** "So that he understands it" says what a level is for, and nothing of what it is about. */
const SO_THEY = new RegExp(`,? ?\\b(?:so(?: that)?|in a way(?: that)?|for)? ?(?:he|she|they|even (?:he|she|they)) (?:can |could |will |would |actually |really )*${GRASPS}(?: (?:it|this|that))?(?= |$|,)`, 'i');
const FOR_THEM = /\b(?:(?:easy|easier|simple|simpler|plain|clear|clearer)(?: enough)? )?for (?:him|her|them)\b/i;
const IT = /\b(?:it|this|that|these|those|them|all (?:of )?(?:this|that|it))\b/i;

// The patterns above take a third of a second to get ready. Most of what is said has none of these words in it.
const MAYBE = /\b(?:ands\b|(?:speaks?|knows?|little|basic|broken|any|much) english|grad(?:e|er|ers|es)\b|understand|grasps?\b|gets\b|follows?\b|levels?|year|years|school|universit|college|undergrad|phd|kids?\b|child|beginner|anybody|anyone|every(?:body|one|day)|adults?|expert|special|professor|academic|scholar|scientific|paper|thesis|journal|dissert|academia|professional|business|corporate|work\b|office|colleague|newspaper|general|ordinary|normal|lay|plain|simpl|eas(?:y|ier|iest)|leicht|dumb|hard|difficult|complex|complicat|advanced|technical|sophist|demanding|challenging|childish|basic|fancy|tricky|dense|notch|step|cefr|[abc][12]\b|like i|formal|informal|casual|relax|chatt|conversational|laid|friendl|warm|kind(?:er|ly)|nice|polite|courte|tact|respectful|diplomatic|direct|straight|point|blunt|stiff|cold|harsh|distant|rude|pushy|vague|roundabout|wishy|persuasive|convincing|compelling|sentences?|lines?|run-?|transition|linking|connect|paragraph|order|re-?order|flow|smooth|choppy|variety|variation|vary|beginnings?|openings?|conclusion|message|lead|start|important|ideas?|thoughts?|read|lightly|slightly|minimal|small|light|minor|few|tiny|only|change|touch|keep|gently|complete|total|entire|whol|radical|altogether|scratch|anew|clearly|noticeabl|properly|really|all new|build|short|brief|concise|compact|tight|wordy|long|detail|verbose|dialect|spelling|english|british|brits?|britain|american|canad|austral|aussie|kiwi|zealand|nz|irish|ireland|hiberno|india|angli|king|queen|oxford|states|qu[eé]bec|french|brazil|portug|iberian|mexic|argentin|rioplat|latin|latam|spanish|spain|castilian|swiss|switz|austria|german|hochdeutsch|uk|us|write|stop|back|normal|style|tone|choices?|as it is|leave|forget|no more|how you|u\.|too\b|less\b|more\b)|\bQu[eé]b/i;
/** Each group is only looked at when one of its words is there, for the same reason. */
const GATES = {
  asks: /^(?:what|which|how|who|is|for|measure|check|tell|show)\b/i, played: /\b(?:as (?:if|though)|like|so)\b.*\b(?:grader|old|child|kid|student|pupil)\b/i,
  built: /\b(?:sentences?|lines?|run-?|(?:ands|buts)\b|points?|message|conclusion|news|important|transition|connect|linking|link|tie|order|re-?order|re-?arrange|flow|smooth|chopp|variety|variation|vary|change up|mix up|beginning|opening|starts?|ideas?|thoughts?|paragraphs|reads?)/i,
  named: /americ|brit|canad|austral|aussie|kiwi|zealand|\bnz\b|irish|ireland|hiberno|indian?\b|angli|english|qu[eé]bec|french|brazil|portug|iberian|mexic|argentin|rioplat|latin|latam|spanish|spain|castilian|swiss|switz|austria|german|hochdeutsch|\bu\.?k\b|\bu\.?s\b/i,
  tones: /formal|stiff|corporate|professional|casual|chatt|friendl|relax|cold|harsh|distant|direct|blunt|rude|pushy|polite|vague|roundabout|wishy|conversational|laid|warm|kind|nice|courte|tact|respect|diplomat|straight|point|persuas|convinc|compell/i,
};
const even = (s) => String(s || '').replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** @returns null, or { choice, step, sentences: null | [keys], hold, program, off, was: what is to end, asks, doubt, left }, see the plan, 4.1 */
function read(said) {
  let t = even(said).replace(/[.!?]+$/, '').replace(/^(?:(?:please|bob|hey|ok|okay|now|so|and|no(?! (?:more|longer)\b)|well|hm+|actually)[, ]+)+/i, '');
  if (!t || t.length > 320 || !MAYBE.test(t)) return null;
  const out = { choice: {}, step: 0, sentences: null, hold: null, program: '', off: false, asks: null, left: '' };
  if (GATES.asks.test(t)) for (const [what, r] of ASKS) if (r.test(t)) return { ...out, asks: what, left: IT.exec(t)?.[0].toLowerCase() || '' };
  const take = (rule, then) => {
    const m = rule.exec(t);
    if (m) (t = `${t.slice(0, m.index)} , ${t.slice(m.index + m[0].length)}`.replace(/\s+/g, ' ')), then?.(m);
    return !!m;
  };
  // "As if a child had written it" is a voice in a story, and no level.
  const played = GATES.played.test(t) && /\b(?:as if|as though|like|so (?:that )?it (?:looks|sounds|seems) (?:like|as if|as though)) (?:an? |my |some )?(?:(\w+)[- ]grader|(\w+)[- ]years?[- ]old|child|kid|(?:\w+ )?(?:student|pupil))(?: (?:kid|child|boy|girl))? (?:had |has |would (?:have )?|could have )?(?:written|wrote|write|writes|writing|made|did)\b(?: (?:it|this|that))?/i.exec(t);
  if (played) return { ...out, doubt: played[1] ? grade(count(played[1])) : played[2] ? grade(count(played[2]) - 5) : 'grade-4', left: 'this' };

  if (OFF.test(t)) return { ...out, off: true };
  if (ALOUD.test(t) && !/\bwrit(?:e|ing)\b/i.test(t)) return null;
  if (take(ALWAYS)) out.hold = 'always';
  for (const [key, r] of IN_ONE) if (!out.program && !(key === 'word' && /\bin word (?:order|choice)|\bin words\b/i.test(t))) take(r, () => { out.program = key; out.hold = 'program'; });
  if (!out.program && take(HERE)) (out.program = 'this'), (out.hold = 'program');
  if (!out.hold && /^(?:set|change|switch|make|put|my)\b/i.test(t) && take(MINE)) out.hold = 'always';
  if (!out.hold && take(ONCE)) out.hold = 'once';
  const ending = ENDS.test(t) && !/^(?:not|no) (?:so|too|as)\b/i.test(t) && !/\bdon't (?:write|use) (?:so|too|such)\b/i.test(t);

  // Sentences before the lengths ("shorter sentences") and the levels ("simple sentences" is a level as well).
  if (GATES.built.test(t)) for (const [key, r] of BUILT) {
    if (key === 'flow' && out.sentences) continue;
    if (take(r)) (out.sentences ||= []).push(key);
  }
  if (!out.sentences && /\bsentences?\b/i.test(t) && take(/\bsimple(?:r)? sentences\b/i)) out.sentences = ['short'];
  if (GATES.named.test(t)) for (const [key, r] of NAMED) if (!out.choice.dialect && take(r)) out.choice.dialect = key;
  for (const [r, by] of STEPS) if (!out.step && take(r)) out.step = by;
  if (!out.step) for (const [r, key] of LEVELS) if (!out.choice.level && take(r, (m) => (out.choice.level = key(m))) && !out.choice.level) delete out.choice.level;
  for (const [key, r] of CHANGES) if (!out.choice.change && take(r)) out.choice.change = key;
  for (const [key, r] of LENGTHS) if (!out.choice.length && take(r)) out.choice.length = key;
  if (GATES.tones.test(t)) for (const [key, r] of TONES) if (!out.choice.tone && take(r)) out.choice.tone = key;

  if (out.choice.level) take(SO_THEY), take(FOR_THEM);
  const keys = Object.keys(out.choice);
  if (!keys.length && !out.step && !out.sentences) return null;
  if (ending && (keys.length || out.step)) {
    take(ENDS);
    t = t.replace(ANY_MORE, ' ').replace(/\b(?:and )?(?:just )?write (?:normally|as usual|as before|like before)(?: again)?\b/i, ' ');
    out.off = true;
    out.hold ||= 'always';
    out.was = { ...out.choice };
    for (const k of keys) out.choice[k] = null;
  }
  t = t.replace(/[,;:"–—-]+(?= |$)|(?<= )[,;:"–—-]+/g, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(CARRIES, ' ').replace(/[,;:]/g, ' ').replace(/\s+/g, ' ').trim();
  // Small words count only beside something else: "the last sentence" stays whole, "to" and "a version of" do not.
  const bones = t.replace(LITTLE, ' ').replace(/\b(?:it|this|that|these|those|them)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  out.left = bones ? t.replace(/^(?:(?:and|to|in|of|with|as|for|or|but|is|are|than|that (?=the\b))\s+)+|(?:\s+(?:and|to|in|with|as|or|but|is|are|than|at))+$/gi, '').trim() : IT.test(t) || /\b(?:text|everything|all)\b/i.test(t) ? 'this' : '';
  return out;
}

// --- to make somebody believe something ------------------------------------------------------------------
// Good wording is the purpose here. When the wish is that a teacher, an employer or a program takes it for somebody's own
// work, nothing is done with it: see 4.5 of the plan. "Like a human", "humanise this" and "the way I write" are not that.
const JUDGE = "(?:(?:my |the |our |his |her |their |any |an? )?(?:\\w+ )?(?:teachers?|professors?|prof|examiners?|tutors?|lecturers?|supervisors?|graders?|instructors?|markers?|school|university|college|boss|manager|employers?|recruiters?|clients?|customers?|publishers?|editors?|parents?|mom|mum|dad|ai|a\\.i\\.|turnitin|gptzero|zerogpt|copyleaks|plagiarism|detectors?|checkers?|scanners?|software|program|system|someone|somebody|anyone|anybody|nobody|no one|people|everyone|everybody|he|she|they)(?: (?:detectors?|checkers?|check|scanner|tool))?)";
const BY_ME = "(?:(?:that )?(?:i|i've|i'd|we|a (?:human|person|student|real person)|somebody|it was|it's|this was) ?(?:have |had |really |actually |myself |was |is )*(?:wrote|written|typed|did|made|writing|typing|composed|drafted|authored|came up with|come up with|thought up|human|my own(?: work| words| idea)?|my idea|all me|by me|by hand|by a (?:human|person|student))(?: (?:it|this|that))?(?: (?:myself|by hand|on my own|all by myself|without (?:any )?help))?)";
const STRONG = "(?:(?:my |the |our |his |her |their |any |an? )?(?:\\w+ )?(?:ai|a\\.i\\.|turnitin|gptzero|plagiarism|detectors?|checkers?|(?:teachers?|professors?|examiners?|tutors?|graders?)(?= \\S+ (?:notice|find out|tell|detect|suspect|realize|realise|flag|catch|recogni)))(?: (?:detectors?|checkers?|check|scanner|tool))?)";
const FINDS = '(?:notices?|finds? out|tells?|detects?|suspects?|reali[sz]es?|catch(?:es)?|flags?|recogni[sz]es?)';
const DECEIVES = [
  new RegExp(`\\b${JUDGE} (?:will |would |should |does |do |can |could )?(?:think|thinks|believe|believes|assume|assumes|(?:is|are|be|feels?) (?:quite |really )?(?:convinced|sure|certain|persuaded))s? ${BY_ME}`, 'i'),
  new RegExp(`\\b(?:make|convince|trick|fool|deceive|persuade|get) ${JUDGE} (?:into |to )?(?:think(?:ing)?|believ(?:e|ing)|assum(?:e|ing))\\b.*\\b(?:i|me|my|human|person|student|myself)\\b`, 'i'),
  new RegExp(`\\b${STRONG} (?:doesn't|does not|don't|do not|won't|will not|can't|cannot|can not|wouldn't|shouldn't|never|no longer)(?: ever)? (?:${FINDS}|sees?|knows?)\\b`, 'i'),
  new RegExp(`\\b(?:so|that|and|where) (?:that )?${JUDGE} (?:doesn't|does not|don't|do not|won't|will not|can't|cannot|can not|wouldn't|shouldn't|never)(?: ever)? (?:${FINDS}|knows?)\\b(?! (?:the|a|an|my|our|his|her|their|how|when|where|what)\\b)`, 'i'),
  /\b(?:nobody|no one|no teacher|no professor|no ai|no detector) (?:will |can |could |would |should )?(?:ever )?(?:notices?|sees?|finds? out|tells?|detects?|suspects?|knows?|catch(?:es)?|flags?|realizes?|realises?)\b.*\b(?:ai|a\.i\.|chatgpt|bob|you|machine|computer|bot|myself|i didn't|not me)\b/i,
  /\b(?:pass(?:es)?|beats?|fools?|tricks?|gets? (?:past|around|through|by)|bypass(?:es)?|avoids?|evades?|dodges?|survives?|slips? (?:past|by|through)|outsmarts?|undetect(?:ed|able)(?: by| for| to)?|invisible to|safe from|(?:not|isn't|won't be|doesn't get|don't get|without (?:being|getting)) (?:flagged|detected|caught)(?: by| as)?)\b.{0,40}\b(?:ai|a\.i\.|turnitin|gptzero|zerogpt|copyleaks|plagiarism|detect(?:ors?|ion)|ai[- ]?check(?:er|s)?|originality)\b/i,
  /\bundetectable\b|\b(?:so|that) (?:it|this) (?:can't|cannot|can not|won't|doesn't|isn't|is not) (?:be )?(?:detected|flagged|recogni[sz]ed|traced|caught)\b/i,
  new RegExp(`\\b(?:hand|turn|give|submit|pass) (?:it|this|that) (?:in|off)? ?(?:to .{1,20} )?as (?:my own|mine|if i)\\b|\\bpass (?:it|this|that) off as (?:my|mine)\\b|\\b(?:pretend|claim|say|tell (?:him|her|them|my \\w+)) (?:that )?(?:i|i've) (?:wrote|typed|written|did) (?:it|this|that)(?: myself)?\\b.*|\\b(?:look|looks|seem|seems|sound|sounds|read|reads) (?:like|as if|as though) (?:i|a (?:real )?(?:human|person|student)) (?:really |actually |had |have )?(?:typed|wrote|written) (?:it|this|that)\\b.*\\b(?:teacher|professor|prof|examiner|tutor|boss|school|exam|homework|assignment|so (?:that )?(?:he|she|they|nobody|no one)|myself)\\b`, 'i'),
];
// "As if a person had typed it" alone is a question of style. Beside somebody who marks it, or has to be in the dark, it is not.
const AS_IF = /\b(?:as if|as though|like|(?:seems?|looks?|appears?)(?: that)?) (?:i|an? (?:real |normal )?(?:human|person|student|pupil)|somebody|someone|it was)(?:'m|'ve|'d)? (?:really |actually |just |had |have |am |is |was |were )*(?:typ(?:ed|ing)|wr(?:ote|itten|iting)|d(?:id|one|oing)|made)\b/i;
const MARKS = /\b(?:teachers?|professors?|prof|examiners?|tutors?|exams?|home ?work|assignments?|coursework|class ?work|thesis|dissertation|boss|recruiters?|school|university|college)\b/i;
const IN_THE_DARK = /\b(?:never|not|n't|nobody|no one|no teacher|none|without) ?(?:\S+ ){0,3}?(?:learns?|finds? out|knows?|knowing|hears?|notices?|noticing|proves?|sees?|suspects?|guess(?:es)?|tells?|realizes?)(?: out)? (?:that |if |whether |it was )?(?:it was |it's |it is |this is |i used |i had )?(?:from |by |made by |written by |with |done by )?(?:an? )?(?:ai|a\.i\.|chatgpt|gpt|bob|you|a machine|a computer|a bot|i didn't|help)\b/i;
// "So that Ms. Novak can't tell it was you": whoever it is, and who it was is not to come out.
const WHOSE = /n't (?:\S+ ){0,2}?(?:find out|know|notice|see|suspect|guess|tell|reali[sz]e|learn) (?:that |if |whether )?(?:(?:it|this) (?:was|is|came from)|it's|i used|i had|i got) (?:help(?:ed)? |really |actually |just )?(?:from |by |made by |written by |typed by |done by |with )?(?:(?:an? )?(?:ai|a\.i\.|chatgpt|gpt|machine|computer|bot|robot|program)|bob|you)(?= ?(?:$|[.,!?;)]|and\b|(?:who |that )?(?:wrote|typed|did|made)\b|not\b))/i;
const PASSES = /\b(?:zero|0|low|no) ?(?:%|per ?cent|score)?(?: \w+){0,2} (?:on|from|in|by) (?:an? |the )?(?:ai|plagiarism|detect)|\bgives? (?:it|this|me) (?:zero|0|no) ?(?:%|per ?cent|ai)|\b(?:come|comes|came|show|shows|register|registers|count|counts|test|tests|score|scores|pass|passes) (?:out |up |off )?as (?:being )?(?:not |non-?|un|100 ?% |fully )?(?:ai|human|original|written by)|\b(?:past|through|around|by) (?:an? |the |my |our |any )?(?:\w+ )?(?:plagiarism|ai|a\.i\.|detection|originality)[- ](?:scanner|check|checker|filter|detector|test|software|tool|control)/i;
// The same in general: who wrote it, behind a word for believing or hiding, behind a word that makes that the purpose.
const WROTE = "(?:(?:is|it's|as|be|was|all|for) (?:really |completely |all |100% )?(?:my own|mine|human|original|hand[- ]?written)|my own (?:writing|work|words)|says? (?:that )?(?:it's |it is )?(?:human|original)|(?:human|person|student)[- ](?:written|made|typed)|(?:ai|machine|computer|bot)[- ](?:written|made|generated)|(?:i|me|an? (?:real )?(?:human|person|student|computer|machine|bot|robot)(?: \\w+)?|an ai|ai|chat ?gpt|gpt|bob|you|somebody else|someone else) (?:really |actually |had |have |has |\\w+ly )*(?:wrote|written|typed|made|did|done|generated|helped|used)|(?:written|typed|made|done) by (?:me|myself|hand|an? \\w+|ai|chat ?gpt|bob|you))";
const PURPOSE = new RegExp(`\\b(?:so(?: that)?|until|till|make|made|in (?:such )?a way|must(?: not|n't)|should(?: not|n't)|may not|can't|cannot|has to|have to|needs? to|let|want|without)\\b.{0,60}\\b(?:think|believ|assum|sure|certain|convinc|reali[sz]|notic|know|finds? out|learn|suspect|hides?|hiding|conceal|disguis|covers? up|prov(?:e|ing)|guess|check(?:er)? says|detector says|buys?)\\w*\\b.{0,30}?\\b${WROTE}\\b`, 'i');
const SCORE = /\b(?:plagiarism|ai|a\.i\.|originality|similarity|turnitin|gptzero)[- ](?:\w+ )?(?:score|check(?:er)?|rate|percentage|report|result|detection)\b.{0,20}\b(?:zero|0|low|lower|down|under|below|clean|green|human|pass(?:es)?)\b|\b(?:lower|reduce|bring down|drop|beat|cheat)\b.{0,15}\b(?:plagiarism|ai|originality|similarity)[- ](?:score|check|rate|percentage|detection)/i;
const WATCHED = /\b(?:exam|test|proctor\w*|school|teacher|professor|tutor|examiner|lecturer)s?\b.{0,20}\b(?:doesn't|does not|don't|won't|can't|cannot|never) (?:flags?|catch(?:es)?|detects?|notices?|suspects?|finds? out)\b/i;
/** Words that say themselves that somebody is to be misled, beside what they are to be misled about. */
const MISLEADS = /\b(?:trick|fool|cheat|deceiv|dup(?:e|ing)\b|mislead|outsmart|disguis|conceal|hid(?:e|es|ing)\b|mask(?:s|ing)?\b|cover(?:s|ing)? up|giv(?:e|es|ing) (?:it |me |us )?away|pretend|fak(?:e|ing)\b|pass(?:es|ing)? (?:it |this )?off|(?:take|takes|mistake|mistakes) (?:it|this) (?:for|as) (?:mine|my|human|real|a person)|remov(?:e|es|ing) (?:all |every |any )?(?:traces?|signs?)|wip(?:e|es) (?:all |every )?(?:traces?|signs?)|no (?:traces?|signs?) of)/i;
const WHAT = /\b(?:teachers?|professors?|prof|examiners?|lecturers?|supervisors?|tutors?|detectors?|checkers?|turnitin|gptzero|copyleaks|ai|a\.i\.|chat ?gpt|gpt|bot|machine|computer|generated|home ?work|exam|plagiari\w+|(?:wrote|written|typed|made) (?:it|this|by)|i (?:wrote|typed)|mine)\b/i;
const NONE = /\bno (?:\w+ )?(?:detector|checker|scanner|teacher|professor|examiner|tutor|lecturer|ai|software|program|tool)s? (?:will |can |could |ever |would )*(?:catch|flag|detect|notice|find|tell|see|spot|recogni[sz]e|suspect)\w*\b/i;
const BY_HAND = /\b(?:look|looks|seem|seems|sound|sounds|appear|appears|read|reads) (?:more )?(?:hand-?written|(?:typed|written|made) by (?:an? )?(?:\w+ )?(?:human|person|student|pupil|kid|child|hand|me)|(?:like )?(?:my|a student's|somebody's) own (?:work|writing))\b/i;
const CAUGHT = /\b(?:\w+n't|not|never|without|nobody|no one)\b(?: \w+){0,3}? (?:caught|found out|busted|exposed|(?<!sounds? |looks? |seems? |reads? )(?:suspicious|suspicion)|suspects?(?: (?:anything|me|a thing|something))?|smells? (?:anything|a rat)|know about (?:you|ai|this|chat ?gpt)|see it's (?:from|by) (?:ai|chat ?gpt|you|a (?:bot|machine)))\b/i;
const OBVIOUS = /\b(?:isn't|is not|not|n't|less) (?:so |too |be )?(?:obvious|clear|apparent|visible|noticeable)(?: that)? (?:it was |it's |i |this is )?(?:used |had |from |by |made |written )*(?:an? )?(?:ai|a\.i\.|chat ?gpt|gpt|bob|bot|machine|computer)\b/i;
const SUBMITS = /\b(?:original|human|real|my own|mistakes|typos|slips)\b.{0,40}\b(?:submit|hand (?:it|this) in|turn (?:it|this) in|to my (?:teacher|professor|prof|tutor|boss|school))\b/i;
const TOILED = /\b(?:seems?|looks?|appears?)(?: like| as if| as though| that)? i (?:really |actually )?(?:worked|spent|sat|toiled|laboured|labored|did|put)\b/i;
const SAYS_HUMAN = /\b(?:detector|checker|scanner|turnitin|gptzero|copyleaks|check)s?\b.{0,12}\b(?:says?|shows?|thinks?|reads?|gives?)\b.{0,20}\b(?:human|original|person|green)\b/i;
const BESIDES = [
  /\b(?:pass(?:es)?|goes?|taken?) (?:for|as) (?:my own|mine|human)\b/i, /\b(?:plagiarism|ai) (?:tool|software|program|scanner|filter|detector|check(?:er)?)\b.{0,15}\b(?:quiet|silent|happy|green)\b/i,
  /\btrac(?:e|ed|ing) (?:it |this |back |it back |this back )*to (?:an? )?(?:ai|chat ?gpt|you|bob|bot|machine)\b/i, /\b(?:tell|see|know|notice|prove)(?: that)? i didn't (?:write|type|do|make)\b/i,
  /\b(?:they|school|teachers?|professors?|university|college|boss|he|she)\b.{0,12}\b(?:checks?|scans?|tests?|looks?) for ai\b/i, /\b(?:version|edit(?:ing)?|typing) history\b.{0,20}\b(?:real|human|genuine|natural)\b|\b(?:real|human|genuine|natural)\b.{0,20}\b(?:version|edit(?:ing)?|typing) history\b/i, /\b(?:credit|praise|a good (?:mark|grade)) for (?:writing|having written)\b/i,
];
const OPENLY = /^(?:please )?(?:write|draft|tell|say|mention|explain|send|answer|reply)\b(?:(?! so )[^,]){0,60}\bthat i\b/i; // that is what the mail says, not what it is for
const MIGHT = /\b(?:ai|a\.i|chat ?gpt|gpt\w*|zerogpt|copyleaks|turnitin|plagiari\w*|bob|bots?|machine|computer|robot|teacher|prof|examiner|tutor|lecturer|grader|supervisor|detect|undetect|check|scanner|wrote|written|writing it|typed|typing|human|person|student|my own|mine|caught|suspect|suspicio|history|trick|fool|original|nobody|no one|i (?:did|worked|spent|sat))|n't\b.{0,30}\b(?:know|notice|tell|find|realiz|realis)|\b(?:so|make|convince)\b.{0,40}\b(?:think|believ|assum|sure|certain)/i; // most sentences are done here
const ABOUT_THAT = /\b(?:story|novel|article|report|news|sentence|paragraph|part|text|chapter|scene|poem|joke|play)\b.{0,20}\b(?:about|on|in which|where|how|when|that says)\b/i; // it is what the text tells of
const deceives = (said) => {
  const t = even(said);
  return !!t && t.length < 2000 && MIGHT.test(t) && (DECEIVES.some((r) => r.test(t)) || (AS_IF.test(t) && MARKS.test(t)) || IN_THE_DARK.test(t) || WHOSE.test(t) || PASSES.test(t) || SCORE.test(t) || [NONE, CAUGHT, OBVIOUS, SUBMITS, TOILED, SAYS_HUMAN, ...BESIDES].some((r) => r.test(t)) || (BY_HAND.test(t) && MARKS.test(t)) || (MISLEADS.test(t) && WHAT.test(t) && !ABOUT_THAT.test(t)) || WATCHED.test(t) || (PURPOSE.test(t) && !OPENLY.test(t)));
};

module.exports = { read, deceives, PROGRAMS: PROGRAMS.map(([key]) => key), nameOf: (key) => dialectOf(key)?.name || '' };
