'use strict';
// "Elaborate." "I still don't get it." "Give me an example." What somebody wants who has just been told something and
// wants more of it, understood on this machine. Only whole sentences count: "give me an example of a haiku" is a request
// of its own, and "I don't understand this error" is about something else.
const { remembered, understood } = require('../later');
const { Opened } = require('../opening');

const OPENING = /^(?:(?:hey |hi |ok(?:ay)? )?bob|ok(?:ay)?|alright|all right|right|so|um+|uh+|hm+|well|wait|sorry|oh|yeah|yes|no|but|and|now|please|just|maybe|actually|thanks|thank you|cool|great|interesting|(?:can|could|would|will) you(?: please| maybe| just| also)?|can we|(?:i want|i'd like|i would like|i need) you to|do you think you could|would you mind|go ahead and|let's|try to|try and)\s+/;
const CLOSING = /\s+(?:please|for me|to me|bob|now|thanks|thank you|then|if you can|if possible|though|real quick|quickly)$/;
/** Without the words around it that say nothing. */
const plain = remembered((text) => {
  let t = String(text).toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"]/g, '').replace(/[.!?,;:]+/g, ' ').replace(/\s+/g, ' ').trim(), before;
  do (before = t), (t = t.replace(OPENING, '').replace(CLOSING, '').trim());
  while (t !== before);
  return t;
});

const PIECE = '(?:part|bit|step|scene|point|section|answer|one|thing|sentence|explanation|concept|idea|topic|process|picture)';
const IT = `(?:it|this|that|these|those|them|(?:all|any|some|most) of (?:it|this|that)|everything|(?:this|that|the)(?: last| previous| first| whole| same)? ${PIECE}|what you (?:just )?(?:said|told me|explained|meant|showed(?: me)?)|how (?:it|that|this) (?:all )?works|the reason|the details)`;
const BIT = '(?:(?:just )?(?:a (?:bit|little)(?: bit)?|a lot|much|some|even|way|slightly) )?';
const MORE = `${BIT}(?:more|further|deeper|better|more in[- ](?:depth|detail)|in (?:${BIT}more |greater |further |full |much more )?(?:detail|depth)|with ${BIT}more details?|more (?:deeply|thoroughly|fully|closely)|thoroughly|properly|in ${BIT}more details?)`;
const EASY = '(?:simple|simpler|plain|easy|easier|basic|normal|everyday|layman\'?s?)(?: enough)?';
const YOUNG = '(?:(?:a )?(?:five|5|six|6|seven|7|eight|8|nine|9|ten|10|twelve|12)(?:[- ]years?[- ]olds?)?|(?:a |an )?(?:complete |total |absolute )?(?:kid|child|beginner|baby|idiot|dummy|toddler|newbie|noob)|new to (?:this|it)|in (?:first|second|third|fourth|fifth) grade|(?:in )?(?:kindergarten|elementary school))';
const TELL = '(?:explain|describe|say|put|tell me|tell|teach me|show me|show|phrase|break down|go over|go through|do)';
const whole = (...alts) => new Opened(`^(?:${alts.join('|')})$`);

// `weak`: it may as well be a small question about the last answer, or belong to something else.
const RULES = [
  { kind: 'simpler', re: whole(
    `(?:${TELL} )?(?:${IT} )?(?:to me )?(?:like|as if|as though) (?:i'm|i am|i was|i were|you would to|you'd to|to|you're talking to|for) ${YOUNG}`, `${TELL} (?:${IT} )?(?:to|for) ${YOUNG}`, 'eli ?5', `${BIT}(?:simpler|easier|less (?:technical|complicated|complex))`,
    `(?:simplify|dumb down|water down)(?: ${IT})?(?: ${BIT}more)?`, `(?:simplify|dumb|water|tone) ${IT}(?: ${BIT}(?:down|more))?`, `make ${IT} ${BIT}(?:simpler|easier|less (?:technical|complicated))(?: to (?:understand|follow))?`,
    `${TELL} (?:${IT} )?${BIT}(?:more simply|simpler|simply|easier|in an? (?:simpler|easier|simple|easy) way|less technically)`, `(?:${TELL} )?(?:${IT} )?(?:in|with|using) ${BIT}(?:more )?${EASY} (?:words|terms|english|language)`,
    `(?:a |the )?${EASY} (?:version|explanation|words|way)`, `(?:${IT}|that's|this is|it's|it is|that is|that was|you're|this|you are)(?: is| was| sounds)?(?: still| way| a (?:bit|little))* too (?:complicated|complex|hard|difficult|technical|advanced|much)`, 'too (?:complicated|complex|hard|difficult|technical|advanced|many (?:big|hard|difficult|long) words)',
    `is there an? (?:simpler|easier) (?:way|explanation)(?: to (?:explain|say|put|see) ${IT})?`, `give me (?:a|the) ${EASY} (?:version|explanation)`, `what does ${IT} mean in ${EASY} (?:words|terms|english|language)`) },
  { kind: 'lost', re: whole(
    `i (?:still |really |just )*(?:don't|do not|didn't|did not|can't|cannot|couldn't) (?:really |quite |fully |even |actually |still |entirely )*(?:get|understand|follow|grasp|see)(?: (?:${IT}|the .{3,30} (?:part|bit)|you))?(?: (?:at all|yet|still|either|fully|completely))*(?: (?:explain|try|say) (?:${IT} )?(?:again|once more|differently|(?:in )?(?:another|a different) way))?`,
    `i(?:'m| am) (?:still |really |so |totally |a (?:bit|little) |kind of |completely )*(?:confused|lost|puzzled|stuck|not (?:following|getting (?:it|this|that)|with you|sure i (?:get|understand|follow)(?: ${IT})?))(?: (?:by|with|on|about) ${IT})?`,
    `(?:you(?:'ve| have)? |${IT} |that )(?:just |completely |totally )?(?:lost|confuses|confused) me(?: there)?`, `(?:${IT} )?(?:still )?(?:makes no|doesn't(?: really)? make(?: any| much)?|didn't(?: really)? make(?: any| much)?|does not make(?: any)?) sense(?: to me| yet)?`, `(?:it's|it is|that's|this is) (?:still )?not (?:clicking|clear)(?: to me| yet)?`, `(?:${IT} )?(?:went|flew|goes) (?:right |way |straight )?over my head`,
    `(?:that|it|this) (?:doesn't|didn't) (?:really )?help`, `i(?:'m| am) none the wiser`, `(?:help|get) me (?:to )?understand(?: ${IT})?`) },
  { kind: 'exam', re: whole(
    `(?:${TELL} )?(?:${IT} )?(?:in (?:full |more |great )?(?:detail|depth) |properly |thoroughly |again )?(?:for|as if for) (?:an?|my|the)(?: \\w+){0,2} (?:exam|test|finals?|midterm|quiz)`, `i (?:have|need|want)(?: to (?:know|learn|understand))? (?:${IT} for )?(?:an?|my|the)(?: \\w+){0,2} (?:exam|test|finals?|midterm)(?: (?:on|about) ${IT})?(?: (?:tomorrow|soon|next week|on \\w+|this week))?`,
    `(?:${TELL} )?(?:${IT} )?(?:at|on) (?:an? )?(?:exam|university|college|degree|a[- ]level|advanced|expert|high school) level`, `what (?:do|would|should) i (?:need to |have to )?(?:know|remember|write)(?: about ${IT})? (?:for|in) (?:an?|my|the) (?:exam|test)`, `(?:${TELL} )?(?:${IT} )?like (?:i'm|i am) (?:an? )?(?:expert|university student|college student|grad student|phd student|engineer|scientist|doctor|professor)`) },
  { kind: 'example', re: whole(
    `(?:(?:give|show|tell) me |can i (?:have|get|see) |i(?:'d like| need| want) |do you have |is there |what(?:'s| is| would be) |how about |have you got |use |with )?(?:an?|another|one more|some|any|a few|one)?(?: (?:more|other|good|quick|real|concrete|practical|real[- ]life|real[- ]world|simple|specific|everyday|worked|different))* ?examples?(?: (?:of|for|from) (?:${IT}|real life|everyday life|daily life))?(?: (?:with|using) (?:real )?numbers)?`,
    `${TELL} (?:${IT} )?(?:with|using|by|on) (?:an?|another|some|a few)(?: (?:good|real|concrete|practical|real[- ]life|real[- ]world|simple|specific|worked))* examples?(?: (?:with|using) (?:real )?numbers)?`, 'for (?:example|instance)', 'such as(?: what)?', 'like what(?: for example)?', `(?:what|how) (?:does|would) ${IT} (?:look(?: like)?|work|mean) in (?:practice|real life|the real world)`, `(?:how|where|when) (?:do|would|can|could) (?:i|you|we|people) (?:actually |ever )?use ${IT}(?: in (?:practice|real life|the real world))?`, `(?:${TELL} )?(?:${IT} )?with (?:real |actual |concrete )?numbers`) },
  { kind: 'analogy', re: whole(`(?:(?:give me|use|is there|do you have|make|what(?:'s| is)|with) )?(?:an?|another|some|a good|a better|a simple)? ?(?:analogy|metaphor|analogies|comparison from everyday life)(?: (?:for|of) ${IT})?`, `${TELL} (?:${IT} )?(?:with|using) (?:an?|another|some) (?:analogy|metaphor|comparison)`, `compare ${IT} (?:to|with) something (?:i know|everyday|simple|familiar|from everyday life|from daily life)`, `what (?:is|can i compare) ${IT} (?:like|to|with)`) },
  { kind: 'steps', re: whole(
    `(?:show me|teach me|explain|draw) ${IT} (?:visually|with (?:pictures|visuals|a diagram)|as a visual lesson)`, 'help (?:me )?more',
    `(?:(?:walk|take|talk|lead|guide) me|go|run me|run) through ${IT}(?: again)?(?: (?:step by step|slowly|one step at a time|bit by bit|in steps))*`, `(?:${TELL} )?(?:${IT} )?(?:again )?(?:slowly )?(?:step[- ]by[- ]step|one step at a time|one thing at a time|bit by bit|piece by piece|in (?:small |smaller |little |easy )?steps)`, `break (?:${IT} down|down ${IT})(?: (?:for me|into (?:small |smaller |easy )?(?:steps|parts|pieces)|step by step|further|more|a (?:bit|little)(?: bit)? (?:more|further)))*`, 'more slowly step by step') },
  { kind: 'another', re: whole(
    `${TELL} (?:${IT} )?(?:again|differently|once more|one more time|(?:in |some )?(?:an?other|a different|some other) way|(?:in|with|using) (?:other|different) words|from (?:an?other|a different) (?:angle|side))(?: (?:but )?(?:differently|(?:in )?(?:another|a different) way|(?:in|with) (?:other|different) words))?`, '(?:in|with) (?:other|different) words', `(?:try |use |give me |do |have |is there )?(?:an?other|a different) (?:way|explanation|angle|approach|perspective)(?: (?:to|of) (?:explain|explaining|say|saying|see|seeing|put|putting|look at|looking at|think about|thinking about) ${IT})?`, `rephrase(?: ${IT})?`, `try (?:again|(?:explaining )?${IT} (?:again|differently))`) },
  { kind: 'compare', re: new RegExp(`^(?:how (?:does|do|is|are) ${IT} (?:compare[ds]?|different|similar|related|relate) (?:with|to|from|than) (.{2,60})|compare ${IT} (?:with|to|and|against) (.{2,60})|what(?:'s| is) the difference (?:between|from) ${IT} (?:and|to|with|from) (.{2,60})|(?:is|isn't) ${IT} (?:just )?the same (?:thing )?as (.{2,60}))$`) },
  { kind: 'meaning', re: new RegExp(`^(?:what (?:do|did) you (?:actually |really |even |exactly )?mean(?: (?:by|with) ${IT})?(?: exactly)?|what (?:does|did) ${IT} (?:actually |really |even |exactly )?mean(?: exactly)?|meaning(?: what)?|what (?:is|was) that supposed to mean|clarify(?: ${IT})?|(?:make|be) (?:${IT} )?(?:more clear|clearer))$`) },
  { kind: 'why', weak: true, re: whole(`why(?: (?:is|was|does|did) ${IT}(?: (?:so|happen|work|like (?:that|this)|the case|important|matter|true|needed|necessary|work like that|happen like that|exactly))*| not| so| exactly)?`, 'how (?:come|so)', `(?:what(?:'s| is) )?the reason(?: (?:for|behind) ${IT})?`, `what (?:causes|makes|caused) ${IT}(?: (?:happen|work|so|do that))?`, `${TELL} (?:me )?why(?: (?:that|it|this) (?:is|happens|works))?(?: so| like that)?`, `why does ${IT} matter`) },
  { kind: 'deeper', re: whole(
    `elaborate(?: ${MORE})?(?: (?:on|upon) ${IT})?(?: ${MORE})?`, `(?:explain|describe|teach me)(?: ${IT})? ${MORE}(?: (?:about|on) ${IT})?`, `(?:tell|show|give|teach) me (?:${BIT}more (?:details?|depth|info|information|background|explanation|specifics)|(?:the |all the )details)(?: (?:about|on|of|for) ${IT})?`, `(?:${BIT}more |further |greater |some )(?:details?|depth|info|information|background|specifics|explanation)(?: (?:about|on|of) ${IT})?`,
    `(?:go|get|dig|dive|drill|look) (?:${BIT}(?:deeper|further|more in depth|more in-depth)|(?:a|one|another|two) levels? (?:deeper|down|further)|into (?:${BIT}more |greater |further |much more )?(?:detail|depth|details)|into ${IT}(?: ${MORE})?|in depth|down (?:one|a|another) level)(?: (?:on|into|with|about|in) ${IT})?`, 'deep(?:er)?(?: dive)?', `in ${BIT}(?:more |greater |further )?(?:detail|depth)`, `(?:expand|expound|build)(?: (?:on|upon))? ${IT}(?: ${MORE})?`, `expand ${MORE}`, `flesh ${IT} out`, `be ${BIT}more (?:specific|detailed|precise|exact)(?: about ${IT})?`,
    `i(?:'d like to|'d love to| want to| would like to| need to|'m curious to) (?:know|understand|learn|hear) (?:${IT} )?${MORE}(?: (?:about|on|of) ${IT})?`, `(?:unpack|untangle) ${IT}(?: ${MORE})?`, '(?:(?:give|tell) me |i(?:\'d like| want| need) )?the (?:long|full|whole|detailed|complete|deep) (?:version|explanation|story|answer)', 'take me (?:deeper|further)(?: (?:in|into (?:it|this|that)))?', `give me an? (?:deeper|fuller|longer|better|proper|thorough|(?:more )?(?:detailed|in-depth|thorough|complete)) (?:explanation|version|answer|look)`, `i(?:'d like| want| need| would like)(?: to)? (?:really|fully|properly|truly|actually) (?:to )?(?:understand|get|grasp) ${IT}`,
    `i(?:'d like| want| need| would like) ${BIT}more (?:details?|depth|info|information|explanation)(?: (?:about|on) ${IT})?`, `(?:help me )?understand(?:ing)? ${IT} ${MORE}`, `(?:say|speak) ${BIT}more about ${IT}`, `(?:explain|describe) (?:more|further)`, `how does ${IT} (?:actually |really )?work(?: exactly| in detail| under the hood)?`, `what(?:'s| is) (?:really |actually )?(?:going on|happening)(?: (?:inside|underneath|behind the scenes|under the hood|there))`) },
  { kind: 'on', weak: true, re: whole(`tell me ${BIT}more(?: (?:about|on) ${IT})?`, `(?:say )?${BIT}more`, 'go on', 'continue', 'keep going', 'carry on', 'what else(?: (?:is there|should i know|can you tell me))?(?: about (?:it|this|that))?', 'and then(?: what)?', '(?:what(?:\'s| is| comes) )next', 'is there more(?: to (?:it|this|that))?', '(?:is that|that\'s) (?:all|it)') },
];
const STEP = /^(.*?)\s*(?:\b(?:on|about|of|for|into|with|in)\s+)?(?:the )?(?:step|scene|part|number|chapter) (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)$/, COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

/**
 * What they want more of, and how.
 * @returns { kind, weak, about, i } or null: `about` is what it is to be compared with, `i` the step they name
 */
const moreOf = understood((text) => {
  const t = plain(text);
  if (!t || t.length > 140 || /^(?:say|repeat) (?:it|that|this)(?: again| once more)?$/.test(t)) return null; // the same words once more, and no new explanation
  for (const { kind, re, weak = false } of RULES) {
    const m = re.exec(t);
    if (m) return { kind, weak, about: kind === 'compare' ? m.slice(1).find(Boolean) || '' : '' };
  }
  // "Explain step two more simply", "an example for step 3"
  const at = STEP.exec(t) || (/\b(?:step|scene|chapter) /.test(t) && STEP.exec(t.replace(/^(.*?)\s*((?:the )?(?:step|scene|chapter) \w+)\s+(.+)$/, '$1 that $3 $2')));
  if (!at) return null;
  const found = [at[1], `${at[1]} that`].map((s) => (s.trim() ? moreOf(s) : null)).find(Boolean) || (/^(?:explain|tell me (?:more )?about|more (?:on|about)|go deeper|deeper)$/.test(at[1]) ? { kind: 'deeper', weak: false, about: '' } : null);
  return found && found.kind !== 'on' ? { ...found, i: (Number(at[2]) || COUNT.indexOf(at[2]) + 1) - 1 } : null;
});

/** "What if there was no gas in it?" A question that turns on something in the explanation. */
const WHATIF = /^(?:what (?:if|(?:would |will )?happens? (?:if|when)|about when|would change if|would it look like if)|suppose|imagine) (.{4,100})$/;
const WITHOUT = /^what (?:would|will) happen (without .{3,60})$/;
const supposed = (text) => (WHATIF.exec(plain(text)) || WITHOUT.exec(plain(text)))?.[1] || '';

/** Was it something one can want explained, and not a thing that has been done for them? */
const KNOWING = /\b(?:explain|what(?:'s| is| are| was| were| does| do| causes?| happens)|why|how (?:do|does|did|is|are|can|come|much|many|long|far)|who|when|where|which|difference|mean|meaning|define|tell me|teach|describe)\b/i;
const telling = (asked, answer) => String(answer).length >= 60 && (KNOWING.test(String(asked)) || String(answer).length > 220);

module.exports = { moreOf, supposed, telling, plain };
