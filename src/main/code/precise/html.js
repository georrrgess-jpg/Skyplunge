'use strict';
// HTML read tag by tag, as a browser does it, but aloud: a browser mends what is wrong without a word, and the page then
// looks other than it was meant. Also finds the scripts and styles inside, and the files the page asks for.
const { at, liner, filesOf, target, there } = require('./common');
const js = require('./js');

const set = (s) => new Set(s.split(' '));
const VOID = set('area base frame br col embed hr img input link meta param source track wbr');
const RAW = set('script style textarea title xmp iframe noembed noframes');
const MAY = set('html head body li p dt dd tr td th thead tbody tfoot colgroup option optgroup rt rp'); // their end may be left out
const ENDS_P = set('address article aside blockquote details div dl fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hgroup hr main menu nav ol p pre section table ul');
const SHUTS = { li: ['li'], dt: ['dt', 'dd'], dd: ['dt', 'dd'], tr: ['tr', 'td', 'th'], td: ['td', 'th'], th: ['td', 'th'], thead: ['tr', 'td', 'th', 'colgroup'], tbody: ['tr', 'td', 'th', 'thead', 'tbody', 'colgroup'], tfoot: ['tr', 'td', 'th', 'tbody', 'thead'], option: ['option'], optgroup: ['option', 'optgroup'], rt: ['rt', 'rp'], rp: ['rt', 'rp'], body: ['head'] };
const HOLDS = set('ul ol menu dl table select details template svg math div section article button object');
const ID = /[^\s"'<>]+/g;

/** @returns { tags: [{ name, attrs: Map, twice, pos, end, close, self, text, textPos }], problems: [{ pos, what }], template: bool } */
function tokens(html) {
  const tags = [], problems = [];
  let i = 0;
  const NAME = /[a-zA-Z][^\s/>]*/y, ATTR = /\s*(?:\/(?!>)\s*)*([^\s/>=][^\s/>=]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>][^\s>]*)))?/y;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) break;
    const n = html[lt + 1];
    if (html.startsWith('<!--', lt)) {
      const e = html.indexOf('-->', lt + 4);
      if (e < 0) { problems.push({ pos: lt, what: 'This comment is never closed, so that all after it is lost. Write --> at its end.' }); break; }
      i = e + 3;
    } else if (html.startsWith('<![CDATA[', lt)) { const e = html.indexOf(']]>', lt); i = e < 0 ? html.length : e + 3; } else if (n === '!' || n === '?') { const e = html.indexOf('>', lt); i = e < 0 ? html.length : e + 1; } else {
      const close = n === '/';
      NAME.lastIndex = lt + (close ? 2 : 1);
      const m = NAME.exec(html);
      if (!m) { i = lt + 1; continue; }
      const t = { name: m[0].toLowerCase(), attrs: new Map(), twice: [], pos: lt, close, self: false, text: '', textPos: 0 };
      i = lt + (close ? 2 : 1) + m[0].length;
      for (;;) {
        ATTR.lastIndex = i;
        const a = ATTR.exec(html);
        if (!a || !a[0]) break;
        const key = a[1].toLowerCase();
        if (/["'<]/.test(key)) { problems.push({ pos: i + a[0].length - 1, what: `In <${close ? '/' : ''}${t.name}> a quote or a > is missing or one too many, near ${a[1].slice(0, 30)}.` }); }
        if (t.attrs.has(key)) t.twice.push(key); else t.attrs.set(key, a[2] ?? a[3] ?? a[4] ?? '');
        i += a[0].length;
      }
      while (i < html.length && /[\s/]/.test(html[i])) { if (html[i] === '/' && html[i + 1] === '>') t.self = true; i++; }
      if (html[i] !== '>') { problems.push({ pos: lt, what: `The tag <${close ? '/' : ''}${t.name} is not finished. A quote or a > is missing.` }); const e = html.indexOf('>', i); i = e < 0 ? html.length : e + 1; } else i++;
      t.end = i;
      tags.push(t);
      if (!close && RAW.has(t.name) && !t.self) {
        const e = new RegExp(`</${t.name}(?=[\\s/>])`, 'gi');
        e.lastIndex = i;
        const x = e.exec(html);
        t.textPos = i;
        t.text = html.slice(i, x ? x.index : html.length);
        if (!x) { problems.push({ pos: lt, what: `<${t.name}> is never closed, so that the rest of the page is lost in it. Write </${t.name}>.` }); break; }
        i = x.index;
      }
    }
  }
  return { tags, problems };
}

const kindOf = (type) => (/^(|text\/javascript|application\/javascript|text\/ecmascript|application\/x-javascript)$/i.test(type.trim()) ? 'js' : /^module$/i.test(type.trim()) ? 'module' : /^(importmap|speculationrules|application\/(ld\+)?json)$/i.test(type.trim()) ? 'json' : '');
/** The scripts and styles inside the page, and where they begin: [{ kind: 'js' | 'module' | 'css' | 'json', text, line }] */
function pieces(html, read = tokens(String(html))) {
  const line = liner(String(html));
  return read.tags.filter((t) => !t.close && t.text.trim() && ((t.name === 'script' && !t.attrs.has('src')) || t.name === 'style'))
    .map((t) => ({ kind: t.name === 'style' ? 'css' : kindOf(t.attrs.get('type') || ''), text: t.text, line: line(t.textPos) })).filter((p) => p.kind);
}

/** What the page asks for: [{ ref, line, how: 'script' | 'style' | 'image' | 'link' | 'media' | 'icon' | 'frame' | … }] */
function refs(html, read = tokens(String(html))) {
  const line = liner(String(html)), out = [];
  const add = (t, ref, how) => { if (ref && ref.trim()) out.push({ ref: ref.trim(), line: line(t.pos), how }); };
  for (const t of read.tags) {
    if (t.close) continue;
    const a = (k) => t.attrs.get(k) || '';
    if (t.name === 'script') add(t, a('src'), /^module$/i.test(a('type')) ? 'module' : 'script');
    else if (t.name === 'link') add(t, a('href'), /stylesheet/i.test(a('rel')) ? 'style' : /icon/i.test(a('rel')) ? 'icon' : /preconnect|dns-prefetch|canonical|alternate/i.test(a('rel')) ? 'other' : 'link');
    else if (t.name === 'a' || t.name === 'area') add(t, a('href'), 'link');
    else if (/^(img|source|video|audio|track|embed|input)$/.test(t.name)) {
      add(t, a('src'), t.name === 'img' || t.name === 'input' ? 'image' : 'media');
      add(t, a('poster'), 'image');
      if (!/data:/i.test(a('srcset'))) for (const s of a('srcset').split(/,\s+|,$/)) add(t, s.trim().split(/\s+/)[0], 'image');
    } else if (t.name === 'iframe') add(t, a('src'), 'frame');
    else if (t.name === 'object') add(t, a('data'), 'media');
    else if (t.name === 'image' || t.name === 'use') add(t, a('href') || a('xlink:href'), 'image');
    else if (t.name === 'form') add(t, a('action'), 'form');
  }
  return out;
}

function structure(tags) {
  const found = [], stack = [], tell = (t, what) => found.push({ pos: t.pos, what });
  let shutP = null;
  const foreign = () => stack.some((s) => s.name === 'svg' || s.name === 'math');
  for (const t of tags) {
    if (!t.close) {
      const inside = foreign();
      if (!inside) {
        if (ENDS_P.has(t.name)) {
          let k = stack.length - 1;
          while (k >= 0 && stack[k].name !== 'p' && !HOLDS.has(stack[k].name)) k--;
          if (k >= 0 && stack[k].name === 'p') { for (const x of stack.slice(k + 1)) if (!MAY.has(x.name)) tell(x, `<${x.name}> is not closed before <${t.name}> begins. Write </${x.name}>.`); shutP = { p: stack[k], by: t }; stack.length = k; }
        }
        for (const s of SHUTS[t.name] || []) {
          let k = stack.length - 1;
          while (k >= 0 && stack[k].name !== s && MAY.has(stack[k].name)) k--;
          if (k >= 0 && stack[k].name === s) stack.length = k;
        }
      }
      if (VOID.has(t.name) && !inside) continue;
      if (t.self) { if (inside || t.name === 'svg' || t.name === 'math' || t.name.includes('-')) continue; tell(t, `<${t.name} /> does not close itself in HTML, and what follows ends up inside. Write <${t.name}></${t.name}>.`); continue; }
      stack.push(t);
    } else {
      if (VOID.has(t.name) && !foreign()) { if (t.name !== 'br') tell(t, `<${t.name}> has no end tag. Take out </${t.name}>.`); continue; }
      let k = stack.length - 1;
      while (k >= 0 && stack[k].name !== t.name) k--;
      if (k < 0) {
        if (t.name === 'p' && shutP) tell(t, `This </p> closes nothing: a <p> cannot hold <${shutP.by.name}>, so it was over already. Use a <div> around both.`);
        else if (t.name !== 'p') tell(t, `</${t.name}> closes nothing. Take it out, or look above for a <${t.name}> that is missing or was closed too early.`);
        else tell(t, '</p> closes nothing. Take it out.');
        shutP = null;
        continue;
      }
      const inner = stack.slice(k + 1).filter((x) => !MAY.has(x.name));
      // An end tag that crosses the outer frame was meant for something else: the frame stays open.
      if (inner.length > 1 && !stack.slice(k + 1).some((x) => x.name === 'p') && /^(body|main|header|footer|nav|section|article|table|form)$/.test(inner[0].name) && MAY.has(t.name) && t.name !== 'body' && t.name !== 'html') { tell(t, `</${t.name}> closes nothing here.`); continue; }
      for (const x of inner) tell(x, `<${x.name}> is never closed. </${x.name}> is missing before </${t.name}>.`);
      stack.length = k;
    }
  }
  for (const x of stack) if (!MAY.has(x.name)) tell(x, `<${x.name}> is never closed. Write </${x.name}>.`);
  return found;
}

function check(text, { name = '', files = null } = {}) {
  const html = String(text), line = liner(html), read = tokens(html), all = filesOf(files);
  if (/\{\{|\{%|<%|<\?(?:php|=)/.test(html.replace(/<(script|style)\b[^]*?<\/\1/gi, ''))) return []; // a template, not a page yet
  const { tags } = read, open = tags.filter((t) => !t.close), found = [...read.problems, ...(read.problems.length ? [] : structure(tags))];
  const tell = (t, what) => found.push({ pos: t.pos, what });
  const ids = new Map();
  for (const t of open) {
    for (const k of new Set(t.twice)) tell(t, `<${t.name}> has ${k} twice; the second one does not count. Put both into one.`);
    const id = t.attrs.get('id');
    if (id !== undefined) { if (!id.trim()) { tell(t, `<${t.name}> has an empty id.`); } else if (ids.has(id)) tell(t, `The id "${id}" is there twice (first in line ${line(ids.get(id).pos)}). An id is for one element; use a class.`); else ids.set(id, t); }
    for (const [k, v] of t.attrs) if (/^on[a-z]+$/.test(k) && v.trim()) { const e = js.handler(v.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')); if (e) tell(t, `What stands in ${k} cannot be run: ${e}.`); }
  }
  // An id may be made by a script. Only if every script is known and none has the word, it is certainly missing.
  const asked = refs(html, read), local = asked.filter((r) => /script|module/.test(r.how)), code = pieces(html, read).filter((p) => /js|module/.test(p.kind)).map((p) => p.text);
  let sure = true;
  for (const r of local) { const t = target(name, r.ref), x = t !== null && all ? all.get(t) : null; if (typeof x === 'string') code.push(x); else if (t === null || !all || there(all, t)) sure = false; }
  if (all && local.length) for (const [n, x] of all) if (/\.[cm]?js$/.test(n) && x) code.push(x);
  const scripts = code.join('\n'), made = (id) => !sure || new RegExp(`(?<![\\w-])${id.replace(/[^\w-]/g, '\\$&')}(?![\\w-])`).test(scripts) || (/\d|-/.test(id) && /\bid\s*=\s*["'`]?[^\s>]*(\$\{|["'`]\s*\+)|\.id\s*=/.test(scripts));
  const routes = /hashchange|location\.hash/.test(scripts);
  const want = (t, k, v) => { for (const [id] of v.matchAll(ID)) if (!ids.has(id) && !made(id)) tell(t, `${k} points at "${id}", but nothing has that id. Give it to the right element.`); };
  for (const t of open) {
    for (const k of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'aria-owns', 'aria-activedescendant', 'aria-details', 'aria-errormessage', 'popovertarget', 'form', 'list']) if (t.attrs.get(k)) want(t, k, t.attrs.get(k));
    if (t.attrs.get('for') && /^(label|output)$/.test(t.name)) want(t, 'for', t.attrs.get('for'));
    const href = t.attrs.get('href') || '';
    if (/^#[^/!]/.test(href) && href.toLowerCase() !== '#top' && !routes) {
      let id = href.slice(1);
      try { id = decodeURIComponent(id); } catch {}
      if (!ids.has(id) && !open.some((x) => x.name === 'a' && x.attrs.get('name') === id) && !made(id) && !/\s|:~:/.test(id)) tell(t, `The link ${href} leads nowhere: nothing has the id "${id}".`);
    }
  }
  if (open.some((t) => t.name === 'html' || t.name === 'head' || t.name === 'body') || /^\s*(<!--[^]*?-->\s*)*<!doctype html/i.test(html)) {
    const first = open.find((t) => t.name === 'html') || open[0] || { pos: 0 }, title = open.find((t) => t.name === 'title');
    if (!/<!doctype\s+html/i.test(html.slice(0, 2000))) found.push({ pos: 0, what: 'The first line has to be <!doctype html>, or the browser falls back to the rules of the nineties.' });
    if (!title || !title.text.trim()) tell(title || first, 'The page has no title. Write <title>…</title> in the head.');
    if (!(first.attrs?.get('lang') || first.attrs?.get('xml:lang'))) tell(first, 'The page does not say its language. Write <html lang="en">, or what it is.');
    if (!open.some((t) => t.name === 'meta' && /^viewport$/i.test(t.attrs.get('name') || ''))) tell(open.find((t) => t.name === 'head') || first, 'On a phone the page would be tiny. Write <meta name="viewport" content="width=device-width, initial-scale=1"> in the head.');
  }
  const out = found.sort((a, b) => a.pos - b.pos).map((f) => at(line(f.pos), f.what));
  if (all) for (const r of asked) {
    const t = target(name, r.ref);
    if (t !== null && !t.startsWith('..') && r.how !== 'form' && !there(all, t)) out.push(at(r.line, `The file ${r.ref} is not there. Write it too, or take this out.`));
  }
  return out;
}

module.exports = { tokens, pieces, refs, check };
