'use strict';
// "The same again next Monday, and show me what's new": two rounds of the same list, compared by the key of the recipe.

const clean = (s) => String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim();
/** Where an entry leads, without what only counts visits. */
function place(s) {
  try {
    const u = new URL(s);
    for (const k of [...u.searchParams.keys()]) if (/^(?:utm_.*|fbclid|gclid|ref|ref_.*|session\w*|sid|tracking\w*|pos|position|page|qid|sr)$/i.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, '') + u.search;
  } catch { return s; }
}
const keyOf = (recipe) => {
  const at = recipe.key.map((k) => recipe.columns.findIndex((c) => c.name === k)).filter((i) => i >= 0);
  return (cells) => at.map((i) => (recipe.columns[i].take === 'link' ? place(clean(cells[i])) : clean(cells[i]).toLowerCase())).join('\u001f');
};

/** @param was, now  { rows: [cells], names, full } @returns { fresh: [i], gone: [cells], changed: Map i -> [{ name, was }], sure } */
function compare(recipe, was, now) {
  const key = keyOf(recipe), names = recipe.columns.map((c) => c.name), before = new Map(), fresh = [], changed = new Map(), left = new Set();
  // Columns may have been added or renamed in between: they are matched by name.
  const from = names.map((n) => was.names.indexOf(n));
  const old = was.rows.map((r) => from.map((i) => (i < 0 ? '' : r[i])));
  // The same key twice, as two trains at the same time: the first goes with the first.
  old.forEach((r, i) => { const k = key(r); (before.get(k) || before.set(k, []).get(k)).push(i); left.add(i); });
  now.rows.forEach((r, i) => {
    const mine = before.get(key(r))?.shift();
    if (mine === undefined) return void fresh.push(i);
    left.delete(mine);
    const other = names.flatMap((name, c) => (from[c] < 0 || recipe.columns[c].take === 'link' || recipe.columns[c].take === 'image' || clean(old[mine][c]) === clean(r[c]) || (!clean(r[c]) && recipe.columns[c].gone) ? [] : [{ name, was: old[mine][c] }]));
    if (other.length) changed.set(i, other);
  });
  return { fresh, gone: [...left].map((i) => old[i]), changed, sure: was.full && now.full };
}

const many = (n, one) => `${n.toLocaleString('en-US')} ${n === 1 ? one : one.endsWith('y') ? one.slice(0, -1) + 'ies' : one + 's'}`;
/** @returns what he says of it */
function told(d, lead = () => '') {
  const parts = [];
  if (d.fresh.length) parts.push(`${many(d.fresh.length, 'entry')} ${d.fresh.length === 1 ? 'is' : 'are'} new${lead(d) ? `, among them ${lead(d)}` : ''}`);
  if (d.changed.size) parts.push(`${d.changed.size.toLocaleString('en-US')} changed`);
  if (d.gone.length && d.sure) parts.push(`${d.gone.length.toLocaleString('en-US')} ${d.gone.length === 1 ? 'is' : 'are'} gone`);
  const said = parts.length ? parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}.` : `${parts[0]}.` : 'Nothing has changed since last time.';
  return said[0].toUpperCase() + said.slice(1) + (d.gone.length && !d.sure ? ' I can’t say what is gone, since one of the two rounds was not complete.' : '');
}

module.exports = { compare, told, keyOf, place, many };
