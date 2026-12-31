'use strict';
// Puts a value into the form that its target writes, and reads back what stands there. The order of a date, the comma
// and the currency always come from the target (field.form), never from the source.
//   shape(value, field) -> { show, put, typed }    typed: { t: 'd'|'n'|'s', v } for Excel and files
//   back(text, field) -> canonical                  '' when it is empty or cannot be read as what the field holds
//   same(a, b, type) -> bool                        on canonical values, without rounding
//   formOf(texts, type) -> Field.form               learned from cells, a placeholder (DD/MM/YYYY) or a number format of Excel
//   A form is { order, dec, places, currency, year, group, pad, month, clock, number }, each only where it is known:
//   order 'dmy' 'mdy' 'ymd' with its separator behind it ('dmy.'), year 2 or 4 digits, group: the sign between thousands, pad: false for
//   3/4/2026, month 'short' or 'long' for 3 Apr 2026, clock 12 for 2:30 PM, number: the codes of this column are kept as numbers.
const { readAmount, currencyOf } = require('./numbers');
const dates = require('./dates');
const { shortName } = require('../rules/papers');

const two = (n) => String(n).padStart(2, '0');
const SHORT = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' '), LONG = 'January February March April May June July August September October November December'.split(' ');
const ISO = /^\d{4}-\d\d-\d\d$/, NUMBER = /^-?\d+(?:\.\d+)?$/;
const flat = (s) => String(s ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const plain = (s) => flat(s).normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

function showDate(iso, form = {}) {
  if (!ISO.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number), year = form.year === 2 ? two(y % 100) : String(y), pad = form.pad === false ? String : two, order = String(form.order || '').slice(0, 3), sep = String(form.order || '').slice(3) || { dmy: '.', mdy: '/', ymd: '-' }[order];
  if (form.month) {
    const name = (form.month === 'long' ? LONG : SHORT)[m - 1];
    return order === 'mdy' ? `${name} ${d}, ${year}` : `${pad(d)}${/^[.-]$/.test(sep || '') ? sep : ' '}${name}${sep === '-' ? '-' : ' '}${year}`;
  }
  if (!order) return `${d} ${SHORT[m - 1]} ${y}`; // nobody can read this one in two ways
  return [...order].map((c) => (c === 'y' ? year : c === 'm' ? pad(m) : pad(d))).join(sep);
}
function showTime(v, form = {}) {
  if (form.clock !== 12 || !/^\d\d:\d\d$/.test(v)) return v;
  const h = Number(v.slice(0, 2));
  return `${h % 12 || 12}:${v.slice(3)} ${h < 12 ? 'AM' : 'PM'}`;
}
/** @returns the number as the target writes it, with all of its places: nothing is ever rounded */
function showNumber(v, form = {}, amount = false) {
  if (!NUMBER.test(v)) return v;
  const [, less, whole, part = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(v), needed = part.replace(/0+$/, ''), places = amount ? form.places ?? 2 : needed.length;
  const tail = needed.length > places ? needed : needed.padEnd(places, '0');
  return `${less}${form.group ? whole.replace(/\B(?=(\d{3})+$)/g, form.group) : whole}${tail ? (form.dec || '.') + tail : ''}`;
}

const isAmount = (t) => t === 'amount', isFigure = (t) => t === 'amount' || t === 'number';

function shape(value, field) {
  const { form = {} } = field, v = String(value.value ?? ''), type = isFigure(value.type) || value.type === 'date' || value.type === 'time' ? value.type : field.type;
  if (!v) return { show: '', put: '', typed: { t: 's', v: '' } };
  if (type === 'date' && ISO.test(v)) {
    const show = showDate(v, form), text = field.type !== 'date' && !form.order; // a day in the middle of words stays readable
    return { show, put: text ? show : form.order || form.month ? show : v, typed: field.type === 'date' ? { t: 'd', v } : { t: 's', v: show } };
  }
  if (type === 'time') return { show: showTime(v, form), put: showTime(v, form), typed: { t: 's', v: showTime(v, form) } };
  if (isFigure(type) && NUMBER.test(v)) {
    const put = showNumber(v, form, isAmount(type) || isAmount(field.type)), coin = !value.currency || /^(?:\$|kr)$/.test(value.currency) ? form.currency || value.currency || '' : value.currency; // no other currency is ever made of it
    // What is shown may say the currency; a box that holds a number gets the number alone.
    const text = !isFigure(field.type) && !['code'].includes(field.type);
    return { show: isAmount(type) && coin ? `${put} ${coin}` : put, put: text && isAmount(type) && coin ? `${put} ${coin}` : put, typed: isFigure(field.type) ? { t: 'n', v: canonNumber(v) } : { t: 's', v: text && coin && isAmount(type) ? `${put} ${coin}` : put } };
  }
  const choice = (field.choices || []).find((c) => plain(c) === plain(v)), text = choice || v;
  // Leading zeros, long digits and phone numbers would be changed by a program that takes them for a number.
  const number = field.type === 'code' && form.number && /^[1-9]\d{0,14}$/.test(text);
  return { show: text, put: text, typed: number ? { t: 'n', v: text } : { t: 's', v: text } };
}

/** 1190.00 and 1190 are the same number, and 007 is no number. */
const canonNumber = (v) => {
  const [, less, whole, part = ''] = /^(-?)0*(\d+)(?:\.(\d+))?$/.exec(v) || [], tail = part.replace(/0+$/, '');
  return whole === undefined ? v : `${less && (Number(whole) || tail) ? '-' : ''}${whole}${tail ? `.${tail}` : ''}`;
};

function back(text, field) {
  const { form = {}, type } = field;
  if (text && typeof text === 'object') return ISO.test(String(text.date || '').slice(0, 10)) ? String(text.date).slice(0, 10) : back(text.text ?? '', field); // a day as Excel hands it over
  if (typeof text === 'number') return isAmount(type) ? pad(canonNumber(plainNumber(text))) : canonNumber(plainNumber(text));
  const s = flat(text);
  if (!s) return '';
  if (type === 'date') {
    if (ISO.test(s.slice(0, 10)) && !/\d/.test(s.charAt(10))) return s.slice(0, 10);
    const got = dates.readings(s, { order: form.order || '' });
    return got.value;
  }
  if (type === 'time') return dates.times(s)[0]?.value || '';
  if (isFigure(type)) {
    const got = readAmount(s, { dec: form.dec || '', plain: type === 'number' });
    // In a column whose decimal sign is not known, a sign before three digits stands for thousands, as in every program.
    return got.value || got.options[0] || '';
  }
  return type === 'mail' ? s.toLowerCase() : s;
}
const plainNumber = (n) => (Number.isFinite(n) ? (Math.abs(n) >= 1e15 || (n && Math.abs(n) < 1e-6) ? n.toFixed(6) : String(Number(n.toPrecision(15)))) : '');
const pad = (v) => (/^-?\d+(?:\.\d)?$/.test(v) ? Number(v).toFixed(2) : v);

function same(a, b, type) {
  const [x, y] = [flat(a), flat(b)];
  if (x === y) return true;
  if (!x || !y) return false;
  if (isFigure(type)) return NUMBER.test(x) && NUMBER.test(y) && canonNumber(x) === canonNumber(y);
  if (type === 'date' || type === 'time') return false;
  if (type === 'phone') return x.replace(/[^\d+]/g, '') === y.replace(/[^\d+]/g, '');
  if (type === 'link') return x.replace(/^https?:\/\/(?:www\.)?|\/$/gi, '').toLowerCase() === y.replace(/^https?:\/\/(?:www\.)?|\/$/gi, '').toLowerCase();
  if (type === 'code') return x.toLowerCase() === y.toLowerCase() || (/^[1-9]\d{0,14}$/.test(x) && NUMBER.test(y) && canonNumber(y) === x);
  return x.toLowerCase() === y.toLowerCase(); // letters stay letters: "Müller" is not "Muller" when it is read back
}

// --- how a column or a box writes ---------------------------------------------------------------
const HOLDER = /^\W*(d{1,4}|t{1,2}|j{1,2}|g{1,2}|m{1,4}|y{2,4}|j{4}|a{2,4})([./ -]+)(d{1,2}|t{1,2}|j{1,2}|g{1,2}|m{1,4})([./ ,-]+)(y{2,4}|j{2,4}|a{2,4}|d{1,2}|t{1,2}|g{1,2})\W*$/i;
/** DD/MM/YYYY, TT.MM.JJJJ, jj/mm/aaaa and the formats of Excel, or null */
function holder(text) {
  const s = String(text).replace(/\[[^\]]*\]|"[^"]*"|\\|;@.*$/g, ''), m = HOLDER.exec(s);
  if (!m) return null;
  const of = (p, i) => (/^m/i.test(p) ? 'm' : /^y/i.test(p) || p.length === 4 || (/^[ja]/i.test(p) && i === 2) ? 'y' : 'd'), order = [m[1], m[3], m[5]].map(of).join('');
  if (!['dmy', 'mdy', 'ymd'].includes(order)) return null;
  const month = [m[1], m[3]].find((p) => /^m{3,4}$/i.test(p)), day = [m[1], m[3], m[5]].find((p, i) => of(p, i) === 'd'), year = [m[1], m[5]].find((p, i) => of(p, i * 2) === 'y');
  return { order: order + (m[2].trim() || (month ? ' ' : '')).slice(0, 1), year: year.length === 2 ? 2 : 4, ...(day.length === 1 && { pad: false }), ...(month && { month: month.length === 4 ? 'long' : 'short' }) };
}

const top = (list) => { const n = new Map(); list.forEach((x) => n.set(x, (n.get(x) || 0) + 1)); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0]; };

function formOf(texts, type) {
  const list = (Array.isArray(texts) ? texts : [texts]).filter((x) => x !== null && x !== undefined && typeof x !== 'object').map(flat).filter(Boolean), form = {};
  if (type === 'date') {
    const told = list.map(holder).find(Boolean);
    if (told) return told;
    const figures = list.map((s) => /^(\d{1,4})([./-])(\d\d?)\2(\d{2,4})$/.exec(s)).filter(Boolean);
    if (figures.length) {
      const sep = top(figures.map((m) => m[2])), mine = figures.filter((m) => m[2] === sep), iso = mine.filter((m) => m[1].length === 4).length > mine.length / 2;
      const said = new Set(mine.map((m) => dates.speaks(`${m[1]}/${m[3]}/${m[4]}`)).filter(Boolean));
      if (iso) form.order = `ymd${sep}`;
      else if (said.size === 1 || sep === '.') form.order = `${said.size === 1 ? [...said][0] : 'dmy'}${sep}`;
      form.year = mine.some((m) => (iso ? m[1] : m[4]).length === 4) ? 4 : 2;
      if (mine.some((m) => m[3].length === 1 || (!iso && m[1].length === 1))) form.pad = false;
      return form;
    }
    const named = list.map((s) => /^(?:(\d\d?)[. -]+(\p{L}{3,10})\.?[ -]+(\d{4}|\d\d)|(\p{L}{3,10})\.? (\d\d?),? (\d{4}))$/u.exec(s)).filter(Boolean)[0];
    if (named) return { order: named[1] ? (/\d-/.test(named[0]) ? 'dmy-' : 'dmy ') : 'mdy ', month: (named[2] || named[4]).length > 3 ? 'long' : 'short', year: (named[3] || named[6]).length === 2 ? 2 : 4 };
    return form;
  }
  if (type === 'time') return list.some((s) => /\b[ap]\.?m\b/i.test(s)) ? { clock: 12 } : form;
  if (isFigure(type)) {
    const format = list.find((s) => /[#0][,.]?[#0]*0(?:[.,]0+)?/.test(s) && /#/.test(s)), coin = top(list.map(currencyOf).filter(Boolean));
    if (coin) form.currency = coin;
    // A format of Excel is written the English way, whatever the cells show.
    if (format) return { ...form, places: /\.(0+)/.exec(format)?.[1].length || 0 };
    const seen = list.map((s) => /(?:^|[^\d])(\d{1,3}(?:([.,' ])\d{3})+|\d+)(?:([.,])(\d+))?(?:$|[^\d])/.exec(s)).filter(Boolean), tails = seen.filter((m) => m[3] && !(m[4].length === 3 && !m[2] && type === 'number'));
    if (tails.length) form.dec = top(tails.map((m) => m[3])), form.places = Math.max(...tails.map((m) => m[4].length));
    const group = top(seen.map((m) => m[2]).filter(Boolean));
    if (group && group !== form.dec) form.group = group, form.dec ||= group === ',' ? '.' : group === '.' ? ',' : undefined;
    if (form.dec === undefined) delete form.dec;
    return form;
  }
  return form;
}

/** A name in the spelling that the column has already: "Harbour Print GmbH" for "Harbour Print". */
function spelled(value, there) {
  const key = (s) => plain(shortName(String(s))).replace(/[^\p{L}\p{N}]/gu, ''), mine = key(value);
  return (mine && [...there].reverse().find((x) => x && key(x) === mine)) || '';
}

module.exports = { shape, back, same, formOf, showDate, showNumber, canonNumber, spelled, plain };
