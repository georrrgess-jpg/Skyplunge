'use strict';
// A table in the browser, Google Sheets or Excel on the web. Its cells are only drawn there, so nothing can be put in from
// outside and nothing read back: the rows are laid in the clipboard, and the user presses Ctrl+V. Nothing is claimed to be done.
const { clear, fits, hashOf } = require('./common');
const { Trouble } = require('../types');
const { fieldsOf } = require('../match');

const SHEETS = [[/^(.*?) - Google (?:Sheets|Tabellen|Hojas de cálculo|Fogli|Spreadsheets|Spreadsheet)\b/i, 'Google Sheets'], [/^(.*?)(?:\.xlsx)?(?: - Saved)? - (?:Microsoft )?Excel(?: for the web| Online)?\b/i, 'Excel in the browser']];
const BROWSERS = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc|chromium|iexplore)$/i;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

module.exports = (ctx) => {
  const sheetOf = (w) => { if (!BROWSERS.test(w.exe || '')) return null; for (const [re, app] of SHEETS) { const m = re.exec(w.title || ''); if (m) return { w, name: clear(m[1]) || app, app }; } return null; };
  const windows = () => (ctx.input?.listWindows?.() || []).map(sheetOf).filter(Boolean), open = new Map();

  /** The tabs that are in front in their windows; others cannot be seen from outside. */
  async function find(wish) {
    const said = wish.to?.name || '', google = /\bgoogle\b/i.test(said), rest = said.replace(/\bgoogle(?: sheets?)?\b/gi, '').trim();
    const mine = windows().filter((s) => (!google || s.app === 'Google Sheets') && (!rest || fits(rest, s.name))), front = said ? null : mine.find((s) => s.w.front);
    return (front ? [front] : mine).slice(0, 5).map((s) => ({ id: `paste:${s.w.id}`, kind: 'paste', name: s.name }));
  }
  const has = async () => new Set();
  async function target(ref, { like } = {}) {
    const s = windows().find((x) => `paste:${x.w.id}` === ref.id);
    if (!s) throw new Trouble(`I don’t see “${ref.name}” in front in the browser any more.`, 'closed');
    // What its columns are is not told, so the rows get the order of the source, with headings to compare with.
    const seen = new Set(), heads = (like?.values || []).filter((v) => v.value && !seen.has(v.role || v.label) && seen.add(v.role || v.label)).map((v) => clear(v.label || v.role)).slice(0, 20);
    const { fields } = fieldsOf({ heads: heads.length ? heads : ['Date', 'Vendor', 'Description', 'Total'], rows: [], formats: [], formulas: [] });
    open.set(ref.id, { app: s.app, name: s.name, win: s.w.id });
    return { id: ref.id, kind: 'paste', name: ref.name, place: '', key: `paste|${s.name.toLowerCase()}`, many: true, fields, known: [], stamp: hashOf([ref.id, s.name]), note: `I can’t write in ${s.app} myself. I copy the rows, and you press Ctrl+V there.` };
  }
  async function write(t, rows) {
    const it = open.get(t.id), line = (r, f) => clear(r.cells.find((c) => c.key === f.key)?.put ?? ''), used = t.fields.filter((f) => rows.some((r) => line(r, f)));
    // A text that begins like a formula would be one after pasting.
    const safe = (s) => (/^[=@]|^[+-](?![\d.,\s()/]+$)/.test(s) ? `'${s}` : s), lines = rows.map((r) => used.map((f) => safe(line(r, f))));
    await ctx.clip.leave(lines.map((l) => l.join('\t')).join('\r\n'), `<table>${lines.map((l) => `<tr>${l.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table>`);
    return { rows: rows.map((r) => ({ id: r.id, at: '', ok: true, wrong: [] })), by: 'none', said: `${rows.length === 1 ? 'The row is' : `The ${rows.length} rows are`} copied. Click the first empty cell in ${it?.app || 'the table'} and press Ctrl+V.` };
  }
  const show = async (t) => { const it = open.get(t.id); if (it) await ctx.agent.bring(it.win); };
  return { find, open: target, write, has, takeOut: async () => {}, show };
};
