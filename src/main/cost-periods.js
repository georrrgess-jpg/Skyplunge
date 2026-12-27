'use strict';
// Work only with Purse's existing daily totals. Dates are local calendar days,
// including across DST, and the current period stops today.
const KINDS = ['think', 'speak', 'listen', 'call', 'search', 'picture'];
const amount = (usd) => Number.isFinite(usd) && usd > 0 ? usd : 0;
const pad = (n) => String(n).padStart(2, '0');
const key = (d) => [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-');
const EPSILON = 1e-9;
const ranked = (entries) => entries.filter(([, usd]) => usd > 0).sort((a, b) => b[1] - a[1]).map(([kind, usd]) => ({ kind, usd }));

function detail(usd, kinds) {
  if (!usd) return [];
  const rows = ranked(KINDS.map((kind) => [kind, amount(kinds?.[kind])]));
  const rest = usd - rows.reduce((n, r) => n + r.usd, 0);
  // An old or partially written ledger can have totals without detail. Never
  // invent a breakdown or attribute more than the recorded total.
  if (rest < -EPSILON) return [{ kind: 'other', usd }];
  if (!rows.length || rest > EPSILON) rows.push({ kind: 'other', usd: rest });
  return rows;
}

function total(days) {
  const sum = new Map();
  let usd = 0;
  for (const d of days) {
    usd += d.usd;
    for (const r of d.rows) sum.set(r.kind, (sum.get(r.kind) || 0) + r.usd);
  }
  return { from: days[0].day, through: days.at(-1).day, usd, rows: ranked([...sum]) };
}

// Identify the largest movement in the same direction as the total change.
// Without two known breakdowns we can still compare totals, never causes.
function comparison(now, prior) {
  const delta = now.usd - prior.usd;
  if (!prior.usd || !now.usd || Math.abs(delta) < EPSILON || [...now.rows, ...prior.rows].some((r) => r.kind === 'other')) return prior;
  const value = (period, kind) => period.rows.find((r) => r.kind === kind)?.usd || 0;
  const changes = KINDS.map((kind) => ({ kind, delta: value(now, kind) - value(prior, kind) }));
  const driver = changes.sort((a, b) => Math.sign(delta) * (b.delta - a.delta))[0];
  return { ...prior, driver };
}

function costPeriods(saved, at = Date.now()) {
  const date = new Date(at), y = date.getFullYear(), m = date.getMonth(), d = date.getDate();
  const read = (month, first, count) => Array.from({ length: count }, (_, i) => {
    const day = key(new Date(y, month, first + i, 12));
    const usd = amount(saved?.days?.[day]);
    return { day, usd, rows: detail(usd, saved?.kinds?.[day]) };
  });
  const days = read(m, d - 6, 7);
  const today = total(days.slice(-1)), week = total(days), month = total(read(m, 1, d));
  const priorMonthDays = Math.min(d, new Date(y, m, 0, 12).getDate());
  return {
    days, today: today.usd, month: month.usd,
    categories: { today: today.rows, week: week.rows, month: month.rows },
    prior: {
      today: comparison(today, total(days.slice(-2, -1))),
      week: comparison(week, total(read(m, d - 13, 7))),
      month: comparison(month, total(read(m - 1, 1, priorMonthDays))),
    },
  };
}

module.exports = { costPeriods };
