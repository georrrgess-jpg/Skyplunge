'use strict';
// A small YAML reader for the files people write by hand: pipelines, compose files, settings. It knows maps, lists, block
// texts, the [ ] and { } forms, quotes, anchors and several documents. What it does not know (tags with meaning of their own,
// "? " keys, templates) makes it say nothing at all, since a wrong alarm sends a right file back.
const { at } = require('./common');

const UNSURE = Symbol('unsure');
const plainValue = (s) => {
  if (s === '' || s === '~' || /^null$/i.test(s)) return null;
  if (/^(true|false)$/i.test(s)) return /^t/i.test(s);
  if (/^[-+]?(\d+|0x[\da-f]+)$/i.test(s) && !/^[-+]?0\d/.test(s)) return Number(s);
  if (/^[-+]?(\d+\.\d*|\.\d+|\d+(\.\d*)?e[-+]?\d+)$/i.test(s)) return Number(s);
  return s;
};

/** @returns { docs: [value], problems, where: WeakMap object -> { key: line }, unsure } */
function read(text) {
  const src = String(text).replace(/^\ufeff/, ''), problems = [], where = new WeakMap(), docs = [];
  if (/^[ \t]*(\{\{|\{%)/m.test(src)) return { docs, problems, where, unsure: true };
  const lines = src.split(/\r?\n/).map((t, i) => ({ no: i + 1, raw: t }));
  let i = 0, anchors = new Map();
  const stop = (no, what) => { throw Object.assign(new Error(what), { stop: at(no, what) }); };
  const cut = (s) => { // without the comment at its end; quotes may hold a #
    let q = '';
    for (let k = 0; k < s.length; k++) {
      const c = s[k];
      if (q) { if (c === '\\' && q === '"') k++; else if (c === q) q = ''; } else if ((c === '"' || c === '\'') && (k === 0 || /[\s[{,:(-]/.test(s[k - 1]))) q = c;
      else if (c === '#' && (k === 0 || /\s/.test(s[k - 1]))) return s.slice(0, k).trimEnd();
    }
    return s.trimEnd();
  };
  const look = () => { // the next line that says something
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (l.text === undefined) {
        const lead = /^[ \t]*/.exec(l.raw)[0], rest = l.raw.slice(lead.length);
        if (!rest || rest[0] === '#') { l.text = ''; continue; }
        if (lead.includes('\t')) stop(l.no, 'YAML does not allow a tab for indenting. Use spaces.');
        l.indent = lead.length;
        l.text = cut(rest);
      }
      if (!l.text) continue;
      if (l.indent === 0 && /^(---|\.\.\.)(\s|$)/.test(l.raw)) return null;
      return l;
    }
    return null;
  };
  /** The key of "key: value", as { key, rest, at }, or null. */
  const keyed = (s) => {
    if (s[0] === '"' || s[0] === '\'') {
      const m = (s[0] === '"' ? /^"((?:[^"\\]|\\.)*)"\s*:(?=\s|$)/ : /^'((?:[^']|'')*)'\s*:(?=\s|$)/).exec(s);
      return m && { key: m[1], rest: s.slice(m[0].length).trim(), at: m[0].length };
    }
    if (/^[[{|>%@`]/.test(s)) return null;
    if (/^\?(\s|$)/.test(s)) throw UNSURE;
    const m = /^([^:#]|:(?!\s|$)|(?<!\s)#)*?:(?=\s|$)/.exec(s);
    return m && { key: m[0].slice(0, -1).trim().replace(/^[&!]\S+\s+/, ''), rest: s.slice(m[0].length).trim(), at: m[0].length };
  };
  const quoted = (s, no) => { // a text in quotes that may go on in the next lines; returns { value, rest }
    const q = s[0];
    let all = s, last = no;
    for (;;) {
      let k = 1;
      for (; k < all.length; k++) { if (q === '"' && all[k] === '\\') k++; else if (all[k] === q) { if (q === '\'' && all[k + 1] === q) k++; else break; } }
      if (k < all.length) {
        const inner = all.slice(1, k);
        let value = inner.replace(/''/g, '\'');
        if (q === '"') {
          const bad = /\\([^0abtnvfre "/\\N_LPxuU\n\t])/.exec(inner.replace(/\\\\/g, '__'));
          if (bad) stop(no, `\\${bad[1]} means nothing between " ". Write \\\\${bad[1]}, or put the text in ' '.`);
          value = inner.replace(/\\(["\\/nt])/g, (_, c) => ({ n: '\n', t: '\t' }[c] || c));
        }
        return { value, rest: all.slice(k + 1).trim() };
      }
      if (i >= lines.length || last - no > 400) stop(no, `This text is not closed. A ${q} is missing at its end.`);
      const l = lines[i++];
      last = l.no;
      all += `\n${l.raw.trim()}`;
    }
  };
  const flow = (s, no) => { // [ ] and { }, over several lines if need be
    let k = 0, all = s, line = no;
    const more = () => {
      if (i >= lines.length) stop(no, `The ${s[0]} of this line is never closed.`);
      const l = lines[i++];
      line = l.no;
      if (/^(---|\.\.\.)(\s|$)/.test(l.raw)) stop(no, `The ${s[0]} of this line is never closed.`);
      all += `\n${cut(l.raw)}`;
    };
    const skip = () => { for (;;) { while (k < all.length && /\s/.test(all[k])) k++; if (all[k] === '#') { while (k < all.length && all[k] !== '\n') k++; continue; } if (k < all.length) return; more(); } };
    const item = () => {
      skip();
      const c = all[k];
      if (c === '[' || c === '{') {
        const map = c === '{', out = map ? {} : [], own = {};
        where.set(out, own);
        k++;
        for (;;) {
          skip();
          if (all[k] === (map ? '}' : ']')) { k++; return out; }
          if (all[k] === (map ? ']' : '}')) stop(line, `Here stands ${all[k]} where ${map ? '}' : ']'} belongs.`);
          const here = line, v = item();
          skip();
          if (all[k] === ':') {
            k++;
            skip();
            const val = /[,\]}]/.test(all[k]) ? null : item();
            if (map) { if (Object.hasOwn(own, String(v))) problems.push(at(here, `“${v}” is there twice; take one out.`)); own[String(v)] = here; out[String(v)] = val; } else out.push({ [String(v)]: val });
          } else if (map) { own[String(v)] = here; out[String(v)] = null; } else { own[out.length] = here; out.push(v); }
          skip();
          if (all[k] === ',') k++;
          else if (!/[\]}]/.test(all[k])) stop(line, 'A comma is missing in this list.');
        }
      }
      if (c === '"' || c === '\'') {
        const from = k++;
        for (;;) {
          while (k < all.length && all[k] !== c) k += c === '"' && all[k] === '\\' ? 2 : 1;
          if (k < all.length) { if (c === '\'' && all[k + 1] === c) { k += 2; continue; } break; }
          more();
        }
        return all.slice(from + 1, k++);
      }
      const from = k;
      while (k < all.length && !/[,[\]{}\n]/.test(all[k]) && !(all[k] === ':' && (/[\s,\]}]/.test(all[k + 1] || ' '))) && !(all[k] === '#' && /\s/.test(all[k - 1] || ''))) k++;
      const word = all.slice(from, k).trim();
      if (from === k) stop(line, `Here stands ${all[k]} where a value belongs.`);
      if (word[0] === '*' && !anchors.has(word.slice(1))) stop(line, `There is no anchor &${word.slice(1)} above.`);
      return word[0] === '*' ? anchors.get(word.slice(1)) : plainValue(word.replace(/^[&!]\S+\s*/, ''));
    };
    const value = item();
    return { value, rest: cut(all.slice(k)).trim() };
  };
  const block = (head, parent) => { // | and >
    let deep = 0;
    const lead = /[1-9]/.exec(head)?.[0], out = [];
    if (lead) deep = Math.max(parent, 0) + Number(lead);
    for (; i < lines.length; i++) {
      const raw = lines[i].raw;
      if (!raw.trim()) { out.push(''); continue; }
      const n = /^ */.exec(raw)[0].length;
      if (!deep) { if (n <= parent) { if (raw[n] === '\t') stop(lines[i].no, 'YAML does not allow a tab for indenting. Use spaces.'); break; } deep = n; }
      if (n < deep) {
        if (n > parent && raw[n] !== '#') stop(lines[i].no, 'This line of the text stands further left than its first line. Indent them alike.');
        break;
      }
      if (parent < 0 && /^(---|\.\.\.)(\s|$)/.test(raw)) break;
      out.push(raw.slice(deep));
    }
    const s = out.join(head[0] === '|' ? '\n' : ' ').trimEnd();
    return /-/.test(head) ? s : `${s}\n`;
  };
  /** What stands behind "key:" or "- ", or alone. `parent` is how far in its owner stands. */
  const inline = (s, no, parent, list) => {
    let anchor = '';
    for (let m; (m = /^([&!])(\S*)(?:\s+|$)/.exec(s));) { if (m[1] === '&') anchor = m[2]; s = s.slice(m[0].length); }
    const keep = (v) => { if (anchor) anchors.set(anchor, v); return v; };
    if (s === '') {
      const l = look();
      if (!l || l.indent < parent || (l.indent === parent && !(list && /^-(\s|$)/.test(l.text)))) return keep(null);
      if (anchor) anchors.set(anchor, {}); // may be named inside
      return keep(node(l.indent));
    }
    if (/^[|>][-+\d]{0,2}$/.test(s)) return keep(block(s, parent));
    if (/^[|>]/.test(s)) stop(no, `After ${s[0]} the text begins in the next line.`);
    if (s[0] === '*') { const a = s.slice(1).trim(); if (/\s/.test(a)) stop(no, `“${s}” would be an alias. Put it in quotes: "${s}".`); if (!anchors.has(a)) stop(no, `There is no anchor &${a} above. If a text with * is meant, put it in quotes: "${s}".`); return anchors.get(a); }
    if (/^[@`]/.test(s)) stop(no, `A value cannot begin with ${s[0]}. Put it in quotes: "${s}".`);
    if (s[0] === '%') stop(no, 'A value cannot begin with %. Put it in quotes.');
    if (s[0] === '"' || s[0] === '\'' || s[0] === '[' || s[0] === '{') {
      const r = /["']/.test(s[0]) ? quoted(s, no) : flow(s, no);
      if (r.rest && r.rest[0] !== '#') stop(no, /["']/.test(s[0]) ? `After the closing ${s[0]} follows “${r.rest.slice(0, 30)}”. Put the whole value in quotes, with the other kind around it.` : `After the closing bracket follows “${r.rest.slice(0, 30)}”. ${s.startsWith('{{') ? 'Put a value that begins with {{ in quotes.' : 'Put the whole value in quotes.'}`);
      return keep(r.value);
    }
    const parts = [s];
    for (let l = look(); l && l.indent > parent; l = look()) { // a plain text may go on, further in
      const tight = /^([\w.-]+):(\S.*)$/.exec(s);
      if (keyed(l.text) && tight && parts.length === 1 && l.indent === parent + 1) stop(no, `A space is missing after the colon: “${tight[1]}: ${tight[2].slice(0, 40)}”.`);
      if (keyed(l.text)) stop(l.no, parts.length > 1 || !/^\S+$/.test(s) ? `“${l.text.slice(0, 40)}” stands too far in: the line above is a value already.` : `“${l.text.slice(0, 40)}” cannot stand below a value. Either “${s.slice(0, 30)}” goes, or this line stands further left.`);
      if (/^-\s/.test(l.text) && !list) stop(l.no, 'This list cannot stand below a value. Take the value away, or move the list.');
      parts.push(l.text);
      i++;
    }
    const all = parts.join(' '), colon = /:(\s|$)/.exec(all);
    if (colon && !/^\S+:\/\//.test(all)) stop(no, `A colon followed by a space cannot stand in a value without quotes. Write ${all.includes('"') ? `'${all.slice(0, 60).replace(/'/g, '\'\'')}'` : `"${all.slice(0, 60)}"`}.`);
    return keep(parts.length > 1 ? all : plainValue(all));
  };
  const node = (indent) => {
    const l = look();
    if (/^-(\s|$)/.test(l.text)) {
      const out = [], own = {};
      where.set(out, own);
      for (let x = look(); x && x.indent >= indent; x = look()) {
        if (x.indent > indent) stop(x.no, 'This line stands too far in. Give it the indent of the lines around it.');
        if (!/^-(\s|$)/.test(x.text)) { if (/^-\w/.test(x.text)) stop(x.no, 'A space is missing after the -.'); break; }
        own[out.length] = x.no;
        const rest = x.text.slice(1), gap = /^\s*/.exec(rest)[0].length, body = rest.trim(), bare = body.replace(/^(&\S+\s+)/, '');
        if (body && (/^-(\s|$)/.test(body) || keyed(bare))) { // "- key: value": the rest is a block of its own that begins here
          if (rest.slice(0, gap).includes('\t')) stop(x.no, 'YAML does not allow a tab for indenting. Use spaces.');
          const mark = /^&(\S+)\s+/.exec(body);
          x.indent = indent + 1 + gap + (mark ? mark[0].length : 0);
          x.text = mark ? bare : body;
          const at0 = out.push(null) - 1;
          out[at0] = node(x.indent);
          if (mark) anchors.set(mark[1], out[at0]);
        } else { i++; out.push(inline(body, x.no, indent, false)); }
      }
      return out;
    }
    if (!keyed(l.text)) { i++; return inline(l.text, l.no, indent - 1, false); }
    const out = {}, own = {};
    where.set(out, own);
    for (let x = look(); x && x.indent >= indent; x = look()) {
      if (x.indent > indent) stop(x.no, 'This line stands too far in. Give it the indent of the lines around it.');
      if (/^-\s/.test(x.text)) { stop(x.no, 'A list item stands here among “key: value” lines. Indent it below its key.'); }
      const k = keyed(x.text);
      if (!k) { const m = /^([\w.-]+):(\S.*)$/.exec(x.text); stop(x.no, m ? `A space is missing after the colon: “${m[1]}: ${m[2].slice(0, 40)}”.` : `“${x.text.slice(0, 40)}” is no “key: value”. A colon is missing, or it belongs to the line above in quotes.`); }
      i++;
      const key = k.key.startsWith('*') ? k.key : k.key.replace(/\\(["\\])/g, '$1');
      if (key === '<<') { const v = inline(k.rest, x.no, indent, true); for (const m of Array.isArray(v) ? v : [v]) if (m && typeof m === 'object') for (const n of Object.keys(m)) if (!Object.hasOwn(out, n)) out[n] = m[n]; continue; }
      if (Object.hasOwn(own, key)) problems.push(at(x.no, `“${key}” is there twice (first in line ${own[key]}). Take one out, or put both together.`));
      own[key] = x.no;
      const v = inline(k.rest, x.no, indent, true);
      Object.defineProperty(out, key, { value: v, enumerable: true, writable: true, configurable: true });
    }
    return out;
  };
  try {
    while (i < lines.length) {
      const l = look();
      if (!l) {
        if (i >= lines.length) break;
        const m = /^---\s+(.+)$/.exec(lines[i].raw);
        if (m && cut(m[1])) { if (/^[!&]/.test(m[1])) throw UNSURE; lines[i].text = cut(m[1]); lines[i].indent = 4; docs.push(node(4)); } else i++;
        anchors = new Map();
        continue;
      }
      if (l.indent === 0 && l.text[0] === '%') { i++; continue; }
      docs.push(node(l.indent));
      const rest = look();
      if (rest) stop(rest.no, 'This line fits neither what stands above nor a new entry. Look at its indent.');
    }
  } catch (e) {
    if (e === UNSURE) return { docs, problems: [], where, unsure: true };
    if (!e.stop) throw e;
    problems.push(e.stop);
    return { docs, problems, where, broken: true };
  }
  return { docs, problems, where };
}

const check = (text) => read(text).problems;

module.exports = { read, check };
