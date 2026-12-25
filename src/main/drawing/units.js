'use strict';
// Times as people write them, and amounts of one kind in different units: 500 MB beside 2 GB, 90 min beside 2 h.

const kinds = {
  time: [[/^(?:s|secs?|seconds?)$/, 1], [/^(?:min|mins|minutes?)$/, 60], [/^(?:h|hrs?|hours?)$/, 3600], [/^(?:d|days?)$/, 86400]],
  size: [[/^kb$/, 1e-3], [/^mb$/, 1], [/^gb$/, 1e3], [/^tb$/, 1e6]],
  mass: [[/^mg$/, 1e-3], [/^(?:g|grams?)$/, 1], [/^(?:kg|kilos?|kilograms?)$/, 1e3]],
  length: [[/^mm$/, 1e-3], [/^cm$/, 1e-2], [/^(?:m|metres?|meters?)$/, 1], [/^(?:km|kilomet(?:re|er)s?)$/, 1e3]],
  volume: [[/^ml$/, 1e-3], [/^cl$/, 1e-2], [/^(?:l|lit(?:re|er)s?)$/, 1]],
};
/** @returns { kind, by } or null  @param among the time units go "20m" as minutes */
function unitIn(after, among) {
  const w = after.trim().toLowerCase();
  if (among === 'time' && w === 'm') return { kind: 'time', by: 60 };
  for (const [kind, all] of Object.entries(kinds)) for (const [re, by] of all) if (re.test(w)) return { kind, by };
  return null;
}

const minus = (v) => (v < 0 ? '−' : '');
/** 3.75 as "3 h 45 min" */
const inHours = (v) => {
  const all = Math.round(Math.abs(v) * 60), h = Math.floor(all / 60), m = all % 60;
  return `${minus(v)}${[h || !m ? `${h}\u00a0h` : '', m ? `${m}\u00a0min` : ''].filter(Boolean).join(' ')}`;
};
/** 90 as "1:30", and 3930 as "1:05:30" */
const onClock = (v) => {
  const all = Math.round(Math.abs(v)), two = (n) => String(n).padStart(2, '0');
  return `${minus(v)}${all >= 3600 ? `${Math.floor(all / 3600)}:${two(Math.floor(all / 60) % 60)}` : Math.floor(all / 60)}:${two(all % 60)}`;
};

/** "3h 20m", "1 hour 30 minutes" and "1:30", which are one number each. @returns as readNumber does, or null */
function readSpan(text) {
  const s = String(text).trim(), number = (value, after, tell) => ({ value, rough: '', before: '', after, signed: false, scaled: false, digits: 0, tell });
  const long = /^(\d+)\s?h(?:rs?|ours?)?\s?(?:and\s)?(\d{1,2})\s?(?:m(?:in(?:ute)?s?)?)?$/i.exec(s);
  if (long && Number(long[2]) < 60) return number(Number(long[1]) + long[2] / 60, 'h', inHours);
  if (/^\d{1,3}(?::[0-5]\d){1,2}$/.test(s)) return number(s.split(':').reduce((a, p) => a * 60 + Number(p), 0), '', onClock);
  return null;
}

/** 0.000512 as "512 MB" beside terabytes: each in the largest of the units that were given which leaves something before the point */
const inOwn = (by, names) => (v) => {
  const all = Math.abs(v) * by, [name, of] = names.find(([, u]) => !all || all >= u * 0.9995) || names.at(-1), n = all / of;
  return `${minus(v)}${(n >= 100 ? Math.round(n) : Number(n.toPrecision(3))).toLocaleString('en-US')}\u00a0${name}`;
};

/** Brings amounts of one kind to one unit, in place. Those that cannot be compared stay as they are. */
function alike(samples) {
  const some = samples.filter(Boolean), said = new Set(some.map((s) => s.after.trim().toLowerCase()));
  if (some.length < 2 || (said.size < 2 && !(said.has('h') && some.some((s) => s.tell))) || some.some((s) => s.before || !s.after)) return;
  const among = some.some((s) => unitIn(s.after)?.kind === 'time') ? 'time' : '', units = some.map((s) => unitIn(s.after, among));
  if (units.some((u) => !u || u.kind !== units[0].kind)) return;
  const given = some.map((s) => s.after.trim()), whole = some.map((s, i) => s.value * units[i].by), hours = among && Math.max(...units.map((u) => u.by)) >= 3600 && Math.min(...units.map((u) => u.by)) >= 60;
  // Times go into the smallest of their units, all else into that of the largest amount.
  const by = hours ? 3600 : among ? Math.min(...units.map((u) => u.by)) : units[whole.indexOf(Math.max(...whole))].by, after = hours ? 'h' : some[units.findIndex((u) => u.by === by)].after;
  const far = !among && Math.min(...whole.map((v) => Math.abs(v / by)).filter(Boolean)) < 0.1;
  some.forEach((s, i) => {
    const value = Number((whole[i] / by).toPrecision(hours || far ? 12 : 4));
    Object.assign(s, { value, after, digits: hours || far ? 0 : (/\.(\d+)$/.exec(String(value)) || ['', ''])[1].length, ...(hours && { tell: inHours }) });
  });
  if (!far) return;
  // Far apart, nobody would say 0.0005 TB.
  const names = [...new Map(given.map((n, i) => [units[i].by, n]))].map(([u, n]) => [n, u]).sort((a, b) => b[1] - a[1]), tell = inOwn(by, names);
  some.forEach((s) => (s.tell = tell));
}

module.exports = { readSpan, alike };
