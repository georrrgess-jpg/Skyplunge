'use strict';
// What a rule can put into a name, a folder or a row: "{date} {vendor} {amount}". What stands in a document
// for certain is found here; the rest is asked of the model, see reading.js. All of it is somebody else's
// text, so it is cleaned before it becomes a name, and it is never more than a value.
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const KNOWN = ['name', 'ext', 'date', 'today', 'year', 'month', 'day', 'vendor', 'amount', 'number', 'from', 'subject'];
const HERE = new Set(['name', 'ext', 'today', 'year', 'month', 'day', 'from', 'subject']); // never asked of anybody
const LONGEST = 80;

const fieldsIn = (template) => [...String(template).matchAll(/\{([^{}]{1,40})\}/g)].map((m) => m[1].trim().toLowerCase());
const two = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** A day as 2026-12-05, or '' when there is no such day. */
function day(y, m, d) {
  const at = new Date(Number(y), Number(m) - 1, Number(d));
  return at.getMonth() === Number(m) - 1 && Number(y) > 1970 && Number(y) < 2100 ? iso(at) : '';
}
const NAMED = `(${MONTHS.map((m) => `${m.slice(0, 3)}(?:${m.slice(3)})?`).join('|')}|sept)\\.?`;
/** A date that can only be read in one way. "03/04/2026" can be read in two, so it is left to the model. */
function dateIn(text) {
  const month = (s) => MONTHS.findIndex((m) => m.startsWith(s.slice(0, 3).toLowerCase())) + 1;
  let m = /\b(\d{4})-(\d\d?)-(\d\d?)\b/.exec(text);
  if (m) return day(m[1], m[2], m[3]);
  if ((m = new RegExp(`\\b${NAMED} (\\d\\d?)(?:st|nd|rd|th)?,? (\\d{4})\\b`, 'i').exec(text))) return day(m[3], month(m[1]), m[2]);
  if ((m = new RegExp(`\\b(\\d\\d?)(?:st|nd|rd|th)?\\.? ${NAMED},? (\\d{4})\\b`, 'i').exec(text))) return day(m[3], month(m[2]), m[1]);
  if ((m = /\b(\d\d?)\.(\d\d?)\.(\d{4})\b/.exec(text))) return day(m[3], m[2], m[1]);
  if ((m = /\b(\d\d?)\/(\d\d?)\/(\d{4})\b/.exec(text)) && (m[1] > 12 || m[2] > 12 || m[1] === m[2])) return m[1] > 12 ? day(m[3], m[2], m[1]) : day(m[3], m[1], m[2]);
  return '';
}

/** "$1,299.50" and "1.299,50 EUR" as 1299.50, or ''. */
function money(text) {
  const m = /\d[\d.,' \u00a0]*/.exec(String(text));
  if (!m) return '';
  let n = m[0].replace(/[' \u00a0]/g, '').replace(/[.,]+$/, '');
  const cents = /[.,](\d{1,2})$/.exec(n);
  n = cents ? `${n.slice(0, -cents[0].length).replace(/[.,]/g, '')}.${cents[1].padEnd(2, '0')}` : `${n.replace(/[.,]/g, '')}.00`;
  return /^\d{1,12}\.\d\d$/.test(n) ? n : '';
}

const DATED = /\b(?:invoice date|date of issue|issue date|issued(?: on)?|bill date|billing date|receipt date|date paid|rechnungsdatum|order date|dated?)\b\s*[:|]?\s*([^\n]{0,30})/gi;
const TOTAL = /\b(?:grand total|total due|amount due|balance due|total amount|amount payable|total to pay|total(?! tax| vat| discount)|gesamtbetrag)\b\s*(?:\([^)\n]{0,20}\)|incl[^\n\d]{0,20})?\s*[:|]?\s*((?:[A-Z]{3}|[$€£])?\s?\d[\d.,' ]*)/gi;
const NUMBER = /\b(?:invoice|receipt|bill|rechnung|order)(?:s?nummer)?\s*(?:number|no\.?|nr\.?|#|id)?\s*[:#|]\s*#?([A-Z0-9][A-Z0-9./-]{2,24})\b/i;

/** What the words of a document say for certain. */
function found(text) {
  const out = {};
  for (const m of text.matchAll(DATED)) if ((out.date = dateIn(m[1]))) break;
  if (!out.date) delete out.date;
  const sums = [...text.matchAll(TOTAL)].map((m) => money(m[1])).filter(Boolean);
  if (sums.length && new Set(sums).size === 1) [out.amount] = sums; // two totals: somebody has to read it
  const no = NUMBER.exec(text)?.[1];
  if (no && /\d/.test(no)) out.number = no;
  return out;
}

/** What is known without reading: the name, and the days. @param of { name, ext, time, from, subject } */
function given({ name = '', ext = '', time = Date.now(), from = '', subject = '' } = {}, now = new Date()) {
  return { name, ext: ext.replace(/^\./, ''), from, subject, today: iso(now), when: iso(new Date(time)) };
}

/** Dates and sums in one form, whoever has read them. '' when it is none. */
function tidy(field, value) {
  const v = String(value ?? '').replace(/[\u0000-\u001f\s]+/g, ' ').trim().slice(0, LONGEST);
  if (/^(?:unknown|none|null|n\/?a|undefined|not (?:given|found|stated))\.?$/i.test(v)) return '';
  if (field === 'date') return dateIn(v);
  if (field === 'amount') return money(v);
  return v;
}

/** Year, month and day are those of the document's date, or of the day it came. */
function whole(values) {
  const out = { ...values }, [y, m, d] = (out.date || out.when || out.today).split('-');
  return { ...out, date: out.date || out.when || out.today, year: y, month: `${m} ${MONTHS[m - 1][0].toUpperCase()}${MONTHS[m - 1].slice(1)}`, day: d };
}

/** Puts the values into a template. @param clean what is done to each value. Throws for one that is not known. */
function fill(template, values, clean = (v) => v) {
  return String(template).replace(/\{([^{}]{1,40})\}/g, (_, f) => {
    const v = values[f.trim().toLowerCase()];
    if (v === undefined || v === '') throw Object.assign(new Error(`I could not find the ${f.trim()}`), { missing: f.trim() });
    return clean(v);
  });
}

const DEVICE = /^(?:con|prn|aux|nul|com\d|lpt\d)$/i;
/** A value as a part of a file name: nothing in it can lead to another folder or make another kind of file. */
const forName = (v) => String(v).normalize('NFC').replace(/[\\/|]+/g, '-').replace(/[<>:"?*\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\.{2,}/g, '.').replace(/\s+/g, ' ').trim().slice(0, LONGEST);
/** A whole name, without what Windows does not take. */
function nameOf(text) {
  const n = forName(text).replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 140).trim();
  return !n ? '' : DEVICE.test(n) ? `${n}_` : n;
}

module.exports = { KNOWN, HERE, MONTHS, fieldsIn, found, given, tidy, whole, fill, forName, nameOf, dateIn, money, iso };
