'use strict';
// Which sentences plainly ask for a small program to be written, and which go on with the one just made. Sure ones only: what
// is not taken here still reaches the model, which can ask for a program with one line of its own.

const POLITE = /^(?:(?:hey |hi |ok(?:ay)? )?bob\b[,!. ]*)?(?:(?:please|ok(?:ay)?|now|so|right|hey|well|also|and)\b[, ]*)*(?:(?:can|could|would|will) you (?:please |quickly |maybe |just )*|(?:i(?:'d| would) like|i (?:want|need)) (?:you to )?|let['’]?s |help me |go ahead and )?(?:please |quickly |just )*/i;
const MAKE = /^(?:make|build|create|write|code(?: up)?|program(?:me)?|develop|design|put together|knock (?:up|together)|whip up|set up|generate|implement|prototype)\b\s*/i;
const CODE = /^(?:code(?: up)?|program(?:me)?|develop|implement|prototype)\b/i; // these say already that it is a program
const ONE = '(?:(?:me|us)\\s+)?(?:up\\s+)?(?:an?|another|one|some|two|three|my own|our own)\\s+';
const HOW = '(?:(?:very|really|quite|super|nice|little|small|tiny|simple|basic|quick|short|cool|fun|good|great|beautiful|pretty|modern|clean|responsive|interactive|working|complete|whole|full|new|personal|static|mobile|offline|online|classic|retro|one[- ]page|single[- ]page|multi[- ]?page|2d|two[- ]player|text(?:[- ]based)?|command[- ]line|local|proper|professional|elegant|minimal(?:ist)?|dark|colou?rful|portable|self[- ]contained)[, ]+(?:and |but )?)*';
const LANG = '(?:python|powershell|power shell|node(?:\\.?js)?|java ?script|js|html5?|css|vanilla js|bash|batch|canvas)';
const END = '(?=\\s*(?:$|[.,;:!?(]|\\b(?:that|which|where|for|about|with|without|of|like|called|named|to|in|on|from|using|where|so|as|and|by|i|we|please|showing|listing|displaying|based|whose)\\b))';
const GAMES = 'snake|tetris|pong|breakout|brick breaker|flappy bird|space invaders|pac-?man|tic[- ]?tac[- ]?toe|noughts and crosses|connect four|hangman|minesweeper|memory(?: card)?|2048|asteroids|platformer|platform|sudoku|jump and run|jump\'?n\'?run|solitaire|chess|checkers|simon says|whack[- ]a[- ]mole|racing|maze|puzzle|quiz|trivia|typing|arcade|browser|web|card|word|clicker|shooter|arkanoid|frogger|battleships?|mastermind|wordle';
// What is a program whatever stands around it
const THING = new RegExp(`^${ONE}${HOW}(?:${LANG} )?(?:(?:[\\w'’&-]+ ){0,4}?(?:web ?sites?|web ?pages?|home ?page|landing page|web ?app(?:lication)?s?|browser (?:game|app|tool)|single[- ]page app)|(?:(?:${GAMES}) ){1,2}(?:web |browser )?(?:game|clone|app)|(?:snake|tetris|pong|breakout|flappy bird|space invaders|pac-?man|tic[- ]?tac[- ]?toe|minesweeper|hangman|asteroids|whack[- ]a[- ]mole)(?: game| clone)?|${LANG} (?:scripts?|programs?|programmes?|tools?|modules?|librar(?:y|ies)|packages?|functions?|class|apps?|games?|pages?|snippets?)|command[- ]line (?:tool|program|app)|cli(?: tool)?|(?:[\\w-]+ ){0,2}web ?app)${END}`, 'i');
// Scripts, apps, programs and games are other things too: they need a word more
const DOES = '(?:that|which|to|for (?:renam|sort|convert|clean|find|count|copy|mov|back|check|calculat|track|learn|practi[sc])\\w*)';
const LOOSE = new RegExp(`^${ONE}${HOW}(?:(?:script|(?:small |little )?(?:program|programme|tool|utility)|app|application)\\s+(?:that|which|to|where)\\s+(?:\\w+ly )?(?:i can |you can |lets? (?:me|you|us|people|kids) |helps? (?:me|us) |can )?(?!me\\b|be\\b)[a-z]+|(?:(?!board|card|role|party|drinking|video|outdoor|ball|team|pen)[\\w'’-]+ ){0,2}(?:game|app)\\s+(?:where|in which|with (?:a |the )?(?:player|score|levels?|keyboard|arrow)))`, 'i');
const SELF = /^(?:the game )?(?:snake|tetris|pong|breakout|minesweeper|flappy bird|space invaders|tic[- ]?tac[- ]?toe|hangman)(?: (?:in|with|for|using) .+)?$/i;
// After “programme …” nearly anything is one
const CODED = new RegExp(`^${ONE}${HOW}[\\w'’-]+`, 'i');

const NOT = new RegExp([
  // made by tools of their own
  '^(?:me )?(?:an?|another|some|\\d+) (?:[\\w-]+ ){0,3}?(?:fav ?icons?|logos?|icons?|banners?) for\\b', '\\b(?:matlab|octave|simulink) (?:script|program(?:me)?|function|code)s?\\b',
  // made elsewhere
  '\\b(?:in|with|on|using|via|as an?) (?:my |the |our )?(?:wix|word ?press|squarespace|canva|framer|webflow|google sites|notion|unity|unreal|godot|scratch|roblox|game ?maker|rpg maker|power ?point|excel|google sheets|sheets|access|word|figma|xcode|android studio|swift|kotlin|flutter|react(?: native)?|next\\.?js|angular|vue|svelte|django|rails|laravel|php|rust|c\\+\\+|c#|java(?! ?script)|matlab|jupyter|colab|arduino|blender|chatgpt|claude|copilot|gemini|lovable|replit|v0|bolt|minecraft|power ?apps|shopify|zapier|power automate|after effects|obs)\\b',
  // in a project of their own, or in the window in front
  '\\b(?:in|into|to|for|from) (?:my|this|the|our|that) (?:\\w+ )?(?:project|repo(?:sitory)?|code ?base|file|folder i have open|editor|terminal|vs ?code|cursor|window|document|notebook|jira|github|issue|pull request)\\b(?! (?:manager|list|names?|types?))',
  // words about it, or other things of the same name
  '\\b(?:script|programme?|play) (?:for|of|to) (?:a |an |the |my |our |this )?(?:\\w+ ){0,2}(?:video|film|movie|speech|play|podcast|sketch|scene|youtube|presentation|concert|event|evening|wedding|conference|call|voice ?over|ad|advert|commercial|interview|show|day|week|theat(?:er|re)|workout|festival|tiktok|reel)\\b',
  '\\b(?:training|workout|fitness|exercise|study|concert|event|tv|radio|theat(?:er|re)|loyalty|conference|exchange|degree|film|movie|video|sales|call|phone|play|youtube|tiktok|podcast) (?:program(?:me)?|script)\\b',
  '\\b(?:board|party|drinking|card|video) game (?:night|evening|list|plan|rules|idea)|\\bgame (?:plan|night|day|room|server|account|idea|design document)\\b|\\b(?:web ?site|web ?page|app|game) (?:bookmark|shortcut|account|password|login|review|icon|logo|folder|list|link|tab|idea|names?|plan|mock-?up|wireframe|brief|poster|banner|budget|proposal|copy|policy)s?\\b',
  '\\b(?:list|table|summary|comparison|picture|drawing|sketch|poster|logo|essay|text|letter|mail|email|message|report|article|post|review|description|story|poem|presentation|slides?|plan|idea|ideas|names?|video|song|beat|prompt|spec|specification|user story|ticket|issue|note|reminder|appointment|event|playlist|spreadsheet|folder|shortcut|bookmark|account|password|backup|copy|screenshot|diagram|flow ?chart|mind ?map|widget|model|quote|budget|budget sheet) (?:for|of|about|on|to|from|with|that|which|describing|comparing|how)\\b(?=.*\\b(?:web ?site|web ?page|app|game|script|program|tool)s?\\b)',
  '\\b(?:lego|paper|cardboard|wooden|minecraft|3-?d[- ]print)\\b',
  '\\b(?:commit|branch|pull request|merge|repo(?:sitory)?|variable|dockerfile|regex|regular expression|sql|query|formula|macro)\\b',
].join('|'), 'i');
// A second errand of quite another kind: then the whole sentence is split first, see ../../crew/plan.js
const ERRAND = /(?:,|;|\band\b|\bthen\b)\s+(?:then |also |please )*(?:(?:send|e?mail|tidy|remind|book|order|buy|translate|summari[sz]e|close|play (?:some|a|the)|search|look up|call|text|print|upload|publish|deploy|push|host)\b|(?:write|make|create|draft|draw|find|open|put) (?!it\b|them\b|sure\b)(?:me )?(?:an? |the |my |some )?(?:\w+ ){0,3}(?:essay|letter|e?mail|report|song|beat|poster|logo|slides?|presentation|spreadsheet|hotel|flight|model|playlist|word|excel|spotify|downloads|note|appointment))/i;
const QUESTION = /^(?:how|what|which|why|who|when|where|is|are|do|does|did|should|tell|show|explain|teach|find|search|look|open|go|read|remind|schedule|translate|summari[sz]e|play|close)\b/i;

function wants(text) {
  const t = String(text).split('\n')[0].trim().replace(/[’]/g, "'").replace(/[\s.!]+$/, ''), bare = t.replace(POLITE, '');
  if (!bare || bare.length > 1500 || QUESTION.test(bare) || /\?$/.test(t) && !/^(?:.{0,20})\b(?:can|could|would|will) you\b/i.test(t)) return false;
  const verb = MAKE.exec(bare), rest = verb ? bare.slice(verb[0].length) : /^(?:i(?:'d| would) like|i (?:want|need))/i.test(t.replace(/^(?:hey |ok(?:ay)? )?bob\b[,. ]*/i, '')) ? bare : '';
  if (!rest) return false;
  const head = rest.split(/[.;:]\s/)[0];
  if (NOT.test(rest.slice(0, 220)) || ERRAND.test(rest)) return false;
  if (THING.test(rest)) return !/^\S*\s*(?:an?|another) (?:\w+ ){0,3}web ?(?:site|page)s? (?:to|into|as) (?:a |an |my )?(?:pdf|word|picture|favou?rites|bookmarks?)\b/i.test(` ${head}`);
  if (LOOSE.test(rest)) return true;
  if (verb && !/^design|^set/i.test(verb[0]) && /^(?:me )?(?:tetris|pong|breakout|minesweeper|flappy bird|space invaders|tic[- ]?tac[- ]?toe|pac-?man)(?: (?:clone|game))?$/i.test(head)) return true;
  return !!verb && CODE.test(verb[0]) && (SELF.test(head) || (CODED.test(rest) && !/\b(?:thermostat|heating|vcr|tv|remote|oven|microwave|washing machine|lights?|alarm|robot|vacuum|router|key ?fob|radio|satnav|coffee|sheet|spreadsheet)\b/i.test(rest)));
}

// --- going on ---
const PARTS = /\b(?:dark (?:mode|theme)|light (?:mode|theme)|theme|colou?rs?|palette|fonts?|text|heading|headline|title|subtitle|buttons?|menu|nav(?:igation)?|header|footer|sidebar|section|page|background|layout|spacing|margin|icons?|animations?|logo|favicon|form|field|input|label|table|column|row|cards?|chart|player|paddle|ball|bird|ship|enem(?:y|ies)|snake|food|bricks?|blocks?|walls?|levels?|lives|life|score|high ?score|best score|leader ?board|speed|gravity|difficulty|easy mode|hard mode|sounds?|sound effects|music|particles|power-?ups?|obstacles?|pipes|board|grid|controls|keys|keyboard|touch|mobile|phone|timer|countdown|breaks?|rounds?|pause|start button|reset|undo|redo|search|filter|export|import|print|save|settings|language|questions?|answers?|game over|screen|tests?|readme|comments?|options?|arguments?|flags?|dry run|output|log|function|type hints|docstrings?|error handling|validation|responsive|css|html|javascript|python|code|script|program|game|app|site|website|tool)\b/i;
const ELSEWHERE = /\b(?:volume|brightness|wallpaper|wi-?fi|bluetooth|desktop|task ?bar|task list|to-?do list|shopping list|calendar|appointment|meeting|reminder|alarm|e?mails?|message|spotify|playlist|song|this (?:window|tab|document|file|sheet|slide|cell|paragraph|sentence|photo)|the (?:window|tab|document|spreadsheet|volume|presentation|slide|essay|letter)|in (?:word|excel|power ?point|outlook|chrome|edge|windows)|mouse|cursor speed|downloads|recycle bin|your (?:voice|bar|dot|face)|bob['’]?s|yourself|you (?:talk|speak))\b/i;
// Said to the PC itself, though a program may have music, a screen and pages too. To take it for the program would cost money and leave the PC as it is.
const AT_THE_PC = new RegExp(`^${[
  '(?:turn|switch) (?:up |down |on |off )?(?:the |my )?(?:music|sounds?|audio|lights?|lamp|screen|page|tv|radio)(?: (?:up|down|on|off|over|back))?(?: (?:a (?:bit|little)|again|please|now))*$',
  '(?:pause|stop|resume|continue|mute|unmute|play|skip) (?:the |my |some )?(?:music|sounds?|audio)\\b',
  '(?:turn on|turn off|switch to|switch on|switch off) (?:the )?(?:dark|light) mode$',
  '(?:dim|lock|unlock|brighten|darken|clean|record|share|rotate) (?:the |my )?screen\\b',
  'make (?:the |my )?screen (?:a (?:bit|little) )?(?:brighter|darker|dimmer|lighter)\\b',
  '(?:close|go|scroll|reload|refresh|leave|open|show|turn over) (?:back |down |up |on )?(?:to )?(?:the |this |my )?(?:next |last |previous |first |start )?(?:pages?|menu|settings|screen)$',
].join('|')}`, 'i');
const ABOUT_IT = /\b(?:it|its|that|this|them)\b/i;
const WAYS = /\b(?:bigger|smaller|larger|darker|brighter|lighter|faster|slower|shorter|longer|louder|quieter|simpler|easier|harder|prettier|nicer|cleaner|more \w+|less \w+|round(?:er|ed)?|wider|narrower|bold(?:er)?|(?:red|blue|green|yellow|orange|purple|pink|black|white|grey|gray|brown|teal|gold)|work on (?:a |my |the )?phones?|responsive|offline|better)\b/i;

/** @param p what was made last, with its source: its own words count, so that “make the croissant bigger” is about the bakery */
function follows(text, p) {
  const t = String(text).trim();
  if (t.length > 1200 || ELSEWHERE.test(t) || /\?$/.test(t) && !/\b(?:can|could|would|will) you\b/i.test(t)) return false;
  if (wants(t) || AT_THE_PC.test(t.replace(POLITE, '').replace(/[\s.!]+$/, ''))) return false;
  if (PARTS.test(t)) return !/^(?:\W*(?:please|now|and|also|then|bob)\W+)*add (?!an? |the |some |more |another |support|sound|dark|tests?|keyboard|touch|levels?|comments|music)[\w\s]+ to (?:my|the) /i.test(t);
  if (ABOUT_IT.test(t) && WAYS.test(t)) return true;
  const own = String(p?.source || '').toLowerCase(), nouns = [...t.toLowerCase().matchAll(/\b(?:the|an?|more|another|of|all)\s+([a-z]{4,})(?:\s+([a-z]{4,}))?/g)].flatMap((m) => [m[1], m[2]]).filter((w) => w && !/^(?:more|little|bigger|smaller|faster|slower|different|other|same|thing|file|folder|note|list|time|table|picture|photo)$/.test(w));
  return nouns.some((w) => new RegExp(`\\b${w.replace(/s$/, '')}`).test(own));
}

module.exports = { wants, follows };
