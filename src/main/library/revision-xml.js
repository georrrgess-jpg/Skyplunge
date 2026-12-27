'use strict';
// Keep offsets into the original Word XML. Re-serializing a document would discard
// extension namespaces, formatting and properties this editor doesn't understand.
const sax = require('sax');

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const invalid = /[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/u;
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };

function check(ok, message = 'This Word document is damaged or has unsupported content.') {
  if (!ok) throw new Error(message);
}

function escape(s) {
  check(typeof s === 'string' && !invalid.test(s), 'There are characters Word cannot save.');
  return s.replace(/[&<>"']/g, (c) => entities[c]);
}

function decode(bytes) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Only UTF-8 text and Word XML can be read safely.');
  }
}

// No DTDs, custom entities, XML includes, processing instructions or ambiguous
// namespace aliases. Only the usual w: and r: names are understood when editing.
function parse(xml) {
  check(!invalid.test(xml) && !/<!DOCTYPE|<!ENTITY/i.test(xml));
  const parser = sax.parser(true, { xmlns: true, strictEntities: true, maxTagDepth: 96 });
  const stack = [];
  let root, count = 0;
  parser.onerror = parser.ondoctype = parser.onsgmldeclaration = parser.onopencdata = () => check(false);
  parser.onprocessinginstruction = ({ name, body }) => {
    check(name === 'xml' && !root && parser.startTagPosition === 1 && !/encoding\s*=\s*['"](?!utf-8['"])/i.test(body));
  };
  parser.onopentag = (tag) => {
    check(++count <= 350000 && tag.uri !== 'http://www.w3.org/2001/XInclude');
    const start = parser.startTagPosition - 1, from = parser.position;
    const attrs = Object.create(null), values = Object.values(tag.attributes);
    // SAX quietly keeps only the first duplicate attribute. Word must see
    // exactly the same relationship target and field instructions we checked.
    if (values.length) check(xml.slice(start, from).replace(/"[^"]*"|'[^']*'/g, '').split('=').length === values.length + 1);
    for (const a of values) {
      check(!invalid.test(a.value) && a.name !== 'xml:base');
      if (a.name === 'xmlns:w') check(a.value === W);
      if (a.name === 'xmlns:r') check(a.value === R);
      if (a.uri === W) check(a.prefix === 'w');
      if (a.uri === R) check(a.prefix === 'r');
      attrs[a.name] = a.value;
    }
    if (tag.uri === W) check(tag.prefix === 'w');
    const n = { name: tag.name, uri: tag.uri, attrs, children: [], text: '', start, from, self: tag.isSelfClosing };
    if (stack.length) stack.at(-1).children.push(n);
    else {
      check(!root);
      root = n;
    }
    stack.push(n);
  };
  parser.ontext = (s) => {
    check(!invalid.test(s));
    if (stack.length) stack.at(-1).text += s;
    else check(!s.trim());
  };
  parser.onclosetag = () => {
    const n = stack.pop();
    n.to = n.self ? n.from : parser.startTagPosition - 1;
    n.end = parser.position;
  };
  parser.write(xml).close();
  check(root && !stack.length);
  return root;
}

function* walk(node) {
  yield node;
  for (const c of node.children) yield* walk(c);
}

const child = (node, name) => node?.children.find((c) => c.name === name);
const val = (node, name) => child(node, name)?.attrs['w:val'];
const raw = (xml, n) => n ? xml.slice(n.start, n.end) : '';
const inner = (xml, n) => xml.slice(n.from, n.to);
const wrap = (xml, n, body) => n.self
  ? xml.slice(n.start, n.from - 2) + '>' + body + '</' + n.name + '>'
  : xml.slice(n.start, n.from) + body + xml.slice(n.to, n.end);
const append = (xml, n, more) => xml.slice(0, n.start) + wrap(xml, n, inner(xml, n) + more) + xml.slice(n.end);

// Literal tabs and line breaks in w:t don't behave like Word's own control runs.
function words(text, deleted = false) {
  const tag = deleted ? 'w:delText' : 'w:t';
  return text.split(/([\t\n])/).map((part) => {
    if (!part) return '';
    if (part === '\t') return '<w:tab/>';
    if (part === '\n') return '<w:br/>';
    return '<' + tag + ' xml:space="preserve">' + escape(part) + '</' + tag + '>';
  }).join('');
}

module.exports = { W, R, RELS, TYPES, HEAD, check, escape, decode, parse, walk, child, val, raw, inner, wrap, append, words };
