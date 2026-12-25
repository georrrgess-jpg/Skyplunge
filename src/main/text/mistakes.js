'use strict';
// Spelling and grammar: the model names only what is wrong and how it is right, and that is put into the text
// here. So nothing else can change, a long text is done as fast as a short one, and what was changed is known.

const ARROW = /\s*(?:=>|⇒|→|->)\s*/;
const NO_MISTAKES = /^(?:(?:there (?:are|were) )?no (?:mistakes|errors|corrections|changes)\b|(?:it|the text|everything) (?:is|looks) (?:already )?(?:correct|fine|good)\b)/i;
const REMARK = /\s+\((?:[^()]*\b(?:spelling|grammar|typo|punctuation|agreement|tense|capital\w*|apostrophe|comma|missing|article|plural|verb|word|homophone|misspell\w*)\b[^()]*)\)$/i;
const MOST = 1600; // words that are compared one by one

/** @returns { edits: [[wrong, right]], whole }: `whole` is the reply when it is no list of corrections, or null when there is nothing wrong */
/** Without the remark behind it or the stars around it that nobody asked for. */
function plain([wrong, right]) {
  const starred = /^(\*{1,2}|_)([^*]+)\1$/, a = starred.exec(wrong), b = starred.exec(right);
  if (a && b) [wrong, right] = [a[2], b[2]];
  return [wrong, wrong.includes('(') ? right : right.replace(REMARK, '')];
}
function editsIn(reply) {
  const t = reply.trim();
  if (/^NOTHING\b/i.test(t) || !t || (t.length < 90 && NO_MISTAKES.test(t))) return { edits: [], none: true };
  const edits = [], other = [];
  for (const line of t.split('\n').map((l) => l.trim()).filter(Boolean)) {
    const at = ARROW.exec(line);
    if (!at) other.push(line);
    else edits.push([line.slice(0, at.index), line.slice(at.index + at[0].length)].map((x) => x.trim().replace(/^(?:[-*•]|\d+[.)])\s+(?=\S)/, '').replace(/^(["“`])([^]*)["”`]$/, '$2')));
  }
  return edits.length ? { edits: edits.map(plain).filter(([a, b]) => a && a !== b) } : { edits: [], whole: other.join('\n') };
}

const LETTER = /[\p{L}\p{N}]/u;
const even = (s) => s.replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[\u00a0\t]/g, ' '); // letter for letter, so places stay the same
/** Every place where some words stand by themselves, not inside of others. */
function places(text, words) {
  const out = [];
  for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1)) {
    const a = text[i - 1] || ' ', b = text[i + words.length] || ' ';
    if (!(LETTER.test(a) && LETTER.test(words[0])) && !(LETTER.test(b) && LETTER.test(words.at(-1)))) out.push(i);
  }
  return out;
}

/** @returns { text, done: [[wrong, right]], lost: the ones whose place is not clear } */
function apply(text, edits) {
  const done = [], lost = [], found = [];
  const flat = even(text);
  let from = 0;
  for (const [wrong, right] of edits) {
    const all = places(flat, even(wrong)).filter((i) => !found.some((f) => i < f.to && i + wrong.length > f.from));
    const at = all.length === 1 ? all[0] : all.find((i) => i >= from); // they come in the order of the text
    if (at === undefined) {
      if (done.some(([a, b]) => even(a).includes(even(wrong)) && even(b).includes(even(right)))) continue; // said twice
      lost.push([wrong, right]);
      continue;
    }
    found.push({ from: at, to: at + wrong.length, right });
    from = at + wrong.length;
    done.push([wrong, right]);
  }
  let out = text;
  for (const f of found.sort((a, b) => b.from - a.from)) out = out.slice(0, f.from) + f.right + out.slice(f.to);
  return { text: out, done, lost };
}

const words = (t) => t.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*|[^\s\p{L}\p{N}]+/gu) || [];
/** What is different, a few words at a time: [[was, is]]. */
function differences(before, after) {
  let a = words(before), b = words(after), head = 0;
  while (head < a.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < Math.min(a.length, b.length) - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const lead = a[head - 1];
  [a, b] = [a.slice(head, a.length - tail), b.slice(head, b.length - tail)];
  if (!a.length && !b.length) return [];
  if (a.length > MOST || b.length > MOST) return [[a.slice(0, 8).join(' '), b.slice(0, 8).join(' ')]];
  const w = b.length + 1, best = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) best[i * w + j] = a[i] === b[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  const out = [];
  let i = 0, j = 0, was = [], is = [], before1 = lead;
  const close = () => {
    if (was.length || is.length) {
      const next = a[i], beside = !was.length || !is.length ? before1 || next : '';
      const add = (list) => (beside ? (before1 ? [beside, ...list] : [...list, beside]) : list);
      out.push([add(was), add(is)].map((x) => x.join(' ').replace(/ ([.,;:!?)\]”’%]+)/g, '$1').replace(/([([“]) /g, '$1')));
    }
    was = [];
    is = [];
  };
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      close();
      before1 = a[i];
      i++;
      j++;
    } else if (j >= b.length || (i < a.length && best[(i + 1) * w + j] >= best[i * w + j + 1])) was.push(a[i++]);
    else is.push(b[j++]);
  }
  close();
  return out;
}

/** How much of a text is still there word for word, from 0 to 1. */
function likeness(a, b) {
  const x = words(a.toLowerCase()), left = new Map();
  for (const w of words(b.toLowerCase())) left.set(w, (left.get(w) || 0) + 1);
  let same = 0;
  for (const w of x) if (left.get(w) > 0) (same++, left.set(w, left.get(w) - 1));
  return x.length ? same / Math.max(x.length, words(b).length) : 1;
}

module.exports = { editsIn, apply, differences, likeness };
