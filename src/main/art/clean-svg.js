'use strict';
// A drawing that a model wrote is not to be trusted: it could carry scripts or
// fetch things from the internet. This reads it, keeps only plain shapes from
// a short list, and writes a new file. What is not on the list does not exist.
const { allowed, weighed, tooMuch, HOLDS_TEXT, LIMIT } = require('../../renderer/svg-rules.js'); // the same list for every window

const LONGEST = 400000;

/**
 * Splits markup into tags and the words between them, reading it once from left
 * to right: hostile text must not be able to keep us busy.
 */
function* pieces(s, from) {
  for (let i = from; i < s.length; ) {
    if (s[i] !== '<') {
      const end = s.indexOf('<', i), to = end < 0 ? s.length : end;
      yield { words: s.slice(i, to) };
      i = to;
      continue;
    }
    let j = i + 1;
    const closing = s[j] === '/';
    if (closing) j++;
    const start = j;
    while (j < s.length && /[\w:.-]/.test(s[j])) j++;
    const name = s.slice(start, j);
    if (!/^[A-Za-z]/.test(name)) { i++; continue; }
    const attributes = [];
    let selfClosing = false;
    while (j < s.length && s[j] !== '>') {
      if (s[j] === '/' && s[j + 1] === '>') { selfClosing = true; j++; break; }
      if (/[\s/]/.test(s[j])) { j++; continue; }
      const k = j;
      while (j < s.length && !/[\s=>/]/.test(s[j])) j++;
      const key = s.slice(k, j);
      while (j < s.length && /\s/.test(s[j])) j++;
      if (s[j] !== '=') { if (j === k) j++; continue; }
      j++;
      while (j < s.length && /\s/.test(s[j])) j++;
      let value;
      if (s[j] === '"' || s[j] === "'") {
        const end = s.indexOf(s[j], j + 1);
        if (end < 0) return; // never closed: nothing after it can be trusted
        value = s.slice(j + 1, end);
        j = end + 1;
      } else {
        const v = j;
        while (j < s.length && !/[\s>]/.test(s[j])) j++;
        value = s.slice(v, j);
      }
      if (attributes.length < 60) attributes.push([key, value]);
    }
    if (j >= s.length) return;
    yield { name, closing, selfClosing, attributes };
    i = j + 1;
  }
}

/** Without comments and declarations, again in one pass each. */
function bare(s) {
  for (const [a, b] of [['<!--', '-->'], ['<![CDATA[', ']]>']]) {
    let out = '', i = 0;
    for (let j; (j = s.indexOf(a, i)) >= 0; ) {
      out += s.slice(i, j);
      const end = s.indexOf(b, j + a.length);
      if (end < 0) return out;
      i = end + b.length;
    }
    s = out + s.slice(i);
  }
  return s;
}

const plain = (s) => s.replace(/&#(?:x([0-9a-f]{1,6})|(\d{1,7}));?/gi, (_, h, d) => { const n = parseInt(h || d, h ? 16 : 10); return n > 8 && n < 0x110000 ? String.fromCodePoint(n) : ''; }).replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[n]);
const safe = (s) => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * @param asIs keeps the frame that it has, for a drawing among words; else it is made as large as a poster
 * @returns { svg, width, height, dropped } or null when there is no drawing in the text
 */
function cleanSvg(text, { asIs = false } = {}) {
  const s = bare(String(text).slice(0, LONGEST));
  const start = s.search(/<svg[\s>]/i);
  if (start < 0) return null;
  const out = [], open = [], nodes = [], dropped = new Set(), drop = (name) => dropped.add(name);
  let size = null, root = null, tags = 0, uses = 0, skip = 0, skipping = '';
  for (const { words, name, closing, selfClosing, attributes } of pieces(s, start)) {
    if (words !== undefined) {
      if (!skip && HOLDS_TEXT.has(open.at(-1))) out.push(safe(plain(words)));
      continue;
    }
    if (skip) {
      // Everything inside something forbidden goes with it.
      if (name.toLowerCase() === skipping) skip += closing ? -1 : selfClosing ? 0 : 1;
      continue;
    }
    if (closing) {
      if (open.includes(name)) {
        for (let t; (t = open.pop()); ) { nodes.pop(); out.push(`</${t}>`); if (t === name) break; }
        if (!open.length) break; // the drawing ends with its first svg
      }
      continue;
    }
    const kept = !(name === 'svg' && open.length) && open.length < LIMIT.deep && ++tags <= LIMIT.tags && !(name === 'use' && ++uses > LIMIT.uses) &&
      allowed(name, attributes.map(([k, v]) => [k, plain(v)]), { side: size ? Math.max(size.box[2], size.box[3]) : undefined, drop });
    if (!kept) {
      drop(name);
      if (!selfClosing) (skip = 1), (skipping = name.toLowerCase());
      continue;
    }
    if (name === 'svg') {
      size = measure(Object.fromEntries(kept));
      if (!asIs) kept.splice(0, kept.length, ...kept.filter(([k]) => !['width', 'height', 'viewBox'].includes(k)), ['viewBox', size.box.join(' ')], ['width', String(size.width)], ['height', String(size.height)]);
    }
    out.push(`<${name}${name === 'svg' ? ' xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"' : ''}${kept.map(([k, v]) => ` ${k}="${safe(v)}"`).join('')}${selfClosing ? '/>' : '>'}`);
    const node = weighed(name, kept);
    if (nodes.length) nodes.at(-1).kids.push(node);
    else root = node;
    if (!selfClosing) open.push(name), nodes.push(node);
    else if (name === 'svg') break;
  }
  while (open.length) out.push(`</${open.pop()}>`);
  if (!size) return null;
  return tooMuch(root) ? null : { svg: out.join(''), width: size.width, height: size.height, dropped: [...dropped] };
}

/** The frame, never larger than a poster, so that a small file cannot ask for a giant picture. */
function measure({ viewBox, width, height }) {
  let box = (viewBox || '').split(/[\s,]+/).map(Number);
  if (box.length !== 4 || box.some((v) => !Number.isFinite(v) || Math.abs(v) > 1e6) || box[2] <= 0 || box[3] <= 0) box = [0, 0, parseFloat(width) > 0 && !/%/.test(width) ? Math.min(1e5, parseFloat(width)) : 1200, parseFloat(height) > 0 && !/%/.test(height) ? Math.min(1e5, parseFloat(height)) : 800];
  const ratio = Math.max(0.2, Math.min(5, box[2] / box[3])), long = 1536;
  return { box, width: Math.round(ratio >= 1 ? long : long * ratio), height: Math.round(ratio >= 1 ? long / ratio : long) };
}

module.exports = { cleanSvg };
