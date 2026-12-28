'use strict';
// The door of Documents looks at what came in and says what it is: two versions of one text, one long text, several
// invoices or contracts, or a form. All of it on this PC, with the readers that the tools have anyway. What it
// finds is an offer. The choice stays with the person, so a wrong guess costs one press.
const path = require('node:path');
const fs = require('node:fs/promises');
const { constants } = require('node:fs');
const { safeStat } = require('../evidence/local');
const { kindOf } = require('../library/extract');

const PICTURES = ['png', 'jpg', 'jpeg', 'webp', 'tif', 'tiff', 'bmp'], SHEETS = ['xlsx', 'xlsm', 'csv', 'tsv'];
/** What each tool can open: the kinds of file, and how many at a time. */
const TOOLS = {
  changes: { kinds: ['pdf', 'docx', 'rtf', 'txt', 'md', 'markdown', 'xlsx', 'csv', 'tsv', ...PICTURES], least: 1, most: 2 },
  manuscript: { kinds: ['docx', 'txt'], least: 1, most: 1 },
  comments: { kinds: ['docx', 'pdf'], least: 1, most: 1 },
  doctor: { kinds: ['xlsx', 'xlsm', 'csv', 'tsv'], least: 1, most: 1 },
  evidence: { kinds: ['pdf', 'docx', 'docm', 'rtf', 'xlsx', 'xlsm', 'pptx', 'pptm', 'md', 'markdown', 'csv', 'tsv', 'txt'], least: 1, most: 60 },
  pdf: { kinds: ['pdf'], least: 1, most: 1 },
  paperwork: { kinds: ['pdf', 'png', 'jpg', 'jpeg', 'webp'], least: 1, most: 1 },
};
const KINDS = [...new Set(Object.values(TOOLS).flatMap((t) => t.kinds))];
const MOST = 60, DEEP = 8; // more than these are told apart by their names
const LONG = 2500; // words; from about ten pages on it is worth a map

const PRESETS = {
  invoices: { name: 'Invoices', fields: ['Vendor', 'Invoice number', 'Due date', 'Total'] },
  contracts: { name: 'Contracts', fields: ['Vendor', 'Notice period', 'Fee', 'End date'] },
  offers: { name: 'Job offers', fields: ['Company', 'Role', 'Salary', 'Start date'] },
};
const FIELDS = [...new Set(Object.values(PRESETS).flatMap((p) => p.fields))];
const words = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) || [];
const plain = (name) => path.parse(name).name.toLowerCase();
/** "Lease v2 (final) 2026-03-01" and "Lease_v1" are both "lease". */
const stem = (name) => plain(name).replace(/\(\d+\)|\b(?:19|20)\d\d[-._ ]?\d\d[-._ ]?\d\d\b/g, ' ').replace(/[_\-.–—()[\]]+/g, ' ')
  .replace(/\b(?:v|ver|version|rev|revision|draft|r)\s*\d*\b|\b(?:final|copy|old|new|older|newer|original|signed|reviewed|marked|edited|changes?|updated?|latest|clean|before|after|first|second|\d{1,2})\b/g, ' ').replace(/\s+/g, ' ').trim();

const NAMED = {
  invoices: /\b(?:invoices?|receipts?|bills?|quotes?|quotations?|estimates?|statements?|inv)\b/i,
  offers: /\b(?:job offers?|offer letters?|employment offers?|offers?)\b/i,
  contracts: /\b(?:contracts?|agreements?|leases?|tenanc(?:y|ies)|nda|terms|policy)\b/i,
  form: /\b(?:forms?|application|applications?|registration|questionnaire|enrol?lment|intake|claim)\b/i,
};
/** What one document is, by its name, its first lines and what the reader of tables found in it. */
function sort(doc) {
  const name = stem(doc.name) + ' ' + plain(doc.name).replace(/[_\-.]+/g, ' '), start = doc.text.slice(0, 1600), has = (...f) => f.filter((x) => doc.cells?.[FIELDS.indexOf(x)]).length;
  const blanks = (doc.text.match(/_{4,}|\.{12,}|[☐□❏]|\[ {1,3}\]/g) || []).length;
  if (PICTURES.includes(doc.kind)) return 'scan';
  if (doc.kind === 'pdf' && (doc.boxes || blanks >= 3 || (NAMED.form.test(name) && blanks))) return 'form';
  if (SHEETS.includes(doc.kind)) return 'sheet';
  const score = {
    invoices: 2 * NAMED.invoices.test(name) + 2 * /\b(?:invoice|receipt|bill to|amount due|quotation)\b/i.test(start) + has('Invoice number', 'Total', 'Due date'),
    offers: 2 * NAMED.offers.test(name) + 2 * /\b(?:offer of employment|job offer|pleased to offer)\b/i.test(start) + has('Salary', 'Role'),
    contracts: 2 * NAMED.contracts.test(name) + 2 * /\b(?:agreement|contract|lease|hereby|the parties)\b/i.test(start) + has('Notice period', 'End date'),
  };
  const [best, points] = Object.entries(score).sort((a, b) => b[1] - a[1])[0];
  return points >= 2 && doc.count < LONG * 4 ? best : 'text';
}
/** How much of two texts is the same, from 0 to 1, by runs of three words. */
function alike(a, b) {
  const runs = (list) => new Set(list.slice(0, 20000).map((_, i) => list.slice(i, i + 3).join(' ')).slice(0, -2));
  const x = runs(words(a)), y = runs(words(b));
  if (x.size < 6 || y.size < 6) return 0;
  let hit = 0;
  for (const s of x) if (y.has(s)) hit++;
  return hit / Math.max(1, Math.min(x.size, y.size)) * Math.min(1, Math.min(x.size, y.size) / Math.max(x.size, y.size) * 1.6);
}

const fits = (tool, docs) => docs.length >= TOOLS[tool].least && docs.length <= TOOLS[tool].most && docs.every((d) => TOOLS[tool].kinds.includes(d.kind));
const listOf = (n, one, many) => (n < 13 ? ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] : String(n)) + ' ' + (n === 1 ? one : many);
const round = (n) => (n < 200 ? n : n < 2000 ? Math.round(n / 50) * 50 : Math.round(n / 100) * 100).toLocaleString('en-US');

/**
 * @param docs [{ name, kind, text, count: words, cells, boxes }] as read() gives them
 * @returns { title, text, best: { tool, act, preset }, others: [{ tool, act, preset }] }
 */
function understand(docs) {
  const sorts = docs.map(sort), all = (kind) => sorts.every((s) => s === kind), n = docs.length, [a, b] = docs;
  const offer = (tool, preset) => ({ tool, ...(preset && { preset }), act: {
    changes: n === 2 ? 'Compare the two' : 'Compare with another version', manuscript: 'Read it and see what I notice', comments: 'Go through its comments', doctor: 'Check it for mistakes',
    evidence: n === 1 ? 'Take the figures into a table' : 'Put them into one table', pdf: 'Sign it, black something out or change it', paperwork: 'Fill it in' }[tool] });
  const most = Object.entries(sorts.reduce((o, s) => ({ ...o, [s]: (o[s] || 0) + 1 }), {})).filter(([k]) => PRESETS[k]).sort((x, y) => y[1] - x[1])[0]?.[0];
  let best, title, text;
  if (n === 2 && fits('changes', docs)) {
    const same = alike(a.text, b.text), names = stem(a.name) && stem(a.name) === stem(b.name), numbered = most && a.cells?.some((c, i) => c && b.cells?.[i] && c.value !== b.cells[i].value && FIELDS[i] === 'Invoice number');
    if (!numbered && (same > 0.45 || (names && (same > 0.2 || !a.text || !b.text || SHEETS.includes(a.kind))))) {
      best = offer('changes');
      title = 'Two versions of one ' + (all('sheet') ? 'table' : 'text');
      text = same > 0.45 ? 'About ' + Math.min(99, Math.round(same * 100)) + ' percent is the same in both. I can show you what changed.' : 'They have the same name. I can show you what changed.';
    }
  }
  if (!best && n === 1 && fits('paperwork', docs) && ['form', 'scan'].includes(sorts[0])) {
    best = offer('paperwork');
    title = sorts[0] === 'form' ? 'A form to fill in' : 'A scan or a photo';
    text = sorts[0] === 'form' ? 'I can put in what I know about you. You look at every answer first.' : 'If it is a form, I can put in what I know about you.';
  }
  if (!best && n === 1 && fits('manuscript', docs) && a.count >= 400 && !PRESETS[sorts[0]] || (!best && n === 1 && fits('manuscript', docs) && a.count >= LONG)) {
    best = offer('manuscript');
    title = a.count >= LONG ? 'One long text' : 'One text';
    text = 'About ' + round(a.count) + ' words. I can find mistakes and places that disagree, on this PC and for free.';
  }
  if (!best && n === 1 && fits('doctor', docs) && !PRESETS[sorts[0]]) {
    best = offer('doctor');
    title = 'A spreadsheet';
    text = 'I can look for slips in the formulas, the sums and the entries, on this PC and for free.';
  }
  if (!best && most && fits('evidence', docs) && (n > 1 || sorts[0] !== 'text')) {
    const thing = { invoices: ['invoice or receipt', 'invoices or receipts'], contracts: ['contract', 'contracts'], offers: ['job offer', 'job offers'] }[most];
    best = offer('evidence', most);
    title = sorts.filter((s) => s === most).length === n ? listOf(n, ...thing) : listOf(n, 'document', 'documents');
    text = 'I can put ' + PRESETS[most].fields.slice(0, 3).map((f) => f.toLowerCase()).join(', ') + ' and ' + PRESETS[most].fields[3].toLowerCase() + (n === 1 ? ' into a table.' : ' side by side.');
  }
  if (!best) {
    const tool = n === 1 && a.kind !== 'pdf' && fits('manuscript', docs) ? 'manuscript' : n <= 2 && fits('changes', docs) ? 'changes' : fits('evidence', docs) ? 'evidence' : Object.keys(TOOLS).find((t) => fits(t, docs));
    if (!tool) return null;
    best = offer(tool);
    title = listOf(n, 'document', 'documents');
    text = tool === 'evidence' ? 'I can put dates, names and amounts out of them side by side.' : n === 2 ? 'I can show you where they differ.' : a.count ? 'About ' + round(a.count) + ' words. What would you like to do with it?' : 'What would you like to do with it?';
  }
  const others = ['pdf', 'changes', 'evidence', 'manuscript', 'comments', 'doctor', 'paperwork'].filter((t) => t !== best.tool && fits(t, docs)).map((t) => offer(t, t === 'evidence' ? most : undefined));
  return { title, text, best, others };
}

/** Whether a PDF has boxes to type into. Only looked for in the file as it is; packed ones show by their lines of blanks. */
async function boxes(file, size) {
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0) | (constants.O_NONBLOCK || 0));
  try {
    const step = 1 << 20, buf = Buffer.alloc(step + 16);
    for (let at = 0; at < Math.min(size, 24 * step); at += step) {
      const { bytesRead } = await handle.read(buf, 0, buf.length, at);
      const part = buf.subarray(0, bytesRead);
      if (part.includes('/AcroForm') || part.includes('/FT/Tx') || part.includes('/FT /Tx')) return true;
      if (bytesRead < step) break;
    }
    return false;
  } finally { await handle.close(); }
}

/** @param reader of ../evidence/reader.js  @returns [{ file, name, kind, size, time, text, count, cells, boxes, trouble }] */
async function read(files, { signal, reader }) {
  const docs = [];
  for (const [i, file] of files.entries()) {
    signal.throwIfAborted();
    const kind = kindOf(file), stat = await safeStat(file, signal);
    const doc = { file, name: path.basename(file), kind, size: Number(stat.size), time: Number(stat.mtimeMs), text: '', count: 0 };
    if (!doc.size) throw Error('“' + doc.name + '” is empty.');
    docs.push(doc);
    if (files.length > DEEP && i >= DEEP || PICTURES.includes(kind) || !TOOLS.evidence.kinds.includes(kind)) continue;
    if (kind === 'pdf') doc.boxes = await boxes(file, doc.size).catch(() => false);
    try {
      const { passages, cells } = await reader(file, FIELDS, { signal });
      doc.text = passages.map((p) => p.text).join('\n');
      doc.count = words(doc.text).length;
      doc.cells = cells;
    } catch (e) {
      signal.throwIfAborted();
      doc.trouble = e.message; // it may be a scan, or too long for a table; its name still says something
    }
  }
  return docs;
}
module.exports = { understand, read, alike, stem, sort, TOOLS, KINDS, PRESETS, MOST };
