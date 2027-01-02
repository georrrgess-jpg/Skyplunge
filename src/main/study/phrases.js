'use strict';
// What is said about studying, and what is said while a quiz is on.
const { understood } = require('../later');
const { readWhen } = require('../tasks/when');

const tidy = (text) => text.trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|so|um|uh|and|now|bob|please|can you|could you|would you|let's|i want (?:you )?to|i'd like (?:you )?to)\b[\s,]*)+/i, '').replace(/[\s,]+(?:please|bob|thanks|now)$/i, '').trim();

// --- the ways to practise ---
const WAY = {
  choice: 'multiple[- ]?choice', truefalse: '(?:true(?:,? or |\\/| and )false|true false)', flip: 'flash ?cards?', gap: 'fill(?:ing)?(?:[- ]in)?(?:[- ]the)?[- ](?:gaps?|blanks?)|gap[- ]?fill|cloze',
  type: 'typ(?:e|ing) (?:it|them|the answers?)(?: in)?|typed answers|written (?:answers|questions)|open questions', pairs: 'match(?:ing)?(?: the| my)? (?:pairs|cards)|pairs(?= game| round|$)|matching(?= game| round| quiz| cards|$)', learn: 'learn mode|mix(?:ed)?(?: (?:it|them)(?: up)?|(?= quiz| questions| round))|a (?:bit|mix) of everything',
};
const ASKS = "(?:(?:let'?s |we could |can we )?(?:do|play|try|have|start|begin|make it|switch(?: over)? to|change(?: it)? to|go(?: back)? to|give me|ask me|quiz me with|test me with|i want|i'd like|with|as|in)) (?:(?:some|a|the|my|a few|quick|more|only|just) )*";
const FORM = 'questions?|quiz(?:zes)?|cards?|test|round|game|exercises?|mode|style|session', ABOUT = '(?:on|about|from|in|with|for|of|over)';
const WAYS = Object.entries(WAY).map(([way, src]) => [way, new RegExp(`^(?:${ASKS})?(?:(\\d{1,2}) )?(?:${src})(?: (?:${FORM}))*(?: ${ABOUT} (.+?))?(?: (?:instead|only))?$`, 'i'), new RegExp(`^(?:quiz|test|ask|drill) me (?:(?:on|about|in|over) (.+?) )?(?:with|in|as|by|using) (?:a |some )?(?:${src})(?: (?:${FORM}))*$`, 'i')]);
/** Which way they want, with what to ask about: { way, name, most } or null. "Flash cards from my notes" are to be made first. */
const wayIn = understood((text) => {
  const t = tidy(text);
  for (const [way, one, two] of WAYS) {
    const m = one.exec(t), n = m ? null : two.exec(t);
    if (m) return { way, name: m[2] || '', most: Number(m[1]) || 0 };
    if (n) return { way, name: n[1] || '', most: 0 };
  }
  return null;
});

// --- while a quiz is on ---
const DURING = [
  ['board', /^(?:(?:please )?(?:show|draw|explain|put) (?:me |it |that |this |the last one )*(?:up )?(?:on|at) (?:the|your) board|(?:draw|sketch) (?:it|that|this|me (?:a picture|that|this|it))(?: for me)?|explain (?:it|that|this) with (?:a )?(?:drawings?|pictures?))$/i],
  ['flip', /^(?:(?:flip|turn)(?: (?:it|the card|that|this|this one))?(?: (?:over|round|around))?|(?:show|see|read) (?:me )?(?:the )?(?:back|other side)(?: of (?:it|the card))?)$/i],
  ['hint', /^(?:(?:give me |i need |i could use |can i (?:have|get) |how about |maybe )?(?:an?|another|the|some|a (?:little|small))? ?(?:hint|clue|tip)s?|(?:i need |give me )?(?:some |a (?:little|bit of) )?help(?: me)?(?: out)?(?: with (?:it|this|that)(?: one)?)?|(?:what does it|how does it|what letter does it) (?:start|begin)(?: with)?|(?:what(?:'s| is) )?the first letter|it's on the tip of my tongue)$/i],
  ['repeat', /^(?:repeat(?: (?:that|it|the question))?|say (?:that|it|the question) again|(?:what was )?the question(?: again)?|what was the question|(?:ask|read)(?: me)? (?:that|it|the question) again|(?:read|say) (?:it|that|the question)(?: to me)?|come again|again|one more time|once more|pardon(?: me)?|what|sorry|what did you (?:say|ask)|i (?:didn't|did not) (?:hear|get|catch|understand)(?: (?:that|you|it|the question))?|(?:say it |a (?:bit|little) )slower|go on|continue|carry on|keep going|go ahead|(?:go |let's go |get |take me )?back to (?:the |my |our )?(?:quiz|cards|questions|studying)|(?:continue|resume|go on with|carry on with|keep on with) (?:the |my |our )?(?:quiz|cards|questions|studying)|where were we|i(?:'m| am) ready|(?:okay |ok |ah |oh )*(?:i (?:understand|get it|see)|(?:that |it )?makes sense|got it)(?: (?:it|that))?(?: now)?)$/i],
  ['lost', /^(?:but |sorry,? )?i (?:still |really )?(?:don't|do not) (?:get|understand)(?: (?:it|that|this|that one|this one|the (?:question|answer)|(?:step|part) \w+))?(?: at all)?$/i],
  ['skip', /^(?:skip(?: (?:it|this|that|this one|that one|this question|the question))?|next(?: (?:one|question|card|part|step))?|pass|move on|(?:ask me |come back to )(?:(?:it|this|that|this one|that one) )?later|(?:this|that) one later|leave (?:it|that|this|this one|that one)(?: for (?:now|later))?|(?:ask me )?(?:another|a different) (?:one|question|card)|(?:ask me )?something else)$/i],
  ['blank', /^(?:i (?:really |honestly |just )?(?:don't|do not|can't|cannot) (?:know|remember|recall|think of|have a clue|have (?:an|any) idea|tell)(?: (?:it|that|this|this one|that one|right now|any ?more))?|(?:i have |i've got )?(?:absolutely )?no (?:idea|clue)|(?:i )?haven't (?:a|got a) clue|(?:i )?dunno|idk|(?:it )?beats me|i(?:'m| am) (?:blanking|stuck|lost)|i (?:forgot|forget|give up)(?: (?:it|that|this))?|i've forgotten(?: (?:it|that|this))?|not sure|i'm not sure|(?:just )?(?:tell|show|give) me(?: the (?:answer|solution))?|you tell me|show(?: the)? answer|what(?:'s| is) (?:the answer|it)(?: then)?)$/i],
  ['mine', /^(?:(?:but |no,? |hey,? |wait,? |that's what i said,? )*(?:i was right|i (?:had|got|knew|said|meant) (?:it|that|the same(?: thing)?)(?: right)?|that (?:was|is) (?:right|correct)|that's (?:right|correct|what i said|what i meant|the same(?: thing)?)|that counts|same thing|mark (?:it|that|me)(?: as)? (?:right|correct)|count (?:it|that)(?: as (?:right|correct))?|(?:my|the) answer was (?:right|correct)|(?:i )?just (?:misspelled|mistyped) it))$/i],
  ['explain', /^(?:explain(?: (?:it|that|this|why|the answer|the last one))?(?: to me)?(?:,? (?:(?:again|once more|better|differently|another way|in (?:simple|simpler|other) words|but|more|simpler|simply|in more (?:detail|depth))(?: |$))+)?|(?:(?:say|put) (?:it|that) )?(?:simpler|more simply|differently|in other words|another way)|(?:go )?deeper|(?:give me |in )?more details?|why(?: is that| was (?:that|it|i) wrong| is (?:that|it) wrong| not)?|how come|how so|what does (?:that|it) mean|tell me more|where (?:does (?:it|that) say (?:that|so)|is that from|did you get that(?: from)?)|what do my notes say|(?:show|read) me (?:the|my) notes)$/i],
  ['before', /^(?:(?:and )?(?:what was )?the (?:last|previous) (?:one|question|card|answer)(?: again)?|(?:and )?the one before(?: that)?|go back|what was the (?:right )?answer(?: again)?|what was (?:it|that)(?: again)?|say the answer again)$/i],
  ['stop', /^(?:(?:(?:stop|end|quit|finish|pause|cancel|close|leave) (?:the |this |my |our )?(?:quiz|quizzing(?: me)?|test|study(?:ing)?(?: session)?|round|session))(?: (?:for )?(?:now|today|here))?|(?:stop|quit) (?:quizzing|testing|asking)(?: me)?(?: questions)?|(?:let's )?stop (?:here|for (?:now|today))|that's enough(?: for (?:now|today))?|that's (?:it|all) for (?:now|today)|enough(?: for (?:now|today))?|hand (?:it|this) in|i'm (?:done|finished)(?: (?:studying|for (?:now|today)))?|i(?:'d)? (?:need|want|like) (?:a break|to stop)|no more(?: (?:questions|cards))?|(?:let's )?call it a day|wrap it up|let's take a break|take a break)$/i],
  ['how', /^(?:how am i doing(?: so far)?|how(?:'s| is) it going|(?:what(?:'s| is) )?(?:my|the) score|how (?:far|much longer)(?: (?:along|in))?(?: am i| are we)?|how many (?:(?:are|more|questions are|cards are) )?(?:left|to go|remain(?:ing)?)|how many (?:more|questions|cards|are there)|how many (?:did i|have i) (?:get|got|miss|missed|had)(?: (?:right|wrong))?(?: so far)?)$/i],
];
const HARD = /^(?:(?:just |only )?(?:ask me |give me |quiz me on |do |test me on |i want |let's do )?(?:just |only )?(?:the |my |some )?(?:(?:hard(?:est|er)?|difficult|tough(?:est|er)?|tricky|weak(?:est)?|bad) (?:ones?|cards?|questions?|topics?|stuff|spots?)|(?:ones?|cards?|questions?|stuff|what|those)(?: that| which)? i (?:(?:keep )?(?:get(?:ting)?|got) wrong|(?:keep )?miss(?:ed|ing)?|(?:don't|didn't) know|always (?:forget|miss)|forgot|have trouble with|struggle with))(?: (?:only|instead|again|first|now|please|last time|yesterday|today|this week))*|(?:make it )?harder(?: (?:ones|questions|please))?|(?:this is |that's |it's )?too easy|(?:what|repeat what) i got wrong)$/i;
const EASY = /^(?:(?:just |only )?(?:ask me |give me |quiz me on |do )?(?:just |only )?(?:the |some )?(?:easy|easier|simple|simpler) (?:ones?|cards?|questions?)(?: (?:only|instead|first|please))*|(?:make it )?easier(?: please)?|(?:this is |that's |it's |these are )?too (?:hard|difficult))$/i;
const TOPIC = /^(?:(?:only|just)(?: ask me| the ones| the questions| the cards)?(?: the| about| on| from)* (.{2,40}?)(?: ones| cards| questions| topics?)?|(?:ask me |give me |do )(?:only |just )?(?:the |some )?(.{2,40}?) (?:ones|cards|questions)|(?:ask me |more )(?:only |just |something |questions )?(?:about|on|from) (.{2,40}?)|(?:let's do |switch to |go to )(.{2,40}?)(?: now| instead| cards| ones| questions)?|more (.{2,40}?) (?:ones|cards|questions))(?: please)?$/i;
/** @returns one of the above, 'hard', 'easy', or '' */
function during(text) {
  const t = tidy(text);
  return DURING.find(([, re]) => re.test(t))?.[0] || (HARD.test(t) ? 'hard' : EASY.test(t) ? 'easy' : '');
}
/** The topic that they want instead, by name. It counts only when there is one that is called so. */
function topicIn(text) {
  const m = TOPIC.exec(text.trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '').replace(/^(?:(?:ok|okay|and|now|no|please|bob|can you)\b[\s,]*)+/i, ''));
  return m ? m.slice(1).find(Boolean) : '';
}

// --- in an exam ---
const EXAMINING = [
  ['next', /^(?:next(?: (?:one|question|part|step))?|continue|skip(?: (?:it|this|this one|that))?|pass|move on|go on|later|come back to (?:it|this) later)$/i],
  ['back', /^(?:back|go back|previous(?: (?:one|question))?|(?:the )?(?:last|previous) (?:one|question)|the one before)$/i],
  ['hand', /^(?:(?:please )?(?:hand|turn) (?:it|the exam|the test|this|mine) in|hand in(?: (?:the|my) (?:exam|test))?|(?:mark|grade|correct) (?:it|my (?:exam|test|answers)|the exam|the test)|submit(?: (?:it|the exam|my answers))?|i'm (?:done|finished|through)(?: with (?:it|the exam|the test))?|(?:finish|end) (?:the |my )?(?:exam|test))$/i],
  ['time', /^(?:how much time(?: (?:is|do i have))?(?: (?:left|remaining|still))*|how long (?:do i have|have i got)(?: left)?|(?:what's |the )?time left|how many(?: (?:questions|are))*(?: (?:left|to go|are left))?)$/i],
  ['repeat', /^(?:repeat(?: (?:that|it|the question))?|say (?:that|it) again|(?:what was )?the question(?: again)?|read (?:it|the question)(?: (?:again|to me))?|again|once more|pardon|(?:say it |a (?:bit|little) )slower|(?:i (?:understand|get it|see)|makes sense|got it)(?: (?:it|that))?(?: now)?)$/i],
  ['drop', /^(?:stop|cancel|quit|leave|drop) (?:the |this |my )?(?:exam|test)$/i],
  ['help', /^(?:(?:give me |i need )?(?:a |an? little )?(?:hint|clue|help)|help me|(?:what(?:'s| is) )?the answer|show me the answer|explain (?:it|that|this)\b.{0,30}|why(?: (?:is|was) (?:that|this|it)\b.{0,15}| not| that)?|how come|(?:(?:say|put) (?:it|that) )?simpler|(?:go )?deeper|(?:give me )?more details?|is (?:that|it|this) (?:right|correct)|i (?:still )?(?:don't|do not) (?:get|understand)(?: .{0,30})?)$/i],
  ['blank', /^(?:i (?:really )?(?:don't|do not) know|no idea|i have no idea|i can't remember|i give up|(?:i'm )?not sure|i forgot(?: it)?)$/i],
];
const examining = (text, t = tidy(text)) => EXAMINING.find(([, re]) => re.test(t))?.[0] || '';

// --- at any other time ---
const NOTES = '(?:notes?|cards?|flash ?cards?|study cards?|deck|file|document|pdf|summary|chapter|lecture|slides|script|vocab(?:ulary)?(?: list)?|study guide)';
const THIS = /^(?:(?:the |this )?(?:text )?(?:i(?:'ve| have)? (?:just )?copied|on (?:the |my )?clipboard|clipboard)|what i(?:'ve| have)? (?:just )?copied|this|these|it|that|these notes|this text|those notes|my clipboard)$/i;
const PICK = /^(?:(?:the |my |all )?(?:(hard(?:est|er)?|difficult|tough(?:est)?|tricky|weak(?:est)?|worst|(easy|easier|easiest)) (?:ones?|cards?|questions?|topics?|spots?|stuff|points?))|(?:(?:the |all )?(?:ones?|cards?|questions?|everything|things|what|stuff)(?: that| which)? i (?:(?:keep )?(?:get(?:ting)?|got) wrong|(?:keep )?miss(?:ed|ing)?|(?:don't|didn't) know|always (?:forget|miss)|forgot|struggle with|have trouble with))|my mistakes)(?: (?:again|last time|yesterday|today|this week|only|first))*(?: (?:in|from|of|for|on) (.+))?$/i;
const COUNT = /^(?:just |only |about )?(\d{1,3}|a few|a couple(?: of)?|some|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty)(?: (?:quick|random|more|short))* (?:cards?|questions?|ones?)(?: (?:on|about|from|in|of) (.+))?$/i;
const NUMBERS = { 'a few': 5, some: 10, 'a couple': 2, 'a couple of': 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20 };
const QUIZ = /^(?:quiz|test|examine|drill|question|ask) me(?: again)?(?: (?:on|about|in|over|with|from) (.+))?$|^(?:time to study|study time|ask me (?:my|the) (?:study )?cards|ask me (?:something|questions|a few questions|some questions)(?: (?:on|about|from) (?:my|the) (?:notes|cards))|(?:let me |i have to |i need to |i should |i must )(?:study|revise|practi[cs]e|learn|cram)|cram(?:ming)? time|ready to study)$|^(?:i (?:have|need|should|must|want)(?: to)? |let me )(?:study|revise|practi[cs]e|learn|cram)(?: for)? (.+)$|^(?:study|revise|practi[cs]e|review|go (?:over|through)|learn)(?: with me)?(?: (.+))?$|^(?:start|begin|do|have|continue|go on with|resume)(?: with)? (?:a |the |my |our )?(?:(.+?) )?(?:quiz|study session|revision|studying)(?: (?:on|about|with|from) (.+))?$/i;
const MAKE = new RegExp(`^(?:make|create|write|prepare|turn|build)(?: me)? (?:(?:some |a (?:set|deck) of |\\w+ )?(?:study |flash ?|quiz )?(?:cards?|deck|quiz|questions) (?:from|out of|of|for) (.+)|(.+) into (?:a |some )?(?:study |flash ?|quiz )?(?:cards?|deck|quiz|questions))$`, 'i');
// "A deck of slides about whales", "a deck for my pitch": those are for a presentation.
const SLIDES = /\b(?:slide ?decks?|deck of slides|pitch deck|power ?points?|presentation)\b|^\w+(?: me)? (?:an? |the |my )?(?:(?!study|flash)\w+ )?deck (?:for|of|on|about) (?!.*\b(?:notes?|cards?|vocab\w*|chapter|exam|test|lecture)\b)/i;
const LIKE = /^(?:(?:please )?(?:test|examine|quiz) me (?:(?:on|in|about) (.+?) )?(?:like|as) (?:an?|in an?|in the|the|if it (?:was|were) an?) (?:real |actual )?(?:exam|test)|(?:give me|do|start|run|take|let's (?:do|try)|try|begin|i want(?: to (?:do|take|try))?|(?:can|could) (?:we|i) (?:do|try|take)|open) (?:an? |the |another )?(?:(?:practice|mock|trial|sample|pretend|dry[- ]run) (?:exam|test)|exam simulation|simulated exam)|simulate (?:an?|the|my) (?:exam|test)|(?:practice|mock) exam|exam simulation)(?=$|[ ,])(.*)$/i;
const HOW = /^(?:how (?:am i|well am i|is it) (?:doing|going|getting on|coming along) (?:in|with|at|on) (?:my |the )?(.+)|how well do i know (?:my |the )?(.+)|how(?:'s| is) my (.+?) (?:going|coming along|doing)|(?:show(?: me)? |what(?:'s| is) )?my progress (?:in|with|on) (?:my |the )?(.+))$/i;
const PLAN = /^(?:(?:what(?:'s| is)|show(?: me)?|tell me|give me|make(?: me)?|read(?: me)?|open|how does) (?:(?:my|the|a) )?)?(?:(study|learning|revision|exam) )?(?:plan|schedule)(?: look)?(?: (?:for|to|until|till|up to|before) (?:(?:my|the) )?(.+?))?$/i;
const LEVEL = "(?:,? (?:for|at) (?:the )?(?:level of )?(?:an? )?(?:(?:high|middle|primary|elementary|secondary|grammar) school|college|university|beginners?|kids|children|a-?levels?|gcse|(?:\\d+(?:st|nd|rd|th) |first |second |third |fourth |fifth |sixth )?graders?|(?:grade|year) \\d+)\\b.*)?";
const FROM_TOPIC = new RegExp(`^(?:(?:make|create|write|prepare|generate|build|give|get|do|i (?:need|want)|i'd like)(?: me| us)? )?(?:(?:some|a (?:set|deck|stack|few|couple) of|a few|more|new) )?(?:(\\d{1,3}) )?(?:(?:study|revision|learning|quiz|vocab(?:ulary)?) ?(?:flash ?)?cards|flash ?cards|cards) (?:about|on|covering|for learning|to learn) (.+?${LEVEL})$`, 'i');
const EXAM = /^(?:i(?:'ve| have)(?: got)?|i'm having|there(?:'s| is)|my|the|we have) (?:an? |my |the )?(?:(?:big |final |next |midterm |important )*)(.{2,50}?) (exam|test|quiz|finals?|midterm)(?: is| will be|'s)?(?: coming up)? ((?:on |in |next |this |tomorrow|today).*)$/i;
const WHEN = /^(?:when(?:'s| is) (?:my|the) (.+?) (?:exam|test|midterm|final)|when do i have (?:my|the) (.+?) (?:exam|test|midterm|final)|how (?:long|many days)(?: is it| do i have)? (?:until|till|to) (?:my|the) (.+?) (?:exam|test|midterm|final))$/i;
/** "I want to learn ten Spanish words for food, make cards out of them": a subject, and what to make of it. */
const TO_LEARN = /^(?:i(?:'d like| (?:want|need|have|would like)) to |help me (?:to )?|let me )?(?:learn|study|revise|practi[cs]e|memori[sz]e) ([^,;.]{3,60}?)(?:,(?: (?:so|and|please))*| and) (?:make|create|write|do|give)(?: me)? (?:some |a (?:set|deck|stack) of |\d+ )?(?:study |flash ?)?cards(?: (?:out of|from|for|of|with|about|on) (?:it|them|that|those|this))?$/i;
const DUE = /^(?:do i (?:have|need) (?:to study|anything to (?:study|review|learn))(?: today)?|(?:is|are) (?:there )?anything (?:due|to study|to review)(?: today)?|how much (?:is there|do i have) (?:to study|to review|left)(?: today)?|(?:what|which) (?:cards|decks)(?: are| do i have)? (?:due|today)|how (?:am i|well am i) doing (?:in|with|at) (?:my )?(?:studying|studies|cards)|what (?:do i|should i) (?:study|review|learn|revise) (?:next|now|first|today|tonight)|what (?:do i|topics do i) (?:keep )?(?:getting|get) wrong|where am i weak(?:est)?|what are my weak(?:est)? (?:spots|topics|points|areas|subjects)|what(?:'s| is) my (?:weakest|worst) (?:topic|subject|spot)|what(?:'s| is| do i have| have i got| should i| do i need)?(?: to)? (?:study|due|review|revise|learn)(?: (?:today|to study|to review|due))?|(?:how many|any|are there any|do i have any) (?:study )?cards?(?: (?:are|do i have))?(?: (?:due|to (?:study|review|do)))?(?: (?:today|left))?|what do i have to (?:study|review|learn|revise) today|how(?:'s| is) my studying(?: going)?|what am i (?:weak|bad) (?:at|in|on)|(?:what are )?my weak (?:spots|topics|points))$/i;
const PAGE = /^(?:open|show(?: me)?|go to|see|bring up) (?:my |the )?(?:study (?:coach|cards|decks?|page)|decks?|flash ?cards|study stuff)$|^what (?:decks|study cards|flash ?cards) do i have$/i;
const GREETING = /\b(?:wedding|party|birthday|christmas|dinner|guests?|(?<!times )tables?|shop|business|clients?|customers?|team|mum|mom|dad|wife|husband|friends?|family|survey|interview|questionnaire|quiz night|pub quiz|poll|podcast|website|faq|meeting|candidates?|applicants?)$/i; // cards to give or to put on a table; "my times tables" are learned
const NO_STUDY = /^(?:how to|the (?:screen|page|email|code|document i)|this (?:page|email|code|screen|document)|your|you|my (?:mistakes|emails?|calendar|code|day))\b/i;

/** "my biology notes" @returns { name, notes: they speak of notes or cards, not of a subject in general, here: what they have copied } */
function what(said) {
  const s = (said || '').trim().replace(/^(?:all )?(?:of )?/, '');
  if (!s) return { name: '', notes: true };
  if (THIS.test(s)) return { name: '', here: true, notes: true, ...(/\b(?:that|it)$/i.test(s) && { that: true }), ...(/copied|clipboard/i.test(s) && { copied: true }) };
  // "Flashcards on Spanish verbs" are cards he should come up with; the notes for them are nowhere.
  const own = new RegExp(`^(?:my|our)\\b|\\b${NOTES}\\b|\\.\\w{2,4}$`, 'i').test(s) && !/^(?:some )?(?:flash ?|study )?cards? (?:on|about|for) /i.test(s);
  const name = s.replace(/^(?:my|our|the)\s+/i, '').replace(new RegExp(`^${NOTES} (?:on|about|for|from|called|named)\\s+(?:the\\s+)?`, 'i'), '').replace(/\s+(?:cards?|flash ?cards?|deck)$/i, '');
  return { name, file: s.replace(/^(?:my|our|the)\s+/i, ''), notes: own };
}

const REST = /^(?:(?:go|carry) on|continue|finish)(?: with)? making (?:(?:the|my) )?(?:(?:rest of (?:the|my) )?(?:(.+?) )?)?(?:study |flash ?)?cards$|^(?:make|finish) the rest of (?:the |my )?(?:(.+?) )?(?:study |flash ?)?cards$|^finish (?:the|my) (?:(.+?) )?(?:study |flash ?)?cards$/i;

/** @returns { act, ... } or null. `act`: quiz, make, exam (its day), examine (try one out), plan, how, when, due, weak, page */
function understand(text, { now = Date.now(), h24 = false, monthFirst = true } = {}) {
  const t = tidy(text);
  if (!t || t.length > 200) return null;
  if (PAGE.test(t)) return { act: 'page' };
  const rest = REST.exec(t);
  if (rest) return { act: 'rest', name: rest.slice(1).find(Boolean) || '' };
  const like = LIKE.exec(t);
  if (like) {
    const rest = like[2] || '', half = /\bhalf an hour\b/i.test(rest) ? 30 : /\b(?:an|one) hour\b/i.test(rest) ? 60 : 0, name = like[1] || /(?:^|[ ,])(?:on|about|in|for|from) (?!\d|half|an? hour|one hour)(?:my |the )?(.+?)(?=,| with(?:out)? | for (?:\d|half|an? hour|one hour)| \d|$)/i.exec(rest)?.[1] || '';
    return { act: 'examine', name: name.trim(), n: Number(/(\d+) (?:questions?|cards?|tasks?)/i.exec(rest)?.[1]) || 0, minutes: /\bno (?:time )?limit\b|\bwithout (?:a )?(?:clock|time)/i.test(rest) ? 0 : Number(/(\d+)[- ]?min/i.exec(rest)?.[1]) || half || null };
  }
  const how = HOW.exec(t);
  if (how) {
    const name = how.slice(1).find(Boolean);
    if (!/^(?:studying|studies|cards|flash ?cards|decks?)$/i.test(name)) return { act: 'how', name };
  }
  const way = wayIn(t);
  if (way) {
    const about = what(way.name);
    if (!(way.way === 'flip' && about.notes && way.name) && !NO_STUDY.test(way.name) && !GREETING.test(way.name)) return { act: 'quiz', ...about, way: way.way, most: way.most, sure: true, held: way.way !== 'flip' || !way.name, asked: way.name };
  }
  const learns = TO_LEARN.exec(t), topic = learns ? [t, 0, learns[1]] : FROM_TOPIC.exec(t);
  if (topic) {
    const about = what(topic[2]);
    if (!about.here && !NO_STUDY.test(topic[2]) && !GREETING.test(topic[2])) return { act: 'make', ...about, most: Number(topic[1]) || 0, ...(!about.notes && { topic: topic[2].trim() }) };
  }
  const plan = PLAN.exec(t);
  if (plan && (plan[1] || plan[2])) {
    const name = (plan[2] || '').replace(/^(?:exam|test|final|midterm)s?$/i, '').replace(/ (?:exam|test|final|midterm)s?$/i, '');
    return { act: 'plan', name, sure: !!plan[1] || /(?:exam|test|final|midterm)s?$/i.test(plan[2] || '') };
  }
  if (DUE.test(t)) return { act: /weak|bad|worst|wrong/i.test(t) ? 'weak' : 'due' };
  const when = WHEN.exec(t);
  if (when) return { act: 'when', name: when.slice(1).find(Boolean) };
  const exam = EXAM.exec(t);
  if (exam) {
    const got = readWhen(exam[3].replace(/^on /i, '').replace(/ (?:at|from) .*$/i, ''), { now, h24, monthFirst });
    const name = exam[1].replace(/^(?:an?|my|the) /i, '');
    return got.when?.type === 'once' ? { act: 'exam', name, day: Math.round(Date.parse(`${got.when.day}T00:00:00Z`) / 86400e3) } : null;
  }
  const make = !(SLIDES.test(t) && /\bdeck\b/i.test(t)) && MAKE.exec(t);
  if (make) {
    const about = what(make[1] || make[2]);
    return about.notes && !NO_STUDY.test(make[1] || make[2]) && !GREETING.test(make[1] || make[2]) ? { act: 'make', ...about } : null; // "flashcards about Spain" are for the widgets
  }
  const ask = /^(?:just |only )?(?:ask|give) me (?:only |just )?(.+)$/i.exec(t), asked = ask && (PICK.exec(ask[1]) || COUNT.exec(ask[1]));
  // Without a word about cards it is theirs only when they have some.
  if (asked) return asked.length > 3 ? { act: 'quiz', ...what(asked[3]), pick: asked[2] ? 'easy' : 'hard', sure: true, held: true } : { act: 'quiz', ...what(asked[2]), most: Number(asked[1]) || NUMBERS[asked[1].toLowerCase()] || 10, sure: true, held: true };
  const quiz = QUIZ.exec(t.replace(/(.) (?:together )?with me$/i, '$1')); // "go over my notes with me"
  if (quiz) {
    const said = quiz.slice(1).filter(Boolean).join(' ');
    const pick = PICK.exec(said), n = COUNT.exec(said);
    if (pick) return { act: 'quiz', ...what(pick[3]), pick: pick[2] ? 'easy' : 'hard', sure: true };
    if (n) return { act: 'quiz', ...what(n[2]), most: Number(n[1]) || NUMBERS[n[1].toLowerCase()] || 10, sure: true };
    if (NO_STUDY.test(said) || /^(?:(?:about|on|in) )?(?:something|anything|a question|questions|if|whether|when|that(?!$)|later|tomorrow|for|to)\b/i.test(said)) return null;
    // "Learn the verbs, print them": what comes behind the comma is a wish of its own, and no name of any notes.
    if (/, (?:and )?(?:then |please )*(?:make|create|write|print|send|put|open|read|show|tell|remind|set|add|find|look|save|draw|give)\b/i.test(said)) return null;
    const about = what(said), plain = /^(?:quiz|test|examine|drill|time|study time|ask me (?:my|the|questions|some|a few)|ready|cram|start|begin|do|have|continue|go|resume)/i.test(t) && /quiz|test|exam|drill|study|studying|cards|notes|cram/i.test(t);
    // "Review this", "learn French", "practise": only with cards of that name, or when they speak of notes.
    // Asked in so many words about a subject of the world, and not about something that is on the screen or theirs.
    const asks = !about.notes && /^(?:quiz|test|drill) me on /i.test(t) && !GREETING.test(about.name) && !/^(?:this|that|these|those|his|her|their|what|how|who|which|where|why)\b|\b(?:e-?mails?|page|tab|screen|website|article|video|document|file|pdf|calendar|chapter|slides?|here|above|below)\b/i.test(said.replace(/^on /i, ''));
    return { act: 'quiz', ...about, ...(asks && { asks, asked: said.replace(/^(?:on|about) /i, '') }), sure: plain || /^(?:study|revise)$/i.test(t) || (about.notes && !!said && !about.here && new RegExp(`\\b${NOTES}\\b`, 'i').test(said) && /^(?:study|revise|practi[cs]e|learn)/i.test(t)) };
  }
  return null;
}

/** Said about learning, and never an answer to a card: it is for somebody else, or for nobody. */
const ASIDE = /^(?:let me (?:try to )?(?:explain|teach)\b.*|(?:quiz|test) me (?:on|about) (?:that|this|it)|(?:check|mark|grade) my .{1,20}|read (?:it|this|that) (?:out|aloud)(?: loud)?|(?:make|give) me .{2,60}|go to (?:question|part|card) \w+)$/i;
const aside = (text) => ASIDE.test(tidy(text));
/** "What did I get wrong?", when it is over. */
const missed = (text) => /^(?:(?:and |so )*(?:what|which(?: ones?| questions?| cards?)?) (?:did|have) i (?:get wrong|got wrong|miss(?:ed)?|have wrong)|what was wrong|(?:show|tell) me (?:what i (?:got wrong|missed)|my mistakes))(?: (?:in|on) (?:it|that|the (?:quiz|exam|test|worksheet)))?$/i.test(tidy(text));

module.exports = { missed, aside, understand, during, examining, wayIn, topicIn, tidy };
