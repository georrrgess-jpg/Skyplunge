'use strict';
// How a number is shown in a sheet: as a day, a percentage, money, or with a unit behind it. Both the checks (dollars
// between euros) and the page (what one sees in the cell) need that.
const BUILT = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 5: '"$"#,##0', 6: '"$"#,##0', 7: '"$"#,##0.00', 8: '"$"#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 41: '#,##0', 42: '"$"#,##0', 43: '#,##0.00', 44: '"$"#,##0.00', 48: '0.0E+0', 49: '@' };
const DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
const SIGNS = '$€£¥₹₽₩₺₴₫₪฿₱₦', CODES = 'USD|EUR|GBP|CHF|JPY|CNY|INR|SEK|NOK|DKK|PLN|CZK|HUF|AUD|CAD|NZD|SGD|ZAR|BRL|MXN|TRY|kr|zł|Kč|Ft|Fr\\.?';
const MONEY = new RegExp(`[${SIGNS}]|(?<![\\p{L}])(?:${CODES})(?![\\p{L}])`, 'u');
const SAME = { USD: '$', EUR: '€', GBP: '£', JPY: '¥', INR: '₹' };
const moneyIn = (s) => { const m = MONEY.exec(s)?.[0]; return m ? SAME[m] || m : ''; };

const cache = new Map();
/** @returns { kind: 'date' | 'percent' | 'money' | 'number' | 'text' | 'general', money, unit, places, thousands } */
function format(id, code) {
  const key = `${id}\n${code || ''}`;
  if (cache.has(key)) return cache.get(key);
  const got = read(id, code ?? BUILT[id] ?? '');
  if (cache.size > 2000) cache.clear();
  cache.set(key, got);
  return got;
}
function read(id, code) {
  if (DATES.has(id) && !code) return { kind: 'date', time: [18, 19, 20, 21, 45, 46, 47].includes(id) };
  const first = code.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/)[0];
  if (!first || /^general$/i.test(first)) return { kind: 'general' };
  if (first === '@') return { kind: 'text' };
  const money = moneyIn(first.replace(/\[\$([^\]-]*)[^\]]*\]/g, ' $1 ').replace(/["\\]/g, ' ').replace(/_./g, ' ').replace(/\*./g, ' '));
  const bare = first.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\]|s+\])[^\]]*\]|_.|\*./gi, '');
  if (/[ymdhs]/i.test(bare.replace(/general|e[+-]/gi, ''))) return { kind: 'date', time: !/[yd]/i.test(bare) };
  const places = /\.([0#?]+)/.exec(bare)?.[1].length || 0, thousands = /[#0],[#0]/.test(bare), scale = /[#0](,+)(?![#0])/.exec(bare)?.[1].length || 0;
  if (bare.includes('%')) return { kind: 'percent', places };
  const words = [...first.matchAll(/"([^"]*)"/g)].map((m) => m[1]).join('').trim(), unit = money ? '' : /^[\p{L}°²³/%]{1,8}$/u.test(words) ? words : '';
  return { kind: money ? 'money' : 'number', places, thousands, ...(scale && { scale }), ...(money && { money, behind: /[#0?]\s*(?:"[^"]*|\\?.?)?(?:[$€£¥]|\[\$)/.test(first.replace(/^[^#0?]*/, '')) }), ...(unit && { unit }) };
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function day(n, late) {
  const d = new Date(Math.round((n + (late ? 1462 : 0) - 25569) * 86400e3));
  if (Number.isNaN(d.getTime())) return String(n);
  const time = `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return n < 1 ? time : `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}${n % 1 ? ` ${time}` : ''}`;
}
/** A value as one sees it. @param f what format() told */
function show(v, f = { kind: 'general' }, { late = false } = {}) {
  if (v === null || v === undefined) return '';
  if (v.e) return v.e;
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (typeof v !== 'number') return String(v);
  if (f.kind === 'date' && v >= 0 && v < 2958466) return day(v, late);
  if (f.kind === 'percent') return `${(v * 100).toLocaleString('en-US', { maximumFractionDigits: f.places, minimumFractionDigits: f.places })}%`;
  if (f.kind === 'general' || f.kind === 'text') return Number(v.toPrecision(10)).toLocaleString('en-US', { maximumFractionDigits: 6, useGrouping: Math.abs(v) >= 1e5 || !Number.isInteger(v) && Math.abs(v) >= 1e4 });
  const n = v / 1000 ** (f.scale || 0), s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: f.places, maximumFractionDigits: f.places, useGrouping: !!f.thousands || Math.abs(n) >= 1e4 }), minus = n < 0 && /[1-9]/.test(s) ? '-' : '';
  if (f.kind === 'money') return f.money.length > 1 || f.behind ? `${minus}${s} ${f.money}` : `${minus}${f.money}${s}`;
  return `${minus}${s}${f.unit ? ` ${f.unit}` : ''}`;
}
module.exports = { format, show, day, moneyIn, SIGNS, CODES };
