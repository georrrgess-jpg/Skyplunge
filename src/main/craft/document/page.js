'use strict';
// A document as a page that Chromium prints: it breaks lines and pages, keeps headings with what follows and repeats the heads
// of tables. The margins at the top and the bottom belong to the page, those at the sides to the text, so that a band of colour
// can run from edge to edge.
const { runs, plain, number, GAP } = require('./build');
const { STACK } = require('./look');
const { chartSvg } = require('../slides/chart');
const { ART, dice } = require('../slides/art');
const { palette } = require('../slides/themes');
const { address } = require('../pictures');

const esc = (s) => String(s ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const css = (c) => (c.alpha < 1 ? `rgba(${[0, 2, 4].map((i) => parseInt(c.hex.slice(i, i + 2), 16)).join(',')},${c.alpha})` : `#${c.hex}`);

/** Words with bold, links and the marks for what is missing. */
function inline(text, lang) {
  return String(text ?? '').split('\n').map((line) => runs(line, lang).map((r) => {
    let t = esc(r.text).replace(GAP, '<mark>$1</mark>');
    if (r.b) t = `<b>${t}</b>`;
    if (r.i) t = `<i>${t}</i>`;
    if (r.sub) t = `<sub>${t}</sub>`;
    if (r.sup) t = `<sup>${t}</sup>`;
    return r.href ? `<a href="${esc(r.href)}">${t}</a>` : t;
  }).join('')).join('<br>');
}

/** A drawing of plain shapes in the colours of the theme, see ../slides/art.js. */
function art(doc, w, h, { ground = 'deep', name = '', seed = '' } = {}) {
  const c = palette(doc.look.theme, ground), out = [], colors = { a1: c.a1, a2: c.a2, a3: c.a3, a4: c.a4, ink: c.ink, light: { ...c.ink, alpha: 0.18 } };
  ART[name || doc.look.art]({ w, h }, (d, { fill = null, line = null, wide = 1 }) => out.push(`<path d="${d}" fill="${fill ? css(fill) : 'none'}"${line ? ` stroke="${css(line)}" stroke-width="${wide}"` : ''}/>`), dice(seed || doc.head.title || doc.type), colors);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" preserveAspectRatio="xMidYMax slice">${out.join('')}</svg>`;
}

/** What ../slides/chart.js wants to know. */
function chartOf(b, doc, w) {
  const [names, ...rows] = b.rows, kind = b.kindOf, across = /bar/.test(kind) && !/column/.test(kind), c = palette(doc.look.theme, 'bg'), white = { hex: 'FFFFFF', alpha: 1 };
  const values = rows.map((r) => names.slice(1).map((_, i) => number(plain(r[i + 1])))), lit = b.fields.mark ? (names.length > 2 ? names.slice(1) : rows.map((r) => r[0])).findIndex((x) => plain(x).toLowerCase() === plain(b.fields.mark).toLowerCase()) : -1;
  const cells = rows.flatMap((r) => r.slice(1)).filter((v) => String(v ?? '').trim()), units = cells.map((v) => v.replace(/[\d.,\s\u00a0−-]/g, '')), unit = b.fields.unit || (units.length && units.every((u) => u === units[0]) ? units[0] : '');
  const h = across ? Math.min(320, 46 + rows.length * (names.length > 2 ? 40 : 30)) : /pie|doughnut/.test(kind) ? 190 : 205;
  return { t: 'chart', x: 0, y: 0, w, h, kind, xy: /scatter/.test(kind), cats: rows.map((r) => plain(r[0])), names: names.slice(1).map(plain), series: names.slice(1).map((_, i) => values.map((r) => r[i])), unit, mark: lit, c: { ...c, ground: white, bg: { ...c.bg, hex: 'FFFFFF' } }, face: doc.look.body, size: 10, lang: doc.lang, places: Math.max(0, ...cells.map((v) => /[.,](\d{1,2})(?!\d)/.exec(v)?.[1].length || 0)), alt: plain(b.fields.title || `${kind} chart`) };
}
const drawChart = (e, d) => `<div class="draw" style="font-family:${STACK[d.look.body].replace(/"/g, "'")};height:${e.h}pt">${chartSvg(e, css)}</div>`;

const items = (list, lang) => {
  let out = '', now = '';
  for (const i of list) {
    const tag = i.text ? 'p' : i.ordered ? 'ol' : 'ul';
    if (tag !== now) { if (now && now !== 'p') out += `</${now}>`; if (tag !== 'p') out += `<${tag}>`; now = tag; }
    const [first, ...rest] = i.parts, inner = rest.length ? `<b>${inline(first, lang)}</b> ${inline(rest.join(' '), lang)}` : inline(first, lang);
    out += i.text ? `<p>${inner}</p>` : `<li>${inner}${i.under.length ? items(i.under, lang) : ''}</li>`;
  }
  return now && now !== 'p' ? `${out}</${now}>` : out;
};
const paras = (list, lang) => (list.length ? `<p>${inline(list.join(' '), lang)}</p>` : '');

const LABEL = { tip: { en: 'Tip', de: 'Tipp', fr: 'Conseil', es: 'Consejo', it: 'Consiglio', nl: 'Tip' }, warning: { en: 'Careful', de: 'Achtung', fr: 'Attention', es: 'Atención', it: 'Attenzione', nl: 'Let op' }, note: {} };
const labelOf = (b, lang) => b.args[0] || LABEL[b.kind][lang.slice(0, 2)] || LABEL[b.kind].en || '';
/** "— Answer 412" at the end of a quotation. */
function cited(b) {
  const by = b.paras.length > 1 && /^[—–-]\s*/.test(b.paras.at(-1)) ? b.paras.at(-1).replace(/^[—–-]\s*/, '') : '';
  return { text: (by ? b.paras.slice(0, -1) : b.paras).join(' '), by };
}

const BLOCK = {
  h: (b, d) => `<h${b.level + 1} id="h${b.line}"${b.how.includes('page') ? ' class="fresh"' : ''}>${b.n ? `<span class="n">${b.n}</span>` : ''}<span>${inline(b.text, d.lang)}</span></h${b.level + 1}>`,
  p: (b, d) => (b.n ? `<p class="clause"><span class="n">${b.n}</span><span>${inline(b.text, d.lang)}</span></p>` : `<p>${inline(b.text, d.lang)}</p>`),
  list: (b, d) => items(b.items, d.lang),
  rule: () => '<hr>',
  cite: (b, d) => { const { text, by } = cited(b); return `<blockquote><p>${inline(text, d.lang)}</p>${by ? `<footer>${inline(by, d.lang)}</footer>` : ''}</blockquote>`; },
  table: (b, d) => {
    const cell = (t, i, tag = 'td') => `<${tag}${b.nums[i] ? ' class="r"' : ''}>${inline(t ?? '', d.lang)}</${tag}>`, [names, ...rows] = b.rows;
    return `<table class="t${names.length > 6 ? ' small' : ''}"><thead><tr>${names.map((t, i) => cell(t, i, 'th')).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${names.map((_, i) => cell(r[i], i)).join('')}</tr>`).join('')}</tbody>${b.last ? `<tfoot><tr>${b.last.map((t, i) => cell(t, i)).join('')}</tr></tfoot>` : ''}</table>${b.note ? `<p class="under">${inline(b.note, d.lang)}</p>` : ''}`;
  },
  items: (b, d) => {
    const cell = (t, i, tag = 'td') => `<${tag}${b.nums[i] ? ' class="r"' : ''}>${inline(t ?? '', d.lang)}</${tag}>`;
    return `<table class="t goods"><thead><tr>${b.head.map((t, i) => cell(t, i, 'th')).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${b.head.map((_, i) => cell(r[i], i)).join('')}</tr>`).join('')}</tbody></table><table class="sums">${b.sums.map((s) => `<tr class="${s.total ? 'total' : s.quiet ? 'quiet' : ''}"><td>${inline(s.label, d.lang)}</td><td class="r">${inline(s.value, d.lang)}</td></tr>`).join('')}</table>`;
  },
  note: (b, d) => { const label = labelOf(b, d.lang); return `<aside class="box ${b.kind}">${label ? `<p class="label">${inline(label, d.lang)}</p>` : ''}${paras(b.paras, d.lang)}${items(b.items, d.lang)}</aside>`; },
  figures: (b, d) => { const long = Math.max(...b.items.map((i) => plain(i.parts[0]).length)); return `<div class="figures" style="--n:${b.items.length};--big:${long > 9 ? 17 : long > 6 ? 21 : 27}pt">${b.items.map((i) => `<div><p class="big">${inline(i.parts[0], d.lang)}</p><p>${inline(i.parts.slice(1).join(' '), d.lang)}</p></div>`).join('')}</div>`; },
  facts: (b, d) => `<dl>${b.items.map((i) => `<div><dt>${inline(i.parts[0], d.lang)}</dt><dd>${inline(i.parts.slice(1).join(' · '), d.lang)}${i.under.map((u) => `<br>${inline(u.parts.join(' '), d.lang)}`).join('')}</dd></div>`).join('')}</dl>`,
  chart: (b, d) => `<figure class="chart">${b.fields.title ? `<p class="ct">${inline(b.fields.title, d.lang)}</p>` : ''}${b.fields.y ? `<p class="axis">${inline(b.fields.y, d.lang)}</p>` : ''}${drawChart(chartOf(b, d, d.columns > 1 ? (d.wide - 22 * (d.columns - 1)) / d.columns : d.wide), d)}${b.fields.x ? `<p class="axis x">${inline(b.fields.x, d.lang)}</p>` : ''}${b.fields.source ? `<figcaption>${inline(b.fields.source, d.lang)}</figcaption>` : ''}</figure>`,
  columns: (b, d) => `<div class="cards" style="--n:${b.groups.length}">${b.groups.map((g) => `<div><h4>${inline(g.head, d.lang)}</h4>${paras(g.paras, d.lang)}${items(g.items, d.lang)}</div>`).join('')}</div>`,
  entries: (b, d) => b.items.map((i) => {
    const [what, where = '', when = ''] = i.parts, lines = i.under.filter((u) => u.text), points = i.under.filter((u) => !u.text);
    return `<div class="entry"><div class="top"><span><b>${inline(what, d.lang)}</b>${where ? `<span class="where">${inline(where, d.lang)}</span>` : ''}</span>${when ? `<span class="when">${inline(when, d.lang)}</span>` : ''}</div>${lines.length ? `<p>${lines.map((u) => inline(u.parts[0], d.lang)).join(' ')}</p>` : ''}${items(points, d.lang)}</div>`;
  }).join(''),
  steps: (b, d) => `<ol class="steps">${b.items.map((i) => `<li><div>${i.parts.length > 1 ? `<b>${inline(i.parts[0], d.lang)}</b><p>${inline(i.parts.slice(1).join(' '), d.lang)}</p>` : `<p>${inline(i.parts[0], d.lang)}</p>`}${items(i.under, d.lang)}</div></li>`).join('')}</ol>`,
  times: (b, d) => `<div class="times">${b.items.map((i) => `<div class="tm"><span class="clock">${inline(i.parts[0], d.lang)}</span><div><b>${inline(i.parts[1] || '', d.lang)}</b>${i.parts[2] ? `<span class="where">${inline(i.parts.slice(2).join(' · '), d.lang)}</span>` : ''}${items(i.under, d.lang)}</div></div>`).join('')}</div>`,
  sign: (b, d) => `<div class="sign">${(b.items.length ? b.items : [{ parts: [''] }]).map((i) => `<div><p class="ln"></p><p><b>${inline(i.parts[0] || d.say.signature, d.lang)}</b>${i.parts[1] ? `<br>${inline(i.parts.slice(1).join(', '), d.lang)}` : ''}</p><p class="ln date"></p><p>${esc(d.say.place)}</p></div>`).join('')}</div>`,
  check: (b, d) => b.beside ? `<div class="checks">${b.beside.map((l) => `<div>${l.map((x) => BLOCK.check(x, d).replace(' pair"', '"')).join('')}</div>`).join('')}</div>` : `${b.args[0] ? `<h4>${inline(b.args[0], d.lang)}</h4>` : ''}<ul class="check${b.items.length > 5 && b.items.every((i) => plain(i.parts.join(' ')).length < 42) ? ' pair' : ''}">${b.items.map((i) => `<li><span class="bx"></span><span>${i.parts.length > 1 ? `<b>${inline(i.parts[0], d.lang)}</b> ${inline(i.parts.slice(1).join(' '), d.lang)}` : inline(i.parts[0], d.lang)}</span></li>`).join('')}</ul>`,
  fill: (b, d) => `<div class="fill">${b.items.map((i) => { const { label, wide, n } = field(i); return `<div class="${wide || n > 1 ? 'wide' : ''}"><span>${inline(label, d.lang)}</span><i></i>${'<i class="more"></i>'.repeat(n - 1)}</div>`; }).join('')}</div>`,
  lines: (b) => `<div class="lines">${'<i></i>'.repeat(linesOf(b))}</div>`,
  recipe: (b, d) => {
    const [title = '', ...about] = b.args, need = b.items.filter((i) => !i.ordered), how = b.items.filter((i) => i.ordered);
    return `<section class="recipe">${title ? `<h2 id="h${b.line}">${inline(title, d.lang)}</h2>` : ''}${about.length ? `<p class="about">${about.map((t) => inline(t, d.lang)).join('<span class="dot">·</span>')}</p>` : ''}${paras(b.paras, d.lang)}<div class="both"><div class="need"><h4>${esc(d.say.ingredients)}</h4><ul>${need.map((i) => `<li>${i.parts.length > 1 ? `<b>${inline(i.parts[0], d.lang)}</b> ${inline(i.parts.slice(1).join(' '), d.lang)}` : inline(i.parts[0], d.lang)}</li>`).join('')}</ul></div><div class="how"><h4>${esc(d.say.method)}</h4><ol class="steps">${how.map((i) => `<li><div><p>${inline(i.parts.join(' '), d.lang)}</p></div></li>`).join('')}</ol></div></div></section>`;
  },
  picture: (b, d) => { const i = d.pictures?.[b.shot]; return i ? `<figure class="pic ${b.place}${i.svg && i.name !== 'picture' ? ' own' : ''}"><img src="${address(i)}" alt="${esc(plain(b.fields.caption || i.name || ''))}">${b.fields.caption || i.credit ? `<figcaption>${inline(b.fields.caption || '', d.lang)}${i.credit ? `<span class="credit">${esc(i.credit)}</span>` : ''}</figcaption>` : ''}</figure>` : ''; },
  sources: (b, d) => `<section class="sources"><h3>${esc(b.args[0] || d.say.sources)}</h3><ol>${b.items.map((i) => `<li>${inline(i.parts.join(', '), d.lang)}</li>`).join('')}</ol></section>`,
  page: () => '<div class="fresh"></div>',
};
BLOCK.tip = BLOCK.warning = BLOCK.note;
/** "Address | 2 lines", "Name | wide" */
const field = (i) => { const [label, how = ''] = i.parts; return { label, wide: /wide|full|long/i.test(how), n: Math.max(1, Math.min(12, Number(/(\d+) lines?/i.exec(how)?.[1] || 1))) }; };
const linesOf = (b) => Math.max(1, Math.min(30, Number(b.args[0] || b.paras[0]) || 4));

/** "Rosa Lind; Mill Lane 4; 80331 Munich" as its lines. */
const linesIn = (t) => String(t || '').split(/\s*[;|]\s*/).filter(Boolean);
const stacked = (t, lang) => linesIn(t).map((x, i) => `<span${i ? '' : ' class="first"'}>${inline(x, lang)}</span>`).join('');
const isBill = (type) => ['invoice', 'quote', 'receipt'].includes(type);
/** What stands about an invoice, beside whom it is for. */
const about = ({ head: h, type, say }) => [[say.number, h.number], [say.date, h.date], [type === 'quote' ? say.valid : say.dueBy, h.due]].filter(([, v]) => v);

function head(d) {
  const { head: h, look, type, say, lang } = d, given = (what) => d.pictures?.[d.shots.findIndex((s) => s.for === what)], logo = given('logo'), pic = given('head'), mark = logo ? `<img class="logo" src="${address(logo)}" alt="">` : '', [W, H] = d.size;
  if (isBill(type)) return `<header class="bill"><div class="row"><div><h1>${inline(h.title || say[type], lang)}</h1>${h.sub ? `<p class="sub">${inline(h.sub, lang)}</p>` : ''}</div><div class="from">${mark}${stacked(h.from, lang)}</div></div><div class="row low"><div class="to"><p class="label">${esc(say.to)}</p>${stacked(h.to, lang)}</div><table class="about">${about(d).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${inline(v, lang)}</td></tr>`).join('')}</table></div>${h.subject ? `<p class="subject">${inline(h.subject, lang)}</p>` : ''}</header>`;
  if (type === 'letter') return `<header class="letter"><div class="from">${mark}${stacked(h.from, lang)}</div><div class="to">${stacked(h.to, lang)}</div>${h.date ? `<p class="date">${inline(h.date, lang)}</p>` : ''}${h.subject ? `<p class="subject">${inline(h.subject, lang)}</p>` : ''}</header>`;
  if (type === 'cv') return `<header class="cv">${pic ? `<img class="face" src="${address(pic)}" alt="">` : ''}<div><h1>${inline(h.title, lang)}</h1>${h.sub ? `<p class="sub">${inline(h.sub, lang)}</p>` : ''}${h.contact ? `<p class="contact">${linesIn(h.contact).map((t) => `<span>${inline(t, lang)}</span>`).join('')}</p>` : ''}</div></header>`;
  if (type === 'plain' && !h.title) return '';
  const kicker = h.kicker ? `<p class="kicker">${inline(h.kicker, lang)}</p>` : '', m = [h.by, h.date].filter(Boolean).map((t) => `<span>${inline(t, lang)}</span>`).join('<span class="dot">·</span>');
  const text = `${kicker}<h1>${inline(h.title || '', lang)}</h1>${h.sub ? `<p class="sub">${inline(h.sub, lang)}</p>` : ''}${m ? `<p class="meta">${m}</p>` : ''}`;
  if (d.cover) return `<header class="cover"><div class="words">${mark}${text}</div><div class="art">${pic ? `<img src="${address(pic)}" alt="">` : art(d, W, Math.round(H * 0.5))}</div></header>`;
  if (look.top === 'band') return `<header class="head band"><div class="words">${mark}${text}</div><div class="art">${pic ? `<img src="${address(pic)}" alt="">` : art(d, Math.round(W * 0.36), W < 450 ? 140 : 190)}</div></header>`;
  return `<header class="head ${look.top}">${mark}<div class="words">${text}</div></header>${pic ? `<figure class="pic wide first"><img src="${address(pic)}" alt=""></figure>` : ''}`;
}

/** The measures that the page and the Word file share. */
function measures(d) {
  const { size: [W, H], type } = d, small = W < 450, tight = d.tight || 1, side = Math.round(small ? W * 0.09 : ['letter', 'agreement'].includes(type) ? W * 0.13 : type === 'cv' || W > H ? W * 0.075 : W * 0.108);
  const base = ({ cv: 9.8, invoice: 10, quote: 10, receipt: 10, newsletter: 10, agreement: 10.5, recipes: 11.8 }[type] || 10.7) * (small ? 0.88 : 1) * tight, beside = d.sides ? Math.round(W * 0.335) : 0;
  return Object.assign(d, { small, tight, side, base, wide: W - side * 2, beside, top: type === 'letter' ? 56 : 50, bottom: 50, big: { cv: 28, invoice: 30, quote: 30, receipt: 30 }[type] || (d.look.top === 'block' ? (small ? 25 : 33) : d.look.top === 'center' ? (small ? 23 : 29) : small ? 22 : 27) });
}

function style(d) {
  const { look: k, size: [W, H], type, small, side, base, tight, beside: col } = d, g = (n) => `${Math.round(n * tight * 100) / 100}pt`, serif = /Georgia|Cambria/.test(k.head), face = STACK[k.body], heads = STACK[k.head], weight = k.bold ? 700 : 600;
  const banded = k.top === 'band' && !['letter', 'cv'].includes(type) && !isBill(type), numbers = !['cv', 'letter'].includes(type) && !isBill(type), flat = d.cover || banded || type === 'cv', foot = plain(d.head.footer || '').replace(/["\\]/g, '\\$&');
  const corner = col ? `@top-left-corner{content:"";background:#${k.panel}}@top-left{content:"";background:#${k.panel};width:${col}pt}@bottom-left{content:"";background:#${k.panel};width:${col}pt}` : `@bottom-left{content:"${foot}";padding-left:${side}pt;font:8pt ${face};color:#${k.soft};white-space:nowrap}`;
  return `@page{size:${W}pt ${H}pt;margin:${d.top}pt 0 ${d.bottom}pt;${corner}@bottom-right{content:counter(page);padding-right:${side}pt;font:8.5pt ${face};color:#${k.soft}}}
@page:first{${flat ? 'margin-top:0;' : ''}${col && d.pagesSeen === 1 ? 'margin-bottom:0;' : ''}${d.cover ? 'margin-bottom:0;@bottom-left{content:""}' : ''}${!numbers || d.pagesSeen === 1 || d.cover ? '@bottom-right{content:""}' : ''}}
*{box-sizing:border-box}html{-webkit-print-color-adjust:exact}body{margin:0;font:${base}pt/1.46 ${face};color:#${k.ink};font-variant-numeric:lining-nums}
main{padding:0 ${side}pt}p{margin:0 0 ${g(7.5)};widows:2;orphans:2}p:has(+.t),p:has(+.chart),p:has(+ul),p:has(+ol){break-after:avoid}a{color:#${k.accent};text-decoration:none}mark{background:#FFF1B8;color:inherit;padding:0 2pt;border-radius:2pt}
h1,h2,h3,h4{font-family:${heads};font-weight:${weight};line-height:1.16;margin:0;break-after:avoid;break-inside:avoid;text-wrap:balance}
h1{font-size:${d.big}pt;letter-spacing:${serif ? 0 : '-.3pt'}}h2{font-size:${base * 1.52}pt;color:#${k.deep};margin:${g(20)} 0 ${g(6)}}h3{font-size:${base * 1.2}pt;color:#${k.deep};margin:${g(13)} 0 ${g(4)}}h4{font-size:${base * 1.04}pt;color:#${k.accent};margin:${g(9)} 0 ${g(3)}}
h2:first-child,h3:first-child,h4:first-child{margin-top:0}h2+h3{margin-top:${g(4)}}.fresh{break-before:page}h2.fresh{margin-top:0}
h2>.n,h3>.n{color:#${k.accent};margin-right:7pt}.clause{display:grid;grid-template-columns:30pt 1fr}.clause .n{color:#${k.soft};font-size:.94em}
ul,ol{margin:0 0 ${g(8)};padding:0 0 0 15pt}li{margin:0 0 ${g(2.8)};padding-left:1pt;break-inside:avoid}li::marker{color:#${k.accent};font-weight:700}li ul,li ol{margin:${g(2.5)} 0 0}hr{border:0;border-top:.75pt solid #${k.line};margin:${g(14)} 0}
.r{text-align:right;font-variant-numeric:tabular-nums lining-nums;white-space:nowrap}.under,figcaption{font-size:${base * 0.84}pt;color:#${k.soft};margin:${g(4)} 0 ${g(10)}}.credit:not(:first-child){margin-left:6pt}
table{border-collapse:collapse;width:100%}.t{margin:${g(6)} 0 ${g(12)}}.t th{font:700 ${base * 0.84}pt/1.25 ${face};text-align:left;color:#${k.deep};border-bottom:1.25pt solid #${k.deep};padding:0 7pt ${g(4)};vertical-align:bottom}.t th.r{text-align:right;white-space:normal}.t td{padding:${g(5)} 7pt;border-bottom:.5pt solid #${k.line};vertical-align:top}.t th:first-child,.t td:first-child{padding-left:0}.t th:last-child,.t td:last-child{padding-right:0}.t tr{break-inside:avoid}.t tfoot{display:table-row-group}.t tfoot td{font-weight:700;border-bottom:0;border-top:1pt solid #${k.deep};padding-top:${g(6)}}.small{font-size:.86em}
.sums{width:auto;min-width:46%;margin:${g(4)} 0 ${g(18)} auto;break-inside:avoid}.sums td{padding:${g(3)} 0 ${g(3)} 24pt}.sums td:first-child{padding-left:9pt}.sums .r,.goods td.r:last-child,.goods th.r:last-child{padding-right:9pt}.sums .quiet{color:#${k.soft};font-size:.88em}.sums .total td{background:#${k.deep};color:#fff;font-weight:700;font-size:1.16em;padding-top:${g(7)};padding-bottom:${g(7)}}
.box{background:#${k.panel};border-left:3pt solid #${k.accent};border-radius:0 ${k.corner}pt ${k.corner}pt 0;padding:${g(9)} 13pt ${g(10)};margin:${g(10)} 0 ${g(13)};break-inside:avoid}.box>:last-child,.cards>div>:last-child,.how li p:last-child,.steps li p:last-child,blockquote p{margin-bottom:0}.box.warning{border-color:#${k.second}}.label{font-weight:700;color:#${k.accent};margin-bottom:${g(2)}}.warning .label{color:#${k.ink}}
.figures{display:grid;grid-template-columns:repeat(var(--n),1fr);margin:${g(12)} 0 ${g(16)};break-inside:avoid}.figures>div{padding:0 12pt;border-left:.75pt solid #${k.line}}.figures>div:first-child{padding-left:0;border:0}.figures p{margin:0;line-height:1.32;font-size:.94em;color:#${k.soft}}.figures .big{font:${weight} var(--big)/1.12 ${heads};color:#${k.accent};margin-bottom:${g(3)};white-space:nowrap}
dl{margin:${g(6)} 0 ${g(12)}}dl>div{display:grid;grid-template-columns:${Math.round(d.wide * 0.29)}pt 1fr;gap:10pt;padding:${g(4.6)} 0;border-bottom:.5pt solid #${k.line};break-inside:avoid}dt{color:#${k.soft}}dd{margin:0;font-weight:600}
figure{margin:${g(10)} 0 ${g(14)};break-inside:avoid}.ct{font-weight:700;color:#${k.deep};margin-bottom:${g(5)}}.axis{font-size:.84em;color:#${k.soft};margin:0 0 2pt}.axis.x{text-align:right}.draw svg{display:block;width:100%;height:100%}
.pic img{display:block;width:100%;height:${Math.round(d.wide * 0.42)}pt;object-fit:cover;border-radius:${k.corner}pt}.pic.own img{object-fit:contain;height:${Math.round(d.wide * 0.3)}pt}.pic.left,.pic.right{width:38%;margin-top:3pt}.pic.left{float:left;margin-right:16pt}.pic.right{float:right;margin-left:16pt}.pic.left img,.pic.right img{height:${Math.round(d.wide * 0.3)}pt}.pic.small{width:46%;margin-left:auto;margin-right:auto}.pic.small img{height:${Math.round(d.wide * 0.26)}pt}.pic.first{margin:0 ${side}pt ${g(18)}}
.cards{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:18pt;margin:${g(10)} 0 ${g(14)}}.cards>div{border-top:2pt solid #${k.accent};padding-top:${g(8)};break-inside:avoid}.cards h4{color:#${k.deep};margin-top:0}
.entry{margin:0 0 ${g(10)};break-inside:avoid}.top{display:flex;justify-content:space-between;gap:12pt;align-items:baseline;margin-bottom:${g(2)}}.where{color:#${k.soft};margin-left:6pt}.when{color:#${k.soft};white-space:nowrap;font-size:.92em}.entry p{margin-bottom:${g(3)}}.entry ul{margin-bottom:0}
.steps{list-style:none;padding:0;counter-reset:s;margin:${g(8)} 0 ${g(12)}}.steps>li{counter-increment:s;display:grid;grid-template-columns:19pt 1fr;gap:9pt;padding:0 0 ${g(8)};margin:0}.steps>li::before{content:counter(s);width:19pt;height:19pt;border-radius:50%;background:#${k.accent};color:#fff;font:700 ${base * 0.86}pt/19pt ${face};text-align:center}.steps b{display:block}.how .steps{margin-top:0}
.times{margin:${g(8)} 0 ${g(14)}}.tm{display:grid;grid-template-columns:${small ? 52 : 92}pt 1fr;gap:12pt;padding:${g(6.5)} 0;border-bottom:.5pt solid #${k.line};break-inside:avoid}.clock{font-weight:700;color:#${k.accent};font-variant-numeric:tabular-nums}.tm ul{margin:${g(3)} 0 0}
.sign:first-child{margin-top:0}.sign{display:grid;grid-template-columns:repeat(2,1fr);gap:${g(16)} 34pt;margin:${g(30)} 0 0;break-inside:avoid}.sign p{margin:0 0 ${g(4)};font-size:.93em}.sign .ln{border-bottom:.75pt solid #${k.ink};height:${g(26)}}.sign .date{height:${g(20)}}
.checks{display:grid;grid-template-columns:1fr 1fr;gap:0 28pt}.checks h4:first-child{margin-top:${g(4)}}.check{list-style:none;padding:0;margin:${g(6)} 0 ${g(12)}}.check.pair{columns:2;column-gap:28pt}.check li{display:grid;grid-template-columns:11pt 1fr;gap:8pt;padding:${g(3.4)} 0;margin:0}.bx{width:10.5pt;height:10.5pt;border:1pt solid #${k.accent};border-radius:2pt;margin-top:${base * 0.16}pt}
.fill{display:grid;grid-template-columns:1fr 1fr;gap:${g(17)} 24pt;margin:${g(12)} 0 ${g(18)}}.fill>div{display:flex;flex-wrap:wrap;align-items:flex-end;gap:7pt;break-inside:avoid}.fill .wide{grid-column:1/-1}.fill i{flex:1;min-width:60pt;border-bottom:.75pt solid #${k.soft};height:15pt}.fill i.more{flex-basis:100%;height:${g(20)}}.lines{margin:${g(4)} 0 ${g(14)}}.lines i{display:block;height:${g(22)};border-bottom:.5pt solid #${k.soft}}
blockquote{margin:${g(14)} 0 ${g(16)};padding:0 0 0 15pt;border-left:2.5pt solid #${k.accent};font:italic ${base * 1.24}pt/1.4 ${heads};color:#${k.deep};break-inside:avoid}blockquote footer{font:${base * 0.9}pt/1.4 ${face};color:#${k.soft};margin-top:${g(4)}}
.sources{margin-top:${g(18)};border-top:.75pt solid #${k.line};padding-top:${g(9)};font-size:.88em}.sources a{color:inherit;word-break:break-word}
.recipe{margin:0 0 ${g(18)}}.recipe h2{font-size:${base * 1.9}pt;margin-bottom:${g(5)}}.recipe .about{color:#${k.soft}}.both{display:grid;grid-template-columns:34% 1fr;gap:22pt;margin-top:${g(10)}}.need{background:#${k.panel};border-radius:${k.corner}pt;padding:${g(12)} 13pt;align-self:start}.need ul{list-style:none;padding:0;margin:0}.need li{padding:${g(3)} 0;border-bottom:.5pt solid #${k.line};margin:0}.need li:last-child{border:0}.need h4,.how h4{margin:0 0 ${g(6)}}.how{padding-top:${g(12)}}
.dot{margin:0 6pt;opacity:.7}.lead{font-size:${base * 1.18}pt;line-height:1.42;color:#${k.deep};margin-bottom:${g(13)}}.columns{columns:${d.columns};column-gap:22pt}
.toc{margin:0 0 ${g(18)}}.toc a{display:flex;color:inherit;align-items:baseline;padding:${g(3)} 0}.toc a i{flex:1;border-bottom:1pt dotted #${k.soft};margin:0 6pt;opacity:.6}.toc .l2{padding-left:16pt;color:#${k.soft}}
.head{padding:0 ${side}pt;margin-bottom:${g(20)}}.head .sub{font-size:${base * 1.24}pt;color:#${k.soft};margin:${g(7)} 0 0;line-height:1.35}.kicker{font:700 ${base * 0.9}pt/1.3 ${face};color:#${k.accent};margin:0 0 ${g(6)}}.meta{margin:${g(9)} 0 0;color:#${k.soft};font-size:.92em}.logo{max-height:44pt;max-width:130pt;display:block;margin-bottom:10pt}
.head.rule .words{border-top:4pt solid #${k.accent};padding:${g(16)} 0 ${g(14)};border-bottom:.75pt solid #${k.line}}
.head.center{text-align:center}.head.center .words{padding:${g(6)} 0 ${g(16)};border-bottom:2.5pt double #${k.accent}}.head.center h1{color:#${k.deep}}.head.center .logo{margin:0 auto 10pt}
.head.block .words{position:relative}.head.block h1{line-height:1.04}.head.block .words::before{content:"";position:absolute;left:-${side}pt;top:2pt;width:${Math.round(side * 0.62)}pt;height:${small ? 24 : 30}pt;background:#${k.accent}}
.band{padding:0;display:grid;grid-template-columns:1fr 36%;background:#${k.deep};color:#fff;min-height:${small ? 130 : 172}pt;margin-bottom:${g(24)}}.band .words{padding:${small ? 26 : 38}pt 18pt ${small ? 20 : 28}pt ${side}pt;align-self:center}.band .kicker{color:#${k.onDeep[1]}}.band .sub,.band .meta{color:#fff;opacity:.86}.band .art{overflow:hidden;position:relative}.band .art svg,.band .art img{position:absolute;width:100%;height:100%;object-fit:cover}
.cover{height:${H}pt;background:#${k.deep};color:#fff;display:grid;grid-template-rows:1fr 50%;break-after:page}.cover .words{padding:${Math.round(H * 0.1)}pt ${side}pt 20pt}.cover h1{font-size:${small ? 29 : 40}pt;line-height:1.06}.cover .kicker{color:#${k.onDeep[1]};font-size:${base * 1.05}pt}.cover .sub{font-size:${base * 1.45}pt;line-height:1.35;margin:${g(12)} 0 0;opacity:.88}.cover .meta{color:#fff;opacity:.8;margin-top:16pt}.cover .art{overflow:hidden}.cover .art svg,.cover .art img{width:100%;height:100%;object-fit:cover;display:block}
.bill,.letter{padding:0 ${side}pt}.bill{margin-bottom:${g(16)}}.row{display:flex;justify-content:space-between;gap:24pt}.bill h1{color:#${k.deep}}.bill .sub{color:#${k.soft};margin:${g(4)} 0 0}.from span,.to span{display:block}.from .first,.to .first{font-weight:700}.from{text-align:right;font-size:.94em;line-height:1.42}.bill .from .logo{margin-left:auto}.bill .row:first-child{padding-bottom:${g(16)};border-bottom:3pt solid #${k.accent}}.low{margin-top:${g(20)}}.to{line-height:1.42}.about{width:auto}.bill .about td{padding:0 0 ${g(3)} 16pt}.bill .about td:first-child{color:#${k.soft}}.bill .about td:last-child{text-align:right;font-weight:600}.bill .subject{margin:${g(22)} 0 0;font-weight:700;font-size:1.1em}
.letter .from{padding-bottom:${g(10)};border-bottom:1.5pt solid #${k.accent};margin-bottom:${g(30)};display:flex;flex-wrap:wrap;gap:0 12pt;align-items:baseline;text-align:left;color:#${k.soft}}.letter .from .first{font:${weight} 15pt/1.2 ${heads};color:#${k.deep};flex:1 0 100%;margin-bottom:3pt}.letter .to{margin-bottom:${g(22)}}.letter .to .first{font-weight:400}.letter .date{margin-bottom:${g(18)}}.letter .subject{font-weight:700;font-size:1.06em;margin-bottom:${g(14)}}.closing{margin-top:${g(16)};break-inside:avoid}.closing .room{height:${g(38)}}
.cv{display:flex;gap:18pt;align-items:center;padding:${g(32)} ${side}pt ${g(22)};background:#${k.deep};color:#fff;position:relative;z-index:1}.cv .sub{font-size:${base * 1.28}pt;margin:${g(3)} 0 0;color:#${k.onDeep[1]}}.contact{margin:${g(9)} 0 0;font-size:.95em;display:flex;flex-wrap:wrap;gap:2pt 16pt}.cv a{color:inherit}.face{width:74pt;height:74pt;border-radius:50%;object-fit:cover;flex:none}.cv mark,.band mark,.cover mark{color:#222}
.sheet{padding-top:${g(20)}}.two{display:grid;grid-template-columns:${col}pt 1fr}.tint{position:fixed;left:0;top:0;bottom:0;width:${col}pt;background:#${k.panel}}.two>div{position:relative}.two .in{padding:${g(20)} ${Math.round(side * 0.55)}pt 0 ${side}pt}.two .out{padding:${g(20)} ${side}pt 0 ${Math.round(side * 0.7)}pt}.cvh h2{font-size:${base * 1.24}pt;margin-top:${g(17)};border-bottom:.75pt solid #${k.line};padding-bottom:${g(3.5)};margin-bottom:${g(8)}}.cvh h2:first-child{margin-top:0}.in ul{list-style:none;padding:0}.in li{margin-bottom:${g(4)}}.in dl>div{display:block}.in dd{font-weight:400}`;
}

const body = (list, d) => list.map((b) => BLOCK[b.kind](b, d)).join('\n');
/** Whether it runs across all columns of a newsletter. */
const across = (b) => ['columns', 'figures', 'times', 'fill', 'sign', 'recipe', 'items', 'page'].includes(b.kind) || (b.kind === 'picture' && b.place === 'wide' && b.fields.place === 'wide') || (b.kind === 'table' && b.rows[0].length > 3);
/** The headings that a table of contents names. */
const headings = (d) => d.blocks.filter((b) => (b.kind === 'h' && b.level < 3) || (b.kind === 'recipe' && b.args[0]));
/** The parts of a newsletter: [{ wide, list }] */
function stretches(d) {
  const out = [];
  for (const b of d.blocks) { const wide = across(b); if (out.at(-1)?.wide !== wide) out.push({ wide, list: [] }); out.at(-1).list.push(b); }
  return out;
}
/** What is marked "| side", and the rest. */
function beside(d) {
  const parts = [[], []];
  let to = 1;
  for (const b of d.blocks) { if (b.kind === 'h' && b.level === 1) to = b.how.includes('side') ? 0 : 1; parts[to].push(b); }
  return parts;
}
const signer = (d) => d.head.by || linesIn(d.head.from)[0] || '';

/** @param d the model of ./build.js, with pictures: what ../pictures.js has gathered, and where: { h12: 3 }, the pages of the headings  @returns the page */
function page(d) {
  measures(d);
  const styles = style(d), { head: h, lang, type } = d, first = head(d), lead = h.lead ? `<p class="lead">${inline(h.lead, lang)}</p>` : '';
  let main;
  if (d.sides) {
    const [side, rest] = beside(d);
    main = `<div class="tint"></div>${first}<div class="two cvh"><div class="in">${body(side, d)}</div><div class="out">${lead}${body(rest, d)}</div></div>`;
  } else {
    const list = headings(d), toc = d.contents && list.length > 2 ? `<nav class="toc"><h2>${esc(d.say.contents)}</h2>${list.map((b) => `<a class="l${b.level || 1}" href="#h${b.line}">${b.n ? `${b.n}&ensp;` : ''}${inline(b.text || b.args[0], lang)}<i></i><span>${d.where?.[`h${b.line}`] || ''}</span></a>`).join('')}</nav>` : '';
    const text = d.columns > 1 ? stretches(d).map((r) => (r.wide ? body(r.list, d) : `<div class="columns">${body(r.list, d)}</div>`)).join('') : body(d.blocks, d);
    const closing = type === 'letter' ? `<div class="closing"><p>${inline(h.closing || '', lang)}</p><div class="room"></div><p>${inline(signer(d), lang)}</p></div>` : '';
    main = `${first}<main class="${type === 'cv' ? 'sheet cvh' : ''}">${lead}${toc}${text}${closing}</main>`;
  }
  const marks = `<nav style="position:absolute;left:0;top:0;font-size:1px;line-height:1px;opacity:.01">${[...headings(d).map((b) => `h${b.line}`), 'end'].map((id) => `<a href="#${id}">&nbsp;</a>`).join('')}</nav>`; // where things came to lie is read from these, see ./print.js
  return `<!doctype html><html lang="${esc(lang)}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${esc(plain(h.title || h.subject || d.say[type] || ''))}</title><style>${styles}</style></head><body>${marks}${main}<i id="end"></i></body></html>`;
}

module.exports = { page, measures, art, chartOf, cited, labelOf, field, linesOf, linesIn, about, isBill, across, headings, stretches, beside, signer, esc };
