'use strict';
// What people say while an explanation plays, understood on this machine.

const NUMBERS = { one: 1, first: 1, two: 2, second: 2, three: 3, third: 3, four: 4, fourth: 4, five: 5, fifth: 5, six: 6, sixth: 6, seven: 7, seventh: 7, eight: 8, eighth: 8, nine: 9, ninth: 9, ten: 10, tenth: 10 };
const N = `(\\d{1,2}|${Object.keys(NUMBERS).join('|')})`;
const RULES = [
  [/^(?:pause|pause (?:it|that|there|the explanation)|hold on|hold it|wait|wait (?:a )?(?:moment|second|minute)|one (?:moment|second)|just a (?:moment|second|minute))$/, 'pause'],
  [/^(?:go on|go ahead|continue|carry on|keep going|resume|play|play it|on we go|i'm ready|ready)$/, 'play'],
  [/^(?:next|next (?:one|step|scene|part)|skip|skip (?:it|this|that|ahead)|skip this (?:step|scene|part))$/, 'next'],
  [/^(?:back|go back|previous|(?:go )?(?:to the )?previous (?:one|step|scene|part)|(?:go )?back (?:one|a) (?:step|scene)|one (?:step )?back)$/, 'back'],
  [/^(?:again|once more|repeat|repeat (?:it|that|this)(?: (?:step|scene|part|bit))?|say (?:that|it) again|replay|replay (?:it|that)|(?:that |this )?(?:one )?(?:step )?again)$/, 'again'],
  [/^(?:start (?:over|again)|(?:play it |start )?(?:again )?from the (?:start|beginning|top)|restart|replay the (?:whole thing|explanation)|the whole thing again)$/, 'start'],
  [/^(?:go deeper|deeper|more detail|in more detail|explain (?:this|that) (?:step |part )?(?:in more detail|more deeply))$/, 'deeper'],
];
const GO = new RegExp(`^(?:(?:go|jump|skip|back|go back|return) to |show (?:me )?|play |repeat )?(?:the )?(?:(?:step|scene|part|number) ${N}|${N} (?:step|scene|part))(?: again)?$`);
const DEEPER = new RegExp(`^(?:go deeper (?:on|into)|(?:explain|tell me) more (?:about|on)|more (?:on|about|detail on)) (?:step|scene|part|number) ${N}$`);
const number = (w) => NUMBERS[w] || Number(w);

/** @returns { act, i } or null. Only whole sentences that can mean nothing else while an explanation is there. */
function tourPhrase(text, { playing = true, steps = 0 } = {}) {
  const t = String(text).toLowerCase().replace(/’/g, "'").replace(/[.!?,]+/g, ' ').replace(/^(?:\s*(?:hey |ok(?:ay)? )?bob\b)?\s*(?:(?:can|could|would) you |please |now |and |ok(?:ay)? )*/, '').replace(/\s+/g, ' ').trim().replace(/(?: (?:please|for me|now|bob))+$/, '');
  for (const [re, act] of RULES) if (re.test(t)) return act === 'pause' && !playing ? null : { act };
  const go = GO.exec(t), deep = DEEPER.exec(t), m = deep || go;
  if (!m) return null;
  const i = number(m[1] || m[2]) - 1;
  return i >= 0 && i < steps ? { act: deep ? 'deeper' : 'go', i } : null;
}

module.exports = { tourPhrase };
