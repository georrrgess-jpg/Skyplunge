'use strict';
// What somebody says while Bob is at work, sorted by the words alone: a question that is answered beside the job, more of
// the same job, a correction, another job, a break, or nothing for him. Only what is plain is decided here. For the rest
// during.js puts one small request, which costs a fraction of tearing the running step apart.
const { understood } = require('../later');
const { ORDER } = require('../jobs');
const { chatter } = require('../chatter');
const { plan, isUnfinished } = require('../local');
const { telling } = require('../goal');
const { linear } = require('../linear');

const straight = (t) => String(t).trim().replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const LEAD = /^(?:(?:(?:oh )?(?:yeah|yep|yes)(?=[\s,]+(?:and|also|so|plus|add|can|could|make)\b)|(?:oh |and )?(?:one|another|(?:one )?last)(?: more)? thing|lol|dude|hey|hi|oh|ah|uh+|um+|er+m?|hm+|while (?:you're|you are|we're) at it|so|well|okay|ok|alright|all right|and|but|plus|bob|please|sorry|by the way|btw|(?:a |one |just a )?quick (?:question|one)|(?:one|another|just one)(?: more)? question|question|just|real quick|quickly|actually|wait|hang on|hold on|(?:one|just a) (?:sec(?:ond)?|moment|minute)|(?:listen|look)(?=[,.!:])|no(?= (?:wait|sorry|actually)))[\s,.:!–—-]+)+/i;
const TAIL = /(?:[\s,]+(?:please|bob|thanks|thank you|for me|while you're at it|if you can|real quick|though|dude|man|bro|buddy|mate))+$/i;
/** @returns { t: the sentence without what is wrapped around it, lead: that, asks: it ends in a question mark } */
const bare = understood((text) => {
  const s = straight(text), asks = /\?["\s]*$/.test(s), whole = s.replace(/[.!?…\s]+$/, ''), lead = LEAD.exec(`${whole} `)?.[0] || '';
  return { t: whole.slice(lead.length).replace(TAIL, '').trim(), lead: lead.trim().toLowerCase(), asks, whole };
});

const MOMENT = '(?:sec(?:ond)?|moment|minute|min|bit|tick|while)';
const PAUSE = new RegExp(`^(?:please )?(?:(?:can|could) you )?(?:pause(?: (?:it|that|this|there|here|the (?:job|task|work)|what you're doing))?(?: (?:for )?(?:a|one|just a) ${MOMENT})?|wait|(?:just )?wait (?:up|there|here|(?:for )?(?:me|a ${MOMENT}|one ${MOMENT}|just a ${MOMENT}))|hang on|(?:hang|hold) on (?:for )?(?:a|one|just a) ${MOMENT}|(?:one|just a|just one) ${MOMENT}|give me (?:a|one|just a) ${MOMENT}|take a break|hold it (?:there|for a ${MOMENT}))$`, 'i');
const ON = /^(?:you can |now )?(?:go on|go ahead|carry on|continue|keep going|keep at it|resume|un-?pause|proceed|on you go|back to (?:it|work))(?: (?:now|then|with (?:it|that|the (?:job|task)|what you were doing)))?$/i;
const READY = /^(?:(?:i'm|im|i am) (?:done|ready|back|finished|in|signed in|logged in)(?: now)?|(?:i've |i have )?(?:signed|logged) in(?: now)?|(?:it's |that's )?(?:done|ready))$/i;
const FAST = /^(?:(?:can|could) you )?(?:(?:go |be |work |do (?:it|that) )?(?:a (?:bit|little) )?(?:faster|quicker)|hurry(?: up)?|speed (?:it )?up|be quick|make it quick|quickly|i'm in a (?:hurry|rush)|we're in a (?:hurry|rush)|step on it|chop chop)$/i;
const SLOW = /^(?:(?:can|could) you )?(?:(?:go |work |do (?:it|that) )?(?:a (?:bit|little) )?slower|slow (?:it )?down|take your time|(?:there's )?no (?:hurry|rush))$/i;
const NOD = linear(/^(?:(?:(?:(?:thanks|thank you)(?:[\s,]+(?:so much|a lot|buddy|man|bro|bob|dude|mate))*[\s,]+|(?:nice|great|good|awesome),? )?(?:you(?:'re| are) (?:doing (?:great|good|amazing|awesome|a (?:great|good) job)|the best|awesome|great|a lifesaver|amazing))|yes|yeah|yea|yep|yup|okay|ok|k|sure|right|cool|nice(?: one)?|great|good|perfect|awesome|excellent|brilliant|lovely|fantastic|thanks|thank you|thanks a lot|wow|whoa|m+-?hm+|mm+|uh-?huh|aha|i see|got it|gotcha|fine|exactly|correct|(?:that |it |this )?looks (?:good|great|nice|right|perfect|amazing)|(?:that|it)'s (?:good|great|nice|right|fine|perfect|it|okay|ok|cool|amazing)|well done|good (?:job|work|boy)|nice work|(?:i )?(?:love|like) (?:it|that)|ha+(?:ha+)*|lol|interesting|keep it up|of course|absolutely|so far so good|don't worry(?: about (?:it|that|me))?|no worries|(?:no (?:worries|problem|rush|hurry|pressure)|it's fine|all good)[\s,]+take your time|sweet|dope|bet|word|sick)[\s,.!]*)+$/i);
const NO = /^(?:(?:no+|nope|nah|oops|whoops)[\s,.!]*)+$|^(?:(?:no+|nope)[\s,.!]+)?(?:not (?:that|this|like (?:that|this)|(?:that|this) one|there)|(?:that's|that is|this is|it's) (?:wrong|not (?:right|it|what i (?:meant|wanted|asked for)|the (?:right )?one))|wrong(?: one)?|you're doing it wrong|that's a mistake)$/i;

const SWAP = /^(?:(?:no|nah)[\s,]+)?(?:forget|never ?mind|leave|drop|scrap|cancel|stop|abandon) (?:(?:about )?(?:that|it|this|all (?:of )?that|everything)|(?:the|this|that) (?:job|task|whole thing)|what you're doing)?[\s,.;:–—-]*(?:(?:and|then|instead|now|just|please|i want you to|i'd rather you|can you|could you)[\s,]+)*(.{4,})$/i;

// --- questions ---------------------------------------------------------------------------------------
const ASKS = /^(?:what|what's|whats|who|who's|whose|where|where's|when|when's|why|how|how's|which|is|are|was|were|does|do (?:you|i|we|they|these|those|most|any|people|[a-z]+s)|did|has|have|had|am|isn't|aren't|doesn't|don't you|didn't|haven't|hasn't|wasn't|will (?!you\b)|would (?!you\b)|should|can (?!you\b)|could (?!you\b)|may i|any (?:idea|luck|news)|remind me (?:what|who|when|where|how|why)|tell me|explain|(?:i )?wonder|(?:do|did) you)\b/i;
const YOU_ASK = /^(?:can|could|would|will) you (?=(?:tell|explain|say|see|hear|remember|read (?:(?:me|that|it) (?:out|aloud)|what)|define|translate)\b)/i;
const YOU_DO = /^(?:(?:can|could|would|will) you|i (?:want|need) you to|i'd like you to|would you mind)\s+(?:please )?/i;
/** Said as a question, and yet it says how he should do it. */
const HINTS = /^(?:what about|how about|why (?:don't|not|didn't) (?:you )?(?:just |try|use|take|do|go|open|put|make|start)|why don't you|(?:shouldn't|couldn't|wouldn't|isn't|aren't|wasn't|don't) (?:you|it|that|this|there|they|we)|should(?:n't)? (?:it|that|this|you) (?:not )?|is(?:n't)? (?:that|this|it) (?:not )?(?:the )?(?:right|wrong|correct)|are you sure|do you (?:want|need) (?:me|my)|do we need|(?:is it|would it be|is there|are there) (?:possible|(?:a|any) (?:way|chance)|better)|can (?:it|that|this|they) (?:also )?(?:be|have|say)|any chance)\b/i;
const HERE = /^(?:what|who|which|where|how)(?:'s| is| are| does| do| did)? (?:that|this|those|these|he|she)\b|\b(?:on|in) (?:my|the|this) (?:screen|page|window|picture|photo|corner|background)\b|\b(?:this|that|these|those|the) (?:[\w-]+ )?(?:page|site|window|error|message|warning|button|icon|pop-?up|box|picture|photo|image|chart|graph|video|song|number|word|sign|symbol|thing|logo|text|paragraph|table|column|tab|link|line|menu|colou?r|font)\b|\b(?:can|do|did) you see\b|^(?:what|who) am i looking at\b|\bwhat does (?:it|that|this) (?:say|mean)\b/i;
const WORK = /\b(?:you|your|yourself|done|finished|ready|left|yet|still|so far|working|the (?:job|task|plan|step|result))\b|^(?:did|does|is|was|has|will) (?:it|that)\b|^(?:why|how|which|where|what) (?:did|is|was|were|are|does|do) (?:it|they)\b/i;
const OURS = /\b(?:my|mine|our|ours|we|us|i|me|he|she|him|her|his|they|them|their|it|its|this|that|these|those|here|there|one|ones)\b/i;

// "How do I boil an egg?" and "are there bears in Norway?" are about nobody and nothing here, whatever their words look like.
const GENERAL = /\b(?:do|can|should|could|would|may) (?:i|we)\b|\b(?:do|did|are|were) they (?:speak|call|say|have|eat|use|play)\b|\b(?:tell|give) me\b|\bi wonder(?:ed)?\b|\b(?:are|is|was|were) there(?! (?:any|a|an|anything|something)\b)|\bits and it's\b/gi;
const JUST = '(?:(?: right| just)? now| at the moment| currently)?';
const STATUS = [
  ['doing', new RegExp(`^(?:what (?:are you|you) (?:doing|up to|working on|on|at)${JUST}|what's (?:going on|happening|up|this about)${JUST}|(?:is )?everything (?:okay|ok|all right|alright|fine|going (?:okay|well))|are you (?:still )?(?:there|working|busy|at it|on it|going|alive|stuck|okay|ok)(?: (?:on|with) (?:it|(?:that|the|my|this|those)(?: [\\w'-]+){0,4}))?${JUST}|(?:do|can) you (?:still )?hear me|where are you(?: at)?${JUST}|which step are you (?:on|at)${JUST}|what step (?:are you|is (?:it|this))(?: (?:on|at))?${JUST}|(?:how's|how is) (?:it|that|everything|the (?:job|task)) (?:going|coming along|looking)(?: so far)?|how are (?:you|things) (?:getting on|doing with (?:it|that)|coming along|going)|how far (?:are you|along are you|have you (?:got|gotten|come)|did you get)(?: (?:with (?:it|that)|yet|now|so far))?|(?:give me |any )?(?:an? )?(?:update|status|progress)(?: (?:please|on (?:it|that)))?|any (?:news|luck|progress)(?: yet)?|is it (?:still )?(?:working|going)(?: (?:well|okay|ok))?)$`, 'i')],
  ['long', /^(?:how (?:much )?long(?:er)?(?: (?:still|now|to go|left|will (?:it|this|that|you) (?:take|be|need)|(?:does|is) (?:it|this|that) (?:going to )?(?:take|left)|(?:do|are) you (?:still )?(?:need|going to (?:need|take|be))|until (?:you're|it's|that's) (?:done|finished|ready)|have you (?:been|got))(?: (?:still|more|longer|left|for (?:it|that)))?)?|how much (?:longer|more time)(?: .{0,30})?|when (?:will|are|is) (?:you|it|that|this)(?: be)?(?: going to be)? (?:done|finished|ready|over)|(?:will|is) (?:it|this|that) (?:going to )?take (?:much )?(?:long|longer)|how much (?:is |do you have )?(?:left|to go))$/i],
  ['ended', /^(?:(?:are|aren't) you (?:nearly |almost |already |about )?(?:done|finished|there|ready)(?: (?:yet|already|with (?:it|that)))*|(?:is|isn't) (?:it|that|this|everything) (?:nearly |almost |already |all )?(?:done|finished|ready|over)(?: yet| already)?|(?:did|have) you (?:finish|finished|do|done)(?: (?:it|that|already|yet))*|(?:done|finished|ready)(?: yet)?)$/i],
  ['left', /^(?:what's (?:left|next|missing|still (?:to do|open|missing))(?: to do)?|what (?:is|do you have|have you got|else is|else do you have|remains)(?: still)?(?: left)?(?: to (?:do|be done))?|what (?:comes|are you doing|will you do|happens|do you do) (?:next|after (?:that|this))|what's the (?:plan|next step)|what(?: are| is) the (?:next|remaining|other) steps?|what are you going to do(?: next| now)?)$/i],
  ['sofar', /^(?:what (?:have you|did you|you) (?:done|do|did|got|gotten|finished|managed|achieved)(?: (?:so far|already|yet|up to now|till now|until now))?|what(?:'s| is| has been) (?:already )?done(?: (?:so far|already))?|what(?:'s| have) (?:you )?(?:got )?so far)$/i],
  ['aim', /^(?:what (?:was|is|were) (?:it |that )?(?:i|the (?:job|task|goal)|your (?:job|task|goal))(?: (?:asked|ask|told|wanted)(?: you)?(?: (?:to do|for|again))*)?(?: again)?|what did i (?:ask|tell|want)(?: you)?(?: (?:to do|for|again))*|what (?:was|is) (?:this|that|it) for(?: again)?|(?:do you|you) (?:still )?(?:remember|know) what (?:i (?:asked|want(?:ed)?|told you)|you(?:'re| are) (?:supposed to do|doing))(?: (?:you )?(?:to do|for))*)$/i],
];
// He tells them anyway: a promise, and nothing to ask a model about.
const TELL_ME = /^(?:please )?(?:tell me|let me know|say so|give me a shout|shout) (?:when|once|as soon as|if) (?:you(?:'re| are)|it(?:'s| is)|that(?:'s| is)|this is|everything(?:'s| is)) (?:all )?(?:done|finished|ready|over|through)(?: with (?:it|that|this))?(?: please)?$/i;
const statusOf = (t) => STATUS.find(([, re]) => re.test(t))?.[0] || '';

// --- more of the same, and other than that ---------------------------------------------------------------
const REMEMBER = /^(?:(?:don't|do not) forget|make sure|be sure|remember)\b/i;
const AGAINST = /^(?:no|not|don't|do not|stop|never|undo|wrong|wait)\b|\bnot (?:the|that|this|in|on|to|from|with|for)\b/i;
const FIX = /\b(?:instead|rather)\b|^(?:i )?(?:meant|mean|said|wanted)\b|^(?:not|don't|do not|no need|skip|leave|without|never|only|stop)\b|\bnot the\b|^(?:it should|it's supposed|it has to|that should|this should|they should|should be)\b|^(?:change|make|use|switch|move|set|replace|swap|undo|redo|go back|correct|fix|turn|call|name|rename|keep|try|take|pick|choose|select|click|press|hit|tap|scroll|type|close|start over|do (?:it|that|them|the)|put (?:it|that|them|this|the)|open (?:it|that|this|them|the)|zoom)\b/i;
const MORE = /\b(?:also|too|as well|on top)\b|^(?:add|include|mention|with|attach|cc|bcc|append|insert|and)\b/i;
// "Put a total at the bottom", "ask her if she's bringing the kids": where it goes, or whom it is told, is in the thing that he makes.
const INTO = /^(?:put|add|write|insert|start|begin|end|close|sign|place|say)\b.{2,60}\b(?:at|in|on|to|with|under|above|below|next to) (?:the |its |her |his |their )?(?:very )?(?:top|bottom|end|beginning|start|left|right|front|back|title|subject|heading|headline|header|footer|greeting|signature|first|last|second|next)\b/i;
const TO_THEM = /^(?:ask|tell|thank|wish|invite|remind|congratulate|greet) (?:her|him|them)\b/i;
const LOOK_UP = /^(?:look up|find out|google|search (?:online |the web )?for|check online)\s+(?=\S+ \S)/i; // the answer is wanted, not a job
const AFRESH = /^(?:start|begin|try) (?:over|again|from scratch)(?: (?:from the (?:top|beginning|start)))?$/i;
// "Write a poem about the sea" has a verb in common with the letter that he writes, and nothing else.
const BEGINS = /^(?:write|draft|compose|compare|research|find|look up|book|buy|order|create|draw|translate|summari[sz]e|prepare|email)\s+(?:me |us )?(?:an?|the|some|these|those|my|more|out|up)\b/i;
const BESIDE = /^(?:meanwhile|in the meantime|on the side|at the same time|in the background|later(?: on)?|afterwards|when you have (?:a )?(?:time|moment|minute))[\s,]+(?=\S+ \S)/i;
const PIECE = /^(?:the|a|an|to|in|into|for|with|from|on|onto|at|by|only|all|both|every|each|about|between|until|till|before|after|under|over|as|my|her|his|their|our|another|one|two|three|four|five|six|seven|eight|nine|ten|\d[\d.,:]*|bigger|smaller|larger|longer|shorter|darker|lighter|brighter|louder|quieter|bold|italic|higher|lower|left|right|up|down|(?:a (?:bit|little|lot) |much |even )?(?:more|less|fewer|bigger|smaller|longer|shorter|darker|lighter|brighter)|red|orange|yellow|green|blue|purple|pink|black|white|gr[ae]y|brown)\b/i;
const LEANS = /\b(?:it|this|that(?! (?:i|he|she|we|you|they|the|there|my|it)\b)|these|those|them|here|there|one|ones|same)\b/i;
// "When you're done, save it to my desktop": the last step of this job.
const ITS_END = /^(?:(?:when|once|after|as soon as) (?:you(?:'re| are|'ve| have)|that(?:'s| is)|it(?:'s| is)) (?:all )?(?:done|finished|ready|through)(?: with (?:it|that))?|after (?:that|this)|afterwards|at the end|(?:and )?then)[, ]+(?:please )?(?:save|store|export|name|call|rename|print) (?:it|that|this|them|everything|the (?:file|document|result|picture)s?)\b/i;
const OWN = new Set(['open', 'focus', 'folder', 'screenshot', 'window', 'close']);

const words = (t) => t.split(/\s+/).filter(Boolean).length;
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * @param job what he is at, in their words  @param env for local.js: programs, windows  @param paused he waits for a "go on"
 * @param watching he waits for them to do something  @param spoken it came through the microphone
 * @returns { kind, ... } or null when the words alone do not tell:
 *   'nothing' | 'pause' | 'on' | 'faster' | 'slower' | 'object' (a bare "no") | 'half'
 *   'status' { about } | 'world' | 'look' | 'work': questions, by what it takes to answer them
 *   'add' | 'fix' { strong } | 'swap' { text } | 'signal' | 'task' { text }
 */
function amid(text, { job = '', env = null, paused = false, watching = false, spoken = false } = {}) {
  const { t, lead, asks, whole } = bare(text);
  if (PAUSE.test(whole) || (!t && /\b(?:wait|hang on|hold on|sec(?:ond)?|moment|minute)\b/.test(lead))) return { kind: 'pause' };
  if (!t) return { kind: 'nothing' };
  if (READY.test(t) || ON.test(t)) return watching ? { kind: 'signal' } : paused || ON.test(t) ? { kind: 'on' } : asks ? null : { kind: 'nothing' };
  if (FAST.test(t)) return { kind: 'faster' };
  if (SLOW.test(t)) return { kind: 'slower' };
  if (watching && NOD.test(t) && !asks) return { kind: 'signal' };
  if (NOD.test(t) && !asks) return { kind: 'nothing' };
  if (NO.test(t) && !asks) return { kind: 'object' };
  const swap = SWAP.exec(t);
  if (swap && ORDER.test(swap[1]) && !/^(?:it|that|them)\b/i.test(swap[1])) return { kind: 'swap', text: capital(swap[1]) };
  if (isUnfinished(whole) && !asks && words(whole) < 7 && !/\b(?:mention|add|use|include|say|write|like|want|need|change|fix|do|keep) (?:that|this|it)$/i.test(whole)) return { kind: 'half' };

  if (ITS_END.test(t) && !asks) return { kind: 'add' };

  if (TELL_ME.test(t)) return { kind: 'status', about: 'told' };

  // --- a question
  if (HINTS.test(t)) return null; // "what about the March one?" is as good as an order now and then
  const asked = YOU_ASK.test(t) ? t.replace(YOU_ASK, '') : t, does = YOU_DO.test(t) && !YOU_ASK.test(t);
  if (!does && (ASKS.test(asked) || asks) && !(PIECE.test(t) && !ASKS.test(asked))) {
    const about = statusOf(asked);
    if (about) return { kind: 'status', about };
    if (HERE.test(asked)) return { kind: 'look' };
    if (WORK.test(asked)) return { kind: 'work' };
    if (!ASKS.test(asked)) return null; // "in blue?" is as good as a wish
    return { kind: telling(asked).some((w) => new Set(telling(job)).has(w)) || OURS.test(asked.replace(GENERAL, ' ')) ? 'work' : 'world' };
  }

  // --- something to be done
  const order = (does ? t.replace(YOU_DO, '') : t).replace(/^(?:also|then|now|just)\s+/i, '').replace(/[\s,]+(?:also|too|as well)$/i, '');
  const more = /\b(?:and|plus|also|(?:more|another|last) thing)\b/.test(lead) || MORE.test(does ? t.replace(YOU_DO, '') : t), known = new Set(telling(job));
  const own = BEGINS.test(order) && !INTO.test(order), counts = telling(order).slice(own ? 1 : 0), shared = counts.some((w) => known.has(w)) && !(own && !more && counts.some((w) => !known.has(w)));
  if (/^(?:also|then|now|just|(?:can|could|would|will) you)?$/i.test(order)) return { kind: 'half' };
  if (LOOK_UP.test(order) && !shared && !more && !OURS.test(order.replace(/^look (?:it )?up/i, ''))) return { kind: 'world' };
  if (AFRESH.test(order)) return { kind: 'fix', strong: true };
  if (REMEMBER.test(order) || TO_THEM.test(order)) return { kind: 'add' };
  const later = BESIDE.exec(order);
  if (later && !LEANS.test(order.slice(later[0].length))) return { kind: 'task', text: capital(order) };
  if (/^(?:no|wait|actually|sorry)\b/.test(lead) && !more && !/\?$/.test(whole) && (PIECE.test(t) || FIX.test(order))) return { kind: 'fix', strong: /\bno\b|^wait\b/.test(lead) || AGAINST.test(t) };
  if (/^(?:no+[\s,]+)?(?:i|he|she|we|they)(?:'[a-z]+)? (?!meant|mean|said|wanted|want|need)/i.test(t)) return spoken && chatter(text) ? { kind: 'nothing' } : null; // "no, I told her already"
  if (/^no+[\s,]/i.test(t)) return { kind: 'fix', strong: true };
  // "Open Spotify" has nothing to do with the letter he writes. "Open the second tab" may well have.
  if (env && !LEANS.test(order) && !shared && ORDER.test(order)) {
    const { steps, complete } = plan(order, env);
    if (complete && steps.length && steps.every((s) => OWN.has(s.kind)) && steps.some((s) => s.kind === 'open' || s.kind === 'folder')) return { kind: 'task', text: capital(order) };
  }
  if (more && !ORDER.test(order)) return { kind: 'add' };
  if (more && (LEANS.test(order) || shared || /^(?:add|include|mention|attach|insert|save|print|close|highlight|bold|underline|sort|format|put|make|give|write)\b/i.test(order))) return { kind: 'add' };
  if (INTO.test(order)) return { kind: 'add' };
  if (FIX.test(order) && !(own && !shared && !LEANS.test(order)) && (LEANS.test(order) || shared || !/^(?:turn|call|move|start|close|take|set)\b/i.test(order))) return { kind: 'fix', strong: AGAINST.test(order) };
  if (words(order) <= 7 && PIECE.test(order)) return { kind: 'fix', strong: false };
  if (spoken && chatter(text)) return { kind: 'nothing' };
  if (ORDER.test(order) && ((LEANS.test(order) && !own) || shared)) return { kind: 'add' };
  return null;
}

module.exports = { amid, bare, statusOf, straight };
