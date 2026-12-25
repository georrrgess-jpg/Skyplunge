'use strict';
// What a web job brings back: rows collected from tables and lists, a short
// text with links, and the forms in which they can be copied and saved.
const { tame } = require('./view');

const MOST_ROWS = 500;
const letter = (n) => String.fromCharCode(97 + n);

/** "1.299,00 €", "$1,299.00", "4.5 out of 5" to a number, or NaN */
function amount(s) {
  const m = /-?\d[\d.,\s\u00a0'’]*/.exec(String(s));
  if (!m) return NaN;
  let t = m[0].replace(/[\s\u00a0'’]/g, '').replace(/[.,]+$/, '');
  const comma = t.lastIndexOf(','), dot = t.lastIndexOf('.');
  // The last sign is the decimal one when both are there, or when it has other than three digits after it.
  const decimal = comma >= 0 && dot >= 0 ? (comma > dot ? ',' : '.') : comma >= 0 ? (/^-?\d{1,3}(?:,\d{3})+$/.test(t) ? '' : ',') : /^-?\d{1,3}(?:\.\d{3}){2,}$/.test(t) ? '' : '.';
  t = decimal === ',' ? t.replace(/\./g, '').replace(',', '.') : decimal === '.' ? t.replace(/,/g, '') : t.replace(/[.,]/g, '');
  return Number(t);
}

/** Rows from one page or several. Columns go by letters until they get names. */
class Rows {
  constructor() {
    this.keys = [];
    this.names = [];
    this.rows = [];
    this.steps = null; // what `table` asked for: { pick, sort, down, top, only }
    this.seen = new Set();
  }

  /** @returns how many of them are new */
  add({ keys, names = [], rows }, from = '') {
    if (!this.rows.length || !keys.some((k) => this.keys.includes(k))) {
      if (this.rows.length) Object.assign(this, new Rows()); // something else altogether
      this.keys = keys;
      this.names = names;
    }
    let added = 0;
    for (const r of rows) {
      const cells = this.keys.map((k) => r.cells[keys.indexOf(k)] || '');
      if (!cells.some(Boolean) || this.rows.length >= MOST_ROWS) continue;
      const id = JSON.stringify([cells, r.href]);
      if (this.seen.has(id)) continue; // an endless list gives the first ones again
      this.seen.add(id);
      this.rows.push({ cells, href: r.href || '', from });
      added++;
    }
    return added;
  }

  /** For the helper: the columns with an example of each. */
  about() {
    const [one, two] = [this.rows[0], this.rows.at(-1)];
    const cols = this.keys.map((_, n) => `${letter(n)}${this.names[n] ? ` ${this.names[n]}` : ''}: “${tame(one?.cells[n] || '').slice(0, 50)}”${two !== one ? `, “${tame(two?.cells[n] || '').slice(0, 30)}”` : ''}`);
    return `${this.rows.length} rows so far. Columns, by the first and last row: ${cols.join('; ')}`;
  }

  column(name) {
    const want = name.trim().toLowerCase(), pick = this.steps?.pick || [];
    const named = pick.find((p) => p.name.toLowerCase() === want);
    if (named) return named.n;
    const n = this.names.findIndex((x) => x.toLowerCase() === want);
    if (n >= 0) return n;
    if (/^[a-z]$/.test(want) && want.charCodeAt(0) - 97 < this.keys.length) return want.charCodeAt(0) - 97;
    throw new Error(`there is no column “${name.trim()}”`);
  }

  /** "a=Name, b=Price | sort Price | top 10 | only Price < 50" */
  arrange(text) {
    if (!this.rows.length) throw new Error('nothing has been extracted yet');
    const steps = { pick: [], only: [] };
    this.steps = steps;
    for (const part of text.split('|').map((p) => p.trim()).filter(Boolean)) {
      let m;
      if ((m = /^sort (?:by )?(.+?)( down| desc(?:ending)?)?$/i.exec(part))) Object.assign(steps, { sort: this.column(m[1]), down: !!m[2] });
      else if ((m = /^top (\d+)$/i.exec(part))) steps.top = Number(m[1]);
      else if ((m = /^only (.+?)\s*(<=|>=|<|>|=|has)\s*(.+)$/i.exec(part))) steps.only.push({ n: this.column(m[1]), how: m[2].toLowerCase(), than: m[3].replace(/^["“]|["”]$/g, '') });
      else for (const col of part.split(/\s*,\s*/)) {
        const [, a, name] = /^([a-z]|[^=]+?)\s*(?:=\s*(.+))?$/i.exec(col) || [];
        const n = this.column(a);
        steps.pick.push({ n, name: name || this.names[n] || a });
      }
    }
    return this.made().rows.length;
  }

  /** @returns { head, rows: [{ cells, href }] } as it is to be shown */
  made() {
    const { pick = [], only = [], sort, down, top } = this.steps || {};
    const cols = pick.length ? pick : this.keys.map((_, n) => ({ n, name: this.names[n] || '' }));
    const fits = (r) => only.every(({ n, how, than }) => {
      const v = r.cells[n];
      if (how === 'has') return v.toLowerCase().includes(than.toLowerCase());
      const a = amount(v), b = amount(than);
      if (how === '=') return Number.isNaN(b) ? v.toLowerCase() === than.toLowerCase() : a === b;
      return how === '<' ? a < b : how === '>' ? a > b : how === '<=' ? a <= b : a >= b;
    });
    let rows = this.rows.filter(fits);
    if (sort !== undefined) {
      const numeric = rows.filter((r) => !Number.isNaN(amount(r.cells[sort]))).length > rows.length / 2, sign = down ? -1 : 1;
      const by = numeric ? (a, b) => (Number.isNaN(b) ? -1 : Number.isNaN(a) ? 1 : (a - b) * sign) : (a, b) => a.localeCompare(b) * sign;
      rows = [...rows].sort((x, y) => by(...[x, y].map((r) => (numeric ? amount(r.cells[sort]) : r.cells[sort]))));
    }
    return { head: cols.map((c) => c.name), rows: rows.slice(0, top || MOST_ROWS).map((r) => ({ cells: cols.map((c) => r.cells[c.n]), href: r.href })) };
  }
}

/** Puts the addresses in for the numbers that the helper wrote behind things: it never sees an address, so it cannot make one up. */
function linked(text, things) {
  return text.replace(/(\s?)\[(\d{1,5})\](?!\()/g, (all, space, n) => {
    const t = things.get(Number(n));
    return t?.href && /^https?:/.test(t.href) ? `${space}[link](${t.href.replace(/\(/g, '%28').replace(/\)/g, '%29')})` : '';
  }).trim();
}

const plain = (text) => text.replace(/\[([^\]]*)\]\((https?:[^)]+)\)/g, (_, words, url) => (words === 'link' ? `(${url})` : `${words} (${url})`)).replace(/^#+ /gm, '').replace(/\*\*|__/g, '');

/** For a file that Excel opens: a cell that starts like a formula must not become one. */
// A signed figure, also with a short unit or a currency sign behind it, is no formula.
const FIGURE = /^[+-]?(?:[\d.,\s]*%?|\d[\d.,]*\s?(?:°?[a-zµ]{1,4}|°|[€$£¥]))$/i;
function csv({ head, rows }) {
  const links = rows.some((r) => r.href);
  const cell = (s) => {
    let v = String(s ?? '').replace(/\s+/g, ' ');
    if (/^[=+\-@\t]/.test(v) && !FIGURE.test(v)) v = `'${v}`;
    return /[",\n;]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  };
  const all = [...(head.some(Boolean) ? [[...head, ...(links ? ['Link'] : [])]] : []), ...rows.map((r) => [...r.cells, ...(links ? [r.href] : [])])];
  return `\ufeff${all.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;
}
const tsv = ({ head, rows }) => [...(head.some(Boolean) ? [head] : []), ...rows.map((r) => r.cells)].map((r) => r.map((c) => String(c ?? '').replace(/\s+/g, ' ')).join('\t')).join('\n');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const html = ({ head, rows }) => `<table>${head.some(Boolean) ? `<tr>${head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>` : ''}${rows.map((r) => `<tr>${r.cells.map((c, n) => `<td>${r.href && !n ? `<a href="${esc(r.href)}">${esc(c)}</a>` : esc(c)}</td>`).join('')}</tr>`).join('')}</table>`;

module.exports = { Rows, amount, linked, plain, csv, tsv, html };
