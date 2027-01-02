'use strict';
// What people say to him that is no request yet: "help", "what can you do", "okay", "are you done yet",
// "hurry up", "I can't hear anything", "oh dear, I clicked the wrong thing". Each has one exact answer on this
// PC, or one good question. Only tells which it is; the answers are in ../parts/around.js.
const { remembered } = require('../later');
const { straight } = require('../language');
const { linear } = require('../linear');

const FRONT = /^(?:(?:hey|hi|hello|ok|okay|so|and|um+|uh+|oh|ah|well|please|sorry|listen|bob|oh dear|oh no|oops|whoops|ugh|dear|honestly|seriously|wait)(?=[\s,.!])[\s,.!]+)+/i;
const BACK = /(?:[\s,.!]+(?:please|bob|then|now|mate|dear|love|thanks|thank you|today))+$/i;
const flat = (text) => {
  const t = straight(text).replace(/[.!?…\s]+$/, ''), s = t.replace(FRONT, '').replace(BACK, '').trim();
  return s || t;
};

const HERE = '(?:this|here|that|it|this (?:page|program|app|document|file|sheet|email|window|website|site|screen|picture|video|pdf))';
const KINDS = [
  // --- what he can do ---
  ['can', new RegExp(`^(?:what (?:else |all |other things )?(?:things )?can (?:you|i)(?: (?:all|actually|even|really))? (?:do|ask(?: you)?|help(?: me)?|say(?: to you)?)(?: (?:to do|for|with))?(?: for me)?(?: (?:with|on|in) (?:${HERE}))?|what (?:should|could|do|shall) i (?:say|ask)(?: (?:to )?you)?(?: (?:to do|for))?|how (?:do|can|should) i (?:use|talk to|work with) you|what are you (?:able to do|good at|for|capable of)|what do you do|how can you help(?: me)?(?: (?:with|in|on) (?:${HERE}))?|(?:give|show) me (?:some )?(?:ideas|examples)(?: of what you can do| of what i can (?:ask|say))?|what else(?: is there| do you do)?)$`, 'i')],
  ['help', new RegExp(`^(?:help(?: me)?(?: (?:with|on) (?:${HERE}))?|i(?:'?m| am)? (?:need|could use|want|stuck and need)(?: some| your| a (?:bit|little) of)? help(?: (?:here|with (?:${HERE})))?|(?:can|could|will|would) you help(?: me)?(?: out)?(?: (?:here|with (?:${HERE})))?|i(?:'?m| am) stuck(?: here| on this| with this)?)$`, 'i')],
  // --- how it stands ---
  ['still', /^(?:why (?:are you(?: being)?|is (?:it|this|that)) (?:so |this |that )?(?:slow|taking (?:so |this |that )?long)|why (?:does|do) (?:it|this|you) (?:take|need) (?:so |this |that )?long|are you (?:nearly |almost |still )?(?:done|finished|ready|busy|working(?: on it)?|at it|stuck)(?: yet| with (?:it|that|this))?|(?:is (?:it|that|this)|did (?:it|that)) (?:nearly |almost )?(?:done|finish(?:ed)?|ready)(?: yet)?|(?:is|what(?:'s| is)|are) (?:any ?thing|still|you|there anything)(?: still)? running(?: right)?|what(?:'s| is) (?:still )?(?:running|going on)(?: right)?|what are you (?:doing|up to|working on|busy with)(?: right)?|how(?:'s| is) it (?:going|coming along)(?: with (?:it|that))?|how much longer|how long (?:is this going to|will (?:it|this|you)|does (?:it|this)) take|why (?:is|does|are) (?:this|it|you) (?:taking?|being)(?: you)? (?:so (?:long|slow)|forever|ages)|what(?:'s| is) taking (?:you )?so long|(?:is|did) (?:anything|something) (?:happening|happen)|where are we(?: with (?:it|this|that))?)$/i],
  ['did', /^(?:what (?:did|have) you (?:just |actually )*(?:do|done|change|changed|press|pressed|click|clicked|open|opened)(?: (?:there|here|now|just now))?|what(?: did you (?:last do|do last)|(?: was| is|'s) the (?:last|latest) thing (?:that )?you(?:'ve| have)? (?:did|done|changed))|what (?:was|is) that(?: just now)?|what(?:'s| has)? just happened(?: there)?|what happened(?: (?:there|just now))?)$/i],
  ['faster', /^(?:(?:please )?hurry(?: up)?|(?:come|go) on|faster|(?:be )?quick(?:er|ly)?|get on with it|(?:can|could) you (?:hurry(?: up)?|be (?:quicker|faster)|go faster)|you(?:'re| are) (?:so |too |very |really )*slow|(?:chop|come on) (?:chop|come on)|i(?:'m| am) waiting|i haven'?t got all day|just do it|do it)$/i],
  ['hears', /^(?:are you (?:even |still |actually )*(?:listening|there|awake|paying attention)(?: to me)?|(?:can|do) you (?:even |still |actually )?hear me|did you (?:get|hear|catch) that|hello\W*(?:anyone|anybody) (?:there|home))$/i],
  ['privacy', /^(?:(?:are|do) you (?:always|constantly|secretly )?(?:listening|listen|recording|record|spying|spy)(?: (?:to|on))?(?: (?:me|us|everything(?: i say)?|my (?:room|conversations?)))?(?: (?:all the time|all day|constantly|always|right now))?|when (?:are|do) you listen(?:ing)?|(?:is|does) (?:the|your) mic(?:rophone)? (?:always )?(?:on|listening|recording)(?: all the time)?|who (?:can hear|hears|listens to) (?:me|us|what i say)|what happens (?:with|to) what i say)$/i],
  // --- a word with nothing in it ---
  ['okay', linear(/^(?:(?:ok(?:ay)?|alright|all right|right|fine|cool|got it|i see|gotcha|understood|noted|good|sure|fair enough|sounds good|makes sense|very well|mm+|mhm+|uh[ -]?huh)[\s,.!]*)+$/i)],
  ['yes', /^(?:(?:yes+|yeah+|yep|yup|yes please|go ahead|do it|please do)[\s,.!]*)+$/i],
  ['no', /^(?:(?:no+|nope|nah)[\s,.!]*)+$/i],
  // --- something is wrong with the PC, and there is one thing to try ---
  ['silent', /^(?:i can(?:'?t| ?not) hear (?:any ?thing|a thing|any sound|the (?:sound|video|music|film|movie)|it)|(?:there(?:'s| is)|i(?:'ve| have)? (?:got|have)) no (?:sound|audio)(?: (?:at all|coming out(?: of (?:this|it|here|the (?:speakers?|computer|pc|laptop|thing))(?: thing)?)?|on (?:this|the|my) (?:thing|computer|pc|laptop|video)|any ?more))*|no (?:sound|audio)|why (?:is there|do i have|have i got|can'?t i hear) (?:no|any)? ?(?:sound|audio|anything)|(?:the |my )?(?:sound|audio|speakers?) (?:is|are|has|have)(?:n'?t| not)? ?(?:working|gone|stopped(?: working)?|broken|off|coming out|dead)(?: (?:any ?more|again))?|(?:the )?(?:sound|audio) (?:doesn'?t|does not) work)$/i],
  ['volume', /^(?:what(?:'s| is)|how (?:loud|high|low) is) (?:the |my )(?:volume|sound)(?: (?:at|on|set (?:to|at)|level))?(?: right now)?$|^how loud is (?:it|the (?:pc|computer|laptop))$/i],
  ['window', /^(?:open|show(?: me)?|bring up|go to) (?:your|bob's) (?:own )?(window|settings|options|preferences)$/i],
  ['slip', /^(?:i (?:think i |must have |have |'ve )?(?:just |accidentally |only |may have )*(?:clicked|pressed|hit|deleted|removed|erased|typed|moved|changed|messed up|did|broke) (?:on )?(?:the wrong (?:thing|button|key|one|file|line|word)|something(?: (?:wrong|important))?|it|that|this|everything)(?: (?:by (?:accident|mistake)|accidentally|i (?:didn'?t|did not) (?:mean|want)(?: to)?))?|(?:that|this|it) was (?:an accident|a mistake|by (?:accident|mistake))|i (?:didn'?t|did not) mean to (?:do that|click (?:that|it)|press (?:that|it)|delete (?:that|it)))$/i],
  ['noalarm', /^(?:cancel|delete|remove|turn off|switch off|stop|clear|get rid of) (?:the|my|that|all my|all the|all) alarms?$/i],
];

/** @returns 'can', 'help', 'still' ..., or '' when it is something else */
const around = remembered((text) => {
  const t = flat(text);
  if (/^(?:no+|nope|nah)\b\W*(?:thanks?|thank you|ta)\b/i.test(straight(text).trim()) && t.length < 6) return 'okay';
  return t.length > 90 ? '' : KINDS.find(([, re]) => re.test(t))?.[0] || '';
});

const lower = (s) => (/^(?:I|TV|PC|PDF)\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const quoted = (list) => {
  const q = list.map((s) => `“${lower(s.replace(/[.\s]+$/, ''))}”`);
  return q.length > 1 ? `${q.slice(0, -1).join(', ')} or ${q.at(-1)}` : q[0];
};

// Two at a time, the ones that save the most first. "What else" goes on with the next.
const TOURS = [
  ['Anything you do on this PC, in your own words.', ['Find the invoice from March and mail it to Sam', 'Make a table of these prices']],
  ['I keep an eye on time and on lists.', ['Remind me at five to call the dentist', 'Put a checklist for moving on my screen']],
  ['I look things up while you go on working, and bring back the result.', ['Compare three laptops under 800 dollars', 'What’s on my calendar tomorrow']],
  ['I can watch for something, remember what you had open, and help you learn.', ['When an invoice lands in Downloads, move it to Invoices', 'Quiz me on these notes']],
  ['I explain and draw on your screen as well.', ['Show me how to freeze the top row', 'Draw how a heat pump works']],
];

module.exports = { around, flat, quoted, TOURS };
