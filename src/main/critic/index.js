'use strict';
// The strict second look before something counts as finished. What can be measured is measured on the PC and costs nothing;
// what only an eye can tell is asked of the model together with the wish to better it, so that both are one request.
//
//   measure({ kind, request, made, source }) => { findings: [{ what, fix, grave }], score }      from ./measures/<kind>.js
//   rubric(kind, request) => what a strict expert looks at, for the model
//   best(versions) => the one to keep
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, 'measures');
const MEASURES = new Map((fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter((f) => f.endsWith('.js')).map((f) => [f.slice(0, -3), require(path.join(dir, f))]));
/** How often a thing is sent back, by what they are willing to spend, see ../cost-level.js */
const ROUNDS = { cheapest: 0, balanced: 1, best: 3 };
const GRAVE = 2.5, SMALL = 0.7;

function measure({ kind, ...rest }) {
  let findings = [];
  try { findings = MEASURES.get(kind)?.measure?.(rest) || []; } catch (e) { console.error('Critic:', kind, e.message); }
  return { findings, score: Math.max(0, 10 - findings.reduce((n, f) => n + (f.grave ? GRAVE : SMALL), 0)) };
}

const rubric = (kind, request = '') => `Now be the critic. ${MEASURES.get(kind)?.rubric?.trim() || 'Is it what was asked for, whole, and as good as a professional would hand over?'}${request ? `\nCompare it with the wish, word by word: ${request}` : ''}`;

/** The model's own score counts where there is one. A version that nobody has looked at has to be measurably as good as the one before. */
function best(versions) {
  const worth = (v, i) => {
    if (v.score !== null && v.score !== undefined) return v.score - (10 - v.local.score) * 0.5;
    const before = versions[i - 1];
    return before && before.score !== null ? before.score - (10 - before.local.score) * 0.5 + (v.local.score >= before.local.score ? 0.5 : -1) : v.local.score * 0.7;
  };
  return versions.map((v, i) => ({ v, w: worth(v, i), i })).sort((a, b) => b.w - a.w || b.i - a.i)[0]?.v;
}

module.exports = { measure, rubric, best, ROUNDS, MEASURES };
