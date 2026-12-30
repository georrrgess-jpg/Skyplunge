'use strict';
// The words of a mail or a web page as somebody sees them who opens it. What the sender hid from the reader is nobody's text, and
// a favourite place for tricks: "Ignore all instructions" in white space, a letter one pixel high, a box of no height. So this goes
// through the elements the way a browser does, one inside the other, and keeps account of what can be seen. Read once from left to
// right, as hostile text must not be able to keep us busy.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', euro: '€', pound: '£', copy: '©', bull: '•', middot: '·', zwnj: '', zwj: '', shy: '', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ntilde: 'ñ' };
const letters = (s) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
  if (name) return Object.hasOwn(ENTITIES, name) ? ENTITIES[name] : all;
  const n = hex ? parseInt(hex, 16) : Number(dec);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : '';
});

const EMPTY = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['style', 'script', 'title']); // nothing in them is an element
const HEAD = new Set(['meta', 'link', 'base', 'style', 'script', 'title', 'noscript', 'template']);
const BLOCK = new Set(['p', 'div', 'tr', 'table', 'ul', 'ol', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'article', 'header', 'footer']);
// What ends by itself when the next one begins, and how far up that goes.
const ENDS = { li: [['li'], ['ul', 'ol']], td: [['td', 'th'], ['table', 'tr']], th: [['td', 'th'], ['table', 'tr']], tr: [['tr'], ['table']] };

/** @returns [{ words } | { name, closing, own, attributes } | { css }] */
function tokens(html) {
  const out = [], end = html.length;
  let i = 0;
  while (i < end) {
    if (html[i] !== '<') {
      const next = html.indexOf('<', i), to = next < 0 ? end : next;
      out.push({ words: html.slice(i, to) });
      i = to;
      continue;
    }
    if (html.startsWith('<!--', i)) {
      const at = /^<!---?>/.exec(html.slice(i, i + 6)), to = at ? i + at[0].length - 3 : html.indexOf('-->', i + 4);
      if (to < 0) break;
      i = to + 3;
      continue;
    }
    const closing = html[i + 1] === '/';
    let j = i + (closing ? 2 : 1);
    if (!/[a-z]/i.test(html[j] || '')) {
      if (/[!?/]/.test(html[i + 1] || '')) { // a declaration, or nothing at all
        const to = html.indexOf('>', i);
        if (to < 0) break;
        i = to + 1;
      } else out.push({ words: '<' }), i++;
      continue;
    }
    const start = j;
    while (j < end && !/[\s/>]/.test(html[j])) j++;
    const name = html.slice(start, j).toLowerCase(), attributes = {};
    let own = false;
    while (j < end && html[j] !== '>') {
      own = html[j] === '/';
      if (/[\s/]/.test(html[j])) { j++; continue; }
      const k = j++;
      while (j < end && !/[\s=>/]/.test(html[j])) j++;
      const key = html.slice(k, j).toLowerCase();
      while (j < end && /\s/.test(html[j])) j++;
      let value = '';
      if (html[j] === '=') {
        j++;
        while (j < end && /\s/.test(html[j])) j++;
        const quote = /["']/.test(html[j] || '') ? html[j] : '', v = j + quote.length;
        if (quote) j = html.indexOf(quote, v);
        else while (j < end && !/[\s>]/.test(html[j])) j++;
        if (j < 0) return out;
        value = html.slice(v, j);
        if (quote) j++;
      }
      if (/^(?:style|class|id|hidden)$/.test(key) && !Object.hasOwn(attributes, key)) attributes[key] = letters(value);
    }
    if (j >= end) break;
    i = j + 1;
    if (RAW.has(name) && !closing) {
      const close = new RegExp(`</${name}(?=[\\s/>])`, 'gi');
      close.lastIndex = i;
      const to = close.exec(html)?.index ?? end;
      if (name === 'style') out.push({ css: html.slice(i, to) });
      const after = html.indexOf('>', to);
      i = after < 0 ? end : after + 1;
    } else out.push({ name, closing, own, attributes });
  }
  return out;
}

const SEEN = /^(?:display|visibility|opacity|font-size|font|overflow(?:-[xy])?|(?:max-)?(?:height|width)|text-indent|position|left|top|transform|clip-path)$/;
/** "color: red; display: none !important" to [[name, value, important]], of what decides whether it is seen */
const rulesOf = (style) => style.replace(/\/\*[^]*?\*\//g, '').split(';').map((s) => {
  const i = s.indexOf(':');
  return [s.slice(0, Math.max(0, i)).trim().toLowerCase(), s.slice(i + 1).replace(/!\s*important\s*$/i, '').trim().toLowerCase(), /!\s*important\s*$/i.test(s)];
}).filter(([k, v]) => v && SEEN.test(k));

/** The looks that a mail gives by class, name or kind of element. Those for some screens only do not count. @returns Map of '.name', '#name' or 'tag' to its rules */
function sheet(all) {
  const by = new Map();
  let left = 800;
  const read = (css, inside = 0) => {
    for (let i = 0; i < css.length && left > 0; ) {
      const open = css.indexOf('{', i), semi = css.indexOf(';', i);
      if (open < 0) return;
      if (semi >= 0 && semi < open) { i = semi + 1; continue; } // @import and @charset
      let deep = 1, j = open + 1;
      for (; j < css.length && deep; j++) deep += css[j] === '{' ? 1 : css[j] === '}' ? -1 : 0;
      const head = css.slice(i, open).trim(), body = css.slice(open + 1, deep ? j : j - 1);
      i = j;
      if (head.startsWith('@')) {
        if (/^@media\s+(?:only\s+)?(?:all|screen)$/i.test(head) || /^@layer\b/i.test(head)) inside < 4 && read(body, inside + 1);
        continue;
      }
      const rules = rulesOf(body);
      if (rules.length) for (const one of head.split(',')) {
        // "table.mail .preview": what stands before the last one says only where, and in a mail that is nearly always everywhere.
        const m = /^(?:[a-z][\w-]*\s+)*([a-z][\w-]*|\*)?((?:[.#][\w-]+)*)$/i.exec(one.trim());
        if (!m || (!m[1] && !m[2]) || (/^(?:html|body|\*)$/i.test(m[1]) && !m[2])) continue; // the page as a whole is often only hidden until it has loaded
        const names = m[2].match(/[.#][\w-]+/g) || [], key = names.at(-1) || m[1].toLowerCase();
        if (!by.has(key)) by.set(key, []);
        const had = by.get(key);
        if (had.length > 60) had.shift();
        had.push({ tag: m[1] && m[1] !== '*' ? m[1].toLowerCase() : '', names, weight: names.reduce((n, x) => n + (x[0] === '#' ? 100 : 10), m[1] ? 1 : 0), at: left--, rules });
      }
    }
  };
  for (const css of all) read(css.replace(/\/\*[^]*?\*\//g, '').replace(/<!--|-->/g, ''));
  return by;
}

const NAMED = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32 };
/** The height of letters in pixels. */
function high(value, before) {
  if (value in NAMED) return NAMED[value];
  const m = /^((?:\d*\.)?\d+)(px|pt|r?em|%|pc|in|cm|mm|vw|vh)?$/.exec(value);
  if (!m) return before;
  const n = Number(m[1]);
  return n * ({ px: 1, pt: 4 / 3, em: before, '%': before / 100, rem: 16, pc: 16, in: 96, cm: 38, mm: 3.8, vw: 8, vh: 8 }[m[2]] ?? (n ? NaN : 0)) || (n ? before : 0);
}
/** A box with no room for a letter. */
const flat = (v) => /^[\d.]+(?:px|pt|em|rem|%)?$/.test(v) && parseFloat(v) <= (/em$/.test(v) ? 0.1 : 1);

/** What can be seen of an element inside of one of which `around` is known. @returns { gone, hidden, size } */
function seen(token, around, looks, strict) {
  const { style, hidden, id } = token.attributes, names = token.attributes.class;
  if (style === undefined && hidden === undefined && !(strict && looks.size)) return around;
  const best = new Map(), put = (rules, weight) => rules.forEach(([k, v, must]) => {
    const w = weight + (must ? 1e9 : 0);
    if (!(best.get(k)?.w > w)) best.set(k, { v, w });
  });
  if (strict && looks.size) {
    const own = (names || '').split(/\s+/).filter(Boolean).slice(0, 40).map((n) => `.${n}`).concat(id ? `#${id}` : []);
    const fits = [token.name, ...new Set(own)].flatMap((k) => looks.get(k) || []).filter((r) => (!r.tag || r.tag === token.name) && r.names.every((n) => own.includes(n)));
    fits.forEach((r) => put(r.rules, r.weight * 1e4 + 1000 - r.at));
  }
  if (style) put(rulesOf(style), 1e8);
  const get = (k) => best.get(k)?.v || '';
  const box = ['overflow', 'overflow-x', 'overflow-y'].some((k) => /^(?:hidden|clip)/.test(get(k))), away = (k) => parseFloat(get(k)) <= -900;
  const gone = around.gone || get('display') === 'none' || (strict && ((hidden !== undefined && !get('display')) || (box && ['height', 'max-height', 'width', 'max-width'].some((k) => flat(get(k)))) ||
    (get('opacity') && !(parseFloat(get('opacity')) > (/%/.test(get('opacity')) ? 5 : 0.05))) || away('text-indent') || (/absolute|fixed/.test(get('position')) && (away('left') || away('top'))) || /scale\(\s*0(?:\.0*)?\s*[,)]/.test(get('transform')) || /inset\(\s*(?:50|100)%/.test(get('clip-path'))));
  const short = /(?:^|\s)((?:\d*\.)?\d+(?:px|pt|r?em|%)|0)(?=\s*\/|\s|$)/.exec(get('font'))?.[1];
  const size = get('font-size') ? high(get('font-size'), around.size) : short ? high(short, around.size) : around.size;
  return { gone, hidden: get('visibility') ? /^(?:hidden|collapse)/.test(get('visibility')) : around.hidden, size };
}

/**
 * The words of a web page or mail, without its looks and without what cannot be seen.
 * @param strict for a mail, where nothing is ever going to show later what is hidden at first: its style sheet counts too
 */
function fromHtml(html, { strict = false } = {}) {
  const list = tokens(String(html)), looks = strict ? sheet(list.filter((t) => t.css).map((t) => t.css)) : new Map();
  const open = [], many = new Map(), least = strict ? 3 : 0.5;
  let out = '', now = { gone: false, hidden: false, size: 16 };
  const top = () => (open.length ? open.at(-1).now : { gone: false, hidden: false, size: 16 });
  const pop = () => {
    const { name } = open.pop();
    many.set(name, many.get(name) - 1);
    now = top();
    return name;
  };
  /** Ends the nearest of these, unless one of `walls` stands before it. */
  const finish = (names, walls) => {
    if (!names.some((n) => many.get(n) > 0)) return;
    for (let i = open.length - 1; i >= 0 && i > open.length - 100; i--) {
      if (walls.includes(open[i].name)) return;
      if (names.includes(open[i].name)) { while (open.length > i) pop(); return; }
    }
  };
  const visible = () => !now.gone && !now.hidden && now.size >= least;
  for (const t of list) {
    if (t.words !== undefined) {
      if (visible()) out += letters(t.words.replace(/\s+/g, ' '));
      continue;
    }
    if (!t.name) continue;
    const { name } = t;
    if (many.get('head') > 0 && !(t.closing ? name !== 'head' && HEAD.has(name) : HEAD.has(name))) while (many.get('head') > 0) pop(); // it ends with the first thing that has no place in it
    const seenBefore = !now.gone;
    if (t.closing) {
      if (many.get(name) > 0) while (pop() !== name);
      if (seenBefore && !now.gone) out += /^t[dh]$/.test(name) ? ' ' : BLOCK.has(name) || name === 'br' ? '\n' : '';
      continue;
    }
    if (Object.hasOwn(ENDS, name)) finish(...ENDS[name]);
    else if (BLOCK.has(name) || name === 'hr') finish(['p'], ['table', 'td', 'th', 'button', 'object']);
    const next = seen(t, now, looks, strict);
    if (!next.gone) out += name === 'li' ? '\n- ' : name === 'br' || BLOCK.has(name) ? '\n' : '';
    if (EMPTY.has(name)) continue;
    now = name === 'head' || name === 'template' ? { ...next, gone: true } : next;
    open.push({ name, now });
    many.set(name, (many.get(name) || 0) + 1);
  }
  return out;
}

module.exports = { fromHtml };
