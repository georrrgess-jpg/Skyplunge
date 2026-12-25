'use strict';
// What a job brought, as a file in Documents\Bob: a Word document, an Excel workbook, a PDF, or plain text and rows.
// Never over a file that is there already.
const fs = require('fs');
const path = require('path');
const { docx, xlsx } = require('../office/paper');
const { csv, plain } = require('../web/result');
const { toRich } = require('../markup');

const KINDS = ['docx', 'xlsx', 'pdf', 'csv', 'txt'];
const NAMES = { docx: 'a Word document', xlsx: 'an Excel workbook', pdf: 'a PDF', csv: 'a table', txt: 'a text file' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nameOf = (title) => String(title).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)$/i, '$& ') || 'Result from Bob';

/** @param p { title, line, text, table, sources }: what there is of a result @returns Markdown with the table in it, for a page of writing */
function whole({ text = '', table = null }) {
  if (!table || /^\s*\|.*\|\s*$/m.test(text)) return text; // a report has its tables in place
  const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' '), head = table.head.some(Boolean) ? table.head : table.head.map((_, n) => (n ? '' : 'Name'));
  const rows = table.rows.map((r) => `| ${r.cells.map((c, n) => (!n && r.href ? `[${cell(c).replace(/[[\]]/g, '') || r.href}](${r.href})` : cell(c))).join(' | ')} |`);
  return [`| ${head.map(cell).join(' | ')} |\n|${head.map(() => '---|').join('')}\n${rows.join('\n')}`, text].filter(Boolean).join('\n\n');
}

/** For a page that is printed. Nothing in it can run. */
function page({ title, line = '', sources = [], ...rest }, at = Date.now()) {
  const css = 'body{font:11pt/1.5 "Segoe UI",Calibri,system-ui,sans-serif;color:#1f2937;margin:0}h1{font-size:22pt;line-height:1.2;margin:0 0 4pt}h2{font-size:14pt;margin:18pt 0 6pt}h3{font-size:12pt;margin:14pt 0 4pt}h1,h2,h3{break-after:avoid}p{margin:0 0 8pt}.when{color:#6b7280;font-size:9.5pt;margin-bottom:14pt}.lead{font-size:12.5pt}a{color:#0b5cad}li{margin-bottom:3pt}table{width:100%;margin:8pt 0 12pt;font-size:10pt;border:0!important}th{background:#f2f4f7}td,th{border:0;border-bottom:1px solid #d7dbe2;vertical-align:top}tr{break-inside:avoid}';
  const day = new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  const from = sources.length ? `<h2>Sources</h2><ol>${sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.title || s.url)}</a>${s.date ? `, ${esc(s.date)}` : ''}</li>`).join('')}</ol>` : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${esc(title)}</title><style>${css}</style><h1>${esc(title)}</h1><p class="when">${day}</p>${line ? `<p class="lead">${esc(line)}</p>` : ''}${toRich(whole(rest)).html}${from}</html>`;
}

/** Printed by Electron itself, in a window that nobody sees. */
async function print(html) {
  const { app, BrowserWindow } = require('electron'), win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, partition: 'paper' } });
  try {
    await win.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html).toString('base64')}`);
    return await win.webContents.printToPDF({ pageSize: /^(?:US|CA|MX|PH)$/.test(app.getLocaleCountryCode?.() || 'US') ? 'Letter' : 'A4', printBackground: true, margins: { top: 0.8, bottom: 0.8, left: 0.9, right: 0.9 } });
  } finally {
    win.destroy();
  }
}

/** The kind of file that fits best: rows go to Excel, writing goes to Word. */
const fitting = ({ type = '', table = null }) => (table && type !== 'report' ? 'xlsx' : 'docx');

async function made(p, as) {
  const { title, line = '', table = null, sources = [] } = p, text = p.text || (table ? '' : p.result || '');
  if (as === 'xlsx' || as === 'csv') {
    if (!table) throw new Error('There is no table in that.');
    return as === 'csv' ? csv(table) : xlsx({ title, table, sources });
  }
  const body = whole({ text, table }), note = sources.length ? `${sources.length} ${sources.length === 1 ? 'source' : 'sources'}` : '';
  // A letter is only itself, without what Bob said about it.
  if (as === 'docx') return p.type === 'letter' ? docx({ text: body, bare: true, title }) : docx({ title, lead: line, text: body, sources, note });
  if (as === 'pdf') return (p.print || print)(page(p.type === 'letter' ? { title, text: body } : { title, line, text: body, sources }));
  return `${[line && line !== body && line, plain(body)].filter(Boolean).join('\n\n')}\n${sources.length ? `\n${sources.map((s) => s.url).join('\n')}\n` : ''}`;
}

/** @param dir where to  @param as one of KINDS  @returns the path of the new file */
async function save(p, { dir, as }) {
  if (!KINDS.includes(as)) throw new Error('That kind of file I can’t make.');
  const data = await made(p, as), name = nameOf(p.title);
  await fs.promises.mkdir(dir, { recursive: true });
  for (let n = 1; ; n++) {
    const where = path.join(dir, `${name}${n > 1 ? ` (${n})` : ''}.${as}`);
    try {
      await fs.promises.writeFile(where, data, { flag: 'wx' });
      return where;
    } catch (e) {
      if (e.code !== 'EEXIST' || n > 200) throw new Error(e.code === 'EPERM' || e.code === 'EACCES' ? 'Windows did not let me write into your Documents folder.' : 'That could not be saved.');
    }
  }
}

module.exports = { save, fitting, page, whole, KINDS, NAMES };
