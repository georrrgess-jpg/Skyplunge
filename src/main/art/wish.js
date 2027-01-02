'use strict';
// Which sentences ask for a picture, or for a change to the one just made.
// Only what is plain and complete is taken here; anything that needs the
// screen, the conversation or a plan is left to the model.
const { remembered } = require('../later');
const { late } = require('../late');
const { findStyle } = require('./styles');
const { designed, facts } = late(() => require('../craft/wish'));

const LEAD = /^(?:(?:(?:hey|hi|ok(?:ay)?)[ ,]+)?bob(?! ross\b)[ ,.!]+)?(?:(?:please|now|so|then|ok(?:ay)?|well|um+|uh+|hey|actually|hmm|oh|great|nice|cool|perfect|thanks|thank you)[ ,.!]+)*(?:(?:can|could|would|will) you (?:please |maybe |quickly |just |kindly )*|i(?:'d| would) (?:like|love) you to |i want you to |i need you to |let'?s (?:see you )?|go ahead and |try to |you can )?/i;
const TAIL = /(?:[ ,]+(?:please|for me|thanks|thank you|bob|now|if you can|if you could|if possible))+[.!?]*$/i;

// Names of pictures. The first are made and never looked for; "picture" and "photo" can also be found or taken.
const MADE = '(?:drawing|painting|sketch|illustration|doodle|logo|icon|sticker|poster|emoji|comic(?: (?:panel|strip|page))?|cartoon|colou?ring (?:page|sheet|picture)|wallpaper|desktop background|phone background|pattern|watercolou?r|portrait|landscape|still life|artwork|piece of art|pixel art|line art|mural|flyer|avatar|mascot|birthday card|greeting card|christmas card|thank[- ]you card|invitation|book cover|album cover|blueprint|t-?shirt design|banner)';
const SEEN = '(?:picture|image|photo|photograph|pic|visual|render(?:ing)?|scene|artwork|art)';
const COUNT = '(?:an?|the|one|two|three|four|some|a few|a couple of|another|my|our)';
const HOW = '(?:[\\w\'-]+ ){0,5}?';

// Boxes and arrows, numbers and plans: that is the board's other half.
const DIAGRAM = /\b(?:flow ?-?charts?|charts?|diagrams?|graphs?|mind ?-?maps?|time ?-?lines?|org(?:ani[sz]ation(?:al)?)? charts?|venn|gantt|uml|er model|schemas?|schematics?|infographics?|tables?(?! (?:with|full|set|lamp|tennis))|spreadsheets?|pie|plots?|histograms?|scatter|dashboards?|wire ?-?frames?|mock-?ups?|floor ?-?plans?|family tree|decision tree|tree diagram|site ?map|road ?-?map|(?:network|system|software|cloud) architecture|architecture (?:of|for) (?:the|my|our|a) (?:app|system|network)|user journey|swim ?-?lane|sequence|circuit|formula|equation|steps? (?:of|for|to)|process(?:es)?\b|workflow|pipeline|hierarchy|comparison|pros and cons|(?<!treasure |fantasy |mind)\bmaps?|signatures?|passwords?|qr ?-?codes?|bar ?-?codes?|calendars?|plans? (?:of|for)|how (?:to |do |does |it |the |an? |my |our |\w+ (?:is|are|work|works|gets?|goes) ))/i;
// The kinds that also name a thing in the world count only as a scheme: a funnel cake, the pyramids of Giza and a motorcycle stay pictures.
const SCHEME = /\b(?:funnels?(?! (?:cake|web|cloud))|pyramids? of (?!giza|egypt|cheops|khufu|teotihuacan|the (?:sun|moon))|(?:food|needs|maslow'?s?|population|energy|test(?:ing)?|learning) pyramid|(?:cycles? of|(?:life|water|rock|carbon|nitrogen|product|sleep|cell|business|krebs|moon|lunar|season(?:al|s)?|economic) ?-?cycles?)|swot|matrix(?! movie)|matrices|\d ?x ?\d|quadrants?|networks?|neural nets?|kanban|scrum|(?:user|data|work|cash|money|process|task|screen|log ?-?in|sign ?-?up|check ?-?out) ?-?flows?|progress (?:bars?|rings?|meters?)|(?:food|supply|value|block) ?-?(?:chains?|webs?)|(?:house|home|kitchen|room|bedroom|seating|garden|building|apartment|flat|office|site|ground|street|lesson|project|business|marketing|meal|test) (?:plans?|layouts?)|wiring|feedback loops?|state machines?|algorithms?|data ?-?(?:models?|bases?)|(?:file|folder|probability|phylogenetic|tournament) (?:trees?|structures?|brackets?)|chain of command|(?:stages|phases|levels|layers|parts|types|kinds|structure|anatomy|breakdown|overview|summary) of|cross[- ]?sections?|label(?:l?ed|s)|differences? between|bell curve|sine waves?|parabolas?|number lines?|axis|axes|coordinate system|leader ?-?boards?|score ?-?boards?|time ?-?tables?|check ?-?lists?|to-?do lists?|agenda|itinerary)\b|^(?:an? |the )?(?:pyramid|cycle)$/i;
// What has no look of its own can only be drawn as a scheme. A poster about it is still a poster.
const IDEA = /\b(?:journeys?|rankings?|tally|supply and demand|structures?|budgets?|sales|revenues?|profits?|expenses?|costs?|strateg(?:y|ies)|concepts?|theor(?:y|ies)|percent(?:age)?|growth|statistics|votes?|relationships?|schemes?|methods?|frameworks?|set-?ups?|organi[sz]ations?|(?:from|of) \d+ (?:to|out of) \d+)\b|\d ?%|\b(?:plan|(?<!solar |star )system|model|scale|ladder of \w+|stairs of \w+)$/i;
// Marks on what is on the screen, and bare geometry, are the pen's.
const MARK = /^(?:an? |the |two |some |another )?(?:(?:big|small|little|red|green|blue|yellow|orange|purple|pink|black|white|thick|thin|bold|bright|dashed|dotted|straight|curved|long|short|simple|large|huge|tiny) )*(?:circles?|arrows?|lines?|box(?:es)?|squares?|rectangles?|triangles?|ovals?|ellipses?|rings?|dots?|x|cross|check ?-?marks?|ticks?|underline|highlight|bracket|frame|border|outline|speech bubbles?|bubble|grid|shapes?|curves?|spirals?|hexagons?|pentagons?|polygons?)\b(?! (?:of (?:friends|life|fire|light|trees|birds|fish|flowers|stones)|dancer|train|office|car|jump))/i;
const AT_SCREEN = /\b(?:(?:around|under|underneath|next to|beside|over|above|below|on top of|pointing (?:at|to)|through|between|from|to|at|on) (?:the|this|that|these|those|my) (?:\w+ ){0,3}?(?:buttons?|words?|texts?|title|heading|headline|sentence|paragraph|link|icon|menu|tab|window|field|box|cell|row|column|page|website|image|picture|photo|price|total|number|name|email|answer|error|result|cursor|mouse|toolbar|taskbar|corner|logo|graph|chart|table|map|video|form|line|area|part|section|item|option|checkbox)s?)\b/i;
// Programs that he would have to work in.
const PROGRAM = /\b(?:in|into|on|using|with|inside|open|to) (?:the |my |a |an |new |ms |microsoft |google |adobe |this |that |empty )*(?:paint(?! ?brush|ed)\b(?! (?:on|splash|drip))|word|powerpoint|excel|photoshop|canva|figma|illustrator|gimp|procreate|one ?note|outlook|gmail|email|whiteboard|docs?|document|page|spreadsheet|sheet|paint\.net|krita|inkscape|notepad|file|folder|website|web ?page|browser|chat|message|code|html|css|svg|python|app|form|cell|blender|sketchup|autocad)\b/i;
// Needs the conversation, the screen or knowledge of their life.
const CONTEXT = /\b(?:this|these|those|here|same|above|below it|previous|earlier|last time|as before|like before|you see|i see|on (?:the|my) (?:left|right|page|website)|i (?:just )?(?:said|told|wrote|mentioned|sent|have|had|am)|we (?:talked|discussed|just)|selected|highlighted|copied|clipboard|attached|open (?:window|tab|document)|current(?:ly)?|my (?:screen|desktop|notes?|file|document|email|story|text|poem|essay|homework|report|data|sales|numbers|schedule|calendar|room|kitchen|house|home|face|cat|dog|pet|car|garden|son|daughter|wife|husband|family|girlfriend|boyfriend|friend|team|boss|baby|kids?)|me and|(?:of|with|like) (?:me|us|myself|him|her|them|it|you|yourself)(?: |$))\b|\b(?:draw|paint|sketch|illustrate) (?:it|him|her|them|that|me|us|one|yourself|you)$|^(?!.*\bwith\b)(?:\w+ ){1,6}(?:on|to|over|around|under|above) (?:him|her|them|it)$|\bself[- ]?portrait\b|\bmy (?:grand\w+|mother|father|mum|mom|dad|parents|sister|brother|uncle|aunt|cousin|neighbou?r|teacher|class|school|office|desk|street|town)\b|\b(?:no wait|i mean|scratch that|or rather|no sorry|sorry)\b|\b(?:bigger|smaller|larger)$/i;
// "Then" and what follows is a plan.
const PLAN = /\b(?:then|after that|afterwards|and (?:then |also )?(?:put|save|send|email|open|print|post|upload|paste|attach|insert|add|set|use|share|copy|show|tell|write|make|create|search|find|explain|go|play|turn|change|move|close|download|drag|name|call it|text|message|give))\b|\buntil\b|\bevery (?:day|hour|morning|week|time)\b|\bwhen(?:ever)? (?:i|you|it)\b/i;
// Words for drawing that mean something else.
const IDIOM = /\b(?:sketch (?:comed\w+|shows?|groups?|is|was)|random (?:number|name|card|winner)|draw(?:ing)? (?:straws|up|out|on (?:my|your|the) (?:experience|savings)|attention|near|closer|in\b|back|from|upon|(?:an?|the|some|any|my|your|me a|me|\w+)? ?(?:conclusions?|curtains?|blinds?|blank|bath|breath|blood|money|cash|salary|pension|winners?|names?|cards?|numbers?|lots?|straws?|tickets?|crowd|distinction|parallels?|comparisons?|inspiration|sword|gun|water|battery|weapon|bow|power|fire|line in the sand|short straw)\b(?! (?:with|of|that|for|in|on|wearing|made|splash|lil|fall)))|paint (?:the town|(?:the|my|a|our) (?:wall|fence|door|room|house|bedroom|kitchen|ceiling|nails)s?\b)|sketch out|illustrate (?:my|the|your|this|that|how|why|what)\b|over ?draw|rain ?check)/i;
const REAL_THE = /^(?:the )(?:sun|moon|sea|ocean|sky|stars|solar system|earth|planets?|universe|night sky|northern lights|milky way|alps|himalayas|rainforest|jungle|desert|beach|mountains|seaside|arctic|ocean floor|devil|tooth fairy|easter bunny|big bad wolf|three little pigs|loch ness monster|grim reaper|mona lisa|four seasons|zodiac|countryside)\b/i;
const FOR_WHOM = /\bfor (?:my|our|the|a|an|his|her|their|your) .*$/i;

const SURPRISE = ['a fox with a lantern in a snowy forest at night', 'a lighthouse at dawn with birds', 'a hot air balloon over mountains at sunset', 'a sleeping cat on a roof under the full moon', 'an owl in an autumn forest', 'a whale in a galaxy with stars', 'a little cabin by a lake with northern lights', 'a turtle in a coral reef'];

// "Something spooky": a scene for each mood, of things that he can also draw by himself.
const MOODS = [
  [/^(?:spooky|scary|creepy|haunted|eerie|halloween ?y?|for halloween)$/, ['a haunted house on a hill at night with bats', 'an owl in a dark forest under a full moon', 'a black cat on a pumpkin at night']],
  [/^(?:funny|silly|goofy|weird|crazy|hilarious|to make me laugh)$/, ['a cat on the moon', 'a mouse and an elephant', 'a penguin on a beach', 'three owls in a tree']],
  [/^(?:cute|adorable|sweet|cuddly|fluffy)$/, ['two kittens in a flower meadow', 'a bunny on a mushroom', 'a sleeping puppy in a meadow']],
  [/^(?:calm|calming|peaceful|relaxing|quiet|soothing|cosy|cozy)$/, ['a little cabin by a lake with northern lights', 'a sailboat on a calm sea at sunset']],
  [/^(?:christmassy|christmas ?y?|festive|wintry|for christmas)$/, ['a christmas tree in the snow at night with gifts', 'a snowman in front of a cabin in the snow at night']],
  [/^(?:romantic|lovely|for valentine'?s(?: day)?)$/, ['two ducks on a lake at sunset with hearts', 'a sailboat on the sea at sunset with a heart']],
  [/^(?:happy|cheerful|joyful|sunny|colou?rful|bright)$/, ['a hot air balloon over a flower meadow with a rainbow', 'sunflowers in a field on a sunny day']],
  [/^(?:sad|lonely|melancholic|gloomy)$/, ['a boat on the sea in the rain', 'a tree on a hill in the rain']],
  [/^(?:magical|enchanted|dreamy|whimsical|fairy ?-?tale)$/, ['a unicorn in a forest at night with stars', 'a castle on a hill at dawn with a rainbow']],
  [/^(?:spacey|cosmic|futuristic|sci-?fi|out of this world)$/, ['a rocket flying past a planet with rings', 'a robot on the moon with stars']],
  [/^(?:blue|in blue)$/, ['a blue whale in the sea']], [/^(?:green|in green)$/, ['a frog on a lily pad in a pond', 'a green turtle in a forest']],
  [/^(?:red|in red)$/, ['a red barn in a field at sunset', 'red mushrooms in a forest']], [/^(?:yellow|in yellow)$/, ['sunflowers in a field on a sunny day']],
  [/^(?:pink|in pink)$/, ['a pink tulip field at sunrise', 'a pink pig in a flower meadow']], [/^(?:purple|in purple)$/, ['a purple butterfly over a lavender field']], [/^(?:orange|in orange)$/, ['a fox in an autumn forest']],
];
const ANY = '(?:something|anything|whatever|a surprise)';
const NEUTRAL = /\b(?:nice|cool|good|great|fun|beautiful|pretty|lovely|amazing|random|creative|interesting|awesome|special|new|really|very|super|simple|quick|small|little|a bit|kind of|you (?:like|want|love|fancy|feel like)|comes? to mind|now|today|on|and|just|different|surprising|of your choice)\b/gi;
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];

/** "Something spooky", "anything with cats": what to draw then, or null when the words are not understood. */
function surprise(what) {
  const rest = what.replace(new RegExp(`^${ANY}\\b`, 'i'), '').trim();
  if (/\b(?:else|about|for (?!halloween|christmas|valentine)|like(?<!you like|feel like)|from|that|to(?! mind| make me laugh))\b/i.test(rest)) return null;
  const [, thing] = /^(?:really |very |nice |cool |fun )*(?:with|showing|involving) (.+)$/i.exec(rest) || [];
  if (thing) return /^(?:me|you|it|us|them|him|her|this|that|the|my|your)\b/i.test(thing) ? null : { wish: thing };
  const style = findStyle(rest), words = (style ? rest.replace(style.said, ' ').replace(/\b(?:in|as|style|an?)\b/gi, ' ') : rest).trim().toLowerCase();
  const mood = MOODS.find(([re]) => re.test(words) || re.test(words.replace(NEUTRAL, ' ').replace(/\s+/g, ' ').trim()));
  if (!mood && words.replace(NEUTRAL, '').trim()) return null;
  return { wish: `${style ? `${style.name} of ` : ''}${pickOne(mood ? mood[1] : SURPRISE)}`, surprise: true };
}

const clean = remembered((text) => String(text).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim());
/** The request itself, without "hey Bob, could you please" and "for me, thanks". */
const core = remembered((text) => {
  let t = clean(text).replace(/[.!?\s]+$/, '');
  for (let k = 0; k < 3; k++) t = t.replace(TAIL, '');
  return t.replace(LEAD, '').trim();
});

const VERB = new RegExp(`^(draw|sketch|paint|doodle|illustrate) (?:me |us |up )?(?:(?:a |another |some )?(?:quick |nice |beautiful |small |little |simple |cute |new )*(?:picture|image|drawing|painting|sketch|illustration|doodle)s? (?:of|with|showing|where) )?(.+)$`, 'i');
const MAKE = new RegExp(`^(?:make|create|generate|design|produce|render|do|craft) (?:me |us )?(${COUNT} ${HOW}(?:${MADE}|${SEEN})s?\\b.*)$`, 'i');
const WANT = new RegExp(`^(?:i (?:want|need|would like|'d like)|i'd (?:like|love)|give me|how about|what about|show me|get me) (${COUNT} ${HOW}${MADE}s?\\b.*)$`, 'i');
const BARE = new RegExp(`^((?:an? )?${HOW}${MADE} (?:of|for|with|showing) .+)$`, 'i');
const ON_SCREEN = /,? ?\b(?:(?:right |directly |straight )?on(?:to)? (?:my|the) (?:screen|desktop)(?: itself)?|on screen|(?:down |up )?(?:in|at|on|into|to) (?:the |a |one )?((?:(?:top|bottom|upper|lower|left|right|middle|cent(?:er|re))[ -]?(?:hand )?)*)(?:corner|side|edge|part|half)? ?of (?:my|the) screen)\b/i;
/** Which part of the screen they name: -1 to 1 across and down, or 'corner' for any. */
function placeOf(t) {
  const [all, where] = ON_SCREEN.exec(t) || [];
  if (where === undefined) return null;
  const across = /left/i.test(where) ? -1 : /right/i.test(where) ? 1 : 0, down = /top|upper/i.test(where) ? -1 : /bottom|lower/i.test(where) ? 1 : 0;
  if (/corner/i.test(all)) return across && down ? { across, down } : { corner: true, across, down };
  return { across, down };
}

// "Show me three versions of a fox logo": the number comes first, and what is wanted after it. "Of my letter" is no picture.
const SEVERAL = new RegExp(`^(show|give|get|make|create|design|draw|paint|sketch|do|i(?:'d like| want| need))(?: me| us)? (?:to see )?(two|three|four|[234]|a few|a couple of|some|several) (?:(?:different|quick|new) )*(?:versions?|variations?|options|drafts?|takes|designs) (?:of|for|on) (an? .+)$`, 'i');
const PICTURE_OF = new RegExp(`^an? ${HOW}${MADE}(?: (?:for|of|with|about|in|on|that|saying|says|called|showing) .+)?$`, 'i');
function several(t) {
  const [, verb, many, what] = SEVERAL.exec(t) || [];
  if (!what) return null;
  if (new RegExp(`^an? ${MADE}$`, 'i').test(what)) return ''; // a logo of what? That is a question back
  const by = /^(?:draw|paint|sketch)$/i.test(verb) ? verb : PICTURE_OF.test(what) ? 'make' : '';
  return by && `${by} ${what} in ${/^some$/i.test(many) ? 'a few' : many.replace(/ of$/i, '')} versions`;
}

/** Is it a wish for a new picture that can be granted as it stands? @param desk also one that the design desk makes  @returns { wish, screen, place, hand } or null */
function newPicture(text, { desk = false } = {}) {
  const said = clean(text), plain = core(text), many = several(plain), t = many ?? plain;
  if (!t || t.length > 600 || /^(?:how|what|why|when|where|who|which|is|are|do|does|did|should|shall|have|has|was|were|if)\b/i.test(t) || /\?$/.test(said) && !/^(?:(?:hey |ok(?:ay)? )?bob,? )?(?:please )?(?:can|could|would|will) you\b/i.test(said)) return null;
  // What carries a date, a name or figures, and every invitation, flyer and logo, is set by the design desk: whoever paints writes no words.
  // Several to choose from are what the easel is for, as long as nothing has to stand on them.
  if (!desk && designed(said) && (!many || facts(said)) && !/^(?:draw|paint|sketch|doodle|illustrate)\b/i.test(t)) return null;
  const screen = ON_SCREEN.test(t), place = placeOf(t), s = t.replace(ON_SCREEN, '').replace(/\s+/g, ' ').trim();
  const [, verb, thing] = VERB.exec(s) || [];
  let what = thing;
  if (!what) {
    const made = MAKE.exec(s) || WANT.exec(s) || (BARE.test(s) && !/\b(?:find|search|open|delete|take|share|send)\b/i.test(s) ? BARE.exec(s) : null);
    if (!made) return null;
    what = made[1];
    // "Make a picture bigger", "create an image file", "make a logo smaller": about one that exists.
    const kind = new RegExp(`\\b(?:${MADE}|${SEEN})s?\\b`, 'i').exec(what), after = what.slice(kind.index + kind[0].length).trim();
    if (/^(?:file|folder|album|frame|gallery|editor|viewer|format|link|element|tag|copy|slideshow|book|app|library|search|bigger|larger|smaller|darker|brighter|the|my|into|to|as|bold|fit|full)\b/i.test(after)) return null;
    if (/^(?:the|my|our)\b/i.test(what)) return null;
    if (/^(?:show me|get me)/i.test(s) && !/\b(?:drawing|painting|sketch|illustration|watercolou?r)\b/i.test(kind[0])) return null;
    // Something to show must be named: "make a logo" alone is a question back.
    const before = what.slice(0, kind.index).replace(new RegExp(`^${COUNT}\\b`, 'i'), '').replace(/\b(?:nice|new|good|great|cool|beautiful|simple|quick|professional|modern|cute|really|very|big|small|little|better|custom|digital|colou?rful|high|quality|detailed)\b/gi, '').trim();
    if (!after && !before) return null;
    if (/^(?:with|in|for|on) (?:it|the|a|an|my|our)?\s*$/i.test(after)) return null;
  }
  if (!what || /\b(?:e-?mails?|letters?|messages?|newsletters?|announcements?|essays?|documents?|presentations?|spreadsheets?|surveys?|meetings?|contests?)$/i.test(what.replace(/ (?:for|to|about|with|of|that|which|on) .*$/i, ''))) return null; // "design me a logo contest announcement email"
  // "Draw what is on the screen": the words point at something that only the model can see. "Draw all the icons on my screen" as well.
  if (/^(?:what(?!ever)|which|who|whom|where|how|when|why|that|this|these|those|it|its|everything|both|each|every)\b/i.test(what) || /\b(?:of|with|like|showing|from) (?:what|whatever|everything|which)\b/i.test(what) || (screen && /^all\b/i.test(what))) return null;
  if (IDIOM.test(t) || DIAGRAM.test(t) || SCHEME.test(what) || (verb && IDEA.test(what)) || MARK.test(what) || AT_SCREEN.test(s) || PROGRAM.test(s)) return null;
  const about = what.replace(FOR_WHOM, ''); // "a card for my mum" needs no knowledge of her
  // Quoted words are to be written, not understood.
  const words = about.replace(/["“][^"”]*["”]|'[^']{2,}'(?= |$)/g, '""').replace(/\b(?:that )?(?:says|saying|reads|reading|called|titled|named) .*$/i, '');
  if (CONTEXT.test(verb ? `${verb} ${words}` : words) || PLAN.test(s.replace(/["“][^"”]*["”]/g, '""'))) return null;
  if (new RegExp(`^${ANY}\\b`, 'i').test(what)) {
    const s = surprise(what);
    return s && { ...s, screen, place, hand: true };
  }
  if (verb && /^(?:the)\b/i.test(what) && !REAL_THE.test(what) && !/^the [A-Z]/.test(what)) return null;
  // One loose word may be a piece of a sentence that was cut off, unless it is a thing or a name.
  if (verb && !/^(?:an?|the|some|two|three|four|five|six|seven|eight|nine|ten|\d+|many|lots of|my|our|another)\b/i.test(what) && !/^[A-Z]/.test(what) && !/s\b/.test(what.split(' ').slice(0, 3).join(' ')) && !/\b(?:in|on|at|with|under|by|and)\b/.test(what)) return null;
  if (/\b(?:a|an|the|of|with|and|in|on|for|to|that|is|by|at|or|my|says|saying)$/i.test(t) && !/\b(?:says|saying|reads) \w+ .*\w+$/i.test(t)) return null; // still speaking
  if (new RegExp(`^${COUNT} (?:\\w+ )?(?:${MADE}|${SEEN})s?$`, 'i').test(what) && /^(?:an? |some |the )?(?:nice |good |new |quick |big |little |beautiful )?(?:picture|image|photo|drawing|painting|sketch|illustration|doodle|scene|artwork|art|logo|icon|sticker|poster|visual)s?$/i.test(what)) return null;
  // "A picture of the receipt" means one that they can see.
  const of = /\b(?:of|showing|with) (the .+)$/i.exec(words);
  if (of && !REAL_THE.test(of[1]) && !/^the [A-Z]/.test(of[1]) && new RegExp(`\\b(?:${MADE}|${SEEN}) (?:of|showing|with) the\\b`, 'i').test(s)) return null;
  return { wish: verb ? `${verb.toLowerCase()} ${thing}` : s, screen, place, hand: !!verb };
}

// ---------------------------------------------- about the picture that is there ---
const PIC = '(?:picture|image|drawing|painting|sketch|illustration|logo|poster|icon|sticker|photo|artwork|design|version|wallpaper|one|cartoon|portrait|pattern|card|scene)';
const IT = `(?:it|that|this|(?:the|this|that|my|your)(?: \\w+)? ${PIC})`;
const NTH = { first: 0, original: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, last: 'last', latest: 'last', newest: 'last', previous: 'back' };
const OTHER_WORLD = /\b(?:titles?|fonts?|bold|italic|underlined?|paragraphs?|rows?|columns?|cells?|tables?|slides?|pages?|headings?|sentences?|bullets?|lists?|footers?|margins?|tabs?|windows?|folders?|files?|emails?|volume|music|songs?|video|screen|brightness|charts?|diagrams?|graphs?|nodes?|arrows?|axis|legends?|events?|meetings?|reminders?|tasks?|timers?|alarms?|contacts?|appointments?|spreadsheets?|documents?|browser|website|mouse|cursor|bubble|bubbles|circle|link|shape|zoom|subject line|draft|essay|letter|report|formula|numbers?|calendar|notes?|milk|eggs|shopping|cart|basket|playlist|queue|minutes|hours|percent|bigger|larger|smaller|louder|quieter|faster|slower|shorter|longer|full ?screen|friendlier|formal|polite|sound|recording|account|user|password|app|apps|bob)\b/i;
const LOOK = '(?:realistic|colou?rful|detailed|cartoonish|cartoony|abstract|dramatic|cheerful|playful|cute|cuter|scary|scarier|spooky|vivid|vibrant|muted|minimal(?:ist)?|modern|friendly|elegant|serious|simple|natural|lively|cosy|cozy|mysterious|magical|dark|bright|warm|cool|soft|contrasty|saturated|intense|green|blue|red|yellow|orange|purple|pink|happy|sad|funny|professional|fun|busy|empty)';
const ADD = /^(?:(?:and |also )?(?:add|put|give|draw|paint|include)) (.+)$/i;
const FIELD = '(?:sky|background|foreground|sea|water|ocean|sun|moon|clouds?|stars?|grass|trees?|forest|mountains?|hills?|snow|light(?:ing)?|shadows?|colou?rs?|eyes?|face|hair|nose|ears?|tail|mouth|smile|wings?|body|head|hat|dress|shirt|jacket|coat|glasses|house|roof|windows of|door|car|boat|cat|dog|fox|bird|horse|dragon|bear|rabbit|lion|owl|flowers?|castle|road|river|city|building|person|man|woman|girl|boy|child|animal|robot|rocket|lettering|text|words|frame|border|outlines?|lines)';

/** What the words ask of the picture that Bob made last. @returns { kind, ... } or null */
function aboutPicture(text, { sure = true } = {}) {
  const raw = core(text), t = raw.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 220 || /\?$/.test(clean(text)) && !/\b(?:can|could|would|will) you\b|^(?:how|what) about\b/i.test(clean(text)) || /^(?:how (?!about)|what (?!about)|why|when|where|who|which|is|are|do you|does|did)\b/.test(t)) return null;
  let m;
  // Another one
  if (/^(?:(?:make|draw|paint|do|try|give me|show me|create|generate|how about|let me see) )?(?:another|a different|one more|a new) (?:one|version|try|go|picture like (?:that|this)|variation|take|attempt)$/.test(t) || (sure && /^(?:(?:try|do it|draw it|paint it|make it) (?:again|once more|one more time)|one more(?: time)?)$/.test(t)) || new RegExp(`^(?:redo|redraw|repaint) ${IT}$`).test(t)) return { kind: 'again', n: 1 };
  if ((m = /^(?:(?:make|give me|show me|draw|do|create|try|let me see) )?(two|three|four|2|3|4|a couple(?: of)?|a few|some) (?:more|other|different|new|more different)? ?(?:ones|versions?|variations?|options|ideas|alternatives|of (?:them|those|it))(?: of (?:it|that|this))?$/.exec(t))) return { kind: 'again', n: { two: 2, three: 3, four: 4, 2: 2, 3: 3, 4: 4 }[m[1]] || (/couple/.test(m[1]) ? 2 : 3) };
  // Versions
  if ((m = new RegExp(`^(?:(?:go|switch|change|take me|let's go) back to |back to |show me |use |i (?:like|liked|prefer|preferred) |i want |give me |bring back |restore |take |pick |choose |keep )?(?:the |that |your )(first|original|second|third|fourth|1st|2nd|3rd|4th|last|latest|newest|previous) (?:one|version|picture|drawing|image|painting|design|logo|option|sketch)(?: (?:better|more|again|back|was better|please|best))*$`).exec(t))) return { kind: 'version', to: NTH[m[1]] };
  if (/^(?:go )?back to the (?:one|version|picture) (?:before|you had(?: before)?)$|^(?:go back|show me|back) to the (?:first|original)$|^undo (?:that |the |this |your )?(?:last )?(?:change|edit)(?: to the picture)?$|^(?:go back )?to how it (?:was|looked)(?: before)?$|^i liked it better before$|^(?:the )?one before(?: was better)?$|^(?:go back )?one version(?: back)?$/.test(t)) return { kind: 'version', to: /first|original/.test(t) ? 0 : 'back' };
  if ((m = /^(?:(?:show me|use|take|i(?:'ll)? (?:like|take|want|prefer)|pick|choose|go with|let's go with) )?(?:number|option|version|picture) (one|two|three|four|1|2|3|4)(?: (?:please|is best|is good|it is))?$/.exec(t))) return { kind: 'version', pick: { one: 1, two: 2, three: 3, four: 4 }[m[1]] || Number(m[1]) };
  // The desktop
  if (new RegExp(`^(?:use|set|make|put|turn) ${IT} (?:as |into |to |on )?(?:be )?(?:my |the )?(?:new )?(?:desktop )?(?:wallpaper|background|desktop(?: background)?)(?: (?:picture|image))?$`).test(t)) return { kind: 'wallpaper' };
  if (/^(?:put|bring|change|set) (?:my |the )?(?:old |previous )(?:wallpaper|background|desktop background) back$|^(?:restore|bring back|go back to) (?:my |the )?(?:old |previous )(?:wallpaper|background|desktop background)$/.test(t)) return { kind: 'oldwallpaper' };
  if (OTHER_WORLD.test(t.replace(new RegExp(`\\b(?:the )?(?:text|words|title|lettering)\\b`), '').replace(/\bcircle of\b|stained[- ]glass window|comic page|colou?ring page|botanical page/, ''))) return null;
  // Lettering
  if (/^(?:but |now |and )?(?:without (?:the |any )?(?:text|words|lettering|letters|writing)|(?:remove|take (?:away|out|off)|get rid of|lose|drop|delete|erase) (?:the|all(?: the)?) (?:text|words|lettering|letters|writing)(?: (?:from|in|on) (?:it|the picture|the image|the poster|the logo))?|no text)$/.test(t)) return { kind: 'change', change: 'remove all text and lettering and fill the place naturally', notext: true };
  // Shape
  if ((m = new RegExp(`^(?:now |and )?(?:make ${IT} |crop ${IT} (?:to )?|turn ${IT} into |in |as )?(?:an? |to )?(square|portrait format|landscape format|vertical|horizontal|upright|wide|wider|taller|tall|widescreen|widescreen format)(?: (?:one|picture|format|shape|image))?$`).exec(t)) && !/^(?:square|wide|tall)$/.test(t)) return { kind: 'format', format: /square/.test(m[1]) ? 'square' : /portrait|vertical|upright|tall/.test(m[1]) ? 'portrait' : /wide/.test(m[1]) ? 'wide' : 'landscape' };
  // Another manner
  m = new RegExp(`^(?:and |but |ok )?(?:now |maybe )?(?:(?:make|do|draw|paint|redo|redraw|repaint|try|render|turn|change|show me|show|give me|how about|what about) )?(?:${IT} )?(?:again )?(?:now )?(?:(?:but |only )?(?:in|as|into|like|with|to|look like|look more like|be) )(?:the (?:style|manner|look) of )?(?:an? |the )?(.+)$`).exec(t) || new RegExp(`^(?:make|turn) ${IT} (?:an? |into an? )?(.+)$`).exec(t);
  if (m) {
    const style = findStyle(m[1]);
    const rest = style && m[1].replace(style.said, ' ').replace(/\b(?:style|version|drawing|painting|picture|look|sketch|illustration|art|a|an|the|of|in|please|more|very|classic|old|traditional|soft|loose|bold|rough|instead|like|quick|simple|one|image)\b/g, ' ').trim();
    if (style && !rest && !['photo', 'minimal', 'abstract', 'infographic'].includes(style.id)) return { kind: 'style', style: style.id, words: raw };
    if (style?.id === 'photo' && !rest && /photo/.test(style.said)) return { kind: 'style', style: 'photo', words: raw };
    if (/^(?:in )?the style of |in the style of /.test(t)) return { kind: 'change', change: raw, restyle: true };
  }
  // Light and colour of the whole: done on this machine at once.
  if ((m = new RegExp(`^(?:now |and |but )?(?:make|turn|change) (?:${IT}|everything|the whole (?:picture|thing)) (?:to |into |in )?(?:(a (?:little|bit|tiny bit)|slightly|much|a lot|way|even|just a bit) )?(darker|brighter|lighter|warmer|cooler|colder|black and white|grey ?scale|gr[ae]y|sepia|sharper|softer|blurry|blurred|more colou?rful|less colou?rful|more contrast|more vivid|more vibrant|more saturated|paler)$`).exec(t))) return { kind: 'effect', effect: EFFECT[m[2].replace('grayscale', 'greyscale')] || EFFECT[m[2].replace(/colou?r/, 'colour')], amount: /much|lot|way/.test(m[1] || '') ? 1.7 : /little|bit|slight/.test(m[1] || '') ? 0.55 : 1 };
  if (/^(?:now |and )?(?:in |make (?:it|that) in )?black and white(?: please)?$/.test(t)) return { kind: 'effect', effect: 'grey', amount: 1 };
  if ((m = new RegExp(`^(?:mirror|flip) ${IT}(?: (horizontally|sideways|vertically|upside down|around|the other way(?: round)?))?$`).exec(t))) return { kind: 'effect', effect: /vert|upside/.test(m[1] || '') ? 'flop' : 'mirror', amount: 1 };
  if ((m = new RegExp(`^rotate ${IT}(?: (?:to the )?(left|right|clockwise|counter ?clockwise|anti ?clockwise))?$`).exec(t))) return { kind: 'effect', effect: /left|counter|anti/.test(m[1] || '') ? 'left' : 'right', amount: 1 };
  if (new RegExp(`^(?:make ${IT} |turn ${IT} into )(?:an? )?(?:pixel(?:ated)?(?: art)?|pixels)$`).test(t)) return { kind: 'effect', effect: 'pixel', amount: 1 };
  if (new RegExp(`^(?:add )?(?:a )?(?:(?:white|thin|simple) )?(?:frame|border|vignette)(?: (?:to|around) ${IT})?$`).test(t) && /^add/.test(t)) return { kind: 'effect', effect: /vignette/.test(t) ? 'vignette' : 'frame', amount: 1 };
  // Anything about what is in it goes to the image model as a change.
  if (new RegExp(`^(?:a (?:bit|little) |much |even |but )?(?:more|less) ${LOOK}(?: (?:please|colou?rs))?$|^(?:now |and |but )?make ${IT} (?:look |feel )?(?:a (?:bit|little|lot) |much |even |way |far )?(?:more |less )?${LOOK}(?:er|r|ier)?$|^(?:with )?(?:more|less|fewer) (?:detail|details|colou?rs?|contrast|light|depth|trees|clouds|stars|flowers|people|birds|snow)$|^(?:try |use |with |in )(?:different|other|brighter|softer|warmer|cooler|pastel) colou?rs$`).test(t)) return { kind: 'change', change: raw };
  if (new RegExp(`^(?:now |and |also |but )*(?:make|turn|change|paint|colou?r) (?:the|his|her|its|their|all the|all) (?:\\w+ ){0,2}?${FIELD}(?:'s \\w+)? (?:\\w+ ?){1,8}$`).test(t)) return { kind: 'change', change: raw, ...(/\b(?:text|words|lettering|letters|lines)\b/.test(t) ? { lettering: true } : {}) };
  if (new RegExp(`^(?:now |and |also |but )*(?:remove|take (?:away|out|off)|get rid of|erase|lose|replace|move|swap) (?:the|his|her|its|that|all the) (?:\\w+ ){0,2}?${FIELD}\\b.*$`).test(t)) return { kind: 'change', change: raw };
  if (/^(?:now |and |also |but )*(?:make|have) (?:him|her|them|it) (?:wear|hold|smile|laugh|run|jump|fly|sleep|sit|stand|look (?:up|down|left|right|happy|sad|angry|happier|sadder|at)|wave|dance|swim|ride|eat|read)(?:ing)?\b.*$/.test(t)) return { kind: 'change', change: raw };
  if (/^(?:now |and |also |but )*(?:give|put) (?:him|her|it|them|the \w+) (?:an? |some |glasses|wings|longer|shorter|big|small|blue|green|red|a pair).*$/.test(t) && !/^(?:now |and |also )*(?:give|put) it (?:a (?:try|go|name|rest|minute|second|shot|title)|to )/.test(t)) return { kind: 'change', change: raw };
  if (/^(?:now |and |also |but )*(?:add|put|include) (?:an? |some |more |two |three |four |five |a few |a couple of |lots of )[\w' -]+?(?: (?:in|on|to|behind|next to|beside|under|over|above|at|around|near|between|into) (?:it|the (?:picture|image|drawing|painting|sky|background|foreground|left|right|top|bottom|sea|water|front|back|distance|scene|corner|\w+)|him|her|them|its \w+|his \w+|her \w+))?$/.test(t) && !/\b(?:comment|page break|signature|attachment|user|friend|file|item|field|function|line of|product|recipient|filter|label|password|key|word|words|code|space|hyperlink|image|picture|photo|section|step|question|answer|new|person to|total)\b/.test(t)) return { kind: 'change', change: raw };
  if (/^(?:now )?(?:zoom out|move closer|go closer|closer|from (?:above|below|the side|behind|further away|farther away)|(?:at|make it) (?:night|sunset|dawn|daytime|winter|summer|autumn|spring|day)|(?:make it |now )?(?:at night|in winter|in summer|in autumn|in the snow|in the rain|at sunset|snowing|raining))$/.test(t) && !/^zoom/.test(t)) return { kind: 'change', change: raw };
  return null;
}
const EFFECT = { darker: 'darker', brighter: 'brighter', lighter: 'brighter', warmer: 'warmer', cooler: 'cooler', colder: 'cooler', 'black and white': 'grey', 'grey scale': 'grey', greyscale: 'grey', grey: 'grey', gray: 'grey', sepia: 'sepia', sharper: 'sharper', softer: 'softer', blurry: 'blur', blurred: 'blur', 'more colourful': 'vivid', 'more vivid': 'vivid', 'more vibrant': 'vivid', 'more saturated': 'vivid', 'less colourful': 'muted', paler: 'muted', 'more contrast': 'contrast' };

/** "Turn this photo into a painting": a picture that they have copied. @returns { change, style } or null */
function fromCopied(text) {
  const raw = core(text), t = raw.toLowerCase();
  const m = /^(?:turn|make|change|convert|transform|redraw|repaint|paint|draw) (?:this|that|the|my) (?:(?:copied|selected|highlighted) )?(?:picture|photo|image|photograph|pic|drawing|sketch|screenshot|selection|thing (?:that )?i copied)(?: (?:that )?i(?:'ve| have)? (?:just )?(?:copied|selected))? (?:into |to |in |as |look like |like |black)(?:an? )?(.+)$/.exec(t) || /^(?:turn|make|change) (?:what i(?:'ve| have)? (?:just )?copied|the picture (?:on|in) (?:my |the )?clipboard|my clipboard) (?:into |to |look like |as )(?:an? )?(.+)$/.exec(t);
  if (!m || /\b(?:bigger|smaller|wallpaper|pdf|png|jpe?g|word|file|table|text|link|slide|bold|centre|center|front|back|left|right|gif|video|document|email)\b/.test(m[1])) return null;
  const style = findStyle(m[1]);
  return { change: raw, style: style?.id || null };
}

module.exports = { newPicture, aboutPicture, fromCopied, core, SURPRISE, MOODS };
