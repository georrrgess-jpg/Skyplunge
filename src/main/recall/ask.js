'use strict';
// How people speak of something that Bob did before or has begun: "carry on with the budget from yesterday", "do the
// same as last time but for March", "did you ever finish that comparison", "that file you made on Tuesday". Reads the
// words only. Which task is meant, and whether there is one at all, is found in match.js.
const { Opened } = require('../opening');
const { dayOf } = require('../connect/days');
const { clues } = require('../library/clues');

const LEAD = /^(?:(?:hey|hi|yo|um+|uh+|er+|wait|hold on|quick question|by the way|btw|sorry|lol|ok(?:ay)?|alright|right|so|and|well|now|oh|please|bob|actually|hmm+|then|just|also|good morning|morning|can you|could you|would you|will you|can we|could we|let'?s|let us|i want you to|i need you to|i'd like you to|go ahead and|quickly|tell me|remind me(?= (?:what|where|how|when|why|whether|if)\b))[,.! ]+)+/i;
const TAIL = /(?:[, ]+(?:please|bob|for me|thanks|thank you|now|right now|then|will you|would you|can you|do that now))+$/i;
const YOU = "(?:you|we)(?:'ve| have| had)?(?: just| already)?";
const MADE = '(?:made|make|filled (?:in|out)|wrote|write|written|did|done|do|saved?|created?|put together|drew|drawn|prepared|built|set up|started|began|were (?:making|writing|doing|working on))';
const SINCE = `(?:,? (?:(?:from )?where (?:you|we) (?:left off|were|stopped|had stopped|got to)|from there|that ${YOU} (?:started|began|left (?:open|unfinished|off))|(?:some|a bit|a little) (?:more|further)|further|again|now|(?:at|from) (?:page|step|part|row|line|chapter|number) \\w+))*`;
const REF = '(.+?)';

const flat = (text) => String(text).replace(/[‘’]/g, "'").replace(/[“”"]/g, '').replace(/\s+/g, ' ').trim().replace(/[.!?…\s]+$/, '');
const re = (s) => new Opened(`^(?:${s})$`, 'i');

// `strong` ones say by themselves that something has begun already; "finish the video" may be about anything.
const ON = [
  [re(`(?:carry on|continue|go on|keep going|keep on|proceed|get on|pick up|resume|take up)(?: (?:with|on|at|working on))? (?:what|where|the (?:thing|one|job|task)(?: that)?) (?:you|we)(?:'d| had|'ve| have)?(?: were)? ?(?:doing|started|began|begun|left off|stopped|working on|making|writing)?(?: (?:with|on|for|at))? ?(.*?)${SINCE}`), true],
  [re(`(?:carry on|go on|continue|keep going|pick up|resume)(?: from)? where (?:you|we)(?:'d| had|'ve| have)? (?:left off|stopped|were) (?:with|on|at|in) ${REF}`), true],
  [re(`(?:i(?:'d like| want| need|'d love) to )?(?:carry on|go on|keep going|get on|proceed|press on|move on|continue) (?:with|on) ${REF}${SINCE}`), true],
  [re(`(?:carry on|go on|keep on|keep|continue|resume) ((?:\\w+ing) .+?)${SINCE}`), true],
  [re(`(?:continue|resume|keep working on) ${REF}${SINCE}`), true],
  // One picks up a phone as well, so it takes a word more.
  [re(`(?:pick|take) ${REF} (?:back )?up(?: again)?${SINCE}`), false],
  [re(`(?:pick|take) up (?:with |on |work on )?${REF},? (?:(?:from )?where (?:you|we) (?:left off|were|stopped)|from there|again)`), true],
  [re(`${REF} (?:isn't|is not|wasn't|aren't|is only half|is still not) (?:quite |yet )?(?:finished|done|complete[d]?|ready)(?: yet)?[,;.:]? (?:so |please |and |then )*(?:carry on|go on|continue|keep going|finish)(?: with)? (?:it|that|them)`), true],
  [re(`(?:get|have) (?:the )?(?:rest|remainder) of ${REF} (?:done|finished|\\w+ed)`), true],
  [re(`(?:(?:get|go|come|going) )?back to (?:work on |working on )?${REF}${SINCE}`), true],
  [re(`(?:you|we)(?: still)? (?:never|didn't|did not|haven't|have not) (?:finish(?:ed)?|complete[d]?|done?|get to the end of) ${REF}(?:,? (?:so )?(?:please )?(?:do|finish|complete) (?:that|it))?`), true],
  [re(`(?:you|we) (?:still )?(?:have|need|had|wanted) to finish ${REF}`), true],
  [re(`get (?:going|on|moving|back) (?:with|on|to|at) ${REF}${SINCE}`), true],
  [re(`(?:do|finish|complete) the (?:last|missing|open|remaining|other) (?:\\w+ )?(?:parts?|steps?|bits?|things?|ones?) (?:of|in|on|for|with|from) ${REF}`), true],
  [re(`get ${REF} (?:finished|done|completed|over with)`), false],
  [re(`work (?:on )?${REF} (?:some more|a bit more|more|further|again)`), true],
  [re(`(?:do|finish|complete) (?:the )?(?:rest|remainder|remaining part|open parts?|missing parts?) (?:of|in|on|for|with) ${REF}`), true],
  [re(`(?:finish|complete|finish off|finish up|wrap up|get done with) ${REF}${SINCE}`), false],
  [re(`try ${REF} (?:again|once more|one more time)`), false],
];

const LAST_TIME = '(?:the )?(?:last|previous|other) (?:time|day|week|month|one)|before|yesterday|last (?:\\w+day)|(?:on )?\\w+day|earlier|(?:this|last) (?:morning|afternoon|evening|night|week|month)';
const AGAIN = [
  re(`(?:do |make |write |run |get |order |send |use |take )?(?:exactly )?(?:the )?same(?: thing| again)? (?:as|like|that ${YOU} did|${YOU} did)(?: (?:for|with|in|on))? ${REF}`),
  re(`(?:do|make|write|run|get|order|send|use|take|create|prepare|set up)(?: me)? the same ${REF} (?:as|like) (?:${LAST_TIME}|the one|for|with|you)(?: (.+))?`),
  re(`the same (\\S+(?: \\S+)?) (?:as|like)(?: (?:for|with|the one for))? ${REF}`),
  re(`(?:do|make|write|run|create|prepare|set up|draw|build|get)(?: me)? (?:another|one more|a new|a second|a|an) ${REF} (?:just |exactly )?(?:like|as) (?:(?:the|that) (?:one|last one|other one)|what|the)(?: (?:${YOU} (?:made|did|wrote|had))?(?: ?(?:for|about|on|with|of|from))?)? ?(.*)`),
  re(`(${'.+?'}),? (?:in )?the same way (?:as|like)(?: (?:with|for|the one for|you did(?: (?:with|for))?))? ${REF}`),
  re(`(?:do |make |write |run )?(?:the )?same ([\\w-]+(?: [\\w-]+)?) (?:as|like)(?: (?:for|with|the one for))? ${REF}`),
  re(`(?:do|make|write|run|create|prepare|set up|draw|build|get)(?: me)? the same ${REF}(?: again)?`),
  re(`(?:repeat|redo|re-do|re-run|rerun) ${REF}(?: again)?`),
  re(`(?:do|run|make|write) (?:that|this|the) (?:thing|job|task|one) (?:with|for|on|about) ${REF}(?: again| once more)`),
  re(`${REF} (?:again|once more|one more time)(?:,? (?:just )?(?:like|as|the way) (?:${YOU} did )?(?:${LAST_TIME}|the last time))?`),
  re(`${REF},? (?:just |exactly )?(?:like|as|the way) (?:${YOU} did )?(?:the )?last time`),
];

const DO = '(?:finish(?:ed)?|complete[d]?|do|done|make|made|manage[d]?|get (?:done|finished|through|to the end)(?: with)?|got(?:ten)? (?:done|finished|through)(?: with)?|end up (?:finishing|doing))';
const STATIVE = /^(?:know|knew|known|sleep|slept|see|seen|saw|hear|heard|like|mean|say|said|understand|understood|think|thought|want|remember|notice|noticed|miss|ever|love|need|have|had|feel|enjoy|believe|try|tried|learn|learned|learnt|get|got|just)\b/i;
// "You never finished the flights, did you?" asks, and wants nothing done yet.
const TAG = /,? (?:did|didn't|have|haven't|were|weren't|is|isn't|are|aren't|was|wasn't) (?:you|we|it|that|they)$|,? right$/i;
const THING = '(?:thing|job|task|one|stuff|work)s?';
const ABOUT = [
  ['where', re(`(?:remember|you know|do you (?:remember|know)) (?:that|the|my) ${REF}(?: (?:that |which )?${YOU} ${MADE})(?: (.+?))?,? (?:and )?where(?:'s| is| did| are) (?:it|that|they|them|you (?:put|save) (?:it|that|them))(?: at| now)?`)],
  ['what', re(`what (?:was|were|is) (?:that|the|those) ${THING} (?:that )?(?:i|we) (?:asked|told|wanted|had|got|gave) you (?:to )?(?:do|for|about|work on|look at)? ?${REF}`)],
  ['what', re(`(?:what|how) (?:happened|went|did it go|did you do|became) (?:to|with|of|on|about) (?:that|the|those) ${THING} ${REF}`)],
  ['left', re(`what(?:'s| is| was)?(?: still| there)? ?(?:left|open|missing|to do|to be done|outstanding|unfinished)(?: to do| to be done| open)? (?:for|on|with|about|of|in) ${REF}`)],
  ['left', re(`(?:how much|how many(?: \\S+)?|what) (?:is|are|do ${YOU}|do you|have you)(?: still)? (?:left|open|missing|have left|to do) (?:for|on|with|of|in) ${REF}`)],
  ['left', re(`what(?: do| does)?(?: you| we)? still (?:has|have|need)(?:s)? to (?:do|be done) (?:for|on|with|about) ${REF}`)],
  ['left', re(`how much (?:of ${REF}) (?:is|are|have you|did you) (?:still )?(?:\\w+ )?(?:left|open|missing|done|finished|\\w+ed)`)],
  ['left', re(`how many ${REF} (?:are|is) (?:still )?(?:left|open|missing|to go)(?: to do)?`)],
  ['far', re(`how far (?:did (?:you|we) (?:get|come)|have (?:you|we) (?:got|gotten|come)|are (?:you|we)|along (?:are (?:you|we)|is)|were you|has)(?: along)?(?: (?:with|on|in|into|through))? ${REF}(?: (?:coming )?along| got| come)?`)],
  ['far', re(`how far is ${REF} (?:(?:coming )?along|done|finished|by now)`)], // and never how far away it is
  ['far', re(`(?:what(?:'s| is)|give me|tell me) the (?:status|state|progress|latest)(?: (?:of|on|with|for))? ${REF}`)],
  ['far', re(`how(?:'s| is| are|'re) ${REF} (?:going|coming(?: along| on)?|getting on|progressing|looking)(?: so far)?`)],
  ['far', re(`(?:where (?:were|are) (?:we|you)|where did (?:we|you) (?:stop|leave off|get to)) (?:with|on|in|at) ${REF}`)],
  ['why', re(`why (?:did you|have you|didn't you|did you not|haven't you|couldn't you|was|wasn't|is|isn't)(?: \\w+ing)? ?(?:stop(?:ped)?|not )?(?:finish(?:ed)?|stop(?:ped)?|give up|abort(?:ed)?|break off|fail(?:ed)?|complete[d]?)? ?(?:with|on|at)? ?${REF}(?: (?:not )?(?:finished|done|unfinished|cut off))?`)],
  ['why', re(`why did ${REF} (?:fail|stop|not work(?: out)?|break off|go wrong)`), true],
  ['what', re('(?:which|what) (.+?) did you (?:say|recommend|find|pick|choose|suggest|end up with)(?: (.+))?'), true],
  ['what', re(`what did ${REF} (?:say|show|find|conclude|come to|turn up)`)],
  ['what', re(`what (?:was|were|is|are) the (?:results?|outcome|answer|finding|findings|upshot) (?:of|from|for) ${REF}`)],
  ['what', re('(?:which|what|who|how (?:much|many|long)) (.+?) (?:when|that) you (.+)'), true],
  ['what', re(`what (?:happened (?:to|with)|became of|came of|came out of|did you (?:find out|find|come up with|learn) (?:about|on|for|in)) ${REF}`)],
  ['changed', re(`what (?:all )?(?:did|have) you (?:change[d]?|do|done|edit(?:ed)?|add(?:ed)?|write|written|put) (?:in|to|on|with|for|about) ${REF}`)],
  ['where', re(`where (?:did|have) (?:you|we) (?:saved?|put|kept|keep|stored?|left|leave|written?|wrote) ${REF}`)],
  ['where', re(`where(?:'s| is| are) ${REF}(?: (?:that |which )?${YOU} ${MADE})(?: (.+))?`)],
  ['when', re(`when (?:did|have) (?:you|we) (.+)`)],
  ['done', re(`(?:did|have|haven't|hadn't|didn't) (?:you|we) (?:(?:ever|already|actually|really|even|still|not|now) )*${DO} ${REF}(?: (?:yet|already|by now|in the end|after all))?`)],
  ['done', re(`(?:is|are|was|were|isn't|wasn't) ${REF} (?:(?:all|already|actually|ever|now) )?(?:done|finished|ready|complete[d]?|over|sent|saved|through)(?: (?:yet|already|by now|now))?`)],
  ['done', re('(?:is|are|was|were) (.+? \\w+ed) (?:yet|already|by now)'), true],
  ['done', re(`(?:did|has|have) ${REF} (?:go out|gone out|go through|been sent|get sent|get done|been done|get finished)(?: (.+?))?(?: (?:yet|already))?`)],
  ['done', re(`(?:weren't|wasn't|were|aren't|didn't|hadn't) (?:you|we) (?:(?:already|still) )?(?:going to|supposed to|meant to|want to|to|doing|working on) ${REF}`)],
  ['many', re(`how many (?:of )?(.+?) (?:have you|did you) (.+?)(?: (?:so far|yet|already|by now))?`)],
  ['done', re(`(?:did|have|haven't|didn't) you (?:(?:ever|already|actually|really|even|still|not|now) )*(.+?)(?: (?:yet|already|by now|in the end|after all))?`), true],
];

const SHOW = '(?:open|show(?: me)?|bring up|pull up|find(?: me)?|give me|get(?: me)?|let me see|i(?:\'d like to| want to| need to) see|(?:can|could|may) i (?:see|have)|go to)(?: up)?';
const OPEN = [
  re(`${SHOW} ${REF}(?: (?:that |which )?${YOU} ${MADE})(?: (.+))?`),
  re(`((?:that|the) (?:file|document|sheet|spreadsheet|letter|list|table|picture|poster|presentation|report)) (?:that |which )?${YOU} ${MADE}(?: (.+))?`),
];

const WHERE_WERE_WE = re("(?:where were (?:we|you)|where did (?:we|you) (?:stop|leave off)|what were (?:we|you) (?:doing|working on|up to|at)(?: (?:before|last|earlier|last time|when i left|yesterday))?|what was (?:the last thing )?(?:you|we) were (?:doing|working on)|what did (?:we|you) (?:do|work on|make) last|(?:show|tell)(?: me)? (?:what (?:we|you) (?:did|made|were (?:doing|working on)) last|the last thing (?:we|you) (?:did|made|were doing)))(?: again| time| for me)*");
const UNFINISHED = re("(?:what|which)(?: (?:things?|jobs?|tasks?|stuff|ones?))?(?: of (?:my|your|the|our) (?:things|jobs|tasks|stuff))? (?:is|are|do you|have you)(?: got| have)?(?: still)? (?:unfinished|not (?:done|finished)|open|half (?:done|finished)|left to do)(?: yet)?|what(?:'s| is)(?: still| left)* on your (?:plate|list|desk)|what do you still have(?: left)? to do(?: for me)?|(?:is there )?any ?thing (?:else )?(?:left|you (?:still )?(?:have|need) to finish)|(?:is|was|are) (?:there )?(?:any ?thing|something|any (?:jobs?|tasks?|work))(?: of yours)? (?:still )?(?:unfinished|left (?:unfinished|half done)|half (?:done|finished))|what (?:did|have) you (?:left?|leave|not finish(?:ed)?|leave)(?: (?:unfinished|open|half done|half finished))?|what(?:'s| is| are)(?: still)? (?:unfinished|half (?:done|finished))|(?:what|which) (?:jobs?|tasks?|things)? ?(?:are|is|did you)(?: still| leave| left)* (?:unfinished|half (?:done|finished))|(?:show me |do you have |list )(?:your |any |all |the )?(?:unfinished|half finished) (?:jobs?|tasks?|work|things)|what haven't you finished(?: yet)?|what (?:have|did) you not finish(?:ed)?(?: yet)?");
const DID = re(`(?:but |no,? |wait,? )*(?:(?:you|we)(?:'ve| have)?(?: already)? (?:did|done) (?:that|this|it)(?: (?:already|before|(?:the day before )?yesterday|last (?:week|time|night|month|\\w+day)|(?:on )?\\w+day|earlier(?: today)?|this morning|a (?:while|few days) ago))*|(?:that|this|it)(?:'s| is| was) (?:already|all) (?:done|finished)|(?:didn't|haven't) (?:you|we)(?: already)? (?:do|done) (?:that|this|it)(?: (?:already|before|yesterday|last (?:week|time)))*)`);
const IT = { where: re('where (?:did you (?:save|put|store|leave) (?:it|that|this|them|the file)|(?:is|did) (?:it|that) (?:saved|go|end up))'), left: re("what(?:'s| is)(?: still)? (?:left|open|missing)(?:(?: to do)? (?:of|on|with|for|in) (?:it|that|this))?|how (?:much|many)(?: of it)? (?:is|are) (?:still )?(?:left|open|missing)|how far did you get(?: with (?:it|that))?"), changed: re('what (?:exactly )?(?:did|have) you change[d]? (?:in|on|about) (?:it|that|there)'), done: re('did you (?:ever |actually )?(?:finish|complete|get done with) (?:it|that|this)|is (?:it|that) (?:done|finished|ready)') };
const OTHER = re("(?:no,? |i (?:mean|meant) )*(?:the other(?: one)?|not (?:that|this)(?: one)?|(?:that|this)(?:'s| is) not the one)(?:,? the other(?: one)?)?");
// Left in it is money, room or time, and the place one goes back to is where one was.
const MATTER = /\b(?:left|open|missing) (?:in|of|on) (?:my|the|our|this) (?:\w+ )?(?:budget|account|balance|money|battery|disk|drive|wallet|card|credit|allowance|bottle|fridge|page|book|video|film|movie|song|year|month|week|day|game|match|half|season)$/i;
const PLACE = /^(?:go |come |get )?back to (?:(?:the|my|that|a) )?(?:(?:last|previous|first|next|other|main|home|start|top|same) )*(?:page|slide|tab|screen|window|top|start|beginning|end|home|menu|song|track|chapter|step|line|folder|site|website|desktop|sleep|bed|bob|normal|english)s?$/i;
const CHANGE = /(?:,| )\s*(?:but|only|except|just)(?: (?:this time|now|please|do it|make it|with|that it))*(?= )\s+(.+)$|,? (?:this time|instead)(?: (?:for|with|about|in|on))? (.+)$/i;
const FORGET = re("(?:forget|drop|delete|remove|clear|take) (?:about )?(?:the |that |your )?(?:unfinished |earlier |old |half finished )?(?:job|task|work|thing) (?:about |with |for |on |of |called )?(.+?)(?: (?:from|off|out of) (?:your |the )?(?:history|list|memory))?");

const ON_NEVER = re(`(?:so )?(?:you|we)(?: still)? (?:never|didn't|did not|haven't|have not)(?: actually| ever| even)? (?:finish(?:ed)?|complete[d]?|done?|do|get to|got to|get around to|got around to|sent|send|made|make) ${REF}`);
const HAVE = re(`(?:but |so )?(?:you|we)(?:'ve| have)? (?:already )?(?:did|done|finished|made|wrote|written|sent|completed) ${REF}(?: already| before)?`);
// "Forget about the flights, I don't need them any more": it stays in the history, and is not brought up again.
const DROP = [
  re(`(?:just )?(?:forget|never ?mind|drop|skip|leave|cancel|scrap|stop)(?: about| with)? ${REF}[,.;]? (?:(?:because|cause|cuz|since|as) )?(?:i|we) (?:don't|do not|won't|no longer) (?:need|want)(?: (?:it|that|them|'?em|those|this))?(?: (?:anymore|any more|now|any longer))*`),
  re(`(?:i|we) (?:don't|do not|no longer) (?:need|want) ${REF} (?:anymore|any more|any longer)`),
  re(`(?:just )?(?:forget about|never ?mind about|don't bother with|you (?:don't have|don't need) to finish) ${REF}`),
];

/** When it was, as they say it. @returns { text: the rest, when: { from, to } or null, last } */
function whenOf(text, now) {
  const at = (days, h = 0) => new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate() + days, h).getTime();
  const spans = [[/\b(?:from |on )?the day before yesterday\b/i, [at(-2), at(-1)]], [/\b(?:from |earlier )?this morning\b/i, [at(0), at(0, 13)]], [/\b(?:from |earlier )?this afternoon\b/i, [at(0, 12), at(0, 18)]], [/\b(?:from )?last night\b/i, [at(-1, 17), at(0, 5)]], [/\b(?:from )?yesterday (?:morning|afternoon|evening)\b/i, [at(-1), at(0)]], [/\b(?:from )?(?:a|one) week ago\b/i, [at(-9), at(-5)]]];
  for (const [w, [from, to]] of spans) if (w.test(text)) return { text: text.replace(w, ' ').replace(/\s+/g, ' ').trim(), when: { from, to }, last: false };
  const last = /\b(?:(?:like|as|from) )?(?:the )?last time\b|\b(?:from |like )?before$|\bearlier$/i, found = clues(text, now);
  // A month may just as well be what it was for: "the report for March".
  if (found.when && !found.when.kept) {
    const said = text.toLowerCase(), left = new Set(found.text.toLowerCase().split(/\s+/));
    const gone = said.split(/\s+/).filter((w) => !left.has(w) && !/^(?:from|on|the|last|this|yesterday|today|week|month|ago|days?|other|earlier|lately|recently|just|now|in|of|\w+day(?:'s)?|a|few|couple|two|three|four|five|six|\d+|weekend|weeks|past|previous|morning|afternoon|evening|night)$/.test(w));
    return { text: `${found.text} ${gone.join(' ')}`.replace(last, ' ').replace(/\s+/g, ' ').trim(), when: { from: found.when.from, to: found.when.to }, last: last.test(text) };
  }
  return { text: text.replace(last, ' ').replace(/\s+/g, ' ').trim(), when: null, last: last.test(text) };
}

/**
 * @returns null when the words are not about anything earlier, or
 *   { how: 'on' | 'again' | 'about' | 'open' | 'where were we' | 'unfinished' | 'did' | 'it' | 'other' | 'forget',
 *     ask: 'left' | 'far' | 'why' | 'what' | 'changed' | 'where' | 'when' | 'done' | 'many', ref: the words for the task, change, when, last, strong }
 */
function asked(text, now = Date.now()) {
  let t = flat(text), was;
  if (!t || t.length > 200) return null;
  do {
    was = t;
    t = t.replace(LEAD, '').replace(TAIL, '').trim();
  } while (t !== was);
  if (WHERE_WERE_WE.test(t)) return { how: 'where were we' };
  if (UNFINISHED.test(t)) return { how: 'unfinished' };
  if (DID.test(t)) return { how: 'did', ...whenOf(t, now) };
  for (const [ask, one] of Object.entries(IT)) if (one.test(t)) return { how: 'it', ask };
  if (OTHER.test(t)) return { how: 'other' };
  if (MATTER.test(t) || PLACE.test(t)) return null;
  // "Pick up where you left off", with no word for what it was
  if (/^(?:carry on|continue|go on|keep going|pick (?:it |that |things )?(?:back )?up|resume|start(?: again)?)(?: again)?(?: from)? where (?:you|we)(?:'d| had|'ve| have)? (?:left (?:off|it)|stopped|were)$/i.test(t)) return { how: 'left off' };
  const tag = TAG.exec(t), never = tag && ON_NEVER.exec(t.slice(0, tag.index));
  const give = (how, ref, more = {}) => {
    const { text: rest, when, last } = whenOf(ref || '', now);
    if (/^(?:this|these|here)\b/i.test(rest)) return null; // that is in front of them
    return { how, ref: rest, when, last, ...more };
  };
  const had = tag && HAVE.exec(t.slice(0, tag.index));
  if (never || had) return give('about', (never || had)[1], { ask: 'done' });
  for (const [ask, one, loose] of ABOUT) {
    const m = one.exec(t);
    if (!m) continue;
    if (ask === 'done' && STATIVE.test(m[1]) && !/^(?:look|looked|try|tried) (?:for|to)\b/i.test(m[1])) return null;
    // "What happened to Anna?" is about her and not about the present for her.
    if (ask === 'what' && /^\p{Lu}[\p{L}-]*(?: \p{Lu}[\p{L}-]*)?$/u.test(m[1])) return null;
    return give('about', m.slice(1).filter(Boolean).join(' '), { ask, loose: !!loose });
  }
  for (const one of OPEN) {
    const m = one.exec(t);
    if (m) return give('open', m.slice(1).filter(Boolean).join(' '), { file: /\b(?:file|document)\b/i.test(m[1]) });
  }
  const drop = DROP.map((q) => q.exec(t)?.[1]).find(Boolean);
  if (drop) return give('leave', drop);
  const forget = FORGET.exec(t);
  if (forget && /\b(?:unfinished|earlier|old|half finished|history)\b/i.test(t)) return give('forget', forget[1]);
  for (const [one, strong] of ON) {
    const m = strong && one.exec(t);
    if (m) return give('on', m.slice(1).filter(Boolean).join(' '), { strong });
  }
  const split = CHANGE.exec(t), change = split ? (split[1] || split[2]).trim() : '', base = split ? t.slice(0, split.index).trim() : t;
  for (const one of AGAIN) {
    const m = one.exec(base);
    if (!m || /^(?:try|say|tell|open|go|play|show|look|it|that|this|do (?:it|that|this)(?! \w+ (?!as|like|with|for|when|in|on|at|to)\w))\b(?: me)?/i.test(m[1]) || /^(?:you|we|i)$/i.test(m[1])) continue;
    return give('again', m.slice(1).filter(Boolean).join(' '), { change });
  }
  for (const [one, strong] of ON) {
    const m = one.exec(t);
    if (m) return give('on', m.slice(1).filter(Boolean).join(' '), { strong });
  }
  return null;
}

module.exports = { asked, whenOf, flat };
