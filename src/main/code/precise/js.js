'use strict';
// JavaScript without running it: new vm.Script only compiles. Modules cannot be compiled that way, so their imports and
// exports are turned into plain lines of the same length first. Where V8 only says "Unexpected end of input", the bracket
// that was left open is looked for, since that is where one has to mend.
const vm = require('node:vm');
const { at, liner, near, filesOf, target, there } = require('./common');

// The well-known ones by name: each Node has others, and Bob's own is not the one the user runs.
const MODULES = 'assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https inspector module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib'.split(' ');

const BEFORE_REGEX = /^(return|typeof|case|in|of|do|else|void|delete|throw|new|instanceof|await|yield|default)$/;

/**
 * The words, texts and signs of a script: [{ kind: 'word' | 'text' | 'sign' | 'number' | 'regex', text, pos }]. Comments are left out and
 * a template is one text, with the tokens of its ${ } after it. @returns { tokens, open: the bracket that is not closed, extra }
 */
function tokens(js) {
  const out = [], stack = []; // of { sign, pos, tpl }
  let i = js.startsWith('#!') ? js.indexOf('\n') : 0, extra = null, broken = null;
  if (i < 0) i = js.length;
  const template = (from) => { // from: where it began
    for (; i < js.length; i++) {
      if (js[i] === '\\') i++;
      else if (js[i] === '`') { i++; return; }
      else if (js[i] === '$' && js[i + 1] === '{') { stack.push({ sign: '{', pos: i + 1, tpl: true, from }); out.push({ kind: 'sign', text: '${', pos: i }); i += 2; return; }
    }
    broken ||= { pos: from, sign: '`' };
  };
  const SPACE = /[\s\ufeff]+/y, WORD = /[\p{ID_Start}$_#\\][\p{ID_Continue}$\u200c\u200d\\]*/uy, NUMBER = /\.?\d(?:[eE][+-]|[\w.])*/y;
  const take = (re) => { re.lastIndex = i; const m = re.exec(js); if (m) i += m[0].length; return m?.[0]; };
  while (i < js.length) {
    if (take(SPACE)) continue;
    const c = js[i], pos = i, last = out.at(-1);
    if (c === '/' && js[i + 1] === '/') { const e = js.indexOf('\n', i); i = e < 0 ? js.length : e; continue; }
    if (c === '/' && js[i + 1] === '*') { const e = js.indexOf('*/', i + 2); if (e < 0) { broken ||= { pos, sign: '/*' }; break; } i = e + 2; continue; }
    if (c === '"' || c === '\'') {
      for (i++; i < js.length && js[i] !== c && js[i] !== '\n'; i++) if (js[i] === '\\') { if (js[i + 1] === '\r' && js[i + 2] === '\n') i++; i++; }
      if (js[i] !== c) broken ||= { pos, sign: c };
      out.push({ kind: 'text', text: js.slice(pos, ++i), pos });
      continue;
    }
    if (c === '`') { i++; const t = { kind: 'text', text: '`', pos }; out.push(t); template(pos); t.text = js.slice(pos, i); continue; }
    let w = take(WORD);
    if (w) { out.push({ kind: 'word', text: w, pos }); continue; }
    if (/\d/.test(c) || (c === '.' && /\d/.test(js[i + 1] || ''))) { w = take(NUMBER); out.push({ kind: 'number', text: w, pos }); continue; }
    if (c === '/') {
      const after = !last || (last.kind === 'word' ? BEFORE_REGEX.test(last.text) && out.at(-2)?.text !== '.' : last.kind === 'sign' && (last.text === ')' ? last.head : !/^[\])]$/.test(last.text) && last.text !== '++' && (last.text !== '}' || last.block)));
      if (after) {
        let k = i + 1, set = false;
        for (; k < js.length && js[k] !== '\n' && (js[k] !== '/' || set); k++) { if (js[k] === '\\') k++; else if (js[k] === '[') set = true; else if (js[k] === ']') set = false; }
        if (js[k] === '/') { i = k + 1; while (/[a-z]/i.test(js[i] || '')) i++; out.push({ kind: 'regex', text: js.slice(pos, i), pos }); continue; }
      }
    }
    if ((c === '+' || c === '-') && js[i + 1] === c) { i += 2; out.push({ kind: 'sign', text: '++', pos }); continue; }
    if (c === '=' && js[i + 1] === '>') { i += 2; out.push({ kind: 'sign', text: '=>', pos }); continue; }
    i++;
    const t = { kind: 'sign', text: c, pos };
    if ('([{'.includes(c)) {
      // What follows ) or } may be a regex: after `if (…)`, and after the end of a block.
      stack.push({ sign: c, pos, head: c === '(' && last?.kind === 'word' && /^(if|while|for|with)$/.test(last.text), block: c === '{' && (!last || [')', ';', '{', '}', '=>'].includes(last.text) || /^(else|do|try|finally)$/.test(last.text)) });
    } else if (')]}'.includes(c)) {
      const o = stack.at(-1);
      if (!o || '([{'.indexOf(o.sign) !== ')]}'.indexOf(c)) { extra ||= { pos, sign: c, open: o || null }; if (o && stack.some((x) => '([{'.indexOf(x.sign) === ')]}'.indexOf(c))) while (stack.length && '([{'.indexOf(stack.at(-1).sign) !== ')]}'.indexOf(c)) stack.pop(); }
      const was = stack.pop();
      if (was?.tpl) { template(was.from); out.push({ kind: 'text', text: '``', pos }); continue; }
      Object.assign(t, { head: was?.head, block: was?.block });
    }
    t.depth = stack.length;
    out.push(t);
  }
  return { tokens: out, open: broken || stack.at(-1) || null, extra };
}

/** The imports and exports of a module, and the same module as a plain script in which every line keeps its number. */
function plainModule(js) {
  const { tokens: list } = tokens(js), refs = [], names = [], cut = js.split('');
  const blank = (a, b, put = '') => { for (let k = a; k < b; k++) if (cut[k] !== '\n') cut[k] = ' '; for (let k = 0; k < put.length && a + k < b; k++) cut[a + k] = put[k]; };
  let depth = 0, bad = null, found = false;
  const text = (t) => { try { return JSON.parse(`"${t.text.slice(1, -1).replace(/"/g, '\\"')}"`); } catch { return t.text.slice(1, -1); } };
  for (let i = 0; i < list.length; i++) {
    const t = list[i], next = list[i + 1];
    if (t.kind === 'sign' && '([{'.includes(t.text)) depth++;
    else if (t.kind === 'sign' && ')]}'.includes(t.text)) depth--;
    if (t.kind !== 'word' || list[i - 1]?.text === '.') continue;
    if (t.text === 'import' && next?.text === '(') { if (list[i + 2]?.kind === 'text' && list[i + 3]?.text === ')') refs.push({ ref: text(list[i + 2]), pos: t.pos }); continue; }
    if (t.text === 'import' && next?.text === '.') { if (list[i + 2]?.text === 'meta') { blank(t.pos, list[i + 2].pos + 4, '({})'); found = true; } continue; }
    if (depth || next?.text === ':' || next?.text === '=') continue;
    const end = (k) => { let e = list[k].pos + list[k].text.length; if (/^(with|assert)$/.test(list[k + 1]?.text) && list[k + 2]?.text === '{') { while (list[k] && list[k].text !== '}') k++; e = (list[k]?.pos ?? e) + 1; } return [k, e]; };
    if (t.text === 'import') {
      found = true;
      let k = i + 1;
      while (list[k] && list[k].kind !== 'text' && list[k].text !== ';' && k < i + 2000) k++;
      if (list[k]?.kind !== 'text' || (k > i + 1 && list[k - 1].text !== 'from')) { bad ||= { pos: t.pos, what: 'This import has no “from \'…\'”.' }; continue; }
      for (let j = i + 1; j < k - 1; j++) { const w = list[j]; if (w.kind === 'word' && w.text !== 'as' && list[j + 1]?.text !== 'as' && /^[$\w]+$/.test(w.text)) names.push({ name: w.text, pos: w.pos }); }
      refs.push({ ref: text(list[k]), pos: t.pos });
      const [to, e] = end(k);
      blank(t.pos, e);
      i = to;
    } else if (t.text === 'export') {
      found = true;
      if (next?.text === '{' || next?.text === '*') {
        let k = i + 1;
        if (next.text === '{') while (list[k] && list[k].text !== '}') k++;
        else while (list[k] && list[k].text !== 'from') k++;
        if (list[k + (next.text === '{' ? 1 : 0)]?.text === 'from') { k += next.text === '{' ? 2 : 1; if (list[k]) refs.push({ ref: text(list[k]), pos: t.pos }); }
        if (!list[k]) { bad ||= { pos: t.pos, what: 'This export is not finished.' }; continue; }
        const [to, e] = end(k);
        blank(t.pos, e, ';');
        i = to;
      } else if (next?.text === 'default') {
        const async = list[i + 2]?.text === 'async' && list[i + 3]?.text === 'function', f = i + (async ? 3 : 2), named = list[f]?.text === 'function' || list[f]?.text === 'class';
        const name = named && (list[f + 1]?.text === '*' ? list[f + 2] : list[f + 1]);
        blank(t.pos, next.pos + 7, name?.kind === 'word' && name.text !== 'extends' ? ';' : ';$=');
      } else blank(t.pos, t.pos + 6);
    }
  }
  return { module: found, refs, names, bad, script: cut.join('') };
}

/** Compiles only. @returns null or { line, message } */
function compile(code, before = '', after = '') {
  try { new vm.Script(`${before}${code}${after}`, { filename: 'bob-check.js' }); return null; } catch (e) {
    const m = /bob-check\.js:(\d+)/.exec(e.stack || '');
    const lines = code.split('\n').length;
    return { line: Math.min(Number(m?.[1]) || 1, lines), message: String(e.message) };
  }
}

const SAY = [
  [/^Unexpected end of input$/, 'The script ends in the middle; something is not closed.'],
  [/^missing \) after argument list$/, 'A ) or a comma is missing in this call.'],
  [/^Invalid or unexpected token$/, 'This cannot be read: a text without its closing quote, or a sign that does not belong here.'],
  [/^Unexpected token '(.+)'$/, 'There is “$1” where it does not belong. Look at this line and the one above for something missing.'],
  [/^Unexpected identifier '(.+)'$/, '“$1” cannot stand here. A comma, a sign or a quote is missing before it.'],
  [/^Identifier '(.+)' has already been declared$/, '“$1” is declared twice. Give one of them another name.'],
  [/^await is only valid/, 'await only works in an async function. Put async before the function around it.'],
  [/^Missing initializer in const declaration$/, 'A const needs its value at once: const name = …;'],
  [/^Illegal return statement$/, 'This return stands outside of any function.'],
  [/^Missing catch or finally after try$/, 'After try { } comes catch { } or finally { }.'],
];
function mend(js, e, line, given) {
  let where = e.line, what = e.message;
  const { open, extra } = given || tokens(js);
  if (/end of input|Unterminated template|missing \)|Unexpected token|Invalid or unexpected/.test(what) && (open || extra)) {
    if (open && ['`', '"', '\'', '/*'].includes(open.sign)) return at(line(open.pos), open.sign === '/*' ? 'This comment is never closed. Write */ at its end.' : `This text is not closed. A ${open.sign} is missing at its end.`);
    if (extra?.open && line(extra.pos) >= where) return at(line(extra.pos), `This ${extra.sign} closes nothing: the ${extra.open.sign} of line ${line(extra.open.pos)} is still open. ${')]}'['([{'.indexOf(extra.open.sign)]} is missing before it.`);
    if (/end of input/.test(what) && open) return at(line(open.pos), `The ${open.sign} of this line is never closed. ${')]}'['([{'.indexOf(open.sign)]} is missing.`);
    if (extra && !extra.open) return at(line(extra.pos), `This ${extra.sign} closes nothing. Take it out, or look above for something that was closed too early.`);
  }
  for (const [re, say] of SAY) if (re.test(what)) { what = what.replace(re, say).replace(/([^.…;])$/, '$1.'); break; }
  return at(where, /[.!?;…]$/.test(what) ? what : `${what}.`);
}

/** @returns { problems, refs: [{ ref, line, how }], module, names } */
function read(text, { module: asked = false, name = '' } = {}) {
  const js = String(text), line = liner(js), refs = [];
  const mjs = asked || /\.mjs$/i.test(name);
  let seems = mjs || /^[ \t]*(import|export)\b/m.test(js) || /\bimport\.meta\b/.test(js);
  for (const m of js.matchAll(/(?<![\w.$])require\(\s*(['"])([^'"\n]+)\1\s*\)/g)) refs.push({ ref: m[2], line: line(m.index), how: 'require' });
  let first = seems ? { message: '' } : compile(js);
  if (/@flow\b/.test(js.slice(0, 400))) return { problems: [], refs, module: false }; // another language with the same ending
  if (!first) return { problems: [], refs, module: false };
  if (!seems && /\b(import|export)\b/.test(js) && /import|export/.test(first.message)) seems = true;
  if (seems && !mjs) first = compile(js); // the word may only stand in a text or a comment
  if (!first && !mjs) return { problems: [], refs, module: false };
  if (seems) {
    const m = plainModule(js);
    if (m.module || mjs) {
      for (const r of m.refs) refs.push({ ref: r.ref, line: line(r.pos), how: 'import' });
      if (m.bad) return { problems: [at(line(m.bad.pos), m.bad.what)], refs, module: true };
      const again = m.names.find((n, i) => m.names.findIndex((x) => x.name === n.name) !== i);
      if (again) return { problems: [at(line(again.pos), `“${again.name}” is imported twice.`)], refs, module: true };
      const usable = m.names.map((n) => n.name).filter((n) => !/^(default|let|static|yield|await)$/.test(n));
      const e = compile(m.script.replace(/^#!/, '//'), `(async()=>{'use strict';${usable.length ? `let ${usable.join(',')};` : ''}`, '\n})');
      return { problems: e ? [mend(js, e, line)] : [], refs, module: true };
    }
  }
  // Node puts a function around a file that is required, so that a return at its top is right there.
  const node = /\.cjs$/i.test(name) || /(?<![\w.$])(require\s*\(|module\.exports|exports\.\w)/.test(js);
  if (node || /^Illegal return/.test(first.message)) {
    const e = compile(js.replace(/^#!/, '//'), '(function(exports,require,module,__filename,__dirname){', '\n})');
    if (!e && node) return { problems: [], refs, module: false };
  }
  return { problems: [mend(js, first, line)], refs, module: false };
}
/** Whether what stands in an onclick="" can be read. */
const handler = (code) => compile(code, '(function(event){', '\n})')?.message || '';

const ENDS = ['', '.js', '.mjs', '.cjs', '.json', '.ts', '.tsx', '.jsx', '.node', '.vue', '.svelte', '/index.js', '/index.mjs', '/index.ts', '/index.tsx', '/index.json', '/package.json'];
function check(text, { name = '', files = null, module: asked = false } = {}) {
  const all = filesOf(files), { problems, refs, module: isModule } = read(text, { module: asked, name }), out = [...problems], seen = new Set();
  // A require in a text or a comment asks for nothing, and in a bundle it is a function of the bundle's own.
  const own = /function\s*\w*\(\s*(_?_?require|\w+\s*,\s*\w+\s*,\s*_?_?webpack_require__)\b/.test(String(text));
  let real = null;
  const asks = (ref) => { real ||= new Set(tokens(String(text)).tokens.flatMap((t, i, l) => (t.text === 'require' && l[i - 1]?.text !== '.' && l[i + 1]?.text === '(' && l[i + 2]?.kind === 'text' ? [l[i + 2].text.slice(1, -1)] : []))); return real.has(ref); };
  for (const r of refs) {
    if (seen.has(r.ref) || (r.how === 'require' && (own || (all && !asks(r.ref))))) continue;
    seen.add(r.ref);
    if (/^\.{1,2}(\/|$)/.test(r.ref) && all) {
      const t = target(name, r.ref);
      if (t && !t.startsWith('..') && !ENDS.some((e) => all.has(t + e) || there(all, t + e)) && !(/\.js$/.test(t) && there(all, t.replace(/\.js$/, '.ts')))) out.push(at(r.line, `${r.ref} is not there. Write that file too, or take this out.`));
    } else if (/^[\w-]+$/.test(r.ref) && all && !r.ref.startsWith('.')) {
      const packed = [...all.entries()].find(([n]) => /(^|\/)package\.json$/.test(n))?.[1] || '';
      if (!MODULES.includes(r.ref) && !packed.includes(`"${r.ref}"`)) { const meant = near(r.ref, MODULES); if (meant) out.push(at(r.line, `Node has no “${r.ref}”. Did you mean ${meant}?`)); }
    }
  }
  if (isModule && /\.cjs$/i.test(name)) out.push(at(1, 'A .cjs file has no import and export. Use require and module.exports, or name it .mjs.'));
  return out;
}

/** Ids that a script looks for in the page: [{ id, line }] */
function idsWanted(text) {
  const js = String(text), line = liner(js);
  return [...js.matchAll(/getElementById\(\s*(['"`])([\w-]+)\1\s*\)|querySelector\(\s*(['"`])#([\w-]+)\3\s*\)/g)].map((m) => ({ id: m[2] || m[4], line: line(m.index) }));
}

module.exports = { read, check, tokens, handler, idsWanted };
