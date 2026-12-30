'use strict';
// Puts a guide or its cheat sheet on paper. The page is laid out by renderer/home/guides-paper.js, which also shows it in the
// window; here its elements are only written down as text, every word of them escaped. A window that nobody sees prints it: no
// script of the page can run in it, only the measuring that is handed in from here.
const fs = require('fs');
const path = require('path');

const HOME = path.join(__dirname, '..', '..', 'renderer', 'home'), ASSETS = path.join(__dirname, '..', '..', '..', 'assets');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** An element that is only to be written down. It knows as much of a browser as home/maths.js and guides-paper.js ask for. */
class Leaf {
  constructor(tag) { Object.assign(this, { tag, attrs: {}, kids: [] }); }
  set className(v) { this.attrs.class = v; }
  get className() { return this.attrs.class || ''; }
  get tagName() { return this.tag.toUpperCase(); }
  set textContent(v) { this.kids = [String(v)]; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  append(...list) { this.kids.push(...list); }
  toString() { return `<${this.tag}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}>${this.kids.map((k) => (k instanceof Leaf || k instanceof Drawn ? String(k) : esc(k))).join('')}</${this.tag}>`; }
}
/** A drawing, which is text already, and nothing but plain shapes, see svg(). */
class Drawn {
  constructor(svg) { this.svg = svg; }
  toString() { return this.svg; }
}
const doc = { createElement: (tag) => new Leaf(tag), createElementNS: (_, tag) => new Leaf(tag) };
/** What is on the paper is built anew from what a drawing may hold, as in the window. One that brings a script is not used at all. */
const svg = (s) => {
  const got = /^<svg[\s>]/.test(s || '') && !/<(?:script|foreignObject|iframe)|\son\w+=/i.test(s) ? require('../art/clean-svg').cleanSvg(s, { asIs: true }) : null;
  return got && new Drawn(got.svg);
};

/** Files of the window that are modules and import nothing, for use here. As text, since inside Bob's packed files a module is not always taken for one. */
const load = (() => {
  const had = new Map();
  return (name) => had.get(name) || had.set(name, import(`data:text/javascript;base64,${fs.readFileSync(path.join(HOME, name)).toString('base64')}`)).get(name);
})();

const FROM = { topic: 'Written from general knowledge, not from notes', example: 'Written from general knowledge', deck: 'From the study cards', notes: 'From your notes' };
/**
 * A guide as guides-paper.js wants it: its drawings drawn, and for which size of paper.
 * @param learn { subject, figure }, see parts/learn.js
 */
function dress(guide, { subject, figure }, a4) {
  const { hue, art } = subject(guide.title, guide.idea), noted = guide.kind === 'notes' || guide.kind === 'deck';
  const parts = guide.parts.map((p) => {
    const f = p.figure && figure({ ...p.figure, hue });
    const strip = (x) => (noted || !x ? x : (({ own, ...rest }) => rest)(x)); // without notes there is nothing it could be missing in
    return { title: p.title, say: p.say.map(strip), short: p.short.map(strip), formulas: p.formulas, example: strip(p.example), terms: p.terms.map(strip), mistakes: p.mistakes.map(strip), hook: p.hook, check: p.check.map(strip), figure: f ? { svg: f.light, w: f.w, h: f.h, title: f.title, ...(noted && p.figure.own && { own: true }) } : null };
  });
  const own = noted && parts.some((p) => [...p.say, ...p.short, ...p.terms, ...p.mistakes, ...p.check, p.example, p.figure].some((x) => x?.own));
  return { title: guide.title, idea: guide.idea, hue, art: art.light, a4, own, from: noted && guide.source ? `${FROM[guide.kind]}: ${guide.source}` : FROM[guide.kind] || FROM.notes, parts };
}

const font = () => ['onest.woff2'].map((f) => { try { return `@font-face{font-family:Onest;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ASSETS, f)).toString('base64')}) format('woff2');font-weight:100 900}`; } catch { return ''; } }).join('');
/** @param g see guides-paper.js  @param kind 'sheet' or 'guide'  @returns the page as text */
async function html(g, kind) {
  const { sheetPaper, guidePaper } = await load('guides-paper.js'), { rich, maths } = await load('maths.js');
  const page = (kind === 'sheet' ? sheetPaper : guidePaper)(g, { doc, rich, maths, svg });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:"><title>${esc(g.title)}</title><style>${font()}\n${fs.readFileSync(path.join(HOME, 'guides-paper.css'), 'utf8')}\nhtml,body{margin:0;background:#fff}${kind === 'sheet' ? 'body{overflow:hidden}@page{margin:0}' : ''}</style></head><body>${page}</body></html>`;
}

/** What Electron is told about the paper. Inches; the sheet has its margins inside. */
const layout = (g, kind) => ({
  pageSize: g.a4 ? 'A4' : 'Letter', printBackground: true,
  ...(kind === 'sheet' ? { margins: { top: 0, bottom: 0, left: 0, right: 0 } } : {
    margins: { top: 0.75, bottom: 0.8, left: 0.85, right: 0.85 }, displayHeaderFooter: true, headerTemplate: '<span></span>',
    footerTemplate: `<div style="width:100%;padding:0 0.85in;display:flex;justify-content:space-between;font:7.5pt 'Segoe UI',sans-serif;color:#77797f"><span>${esc(g.title)}</span><span class="pageNumber"></span></div>`,
  }),
});

/**
 * @param dialog true: Windows asks which printer, and it is printed; else a PDF is made
 * @returns the bytes of the PDF, or whether it was printed
 */
async function print(g, kind, { dialog = false } = {}) {
  const { app, BrowserWindow } = require('electron'), file = path.join(app.getPath('temp'), `bob-guide-${require('crypto').randomUUID()}.html`);
  await fs.promises.writeFile(file, await html(g, kind), { mode: 0o600, flag: 'wx' });
  const win = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'paper' } });
  try {
    await win.loadFile(file);
    await win.webContents.executeJavaScript('document.fonts.ready.then(() => 1)');
    if (kind === 'sheet') await win.webContents.executeJavaScript(`(${(await load('guides-paper.js')).fit})(document.querySelector('.gp-sheet'))`);
    if (!dialog) return await win.webContents.printToPDF(layout(g, kind));
    return await new Promise((done, fail) => win.webContents.print({ silent: false, printBackground: true, pageSize: g.a4 ? 'A4' : 'Letter', margins: { marginType: kind === 'sheet' ? 'none' : 'default' } }, (ok, why) => (ok || /cancel/i.test(why || '') ? done(ok) : fail(new Error('That could not be printed. You can save it as a PDF instead.')))));
  } finally {
    win.destroy();
    fs.promises.unlink(file).catch(() => {});
  }
}

module.exports = { dress, html, print, layout, svg };
