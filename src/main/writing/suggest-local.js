'use strict';
// Complete only the part already being typed. The candidate lists stay on this PC.
const { isDelicate } = require('../memory/secrets');
const { CREDENTIAL } = require('../translation/target');
const { sensitive: protectedText } = require('./context');

// A composition is often unfinished. Even the label or the beginning of a
// credential is enough to stop, before a complete secret can be recognized.
const PRIVATE = /\b(?:authorization|bearer|session[ _-]?token|recovery (?:key|phrase))\b|\b(?:sk-|github_pat_|ghp_|xox[abp]-)|\d(?:[ -]?\d){8,}|[•●*]{3}/iu;
const hidden = (s) => /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(s);
function sensitive(text) {
  const s = text.normalize('NFKC');
  return hidden(s) || PRIVATE.test(s) || CREDENTIAL.test(s) || protectedText(s);
}

// Only explicit, single-purpose facts the user saved. The private paperwork
// card, connected mail, clipboard and arbitrary memory prose are off limits.
const FACT = /^(?:my|our|[\p{L}-]+['’]s) (?:(?:home|work|office|postal|mailing|full) )?(name|address|e-?mail(?: address)?) is (.+)$/iu;
function saved(ctx) {
  const memory = ctx.parts?.memory?.memory;
  if (!memory || ctx.settings?.get?.('memory') === false || memory.wanted?.() === false) return [];
  const found = [];
  for (const fact of memory.items || []) {
    if (fact.by !== 'you') continue;
    const m = FACT.exec(fact.text);
    if (!m || isDelicate(fact.text) || sensitive(fact.text)) continue;
    const value = m[2].replace(/[.!?]$/, '');
    const name = /^name$/i.test(m[1]);
    if (name && !/^[\p{L}\p{M}.’' -]{2,80}$/u.test(value)) continue;
    if (/^e-?mail/i.test(m[1]) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) continue;
    found.push([value, name ? 'name' : 'address']);
  }
  return found.reverse();
}

const fold = (s) => s.toLowerCase().replace(/’/g, "'");

function local(ctx, paragraph, { snippets, frequent }) {
  const tail = paragraph.normalize('NFC').replace(/\s+/gu, ' ');
  // A match can begin after a greeting or punctuation, but never inside
  // another word. Prefer a longer match, then the user's configured order.
  // Case folding can change the UTF-16 length. Slice the original spelling.
  const starts = [...tail.matchAll(/(?<![\p{L}\p{M}\p{N}@])(?=\S)/gu)]
    .map((m) => tail.length - m.index).filter((n) => n >= 3 && n < 600)
    .map((n) => ({ n, prefix: fold(tail.slice(-n)) }));
  if (!starts.length) return null;
  let best = null, matched = 0;
  function tryLine(line, source) {
    if (typeof line !== 'string' || line.length > 600 || line.length <= matched) return;
    const words = line.normalize('NFC').trim().replace(/ +/g, ' ');
    const key = fold(words);
    for (const { n, prefix } of starts) {
      if (n <= matched) break;
      if (n >= words.length || !key.startsWith(prefix)) continue;
      const text = words.slice(n);
      if (!text.trim() || sensitive(words) || sensitive(paragraph + text)) return;
      matched = n;
      best = { text, source };
      break;
    }
  }
  if (Array.isArray(snippets)) for (const s of snippets) tryLine(s, 'snippet');
  if (Array.isArray(frequent)) for (const s of frequent) tryLine(s, 'frequent');
  if (matched === tail.length) return best;
  const names = ctx.parts?.names?.names?.() || ctx.talk?.theirNames?.() || [];
  for (const name of names) tryLine(name, 'name');
  for (const [value, source] of saved(ctx)) tryLine(value, source);
  return best;
}

module.exports = { local, sensitive };
