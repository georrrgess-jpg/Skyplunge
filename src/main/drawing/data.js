'use strict';
// From a table to a picture without a model reading it: takes a copied sheet, a CSV
// file or a Markdown table, works out what its columns are, picks the chart that shows
// it best, and says in one sentence what stands out.
const { readDate } = require('./dates');
const { KIND } = require('./parse');
const { pathOf } = require('./waterfall');
const { readSpan, alike: oneUnit } = require('./units');

const TOP = 12, MOST_ROWS = 20000;
const TOTAL = /^(?:grand )?(?:total|sum|subtotal|gesamt|summe|totaal|totale|overall|all)\b/i;
const AVERAGED = /%|\b(?:average|avg|mean|rate|ratio|percent|share|price|score|rating|temperature|temp|age|margin|per)\b/i;
const NUMBERING = /^(?:id|#|no\.?|nr\.?|number|index|row|zip|postcode|phone|tel)$|(?:^|[ _])id$/i;
const PLAIN_KINDS = new Set(['bar', 'line', 'area', 'stacked', 'pie', 'donut', 'table', 'heat', 'scatter', 'waterfall']);

// ------------------------------------------------------------------- reading ---
/** Cells between quotes may hold the separator and line breaks. */
function split(text, sep) {
  const rows = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') (cell += '"'), i++;
      else quoted = false;
    } else if (c === '"' && !cell.trim()) (quoted = true), (cell = '');
    else if (c === sep) rows.at(-1).push(cell), (cell = '');
    else if (c === '\n') {
      rows.at(-1).push(cell);
      cell = '';
      if (rows.length > MOST_ROWS) break;
      rows.push([]);
    } else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell);
  return rows.map((r) => r.map((s) => s.replace(/\s+/g, ' ').trim()));
}

/** @returns the cells, row by row, or null when this is no table */
function cellsOf(text) {
  text = String(text).replace(/^\ufeff/, '').slice(0, 5e6);
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return null;
  let rows = null;
  if (lines.slice(0, 5).filter((l) => l.includes('\t')).length >= Math.min(2, lines.length)) rows = split(text, '\t');
  else if (lines.slice(0, 5).filter((l) => /^\s*\|.*\|\s*$/.test(l)).length >= 2) {
    rows = lines.filter((l) => l.includes('|') && !/^[\s|:-]+$/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/^\*\*|\*\*$/g, '')));
  } else {
    // The separator is the one that cuts nearly every line into the same number of pieces.
    for (const sep of [';', ',']) {
      const got = split(text, sep).filter((r) => r.some(Boolean)), n = got[0]?.length;
      const counts = got.map((r) => r.length), usual = [...new Set(counts)].sort((a, b) => counts.filter((c) => c === b).length - counts.filter((c) => c === a).length)[0];
      if (n > 1 && usual > 1 && counts.filter((c) => c === usual).length >= got.length * 0.85 && got.length > 2) {
        rows = got;
        break;
      }
    }
  }
  rows = rows?.filter((r) => r.some(Boolean));
  if (!rows || rows.length < 2) return null;
  const width = Math.max(...rows.map((r) => r.length));
  rows = rows.map((r) => [...r, ...Array(width - r.length).fill('')]);
  // A title above the table stands alone in its row, and columns without anything are only space.
  let title = '';
  while (rows.length > 2 && rows[0].filter(Boolean).length === 1 && rows[1].filter(Boolean).length > 1) title ||= rows.shift().find(Boolean);
  const used = rows[0].map((_, c) => rows.some((r) => r[c]));
  return { rows: rows.map((r) => r.filter((_, c) => used[c])), title };
}

/** "1.234,50 €", "$1,234", "(120)", "-3 %" to { v, unit, after } or null. @param comma it stands before the decimals */
const TIMES = { k: 1e3, K: 1e3, M: 1e6, mn: 1e6, Mio: 1e6, bn: 1e9, B: 1e9 };
function amount(s, comma) {
  s = s.replace(/^\s*([$€£¥₹])\s*\(/, '($1'); // the way a sheet writes a loss in an account
  const m = /^\s*(\(?)\s*([-+−]?)\s*([$€£¥₹]|[A-Z]{3}(?=\s*\d))?\s*([-+−]?)\s*(\d[\d.,'\u00a0\u202f ]*|[.,]\d+)\s*([$€£¥₹%°]|[a-zA-Zµ°%/²³]{1,6})?\s*\)?\s*$/.exec(s);
  if (!m || (m[1] && !/\)\s*$/.test(s))) return null;
  let n = m[5].replace(/['\u00a0\u202f ]/g, '');
  n = comma ? n.replace(/\./g, '').replace(',', '.') : n.replace(/,/g, '');
  if (!/^\d*\.?\d*$/.test(n) || !/\d/.test(n)) return null;
  // "1.2M" beside "900K" are not 1.2 and 900.
  const by = (/\d(?:k|K|M|mn|Mio|bn|B)\s*\)?\s*$/.test(s) || m[3]) && Object.hasOwn(TIMES, m[6] || '') ? TIMES[m[6]] : 1;
  const v = Number((Number(n) * by).toPrecision(15)) * (m[1] || /[-−]/.test(m[2] + m[4]) ? -1 : 1);
  return Number.isFinite(v) ? { v, unit: m[3] || (by > 1 ? '' : m[6]) || '', before: !!m[3] } : null;
}
const SPAN = /\b(?:duration|lap|pace|took|elapsed|length|hours?|worked|split|run(?:ning)?)\b/i; // a column named Start holds times of the day
const COMMA = /\d,\d{1,2}(?!\d)|\d\.\d{3},\d/, POINT = /\d\.\d{1,2}(?!\d)|\d,\d{3}(?:\D|$)/;

/** What a column holds: numbers, dates or words. */
function column(rows, c, name) {
  const cells = rows.map((r) => r[c]), some = cells.filter((s) => s && !/^[$€£¥₹]?\s*[-–—]$/.test(s)); // a sheet writes nothing as a dash
  const comma = some.filter((s) => COMMA.test(s)).length > some.filter((s) => POINT.test(s)).length;
  const lasts = (s) => (SPAN.test(name) || /h/i.test(s) || /:.*:/.test(s) ? readSpan(s) : null), inUnit = (q) => q && { v: q.value, unit: q.after, before: false, tell: q.tell };
  const nums = cells.map((s) => (s ? inUnit(lasts(s)) || amount(s, comma) : null)), n = nums.filter(Boolean).length;
  const col = { c, name, cells, kind: 'word', distinct: new Set(some.map((s) => s.toLowerCase())).size };
  if (!some.length) return col;
  const years = some.every((s) => /^(?:19|20)\d\d$/.test(s));
  const dates = cells.map((s) => (s ? readDate(s.replace(/[T ]\d{1,2}:\d\d.*$/, '').replace(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/, (_, a, b, y) => (a > 12 ? `${y}-${b}-${a}` : `${y}-${a}-${b}`))) : null));
  if (years || (some.length > 1 && dates.filter((d) => d?.unit === 'date').length >= some.length * 0.9 && !/^\d+(?:[.,]\d+)?$/.test(some[0]))) return { ...col, kind: 'date', dates };
  if (n < some.length * 0.8) return col;
  // "500 MB" and "2 GB" go to one unit; what cannot is not compared.
  if (new Set(nums.filter((x) => x?.unit).map((x) => x.unit.toLowerCase())).size > 1 || nums.some((x) => x?.tell)) {
    const all = nums.map((x) => x && { value: x.v, before: x.before ? x.unit : '', after: x.before ? '' : x.unit, tell: x.tell });
    oneUnit(all);
    all.forEach((q, i) => q && Object.assign(nums[i], { v: q.value, unit: q.before || q.after, tell: q.tell }));
    if (new Set(nums.filter(Boolean).map((x) => x.unit.toLowerCase())).size > 1 && !nums.some((x) => x && !x.unit)) return { ...col, mixed: true };
  }
  const units = nums.filter((x) => x?.unit), unit = units.length > n / 2 ? units[0] : null;
  const counting = NUMBERING.test(name) || (n > 3 && nums.every((x, i) => !i || !x || !nums[i - 1] || x.v === nums[i - 1].v + 1));
  return { ...col, kind: counting ? 'id' : 'number', nums: nums.map((x) => (x ? x.v : null)), unit: unit?.unit || (/%/.test(name) ? '%' : ''), before: !!unit?.before, tell: nums.find((x) => x?.tell)?.tell };
}

function readTable(text, { end = false } = {}) {
  const got = cellsOf(text);
  if (!got) return null;
  let { rows } = got;
  const numeric = (r) => r.filter((s) => s && amount(s, COMMA.test(s))).length;
  // The names of the columns: a row of words over rows with numbers, or years across the top.
  const words = rows[0].slice(1).filter(Boolean), headed = rows.length > 1 && (numeric(rows[0]) < numeric(rows[1]) || words.every((s) => /^(?:19|20)\d\d$/.test(s)) || (!numeric(rows[1]) && new Set(rows[0]).size === rows[0].length));
  const names = headed ? rows[0] : rows[0].map((_, i) => (i ? `Column ${i + 1}` : ''));
  if (headed) rows = rows.slice(1);
  rows = rows.filter((r, i) => !TOTAL.test(r.find(Boolean) || '') || (end && i === rows.length - 1)); // where the steps of a waterfall lead
  if (!rows.length) return null;
  return { title: got.title, cols: names.map((n, c) => column(rows, c, n.slice(0, 60))), size: rows.length };
}

// ------------------------------------------------------------------ choosing ---
const sum = (a) => a.reduce((x, y) => x + y, 0);
const mean = (a) => sum(a) / a.length;
const clean = (s) => String(s).replace(/[|:;,]+/g, ' ').replace(/(^|\s)[@+#]+(?=\S)/g, '$1').replace(/-+>|=>|→/g, ' to ').replace(/\s+/g, ' ').trim().slice(0, 60) || '–';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Rows that share a name become one: added up, or averaged where adding makes no sense. */
function together(keys, series) {
  const at = new Map();
  keys.forEach((k, i) => k !== '' && at.set(k, [...(at.get(k) || []), i]));
  const once = [...at.values()].every((v) => v.length === 1);
  return {
    once, names: [...at.keys()],
    series: series.map((s) => ({ ...s, v: [...at.values()].map((is) => {
      const v = is.map((i) => s.nums[i]).filter((x) => x !== null);
      return !v.length ? null : s.averaged ? mean(v) : sum(v);
    }) })),
  };
}

const MANY = 40; // points of a line; more of them are put together by month
function byTime(col) {
  const days = col.dates.map((d) => d?.from), known = days.filter((d) => d !== undefined), span = Math.max(...known) - Math.min(...known);
  const order = days.map((d, i) => [d, i]).filter(([d]) => d !== undefined).sort((a, b) => a[0] - b[0]);
  const months = new Set(known).size > MANY && span > 80, years = months && span > 365 * 4;
  const several = new Date(Math.min(...known) * 864e5).getUTCFullYear() !== new Date(Math.max(...known) * 864e5).getUTCFullYear();
  const name = (i) => {
    const d = new Date(days[i] * 864e5);
    if (years) return String(d.getUTCFullYear());
    if (months) return `${MONTHS[d.getUTCMonth()]}${several ? ` ${d.getUTCFullYear()}` : ''}`;
    return col.dates[i].day ? `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${several ? ` ${String(d.getUTCFullYear()).slice(2)}` : ''}` : clean(col.cells[i]);
  };
  // A month that has only just begun looks like a fall.
  const last = new Date(Math.max(...known) * 864e5), first = new Date(Math.min(...known) * 864e5);
  const cut = years ? last.getUTCMonth() < 11 : months && new Date(last.getTime() + 3 * 864e5).getUTCMonth() === last.getUTCMonth();
  return { order: order.map(([, i]) => i), name, cut, late: months && !years && first.getUTCDate() > 5 };
}

/**
 * @param text the table as it was copied  @param kind what they asked for, if they did  @param title
 * @returns { head, lines, says, kind } the diagram and one sentence about it; throws when there is nothing to show
 */
function chartOf(text, { kind = '', title = '' } = {}) {
  const want = PLAIN_KINDS.has(KIND.get(kind) || kind) ? KIND.get(kind) || kind : '', t = readTable(text, { end: want === 'waterfall' });
  if (!t) throw new Error('that is not a table with rows and columns');
  let numbers = t.cols.filter((c) => c.kind === 'number');
  const time = t.cols.find((c) => c.kind === 'date'), words = t.cols.filter((c) => c.kind === 'word' && c.distinct > 1);
  // A name for every row, or a group that some rows share.
  const label = time || words.find((c) => c.distinct === t.size) || words.find((c) => c.distinct <= 30) || words[0] || t.cols.find((c) => c.kind === 'id');
  const mixed = !numbers.length && t.cols.find((c) => c.mixed);
  if (mixed) throw new Error(`the numbers under "${clean(mixed.name)}" have different units and cannot be compared`);
  if (!numbers.length) {
    const by = [...words].sort((a, b) => a.distinct - b.distinct).find((c) => c.distinct < t.size);
    if (!by) throw new Error('there are no numbers in that table');
    numbers = [{ name: 'Rows', nums: by.cells.map(() => 1), unit: '', c: -1 }];
    return build({ t, label: by, numbers, time: null, want, title: title || t.title || `How many of each ${clean(by.name).toLowerCase()}` });
  }
  // Years or months across the top are the time, and each row is a line of its own.
  const across = alike(numbers);
  if (!time && label && across.length >= 3 && across.length === numbers.length && across.every((c) => readDate(c.name)?.unit === 'date') && t.size <= 5 && want !== 'heat' && want !== 'table') {
    const when = { name: '', kind: 'date', c: -1, cells: across.map((c) => c.name), dates: across.map((c) => readDate(c.name)) };
    const rows = label.cells.map((n, i) => ({ name: n, unit: across[0].unit, before: across[0].before, nums: across.map((c) => c.nums[i]) }));
    return build({ t: { ...t, size: across.length, cols: [when] }, label: when, numbers: rows, time: when, want, title: title || t.title || rows.map((r) => r.name).slice(0, 3).join(', ') });
  }
  return build({ t, label, numbers, time: time === label ? time : null, want, title });
}

/** Only numbers of one sort and of about one size belong in one chart: 3 % and 40,000 do not. */
function alike(numbers) {
  const big = (c) => Math.max(...c.nums.map((v) => Math.abs(v ?? 0))), first = numbers[0];
  return numbers.filter((c) => c === first || (c.unit === first.unit && big(c) <= big(first) * 40 && big(c) * 40 >= big(first)));
}

function build({ t, label, numbers, time, want, title }) {
  const head = (kind, name) => `${kind} ${clean(title || t.title || name)}`;
  if ((want === 'scatter' || !label) && numbers.length > 1) {
    const [a, b] = numbers, rows = a.nums.map((x, i) => [x, b.nums[i], i]).filter(([x, y]) => x !== null && y !== null).slice(0, 80);
    return { kind: 'scatter', head: head('scatter', `${b.name} against ${a.name}`), lines: [`x: ${clean(a.name)}`, `y: ${clean(b.name)}`, ...rows.map(([x, y, i]) => `${label ? `${clean(label.cells[i])}: ` : ''}${put(x)}, ${put(y)}`)], says: linked(a, b, rows) };
  }
  let keep = alike(numbers).slice(0, 12).map((c) => ({ ...c, averaged: AVERAGED.test(c.name) || c.unit === '%' }));
  let order = [...t.cols[0].cells.keys()], cut = false, name = (i) => clean(label ? label.cells[i] || '' : `Row ${i + 1}`);
  if (time) ({ order, name, cut } = byTime(time));
  const keys = order.map((i) => (label && !label.cells[i] ? '' : name(i))), all = together(keys, keep.map((s) => ({ ...s, nums: order.map((i) => s.nums[i]) })));
  let { names, series } = all;
  series = series.filter((s) => s.v.some((v) => v !== null));
  const positive = series.every((s) => s.v.every((v) => v === null || v >= 0));
  const whole = series.length === 1 && positive && names.length >= 2 && names.length <= 7 && !time && Math.abs(sum(series[0].v) - 100) < 1.5 && series[0].unit === '%';
  let kind = want || (time ? (names.length > 2 ? 'line' : 'bar') : whole ? 'donut' : series.length >= 4 && names.length >= 4 ? 'heat' : 'bar');
  if (/pie|donut/.test(kind) && !positive) kind = 'bar'; // nothing can be less than no slice
  if (/line|area/.test(kind) && names.length < 2) kind = 'bar';
  if (kind === 'waterfall' && (names.length < 2 || names.length > 13 || series[0].v.includes(null))) kind = 'bar'; // each step needs its place, and none may be missing
  if (kind !== 'heat' && kind !== 'table') series = series.slice(0, /pie|donut|waterfall/.test(kind) ? 1 : time ? 5 : 3);
  const open = cut && names.length > 3 && !keep[0].averaged; // the last month is not over
  const left = open ? names.at(-1) : '';
  if (open) (names = names.slice(0, -1)), (series = series.map((s) => ({ ...s, v: s.v.slice(0, -1) }))); // drawn, it would look like a fall
  const way = kind === 'waterfall' ? pathOf(names, series[0].v) : null;
  const says = (way ? along(way, series[0]) : insight(names, series, { time: !!time })) + (left ? ` ${left} is left out, as it is not complete.` : '');
  if (!time && !/table|heat|waterfall/.test(kind)) {
    // The largest first, unless they are in an order of their own, such as "1 to 9, 10 to 49".
    const own = names.filter((n) => /^\d/.test(n)).length > names.length / 2;
    const rank = names.map((_, i) => i);
    if (!own) rank.sort((a, b) => (series[0].v[b] ?? -Infinity) - (series[0].v[a] ?? -Infinity));
    const most = /pie|donut/.test(kind) ? 6 : TOP, rest = rank.length > most + 1 ? rank.splice(most) : [];
    names = [...rank.map((i) => names[i]), ...(rest.length && !keep[0].averaged ? [`Other (${rest.length})`] : [])];
    series = series.map((s) => ({ ...s, v: [...rank.map((i) => s.v[i]), ...(rest.length && !keep[0].averaged ? [sum(rest.map((i) => s.v[i] ?? 0))] : [])] }));
  }
  const most = kind === 'table' ? 14 : kind === 'heat' ? 16 : time ? 60 : TOP + 1;
  names = names.slice(0, most);
  const what = series.length <= 3 && kind !== 'heat' ? series.map((s) => clean(s.name)).join(' and ').replace(/ and (?=.* and )/, ', ') : '', by = label ? clean(label.name) : '';
  const lines = [];
  if (series.length > 1 || kind === 'heat' || kind === 'table') lines.push(`series: ${series.map((s) => clean(s.name)).join(', ')}`);
  if (way) way.steps.forEach((s) => lines.push(`${s.label}: ${s.whole || s.v < 0 ? '' : '+'}${put(s.v, series[0])}`));
  else names.forEach((n, i) => lines.push(`${n}: ${series.map((s) => (s.v[i] === null || s.v[i] === undefined ? '–' : put(s.v[i], s))).join(', ')}`));
  return { kind, head: head(kind, what && what !== 'Rows' ? `${what}${by && by !== '–' ? ` by ${by.toLowerCase()}` : ''}` : by || 'Your data'), lines, says };
}

const put = (v, s = {}) => {
  if (s.tell) return s.tell(v).replace(/\u00a0/g, ' ');
  const n = String(Number(v.toPrecision(Math.abs(v) >= 1e4 ? 7 : 5)));
  return s.unit ? (s.before ? `${s.unit}${n}`.replace(/^(\D+)-/, '-$1') : `${n}${s.unit === '%' ? '%' : ` ${s.unit}`}`) : n;
};

// ------------------------------------------------------------- what stands out ---
/** A number the way it is said. */
function said(v, s = {}) {
  if (s.tell) return s.tell(v).replace(/\u00a0/g, ' ');
  const a = Math.abs(v), n = new Intl.NumberFormat('en-US', a >= 1e6 ? { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 1 } : { maximumFractionDigits: a >= 100 ? 0 : a >= 1 ? 1 : 2 }).format(v);
  return s.unit ? (s.before && s.unit.length === 1 ? `${s.unit}${n}`.replace(/^(\D+)-/, '-$1') : `${n}${s.unit === '%' ? '%' : ` ${s.unit}`}`) : n;
}
const share = (k) => (k >= 3 ? `${Math.round(k * 10) / 10} times` : `${Math.round(k * 100)}%`);
const median = (a) => {
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Far from all the others, by the distance that is usual among them. */
function outlier(v) {
  if (v.length < 6) return -1;
  const mid = median(v), usual = median(v.map((x) => Math.abs(x - mid))) * 1.4826, far = v.map((x) => Math.abs(x - mid));
  const i = far.indexOf(Math.max(...far));
  return usual > 0 && far[i] > usual * 5 ? i : -1;
}

function insight(names, series, { time }) {
  const s = series[0], at = s.v.map((v, i) => [v, i]).filter(([v]) => v !== null), v = at.map(([x]) => x), n = (k) => names[at[k][1]];
  const lead = series.length > 1 ? `${clean(s.name)}: ` : '';
  if (!v.length) return 'There are no numbers to compare.';
  if (v.length === 1) return `${lead}${n(0)} is ${said(v[0], s)}.`;
  const hi = v.indexOf(Math.max(...v)), lo = v.indexOf(Math.min(...v)), odd = outlier(v);
  if (v[hi] === v[lo]) return `${lead}They are all the same, ${said(v[0], s)}.`;
  if (time) {
    const a = v[0], b = v.at(-1), change = a > 0 ? (b - a) / a : null;
    const moved = change === null || Math.abs(change) < 0.02 ? (a === b || change !== null ? `about the same at the end as in ${n(0)}` : `from ${said(a, s)} to ${said(b, s)}`) : change >= 1 ? `${Math.round((change + 1) * 10) / 10} times as much in ${n(v.length - 1)} as in ${n(0)}` : `${change > 0 ? 'up' : 'down'} ${share(Math.abs(change))} from ${n(0)} to ${n(v.length - 1)}`;
    const peak = odd >= 0 && odd !== hi ? `${n(odd)} stands out with ${said(v[odd], s)}` : hi === v.length - 1 ? `and never higher than at the end, ${said(v[hi], s)}` : `with its peak in ${n(hi)}, ${said(v[hi], s)}`;
    return `${lead ? `${clean(s.name)} is ` : 'It is '}${moved}, ${peak}.`;
  }
  const total = sum(v), rest = v.filter((_, i) => i !== hi), next = Math.max(...rest);
  const more = v.every((x) => x >= 0) && !s.averaged && total > 0 && v[hi] / total >= 0.25 ? `, ${Math.round((v[hi] / total) * 100)}% of the whole` : next > 0 && v[hi] / next >= 1.15 ? `, ${v[hi] / next >= 2 ? `${Math.round((v[hi] / next) * 10) / 10} times` : `${Math.round((v[hi] / next - 1) * 100)}% more than`} the next` : '';
  const end = odd >= 0 && odd !== hi ? `${n(odd)} is far from the others with ${said(v[odd], s)}` : `${n(lo)} is lowest with ${said(v[lo], s)}`;
  return `${lead}${n(hi)} is highest with ${said(v[hi], s)}${more}. ${end}.`;
}

/** What a waterfall says: from where to where, and what moved it most. */
function along({ steps, at }, s) {
  const by = steps.filter((q) => !q.whole).sort((a, b) => Math.abs(b.v) - Math.abs(a.v))[0];
  return `${steps[0].label} is ${said(steps[0].v, s)} and ends at ${said(at, s)}.${by ? ` ${by.label} ${by.v < 0 ? 'takes' : 'adds'} the most, ${said(Math.abs(by.v), s)}.` : ''}`;
}

/** Do two columns rise and fall together? */
function linked(a, b, rows) {
  const x = rows.map((r) => r[0]), y = rows.map((r) => r[1]), mx = mean(x), my = mean(y);
  const r = sum(x.map((v, i) => (v - mx) * (y[i] - my))) / Math.sqrt(sum(x.map((v) => (v - mx) ** 2)) * sum(y.map((v) => (v - my) ** 2)));
  const [p, q] = [clean(a.name), clean(b.name)];
  if (rows.length < 5 || !Number.isFinite(r) || Math.abs(r) < 0.4) return `There is no clear link between ${p} and ${q}.`;
  return `${Math.abs(r) > 0.75 ? 'Clearly, the' : 'The'} higher ${p}, the ${r > 0 ? 'higher' : 'lower'} ${q}. That does not say that one causes the other.`;
}

module.exports = { readTable, chartOf };
