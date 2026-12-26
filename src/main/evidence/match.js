'use strict';
// Only copy values that a label in the same passage supports. Never compute a missing total or date.
const { secretColumn, secretText } = require('./sensitive');
const groups = [
  ['total', 'grand total', 'invoice total', 'total amount', 'order total', 'gross total', 'total including tax', 'total incl. tax', 'invoice total including tax'],
  ['amount due', 'balance due', 'total due', 'total amount due', 'amount payable', 'total payable'],
  ['subtotal', 'sub total', 'sub-total'],
  ['tax', 'sales tax', 'tax amount', 'total tax'],
  ['vendor', 'vendor name', 'supplier', 'supplier name', 'merchant', 'merchant name', 'seller', 'sold by', 'issued by', 'billed by', 'bill from'],
  ['customer', 'client', 'customer name', 'client name', 'bill to', 'billed to'],
  ['due date', 'payment due date', 'date due', 'payment due', 'payment due by', 'payment due on', 'payment deadline', 'pay by', 'payable by', 'due on', 'due by', 'due'],
  ['invoice date', 'date issued', 'issue date', 'date of issue'],
  ['invoice number', 'invoice no.', 'invoice no', 'invoice #', 'invoice#', 'invoice id', 'inv #', 'inv. #', 'inv no.', 'inv no', 'invoice'],
  ['po number', 'po #', 'po no.', 'po no', 'purchase order number', 'purchase order #', 'purchase order no.'],
  ['payment terms', 'terms of payment'],
  ['notice period', 'required notice', 'notice required', 'termination notice', 'termination notice period', 'cancellation notice', 'advance notice', 'notice'],
  ['start date', 'commencement date', 'effective date', 'employment start date', 'contract start date'],
  ['end date', 'expiration date', 'expiry date', 'contract end date', 'expires on'],
  ['fee', 'service fee', 'contract fee', 'fee amount'],
  ['role', 'job title', 'job role', 'position', 'position title'],
  ['location', 'work location', 'job location', 'office location'],
  ['salary', 'base salary', 'annual salary', 'annual base salary', 'starting salary'],
  ['email', 'e-mail', 'email address'],
  ['phone', 'phone number', 'telephone'],
];
const family = new Map(groups.flatMap((group) => group.map((name) => [name, group[0]])));
// These can end a preceding value even when the user didn't ask for them.
const boundaries = [
  'date', 'terms', 'description', 'item', 'quantity', 'qty', 'unit price', 'amount', 'discount', 'shipping', 'vat', 'tax rate',
  'total paid', 'total savings', 'total discount', 'total quantity', 'amount paid', 'balance', 'currency', 'ship to',
  'vendor id', 'vendor number', 'vendor address', 'supplier id', 'address', 'contact', 'account number', 'reference', 'notes',
  'website', 'project', 'project name', 'benefits', 'bonus', 'reports to', 'department', 'company', 'order date', 'tax id',
  'region', 'country', 'city', 'status', 'pin', 'pin code', 'password', 'passcode', 'security code',
];
const key = (s) => s.trim().replace(/[:：=]$/, '').trim().replace(/[\s_]+/g, ' ').toLowerCase();
const literal = (s) => s.replace(/[.*+?^$(){}|[\]\\]/g, '\\$&').replace(/ /g, '[ \\t_]+');
const money = /^(?:[-−(]\s*)?(?:(?:\p{Sc}|USD|CAD|AUD|EUR|GBP|INR|JPY|CHF)\s*)?[-−]?(?:\d+(?:[.,’' ]\d+)*|[.,]\d+)(?:\s*(?:\p{Sc}|USD|CAD|AUD|EUR|GBP|INR|JPY|CHF))?\)?$/iu;
const date = /^(?:\d{1,4}[./-]\d{1,2}(?:[./-]\d{1,4})?|(?:\d{1,2}(?:st|nd|rd|th)?[ -])?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?[ -]\d{1,4}(?:st|nd|rd|th)?(?:,?[ -]\d{2,4})?|(?:on|upon) receipt)$/i;
const number = /^(?:invoice number|po number)$/;
const amount = /^(?:total|amount due|subtotal|tax)$/;
const when = /^(?:due date|invoice date|start date|end date)$/;
const day = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tomorrow)$/i;
const duration = /^(?:\d+|one|two|three|four|six|ten|thirty|sixty|ninety)[ -](?:(?:business|calendar|working) )?(?:hours?|days?|weeks?|months?|years?)\b/i;
const heading = /^(?:the|(?:tax )?invoice|receipt|order summary|(?:payment |contract )?terms(?: and conditions)?|(?:lease |service )?agreement|job offer|offer letter)\s*$/i;

function plausible(group, value) {
  if (amount.test(group)) return money.test(value) || (group === 'tax' && /^\d+(?:[.,]\d+)?%$/.test(value));
  if (when.test(group)) return date.test(value) || day.test(value);
  return true;
}

function implicit(name, group, value) {
  if (name.endsWith('#')) return true;
  if (amount.test(group)) return /^(?:[-−(\p{Sc}\d.,]|USD|CAD|AUD|EUR|GBP|INR|JPY|CHF)/iu.test(value);
  if (when.test(group)) return day.test(value) || /^(?:\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d|(?:on|upon) receipt)/i.test(value);
  if (number.test(group)) return /^\S*\d/.test(value);
  if (group === 'vendor') return /^\p{Lu}[^:=]{0,100}\b(?:Inc\.?|LLC|Ltd\.?|Corp\.?|GmbH)(?:\s|$)/u.test(value);
  return group === 'notice period' && duration.test(value);
}

// A PDF can put an entire invoice on a single line. Separate adjacent fields before
// taking the value, and don't treat e.g. the final word of "Previous total" as a label.
function labelled(line, pattern, put) {
  const s = line.replace(/^\s*(?:[-*•▪]\s+)?/, '');
  const starts = [];
  for (const match of s.matchAll(pattern)) {
    const name = key(match[0]), group = family.get(name) || name;
    const pos = match.index + match[0].length, after = s.slice(pos);
    const separator = /^\s*(?:[:：=·–—]|-\s+|is\s+|\([A-Z]{3}\)\s*:)\s*/i.exec(after)?.[0];
    const value = after.slice(separator?.length || 0).trimStart();
    if (!value) continue;
    if (!separator && !implicit(name, group, value)) continue;
    if (!starts.length && match.index && !heading.test(s.slice(0, match.index))) continue;
    starts.push({ name, index: match.index, from: pos + (separator?.length || 0) });
  }
  for (let i = 0; i < starts.length; i++) {
    const { name, index, from } = starts[i], end = starts[i + 1]?.index;
    put(name, s.slice(from, end).trim(), s.slice(index, end).trim());
  }
}

const divider = (s) => /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)+\|?\s*$/.test(s);
const slots = (line) => line.trim().replace(/^\||\|$/g, '').split(/[|\t]/).map((s) => s.trim());
const known = (names) => new Set([...family.keys(), ...boundaries, ...names].filter(Boolean));
const formHead = (names) => /^(?:field|name|label|property|key)$/.test(names[0]) && /^(?:value|answer|data)$/.test(names[1]);

// Decide the orientation before discarding any empty cells. A single known heading
// followed by an unfamiliar heading (Vendor, Service area) is not enough to imply a form.
function* tableLines(rows, fields, { marked = false, pipes = false } = {}) {
  const labels = known(fields.map(key));
  const data = rows.filter((row) => row.some(Boolean)).map((row) => row.map((s) => s.replace(/\s+/g, ' ').trim()));
  const privateLabel = (v) => v && secretColumn(key(v));
  const isLabel = (v) => v && (labels.has(key(v)) || privateLabel(v));
  const labelledColumn = (row) => row.some(isLabel);
  let at = data.findIndex((row) => row.filter(Boolean).length > 1 ||
    (row.length > 1 && labelledColumn(row) && !heading.test(row[0])));
  if (at < 0) at = data.findIndex(labelledColumn);
  if (marked) at = 0;
  const head = data[at] || [], next = data[at + 1];
  const pairs = (row) => row && row[0] && row.every((v, i) => {
    if (!v) return true;
    if (i % 2 === 0) return isLabel(v);
    return row[i - 1] && !isLabel(v) && plausible(family.get(key(row[i - 1])), v);
  });
  const name = key(head[0] || ''), value = head[1];
  const named = formHead(head.map(key)) && data.some((row, n) => n > at && isLabel(row[0]));
  // A sparse first record can resemble a label with a missing value. Confirm the
  // pattern throughout the table before treating the first row as an answer.
  const repeated = next && data.every((row, n) => n <= at || pairs(row));
  const explicit = value && (money.test(value) || date.test(value) || /[:：=]$/.test(head[0]) ||
    (!name.endsWith('#') && implicit(name, family.get(name), value)));
  const form = named || (!marked && pairs(head) && (repeated || (!next && (pipes || explicit || (head[2] && head[3])))));
  // A form with unfamiliar labels can resemble a header and records. Keep its
  // private label and adjacent answer out even if orientation is uncertain.
  const privatePair = (row, i) => privateLabel(row[i]) ||
    (i % 2 === 1 && privateLabel(row[i - 1]) && !labels.has(key(row[i])));
  const hidden = head.map(privateLabel);
  const headings = head.map((v, i) => privatePair(head, i) ? '' : v);
  const sensitive = hidden.some(Boolean);
  function entry(label, value) {
    if (privateLabel(label)) return null;
    if (!label || !value) return { quote: label || value };
    const quote = label + (/[:：=]$/.test(label) ? ' ' : ': ') + value;
    return { name: key(label), value, quote };
  }
  for (const [n, row] of data.entries()) {
    let entries;
    if (at < 0 || n < at || (n === at && (!form || named))) {
      const inline = at < 0 || n < at || (!marked && pipes && !next && !labelledColumn(row));
      entries = row.filter((s, i) => s && !privatePair(row, i)).map((quote) => ({ quote, inline }));
    } else if (form) {
      entries = [];
      for (let i = 0; i < row.length; i += 2) {
        if (row[i] || row[i + 1]) entries.push(entry(row[i], row[i + 1]));
      }
    } else if (pipes && sensitive && row.length !== head.length) {
      // With a missing separator, it is uncertain which column a value belongs to.
      entries = [];
    } else {
      entries = row.map((v, i) => v && !hidden[i] && !privatePair(row, i) && entry(headings[i], v));
    }
    yield entries.filter((cell) => cell && !secretText(cell.quote));
  }
}

// Assign headings and remove private cells before passage boundaries can separate
// a value from its label. Preserve each row's page even when a table continues.
function* textTables(blocks, fields) {
  let rows = [], places = [], marked = false;
  function* flush() {
    if (!rows.length) return;
    let n = 0;
    for (const cells of tableLines(rows, fields, { marked, pipes: true })) {
      const where = places[n++];
      if (cells.length) yield { where, text: cells.map((c) => c.quote).join(' | '), cells };
    }
    rows = [];
    places = [];
    marked = false;
  }
  for (const block of blocks) {
    const source = block.text || block.head;
    if (!source.includes('|')) {
      yield* flush();
      yield block;
      continue;
    }
    const lines = source.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.includes('|')) {
        yield* flush();
        if (line) yield { where: block.where, text: line };
        continue;
      }
      if (divider(line)) {
        marked = true;
        continue;
      }
      if (lines[i + 1] && divider(lines[i + 1])) yield* flush();
      const row = slots(line);
      if (row.some(Boolean)) {
        rows.push(row);
        places.push(block.where);
      }
    }
  }
  yield* flush();
}

function scan(text, labels, pattern, put) {
  const lines = [...text.matchAll(/[^\r\n]+/g)];
  let header;
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n][0].trim(), next = lines[n + 1]?.[0].trim();
    if (!line || divider(line)) continue;
    const through = (start, end) => text.slice(lines[start].index, lines[end].index + lines[end][0].length).trim();
    if (!/[|\t]/.test(line)) {
      header = null;
      const name = key(line);
      if (labels.has(name) && next && !labels.has(key(next)) && !/[|\t:=]/.test(next) && !next.match(pattern)) {
        put(name, next, through(n, n + 1));
      } else {
        for (const part of line.split(/\s*[;•]\s*/)) labelled(part, pattern, put);
      }
      continue;
    }

    const row = slots(line), names = row.map(key);
    if (next && divider(next)) {
      header = formHead(names) ? null : names;
    } else if (header && header.length === row.length) {
      // The header and value aren't adjacent in Markdown. Quoting through the
      // whole table would also save the other columns and all earlier records.
      row.forEach((value, i) => put(header[i], value, value));
    } else if (names.length % 2 === 0 && names.every((name, i) => labels.has(name) === (i % 2 === 0))) {
      for (const [quote, label, value] of line.matchAll(/([^|\t]+)[|\t]([^|\t]*)/g)) {
        put(key(label), value.trim(), quote.trim());
      }
      header = null;
    } else if (!row.some((s) => /[:=]/.test(s)) && names.filter((k) => labels.has(k)).length >= 2) {
      header = names;
    } else {
      for (const cell of row) labelled(cell, pattern, put);
    }
  }
}

function localCells(passages, fields) {
  const names = fields.map(key), cells = fields.map(() => null), scores = fields.map(() => -1);
  const labels = known(names);
  const choices = [...labels].sort((a, b) => b.length - a.length).map(literal);
  const pattern = new RegExp('(?<!\\S)(?:' + choices.join('|') + ')(?=$|[\\s:：=·–—]|(?<=#))', 'giu');
  const targets = new Map();
  names.forEach((name, i) => {
    const group = family.get(name) || name;
    for (const label of labels) {
      const kind = family.get(label) || label;
      // A balance after part payment is a fallback, never a replacement for an invoice total.
      if (kind !== group && !(group === 'total' && kind === 'amount due')) continue;
      if (!targets.has(label)) targets.set(label, []);
      targets.get(label).push({ i, group, score: kind !== group ? 0 : label === name ? 2 : 1 });
    }
  });
  for (const { text, where, rows } of passages) {
    const put = (name, value, quote) => {
      if (!targets.has(name) || !/[\p{L}\p{N}]/u.test(value) || value.length > 220 || quote.length > 500 || key(value) === name) return;
      if (secretColumn(name) || secretText(quote) || secretText(value)) return;
      if (name === 'notice' && !duration.test(value)) return;
      if (name === 'invoice' && !/^\S*\d\S*$/.test(value)) return;
      const kind = family.get(name);
      if (amount.test(kind) || when.test(kind)) value = value.replace(/(?<=\d)\.(?:\s.*)?$/, '');
      if (kind === 'notice period' && duration.test(value)) value = value.replace(/\.$/, '');
      for (const { i, group, score } of targets.get(name)) {
        if (!plausible(group, value) || (!score && scores[i] > 0)) continue;
        const old = cells[i];
        if (score > scores[i]) cells[i] = { value, quote, where };
        if (old && !!scores[i] === !!score && (old.conflict || old.value.toLowerCase() !== value.toLowerCase())) cells[i].conflict = true;
        scores[i] = Math.max(score, scores[i]);
      }
    };
    if (!rows) scan(text, labels, pattern, put);
    else for (const row of rows) {
      // Never reinterpret pipes, colons or field names inside a spreadsheet value.
      if (!text.includes(row.text)) continue;
      for (const { name, value, quote, inline } of row.cells) {
        if (name) put(name, value, quote);
        else if (inline) labelled(quote, pattern, put);
      }
    }
  }
  return cells;
}

module.exports = { localCells, tableLines, textTables };
