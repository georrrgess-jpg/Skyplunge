'use strict';
// "My son hates vegetables, what can I do?" is asked of a good friend and not of a screen. Here he tells a wish for advice
// from a question about the PC, and says which shape the answer should have. What names a thing that lives on a computer, or
// points at something without saying what it is, stays with those who can see.

const { asksOf, sentences, told } = require('./told');
const { serious } = require('./care');

/** What lives on a PC. One such word, and the question may be about what is in front of them. */
const ON_PC = new RegExp(`\\b(?:${[
  'screens?|monitors?|displays?|desktop|taskbar|wallpapers?|clipboard|cursor|mouse|keyboard|laptop|computer|pc|chromebook|macbook|printers?|scanner|webcam|microphone|mic|headset|usb|router|modem',
  'files?|folders?|documents?|docs?|spreadsheets?|worksheets?|sheets?|cells?|rows?|columns?|macros?|formulas?|slides?|slideshows?|powerpoints?|pdfs?|tabs?|windows?|pages?|web ?pages?|web ?sites?|links?|urls?|attachments?|screenshots?|downloads?|uploads?|captions?',
  'e-?mails?|mails?|inbox|calendars?|reminders?|timers?|alarms?|to-?dos?|tasks?|playlists?|notifications?|passwords?|passcodes?|settings?|wi-?fi|internet|network|vpn|bluetooth|storage|disk|hard drive|drivers?|battery|volume|brightness',
  'apps?|programs?|browsers?|extensions?|plug-?ins?|software|widgets?|(?<!\\bto )code|script|repo|repository|terminal|console|database|spam|cookies|cache|virus|malware|dark mode',
  '(?:my|the|our) (?:sub-?totals?|totals?|sum|average|percentages?)',
  'excel|powerpoint|outlook|gmail|onedrive|dropbox|notepad|photoshop|illustrator|premiere|after effects|blender|figma|canva|discord|spotify|youtube|netflix|steam|vs ?code|notion|whatsapp|zoom|slack|chrome|edge|firefox|safari|onenote|fl studio|audacity|capcut|teams|microsoft|google|windows 1[01]|tiktok|instagram|facebook|linkedin|roblox|minecraft|obs',
  '(?:in|ms) word|word (?:doc\\w*|file)|(?:my|the|this|user|admin|google|microsoft|e-?mail) account|(?:my|the|our) (?:\\w+ )?(?:letter|essay|report|paper|presentation|table|chart|notes?|draft|cv|resume|cover letter|project|photos?|pictures?|videos?|images?|text|messages?|chats?|homework|assignment|list|schedule|agenda|appointments?|meetings?|events?|game|deck|poster|song|track|beat|film|recording|font|heading|paragraph|sentence|order|invoice|receipt|subscriptions?)',
  'click\\w*|double-?click|scroll\\w*|copy|paste|select(?:ed)?|highlight(?:ed)?|install\\w*|uninstall\\w*|log ?(?:in|out)|sign (?:in|out)|download\\w*|upload\\w*|crop|resize|unmute|error|crash\\w*|freez\\w*|loading|buttons?|menus?|icons?|on (?:the |my )?screen|restart|reboot',
].join('|')})\\b`, 'i');

/** Points at something that can only be in front of them. "This weekend", "that I am quitting" and "stay here" point at nothing there. */
const POINTS = /\b(?:this|these|those)\b(?! (?:weekend|week|month|year|summer|winter|spring|autumn|fall|morning|afternoon|evening|time|season|christmas|semester|term|age|job|city|town|kind|sort|late)\b)|\bthat\b(?! (?:i|i'm|he|she|he's|she's|it|it's|they|they're|we|we're|you|you're|the|my|our|his|her|their|there|won't|doesn't|isn't|is|are|can|will|would|keeps?|goes|works?|fits?|does|makes?|has|look|people)\b)|(?<!\b(?:live|living|stay|staying|move|moving|around|near|from|over|work|working|out|get) )\bhere\b/i;
/** "It" and "them", with something in the same sentence that they can stand for. */
const PRONOUN = /\b(?:it|them)\b/i;
const NAMED = /\b(?:my|our|the|a|an|his|her|their|some|any|your)\s+(?!it\b|them\b)[\p{L}'-]{3,}[^]*\b(?:it|them)\b|^(?:[\p{L}'-]+ ){0,2}[\p{L}'-]{4,}s? (?:keeps?|is|are|was|were|hurts?|won't|doesn't|don't|hates?|loves?|has|have)\b[^]*\b(?:it|them)\b/iu;
/** "Is it worth …", "how long does it take": it stands for nothing. */
const EXPLETIVE = /\b(?:is|was|would|will|does|did|be|makes?|if|when|worth) it\b(?=\s+(?:be |really |actually |still |ever |a |an |too |so |just |even |usually |normally )*(?:worth|good|bad|okay|ok|normal|safe|rude|weird|wise|smart|better|worse|legal|illegal|possible|hard|easy|time|too late|late|healthy|dangerous|true|cheaper|take|takes|make|cost|mean|help|matter|idea|sense|\w+ to\b))|\bmake it (?:up|work|through|right)\b|\b(?:worth|deal with|get over|used to|about) it\b/i;

const I = '(?:i|we|you|one|my \\w+|our \\w+|someone|somebody)';
const TAIL = '(?:(?:any (?:\\w+ )?)?(?:advice|tips?|ideas?|suggestions?|thoughts|recommendations?)|what (?:can|do|should|would|could) (?:i|we|you) (?:do|say|try|tell|suggest|recommend|advise|think)|what now|what could it be|what helps|is (?:that|this|it) (?:normal|bad|okay|ok|serious|dangerous)|how (?:do|can|should|could) (?:i|we) \\w+|why(?: is that)?|should i(?: be)? \\w+)';
/** The forms in which people ask for advice, wherever it is about. */
const SHAPES = [
  new RegExp(`^(?:what|which|who|where|when|how(?: (?:long|much|many|often|far|big|old|early|late|soon|hot|warm))?)\\b[^?]{0,60}?\\b(?:should|do|can|could|would|shall|must) ${I}\\b(?! (?:have|got) (?:left|open|on)\\b)`, 'i'),
  new RegExp(`^(?:should|shall|must|can|could|do|would) (?:i|we|my|our|a|an)\\b`, 'i'),
  /^(?:is|was|would|are) (?:it|there|my|our|a|an|the)\b.{0,40}\b(?:worth|good|bad|better|best|normal|okay|ok|safe|wise|smart|rude|weird|healthy|unhealthy|way|too (?:late|old|early|much|young)|enough|worse|cheaper|idea|worry|serious|dangerous)\b/i,
  /^(?:what(?:'s| is| are| would be)|which(?: is)?|is there|are there|any|give me|name|suggest|recommend|tell me|help me (?:find|pick|choose|think of|come up with|decide on))\b.{0,40}\b(?:way|ways|name|names|idea|ideas|tip|tips|advice|suggestions?|recommendations?|gift|gifts|present|place|places|thing|things|book|books|excuse|reason|reasons|answer|reply|trick|tricks|recipe|recipes|questions|steps|order|time|age|activity|activities|hobby|options?|alternatives?)\b/i,
  // "The baby screams every evening. What are we doing wrong?", "talk me out of buying a motorbike"
  /(?:^|[.!?,;] ?)(?:so |and |but )?what (?:am i|are we) (?:doing|getting) wrong\b/i,
  /^(?:talk me (?:out of|into|through (?:why|whether))|convince me\b|give me (?:one|two|three|a|some|a few|any) (?:good )?reasons?\b)/i,
  /^do you (?:think|reckon|feel) (?:that )?(?:i|we|i'm|it|it's|my|our|he|she|they|a|an|the)\b/i,
  /^why (?:does|do|did|is|are|was|were|has|have|won't|doesn't|don't|isn't|aren't|can't) (?:my|our|i|we|his|her|their|people|kids|\w+)\b/i,
  /^explain (?:to me )?(?:why|what|when|whether|the difference)\b/i,
  /^(?:i(?:'m| am| really| just| also| still)? |we |could i |can i )?(?:need|want|could use|would like|'d like|have no|looking for|am looking for)\b.{0,20}\b(?:advice|tips?|ideas?|suggestions?|inspiration|recommendations?)\b/i,
  /^help me (?:decide|choose|pick|think|figure out|get (?:ready|better|over|started)|deal with|prepare|come up with|understand (?:why|what|how))\b/i,
  /^(?:i|we)(?:'m| am|'re| are) (?:not sure|unsure|torn|stuck|wondering|thinking about|thinking of|considering)\b/i,
  /^(?:i|we) (?:can't|cannot|don't know how to|don't know (?:what|whether|if|which)|keep|always|never|struggle)\b[^]*[,.;?] ?(?:what|how|why|any|is|should|help)\b/i,
  new RegExp(`^[^,.;]{4,140}[,.;?] ?(?:so |and |but |bob,? )?${TAIL}\\b`, 'i'),
];
/** What only sounds like it: an order to do something here, a state of affairs, something of his own. */
const NOT_ADVICE = /^(?:what|when|where|who|which)(?:'s| is| are| was) (?:my|our)\b|\bdo (?:i|we) have\b(?! to\b)|\b(?:remind|open up|turn (?:on|off)|send|reply to|forward|print|book me|order me|buy me)\b(?! (?:my|the|a) (?:card|bet)\b)|\bwhat (?:do|did|can|could|will) (?:you|he|she)\b|\bdo you (?:know|see|have|remember)\b|(?<!^(?:which|what|who|where|how)\b(?=.{0,40}would).{0,40})\b(?:can|could|would|will) you\b(?! (?:suggest|recommend|advise|think of|give me|help me|explain|tell me))|\bi (?:press|click|tap)\b|\b(?:did|have) i (?:just|already|ever)\b|\bshow me\b|\bread (?:it|that|this|them|to me|aloud|out)\b/i;

/**
 * Whether they want advice, an opinion or everyday know-how that nobody needs a screen for.
 * @param text one sentence, with or without "Bob"
 */
function advises(text) {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|so|um|and|well|please|bob)[ ,.!]+)*/i, '').replace(/^(?:can|could|would|will) you (?:please )?(?=tell|explain|give|recommend|suggest|name|help)/i, '').replace(/^(?:tell me|do you (?:know|think)|any idea|i(?:'d like| want) to know|i(?:'m| am) wondering|i wonder) (?=(?:what|how|why|which|whether|if|where|when)\b)/i, '').replace(/^(?:if|whether) i should /i, 'should i ');
  if (t.length < 8 || t.length > 400 || ON_PC.test(t) || POINTS.test(t) || NOT_ADVICE.test(t)) return false;
  if (PRONOUN.test(t.replace(EXPLETIVE, '')) && !NAMED.test(t)) return false;
  return SHAPES.some((re) => re.test(t));
}

/** A choice, a plan or a worry wants a recommendation with its reason; "how long do I boil eggs" is still a fact. */
const WEIGHS = /\b(?:do you (?:think|reckon)|(?<!\bhow (?:long|much|many|often|early|late|far|big|hot|warm) )should (?:i|we)|which\b.*\b(?:should|buy|get|take|choose|pick|better|best|one)|better|best|worth|or|vs|versus|compare|recommend\w*|suggest\w*|advice|tips?|ideas?|good idea|help me|get (?:me )?ready|prepare|what (?:can|should|do|would) (?:i|we|you) (?:do|say|try|tell|bring|pack|wear|cook|make|give|ask|need|suggest|recommend)|how (?:do|can|should) (?:i|we) (?:ask|tell|stop|get|deal|handle|convince|negotiate|start|improve|fix|avoid|survive|prepare|learn|save)|where do (?:i|we) start|swamped|running late|nervous|worried|stressed|struggl\w*|decide|torn)\b/i;
const FACT = /^(?:who|when(?! (?:should|would be)\b)|what(?:'s| is| was) the (?:capital|population|date|time|height|weight|temperature|speed|name|meaning|definition|difference)|how (?:tall|old|far|high|deep|heavy|big|many)|is it true|define|translate|convert|spell)\b/i;
/** How to go about something, whether it is bad, why somebody is the way he is: a worry and no fact, in whatever words. */
const WORRIES = new RegExp([
  "^(?:and |but |so )*how (?:(?:do|can|should|could|would) (?:i|we|you|my \\w+)|does one|i|we)\\b(?! (?:spell|pronounce)\\b| (?:say|write|call)\\b.*\\bin \\p{L}+\\W*$)", "^how to\\b", "^what (?:helps|now|works)\\b", "^(?:help|ideas?|thoughts)\\b[.!?]*$", "^any (?:\\w+ )?(?:tricks?|tips?|ideas?|advice|thoughts?|suggestions?)\\b",
  "^(?:is|was|am|are) (?:that|this|it|i|they|my|our)\\b.{0,60}\\b(?:stupid|silly|childish|normal|bad|wrong|weird|rude|dangerous|safe|okay|ok|crazy|selfish|mean|unfair|too (?:much|late|early|old|young|harsh))\\b", "^(?:good|bad|stupid|crazy|dumb) idea\\b",
  "^why (?:is|are|was|does|do|did|won't|doesn't) (?:my|our) (?!.*\\b(?:called|named)\\b)", "^(?:can|could) (?:you|i|we)\\b.{0,60}\\b(?:side|point of view|perspective|for (?:him|her|them) instead)\\b", "^what (?:must|am i|did i|have i|would|will|can|else)\\b.{0,30}\\b(?:i|we|me|him|her|them|wrong|instead)\\b", "^(?:just )?(?:decide|pick one|choose)\\b", "^i (?:need|want|could use) (?:something|an idea|ideas|a (?:\\w+ )?(?:present|gift))\\b", "^when would\\b.*\\bgood\\b",
].join('|'), 'iu');
const OWN = /\b(?:i|i'm|i've|i'll|my|we|we're|we've|our)\b/i;
/** One sentence that asks, or several with one among them: what is asked decides, not what is told around it. */
const weighs = (text) => {
  const t = String(text).trim().replace(/[‘’]/g, "'").replace(/^(?:(?:hey|hi|ok|okay|so|um|and|bob)[ ,.!]+)*/i, ''), asks = asksOf(t);
  if (serious(t)) return true;
  if (asks.some((q) => !FACT.test(q) && (WEIGHS.test(q) || WORRIES.test(q)))) return true;
  // Their own life is told with it: then it is no question of knowledge, whatever its form.
  if (asks.some((q) => !FACT.test(q)) && (sentences(t)?.tells || []).some((s) => OWN.test(s)) && told(t)) return true;
  return asks.length < 2 && !FACT.test(t) && !asks.some((q) => FACT.test(q)) && WEIGHS.test(t);
};

module.exports = { advises, weighs, ON_PC };
