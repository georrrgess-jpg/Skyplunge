'use strict';
// Which sentences are for Blender: a new thing in 3D, a change to the one just made, and what it is for.
//
// Where the border runs. What `wants` takes starts work at once and nobody asks back, and the tools (order 7.155 of the voices)
// hear a sentence before the hologram (8.01), the crew that shares several wishes out (17) and the board (50). So it leaves alone
// what is meant for them:
// - A hologram is to look at, a model is to have. “Show me”, “give me”, “let me see”, “explain”, or no verb at all with “a 3D
//   model of …” stay with ../../holo/phrases.js. “Make”, “create”, “design”, “I need a 3D model of a fox” are for here. “Build me a
//   3D castle” is a phrase of the hologram and stays one; “build a 3D model of a castle” is for here.
// - “Make a 3D model of the heart”: what is known from lessons (organs, atoms, planets) is wanted for understanding, so it
//   stays a hologram unless they name Blender, a file, a game, a render, an animation or a print.
// - Parts with a job to do (brackets, gears, housings, “20 mm holes”) are for the tool `shape`, unless they name Blender or it is
//   plainly to be looked at: a figure, a sculpture, something for a game.
// - “Draw”, “a picture of” are for the board, also with “3D” in it.
// - Whatever points at the screen (“turn this into 3D”), belongs to an open window (“extrude this”) or has a second wish of another
//   kind in it (“… and write to Anna”) goes to those who can see the screen or share the work out.
const { tidy } = require('../../language');

const HEAR = [
  [/[‘’`]/g, "'"], [/\b(?:three|3)[ -]?d(?:ee)?\b/g, '3d'], [/\bthree[- ]dimension(?:al|s)\b|\b3[- ]dimension(?:al|s)\b/g, '3d'],
  [/\blow[- ]?pol(?:y|ygon|ly|i)\b/g, 'low poly'], [/ dot (?=(?:blend|glb|fbx|obj|stl)\b)/g, '.'], [/\bblender'?s\b/g, 'blender'],
  [/\s+/g, ' '],
];
const plain = (text) => HEAR.reduce((t, [re, to]) => t.replace(re, to), String(text || '').toLowerCase()).trim();
// "Make me, like, a sort of cute 3D fox"
const FILLER = /(?<=^\w+(?: me| us)?),? (?:like|maybe|perhaps|just|please|kind of|sort of|something like|quickly)(?:,| )(?= ?(?:an?|the|some|my|like|\d|two|three)\b)|\b(?:kind|sort) of (?=an? )|(?<=\ban? )(?:kind of |sort of |like )/g;
const heard = (text) => plain(tidy(String(text || ''))).replace(FILLER, ' ').replace(/^(?:bob,? )?(?:i(?:'d| would) (?:love|like) it if you (?:could|would)|(?:can|could|shall) (?:you|we)|like|maybe|perhaps|i was thinking|(?:i|we) (?:want|need|would like|'d like|'d love)(?: you)? to) (?=\w)/, '').replace(/ {2,}/g, ' ').trim();

const EXT = 'blend|glb|gltf|fbx|obj|stl|3mf|usd[acz]?|ply|dae|abc';
const MODEL_FILE = new RegExp(`(?:^|[\\w)"'])\\.(?:${EXT})\\b`);
// The program and not the one in the kitchen, of which people say "the blender".
const PROGRAM = /\b(?:in|with|using|on|inside|into|through|via|from|for|by) blender\b(?! (?:bottle|jug|jar))|\bblender (?:scene|model|file|render|animation|project|asset|character|environment|sculpt(?:ure)?|object|mesh)s?\b/;
const KITCHEN = /\b(?:smoothies?|milk ?shakes?|soups?|juices?|sauces?|pur[eé]es?|hummus|pesto|dough|batter|salsa|guacamole|dressing|protein shakes?|baby food|frapp\w+|cocktails?|margaritas?|recipes?|dinner|lunch|breakfast)\b(?! (?:glass|bowl|cup|mug|bottle|can|pot|shop|stand|bar|jar|scene))/;

const MAKE = "(?:make|create|model|design|sculpt|generate|produce|craft|do(?! (?:you|i|we|they|not|it|that|this))|recreate|construct|build|put together|whip up|mock up|knock up|come up with|render|animate|set up|cook up)(?: (?:me|us))?(?: up)?";
const MAKES = new RegExp(`^${MAKE} (?!(?:it|this|that|these|those|them|him|her|sure|up|yourself|you)\\b)(.+)$`);
const NEED = /^(?:(?:i|we)(?: (?:really|just|also))?(?: (?:need|want|would (?:really )?(?:like|love)|could use)|'d (?:really )?(?:like|love))|(?:i'?m|we'?re) looking for|(?:give|get) me|new)(?: to (?:have|get|make|create|build))? (an? .+|some .+|(?:two|three|four|five|\d+) .+|(?:3d|low poly) .+)$/;
// Without a verb only what can be nothing to look at as a hologram.
const NAMED = /^(?:(?:do |give me |i want |i need )?(?:an? |another )?(?:[\w-]+ ){0,4}?(?:turntable(?: (?:animation|video|render|spin))?|(?:3d|low poly|blender) (?:[\w-]+ ){0,2}?(?:animation|render(?:ing)?|scene|game asset|sculpt(?:ure)?|figurine))) (?:of|showing|with) (?!(?:it|this|that|these|those)$)(.+)$/;
const TURNS = /^(?:turn|convert|transform|make|change|bring) (?:(?:my|our|the|an?) (.+?)) (?:in|into|to|as|a)? ?(?:an? )?(?:[\w-]+ ){0,3}?(?:3d(?: (?:model|object|logo|version|animation|text|file|asset|figure|render|scene|character|sculpture|print(?:able)?(?: model| file)?))?|low poly(?: (?:model|version))?)(?: (?:for|with|that|and|as|in) .+)?$/;

const KINDS = 'models?|mesh(?:es)?|scenes?|animations?|renders?|renderings?|assets?|props?|characters?|figures?|figurines?|sculptures?|sculpts?|statues?|statuettes?|busts?|objects?|environments?|worlds?|levels?|avatars?|mascots?|creatures?|miniatures?|minis?|toys?|ornaments?|loops?|turntables?|files?|versions?|logos?|text|lettering|letters|things?|stuff|designs?|items?|art|artworks?';
// What "3D" says of these is something else, or another tool makes them better.
const OTHER_3D = /\b3d (?:(?!(?:for|in|on|of|with|as|and|to)\b)[\w-]+ ){0,2}?(?:charts?|graphs?|plots?|diagrams?|maps?|movies?|films?|glasses|prints?(?! ?able)|printers?|printing|effects?|shadows?|borders?|buttons?|tables?|websites?|web ?pages?|web ?sites?|apps?|viewers?|scan(?:s|ner|ners)?|tours?|explanations?|explainers?|lessons?|demos?|views?|pictures?|images?|photos?|drawings?|paintings?|illustrations?|sketch(?:es)?|posters?|icons?|stickers?|wallpapers?|backgrounds?|patterns?|holograms?|audio|sound|touch|tv|games?(?! (?:assets?|characters?|props?|models?|levels?|environments?|worlds?|objects?|items?|ready))|word ?art|transitions?|slides?|cards?|puzzles?|pens?|cad|floor ?plans?|nails?|lashes|tattoos?)\b/;
const FLAT = /\b(?:charts?|graphs?|plots?|diagrams?|headings?|titles?|headlines?|slides?|presentations?|power ?points?|spreadsheets?|tables? of|cells?|columns?|rows?|paragraphs?|buttons?|icons?|websites?|web ?pages?|pages?|documents?|windows?|screens?|cursor|mouse|widgets?|photos?|pictures?|images?|selfies?|drawings?|paintings?|sketch(?:es)?|posters?|maps?|movies?|films?|videos?|wallpapers?|background|2d|pixel art|sprites?)\b/;
// The head of the wish is one of these, and the 3D thing is only what it is about.
const PAPER = /\b(?:lists?|notes?|folders?|slide ?shows?|presentations?|power ?points?|slides?|essays?|documents?|docs?|reports?|e-?mails?|letters?|messages?|appointments?|reminders?|events?|meetings?|timers?|alarms?|tables?(?= (?:of|with|about|comparing))|spreadsheets?|websites?|web ?pages?|web ?sites?|pages?|posts?|playlists?|tutorials?|guides?|plans?|budgets?|stor(?:y|ies)|poems?|songs?|beats?|quiz(?:zes)?|flash ?cards?|summar(?:y|ies)|cheat ?sheets?|short ?cuts?|courses?|questions?|articles?|blogs?|surveys?|invoices?|orders?|bookings?|scripts?|code|apps?|programs?|add-?ons?|plug-?ins?|games?(?![ -](?:assets?|characters?|props?|models?|levels?|environments?|ready|worlds?|objects?|items?|pieces?|boards?|controllers?|consoles?))|posters?|flyers?|holograms?|pictures?|photos?|images?|drawings?|paintings?|illustrations?|icons?|wallpapers?|videos?|podcasts?|screenshots?|copy|copies|back ?-?ups?|contracts?|speech(?:es)?)\b/;
// What one makes inside of an open Blender, by hand, together with the user.
const IN_WINDOW = /^(?:(?:an?|the|another|some|new|this|that|my|empty|blank|selected|default|active|whole) )*(?:[\w-]+ )?(?:collections?|work ?spaces?|files?|projects?|scenes?|key ?maps?|short ?cuts?|loop ?cuts?|(?:vertex|node|bone) groups?|node trees?|key ?frames?|uv maps?|seams?|materials?|modifiers?|selections?|view ?ports?|view|views|windows?|panels?|interface|ui|grid|cursor|fonts?|edges?|faces?|vert(?:ex|ices)|nodes?|layers?|presets?|settings?|cubes?|spheres?|planes?|mesh|object|objects|lamps?|lights?|camera|background|timeline|armature|bones?|brush(?:es)?)(?= in blender|$| (?:bigger|smaller|larger|longer|shorter|darker|brighter|lighter|visible|invisible|transparent|red|green|blue|black|white|smooth|flat|wider|thicker|thinner|faster|slower))/;

const LESSON = /\b(?:hearts?|brains?|lungs?|kidneys?|livers?|stomach|skeletons?|skulls?|human (?:body|eye|ear|cell)|eyeballs?|inner ear|spine|teeth|(?:animal|plant|human|nerve|blood|bacteria\w*) cells?|cells?|dna|rna|virus(?:es)?|neurons?|atoms?|molecules?|crystal lattice|solar system|planets?|earth|moon|mars|saturn|jupiter|the sun|milky way|black holes?|volcano(?:es)?|tectonic|water cycle|(?:car|jet|combustion|steam|electric) (?:engine|motor)s?|tesseract|hypercube)\b/;
const PURPOSE = new RegExp(`\\b(?:${EXT}|gam(?:e|es|ing)|unity|unreal|godot|roblox|render\\w*|animat\\w+|turntable|low poly|print\\w*|sculpt\\w*|figur(?:e|ine)s?|stylis?z?ed|cute|cartoon\\w*|cycles|eevee|three\\.?js|my (?:website|web ?site|portfolio|shop)|file|download\\w*)\\b`);
const ART = /\b(?:figur(?:e|es|ine|ines)|sculpt\w*|statues?|statuettes?|busts?|characters?|toys?|ornaments?|miniatures?|minis?|creatures?|dragons?|animals?|game|games|unity|unreal|godot|roblox|low poly|render\w*|animat\w+|cartoon\w*|stylis?z?ed|decorations?|art|sci-?fi|fantasy|medieval|steampunk)\b/;
const TECH = /\b(?:brackets?|mounts?|mounting|enclosures?|housings?|gears?|cogs?|hinges?|spacers?|washers?|nuts?|bolts?|screws?|threads?|threaded|adapt[eo]rs?|flanges?|couplings?|couplers?|stand-?offs?|jigs?|fixtures?|snap[- ]fits?|knobs?|clips?|clamps?|pulleys?|bearings?|gaskets?|pipe fittings?|cad|parametric|tolerances?|(?:raspberry pi|arduino|battery|electronics|pcb|phone) (?:case|box|holder)|(?:drawer|desk|cable) (?:organi[sz]ers?|dividers?|holders?)|(?:box|plate|lid|case|cover|block|container)(?:es|s)? (?:with|for) (?:\w+ ){0,3}(?:holes?|lids?|screws?|slots?|compartments?|dividers?|battery|electronics|sensors?)|screw holes?|(?:\d+|\w+) holes?|\d+(?:[.,]\d+)? ?(?:mm|millimet(?:er|re)s?))\b/;
const RIVAL = /\b(?:tinker ?cad|open ?scad|fusion(?: 360)?|free ?cad|sketch ?up|solid ?works|on ?shape|auto ?cad|rhino (?:3d|7|8)|paint 3d|3d (?:builder|viewer)|z ?brush|cinema 4d|c4d|3ds ?max|houdini|(?:in|with|using) (?:maya|unity|unreal(?: engine)?|godot|roblox studio|minecraft|excel|power ?point|word|canva|photoshop|illustrator|figma|desmos|geogebra|matlab|python|three\.?js|after effects|spline|procreate|google \w+|the browser|css|html|javascript))\b/;
const ELSE_DO = "(?:write|e-?mail|mail|send|post|upload|publish|message|text (?!on)|tell|call|remind|play|search|google|find|look up|book|order|buy|schedule|share|print (?!it\\b.*3d)|translate|read|summari[sz]e|check|draft|draw|paint me|record|install|download|explain|turn (?:on|off)|switch (?:on|off)|close|delete|shut)";
const MORE_WISHES = new RegExp(`(?:\\b(?:and|then|also|plus)|[,;.]) (?:then |also |please |after that |afterwards |can you |could you |me )*(?:${ELSE_DO}\\b|open (?!it\\b|mouth|book|door|\\w+ed\\b)|(?:make|create|write|compose|prepare) (?:me )?(?:(?:an?|the|some|my) )?(?:[\\w-]+ ){0,2}?(?:beat|song|melody|essay|report|presentation|slides|poster|flyer|spreadsheet|table|list|email|letter|website|app|video about|podcast|document|circuit|quiz|summary|picture|drawing|logo for)s?\\b|(?:an?|some|my) (?:[\\w-]+ ){0,2}?(?:beat|song|melody|essay|report|presentation|poster|flyer|spreadsheet|email|letter|podcast|document|circuit|quiz|summary)s?\\b|add (?:it|that|this|\\w+) to my\\b|put (?:it|that|them) (?:in|into|on) (?:my|the|an?) (?:\\w+ )?(?:presentation|slides?|document|email|calendar|website|word|power ?point|folder|desktop))|\\bwhile (?:you|i|we)(?:'re| are)? (?!build|mak|model|work|creat|do)`);
const LATER = /\b(?:tomorrow|tonight|next week|every (?:day|morning|evening|week|hour|month)|at (?:\d{1,2}(?::\d\d)?(?: ?[ap]\.?m\.?| o'clock)|noon|midnight)|in (?:an hour|half an hour|\d+ (?:minutes|hours|days))$|whenever|when(?: i| my| the timer| we|ever)|remind me)\b/;
const UNSURE = /\b(?:never ?mind|scratch that|forget (?:it|that|about)|no wait|cancel that|don't (?:make|do|bother))\b/;
const ASKS = /^(?:how(?! about)|what|why|when|where|who|whose|which|is|are|was|were|does|did|do (?:you|i|we|they)|can blender|has|have|should|must|if|explain|describe|teach|tell|learn|show|find|search|look|google|buy|order|install|download|update|uninstall|close|write|say|spell|translate|remember|remind|play|watch|read|draw|paint|sketch|press|hit|type|select|undo|redo|delete)\b/;

const PRINTS = /\b(?:(?:i|we) (?:can|could|want to|will) 3d[ -]?print|to (?:be )?3d[ -]?print(?:ed)?|(?:for )?3d[ -]?print(?:able|ing)|for (?:my|a|the) 3d[ -]?printer)\b/;

/** The thing itself, without what it is for, with and about. */
const headOf = (thing) => thing.replace(/\b(?:sets?|packs?|bunch|couple|pairs?|groups?|collection|lots?|series|piece) of /, '').split(/,| (?=(?:of|about|for|with|in|into|as|that|which|to|on|from|called|named|where|who|showing|saying|and|i|we|like|so|at|using|by|under|inside)\b)/)[0].trim();
const BARE = /^(?:(?:an?|the|some|another|new|my|one|two|three|few|more|\d+|nice|good|great|cool|really|very|simple|quick|small|little|big|basic|detailed|3d|low|poly|blender|game|printable|beautiful|high|quality|realistic|professional|for|me|us|please|file|in|with|using|it|now) ?)*$/;
const VAGUE = /\b(?:models?|mesh(?:es)?|scenes?|animations?|renders?|renderings?|assets?|props?|objects?|loops?|turntables?|files?|versions?|logos?|text|things?|stuff|designs?|items?|art|artworks?|environments?)\b/g;
/** Is there anything to make in it? "Make a 3D model" alone is better asked back by whoever leads the talk. */
const empty = (thing) => !/ (?:of|showing|with|that says|saying) (?:an? |the |my |our |some |two |three )?(?!(?:it|something|anything|a|an|the|my|blender)$)[\w'-]+/.test(thing) && BARE.test(thing.replace(VAGUE, ' ').replace(/\b(?:animated|of|a)\b/g, ' ').replace(/\s+/g, ' ').trim());

const WORK = '(?:fix|repair|clean(?: up)?|convert|export|render|animate|rig|texture|re-?texture|unwrap|re-?topologi[sz]e|remesh|simplify|decimate|optimi[sz]e|light|bake|add|remove|change|replace|make|give|put|colou?r|paint|smooth|recalculate|scale|resize|turn|combine|merge|join|improve|finish|build|create|model|sculpt|design|set up|swap|reduce|prepare|split|center|centre|apply|show me a render of)';
const ON_FILE = new RegExp(`^(?:(?:open|load|import|take|use|get|grab|start with|go into)\\b.*?(?:,| and| then|,? and then) (?:also |then )?${WORK}\\b.+|${WORK}\\b.+)$`);
const WITH_FILE = new RegExp(`^(?:make|create|build|render|model|do|animate|give me|i need|set up)\\b.+\\b(?:from|out of|with|using|of)\\b.+\\.(?:${EXT})\\b`);
// Work on a thing of theirs that is spoken of by its kind: "rig this character in Blender".
const ON_THING = /^(?:(?:re-?)?rig|(?:re-?)?texture|unwrap|re-?topologi[sz]e|animate|optimi[sz]e|remesh|decimate|sculpt|render|bake|clean up|repair|fix|convert|prepare|light) (?:me )?(?:my|this|that|the|an?|our) (?:[\w'-]+ ){0,4}?(?:models?|characters?|creatures?|robots?|monsters?|dragons?|figures?|scans?|assets?|logos?|animals?|houses?|cars?|chairs?|persons?|people|humans?|mans?|woman|girl|boy|dog|cat|fox|horse|avatars?|mascots?|products?|rooms?|buildings?|spaceships?|rockets?|sculptures?)\b/;

/** The words after "in Blender," or "open Blender and", and whether there was such a beginning. */
function opened(t) {
  const m = /^(?:(?:open|start|launch|use|go (?:in)?to|fire up|boot up|get|take|run)(?: up)? blender(?: for me| please| up)?(?:,? and(?: then)?|,? then| to|,)|(?:in|with|using|inside|over in) blender,?(?: can you| could you| please| i want you to| i want to| i need you to)*|blender[,:]) (?:please |then |you )?(.+)$/.exec(t);
  return m ? { rest: m[1].replace(/ in blender$/, ''), named: true } : { rest: t, named: false };
}

/** @returns whether a spoken wish is plainly for making or working on something in 3D with Blender */
function wants(text) {
  const all = heard(text);
  if (!all || all.length > 3000 || UNSURE.test(all) || LATER.test(all)) return false;
  const { rest: t, named: led } = opened(all);
  if (ASKS.test(t)) return false;
  const named = led || PROGRAM.test(t), file = MODEL_FILE.test(t);
  if (MORE_WISHES.test(t) || (!named && RIVAL.test(t)) || /\bholograms?\b/.test(t)) return false;
  if (named && KITCHEN.test(t) && !/\b(?:3d|model|sculpt|render|animate|animation|scene)\b/.test(t)) return false;

  // A file of theirs, with something to be done to it. Only opening, sending or renaming it is not for here.
  if (file) return !/^(?:rename|move|copy|send)\b/.test(t) && (ON_FILE.test(t) || WITH_FILE.test(t));
  if (named && ON_THING.test(t)) return true;
  if (!named && require('../tools/shape').wants(text)) return false; // “a phone stand I can 3D print” is a part with a job to do

  const turned = TURNS.exec(t);
  if (turned && !FLAT.test(t.split(/\b(?:3d|low poly)\b/)[0]) && !/^(?:it|this|that|text|3d|low poly)\b/.test(turned[1]) && !/^(?:make|create) an? /.test(t) && !(/^(?:make|change|bring)/.test(t) && !/^\w+ (?:my|our)\b/.test(t))) return true;

  const verb = MAKES.exec(t), need = !verb && NEED.exec(t), bare = !verb && NAMED.exec(t);
  if (bare && !OTHER_3D.test(t) && !(need && TECH.test(t)) && !PAPER.test(headOf(bare[0]))) return true;
  const thing = (verb || need)?.[1];
  if (!thing) return false;
  const head = headOf(thing), does = /^(?:sculpt|render|animate|model)\b/.exec(t)?.[0] || '';
  if (/ of (?:it|this|that|these|those|them|this one|that one)\b/.test(thing)) return false;
  if (/^(?:it|this|that|these|those|them|one of (?:those|these)|what|how|why|sure|all|everything)\b/.test(head)) return false;
  if (PAPER.test(head.replace(/\bblender (?:file|project)\b/, ' ')) && !/\b(?:3d|low poly) (?:animated )?(?:game|book)\b.*\b(?:asset|character|prop|model)/.test(head)) return false;
  if (need && /^the\b/.test(thing)) return false;

  if (named) {
    if ((IN_WINDOW.test(thing) && !/\b(?:scene|file|project)\b.* (?:with|of|showing|where) (?:an?|some|two|three|the|my) \w/.test(thing)) || empty(thing.replace(PROGRAM, ' '))) return false;
    // "Make the roof bigger in Blender" is a change to what is open there.
    return !/^(?:the|this|that|my|its|his|her) (?:[\w-]+ ){1,3}(?:\w+er|more|less|look|move|red|green|blue|black|white|transparent|visible)\b/.test(thing);
  }
  const prints = PRINTS.test(thing);
  if (OTHER_3D.test(t.replace(PRINTS, ' ')) || (/^build\b/.test(t) && !new RegExp(`\\b(?:3d|low poly) (?:[\\w-]+ ){0,2}?(?:${KINDS})\\b|\\blow poly\\b|\\bgame ?-?(?:ready )?(?:asset|prop)`).test(t))) return false;
  if (/\bpictures?|\bphotos?|\bimages?|\bwallpapers?|\b2d\b|\bsprites?\b|\bpixel art\b/.test(head)) return false;

  const strong = new RegExp(`\\b(?:3d|low poly)(?: [\\w'-]+){0,4}? (?:${KINDS})\\b|\\blow poly\\b`).test(head);
  const asset = /\bgame ?-?(?:ready )?(?:assets?|props?|models?)\b|\bgame[- ]ready\b/.test(thing);
  const how = /\bin 3d\b/.test(thing) && !FLAT.test(head);
  const as = new RegExp(`\\bas (?:an? )?(?:3d (?:[\\w-]+ )?(?:model|file|object|animation|scene|render|sculpture)|${EXT})\\b`).test(thing) || new RegExp(`^an? (?:${EXT})(?: file| model)? (?:of|for|with) `).test(thing);
  const model = /\bmodels? of\b/.test(thing) && new RegExp(`\\b(?:for|in|into) (?:my |our |the |an? )?(?:[\\w-]+ )?(?:game|unity|unreal|godot|roblox)\\b|\\bto render\\b|\\b(?:${EXT})\\b`).test(thing);
  if (need ? !(strong || asset || prints) : !(strong || asset || how || as || prints || model || /\b3d\b/.test(head) || (does === 'sculpt' && /^(?:an?|some|two|my) /.test(thing) && !/\b(?:abs|body|eyebrows?|brows|muscles|career|future|hair)\b/.test(head)))) return false;
  if (/^the\b/.test(head) && !how && !as && !/^the [^,]*\b3d [\w-]+ of /.test(thing)) return false;
  if (/^(?:my|our|your|his|her|their)\b.*\b(?:3d|low poly)\b/.test(head)) return false; // “make my 3D model bigger”: one that is there
  if (/^(?:my|our|the) .* 3d$/.test(thing) && FLAT.test(head)) return false;
  if (empty(thing)) return false;
  if (TECH.test(t) && !ART.test(t)) return false;
  if (LESSON.test(t) && !PURPOSE.test(t.replace(/\b(?:3d|the) file\b/, 'file'))) return false;
  if (need && !verb && /\bof the\b/.test(thing) && !PURPOSE.test(t)) return false; // "I'd love a 3D model of the Titanic" is to look at
  return true;
}

// ------------------------------------------------------------------ about the thing that is there ---
const FORMATS = 'glb|gltf|fbx|obj|stl|3mf|usdz?|usd|ply|blend';
const ENGINE = 'unity|unreal(?: engine)?|godot|roblox|blender|three\\.?js|(?:my |the |a )?(?:3d ?)?(?:printer|printing|game|website|web|slicer)';
const FOREIGN = /\b(?:volume|music|songs?|tracks?|playlists?|radio|podcasts?|texts?|fonts?|words?|sentences?|paragraphs?|titles?|headings?|headlines?|slides?|presentations?|documents?|essays?|e-?mails?|mails?|letters?|messages?|replies|calendar|meetings?|appointments?|events?|reminders?|timers?|alarms?|tasks?|to-?dos?|lists?|notes?|weather|news|windows?|tabs?|browser|web ?pages?|pages?|screens?|screenshots?|monitor|desktop|task ?bar|mouse|cursor|keyboard|files?|folders?|downloads?|spreadsheets?|columns?|rows?|cells?|charts?|tables?|contacts?|recipes?|bluetooth|wi-?fi|lights? (?:on|off)|lamps?|heating|thermostat|account|password|settings|brightness|subtitles?|video|movie|bookmark|widgets?|bubble|dot|captions?|voice|bob|phone|address|pdf|trash|bin|apps?|temperature|kettle|oven|dishwasher|room|language|names?|duplicates|answers?|formulas?|signature|food|coffee|tea|cake|drinks?|subject|channel|internet|train|tv|computer|laptop|headphones|microphone|dentist|gym|photos?|photographs?|pictures?|images?|holograms?|explanations?|diagrams?|drawings?|paintings?|posters?|study|flash ?cards?|cards?|board|review|deadline|budget|sheets?|plans?|invoices?|dates?|jokes?|commas?|lines?|greeting|closing|opening|ending|cart|basket|fridge|italics|writing|excel|chrome|edge|buttons?|icons?|quiz|deck|jobs?|minutes?|hours?|days?|weeks?|months?|passage|dialogue|typos?|emojis?|extension|filter|totals?|options?|information|info|results?|ideas?|tools?|question|grammar|spelling|mistakes?|bullets?|zoom|map|sidebar|menu|terminal|chat|deal|reports?|rules?|steps?|price|calculator|printer|poem|haiku|csv|sound|spotify|youtube|jazz|posts?|requests?|articles?|introduction|invitation|numbers?|call|checkpoint|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|april|june|july|august|september|october|november|december|\d+ ?[ap]m)\b/g;
const GROCERIES = /^more (?:milk|sugar|water|salt)$|\badd (?:some |more |a )?(?:milk|eggs?|bread|butter|cheese|sugar|flour|coffee|bananas?|apples?|toilet paper|washing powder|groceries|\d+ (?:dollars|euros|pounds))$|\badd \w+ eggs$|^(?:make|move|change|set|put) (?:it|that|them) (?:to |at )?(?:\d+|daily|weekly|weekdays only)$|\badd \d+ (?:and|plus|to) \d+/;
const NOT_LOOKS = /\b(?:louder|quieter|too loud|too quiet|too late|too early|too expensive|too cold|too hot|volume|full ?screen|too hard|too much work|no sense|clear|a rule|a habit|quick(?:er)?|snappy|stop|sure|happen|work|public|private|bold|italic|default|friendl\w+|formal|polite\w*|professional|confident|punch\w+|wordy|fun(?:ny|nier)|aggressive|boring|persuasive|searchable|visual|easier|follow|about that)\b/;
const MORE_SO = '(?:(?:a (?:bit|little|lot|tad|touch)|much|way|even|slightly|far|some|just|still|quite|really|very|not so|not as|too|no) )*';
// Real comparatives only: “sender”, “power” and “customer” end the same way.
const ER = '(?:(?:bigg|small|larg|long|short|tall|wid|narrow|thinn|thick|round|smooth|rough|shin[iy]|dark|bright|light|soft|hard|sharp|flatt|fluff[iy]|furr[iy]|fuzz[iy]|cut|deep|high|low|old|young|fatt|slimm|curl[iy]|curv[iy]|heav[iy]|strong|clean|dirt[iy]|rust[iy]|simpl|nic|warm|cool|pal|rich|redd|blu|green|happ[iy]|sadd|angr[iy]|scar[iy]|spook[iy]|spik[iy]|point[iy]|chubb[iy]|skinn[iy]|straight|clos|slow|fast|quick|gloss[iy]|bold|fin|steep|gentl|full|hair[iy]|mess[iy])e?r|better)';
const LOOK_ER = `(?:${ER}|(?:more|less|fewer) (?!or\\b|of\\b|for\\b)[\\w-]+)`;
const LOOK = `(?:${LOOK_ER}|(?:big|small|long|short|tall|wide|thin|thick|round|smooth|rough|shiny|dark|bright|light|soft|sharp|flat|fluffy|furry|cute|realistic|cartoony|low poly|metallic|matte?|glossy|transparent|glowing|curved|pointy|chubby|happy|sad|angry|old|new|rusty|wooden|golden|gold|silver|red|green|blue|yellow|orange|purple|pink|black|white|brown|gr[ae]y|beige|turquoise|colou?rful|detailed|simple|symmetrical|hollow|solid|heavy|empty|busy|straight|upright))`;
// “This” mostly points at the screen, so it is not taken for the model.
const THING = "(?:it|him|her|them|that|that one|the (?:whole )?(?:[\\w'-]+ ){0,3}?[\\w'-]+|(?:its|his|their|both|all the) (?:[\\w'-]+ ){0,2}?[\\w'-]+|everything)";
const DO = '(?:animate|rig|texture|sculpt|smooth(?: out)?|round(?: off)?|bevel|paint|colou?r|bend|twist|stretch|shrink|enlarge|scale(?: up| down)?|resize|rotate|spin|tilt|mirror|flip|duplicate|decimate|simplify|unwrap|re-?mesh|render(?: out)?|re-?render|light|thicken|lengthen|shorten|widen|lower|raise|lift|fill|hollow(?: out)?|straighten|cent(?:er|re)|colou?r|darken|lighten|brighten|soften|sharpen|pose|age|bake|decorate|polish|refine|improve|fix)';
const FIRST = /^(?:(?:and|also|then|now|but|or|next|ok(?:ay)?|great|nice|cool|perfect|good|lovely|yes|no|hmm|well|actually|alright|maybe|wait|oh|awesome|thanks|thank you|i (?:don't|do not) like (?:it|that|the [\w' -]+?)(?=,)|love it|looks (?:good|great|nice)|i like it|not bad)[ ,.!]+)+(?=\w)/;
const STEPS = [
  // Files
  `(?:(?:export|save|store|convert|give|get|send|prepare|download|have|make)(?: me)?(?: ${THING})? ?)?(?:(?:as|to|into|in|for|also) )?(?:(?:an?|the) )?(?:${FORMATS})(?: (?:file|version|format|export))?(?: (?:of ${THING}|too|as well|for .+))?`,
  `(?:export|prepare|optimi[sz]e|save|convert|get|make)(?: ${THING})?(?: ready| work)? (?:for|to|in) (?:my |the |a )?(?:${ENGINE})\\b.*`,
  `(?:(?:can|could|may) (?:i|we)|i(?:'d| would)? (?:need|want|like)|(?:give|get|send) me|let me)(?: also| to)?(?: have| get| see)? (?:it |that |this )?(?:as |in )?(?:an? |the )?(?:${FORMATS}|(?:3d ?)?printable (?:file|version)|low poly version|higher resolution(?: version)?|turntable|(?:closer|better|side|back|top|front) (?:view|look)|render)\\b.*`,
  // Looks
  `(?:make|get|have|turn|colou?r|paint) ${THING} (?:look |be |seem |feel |to be |a )?${MORE_SO}(?:like |as if |out of |of |into |from )?.*`,
  // “Bigger ears” is a wish, “old lighthouses” may be anything.
  `${MORE_SO}${LOOK_ER}(?: [\\w'-]+)?(?: (?:please|on ${THING}|for ${THING}|and .+))?`,
  `${MORE_SO}${LOOK}(?: (?:please|overall))?`,
  `(?:it|that|he|she|they|(?:the|its|his|her) (?:[\\w'-]+ )?[\\w'-]+)(?:'s| is|'re| are| looks?| seems?) (?:still )?(?:(?:a (?:bit|little) |way |much |far )?too \\w+|not \\w+ enough|(?:a (?:bit|little) )?(?:wrong|weird|odd|strange|off|crooked|upside down|floating))(?: .{1,40})?`,
  `(?:it|he|she|they|(?:the|its|his|her) (?:[\\w'-]+ )?[\\w'-]+) (?:should|could|must|needs? to) (?:be|look|have|get) (?:${MORE_SO}(?:${LOOK})|an? .+|more .+|some .+)(?: .+)?`,
  // Parts
  `(?:give|get|put) (?:it|him|her|them|the [\\w'-]+(?: [\\w'-]+)?) (?:an?|some|two|three|four|more|bigger|smaller|longer|shorter|\\w+er|on|in|onto|next|behind|under|inside|at|the)\\b.*|give (?:it|him|her|them|the [\\w'-]+) [\\w-]+s`,
  '(?:add|put|include|place|insert) (?:in |on )?(?:an?|some|two|three|four|five|six|\\d+(?= [a-z])|more|another|the|lots of|a few|[\\w-]+s|snow|grass|fog|smoke|fire|water|rain|fur|hair|moss|rust|dust|detail|text|light(?:ing)?|motion|sound|physics|glow|[\\w-]+ [\\w-]+s)\\b.*',
  `(?:remove|take (?:off|away|out)|delete|lose|drop|get rid of|hide) (?:the|its|his|her|that|those|all the|all|one of the) .+|take (?:the|its|his|her) .+ (?:off|away|out)`,
  `(?:replace|swap|exchange|switch) (?:the|its|his|her|it|them) ?.*(?:with|for|to|by|out)\\b.*`,
  `(?:change|set|turn) (?:the|its|his|her|it|them|all the) ?.*?(?:to|into|so|colou?rs?|materials?|pose|background|shape|size|angle)\\b.*`,
  `(?:move|shift|slide|push|pull|bring|raise|lower|lift|tilt|rotate|turn|scale|spin|bend|stretch) ${THING}(?: .+)?`,
  `${DO} ${THING}(?: .+)?`,
  '(?:can|could|should|let|may) (?:it|he|she|they|him|her|them) (?:have|be|get|wear|hold|stand|sit|lie|look|jump|walk|run|fly)\\b.+|(?:it|he|she|they|the [\\w-]+) needs? (?:an? |some |more )?[\\w -]+',
  '(?:an? |some )?(?:different|other|another) (?:colou?rs?|poses?|backgrounds?|styles?|angles?|materials?|shapes?)|change (?:the|its|his|her) (?:colou?rs?|light(?:ing)?|pose|background|materials?|shape|camera|angle|style|textures?|proportions|size|face|ears|eyes|hair|floor|scene)',
  `(?:make|let|have) (?:it|him|her|them|the [\\w'-]+(?: [\\w'-]+)?) (?:walk|run|jump|wave|spin|turn|rotate|fly|swim|dance|sit|stand|smile|blink|nod|bounce|roll|swing|open|close|glow|move|breathe|look|hold|wear|sleep|loop)\\b.*`,
  '(?:with|without|no|more|fewer|less|maybe|use|try|in)(?: (?:an?|the|some|more|any|only))? (?:different |other |real |brighter |darker )?(?:[\\w-]+ ){0,3}?(?:hat|scarf|trees?|grass|snow|background|floor|ground|base|shadows?|colou?rs?|wood|metal|gold|glass|stone|marble|plastic|clay|bronze|chrome|leather|brick|concrete|fabric|wool|water|light(?:ing)?|detail|details|fur|wings|legs|arms|eyes|ears|tail|roof|doors?|materials?|textures?|polygons|polys|triangles|faces|cycles|eevee|sunset|night|daylight|red|green|blue|yellow|orange|purple|pink|black|white|brown|gr[ae]y|silver)(?: .+)?',
  // The camera
  '(?:(?:show|render|look at|view|see|do|make|turn|now|let me see)(?: me)?(?: (?:it|him|her|them|that|this|the \\w+|one))? )?(?:again )?(?:from (?:(?:the|a|above|below|behind|underneath|further|farther|closer|up|down)\\b).*|at (?:sunset|sunrise|night|dawn|dusk|noon|golden hour)|(?:in (?:the )?(?:snow|rain|fog|sunset|sunlight|moonlight|daylight|a studio|the dark|close-?up|4k|8k|full hd|1080p)).*|by night|closer|close up|(?:the |its )?(?:back|other side|front|side|top|underside|inside)(?: (?:view|of it))?)',
  '(?:go|move|come|get) (?:closer|further away|back a bit)(?: (?:on|to) .+)?|(?:open|close) (?:(?:its|his|her|their) \\w+|the (?:mouth|eyes?|wings?|lid|doors?|hands?|beak|fist|petals))|(?:spin|turn|rotate) (?:it|him|her|them)(?: .+)?',
  '(?:render|do|make|give me)(?: (?:it|that|this|one|a|an))?(?: (?:again|new|final|better|nicer|proper|bigger|higher|quality|render|image|picture|turntable|animation|version|animated|short|slow))+(?: .+)?',
  // Another try
  '(?:the )?same (?:thing |one |model )?(?:but|in|with|as) .+|(?:try|do it) again(?: .+)?|another (?:one|version|try)(?: .+)?|(?:make|do|give me|try) (?:another|a different|a second|two|three|one more)(?: .+)?|go back to the (?:last|previous|first|old) (?:one|version)|i (?:liked|prefer|preferred) the (?:last|previous|first|old|other|original) (?:one|version)',
  "(?:how|what) about (?:an? |some |the |in |with |making |adding |giving |if ).+|what if (?:it|he|she|they|the|we) .+|i (?:want|need|would like|'d like|'d love) (?:it|him|her|them|the \\w+(?: \\w+)?) (?:to |in |with |on |a |\\w+er|more|less).*",
].map((p) => new RegExp(`^(?:${p})$`));
const QUESTION = /^(?:how(?! about)|what(?! about| if)|why|when|where|who|which|is|are|was|does|did|do you|tell|explain|open (?!it|the)|play|call|write|send (?!me)|remind|search|google|find|read|give me (?:the|some|a) (?:weather|news|moment|minute|break|hint|summary)|turn (?:on|off)|switch (?:on|off)|(?:turn|switch) (?:it|that|this|everything|the \w+(?: \w+)?) (?:up|down|on|off)|dim|mute|stop|pause|cancel|close (?:it|this|that)|take an? |thanks?|thank you|make (?:me|us) )\b/;
const PLAINLY_ELSE = /^(?:use|try|switch to|go to) (?:chrome|edge|firefox)$|\b(?:this|the front|the other|the active) window\b|\bmy (?:calendar|lists?|shopping list|notes?|to-?do|e-?mails?|screen|desktop|computer|pc|phone|room|bedroom|kitchen|boss|mum|mom|dad)\b|\bturn it (?:up|down|on|off)\b|\bin the (?:kitchen|living room|bedroom|calendar|office|hall(?:way)?|bathroom) (?:light|lamp)|\b(?:tomorrow|on (?:mon|tues|wednes|thurs|fri|satur|sun)day)\b|\bdollars?\b|\beuros?\b/;

/** @returns whether it is a change or a next step for the 3D thing that was made last. @param project { title, request, brief, tool } */
function follows(text, project) {
  if (!project || (project.tool && project.tool !== 'blender')) return false;
  const whole = heard(text).replace(/[?!.]+$/, '');
  // "Can I get an STL" and "what about a hat" are wishes, though they are asked.
  const t = whole.replace(FIRST, '').replace(/ (?:instead|then|again|too|as well|please|now|for me|a bit|a little|if possible|ok(?:ay)?)$/, '').trim();
  if (t.length < 2 || t.length > 400 || UNSURE.test(t) || QUESTION.test(t) || PLAINLY_ELSE.test(t) || GROCERIES.test(t) || MORE_WISHES.test(t) || LATER.test(t)) return false;
  const about = plain([project.title, project.request, project.brief].filter(Boolean).join(' ')), known = new Set(about.match(/[\p{L}\d]+/gu) || []);
  // "Window" is a thing of the desktop, unless the model is a house and its windows were spoken of.
  const strange = (t.match(FOREIGN) || []).filter((w) => !known.has(w) && !known.has(w.replace(/s$/, '')) && !known.has(`${w}s`));
  if (strange.some((w) => !(/^(?:files?)$/.test(w) && new RegExp(`\\b(?:${FORMATS}|print\\w*|3d) file`).test(t)) && !(w === 'light' || w === 'lights') && !(w === 'printer' && /\b(?:for|to) (?:my|the|a) (?:3d )?printer$/.test(t)) && !(w === 'table' && /\bon (?:an?|the) (?:[\w-]+ )?table$/.test(t)))) return false;
  if (NOT_LOOKS.test(t) && !/\bspin|\bmove|\bturn|\bclear (?:glass|water|coat)/.test(t)) return false;
  if (/^(?:it|this|that)(?:'s| is| looks?| seems?) (?:an? |very |really |so )?(?:\w+)$/.test(t) && !/\btoo\b|\b(?:wrong|weird|odd|strange|off|crooked|floating)$/.test(t)) return false; // praise, not a wish
  if (/\b(?:these|those|this)\b/.test(t)) return false; // points at the screen
  // Pace is about something that moves. Otherwise it is his voice or the music that is meant.
  if (/^(?:a (?:bit|little|lot) |much |way )?(?:faster|slower|quicker)$/.test(t) && !/animat|turntable|spin|walk|loop|second|rotat|video|fly/.test(about)) return false;
  if (/^(?:and|with|plus|also|but with) (?:an? |some |two |three )[\w' -]+$/.test(plain(text).replace(/[,.!?]+/g, '').replace(FIRST, (m) => (/\band\b/.test(m) ? 'and ' : '')))) return true;
  // “Put it on a table” is no table in a document.
  return STEPS.some((re) => re.test(t));
}

// ---------------------------------------------------------------------------- what it is for ---
const ONES = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, sixteen: 16, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, eighty: 80, ninety: 90 };
const NUMBER = `(?:\\d+(?:[.,]\\d+)*|(?:twenty|thirty|forty|fifty|sixty|eighty|ninety)[ -](?:one|two|three|four|five|six|seven|eight|nine)|(?:${Object.keys(ONES).join('|')}))(?: hundred)?(?: ?k\\b| thousand)?(?: (?:and )?(?:a )?(?:five hundred|half))?`;
/** "Ten thousand", "5,000", "5k", "twenty-five hundred" */
function count(said) {
  const s = said.trim(), digits = /^\d+(?:[.,]\d+)*/.exec(s)?.[0];
  let n = digits ? Number(/^\d{1,3}(?:[.,]\d{3})+$/.test(digits) ? digits.replace(/[.,]/g, '') : digits.replace(',', '.')) : s.split(/[ -]/).reduce((sum, w, i) => (i < 2 ? sum + (ONES[w] || 0) : sum), 0);
  if (/ hundred/.test(s.replace(/five hundred$/, ''))) n *= 100;
  if (/\d ?k\b| k\b| thousand/.test(s)) n *= 1000;
  if (/(?:k|thousand) (?:and )?(?:a )?five hundred$/.test(s)) n += 500;
  return Math.round(n * 100) / 100 || 0;
}
const NAMES = { gltf: 'glb', usdz: 'usd', usda: 'usd', usdc: 'usd' };
const FITS = [[/\bunity\b|\bunreal\b|\broblox\b/, ['fbx']], [/\bgodot\b|\bthree\.?js\b|\bweb(?:site| ?page| ?site)?\b|\bbrowser\b|\bbabylon\b/, ['glb']]];

function sizeOf(t) {
  const m = /\b(\d{3,5}) ?(?:x|×|by|times) ?(\d{3,5})\b(?! ?(?:mm|cm|m|met|inch|feet|ft)\b)/.exec(t);
  if (m) return [Number(m[1]), Number(m[2])];
  const upright = /\b(?:vertical|portrait|upright)(?: (?:format|video|render|image|picture|mode|one))?\b|\bstor(?:y|ies)\b.*\b(?:insta\w*|facebook)|\binsta\w* (?:story|stories|reels?)|\breels?\b|\btik ?tok|\bshorts\b|\bphone (?:wallpaper|background)|\b9 ?(?::|by|x) ?16\b/.test(t);
  const square = /\bsquare (?:image|picture|render|format|video|animation|loop|version|post|crop|one|thumbnail)|\b(?:in|as|make it|render it|a) (?:a )?square$|\binsta\w*(?: post)?\b|\bprofile (?:picture|pic)|\balbum cover|\b1 ?(?::|by|x) ?1\b/.test(t) && !upright;
  const [, k] = /\b(8k|4k|2k|1440p|1080p|720p|full hd|uhd|ultra hd|hd)\b(?! (?:tri|pol|face|vert))/.exec(t) || [];
  const wide = k ? { '8k': [7680, 4320], '4k': [3840, 2160], uhd: [3840, 2160], 'ultra hd': [3840, 2160], '2k': [2560, 1440], '1440p': [2560, 1440], '720p': [1280, 720] }[k] || [1920, 1080] : /\bthumbnail/.test(t) ? [1280, 720] : /\bwallpaper|\bdesktop background/.test(t) && !upright ? [3840, 2160] : null;
  const [w, h] = wide || [1920, 1080];
  if (square) return k ? [h, h] : [1080, 1080];
  if (upright) return [h, w];
  return wide;
}

function secondsOf(t) {
  if (/\bhalf (?:a )?minute\b/.test(t)) return 30;
  const m = new RegExp(`\\b(${NUMBER}(?:[ -]?(?=[sm]e?[cio])|(?<=\\d)(?=s)))(seconds?|secs?|s|minutes?|mins?)\\b(?! (?:hand|floor|chapter|walk|drive|one|version|mug|model))`).exec(t.replace(/\ba second\b(?! long)/g, ' '));
  if (!m) return 0;
  return count(m[1]) * (/^m/.test(m[2]) ? 60 : 1);
}

/** The file of theirs that is named, as they said it. */
function fileOf(text) {
  const s = String(text || '').replace(/ dot (?=(?:blend|glb|gltf|fbx|obj|stl|usdz?|ply)\b)/gi, '.'), ends = `(?:${EXT}|svg|png|jpe?g|webp|hdr|exr)`;
  const way = new RegExp(`(?:[a-z]:[\\\\/]|\\\\\\\\|~[\\\\/]|%\\w+%[\\\\/]|(?<![\\w.])/)[^"“”<>|?*\\n]*?\\.${ends}(?![\\w])`, 'i').exec(s);
  if (way) return way[0];
  const quoted = new RegExp(`["“'‘]([^"“”\\n]{1,120}?\\.${ends})["”'’]`, 'i').exec(s);
  if (quoted) return quoted[1];
  const m = new RegExp(`((?:[\\p{L}\\d_()&-]+ ){0,4})([\\p{L}\\d_().&-]*[\\p{L}\\d_)]\\.${ends})(?![\\w])`, 'iu').exec(s);
  if (!m) return '';
  // Of the words before it, those belong to the name that come after the last verb or little word.
  const before = m[1].trim().split(' '), last = before.findLastIndex((w) => /^(?:the|an?|in|into|on|of|from|to|for|with|and|then|open|load|import|take|use|get|grab|file|model|scene|called|named|fix|repair|convert|export|render|animate|rig|texture|clean|up|optimi[sz]e|please|you|bob|at|as|add|make|change|simplify|decimate|unwrap|light|bake|this|that|out|normals|turn|join|merge|combine)$/i.test(w));
  return [...before.slice(last + 1), m[2]].filter(Boolean).join(' ');
}

/** What the wish says of its use: { for, formats, faces, size, seconds, clear, watch, file, engine } */
function purpose(text) {
  const t = plain(text), file = fileOf(text), rest = file ? t.replace(plain(file), ' ') : t;
  const print = /\b(?:3d[ -]?)?print(?:s|ed|able|er|ing)?\b(?! (?:as pdf|on paper))|\bslicer\b|\bresin\b|\bfilament\b/.test(rest);
  const game = /\b(?:game|games|gaming|unity|unreal|godot|roblox|game-?ready|vr ?chat)\b(?! (?:board|night|controller|console|room|boy))/.test(rest);
  const web = /\b(?:website|web ?site|web ?page|for the web|browser|three\.?js|web ?gl|online shop|web ?shop)\b/.test(rest), seconds = secondsOf(rest);
  const moves = /\banimat\w*|\bturntable|\bwalk(?:ing)? cycle|\brun cycle|\bvideo\b|\bfly-?through|\bspinning\b|\blooping\b|\bmp4\b|\bgif\b/.test(rest) || seconds > 0;
  const use = print ? 'print' : game ? 'game' : web ? 'web' : moves ? 'animation' : '';
  const named = [];
  for (const m of rest.matchAll(/(?<!\d )(?<!\d)\b(glb|gltf|fbx|obj|stl|3mf|usd[acz]?|ply)\b/g)) { const n = NAMES[m[1]] || m[1]; if (!named.includes(n)) named.push(n); }
  // A file that is to be converted is where it comes from, not what is wanted.
  const fits = [...new Set([...(print ? ['stl', '3mf'] : []), ...FITS.filter(([re]) => re.test(rest)).flatMap(([, f]) => f)])];
  const formats = named.length ? named : fits.length ? fits : game ? ['glb', 'fbx'] : [];
  const f = new RegExp(`\\b(${NUMBER}) ?(?:or (?:less|fewer) |low |max(?:imum)? )?(?:triangles?|tris?|pol(?:y|ys|ies|ygons?)|faces|quads)\\b`).exec(rest.replace(/\blow poly\b/g, ' '));
  const m = new RegExp(`\\b(?:pol(?:y|ygon)|tri(?:angle)?|face) ?(?:count|budget|limit)(?: (?:of|is|under|below|about|around|max|at))* (${NUMBER})`).exec(rest);
  const faces = count((m || f)?.[1] || '');
  return {
    for: use, formats, faces: faces >= 4 ? faces : 0, size: sizeOf(rest), seconds,
    clear: /\btransparent (?:back ?ground|png|backdrop)|\b(?:no|without(?: an?| any| the)?) (?:back ?ground|backdrop)|\b(?:back ?ground|backdrop) (?:should be |is |to be )?transparent|\balpha(?: channel| background)?\b(?! (?:romeo|male|version))|\bcut ?-?out\b/.test(rest),
    watch: /\b(?:let me|i (?:want|would like|'d like) to|can i|so i can) (?:watch|see (?:you|it (?:being|while|as)|how you))\b|\bwatch (?:you|it (?:being|grow|happen|come))|\b(?:show me|do it|make it|build it|work|live) (?:live |it )?in blender\b.*\b(?:as you|while|live|step by step)|\blive in blender\b|\bin blender\b.*\b(?:as you go|while you|live\b|so i can see|in front of me)|\bin front of me\b|\bon[- ](?:(?:the|my) )?screen\b|\bas you (?:go|make|build|model)|\bwhile you (?:make|build|model|work|do|create)\b/.test(t),
    file, engine: /\b(?:in|with|using|use|via) (?:the )?cycles\b|\bcycles (?:render|engine)/.test(rest) ? 'cycles' : /\bee?vee?e?\b/.test(rest) ? 'eevee' : '',
  };
}

module.exports = { wants, follows, purpose };
