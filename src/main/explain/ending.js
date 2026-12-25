'use strict';
// How an explanation ends: what to take away from it, its questions, and what the cards and a study guide are made of.
// All of it comes from the lines that are there, so it costs nothing.
const { readAsk } = require('./ask');

const MOST = 4, CARDS = 24;
const tidy = (s) => String(s || '').replace(/\*+|`/g, '').replace(/\s+/g, ' ').trim();
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const end = (s) => (/[.!?…]$/.test(s) ? s : `${s}.`);
function short(s, n) {
  const t = tidy(s);
  return t.length > n ? `${t.slice(0, n - 1).replace(/[\s,;:]+\S*$/, '')}…` : t;
}
/** "Aorta @pipe: the main pipe" */
const pair = (l) => {
  const m = /^(?:[-*•]\s+)?([^:|]{2,48}?)(?:\s+@[a-z]+)?\s*:\s+(\S.*)$/i.exec(l.trim());
  return m && !/->/.test(l) ? { of: tidy(m[1]), text: tidy(m[2]) } : null;
};
const sentences = (say) => tidy(say).match(/[^.!?]+(?:[.!?](?=\d)[^.!?]*)*[.!?…]*/g)?.map((s) => s.trim()).filter(Boolean) || [];

const last = (story) => (story.scenes.at(-1)?.kind === 'recap' ? story.scenes.at(-1) : null);
/** Three to five things to keep. @returns [{ of, text, i }]: `i` is the scene that tells it */
function pointsOf(story) {
  const { scenes } = story, recap = last(story), said = (recap?.lines || []).map(pair).filter(Boolean);
  if (said.length > 1) {
    return said.slice(0, MOST).map(({ of, text }) => {
      const key = of.toLowerCase(), i = scenes.findIndex((s) => s !== recap && `${s.title} ${s.lines.join(' ')}`.toLowerCase().includes(key));
      return { of, text: short(cap(text), 130), i: i < 0 ? null : i };
    });
  }
  const told = scenes.map((s, i) => ({ s, i })).filter(({ s }) => s !== recap && s.title && s.say);
  // The first scene mostly asks the question, so it goes before one in the middle does.
  const kept = told.length > MOST ? told.slice(1, MOST + 1) : told;
  return kept.map(({ s, i }) => ({ of: tidy(s.title), text: short(telling(s.say), 130), i })).filter((p) => p.text);
}
/** The sentence that says the most: the reason, if there is one. */
function telling(say) {
  const all = sentences(say).filter((x) => !/\?$/.test(x)), worth = (x) => Math.min(x.length, 120) + (/\b(?:because|so|that's why|therefore|than)\b/i.test(x) ? 40 : 0) - (/^(?:look|imagine|think|now|here)\b/i.test(x) ? 40 : 0);
  return all.sort((a, b) => worth(b) - worth(a))[0] || '';
}

const asksOf = (story) => story.scenes.flatMap((s) => s.asks || []).map(readAsk).filter(Boolean).slice(0, 3);
const termsOf = (story) => {
  const seen = new Set();
  return story.scenes.flatMap((s, i) => (s.terms || []).map((t) => ({ ...t, i }))).filter((t) => !seen.has(t.of.toLowerCase()) && seen.add(t.of.toLowerCase()));
};

/** Cards to learn it by: the words, the questions, and what the parts do. */
function cardsOf(story) {
  const out = [], topic = short(story.title, 60), had = new Set();
  const add = (q, a, more = {}) => {
    const key = tidy(a).toLowerCase();
    if (!key || key.length > 260 || had.has(key) || had.has(q.toLowerCase())) return;
    had.add(key).add(q.toLowerCase());
    out.push({ q, a: cap(tidy(a)), topic, from: topic, general: true, ...more });
  };
  for (const t of termsOf(story)) add(`What does “${t.of}” mean?`, t.text);
  for (const a of asksOf(story)) add(a.q, a.answer, a.why ? { from: a.why } : {});
  for (const s of story.scenes) if (['parts', 'zoom'].includes(s.kind)) for (const p of s.lines.map(pair).filter(Boolean)) add(`${short(s.title, 60)}: what is the job of “${p.of}”?`, p.text);
  for (const p of last(story)?.lines.map(pair).filter(Boolean) || []) add(`${topic}: what matters about “${p.of}”?`, p.text);
  return out.slice(0, CARDS);
}

/** All of it to read, for a study guide or a sheet of exercises. */
function textOf(story) {
  const parts = story.scenes.map((s, i) => {
    const facts = s.lines.filter((l) => /->|:/.test(l) && s.kind !== 'code').map((l) => `- ${tidy(l.replace(/\s@[a-z]+/gi, '').replace(/\s*-+>\s*/g, ' → '))}`);
    return [`## ${i + 1}. ${tidy(s.title) || 'Step'}`, tidy(s.say), ...facts, ...(s.terms || []).map((t) => `**${t.of}**: ${end(cap(t.text))}`)].filter(Boolean).join('\n');
  });
  const asks = asksOf(story).map((a) => `- ${a.q} ${end(a.answer)}${a.why ? ` ${a.why}` : ''}`);
  return [`# ${story.title}`, ...parts, asks.length && `## Check yourself\n${asks.join('\n')}`].filter(Boolean).join('\n\n');
}

module.exports = { pointsOf, asksOf, termsOf, cardsOf, textOf };
