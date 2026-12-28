'use strict';
// What a comment asks for, where that can be read off its words: an exact correction, praise, or a thing that is done.
// Also what tells two reviewers apart who want opposite things.
const Q = `["“”„'‘’«»]`, IN = `[^"“”„«»]{1,160}?`, SAID = `${Q}(${IN})${Q}`;
const clean = (s) => s.trim().replace(/\s+/g, ' ').replace(/^(?:hi|hey)?[ ,]*(?:please|pls|could you|can you|kindly|maybe|perhaps|i(?:'d| would)|we should|you should|suggest(?:ion)?:?|nit:?|typo:?|spelling:?|minor:?)[ ,:]+/i, '').replace(/^(?:please|pls) /i, '').replace(/[ ,]+(?:please|pls|thanks|thank you)(?=[.!]?$)/i, '');
const EXACT = [
  [new RegExp(`^(?:change|replace|swap|correct)(?: the)?(?: words?| phrase)? ${SAID} (?:to|with|by|for|into) ${SAID}[.!]?$`, 'i'), 1, 2],
  [new RegExp(`^(?:make (?:this|that|it)|use|write|say|better|should (?:be|read|say)|(?:this|that|it) should (?:be|read|say)|(?:change|correct|replace)(?: (?:this|that|it))?(?: with| to| by)|read) ${SAID}(?: here)?[.!]?$`, 'i'), 0, 1],
  [new RegExp(`^(?:use |write |say |better )?${SAID},? (?:instead of|not|rather than) ${SAID}[.!]?$`, 'i'), 2, 1],
  [new RegExp(`^${SAID} (?:should (?:be|read)|->|→|=>|to) ${SAID}[.!]?$`, 'i'), 1, 2],
  [new RegExp(`^${Q}?([\\p{L}\\p{N}][^"“”„«»→>]{0,80}?)${Q}? ?(?:->|→|=>) ?${Q}?([\\p{L}\\p{N}][^"“”„«»→>]{0,80}?)${Q}?[.!]?$`, 'iu'), 1, 2],
];
const DROP = /^(?:(?:delete|remove|cut|drop|strike|take out|get rid of)(?: (?:this|that|it|these|the)(?: (?:words?|phrase|sentence|part|bit|double word))?)?|take (?:this|that|it) out|(?:double|duplicate|repeated) word|not needed|redundant)[.!]?$/i;
const PRAISE = /^(?:(?:i |we )?(?:really |very |absolutely |just )*(?:nice|great|good|love|like|excellent|perfect|well (?:put|said|done|written|explained)|wonderful|brilliant|clear|strong|fantastic|agreed?|looks good|sounds good|lgtm|yes|exactly|thanks?(?: you)?|no changes?(?: needed)?|\+1|👍)\b)/i, BUT = /\b(?:but|however|though|although|except|only|maybe|could|should|would|instead|change|add|remove|please|if)\b|\?/i;
const DONE = /^(?:(?:this |that |it |all |ok(?:ay)?,? )?(?:is |has been |was )?(?:now )?(?:done|fixed|corrected|changed|updated|resolved|sorted|addressed|implemented|adjusted|taken care of|already (?:done|fixed|changed|corrected))\b)/i, NOTDONE = /\b(?:not|never|once|when|if|should|to be|until|except|but|will)\b|\?/i;
const KEEP = /\b(?:keep|leave (?:it|this|that|as)|don['’]t (?:change|touch|remove|delete|cut)|do not (?:change|touch|remove|delete|cut)|fine as (?:it )?is|stays?|i disagree|i(?:'d| would) rather not|as (?:it )?is|no,|i like (?:it|this))\b/i, AWAY = /\b(?:delete|remove|cut|drop|strike|take (?:this |it )?out|get rid)\b/i, CHANGE = /\b(?:change|replace|rewrite|rephrase|reword|make (?:it|this)|should (?:be|read|say)|instead)\b/i;
const PAIRS = [[/\b(?:short(?:er|en)|cut|trim|less detail|too long|concise|condense|tight)/i, /\b(?:longer|expand|more detail|elaborate|add (?:more|an example|details?)|say more|spell (?:this |it )?out)\b/i], [/\b(?:more formal|too casual|too informal)\b/i, /\b(?:less formal|too formal|stiff|more casual|friendlier)\b/i], [/\b(?:too strong|soften|tone (?:it |this )?down|careful|weaker)\b/i, /\b(?:too weak|stronger|bolder|more direct|firmer)\b/i], [/\b(?:too technical|simpler|simplify|plain)/i, /\b(?:more technical|more precise|exact term)/i]];

/** Where the words of a correction stand in the passage: on the comment's own words first, or else there once and only once. */
function find(text, words, near) {
  if (near && near.to > near.from) { const i = text.slice(near.from, near.to).indexOf(words); if (i >= 0) return near.from + i; }
  const all = [], low = text.toLowerCase(), w = words.toLowerCase();
  for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + 1)) if (!/[\p{L}\p{N}]/u.test(text[i - 1] || '') && !/[\p{L}\p{N}]/u.test(text[i + words.length] || '')) all.push(i);
  return all.length === 1 ? all[0] : -1;
}
const cased = (was, now) => (/^\p{Lu}\p{Ll}/u.test(was) && /^\p{Ll}/u.test(now) ? now[0].toUpperCase() + now.slice(1) : now);
const tidy = (s) => s.replace(/ {2,}/g, ' ').replace(/ ([,.;:!?])/g, '$1').replace(/^ | $/g, '');

/**
 * @param t { text, words, replies }  @param span { text: the sentences around, near: { from, to } the comment's own words in them }
 * @returns { kind, after } as far as the words say so. Without either it takes somebody who understands it.
 */
function local(t, span) {
  const said = clean(t.text), last = t.replies.at(-1)?.text.trim() || '';
  if (DONE.test(last) && !NOTDONE.test(last)) return { kind: 'done' };
  if (t.gone && !t.words) return { kind: 'done' };
  if (!t.replies.length && PRAISE.test(said) && !BUT.test(said) && said.length < 140) return { kind: 'praise' };
  if (t.replies.length || !span) return {};
  const { text, near } = span, own = near ? text.slice(near.from, near.to) : '';
  for (const [rule, a, b] of EXACT) {
    const m = rule.exec(said);
    if (!m) continue;
    const from = a ? m[a] : own, to = m[b];
    if (!from.trim() || from.length > 90 || from === to || (!a && own.split(/\s+/).length > 6 && to.split(/\s+/).length < own.split(/\s+/).length / 2)) return {};
    const i = a ? find(text, from, near) : near.from;
    if (i < 0) return {};
    const was = text.slice(i, i + from.length);
    return { kind: 'small', after: text.slice(0, i) + (a && was !== from ? cased(was, to) : a && i === 0 ? cased(was, to) : to) + text.slice(i + from.length) };
  }
  if (DROP.test(said) && own.trim()) {
    const twice = /double|duplicate|repeated/i.test(said), m = /^(\S+) \1$/i.exec(own.trim());
    if (twice && !m) return {};
    const after = twice ? text.slice(0, near.from) + m[1] + text.slice(near.to) : tidy(text.slice(0, near.from) + text.slice(near.to));
    return { kind: own.trim().split(/\s+/).length <= 4 ? 'small' : 'large', after: after && near.from === 0 ? after[0].toUpperCase() + after.slice(1) : after };
  }
  return {};
}

const stance = (s) => (KEEP.test(s) ? 'keep' : AWAY.test(s) ? 'away' : CHANGE.test(s) ? 'change' : '');
/** Whether people want opposite things about one passage. @returns why, in one sentence, or '' */
function clash(threads, afters = []) {
  const voices = threads.flatMap((t) => [{ who: t.who, text: t.text }, ...t.replies]), known = afters.filter((a) => a?.after !== undefined);
  for (let i = 0; i < known.length; i++) for (let k = i + 1; k < known.length; k++) if (known[i].who !== known[k].who && known[i].after !== known[k].after) return `${known[i].who} and ${known[k].who} want different words here.`;
  for (let i = 0; i < voices.length; i++) for (let k = i + 1; k < voices.length; k++) {
    const [a, b] = [voices[i], voices[k]], [x, y] = [stance(a.text), stance(b.text)];
    if (a.who === b.who || (DONE.test(b.text) && !NOTDONE.test(b.text))) continue;
    if (x !== y && [x, y].includes('keep') && (x || y) && x && y) return `${x === 'keep' ? a.who : b.who} wants to keep this, and ${x === 'keep' ? b.who : a.who} does not.`;
    for (const [p, q] of PAIRS) if ((p.test(a.text) && !q.test(a.text) && q.test(b.text) && !p.test(b.text)) || (q.test(a.text) && !p.test(a.text) && p.test(b.text) && !q.test(b.text))) return `${a.who} and ${b.who} want opposite things here.`;
  }
  return '';
}
module.exports = { local, clash, DONE };
