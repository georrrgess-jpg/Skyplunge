'use strict';
// What is said about worksheets, and what is said while one is open.
const { tidy } = require('../study/phrases');

// --- while one is open ---
const N = '(?:number |no\\.? |#)?(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)';
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, last: -1 };
const nOf = (s) => (NUM[String(s).toLowerCase()] ?? Number(s)) || 0;
const IT = '(?:it|this|that|this one|that one|this question|the question|the problem|this problem|this exercise|my (?:answer|work|working|solution)|the answer)';
// Those in the second list are short words that others use too: they count only while the page is in sight.
const DURING = [
  ['hint', /^(?:(?:give me |i need |i could use |can i (?:have|get) |how about |show me )?(?:an?|another|the next|one more|the|some|a (?:little|small)) (?:hint|clue|tip)s?|(?:next )?hint|clue|(?:give me )?(?:a |another )?(?:little )?nudge|(?:i need |give me )?(?:some |a (?:little|bit of) )?help(?: me)?(?: out)? with (?:it|this|this one|that one|this question|this problem)|how do i (?:start|begin)(?: (?:it|this|here))?|where do i (?:start|begin))$/i],
  ['step', /^(?:(?:show|give|tell) me (?:the |a )?(?:next|first|another|one more) step|(?:the )?next step|(?:what(?:'s| is) )?the next step|what (?:do i|comes|is|would you) (?:do )?next(?: here)?|one (?:more )?step(?: further)?|another step|(?:show|walk) me (?:how|through (?:it|this|this one|the (?:solution|question|problem)))|how (?:do i|does one|would you) (?:do|solve|work out) (?:it|this|this one|that))$/i],
  ['answer', /^(?:(?:just )?(?:show|tell|give) me (?:the |its )?(?:answer|solution|whole solution|full solution)|show (?:the )?(?:answer|solution)|what(?:'s| is) the (?:right |correct )?(?:answer|solution)|i give up)$/i],
  ['check', new RegExp(`^(?:(?:can you |now )?(?:check|mark|grade|correct|look (?:at|over)) (?:${IT}|what i (?:have|wrote|did))(?: for me| please| again)?|check|(?:is|was) (?:it|that|this|my answer) (?:right|correct|ok|okay|good)|(?:did i|have i) (?:get|got) (?:it|that|this|this one) right|am i right|how did i do(?: (?:here|on this one))?)$`, 'i')],
  ['stuck', /^(?:(?:i(?:'m| am) )?(?:totally |completely |really |a bit )?stuck(?: (?:here|on (?:it|this|this one|that)))?|i(?:'m| am) lost(?: here)?|i (?:don't|do not) (?:get|understand) (?:it|this|this one|this question|that)|i (?:don't|do not) know(?: (?:it|this|this one|how))?|why (?:is|was) (?:it|that|this) wrong|where(?: did i|'s my| is my) (?:go wrong|mistake|error)|what(?:'s| is) wrong(?: (?:here|with (?:it|this|my (?:answer|working|work))))?|what did i do wrong|(?:look at|check) my working|find my mistake|i (?:don't|do not) know (?:how to (?:go on|continue|start|begin|do (?:it|this))|what to do(?: next)?))$/i],
  ['read', /^(?:read (?:it|this|that|the question|this question|the text|the problem)(?: (?:to me|out|aloud|out loud|again|once more|to me again))*|what(?:'s| is| was) the question(?: again)?|repeat the question|(?:say|read) the question(?: again)?)$/i],
  ['similar', /^(?:(?:give me |make (?:me )?|i want |show me |can i have |ask me )?(?:a|one|another) (?:more )?(?:similar (?:one|question|problem)|(?:one|question|problem) like (?:it|this|that|this one))|(?:give me )?(?:another|one more) (?:one )?like (?:it|this|that|this one)|something similar|(?:give me |i want )(?:one more|another) of (?:these|those)|(?:one|a) similar(?: one)?(?: please)?)$/i],
  ['harder', /^(?:(?:give me |make (?:me )?)?a harder (?:one|question|problem)(?: like (?:it|this))?|(?:make it |something )harder)$/i],
  ['board', /^(?:(?:explain|show|draw) (?:it|this|that|this question|this problem|this one)(?: to me)? on (?:the|a|your) (?:board|canvas|whiteboard)|(?:put|draw) (?:it|this) on the board|(?:show me )?on the board)$/i],
  ['why', /^(?:why|why(?: is (?:that|it|this)(?: so)?| not| do (?:you|we|i) do that| that)|how come|i (?:don't|do not) (?:get|understand) (?:that|the) step|explain (?:that|the|this|the last) step|(?:please )?explain (?:it|that|this)(?: to me)?(?: (?:again|better|more|differently))?)$/i],
  ['asks', /^(?:i (?:still )?(?:don't|do not) (?:get|understand)|explain|what about|what happens in|why) (?:the )?(?:(?:first|second|third|fourth|last) (?:step|line|part)|(?:step|line|part) \w+)(?: (?:again|to me|better))*$|^(?:(?:please )?(?:explain|say|put) (?:it|that|this)(?: to me)?(?:,? (?:again|but))* )?(?:(?:a (?:bit|little) |much )?simpler|more simply|in (?:simple|simpler|other|plain) words)$/i],
  ['next', new RegExp('^(?:(?:the |go to the |on to the |let\'s do the )?next (?:question|one|problem|exercise)|skip (?:it|this|this one|this question|the question)|move on)$', 'i')],
  ['back', /^(?:(?:the |go (?:back )?to the )?(?:previous|last) (?:question|one|problem|exercise)|(?:one|a question) back|go back(?: (?:one|a question))?)$/i],
  ['finish', /^(?:(?:i(?:'m| am) )?(?:done|finished) with (?:it|this|the (?:worksheet|sheet|test|assignment|questions))|hand (?:it|this) in|(?:mark|grade|check|correct) (?:all of it|everything|the (?:whole |entire )?(?:worksheet|sheet|test|assignment|thing)|all (?:my )?answers|my (?:worksheet|test|assignment|answers))|submit(?: it| my answers)?|i want to hand it in)$/i],
  ['how', /^(?:how (?:many|much)(?: (?:questions|are|is))? (?:left|to go)|how am i doing(?: so far)?|how far am i|how many (?:more )?questions(?: are (?:left|there))?|what(?:'s| is) my score)$/i],
  ['paper', /^(?:(?:show me |open )?the (?:whole|entire) (?:worksheet|sheet|page|thing|test)|show (?:me )?all (?:the )?questions)$/i],
  ['stop', /^(?:(?:close|leave|stop|put away|quit) (?:the |this |my )?(?:worksheet|sheet|assignment|practice|test)|(?:that's )?enough (?:for (?:now|today)|practice)|(?:let's )?(?:stop here|take a break)|i(?:'m| am) (?:done|finished) for (?:now|today))$/i],
  ['mine', /^(?:(?:no,? |but )?i was right|(?:mark|count) (?:it|that) (?:as )?(?:right|correct)|that counts|my answer was (?:right|correct))$/i],
  ['helpon', /^(?:turn|switch) (?:the )?help on|^help me anyway$/i],
];
const SHORT = [
  ['next', /^(?:next|skip|pass)$/i], ['back', /^(?:back|previous)$/i], ['step', /^(?:go on|continue|and then|then what|and now|next please|more)$/i], ['again', /^(?:again|say that again|repeat (?:that|it)|one more time|pardon|come again|what)$/i], ['hint', /^help(?: me)?$/i], ['finish', /^(?:i'm done|i'm finished|done|finished|all done)$/i],
];
const GO = new RegExp(`^(?:(?:go|jump|move|take me|back|on) (?:back )?to |open |show me |let's (?:do|see) |do |now |(?:can you |please )?(?:help me|i need (?:some )?help|i'm stuck) (?:with|on) |what about )?(?:the )?(?:question|problem|exercise|number|task) ${N}$|^(?:go to |show me |do )?the (first|second|third|fourth|fifth|last) (?:question|problem|exercise|one)$`, 'i');
const TRY = /^(?:is (?:it|the answer|that)|would it be|could it be|(?:is )?my answer is|my answer(?:'s| is)?|the answer(?:'s| is)|answer|i (?:think|say|got|get|guess|would say|'d say|have)(?: (?:it'?s|it is|that it'?s|the answer is))?|it'?s|it is|i(?:'ll| will) (?:say|go with|take)|i(?:'m| am) going with|let'?s say|x (?:is|equals)|x =)\s+(.{1,120})$/i;
const LETTER = /^(?:(?:option|answer|letter|choice) )?\(?([a-h])\)?$/i;
const NO_TRY = /^(?:(?:possible|okay|ok|time|going|safe|worth|better|we|you|they|he|she|i|to|that|there|there's|this|my|your) |(?:the )?(?:question|time|weather|page|sheet|worksheet|mail|email|music|volume|file)\b|too |so |not (?:working|loading)|(?:going|ready|over|there|here|done|open|raining|late|cold|hot|loud|you|a (?:meeting|bug))\b|(?:right|correct|ok|okay|good|possible|important)$)/i;

/**
 * What a sentence means while a worksheet is open. @param o { sight: whether the page can be seen }
 * @returns { act, n, words } or null; 'try' has the answer that was said
 */
function during(said, { sight = false } = {}) {
  const t = tidy(said), raw = said.trim().replace(/[’‘]/g, "'").replace(/[.!?\s]+$/, '');
  if (!t) return null;
  for (const s of [t, raw]) {
    const hit = DURING.find(([, re]) => re.test(s)) || (sight && SHORT.find(([, re]) => re.test(s)));
    if (hit) return { act: hit[0] };
    const go = GO.exec(s);
    if (go) return { act: /\b(?:help|stuck)\b/i.test(s) ? 'helpat' : 'go', n: nOf(go[1] || go[2]) };
  }
  const x = /^x (?:is|equals|=)/i.test(raw), tried = TRY.exec(raw);
  if (tried && !NO_TRY.test(tried[1])) return { act: 'try', words: x ? `x = ${tried[1]}` : tried[1].replace(/^(?:it'?s|it is) /i, '') };
  if (LETTER.test(raw) && (sight || /option|answer|letter|choice/i.test(raw))) return { act: 'try', words: LETTER.exec(raw)[1] };
  return sight && /^(?:true|false)$/i.test(raw) ? { act: 'try', words: raw } : null;
}

// --- at any other time ---
const SHEET = '(?:work ?sheets?|practi[cs]e (?:assignments?|work ?sheets?|sheets?|tests?|exams?|problems?|questions?|exercises?|quiz(?:zes)?|papers?|set)|(?:homework|math|maths|physics|chemistry|study|review|mock|sample|training|writing|reading|grammar|vocab(?:ulary)?|spelling|word|algebra|geometry|printable) (?:assignments?|work ?sheets?|sheets?|problems?|exercises?|tests?|exams?|quiz(?:zes)?|problem sets?)|problem sets?|exercise sheets?|exercises|assignments?|mock (?:tests?|exams?)|essay (?:questions?|prompts?|topics?|practice)|(?:some )?practice)';
const QUESTIONS = '(?:(?:word|practi[cs]e|math|maths|hard|harder|easy|tricky|test|exam|different|short|quick|physics|chemistry|algebra|multiple[- ]choice|true or false|essay|fill in the blank|gap[- ]fill) )*(?:problems?|questions?|exercises?|tasks?|sums)';
const VERB = '(?:make|create|write|give|prepare|generate|build|design|put together|set|get)(?: me| us| my \\w+| him| her)?';
const ON = '(?:about|on|for|with|covering|in|to practi[cs]e|over|around|of)';
const COUNT = '(\\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|a few|some|a couple of|a dozen)';
const COUNTS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, twenty: 20, 'a few': 5, some: 0, 'a couple of': 2, 'a dozen': 12 };
const MAKE = new RegExp(`^(?:${VERB} |i (?:need|want|could use)(?: to make)? |let me have )(?:an? |some |the |another |one more |my )?((?:[\\w-]+ ){0,4}?)(${SHEET})(?:\\s*(?:,|\\b(?=${ON}\\b|from\\b|out of\\b|based\\b|using\\b|with\\b|that\\b|like\\b|and\\b|please\\b))\\s*(.*))?$`, 'i');
const BARE = new RegExp(`^(?:an? |some )?((?:[\\w-]+ ){0,3}?)(work ?sheet|practi[cs]e (?:assignment|work ?sheet|sheet|test|exam|problems|questions))s? (?:about|on|from|covering|out of) (.*)$`, 'i');
const SOME = new RegExp(`^(?:${VERB} |i (?:need|want|could use) |let me have |let's (?:do|practi[cs]e) )${COUNT} (${QUESTIONS})(?: ?(?:,|${ON}|from|out of|based on)\\b ?(.*))?$`, 'i');
const INTO = new RegExp(`^(?:turn|make|convert) (.+?) into (?:an? |some )?((?:\\w+ ){0,2}?${SHEET})(.*)$`, 'i');
const PRACTISE = /^(?:i (?:want|need|have|would like|'d like) to |let me |let's |help me )practi[cs]e (?:some |my )?(.{3,80}?)(?: (?:problems|questions|exercises))$/i;
const THEIRS = /^(?:(?:please |can you |could you )?(?:help me (?:with|do|through|finish|solve|on)|walk me through|go through|guide me through|take me through|work through|let'?s (?:do|go through|work (?:through|on)|solve)|tutor me (?:on|through)|coach me through) )(?:(?:this|these|the) (?:\w+ )?(?:work ?sheets?|assignments?|homework|exercises?|problem set|problems|questions|practice (?:test|exam)|test|quiz)(?: (?:on (?:my|the) screen|i have open|here|in front of me|with me))?)(?: (?:step by step|together|with me|please|question by question))*$/i;
const MINE = /^(?:open|show(?: me)?|go to|see|bring up|where are)(?: me)? (?:my |the |all (?:my )?)?(?:work ?sheets|practice sheets|assignments page|worksheets? page)$|^what worksheets do i have$/i;
const DO = /^(?:let's (?:do|continue|go on with|finish|start|work on)|(?:open|continue|start|resume|do|finish|go on with|go back to|work on|show me|bring up)|i want to (?:do|finish|continue)) (?:with )?(?:my |the |our |that )?(?:(last|latest|newest) )?(?:(.{2,40}?) )?(work ?sheet|practice (?:sheet|test|assignment)|assignment|problem set|problems)(?: (?:on|about) (.{2,50}))?(?: again)?$/i;
const PRINT = /^(?:(?:can you )?print (?:it|this|that|out|(?:the|my) (?:work ?sheet|assignment|test|practice test|problem set))(?: out)?(?: for me)?|(?:i want|let me have) it on paper)(.*)$/i;
const SAVE = /^(?:save|export|download|turn|make|give me|get me|open) (?:it|this|that|(?:the|my) (?:work ?sheet|assignment|test|practice test))(?: out)? (?:as|to|into|in) (?:an? )?(pdf|word|docx|word (?:document|doc|file)|pdf file)(.*)$/i;
const MORE = /^(?:(?:make|give|create)(?: me)? )?(?:(?:a |another |one )?(new|harder|easier|similar|more difficult) (?:worksheet|sheet|one|assignment|test)|another (?:worksheet|sheet)(?: like (?:it|this|that))?|a (?:new )?(?:worksheet|sheet) (?:of|with|on|about) (?:what i (?:missed|got wrong)|my mistakes))$/i;

const HARD = /\b(?:(?:a bit |a little |very |really |quite )?(?:hard(?:er)?|difficult|tough(?:er)?|challenging|advanced|tricky|demanding))\b(?! of hearing)/i, EASY = /\b(?:(?:very |really |quite |a bit )?(?:easy|easier|simple|basic|gentle)|for beginners?|beginner(?:s'?|'s)?(?: level)?)\b/i, MID = /\b(?:medium|middle|average|normal)(?: (?:level|difficulty))?\b/i;
const AGE = /\b(?:for )?(?:(?:a |an |my )?(\d{1,2})[- ]year[- ]olds?|(?:grade|year|class) (\d{1,2})|(\d{1,2})(?:st|nd|rd|th)[- ]grade(?:rs?)?|(kindergarten|elementary school|primary school|middle school|high school|college|university|beginners)(?: level| students?)?)\b/i;
const KEY = /,? ?\b(?:(?:and|with|including|incl\.?) (?:an? |the |all |its )?(?:answers?(?: key| sheet)?|solutions?|key)|without (?:an? |the )?(?:answers?|answer key|key))\b/i;
const TIME = /\b(?:for |in |that takes |of )?(?:about )?(\d{1,3}) ?(?:-| )?(?:min(?:ute)?s?)\b(?: long)?/i;
const NOTES = /\b(?:my|our|the|these|those) (?:[\w' -]{0,40} )?(?:notes?|deck|cards|flash ?cards|document|file|pdf|slides|chapter \d+|lecture|script|summary|essay|text ?book)\b|\.\w{3,4}$/i, HERE = /^(?:this|these|it|that|this (?:text|page|document|pdf|article)|(?:the |this )?(?:text )?(?:i(?:'ve)? (?:just )?(?:copied|selected))|what i(?:'ve| have)? (?:just )?(?:copied|selected)|my clipboard|the clipboard|the selected text|these notes|this text)$/i;
const WEAK = /^(?:my )?(?:weak(?:est)? (?:topics?|spots?|points?|areas?)|what i(?:'m| am) (?:weak|bad) (?:at|in)|what i(?: keep)? (?:get(?:ting)? wrong|miss(?:ed|ing)?|got wrong)|my mistakes)(?: (?:in|from|of) (.+))?$/i;
// "An assignment for Sam in my list", "a worksheet in Excel": those are other things.
const OTHER = /\b(?:excel|spreadsheet|google sheets?|(?:to-?do|task) list|reminder|calendar|timer|widget|email|mail|surveys?|interviews?|meetings?|polls?|podcasts?|questionnaires?|faqs?|customers?|clients?)\b/i;

const kindOf = (s) => (/\b(?:test|exam|quiz)/i.test(s) ? 'quiz' : /\bproblems?\b|\bsums\b|problem set/i.test(s) ? 'problems' : /\b(?:essay|writing)\b/i.test(s) ? 'essay' : /work ?sheet/i.test(s) ? 'worksheet' : 'practice');
/** Takes level, time and so on out of what is left, and what remains is the topic. */
function wants(rest, before = '') {
  let s = ` ${before} ${rest} `;
  const out = {};
  const cut = (re, fn) => { const m = re.exec(s); if (m) fn?.(m), (s = `${s.slice(0, m.index)} ${s.slice(m.index + m[0].length)}`); };
  cut(KEY, (m) => (out.key = !/without/i.test(m[0])));
  cut(AGE, (m) => (out.age = m[1] ? `${m[1]} years old` : m[2] || m[3] ? `grade ${m[2] || m[3]}` : m[4]));
  cut(TIME, (m) => (out.minutes = Math.min(180, Number(m[1]))));
  cut(new RegExp(`\\b(?:with )?${COUNT} (?:questions?|problems?|exercises?)\\b`, 'i'), (m) => (out.count = COUNTS[m[1].toLowerCase()] ?? Number(m[1])));
  cut(/\b(?:multiple[- ]choice|true or false|fill in the blank|gap[- ]fill)\b/i);
  cut(/\bfor (?:my|our|the|a) (?:\w+ )?(?:son|daughter|kids?|child(?:ren)?|class|students?|pupils?|sister|brother|friend|niece|nephew|exam|test)\b/i);
  cut(HARD, () => (out.level = 'hard'));
  if (!out.level) cut(EASY, () => (out.level = 'easy'));
  if (!out.level) cut(MID, () => (out.level = 'middle'));
  const tidyUp = (v) => v.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim().replace(/^(?:(?:and|with|please|the topic|make it|a|an|some|good|nice|really|very|for me|printable|little|short|quick|whole|new|small|,|for|about|on|of|covering|based on|using|out of|from|over|to practi[cs]e|around)\b[\s,]*|[,\s]+)+/i, (m) => (/\b(?:from|out of|based on|using)\b/i.test(m) && (out.from = true), '')).replace(/[\s,]*(?:\b(?:please|for me|and|with|make it|it should be|that is|that's|level|questions?|to print(?: out)?|for|in)\b[\s,]*|,\s*)+$/i, '').trim();
  s = tidyUp(s);
  return { ...out, about: s.replace(/^(?:how to (?:do |solve |use )?)/i, (m) => (m.length > 7 ? '' : m)) };
}

/** @returns { act, … } or null. `act`: make, theirs, page, do, print, save, more */
function understand(said) {
  const t = tidy(said);
  if (!t || t.length > 260) return null;
  if (THEIRS.test(t)) return { act: 'theirs' };
  if (MINE.test(t)) return { act: 'page' };
  const print = PRINT.exec(t), save = SAVE.exec(t), key = (s) => /\b(?:answers?|key|solutions?)\b/i.test(s) && !/without/i.test(s);
  if (print) return !print[1].trim() || KEY.test(print[1]) ? { act: 'print', key: key(print[1]), bare: !/sheet|assignment|test|problem/i.test(t) } : null;
  if (save) return { act: 'save', as: /pdf/i.test(save[1]) ? 'pdf' : 'docx', key: key(save[2]), bare: !/sheet|assignment|\btest\b/i.test(t) };
  const more = MORE.exec(t);
  if (more) return { act: 'more', how: /missed|wrong|mistakes/i.test(t) ? 'missed' : /harder|difficult/i.test(t) ? 'harder' : /easier/i.test(t) ? 'easier' : 'like', bare: !/worksheet|sheet|assignment/i.test(t) };
  const go = DO.exec(t);
  if (go) return { act: 'do', name: [go[2], go[4]].filter(Boolean).join(' ').replace(/^(?:my|the|that|this)\b\s*/i, ''), last: !!go[1], sure: /work ?sheet|practice/i.test(go[3]) };
  const into = INTO.exec(t), some = SOME.exec(t), made = !into && !some && (MAKE.exec(t) || BARE.exec(t)), practise = PRACTISE.exec(t);
  if (into || some || made || practise) {
    const [rest, before, what] = into ? [into[3], '', into[2]] : some ? [some[3] || '', '', some[2]] : made ? [made[3] || '', made[1], made[2]] : [practise[1], '', 'practice'];
    if (OTHER.test(t) || (/^(?:some )?practi[cs]e$|^exercises$/i.test(what.trim()) && !practise && !into && (!/^(?:give me|i (?:need|want|could use)|let me have|make me|create me)\b/i.test(t) || /^(?:with|at|for (?:the )?(?:team|band|choir))\b/i.test(rest))) || /\b(?:list|plan|copy|note|photo|picture|folder|file) of$/i.test((made && made[1] || '').trim()) || (some && /^questions?$/i.test(some[2]) && !some[3])) return null;
    const w = wants(rest, before), about = into ? into[1].trim() : w.about.replace(/^(?:sheet|paper)s?\b/i, '').trim(), subject = /\b(homework|math|maths|physics|chemistry|grammar|vocab(?:ulary)?|spelling|algebra|geometry|reading|word)\b/i.exec(what)?.[1];
    const count = some ? COUNTS[some[1].toLowerCase()] ?? Number(some[1]) : w.count, weak = WEAK.exec(about);
    const how = { act: 'make', kind: kindOf(what), level: w.level || (HARD.test(what) ? 'hard' : EASY.test(what) ? 'easy' : ''), count: count || 0, minutes: w.minutes || 0, age: w.age || '', key: !!w.key, only: /multiple[- ]choice/i.test(t) ? 'choice' : /true or false/i.test(t) ? 'true' : /fill in the blank|gap[- ]fill/i.test(t) ? 'gaps' : '' };
    if (weak) return { ...how, weak: true, name: weak[1] || '' };
    if (HERE.test(about)) return { ...how, here: true, copied: /copied|clipboard/i.test(about), ...(/^(?:that|it)$/i.test(about) && { that: true }) };
    // "Chapter 3" alone may be a topic, but there may be a document of that name.
    if (NOTES.test(about) || /^chapter \d+$/i.test(about)) return { ...how, notes: true, name: about.replace(/^(?:my|our|the|these|those)\s+/i, ''), sure: !/^chapter/i.test(about) };
    const topic = [subject && !/^(?:homework|word|reading)$/i.test(subject) && !new RegExp(subject, 'i').test(about) ? subject : '', about].filter(Boolean).join(': ');
    const word = /(?:^|[\s,]+)(?:in|as) (?:a |an )?(?:microsoft |ms )?(?:word|pdf|docx)(?: (?:document|doc|file))?$/i;
    return { ...how, topic: topic.replace(word, ''), ...(word.test(topic) && !/pdf/i.test(topic) && { word: true }) };
  }
  return null;
}

module.exports = { understand, during };
