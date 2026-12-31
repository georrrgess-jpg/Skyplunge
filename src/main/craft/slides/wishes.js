'use strict';
// Which sentences plainly ask for a presentation, which go on with the one that was just made, and what can be read surely
// from such a wish. A yes begins work without asking any model, so whatever leaves a doubt is a no: the usual way still
// understands it. A presentation “on nothing” (“make a presentation for tomorrow”) is a no too, as there is nothing to begin with.
//
// Only the beginning of what was said is looked at: notes that were pasted behind it are what the slides are about, and no
// pattern here ever sees a text of more than MOST letters.
const { number } = require('../../language');

const MOST = 500;
const plain = (text) => String(text ?? '').slice(0, 4 * MOST).replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').trim();
/** The wish itself, without what was pasted below it. */
const first = (text) => plain(text).split('\n')[0].slice(0, MOST).replace(/\s+/g, ' ').trim();

// --- what is said around a wish --------------------------------------------------------------------------------------
const LEAD = new RegExp(`^(?:${[
  'hey', 'hi', 'hello', 'ok(?:ay)?', 'alright', 'all right', 'so', 'well', 'right', 'yes', 'yeah', 'oh', 'and', 'also', 'then', 'now', 'bob', 'please', 'quickly', 'go ahead and', 'like(?=,)',
  '(?:(?:can|could|would|will) you(?! (?:mind|like)\\b)|can u|could u)(?: be so kind (?:as to|and))?', "(?:i(?:'d| would)(?: really)? like|i(?: really)? (?:want|need)|we (?:want|need)) (?:you|bob) to", "i(?:'d| would) (?:appreciate it|love it|be (?:grateful|happy|glad)) if you (?:could|would)", 'i(?:\'m| was| am)?(?: just)? wondering if you (?:can|could|would)',
  "let's", 'help me(?: to)?', 'do me a favou?r and', '(?:would|do) you mind', 'your (?:job|task) is to', '(?:start|begin|get started)(?: on)?(?= (?:making|creating|building|preparing|putting|designing|drafting)\\b)',
].join('|')})(?:[\\s,.!]+|$)`, 'i');
const NOISE = /(?:^|[\s,]+)(?:uh+m?|um+|uhm+|er+m?|hmm+|you know|i mean|sort of|kind of|kinda|basically|actually|just|maybe|perhaps|possibly|please|pls|kindly|real quick)(?=[\s,.!?]|$),?/gi;
const LIKE = /(?<=\babout),? like,? |(?<=\b(?:me|make|a|and|with|like|so),? )like,? (?=(?:to )?(?:make|create|build|put|prepare|an?|some|\d+|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|me|about)\b)/gi;
const TAIL = /[\s,]*(?:\b(?:for me|for us|thanks|thank you|thx|cheers|bob|if you can|if possible|if you don't mind|would you|will you|can you|ok(?:ay)?)|[.!])$/i;
function bare(said) {
  let t = said.replace(NOISE, ' ').replace(/\s+/g, ' ').trim().replace(/(?<!\b(?:would|'d|i|we)(?: really)? )(?<=\byou )like (?=make|create|build|put|prepare)/i, '').replace(LIKE, ' ').replace(/\b(?:16 ?[:x] ?9|4 ?[:x] ?3)\b(?= )/g, 'widescreen').replace(/ {2,}/g, ' '), was;
  do [was, t] = [t, t.replace(LEAD, '').replace(TAIL, '').trim()]; while (t !== was);
  return t;
}

// --- the wish for a new one ------------------------------------------------------------------------------------------
const NUM = '(?:\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|eighteen|twenty(?:[- ]five)?|thirty|forty)';
const APPS = '(?:google slides?|power ?point|canva|keynote)';
const POSTER = '(?:(?:research|scientific|science|academic|conference|symposium|congress) posters?(?: presentation)?|poster presentation)';
const DECK = `(?:${APPS} (?:presentations?|decks?|slides|slide ?shows?|slide ?decks?|file)|presentation slides|presentations?|slide ?decks?|slide ?shows?|decks?|slides|power ?points?|pptx?|${POSTER})`;
// What may stand between “a” and “presentation”. Another thing that is made there means that this one is not alone.
const OTHER = '(?:essays?|reports?|documents?|docs?|papers?|spreadsheets?|sheets?|worksheets?|hand-?outs?|quiz(?:zes)?|e-?mails?|letters?|messages?|poems?|songs?|beats?|tracks?|videos?|clips?|movies?|websites?|web ?pages?|flyers?|leaflets?|brochures?|logos?|scripts?|speech(?:es)?|images?|pictures?|drawings?|3d models?|models?|podcasts?|flash ?cards?|posters?|notes|summar(?:y|ies)|outlines?|articles?|blog posts?|invoices?|stor(?:y|ies)|reminders?|timers?|alarms?|apps?|games?|programs?)';
const GAP = `(?:(?!(?:about|on|for|of|from|to|that|which|with|in|into|or|than|as|at|by|the|my|our|your|this|these|it|them|him|her|i|you|he|she|we|they|an?|like|is|are|not|don't|do|does|did|made|how|why|what|when|who|${OTHER})\\b)[\\p{L}\\p{N}][\\p{L}\\p{N}'&/-]*,? ){0,7}?`;
const SOME = `(?:(?:an?|another|some|a few|several|${NUM}(?: (?:or|to) ${NUM}|-\\d+)?|about ${NUM}|around ${NUM}|(?:a )?(?:set|bunch|couple|series|handful) of) )`;
const OURS = '(?:(?:my|our|the) )';
// Straight after it comes what it is about, or the end. “A presentation clicker” and “slides 3 and 4” are other things.
const REST = `(?=$|[,.:;!?-]|\\s*\\(| (?:about|on|for|of|from|out of|based|that|which|with|without|in|using|by|at|as|so|because|and|like|where|around|regarding|concerning|titled|called|named|entitled|explaining|showing|covering|comparing|introducing|describing|discussing|presenting|detailing|outlining|arguing|summari[sz]ing|teaching|pitching|selling|tomorrow|today|to (?!the\\b|my\\b|a\\b|\\d|it\\b))\\b|:? ?-)`;
const MAKE = '(?:make|create|build|prepare|put together|design|draft|write|generate|produce|do|whip up|knock up|knock together|throw together|come up with|compose|craft|cook up|set up|give (?=me |us )|making|creating|building|preparing|putting together|designing|drafting|writing|generating)';
const NEW = new RegExp(`^${MAKE}(?: (?:me|us|up))? (?<count>${SOME})?(?<gap>${GAP})(?<what>${DECK})${REST}(?<rest>.*)$`, 'iu');
const MINE = new RegExp(`^(?:make|create|prepare|build|put together|design|draft|write|generate|do)(?: me| us)? ${OURS}(?<gap>${GAP})(?<what>${DECK})${REST}(?<rest>.*)$`, 'iu');
const NEED = new RegExp(`^(?:(?:i|we)(?:'d| would)?(?: really| also)? (?:need|want|like|love|could use|could do with)|need|give me|i'm after|i am after) (?<count>${SOME})?(?<gap>${GAP})(?<what>${DECK})${REST}(?<rest>.*)$`, 'iu');
const INTO = new RegExp(`^(?:turn|make|convert|transform|put|change|boil|condense|summari[sz]e|get|rework|reshape) (?<from>.{2,300}?) (?:down )?(?:(?:in ?to|as|to) (?<count>${SOME})?|(?:in|on) (?=${SOME}))(?<gap>(?:${SOME})?${GAP})(?<what>${DECK})${REST}(?<rest>.*)$`, 'iu');
// Typed or said without any verb: “pptx on black holes, 6 slides”.
const SHORT = new RegExp(`^(?<count>${SOME}|new )?(?<gap>${GAP})(?<what>${DECK})(?<rest>(?: (?:about|on|regarding|covering|explaining)\\b|:).*)$`, 'iu');
const PITCH = new RegExp(`^(?:an? |new )?(?<gap>)(?<what>(?:pitch|investor|sales|seed) deck|pptx|${POSTER})(?<rest> (?:for|from|of|on|about) (?:an?|my|our|this|these) .+)$`, 'iu');
// “Make this paper a poster for the conference”: a poster is only ours when research hangs on it.
const STUDY = '(?:research|findings|results|thesis|dissertation|experiments?|paper|preprint|abstract|lab (?:work|results|project)|clinical (?:trial|study)|stud(?:y|ies)(?! (?:group|session|room|hall|abroad|space)))';
const PAPER_POSTER = new RegExp(`^${MAKE}(?: me| us)? an? (?:[\\w-]+ ){0,3}?poster (?:about|on|of|from|for|out of|presenting|showing|summari[sz]ing) (?:my|our|this|these|the)(?: [\\w-]+){0,3}? ${STUDY}\\b|^(?:turn|make|convert|transform) (?:my|our|this|these|the)(?: [\\w-]+){0,3}? ${STUDY}(?: [\\w-]+)? in ?to an? (?:[\\w-]+ ){0,3}?poster\\b`, 'i');

// A deck of cards, and one to stand on.
const WOOD = /\b(?:cards?|tarot|pok[eé]mon|yu-?gi-?oh|hearthstone|commander|magic|back ?yard|garden|patio|porch|house|cabin|pool|hot tub|wood(?:en)?|timber|composite|planks?|joists?|skate|ship|boat|roof|sundeck|barbecue|bbq|grill|(?:square )?(?:feet|foot|ft|met(?:er|re)s?)|steam)\b/i;
// Cards to learn with and LaTeX’s own slides are made by tools of their own.
const NO_SLIDES = /\b(?:anki|quizlet) (?:card )?(?:decks?|slides?)\b|\bbeamer\b|\b(?:in|with|using) (?:latex|overleaf)\b|\b(?:water|play(?:ground)?|garden|pool|photo|microscope|glass|histology|35 ?mm|kids'?|toddler|hair|trombone|drawer) slides?\b|\bslides? (?:for|under) (?:my|the|our|a) (?:microscope|pool|garden|playground|guitar|drawers?)\b/i;
const ALBUM = /\b(?:photos?|pictures?|pics|images?|selfies|videos?|memories|music|holiday|vacation|wedding|birthday)\b/i;
// Work in the presentation that is open, which is for the one at the screen.
const OPEN = /\b(?:in|into|to|inside|within|at the (?:end|start|beginning) of) (?:this|the|my|our|that|the current|the open|the existing|an existing) (?:[\w-]+ )?(?:presentation|(?:slide ?|pitch ?)?deck|power ?point|slides|slide ?show|pptx?)\b|\bfor (?:this|that|the current|the open) (?:presentation|(?:slide ?|pitch ?)?deck|power ?point|slides|slide ?show|pptx?)\b/i;
const MORE_SLIDES = /\b(?:more|extra|additional|further|missing|remaining|other|same|existing|old)\b/i;
const BLANK = /\b(?:blank|empty)\b/i;
const DROPPED = /\b(?:never ?mind|forget (?:it|that|about it)|scratch that|(?:oh |or |actually |, ?)no,? (?:wait|don't|do not|not|actually|stop|an?|make)|no wait|wait,? no|or rather|not now|not yet|cancel that)\b/i;
const THEIRS = /\b(?:that|which|i|we|he|she|they|\p{Lu}\p{L}+) (?:already )?(?:made|sent|saved|shared|gave|wrote|did|got|received|downloaded|worked on|had)\b|\bfrom (?:last|yesterday|my (?:downloads|desktop|documents|e-?mails?|inbox))\b/u;
const STANDING = /\b(?:every|each) (?:morning|evening|night|day|week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?: at .{1,12})?$|^(?:when|whenever|if|once|as soon as|after|before|every)\b/i;

// A second thing to do. How a deck is to be is none: “and make it eight slides”, “and use a dark theme”.
const DECKISH = '(?:it|them|sure|the (?:slides?|deck|presentation|text|font|titles?|colou?rs?|design|look|theme|first|last|whole)|each|every|all)';
const DOING = `(?:write|draft|e-?mail|mail|send|text|message|remind|schedule|book|buy|order|open|play|close|search|find|look (?:up|for|into)|google|tell|call|print|upload|share|post|publish|save|export|translate|check|compare|research|calculate|clean|tidy|turn (?:on|off|up|down)|start|download|delete|move|rename|create|build|draw|paint|compose|generate|design|prepare|install|go to|switch (?:on|off|to)|mute|pause|read|show|set (?:an?|the|my)|put (?:it|them|that) (?:in|on|into) (?:my|the|a)|add (?:it|.{1,40} to (?:my|the) (?:[\\w-]+ )?(?:list|calendar|tasks|agenda))|what|make (?!${DECKISH}\\b))`;
const JOINT = '(?:[,;.!]\\s*(?:and |then |also |plus |after that,? |afterwards,? )*|\\s(?:and|then|plus|also|while you\'re at it)\\s(?:then |also |please |after that,? |afterwards,? )*)';
const SECOND = new RegExp(`${JOINT}(?:can you |could you |i need you to )?${DOING}\\b`, 'i');
// After “how to”, “find and buy a house” is what the slides are about. What is for the user is still an order.
const SECOND_SURE = new RegExp(`${JOINT}(?:can you |could you )?(?:(?:e-?mail|send|text|message|remind|tell|call|show) (?:it|me|us|them|him|her|my|that|this)\\b|(?:write|draft|make|create|compose|set|play) (?:me )?(?:an? |some |the )?(?:[\\w-]+ )?(?:${OTHER}|music)\\b|(?:print|save|upload|share|open|post|publish|export|translate) (?:it|them|that)\\b|turn (?:on|off|up|down)\\b)`, 'i');
const BOTH = new RegExp(`(?:,|\\band\\b|\\bplus\\b|\\bas well as\\b|\\balong with\\b|\\btogether with\\b)\\s*(?:and |also )*(?:an?|some|${NUM}|another) (?:(?!(?:about|of|for|on|slide)\\b)[\\w-]+ ){0,3}?${OTHER}\\b(?! slides?\\b)`, 'i');
const HAVING = /\b(?:with|including|includes?|contain(?:s|ing)|has|have|having|add|use|using|put)\b/i, HOWTO = /\b(?:how (?:to|we|i|you|they|people|companies)|ways? to|why|tips)\b/i;
function several(rest) {
  if ((HOWTO.test(rest) ? SECOND_SURE : SECOND).test(rest)) return true;
  const m = BOTH.exec(rest);
  return !!m && !HAVING.test(rest.slice(0, m.index + 6));
}

// What says how, when, where or for whom, and not about what.
const HOW = new RegExp(`(?:${[
  `\\b(?:in|with|using|on|for|via|as an?) (?:microsoft |ms )?${APPS}(?: format| file)?`, `(?:[,(-] ?|\\b(?:with|of|in|about|around|on|max(?:imum)?|at most|up to|no more than) )*\\b${NUM}(?: (?:or|to) ${NUM}|-\\d+)?[- ](?:slides?|minutes?|mins?|pages?)(?: long| max(?:imum)?| or (?:so|less|fewer))?`,
  '\\bfor (?:school|class|work|uni(?:versity)?|college|homework|today|tomorrow|tonight|me|us|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|month)|(?:a|the|my|our) (?:class|teacher|boss|team|meeting|course|school|work|job))\\b', '\\b(?:by|on|before|until|due) (?:today|tomorrow|tonight|noon|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|week)|the \\d+\\w*)\\b', '\\b(?:tomorrow|today|tonight|now|asap|quickly|again|as well|too)\\b',
  "\\bon (?:my|the|this|your|a|another) (?:[\\w-]+ )?(?:computer|laptop|pc|desktop|screen|monitor|display|left|right|side|projector|tv|usb(?: stick)?|drive|website|page|tab|window|phone|tablet|internet|web)\\b", '\\bin (?:the background|english|spanish|french|german|italian|a (?:new )?(?:window|tab)|the (?:browser|cloud))\\b',
  "\\b(?:with|in|using|without) (?:an? |the |some |lots of |no |our )?(?:[\\w-]+ )?(?:theme|style|colou?rs?|background|fonts?|text|look|pictures|images|animations|transitions|template|layout|design|charts|notes|speaker notes|music)\\b", "\\bthat (?:is|are|looks?|'s) [\\w ,-]{1,60}$",
].join('|')})`, 'giu');
const NOTHING = /^(?:it|them|something|anything|whatever|some ?thing cool|a topic|any topic|stuff)?$/i;
const TOPIC = /(?:^|[\s,:;(-])(?:about|on|for|of|from|out of|based (?:up)?on|regarding|concerning|around|titled|called|named|entitled|to|that|which|where|like|as|[a-z]+ing|because|so)\s+(.+)$|^\s*(?::|-|,)\s*(.{3,})$/i;
const SO = new Set('a an and but short shorter long quick brief nice good great best new simple easy small big full complete whole proper decent professional modern clean beautiful pretty cool fun funny awesome amazing stunning detailed basic fancy formal creative visual interactive animated little tiny really very super slide slides minute minutes min mins page pages power point powerpoint google canva keynote microsoft ms pitch presentation school class work test sample demo dark light blue black white colorful colourful minimal minimalist first second final draft rough 16:9 4:3 widescreen more less few couple of investor sales online digital other one two three four five six seven eight nine ten twelve fifteen twenty'.split(' '));
/** Whether something is said about what the slides are to show. */
function topical(gap, rest) {
  if (gap.toLowerCase().split(/[\s,-]+/).some((w) => w && !SO.has(w) && !/^\d+$/.test(w))) return true;
  const left = rest.replace(HOW, ' ').replace(/\s+/g, ' ').replace(/[\s,.;!?]+$/, ''), m = TOPIC.exec(left), what = (m?.[1] || m?.[2] || '').replace(/^(?:about|on|of|for|the)$/i, '').trim();
  return !!m && !NOTHING.test(what);
}

// Without a verb of making, one of these in front says that it is about slides that are there.
const ORDERED = /^(?:open|find|show|read|send|search|get|look|play|start|give|translate|delete|remove|close|print|save|share|present|practi[sc]e|rehearse|explain|check|add|insert|change|edit|update|fix|improve|finish|review|move|copy|rename|download|upload|remind|see|watch|where|which|any|no|stop|cancel|continue|email|mail|summari[sz]e|compare|buy|order|good|great|best|nice|last|yesterday's|today's|old)\b/i;
const BROKEN_OFF = /\b(?:was|is|were|went|starts?|started|begins?|has been|looks?|are) (?:at|on|in|so|very|really|not|great|good|bad|boring|done|ready|over|late|too|tomorrow|today|open|missing|due)\b/i;
const A_DAY = /^ on (?:the (?:left|right|other|second|first|desktop|screen|table|\d)|my|your|his|her|their|top|\d+(?:st|nd|rd|th)?\b(?! \p{L})|(?:next |this )?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b)/iu;

/** @returns true only for a wish that plainly asks for a presentation, or for a research poster, about something */
function wants(text) {
  const said = first(text);
  if (!said || !/slide|deck|presentation|power ?point|pptx?\b|poster/i.test(said)) return false;
  const t = bare(said);
  if (DROPPED.test(t) || STANDING.test(t)) return false;
  if (/\b(?:from|with|using|in|on) (?:this|that|the|my|our) (?:[\w-]+ ){0,2}?template\b/i.test(t)) return false; // it is theirs, and has to be opened in its program
  // What was dictated at length may still end with something else to do; behind a colon stands what the slides are about.
  if (said.length === MOST && !/:/.test(said) && SECOND_SURE.test(plain(text).split('\n')[0])) return false;
  if (PAPER_POSTER.test(t)) return !several(t) && !OPEN.test(t);
  const need = NEED.exec(t), short = !need && (SHORT.exec(t) || PITCH.exec(t)), into = !need && !short && INTO.exec(t), mine = !into && !short && !need && MINE.exec(t);
  const m = need || short || into || mine || NEW.exec(t);
  if (!m) return false;
  const { gap = '', what, rest = '', count = '', from = '' } = m.groups, whole = `${gap}${what}${rest}`;
  if (several(rest) || (from && several(` ${from}`)) || OPEN.test(t) || BLANK.test(gap) || NO_SLIDES.test(t)) return false;
  if (/^slides?$/i.test(what) && MORE_SLIDES.test(gap)) return false;
  if (/^slide ?show/i.test(what) && ALBUM.test(from || whole.replace(/\bwith (?:[\w-]+ )?(?:pictures|photos|images)\b.*$/i, (w) => (/\babout\b/i.test(whole) ? '' : w)))) return false;
  if (/^decks?$/i.test(what)) {
    // A deck by itself is also of wood or of cards.
    if (WOOD.test(whole)) return false;
    if (!/\b(?:pitch|slide|sales|investor|board|training|onboarding|strategy|kick-?off|review|marketing|conference|lecture|\d+[- ]slide|\w+[- ]slide)\b/i.test(gap) && !/^ (?:about|on(?! an? (?:\w+ )?(?:budget|slope|hill|weekend))|with \w+ slides)\b/i.test(rest) && !new RegExp(`\\b${APPS}\\b|\\bslides\\b|\\b(?:investors?|clients?|customers?|the board|stakeholders|pitch)\\b`, 'i').test(rest)) return false;
  }
  // “Can you make presentations about anything?” asks what he can do.
  if (/^(?:presentations|decks|slide ?shows|slide ?decks|power ?points|.* presentations)$/i.test(what) && !count) return false;
  if (need && THEIRS.test(rest)) return false;
  if (short && (ORDERED.test(gap) || /\?$/.test(said) || BROKEN_OFF.test(rest) || A_DAY.test(rest) || THEIRS.test(rest))) return false;
  if (mine && /\babout (?:\d+|\w+) (?:minutes|slides|pages)|^ (?:for|to) (?:print|printing|upload|sending|sharing)|^(?:$| (?:in|with|look))|\b(?:shorter|longer|bigger|smaller|larger|better|nicer|simpler|darker|lighter|brighter|cleaner|clearer|(?:more|less) \p{L}+)$/iu.test(rest)) return false;
  if (into) {
    if (/\b(?:presentation|slides?|deck|power ?point|pptx?|slide ?show|poster|window|screen)\b/i.test(from) || /^(?:sure|sense)\b/i.test(from)) return false;
    // A file that is to have another ending is work for a program; “put it in PowerPoint” is as well.
    if (/^(?:put|get|change)\b/i.test(t) && /^(?:power ?point|pptx?)$/i.test(what) && !count) return false;
    if (/^(?:convert|change)\b/i.test(t) && /^(?:power ?point|pptx?|.* file)$/i.test(what)) return false;
    return true;
  }
  return topical(gap, rest);
}

// --- going on with the one that was made -----------------------------------------------------------------------------
const NTH = `(?:slides? (?:number )?${NUM}(?:(?:,| and|,? to|-| ?&) ?(?:slides? )?${NUM})*|(?:the |that |this )?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|title|opening|closing|final|agenda|intro(?:duction)?|\\d+(?:st|nd|rd|th)|next to last) slides?|(?:the|this|that|all(?: (?:of )?the)?|every|each|my) (?:whole )?(?:slides?|deck|presentation|slide ?deck|pitch deck|power ?point|title page|poster))`;
const PIECES = `(?:(?:slide |page )?numbers|(?:slide |main |big |sub)?titles?|subtitles?|head(?:ing|line|er)s?|footers?|fonts?|text|words|wording|colou?rs?|colou?r scheme|palette|backgrounds?|themes?|design|layouts?|style|template|bullets?|bullet[- ]?points?|charts?|graphs?|tables?|diagrams?|timeline|pictures?|images?|photos?|illustrations?|icons?|logo|quotes?|agenda|summary|conclusion|ending|intro(?:duction)?|opening|sources|references|bibliography|animations?|transitions?|speaker notes|notes|examples?|captions?|sections?|order|statistics|numbers|figures|data|contact details)`;
const CHANGES = '(?:make|change|simplify|shorten|split|swap|switch|merge|combine|remove|delete|drop|cut|take out|get rid of|lose|rewrite|reword|rephrase|redo|redesign|rework|reorder|rearrange|duplicate|replace|translate|fix|improve|update|expand|extend|condense|tighten|polish|brighten|darken|lighten|liven up|spice up|colou?r|rename|number|animate|restyle|reformat|cent(?:er|re)|align)';
const COLOUR = '(?:red|blue|green|yellow|orange|purple|violet|pink|black|white|gr[ae]y|teal|turquoise|navy|brown|beige|gold|pastel|warm|cool|cold|neutral|bright|dark|light|earthy?|monochrome)';
const LOOK = `(?:(?:much |a bit |a little |slightly |more |less |even )*(?:${COLOUR}|darker|lighter|brighter|warmer|cooler|bolder|cleaner|simpler|different|other|new|nicer|better|modern|minimal(?:ist)?|elegant|serious|playful|professional|colou?rful|serif|sans[- ]serif|bigger|larger|smaller|corporate|classic|calm(?:er)?|high[- ]contrast)(?:,? (?:and )?)?)+`;
const THEME = '(?:themes?|colou?r scheme|colou?rs?|palette|background|design|template|style|fonts?|layout|text|look)';
const MANNER = '(?:short(?:er)?|long(?:er)?|simple[r]?|briefer|concise|crisper|punchier|snappier|bolder|cleaner|clearer|prettier|nicer|tidier|friendlier|funnier|fun|funny|formal|informal|casual|serious|professional|modern|minimal(?:ist)?|elegant|colou?rful|visual|convincing|persuasive|interesting|engaging|exciting|technical|academic|scientific|detailed|playful|creative|corporate|readable|widescreen|16[:x]9|4[:x]3|easier(?: to (?:read|understand|follow))?|less (?:wordy|busy|crowded|cluttered|text-?heavy)|text-?heavy)';
const TONGUES = 'arabic|bengali|bulgarian|catalan|chinese|croatian|czech|danish|dutch|english|estonian|finnish|french|german|greek|hebrew|hindi|hungarian|indonesian|irish|italian|japanese|korean|latvian|lithuanian|mandarin|norwegian|persian|polish|portuguese|punjabi|romanian|russian|serbian|slovak|slovenian|spanish|swahili|swedish|tamil|thai|turkish|ukrainian|urdu|vietnamese|welsh';
const A_BIT = '(?:(?:much|a bit|a little(?: bit)?|a lot|slightly|even|more|less|way|really|very|too|so|not so|not as) )*';
const FOR_WHOM = "(?: (?:for|so that|so) .{2,60}| than .{2,40}| again| overall)?";
const YES = [
  // One slide, or all of them.
  new RegExp(`^${CHANGES} (?:(?:the |all |all the |some )?(?:${PIECES}|name|logo|.{1,60}?) (?:on|in|from|of|off|at|between) )?${NTH}\\b`),
  new RegExp(`^(?:move|put|place) (?:slides? ${NUM}|the (?:first|second|third|last|title|agenda) slide)\\b.*\\b(?:before|after|to|at|first|last|behind|in front)\\b`),
  new RegExp(`^(?:swap|switch) (?:the )?(?:${NUM}(?:st|nd|rd|th)? (?:and|with) |order of )(?:the )?(?:${NUM}|slides)`),
  new RegExp(`^(?:add|insert|put|include|give me|make)(?: in)? (?:an?|another|one more|a new|some|${NUM})(?: (?:more|new|extra|short|final|closing|opening|last|first|title|summary|thank[- ]you|agenda|section))* slides?\\b`),
  new RegExp(`^(?:add|put|insert|write|include|use|show) .{1,80}? (?:to|on|in|onto|at) ${NTH}$`),
  new RegExp(`^(?:give) ${NTH} .{3,}$`),
  // The look of all of it.
  new RegExp(`^(?:(?:use|try|go with|go for|give (?:it|me|them)|make it(?: with)?|switch to|change to|i want|i'd like|i'd prefer|how about|with|have) )?(?:an? |the |our |some )?${LOOK} ?${THEME}(?: (?:instead|everywhere|throughout|with .{3,40}|on (?:the|all|every) slides?))?$`),
  /^use (?:our|the company(?:'s)?|my (?:company|school|university)(?:'s)?|the (?:school|university|brand)(?:'s)?) (?:[\w-]+ )?(?:blue|red|green|orange|purple|yellow|colou?rs?|logo|brand(?:ing)?(?: colou?rs?)?|font|template|theme|style)$/,
  new RegExp(`^(?:use |make it )(?:more |fewer |less |no |bigger |smaller |real )+(?:${PIECES}|space|white ?space|details?)$`),
  // It, as only slides can be.
  new RegExp(`^(?:make|keep|get|have) (?:it|them|this|that|everything) (?:(?:about|around|only|at most|just|exactly|up to|under) )?${NUM}(?:[- ]to[- ]${NUM}|-\\d+)?[- ](?:slides?|minutes?)(?: long| max(?:imum)?| shorter| longer| or (?:so|less|fewer))?$`),
  new RegExp(`^(?:make|keep) (?:it|this|them|everything) (?:look |sound |all )?${A_BIT}${MANNER}(?:,? (?:and|but) ${A_BIT}${MANNER})*${FOR_WHOM}$`),
  new RegExp(`^(?:make it|cut it(?: down)?|shorten it|bring it down|reduce it|get it down|trim it(?: down)?|extend it|expand it|stretch it) (?:to |fit (?:in(?:to)? )?)(?:about |around )?${NUM} (?:slides?|minutes?)$`),
  /^(?:shorten|simplify|condense|tighten) (?:it|everything)(?: (?:a bit|a little|please|up|more|further))*$/,
  new RegExp(`^(?:make (?:it|them)|put it|have it|now)? ?in (?:${TONGUES})$|^translate (?:it|this|everything|all of it|them)? ?(?:in)?to (?:\\w+ )?(?:${TONGUES})$`),
  // “Less text”, “shorter”
  new RegExp(`^(?:with |use |add |put in )?(?:much |a bit |a lot |a little |even |some |way )*(?:less|more|fewer|bigger|larger|smaller|no|better|real|nicer|without) (?:of (?:an?|the) )?(?:slides|details?|white ?space|space|${PIECES})(?: (?:per slide|on (?:each|every|the) slides?|on slide \\d+|overall|please|everywhere))?$`),
  /^(?:(?:much|a bit|a little|even|way) )*(?:shorter|longer|simpler|more (?:colou?rful|visual|formal|professional|modern|serious|casual|detailed|fun)|less (?:formal|wordy|busy|crowded|detailed|technical))$/,
  // What is said to it
  new RegExp(`^(?:(?:add|write|make|give me|include|put in|also|i need) )*(?:me )?(?:some |the )?(?:(?:speaker|presenter|speaking|talking|presenting)(?:'s)? (?:notes|points)|notes (?:for|to) (?:(?:about |around |a )?${NUM}[- ]minutes?|each slide|every slide|the (?:slides|talk|speaker)|all (?:the )?slides))\\b`),
  // Parts that a deck has
  new RegExp(`^(?:add|insert|include|put in)(?: in)? (?:an?|the|some|more|my|our|${NUM}|another|a few)?(?: (?:[\\w-]+ ){0,2}?)?(?:charts?|graphs?|bar charts?|pie charts?|tables?|diagrams?|timeline|pictures?|images?|photos?|illustrations?|icons?|logo|quotes?|agenda|summary|conclusion|intro(?:duction)?|sources|references|bibliography|animations?|transitions?|(?:slide |page )numbers|footer|title page|bullet[- ]?points?|examples?|statistics|section|q&a|call to action)(?: (?:of|with|about|on|for|from|showing|that|at|after|before|between|under|below|comparing|to the (?:end|start|beginning|top|bottom))\\b.*)?$`),
  new RegExp(`^(?:remove|take out|get rid of|lose|drop|cut|leave out|skip|replace) (?:all |all of )?(?:the|those|these|that) (?:[\\w-]+ ){0,2}?${PIECES}(?: (?:about|on|of|with|at|by)\\b.*)?$`),
  new RegExp(`^(?:change|set|replace|rename|update|rewrite|reword|fix|improve|shorten|translate|use|cent(?:er|re)|move) (?:the|all the|its|that) (?:[\\w-]+ ){0,2}?${PIECES}(?: (?:to|with|into|so|of|on|for|a bit|size|colou?r)\\b.*)?$`),
  new RegExp(`^make (?:the|all the|its|those|these) (?:[\\w-]+ ){0,2}?${PIECES} ${A_BIT}(?:[\\w-]+er|bold|italic|${COLOUR}|fun|funny|modern|elegant|stand out|readable|visible|short|simple|consistent|interesting|colou?rful)\\b.*$`),
  /^(?:add|put) (?:my|our|the) (?:names?|company(?: name)?|email address|class|school|university|date|author|team)(?: (?:on|at|in|to|under|below) (?:it|the (?:title|first|front|last|cover|bottom|top|footer|start|end|beginning)\b.*))?$/,
];
// Nobody means the slides with these, however it goes on. What an addition is about, and what is in quotes, does not count.
const ELSE = /\b(?:windows?|volume|brightness|screen|monitor|lists?|calendar|alarms?|timers?|reminders?|songs?|playlists?|tabs?|browser|lights?(?= (?:off|on|in)\b)|lamps?|heating|thermostat|e-?mails?|mail|messages?|documents?|doc|spreadsheets?|workbook|sheet|folders?|files?|desktop|wallpaper|taskbar|games?|video|movie|mouse|cursor|keyboard|voice|phone|pc|computer|laptop|chrome|bob|yourself|your|app|program|widget|bookmark|tasks?|to-?do|usb|speakers?(?! notes)|full ?screen|in here|room|pdf|word|excel|essay|letter|drawing|3d|beat|website|house)\b/;
const AWAY = /^(?:open|show|play|start|present|send|e-?mail|print|save|export|close|share|upload|find|read|go|skip|stop|next|turn|copy|download|scroll|what|who|how|why|when|where|is|are|does|did|don't|do not|never|remind)\b|^(?:change|switch|move|go|skip) to (?:the )?(?:next|previous|first|last|slide)\b|\b(?:next|previous) (?:slide ?show|song|track|page|video|episode)\b/;

/** @param made the entry on the shelf, { tool, title, request, source }  @returns whether a sentence goes on with it */
function follows(text, made) {
  if (!made || (made.tool && made.tool !== 'slides')) return false;
  const said = first(text);
  if (!said || said.length >= MOST || /\?$/.test(said) && !/^(?:can|could|would|will|how about)\b/i.test(bare0(said)) || wants(said)) return false;
  const t = bare(said).toLowerCase().replace(/^(?:but|instead|no),? /, '').replace(/[\s,.!?]+$/, '');
  if (!t || AWAY.test(t) || DROPPED.test(t)) return false;
  // “Add a slide about music” is about slides; “add milk to my list” is not.
  const front = t.replace(/"[^"]*("|$)/g, '""').replace(/(?<=\b(?:slides?|chart|graph|table|diagram|picture|image|photo|notes|section|title|heading|example|quote|timeline)\b.{0,30}?)(?: (?:about|on|of|showing|with|for|comparing|saying|that says|from|to)|:) (?!(?:my|the|this) [\w -]{0,20}(?:list|calendar|email|document|doc|desktop|folder|window|screen|wallpaper|website|file)\b).*$/, '');
  if (ELSE.test(front) || /\b(?:to|on|in|into|onto) (?:my|the|this|our) (?:[\w-]+ ){0,2}(?:list|calendar|agenda for|tasks|desktop|e-?mail|document|folder|wallpaper|website|word|notes app)$/.test(t)) return false;
  if (/^(?:make|create|write|build) (?:me )?an? (?:new )?(?:essay|report|poster|song|video|slide ?show|presentation|deck)\b/.test(t)) return false;
  const head = t.replace(/:.*$/, '').trim();
  return YES.some((re) => re.test(head) || (head !== t && re.test(t)));
}
const bare0 = (s) => s.replace(NOISE, ' ').trim().replace(/^(?:(?:hey|ok(?:ay)?|and|so|now|bob)[, ]+)+/i, '');

// --- what a wish says surely -----------------------------------------------------------------------------------------
const LANGUAGE = new RegExp(`(?:\\b(?:in|into|to|auf) (?:\\w+ )?(${TONGUES})\\b(?! (?:history|class|literature|culture|politics|art|food|cuisine|schools?|society|lessons?|cinema|music|companies|cities|economy|language|grammar|teacher|course|\\w+s\\b(?= (?:is|are|was|were))))|^(?:\\w+ ){0,4}?(${TONGUES})[- ]language\\b)`, 'i');
const THEMES = [
  ['dark', /\b(?:dark|black|night)(?:er)?(?:,? [\w-]+)? (?:themes?|backgrounds?|mode|design|style|look|colou?rs?|slides|template)\b|\b(?:on|with) (?:an? )?black background\b|\bdark (?:presentation|(?:slide |pitch )?deck|power ?point)\b/i],
  ['light', /\b(?:light|white|bright)(?:er)?(?:,? [\w-]+)? (?:themes?|backgrounds?|mode|design|style|look|template)\b/i],
  ['minimal', /\bminimal(?:ist(?:ic)?)?\b(?=(?: [\w-]+)? (?:themes?|design|style|look|slides|template|presentation|(?:slide |pitch )?deck|layout|power ?point))/i],
];
const HUE = /\b(red|blue|green|yellow|orange|purple|pink|gr[ae]y|teal|turquoise|navy|brown|beige|gold|pastel)(?: and \w+)? (?:themes?|backgrounds?|colou?rs?|colou?r scheme|palette|design|style|template)\b/i;
const count = (w) => (w ? (/^\d+$/.test(w) ? Number(w) : Number(number(w.replace('-', ' '))) || 0) : 0);
const SLIDES = new RegExp(`\\b(?<!\\bslides? )(${NUM})(?: (?:or|to) ${NUM}|-\\d+)?[- ](?:(?!minutes?\\b|mins?\\b|hours?\\b|and\\b)[a-z]+ ){0,2}?slides?\\b`, 'i'), MINUTES = new RegExp(`\\b(${NUM})(?: (?:or|to) ${NUM}|-\\d+)?[- ]?(?:minutes?|mins?)\\b(?! (?:walk|drive|ago|workouts?|runs?|city|cit(?:y|ies)|meals?|recipes?))`, 'i');

/** @returns { slides, minutes, where, theme, language, poster, wide }: 0, '' or false for what is not said, and for what is not sure */
function details(text) {
  const t = first(text), few = SLIDES.exec(t), long = MINUTES.exec(t), n = count(few?.[1]), where = [];
  if (/\b(?:in|into|with|using|for|to|as|an?|new) (?:new )?google (?:slides?|presentation)\b|\bgoogle slides (?:presentation|deck|about|on)\b|^google slides\b/i.test(t)) where.push('google');
  if (/\b(?:(?:in|with|using|for|as an?) (?:microsoft |ms )?power ?point|power ?point (?:presentation|file|deck|slides)|(?:^|\b(?:an?|new|slide|minute|short|to|into|my|me|the)[ -])power ?point|pptx?)\b/i.test(t)) where.push('powerpoint');
  if (/\b(?:(?:in|with|using|on|as an?) canva|canva (?:presentation|deck|slides|template))\b/i.test(t)) where.push('canva');
  const named = LANGUAGE.exec(t), hour = /\b(?:an? (?:one[- ])?hour|one[- ]hour|1[- ]hour|60[- ]minute)(?:[- ]long)? (?:talk|presentation|lecture|session)\b/i.test(t) ? 60 : /\bhalf[- ](?:an[- ])?hour\b/i.test(t) ? 30 : 0;
  const language = (named?.[1] || named?.[2] || '').toLowerCase();
  return {
    slides: n,
    minutes: count(long?.[1]) || hour,
    where: where.length === 1 ? where[0] : '',
    theme: THEMES.find(([, re]) => re.test(t))?.[0] || HUE.exec(t)?.[1].toLowerCase().replace('grey', 'gray') || '',
    language: language && language[0].toUpperCase() + language.slice(1),
    poster: PAPER_POSTER.test(bare(t)) || new RegExp(`\\b${POSTER}\\b`, 'i').test(t),
    wide: /\b16 ?[:x] ?9\b|\bwide ?screen\b/i.test(t) ? '16:9' : /\b4 ?[:x] ?3\b/.test(t) ? '4:3' : '',
  };
}

module.exports = { wants, follows, details };
