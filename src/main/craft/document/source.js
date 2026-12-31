'use strict';
// The text that a document is written in, read here into its parts: a few lines about the whole, then Markdown, and between it
// blocks for all that is more than words. A block begins with "== name" and ends with the next empty line.
//
//   type: invoice           lines about the whole document
//   ## A heading            Markdown: headings, paragraphs, lists, tables, > quotes
//   == items                a block and what belongs to it
//   | Item | Quantity | Price
//   tax: 19% VAT
//
// What can be reckoned is reckoned here and never by the model: amounts, sums, discounts, taxes.
const { cells } = require('../slides/source');

const HEAD = ['type', 'theme', 'accent', 'second', 'size', 'lang', 'title', 'sub', 'kicker', 'lead', 'by', 'date', 'due', 'number', 'from', 'to', 'subject', 'closing', 'currency', 'contact', 'footer', 'columns', 'cover', 'contents', 'numbered', 'logo', 'picture'];
const TYPES = ['report', 'letter', 'cv', 'invoice', 'quote', 'receipt', 'agreement', 'handout', 'newsletter', 'programme', 'manual', 'recipes', 'form', 'plain'];
/** name of a block: what it may hold. items: "- a | b", rows: "| a | b |", groups: "# Heading", fields: "name: value", text: anything else */
const BLOCKS = {
  note: { text: true, items: true }, tip: { text: true, items: true }, warning: { text: true, items: true },
  items: { rows: true, fields: ['discount', 'tax', 'shipping', 'paid', 'total'] }, figures: { items: [1, 5] }, facts: { items: [1, 20] }, chart: { rows: true, fields: ['kind', 'title', 'unit', 'mark', 'source', 'x', 'y'] },
  columns: { groups: [2, 3], items: true, text: true }, entries: { items: [1, 20], text: true }, steps: { items: [1, 12] }, times: { items: [1, 40] }, sign: { items: [1, 6] }, check: { items: [1, 60] }, fill: { items: [1, 30] }, lines: { text: true },
  recipe: { items: true, text: true }, picture: { text: true, fields: ['caption', 'place'] }, sources: { items: [1, 60] }, page: {},
};

/** "Skills | side" as [Skills, side] */
const parted = (t) => cells(String(t || '')).filter((x, i) => x || !i);

function item(line, into) {
  const [, blank, mark, words] = /^(\s*)([-•*]|\d{1,2}[.)])\s+(.*)$/.exec(line), it = { parts: parted(words), under: [], deep: blank.length, ordered: /\d/.test(mark) };
  let list = into;
  while (list.at(-1) && list.at(-1).deep < it.deep) list = list.at(-1).under;
  list.push(it);
  return it;
}
const ITEM = /^\s*(?:[-•*]|\d{1,2}[.)])\s+\S/;

/** @returns { head: { … }, blocks: [{ kind, line, … }], faults: ['…'] } */
function parse(source) {
  const lines = String(source).replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n'), head = {}, blocks = [], faults = [];
  let i = 0, block = null, last = null;
  for (; i < lines.length; i++) { // the lines about the whole: up to the first that is something else
    const m = /^([a-z]{2,9}):(?:\s+(.*))?$/.exec(lines[i].trimEnd());
    if (m && HEAD.includes(m[1])) head[m[1]] = (m[2] || '').trim();
    else if (/^\s*$/.test(lines[i]) || /^\s*(?:\/\/|`{3})/.test(lines[i])) continue;
    else { if (m && !blocks.length && /^[a-z]+$/.test(m[1]) && !m[2]?.includes('.')) faults.push(`line ${i + 1}: there is no "${m[1]}:" among the first lines; there are ${HEAD.join(', ')}`); else break; }
  }
  const push = (b) => (blocks.push(b), (last = b));
  for (; i < lines.length; i++) {
    const line = lines[i].trimEnd(), at = i + 1;
    let m;
    if (!line.trim()) { block = null; last = null; continue; }
    if ((m = /^={2,}\s*([a-z]+)\s*(?:\|\s*(.*?))?\s*=*$/i.exec(line))) {
      const name = m[1].toLowerCase();
      if (!BLOCKS[name]) { faults.push(`line ${at}: there is no block "${name}"; there are ${Object.keys(BLOCKS).join(', ')}`); block = { kind: 'lost', items: [], rows: [], groups: [], paras: [], fields: {} }; continue; }
      block = push({ kind: name, line: at, args: parted(m[2]).filter(Boolean), items: [], rows: [], groups: [], paras: [], fields: {} });
      last = null;
      continue;
    }
    if (block) {
      const can = BLOCKS[block.kind] || {}, to = block.groups.at(-1) || block;
      if (can.groups && (m = /^#+\s+(.+)$/.exec(line))) { block.groups.push({ head: m[1].trim(), items: [], paras: [] }); last = null; }
      else if ((can.items || can.text) && ITEM.test(line)) last = item(line, to.items);
      else if (/^\s*\|/.test(line) && can.rows) { const r = cells(line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '')); if (!r.every((c) => /^:?-{2,}:?$/.test(c))) block.rows.push(r); }
      else if ((m = /^([a-z]{1,9}):(?:\s+(.*))?$/.exec(line)) && can.fields?.includes(m[1])) { if (m[1] === 'tax' && block.fields.tax) (block.taxes ||= []).push(m[2] || ''); else block.fields[m[1]] = m[2] || ''; }
      else if (/^\s{2,}\S/.test(line) && last?.parts) last.under.push({ parts: [line.trim()], under: [], text: true });
      else if (last?.parts && !can.text) last.parts[last.parts.length - 1] += ` ${line.trim()}`;
      else if (can.text || block.kind === 'lost') to.paras.push(line.trim());
      else faults.push(`line ${at}: "${line.trim().slice(0, 50)}" does not belong into "== ${block.kind}"; it ends with an empty line`);
      continue;
    }
    if ((m = /^(#{1,4})\s+(.+?)\s*#*$/.exec(line))) { const [text, ...how] = parted(m[2]); push({ kind: 'h', line: at, level: m[1].length, text, how: how.map((h) => h.toLowerCase()) }); last = null; }
    else if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { push({ kind: 'rule', line: at }); last = null; }
    else if (/^\s*\|/.test(line)) {
      const r = cells(line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '')), b = last?.kind === 'table' ? last : push({ kind: 'table', line: at, rows: [] });
      if (!r.every((c) => /^:?-{2,}:?$/.test(c))) b.rows.push(r);
    } else if (last?.kind === 'table' && (m = /^(sum|note):\s*(.*)$/.exec(line))) last[m[1]] = m[2].trim() || (m[1] === 'sum' ? 'Total' : '');
    else if (ITEM.test(line)) { const b = last?.kind === 'list' ? last : push({ kind: 'list', line: at, items: [] }); b.last = item(line, b.items); }
    else if ((m = /^>\s?(.*)$/.exec(line))) { const b = last?.kind === 'cite' ? last : push({ kind: 'cite', line: at, paras: [] }); if (m[1].trim()) b.paras.push(m[1].trim()); }
    else if (last?.kind === 'list' && last.last) last.last.parts[last.last.parts.length - 1] += ` ${line.trim()}`;
    else if (last?.kind === 'p') last.text += `${/ {2}$/.test(lines[i - 1]) ? '\n' : ' '}${line.trim()}`;
    else push({ kind: 'p', line: at, text: line.trim() });
  }
  // The highest heading of the text is the first level, whatever it was written with. One that only says the title again goes.
  const same = (a, b) => a && b && String(a).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === String(b).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  if (blocks[0]?.kind === 'h' && (same(blocks[0].text, head.title) || (!head.title && blocks[0].level === 1))) { head.title ||= blocks[0].text; blocks.shift(); }
  const top = Math.min(9, ...blocks.filter((b) => b.kind === 'h').map((b) => b.level));
  for (const b of blocks) if (b.kind === 'h') b.level = Math.min(3, b.level - top + 1);
  return { head, blocks, faults };
}

// --- reckoning -----------------------------------------------------------------------------------------------------------
/** "6 h", "€1,250.50", "-3 %" as a number, or null. A comma with one or two figures behind it is a point. */
function amount(cell) {
  const t = String(cell ?? '').replace(/[\s\u00a0]/g, '').replace(/−/g, '-'), m = /-?\d[\d.,']*/.exec(t);
  if (!m) return null;
  let d = m[0].replace(/'/g, '').replace(/[.,]+$/, '');
  const comma = d.lastIndexOf(','), dot = d.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) d = comma > dot ? d.replace(/\./g, '').replace(',', '.') : d.replace(/,/g, '');
  else if (comma >= 0) d = /^-?\d{1,3}(?:,\d{3})+$/.test(d) ? d.replace(/,/g, '') : d.replace(',', '.');
  else if ((d.match(/\./g) || []).length > 1) d = d.replace(/\./g, '');
  const n = Number(d);
  return Number.isFinite(n) ? n : null;
}
const cent = (n) => Math.round((n + Number.EPSILON * Math.sign(n)) * 100) / 100;
const CODES = { '€': 'EUR', '$': 'USD', '£': 'GBP', '¥': 'JPY', '₹': 'INR', 'zł': 'PLN', '₺': 'TRY', '₴': 'UAH', '₩': 'KRW', '₱': 'PHP', R$: 'BRL', kr: 'SEK', Fr: 'CHF', 'Fr.': 'CHF' };
const LOCALE = { en: 'en-GB', de: 'de-DE', fr: 'fr-FR', es: 'es-ES', it: 'it-IT', nl: 'nl-NL', pl: 'pl-PL', pt: 'pt-PT', sv: 'sv-SE' };

/** How money is written in this document. @returns (n) => "€1,250.00" */
function money(currency, lang = 'en') {
  const c = String(currency || '').trim(), code = CODES[c] || (/^[a-z]{3}$/i.test(c) ? c.toUpperCase() : ''), short = lang.slice(0, 2).toLowerCase(), locale = short === 'en' && code === 'USD' ? 'en-US' : LOCALE[short] || lang;
  try { if (code) { const f = new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }); return (n) => f.format(n); } } catch {}
  let f; try { f = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }); } catch { f = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  return (n) => `${f.format(n)}${c ? ` ${c}` : ''}`;
}
/** The sign that the prices carry, when nobody said which money it is. */
const signIn = (text) => /R\$|[€$£¥₹₺₴₩₱]|zł/.exec(text)?.[0] || '';

/**
 * The amounts of "== items": quantity times price for each row, then discount, shipping, tax and what was paid.
 * @returns { head, rows: [[…]], nums: [which columns are figures], sums: [{ label, value, total }], total } or { fault }
 */
function reckon(b, { show, words }) {
  const [names = [], ...rows] = b.rows, wide = names.length, is = (re) => names.findIndex((n, i) => i > 0 && re.test(n));
  if (!rows.length || wide < 2) return { fault: 'it needs a table: "| Item | Quantity | Price", then a row for each' };
  // A column of amounts that the model has filled in is worked out anew.
  let sum = is(/^(?:amounts?|line totals?|total|sum|betrag|gesamt(?:preis)?|summe|montant|importe|importo|bedrag)\b/i), qty = is(/^(?:qty|quantit\w*|hours?|days?|number|no\.?|pieces?|units?|menge|anzahl|stunden|tage|cantidad|quantità|aantal|heures?)\b/i), price = is(/\b(?:price|rate|cost|fee|each|preis|satz|prix|tarif|precio|prezzo|prijs)\b/i);
  if (price < 0 && sum >= 0 && qty < 0) { price = sum; sum = -1; }
  if (price < 0) price = sum >= 0 && sum === wide - 1 ? -1 : wide - 1;
  const out = [];
  let total = 0, open = false;
  for (const r of rows) {
    // A price that only they know stays open, and so does the sum: half a sum would be a wrong one.
    if (/\[\[/.test(`${price >= 0 ? r[price] : r[sum]}${qty >= 0 ? r[qty] : ''}`)) { open = true; out.push([...names.map((_, i) => r[i] ?? ''), ...(sum < 0 && qty >= 0 ? [''] : [])]); continue; }
    const each = price >= 0 ? amount(r[price]) : amount(r[sum]), many = qty >= 0 ? amount(r[qty]) ?? 1 : 1;
    if (each === null) { if (!r.slice(1).join('').trim()) { out.push([r[0], ...names.slice(1).map(() => '')]); continue; } return { fault: `"${r.join(' | ').slice(0, 60)}" has no price that can be reckoned with` }; }
    const line = cent(each * many);
    total = cent(total + line);
    out.push([...names.map((_, i) => (i === price ? show(each) : i === sum ? show(line) : r[i] ?? '')), ...(sum < 0 && qty >= 0 ? [show(line)] : [])]);
  }
  const head = sum < 0 && qty >= 0 ? [...names, words.amount] : names, sums = [], put = (label, value, last = false) => sums.push({ label, value: show(value), total: last }), cut = b.fields.discount, taxes = [b.fields.tax, ...(b.taxes || [])].filter(Boolean);
  const share = (t) => (/%/.test(t) ? amount(t) / 100 : null), naming = (t, or) => t.replace(/[\d.,]+\s?%/g, '').replace(/^[^\p{L}%]*[\d.,\s]+%?\s*[€$£]?\s*\|?\s*/u, '').replace(/\b(?:included|incl\.?|enthalten|inkl\.?|compris\w*)\b/i, '').trim() || or;
  const nums = head.map((_, i) => i > 0 && (i === price || i === sum || i === qty || i >= wide));
  if (open) return { head, rows: out, nums, sums: [{ label: b.fields.total || words.total, value: `[[${(b.fields.total || words.total).toLowerCase()}]]`, total: true }], total: null, open };
  if (cut || b.fields.shipping || taxes.length) put(words.subtotal, total);
  if (cut) { const by = cent(share(cut) !== null ? total * share(cut) : Math.abs(amount(cut) || 0)); total = cent(total - by); put(`${naming(cut, words.discount)}${share(cut) !== null ? ` ${/[\d.,]+\s?%/.exec(cut)[0]}` : ''}`, -by); }
  if (b.fields.shipping) { const by = cent(amount(b.fields.shipping) || 0); total = cent(total + by); put(words.shipping, by); }
  let within = 0;
  const net = total;
  for (const t of taxes) {
    const k = share(t), of = /[\d.,]+\s?%/.exec(t)?.[0] || '';
    if (k === null) return { fault: `tax: "${t}" has no per cent, such as "19% VAT"` };
    if (/\b(?:included|incl\.?|enthalten|inkl\.?|compris\w*|incluido|incluso)\b/i.test(t)) { within = cent(net - net / (1 + k)); sums.push({ label: `${words.included} ${of} ${naming(t, words.tax)}`, value: show(within), quiet: true }); } else { const by = cent(net * k); total = cent(total + by); put(`${naming(t, words.tax)} ${of}`, by); }
  }
  const label = b.fields.total || words.total;
  if (b.fields.paid) { const by = cent(amount(b.fields.paid) || 0); put(label, total);
    // All of it is paid: then that is the line that counts, and not a balance of nothing.
    if (by === total && by > 0) { put(words.settled || words.paid, by, true); } else { put(words.paid, -by); total = cent(total - by); put(words.due, total, true); }
  } else put(label, total, true);
  sums.sort((x, y) => (x.quiet || 0) - (y.quiet || 0));
  return { head, rows: out, nums, sums, total };
}

/** A table with a line that adds up its figures. @returns the cells of that line */
function summed(rows, label, lang) {
  const [names, ...body] = rows, sign = (t) => /^[^\d-]*/.exec(String(t).trim())[0], tail = (t) => /[^\d]*$/.exec(String(t).trim())[0];
  return names.map((_, i) => {
    if (!i) return label;
    const all = body.map((r) => r[i]).filter((v) => String(v ?? '').trim() && !/^[-–—]$/.test(v)), nums = all.map(amount);
    if (!all.length || nums.some((n) => n === null) || all.some((v) => /%|\d{4}-\d\d|\d\s*[-–:/]\s*\d|\p{L}{5,}/u.test(v)) || new Set(all.map(tail)).size > 1 || all.every((v) => /^(?:19|20)\d\d$/.test(v))) return '';
    const places = Math.max(0, ...all.map((v) => /[.,](\d{1,2})(?!\d)/.exec(v)?.[1].length || 0)), sum = nums.reduce((a, b) => a + b, 0);
    return `${sign(all[0])}${new Intl.NumberFormat(LOCALE[lang.slice(0, 2)] || 'en-GB', { minimumFractionDigits: places, maximumFractionDigits: places }).format(sum)}${tail(all[0])}`;
  });
}

module.exports = { parse, reckon, summed, amount, money, signIn, HEAD, TYPES, BLOCKS };
