'use strict';
// What background jobs found out, as a well-set document: the same pages and styles as those of the maker for documents, without
// asking a model for them. What it cannot set as it stands is left to the plain way in ../../office/paper.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build } = require('./build');
const { word } = require('./word');
const { print, can } = require('./print');

const line = (s) => String(s || '').replace(/\s*\n\s*/g, ' ').trim(), same = (a, b) => line(a).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '') === line(b).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const cell = (s) => line(s).replace(/[[\]|]/g, ' ').trim();
/** A text without its first heading, when that only says the title once more. */
function untitled(text, title) {
  const m = /^\s*#{1,6} +(.+?)\s*#*\s*(?:\n|$)/.exec(String(text || ''));
  return m && same(m[1].replace(/[*_`]/g, ''), title) ? text.slice(m[0].length).replace(/^\s*\n/, '') : text;
}

/** @param p { title, lead, text: Markdown, sources: [{ url, title, date }], at, us }  @returns what ./build.js makes of it, or null */
function set({ title, lead = '', text = '', sources = [], at = Date.now(), us = false }) {
  const body = untitled(text, title).trim(), top = Math.min(6, ...[...body.matchAll(/^(#{1,6}) /gm)].map((m) => m[1].length));
  if (/^==|^```|^\s*!\[|\[\[/m.test(body)) return null; // signs that mean something else here
  const source = [
    'type: report', 'theme: harbour', `title: ${line(title)}`, `date: ${new Date(at).toLocaleDateString(us ? 'en-US' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`, ...(line(lead) && !same(lead, body) ? [`lead: ${line(lead)}`] : []), '',
    body.replace(/^(#{1,6}) /gm, (_, h) => `${'#'.repeat(Math.min(3, Math.max(2, h.length - top + 2)))} `), '',
    ...(sources.length ? ['== sources', ...sources.map((s) => `- [${cell(s.title || s.url)}](${s.url})${s.date ? `, ${cell(s.date)}` : ''}`)] : []),
  ].join('\n');
  const { doc, bad } = build(source, { request: '', us });
  return bad.length ? null : doc;
}

/** @param as 'docx' or 'pdf'  @returns the file as a Buffer, or null where the plain way has to do */
async function report(p, as) {
  const doc = set(p);
  if (!doc) return null;
  if (as === 'docx') return word(doc);
  if (!can()) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-report-')), to = path.join(dir, 'report.pdf');
  try { await print(doc, to); return fs.readFileSync(to); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { report, set, untitled };
