'use strict';
// The same job, shown a second time: what was another one this time is what changes, and what was only done once may have
// been a detour. The newer demonstration counts; names, answers and what he knows of the buttons stay.
const { opOf, TYPES } = require('../teach/lines');
const { boxOf } = require('./understand');

/** What a step does, without the value in it. */
const shape = (l) => { const op = opOf(l); return op === 'set' ? `set ${boxOf(l).toLowerCase()}` : TYPES.has(op) ? op : op === 'file' ? op : l.toLowerCase(); };
const valueIn = (l) => { const op = opOf(l); return op === 'set' ? l.slice(l.indexOf(':', l.indexOf(boxOf(l)) + boxOf(l).length) + 1).trim() : TYPES.has(op) || op === 'file' ? l.slice(op.length).trim() : ''; };

/** Which lines belong together. @returns [[i, j]] with null for what is only in one */
function align(a, b) {
  const n = a.length, m = b.length, t = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = shape(a[i]) === shape(b[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (shape(a[i]) === shape(b[j])) out.push([i++, j++]);
    else if (t[i + 1][j] >= t[i][j + 1]) out.push([i++, null]);
    else out.push([null, j++]);
  }
  while (i < n) out.push([i++, null]);
  while (j < m) out.push([null, j++]);
  return out;
}

/**
 * @param old the skill as it is  @param now what study() made of the new demonstration  @param shownWith the old lines with the values they had
 * @returns { answers for made(), differs: [labels], gone: [lines], added: [lines], like: how much is the same, 0 to 1 }
 */
function compare(old, now, shownWith) {
  const pairs = align(shownWith, now.lines), both = pairs.filter(([i, j]) => i !== null && j !== null), answers = {}, differs = [];
  for (const [i, j] of both) {
    const was = valueIn(shownWith[i]), is = valueIn(now.lines[j]);
    if (!is || !was) continue;
    for (const g of now.gaps) {
      if (!is.includes(g.value)) continue;
      if (was !== is && !was.includes(g.value)) { answers[g.key] = 'ask'; if (!differs.includes(g.label)) differs.push(g.label); }
      else if (!(g.key in answers)) {
        // The same both times: as he had it, asked for or fixed.
        const p = old.params.find((x) => x.label === g.label);
        answers[g.key] = p?.ask ? 'ask' : p?.kind === 'date' && g.words ? 'words' : undefined;
        if (!answers[g.key]) delete answers[g.key];
      }
    }
  }
  return { answers, differs, gone: pairs.filter(([, j]) => j === null).map(([i]) => shownWith[i]), added: pairs.filter(([i]) => i === null).map(([, j]) => now.lines[j]), like: both.length / Math.max(1, Math.min(shownWith.length, now.lines.length)) };
}

module.exports = { compare, align, shape, valueIn };
