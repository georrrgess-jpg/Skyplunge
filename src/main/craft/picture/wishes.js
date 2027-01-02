'use strict';
// Which sentences are plainly for the tool that designs: posters, flyers, logos, thumbnails and the like. A yes starts work
// without asking a model, so every doubt is a no: the model that hears the sentence then can still choose the tool.
//
//   wants(text)          a new design, said with all that is needed to begin
//   follows(text, made)  a change to the design that was just made
//   brings(text)         what the words say about size, paper and number: { size, print, count }
//
// Pictures that show something ("a poster of a tiger", "a cat sticker", "a birthday card") stay with ../../art, and
// infographics to look at on the board with ../../visual.
const { remembered } = require('../../later');
const { Opened } = require('../../opening');

const LEAD = /^(?:(?:(?:hey|hi|hello|ok|okay|yes|yeah|so|well|now|and|also|then|please|alright|right|great|cool|thanks|bob|actually|maybe|sorry|(?:can|could|would|will) you|(?:can|could) i (?:have|get)(?= )|i(?:'d| would) (?:like|love|want) you to|i (?:want|need) you to|you can|you should|go ahead and|let's|try to|just|quickly|kindly|help me(?: to)?|do me a favou?r and|be so (?:kind|nice) (?:and|to)|it would be (?:nice|great) if you(?: could)?|would you mind|is it possible to|are you able to) )+)/;
const TAIL = /(?: (?:please|for me|thanks|thank you|bob|now|right now|quickly|if you can|if you could|if possible|real quick|will you|would you|can you|okay|ok))+$/;

/** Lower case, without what people say while they think. Quoted words become one, since they are to be written and not understood. */
const plain = remembered((text) => {
  let t = String(text || '').replace(/[’‘]/g, "'").replace(/["“”][^"“”]*["“”]/g, ' quoted ').toLowerCase().replace(/(\d)[.:](\d)/g, '$1_$2').replace(/[^\p{L}\p{N}'_&%#$€£+@-]+/gu, ' ').replace(/(\d)_(\d)/g, '$1:$2');
  t = ` ${t} `.replace(/ (?:u+h+m*|u+m+|e+rm*|hm+|a+h+|you know|i mean|sort of|kind of|kinda|basically|i guess|or something(?: like that)?|or so)(?= )/g, ' ').replace(/ (an?|me|my|the|make|need|want) like(?= )/g, ' $1').replace(/ (an?|the|me|for|my) (?=\1 )/g, ' ').replace(/ an? (?=(?:an?|the|my|our) )/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 2; i++) t = t.replace(TAIL, '');
  return t.replace(LEAD, '').trim();
});

const MAKE = "(?:make|create|design|build|do(?= (?:me|us|an?|the|some|two|three|my|our) )|draft|craft|produce|generate|prepare|lay out|come up with|(?:whip|knock|draw|cook|work)(?: me| us)? up|(?:put|throw|knock)(?: me| us)? together|(?:making|creating|designing))";
const NEED = "(?:i(?:'ll| will)? (?:need|want)|we (?:need|want)|i(?:'d| would) (?:like|love)(?: to have)?|give me|give us|i(?:'m| am) (?:looking for|after)|i could use)";
const SOCIAL = '(?:instagram|insta|ig|pinterest|social(?: media)?|snapchat|tik ?tok|whats ?app|facebook|linkedin|twitter|x|threads)';
// Each with the words that belong to its name. What also means something else needs more than its name, see SENSE.
const THING = `(?:${[
  'posters?', 'placards?', 'fl[iy]ers?', 'leaflets?', 'pamphlets?', 'hand ?bills?', 'invit(?:ation|e)s?(?: cards?)?', 'save[- ]the[- ]dates?(?: cards?)?', 'logos?', '(?:app |website )?icons?', 'fav ?icons?', 'banners?', 'thumb ?nails?',
  `(?:${SOCIAL}) (?:posts?|stor(?:y|ies)|graphics?|visuals?|carousel|tiles?|pins?|covers?|headers?|banners?)`, '(?:business|visiting|calling) cards?', '(?:album|record|cd|ep|single|book|e-?book|novel|magazine|podcast|playlist|mixtape|song|cook ?book) covers?', 'cover art',
  '(?:channel|youtube|twitch) (?:art|headers?)', 'menus?', '(?:menu|price) (?:cards?|boards?|lists?)', '(?:posts?|stor(?:y|ies)|graphics?) for (?:instagram|insta|ig|pinterest|snapchat|social media)', 'certificates?', 'diplomas?', 'labels?', 'stickers?', 'wall ?papers?', '(?:phone|desktop|lock ?screen) backgrounds?', 'info ?graphics?', '(?:info|fact|tip|quote|recipe|place|loyalty) cards?',
  'product (?:pictures?|photos?|images?|shots?)', 'post ?cards?', '(?:gift )?vouchers?', 'coupons?', '(?:raffle|concert|event|entry|party) tickets?', '(?:shop |door |yard |parking |warning |welcome |wedding )?signs?', 'bookmarks?', 'name tags?',
].join('|')})(?: (?:image|picture|graphic))?`;
const COUNT = { a: 1, an: 1, one: 1, another: 1, two: 2, a_couple: 2, three: 3, a_few: 3, some: 3, several: 3, four: 4, 2: 2, 3: 3, 4: 4 };
const MANY = '(?:two|three|four|five|[2-6]|a couple(?: of)?|a few|some|several|a set of|a bunch of|different)';
const VERSIONS = `(?:${MANY}|a|an) (?:\\w+ )?(?:versions?|variations?|options|drafts?|ideas|designs?|takes|proposals|suggestions|alternatives) (?:of|for|on) `;
const SMALL = '(?:for|of|to|in|on|about|with|from|and|or|that|which|at|by|as|into|the|this|these|those|it|is|are|be|if|not|than|i|you|we|need|have|text|words|slogan|caption|list|folder|file|video of|presentation|slides?|deck|3d|3-d)';
/** What may stand between "a" and the thing: "a really nice, simple birthday party". */
const HOW = `((?:(?!${SMALL} |${THING}(?: |$))[\\p{L}\\p{N}'&:-]+ ){0,7}?)`;
/** What may come after its name. "Logo folder", "banner blocker", "poster bigger" and "thumbnail generator" are about something else. */
const NEXT = '(?= (?:for|of|about|on|with|without|that|that\'s|thats|which|where|when|saying|says|reading|called|named|titled|announcing|advertising|promoting|inviting|showing|telling|to|in|as|and|by|using|because|size|sized|design|designs|ideas|a[2-6]|landscape|quoted|from|before|so|it|we|my|our|his|her|their|the|i|please|maybe|something|nothing|not|very)(?: |$)|$)';
const NEW = new RegExp(`^(?:${MAKE}|${NEED})(?: (?:me|us|myself|my \\w+|him|her|them))?(?: up)? (${VERSIONS})?(?:(an?|one|another|some|${MANY}|my|our|the|his|her|their) )?${HOW}(${THING})${NEXT}(.*)$`, 'u');

// --- what is not for it ----------------------------------------------------------------------------
const PROGRAMS = "(?:paint(?:\\.net| net| 3d)?|word|excel|power ?point|publisher|photo ?shop|illustrator|in ?design|adobe(?: express)?|express|canva|figma|gimp|photopea|krita|inkscape|affinity|corel(?: ?draw)?|blender|tinkercad|sketch(?:up)?|procreate|light ?room|google (?:docs|slides|drawings)|docs|slides|one ?note|notion|notepad|notes|outlook|gmail|vs ?code|chat ?gpt|gemini|claude|copilot|mid ?journey|firefly|dall-?e|premiere|after effects|davinci(?: resolve)?|cap ?cut|html|css|svg|python|javascript|react|latex|minecraft|roblox|clip ?studio|libre ?office|ai)";
const ELSEWHERE = new RegExp(`\\b(?:in|on|with|using|via|through|inside|into|by) (?:the |my |a |an |new |empty |microsoft |ms |google |adobe )*${PROGRAMS}\\b(?! (?:class|course|workshop|lesson|club|and))|\\b(?:on|in|to|across|over) (?:the |my |this )?(?:\\w+ )?(?:screen|whiteboard|board|browser|clipboard|document|spreadsheet|page i|slide|slides|presentation|chat)\\b|\\b(?:3 ?-?d|gifs?|animated|animation|code for|template)\\b`);
// Something that only the screen or the conversation can tell. "This Saturday" is a day.
const TIME = '(?:week(?:end)?|month|year|summer|winter|spring|autumn|fall|christmas|halloween|easter|(?:mon|tues|wednes|thurs|fri|satur|sun)day|evening|afternoon|morning|season|semester|term)';
const POINTS = new RegExp(`\\b(?:this|these|those)\\b(?! ${TIME}\\b)|\\b(?:of|from|like|using|with|into|to|for|about|out of) (?:that|it|him|her|them)\\b(?! \\w+(?:day|week|party|sister|mother|brother|wedding))|\\b(?:same as|like (?:the|my|our) (?:last|other|first|second|old|previous)|(?:the|my) (?:last|previous) one|(?:i|you|we) (?:just )?(?:made|sent|copied|selected|wrote|showed|said|talked)|(?:from|with|using|out of) (?:my|the|our) (?:own )?(?:\\w+ )?(?:photos?|pictures?|images?|logo|selfie|drawing|file|notes|text|screenshot))\\b`);
const DO = '(?:send|hang (?!up)|e-?mail|print|open|post|upload|publish|share|attach|put|save|set|find|search|look up|write|book|order|buy|remind|call|play|turn|start|close|delete|translate|move|copy|insert|add it|paste|show me|tell|text|message|make|create|design|build|draw|research|check|schedule|download|rename|explain|calculate|summari[sz]e|plan|get)';
const THEN = new RegExp(`\\b(?:and|then|plus|also|after that|afterwards)(?: (?:then|also|please|maybe|you can|afterwards))* ${DO}\\b|\\bthen\\b|\\b(?:and|plus|as well as) (?:an?|some|the|two|three|my) (?:[\\w-]+ ){0,3}?(?:${THING}|playlists?|(?:\\w+ )?lists?|essays?|songs?|beats?|presentations?|slide ?shows?|slides|decks?|e-?mails?|letters?|web ?sites?|models?|videos?|spreadsheets?|sheets?|tables?|reports?|reminders?|budgets?|speech|poems?|stor(?:y|ies)|plans?|recipes?|timers?|quiz)\\b`);
const THEN_SAID = new RegExp(`\\band (?:then )?${DO} (?:it|them|that|this|me)\\b|\\bthen ${DO}\\b`);
/** Said of a program of theirs, of what only the screen can tell, or with a second errand: no maker begins such a thing by itself. */
const ELSEWHERE_TOO = new RegExp(ELSEWHERE.source.replace('|gifs?|animated|animation|code for|template', ''));
const elsewhere = (text, after = '') => { const t = plain(text); return ELSEWHERE_TOO.test(t) || POINTS.test(after) || THEN.test(after); };
/** Words that say nothing about what it is for: with these alone the question is still open. */
const BLANK = /\b(?:really|very|super|nice|cool|new|good|great|awesome|amazing|beautiful|pretty|simple|quick|small|little|big|large|professional|modern|cute|fancy|colou?rful|clean|minimal(?:ist)?|elegant|custom|proper|decent|whole|own|better|different|printable|printed|digital|short|a[2-6]|size|sized|design|designs|ideas|landscape|portrait|square|red|blue|green|yellow|black|white|pink|purple|orange|please|and|or|a|an|one|some|it|to|print|for|me|us|with|in|on|by|today|tomorrow|tonight|something|nothing|maybe|not|too|very|the|my|our|image|quality|high)\b|\d+/g;

/** For names that mean more than one thing: what has to be said, or must not be. @returns true when it is the thing on paper */
function meant(thing, how, after) {
  const all = `${how} ${thing} ${after}`, says = /\b(?:quoted|says|saying|reads|reading|with (?:the|my|our|a) (?:name|text|words?|title|quote|date|slogan)|quotes?|logo)\b/.test(all);
  if (/^(?:poster|placard|logo|banner|sign|sticker|wall|icon|app icon|album|book|cover|product|post ?card|phone|desktop|lock)/.test(thing) && /^ (?:of|showing) /.test(after)) return false;
  if (/^invit/.test(thing)) return !/\b(?:calendar|teams|zoom|meetings?|meet|discord|slack|calls?|links?|interview|lunch with|e-?mail|event invite|appointment)\b/.test(all);
  if (/^stickers?$/.test(thing)) return says || /^ (?:for|to|about) /.test(after);
  if (/^(?:app |website )?icons?$/.test(thing)) return /\b(?:app|game|website|site|extension|program|channel|podcast|shop|favicon|brand)\b/.test(all);
  if (/^wall|background/.test(thing)) return says || /\b(?:gradient|minimal\w*|geometric|abstract|typograph\w*|calendar|schedule|timetable|motivation\w*|plain|branded|initials|name)\b/.test(all);
  if (/^menus?$|^menu |^price /.test(thing)) return /\b(?:restaurant|caf[eé]|coffee|bistro|bar|pub|bakery|pizzeria|pizza|food (?:truck|stand|stall)|wedding|cocktails?|drinks?|wine|takeaway|take-?out|diner|burger|sushi|ice cream|tea|canteen|catering|shop|salon|event|brunch)\b/.test(all) && !/\b(?:week|weekly|tonight|dinner for|meal|drop-?down|context|navigation|website|app|nav|start|html|diet)\b/.test(all);
  if (/^certificates?|^diploma/.test(thing)) return !/\b(?:ssl|tls|https?|local ?host|servers?|domains?|self-?signed|signing|root|keys?|ssh|security|nginx|web ?site|azure|code)\b/.test(all);
  if (/^labels?$/.test(thing)) return /\b(?:jars?|bottles?|jam|honey|wine|beer|candles?|soaps?|products?|gifts?|spices?|sauce|cosmetics?|tins?|packag\w*|clothing|clothes|juice|tea|coffee|cans?|chutney|marmalade|gin|cheese|boxes)\b/.test(all) && !/\b(?:gmail|e-?mails?|inbox|messages|chart|axis|shipping|github|issues?|cells?|column)\b/.test(all);
  if (/^info ?graphic/.test(thing)) return /\b(?:instagram|insta|pinterest|social media|linkedin|to print|for print|printed|poster|a[2-5]|png|pdf|psd|handout|hang up)\b/.test(all);
  if (/^(?:info|fact|tip|recipe|quote) /.test(thing)) return / \w/.test(after) || !!how.replace(BLANK, '').trim();
  if (/^(?:facebook|linkedin|twitter|x|threads|whats ?app) (?:posts?|stor)/.test(thing)) return /\b(?:graphic|image|picture|visual|designed)\b/.test(all) || (/^(?:facebook|whats)/.test(thing) && /stor/.test(thing)); // mostly words, for whoever writes
  if (/signs?$/.test(thing)) return thing.includes(' ') || says || /\b(?:sale|wedding|party|parking|exit|shop)\b/.test(how) || /^ (?:for|to|on|at|about) (?:the|my|our|a) (?:\w+ ){0,3}?(?:door|shop|store|office|yard|garden|lawn|gate|window|parking|bathroom|toilet|kitchen|garage|market|stall|stand|wedding|sale|house|dog|desk|bin|pool|cafe)\b/.test(after);
  if (/^bookmarks?$/.test(thing)) return /\b(?:book|print\w*|read(?:ing|ers)|library|class|design)\b/.test(all) && !/\b(?:browser|chrome|edge|firefox|page|site|website|tab|link)\b/.test(all);
  if (/^banners?$/.test(thing)) return !/\b(?:cookie|consent|ads?|notification|error|alert|gdpr|roblox)\b/.test(how);
  if (/^logos?$/.test(thing)) return !/\b(?:turtle|visible|transparent)\b/.test(all);
  return true;
}

/** Is this plainly a wish for a new design, with enough in it to begin? */
function wants(text) {
  const t = plain(text);
  if (!t || t.length > 600) return false;
  const [, versions, article = '', how = '', thing, after = ''] = NEW.exec(t) || [];
  if (!thing) return false;
  if (/^posters?$/.test(thing) && require('../slides/wishes').wants(text)) return false; // one about their research, for a conference
  const made = new RegExp(`^${MAKE}`).test(t);
  if (/\b(?:bigger|smaller|larger|shorter|longer|darker|brighter|lighter|better|simpler|newer|nicer|existing|current|same|old|last|previous|second)\b/.test(how)) return false; // than which?
  // "The flyer" and "my logo" are there already, unless it is said what for: "design the poster for the school play".
  if (/^(?:the|my|our|his|her|their)$/.test(article) && !(made && /^(?: design)? (?:for|about|with|saying|that (?:says|has)|called)\b/.test(after) && !/^(?:do|make(?! my))\b/.test(t) || (made && !after && how.replace(BLANK, '').trim() && /^(?:my|our)$/.test(article)))) return false;
  if (/^ (?:to|in|as) (?:the (?:top|left|right|bottom|front|back|middle)|my |full|bold|pdf$|png$|jpe?g$)/.test(after) || /^ from (?!scratch)/.test(after)) return false;
  if (/^ of\b/.test(after) && !/^(?:certificate|diploma)/.test(thing)) return false;
  // What is to be written on it is not looked at for other jobs, only for "and send it".
  const [, before, words] = /^(.*?)(?: (?:that |which |it should |it |to )?(?:says?|saying|reads?|reading|called|named|titled|with the (?:words?|text|title|quote|slogan)) (.*))?$/.exec(after) || [];
  if (ELSEWHERE.test(t) || POINTS.test(before || '') || POINTS.test(how) || THEN.test(before || '') || (words && THEN_SAID.test(words)) || (words && /^(?:the same|what|this|that)\b/.test(words))) return false;
  if (!meant(thing, how, after)) return false;
  if (/\b(?:a|an|the|for|of|with|my|our|and|about|that|says|saying|called|to|in|at)$/.test(t) || (!words && /\bon$/.test(t))) return false; // still speaking
  const open = `${how} ${after.trim().replace(new RegExp(`^for (?:${SOCIAL}|youtube|printing)$`), '')}`.replace(BLANK, '').trim();
  return !!open || (!!versions && !!words);
}

// --- a change to what was made --------------------------------------------------------------------------
const PART = "(?:(?:main |second |first |last |top |bottom |upper |lower |whole |big |small )?(?:titles?|sub-?titles?|head(?:ing|line|er)s?|foot(?:er|ing)|texts?|fonts?|type ?face|letters|lettering|(?:the |that )words?|words|writing|lines?|slogan|tag ?line|quotes?|names?|dates?|times?|year|place|venue|location|address|(?:phone|telephone|mobile) ?numbers?|number|e-?mail address|web ?site(?: address)?|prices?|logos?|back ?ground|fore ?ground|photos?|pictures?|images?|illustrations?|icon|qr ?-?codes?|colou?rs?|colou?r scheme|palette|borders?|frames?|shadows?|gradient|stripes?|shapes?|circles?|box|boxes|badges?|buttons?|stars?|dots?|patterns?|textures?|margins?|spac(?:e|ing)|white space|layout|corners?|edges|contrast|details?|decorations?|sponsors?|signature|seal|ribbon|flowers?|balloons?|confetti|person|face|product|sky))";
const COLOUR = '(?:(?:dark|light|deep|bright|pale|navy|royal|baby|forest|hot|neon|pastel|warm|soft) ?-?)?(?:red|blue|green|yellow|orange|purple|pink|black|white|gr[ea]y|gold(?:en)?|silver|brown|beige|cream|teal|turquoise|navy|burgundy|maroon|violet|magenta|cyan|mint|lilac|lavender|olive|coral|bronze|colou?r|black and white|pastels?|pastel colou?rs|earth tones|#[0-9a-f]{3,6})';
const LOOK = "(?:big|bigg|small|larg|dark|light|bright|bold|thinn|thick|strong|soft|warm|cool|cold|clean|simpl|wid|tall|high|low|short|long|narrow|round|bus|calm|fancy|fanc|funn|cut|edg|sharp|tight|loos|clos|nic|fresh|friendl|classi|punch|fill|empti)(?:er|r|ier)";
const MANNER = '(?:playful|modern|elegant|serious|professional|fun|funny|cute|minimal(?:ist|istic)?|simple|clean|colou?rful|retro|vintage|bold|fancy|festive|formal|casual|friendly|classy|luxurious|premium|dramatic|cheerful|childish|kid-friendly|grown-?up|adult|dark|light|bright|readable|legible|visible|eye-?catching|vibrant|muted|subtle|natural|corporate|techy|futuristic|spooky|romantic|christmassy|summery|transparent|symmetrical|cent(?:er|re)d|left[- ]aligned|right[- ]aligned|italic|underlined|uppercase|lower ?case|all caps|capital letters|crowded|busy|cluttered|boring|empty)';
const DESIGN = '(?:it|that|them|everything|all of it|the whole thing|(?:the|this|that|my|our) (?:\\w+ )?(?:poster|fl[iy]er|leaflet|invitation|invite|logo|icon|banner|thumbnail|post|story|card|cover|menu|certificate|label|sticker|wallpaper|design|sign|picture|version|graphic|postcard|voucher|infographic|one))';
const FORMAT = '(?:a[2-6]|us letter|letter(?: size)?|tabloid|square|landscape|portrait|upright|sideways|vertical|horizontal|(?:instagram |insta |facebook |whats ?app )?(?:story|stories)|(?:instagram|insta|facebook|pinterest|linkedin|twitter|x|youtube|tik ?tok|etsy|whats ?app)(?: (?:post|cover|banner|header|thumbnail|size|format))?|fl[iy]er|poster|postcard|business card|banner|thumbnail|sticker|phone|wide ?screen|16 ?[:x] ?9|9 ?[:x] ?16|4 ?[:x] ?5|\\d{2,4} ?(?:x|by) ?\\d{2,4}(?: ?mm| ?px| pixels)?|print(?:ing)?|the printer|web)';
const BIT = '(?:(?:a )?(?:little|tiny)(?: bit)?|a bit|a lot|lots|much|way|far|even|slightly|really|very|too|so|quite|some|still|just|also|again|all|bit)';
const MUCH = `(?:${BIT} )*`;
const OF = '(?:(?:an?|the|that|this|my|our|your|some|all|all the|any|more|less|fewer|two|three|another|a different|other|different|a second|its|his|her|their|new|a new|no) )*';
const QUALITY = `(?:${LOOK}|(?:more|less|not (?:so|as|too)|so|too) ${MANNER}|${MANNER}|${COLOUR}|(?:too|so|not) (?:big|small|large|tiny|long|short|dark|light|bright|pale|thin|thick|high|low|wide|narrow|close|far apart)(?: enough)?|stand out(?: more)?|pop(?: more)?|go away|disappear)`;
const SPOT = '(?:up|down|left|right|higher|lower|(?:to |in |into |at |on |towards )?(?:the )?(?:very )?(?:top|bottom|left|right|middle|cent(?:er|re)|corner|upper|lower|side|edge|front|back|other side)(?: (?:left|right|corner|side|edge|half|third|of (?:it|the \\w+)))*|(?:under|below|above|over|next to|beside|behind|around|in front of|closer to|away from) (?:it|the \\w+(?: \\w+)?|each other))';
const OTHER_WORLD = /\b(?:windows?(?! seat)|volume|sound|music|songs?|playlist|louder|quieter|faster|slower|folders?|files?|desktop|downloads|documents?|chrome|edge|pdfs?|web ?pages?|(?:this|the|web) pages?|web ?forms?|forms|links?|captions?|subtitles?|charts?|tables?|heading \d|icons|clock|zone|billing|duplicates?|line breaks?|selected|your(?:self)?|i (?:just )?copied|recycle|trash|screen ?shots?|screens?|weather|tabs?|timers?|alarms?|reminders?|remind|brightness|cursor|mouse|apps?|browser|calendar|lamp|lights|calls?|meetings?|appointments?|slides?|decks?|presentation|cells?|columns?|rows?|spreadsheet|paragraphs?|essay|letter to|report|shopping|cart|lists?|notes?|account|password|settings|keyboard|laptop|computer|pc|bluetooth|wi-?fi|video|movie|film|audio|track|contacts?|messages?|inbox|chat|subject line|repository|commit|code(?<!qr ?-?code)|function|variable|model|beat|bass|drums|excel|power ?point|photoshop|canva|figma|gmail|outlook|bob)\b/;
const EDITS = '(?:make|turn|change|set|put|move|give|add|use|try|remove|take|swap|replace|scale|rotate|switch|drop|delete|get rid of|lose|include|align|cent(?:er|re)|write|have|keep|shift|push|bring|increase|decrease|reduce|enlarge|shrink|fix)';
const re = (s) => new Opened(`^(?:${s})$`, 'u');
const CHANGES = [
  re(`(?:make|turn|have|change|set) (?:${DESIGN}|${OF}${PART})(?: and ${OF}${PART})?(?: to be| look| to look| to| into| in)? ${MUCH}${QUALITY}(?: (?:and|but) ${MUCH}${QUALITY})?(?: colou?rs?| than (?:the|now|before).*)?`),
  re(`(?:${OF}${PART}|it|this|that) (?:should be|needs? to be|could be|must be|has to be|can be|should look|should go|needs? to go|should) (?:${MUCH}${QUALITY}|(?:go )?${SPOT}|gone|removed)`),
  re(`(?:${OF}${PART}|it|this|that) (?:is|are|looks?) (?:a bit |a little |much |way |still )*(?:(?:too|not) (?:${LOOK}|${MANNER}|${COLOUR}|big|small|large|tiny|long|short|dark|light|bright|pale|thin|thick|high|low|wide|narrow|close)(?: enough)?|boring|cluttered|ugly)`),
  re(`(?:${OF}${PART} (?:should|must|has to|needs to) (?:say|read|be)|it (?:should|must|has to|needs to) (?:say|read)) .+`),
  re(`(?:make (?:it )?)?${MUCH}(?:an? |the )?(?:${LOOK}|(?:more|less) ${MANNER}|more|less|fewer|another|other|different|a different|a new|without(?: an?| the| any)?|with(?: an?| the)?(?: ${LOOK})?|no) ${PART}(?: (?:please|on it|in it|everywhere|around (?:it|the ${PART})|between .+|at ${SPOT}|${SPOT}))?`),
  re(`(?:make it |now |even |and |but )*${MUCH}(?:more|less|not so) ${MANNER}(?: and (?:more |less )?${MANNER})?`),
  re(`(?:use|try) ${COLOUR}(?: and ${COLOUR})?`),
  re(`${OF}${PART} ${SPOT}`),
  re(`with(?:out)? ${OF}(?:(?:\\w+|${COLOUR}) )?${PART}`),
  re(`(?:(?:make|do|have) (?:it|this|the text) |now |the same |also |translate (?:it|this|the text) )*in(?:to)? (?:english|german|french|spanish|italian|dutch|portuguese|polish|turkish|arabic|chinese|japanese|korean|swedish|danish|norwegian|greek|ukrainian|russian|hindi|welsh|irish|two languages|both languages)`),
  re(`(?:try |do |use |make it |the same |all |now |again )*(?:in|with) (?:the colou?rs? |all |an? )?${MUCH}${COLOUR}(?: and ${COLOUR})?(?: instead| tones?| colou?rs?| shades?| (?:back ?ground|letters|text|font|title))?`),
  re(`(?:make|try|do|use|give (?:me|it)|change (?:it|that) to|turn (?:it|that) into|now|also|and|put|scale (?:it|that)(?: to)?)?(?: ?(?:it|that|this|one|me))? ?(?:also )?(?:the same |another |an? )?(?:(?:for|as|in|to|into|on) )?(?:an? |the |one )?(?:${FORMAT} )?(?:version |copy |one |size |format )?(?:(?:for|as|in) )?(?:an? |the |my )?${FORMAT}(?: (?:version|format|size|post|one|too|as well|instead|please|mode|for ${FORMAT}))*`),
  re(`(?:make|give me|try|show me|do) (?:another|a (?:second|third|different|new)|two|three|some)(?: more| other| different)? (?:version|variation|option|take|design|layout|colou?r scheme|font|one)s?(?: (?:of (?:it|that)|in ${COLOUR}))?`),
  re(`another (?:version|variation|font|layout|design|colou?r|colou?r scheme|background|try|one)`),
  re(`(?:scale|rotate|make) ${OF}(?:${PART}|${DESIGN}) (?:up|down|a bit|slightly|by \\d+ ?(?:%|percent|degrees)|to \\d+ ?(?:%|percent)|(?:twice|half|double) (?:as big|the size|as large)|(?:three|two|\\d) times (?:as big|bigger)|the other way(?: round)?)`),
];
const WITH_PART = new RegExp(`^(?:${EDITS}) (?!me (?:the|a|my) )(?:it |out |away |off |up |in )?${OF}(?:[\\p{L}\\p{N}'-]+ ){0,3}?${PART}(?: (.+))?$`, 'u');
// "Take the address down" is for a note, "change the time of my alarm" for the clock.
const AWAY = /\b(?:to|from|in) (?:the|an|my) (?:letter|album|e-?mail|form|contract|article|text|site)\b|\bon (?!it\b|the\b|top\b|both\b|each\b|every\b|a\b)\w+$|\b(?:down for me|from (?:my|the) (?:phone|camera|list|web|internet)|(?:to|in|into|on|from) my \w+|of (?:my|the|our) (?:trip|flight|event|dentist|order|booking)|to (?:anna|him|her|them|my|the (?:team|group|boss|printer|cloud|trash)))\b/;

const wordsOf = (made) => { try { return ` ${plain([made?.title, made?.request, typeof made?.source === 'string' ? made.source : JSON.stringify(made?.source || '')].join(' '))} `; } catch { return ''; } };

/** Does this change the design that was just made? @param made { title, request, options, source } as the shelf keeps it */
function follows(text, made) {
  if (!made) return false;
  const t = plain(text).replace(/ instead$/, ''), after = /^(?:how|what|why|when|where|who|which|is|are|do you|does|did|should i|don't|do not|never|find|search|open|print|send)\b/;
  if (!t || t.length > 300 || after.test(t)) return false;
  // What is to be written on it may speak of anything.
  const [, head, words] = /^(.*?\b(?:say|says|read|to|with|write|add)\b)(.*\bquoted\b.*)$/.exec(t) || [, t, ''];
  const paper = /wallpaper/.test(`${made.title || ''} ${made.request || ''}`.toLowerCase());
  // Texts are changed in the same words, and "this" is what they have marked.
  if (/\bthis (?:photo|picture|image|text|web ?site|site|email|letter|part|one)\b|\bthese\b|^turn (?:on|off)\b|\b(?:on|off)$|^use .* to \w+|^(?:change|set) my (?:e-?mail|\w+ address)\b|^turn (?!it|that|the (?:background|title|text))/.test(t)) return false;
  if (/^(?:please )?(?:make (?:it|that) |a |also )?(?:a bit |a little |much |even )?(?:(?:more|less) )?(?:shorter|longer|formal|casual|polite|friendl(?:y|ier)|stronger|bold|bolder|italic|underlined|all caps)$/.test(t)) return false;
  if (OTHER_WORLD.test(head) || (!paper && /\bwall ?paper\b/.test(t)) || THEN_SAID.test(t) || new RegExp(`\\b(?:in|on|with|using) (?:the |my )?${PROGRAMS}$`).test(t)) return false;
  if (CHANGES.some((c) => c.test(t))) return true;
  const part = WITH_PART.exec(t);
  if (part) {
    const verb = /^\w+/.exec(t)[0], rest = part[1] || '';
    if (/^(?:change|set|delete|update) my (?:name|address|(?:phone )?number|picture|photo|background)\b(?! to)/.test(t) || /^delete the (?:picture|photo|image)s?$/.test(t) || /^add (?:a |an |the )?(?:new |empty |blank )?lines?(?: break)?s?$/.test(t)) return false;
    if (verb === 'make' && !(/^make (?:the|all|my|our|this|that|its|their) /.test(t) && rest && !/\b(?:pdf|png|jpe?g|file|sticky|responsive|clickable|link|of a|for)\b/.test(rest))) return false;
    if (AWAY.test(rest) || /^(?:bigger|smaller) (?:in|on) my/.test(rest)) return false;
    if (verb === 'take') return /^take (?:out|away|off)\b/.test(t) || /\b(?:out|away|off)$/.test(rest);
    if (verb === 'move' || verb === 'put') return verb === 'put' && !rest ? /^put (?:in )?(?:an?|the|my|our|some|more) /.test(t) : new RegExp(`\\b${SPOT}\\b`).test(` ${rest}`) || /\b(?:closer|apart|together|on it|in bold)\b/.test(rest);
    if (verb === 'give') return /^give (?:it|the \w+) /.test(t);
    if (verb === 'write' || verb === 'keep' || verb === 'have') return !!words || /^(?:write|have) the /.test(t);
    return true;
  }
  // "Change Saturday to Sunday", "replace Anna with Maria": the old words are on it.
  const [, old] = /^(?:change|replace|swap|remove|take out) (?:the word |the |quoted )?(.+?)(?: (?:to|with|for|into|by|out) .+)?$/.exec(t) || [];
  if (old && old.length > 2 && !/^(?:it|that|this|them)$/.test(old) && wordsOf(made).includes(` ${old} `)) return true;
  return /^(?:put|place|move|shift) (?:it|that|them) /.test(t) && new RegExp(`^(?:put|place|move|shift) (?:it|that|them) (?:a (?:bit|little) |further |more )*(?!on the (?:left|right)$|to the (?:left|right)$)(?:to the (?:top|bottom|middle|cent(?:er|re)|corner)|in the (?:middle|corner|cent(?:er|re))|higher|lower)$`).test(t);
}

// --- size, paper, number --------------------------------------------------------------------------------
const NAMED = [
  [/\ba ?([2-6])\b/, (m) => `a${m[1]}`], [/\bdl\b/, 'dl'], [/\b(?:us letter|letter[- ]sized?)\b/, 'letter'], [/\b(?:tabloid|11 ?(?:x|by) ?17)\b/, 'tabloid'], [/\b18 ?(?:x|by) ?24\b/, 'poster'],
  [/\b(\d{2,4}) ?(?:x|×|by) ?(\d{2,4})(?: ?(mm|millimet(?:er|re)s))?\b/, (m) => `${m[1]}x${m[2]}${m[3] ? 'mm' : ''}`],
  [/\b(?:story|stories|reels?|tik ?tok|shorts|9 ?[:x] ?16)\b(?! (?:book|time|board|telling|reading|night))/, 'story'], [/\b(?:thumb ?nails?)\b/, 'thumbnail'],
  [/\b(?:youtube|channel) (?:banner|art|header|cover)\b|\bbanner for (?:my|our|the) (?:youtube|channel)/, 'channel'], [/\blinked ?in (?:banner|cover|header)\b/, 'linkedin'], [/\bfacebook (?:page )?(?:banner|cover|header)\b/, 'facebook'],
  [/\b(?:pinterest|pin)\b/, 'pin'], [/\b(?:square|1 ?: ?1)\b/, 'square'], [/\b(?:instagram|insta|ig|4 ?: ?5)\b/, 'portrait'], [/\b(?:facebook|linked ?in|social(?: media)?) (?:posts?|graphics?|visuals?)\b/, 'square'], [/\b(?:twitter|x) (?:header|banner|cover)\b/, 'banner'], [/\b(?:twitter|x) (?:posts?|graphics?)\b/, 'x'],
  [/\b(?:business|visiting|calling) cards?\b/, (m, t) => (/\b(?:us|american)\b/.test(t) ? 'uscard' : 'card')], [/\b(?:book|novel|e-?book) covers?\b/, 'book'], [/\bcd covers?\b/, 'cd'], [/\b(?:album|record|ep|single|song|podcast|playlist|mixtape) covers?\b|\bcover art\b/, 'cover'],
  [/\b(?:phone|lock ?screen) (?:wall ?paper|background)|\bwall ?paper for (?:my|the|a) (?:\w+ )?phone\b/, 'phone'], [/\bwall ?papers?\b|\bdesktop background/, 'desktop'], [/\bproduct (?:pictures?|photos?|images?|shots?)\b/, 'product'], [/\betsy\b/, 'etsy'],
  [/\bpost ?cards?\b/, 'a6'], [/\b(?:fl[iy]ers?|leaflets?|hand ?bills?)\b/, 'a5'], [/\b(?:certificates?|diplomas?)\b/, 'a4 landscape'], [/\bmenus?\b/, 'a4'], [/\b(?:app icons?|icons?|fav ?icons?)\b/, 'icon'], [/\blogos?\b/, (m, t) => (/\bwith (?:my|our|the|a) logo\b|\blogo (?:on|in) (?:the|a) (?:top|bottom|corner|left|right|middle)/.test(t) ? '' : 'logo')],
  [/\b(?:widescreen|16 ?[:x] ?9)\b/, 'slide'], [/\b(?:web|web ?site|shop|header) banners?\b|\bbanner for (?:my|our|the|a) (?:\w+ )?(?:web ?site|site|shop|blog)\b/, 'banner'],
];
const PAPER = /^(?:a[2-6]|dl|letter|tabloid|poster|card|uscard|cd|\d+x\d+mm)\b/;

/** What the wish says about its form. `size` is a name that sizeOf in ./sizes.js knows, '' when nothing was said. */
function brings(text) {
  const t = plain(text);
  let size = '';
  for (const [re, name] of NAMED) {
    const m = re.exec(t);
    if (m) size = typeof name === 'string' ? name : name(m, t);
    if (size) break;
  }
  size ||= (() => { const p = require('../parts').madeBy(text); return p?.key === 'picture' ? p.size : ''; })(); // a calendar lies on its side, a T-shirt print is square
  if (/^(?:a[2-6]|letter|tabloid|poster)$/.test(size)) {
    if (/\ba ?[2-6] landscape\b|\blandscape (?:a ?[2-6]|format|mode|poster|fl[iy]er)\b|\bin landscape\b|\bsideways\b/.test(t)) size += ' landscape';
  }
  const screen = /\b(?:instagram|insta|facebook|social media|online|web ?site|whats ?app|screen|youtube|for the web)\b/.test(t);
  const print = PAPER.test(size) || /\b(?:print\w*|on paper|hang (?:it )?up|hand out|to hang)\b/.test(t) || (!size && !screen && /\b(?:posters?|placards?|invitations?|signs?|labels?|stickers?|vouchers?|coupons?|tickets?|place cards?|bookmarks?|name tags?)\b/.test(t));
  const [, many] = /\b(two|three|four|five|six|several|a few|a couple(?= of)|some|[2-6])(?: of)?(?: \w+){0,2}? (?:versions?|variations?|options|drafts?|ideas|designs?|takes|proposals|suggestions|alternatives|variants)\b/.exec(t) || [];
  const count = many ? Math.min(4, COUNT[many.replace(' ', '_')] || Number(many) || 4) : 1;
  return { size, print, count };
}

module.exports = { wants, follows, brings, plain, elsewhere, MAKE, NEED };
