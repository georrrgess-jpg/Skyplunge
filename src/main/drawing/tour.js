'use strict';
// What people say while an explanation plays, understood on this machine.

const NUMBERS = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10 };
const N = `(\\d{1,2}|${Object.keys(NUMBERS).join('|')})`;
const RULES = [
  [/^(?:pause|pause (?:it|that|there|the explanation)|hold on|hold it|wait|wait (?:a )?(?:moment|second|minute)|one (?:moment|second)|just a (?:moment|second|minute))$/, 'pause'],
  [/^(?:go on|go ahead|continue|carry on|keep going|resume|play|play it|on we go|i'm ready|ready)$/, 'play'],
  [/^(?:next question|(?:the )?(?:next|another) (?:question|one)(?: please)?|ask me another(?: one)?)$/, 'another-ask', 'asks'],
  [/^(?:i don't know|i do not know|no idea|i have no idea|not sure|i'm not sure|i give up|show me (?:the answer|which one)|(?:what's|what is) the (?:right )?answer|tell me(?: the answer)?|which one is (?:right|it)|reveal it)$/, 'skip', 'asks'],
  [/^(?:next|next (?:one|step|scene|part)|skip|skip (?:it|this|that|ahead)|skip this (?:step|scene|part))$/, 'next'],
  [/^(?:(?:show me |play |repeat )?(?:the )?last (?:step|scene|part|one)(?: again)?|(?:show me |play |repeat )(?:the )?previous (?:step|scene|part|one)(?: again)?|(?:show me |repeat )(?:that|the) (?:last )?(?:step|scene|part|bit)(?: again)?|what was the last (?:step|part|bit)(?: again)?)$/, 'earlier'],
  // Inside a part "back up" is the way out; with nothing above it, it is no wish at all.
  [/^(?:back|go back|previous|(?:go )?(?:to the )?previous (?:one|step|scene|part)|(?:go )?back (?:one|a) (?:step|scene)|one (?:step )?back)$/, 'back'],
  [/^(?:again|once more|repeat|repeat (?:it|that|this)(?: (?:step|scene|part|bit))?|say (?:that|it) again|replay|replay (?:it|that)|(?:that |this )?(?:one )?(?:step )?again)$/, 'again'],
  [/^(?:start (?:over|again)|(?:play it |start )?(?:again )?from the (?:start|beginning|top)|restart|replay the (?:whole thing|explanation)|the whole thing again)$/, 'start'],
  [/^(?:go deeper|deeper|more detail|in more detail|explain (?:this|that) (?:step |part )?(?:in more detail|more deeply))$/, 'deeper'],
  [/^(?:(?:go |play |a (?:bit|little) |bit |much |even )*(?:slower|more slowly)|slow (?:it )?down(?: a (?:bit|little))?|slow it down|(?:that's |it's |this is )?(?:way |a (?:bit|little) )?too fast)$/, 'slower'],
  [/^(?:(?:go |play |a (?:bit|little) |bit |much |even )*faster|speed (?:it )?up(?: a (?:bit|little))?|(?:that's |it's |this is )?(?:way |a (?:bit|little) )?too slow)$/, 'faster'],
  [/^(?:(?:at |back to )?(?:the )?normal speed|normal pace)$/, 'usual'],
  [/^(?:(?:go |take me )?back to (?:the )?(?:main|first|other|earlier|previous|whole|last) (?:explanation|one|picture)|(?:(?:go|take me|bring me|zoom|step|fly) )?(?:back )?(?:up|out)(?: (?:again|(?:one|a) (?:level|step)))?|(?:(?:go|take me) )?(?:one|a) (?:level|step) (?:up|back out)|(?:(?:go|take me) )?back(?: out)? to (?:the (?:whole(?: thing| picture)?|big picture|overview|top)|where we were)|out of (?:here|there|it|this)|(?:show me )?the (?:big|whole) picture(?: again)?|get out of (?:it|there|this part))$/, 'home'],
];
const GO = new RegExp(`^(?:(?:go|jump|skip|back|go back|return) to |show (?:me )?|play |repeat )?(?:the )?(?:(?:step|scene|part|number) ${N}|${N} (?:step|scene|part))(?: again)?$`);
const DEEPER = new RegExp(`^(?:go deeper (?:on|into)|(?:explain|tell me) more (?:about|on)|more (?:on|about|detail on)) (?:step|scene|part|number) ${N}$`);
const FURTHER = /^(?:go on|go ahead|continue|carry on|keep going)$/;
const TITLED = /^(?:(?:go|jump|skip) (?:back )?to|show me|play|repeat|back to) (?:the )?(?:(?:step|scene|part|bit|chapter) (?:about|on|with|called) )?(?:the )?(.{3,60}?)(?: (?:again|step|scene|part))*$/;
const bare = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\b(?:the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
const fits = (title, said) => bare(title) === bare(said) || (bare(said).split(' ').length > 1 && ` ${bare(title)} `.includes(` ${bare(said)} `));
const number = (w) => NUMBERS[w] || Number(w);

/** @returns { act, i } or null. Only whole sentences that can mean nothing else while an explanation is there. */
function tourPhrase(text, { playing = true, over = false, steps = 0, titles = [], asks = false } = {}) {
  const t = String(text).toLowerCase().replace(/’/g, "'").replace(/[.!?,]+/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) you |please |now |and |ok(?:ay)? )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|for me|now|bob))+$/, '');
  if (over && FURTHER.test(t)) return null; // it is told: they want more, not the same again
  for (const [re, act, only] of RULES) if (re.test(t) && (!only || asks)) return act === 'pause' && !playing ? null : act === 'next' && asks ? { act: 'another-ask' } : { act };
  // "Go back to the part about the valves"
  const to = TITLED.exec(t)?.[1], named = to ? titles.findIndex((x) => fits(x, to)) : -1;
  if (named >= 0) return { act: 'go', i: named };
  const go = GO.exec(t), deep = DEEPER.exec(t), m = deep || go;
  if (!m) return null;
  const i = number(m[1] || m[2]) - 1;
  return i >= 0 && i < steps ? { act: deep ? 'deeper' : 'go', i } : null;
}

module.exports = { tourPhrase };
