'use strict';
// The same slides as a page that is printed: for the PDF, and for the pictures that Bob and the user look at. Nothing in it can
// run, and it loads nothing. All measures are points.
const { chartSvg, esc } = require('./chart');
const { faceOf } = require('./type');

const f = (n) => Math.round(n * 100) / 100;
const css = (c) => (!c ? 'none' : c.alpha < 1 ? `rgba(${[0, 2, 4].map((i) => parseInt(c.hex.slice(i, i + 2), 16)).join(',')},${c.alpha})` : `#${c.hex}`);
const STACK = { Georgia: 'Georgia,Gelasio,serif', Cambria: 'Cambria,Caladea,Georgia,serif', Calibri: 'Calibri,Carlito,sans-serif', Arial: 'Arial,sans-serif', 'Century Gothic': "'Century Gothic','URW Gothic','Segoe UI',sans-serif", Consolas: 'Consolas,monospace' };
const at = (e) => `left:${f(e.x)}pt;top:${f(e.y)}pt;width:${f(e.w)}pt;height:${f(e.h)}pt`;

function words(paras, { size, face, b, color, align, lead = 1, pre = false }) {
  return paras.map((p, i) => {
    const own = size * (p.k || 1), font = p.font || face, wide = (p.indent || 0) * size, bold = p.b ?? b, al = { l: 'left', c: 'center', r: 'right' }[p.align || align || 'l'];
    const runs = p.runs.map((r) => { const s = [r.b !== undefined && `font-weight:${r.b ? 700 : 400}`, r.i && 'font-style:italic', r.color && `color:${css(r.color)}`, (r.sub || r.sup) && `font-size:66%;line-height:0;position:relative;top:${r.sub ? '.25em' : '-.45em'}`, r.href && 'text-decoration:underline'].filter(Boolean).join(';'), t = esc(r.text).replace(/\n/g, '<br>'); return r.href ? `<a href="${esc(r.href)}" style="color:inherit;${s}">${t}</a>` : s ? `<span style="${s}">${t}</span>` : t; }).join('');
    const list = p.bullet ? `<span style="position:absolute;left:${f(-(/\d/.test(p.bullet) ? 1.7 : 0.95) * size)}pt;color:${css(p.mark || color)}">${p.bullet}</span>` : '';
    return `<p style="position:relative;margin:${i ? f((p.before || 0) * size) : 0}pt 0 0 ${f(wide)}pt;font:${bold ? 700 : 400} ${f(own)}pt/${f(faceOf(font).line * lead)} ${STACK[font] || font};color:${css(p.color || color)};text-align:${al}${pre ? ';white-space:pre' : ''}">${list}${runs}</p>`;
  }).join('');
}

function draw(e) {
  if (e.t === 'text') return `<div class="t" style="${at(e)};justify-content:${{ t: 'flex-start', m: 'center', b: 'flex-end' }[e.valign]}${e.turn ? `;transform:rotate(${e.turn}deg)` : ''}">${words(e.paras, e)}</div>`;
  if (e.t === 'shape') {
    const k = e.line ? e.wide / 2 : 0, r = e.kind === 'oval' ? '50%' : e.kind === 'round' ? `${e.r}pt` : 0;
    return `<div style="left:${f(e.x - k)}pt;top:${f(e.y - k)}pt;width:${f(e.w + 2 * k)}pt;height:${f(e.h + 2 * k)}pt;box-sizing:border-box;background:${e.fill ? css(e.fill) : 'none'};border-radius:${r}${e.line ? `;border:${e.wide}pt solid ${css(e.line)}` : ''}"></div>`;
  }
  if (e.t === 'path') return `<svg style="${at(e)}" viewBox="0 0 ${f(e.box[0])} ${f(e.box[1])}" preserveAspectRatio="none"><path d="${e.d}" fill="${css(e.fill)}" stroke="${css(e.line)}" stroke-width="${f(e.wide * e.box[0] / e.w)}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  if (e.t === 'line') {
    const p = 8, x = Math.min(e.x1, e.x2) - p, y = Math.min(e.y1, e.y2) - p, w = Math.abs(e.x2 - e.x1) + 2 * p, h = Math.abs(e.y2 - e.y1) + 2 * p, [a, b, c, d] = [e.x1 - x, e.y1 - y, e.x2 - x, e.y2 - y], turn = Math.atan2(d - b, c - a), s = 4 + e.wide * 2;
    const way = e.elbow === 'v' ? `M${a} ${b}V${(b + d) / 2}H${c}V${d}` : e.elbow ? `M${a} ${b}H${(a + c) / 2}V${d}H${c - (e.head ? s : 0)}` : `M${a} ${b}L${c - (e.head ? s * Math.cos(turn) : 0)} ${d - (e.head ? s * Math.sin(turn) : 0)}`, z = e.elbow ? 0 : turn;
    const head = e.head ? `<path d="M${c} ${d}L${f(c - s * Math.cos(z - 0.42) * 1.2)} ${f(d - s * Math.sin(z - 0.42) * 1.2)}L${f(c - s * Math.cos(z + 0.42) * 1.2)} ${f(d - s * Math.sin(z + 0.42) * 1.2)}Z" fill="${css(e.color)}"/>` : '';
    return `<svg style="left:${f(x)}pt;top:${f(y)}pt;width:${f(w)}pt;height:${f(h)}pt" viewBox="0 0 ${f(w)} ${f(h)}"><path d="${way}" fill="none" stroke="${css(e.color)}" stroke-width="${e.wide}"${e.dash ? ' stroke-dasharray="4 4"' : ''}/>${head}</svg>`;
  }
  if (e.t === 'chart') return `<div style="${at(e)};font-family:${STACK[e.face] || e.face}">${chartSvg(e, css)}</div>`;
  if (e.t === 'picture') return `<div style="${at(e)};overflow:hidden${e.round ? ';border-radius:50%' : ''}"><img alt="" src="data:${e.mime};base64,${e.data.toString('base64')}" style="width:100%;height:100%;object-fit:cover"></div>`;
  if (e.t === 'table') return `<table style="left:${f(e.x)}pt;top:${f(e.y)}pt;width:${f(e.w)}pt">${`<colgroup>${e.widths.map((w) => `<col style="width:${f(w)}pt">`).join('')}</colgroup>`}${e.rows.map((r, i) => `<tr style="height:${f(r.h)}pt${i === e.mark ? `;background:${css(e.markFill)}` : ''}">${r.cells.map((c) => `<td style="padding:${c.valign === 't' ? 0.4 * e.size : 0}pt ${c.r}pt ${c.valign === 'b' ? 0.4 * e.size : 0}pt ${c.l}pt;vertical-align:${{ t: 'top', m: 'middle', b: 'bottom' }[c.valign]}${e.hair && i < e.rows.length - 1 ? `;border-bottom:${e.head && !i ? 1.5 : 0.75}pt solid ${css(e.head && !i ? e.strong : e.line)}` : ''}">${words(c.paras, { size: e.size, face: e.face, b: false, color: e.color, align: c.align })}</td>`).join('')}</tr>`).join('')}</table>`;
  return '';
}

const STYLE = '*{margin:0;padding:0}body{background:#fff}.s{position:relative;overflow:hidden;break-after:page;break-inside:avoid}.s:last-child{break-after:auto}.s>*{position:absolute}.t{display:flex;flex-direction:column}table{border-collapse:collapse;table-layout:fixed}td{position:static}';
const one = (s) => `<div class="s" style="width:${s.W}pt;height:${s.H}pt;background:${css(s.c0.ground)}">${s.all.map(draw).join('')}</div>`;
const page = (title, lang, style, body) => `<!doctype html><html lang="${esc(lang || 'en')}"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(title)}</title><style>${STYLE}${style}</style>${body}</html>`;

/** A page for each slide. */
const deckPage = ({ title, lang, slides }) => page(title, lang, `@page{size:${slides[0].W}pt ${slides[0].H}pt;margin:0}`, slides.map(one).join(''));

/** Many slides on one picture, each with its number. @returns { html, w, h } in pixels */
function sheetPage({ title, lang, slides }, { from = 0, across = 3, wide = 640 } = {}) {
  const k = wide / slides[0].W, high = slides[0].H * k, gap = 20, w = across * (wide + gap) + gap, rows = Math.ceil(slides.length / across), h = rows * (high + 34) + gap;
  const cell = (s, i) => `<div style="position:absolute;left:${gap + (i % across) * (wide + gap)}px;top:${gap + Math.floor(i / across) * (high + 34)}px;width:${wide}px;height:${high}px;overflow:hidden;outline:1px solid #0003"><div style="transform:scale(${k * 0.75});transform-origin:0 0">${one(s)}</div></div><b style="position:absolute;left:${gap + (i % across) * (wide + gap)}px;top:${gap + Math.floor(i / across) * (high + 34) + high + 3}px;font:700 15px Arial;color:#333">${from + i + 1}</b>`;
  return { html: page(title, lang, `body{position:relative;background:#d9dbde;width:${w}px;height:${h}px}`, slides.map(cell).join('')), w: Math.ceil(w), h: Math.ceil(h) };
}

module.exports = { deckPage, sheetPage, css };
