'use strict';
// What a job brought, as a file in Documents\Bob: a Word document, an Excel workbook, a PDF, or plain text and rows.
// Never over a file that is there already.
const { late } = require('../late');
const { saveNew } = require('../save-once');
const path = require('path');
const { docx, xlsx, figures } = require('../office/paper');
const { report } = late(() => require('../craft/document/report'));
const { csv, plain } = require('../web/result');
const { toRich } = require('../markup');
const { shown } = require('../office/figures');

const KINDS = ['docx', 'xlsx', 'pdf', 'csv', 'txt'];
const NAMES = { docx: 'a Word document', xlsx: 'an Excel workbook', pdf: 'a PDF', csv: 'a table', txt: 'a text file' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const nameOf = (title) => String(title).replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80).replace(/[. ]+$/, '').replace(/^(?:con|prn|aux|nul|com\d|lpt\d)(?= *(?:\.|$))/i, '$& from Bob') || 'Result from Bob';

/** @param p { title, line, text, table, sources }: what there is of a result @returns Markdown with the table in it, for a page of writing */
function whole({ text = '', table = null }) {
  if (!table || /^\s*\|.*\|\s*$/m.test(text)) return text; // a report has its tables in place
  const cell = (s) => String(s ?? '').replace(/\|/g, '/').replace(/\s+/g, ' '), head = table.head.some(Boolean) ? table.head : table.head.map((_, n) => (n ? '' : 'Name'));
  const rows = table.rows.map((r) => `| ${r.cells.map((c, n) => (!n && r.href ? `[${cell(c).replace(/[[\]]/g, '') || r.href}](${r.href})` : cell(c))).join(' | ')} |`);
  return [`| ${head.map(cell).join(' | ')} |\n|${head.map(() => '---|').join('')}\n${rows.join('\n')}`, text].filter(Boolean).join('\n\n');
}

/** Paper is Letter in some countries and A4 in the others. */
function a4() {
  const { app } = require('electron');
  return !/^(?:US|CA|MX|PH)$/.test(app?.getLocaleCountryCode?.() || 'US');
}

/** Figures stand on the right in a table, so that they can be compared. */
function lined(html) {
  return html.replace(/<table[\s\S]*?<\/table>/g, (table) => {
    const rows = table.match(/<tr>[\s\S]*?<\/tr>/g) || [], cells = rows.map((r) => r.match(/<t[hd][\s\S]*?<\/t[hd]>/g) || []), words = (c = '') => c.replace(/<[^>]+>/g, '').replace(/&[^;]+;/g, ' ');
    const right = (cells[0] || []).map((_, n) => n > 0 && figures(cells.slice(/^<th/.test(cells[0][0]) ? 1 : 0).map((r) => words(r[n]))));
    return rows.reduce((all, row, i) => all.replace(row, () => `<tr>${cells[i].map((c, n) => (right[n] ? c.replace(/^<(t[hd])[^>]*>/, '<$1 style="padding:4px 8px;text-align:right">') : c)).join('')}</tr>`), table);
  });
}
/** Only addresses of the web are kept: a page may have put anything behind its links. */
const outside = (url) => (/^https?:\/\/\S+$/i.test(url || '') && URL.canParse(url) ? url : '');
const hostOf = (s) => { const host = URL.canParse(s.url) ? new URL(s.url).host.replace(/^www\./, '') : ''; return host && !(s.title || s.url).includes(host) ? host : ''; };

/** For a page that is printed. Nothing in it can run. */
function page({ title, line = '', sources = [], pictures = [], ...rest }, at = Date.now()) {
  const css = 'figure{margin:12pt 0;text-align:center;break-inside:avoid}figure img{max-width:100%;max-height:310pt}figcaption{color:#6b7280;font-style:italic;font-size:9.5pt;margin-top:4pt}body{font:11pt/1.5 "Segoe UI",Calibri,system-ui,sans-serif;color:#1f2937;margin:0}h1{font-size:22pt;line-height:1.2;margin:0 0 4pt}h2{font-size:14pt;margin:18pt 0 6pt}h3{font-size:12pt;margin:14pt 0 4pt}h1,h2,h3{break-after:avoid}p{margin:0 0 8pt}.when{color:#6b7280;font-size:9.5pt;margin-bottom:14pt}.lead{font-size:12.5pt}a{color:#0b5cad}li{margin-bottom:3pt}table{width:100%;margin:8pt 0 12pt;font-size:10pt;border:0!important}th{background:#f2f4f7}td,th{border:0;border-bottom:1px solid #d7dbe2;vertical-align:top}tr{break-inside:avoid}';
  const day = new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' });
  const from = sources.length ? `<h2>Sources</h2><ol>${sources.map((s) => `<li><a href="${esc(s.url)}">${esc(s.title || s.url)}</a>${[hostOf(s), s.date].filter(Boolean).map((t) => `, ${esc(t)}`).join('')}</li>`).join('')}</ol>` : '';
  // As in Word: behind the first paragraph, unless they said where.
  const drawn = shown(pictures), of = (at) => drawn.filter((d) => at.includes(d.at)).map((d) => d.html).join(''), body = lined(toRich(whole(rest)).html), first = body.indexOf('</p>') + 4, text = first > 3 ? `${body.slice(0, first)}${of([''])}${body.slice(first)}` : `${of([''])}${body}`;
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(title)}</title><style>${css}</style><h1>${esc(title)}</h1><p class="when">${day}</p>${line ? `<p class="lead">${esc(line)}</p>` : ''}${of(['top'])}${text}${of(['end'])}${from}</html>`;
}

/** Printed by Electron itself, in a window that nobody sees. */
async function print(html) {
  const { BrowserWindow } = require('electron'), win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, partition: 'paper' } });
  try {
    await win.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(html).toString('base64')}`);
    return await win.webContents.printToPDF({ pageSize: a4() ? 'A4' : 'Letter', printBackground: true, margins: { top: 0.8, bottom: 0.8, left: 0.9, right: 0.9 } });
  } finally {
    win.destroy();
  }
}

/** The kind of file that fits best: rows go to Excel, writing goes to Word. */
const fitting = ({ type = '', table = null }) => (table && type !== 'report' ? 'xlsx' : 'docx');

async function made(p, as) {
  const { title, line = '', at } = p, sources = (p.sources || []).filter((s) => outside(s.url));
  const table = p.table?.rows.length ? { ...p.table, rows: p.table.rows.map((r) => ({ ...r, href: outside(r.href) })) } : null, text = p.text || (table ? '' : p.result || '');
  if (as === 'xlsx' || as === 'csv') {
    if (!table) throw new Error('There is no table in that.');
    return as === 'csv' ? csv(table) : xlsx({ title, table, sources, at });
  }
  const body = whole({ text, table }), note = sources.length ? `${sources.length} ${sources.length === 1 ? 'source' : 'sources'}` : '';
  // A letter is only itself, without what Bob said about it.
  const { pictures = [] } = p;
  // Set like the papers that he makes; the plain way is for letters, for pictures and for what could not be set.
  if (p.type !== 'letter' && !pictures.length && (as === 'docx' || (as === 'pdf' && !p.print))) {
    const fine = await report({ title, lead: line, text: body, sources, at, us: !a4() }, as).catch((e) => void console.error('Paper:', e.message));
    if (fine) return fine;
  }
  if (as === 'docx') return p.type === 'letter' ? docx({ text: body, bare: true, title, a4: a4(), at, pictures }) : docx({ title, lead: line, text: body, sources, note, a4: a4(), at, pictures });
  if (as === 'pdf') return (p.print || print)(page(p.type === 'letter' ? { title, text: body, pictures } : { title, line, text: body, sources, pictures }));
  return `${[line && line !== body && line, plain(body)].filter(Boolean).join('\n\n')}\n${sources.length ? `\n${sources.map((s) => s.url).join('\n')}\n` : ''}`;
}

/** @param dir where to  @param as one of KINDS  @returns the path of the new file */
async function save(p, { dir, as }) {
  if (!KINDS.includes(as)) throw new Error('That kind of file I can’t make.');
  const data = await made(p, as), name = nameOf(p.title);
  try {
    return (await saveNew(path.join(dir, `${name}.${as}`), data)).file;
  } catch (e) {
    throw new Error(e.code === 'EPERM' || e.code === 'EACCES' ? 'Windows did not let me write into your Documents folder.' : 'That could not be saved.');
  }
}

/** Opens a file just made. A PC without Word or Excel still has the file. */
async function show(where, open) {
  const problem = await Promise.resolve().then(() => open(where)).catch((e) => e);
  if (problem instanceof Error || (typeof problem === 'string' && problem)) throw new Error(`“${path.basename(where)}” is in Documents, in the folder Bob, but no program here opened it.`);
}

module.exports = { save, show, fitting, page, whole, KINDS, NAMES };
