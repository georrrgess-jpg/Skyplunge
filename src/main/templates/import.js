'use strict';
// Templates from other tools: Espanso (YAML), TextExpander (CSV and .textexpander), AutoHotkey hotstrings, the text blocks of
// Word (.dotx, .dotm) and any CSV with a mark and a text in it. What they fill in by themselves becomes a gap. A part that would run
// a program or a script is never run and never taken over: that template is left out, and the list says so.
const { readCsv } = require('../toolkit/sheets');
const { book } = require('../rules/pages');
const { parse, walk } = require('../library/revision-xml');
const { write } = require('./gaps');

const MOST = 3000, LONGEST = 40000;
const NO = { script: 'It runs a program or a script, and I never run those.', picture: 'It is a picture.', empty: 'There is no text in it.', long: 'It is too long.', pattern: 'Its mark is a pattern, not fixed letters.' };
const clean = (text) => String(text ?? '').replace(/\r\n?/g, '\n').replace(/‹/g, '<').replace(/›/g, '>'); // before gaps of ours are put in
const item = (mark, text, name = '') => ({ mark: String(mark || '').trim(), text: text.replace(/\n+$/, ''), name: String(name || '').trim() });

// --- Espanso ------------------------------------------------------------------------------------------------------------
/** The part of YAML that such files use: maps, lists, quotes, | and > blocks, [a, b] and { a: b }. No tags, no anchors. */
function yaml(src) {
  const letter = (n) => (n > 0x10ffff ? '\ufffd' : String.fromCodePoint(n));
  const lines = src.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  const strip = (s) => { let q = ''; for (let k = 0; k < s.length; k++) { const c = s[k]; if (q) { if (c === '\\' && q === '"') k++; else if (c === q) q = ''; } else if ((c === '"' || c === "'") && (!k || /[\s:,[{-]/.test(s[k - 1]))) q = c; else if (c === '#' && (!k || /\s/.test(s[k - 1]))) return s.slice(0, k); } return s; };
  const indent = (s) => /^ */.exec(s)[0].length, blank = (s) => !strip(s).trim() || /^(?:---|\.\.\.|%)/.test(s);
  const skip = () => { while (i < lines.length && blank(lines[i])) i++; };
  function scalar(raw) {
    const s = raw.trim();
    if (s[0] === '"') { const m = /^"((?:[^"\\]|\\.)*)"$/s.exec(s); if (!m) throw Error(); return m[1].replace(/\\(?:x([0-9a-fA-F]{2})|u([0-9a-fA-F]{4})|U([0-9a-fA-F]{8})|(.))/gs, (_, x, u, U, c) => (x || u || U ? letter(parseInt(x || u || U, 16)) : { n: '\n', t: '\t', r: '\r', 0: '\0', e: '\x1b' }[c] ?? c)); }
    if (s[0] === "'") { const m = /^'((?:[^']|'')*)'$/s.exec(s); if (!m) throw Error(); return m[1].replace(/''/g, "'"); }
    if (s[0] === '[' || s[0] === '{') return flow(s);
    if (/^[&*!]/.test(s)) throw Error();
    return s === 'true' ? true : s === 'false' ? false : s === 'null' || s === '~' || s === '' ? null : s;
  }
  function flow(s) {
    const end = s[0] === '[' ? ']' : '}', out = [];
    if (s.at(-1) !== end) throw Error();
    let depth = 0, q = '', from = 1;
    for (let k = 1; k < s.length; k++) {
      const c = s[k];
      if (q) { if (c === '\\' && q === '"') k++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") q = c; else if ('[{'.includes(c)) depth++; else if (']}'.includes(c) && k < s.length - 1) depth--;
      if ((c === ',' && !depth) || k === s.length - 1) { const part = s.slice(from, k).trim(); if (part) out.push(part); from = k + 1; }
    }
    if (end === ']') return out.map(scalar);
    return Object.fromEntries(out.map((p) => { const m = /^("[^"]*"|'[^']*'|[^:]+):\s*([\s\S]*)$/.exec(p); if (!m) throw Error(); return [scalar(m[1]), scalar(m[2])]; }));
  }
  function block(kind, own) {
    const chomp = /[-+]/.exec(kind)?.[0] || '', out = [];
    let base = -1;
    for (; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) { out.push(''); continue; }
      if (indent(l) <= own) break;
      if (base < 0) base = indent(l);
      out.push(l.slice(Math.min(base, indent(l))));
    }
    while (out.length && !out.at(-1)) out.pop();
    const text = kind[0] === '|' ? out.join('\n') : out.reduce((s, l, k) => (!k ? l : !l ? `${s}\n` : s.endsWith('\n') || /^\s/.test(l) ? `${s}${/^\s/.test(l) && !s.endsWith('\n') ? '\n' : ''}${l}` : `${s} ${l}`), '');
    return text + (chomp === '-' || !text ? '' : '\n');
  }
  /** What stands behind a colon or a dash: on this line, or deeper on the next ones. */
  function value(rest, own) {
    const s = strip(rest).trim();
    if (/^[|>][-+]?\d?$|^[|>]\d?[-+]?$/.test(s)) { i++; return block(s, own); }
    if (s) {
      i++;
      let all = s;
      // Words that go on in the next lines, in quotes or without.
      const open = () => (all[0] === '"' ? !/^"(?:[^"\\]|\\.)*"$/s.test(all) : all[0] === "'" ? !/^'(?:[^']|'')*'$/s.test(all) : all[0] === '[' || all[0] === '{' ? !/[\]}]$/.test(all) || [...all].reduce((n, c) => n + ('[{'.includes(c) ? 1 : ']}'.includes(c) ? -1 : 0), 0) > 0 : false);
      if (/["'[{]/.test(all[0])) { while (open()) { if (i >= lines.length) throw Error(); all = !lines[i].trim() ? `${all}\n` : all.endsWith('\\') && all[0] === '"' ? all.slice(0, -1) + lines[i].trim() : `${all}${all.endsWith('\n') ? '' : ' '}${lines[i].trim()}`; i++; } }
      else while (i < lines.length && !blank(lines[i]) && indent(lines[i]) > own) all += ` ${strip(lines[i++]).trim()}`;
      return scalar(all);
    }
    i++;
    skip();
    if (i >= lines.length) return null;
    const n = indent(lines[i]);
    return n > own || (n === own && /^ *- /.test(`${lines[i]} `)) ? node(n) : null;
  }
  function node(own) {
    skip();
    if (/^ *-(?:\s|$)/.test(lines[i])) {
      const out = [];
      for (skip(); i < lines.length && indent(lines[i]) === own && /^ *-(?:\s|$)/.test(lines[i]); skip()) {
        const rest = lines[i].slice(own + 1), inner = own + 1 + (/^\s*/.exec(rest)[0].length || 1);
        if (/^\s*(?:"[^"]*"|'[^']*'|[^\s"'[{#][^:#]*):(?:\s|$)/.test(rest)) { lines[i] = ' '.repeat(inner) + rest.trimStart(); out.push(node(inner)); }
        else out.push(value(rest, own));
      }
      return out;
    }
    const out = {};
    for (skip(); i < lines.length && indent(lines[i]) === own; skip()) {
      const m = /^ *("(?:[^"\\]|\\.)*"|'[^']*'|[^\s"'][^:]*?)\s*:(?=\s|$)(.*)$/.exec(lines[i]);
      if (!m) throw Error();
      const key = String(scalar(m[1]));
      if (key !== '__proto__') out[key] = value(m[2], own); else i++;
    }
    return out;
  }
  try {
    skip();
    const all = i < lines.length ? node(indent(lines[i])) : null;
    skip();
    if (i < lines.length) throw Error();
    return all;
  } catch { throw Error(`I can’t read line ${Math.min(i + 1, lines.length)} of this YAML file.`); }
}

const when = (o) => { const d = Math.round(Number(o || 0) / 86400); return d > 1 ? (d % 7 ? `in ${d} days` : `in ${d / 7} ${d === 7 ? 'week' : 'weeks'}`) : d === 1 ? 'tomorrow' : 'today'; };
/** "%d.%m.%Y" as a sample of such a date */
function sample(format) {
  const f = String(format || '').replace(/%-?([a-zA-Z])/g, (_, c) => ({ Y: '2026', y: '26', m: '10', d: '13', e: '13', B: 'October', b: 'Oct', h: 'Oct', A: 'Tuesday', a: 'Tue', F: '2026-10-13', D: '10/13/26', x: '10/13/2026' })[c] ?? '\0');
  return f.includes('\0') || !/\d/.test(f) ? '' : f.trim();
}
function espanso(src) {
  const all = yaml(src), out = { items: [], skipped: [] };
  if (!all || !Array.isArray(all.matches)) throw Error('There are no Espanso matches in this file.');
  const everywhere = Array.isArray(all.global_vars) ? all.global_vars : [];
  for (const m of all.matches.slice(0, MOST)) {
    const marks = [m?.trigger, ...(Array.isArray(m?.triggers) ? m.triggers : [])].filter((x) => typeof x === 'string'), skip = (why) => out.skipped.push({ mark: marks[0] || m?.regex || '', why });
    if (!m || m.regex) { skip(NO.pattern); continue; }
    if (m.image_path) { skip(NO.picture); continue; }
    let text = m.replace ?? m.markdown ?? m.form ?? (typeof m.html === 'string' ? m.html.replace(/<br\s*\/?>|<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : null);
    if (typeof text !== 'string' || !text.trim()) { skip(NO.empty); continue; }
    text = clean(text);
    const vars = new Map([...everywhere, ...(Array.isArray(m.vars) ? m.vars : [])].filter((v) => v?.name).map((v) => [String(v.name), v])), used = [...text.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((x) => x[1]);
    if (used.some((u) => ['shell', 'script'].includes(vars.get(u.split('.')[0])?.type))) { skip(NO.script); continue; }
    const field = (name, f = {}) => { const o = f?.values || f?.choices; const options = (Array.isArray(o) ? o : typeof o === 'string' ? o.split('\n') : []).map((x) => String(x?.label ?? x ?? '')).filter(Boolean); return write({ name, kind: options.length > 1 ? 'choice' : 'text', options, long: f?.multiline === true }); };
    text = text.replace(/\[\[\s*([\w ]+?)\s*\]\]/g, (_, n) => field(n, m.form_fields?.[n]))
      .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, n) => {
        const v = vars.get(n.split('.')[0]), p = v?.params || {};
        if (v?.type === 'date') return write({ name: 'date', kind: 'date', when: when(p.offset), as: sample(p.format) });
        if (v?.type === 'choice' || v?.type === 'random') return field(n, { values: p.values || p.choices });
        if (v?.type === 'form') return field(n.split('.')[1] || n, p.fields?.[n.split('.')[1]]);
        if (v?.type === 'clipboard') return write({ name: 'what I copied last', kind: 'text' });
        if (v?.type === 'echo' && typeof p.echo === 'string') return p.echo;
        return write({ name: n.replace(/[._]/g, ' ') });
      }).replace(/ ?\$\|\$/, '');
    for (const mark of marks.length ? marks : ['']) out.items.push(item(mark, text, m.label));
  }
  return out;
}

// --- TextExpander -------------------------------------------------------------------------------------------------------
const PROGRAM = /%(?:script|shell):/i;
/** What only TextExpander writes. Any other list may have a % in it, as in "50% down" or in the address of a page. */
const MACRO = /%(?:fill\w*:|clipboard|snippet:|key:|script:|shell:|\||<|>|\^)/i, DATED = /%-?[mdeBb]\W{1,3}%-?[mdeBbYy]/;
function expander(text) {
  if (PROGRAM.test(text)) return null;
  text = text.replace(/\bhttps?:\/\/[^\s"<>]+/gi, (url) => url.replace(/%(?=[0-9a-f]{2})/gi, '\x01')); // "%d0" in there is a letter, and no day
  const args = (s) => Object.fromEntries(s.split(/:(?=\w+=)/).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
  let first = true;
  return text
    .replace(/%fill(?:text|area|part|popup|top)?:([^%]*)%/gi, (all, a) => {
      const popup = /^%fillpopup/i.test(all), names = popup ? a.split(':') : null;
      if (popup) { const p = Object.fromEntries(names.filter((x) => /^(?:name|width)=/.test(x)).map((x) => x.split('='))), options = names.filter((x) => !/^(?:name|width)=/.test(x)).map((x) => x.replace(/^default=/, '')).filter(Boolean); return write({ name: p.name || 'choice', kind: 'choice', options }); }
      const p = args(a);
      return write({ name: p.name || 'text', long: /^%fillarea/i.test(all) });
    }).replace(/%fillpartend%/gi, '').replace(/%fill:([^%]*)%/gi, (_, n) => write({ name: n }))
    .replace(/%clipboard/gi, () => write({ name: 'what I copied last' })).replace(/%(?:\||\\|<|>|\^)/g, '').replace(/%(?:key|snippet):[^%]*%/gi, (s) => (/tab/i.test(s) ? '\t' : /enter|return/i.test(s) ? '\n' : ''))
    .replace(/(?:%-?[YymdeBbhAa1](?:[\s.,/-]*))+/g, (s) => { if (!first && !/%/.test(s)) return s; first = false; const tail = /[\s,.]*$/.exec(s)[0].replace(/^\.(?=$)/, '.'), body = s.slice(0, s.length - tail.length), as = sample(body.replace(/%1/g, '%')); return as && /\d/.test(as) ? write({ name: 'date', kind: 'date', when: 'today', as }) + tail : write({ name: 'date', kind: 'date', when: 'today' }) + tail; })
    .replace(/%%/g, '%').replaceAll('\x01', '%');
}
/** A CSV of any tool: which column is the mark and which the text is seen from the head, or from what stands in them. */
function csv(bytes) {
  const { rows } = readCsv(bytes), out = { items: [], skipped: [] };
  if (!rows?.length) throw Error('There is nothing in this file.');
  const head = rows[0].map((x) => String(x).trim().toLowerCase()), find = (re) => head.findIndex((x) => re.test(x));
  let mark = find(/^(?:abbreviation|shortcut|trigger|keyword|mark|snippet abbreviation|autotext|hotkey)$/), text = find(/^(?:content|text|plain ?text|phrase|expansion|snippet|body|replace(?:ment)?|phrase content)$/), name = find(/^(?:label|name|title|description)$/);
  const titled = mark >= 0 && text >= 0;
  if (!titled) {
    // Without a head: the longer column is the text. TextExpander writes abbreviation, content, label.
    const long = rows[0].map((_, c) => rows.reduce((n, r) => n + String(r[c] ?? '').length, 0) / rows.length);
    if (long.length < 2) throw Error('I need two columns: the mark and the text.');
    text = long.indexOf(Math.max(...long));
    mark = text ? 0 : 1;
    name = long.length > 2 ? [0, 1, 2].find((c) => c !== text && c !== mark) : -1;
  }
  const list = rows.slice(titled ? 1 : 0, MOST), own = list.some((r) => MACRO.test(r[text] ?? '') || (!titled && DATED.test(r[text] ?? '')));
  for (const r of list) {
    const m = String(r[mark] ?? '').trim(), t = String(r[text] ?? '');
    if (!t.trim()) { if (m) out.skipped.push({ mark: m, why: NO.empty }); continue; }
    const body = own ? expander(clean(t)) : clean(t);
    if (body == null || /^#!|^(?:tell application|<script)/i.test(t)) out.skipped.push({ mark: m, why: NO.script });
    else out.items.push(item(m, body, name >= 0 ? r[name] : ''));
  }
  return out;
}
/** .textexpander is a property list. */
function plist(src) {
  const root = (() => { try { return parse(src.replace(/<!DOCTYPE[^>]*>/i, '')); } catch { throw Error('I can’t read this TextExpander file.'); } })(), out = { items: [], skipped: [] };
  for (const d of walk(root)) {
    if (d.name !== 'dict') continue;
    const v = {};
    d.children.forEach((c, i) => { if (c.name === 'key' && d.children[i + 1]) v[c.text] = d.children[i + 1].text; });
    if (v.abbreviation == null || v.plainText == null) continue;
    if (Number(v.snippetType) > 1) { out.skipped.push({ mark: v.abbreviation, why: NO.script }); continue; }
    const body = expander(clean(v.plainText));
    if (body == null || !body.trim()) out.skipped.push({ mark: v.abbreviation, why: body == null ? NO.script : NO.empty });
    else out.items.push(item(v.abbreviation, body, v.label));
  }
  if (!out.items.length && !out.skipped.length) throw Error('There are no snippets in this file.');
  return out;
}

// --- AutoHotkey ---------------------------------------------------------------------------------------------------------
const MOST_TIMES = 200; // {Enter 999999999} is no text
/** The options that count here, on top of those that hold already: "R" on, "R0" off. A later #Hotstring changes only what it names. */
function options(said, before = {}) {
  const now = { ...before };
  for (const [, o, off] of said.replace(/S[IPE]/gi, '').matchAll(/([RTX])(0?)/gi)) now[/x/i.test(o) ? 'run' : 'raw'] = !off;
  return now;
}
function hotkeys(src) {
  const lines = src.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/^\s*\/\*[\s\S]*?^\s*\*\//gm, '').split('\n'), out = { items: [], skipped: [] };
  const plain = (s, raw) => {
    s = s.replace(/`(.)/g, (_, c) => ({ n: '\n', r: '', t: '\t', s: ' ', b: '' })[c] ?? c);
    if (raw) return s;
    return s.replace(/\{([^{}]+|\{|\})\}/g, (_, k) => { const m = /^(enter|tab|space|left|right|up|down|home|end|bs|backspace|del)(?: (\d+))?$/i.exec(k); return m ? ({ enter: '\n', tab: '\t', space: ' ' }[m[1].toLowerCase()] || '').repeat(Math.min(MOST_TIMES, Number(m[2]) || 1)) : /^(?:!|#|\+|\^|\{|\})$/.test(k) ? k : ''; });
  };
  let all = {};
  for (let i = 0; i < lines.length; i++) {
    const set = /^\s*#Hotstring\s+([^\s].*)$/i.exec(lines[i]);
    if (set && !/^(?:EndChars|NoMouse)/i.test(set[1])) all = options(set[1], all);
    const m = /^\s*:([^:]*):((?:[^:]|:(?!:))+)::(.*)$/.exec(lines[i]);
    if (!m) continue;
    const mark = m[2].replace(/`(.)/g, '$1'), { raw, run } = options(m[1], all), rest = m[3].replace(/\s;.*$/, ''); // AutoHotkey itself takes that for a comment, but not in the lines between ( and )
    if (run) { out.skipped.push({ mark, why: NO.script }); continue; }
    let text = rest;
    if (!rest.trim() || rest.trim() === '{') {
      let k = i + 1;
      while (k < lines.length && !lines[k].trim()) k++;
      if (rest.trim() !== '{' && /^\s*\((?!.*\))/.test(lines[k] || '')) { // the lines between ( and )
        const from = ++k;
        while (k < lines.length && !/^\s*\)/.test(lines[k])) k++;
        text = lines.slice(from, k).join('\n');
        i = k;
      } else { out.skipped.push({ mark, why: NO.script }); continue; }
    }
    text = clean(plain(text, raw));
    if (!text.trim()) out.skipped.push({ mark, why: NO.empty });
    else out.items.push(item(mark, text));
    if (out.items.length >= MOST) break;
  }
  if (!out.items.length && !out.skipped.length) throw Error('There are no hotstrings in this script.');
  return out;
}

// --- Word ---------------------------------------------------------------------------------------------------------------
/** Quick Parts and AutoText lie in a part of their own in a Word template. */
function blocks(bytes) {
  const b = book(bytes), out = { items: [], skipped: [] }, xml = b.get('word/glossary/document.xml');
  if (!xml) throw Error('There are no text blocks (Quick Parts) in this Word template.');
  for (const part of walk(parse(xml))) {
    if (part.name !== 'w:docPart') continue;
    const name = [...walk(part)].find((n) => n.name === 'w:name')?.attrs['w:val'] || '', body = part.children.find((n) => n.name === 'w:docPartBody');
    const text = body ? [...walk(body)].filter((n) => n.name === 'w:p').map((p) => [...walk(p)].map((n) => (n.name === 'w:t' ? n.text : n.name === 'w:br' ? '\n' : n.name === 'w:tab' && !n.attrs['w:val'] ? '\t' : '')).join('')).join('\n').trim() : '', words = clean(text);
    if (/^(?:DefaultPlaceholder|[0-9A-F]{32}$)/i.test(name)) continue; // Word's own
    if (text) out.items.push(item(/^\S{2,24}$/.test(name) ? name : '', words, name));
    else out.skipped.push({ mark: name, why: NO.empty });
  }
  return out;
}

/** @returns { from: the tool, items: [{ mark, text, name }], skipped: [{ mark, why }] } */
function load(bytes, name) {
  if (bytes.length > 24 << 20) throw Error('That file is too large to be a list of templates.');
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() || '', utf16 = bytes[0] === 0xff && bytes[1] === 0xfe, text = () => (utf16 ? bytes.toString('utf16le') : bytes.toString('utf8'));
  const done = (from, r) => {
    const long = r.items.filter((x) => x.text.length > LONGEST);
    return { from, items: r.items.filter((x) => x.text.length <= LONGEST), skipped: [...r.skipped, ...long.map((x) => ({ mark: x.mark, why: NO.long }))] };
  };
  if (ext === 'yml' || ext === 'yaml') return done('Espanso', espanso(text()));
  if (ext === 'ahk' || ext === 'ah2') return done('AutoHotkey', hotkeys(text()));
  if (ext === 'textexpander') return done('TextExpander', plist(text()));
  if (['dotx', 'dotm', 'docx'].includes(ext)) return done('Word', blocks(bytes));
  if (['csv', 'tsv'].includes(ext) || (ext === 'txt' && /\t|,/.test(text().split('\n')[0]))) return done('a table', csv(bytes));
  if (['pxp', 'pcf', 'pe'].includes(ext)) throw Error('PhraseExpress keeps its phrases in a closed form that I can’t read. In PhraseExpress choose File, Export, CSV, and give me that file.');
  if (ext === 'dot' || ext === 'doc' || ext === 'acl') throw Error('That is an old Office form. Save it as .dotx in Word first.');
  throw Error('I read Espanso (.yml), TextExpander (.csv, .textexpander), AutoHotkey (.ahk), Word templates (.dotx, .dotm) and CSV files.');
}

module.exports = { load, yaml, NO };
