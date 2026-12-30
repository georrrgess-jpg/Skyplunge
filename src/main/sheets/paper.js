'use strict';
// A worksheet for the printer, as a PDF and in Word. The page is built from the same layout as in the window
// (renderer/home/sheets-paper.js) with elements that only write themselves down: every word of the model is escaped, nothing
// in the page can run, and nothing is fetched.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { figure, subject } = require('../learn/look');
const { keyOf } = require('./check');
const { KINDS } = require('./make');

const esc = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HOME = path.join(__dirname, '..', '..', 'renderer', 'home');
const VOID = new Set(['br', 'hr']);

/** An element that only knows how it is written. */
class Leaf {
  constructor(tagName) {
    Object.assign(this, { tagName, set: {}, kids: [], className: '' });
  }
  setAttribute(k, v) {
    this.set[k] = v;
  }
  append(...kids) {
    this.kids.push(...kids);
  }
  set textContent(t) {
    this.kids = [String(t)];
  }
  toString() {
    const set = Object.entries({ ...(this.className && { class: this.className }), ...this.set }).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
    return `<${this.tagName}${set}>${VOID.has(this.tagName) ? '' : `${this.kids.map((k) => (k instanceof Leaf || k instanceof Drawn ? String(k) : esc(k))).join('')}</${this.tagName}>`}`;
  }
}
/** A drawing of our own, which is markup already. */
class Drawn {
  constructor(svg) {
    this.svg = svg;
  }
  toString() {
    return `<div class="drawn">${this.svg}</div>`;
  }
}
const doc = { createElement: (t) => new Leaf(t), createElementNS: (_, t) => new Leaf(t) };

const lengthOf = (s) => String(s || '').split(/\s+/).filter(Boolean).length;
/** How much room an answer wants on paper: lines to write on, or centimetres to work in. */
const room = (q) => (q.type === 'write' ? Math.min(24, Math.max(8, Math.round((lengthOf(q.a) * 1.7) / 9))) : q.type === 'short' ? (lengthOf(q.a) > 5 || lengthOf(q.q) > 25 ? 2 : 1) : q.type === 'solve' ? Math.min(8, Math.max(4, q.steps.length + 2)) : q.type === 'number' ? Math.min(4, Math.max(2, q.steps.length)) : 0);
/** A sheet as the layout wants it. Without `key` nothing of the answers is in it. */
function forPaper(s, { key = false } = {}) {
  const theirs = s.kind === 'theirs';
  return {
    title: s.title, subject: s.subject, kindName: theirs ? '' : KINDS[s.kind], intro: s.intro, minutes: s.minutes, texts: s.texts, points: s.questions.reduce((n, q) => n + q.points, 0),
    note: key ? (theirs ? 'Worked out by Bob, not by your teacher. Check them.' : s.from === 'example' ? '' : 'Worked out by Bob. What a computer can check has been checked; the rest is as good as his knowledge.') : '',
    questions: s.questions.map((q) => ({
      id: q.id, type: q.type, q: q.q, number: q.number || '', points: q.points, note: q.note || '', text: q.text || 0, room: room(q), unit: q.unit || '',
      ...(q.choices && { choices: q.choices }), ...(q.pairs && { left: q.left, pairs: q.pairs, mix: q.mix }), ...(q.items && { items: q.items, mix: q.mix }), ...(q.rows && { head: q.head, rows: q.rows }), ...(q.gaps && { sizes: q.gaps.map((g) => g.a.length), bank: q.bank || [] }), ...(q.rubric && { rubric: q.rubric }),
      figure: q.figure ? figure({ ...q.figure, hue: subject(s.subject || s.title, s.title).hue }) : null,
      ...(key && { fill: (q.gaps || []).map((g) => g.a), key: q.type === 'choice' || q.type === 'many' ? q.right.map((r) => `${'ABCDEFGH'[r]}  ${q.choices[r]}`).join(', ') : keyOf(q), because: q.because || '', steps: q.steps, mistake: q.mistake, unsure: !!q.unsure }),
    })),
  };
}

let layout = null;
const layoutOf = () => (layout ||= import(pathToFileURL(path.join(HOME, 'sheets-paper.js')).href));
const asset = (name) => fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', name)).toString('base64');

/** @param what 'sheet' | 'key' | 'both'  @returns the page as HTML */
async function page(sheet, { what = 'sheet', fonts = true } = {}) {
  const { paper } = await layoutOf(), { cleanSvg } = require('../art/clean-svg'), draw = (f) => new Drawn(cleanSvg(f.light, { asIs: true })?.svg || '');
  const parts = [what !== 'key' && paper(forPaper(sheet), { doc, draw }), what !== 'sheet' && paper(forPaper(sheet, { key: true }), { doc, draw, key: true })].filter(Boolean);
  const face = fonts ? `@font-face{font-family:Onest;src:url(data:font/woff2;base64,${asset('onest.woff2')}) format('woff2');font-weight:100 900}@font-face{font-family:Onest;src:url(data:font/woff2;base64,${asset('onest-ext.woff2')}) format('woff2');font-weight:100 900;unicode-range:U+0100-02FF,U+0370-03FF,U+1E00-1EFF,U+0400-04FF}` : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:"><title>${esc(sheet.title)}</title><style>${face}html{print-color-adjust:exact;-webkit-print-color-adjust:exact}body{margin:0}${fs.readFileSync(path.join(HOME, 'sheets-paper.css'), 'utf8')}${what === 'key' ? '@media print{.paper.key{break-before:auto}}' : ''}</style>${parts.join('')}</html>`;
}

/** Paper is Letter in some countries and A4 in the others. */
const size = () => (/^(?:US|CA|MX|PH)$/.test(require('electron').app?.getLocaleCountryCode?.() || 'US') ? 'Letter' : 'A4');
const MARGINS = { top: 0.6, bottom: 0.75, left: 0.65, right: 0.65 };
/** A page in a window nobody sees, for as long as `work` takes. It is too long for an address, so it lies in a file meanwhile. */
async function hidden(html, work) {
  const { BrowserWindow } = require('electron'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bob-paper-')), file = path.join(dir, 'page.html');
  const win = new BrowserWindow({ show: false, width: 800, height: 1100, webPreferences: { sandbox: true, javascript: false, partition: 'paper' } });
  try {
    fs.writeFileSync(file, html);
    await win.loadFile(file);
    return await work(win.webContents);
  } finally {
    win.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const foot = (title) => `<div style="width:100%;margin:0 0.65in;display:flex;justify-content:space-between;font:7.5pt 'Segoe UI',sans-serif;color:#5d6678"><span>${esc(title)}</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
const pdf = (html, { title }) => hidden(html, (wc) => wc.printToPDF({ pageSize: size(), printBackground: true, margins: MARGINS, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: foot(title) }));
/** With the dialog of Windows. @returns whether it went to the printer */
const print = (html) => hidden(html, (wc) => new Promise((done, fail) => wc.print({ printBackground: true, pageSize: size(), margins: { marginType: 'custom', ...Object.fromEntries(Object.entries(MARGINS).map(([k, v]) => [k, Math.round(v * 72)])) } }, (ok, why) => (ok ? done(true) : /cancel/i.test(why || '') ? done(false) : fail(new Error('It could not be printed. Look whether your printer is on, or save it as a PDF.'))))));

/** Drawings as pictures, for Word, which knows ours only as those. @param list [{ light, w, h }]  @returns [Buffer or null] */
async function pictures(list) {
  if (!list.length) return [];
  const { BrowserWindow } = require('electron'), win = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, partition: 'paper-draw' } });
  try {
    await win.loadURL('data:text/html,<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:">');
    const out = [];
    for (const f of list) {
      const wide = Math.min(1800, Math.round(f.w * 2.2)), high = Math.round((wide / f.w) * f.h), svg = f.light.replace(/^(<svg[^>]*>)/, `$1<style>@font-face{font-family:Onest;src:url(data:font/woff2;base64,${asset('onest.woff2')}) format('woff2');font-weight:100 900}</style>`);
      const got = await win.webContents.executeJavaScript(`new Promise((done) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = ${wide}; c.height = ${high}; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, ${wide}, ${high}); g.drawImage(i, 0, 0, ${wide}, ${high}); done(c.toDataURL('image/png')); }; i.onerror = () => done(''); i.src = ${JSON.stringify(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`)}; })`).catch(() => '');
      out.push(got ? Buffer.from(got.split(',')[1], 'base64') : null);
    }
    return out;
  } catch {
    return list.map(() => null); // the words of the drawing go into the document instead
  } finally {
    win.destroy();
  }
}

module.exports = { page, pdf, print, pictures, forPaper, size, foot, MARGINS, doc, esc };
