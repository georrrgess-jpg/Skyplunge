'use strict';
// One thing out of what was read: the table, the phone number, the total, the second paragraph. Only what stands there
// beyond doubt. Two totals that differ, or a number that may be anything, are nothing, and somebody with more sense is asked.
const { isIban, isCard } = require('../memory/secrets');

const AMOUNT = /(?<![\p{L}\p{N}.,])(?:[$€£¥] ?)?-?\d{1,3}(?:(?:[.,'’ ]\d{3})+|\d*)(?:[.,]\d{2})?(?: ?(?:[$€£¥]|EUR|USD|GBP|CHF|kr|zł))?(?![\p{L}\p{N}%/:-])/gu;
const MONEY = /[$€£¥]|EUR|USD|GBP|CHF|kr|zł|[.,]\d{2}(?!\d)/;
// The strongest first: what is left to pay counts before what it came to.
const TOTALS = [
  /\b(?:amount|balance|total|sum) (?:due|payable|to pay)\b|\bto pay\b|\bzu zahlen\b|\bzahlbetrag\b|\bà payer\b|\btotal a pagar\b|\bda pagare\b/i,
  /\b(?:grand|invoice|order) total\b|\b(?:gesamt|rechnungs|end)(?:betrag|summe)\b|\btotal (?:ttc|incl\.?|including)\b/i,
  /^\W*(?:total(?:e|s|en)?|gesamt|summe|totaal|totalt|sum)\b(?!\s*(?:items?|savings?|discount|hours?|articles?|qty|tax|vat|mwst))/i,
];
const LINES = (blocks) => blocks.flatMap((b) => b.text.split('\n').map((text) => ({ text, row: b.row })));

/** @returns the amount as it stands there, or '' when there is none or when it is not certain */
function total(blocks) {
  const lines = LINES(blocks);
  for (const name of TOTALS) {
    const hits = lines.flatMap(({ text }, i) => {
      const m = name.exec(text);
      if (!m) return [];
      const here = (text.slice(m.index + m[0].length).match(AMOUNT) || []).filter((a) => MONEY.test(a));
      // Alone on its line, its amount may stand on the next one.
      const next = !here.length && /^\W*$/.test(text.slice(m.index + m[0].length)) && /^\s*\S+(?: \S{1,3})?\s*$/.test(lines[i + 1]?.text || '') ? (lines[i + 1].text.match(AMOUNT) || []).filter((a) => MONEY.test(a)) : [];
      return here.length ? [here.at(-1)] : next;
    }).map((a) => a.trim());
    const all = [...new Set(hits.map((a) => a.replace(/[^\d.,]/g, '')))];
    if (all.length > 1) return '';
    if (hits.length) return hits.find((a) => /[^\d.,\s]/.test(a)) || hits[0];
  }
  return '';
}

const once = (list) => [...new Set(list)];
const digits = (s) => s.replace(/\D/g, '');
const isDate = (s) => /^\d{1,4}[./-]\d{1,2}[./-]\d{1,4}$/.test(s.trim());
const PHONE = /(?<![\p{L}\p{N}.,/-])(?:\+\d{1,3}|\(\+?\d{1,5}\)|0\d|\d{3})[\d ()./-]{5,18}\d(?![\p{L}\p{N}]|[.,]\d)/gu, CALL = /\b(?:tel(?:efon|ephone)?|phone|mobile?|mobil|cell|call|handy|hotline|t|m)\b\.?\s*:?\s*$/i;
function phones(text) {
  const all = [...text.matchAll(PHONE)].filter((m) => {
    const s = m[0], n = digits(s).length;
    return n >= 7 && n <= 15 && !isDate(s) && !isCard(s) && !/\d{3,}[.,]\d{2}$/.test(s);
  }), said = all.filter((m) => m[0].startsWith('+') || CALL.test(text.slice(0, m.index).split('\n').at(-1)));
  // Without a sign of what it is, a number in the shape of one is only taken when it is the only one.
  return once((said.length ? said : all.length === 1 && /[ ()/-]/.test(all[0][0]) ? all : []).map((m) => m[0].trim()));
}
const mails = (text) => once(text.match(/[\p{L}\p{N}_.+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu) || []);
const links = (text) => once((text.match(/(?:https?:\/\/|www\.)[^\s<>"“”]+/gi) || []).map((s) => s.replace(/[.,;:!?)\]]+$/, '')));
const ibans = (text) => once((text.match(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g) || []).flatMap((s) => {
  for (let t = s; t.length >= 15; t = t.replace(/ ?\S+$/, '')) if (isIban(t)) return [t];
  return [];
}));
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';
const dates = (text) => once(text.match(new RegExp(`\\b(?:\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)? ${MONTH}(?: \\d{4})?|${MONTH} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?)\\b`, 'gi')) || []);

/** The largest table. @returns rows of cells, or null */
function table(blocks) {
  const all = [];
  let now = null;
  for (const b of blocks) {
    if (!b.row) now = null;
    else if (now && !b.gap) now.push(b.text.split('\t'));
    else all.push((now = [b.text.split('\t')]));
  }
  const best = all.reduce((a, r) => (r.length * Math.max(...r.map((c) => c.length)) > (a ? a.length * Math.max(...a.map((c) => c.length)) : 0) ? r : a), null);
  if (!best || best.length < 2 || !best.some((r) => r.length > 1)) return null;
  const wide = Math.max(...best.map((r) => r.length));
  return best.map((r) => [...r, ...Array(wide - r.length).fill('')]);
}

/** The paragraphs, lines or headings of it. @param n from 1, -1 is the last */
function nth(blocks, kind, n) {
  const list = kind === 'line' ? LINES(blocks).map((l) => l.text) : kind === 'heading' ? blocks.filter((b) => b.head).map((b) => b.text) : blocks.filter((b) => !b.head && !b.row).map((b) => b.text);
  return { text: list.at(n < 0 ? n : n - 1) || '', many: list.length };
}

const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const grid = (rows) => `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse">${rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;
/** What was read for programs that take more than letters: a table is a table there as well. '' when there is none. */
function html(blocks) {
  if (!table(blocks)) return '';
  let out = '', rows = [];
  const close = () => rows.length && ((out += grid(rows)), (rows = []));
  for (const b of blocks) {
    if (b.row && !(b.gap && rows.length)) rows.push(b.text.split('\t'));
    else {
      close();
      if (b.row) rows.push(b.text.split('\t'));
      else out += b.head ? `<p><b>${esc(b.text)}</b></p>` : `<p>${esc(b.text).replace(/\n/g, '<br>')}</p>`;
    }
  }
  close();
  return out;
}

const FIND = { phone: phones, mail: mails, link: links, iban: ibans, date: dates };
/** @returns what of that kind stands in the text, in order; empty when there is none or it is not certain */
const find = (kind, { text, blocks }) => (kind === 'total' ? [total(blocks)].filter(Boolean) : FIND[kind](text));

module.exports = { find, table, nth, html, grid };
