'use strict';
// "Help me visualize this", "build me a rocket", "no, a drawing": is a sentence a wish to SEE something, what about, and
// which form does it name? Worked out on this PC, for nothing, from the words and from what is going on. Which form is
// best where they name none is said by form.js, what "that" is by about.js, and who does it by parts/visual.js.
//
// It is the one place for this question. That a sentence is understood here does not mean that it is acted on here:
// "draw a fox" has its own skill, as has "explain how a heat pump works". `own` marks those.
const { understood } = require('../later');
const { Opened } = require('../opening');
const { limits } = require('../mended');
const { clean, subject } = require('./words');
const { buildable, idea, hidden, ours, DOES, head } = require('./things');
const { moreOf } = require('../explain/wishes');
const { newPicture } = require('../art/wish');

// What others do, though it has a word of seeing in it: "can you see this" asks what he sees, "draw this photo" is the studio's.
const THEIRS = new RegExp(`^(?:(?:please|hey bob|bob),? )*(?:${[
  '(?:can|could|do|did|will) you (?:still |even |actually |really )?see\\b(?!.* (?:in 3D|look like)).*', 'see (?:it|this|that|them)(?: (?:all|now|here|again))*', 'do (?:it|this|that) yourself', '(?:draw|paint|sketch) (?:it|this|that) (?:again|once more|one more time)',
  '.* (?:picture|image|drawing|painting|photo) of (?:what(?:\'s| is)(?: open)? (?:on|in)|what (?:i|you) (?:just )?(?:said|wrote|told)|(?:my|the|this) (?:screen|window|desktop)).*', '(?:make|get) (?:the|an|a|this|that) (?:picture|image|photo|drawing)(?: of .+)? (?:bigger|smaller|larger|darker|lighter|brighter|sharper)', '(?:show|tell) me everything.*',
  '(?:show|teach|tell) me how .*\\b(?:pivot tables?|macros?|vlookups?|conditional formatting|mail merge|(?:in|with|on) (?:excel|word|outlook|powerpoint|windows|chrome|photoshop|paint|teams|zoom))\\b.*',
  '(?:make|turn|move|put|close|hide|keep|save|print|delete|bring back|get back|open) the (?:\\w+ )?(?:hologram|diagram|chart|graph|drawing|picture|painting|timeline|board)\\b(?! (?:3D|in 3D|into|of|as an?|an? (?!bit|little|lot))\\b).*', '(?:show me |see )?the (?:hologram|diagram|chart|graph|drawing|picture|painting|photos|pictures|images)(?: (?:again|once more|back))?',
  'no (?:picture|pictures|drawing|diagram|hologram|photos?|visuals?|animation)', '(?:do|did|can|are) you (?:like|love|enjoy|good at|know how to|any good at) (?:draw|paint|sketch).*', '(?:draw|paint|sketch|make)(?: me)? (?:an? )?(?:picture|portrait|painting|drawing) of (?:me|us|him|her|them|you)', '(?:draw|make|create|show)(?: me)? (?:an?|my|our) (?:family tree|seating (?:chart|plan)|org(?:ani[sz]ation(?:al)?)? chart)',
  '(?:explain|describe|draw|paint|sketch|trace|edit|crop|enhance) (?:this|that|the|my) (?:photo|picture|image|photograph|screenshot)', 'i (?:want|need|\'d like) an? (?:\\w+ )?(?:countdown|timer|reminder|alarm|stopwatch)\\b.*',
].join('|')})[.!?]*$`, 'i');

/** The ways to show something. */
const FORMS = ['explain', 'diagram', 'holo', 'build', 'picture', 'refs', 'sketch', 'marks', 'example'];

const THAT = '(?:it all|all (?:of )?(?:this|that|it)|this one|that one|this|that|these|those|them|it|the same(?: thing)?|one of (?:these|those|them)|what you (?:just )?(?:said|told me|mean|meant|explained|described)|those numbers|these numbers|the numbers|that (?:thing|idea|concept|process|answer|part|stuff)|this (?:thing|idea|concept|process|answer|part|stuff))';
const POINTS = new RegExp(`^${THAT}$`, 'i');
const TOO = '(?: (?:too|instead|as well|please|for me|then|rather|now|a bit|again|in my head|in my mind|out|up|down|real quick|quickly|so i get it|for a second|by the way))*';
const SEE = '(?:visualize|picture|imagine|see|envision)';
const whole = (...alts) => new Opened(`^(?:${alts.join('|')})${TOO}$`, 'i');

// --- the forms by name -------------------------------------------------------------------------------------------------
const CHART = '(?:(?:mind|concept|tree|bar|pie|line|donut|venn|gantt|org(?:ani[sz]ation(?:al)?)?|flow|family|block|step|bubble|cycle|decision|fishbone|sankey|tree) ?(?:map|chart|graph|diagram|tree)|diagram|flowchart|chart|graph|timeline|infographic|mind map|roadmap|org chart|histogram|plot|venn diagram|swot|overview|schematic|scheme)s?';
const NAMED = [
  ['build', '(?:build(?:ing)? (?:plan|guide|instructions|steps)|(?:step by step )?build|assembly (?:plan|instructions))'],
  ['holo', '(?:3D(?: (?:version|model|view|thing|one|hologram|picture|image|drawing|animation))?|holograms?(?: (?:thing|version|of (?:it|that|this)))?|holographic(?: version)?|hologram form|model in 3D|cutaway|floating model)'],
  ['refs', '(?:(?:real|actual|true|proper|real[- ]life|genuine|reference|ref|some) )+(?:pictures?|photos?|pics?|images?|photographs?|ones?|examples)|(?:the )?(?:real|actual) thing|photos?|photographs?|references?|reference (?:photos?|pictures?|images?|board)|mood ?board'],
  ['example', '(?:(?:worked|real|concrete|small|quick|simple) )*example'],
  ['explain', '(?:(?:moving|animated|visual|step by step) )+(?:explanation|lesson|picture|version)|animation|lesson|explanation with pictures|storyboard'],
  ['diagram', CHART],
  ['sketch', '(?:(?:hand[- ]?drawn|pencil|rough|quick|little|simple|hand) )*(?:drawing|sketch|doodle|scribble)|drawn by hand'],
  ['picture', '(?:(?:nice|painted|proper|full|finished) )*(?:picture|image|painting|illustration|poster|paint job|artwork|pic|photo ?realistic (?:picture|image))'],
];
const FORM_NP = NAMED.map(([, w]) => w).join('|');
/** Which form a few words name: "a 3D version". */
function formNamed(words) {
  const w = String(words).trim().replace(/^(?:an?|the|some|any|your|one|maybe|more like|as|in|into|to|like) +/i, '').replace(/^(?:an?|the|some) +/i, '').trim();
  return NAMED.find(([, re]) => new RegExp(`^(?:${re})$`, 'i').test(w))?.[0] || '';
}

// Words that sound like seeing, drawing or building and are something else.
const IDIOM = new RegExp(`\\b(?:${[
  'draw (?:the |my |our )?(?:curtains?|blinds?|drapes|shades)', 'draw(?:ing|n|s)? up(?! (?:a|the|some) (?:picture|sketch|drawing))', '(?:draw|jump to|come to) (?:an?|any|some|the|your|my)? ?conclusions?', 'draw (?:me |up )?(?:an? )?(?:bath|blank|card|name|number|ticket|breath|salary|pension|winner)\\b(?! (?:with|of|that))', 'draw(?:s|ing)? (?:some |any |more |my |the |their )?(?:attention|money|cash|blood|straws|lots|inspiration|parallels|power)', 'draw the line', 'draw (?:down|in|near|closer|back|from|upon|on (?:my|your|the) (?:savings|experience))', 'the draw', 'drawers?',
  'sketch (?:comed\\w+|shows?|groups?)', 'picture this[,:] .+', '(?<=^(?:(?:hey |okay |ok )?bob,? |so |now )?)picture this .+', 'picture perfect', 'plot (?:twist|hole|line|summary)s?', '(?:graph|chart|tracing|drawing|sketch) (?:paper|book|pad)', 'visuali[sz]e (?:success|yourself|it happening)', 'big(?:ger)? picture', 'get the picture', '(?:out of|in|into) the picture', 'picture in picture', 'motion pictures?', 'take (?:a|another|some|my|the) (?:picture|photo|pic|selfie)s?', 'profile (?:picture|photo|pic)', 'mental picture', 'pretty picture of', 'worth a thousand words',
  '(?:the|a|this|that|new|release|debug|nightly|latest) build(?: (?:fail|crash|break|is|was|number|log))\\w*', 'build (?:up|on|in|number|log|error|status|server|queue|menu)', 'what build', 'which build', 'explain yourself', 'explain (?:it |this |that )?to (?!me\\b|a\\b|my (?:kid|son|daughter|child))\\w+', 'role model', 'business model', 'data model', 'model (?:number|name|year)', 'data plan',
  'role ?play', 'points? of view', 'point taken', 'power ?point', 'paint the town', 'see you', 'see to it', 'see if', 'see about', 'see how it goes', 'look forward', 'look up', 'look into', 'looks? like (?:rain|snow|we|i|you|he|she|they|a (?:lot|plan))', 'image size', 'disk image', 'mirror image', 'body image', 'cancel', 'subscription',
].join('|')})\\b`, 'i');
/** Files, pages and programs: what is asked of these is no picture of something. */
const OF_PC = /\b(?:downloads?|desktop folder|folder|files?|documents?|inbox|e-?mails?|mails?|messages?|calendar|agenda|tasks?|to-?do(?:s| list)?|notes?|settings|history|tabs?|windows?|websites?|web ?pages?|amazon|ebay|youtube|netflix|google|spotify|flights?|hotels?|restaurants?|nearby|near me|stores?|prices?|weather|forecast|news|scores?|standings|traffic|directions|route|the way (?:to|home)|clipboard|password|bill|invoice|statement|balance|spent|spending|bank|screenshots?|recordings?|appointments?|meetings?|schedule|highlights|playlist|video|movie|film|episode|3D (?:viewer|builder|printers?|prints?|glasses|movie|film|view|printing)|paint 3D|visual (?:studio|basic|c\+\+|effects?|editor|voicemail)|version of (?:windows|word|excel|chrome)|recipes?|jobs|dates?|time)\b/i;
/** Of their own album, not of the world. */
const ALBUM = /\b(?:my|our|your) (?:\w+ ){0,2}(?:pictures?|photos?|images?|pics|selfies?|albums?)\b|\b(?:pictures?|photos?|images?|pics) (?:from|i|we|you|he|she|they|that|on my|in my|of (?:me|us|my|our|him|her|them|mine)|[A-Z]\w+ (?:sent|took|shared|made|posted))\b|\b(?:last|this) (?:summer|week|year|month|night|weekend)\b|\byesterday\b/;
const ON_IT = /^(?:take|send|open|delete|print|upload|move|copy|crop|attach|insert|e-?mail|share|rename|save|put|add|set|remove|edit|resize|rotate|hide|close|paste|scan|import|export|download|post|text|frame|hang|name|call|tag|sort|turn (?:on|off)|play|stop|search|google|write|fix|cite|remind|buy|order|book|run|start|install|start|reply|forward|schedule|mark|update|check|count|read|translate|summari[sz]e|sum up|type|click|press|scroll|go to|launch|switch to|find (?:the|my|that|this|our))\b/i;

/** Does a sentence draw on what is on the screen: arrows, circles, "show me where"? The pen's, and the model's. */
const MARKS = [
  /^(?:circle|underline|highlight|point (?:to|at|out)) (?:(?:it|that|this|them)(?: (?:on|in) (?:my|the) .+)?|(?:the|my|which|what|where|every|all)\b.*)$/i, /^mark (?:it|that|this|them|the .+?) (?:on|in) (?:my|the) (?:screen|page|picture)$/i, /^(?:put|draw|make|add|place) (?:an? |the |some )?(?:\w+ )?(?:arrows?|circles?|box|boxes|rectangles?|lines?|rings?|marks?) (?:to|around|at|under|on|over|next to|pointing|beside|between|through|from)\b.*$/i,
  /^show (?:me )?(?:(?:on|in) (?:my|the) screen )?where (?:to click|(?:it|that|this|they) (?:is|are)|(?:the|my|i) .+)$/i, /^show me (?:it |that |this )?on (?:my|the) screen(?: (?:where|which|what) .+)?$/i,
];
const marked = (t) => /^(?:the )?(.+?)(?: (?:on|in) (?:my|the) (?:screen|page|picture)| you mean| i need)*$/i.exec(t.replace(/^(?:circle|underline|highlight|point (?:to|at|out)|mark|show me on my screen where|show me where|(?:put|draw|make|add|place) .*?\b(?:to|around|at|under|on|over|next to|beside|between|through|from)) /i, '').replace(/^the screen pointing (?:to|at) /i, '').replace(/ (?:are|is)$/i, ''))?.[1] || '';

const yes = (form, what, more = {}) => {
  const s = subject(what), ref = !s || POINTS.test(s);
  return { act: 'see', form, subject: ref ? '' : s, ref, ...more };
};

/** "What does a capybara look like", "show me what that would look like in the snow" */
function looks(t) {
  const m = /^(?:(?:show|tell|let) (?:me )?(?:see )?|(?:i(?:'d (?:like|love)| want) to see )|(?:do you know |any idea ))?(?:what|how) (?:(do|does|did|would|will|could|might|is) )?(.+?) (?:(would|will|could|might|does|do|did) )?(?:(?:actually|really) )?(look|looks|looked|looking)(?: like)?(?: (.+))?$/i.exec(t) || /^()(?:(?:let me|can i|i want to|i'd (?:like|love) to) see )(?:what )(.+?) (?:(would|will|could) )?(looks?)(?: like)(?: (.+))?$/i.exec(t);
  if (!m) return null;
  const [, , , , look] = m, would = /^(?:would|will|could|might)$/i.test(m[1] || m[3] || ''), has = / like\b/i.test(t) || /^how\b/i.test(t);
  let what = m[2].trim(), how = String(m[5] || '').replace(/ ?\b(?:again|please|exactly|actually|for me)\b/gi, '').trim();
  if (!has || /^(?:i|we|you|he|she|they|we're)$/i.test(what)) return null;
  if (/\bwhen (?:it|that|this) (?:happens|works|runs|moves|is (?:running|working|happening))$/i.test(how)) return yes('explain', POINTS.test(what) ? what : `how ${what} works`);
  if (/\b(?:on (?:a|an) (?:chart|graph|diagram|timeline|map)|as (?:a|an) (?:chart|graph|diagram|flowchart|table))\b/i.test(how)) return yes('diagram', what);
  if (would) {
    const mine = /^(?:my|our)\b/i.test(what);
    if (ours(what.replace(/^(?:my|our) /i, '')) || /^(?:if|when|to|for)\b/i.test(how)) return null;
    return yes('picture', POINTS.test(what) ? what : `${what}${how ? ` ${how}` : ''}`, { how, ...(mine ? { mine: true } : {}) });
  }
  if (!POINTS.test(what) && ours(what)) return null;
  if (how && !/^(?:in (?:real life|reality|person|3D|the wild|nature|winter|summer|spring|autumn|the snow|the dark|space|detail)|up close|close up|from (?:above|below|the side|inside|the inside|space|behind)|inside|when (?:it|they) .+|under a microscope|at night|as (?:a |an )?(?:baby|adult|bab(?:y|ies)|adults))$/i.test(how)) return null;
  if (!/^looks?$/i.test(look)) return /looked/i.test(look) && !POINTS.test(what) ? yes('refs', what) : null;
  if (/3D/.test(how)) return yes('holo', what);
  if (/inside|microscope/i.test(how) || (!POINTS.test(what) && hidden(what))) return yes('holo', what, /inside/i.test(how) ? { inside: true } : {});
  if (POINTS.test(what)) return yes(/real life|reality|person|wild|nature/i.test(how) ? 'refs' : 'look', what);
  return yes(idea(what) ? 'explain' : 'refs', what);
}

const HOLO = '(?:3D )?(?:holograms?|holographic (?:model|view|version))(?: thing)?|(?:3D|three[- ]?dimensional) (?:model|version|view|rendering|render|replica|hologram|copy)';
const PUT = '(?:show(?: me)?|give me|make(?: me)?|create|build(?: me)?|project|spin up|bring up|pull up|put(?: up)?|float|do|render|generate|get me|i want(?: to see)?|i\'d (?:like|love)(?: to see)?|i need|let me (?:see|walk around|look at|explore)|(?:can|could|may) (?:i|we) (?:see|get|have)|can i|let\'s see|how about|see)';
const HUNG = /^(?:put|place|hang) (an? (?:floating|glowing|spinning|giant|huge|3D|little) .+?) (?:above|over|floating over|floating above) (?:my |the )?desk(?:top)?$/i;
/** "Show me a heart in 3D", "float a model of Saturn over my desktop" */
function space(t) {
  let m = new RegExp(`^(?:${PUT} )?(?:an? |the |some |one )?(?:${HOLO}) (?:of|for|with|about) (.+)$`, 'i').exec(t);
  if (m) return yes('holo', m[1], POINTS.test(subject(m[1])) ? { swap: true } : {});
  m = new RegExp(`^(?:${PUT} )(.+?) (?:in|as an?|as|like an?|into) (?:3D|hologram|holograms)(?: (?:model|form|version|view|hologram))?(?: (?:over|above|on) .+)?$`, 'i').exec(t);
  if (m && !OF_PC.test(m[1])) return yes('holo', m[1]);
  m = /^(?:let me |i(?:'d (?:like|love)| want) to |(?:can|could) (?:i|we) )(?:look|see|go|peek|fly) (?:inside|into)(?: of)? ((?:an?|the) .+)$/i.exec(t);
  if (m && !ours(m[1]) && !OF_PC.test(m[1]) && !/\b(?:matter|issue|problem|case|question|details?|possibility|cost|box|drive|disk|archive|zip)\b/i.test(m[1])) return yes('holo', m[1], { inside: true });
  m = new RegExp(`^${PUT} (?:an? |the |some )3D (?!view|version|one|thing)(.+)$`, 'i').exec(t);
  if (m && !/^(?:model|picture|image|printer|printing|glasses|chart|graph|file|movie|film|game|print|scan|text|effect)s?\b/i.test(m[1])) return yes('holo', /^[aeiou]/i.test(m[1]) ? `an ${m[1]}` : `a ${m[1]}`);
  m = /^(?:project|float|spin up|hover|levitate) (.+?) (?:above|over|on|onto|in the middle of|across|in front of) (?:my |the )?(?:desk(?:top)?|screen|room|me)$/i.exec(t);
  m ||= HUNG.exec(t);
  if (m && !/\b(?:window|screen|slides?|presentation|movie|video)\b/i.test(m[1])) return yes('holo', m[1].replace(/^(?:an?|the) (?:3D )?(?:model|hologram) of /i, ''));
  m = /^(?:let me |i want to |i'd (?:like|love) to |can i |could i )?(?:see|look at|show me|walk around|go around|explore|fly through)(?: (.+?))? (?:from (?:all sides|every side|every angle|all angles|the inside|inside|within|behind)|(?:from )?all (?:the way )?around)$/i.exec(t) || /^(?:show me )(?:what(?:'s| is) )?(?:inside|the inside of) (it|that|this|them)$/i.exec(t);
  if (m) return yes('holo', m[1] || 'it', /inside|within/i.test(t) ? { inside: true } : {});
  return null;
}

const HAVE = '(?:show me|find me|find|get me|get|give me|pull up|bring up|look for|collect|gather|(?:i|we) (?:just )?(?:need|want)(?: to see)?|i\'m (?:just )?(?:looking|searching) for|(?:can|could|may) (?:i|we) (?:see|get|have)|let me see|i\'d (?:like|love)(?: to see)?|(?:have you |you )?got|do you have|are there|make(?: me)?|create|put together|see)';
const SOME = '(?:any |some |a few |a couple of |more |an? |the |good |nice |a bunch of |lots of |other |different )*';
const PHOTOS = '(?:(?:real|actual|reference|visual|stock|good|nice|beautiful|high quality) )*(?:pictures?|photos?|photographs?|images?|pics?|references?|reference (?:photos?|pics?|pictures?|images?|sheets?|board)|(?:photo|picture|image|visual) references?|refs|mood ?boards?|inspirations?|inspo|visual ideas|snapshots?)';
const KINDS = new RegExp(`^${HAVE} (?:(?:the |some |all |all the )?(?:different|various|other|main|common) )(?:kinds|types|styles|sorts|varieties|breeds|species) of (.+)$`, 'i');
const PLACE = /^(?:my|our) (?:\w+ ){0,2}?(?:room|house|home|garden|yard|backyard|kitchen|bathroom|bedroom|office|balcony|patio|porch|hallway|basement|attic|garage|desk|closet|wedding|party|living room|apartment|flat|studio|shop|cafe|restaurant)$/i;
/** Many of a kind that people look at before they choose. */
const LOOKED_AT = /\b(?:rooms|houses|homes|cabins|kitchens|bathrooms|bedrooms|gardens|balconies|patios|porches|terraces|staircases|fireplaces|buildings|castles|bridges|towers|churches|landscapes|dresses|outfits|hairstyles|haircuts|tattoos|costumes|logos|posters|book covers|paintings|sculptures|murals|flowers|bouquets|plants|birds|butterflies|fish|dogs|cats|horses|puppies|kittens|cars|motorcycles|cakes|table settings|decorations|centerpieces|furniture|sofas|lamps|architecture|interiors)$/i;
/** "Show me some pictures of craftsman houses", "I need references for a dragon" */
function photos(t) {
  if (ON_IT.test(t) || ALBUM.test(t) || /\b(?:job|application|essay|paper|thesis|cv|resume|landlord|tenan(?:t|cy)|rental|employer|bibliography|citations?|letter|book)\b/i.test(t)) return null;
  let m = /^(?:i'm|i am|we're) (?:drawing|painting|sketching|modell?ing|designing|sculpting|making) (.+?),? (?:(?:and |so )?(?:can|could|would) you )?(?:get|find|show|give|and i need|so i need|i need|do you have|got)(?: me)?\b.*\b(?:references?|refs|pictures|photos|images|inspiration)$/i.exec(t);
  if (m) return yes('refs', m[1], { for: t.split(' ')[1] });
  m = new RegExp(`^(?:${HAVE} )?${SOME}(${PHOTOS}) (?:of|for|about|on|to draw|with|showing) (.+)$`, 'i').exec(t);
  if (m) {
    const made = /^(?:make|create)/i.test(t), one = / ?,? (?:make|draw|paint) (?:me )?one$/i, what = m[2], some = /references?|refs|board|inspir|inspo|ideas/i.test(m[1]);
    if (made && !some) return null; // "make a picture of" is for the brush
    if (one.test(what)) return yes('picture', what.replace(one, ''));
    if (/^(?:the|this|that|these|those) (?!.*\b(?:alps|moon|sun|sea|ocean|sky|northern lights|\w+s)$)/i.test(what) && !POINTS.test(what) && !/^the [A-Z]/.test(what)) return null;
    // "Inspiration for my balcony" looks at other people's balconies; "pictures of my balcony" are in an album.
    return (ours(what) && !(some && PLACE.test(what))) || OF_PC.test(what) ? null : yes('refs', what);
  }
  if ((m = KINDS.exec(t)) && !idea(m[1]) && !ours(m[1]) && !OF_PC.test(m[1])) return yes('refs', m[1]);
  m = new RegExp(`^${HAVE} ${SOME}(?:good |real |famous )?examples of (.+)$`, 'i').exec(t);
  if (m && !idea(m[1]) && /s$|architecture|design|art|furniture|fashion|style|decor/i.test(m[1]) && !/\b(?:words?|sentences?|poems?|verbs?|nouns?|haikus?|metaphors?|questions?|code|functions?)\b/i.test(m[1])) return yes('refs', m[1]);
  m = new RegExp(`^${HAVE} (?:some|a few|a couple of|a bunch of|different|more|other) (.+)$`, 'i').exec(t);
  if (!m && LOOKED_AT.test(t)) m = /^(?:show me|let me see) ((?!(?:the|this|that|these|those|all|every|each)\b).+)$/i.exec(t);
  if (m && LOOKED_AT.test(m[1]) && !/^(?:good |real |famous )?examples of /i.test(m[1]) && !OF_PC.test(m[1])) return yes('refs', m[1]);
  m = new RegExp(`^(?:${SOME})?(?:ideas|inspiration|inspo) for (.+?),? (?:show me|with|and show me|i want|get me) (?:some )?(?:pictures|photos|images)$`, 'i').exec(t);
  return m ? yes('refs', m[1]) : null;
}

const BUILD = '(?:build|construct|assemble|put together|make|create|design|craft|knock together|diy|carve)';
const SURE = /^(?:build|construct|assemble|put together|knock together|diy|carve)/i;
/** "Build me a rocket", "plans for a raised garden bed" */
// "Make a big clock", "create a blank table": those are cards on the screen (parts/sense.js). Of wood, with legs or built they are not.
const CARD = /^(?:make|create|give|get|open|put|add|set up)(?: me| us)? (?:an?|one|another)(?: (?:new|big|small|little|large|tiny|huge|simple|quick|nice|plain|blank|empty|digital|analog(?:ue)?|world|pomodoro|focus|floating|live|desktop|\d+[- ]by[- ]\d+))* (?:clock|table|timer|stopwatch|calendar|calculator)\b(?!.*\b(?:out of|made (?:of|from)|from|wood(?:en)?|pallets?|legs?|cardboard|metal|steel|oak|pine|lego|seats?|by hand|myself)\b)/i;
// A table of rows and columns is none of wood: a carpenter's has a word that says so, or is built and not made.
const GRID = /\btables?\b/i, WOODEN = /\b(?:build|construct|assemble|coffee|dining|side|end|night|bedside|console|picnic|work|drafting|dressing|kitchen|garden|patio|play|train|water|sand|card|poker|pool|billiard|ping[- ]?pong|tennis|foosball|air hockey|folding|farm(?:house)?|router|operating|out of|made (?:of|from)|from|wood(?:en)?|pallets?|legs?|cardboard|metal|steel|oak|pine|epoxy|resin|seats?|benches|by hand|3D)\b/i;
const NOT_MADE = /^(?:(?:moving|selling|buying|renting|painting|cleaning|finding|leaving) |the (?:chart|graph|text|list|slide|page|picture|photo|title|table|cell)s?\b)|\btutorials?\b|\bin (?:excel|word|powerpoint|google (?:docs|sheets|slides)|notion|onenote)\b/i;
function built(t) {
  if (CARD.test(t) || (GRID.test(t) && !WOODEN.test(t))) return null;
  t = t.replace(/^(?:i'm|i am|we're|we are) (building|constructing|assembling|putting together) (.+?),? (?:(?:can|could|would) you )?(?:help|give) (?:me|us)(?: out| with it| a hand)*$/i, 'help me $1 $2');
  if (/\b(?:pictures?|images?|drawings?|paintings?|photos?|sketch(?:es)?|logos?|posters?|holograms?|animations?|videos?) (?:of|for|with)\b/i.test(t)) return null;
  const plan = new RegExp(`^(?:(?:come up with|think of|give me|show me|make(?: me)?|create|draw up|i need|i want|find me|get me|do you have) )?(?:an? |the |some |step by step |simple |easy )*(?:(?:build(?:ing)?|assembly|construction|step by step) )?(?:plans?|instructions?|blueprints?|designs?|build|build guide|guide) (?:for (?:building|making)|for|to (?:build|make)|of) (.+)$`, 'i').exec(t);
  let m = !plan && new RegExp(`^(?:let(?:'?s| us) (?:try to )?|help me (?:to )?|(?:i|we)(?:'m| am|'re| are|'d| would)? (?:just |really )?(?:feel like|want|need|like|love|plan|planning|going|trying|hoping|thinking of|thinking about|about|(?:could|should|can|might|were going))(?: to)? (?:be )?|(?:show|teach|tell) me how (?:to |i (?:can|could|would|should) |you )|how (?:do|would|can|could|should|to) ?(?:i|we|you|one)? ?(?:go about )?|(?:walk|talk|take) me through |what (?:would|do) i need (?:to|if i want to) |(?:i )?(?:could|can|should|would) we )?(${BUILD}|building|constructing|making|designing|assembling|putting together) (?:(?:me|us|myself|ourselves) )?(?:my own |our own )?(.+)$`, 'i').exec(t);
  let verb = m?.[1] || '', what = m?.[2] || '', asked = false;
  if (!m) {
    if (!plan) return null;
    [, what] = plan, (verb = 'make'), (asked = true);
  }
  if (POINTS.test(subject(what))) return /^(?:build|construct|building|put together)/i.test(verb) && /^(?:how|show|let|help|i |we |walk|what|build)/i.test(t) ? yes('build', what) : null;
  what = subject(what.replace(/,? (?:like |and |so )?(?:show|showing|teach|tell|explain)(?: me)? (?:me )?(?:how|step|every|the steps|what)\b.*$/i, '').replace(/^like (?=an? )/i, '').replace(/^(an? )(?:step by step )?(?:build of|model of|plan for) an? /i, '$1').replace(/^(?:some )?(?:kind|sort) of /i, '').replace(/^something like (?=an? )/i, '').replace(/ with me$/i, ''));
  if (!what || /^(?:sure|sense|it|fun|money|friends|time|room|up|a (?:step by step )?build$)/i.test(what)) return null;
  if (NOT_MADE.test(what)) return null;
  const can = buildable(what);
  if (can > 0) return yes('build', what.replace(/^(an? .+?),? for me(?= that| which| with)/i, '$1'));
  // "Build me a ..." of something that no list has: likely, and the model settles it.
  return !can && SURE.test(verb) && !asked && /^(?:an?|one|some|two|three) /i.test(what) && !/\b(?:report|list|plan|case|summary|table|system)\b/i.test(what) ? { ...yes('build', what), sure: false } : null;
}

const HOWS = /^(?:how|why|what (?:happens?|goes on|is going on|makes?|causes?)|where .+ (?:go|come)s?)\b/i;
const USING = /^how (?:to|do i|can i|i can|i|we|you can|do you|much|many|long|far|old|big|are you|is it going|about|it goes|come)\b/i;
/** "Help me picture how gravity bends light", "explain the water cycle with pictures" */
const visual = understood((t) => {
  const ways = '(?:visually|with (?:some |a |a few )?(?:pictures?|visuals?|images?|drawings?|diagrams?|animations?|illustrations?|graphics)|in (?:pictures|images|a visual way)|as an? (?:animation|visual lesson|picture story)|in a way i can see)';
  let m = whole(
    `(?:help me (?:to )?|let me |i(?:'d (?:like|love)| want| need) to |i(?:'m trying| try) to |make me |i wish i could )(?:really |actually )?${SEE} ${THAT}`, `i (?:still |really |just )*(?:can(?:'t|not)|couldn't|don't) (?:really |quite |even |actually )*(?:picture|visualize|imagine|envision|see) ${THAT}(?:,? (?:so )?(?:can|could|would) you show me| show me)?`,
    `(?:i'm |i am |i have |i'm still |still )?(?:having )?(?:trouble|difficulty|a hard time|a tough time|struggling|problems)(?: to| with)? (?:picturing|visualizing|visualize|picture|imagining|seeing) ${THAT}`, `(?:it's |it is |that's )?(?:hard|difficult|tricky) (?:for me )?to (?:picture|visualize|imagine) ${THAT}?`,
    `(?:can you )?show me what (?:you mean|that means|you're (?:saying|talking about)|you are (?:saying|talking about)|you meant)(?: (?:by|with) ${THAT})?`, `(?:please )?show (?:me|it to me|that to me|me that|me it|me this)(?: (?:instead of (?:telling|just telling|explaining).*|instead|don't tell me|visually|with (?:a )?(?:pictures?|visuals?)|in pictures|as (?:a )?visual))?`, `show(?:ing)? me (?:instead|visually)`,
    `(?:(?:can|could|may) (?:i|we) (?:get|have|see)|give me|i need|i want|i'd like|got|is there|do you have|show me|how about|can we get) (?:an?|some|the) (?:visual|visuals|visual (?:aid|version|explanation|of (?:it|that|this)))(?: (?:on|of|for|to go with) ${THAT})?`, `(?:an? )?(?:visual|picture|drawing|diagram|image)s? (?:would|might|could) (?:really |probably )?(?:be (?:great|good|nice|helpful|useful|better|awesome)|help(?: a lot| me)?)`,
    `(?:i'm|i am) (?:more of |kind of |just |really |much more of )*(?:an? |very |a very )*(?:visual|graphic)(?: (?:person|learner|thinker|type|guy|girl|kind of (?:person|learner)))?(?:,? .*)?`, 'i (?:learn|think|understand|get things?|work) (?:better |best |more )?(?:visually|with (?:pictures|visuals|images)|by seeing(?: (?:it|things))?|when i (?:can )?see (?:it|things))',
    `(?:.*\\b)?i (?:kind of |sort of |really |just |kinda )?(?:need|have|want|'d like) to (?:be able to )?see ${THAT}(?: (?:to (?:get|understand|believe|follow) .*|first))?`, `(?:it would|it'd|that would|i think it would|it might) (?:really |probably )?(?:help|be (?:easier|better|good|great|nice))(?: me)?(?: a lot)? (?:to see|if i (?:could |can )?(?:see|saw)) ${THAT}`, `(?:i'd|i would) (?:understand|get|follow|learn) (?:it|this|that)?.* if i (?:could |can )?(?:see|saw) ${THAT}`, `.*\\bwords (?:aren't|are not|don't|do not) (?:doing it|help|enough|working).*`,
    `(?:can |could )?(?:walk|talk|take|lead|guide) me through ${THAT} (?:visually|with (?:pictures|visuals))`, `(?:do you have|have you got|got|is there|show me) (?:an? |any |some )?(?:pictures?|drawings?|images?|animations?|visuals?) of how ${THAT} (?:works?|looks?|happens?|goes)`, `(?:is there )?(?:a |any )?(?:way )?(?:to )?see ${THAT}`,
    `make ${THAT} (?:more )?visual`, `(?:turn|make|put) ${THAT} (?:in)?to something (?:i|we) can (?:look at|see|picture|watch)`, `i (?:don't|do not|can't|cannot) (?:really |quite )?(?:see|get|follow) ${THAT},? (?:so )?(?:(?:can|could|would) you )?(?:please )?show me`, `(?:show me|(?:let me|i(?:'d (?:like|love)| want| need) to) see) how ${THAT} (?:all )?(?:actually |really )?(?:works?|happens?|goes|fits together|is done|looks)`, `(?:put|do|show|explain|say|tell)(?: me)? ${THAT}(?: to me)? ${ways}`, `(?:visualize|animate|illustrate) ${THAT}`, 'in pictures', `(?:bring|make) ${THAT} (?:to life|come alive)`,
    `i can(?:'t|not) (?:wrap|get) my head around ${THAT}(?:,? .*show me)?`, `(?:i'm|i am) (?:still )?lost,? show me`,
  ).exec(t);
  if (m || new RegExp(`^(?:(?:can|could|may) (?:i|we) |let me |i(?:'d (?:like|love)| want| need) to |i(?:'d| would) rather )?(?:just |actually )?see ${THAT} (?:in action|in motion|move|moving|happen(?:ing)?|(?:instead of|rather than) (?:just )?(?:hearing|reading|being told).*)$`, 'i').test(t)) return yes('', '');
  // With a subject of its own
  if ((m = /^(?:please )?use (?:some |a few )?(?:pictures|visuals|images|drawings|animations?|a diagram|a picture) to (?:explain|show|teach|tell)(?: me| us)? (.+)$/i.exec(t)) && !ours(m[1])) return POINTS.test(subject(m[1])) ? yes('', '') : yes('explain', m[1]);
  if ((m = /^(?:so )?(?:i'm|i am|i've been|we're) (?:trying|struggling|working) to (?:understand|learn|get|wrap my head around|picture|figure out)(?: about)? (.+?),? (?:(?:and |so )?(?:can|could|would|will) you |please |and )?(?:show|draw|help|visualize|walk).*$/i.exec(t))) return yes('explain', m[1]);
  if ((m = /^(?:i (?:don't|do not|still don't|can't|never) (?:really |quite )?(?:get|understand|understood|see|follow|know)) (how .+?|why .+?|what .+?),? (?:(?:and |so |but )?(?:can|could|would) you )?(?:please )?show me(?: visually)?$/i.exec(t))) return yes('explain', m[1]);
  if ((m = /^what(?:'?s| is) (?:really |actually )?(?:happening|going on) ((?:inside|in|with|at|behind|under) .+?),? (?:(?:can|could) you )?show me$/i.exec(t)) && !ours(m[1]) && !OF_PC.test(m[1])) return yes('explain', `what happens ${m[1]}`);
  if ((m = /^(how|why) (do|does|did|is|are) (.+?),? (?:please |can you |could you )?(?:show me|draw it|visually|in pictures|with pictures)(?: visually| please)?$/i.exec(t)) && !USING.test(t)) return yes('explain', turned(m[1], m[2], m[3]));
  if ((m = new RegExp(`^(?:explain|teach me|show me|describe|tell me|walk me through|demonstrate)(?: to me)?(?: about)? (.+?),?(?: but| only)? ${ways}$`, 'i').exec(t)) || (m = /^(?:visually (?:explain|show me|teach me|demonstrate)|visual lesson (?:on|about)|give me (?:a )?visual (?:explanation|overview|lesson|walkthrough|walk-?through|tour) (?:of|on|about|for)|(?:make|create|give|show)(?: me)? (?:an? |some )?(?:visual (?:explanation|lesson|aid|overview)|visuals?|animations?|animated (?:explanation|video|picture)|moving picture|explainer)(?: video)? (?:of|on|about|for|that shows|showing)|i (?:need|want|'d like) (?:an? |some )?visuals? (?:for|of|on|about)|(?:animate|visualize)) (.+)$/i.exec(t))) {
    if (POINTS.test(subject(m[1])) || ours(m[1])) return POINTS.test(subject(m[1])) ? yes('', '') : null;
    return USING.test(m[1]) ? null : yes(/^(?:visualize)/i.test(t) ? best(m[1]) : 'explain', m[1]);
  }
  if ((m = /^(?:paint|draw|give) (?:me )?a (?:clear |mental |better |good )?picture of ((?:how|why|what happens) .+)$/i.exec(t))) return yes('explain', m[1]);
  m = new RegExp(`^(?:help me (?:to )?(?:${SEE}|understand visually)|i (?:still |really )?(?:can(?:'t|not)|don't|couldn't) (?:really |quite |even )*(?:picture|visualize|imagine|envision)|(?:i'm )?(?:having )?(?:trouble|difficulty|a hard time) (?:picturing|visualizing|imagining)|visualize|let me (?:visualize|picture)|i(?:'m trying| want| need|'d like|'d love)(?: to)? (?:visualize|picture)) (.+)$`, 'i').exec(t);
  if (m && !POINTS.test(subject(m[1])) && !/^(?:why (?:he|she|they|you|anyone)|you|him|her|me|doing|being|living)\b/i.test(m[1]) && !(ours(m[1]) && !HOWS.test(m[1]) && !/^(?:my|our) (?:\w+ )*(?:room|house|garden|kitchen|bathroom|bedroom|office|yard)\b/i.test(m[1]))) return yes(best(m[1]), m[1]);
  // "Show me how photosynthesis works", and not "show me how to change the font"
  m = /^(?:show me|let me see|i(?:'d (?:like|love)| want| need) to see|i wish i could see|make me see|(?:can|could) i see|illustrate|animate|demonstrate|draw(?: me| out)?|sketch(?: out)?|see|watch)(?: visually)?(?: (?:step by step|slowly|in detail))? ((?:how|why|what (?:happens?|goes on)) .+)$/i.exec(t);
  if (m && !USING.test(m[1]) && !/^how (?:it|that|this|they|these|those)\b/i.test(m[1]) && !ours(m[1]) && !OF_PC.test(m[1]) && !/^how .+ (?:is|are|was|were) (?:doing|going|looking)$/i.test(m[1])) return yes(/^sketch out|^draw out|\bflows? between\b/i.test(t) ? 'diagram' : 'explain', m[1]);
  return null;
});
const FORM_OF = { do: '', does: 's', did: '' };
/** "how does a jet engine work" as something one can be told: "how a jet engine works" */
function turned(how, does, rest) {
  if (/^(?:is|are|was|were|can|could|has|have|will|would)$/i.test(does)) {
    const thing = DOES.exec(rest)?.[1]; // "is the sky blue": "the sky is blue"
    return `${how.toLowerCase()} ${thing ? `${thing} ${does.toLowerCase()}${rest.slice(thing.length)}` : `${rest} ${does.toLowerCase()}`}`;
  }
  const s = rest.replace(/ (\w+)$/, (_, v) => ` ${v}${FORM_OF[does.toLowerCase()] && !/s$/.test(v) ? (/(?:[sxz]|ch|sh)$/.test(v) ? 'es' : 's') : ''}`);
  return `${how.toLowerCase()} ${s}`;
}
/** For "help me visualize X": what happens is explained, what has a look is painted, and what is only thought gets a moving explanation as well. */
const best = (what) => (/^(?:an?|some) /i.test(what) && !HOWS.test(what) && !idea(head(what)) && !hidden(what) ? 'picture' : idea(what) ? 'explain' : hidden(what) ? 'holo' : /^(?:an?|my|our|some|two|three)\b/i.test(what) ? 'picture' : /^the [A-Z]|^[A-Z]/.test(what) ? 'refs' : 'explain');

/** "Draw an example", "let me see an example of a SWOT analysis" */
function sample(t, now) {
  let m = new RegExp(`^(?:draw|sketch|show|illustrate|walk|see|let me see|(?:can|could) i see|give|visualize|do|work through|i need|i want)(?: out| up)?(?: me)?(?: through)? (?:${THAT} )?(?:with |in |using )?(?:an?|another|one|some)(?: (?:quick|real|simple|small|concrete|worked|visual|good|easy|little|real[- ]life))* examples?(?: (?:of|for|with|using|from|so|to|because) (.+))?$`, 'i').exec(t) || /^(?:illustrate|explain|show(?: me)?|draw) (?:it|that|this) (?:with|using|in|by) an? (?:\w+ )?example()$/i.exec(t);
  if (!m) return null;
  const drawn = /^(?:draw|sketch|illustrate|visualize)/i.test(t), worked = /\bworked example|walk me through/i.test(t), what = /^.*examples? (?:of|for) /i.test(t) ? m[1] || '' : '';
  if (/\bexamples of\b/i.test(t) && !drawn && !idea(what)) return null; // "some examples of brutalist architecture": photos
  if (!what || POINTS.test(subject(what))) return drawn || worked || now.told || now.on ? yes('example', '') : null;
  if (/^(?:give|do|i need|i want)/i.test(t) && !worked && !drawn) return null; // "give me an example of a haiku" is answered in words
  if (/\b(?:haiku|poem|sentence|joke|word|verb|noun|metaphor|simile|quote|email|letter|password|code|function|question)s?\b/i.test(what) || ours(what)) return null;
  return yes('example', what);
}

/** "As a picture", "put it in 3D instead", "no, a drawing": the same thing in another form. */
function swapped(t, no, now) {
  const rid = no || /\binstead\b|\brather\b/i.test(t), s = t.replace(/ instead of (?:that|this|it|a .+|an .+)$/i, ' instead').replace(/ (?:instead|rather|though|please|for me)$/i, '').replace(/ (?:instead|rather)$/i, '').trim(), nicer = /^(.+?),? but (?:a (?:bit|little|lot) )?(?:nicer|prettier|better|more beautiful|fancier|cooler|more (?:visual|colou?rful|polished))(?: looking)?$/i.exec(s), core = (nicer ? nicer[1] : s).replace(/^(?:(?:let's )?(?:try|do|go with|switch to|use|how about|what about|maybe|just|give me|make me|show me|i(?:'d)? (?:want|prefer|like|rather have|rather see|need)|rather)) (?=(?:in |as |an? |the |some |real |actual |photos?|3D|holo))/i, '');
  let form = '', m;
  if (/^(?:some )?(?:pictures|photos|images)$/i.test(core) && now.told) return { act: now.on ? 'switch' : 'see', form: 'refs', subject: '', ref: true };
  // Only the form: "in 3D", "a drawing", "as a flowchart"
  if ((m = new RegExp(`^(?:(as|in|into|like|to|with|using) )?(?:an? |the |some |your )?(${FORM_NP})$`, 'i').exec(core))) {
    form = formNamed(m[2]);
    // "A picture" alone is a scrap of a sentence, "3D" and "real photos" are not.
    if (!(m[1] || rid || nicer || core !== s || now.asked || now.please || form === 'holo' || (form === 'refs' && /real|actual|^(?:pictures|photos|images)$/i.test(s)))) form = '';
  } else if ((m = new RegExp(`^(?:show(?: me)?|do|make|give me|try|turn|put|see|have|get|draw|render|explain|say|let me see|i (?:want|need)|i'd (?:like|love|rather have|rather see)(?: to see)?|i'd rather|(?:can|could|may) (?:i|we) (?:see|get|have)|can i see|convert|change|switch|bring|pull|is there|recreate|redo|paint|sketch)(?: me)? (?:to see )?${THAT}(?: one)?(?: over)? (?:up )?(?:as|in|into|to|like|with|using|on|be)? ?(?:an? |the |some |your )?(${FORM_NP})$`, 'i').exec(core))) form = formNamed(m[1]);
  else if ((m = new RegExp(`^(?:show(?: me)?|do|make(?: me)?|give me|create|draw(?: me)?|build(?: me)?|get me|(?:can|could|may) (?:i|we) (?:see|get|have)|let me see|i (?:want|need)|i'd (?:like|love)|have you got|do you have|got|is there|paint(?: me)?|sketch(?: me)?|how about|render|find(?: me)?)(?: to see)? (?:an? |the |some |any |your |one )?(${FORM_NP}) (?:of|for|from|out of|about) ${THAT}$`, 'i').exec(core))) form = formNamed(m[1]);
  else if ((m = new RegExp(`^(?:an? |some )?(${FORM_NP}) (?:of ${THAT} )?(?:would|might) be (?:better|nicer|great|good|nice|clearer|cooler|easier|more (?:useful|helpful))$`, 'i').exec(core))) form = formNamed(m[1]);
  else if ((m = /^(draw|sketch|doodle|scribble|paint|diagram|chart|graph|plot|map|animate|render|hologram) (?:me )?(.+?)(?: (?:out|up|down|for me|by hand|yourself|real quick|on (?:a|the) board|quickly))*$/i.exec(core)) && POINTS.test(m[2])) form = { paint: 'picture', render: 'holo', hologram: 'holo', animate: 'explain', diagram: 'diagram', chart: 'diagram', graph: 'diagram', plot: 'diagram', map: 'diagram' }[m[1].toLowerCase()] || 'sketch';
  else if ((m = new RegExp(`^(?:draw|sketch|do|make)(?: me)? ${THAT} (?:by hand|yourself|freehand)$`, 'i').exec(core))) form = 'sketch';
  if (!form) return null;
  if (form === 'diagram' && /\b(?:pictures?|photos?)\b/i.test(t) && /real/i.test(t)) form = 'refs';
  const kind = form === 'diagram' ? /\b(?:mind map|flowchart|timeline|(?:bar|pie|line|donut|venn|gantt|org|flow|bubble) ?(?:chart|graph|diagram)|infographic|family tree|roadmap|chart|graph|table)\b/i.exec(t)?.[0].toLowerCase() : '';
  return { act: rid || now.on ? 'switch' : 'see', form, subject: '', ref: true, ...(rid ? { instead: true } : {}), ...(nicer ? { nicer: true } : {}), ...(kind ? { kind } : {}), ...(/\bby hand|yourself|freehand\b/i.test(t) ? { hand: true } : {}) };
}

/** "Draw a flowchart of how an order is handled", "map out the steps to get a passport" */
function drawnOut(t) {
  let m = new RegExp(`^(?:(?:draw|make|give|show|create|sketch|do|design|generate|build|put together|i want|i need|i'd like|(?:can|could|may) i (?:see|get|have)|let me see|see)(?: me| out| up)*(?: to see)? )?(?:an? |the |some |one |quick |simple |nice |little )*(${CHART}) (?:of|for|about|on|showing|from|that shows|comparing) (.+)$`, 'i').exec(t);
  if (m && !/^(?:top|hit)\b/i.test(t) && !/\bcharts\b/i.test(m[1]) && !POINTS.test(subject(m[2]))) return yes('diagram', m[2], { kind: m[1].toLowerCase(), own: true });
  m = /^(?:map out|chart out|graph|plot|diagram|sketch out|lay out|outline visually|chart(?! (?:topping|(?:a|the|my|our) (?:course|path|way)))) (?!the (?:text|page|table|slide))(.+)$/i.exec(t);
  if (m && /^(?:some |a little |any )?(?:time|space|room|day)\b|\b(?:call|meeting|appointment|visit)s?\b/i.test(m[1])) return null; // "sketch out some time for me"
  if (m && /^my /i.test(m[1]) && /, ?(?:\d|(?:one|two|three|four|five|six|seven|eight|nine|ten|twenty|a hundred)\b)/i.test(m[1])) return null; // "chart my weight, 182": something to write down
  return m && !POINTS.test(subject(m[1])) && !/\b(?:drive|key|network drive)\b/i.test(m[1]) ? yes('diagram', m[1], { own: true }) : null;
}

const IMAGINED = '(?:riding|drinking|eating|wearing|flying|dancing|playing|fighting|chasing|holding|surfing|swimming|walking|sitting|standing|sleeping|reading|driving|jumping|floating|cooking|painting|singing|climbing|made of|made out of|with (?:wings|a hat|sunglasses|a jetpack|laser))';
/** What nobody has a photo of: posters, ideas, a knight riding a snail. */
function imagined(t) {
  const other = new RegExp(`^what if ${THAT} (?:was|were|is|had|would be) (.+?),? (?:(?:can|could|would) you )?(?:please )?(?:show me|draw it|paint it|let me see(?: it)?)$`, 'i').exec(t);
  if (other) return yes('picture', '', { how: /\bhad\b/i.test(t) ? `with ${other[1]}` : other[1] });
  let m = /^(?:mock up|do (?:me )?(?:a )?mock up of|make (?:me )?(?:a )?mock up (?:of|for)|(?:a )?mock up (?:of|for)|(?:give|show)(?: me)? (?:a )?mock up (?:of|for)) (.+)$/i.exec(t);
  const own = /^(?:(?:do|make|draw|give me|show me|i (?:want|need)|let me see) )?(?:me )?(?:an? )?((?:(?:quick|rough|little|small|pencil|simple|nice) )*(?:sketch|drawing|doodle)) (?:of|with) (.+)$/i.exec(t);
  if (own && !POINTS.test(subject(own[2]))) return yes('sketch', own[2]);
  if (m && !/\b(?:website|web ?page|landing page|app|screen|interface|ui)\b/i.test(m[1])) return POINTS.test(subject(m[1])) ? yes('picture', '') : yes('picture', m[1]);
  if ((m = /^imagine (.+?),? (?:and |then |now )?(?:show|draw|paint|visualize)(?: it| that| me| them)*$/i.exec(t))) return yes('picture', m[1]);
  if ((m = /^(?:so )?(?:i have|i've got|i got|there's|i had) (?:this |an? |the )?(?:\w+ )?(?:idea|vision|dream|concept|picture in my (?:head|mind)) (?:of|for|about) (.+?),? (?:(?:and |so |but )?(?:can|could|would) you |please |and )?(?:show|draw|paint|visualize|help|mock)\b.*$/i.exec(t))) return yes('picture', m[1]);
  m = new RegExp(`^(?:show me|let me see|i(?:'d (?:like|love)| want| would love) to see|(?:can|could) i see|i want|give me) ((?:an?|two|three|some) (?:[\\w'-]+ ){1,4}?${IMAGINED}\\b.*)$`, 'i').exec(t);
  return m && !OF_PC.test(m[1]) && !/\b(?:man|woman|person|people|guy) (?:who|that)\b|\b(?:tutorial|guide|list|review)\b/i.test(m[1]) ? yes('picture', m[1]) : null;
}

// Not a sentence that anybody foresaw, but one that says nothing else: every word of it is about wanting and showing, and one
// names a form. "Could you maybe show me that with some kind of animation", "throw that in a flowchart".
const FRAME = new Set(`chance possible any a an the some any one kind sort type of little quick nice proper small bigger more bit maybe really just actually probably definitely please me us i i'd i'm we you can could would will may might want wants need needs like love wish get gets got give gives have has see show shows showing make makes making do does did be put puts turn throw pull bring find draw drop lay up out in on into as with to for so that this it them those these which and then now instead rather better best easier clearer way version form format something understand understanding brain head mind mine my follow learn think works work help helps if there let let's try go over way honestly guess wait hang hold here real simple okay what about how`.split(/\s+/));
const LOOSE = new RegExp(`(?:^|(?<=\\b(?:an?|some|any|as|in|into|with|to|more|need|needs|of|like|the|one|get|want|have|kind|sort|little|quick|nice|simple|me|be) ))(${FORM_NP}|visual (?:way|version|form|aid|explanation)|pictures?|photos|visuals?|illustrations?|animated)\\b`, 'i');
const ASKS = /\b(?:chance|possible|show|give|get|make|turn|put|do|throw|pull|see|draw|needs?|want|could|can|would|please|instead|better|love|wish|help|works?|try)\b/i;
function loosely(t, now) {
  if (t.split(' ').length > 26 || /^(?:is|are|was|were|does|did|who|where|when|why|which|whose|if)\b/i.test(t) || !ASKS.test(`${t}${now.asked ? ' please' : ''}`) || /\b(?:like|love|likes|loved|liked) (?:that|this|the|your|it|these|those)\b/i.test(t)) return null;
  const m = LOOSE.exec(t);
  if (!m) return null;
  const word = m[1], before = t.slice(0, m.index).trim(), after = t.slice(m.index + word.length).trim(), plain = (s) => !s || s.toLowerCase().replace(/[^\p{L}' ]+/gu, ' ').split(' ').filter(Boolean).every((w) => FRAME.has(w));
  if (!plain(before)) return null;
  const form = /^(?:pictures?|visuals?|illustrations?|visual |animated)/i.test(word) ? (/^picture$/i.test(word) && /\b(?:draw|make)\b/i.test(before) ? 'picture' : '') : formNamed(word);
  const of = /^(?:of|for|about|on|that shows?|showing|that explains?|explaining|to show|with) (.+)$/i.exec(after), what = of && subject(of[1].replace(/,? (?:make|draw|paint) (?:me )?one$/i, ''));
  if (what && form === 'example') return null; // see sample()
  if (what && !POINTS.test(what) && !plain(what)) return !HOWS.test(what) && (ours(what) || OF_PC.test(what)) || ALBUM.test(t) ? null : yes(form || (HOWS.test(what) || idea(what) ? 'explain' : 'refs'), what);
  return plain(after) && (now.told || now.on) ? { act: 'see', form, subject: '', ref: true } : null;
}

/** What is asked for in their own words before the wish: "okay I hear you but I kind of need to see it". */
const gist = (t) => t.replace(/^(?:okay |ok |yeah |right )?(?:i (?:hear|get|see) (?:you|it|that)|that's (?:nice|great|fine|good)|interesting|got it|fair enough|makes sense),? (?:but |and |so |though )/i, '').replace(/^(?:hang on|hold on|wait(?: a (?:second|minute|moment))?|one (?:second|moment))[, ]+(?:but |so )?/i, '').replace(/^i(?:'m| am) (?:still )?(?:confused|lost|not following),? (?=(?:can|could|would|show|draw))/i, '');

/**
 * @param text what they said
 * @param now.told he has told them something lately   now.on what of his is up: 'explain' | 'diagram' | 'picture' | 'sketch' | 'holo' | 'refs' | 'build' | ''
 * @returns null, or { act, form, subject, ref }
 *   act      'see', 'switch' (what is up, in another form), 'deeper' and 'simpler' (more of what he told)
 *   form     one of FORMS; '' or 'look' when they name none: form.js has to say
 *   subject  what it is about, '' when it is about "that" (`ref`)
 *   how      "in the snow"   inside: they want to look into it   nicer, kind: of a diagram   mine: it is about something of theirs
 *   instead  the old one is not wanted any more   sure: false when only the model can settle it   own: another skill does this by itself
 */
function visualWish(text, before = {}) {
  // "No hologram, a drawing", "turn the diagram into a hologram": what is up is "it".
  const raw = String(text || '').replace(/^((?:\w+,? )?)no (?:picture|drawing|diagram|hologram|photos?|chart|sketch),? (?:but |just )?(?=an? |in 3D)/i, '$1no, ').replace(/\bthe (?:hologram|diagram|chart|graph|drawing|picture|painting|sketch|photo) (?=(?:into |to |as )?(?:an? (?:\w+ )?(?:hologram|3D model|diagram|chart|graph|drawing|picture|painting|sketch|photo|timeline|flowchart|table)\b|in 3D\b))/i, 'it '), now = { ...before, please: /\bplease\W*$/i.test(raw) };
  if (!raw.trim() || raw.length > 260) return null;
  if (limits(raw)) return null; // "and no photos of the kids" is about what he makes, and no wish to see some
  if (THEIRS.test(raw.trim().replace(/[’‘]/g, '\''))) return null;
  const { text: said, no } = clean(raw), t = gist(clean(gist(said)).text);
  if (!t) return null;
  const said2 = raw.replace(/[’‘]/g, '\'');
  if (IDIOM.test(t) || (IDIOM.test(said2) && !/show me|picture of how/i.test(said2))) return null;
  for (const re of MARKS) if (re.test(t)) return { act: 'see', form: 'marks', subject: /^(?:it|that|this|them|to click|me .*)$/i.test(marked(t)) || POINTS.test(marked(t)) ? '' : marked(t).replace(/^/, /^(?:the|my) /i.test(marked(t)) ? '' : 'the '), ref: false, own: true };
  if (/\b(?:don't|do not|no need to|never|stop) (?:\w+ )?(?:draw|show|explain|build|paint|sketch|visualize)\b/i.test(t) && !/show me|don't (?:get|see|understand)/i.test(t)) return null;
  const about = !!(now.told || now.on);
  const swap = swapped(t, no, now);
  if (swap) return about || now.selected || /\b(?:this|that|it|these|those|them)\b/i.test(t) ? swap : null;
  const more = moreOf(raw) || moreOf(t);
  const show = (/\blooks? like\b/i.test(t) && !/\bin practice\b/i.test(t) && looks(t)) || sample(t, now) || visual(t);
  if (show?.ref && !about && !now.selected && /\b(?:can't|cannot|can not) see (?:it|this|that|them)\W*$/i.test(raw.replace(/[’‘]/g, '\''))) return null; // that is about the window
  if (show) return show.ref && !about && !now.selected && !/\b(?:this|that|it|these|those|visual|picture)\b/i.test(t) ? null : show;
  if (more && (!['why', 'on', 'meaning'].includes(more.kind) || /more about how/i.test(t)) && (about || now.selected)) return { act: ['simpler', 'lost'].includes(more.kind) ? 'simpler' : 'deeper', kind: more.kind, form: more.kind === 'example' ? 'example' : 'explain', subject: '', ref: true, own: true };
  if (ON_IT.test(t) && !HUNG.test(t)) return null;
  const found = built(t) || looks(t) || space(t) || photos(t) || drawnOut(t) || imagined(t);
  if (found) return found.form === 'picture' && found.ref && now.on === 'picture' ? { ...found, act: 'see', own: false } : found;
  // "I'm having a hard time following, any chance of a visual", "what is a monstera, show me a photo": the wish is the last part.
  const cut = before.half ? -1 : t.lastIndexOf(', ');
  if (cut > 3) {
    const first = t.slice(0, cut), of = /^(?:(?:do you know |tell me )?(?:what|who)(?:'?s| is| are| was| were)) (?!(?:the|my|your|this|that|going|up|happening)\b)(.+)$/i.exec(first), w = visualWish(t.slice(cut + 2), { ...before, told: before.told || !!of, half: true });
    if (w && w.ref && !w.own && !before.selected) {
      if (of && !ours(of[1]) && !OF_PC.test(of[1])) return { ...w, act: 'see', subject: subject(of[1]), ref: false };
      if (about && /^(?:i|we|this|that|it|sorry|no|yeah|yes|well|hm+)\b/i.test(first)) return w;
    }
  }
  const loose = loosely(t, now);
  const p = newPicture(raw, { desk: true }) || newPicture(t, { desk: true }); // a logo is a picture too, though the design desk makes it and not the painter
  if (loose && !(loose.subject && p)) return loose;
  if (p) return yes(/\b(?:doodle|sketch|scribble|by hand|yourself|pencil)\b/i.test(t) ? 'sketch' : 'picture', p.wish.replace(/^(?:draw|paint|sketch|doodle|illustrate|make|create|generate|design|produce) (?:me |us )?/i, '').replace(/^(?:an? |some )?(?:quick |concept |nice )*(?:picture|image|painting|drawing|sketch|illustration|photo)s? of /i, '').replace(/ (?:yourself|by hand|in pencil)$/i, ''), { own: true });
  return null;
}

module.exports = { visualWish, FORMS, POINTS, formNamed, turned, best };
