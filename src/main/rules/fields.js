'use strict';
// What a rule can put into a name, a folder or a row: "{date} {vendor} {amount}". What stands in a document
// for certain is found here; the rest is asked of the model, see reading.js. All of it is somebody else's
// text, so it is cleaned before it becomes a name, and it is never more than a value.
const { read: found, dateIn, money, MONTHS } = require('./papers');
const KNOWN = ['name', 'ext', 'date', 'today', 'year', 'month', 'day', 'vendor', 'amount', 'number', 'from', 'subject'];
const HERE = new Set(['name', 'ext', 'today', 'year', 'month', 'day', 'from', 'subject']); // never asked of anybody
const LONGEST = 80;

const fieldsIn = (template) => [...String(template).matchAll(/\{([^{}]{1,40})\}/g)].map((m) => m[1].trim().toLowerCase());
const two = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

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
