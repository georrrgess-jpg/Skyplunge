'use strict';
// Which guide goes along with which window and request, whether the quick way is in it, and what it costs.
//   node test/know-bench.js [folder of another version] [--all]
const path = require('node:path');
const cases = require('./know/windows'), unseen = require('./know/unseen'), reworded = require('./know/reworded');
const others = process.argv.slice(2).filter((a) => !a.startsWith('--')), all = process.argv.includes('--all');

/** As in cost-bench.js: a word is a token, or more when it is long; so are three digits; signs share one. */
function tokens(s) {
  let n = 0;
  for (const [m] of s.matchAll(/ ?\p{L}+|\p{N}{1,3}|[^\s\p{L}\p{N}]+|\s*\n\s*/gu)) {
    const w = m.trim();
    if (/^\p{L}/u.test(w)) n += (w.length <= 9 ? 1 : Math.ceil(w.length / 9)) + (/[a-z][A-Z]/.test(w) ? 1 : 0);
    else n += /^\p{N}/u.test(w) || !w ? 1 : Math.ceil(w.length / 2.5);
  }
  return n;
}

/** @returns { rows, right, ways, tokens, per: { program: { n, tokens } } } */
function measure(root, list = cases) {
  const { advice, appOf } = require(path.join(path.resolve(root), 'src/main/guides'));
  const rows = list.map(([title, exe, text, app, must]) => {
    const front = { title, exe }, lines = advice({ front, texts: text, wish: text }), said = lines.map((l) => l.text).join('\n');
    const found = app === 'windows' && lines.some((l) => l.key === app) ? app : appOf(front); // the desktop shows no program for the PC itself
    return { title, text, app, found, ok: found === app, way: must.test(said), tokens: tokens(said), keys: lines.map((l) => l.key) };
  });
  const per = {};
  for (const r of rows) {
    const p = (per[r.app] ||= { n: 0, tokens: 0 });
    p.n++;
    p.tokens += r.tokens;
  }
  return { rows, right: rows.filter((r) => r.ok).length, ways: rows.filter((r) => r.way).length, tokens: rows.reduce((n, r) => n + r.tokens, 0) / rows.length, per };
}
module.exports = { measure, tokens, cases, unseen, reworded };

if (require.main === module) {
  for (const list of [cases, unseen, reworded]) {
    const now = measure(path.join(__dirname, '..'), list), was = others.map((o) => measure(o, list));
    for (const [name, m] of [...was.map((m) => ['before', m]), ['now', now]]) {
      console.log(`${name}: right program ${m.right} of ${m.rows.length}, the quick way told ${m.ways} of ${m.rows.length}, ${m.tokens.toFixed(0)} tokens on average, most ${Math.max(...m.rows.map((r) => r.tokens))}`);
      if (all || name === 'now') for (const r of m.rows.filter((x) => !x.ok || !x.way)) console.log(`   ${r.ok ? '' : `[${r.found || 'none'}, not ${r.app}] `}${r.way ? '' : '[way missing] '}${r.title} | ${r.text} (${r.keys})`);
    }
    if (was.length) console.log(Object.entries(now.per).map(([k, p]) => `${k} ${Math.round(was[0].per[k].tokens / p.n)} > ${Math.round(p.tokens / p.n)}`).join(', '));
  }
}
