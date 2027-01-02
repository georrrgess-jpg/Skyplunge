'use strict';
// The same request in fewer words. Everything on this PC has its own way of reading a sentence, and each
// gives up at another "do us a favour", "love" or "I'm in a hurry". So when none of them understands what was
// said, it is said again without what was only wrapped around it, or in the usual words, and they are asked
// once more. Nothing here decides anything: a reading only counts when one of them understands all of it.
// See Session.reading().
const { remembered } = require('./later');
const { straight, figures } = require('./language');
const { reasoned, reasonFirst, moreToDo } = require('./talk/reason');
const { limits } = require('./mended');
const { VERB } = require('./sense/verbs');

const ORDERS = new RegExp(`^${VERB}(?: (?:up|out|for|down|on|off|in))? (?:an?|the|my|our|some|it|that|this|them|me|him|her|us|for|another|one|two|three)\\b`, 'i');

const NAME = '(?:bob|bobby|mate|buddy|bruv?h?|bro|fam|pal|my friend|love|darling|dear|dude|my dear(?: bob)?)';
const FRONT = new RegExp(`^(?:${[
  `(?:hey|hi|hello|hiya|oi|a?yo|ok(?:ay)?|alright|all right|right|cool|great|perfect|lovely|brilliant|nice|anyway|well|so|now|um+|uh+|erm?|oh|oops|ah|sorry|excuse me|pardon me|and|thanks|thank you|cheers|good (?:morning|afternoon|evening))(?: (?:then|there|now|so much|very much|cool|${NAME}))*(?=[\\s,.!-])`,
  `${NAME}(?=[\\s,.!-])`,
  '(?:next|another|quick|one more|one) (?:question|thing)(?: for you)?(?=[\\s,.:!-])', '(?:go|come) on(?: then)?', 'then',
  "(?:do|would you do) (?:me|us) a (?:quick |big |massive )?(?:favou?r|solid)(?: and| then)?", 'be (?:a|an) (?:love|dear|darling|sweetheart|star|legend|angel|good (?:lad|girl|boy|man|sport))(?: and| then)?',
  '(?:oh )?(?:wait|hold on|hang on)(?: a (?:second|sec|minute|moment))?(?=[,.!-])',
  '(?:no )?i (?:just )?(?:said|(?:asked|told) you)(?: to)?',
  "(?:scratch|forget|ignore) that|never ?mind(?: that)?|(?:no )?actually(?: no)?",
  "if (?:it's|it is|its|that's) (?:not (?:too much|a|any)(?: (?:trouble|bother|problem|hassle))?|(?:ok|okay|alright|possible)(?: with you)?)(?: for you)?", "if you (?:don't|wouldn't|do not) mind(?: me asking)?", 'if you (?:could|can|would)(?: please)?(?: just)?',
  "when(?:ever)? you(?:'ve got|'re| have| get| are)? (?:a (?:minute|sec|second|moment|chance)|ready|free)", 'sorry to (?:bother|trouble|interrupt|disturb) you(?: again)?(?: but)?',
  "(?:i(?:'m| am| was)? (?:just )?(?:hoping|wondering|thinking)(?: that| if| whether)*(?: maybe)? you (?:could|can|would|might)(?: be able to)?)", 'is there any (?:way|chance)(?: that)? you (?:could|can)',
  "(?:please )?(?:could|can|would|will) (?:you|u|ya)(?: (?:please|kindly|maybe|possibly|just|like|perhaps|quickly))*(?: (?:be able to|be so kind(?: as)? to|be so kind and|to))?", 'you (?:please|could|can)', '(?:please )?be so kind(?: as)?(?: to| and)', 'please (?:to|you)', 'please', 'kindly', 'quickly', 'real quick', 'just', 'maybe', 'like',
  "(?:what )?i(?:'d| would)? (?:want|need|like|wish)(?: is)?(?: for)?(?: that)? you(?: to)?(?: do is(?: to)?)?", "i(?:'d| would)? (?:want|wish|like)(?: is)? to(?= (?:open|close|see|hear|go|have|know|play|set|start|stop|turn|watch|check|listen|use)\\b)", 'time to', '(?:may|can|could) i (?:please|just)',
].join('|')})[\\s,.:!-]+`, 'i');
const BACK = new RegExp(`[\\s,.!-]+(?:${[
  `(?:and |ok )?(?:please|pls|plz|thanks|thank you|thankyou|cheers|ta)(?: (?:very much|so much|a lot|a bunch|a million))?`, NAME, 'sir', "ma'?am", 'madam', 'innit', 'yeah', 'will you', 'would you', 'could you', 'can you', "won't you", "if you (?:would|could|can|please|don't mind|wouldn't mind|like)",
  '(?:for|to) (?:me|us)', '(?:real |really )?quick(?:ly)?', 'asap', 'straight away', 'right away', 'right now', 'or (?:whatever|something|somewhere|anything)(?: like that)?', "(?:and )?that(?:'s| is|’s) (?:all|it)(?: for now)?", "(?:because |cos |cause )?i(?:'m| am) in (?:a|a bit of a) (?:hurry|rush)", "when(?:ever)? you(?:'ve got|'re| have| get| are)? (?:a (?:minute|sec|second|moment|chance)|ready|free)",
  "there's a (?:good (?:lad|girl|boy)|dear|love)", "if (?:that's|it's|that is|it is) (?:ok|okay|alright|possible|not too much trouble)", 'if possible', 'at all', 'before i forget', '(?:either|any) ?way', 'regardless', 'no matter what(?: happens)?', 'whatever happens', 'just in case',
  "(?:because |cos |cause |as )?(?:it's|its|it is|that's|this is) (?:(?:way|far|much|a bit|really|so|too|very|absolutely|bloody|fucking|just) )*(?:loud|quiet|deafening|blinding|bright|dark|dim|annoying|noisy|boring|rubbish|distracting|late)(?: in here| for me)?",
  "(?:that |which )?i(?:'ve| have)? (?:just |last )?(?:typed|wrote|written|did|done|opened|made|said|added|changed)",
].join('|')})[\\s.!?]*$`, 'i');

/** Takes off what is wrapped around a request, layer by layer. */
const unwrapped = remembered((text) => {
  let t = text.replace(/[.!?…\s]+$/, ''), was;
  do {
    was = t;
    const front = t.replace(FRONT, ''), rest = front.trim();
    if (/\w/.test(rest)) t = rest;
    const back = t.replace(BACK, '').trim();
    if (/\w/.test(back)) t = back;
  } while (t !== was);
  return t;
});

// "I need word" and "I want signal" could be about anything. With "open" there is no doubt.
const EVERYDAY = /^(?:paint|signal|cursor|camera|photos?|pictures?|weather|news|maps?|code|terminal|store|documents?|downloads?|help|words?|slack|teams?|notion|copilot|narrator|magnifier|clock|calendar|files?|music|videos?|signal|settings?|access|discord|steam|zoom|edge|brave|opera|arc|publisher|project|outlook|excel|excess|mail|e-?mails?|google|games?|messages?|phone|weather|sleep|focus|notes?)$/i;
const NO_NAME = /^(?:open|close|next|back|again|more|less|stop|go|up|down|left|right|on|off|yes|no|ok(?:ay)?|undo|redo|bob|target|visa|ring|shell|apple|canvas|orange|gap|indeed|monster|here|there|now|then|today|tomorrow|tonight|help|what|why|who|how|when|where)\b/i; // a word people say for itself
const THING = '((?!(?:it|this|that|them|these|those|me|you|us|him|her|some|any|something|a|an)\\b)[\\p{L}\\d][\\p{L}\\d .\'&+-]{1,34}?)';
const SITE = '(youtube|netflix|facebook|instagram|gmail|reddit|amazon|ebay|twitter|tiktok|wikipedia|twitch|pinterest|linkedin|disney plus|prime video|bbc iplayer|iplayer|google docs|google drive|google classroom)';
/**
 * "The rules of hearts", "the differences between frogs and toads": a heading without a word that says something of it. What is
 * wanted is what belongs under it, and a note with the heading alone would be no help. "The plumber comes at four" says it all.
 */
const HEADING = /^(?:the|a|an) (?!.*(?:\d|[:=,]|\b(?:is|are|was|were|am|be|comes?|came|goes|went|has|have|had|needs?|wants?|costs?|starts?|ends?|opens?|closes?|will|must|should|can|not|called|named|under|by|at|on (?:the|my|mon|tues|wednes|thurs|fri|satur|sun))\b|['’](?:s|re|ll) ))(?:[\w'’-]+ ){1,4}?(?:of|for|between|behind|about|to|in) \S|^(?:all )?the (?:things|stuff|words|places|people) (?:that )?(?:i|we|you) /i;
/** What follows "write down" and is not itself what is to stand there. */
const NO_LINE = /^(?:it|this|that|these|those|them|here|in|on|to|for|of|from|about|with|and|or|app|widget|what(?:ever)?|how|why|who|when|where|which|everything|all|every|each|both|some|any|(?:a|an|the|my|\w+) (?:\w+ )?(?:lists?|summary|points?|steps?|names?|numbers?|ideas?|facts?|answers?|questions?|results?|minutes|words?|ingredients|pros|address|text|title|date|quotes?|recipe|plan|poem|story|letter|e-?mail)\b)\b|\b(?:from|on|in|of) (?:this|that|the|my) (?:page|video|screen|site|website|document|doc|file|e-?mail|article|text|book|tab|picture|photo|slide|sheet|notes?)\b/i;
const PUT = '(?:pop|get|stick|chuck|whack|bung|have|put|bring|throw|fire|load|give me|let me have|slap|start)';
// [as it is said, as it is usually said]: the first that anybody understands counts.
const USUAL = [
  // When it is to be stands in front as well as behind: "in an hour put the computer to sleep".
  [/^((?:in|after) (?:an?|half an|\d+|\w+)(?: and a half)? (?:seconds?|minutes?|mins?|hours?)),? (?=(?:put|turn|switch|lock|shut|restart|mute|unmute|pause|stop|open|close|dim)\b)(?!.* (?:in|after|at|for) (?:an?|half|\d+) )(.{4,80})$/i, (m) => `${m[2]} in ${m[1].replace(/^\w+ /, '')}`],
  // A level stays as it is set until somebody changes it, so "for the night" says nothing more.
  [/^((?:turn|set|put|bring|lower|raise|dim)\b(?=.*\b(?:volume|sound|brightness|screen)\b).*\b(?:\d+|\w+ty|\w+teen|ten|half|max(?:imum)?|minimum|full|up|down)(?: ?%| percent)?) for (?:now|tonight|the (?:night|evening|moment|time being)|this evening)$/i, (m) => m[1]],
  // To open a program starts nothing in it: what is not to happen there does not happen.
  [/^((?:open|launch|bring up|pull up) .{2,80}?),? (?:but|and|just) (?:please )?(?:don't|do not|dont) (?:play|type|write|touch|change|click|do|start|send) (?:anything|any (?:music|songs?|videos?)|a thing)(?: (?:yet|just yet|for now|in (?:it|them|there)|else))*$/i, (m) => m[1]],
  // Whoever says nothing about a reminder gets none with an appointment.
  [/^((?:add|put|make|create|schedule|book|set up) .*\b(?:meeting|appointment|call|lunch|dinner|event|calendar)\b.{3,80}?),? (?:but |and )?(?:with )?(?:no|without an?|i don't (?:need|want) an?|don't set an?) (?:reminder|alert|notification)(?: for (?:it|this|that))?$/i, (m) => m[1]],
  // In the order of another language.
  [/^(?:you )?(?:please )?make (?:for me |me )?(?:the |my )?([\p{L}\d][\p{L}\d .'&+-]{1,34}?) open$/iu, (m, { named }) => (named?.(m[1]) ? `open ${m[1]}` : null)],
  [/^(?:you )?(?:please )?(?:say|tell|explain)(?: to)? me what (?:means|does mean|is meaning) (.{2,60})$/i, (m) => `what does ${m[1]} mean`],
  // "Tell me what day the 24th of April is": the question, as it is asked straight out.
  [/^(?:tell me|i(?:'d like| want| need) to know|do you know) (what (?:day|weekday|date|time)|when|how old|how far|how big|how tall) (?!(?:is|are|was)\b)(.{2,50}?) (is|are|was)$/i, (m) => `${m[1]} ${m[3]} ${m[2]}`],
  [new RegExp(`^${PUT}(?: me)? (?:the |my )?${THING} (?:open|up|running|going)$`, 'iu'), (m) => `open ${m[1]}`],
  [new RegExp(`^(?:chuck|stick|whack|bung|put|pop|slap|get) (?:the |my )?${THING} on$`, 'iu'), (m) => `open ${m[1]}`],
  [new RegExp(`^(?:chuck|stick|whack|bung|put|pop|slap|get) on (?:the |my )?${THING}$`, 'iu'), (m) => `open ${m[1]}`],
  [new RegExp(`^(?:i(?:'d| would)? (?:need|want|like|could do with|could use|fancy)|(?:can|could|may) (?:i|we) (?:have|get)|give me|get me|let me have)(?: up)? (the |my |a |to (?:use|get on|go on|be on|get to|get into|watch|check|see|look at) (?:the |my )?)?(?!to )${THING}(?: (app|program|programme|website))?$`, 'iu'), (m) => (!m[1] && !m[3] && EVERYDAY.test(m[2]) ? null : `open ${m[2]}`)],
  [new RegExp(`^(?:let me|let's|can i|i want to) (?:have a look|take a look|look|get|go) (?:at|on(?:to)?|to) (?:the |my )?${THING}$`, 'iu'), (m) => `go to ${m[1]}`],
  [new RegExp(`^where(?:'s| is| has) (?:my |the )?${THING} window(?: gone)?$`, 'iu'), (m) => `switch to ${m[1]}`],
  [/^(?:i )?(?:want|need|would like|like)(?: to)? (?:see|know|check) (the weather|the time|my (?:tasks|list|calendar|e-?mails?|mail))\b(.*)$/i, (m) => `show me ${m[1]}${m[2]}`],
  [/^(?:show|tell|give|read) me (the weather|the forecast)\b(.*)$/i, (m) => `what's ${m[1]}${m[2]}`],
  // What takes the room comes first; what goes is for them to say.
  [/^(?:free up|make|clear up|i need) (?:some |more |a bit of )*(?:space|room)(?: on (?:my|the|this) (?:pc|computer|laptop|disk|drive|hard drive))?$/i, (m, { amid } = {}) => (amid ? null : "what's taking up space on my pc")],
  [/^(?:my|the) (?:disk|drive|hard drive|pc|computer|laptop)(?:'s| is) (?:almost |nearly )?full$/i, () => "what's taking up space on my pc"],
  // In a browser that is the page, not all of their tabs.
  [/^(?:close|shut|get rid of) this$/i, (_, { browser }) => (browser ? 'close this tab' : 'close this window')],
  [/^(?:get rid of|lose|kill) (?:this|the) window$/i, () => 'close this window'],
  [/^(?:get|move) this out of (?:my|the) way$/i, () => 'minimise this window'],
  [new RegExp(`^${THING} on (?:the )?(left|right)(?: (?:half|side|hand side))?$`, 'iu'), (m) => `put ${m[1]} on the ${m[2]}`],
  [/^(?:(?:check|see|look at|go through|show me) )(?:my |the )?(gmail|e-?mails?|inbox|mail)( in .+)?$/i, (m) => `open my ${/gmail/i.test(m[1]) ? 'gmail' : 'email'}${m[2] || ''}`],
  [/^(.*\b)((?:[a-z] ){2,}[a-z]?)(dot \w+(?: dot \w+)?)$/i, (m) => `${m[1]}${m[2].replace(/ /g, '')}${m[3].replace(/ ?dot /gi, '.')}`],
  [/^(?:find|show|get)(?: me)? (?:a |some )?(?:youtube )?videos? (?:on|about|of|for|showing(?: me)?) (.{4,80})$/i, (m) => `search youtube for ${m[1]}`],
  [/^youtube (?!is\b|has\b|was\b|keeps\b|won't\b|isn't\b|and\b|on\b|in\b|video\b|please\b|music\b|kids\b|tv\b|studio\b)(\w+(?: \w+){1,6})$/i, (m) => `search youtube for ${m[1]}`],
  [/^(?:go to |switch to )?(?:the )?(next|previous) tab (?:along|over|across)$/i, (m) => `${m[1]} tab`],
  [/^(?:where (?:did|has|is) )?(?:my |the )?downloads?(?: (?:go|gone|gone to))?$/i, () => 'open the downloads folder'],
  [/^make the (?:text|writing|letters|words|font) (?:on (?:this|the) (?:page|website|site) )?(bigger|larger|smaller)(?: on (?:this|the) (?:page|website|site))$/i, (m) => `zoom ${/small/i.test(m[1]) ? 'out' : 'in'}`],
  [/^(?:keep|carry on|continue|go on) scrolling$/i, () => 'scroll down'],
  [/^(?:carry on|keep|continue|go on|resume) playing(?: (?:it|the music|that))?$/i, () => 'resume the music'],
  [/^(?:have i (?:got|had)|do i have|did i get|is there|are there|check for)(?: any(?:thing)?)?(?: new)? (?:e-?mails?|mail|messages? in my inbox|(?:anything )?in my inbox)(?: today| yet)?$/i, () => 'any new emails'],
  [/^(?:did|has) (?:any ?(?:one|body)|someone) (?:(?:e-?mail|e-?mailed) me|(?:sent|send) me an? e-?mail)(?: today| yet| back)?$/i, () => 'any new emails'],
  [/^(?:did|has) ((?!(?:he|she|they|it|you|i|we|that|this)\b)(?:the |my )?[\p{L}][\p{L}' -]{1,25}?) (?:(?:e-?mail|e-?mailed) me|(?:sent|send) me an e-?mail)(?: today| yet| back)?$/iu, (m) => `any emails from ${m[1].replace(/^(?:the|my) /i, '')}`],
  [new RegExp(`^(?:close|shut|quit|exit) (?:down )?(?:the )?${SITE}(?: (?:tab|page|website|site))?$`, 'i'), (m) => `close the ${m[1]} tab`],
  [/^(?:switch|turn|put) the (sound|volume|audio) back on$/i, () => 'unmute'],
  [/^(turn the (?:volume|sound|music)) right (up|down)$/i, (m) => `${m[1]} ${m[2]}`],
  [/^(?:turn|switch) (?:off the music|the music off)$/i, () => 'pause the music'],
  [/^(what(?:'s| is) on (?:today|tonight|tomorrow)) then$/i, (m) => m[1]],
  // Asked out of the blue it is about their day; in the middle of something it is about that.
  [/^what(?:'s| is) (?:next|coming up)(?: (?:today|for (?:me|today)))?$/i, (_, { amid }) => (amid ? null : 'what do i have today')],
  [/^what(?:'s| is) left (?:for )?today$/i, (_, { amid }) => (amid ? null : "what's left to do today")],
  [/^what have i got to do tonight$/i, () => "what's on my list today"],
  [/^(?:flip|toss) a coin (?:to|and) (?:see|decide) .+$/i, () => 'flip a coin'],
  [/^close (.+) down$/i, (m) => `close ${m[1]}`],
  [/^shut down (?:the |my )?(.{2,30})$/i, (m, { named }) => (/^(?:it|this|that|everything|pc|computer|laptop|machine|windows|system)\b/i.test(m[1]) || !named?.(m[1]) ? null : `close ${m[1]}`)],
  [/^(?:put|move|stick|pop) (?!(?:it|that|this|them)\b)(.{2,30}?) in(?:to)? (?:the|a) corner(?: of (?:the|my) screen)?$/i, (m, { named }) => (named?.(m[1]) ? `put ${m[1]} in the top right corner` : null)],
  [/^(?:search|look through|go through|check) (?:(?:on|in) )?(?:my |the |this )?(?:whole )?(?:computer|pc|laptop|hard drive|disk) (?:for|to find) (.{2,60})$/i, (m) => `search my files for ${m[1]}`],
  [/^(?:search|look) for (.{2,60}?) (?:on|in) (?:my|the|this) (?:whole )?(?:computer|pc|laptop|hard drive)$/i, (m) => `search my files for ${m[1]}`],
  [/^(?:open )?(?:up )?(?:a |another )?new tab[\s,]+(?:and |then |to )*(?:search|look)(?: up)? (?:for )?(.{3,80})$/i, (m) => `google ${m[1]}`],
  [/^(?:stop|quit) playing(?: (?:it|that|the music|this))?$/i, () => 'pause the music'],
  [/^search (?:on|in) (youtube|google|amazon|ebay|wikipedia|reddit) (?:for )?(.+)$/i, (m) => `search ${m[1]} for ${m[2]}`],
  [/^(?:have a look|have a browse|look around) on (youtube|google|amazon|ebay|wikipedia|reddit) for (.+)$/i, (m) => `search ${m[1]} for ${m[2]}`],
  [/^(?:type|put|stick) (?!(?:it|this|that)\b)(.+) in(?:to)? (google|youtube)$/i, (m) => `search ${m[2]} for ${m[1]}`],
  [/^today's date$/i, () => "what's today's date"],
  [/^what date is (?:it )?(next .+|this .+)$/i, (m) => `what's the date ${m[1]}`],
  [/^(.*\bto )([\w-]+)[\s,.]+(?:(?:no|actually|wait|sorry|i mean)[\s,.]+)+(?:make (?:it|that) )?([\w-]+)$/i, (m) => (/\d|^(?:ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a hundred)/i.test(m[3]) ? `${m[1]}${m[3]}` : null)],
  [/^mute it(?: (?:again|back))?$/i, () => 'mute'],
  [/^(un)?mute (?:that|this)$/i, (m) => `${m[1] ? 'un' : ''}mute`],
  // The thing and what it should be, without a verb: "dark mode on", "the sound off". Whoever has such a switch knows its name.
  [/^(?!(?:go|come|hold|carry|move|keep|log|sign|get|take|put|turn|switch|shut|set|cut|call|back|play|leave|day|time|what|is|are|how|why|who|not|no|i|we|you)\b)((?:[\w'-]+ ){1,3})(on|off)(?: please)?$/i, (m) => `turn ${m[2]} ${m[1].trim()}`],
  // Words at the end that say nothing more: "how much space do I have left on this thing", "lock this thing".
  [/^(.{8,}?) (?:on|of|in) this (?:thing|machine|box)$/i, (m) => m[1]],
  [/^((?:lock|restart|reboot|shut down|turn off|switch off|clean up|speed up) )(?:this|the) (?:thing|machine)$/i, (m) => `${m[1]}this computer`],
  [/^(.{6,}?),? (?:but|and) only (on|at|in|for|until|during) (.+)$/i, (m) => `${m[1]} ${m[2]} ${m[3]}`],
  [/^(play|put on) (?:something|anything) (?!(?:else|new|different|on|from|by|for|like|similar|good|nice|that|to|about|i)\b)([a-z][a-z-]{2,20})(?: (?:and|&) ([a-z-]{3,20}))?(?: please| for me| now)?$/i, (m) => `${m[1]} some ${m[2]}${m[3] ? ` ${m[3]}` : ''} music`],
  [/^(?:open|show(?: me)?|get|bring up) (?:the |my )?(?:(?:last|latest|newest|most recent) (?:thing|file|one|document) (?:that )?i(?:'ve| have)? (?:just )?(?:downloaded|got)|(?:thing|file|document) (?:that )?i(?:'ve| have)? just downloaded|(?:last|latest|newest|most recent) download)$/i, () => 'open the last file i downloaded'],
  [/^(?:kill|cut) the (?:sound|audio|noise)$/i, () => 'mute'],
  [/^(?:get|come|go|take (?:me|it)|bring (?:me|it)) out of full ?screen(?: mode)?$/i, () => 'exit full screen'],
  // "Chrome." "Spotify now." "Downloads folder.": a name and nothing else is a wish to see it.
  [new RegExp(`^(?:the |my )?${THING}(?: (?:app|website))?(?: (?:now|quick))?$`, 'iu'), (m, { named }) => (EVERYDAY.test(m[1]) || NO_NAME.test(m[1]) || !named?.(m[1]) ? null : `open ${m[1]}`)],
  [/^(?:the |my )?(e-?mails?|gmail|inbox)(?: now)?$/i, () => 'open my email'],
  [/^(?:go|take me|bring me|get me|jump) (?:in)?to (?:the |my )?(downloads|documents|pictures)(?: folder)?$/i, (m) => `open the ${m[1]} folder`],
  [/^(?:the |my )?(downloads?|documents?|pictures|desktop|music|videos) folder(?: now)?$/i, (m) => `open the ${m[1]} folder`],
  // "Open Chrome, open Chrome": said twice is meant once.
  [/^((?:open|launch|start|show|close|go to|switch to|mute|play|set|put|search) .{2,60}?)[\s,.!]+\1$/i, (m) => m[1]],
  // Google Maps knows which one is near them.
  [/^(?:(?:get|give|show|find) me )?directions to the ((?:nearest |closest )?(?:airport|(?:train |bus |railway |petrol |gas |police )?station|beach|hospital|supermarket|pharmacy|chemist|post office|bank|cinema|city cent(?:er|re)|town cent(?:er|re))\b.*)$/i, (m) => `directions to ${m[1]}`],
  [/^take a (?:picture|photo|snap|shot) of (?:my|the|this) (?:screen|desktop)$/i, () => 'take a screenshot'],
  [/^paste (?:that|it|this) (?:in|in here|here|down)$/i, () => 'paste'],
  // About what he has put on their screen; whoever put it there knows whether that is still what "it" is.
  [/^(?:please )?(?:take|clear) (it|that|this)(?: (?:away|off(?: (?:my|the) screen)?|down))+$/i, () => 'get rid of it'],
  [/^(?:put|move|stick) (?:it|that|this) (?:in|to|into) (?:the|a) corner$/i, () => 'move it to the top right'],
  [/^(?:(?:a (?:bit|little)|much|even) )?(bigger|larger|smaller)$/i, (m) => `make it ${/small/i.test(m[1]) ? 'smaller' : 'bigger'}`],
  [/^(?:cancel|stop|kill|clear|delete) both(?: (?:of them|timers))?$/i, () => 'cancel the timers'],
  [/^(?:add|give (?:it|me)) (.{1,20}?) more (seconds?|minutes?|mins?|hours?)(?: to (?:it|that|the timer))?$/i, (m) => `${m[1]} more ${m[2]}`],
  [/^(?:the |these |this )?(?:letters?|text|writing|words|print|font|page) (?:is|are) ((?:(?:way|far|much|a bit|a little|just|still) )*)too (small|tiny|little|big|large|huge)(?: (?:for (?:me|us|my eyes|her|him)|to (?:read|see)|here|on here|on this (?:page|site|screen)))*(?:[\s,.]+(?:and )?i can'?t (?:read|see) (?:it|a thing|anything|that))?$/i, (m, { browser }) => (browser ? `zoom ${/small|tiny|little/i.test(m[2]) ? 'in' : 'out'}${/way|far|much/i.test(m[1]) ? ' a lot' : ''}` : null)],
  [/^make the (?:text|writing|letters|words|font|print|page) (bigger|larger|smaller)$/i, (m, { browser }) => (browser ? `zoom ${/small/i.test(m[1]) ? 'out' : 'in'}` : null)],
  // time and tasks
  [/^(?:put |stick |give me |set )?(.{2,30}? (?:seconds?|minutes?|mins?|hours?)) on the (?:clock|timer)$/i, (m) => `set a timer for ${m[1]}`],
  [/^(?:(?:set|start|put on) )?(?:an? )?timer for (?:the|my) ([a-z]{3,15}),? (?:for )?(\S+) (minutes?|mins?|hours?),? and (?:one|another|another one|a timer) for (?:the|my) ([a-z]{3,15}),? (?:for )?(\S+?)(?: (?:minutes?|mins?|hours?))?$/i, (m) => `set a ${m[2]} minute timer for the ${m[1]} and a ${m[5]} minute timer for the ${m[4]}`.replace(/minute/g, /hour/i.test(m[3]) ? 'hour' : 'minute')],
  [/^turn (?:this|the|that) (?:song|tune|track|film|movie|video|programme|show|podcast) (up|down)(?: a (?:bit|little|touch))?$/i, (m) => `turn the volume ${m[1]}`],
  [/^(?:show me|let me see) (?:what(?:'s| is)|everything(?: that(?:'s| is))?) open(?: right now| at the moment)?$/i, () => 'show all windows'],
  [/^(?:(?:it|that)(?:'s| is) )?(?:still |way |much |far |a bit )*(?:too quiet|not loud enough)(?: now)?$/i, () => 'turn it up'],
  [/^(?:and )?(?:the )?([\w .+&'-]{2,30}?),? (?:too|as well|also)$/i, (m, { named }) => (named?.(m[1]) ? `open ${m[1]}` : null)],
  [/^(?:what(?:'s| is| was) the (?:last|latest) thing (?:that )?you(?:'ve| have)? (?:did|done|changed)|what did you (?:last do|do last))$/i, () => 'what did you just do'],
  [/^(?:(?:can|could) you |let'?s |i (?:need|want) (?:to (?:make|start|write) )?)?(?:(?:make|create|start|write)(?: me)? )?a (?:new |quick )?list$|^new list$/i, () => 'make a checklist'],
  [/^i (?:just |have |think i )*(?:(?:accidentally|mistakenly) closed (?:the|a|that|my|this)(?: wrong)? tab|closed (?:(?:the|a|that|my|this) tab by (?:accident|mistake)|the wrong tab))$/i, () => 'reopen the last tab'],
  [/^who (?:am i|are we|do i) (?:meet(?:ing)?|see(?:ing)?|have)(?: with)? (today|tomorrow|this (?:morning|afternoon|evening)|on (?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i, (m) => `what's on my calendar ${m[1]}`],
  [/^and (?:what(?:'s| is) )?the (date|time)$/i, (m) => `what's the ${m[1]}`],
  [/^(?:is (?:my|the|an|any) alarm|do i have (?:an|any) alarms?|have i got (?:an|any) alarms?|(?:when|what time)(?:'s| is) (?:my|the) (?:next )?alarm)(?: (?:set|on))?(?: (?:for|to go off))?$/i, () => 'what are my alarms'],
  // As the ear writes "timer" now and then.
  [/^((?:(?:please )?(?:set|start|put on)(?: me)? )?(?:an? )?)(?:time or|tie ?mer|time her|time a|taimer|timor) for (.*\b(?:seconds?|minutes?|mins?|hours?)\b.*)$/i, (m) => `${m[1] || 'set a '}timer for ${m[2]}`],
  [/^remind me (?:about|of) (?:this|that)(?: again)? ((?:in|at|on|tomorrow|tonight|next|this) ?.{0,30})$|^remind me ((?:in|at|on|tomorrow|tonight|next|this) ?.{0,30}?) (?:about|of) (?:this|that)$/i, (m, { title }) => (title ? `remind me ${m[1] || m[2]} to look at “${title}” again` : null)],
  [/^(?:an? )?alarm (?:for|at) (.+)$/i, (m) => `set an alarm for ${m[1]}`],
  // What is to be remembered on a day is what they have told me to remind them of, and no setting of mine.
  [/^what (?:(?:have i got|do i have|do i need|am i supposed|was i supposed|am i meant) to|should i|must i) remember(?: to do)?(?: (?:for )?((?:later )?today|tonight|tomorrow|this (?:morning|afternoon|evening|week)))?$/i, (m) => (m[1] ? `what do I have to do ${m[1]}` : 'what are my reminders')],
  [/^(?:i(?:'ve| have)? (?:need|got|have) to|i must|i should) remember to (.+)$/i, (m) => `remind me to ${m[1]}`],
  [/^(?:put|write|note|jot) down that i (?:need|have|should|must|ought)(?: to)? (.+)$/i, (m) => `add ${m[1]} to my to-do list`],
  [/^(?:write|make|take|leave|jot|put)(?: me)? (?:down )?a (?:quick |little )?note (?:saying|that says|to say|reading) (.+)$/i, (m) => `make a sticky note that says ${m[1]}`],
  [/^(?:(?:take|make|write|jot|keep)(?: me)?(?: down)? a (?:quick |little )?(?:mental )?note|note(?: down)?|write down) that (.{4,120})$/i, (m) => (/^i (?:need|have|should|must|ought)\b/i.test(m[1]) ? null : `make a note that ${m[1]}`)],
  [/^(?:(?:write|note|jot) (?:this|that|it) down|(?:take|make) a (?:quick )?note(?: of this)?|quick note|note to self)\s*[:,.]\s*(.{4,120})$/i, (m) => `make a sticky note that says ${m[1]}`],
  // Any other way of having a line kept. What takes finding out ("the main points of this") is no line of theirs, and a thing to do goes to what there is to do.
  [/^(?:make|take|leave|write|add|jot|put)(?: me)?(?: down)? an? (?:quick |little |short |mental |new )*note to (?:myself to |self to )?(?!(?:the|my|a|an|him|her|them|us|everyone|self|myself)\b)(\p{Ll}[\p{L}'-]+ .{2,100})$/iu, (m) => `add ${m[1]} to my to-do list`],
  [/^(?:note\s*:|(?:write|jot|note)(?: (?:this|that|it))? down\s*:|(?:make|take|write|add|jot|put|leave)(?: me)?(?: down)? an? (?:quick |little |short |new )*note\s*[:,–-])\s*(.{2,200})$/i, (m) => `make a sticky note that says ${m[1]}`],
  [/^(?:(?:(?:make|take|write|add|jot)(?: me)?(?: down)? an? (?:quick |little |short |new )*|(?:quick|new) )note|(?:write|jot|note) down)(?: for me)? (?!that\b)(.{2,120})$/i, (m) => (NO_LINE.test(m[1]) || HEADING.test(m[1]) ? null : `make a sticky note that says ${m[1]}`)],
  // One shopping list, whatever it is called and however they put something on it, see widgets/shopping.js.
  [/^((?:add|put|stick|chuck|pop|throw|get|write) (?!(?:it|this|that|these|those|them)\b).{2,120}? )(?:to|on|onto|in) (?:the|my|our) (?:groceries|shopping|food shop(?:ping)?)$/i, (m) => `${m[1]}to my shopping list`],
  [/^(?:i|we)(?:'ll)? (?:also )?need (?!to\b|(?:it|this|that|these|those|them)\b)(.{2,120}?) (?:on|added to) (?:the|my|our) ((?:shopping|grocery) list|groceries|shopping)$/i, (m) => `add ${m[1]} to my shopping list`],
  [/^(?:jot|scribble|get|put) (?:this |it )?down that (.{4,})$/i, (m) => `write down that ${m[1]}`],
  [/^(?:(?:set|add|make|create|give me|i need) )?(?:me )?(?:an? )?reminder (?:for |on )?((?:(?:on|this|next) )?(?:today|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day)(?:(?:,? at)? [\w:.' ]{1,16}?)?) to (.{3,120})$/i, (m) => `remind me ${/^(?:mon|tues|wednes|thurs|fri|satur|sun)day/i.test(m[1]) ? 'on ' : ''}${m[1]} to ${m[2]}`],
  // "I have to call the dentist tomorrow morning, don't let me forget"
  [/^(?:i|we) (?:have to|need to|must|should|have got to|got to|ought to|'ve got to) (.{4,120}?)[,.;]?(?: and| so)? (?:don't let me forget|don't forget(?: to remind me)?|remind me(?: (?:of|about) (?:it|that))?)$/i, (m) => `remind me to ${m[1]}`],
  [/^(?:it's|its|it is) (?:(?:way|far|much|a bit|really|so|too|very) )*(?:bright|dark|dim)(?: in here| here)?[,;]? (?:so )?(?:can you )?(?:turn|make) (?:the |my )?(?:screen|display|it) (up|down|brighter|darker)$/i, (m) => `turn the brightness ${/up|bright/i.test(m[1]) ? 'up' : 'down'}`],
  [/^((?:my|the) [\p{L}' -]{3,40}?) (?:is|was) what(?: again)?$/iu, (m) => `what is ${m[1]}`],
  // With no list on the screen, "the list" is what they have to do.
  [/^add (.+) to the list$/i, (m) => (/^(?:it|this|that|these|those|them)$/i.test(m[1]) ? null : `add ${m[1]} to my list`)],
  [/^(put|stick|chuck|pop|add|get) (.+) on (?:the |my )?(?:shopping |grocery )?list$/i, (m) => `add ${m[2]} to the list`],
  [/^(?:put|stick|chuck|pop|add) (?!(?:it|this|that|these|those|them|the)\b)(.+) on the list$/i, (m) => `add ${m[1]} to my list`],
  [/^(?:and |also |oh |plus )*(?:the other (?:thing|one)|another (?:thing|one)|one more(?: thing)?)[\s,:]+([\w' ]{3,30})$/i, (m) => `add ${m[1]}`],
  [/^(?:and|also|oh and|plus) (?:some )?(?!(?:then|now|the|in|on|at|for|what|how|if|so)\b)([\w' ]{3,30})$/i, (m) => `add ${m[1]}`],
  [/^(?:(?:actually|no|sorry|wait|oh)[\s,.]+)+(?:make (?:it|that) )?((?:(?:tomorrow|today|tonight|next|on|at|in)\b|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}(?::\d\d)?(?: ?[ap]m)?$|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half past \w+|quarter (?:past|to) \w+)$).*)$/i, (m) => `make it ${m[1]}`],
  // "Find a train instead" is another thing to do, and nothing that a poster or a reminder could be made.
  [/^((?:on |at |in |next |this )?[\w: ]{3,25}) instead$/i, (m) => (ORDERS.test(m[1]) ? null : `make it ${m[1]}`)],
  [/^(?:i(?:'ve| have)? got|i have|there's|there is) (.+?)[\s,.]+(?:so |can you |could you |please )*remind me(?: (?:about|of) (?:it|that))?$/i, (m) => `remind me about ${m[1]}`],
  [/^(?:cross|scratch|strike|tick) (?:the )?(.+?) off(?: (?:the|my) list)?$/i, (m) => `tick off ${m[1]}`],
  [/^i(?:'ve| have)? (?:just |already )?(?:(?:bought|picked up) (?:the |my |some )?(.+)|(?:done|finished) (?:the |my )?(.+) one)$/i, (m) => `tick off ${m[1] || m[2]}`],
  [/^what(?:'ve| have| do)? i (?:got|have|need) to do( today| tomorrow| this week)?$|^what(?:'s| is) on (?:for )?(?:my list )?( today)$/i, (m) => `what's on my list${m[1] || m[2] || ''}`],
  [/^what have i got (?:on|to do)( today| tomorrow)$/i, (m) => `what's on my list${m[1]}`],
  [/^(remind me) (.+?) that ((?:it's|it is|its|there's|there is) .+)$/i, (m) => `${m[1]} ${m[2]} about ${m[3].replace(/^(?:it's|it is|its|there's|there is) /i, '')}`],
  // a second thought about a number or a direction
  [/^(.* )(\S+)( (?:seconds?|minutes?|mins?|hours?))[\s,.]+(?:(?:actually|no|wait|sorry|oh|i mean|i meant|or rather)[\s,.]+)+(?:make (?:it|that) )?(\d+|[a-z-]+)(?: (seconds?|minutes?|mins?|hours?))?$/i, (m) => `${m[1]}${m[4]} ${m[5] || m[3].trim()}`],
  [/^(turn .+ )(up|down)[\s,.]+(?:(?:actually|no|wait|sorry|oh|i mean|i meant)[\s,.]+)+(?:turn it )?(up|down)$/i, (m) => `${m[1]}${m[3]}`],
  // English as a second language: "make the sound more loud", "put lower the volume".
  [/^(?:make|turn|put|set|have)? ?(?:please )?(?:the |a )?(?:volume|sound|music|audio) (?:a (?:bit|little) |more |much |be )*(low|lower|down|quiet|quieter|small|smaller|high|higher|up|loud|louder|big|bigger)$/i, (m) => `turn the volume ${/^(?:low|down|quiet|small)/i.test(m[1]) ? 'down' : 'up'}`],
  [/^(?:make|turn|put) (?:please )?(low|lower|quieter|high|higher|louder) (?:the )?(?:volume|sound|music)$/i, (m) => `turn the volume ${/^(?:low|quiet)/i.test(m[1]) ? 'down' : 'up'}`],
  [/^(?:make|put|turn) (?:it|this|that) (?:more )?(low|loud)$/i, (m) => (/low/i.test(m[1]) ? 'quieter' : 'louder')],
  [/^(?:stick|whack|knock|nudge|drop) (the (?:volume|sound|brightness)) (up|down)( .+)?$/i, (m) => `turn ${m[1]} ${m[2]}${m[3] || ''}`],
  // "I don't like this song, skip it", "oops, I closed that by mistake, bring it back"
  [/^i (?:don't|do not|really don't) (?:like|want) (?:this|that)(?: one| song| track)?[\s,.]+(?:so |and )?((?:skip|next|change)\b.*)$/i, () => 'next song'],
  [/^(?:i )?(?:just )?closed (?:that|it|the tab|a tab)(?: (?:by|on) (?:accident|mistake|purpose))?[\s,.]+(?:so |and )?(?:bring|get|open|put) (?:it|that) (?:back|again)(?: up)?$|^(?:bring|get|put) (?:that|the|my) tab back(?: up)?[\s,.]+i (?:just )?closed it.*$/i, () => 'reopen the closed tab'],
  [/^(?:the )?(volume|brightness|sound) (?:please )?(?:to|at) (.+)$/i, (m) => `set the ${m[1]} to ${m[2]}`],
];

const LONGEST = 160;
/** Other readings of a sentence, nearest first. */
function readings(text, about = {}) {
  if (require('./crew/made').praises(text)) return []; // "nice jingle" is no wish for a jingle
  const t = straight(text).replace(/[.!?…\s]+$/, '');
  if (!t || t.length > LONGEST || limits(t)) return []; // "and no onions" stays as it is, or its "no" gets lost on the way
  const out = [], add = (s) => s && s !== t && !out.includes(s) && out.push(s);
  const plain = unwrapped(t);
  add(plain);
  for (const s of new Set([t, plain])) for (const [re, to] of USUAL) {
    const m = re.exec(s);
    if (m) add(to(m, about));
  }
  // "Turn it down, the kids are asleep": why they want it is no part of what they want. Not where it could say which one is meant.
  const why = WHY.exec(plain);
  if (why && !ONE_WAY.test(plain) && !moreToDo(why[0])) {
    const bare = unwrapped(plain.slice(0, why.index));
    add(bare);
    for (const [re, to] of USUAL) if (re.test(bare)) add(to(re.exec(bare), about));
  }
  // The same for any other reason, where the order is none that a reason could turn round.
  const after = reasoned(plain), before = !after && reasonFirst(plain), told = after || (before && !/\b(?:it|that|this|them|those)\b/i.test(before.order) ? before : null); // "I don't need this tab, close it" says which
  if (told && !ONE_WAY.test(told.order)) add(unwrapped(told.order));
  return out;
}
const WHY = /[\s,.]+(?:because |cos |cause |as |so )?(?:i(?:'m| am) (?:on (?:the phone|a call)|going (?:for|to|out)|trying to|in a (?:meeting|call|lesson)|tired|late|busy)\b.*|i (?:need|have|want|(?:'ve )?got) to (?:revise|study|work|focus|concentrate|sleep|go|think)\b.*|i(?:'ve|'ve got| have) (?:got )?(?:a (?:lesson|class|meeting|call|headache|migraine))\b.*|i can't (?:hear|see|think|concentrate|sleep)\b.*|(?:(?:the|my) )?(?:baby|kids?|children|mum|mom|dad|boss|teacher|wife|husband|dinner|tea|lunch|film|movie|phone|neighbours|neighbors)(?:'s| is| are)? (?:asleep|sleeping|coming|here|ready|ringing|starting|watching|on|in|calling)\b.*|it's (?:bedtime|late|dinner ?time|dinner time))$/i;
const ONE_WAY = /^(?:close|shut|delete|remove|quit|exit|send|clear|save|cut|find|search|write|type|say|tell|email|reply|ask|play|open the|which|what|who)\b/i;

// --- one sentence, several requests ---------------------------------------------------
const JOINT = /[\s,.;]+(?:and then|and also|and after that|then|and|also|plus)[\s,]+|\s*[.;!?]\s+/gi;
const IDLE = /^(?:thanks|thank you|great|cool|nice|perfect|good|lovely|brilliant|awesome|excellent|ok(?:ay)?)$/i; // "great, and Word too" is one request
/** The ways to cut a sentence into requests of their own, the fewest cuts first. */
function pieces(text) {
  const t = straight(text).replace(/[.!?…\s]+$/, '');
  if (t.length > 240 || /^(?:if|when|whenever|once|unless|after|before|as soon as)\b/i.test(unwrapped(t)) || /\b(?:if|unless|until|when|while|once|before|after) (?:i|you|it|the|that|he|she|they|we)\b/i.test(t)) return []; // what hangs on something else is one request
  const at = [...t.matchAll(JOINT)].map((m) => [m.index, m.index + m[0].length]).filter(([a, b]) => a > 2 && b < t.length);
  if (!at.length || at.length > 4) return [];
  const ways = [];
  for (let bits = 1; bits < 1 << at.length; bits++) {
    const cuts = at.filter((_, i) => bits & (1 << i));
    if (cuts.length > 3) continue;
    const parts = [];
    let from = 0;
    for (const [a, b] of cuts) parts.push(t.slice(from, a)), (from = b);
    parts.push(t.slice(from));
    ways.push(parts.map((p) => p.trim()));
  }
  return ways.filter((w) => !IDLE.test(w[0]) && w.every((p) => /\w{3}/.test(p))).sort((a, b) => a.length - b.length);
}

// --- what goes on from the last answer ---------------------------------------------------
const AND = /^(?:(?:and|also|ok(?:ay)?|so|then|now)[\s,]+)*(?:(?:what|how) about|what if it's|same for|and)?\s*(.+)$/i;
/**
 * "And tomorrow?" after the weather, "times three" after a sum, "and in London?" after a time: the whole question.
 * @param last { text, answer, kind: 'sum' | 'sky' | 'fact', place, when }
 */
function onward(text, last) {
  const t = straight(text).replace(/[.!?…\s]+$/, '');
  if (!last || !t || t.length > 60) return [];
  if (last.kind === 'sum') {
    const n = /^(?:about )?(-?[\d,]+(?:\.\d+)?)\.(?: |$)/.exec(last.answer)?.[1].replace(/,/g, '');
    const s = figures(t.toLowerCase()).replace(/^(?:(?:and|then|now|ok(?:ay)?|so|what's|what is|that|it)[\s,]+)+/, '');
    if (!n) return [];
    let m = /^(times|multiplied by|divided by|over|plus|minus|less|add|take away|subtract|multiply (?:it |that )?by|divide (?:it |that )?by) (\d[\d.]*)$/.exec(s);
    if (m) return [`${n} ${{ times: 'times', multiply: 'times', multiplied: 'times', divided: 'divided by', divide: 'divided by', over: 'divided by', plus: 'plus', add: 'plus' }[m[1].split(' ')[0]] || 'minus'} ${m[2]}`];
    m = /^(add|subtract|take away|take) (\d[\d.]*) (?:to|from|off|away from) (?:that|it)$/.exec(s);
    if (m) return [`${n} ${m[1] === 'add' ? 'plus' : 'minus'} ${m[2]}`];
    m = /^(?:(?:add|plus|with) )?(\d[\d.]*) ?(?:%|percent)(?: (?:tip|tax|vat|on top|more|to (?:that|it)))*$/.exec(s);
    if (m) return [`${n} times ${1 + Number(m[1]) / 100}`];
    m = /^(?:what is |what's )?(\d[\d.]*) ?(?:%|percent) (?:of|off) (?:that|it)$/.exec(s);
    if (m) return [/ off /.test(s) ? `${n} times ${1 - Number(m[1]) / 100}` : `${m[1]}% of ${n}`];
    m = /^(?:split|divide|share) (?:that|it)? ?(?:by|between|among|into) (\w+)(?: (?:people|of us|ways|parts))?$/.exec(s) || /^(?:split|divided?|shared?) (?:(?:that|it) )?(\w+) ways$/.exec(s);
    if (m && /^\d+$/.test(m[1])) return [`${n} divided by ${m[1]}`];
    m = /^round (?:it|that)(?: (up|down|off))?(?: to (?:the nearest )?(?:a )?(?:whole(?: number)?|integer|pound|dollar|euro))?$/.exec(s);
    if (m) return [`${Math[m[1] === 'up' ? 'ceil' : m[1] === 'down' ? 'floor' : 'round'](Number(n))} plus 0`];
    m = /^(half|double|twice|squared|a third|a quarter)(?: (?:of )?(?:that|it))?$/.exec(s) || /^(half|double|halve) (?:of )?(?:that|it)$/.exec(s);
    if (m) return [{ half: `${n} divided by 2`, halve: `${n} divided by 2`, double: `${n} times 2`, twice: `${n} times 2`, squared: `${n} squared`, 'a third': `${n} divided by 3`, 'a quarter': `${n} divided by 4` }[m[1]]];
    return [];
  }
  if (!/^(?:and|what about|how about|same for|ok(?:ay)? and|so what about)\b/i.test(t) && !/^(?:in|on|at) /i.test(t)) return [];
  const rest = AND.exec(t)[1];
  if (last.kind === 'sky') {
    const day = /^(?:(?:for|on|at|over) )?(?:the )?(today|tonight|later|this (?:morning|afternoon|evening)|tomorrow(?: (?:morning|afternoon|evening|night))?|this week|(?:this |next )?weekend|(?:mon|tues|wednes|thurs|fri|satur|sun)day)$/i.exec(rest);
    if (day) return [`what's the weather ${/weekend/i.test(day[1]) ? 'this weekend' : day[1]}${last.place ? ` in ${last.place}` : ''}`];
    return /^in [\p{L}]/iu.test(rest) ? [`what's the weather ${rest}${last.when && last.when !== 'now' ? ` ${last.when === 'weekend' ? 'this weekend' : last.when === 'week' ? 'this week' : last.when}` : ''}`] : [];
  }
  // The end of the question before it gives way: "how many days until Christmas", "and until Easter".
  const m = /^(.* )(in|until|till|til|to|for) .+$/i.exec(straight(last.text).replace(/[.!?\s]+$/, '').replace(/ (?:right now|now|please)$/i, ''));
  return m ? [`${m[1]}${/^(?:in|until|till|til|to|for|on) /i.test(rest) ? rest : `${m[2]} ${rest}`}`] : [];
}

// --- "don't" ----------------------------------------------------------------------------
const DONT = /^(?:(?:no|wait|please|bob|hey|oh|sorry|okay|ok|actually)[\s,.!]+)*(?:please )?(?:don'?t(?: you)?|do not|(?:there'?s )?no need to|i (?:don'?t|do not|didn'?t) (?:want|need|ask|tell)(?: for)? you to|you (?:don'?t|do not) (?:need|have) to)(?: (?:bother to|dare|please|go and))? (?!forget|let me|worry|remind|know|think|mind|stop)(.{2,60})$/i;
/** What they do not want done, for "don't open Chrome", or ''. A rule for later ("never", "any more", "in the letter") is not for here. */
function refused(text) {
  const m = DONT.exec(straight(text).replace(/[.!?\s]+$/, ''));
  if (!m || /\b(?:any ?more|again|ever|always|every|unless|until|when|if|but|and|just|only|instead|so|because|with|in (?:the|my)|yet|too)\b/i.test(m[1]) || m[1].split(' ').length > 6) return '';
  return m[1];
}

// --- "pardon?" ------------------------------------------------------------------------------
const PARDON = new RegExp(`^(?:(?:sorry|bob|hey|oh|um|wait)[\\s,.!]+)*(?:(?:can|could|would) you )?(?:(?:what|pardon|come again|huh|eh|excuse me|say (?:that|it|what)(?: again| once more| one more time)|(?:repeat|say) (?:that|it|yourself)(?: again| once more| one more time| back)?|repeat (?:that|it|yourself)|what (?:did you (?:just )?say|were you saying|was that you said|was that again)|(?:i )?(?:didn'?t|did not|couldn'?t) (?:quite )?(?:catch|hear|get|understand) (?:that|you|it|what you said)|(?:i )?missed that)(?:[\\s,]+(?:i|we) (?:missed (?:it|that)|(?:didn't|couldn't) (?:hear|catch)(?: (?:it|that|you))?))?(?:[\\s,]+(?:sorry|pardon|again|please|bob|me|for me))*)[.!?\\s]*$`, 'i');
const pardon = (text) => PARDON.test(straight(text)) && !/^say it$|^say that$/i.test(straight(text));

// --- "it" straight after a switch ---------------------------------------------------------------
const SWITCH = /^(?:turn|switch) (?:on|off) (?:the |my )?(.+)$|^(?:turn|switch) (?:the |my )?(.+?) (?:back )?(?:on|off)$|^((?:un)?mute|enable|disable) (?:the |my )?(.+)$|^(?:the |my )?(.+) (?:on|off)$/i;
const SWITCH_IT = /^(?:(?:and|now|ok(?:ay)?|so|then)[\s,]+)*(?:(?:turn|switch) (?:it|that) (?:back )?(on|off)(?: again)?|(mute|unmute) (?:it|that)(?: again)?)$/i;
const NO_THING = /^(?:it|this|that|them|these|those|everything|all|again)\b|\b(?:in|at|for|after|and|until|when)\b/i;
/** "Unmute it" after "mute the microphone", "turn it back on" after "turn off the Bluetooth": with its name. @param was what they said just before */
function switched(text, was) {
  const now = SWITCH_IT.exec(unwrapped(straight(text)).replace(/[.!?\s]+$/, '')), m = now && SWITCH.exec(unwrapped(straight(was || '')).replace(/[.!?\s]+$/, ''));
  const thing = m && (m[1] || m[2] || m[4] || m[5]);
  if (!thing || NO_THING.test(thing) || (now[2] && !/mute$/i.test(m[3] || ''))) return '';
  const does = now[2] || (/mute$/i.test(m[3] || '') ? (/on/i.test(now[1]) ? 'unmute' : 'mute') : `turn ${now[1]}`);
  return `${does.toLowerCase()} ${thing}`;
}

module.exports = { NAMES: NAME, readings, unwrapped, pieces, onward, switched, refused, pardon };
