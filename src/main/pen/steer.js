'use strict';
// What people say to somebody who is typing for them, and about the panel that shows it.
const tidy = (t) => String(t || '').toLowerCase().replace(/[’‘]/g, "'").replace(/[.!?,]+/g, ' ').replace(/\s+/g, ' ').trim();
const LEAD = /^(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|you can|and|then|i want you to|i'd like you to)\s+)+/;
const TAIL = /\s+(?:please|now|bob|a (?:bit|little)(?: more)?|for me|thanks|thank you|then)$/;

const WAYS = [
  ['faster', /^(?:(?:type|go|write)(?: it)? )?(?:(?:just )?a (?:bit|little) )?(?:faster|quicker)$|^(?:speed|hurry)(?: it)? up$|^too slow$/],
  ['slower', /^(?:(?:type|go|write)(?: it)? )?(?:(?:just )?a (?:bit|little) )?(?:slower|more slowly)$|^slow(?: it)? down$|^too fast$/],
  ['wait', /^(?:pause|wait|hold on|hang on|one (?:moment|second|sec)|pause (?:it|that|the typing|typing)|stop for a (?:moment|second|minute))$/],
  ['on', /^(?:go on|carry on|continue|resume|keep (?:going|typing|on)|go ahead|(?:continue|resume|go on with|carry on with) (?:the )?typing)$/],
  ['rest', /^(?:(?:put|paste|drop|add|write|fill)(?: in)? (?:the rest|the remainder|it all)(?: in)?(?: at once| all at once| straight away| in one go)?|finish (?:it|the rest)(?: (?:off|up))?(?: (?:at once|right away|instantly|quickly))?|skip (?:the typing|to the end)|(?:all )?at once|finish typing)$/],
];
const plainly = (text) => {
  let t = tidy(text).replace(LEAD, '');
  for (let was = ''; was !== t; ) t = (was = t).replace(TAIL, '');
  return t;
};

/** @returns 'faster', 'slower', 'wait', 'on', 'rest', or '' when it is about something else */
function steering(text) {
  const t = plainly(text);
  return WAYS.find(([, re]) => re.test(t))?.[0] || '';
}

const COUNT = { a: 1, an: 1, one: 1, the: 1, two: 2, three: 3, four: 4, five: 5, couple: 2 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ONES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** "80", "eighty five", "a hundred and twenty" */
function numberOf(words) {
  if (/^\d{1,3}$/.test(words)) return Number(words);
  let n = 0;
  for (const w of words.replace(/-/g, ' ').split(' ')) {
    if (w === 'hundred') n = (n || 1) * 100;
    else if (TENS[w] || ONES[w]) n += TENS[w] || ONES[w];
    else if (w !== 'and' && w !== 'a') return 0;
  }
  return n;
}
const SPEED = /^(?:(?:type|go|write|do|make|set)(?: it| that| the (?:speed|typing))?(?: to| at)? |(?:at|speed) (?:of )?)?([a-z0-9 -]{1,28}?) (?:words? (?:a|per|each) minute|w ?p ?m)$/;
const MISTAKES = '(?:mistakes?|typos?|slips?|errors?|misspellings?)';
const STYLE = { calm: 'calm', calmly: 'calm', relaxed: 'calm', natural: 'natural', naturally: 'natural', normal: 'natural', normally: 'natural', quick: 'quick', careful: 'careful', carefully: 'careful', demo: 'demo', recording: 'demo' };
const NOW = [
  [new RegExp(`^(?:no(?: more)?|stop (?:making|with the)|don't make(?: any)?(?: more)?|without(?: any)?(?: more)?|leave out the|make no(?: more)?|type without(?: any)?) ${MISTAKES}$|^(?:type|write)(?: it)? (?:cleanly|perfectly|correctly)$`), () => ({ how: 'style', value: { slips: 0 }, say: 'No more slips.' })],
  [new RegExp(`^(?:make |with |type with )?(?:fewer|less|not so many) ${MISTAKES}$`), () => ({ how: 'style', value: { slips: 2 }, say: 'Fewer slips.' })],
  [new RegExp(`^(?:make |with |type with )?(?:a few |some |a couple of )?(?:more )?${MISTAKES}(?: again)?$`), () => ({ how: 'style', value: { slips: 9 }, say: 'A few more slips.' })],
  [/^(?:no|stop|without|fewer|less|don't take)(?: more| so many| any| the| those)?(?: long| thinking)? (?:pauses|pausing|breaks|thinking)$|^(?:stop|don't) (?:pausing|thinking)(?: so (?:much|long))?$/, () => ({ how: 'style', value: { thinks: 0 }, say: 'No more pauses to think.' })],
  [/^(?:take |make |with )?(?:more|longer|some) (?:thinking )?(?:pauses|breaks)$|^(?:pause|think) more(?: often)?$/, () => ({ how: 'style', value: { thinks: 70 }, say: 'More pauses to think.' })],
  [/^(?:type |go |write )?(?:more (?:steadily|evenly)|steadier|more regular(?:ly)?)$/, () => ({ how: 'style', value: { steady: 82 }, say: 'Steadier.' })],
  [/^(?:type |go |write )?(?:less (?:steadily|evenly|like a (?:robot|machine))|more like a (?:person|human)|more unevenly)$/, () => ({ how: 'style', value: { steady: 35 }, say: 'Less even.' })],
  [/^(?:type(?: it)? )?(?:twice as fast|(?:at )?double (?:the |that )?speed)$|^double the speed$|^(?:go |type )?(?:much|a lot|way) faster$/, () => ({ how: 'times', value: 2, say: 'Twice as fast.' })],
  [/^(?:type(?: it)? )?(?:half as fast|(?:at )?half (?:the |that )?speed)$|^(?:go |type )?(?:much|a lot|way) slower$/, () => ({ how: 'times', value: 0.5, say: 'Half as fast.' })],
  [/^(?:type(?: it)? |go |write |be )?(?:in (?:the |a )?|use (?:the |a )?|switch to (?:the |a )?|with (?:the |a )?)?(calm|relaxed|natural|normal|quick|careful|demo|recording)(?: typing)?(?: style| mode)$/, (m) => ({ how: 'named', value: STYLE[m[1]] })],
  [/^type(?: it)? (?:more )?(calmly|naturally|normally|carefully)$/, (m) => ({ how: 'named', value: STYLE[m[1]] })],
  [/^(?:go|step|move|jump|take it) back(?: by)? (a|an|one|two|three|four|five|a couple of) sentences?$|^(a|one|two|three) sentences? back$/, (m) => ({ how: 'back', value: COUNT[(m[1] || m[2]).split(' ').at(-1)] || COUNT[(m[1] || m[2]).split(' ')[1]] || 1 })],
  [/^(?:go|step|jump) back(?: to (?:the )?(?:beginning|start) of (?:the|that|this) (?:last )?sentence| to (?:the|your) (?:last|previous) sentence)?$|^back to (?:the|your) (?:last|previous) sentence$|^(?:take back|undo|redo|retype|repeat|delete) (?:the|that|your) (?:last |previous )?sentence$|^type (?:the|that) (?:last )?sentence again$/, () => ({ how: 'back', value: 1 })],
];
const ENDING = /^\W*(?:(?:hey|ok|okay|bob|please|now|just|can you|could you|and|then)[\s,]+)*(?:(?:change|make|turn|rewrite) (?:the |your )?(?:ending|end|last (?:sentence|line)|closing(?: line)?)(?: in)?(?: to| into| say| read)?|(?:end|close|finish)(?: it| this| the text)? with)[\s:,]+(.+?)\s*$/is;
// Not the words themselves, but what they should be like.
const LIKE = /^(?:something|sound|be\b|a (?:bit|little|lot|joke|question|poem|summary|call)|an? \w+(?:er)? (?:one|ending|note|sentence|line|question|joke|quote)|(?:more|less|much|way|slightly|very|not so)\b|(?:short|long|warm|friendl|happi|sadd|nic|funni|clear|strong|simpl|polit|kind|light|soft|bold)[a-z]*(?:er|ier)\b[^.!?]{0,40}$)/i;
const REST = '(?:the (?:rest|remainder|remaining (?:text|part))(?! of (?!it\\b|the text\\b|the typing\\b))|(?:everything|all|what)(?: that)?(?: (?:comes|is left|is still to come|you have left|follows|after (?:this|that)))+)';
const REWORD = new RegExp(`^(?:(?:make|write|say|put|have|keep|do|type) ${REST}(?: sound| be| text)? .+|(?:shorten|lengthen|expand|simplify|translate|reword|rephrase|rewrite|summari[sz]e|condense|trim|tighten|improve|tone down|liven up|polish) ${REST}(?: .+)?|${REST} (?:should|must|has to|needs to|can) (?:be|sound|say)? ?.+|(?:(?:make|write|keep) it )?(?:(?:a (?:bit|little)|much) )?(?:shorter|longer|friendlier|simpler|warmer|funnier|politer|(?:more|less) (?:casual|formal|friendly|polite|personal|serious|cheerful|simple|detailed))(?: from (?:here|now)(?: on)?)?)$`);

/**
 * All that can be said to him while he types.
 * @returns { how: 'faster', 'slower', 'wait', 'on', 'rest', 'speed', 'times', 'style', 'named', 'back', 'ending', 'reword', value, say }, or null when it is about something else
 */
function wish(text) {
  const how = steering(text);
  if (how) return { how };
  const t = plainly(text), speed = SPEED.exec(t), value = speed && numberOf(speed[1].trim());
  if (value >= 5 && value <= 999) return { how: 'speed', value };
  for (const [re, make] of NOW) {
    const m = re.exec(t);
    if (m) return make(m);
  }
  const end = ENDING.exec(String(text || ''));
  if (end) {
    const quoted = /^["“”'‘’](.+?)["“”'‘’][.!]?$/s.exec(end[1]), said = quoted ? quoted[1] : end[1];
    if (!quoted && LIKE.test(said)) return { how: 'reword', value: `Leave all of it as it is but the last sentence. The ending should be ${said.replace(/^(?:be|sound) /i, '')}` };
    if (said.length > 1) return { how: 'ending', value: quoted ? said : said[0].toUpperCase() + said.slice(1) };
  }
  if (REWORD.test(t) && !/\b(?:at once|straight away|in one go|instantly)\b/.test(t)) return { how: 'reword', value: String(text).trim() };
  return null;
}

const NAME = '(?:live[ -]?)?typing (?:controls?|panel|control ?(?:panel|window|centre|center)|window|dashboard)|(?:controls?|control panel|panel|window) (?:for|of) (?:the |your )?(?:live[ -]?)?typing';
const OPEN = new RegExp(`^(?:(?:open|show|bring up|bring back|give|display|pull up|put up|get|see|where(?:'s| is| are))(?: me)?(?: (?:the|your|my|a))? )?(?:${NAME})$|^(?:let me (?:see|have) (?:the )?(?:${NAME}))$|^(?:let me|i want to|i'd like to) (?:control|steer|adjust|manage) (?:the|your) (?:live )?typing$`);
const SHUT = new RegExp(`^(?:close|hide|put away|get rid of|remove|dismiss|take away)(?: (?:the|your|my|this|that))? (?:${NAME})$`);
const HERE_OPEN = /^(?:open|show|bring up|give)(?: me)? (?:the|your) (?:controls|panel)$/, HERE_SHUT = /^(?:close|hide|put away) (?:the|your|this|that) (?:controls|panel)$/;
/** @param typing whether he is typing now, so that "the controls" are these  @returns 'open', 'close' or '' */
function panelWish(text, typing = false) {
  const t = plainly(text);
  if (OPEN.test(t) || (typing && HERE_OPEN.test(t))) return 'open';
  return SHUT.test(t) || (typing && HERE_SHUT.test(t)) ? 'close' : '';
}

const GO_ON = /^(?:go on|carry on|continue|resume|keep on|finish)(?: with)?(?: the| your)? (?:live )?typing(?: (?:it|the rest|where you (?:stopped|left off)))?$|^(?:type|finish typing|go on typing|keep typing|continue typing) (?:the rest|the remainder|what(?:'s| is) left)(?: (?:live|out))?$|^(?:go on|continue|resume|carry on) where you (?:stopped|left off) (?:with the )?typing$/;
const FORGET = /^(?:forget|drop|delete|discard|throw away)(?: about)? (?:the |that |your )?(?:unfinished typing|rest of the typing|typing (?:that is |that's )?left(?: over)?|rest of (?:the|that) text)$/;
const ON = /^(?:go on|carry on|continue|resume|keep going|keep typing)$/;
/** About a text that was not finished. @param lately he has only just stopped, so that "go on" is about it  @returns 'on', 'forget' or '' */
function leftWish(text, lately = false) {
  const t = plainly(text);
  return GO_ON.test(t) || (lately && ON.test(t)) ? 'on' : FORGET.test(t) ? 'forget' : '';
}

module.exports = { steering, wish, panelWish, leftWish };
