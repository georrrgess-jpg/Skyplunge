'use strict';
// What people ask about the time that a job takes, and how they want to be called when it is over. See ../parts/times.js.
const HEY = '^(?:(?:so|and|but|hey|ok|okay|um|uh|bob)[, ]+)*', END = '(?: please| now| about| roughly| do you think| you think)*$';
const IT = '(?:that|this|it|you|the (?:job|task|thing|rest|search|research|download list)|all (?:of )?(?:that|this|it)|everything)';
const re = (s, end = END) => new RegExp(HEY + s + end, 'i');
const LONG = [
  re(`(?:roughly |about )?how (?:much )?long(?:er)?(?: (?:is|will|does|would|might|should|do you think)(?: (?:it|that|this) (?:will|is going to))?)?(?: ${IT})?(?: (?:still |going to |gonna |usually |probably )*(?:take|need|be|run|last|go))?(?: you)?(?: to (?:finish|be done|be ready|go))?`),
  re(`how long (?:have|do) (?:i|we)(?: still)? (?:got|have)(?: to wait)?`), re(`how (?:much|many) (?:more )?(?:time|minutes|longer)(?: (?:is|are) (?:there )?)?(?: (?:left|more|to go|remaining|will (?:it|that|this|you) (?:still )?(?:take|need)))?`),
  re(`(?:when|by when|what time) (?:will|are|is|do you think)(?: ${IT})(?: will)?(?: be| going to be)? (?:done|finished|ready|over|through|complete)`), re(`when (?:do|will) you (?:finish|get (?:it )?done)(?: (?:that|this|it))?`),
  re(`(?:what(?:[’']s| is) (?:the|your) |any |got an? |give me (?:an? |the )?)?(?:eta|time estimate|estimate)(?: (?:on|for) ${IT})?`), re(`(?:tell me|say|do you know|can you (?:say|tell(?: me)?)|any idea|let me know) how (?:much )?long(?:er)? (?:(?:that|this|it|you)(?:[’']ll| will|[’']s going to| is going to| still)? ?(?:takes?|needs?|be)?)`),
];
const NOT_LONG = /^(?:how long|how much longer than|how much more|how many minutes)$/i;
const TOOK = re(`how long (?:did|has) (?:it|that|this|the last (?:one|job)) (?:take|taken)`);
const FAR = [re(`how far(?: along| on)? (?:are you|is (?:it|that|this)|have you (?:got(?:ten)?|come))(?: (?:along|with (?:that|this|it)))?(?: by)?`), re(`how(?:[’']s| is| are) (?:it|that|you) (?:going|coming along|coming on|getting on|doing with (?:that|it))`), re(`(?:how much|how many)(?: (?:steps|parts|of it))? (?:is |are |have you )(?:done|left|to go|finished)`), re('(?:are you )?(?:nearly|almost|halfway) (?:done|there|finished|through)(?: yet)?')];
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
const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, sixty: 60, 'half an': 0.5 };
const LIMIT = /^(?:please )?(?:always )?(?:ask|check with) me (?:first )?(?:before|if|when|about|for)(?: you (?:do|start|begin))?(?: (?:anything|something|a job|jobs|it|that|any job|everything|whatever))?(?: that)?(?:[’']s| is| will| would| takes?| costs?| cost| take)*(?: (?:going to|likely to|probably))?(?: (?:take|cost|be))? (?:over|more than|longer than|above|beyond) (half an|\d+(?:\.\d+)?|[a-z]+)[- ]?(minutes?|mins?|hours?|seconds?|cents?|dollars?|bucks?)$/i;
const NO_LIMIT = /^(?:please )?(?:(?:don[’']t|do not|stop|no need to|you needn[’']t|never)(?: ask(?:ing)?| check(?:ing)?)(?: me| with me)?(?: first)? (?:before|about|for|if)(?: (?:a|the|any))? ?(?:long|expensive|dear|slow|big)(?: or (?:expensive|long|dear))? (?:jobs?|things?|ones?|tasks?)(?: any ?more)?|(?:turn off|remove|forget|drop|clear) (?:the |my |your )?(?:time|job|cost)(?: and cost)? limit(?: (?:for|on) jobs?)?)$/i;
const VERBS = 'research|look (?:up|into|for|at)|find|compare|write|draft|tidy(?: up)?|sort|rename|make|create|build|translate|summari[sz]e|check|fill (?:in|out)|convert|clean(?: up)?|organi[sz]e|go through|prepare|put together|collect|gather|download|book|copy|move|back up|zip|read|analy[sz]e|format|proofread|plan|update|get|merge|split|turn|do';
const WOULD = new RegExp(`${HEY}(?:roughly |about )?how long (?:would|will|does|might|could) (?:it|that) take (?:you|bob)(?: (?:roughly|about))? to ((?:${VERBS}) .{2,300})$`, 'i');
const WITH = new RegExp(`^((?:(?:can|could|would) you |please |bob,? )*(?:${VERBS})\\b.{3,400}?)[,.;:!?]* (?:and (?:also )?)?(?:(?:tell me|say|let me know)(?: first| roughly)? how long (?:that|it|this|you)(?:[’']ll| will| would)? (?:takes?|needs?)|how long (?:will|would|does|is) (?:that|it|this)(?: going to)? takes?)(?: please)?$`, 'i');

/** @returns { act, … } or null. `rest` is the request in which the question was. */
function understand(raw) {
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
  const limit = LIMIT.exec(text), n = limit && (N[limit[1].toLowerCase()] ?? Number(limit[1]));
  if (n > 0) {
    const u = limit[2].toLowerCase();
    return /cent|dollar|buck/.test(u) ? { act: 'limit', cents: Math.round(n * (/cent/.test(u) ? 1 : 100)) } : { act: 'limit', minutes: n * (/hour/.test(u) ? 60 : /sec/.test(u) ? 1 / 60 : 1) };
  }
  if (SLOW.test(text)) return { act: 'slow' };
  const would = WOULD.exec(text);
  if (would) return { act: 'would', rest: would[1] };
  if (!NOT_LONG.test(text) && LONG.some((r) => r.test(text))) return { act: 'long' };
  if (TOOK.test(text)) return { act: 'took' };
  if (FAR.some((r) => r.test(text))) return { act: 'far' };
  const with_ = WITH.exec(text);
  return with_ ? { act: 'with', rest: with_[1] } : null;
}
module.exports = { understand };
