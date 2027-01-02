'use strict';
// What people ask about the time that a job takes, and how they want to be called when it is over. See ../parts/times.js.
const { understood } = require('../later');
const { Opened } = require('../opening');
const HEY = '^(?:(?:so|and|but|hey|ok|okay|um|uh|bob)[, ]+)*', END = '(?: please| now| about| roughly| do you think| you think)*$';
const IT = '(?:that|this|it|you|the (?:job|task|thing|rest|search|research|download list)|all (?:of )?(?:that|this|it)|everything)';
const re = (s, end = END) => new Opened(HEY + s + end, 'i');
const LONG = [
  re(`(?:roughly |about )?how (?:much )?long(?:er)?(?: (?:is|will|does|would|might|should|do you think)(?: (?:it|that|this) (?:will|is going to))?)?(?: ${IT})?(?: (?:still |going to |gonna |usually |probably )*(?:take|need|be|run|last|go))?(?: you)?(?: to (?:finish|be done|be ready|go))?`),
  re(`how long (?:have|do) (?:i|we)(?: still)? (?:got|have)(?: to wait)?`), re(`how (?:much|many) (?:more )?(?:time|minutes|longer)(?: (?:is|are) (?:there )?)?(?: (?:left|more|to go|remaining|will (?:it|that|this|you) (?:still )?(?:take|need)))?`),
  re(`(?:when|by when|what time) (?:will|are|is|do you think)(?: ${IT})(?: will)?(?: be| going to be)? (?:done|finished|ready|over|through|complete)`), re(`when (?:do|will) you (?:finish|get (?:it )?done)(?: (?:that|this|it))?`),
  re(`(?:what(?:[’']s| is) (?:the|your) |any |got an? |give me (?:an? |the )?)?(?:eta|time estimate|estimate)(?: (?:on|for) ${IT})?`), re(`(?:tell me|say|do you know|can you (?:say|tell(?: me)?)|any idea|let me know) how (?:much )?long(?:er)? (?:(?:that|this|it|you)(?:[’']ll| will|[’']s going to| is going to| still)? ?(?:takes?|needs?|be)?)`),
];
LONG.push(
  re(`how long(?:[’']s| is| will)?(?: ${IT})?(?: (?:gonna|going to|gunna))(?: ${IT})?(?: (?:take|be|need|last))(?: you)?`), re(`how long (?:is |have you )?(?:left|to go|remaining|got left)`), re(`how long (?:until|till|before) (?:you(?:[’']re| are)|(?:it|this|that)(?:[’']s| is)) (?:done|finished|ready|through|over)`), re(`how long (?:do|will) you (?:still )?need(?: for (?:it|that|this))?`),
  re(`(?:when|what time)(?:[’']s| is| are) ${IT}(?: (?:gonna|going to|gunna))? be (?:done|finished|ready|over|through)`), re(`(?:is|are) ${IT} (?:gonna|going to|gunna) (?:take|be) (?:(?:a |very |much |too )*long(?:er)?|a while|ages|forever)`), re(`will ${IT} (?:take|be) (?:(?:very |much |too )*long(?:er)?|a while|ages)`),
);
const NOT_LONG = /^(?:how long|how long is|how much longer than|how much more|how many minutes)$/i;
const TOOK = re(`how long (?:did|has) (?:it|that|this|the last (?:one|job)) (?:take|taken)`);
const FAR = [re(`how far(?: along| on)? (?:are you|is (?:it|that|this)|have you (?:got(?:ten)?|come))(?: (?:along|with (?:that|this|it)))?(?: by)?`), re(`(?:how much|how many)(?: (?:steps|parts|of it))? (?:is |are |have you )(?:done|left|to go|finished)`), re('(?:are you )?(?:nearly|almost|halfway) (?:done|there|finished|through)(?: yet)?'), re('(?:are we|we) (?:nearly |almost |halfway )?(?:done|there|finished|through)(?: yet)?'), re('you (?:done|finished|ready)(?: yet)?'), re('(?:what|how many) (?:percent(?:age)?|per cent)(?: (?:done|finished|complete))? (?:are you(?: at| through)?|is (?:it|that|this)(?: at)?|have you (?:got|done))(?: (?:done|finished|through|with (?:it|that)))?')];
const LATER = re(`(?:tell me|let me know|say so|warn me|give me a shout|shout) (?:if|when|in case|as soon as|should) (?:it|that|this|you)(?:[’']s going to|[’']ll| will| is going to)?(?: be)? (?:takes?|taking|gets?|run(?:s|ning)?|need(?:s|ing)?)? ?(?:(?:a )?(?:lot |bit |much )?longer|late|over|more time)(?: than .{2,40})?`);
const SLOW = re(`(?:which|what)(?: kinds?)?(?: of)?(?: (?:your|the|my))? ?(?:jobs?|things|tasks|kinds of (?:jobs|things))?(?: do you)? ?(?:are|is|takes?|do|find)(?: you)?(?: the)? (?:slow(?:est)?|long(?:est)?|most time)(?: to do)?`);
const HOLDS = [
  ['quick', /^(?:(?:just )?(?:take|do it|go|use|try)(?: it)? (?:the |a )?(?:quick(?:er|est)?|short(?:er|est)?|fast(?:er|est)?) (?:way|route|version|one)|(?:the )?quick(?:er)? (?:way|one)(?: please)?|cut (?:it|corners|some corners)(?: short)?)$/i],
  ['stop', /^(?:(?:just )?(?:stop|finish|end|wrap up|leave it|call it a day)(?: (?:it|there|now|here))?(?: and (?:give|show|tell) me)? ?(?:with|at)? (?:what(?:[’']s there| is there| you(?:[’']ve got| have(?: got)?| found)|ever(?:[’']s there| you have)?)(?: so far| by now| already| now)?)|(?:give|show) me what you(?:[’']ve got| have)(?: so far| by now| already)?|that[’']s enough,? (?:give|show|tell) me what you have|wrap (?:it )?up(?: now)?)$/i],
  ['on', /^(?:(?:yes,? )?(?:go on|keep going|carry on|continue|go ahead|take your time|that[’']s (?:fine|ok|okay|alright)|fine|no problem|keep at it|let it run|just go on|finish it(?: properly)?|do it properly))$/i],
];
const CALL = /^(?:please )?(?:call|tell|notify|ping|signal|alert|let) me (?:know )?(?:(?:with|by|using|through) )(?:an? |the |your )?(sound|chime|beep|ding|tone|noise|ping|word|words|voice|speech|light|flash|glow|flash of light)(?: (?:and nothing else|only|instead))?(?: (?:when|once|as soon as|whenever) (?:you(?:[’']re| are)|(?:it|that|a job|the job|something|jobs)(?:[’']s| is| are)?) (?:done|finished|ready|over|through))?$/i;
const CALL_2 = /^(?:when|once|whenever|as soon as) (?:you(?:[’']re| are)|(?:it|that|a job|the job)(?:[’']s| is)) (?:done|finished|ready),? (?:just )?(?:(?:make|play|give me) (?:an? |the )?(sound|chime|beep|ding)|(flash|light up|blink|say so|tell me|speak up|say it))$/i;
const ALWAYS = /^(?:please )?(?:always|from now on,?|every time,?) (?:tell me|say)(?: first| beforehand| up front)? how long (?:it|that|this|a job|something|you|jobs)(?:[’']ll| will)? (?:takes?|needs?)(?: (?:before you (?:begin|start)|first|beforehand|up front))?$|^(?:please )?(?:tell me|say) (?:every time|always|each time|before (?:each|every) job) how long (?:it|that)(?:[’']ll| will)? takes?$/i;
const NEVER = /^(?:please )?(?:(?:don[’']t|do not|stop|no longer|never)(?: always)? (?:tell(?:ing)? me|say(?:ing)?) (?:every time |always |any ?more )?how long (?:it|that|this|a job|you|jobs|things)(?:[’']ll| will)? takes?(?: any ?more| every time| before you (?:begin|start))?|only tell me how long (?:it|that|things)(?:[’']ll| will)? takes? (?:when|if) i ask)$/i;
const ONES = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = 'twenty thirty forty fifty sixty ninety'.split(' ');
/** "a", "12", "twelve", "forty-five", "half an" as a number, or NaN */
function number(s) {
  const t = s.toLowerCase().trim(), [ten, one] = t.split(/[- ]/);
  if (/^(?:an?|half an?)$/.test(t)) return /half/.test(t) ? 0.5 : 1;
  if (ONES.includes(t)) return ONES.indexOf(t) + 1;
  if (TENS.includes(ten)) return (ten === 'ninety' ? 90 : (TENS.indexOf(ten) + 2) * 10) + (one ? ONES.indexOf(one) + 1 || NaN : 0);
  return Number(t);
}
const AMOUNT = `(half an?|\\d+(?:[.,]\\d+)?|(?:${TENS.join('|')})[- ](?:${ONES.slice(0, 9).join('|')})|[a-z]+)[- ]?(minutes?|mins?|hours?|seconds?|cents?|dollars?|bucks?|euros?)( and a half)?(?: (?:long|or so))?`, OVER = '(?:over|more than|longer than|above|beyond)';
const LIMITS = [
  new RegExp(`^(?:please )?(?:don[’']t|do not|never) (?:start|begin|do|run) (?:anything|something|a job|jobs|any job|stuff)(?: that| which)?(?:[’']s| is| will| would| takes?| costs?| cost| take)*(?: (?:going to|likely to|probably))?(?: (?:take|cost|be))? ${OVER} ${AMOUNT} (?:without|before|unless you) (?:asking|ask|checking with|check with|telling) me(?: first)?$`, 'i'),

  new RegExp(`^(?:please )?(?:always )?(?:ask|check with) me (?:first )?(?:before|if|when|about|for)(?: you (?:do|start|begin))?(?: (?:anything|something|a job|jobs|it|that|any job|everything|whatever))?(?: that)?(?:[’']s| is| will| would| takes?| costs?| cost| take)*(?: (?:going to|likely to|probably))?(?: (?:take|cost|be))? ${OVER} ${AMOUNT}$`, 'i'),
];
const NO_LIMIT = /^(?:please )?(?:(?:don[’']t|do not|stop|no need to|you needn[’']t|never)(?: ask(?:ing)?| check(?:ing)?)(?: me| with me)?(?: first)? (?:before|about|for|if)(?: (?:a|the|any))? ?(?:long|expensive|dear|slow|big)(?: or (?:expensive|long|dear))? (?:jobs?|things?|ones?|tasks?)(?: any ?more)?|(?:turn off|remove|forget|drop|clear) (?:the |my |your )?(?:time|job|cost)(?: and cost)? limit(?: (?:for|on) jobs?)?)$/i;
const VERBS = 'research|look (?:up|into|for|at)|find|compare|write|draft|tidy(?: up)?|sort|rename|make|create|build|translate|summari[sz]e|check|fill (?:in|out)|convert|clean(?: up)?|organi[sz]e|go through|prepare|put together|collect|gather|download|book|copy|move|back up|zip|read|analy[sz]e|format|proofread|plan|update|get|merge|split|turn|do';
const WOULD = new RegExp(`${HEY}(?:roughly |about )?how long (?:would|will|does|might|could) (?:it|that) take (?:you|bob)(?: (?:roughly|about))? to ((?:${VERBS}) .{2,300})$`, 'i');
const WITH = new RegExp(`^((?:(?:can|could|would) you |please |bob,? )*(?:${VERBS})\\b.{3,400}?)[,.;:!?]* (?:and (?:also )?)?(?:(?:tell me|say|let me know)(?: first| roughly)? how long (?:that|it|this|you)(?:[’']ll| will| would)? (?:takes?|needs?)|how long (?:will|would|does|is) (?:that|it|this)(?: going to)? takes?)(?: please)?$`, 'i');

/** @returns { act, … } or null. `rest` is the request in which the question was. */
const understand = understood((raw) => {
  const text = String(raw).replace(/\s+/g, ' ').trim().replace(/[.!?\s]+$/, '');
  const hold = HOLDS.find(([, r]) => r.test(text));
  if (hold) return { act: hold[0] };
  if (LATER.test(text)) return { act: 'later' };
  if (NEVER.test(text)) return { act: 'say', on: false };
  if (ALWAYS.test(text)) return { act: 'say', on: true };
  const call = CALL.exec(text), second = !call && CALL_2.exec(text);
  if (call || second) {
    const w = (call ? call[1] : second[1] || second[2]).toLowerCase();
    return { act: 'call', how: /sound|chime|beep|ding|tone|noise|ping/.test(w) ? 'sound' : /light|flash|glow|blink/.test(w) ? 'light' : 'word' };
  }
  if (NO_LIMIT.test(text)) return { act: 'limit', none: true };
  const limit = LIMITS.map((r) => r.exec(text)).find(Boolean), n = limit && number(limit[1].replace(',', '.')) + (limit[3] ? 0.5 : 0);
  if (n > 0) {
    const u = limit[2].toLowerCase();
    return /cent|dollar|buck|euro/.test(u) ? { act: 'limit', ...(/euro/.test(u) && { euros: true }), cents: Math.round(n * (/cent/.test(u) ? 1 : 100)) } : { act: 'limit', minutes: n * (/hour/.test(u) ? 60 : /sec/.test(u) ? 1 / 60 : 1) };
  }
  if (SLOW.test(text)) return { act: 'slow' };
  const would = WOULD.exec(text);
  if (would) return { act: 'would', rest: would[1] };
  if (!NOT_LONG.test(text) && LONG.some((r) => r.test(text))) return { act: 'long' };
  if (TOOK.test(text)) return { act: 'took' };
  if (FAR.some((r) => r.test(text))) return { act: 'far' };
  const with_ = WITH.exec(text);
  return with_ ? { act: 'with', rest: with_[1] } : null;
});
module.exports = { understand };
