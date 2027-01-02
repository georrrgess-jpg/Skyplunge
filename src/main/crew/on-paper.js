'use strict';
// "Make a poster and print two copies", "… and email it to Dana", "… and open them": what is done with a thing once it is there.
// None of it can begin before, and "print it" means neither the window that happens to be in front nor the thing made yesterday.
const { number } = require('../language');

const LEAD = /^(?:(?:please|now|then|and|also|just|ok(?:ay)?|finally|afterwards|go ahead and|can you|could you|would you|will you),? )+/i;
const NUMBER = '(\\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty-five|thirty|forty|fifty|a dozen|a hundred)';
const COPIES = `${NUMBER}(?: paper)? (?:copies|copy|print-?outs?|times)`, THING = '(it|that|this|them|these|those|all of (?:it|them)|both|(?:the|my|that|this|our)(?: (?!(?:on|in|with|at|from|to|using|by)\\b)[\\w\'-]+){1,5}?)';
const PRINTER = '(?: (?:on|to|with|from) (?:the|my) (?:default )?printer)?', END = `${PRINTER}(?: (?:for me|please|right away|straight away|as well|too))*(?: for (?:the|my|our) [\\w' -]{2,40})?$`;
const PRINTS = [ // what stands first is the number, or else the thing
  ['cw', new RegExp(`^(?:print|run off)(?: me| us)?(?: out| off)? ${COPIES}(?: (?:of|from) ${THING})?(?: out| off)?${END}`, 'i')],
  ['wc', new RegExp(`^(?:print|run off)(?: out| off)? ${THING}(?: out| off)? (?:(?:in )?${COPIES}|(once|twice|three times))${END}`, 'i')],
  ['w', new RegExp(`^(?:print|run off)(?: me| us)?(?: out| off)? ${THING}(?: out| off)?${END}`, 'i')],
  ['w', new RegExp(`^(?:send|put) ${THING} (?:to (?:the|my) printer|on paper)(?: please)?$`, 'i')],
];
/** What goes to somebody, or to where others see it. */
const SENDS = new RegExp(`^(?:send|e-?mail|mail|forward|text|share|post|upload|publish|fax|drop) (?:(?!${THING.replace('(', '(?:')} )[\\w'-]+ )?${THING}(?: (?:to|with|on|in|into|as|by|over|off|via|for) .+)?$`, 'i');
const OPENS = new RegExp(`^(?:open|show|bring up)(?: me| us)?(?: up)? ${THING}(?: up)?(?: (?:for me|afterwards|when (?:it's|they're) (?:done|ready|finished)))?$`, 'i');
const FRONT = /\b(?:this|these)\b|\b(?:page|window|tab|screen|website|web ?page|selection|calendar|inbox|attachment)\b/i; // this is in front of them
const TIMES = { an: 1, a: 1, once: 1, twice: 2, 'three times': 3, 'a dozen': 12 };
const amount = (w) => TIMES[w.toLowerCase()] ?? (number(w) || 1);

/**
 * @returns { act: 'print' | 'send' | 'open', what: the words for the thing, '' when only the copies are named, copies } or null
 */
function deed(text) {
  const t = String(text).replace(/[‘’]/g, "'").replace(/[.!?\s]+$/, '').replace(LEAD, '').replace(/\s+/g, ' ');
  for (const [order, re] of PRINTS) {
    const m = re.exec(t);
    if (!m) continue;
    const what = (order === 'cw' ? m[2] : m[1]) || '', many = order === 'cw' ? m[1] : order === 'wc' ? m[2] || m[3] : 'one';
    return FRONT.test(what) ? null : { act: 'print', what, copies: amount(many) };
  }
  for (const [act, re] of [['send', SENDS], ['open', OPENS]]) {
    const m = re.exec(t), what = m?.[1];
    if (what) return FRONT.test(what) ? null : { act, what, copies: 1 };
  }
  return null;
}

const MAKES = /^(?:(?:please|and|then|also) )*(?:make|create|design|draw|paint|build|write|draft|compose|prepare|produce|generate|put together|model|render|sketch|translate|summari[sz]e|come up with|turn|do)\b/i;
const SHOT = /\b(?:screen ?shots?|screen ?grab|photo|picture|scan|record(?:ing)?)\b/i; // made at once, and a thing like the others
const last = (s) => s.toLowerCase().match(/[\p{L}\d]+/gu)?.at(-1)?.replace(/s$/, '') || '';
/** The thing that a part makes: "a poster for the school fair" is a poster. */
const headed = (text) => last(String(text).split('\n')[0].replace(MAKES, '').split(/ (?:about|for|of|on|with|from|to|in|that|which|saying|where|who) |[,:;]/i)[0]);

/**
 * Which of the parts before it is meant. @param parts [{ n, kind, text }]
 * @returns [parts]; none when the words name something that none of them makes, or when what comes right before is done at once
 */
function meant({ what }, parts) {
  const made = parts.filter((p) => (p.kind === 'now' ? SHOT.test(p.text) : p.kind?.startsWith('craft:') || (['think', 'pc', 'web'].includes(p.kind) && MAKES.test(p.text))));
  if (!made.length) return [];
  const named = /^(?:the|my|that|our) (.+)$/i.exec(what);
  if (named) {
    const word = last(named[1]), hits = made.filter((p) => headed(p.text) === word);
    return hits.length ? (/s$/i.test(named[1]) ? hits : hits.slice(-1)) : [];
  }
  if (/^(?:both|all of them)$/i.test(what)) return made.length > 1 ? made : made.slice(-1);
  // "A card and a poster, and print them": as many as there are, but for one that is many by itself, such as slides.
  const near = made.at(-1);
  return /^(?:them|those)$/i.test(what) && made.length > 1 && !/s$/i.test(String(near.text).split(/ (?:about|for|of|on|with) /)[0]) ? made : [near];
}

module.exports = { deed, meant };
