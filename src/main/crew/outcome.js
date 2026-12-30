'use strict';
// What a job brought, made ready to be looked at: rows with the best of them marked, files with their old names, the boxes
// of a form, a letter. Everything in it is known for certain, from what was done and not from what was said about it.
const fs = require('fs');
const path = require('path');
const { amount } = require('../web/result');

const ROWS = 60, FILES = 80;
const WRITES = /^(?:please )?(?:write|draft|compose|translate|rewrite|reword|proofread|shorten)\b|\b(?:letter|e-?mail|note|poem|story|speech|message|essay|invitation|toast|article|post) (?:to|for|about|of|that|saying)\b/i;
const CHEAP = /\b(?:price|cost|total|fare|rent|fee|per (?:night|month|year)|monthly|amount)\b/i;
const GOOD = /\b(?:rating|score|stars|reviews? score)\b/i;

/**
 * The row that stands out, when a column makes that plain: the lowest price, or else the best rating.
 * @returns { row, col, word, shares: how long a bar for each row is, up to 1 } or null, also when two are the same
 */
function best({ head = [], rows }) {
  if (rows.length < 2) return null;
  for (const [re, low, word] of [[CHEAP, true, 'Lowest'], [GOOD, false, 'Best rated']]) {
    const col = head.findIndex((h) => re.test(h));
    if (col < 0) continue;
    const values = rows.map((r) => amount(r.cells[col]));
    if (values.some(Number.isNaN)) continue;
    // Two currencies can't be compared by their figures.
    if (new Set(rows.map((r) => /[$€£¥₹]|\b(?:usd|eur|gbp|chf|sek|nok|dkk)\b/i.exec(r.cells[col])?.[0].toLowerCase() || '')).size > 1) continue;
    const top = low ? Math.min(...values) : Math.max(...values), at = values.indexOf(top);
    if (values.filter((v) => v === top).length === 1) return { row: at, col, word, shares: values.map((v) => Math.round((v / Math.max(...values, 1e-9)) * 100) / 100) };
  }
  return null;
}

const cellsOf = (line) => line.trim().replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
/** The first table in a text and the text without it, so that it can be shown like one of the web hand's. */
function lift(md) {
  const lines = String(md || '').split('\n'), from = lines.findIndex((l, i) => /^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]*-{2,}[\s:|-]*$/.test(lines[i + 1] || ''));
  if (from < 0) return { table: null, rest: md };
  let to = from + 2;
  while (to < lines.length && /^\s*\|.*\|\s*$/.test(lines[to])) to++;
  const head = cellsOf(lines[from]).map((c) => c.replace(/\*\*/g, ''));
  const rows = lines.slice(from + 2, to).map((l) => {
    let href = '';
    const cells = cellsOf(l).slice(0, head.length).map((c) => c.replace(/\*\*/g, '').replace(/\[([^\]]*)\]\((https?:[^)\s]+)\)/g, (_, words, url) => ((href ||= url), words)));
    while (cells.length < head.length) cells.push('');
    return { cells, href };
  });
  // A column that held nothing but the link says it twice.
  const link = head.findIndex((h, n) => /^(?:link|url|website|source)$/i.test(h) && rows.every((r) => r.href || !r.cells[n]));
  if (link > 0) {
    head.splice(link, 1);
    rows.forEach((r) => r.cells.splice(link, 1));
  }
  return rows.length ? { table: { head, rows }, rest: [...lines.slice(0, from), ...lines.slice(to)].join('\n').trim() } : { table: null, rest: md };
}

const HOW = { rename: 'Renamed', move: 'Moved', copy: 'Copied', text: 'Made', zip: 'Zipped', bin: 'In the Recycle Bin', folder: 'New folder' };
/** What was done to files, one line for each that has arrived where it should. @param steps of the journal, see ../undo/journal.js */
function filesOf(steps, there = fs.existsSync) {
  const all = [];
  for (const s of steps) {
    if (s.failed || s.undone || !['move', 'made', 'bin', 'folder'].includes(s.op)) continue;
    const how = s.op === 'move' || s.op === 'made' ? s.how : s.op, file = s.op === 'bin' ? '' : s.to;
    if (file && !there(file)) continue;
    const name = path.basename(s.to || s.from);
    all.push({ name, was: how === 'rename' ? path.basename(s.from) : '', folder: s.op === 'bin' ? '' : path.basename(path.dirname(s.to)), how: HOW[how] || 'Changed', file });
  }
  return all;
}

const documentsOf = (steps) => [...new Map(steps.filter((s) => s.op === 'office' && !s.failed && !s.undone).map((s) => [s.doc || s.title, { name: s.title, app: s.app, file: /^(?:[a-z]:\\|\\\\|\/)/i.test(s.doc || '') ? s.doc : '' }])).values()];

// The heading may also be written bold or as a plain word with a colon, without '#'.
const SOURCES = /^(?:#+\s*(?:sources?|references|links|where (?:this|it) (?:is|comes) from)\b[^a-z]*|\*\*sources?:?\*\*:?|sources?:)$/i;
// A line that is only an address counts as a source too, with the host as its title.
const BARE = /^(?:\d+[.)])?\W*(https?:\/\/[^\s<>]+?)[>.,;)]*$/;
const host = (url) => url.replace(/^https?:\/\/(?:www\.)?/, '').split(/[/:?#]/)[0];
/** The list of sources at the end of a report, taken out of its text and put together with those that are known. @returns { text, sources } */
function apart(text, known = []) {
  const lines = String(text || '').split('\n'), from = lines.findIndex((l) => SOURCES.test(l.trim())), all = new Map(known.map((s) => [s.url, { ...s }]));
  let rest = String(text || '');
  if (from >= 0) {
    let to = from + 1;
    while (to < lines.length && !/^#/.test(lines[to].trim())) to++;
    const own = lines.slice(from + 1, to).filter((l) => l.trim()), read = own.map((l) => ({ m: /\[([^\]]*)\]\((https?:[^)\s]+)\)/.exec(l) || (BARE.test(l.trim()) ? [l, '', BARE.exec(l.trim())[1]] : null), date: /\b((?:(?:\d{1,2} )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? (?:\d{1,2}, )?)?(?:19|20)\d\d(?:-\d\d(?:-\d\d)?)?)\b(?![^([]*\]\()/i.exec(l.replace(/\[[^\]]*\]\([^)]*\)|https?:\/\/\S+/g, ''))?.[1] || '' }));
    if (own.length && read.every((r) => r.m)) {
      for (const { m, date } of read) all.set(m[2], { title: m[1] || host(m[2]), ...all.get(m[2]), ...(m[1] && !/^https?:/.test(m[1]) ? { title: m[1] } : {}), url: m[2], ...(date ? { date } : {}) });
      rest = [...lines.slice(0, from), ...lines.slice(to)].join('\n').trim();
    }
  }
  return { text: rest, sources: [...all.values()] };
}

/**
 * @param job { title, text, kind, line, result, sources }  @param web what the web hand kept of it, see ../parts/web.js
 * @param steps of the journal  @param filled { name, value } of fields
 * @returns { type: 'made' (with made: { name: the program, version, score, facts, picture }) | 'table' | 'report' | 'files' | 'form' | 'letter' | 'words', table, best, rows, text, files, count, folders, documents, fields, sources }
 */
function outcome({ job, web = null, steps = [], filled = [], there }) {
  const out = { type: 'words', text: '', table: null, best: null, rows: 0, files: [], count: 0, folders: [], documents: documentsOf(steps), fields: filled, sources: [] };
  if (job.data?.tool) return madeOf(job, out, there);
  let text = web ? web.result : job.result && job.result !== job.line ? job.result : '', table = web?.table || null;
  const given = apart(text, web?.sources || job.sources || []), report = (given.text.match(/^#{1,4}\s+\S/gm) || []).length > 1 && !WRITES.test(job.text);
  text = given.text;
  out.sources = given.sources.slice(0, 12);
  if (!table) ({ table, rest: text } = lift(text));
  if (report) text = given.text; // its tables stand where they belong
  out.text = String(text || '').slice(0, 12000);
  if (table?.rows.length) {
    out.rows = table.rows.length;
    out.table = { head: table.head, rows: table.rows.slice(0, ROWS) };
    out.best = best(out.table);
    out.type = 'table';
  }
  if (report) out.type = 'report';
  const files = filesOf(steps, there);
  if (files.length) {
    out.count = files.filter((f) => f.how !== HOW.folder).length;
    out.folders = [...new Set(files.filter((f) => f.folder).map((f) => f.folder))].slice(0, 6);
    out.files = files.slice(0, FILES);
    if (!table && !report) out.type = 'files';
  } else if (filled.length === 1 && !table && !out.text && /\n/.test(filled[0].value)) {
    Object.assign(out, { type: 'letter', text: filled[0].value, fields: [] }); // a page of writing is no form
  } else if (filled.length && !table && !report) Object.assign(out, { type: 'form', fields: filled.map((f) => ({ ...f, value: cut(String(f.value), 300) })) });
  else if (job.kind === 'think' && !table && !report && WRITES.test(job.text)) out.type = 'letter';
  return out;
}

/** What a tool has made: its picture, its files with what each is, what was measured, and how good it came out. */
function madeOf({ data }, out, there = fs.existsSync) {
  const files = (data.things || []).filter((t) => there(t.path)).map((t) => ({ name: path.basename(t.path), was: '', folder: path.basename(path.dirname(t.path)), how: t.what || 'Made', file: t.path }));
  return { ...out, type: 'made', files, count: files.length, folders: [...new Set(files.map((f) => f.folder))].slice(0, 6), documents: [],
    made: { tool: data.tool, name: data.name || data.tool, title: data.title || '', version: data.version || 1, score: data.score ?? null, picture: data.picture || '', facts: Object.entries(data.facts || {}).slice(0, 8).map(([name, value]) => ({ name: String(name).slice(0, 40), value: cut(String(value), 60) })) } };
}

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** The heart of it in a few lines, for the card on the bar. @returns [{ text, more, best }] */
function gist({ type, table, best: top, files, count, folders, fields, text, documents, made }, one = true) {
  if (type === 'made') {
    const facts = made.facts.slice(0, 2).map((f) => `${f.value} ${f.name}`).join(', '), about = [made.name, made.version > 1 && `version ${made.version}`, made.score !== null && `${made.score}/10`].filter(Boolean).join(' · ');
    return one ? [...files.slice(0, 2).map((f) => ({ text: cut(f.name, 40), more: cut(f.how, 30) })), { text: cut(facts || about, 60), more: facts ? cut(about, 30) : '' }].slice(0, 3) : [{ text: cut(files[0]?.name || made.title, 40), more: cut(about, 30) }];
  }
  if (type === 'table') {
    const order = table.rows.map((r, i) => ({ r, i })).sort((a, b) => (b.i === top?.row) - (a.i === top?.row) || a.i - b.i);
    const col = top?.col ?? table.head.findIndex((h, n) => n && (CHEAP.test(h) || GOOD.test(h)));
    return order.slice(0, 3).map(({ r, i }) => ({ text: cut(r.cells[0] || '', 44), more: cut(r.cells[col > 0 ? col : 1] || '', 22), ...(i === top?.row ? { best: top.word } : {}) }));
  }
  if (type === 'files' && !one && count > 1) {
    const how = new Set(files.map((f) => f.how).filter((x) => x !== HOW.folder));
    return [{ text: `${count} files ${how.size === 1 && !how.has(HOW.bin) ? [...how][0].toLowerCase() : how.size === 1 ? 'in the Recycle Bin' : 'changed'}`, more: cut(folders[0] || '', 26) }];
  }
  if (type === 'files') return [...files.slice(0, count > 3 ? 2 : 3).map((f) => ({ text: cut(f.name, 40), more: cut(f.was || f.folder || f.how, 26) })), ...(count > 3 ? [{ text: `and ${files.length > 2 ? count - 2 : count} more`, more: '' }] : [])];
  if (type === 'form') return fields.slice(0, 3).map((f) => ({ text: cut(f.name, 26), more: cut(f.value, 34) }));
  if (type === 'report') {
    const point = (l) => cut(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+|[*_`]/g, '').replace(/\s*\(?\[([^\]]*)\]\([^)]*\)\)?/g, (_, w) => (/\.\w{2,}$|^link$/.test(w) ? '' : ` ${w}`)).trim(), 90), points = text.split('\n').filter((l) => /^\s*(?:[-*•]|\d+[.)])\s+\S/.test(l));
    if (points.length) return points.slice(0, 2).map((l) => ({ text: point(l), more: '' }));
  }
  if (documents.length) return documents.slice(0, 2).map((d) => ({ text: cut(d.name, 44), more: '' }));
  const first = text.split('\n').map((l) => l.replace(/^[#>\s-]+|[*_`]/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').trim()).filter((l, i) => l && !(!i && type === 'letter' && /^(?:dear|hi|hello|hey)\b.{0,40}[,:!]$/i.test(l)));
  return first.slice(0, 2).map((l) => ({ text: cut(l, 90), more: '' }));
}

module.exports = { outcome, gist, best, lift, apart };
