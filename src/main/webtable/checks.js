'use strict';
// Looks at the rows while they come: does a page still look like the ones before, how many values are empty, what stood
// there twice, and does the number at the end fit what the page says?

const share = (rows, i) => rows.filter((r) => r[i]).length / Math.max(1, rows.length);
/** Does this page differ from those before? @param got { rows, entries, odd } @returns what is odd, in words, or '' */
function differs(recipe, before, got, { first } = {}) {
  if (!got.rows.length) return got.odd ? 'the rows have another number of columns' : first || !before.length ? 'I find no entries on it' : 'the entries are not where they were';
  // As many cells as before in each row.
  if (recipe.usual && got.odd > got.rows.length) return 'the rows have another number of columns';
  const small = got.rows.length < 4, known = before.length ? before : null;
  const lost = recipe.columns.flatMap((c, i) => {
    if (c.detail || c.section || c.gone) return [];
    const was = known ? share(known, i) : c.fill ?? 0, now = share(got.rows, i);
    return was >= 0.7 && now <= was * 0.25 && !(small && now > 0) ? [c.name] : [];
  });
  const real = recipe.columns.filter((c) => !c.detail && !c.section && !c.gone).length;
  if (lost.length && (lost.length >= real / 2 || !small)) return `“${lost[0]}” is empty all at once`;
  return '';
}

const say = (n) => n.toLocaleString('en-US');
/** What to tell of the finished table. @param o.claim { n, said } what the page says  @param o.doubles how many stood there twice */
function report(recipe, rows, { claim, doubles = 0, stopped = '', most = 2000, apart = 0 } = {}) {
  const out = [], n = rows.length, near = claim && Math.abs(claim.n - (n + doubles)) <= Math.max(0, Math.floor(claim.n * 0.005));
  const empty = recipe.columns.map((c, i) => ({ name: c.name, n: rows.filter((r) => !r[i]).length })).filter((c) => c.n);
  if (claim && !stopped) out.push(near || claim.n === n ? { kind: 'good', text: claim.n === n ? `The page says ${say(n)}, and I have all ${say(n)}.` : `The page says ${say(claim.n)}, and I have ${say(n)}.` } : { kind: 'odd', text: `The page says ${say(claim.n)}, but I have ${say(n)}${doubles ? ` and ${doubles} that stood there twice` : ''}.` });
  if (apart) out.push({ kind: 'odd', text: apart === 1 ? 'One row of the table is built in another way, so I left it out.' : `${say(apart)} rows of the table are built in another way, so I left them out.` });
  if (n >= most) out.push({ kind: 'odd', text: `I stop at ${most.toLocaleString('en-US')} entries at a time.` });
  if (doubles) out.push({ kind: 'note', text: `${doubles} ${doubles === 1 ? 'entry' : 'entries'} stood there twice. I kept each once.` });
  for (const e of empty.slice(0, 4)) out.push({ kind: 'note', text: e.n === n ? `“${e.name}” is empty everywhere.` : `“${e.name}” is empty in ${e.n.toLocaleString('en-US')} of ${n.toLocaleString('en-US')}.` });
  return { list: out, full: !stopped && n < most && (!claim || near || claim.n <= n + doubles), empty: empty.reduce((a, c) => a + c.n, 0) };
}

module.exports = { differs, report };
