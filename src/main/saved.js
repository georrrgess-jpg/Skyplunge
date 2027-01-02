'use strict';
// What is said to get rid of something that Bob has just kept or saved: "delete that", "delete what you just saved",
// "you saved that by accident", "delete the file you just made". Only reads the words; parts/saved.js knows what there is.
const { understood, remembered } = require('./later');
const { Opened } = require('./opening');

const POLITE = /^(?:(?:hey|hi|ok(?:ay)?|oh|no|nope|wait|stop|sorry|so|and|well|now|then|please|just|bob|actually|hmm+|(?:can|could|would|will) you(?: please)?|i (?:want|need) you to|i'd like you to|go ahead and|i (?:told|asked|said to|want(?:ed)?) you to|i (?:already |just )?(?:said|told you)(?: to)?|you (?:need|have) to|you (?:were (?:supposed|meant) to|should(?:'ve| have)?)|(?:that's|that is|this is|it's) not what i (?:wanted|want|meant|asked for|said)|you still (?:need|have) to|try to)[,.! ]+)+/i;
const TAIL = /(?:[, ]+(?:please|bob|for me|again|already|thanks|thank you|now|right now|then|instead|completely|for good|permanently|entirely|(?:from|off|on) (?:my|the|this) (?:pc|computer|laptop|desktop|files|screen)|(?:from|out of|in) your memory))+$/i;
const RID = '(?:delete|remove|erase|un-?save|discard|forget|scrap|trash|bin|get rid of|throw (?:away|out))';
const IT = '(?:it|that|this|them|those|these|that one|this one|the last one)';
const DID = "(?:saved?|kept|keep|stored?|remembered|added|noted(?: down)?|wrote(?: down)?|written(?: down)?|made|created|put (?:down|in|on there)|recorded|memori[sz]ed|downloaded|exported)";
const WRONG = "(?:(?: just now| just| there| now| earlier| before| for me| to your memory| in your memory| somewhere| (?:on|to|in|into) (?:my |the |this )?(?:pc|computer|laptop|desktop|documents|pictures|downloads|files)(?: folder)?| by (?:accident|mistake)| accidentally| wrongly| without (?:asking|my permission)))*";
const YOU = `(?:that |which )?(?:you|we|bob)(?:'ve| have| had)?(?: just| accidentally| only just| mistakenly| wrongly)* ${DID}${WRONG}`;

/** The kinds of things, as they are called; what may be meant by a word, the likeliest first. */
const KINDS = [
  ['fact', '(?:facts?|memor(?:y|ies)|notes?|things?(?= about)|information|info|details?)'],
  ['widget', '(?:notes?|cards?|widgets?|sticky notes?|lists?|check ?lists?)'],
  ['task', '(?:tasks?|to-?dos?|reminders?|timers?|alarms?|entry|items?)'],
  ['setup', '(?:set-?ups?|workspaces?|layouts?)'], ['routine', '(?:routines?|skills?)'], ['rule', '(?:rules?|automations?)'],
  ['spelling', '(?:spellings?|names?)'], ['lesson', '(?:corrections?|lessons?)'], ['playlist', '(?:play ?lists?)'],
  ['guide', '(?:(?:study )?guides?)'], ['sheet', '(?:work ?sheets?|(?:practice )?(?:tests?|quiz(?:zes)?))'], ['tutorial', '(?:tutorials?|step[- ]by[- ]steps?)'],
  ['calendar', '(?:calendar (?:events?|entries|entry)|appointments?)'], ['movies', 'movie night (?:preferences|profile|settings)'],
  ['browserlink', 'browser (?:form values?|items?|activity)'], ['signature', 'signatures?'], ['manuscript', '(?:long (?:document|text)|manuscript) (?:jobs?|reviews?)'],
  ['programs', 'program guides?|programs? (?:that )?you know'],
  ['projects', '(?:(?:code|coding|software) projects?(?: list)?|projects? (?:that )?you know)'],
  ['writing', 'writing (?:preferences|profile|settings)'],
  ['proof', 'proofreader (?:words|choices|settings)'], ['template', '(?:(?:text |mail )?templates?|snippets?)'],
  ['dinner', '(?:dinner plans?|dinner planners?)'], ['recipe', 'recipes?'], ['filling', '(?:lists? (?:i am|i\'m|you are|you\'re) filling in|half-filled lists?)'], ['paper', '(?:morning papers?|morning editions?)'],
  ['documents', '(?:(?:recent|last) documents? (?:list|(?:from|on|off|in) (?:the|my|your) list(?: of documents)?))'],
  ['detective', '(?:number detective |spreadsheet |saved )questions?'],
  ['aides', '(?:(?:ai )?projects?(?: with (?:the |other )?ais?)?)'],
  ['goals', 'goals?'],
  ['trips', '(?:trips?|itinerar(?:y|ies))'],
  ['compare-tabs', '(?:(?:tab |saved )?comparisons?|comparison tables?)'],
  ['marks', '(?:marks|marked (?:sentences|texts?))'], ['webtable', '(?:(?:website|web) (?:tables?|lists?)|tables? from (?:a |the |that |this )?web ?sites?|recipes? for (?:the |that |a )?web ?sites?)'],
  ['evidence', '(?:evidence tables?|document comparisons?|tables? (?:from|out of) (?:my |the |those |these )?files)'],
  ['plainly', '(?:(?:my )?ways? (?:i|of) (?:say(?:ing)?|put(?:ting)?) (?:things|it)|(?:my )?phrasings?)'],
  ['carry-over', '(?:(?:remembered )?ways? (?:of|to) carry(?:ing)?(?: (?:things|values|it))? over|remembered ways?)'], ['carry-batch', '(?:(?:papers|invoices|receipts|files) (?:that|which) (?:wait|are waiting|still need)(?: for)?(?: a look| me)?|waiting (?:papers|invoices|receipts))'],
  ['critic', '(?:verdicts?|critiques?)'], ['taste', 'tastes?'],
  ['game', '(?:game (?:notes?|memories|memory|profiles?)|sidekick (?:notes?|memories|memory|profiles?))'],
  ['file', '(?:files?|documents?|docs?|pictures?|images?|photos?|screenshots?|screen ?grabs?|drawings?|pdfs?|spreadsheets?|copy|copies|folders?|letters?|text files?|zips?|downloads?|recordings?)'],
];
const NOUN = `(?:${KINDS.map(([, re]) => re).join('|')})`;
const kindsOf = (word) => KINDS.filter(([, re]) => new RegExp(`^${re}$`, 'i').test(word.trim())).map(([k]) => k);

const re = (s) => new Opened(`^(?:${s})$`, 'i');
const BARE = re(`(?:${RID.replace('|forget', '')}) ${IT}|(?:it|that)(?:'s| is) still (?:there|saved|in there|on there)(?:[,.;]? (?:please )?${RID} ${IT})?|${RID}d?(?: ${IT})?,? (?:and |but )?not (?:to )?(?:saved?|keep|kept|store|remember)(?: ${IT})?|(?:but )?you (?:didn't|did not|haven't|have not|still haven't|still didn't|never) (?:really |actually )?(?:deleted?|removed?|erased?|got rid of|get rid of) ${IT}|why is (?:it|that) still (?:there|saved|in there|here)|i (?:want|need) (?:it|that) (?:gone|deleted|removed)`);
const LAST = re(`${RID} (?:what|whatever|everything|all(?: that)?|(?:the |that )?(?:last |latest |only )?(?:thing|one|stuff)) ${YOU}|${RID} the (?:last|latest) (?:thing|one)? ?${YOU}|un-?save (?:it|that|this)|(?:${RID}|undo|cancel) (?:the|that|this) (?:last )?save`);
// "You saved that by accident", with or without the wish itself.
const MISTAKE = re(`(?:(?:but|so) )?(?:you|bob)(?:'ve| have)? (?:just |accidentally |mistakenly |wrongly )*(?:saved|kept|stored|remembered|noted|wrote down|recorded) (?:it|that|this|something|the wrong (?:thing|one|file))(?: (?:by (?:accident|mistake)|accidentally|wrongly|without (?:asking|my permission)|when i (?:didn't|did not) (?:want|ask) you to|(?:that|which) i (?:didn't|did not) (?:want|ask for)|that i wanted (?:you to )?(?:deleted?|removed?|gone)|instead of (?:deleting|removing) (?:it|that)))?(?:[,.;]*(?: (?:and|so|now|please|can you|could you))* ${RID} ${IT})?|i (?:didn't|did not|never) (?:want|ask(?:ed)?|tell|told|mean(?:t)?)(?: for)?(?: you)? (?:to )?(?:save|keep|store|remember|note|saving|have) (?:it|that|this)(?: saved)?(?:[,.;]*(?: (?:and|so|now|please|can you|could you))* ${RID} ${IT})?|i (?:didn't|did not) want (?:it|that|this) (?:saved|kept|stored)(?:[,.;]*(?: (?:and|so|now|please))* ${RID} ${IT})?|(?:you )?(?:shouldn't|should not|weren't supposed to|were not supposed to|weren't meant to) (?:have )?(?:saved?|keep|kept|stored?|remember(?:ed)?) (?:it|that|this)(?:[,.;]*(?: (?:and|so|now|please))* ${RID} ${IT})?`);
const PLAINLY = /^(?:(?:but|so) )?(?:you|bob)(?:'ve| have)? (?:saved|kept|stored|remembered|noted|wrote down|recorded) (?:it|that|this|something)$/i; // that alone is no wish
const KEEPS = /\b(?:sav|kept|keep|stor|remember|noted|recorded|memori)/i; // "what you just wrote" may as well be in their document
const DONT = re("(?:do not|don't|never|stop) (?:save|saving|keep|keeping|store|storing|remember|remembering) (?:it|that|this|that one)");
const NAMED = new RegExp(`^${RID} (?:the|that|this|my|your|those|these)(?: (?:last|latest|wrong|new|whole|saved))? (${NOUN})(?: (?:${YOU}|(?:that )?(?:just )?(?:got |was )?(?:saved|made|created)${WRONG}|you have))?$`, 'i');
const ABOUT = new RegExp(`^${RID} (?:(?:what|whatever|everything|all|anything|the (?:things?|stuff|info(?:rmation)?|facts?|memor(?:y|ies)|notes?)|that (?:fact|memory|note)) (?:(?:that )?(?:you|bob)(?:'ve| have)? (?:just )?(?:saved|kept|stored|remember(?:ed)?|know|noted|wrote down|have)(?: down)? )?(?:about|on|regarding)|the (?:fact|memory) that) (.+?)(?: (?:from|in) your memory)?$|^(?:remove|delete|erase|take|clear) (.+?) (?:from|out of|off) your memory$`, 'i');

/** Two sentences may be one: "I didn't want that. Delete it." */
const tidy = remembered((text) => {
  let t = String(text || '').replace(/[‘’]/g, "'").replace(/["“”]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, ''), was;
  do {
    was = t;
    t = t.replace(POLITE, '').replace(TAIL, '').trim();
  } while (t !== was);
  return t;
});

/**
 * @returns null or { how, kinds?, about? }
 *   how 'bare'   "delete it": only straight after something was saved
 *       'last'   the last thing that was saved, whatever it is
 *       'dont'   "don't save that"
 *       'kind'   the last one of these kinds; sure: that Bob saved it is said as well
 *       'about'  facts by what they are about
 */
const understand = understood((text) => {
  const t = tidy(text);
  if (!t || t.length > 180) return null;
  if (LAST.test(t) || (MISTAKE.test(t) && !PLAINLY.test(t))) return { how: 'last', kept: KEEPS.test(t) };
  if (BARE.test(t)) return { how: 'bare' };
  if (DONT.test(t) || DONT.test(text.trim().replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, ''))) return { how: 'dont' };
  const m = NAMED.exec(t);
  if (m) return { how: 'kind', kinds: kindsOf(m[1]), sure: new RegExp(` ${YOU}$| (?:saved|made|created)${WRONG}$`, 'i').test(t) };
  const about = ABOUT.exec(t) || (/ your memory\W*$/i.test(text) && ABOUT.exec(`${t} from your memory`));
  if (/^(?:me|us|it|that|this|them|myself|everything)$/i.test((about?.[1] || about?.[2] || '').trim())) return null; // all of it: that is for the memory itself
  return about ? { how: 'about', about: (about[1] || about[2]).trim() } : null;
});

module.exports = { understand };
