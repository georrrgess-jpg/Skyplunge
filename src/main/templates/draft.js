'use strict';
// A text on its way to becoming a template: what changes in it is found by lining it up with earlier ones, and the first
// guesses for its name and mark are made. The page shows the places; what they correct comes back as places again.
const { align, put, distance } = require('./align');
const { earlier, telling } = require('./kin');
const { gapsIn, readDate, write } = require('./gaps');
const { wrong } = require('../writing/marks');

const GREETING = /^\s*(?:hi|hello|hey|dear|good (?:morning|afternoon|evening)|to whom)\b/i;
const WORDY = /^(?:template|untitled|document|book|new|text|copy|final|draft|version)$/i;

function nameFor(text, { subject = '', file = '' } = {}) {
  const from = (s) => s.replace(/\.[a-z]{2,5}$/i, '').replace(/^(?:(?:re|fwd?|aw|wg)\s*:\s*)+/i, '').replace(/\S*\d\S*/g, ' ').replace(/[_|–—-]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter((w) => !WORDY.test(w)).slice(0, 4).join(' ').replace(/\b(?:for|from|of|to|with|the|a|and|in|on)$/i, '').trim();
  const s = from(subject) || from(file);
  if (s) return s[0].toUpperCase() + s.slice(1, 40);
  const first = text.split('\n').map((l) => l.trim()).find(Boolean) || '';
  if (!GREETING.test(first) && first.length < 50 && !/[.!?:,]$/.test(first) && from(first)) return from(first);
  const about = /\b(offer|invoice|appointment|reminder|report|order|meeting|application|invitation|receipt|contract|booking|delivery|payment|minutes|room|parcel|rent|trial|complaint|newsletter)\b/i.exec(text)?.[1] || /\bthank you\b/i.exec(text)?.[0] || telling(text, 1)[0] || 'My text';
  return about[0].toUpperCase() + about.slice(1).toLowerCase();
}
function markFor(name, others) {
  const w = (name.toLowerCase().match(/[\p{L}\p{N}]+/gu) || ['text']).join('').slice(0, 12);
  for (let n = 1; ; n++) { const m = `;${n > 1 ? w.slice(0, 12) + n : w}`; if (!wrong(m, others)) return m; if (n > 50) return ''; }
}
/** Dates that always lay as far behind the day the text was written get that said: "in two weeks". */
function whens(text, gaps, found, now) {
  for (const g of gaps) if (g.kind === 'date' && !g.when) {
    const own = readDate(text.slice(g.from, g.to), now)?.date, rows = own ? [[own, now]] : [];
    for (const f of found) if (f.when) {
      const it = align(f.text, [text]).filter((x) => x.kind === 'date').find((x) => x.name === g.name), d = it && readDate(f.text.slice(it.from, it.to), new Date(f.when))?.date;
      if (d) rows.push([d, new Date(f.when)]);
    }
    g.when = distance(rows);
  }
}

/** @returns { text, gaps, name, mark, kind, found: [{ name, from, when }], failed } */
async function draft(ctx, text, { subject = '', file = '', path = '', kind = '', people = [], marks = [], places = null, now = new Date(), signal } = {}) {
  const { found, failed } = await earlier(ctx, text, { file: path, signal });
  const gaps = align(text, found.map((f) => f.text), { people });
  whens(text, gaps, found, now);
  const name = nameFor(text, { subject, file });
  return { text, gaps: gaps.map(({ from, to, name: n, kind: k, options, as, when, long, sure }) => ({ from, to, name: n, kind: k, options, as, when: when || '', long: !!long, sure })), name, mark: markFor(name, marks), subject, kind: kind || (GREETING.test(text) ? 'mail' : 'text'), places,
    found: found.map(({ name: n, from, when }) => ({ name: n, from, when })), failed };
}
/** A template that is there already, as places. */
const again = (text) => ({ text, gaps: gapsIn(text).map(({ from, to, name, kind, options, when, as, long }) => ({ from, to, name, kind, options, when, as, long: !!long, sure: 1 })) });

/** What the page has sent, or an error they can read. @returns [{ from, to, words }], the places in order */
function places(text, gaps) {
  if (!Array.isArray(gaps) || gaps.length > 300) throw Error('Those are too many gaps for one template.');
  let at = 0;
  return [...gaps].map((g) => {
    if (typeof g?.words === 'string') return { from: g.from, to: g.to, words: g.words.replace(/[‹›]/g, '').slice(0, 2000) }; // no gap any more
    if (!String(g?.name || '').trim()) throw Error('Every gap needs a name.');
    if (g.kind === 'choice' && (!Array.isArray(g.options) || new Set(g.options.map((o) => String(o).trim()).filter(Boolean)).size < 2)) throw Error(`Give “${String(g.name).slice(0, 40)}” at least two choices.`);
    return { from: g.from, to: g.to, words: write({ name: String(g.name), kind: ['person', 'date', 'amount', 'choice'].includes(g.kind) ? g.kind : 'text', options: (g.options || []).map(String), when: String(g.when || ''), as: String(g.as || ''), long: g.long === true }) };
  }).sort((a, b) => a.from - b.from).filter((g) => { if (!Number.isInteger(g.from) || !Number.isInteger(g.to) || g.from < at || g.to <= g.from || g.to > text.length) throw Error('Two gaps lie over each other. Take one of them away.'); at = g.to; return true; });
}
const compose = (text, gaps) => put(text, places(text, gaps), (g) => g.words);

module.exports = { draft, again, places, compose, nameFor, markFor, GREETING };
