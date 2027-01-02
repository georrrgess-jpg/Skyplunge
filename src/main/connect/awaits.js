'use strict';
// "Tell me if Dana hasn't answered by Friday", "let me know when Dana writes back": a wish that hangs on a mail which is
// still to come. Here is how it is understood and how the mail is asked; the look itself costs no model.
const { Opened } = require('../opening');
const { nameOf } = require('./mail');
const { subject } = require('./needs');

const DAY = 86400e3, RECENT = 21 * DAY;
const NAME = "((?!(?:my|the|him|her|them|it|that|this|a|an|me|you|us|he|she|they|i|we|no|nobody|someone|somebody|anyone|anybody|everyone|everybody|people|bob|chatgpt)\\b)\\p{L}[\\p{L}'.-]*(?: (?!(?:has|hasn't|have|haven't|does|doesn't|did|didn't|is|isn't|still|not|or|and|answers?|repl(?:y|ies)|responds?|writes?|gets?|e-?mails?|mails?|sends?|comes?|arrives?|calls?|on|by|if|at)\\b)\\p{L}[\\p{L}'.-]*){0,2}|[^\\s@]+@[^\\s@]+\\.[a-z]+)";
const MINE = "(?: (?:to me|me|on it|to (?:my|the) (?:e-?mail|mail|message)|to (?:it|that)|yet|by then|by e-?mail|my e-?mail))*";
const HAS = "(?:answered|replied|responded|written back|written(?: to me)?|got(?:ten)? back|come back|e-?mailed)", DOES = '(?:answer|reply|respond|write back|write|get back|come back|e-?mail)';
const NOT = `(?:(?:still )?(?:has not|hasn't|have not|haven't|did not|didn't|does not|doesn't|do not|don't) (?:still )?(?:${HAS}|${DOES})${MINE})`;
const TELL = "(?:tell me|let me know|remind me|warn me|notify me|ping me|say so|give me a (?:heads[- ]up|nudge))";
const WHEN = '((?:by|on|until|before|in|at|come|this|next|tomorrow|tonight|today|mon|tues|wednes|thurs|fri|satur|sun|the end of)\\b.{0,40}?)';
const re = (s) => new Opened(`^${s}$`, 'iu');

const NONE = `(?:i (?:have not|haven't|did not|didn't|do not|don't) (?:heard?|got|gotten|get|received?)(?: (?:back|anything|an answer|a reply|a response))*|there(?:'s| is)(?: still)? no (?:answer|reply|response))`;

const MISSING = [
  [re(`${TELL}(?: ${WHEN})? if ${NONE} from ${NAME}(?: ${WHEN})?`), (m) => ({ who: m[2], when: m[3] || m[1] })],
  [re(`if ${NONE} from ${NAME}(?: ${WHEN})?,? (?:then )?${TELL}(?: ${WHEN})?`), (m) => ({ who: m[1], when: m[2] || m[3] })],
  [re(`${TELL}(?: ${WHEN})? if ${NAME} ${NOT}(?: ${WHEN})?`), (m) => ({ who: m[2], when: m[3] || m[1] })],
  [re(`if ${NAME} ${NOT}(?: ${WHEN})?,? (?:then )?${TELL}(?: ${WHEN})?`), (m) => ({ who: m[1], when: m[2] || m[3] })],
  [re(`(?:follow up|check back|check in|chase(?: up)?|nudge)(?: with| on)? ${NAME}(?: ${WHEN})? if (?:(?:she|he|they) ${NOT}|i (?:don't|do not|haven't|have not) (?:hear|heard|got|gotten|get)(?: (?:back|anything|an answer|a reply))*(?: from (?:her|him|them))?(?: back)?|there(?:'s| is)(?: still)? no (?:answer|reply|response))(?: ${WHEN})?`), (m) => ({ who: m[1], when: m[2] || m[3] })],
  [re(`(?:remind me|tell me) to ((?:call|ring|phone|text|message|e-?mail|write(?: to)?|ask|nudge|chase|visit|follow up with|check with) ${NAME}(?: again)?)(?: ${WHEN})? if (?:she|he|they) ${NOT}(?: ${WHEN})?`), (m) => ({ todo: m[1], who: m[2], when: m[3] || m[4] })],
];
const COMES = [
  [re(`(?:tell me|let me know|notify me|ping me) (?:when|once|as soon as|if) ${NAME} (?:has )?(?:finally )?(?:answers|replies|responds|writes back|writes|gets back|e-?mails|mails|${HAS})${MINE}`), (m) => m[1]],
  [re(`(?:when|once|as soon as) ${NAME} (?:has )?(?:finally )?(?:answers|replies|responds|writes back|writes|gets back|e-?mails|mails|${HAS})${MINE},? (?:tell me|let me know|notify me|ping me)`), (m) => m[1]],
  [re(`(?:tell me|let me know|notify me|ping me) (?:when|once|as soon as|if) (?:i (?:get|have|receive) )?(?:a|an|the|any)? ?(?:new )?(?:answer|reply|response|e-?mail|mail)s? from ${NAME}(?: (?:comes?(?: in)?|arrives?|is there|is in))?`), (m) => m[1]],
  [re(`(?:when|once|as soon as) (?:i (?:get|have|receive) )?(?:a|an|the|any)? ?(?:new )?(?:answer|reply|response|e-?mail|mail)s? from ${NAME}(?: (?:comes?(?: in)?|arrives?|is there|is in))?,? (?:tell me|let me know|notify me|ping me)`), (m) => m[1]],
];

const plain = (text) => String(text).normalize('NFC').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').replace(/^(?:(?:hey|hi|ok|okay|and|so|um|uh|bob|please)[ ,]+)*(?:(?:can|could|would|will) you (?:please )?)?/i, '').replace(/,? please$/i, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** @returns { how: 'missing' | 'comes', who, todo, when: their words for the time } or null */
function understood(text) {
  const t = plain(text);
  if (t.length > 160 || !/\b(?:if|when|once|as soon as)\b/i.test(t)) return null;
  for (const [r, of] of MISSING) {
    const m = r.exec(t), got = m && of(m);
    if (got) return { how: 'missing', todo: '', when: '', ...got, who: cap(got.who), mail: /mail/i.test(t) };
  }
  for (const [r, of] of COMES) {
    const m = r.exec(t);
    if (m) return { how: 'comes', who: cap(of(m)), todo: '', when: '', mail: /mail/i.test(t) };
  }
  return null;
}

const isFrom = (p, { who, address }) => {
  if (address) return String(p?.address || '').toLowerCase() === address.toLowerCase();
  const name = `${p?.name || ''} ${p?.address || ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  return who.includes('@') ? String(p?.address).toLowerCase() === who.toLowerCase() : who.toLowerCase().split(/[ .]+/).filter(Boolean).every((w) => name.includes(w));
};

/** What the user wrote to them last, or null: an answer is what comes after that. */
async function asked(mail, who, now) {
  const { mails } = await mail.list({ since: now - RECENT, folder: 'sent' }, { count: 60, interactive: false });
  const to = mails.map((m) => ({ m, p: (m.to || []).find((p) => isFrom(p, { who })) })).filter((x) => x.p).sort((a, b) => b.m.date - a.m.date)[0];
  return to ? { address: to.p.address, since: to.m.date, about: subject(to.m.subject), name: nameOf(to.p) } : null;
}

/** The first mail from them since then, or null. Throws when it cannot be told. */
async function answer(mail, { who, address = '', since }) {
  const { mails, failed } = await mail.list({ since: since - 60e3 }, { count: 100, interactive: false });
  const from = mails.filter((m) => m.date > since && isFrom(m.from, { who, address })).sort((a, b) => a.date - b.date)[0];
  if (!from && failed?.length) throw new Error(failed[0]);
  return from || null;
}

module.exports = { understood, asked, answer };
