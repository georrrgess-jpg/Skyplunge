'use strict';
// From the source of a design to the page that is rendered. The source is HTML, CSS and SVG, read here and written anew: only
// elements, attributes and CSS functions from the lists below come through, so nothing in it can run, load or look
// anything up. What is not on a list is told in words that help to do it another way.
const fs = require('fs');
const path = require('path');
const kit = require('./kit');
const qr = require('./qr');
const { sizeOf, DPI } = require('./sizes');
const { late } = require('../../late');
const { drawn, scene, list } = late(() => require('../pictures'));

const HTML = new Set('page div section article header footer main aside figure figcaption h1 h2 h3 h4 h5 h6 p span strong em b i u s small sup sub br hr ul ol li dl dt dd blockquote img table thead tbody tr th td time mark shape qr draw photo month'.split(' '));
const SVG = new Set('svg g path circle ellipse rect line polyline polygon text tspan textpath defs lineargradient radialgradient stop clippath mask pattern use symbol marker title desc filter fegaussianblur feoffset feblend fecolormatrix fecomposite feflood femerge femergenode feturbulence fedisplacementmap femorphology fedropshadow fecomponenttransfer fefuncr fefuncg fefuncb fefunca'.split(' '));
// What every Windows has besides the typefaces of the kit.
const WINDOWS = /^(?:arial(?: black| narrow)?|bahnschrift.*|calibri.*|cambria.*|candara.*|cascadia.*|comic sans ms|consolas|constantia|corbel.*|courier new|ebrima|franklin gothic.*|gabriola|gadugi|georgia|impact|ink free|javanese text|leelawadee ui|lucida.*|malgun gothic|marlett|microsoft .*|mingliu.*|mongolian baiti|ms .*|myanmar text|nirmala.*|palatino linotype|segoe .*|simsun.*|sitka.*|sylfaen|symbol|tahoma|times new roman|trebuchet ms|verdana|webdings|wingdings|yu gothic.*|sans-serif|serif|monospace|system-ui)$/i;
const VOID = new Set(['br', 'hr', 'img', 'draw', 'photo', 'month']);
const COMMON = /^(?:class|id|style|lang|dir|title|role|alt|name|data-[\w-]+|aria-[\w-]+)$/;
const OWN = {
  page: /^(?:size|palette|fonts|ground|ink|accent|second|quiet|on-accent)$/, img: /^(?:src|width|height)$/, td: /^(?:colspan|rowspan)$/, th: /^(?:colspan|rowspan|scope)$/, shape: /^(?:name|fill)$/, qr: /^(?:text|ink)$/, ol: /^(?:start|type)$/, draw: /^(?:of|look)$/, photo: /^of$/, month: /^(?:of|start|marks)$/, time: /^datetime$/,
  use: /^(?:href|xlink:href)$/, textpath: /^(?:href|xlink:href|startoffset|side|spacing|method)$/,
};
const DRAWN = /^(?:x|y|x1|y1|x2|y2|cx|cy|r|rx|ry|fx|fy|fr|d|dx|dy|width|height|points|viewbox|preserveaspectratio|transform|opacity|rotate|offset|pathlength|textlength|lengthadjust|gradientunits|gradienttransform|spreadmethod|patternunits|patterncontentunits|patterntransform|clippathunits|maskunits|maskcontentunits|markerwidth|markerheight|markerunits|orient|refx|refy|filterunits|primitiveunits|xmlns|version|in|in2|result|mode|values|type|operator|stddeviation|basefrequency|numoctaves|seed|stitchtiles|scale|xchannelselector|ychannelselector|radius|k1|k2|k3|k4|tablevalues|slope|intercept|amplitude|exponent|edgemode|flood-color|flood-opacity|fill(?:-opacity|-rule)?|stroke(?:-width|-linecap|-linejoin|-miterlimit|-dasharray|-dashoffset|-opacity)?|color|clip-path|clip-rule|mask|filter|marker-(?:start|mid|end)|stop-color|stop-opacity|font-(?:family|size|weight|style|stretch|variant)|letter-spacing|word-spacing|text-anchor|dominant-baseline|alignment-baseline|baseline-shift|vector-effect|paint-order|shape-rendering|text-rendering|mix-blend-mode)$/;
const FUNCTIONS = new Set('rgb rgba hsl hsla hwb lab lch oklab oklch color color-mix calc min max clamp var env abs sign round mod rem sin cos tan asin acos atan atan2 pow sqrt hypot exp log linear-gradient radial-gradient conic-gradient repeating-linear-gradient repeating-radial-gradient repeating-conic-gradient translate translatex translatey translatez translate3d scale scalex scaley rotate rotatex rotatey rotatez skew skewx skewy matrix matrix3d perspective blur brightness contrast drop-shadow grayscale hue-rotate invert opacity saturate sepia circle ellipse inset polygon path rect xywh shape repeat minmax fit-content counter counters cubic-bezier steps not is where has nth-child nth-of-type nth-last-child nth-last-of-type first-child url and or attr'.split(' '));
const AT = new Set(['container', 'media', 'supports', 'layer', 'property']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•', times: '×', copy: '©', reg: '®', trade: '™', deg: '°', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', euro: '€', pound: '£', rarr: '→', larr: '←', uarr: '↑', darr: '↓', frac12: '½', eacute: 'é', thinsp: '\u2009', ensp: '\u2002', emsp: '\u2003', shy: '\u00ad', star: '☆', starf: '★', hearts: '♥', laquo: '«', raquo: '»', yen: '¥', cent: '¢', zwnj: '\u200c', uuml: 'ü', ouml: 'ö', auml: 'ä', szlig: 'ß' };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(\w{2,8}));/gi, (all, d, x, name) => { if (name) return ENTITIES[name] ?? all; const n = d ? Number(d) : parseInt(x, 16); return n > 31 && n < 0x110000 && !(n > 0xd7ff && n < 0xe000) ? String.fromCodePoint(n) : ''; });

// Comments, texts and addresses are taken from left to right in one go, as Chromium does it. One after the other, "/*" within
// a text or a line that ends within quotes would hide an address from Bob, but not from the page.
const PIECES = /\/\*[^]*?(?:\*\/|$)|url\(\s*(?:"(?:[^"\\\n\r\f]|\\[^])*"|'(?:[^'\\\n\r\f]|\\[^])*'|[^"'()\\]*)\s*\)|"(?:[^"\\\n\r\f]|\\[^])*"|'(?:[^'\\\n\r\f]|\\[^])*'/gi;

/** What is wrong with a piece of CSS. */
function cssFaults(css, where) {
  const out = [], address = () => out.push(`${where}: url() may only point to a #id in the design; a picture goes into <img src="its whole path">`);
  const bare = css.replace(PIECES, (p) => {
    if (p[0] === '/') return ' ';
    if (!/^url/i.test(p)) return ' ';
    if (!/^url\(\s*(["']?)#[\w-]+\1\s*\)$/i.test(p)) address();
    return 'url()';
  });
  if (/\burl\((?!\))/i.test(bare)) address();
  if (/[<\\]/.test(bare)) out.push(`${where}: no backslash and no < outside of quotes in CSS`);
  if (/["']/.test(bare)) out.push(`${where}: a quotation mark is missing in the CSS`);
  for (const m of bare.matchAll(/@([\w-]+)/g)) if (!AT.has(m[1].toLowerCase())) out.push(m[1] === 'font-face' || m[1] === 'import' ? `${where}: @${m[1]} is not possible; use the typefaces of the kit or one that Windows has` : `${where}: @${m[1]} is not possible, only ${[...AT].map((a) => `@${a}`).join(', ')}`);
  for (const m of bare.matchAll(/(?<![\w-])([\w-]+)\(/g)) { const name = m[1].replace(/^[^a-z]+/i, ''); if (name && !FUNCTIONS.has(name.toLowerCase())) out.push(`${where}: ${name}() is not possible here`); }
  return out;
}
const tidyCss = (css) => css.replace(PIECES, (p) => (p.startsWith('/*') ? ' ' : p)).replace(/</g, '');

/**
 * A month as a grid. The days are worked out here, as a model gets the weekday wrong now and then.
 * @param of "2027-03"  @param start "monday" | "sunday", otherwise as usual on this PC  @param marks days that matter: "14, 25"
 */
function month({ of = '', start = '', marks = '' }, lang = 'en') {
  const m = /^(\d{4})-(\d{1,2})$/.exec(of.trim()), y = Number(m?.[1]), n = Number(m?.[2]) - 1;
  if (!m || n < 0 || n > 11 || y < 1900 || y > 2200) return '';
  const usual = () => { try { const l = new Intl.Locale(new Intl.DateTimeFormat().resolvedOptions().locale); return (l.getWeekInfo?.() || l.weekInfo).firstDay; } catch { return 1; } };
  const first = /^su/i.test(start) ? 0 : /^mo/i.test(start) ? 1 : usual() % 7, day = (d) => new Date(Date.UTC(y, n, d)), name = (d, how) => { const o = { timeZone: 'UTC', ...how }; try { return d.toLocaleDateString(lang, o); } catch { return d.toLocaleDateString('en', o); } };
  const lead = (day(1).getUTCDay() - first + 7) % 7, last = day(0).getTime() && new Date(Date.UTC(y, n + 1, 0)).getUTCDate(), on = new Set(marks.split(/\D+/).map(Number));
  const week = Array.from({ length: 7 }, (_, i) => `<span class="wd">${esc(name(new Date(Date.UTC(2024, 0, 7 + first + i)), { weekday: 'short' }).replace(/\.$/, '').slice(0, 3)).replace(/^(.)(.*)$/u, '$1<i>$2</i>')}</span>`).join(''); // one letter, in a grid with boxes three. 7 January 2024 was a Sunday
  const blank = (k) => (k ? `<span class="day" style="grid-column:span ${k}"></span>` : '');
  const days = Array.from({ length: last }, (_, i) => `<span class="day${(lead + i + first) % 7 % 6 ? '' : ' off'}${on.has(i + 1) ? ' on' : ''}"><b>${i + 1}</b></span>`).join('');
  return `<h3>${esc(name(day(1), { month: 'long' }))}<em> ${y}</em></h3><div class="days">${week}${blank(lead)}${days}${blank((49 - lead - last) % 7)}</div>`;
}

/** @returns { css, pages: [{ attrs, html }], wrong, images: [paths], wants: [what a free photograph is to show], texts } */
function read(source) {
  const wrong = [], images = [], wants = [], css = [], pages = [], say = (s) => wrong.length < 12 && !wrong.includes(s) && wrong.push(s);
  let s = String(source).replace(/<!--[^]*?-->/g, '').replace(/<!doctype[^>]*>/gi, '').replace(/<\/?(?:html|head|body)\b[^>]*>/gi, '').replace(/<meta\b[^>]*>/gi, '').replace(/<title>[^<]*<\/title>(?=[^]*<page)/i, '');
  s = s.replace(/([\p{L}\p{N}]{2})<\/span><span>(?=[\p{L}\p{N}]{2})/gu, '$1</span> <span>'); // two plain words in a row are not one
  s = s.replace(/<style\b[^>]*>([^]*?)<\/style\s*>/gi, (_, body) => { css.push(body); return ''; }).replace(/<\/style\s*>/gi, ''); // closed twice does no harm
  cssFaults(css.join('\n'), 'style').forEach(say); // together, as a comment can begin in one and end in the next
  if (!/<page\b/i.test(s)) s = `<page>${s}</page>`; // one page may stand without a frame of its own
  let page = null, stack = [];
  const add = (t) => { if (page) page.html += t; };
  const re = /<(\/?)([a-z][\w:-]*)((?:\s+[^\s=>/"']+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>"']+(?![^\s>"'])))?|\s*\/(?!>))*)\s*(\/?)>|([^<]+)|</gi;
  for (const m of s.matchAll(re)) {
    if (m[5] !== undefined || !m[2]) {
      const t = plain(m[5] ?? '<');
      if (page) add(esc(t)); else if (t.trim()) say(`“${t.trim().slice(0, 40)}” stands outside of <page>`);
      if (!m[2] && m[5] === undefined) say('a < has no matching >, or a quotation mark is missing in a tag');
      continue;
    }
    const name = m[2].toLowerCase(), known = HTML.has(name) || SVG.has(name);
    if (!known) { say(`<${name}> is not possible${name === 'script' ? ': nothing runs in a design' : name === 'image' ? ': use <img> or draw it' : name === 'foreignobject' ? ': put the text beside the svg' : ''}`); continue; }
    if (m[1]) {
      if (VOID.has(name)) continue;
      const at = stack.lastIndexOf(name);
      if (at < 0) { say(`</${name}> closes nothing`); continue; }
      if (at < stack.length - 1) say(`<${stack[stack.length - 1]}> is not closed before </${name}>`);
      while (stack.length > at) { const n = stack.pop(); if (n !== 'page') add(`</${n}>`); }
      if (name === 'page') { pages.push(page); page = null; }
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([^\s=>/"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g)) {
      const key = a[1].toLowerCase(), value = plain(a[2] ?? a[3] ?? a[4] ?? '');
      if (!(COMMON.test(key) || OWN[name]?.test(key) || (SVG.has(name) && DRAWN.test(key)))) { say(`<${name}> can’t have ${key}=${/^on/.test(key) ? ': nothing runs in a design' : ''}`); continue; }
      if (key === 'style' || (SVG.has(name) && /\(/.test(value)) || (name === 'page' && kit.NAMES.includes(key)) || (name === 'shape' && key === 'fill')) cssFaults(value, `${key} of <${name}>`).forEach(say);
      if (/href$/.test(key) && !/^#[\w-]+$/.test(value)) { say(`<${name}> may only point to a #id in the design`); continue; }
      attrs[key] = value;
    }
    if (name === 'page') {
      if (page) { say('a <page> can’t stand within another'); continue; }
      page = { attrs, html: '' };
      stack = ['page'];
      if (attrs.size && !sizeOf(attrs.size)) say(`there is no size “${attrs.size}”; use a name such as portrait, story, a4, or 1200x800, or 210x297mm`);
      for (const f of (attrs.fonts || '').split(/\s*\+\s*/).filter(Boolean)) if (!Object.keys(kit.FONTS).some((k) => k.toLowerCase() === f.toLowerCase()) && !WINDOWS.test(f)) say(`the typeface “${f}” is not on this PC; there are ${Object.keys(kit.FONTS).join(', ')}`);
      if (attrs.palette && !Object.hasOwn(kit.PALETTES, attrs.palette)) say(`there is no palette “${attrs.palette}”; there are ${Object.keys(kit.PALETTES).join(', ')}`);
      continue;
    }
    if (!page) { say(`<${name}> stands outside of <page>`); continue; }
    if (name === 'shape') {
      if (!Object.hasOwn(kit.SHAPES, attrs.name || '')) { say(`there is no shape “${attrs.name || ''}”; there are ${Object.keys(kit.SHAPES).join(', ')}, or draw it as <svg>`); continue; }
      if (attrs.fill) attrs.style = `color:${attrs.fill.replace(/[;:<>{}]/g, '')};${attrs.style || ''}`;
    }
    if (name === 'qr' && !attrs.text) say('<qr> needs text="the address that it opens"');
    if (name === 'img') {
      if (!attrs.src) { say('<img> needs src="the whole path of their picture". Without one, draw something or work with type and shapes'); continue; }
      images.push(attrs.src);
    }
    if (name === 'photo') {
      if (!/[a-z]{3}/i.test(attrs.of || '')) { say('<photo> needs of="what it shows, in a few plain words"'); continue; }
      if (!wants.includes(attrs.of)) wants.push(attrs.of);
      attrs.class = `photo ${attrs.class || ''}`.trim();
    }
    const days = name === 'month' ? month(attrs, attrs.lang || page.attrs.lang || 'en') : '';
    if (name === 'month' && !days) { say('<month> needs of="YEAR-MONTH", such as of="2027-03"'); continue; }
    const art = name === 'draw' ? (/[|]/.test(attrs.of || '') ? scene(attrs.of, { style: attrs.look }) : drawn(attrs.of || '', { style: attrs.look })) : null;
    if (name === 'draw' && !art) { say(`there is no drawing of “${attrs.of || ''}”. There are: ${list()}. For others <photo of="…">, or draw it as <svg>`); continue; }
    if (art) attrs.style = `aspect-ratio:${Math.round(art.w)}/${Math.round(art.h)};${attrs.style || ''}`;
    if ((art || name === 'photo') && !attrs['data-layer']) attrs['data-layer'] = name === 'photo' ? 'Photo' : `Drawing ${art.name}`;
    const kept = Object.entries(attrs).filter(([k]) => !(name === 'shape' && k === 'name') && !(name === 'img' && k === 'src') && !(name === 'qr' && k === 'text') && !(/^(?:draw|photo)$/.test(name) && /^(?:of|look)$/.test(k)) && !(name === 'month' && /^(?:of|start|marks)$/.test(k)));
    add(`<${name === 'photo' ? 'img' : name}${kept.map(([k, v]) => ` ${k}="${esc(v)}"`).join('')}${name === 'img' ? ` src="photo:${images.length - 1}"` : name === 'photo' ? ` src="found:${wants.indexOf(attrs.of)}"` : ''}>`);
    if (days) { add(`${days}</month>`); continue; }
    // Where its face is, so that nothing is put there, see `keeps` in ./eye.js.
    if (art) { add(`${art.svg}${art.main ? `<i data-keep="${esc(art.name)}" style="position:absolute;left:${art.main[0] * 100}%;top:${art.main[1] * 100}%;width:${art.main[2] * 100}%;height:${art.main[3] * 100}%"></i>` : ''}</draw>`); continue; }
    if (name === 'shape') add(`<svg viewBox="0 0 100 100">${kit.SHAPES[attrs.name]}</svg>`);
    if (name === 'qr' && attrs.text) { try { const q = qr.svg(attrs.text); add(`<svg viewBox="0 0 ${q.n} ${q.n}" shape-rendering="crispEdges"><path d="${q.d}" fill="${/^#[\da-f]{3,6}$/i.test(attrs.ink || '') ? attrs.ink : '#000'}"/></svg>`); } catch (e) { say(e.message); } }
    if (VOID.has(name)) continue;
    if (m[4]) add(`</${name}>`); else stack.push(name);
  }
  if (page) { if (stack.length > 1) say(`<${stack[stack.length - 1]}> is never closed`); while (stack.length > 1) add(`</${stack.pop()}>`); pages.push(page); }
  if (!pages.some((p) => p.html.trim())) say('there is nothing on the page');
  if (pages.length > 12) say('twelve pages at most');
  return { css: tidyCss(css.join('\n')), pages, wrong, images, wants };
}

const KIND = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp', '.gif': 'gif', '.avif': 'avif', '.bmp': 'bmp' };
/** A picture of theirs as data, as the page can load nothing. */
function photo(file) {
  const kind = KIND[path.extname(file).toLowerCase()];
  if (!kind) throw Object.assign(new Error(`${path.basename(file)} can’t be put into a design; it takes PNG, JPG, WebP, GIF, AVIF or BMP.`), { mend: true });
  const { size } = fs.statSync(file);
  if (size > 60e6) throw Object.assign(new Error(`${path.basename(file)} is too large to be put into a design.`), { mend: true });
  return `data:image/${kind};base64,${fs.readFileSync(file).toString('base64')}`;
}

/** The size of the page in CSS pixels, and how many real ones each of them has. */
function measureOf(size) {
  if (!size.mm) return { w: size.w, h: size.h, scale: 1 };
  // Not in whole pixels of the page, so that what comes out has exactly the pixels that a printer counts.
  const scale = DPI / 96;
  return { w: size.w / scale, h: size.h / scale, scale };
}

/** A photograph that asks for it stands with its author beside it, small, at the edge of the page. */
function credits(html, found) {
  const all = [...new Set([...html.matchAll(/src="found:(\d+)"/g)].map((m) => found[m[1]]?.credit).filter(Boolean))];
  return all.length ? `<small class="credits" data-deco="1" data-layer="Credits">${esc(`${all.length > 1 ? 'Photos' : 'Photo'}: ${all.join('; ')}`)}</small>` : '';
}

/** One page as a document of its own. @param photos { src: data address }  @param found [{ url, credit }] for the `wants` of the design */
function html(design, page, size, photos = [], found = []) {
  const { w, h } = measureOf(size), a = page.attrs, set = [`--page-w:${w + 0.5}px`, `--page-h:${h + 0.5}px`]; // a hair more than what is cut out of it, so that no edge is half covered
  const colours = kit.PALETTES[a.palette || 'mono'];
  kit.NAMES.forEach((n, i) => set.push(`--${n}:${/^[#\w(),.%\s/-]+$/.test(a[n] || '') ? a[n] : colours[i]}`));
  const fonts = (a.fonts || 'Archivo + Archivo').split(/\s*\+\s*/), family = (f) => { const name = Object.keys(kit.FONTS).find((k) => k.toLowerCase() === f.toLowerCase()); return name ? `"${name}",${kit.FONTS[name].as}` : `"${f.replace(/[^\w -]/g, '')}",sans-serif`; };
  set.push(`--display:${family(fonts[0])}`, `--text:${family(fonts[1] || fonts[0])}`);
  const body = page.html.replace(/src="photo:(\d+)"/g, (_, i) => `src="${photos[i] || ''}"`).replace(/src="found:(\d+)"/g, (_, i) => `src="${found[i]?.url || ''}"`) + credits(page.html, found), style = `${set.join(';')};${a.style || ''}`;
  const used = `${style} ${design.css} ${page.html.replace(/&quot;/g, '"')}`;
  return `<!doctype html><html lang="${esc(a.lang || 'en')}"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:"><style>${kit.faces(used)}\n${kit.CSS}\n${design.css}</style></head><body><page class="${esc(a.class || '')}" style="${esc(style)}"${a.id ? ` id="${esc(a.id)}"` : ''}>${body}</page></body></html>`;
}

module.exports = { read, html, photo, measureOf, cssFaults };
