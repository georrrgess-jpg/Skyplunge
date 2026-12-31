'use strict';
// The decisions of the goals, put together and answered in one sentence: “yes to both”, “yes, but Cascais”, “the second one and no
// Sintra”. An answer that is not clear is none, and never a yes. Pure.
//
//   batch(goals) → [{ id, step, question, options: [{ label, why }], pick }]   at most four, the most urgent first
//   answers(text, batch) → { list: [{ id, step, pick?, text? }], open: [steps] } | null
//       list: what has been decided; open: the names of the steps that were left out of it. A plain “no” decides nothing and
//       leaves all of them open; null: that was no answer to them
const { choosable, over } = require('./store');
const { fill } = require('./plan');
const { bare } = require('./says');

const MOST = 4;
const batch = (goals) => goals.filter((g) => g.state === 'on').flatMap((g) => g.steps.filter((s) => choosable(g, s)).map((s) => ({ day: s.day || '9999', row: { id: g.id, step: s.id, question: fill(s.title, g), options: s.options, pick: s.pick } })))
  .sort((a, b) => a.day.localeCompare(b.day)).slice(0, MOST).map((x) => x.row);

const plain = (s) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[’`]/g, "'");
const FILL = new Set('the a an one ones of in at to for on by with and or i i\'d i\'ll we we\'d we\'ll would will want like love prefer rather take choose pick go have let\'s please then so me us my our is it its it\'s that this them option number instead better maybe definitely actually again too also case than your yours suggestion about as do does you which what where who when how should here be are goes one\'s'.split(' '));
const words = (s) => plain(s).split(/[^\p{L}\p{N}']+/u).map((w) => w.replace(/'s$|^'+|'+$/g, '')).filter((w) => w && !FILL.has(w)).map((w) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w));
const NTH = { first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, fourth: 3, '4th': 3, last: -1, latter: -1, former: 0 };
const COUNTED = { one: 0, 1: 0, two: 1, 2: 1, three: 2, 3: 2, four: 3, 4: 3 };

const GO = "(?:go (?:ahead|for it|with (?:it|them|that|those|these|both|all(?: (?:of (?:them|it)|three|four))?|everything|your (?:picks?|suggestions?|choices?)))|do (?:it|that|both|them|so)|take (?:it|them|that|those|these|both|all(?: (?:of them|three|four))?|your (?:picks?|suggestions?))|(?:sounds|looks|that's|that is|all|both(?: are)?|they're|it's)? ?(?:good|great|fine|perfect|okay|ok|right|lovely)(?: (?:to|with|for|by) me)?|agreed|i agree|as you (?:say|suggest|think)|(?:to |for )?(?:both|all(?: (?:of them|three|four))?|everything)(?: (?:of them|please|are fine|yes))?|you (?:decide|choose|pick)|up to you|whatever you (?:think|say|suggest)|i trust you|your (?:picks?|suggestions?|choices?))";
const YES = new RegExp(`^(?:(?:yes|yeah|yep|yup|sure|ok|okay|of course|please|absolutely|definitely|alright|right)(?: (?:yes|please|sure))?(?: ${GO})?|${GO})$`);
const NO = /^(?:no|nope|nah|no thanks|not (?:now|yet|today|really)|neither|none(?: of (?:them|these|those))?|later|i(?:'m| am) not sure|(?:let me|i(?:'ll| have to| need to)) (?:think|look|see)(?: (?:about (?:it|that|them)|first|at (?:it|them)))?)$/;
const NOT = /^(?:no|not|without|never|anything but|except(?: for)?|all but|nothing with|(?:i(?:'m| am) )?(?:not sure|undecided)(?: yet)? (?:about|on)|(?:i(?:'ll| have to| need to)|let me) think about)\s+/, BUT = /^(?:but|only|just|and|then|except that|although)(?:\s+|$)/;
const FINE = /\s+(?:yes|yeah|is (?:good|fine|great|ok|okay)|sounds (?:good|fine|great)|please|as you (?:say|suggest)|works)$/; // “the hotel yes, but Cascais”
const HIS = /^(?:whatever you (?:think|like|say|suggest|want)(?: is best)?|you (?:decide|choose|pick)|as you (?:say|suggest|think)|up to you)(?: (?:for|about|on|with))? (?=the |which )/; // “whatever you think for the hotel”
const KIND = new Set(['trip', 'question', 'choice', 'decision', 'part', 'thing']); // “the day trip” is “Where do you go for a day?”

function answers(text, all) {
  if (!all.length) return null;
  let t = plain(bare(text)).replace(/[.!?;:]+/g, ',').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
  if (!t || t.length > 300) return null;
  const got = new Map(), refused = new Map(), rows = all.map((row, n) => ({ row, n, asks: words(row.question), options: row.options.map((o) => ({ label: words(o.label), more: words(o.why) })) }));
  let yes = false, only = false, no = false, rest = false;
  const unasked = () => rows.filter((r) => !got.has(r.n));
  // A name that has an “and” or a comma in it is read before the sentence is cut there.
  for (const r of rows) for (const [n, o] of r.row.options.entries()) {
    const name = plain(o.label), at = / and |,/.test(name) ? t.indexOf(name) : -1;
    if (at >= 0) { got.set(r.n, { pick: n }); t = `${t.slice(0, at)} , ${t.slice(at + name.length)}`; }
  }
  for (let part of t.split(/\s*,\s*|\s+(?:and|but|then|plus|while)\s+(?=\S)/)) {
    for (let was = ''; was !== part; ) (was = part), (part = part.trim().replace(BUT, (m) => { if (/only|just/.test(m)) only = true; return ''; }));
    part = part.replace(/^(?:yes|yeah|yep|sure|ok|okay) (?=(?:to|the|for) )/, (m) => { yes ||= /^(?:yes|yeah|yep|sure|ok|okay) to (?:both|all)/.test(`${m}${part.slice(m.length)}`); return ''; }).replace(/^to (?=the )/, '').replace(HIS, '');
    if (!part) continue;
    if (YES.test(part)) { yes = true; continue; }
    if (NO.test(part)) { no = true; continue; }
    if (/^(?:the )?(?:rest|others?|other (?:one|two|three))(?: (?:as you (?:say|suggest)|is fine|are fine|yes|too))?$/.test(part)) { rest = true; continue; }
    const against = NOT.test(part), said = part.replace(NOT, '').replace(FINE, ''), want = words(said);
    // The first, the second: of the options of a decision that is named with it, or of the next one that has no answer yet.
    const nth = Object.keys(NTH).find((w) => want.includes(w)) || (/\b(?:option|number|nr) (\w+)\b/.exec(said)?.[1] in COUNTED ? 'counted' : ''), left = want.filter((w) => w !== nth && !(nth === 'counted' && w in COUNTED));
    const asked = left.length ? rows.filter((r) => left.every((w) => r.asks.includes(w))) : [];
    if (nth && (asked.length === 1 || !left.length)) {
      const r = asked[0] || (only ? null : unasked()[0]), i = nth === 'counted' ? COUNTED[/\b(?:option|number|nr) (\w+)\b/.exec(said)[1]] : NTH[nth], pick = i < 0 && r ? r.row.options.length + i : i;
      if (!r || !r.row.options[pick]) return null;
      if (against) refused.set(r.n, [...(refused.get(r.n) || []), pick]);
      else got.set(r.n, { pick });
      continue;
    }
    if (!want.length) { if (/^(?:it|that|this|them|these|those|(?:the )?one)$/.test(said)) continue; return null; }
    // Only the question is named: “the hotel” is what he would take for it.
    const named = (all) => (all.length ? rows.filter((r) => all.every((w) => r.asks.includes(w))) : []), exact = named(want), about = exact.length ? exact : named(want.filter((w) => !KIND.has(w)));
    if (about.length === 1) {
      if (against) refused.set(about[0].n, about[0].row.options.map((_, i) => i));
      else got.set(about[0].n, { pick: about[0].row.pick });
      continue;
    }
    // By name: every word has to stand in the option, or in its question. One word more is something else.
    const found = [];
    for (const how of ['label', 'more']) {
      if (found.length) break;
      for (const r of rows) for (const [n, o] of r.options.entries()) {
        const has = how === 'label' ? o.label : [...o.label, ...o.more], hit = want.filter((w) => has.includes(w) || (w.length > 4 && has.some((x) => x.startsWith(w.slice(0, -1)) && Math.abs(x.length - w.length) < 3)));
        if (hit.length && want.every((w) => hit.includes(w) || r.asks.includes(w) || KIND.has(w))) found.push({ r, n, hit: hit.length, named: want.filter((w) => !hit.includes(w)).length });
      }
    }
    const most = Math.max(0, ...found.map((f) => f.hit + f.named)), best = found.filter((f) => f.hit + f.named === most);
    if (best.length === 1) {
      const [{ r, n }] = best;
      if (against) refused.set(r.n, [...(refused.get(r.n) || []), n]);
      else if (got.has(r.n) && got.get(r.n).pick !== n) return null; // two answers to one question
      else got.set(r.n, { pick: n });
      continue;
    }
    if (best.length > 1) return null;
    // Something of their own, when it is plain which question it is for: “for the hotel, the Memmo”.
    const own = /^(?:i'd|we'd|i would|we would|i want|we want|i|we|let's)? ?(?:(?:rather|prefer|take|go (?:to|with|for)|have|choose)(?: (?:to|take|go to|have))? )+(.+)$/.exec(said)?.[1];
    if (rows.length === 1 && own && !against && own.split(' ').length <= 8) { got.set(0, { text: own, said: part }); continue; }
    return null;
  }
  for (const [n, out] of refused) {
    if (got.has(n)) continue;
    const left = rows[n].row.options.map((_, i) => i).filter((i) => !out.includes(i));
    got.set(n, left.length === 1 ? { pick: left[0] } : { open: true });
  }
  if ((yes && !(no && !got.size)) || rest) for (const r of rows) if (!got.has(r.n) && !(only && got.size)) got.set(r.n, { pick: r.row.pick });
  if (!got.size && !no) return null;
  const list = rows.filter((r) => got.has(r.n) && !got.get(r.n).open).map((r) => { const { pick, text: own } = got.get(r.n); return { id: r.row.id, step: r.row.step, ...(own ? { text: asSaid(text, own) } : { pick }) }; });
  return { list, open: rows.filter((r) => !list.some((x) => x.id === r.row.id && x.step === r.row.step)).map((r) => r.row.step) };
}
/** Their own words as they have said them, with capitals and accents. */
function asSaid(text, own) {
  const s = String(text).replace(/[’`]/g, "'"), at = plain(s).indexOf(own);
  return (at >= 0 && plain(s).length === s.length ? s.slice(at, at + own.length) : own).replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

/**
 * “Take Alfama after all”: an answer that was given long ago, or is taken before it is asked for. Only by the name of an option,
 * and with a word that takes one, as nothing of the kind has been asked just now.
 */
const TAKES = /\b(?:take|taking|go (?:for|with)|going (?:for|with)|choose|pick|prefer|rather|want|like)\b/i, AFTER = /[\s,]+(?:after all|instead|now|please|though|then)(?=[\s.!,]*$)/i;
/** @param sure they have taken back what they said before: “I changed my mind, Cascais for the day trip” */
function later(text, goals, { sure = false } = {}) {
  const said = String(text).trim();
  let t = said.replace(/^(?:(?:no|actually|sorry|wait|oh|hm+|well)[\s,]+)+/i, '').replace(AFTER, '').replace(/^(?:for|with|on|in) [^,]{2,40}, (?=i\b|we\b|let|take|change|make)/i, '');
  // “Change the hotel to Baixa House” says first which question it is, and only then the answer.
  const swap = /^(?:change|switch|swap) (.+?) (?:to|for|with) (.+)$/i.exec(t);
  if (swap) t = /^(?:it|that|this)$/i.test(swap[1]) ? `take ${swap[2]}` : `take ${swap[2]} for ${swap[1]}`;
  if (!(sure || TAKES.test(t) || AFTER.test(said)) || t.length > 160 || /\?\s*$/.test(t)) return null;
  const rows = goals.filter((g) => ['on', 'paused'].includes(g.state)).flatMap((g) => g.steps.filter((s) => s.who === 'decide' && s.state !== 'skipped' && s.options.length && (over(s) || choosable(g, s))).map((s) => ({ id: g.id, step: s.id, question: fill(s.title, g), options: s.options, pick: s.pick })));
  if (!rows.length || !named(t, rows)) return null;
  // “… for Lisbon” says whose it is, and is no part of the name.
  const names = new Set(goals.flatMap((g) => words(`${g.title} ${(g.names || []).join(' ')}`))), whose = / (?:for|in|on) (?:the |my |our )?([\p{L}\d' ]+)$/iu.exec(t);
  const got = answers(whose && words(whose[1]).every((w) => names.has(w)) ? t.slice(0, whose.index) : t, rows), list = (got?.list || []).filter((x) => !x.text);
  return list.length && list.length === got.list.length ? list : null;
}
/** Whether a word of one of the options stands in it, and not only of the question. */
function named(text, rows) {
  const has = new Set(words(text));
  return rows.some((r) => { const asked = new Set(words(r.question)); return r.options.some((o) => words(o.label).some((w) => w.length > 2 && !asked.has(w) && has.has(w))); });
}

module.exports = { batch, answers, later, named };
