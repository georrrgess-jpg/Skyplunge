'use strict';
// "Check if it's raining tomorrow morning. If it is, change my run to the gym, if not leave it, and wake me at six either way":
// a condition belongs to its deed and waits for the answer, and what is wanted "either way" waits for nothing. The sentence is cut
// into parts at its full stops and commas (./wishes.js), and there "If it is" stood alone, glued to the wrong side.

/** Only the condition: the deed is the next piece. */
const ALONE = /^(?:(?:and|but|so|then)[, ]+)*(?:if (?:so|not|yes|no|(?:it|that|this|there|he|she|they|we|i|you|any|none|one|nothing|the \w+(?: \w+)?|my \w+|\p{Lu}[\p{L}'-]*)(?:'\w+)?(?: [\w':%€$£-]+){0,7})|in that case|otherwise)$/iu;
/** Condition and deed without a comma: "if not leave it", "otherwise wake me at seven". */
const SHORT = /^(?:(?:and|but|so|then)[, ]+)*(if (?:so|not|yes|no|(?:it|that|there|they)(?:'s| is| isn't| does| doesn't| are| aren't| do| don't)(?: not| any| one| time)?)|in that case|otherwise),? (?:then )?(?=\w+)/i;
const NOTHING = /^(?:(?:just|please|then) )*(?:leave (?:it|that|them|everything|my [\w ]+|the [\w ]+)(?: (?:as (?:it is|they are)|alone|be|there))?|do nothing|don't (?:bother|do anything|change anything|worry)|forget (?:it|about it)|never mind|skip (?:it|that)|nothing|it stays(?: as it is)?)$/i;
/** What has an answer that a condition can hang on. */
const ASKS = /^(?:(?:please|can you|could you|first|just|quickly)[, ]+)*(?:(?:check|see|find out|look(?: up)?|have a look|tell me|ask|test|make sure)\b.*\b(?:if|whether|for|what|how|when|who|which|is|are|up|at)\b|check\b|(?:is|are|do|does|did|will|has|have|am|what|when|how|who|which)\b)/i;
const ALWAYS = /(?:^|,? )(?:(?:but|and) )?(?:either way|in (?:any|either) case|regardless|no matter what|whatever happens|whatever the (?:answer|result|weather)(?: is)?|one way or (?:the other|another))(?=$|,? )/i;
const straight = (s) => String(s).replace(/[‘’]/g, "'");

/** @returns the sentence without "either way", or null when it does not say so */
function always(p) {
  const m = ALWAYS.exec(straight(p));
  if (!m || (m.index > 0 && m.index + m[0].length < p.length)) return null;
  const rest = (p.slice(0, m.index) + p.slice(m.index + m[0].length)).replace(/^[\s,]+|[\s,]+$/g, '');
  return rest.split(/\s+/).length > 1 ? rest : null;
}
/** Whether a piece is a condition that waits for its deed, which is the piece behind it. */
const waiting = (p) => ALONE.test(straight(p));
/** Whether it has both. @param begins (piece) => whether it is something to do  @returns { nothing: the deed is to leave things as they are, deed } or null */
function both(p, begins) {
  const t = straight(p), m = SHORT.exec(t);
  // "If it's late wake me at seven": up to three words more belong to the condition.
  for (let rest = m ? t.slice(m[0].length).trim() : '', n = 0; rest && n < 4; n++, rest = rest.replace(/^\S+\s*/, '')) if (NOTHING.test(rest) || (begins(rest) && (!n || rest.split(' ').length > 2))) return { nothing: NOTHING.test(rest), deed: rest };
  return null;
}
/** What is to be done under the first condition. */
const deed = (p, begins = () => false) => { const t = straight(p).split(/(?:\. |, )(?=(?:if|otherwise|in that case)\b)/i)[0], m = SHORT.exec(t), cut = /^(?:if|in that case|otherwise)\b[^,]*, (?:then )?/i.exec(t); return cut ? t.slice(cut[0].length) : both(t, begins)?.deed || (m ? t.slice(m[0].length).trim() : t); };
const onlyAlways = (p) => /^(?:but |and )?(?:either way|in (?:any|either) case|regardless|no matter what|whatever happens)$/i.test(straight(p).trim());
const asks = (p) => ASKS.test(straight(p));
const nothing = (p) => NOTHING.test(straight(p).trim());

/** "Check if it's raining tomorrow" is the question "Is it raining tomorrow". @returns the question or '' */
function question(p) {
  const m = /^(?:(?:please|can you|could you|first|just|quickly)[, ]+)*(?:check|see|find out|look(?: up)?|have a look|tell me)(?: for me)? (?:if|whether) (it|i|there)('s| is|'ll| will|'m going to|'s going to| is going to| need(?: to)?| needs) (.+)$/i.exec(straight(p).replace(/[.!?\s]+$/, ''));
  if (!m) return '';
  const [, who, verb, rest] = m, v = verb.trim().toLowerCase();
  if (/^need/.test(v)) return `Do ${who} ${v.replace(/^needs/, 'need')} ${rest}?`;
  if (/going to$/.test(v)) return `Is ${who} going to ${rest}?`;
  return `${/^'?(?:ll|will)/.test(v) ? 'Will' : 'Is'} ${who} ${rest}?`;
}

module.exports = { always, onlyAlways, deed, waiting, both, asks, nothing, question };
