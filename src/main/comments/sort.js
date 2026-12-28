'use strict';
// The one call that sorts all comments, the small one for another version, and what is let through of the answers. Names
// stay here: the model reads "Reviewer A".
const { legible } = require('../outside');
const { secretText } = require('../evidence/sensitive');
const { script } = require('./write');

const KINDS = ['small', 'large', 'question', 'opinion', 'praise', 'done'];
const RULES = 'Change only what the comment asks for and keep everything else in the passage word for word, in the language of the passage. Never add facts, names, numbers or dates that are not in the passage or in the comments. "after" has exactly as many texts as "passage".';
const REPLY = 'A reply is what I would write under the comment, in the first person, in the language of the comment, at most 20 words, plain and friendly, no greeting. It only says what the change really does.';
const SORT = `I am the author of a document. Below are the comments that reviewers left, each group with the passage it belongs to. Sort every group and propose what to do.
kind is one of: "small" (it is clear what is wanted and only a few words change), "large" (clear, but a sentence or more is rewritten or added), "question" (I have to answer or decide something that nobody else can know), "opinion" (a matter of taste, or the reviewers disagree), "praise", "done" (the passage or a reply shows that it has been dealt with).
${RULES} ${REPLY}
For "small" and "large" give after and reply. For "opinion" give after if a good version exists, and reply. For "question" give ask: the one short question that I must answer, and leave after and reply empty. For "praise" and "done" give at most a reply.
clash: if comments in one group want opposite things, one short sentence on what they disagree about, otherwise "". opposed: pairs of ids of different groups whose comments contradict each other.
Return {"groups":[{"id":"","kind":"","after":["…"] or null,"reply":"","ask":"","clash":""}],"opposed":[["id","id"]]}.`;
const ONE = `I am the author of a document. Below is one passage and what reviewers said about it. ${RULES} ${REPLY}
If "answer" is there, it is my answer to their question: put it into the passage only if the passage has to change because of it, and answer the reviewer with it. If "not" is there, those versions were not what I wanted: write one that is clearly different.
Return {"after":["…"] or null,"reply":""}.`;

const cap = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const plain = (s, n) => cap(legible(String(s || '')).trim(), n);
const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + (i % 26))}${Math.floor(i / 26) + 1}`);

// Names that are words as well. At the beginning of a sentence they are taken for the word.
const WORDS = new Set('will may mark grant page frank rose grace hope bill rich art dean young long short king white black brown green gray grey word price case field hall wood stone day may april june august summer autumn winter faith joy dawn eve sky pat rob sue drew chase miles van bond bush cook fisher baker mason hunter carter porter parker marks banks waters rivers wells hill lake ford west east north love best good new old small little sharp swift strong wise noble major sage olive ivy holly iris daisy penny crystal ruby amber jade max guest user reviewer author editor team office legal admin'.split(' '));
const spelled = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The names of the people in it as "Reviewer A": whole words only, the full name before its parts, and a first or last name where it is written as one. */
function veiled(text, names) {
  const full = [...names].filter(([n]) => n.length > 2), had = new Set(full.map(([n]) => n)), parts = [];
  for (const [n, x] of full) for (const p of n.split(/[\s.,_@]+/)) if (p.length > 2 && /^\p{Lu}/u.test(p) && !had.has(p)) { had.add(p); parts.push([p, x]); }
  let t = text;
  const swap = (n, by, flags) => { t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${spelled(n)}(?![\\p{L}\\p{N}])`, flags), by); };
  for (const [n, x] of full.sort((a, b) => b[0].length - a[0].length)) swap(n, (hit, at, s) => (/\s/.test(n) || !WORDS.has(n.toLowerCase()) || named(s, at, hit) ? x : hit), 'gu');
  for (const [n, x] of parts.sort((a, b) => b[0].length - a[0].length)) swap(n, (hit, at, s) => (!WORDS.has(n.toLowerCase()) || named(s, at, hit) ? x : hit), 'gu');
  return t;
}
/** Whether "Will" or "Page" is a name at this place: in the middle of a sentence and no "Page 3", or spoken to: "Mark, please". */
const named = (s, at, hit) => { const before = s.slice(0, at), after = s.slice(at + hit.length); return !/^\s*\d/.test(after) && (/[\p{Ll},;]\s+$/u.test(before) || /^(?:,| here\b|:|['’]s\b)/.test(after)); };

/** What the model gets to see. A passage with something in it that looks like a password or a card number stays here.
 *  @returns { groups, left: ids that are not sent } */
function packet(decisions, { style = '', only, extra } = {}) {
  const names = new Map(), left = [], who = (n) => { if (!names.has(n)) names.set(n, `Reviewer ${letter(names.size)}`); return names.get(n); }, groups = [];
  const veil = (s) => veiled(s, names);
  for (const d of decisions) for (const t of d.threads) { who(t.who); t.replies.forEach((r) => who(r.who)); }
  for (const d of decisions) {
    if (only && d.id !== only) continue;
    if ([...d.before, ...d.threads.flatMap((t) => [t.text, ...t.replies.map((r) => r.text)])].some((s) => secretText(s))) { left.push(d.id); continue; }
    groups.push({ id: d.id, passage: d.before.map((s) => plain(s, 1600)), ...(d.wide && { long: true }), ...(d.around && { around: plain(d.around, 300) }),
      comments: d.threads.map((t) => ({ from: who(t.who), ...(t.words && t.words !== d.before.join('\n') && { on: plain(t.words, 200) }), ...(t.gone && { deleted: plain(t.gone, 200) }), says: plain(veil(t.text), 900), ...(t.replies.length && { replies: t.replies.map((r) => ({ from: who(r.who), says: plain(veil(r.text), 500) })) }) })) });
  }
  return { payload: { ...(style && { myStyle: plain(style, 300) }), groups, ...extra }, left, names };
}

const NUMBERS = /\d+(?:[.,:]\d+)*/g, NO = /\b(?:not|no|never|none|without|kein\w*|nicht|nie)\b|n['’]t\b/gi;
const digits = (s) => new Set((s.match(NUMBERS) || []).map((x) => x.replace(/[.,]/g, '')));
/** How many words another version changes. */
const size = (before, after) => before.reduce((n, b, i) => n + script(b, after[i]).reduce((k, s) => k + Math.max((b.slice(s.from, s.to).match(/[\p{L}\p{N}]+/gu) || []).length, (s.text.match(/[\p{L}\p{N}]+/gu) || []).length), 0), 0);

/** One proposal, held against the passage and what was said. @returns { after, small, why: what kept a version out } */
function proposal(d, after, more = '') {
  if (!Array.isArray(after) || d.wide || !d.before.length) return { after: null };
  if (after.length !== d.before.length || after.some((s) => typeof s !== 'string' || legible(s) !== s || /[\u0000-\u0008]/.test(s))) return { after: null, why: 'form' };
  const now = after.map((s) => s.replace(/\s*\n\s*/g, ' ').trim());
  if (now.every((s, i) => s === d.before[i])) return { after: null };
  const said = [...d.before, ...d.threads.flatMap((t) => [t.text, ...t.replies.map((r) => r.text)]), more].join(' '), known = digits(said);
  if ([...digits(now.join(' '))].some((x) => !known.has(x))) return { after: null, why: 'number' };
  if (now.some((s, i) => s.length > d.before[i].length * 3 + 700)) return { after: null, why: 'long' };
  const count = (list, rule) => (list.join(' ').match(rule) || []).length, comments = d.threads.map((t) => t.text).join(' ');
  const kept = [...digits(d.before.join(' '))].every((x) => digits(now.join(' ')).has(x)) || digits(comments).size > 0;
  return { after: now, small: size(d.before, now) <= 8 && kept && (count(now, NO) === count(d.before, NO) || count([comments], NO) > 0) };
}
/** A reply may be short, may not bring in a number, and has to be one a person would sign. */
function reply(d, s, more = '') {
  if (typeof s !== 'string') return '';
  const t = legible(s).replace(/\s+/g, ' ').trim(), known = digits([...d.before, ...(d.after || []), ...d.threads.flatMap((x) => [x.text, ...x.replies.map((r) => r.text)]), more].join(' '));
  return !t || t.length > 320 || /\bReviewer [A-Z]\d?\b|as an ai|https?:/i.test(t) || [...digits(t)].some((x) => !known.has(x)) ? '' : t;
}
/** @returns { groups: Map of id to { kind, after, reply, ask, clash }, opposed } with only what fits the document; null when nothing does */
function checked(answer, decisions) {
  if (!Array.isArray(answer?.groups)) return null;
  const by = new Map(decisions.map((d) => [d.id, d])), out = new Map();
  for (const g of answer.groups) {
    const d = by.get(g?.id);
    if (!d || out.has(d.id) || !KINDS.includes(g.kind)) continue;
    const p = ['praise', 'done', 'question'].includes(g.kind) ? { after: null } : proposal(d, g.after);
    let kind = g.kind;
    if (kind === 'small' && p.after && !p.small) kind = 'large';
    if (kind === 'small' && !p.after) kind = 'large';
    const clash = d.threads.length + d.threads[0].replies.length > 1 && typeof g.clash === 'string' ? plain(g.clash, 200) : '';
    if (clash && kind !== 'done') kind = 'opinion';
    const ask = kind === 'question' ? plain(g.ask, 240) || 'What do you want to answer?' : '';
    out.set(d.id, { kind, after: p.after, reply: reply({ ...d, after: p.after }, g.reply), ask, clash, why: p.why || '' });
  }
  const opposed = (Array.isArray(answer.opposed) ? answer.opposed : []).filter((p) => Array.isArray(p) && p.length === 2 && p[0] !== p[1] && p.every((id) => by.has(id))).slice(0, 20);
  return out.size ? { groups: out, opposed } : null;
}
module.exports = { SORT, ONE, KINDS, packet, checked, proposal, reply };
