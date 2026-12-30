'use strict';
// Small files of which each has a mistake that everybody makes once: package.json, .env, .ini, .toml, requirements.txt,
// .gitignore and the links in a README.
const { at, near, filesOf, target, there, tidy } = require('./common');
const json = require('./json');

const rows = (text) => String(text).replace(/^\ufeff/, '').split(/\r?\n/);
const NPM = 'name version description keywords homepage bugs license licenses author contributors funding files exports imports main browser bin man directories repository scripts config dependencies devDependencies peerDependencies peerDependenciesMeta bundleDependencies bundledDependencies optionalDependencies overrides resolutions engines os cpu libc private publishConfig workspaces type types typings module packageManager devEngines sideEffects maintainers'.split(' ');
// Between two versions there is always something that belongs to neither. Without that "1111…!" can be split in so many ways that the check never ends.
const OP = '(?:(?:[\\^~=v]|[<>]=?)\\s*)?', ONE = '[\\dxX*]+(?:\\.[\\dxX*]+){0,2}(?:[-+][\\w.+-]+)?', NEXT = '(?:\\s*(?:\\|\\||,)\\s*|\\s+-\\s+|\\s+|(?=[\\^~=<>]))';
const RANGE = new RegExp(`^(|\\*|latest|next|canary|beta|x|${OP}${ONE}(?:${NEXT}${OP}${ONE})*|(file|link|workspace|npm|git|git\\+\\w+|https?|github|gitlab|bitbucket|patch|portal|catalog):.*|[\\w.-]+\\/[\\w.-]+(#.*)?|[a-z][\\w.-]*)$`);

function packageJson(text, { name = 'package.json', files = null } = {}) {
  const read = json.read(text), out = [...read.problems], p = read.value, all = filesOf(files), tell = (o, k, what) => out.push(at(read.where.get(o)?.[k] || 1, what));
  if (!p || typeof p !== 'object' || Array.isArray(p)) return out;
  const has = (ref) => { const t = target(name, ref); return t === null || there(all, t) || ['.js', '.json', '.mjs', '.cjs', '/index.js'].some((e) => there(all, t + e)); };
  if (p.name !== undefined) { if (typeof p.name !== 'string' || !/^(@[a-z\d~-][\w.~-]*\/)?[a-z\d~-][\w.~-]*$/.test(p.name)) tell(p, 'name', `“${p.name}” cannot be the name of a package: small letters, digits, - and _ only, and no spaces.`); else if (/[A-Z]/.test(p.name)) tell(p, 'name', `The name of a package has small letters only: ${p.name.toLowerCase()}.`); }
  if (p.version !== undefined && !/^\d+\.\d+\.\d+([-+][\w.+-]+)?$/.test(p.version)) tell(p, 'version', `“${p.version}” is no version. Write three numbers, as in 1.0.0.`);
  if (p.type !== undefined && !/^(module|commonjs)$/.test(p.type)) tell(p, 'type', `“type” is "module" or "commonjs", not "${p.type}".`);
  for (const k of Object.keys(p)) if (!NPM.includes(k) && /^[a-z]+$/i.test(k)) { const m = near(k, NPM.filter((n) => n.length > 6)); if (m && k.length > 6 && !NPM.includes(k.toLowerCase())) tell(p, k, `“${k}” is probably “${m}”.`); }
  if (p.scripts !== undefined) {
    if (typeof p.scripts !== 'object' || Array.isArray(p.scripts) || !p.scripts) tell(p, 'scripts', '“scripts” is { "name": "command" }.');
    else for (const [k, v] of Object.entries(p.scripts)) {
      if (typeof v !== 'string') { tell(p.scripts, k, `The script “${k}” has to be a text.`); continue; }
      for (const m of v.matchAll(/\bnpm run ((?!pre|post)\w[\w:.-]*)(?![\w:.*-])/g)) if (!Object.hasOwn(p.scripts, m[1]) && !/(^|\s)(-w|--workspace|--prefix)\b|\bcd\b/.test(v)) { const n = near(m[1], Object.keys(p.scripts)); tell(p.scripts, k, `“${k}” calls “npm run ${m[1]}”, but there is no such script.${n ? ` Did you mean ${n}?` : ''}`); }
      const run = /^(?:node|python3?)\s+((?:--?[\w=-]+\s+)*)([\w./-]+\.(?:[cm]?js|py))(?=\s|$)/.exec(v);
      if (run && all && !has(run[2]) && !/^(dist|build|out|node_modules)\//.test(run[2].replace(/^\.\//, ''))) tell(p.scripts, k, `${run[2]} is not there. Write that file too, or change the script.`);
    }
  }
  const seen = new Map();
  for (const k of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) for (const [n, v] of Object.entries(p[k] && typeof p[k] === 'object' ? p[k] : {})) {
    if (typeof v !== 'string' || !RANGE.test(v.trim())) tell(p[k], n, `“${v}” is no version for ${n}. Write for example ^1.2.3.`);
    if (/^(dependencies|devDependencies)$/.test(k)) { if (seen.has(n)) tell(p[k], n, `${n} stands under ${seen.get(n)} already.`); seen.set(n, k); }
  }
  if (all) {
    const made = (r) => /^(\.\/)?(dist|build|out|lib|es|esm|cjs|umd)\//.test(r);
    if (typeof p.main === 'string' && !made(p.main) && !has(p.main)) tell(p, 'main', `“main” is ${p.main}, but that file is not there.`);
    for (const [k, v] of Object.entries(typeof p.bin === 'string' ? { bin: p.bin } : p.bin || {})) if (typeof v === 'string' && !made(v) && !has(v)) tell(typeof p.bin === 'string' ? p : p.bin, k, `${v} is not there.`);
  }
  return out;
}

function env(text) {
  const out = [], seen = new Map();
  let open = '';
  rows(text).forEach((l, i) => {
    if (open) { if (new RegExp(`(^|[^\\\\])${open}`).test(l)) open = ''; return; }
    const s = l.trim();
    if (!s || s[0] === '#') return;
    const m = /^(?:export\s+)?([^=\s]*)(\s*)=(\s*)(.*)$/.exec(s);
    if (!m) { out.push(at(i + 1, `“${s.slice(0, 40)}” is no NAME=value.`)); return; }
    if (!/^[A-Za-z_][\w.-]*$/.test(m[1])) out.push(at(i + 1, `“${m[1]}” cannot be a name. Take letters, digits and _, and no digit first.`));
    else if (m[2] && !/^\s*$/.test(m[4])) out.push(at(i + 1, `No spaces around =: ${m[1]}=…`));
    if (seen.has(m[1])) out.push(at(i + 1, `${m[1]} is there twice (first in line ${seen.get(m[1])}).`));
    seen.set(m[1], i + 1);
    const q = m[4][0];
    if ((q === '"' || q === '\'') && !new RegExp(`^${q}(?:[^\\\\${q}]|\\\\.)*${q}`).test(m[4])) { if (rows(text).slice(i + 1).some((x) => x.includes(q))) open = q; else out.push(at(i + 1, `This text is not closed. A ${q} is missing at its end.`)); }
  });
  return out;
}

function ini(text) {
  const out = [];
  let any = false;
  rows(text).forEach((l, i, all) => {
    const s = l.trim();
    if (!s || /^[#;]/.test(s)) return;
    if (s[0] === '[') { if (!/^\[[^\]]*\]+\s*([#;].*)?$/.test(s)) out.push(at(i + 1, 'A ] is missing at the end of this section.')); any = true; return; }
    if (/^\s/.test(l) && any && i && all[i - 1].trim()) return; // goes on from the line above
    any = true;
  });
  return out;
}

function toml(text) {
  const all = rows(text), out = [], tables = new Map();
  let keys = new Map(), i = 0;
  const VALUE = /^("(?:[^"\\]|\\.)*"|'[^']*'|[+-]?(?:\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?|0x[\da-fA-F_]+|0o[0-7_]+|0b[01_]+|inf|nan)|true|false|\d{4}-\d\d-\d\d(?:[T ]\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)?)?|\d\d:\d\d:\d\d(?:\.\d+)?)\s*(#.*)?$/;
  while (i < all.length) {
    const no = i + 1, s = all[i++].trim();
    if (!s || s[0] === '#') continue;
    if (s[0] === '[') {
      const m = /^(\[\[?)\s*([^[\]]+?|(?:[^[\]"']|"[^"]*"|'[^']*')+?)\s*(\]\]?)\s*(#.*)?$/.exec(s);
      if (!m || m[1].length !== m[3].length) { out.push(at(no, `This table is not closed as it should be. Write ${s.startsWith('[[') ? '[[name]]' : '[name]'}.`)); continue; }
      if (m[1] === '[') { if (tables.has(m[2])) out.push(at(no, `The table [${m[2]}] is there twice (first in line ${tables.get(m[2])}).`)); tables.set(m[2], no); } else for (const k of [...tables.keys()]) if (k.startsWith(`${m[2]}.`)) tables.delete(k);
      keys = new Map();
      continue;
    }
    const m = /^((?:[\w-]+|"[^"]*"|'[^']*')(?:\s*\.\s*(?:[\w-]+|"[^"]*"|'[^']*'))*)\s*=\s*(.*)$/.exec(s);
    if (!m) { out.push(at(no, `“${s.slice(0, 40)}” is no “name = value”.`)); continue; }
    if (keys.has(m[1])) out.push(at(no, `${m[1]} is there twice in this table (first in line ${keys.get(m[1])}).`));
    keys.set(m[1], no);
    let v = m[2];
    const triple = /^("""|''')/.exec(v)?.[1];
    if (triple) { if (v.indexOf(triple, 3) < 0) { while (i < all.length && !all[i].includes(triple)) i++; if (i >= all.length) out.push(at(no, `This text never ends. ${triple} is missing.`)); i++; } continue; }
    if (v[0] === '[' || v[0] === '{') {
      const deep = (t) => { let d = 0, q = ''; for (let k = 0; k < t.length; k++) { const c = t[k]; if (q) { if (c === '\\' && q === '"') k++; else if (c === q || c === '\n') q = ''; } else if (c === '"' || c === '\'') q = c; else if (c === '#') { while (k < t.length && t[k] !== '\n') k++; } else if ('[{'.includes(c)) d++; else if (']}'.includes(c)) d--; } return d; };
      while (deep(v) > 0 && i < all.length) v += `\n${all[i++]}`;
      if (deep(v) > 0) out.push(at(no, `The ${v[0]} of this line is never closed.`));
      continue;
    }
    if (!v || v[0] === '#') out.push(at(no, `${m[1]} has no value.`));
    else if (!VALUE.test(v)) out.push(at(no, /^["']/.test(v) ? 'This text is not closed, or something follows it.' : /^(True|False|yes|no|on|off)\b/.test(v) ? 'TOML writes true and false.' : `“${v.slice(0, 40)}” needs quotes.`));
  }
  return out;
}

function requirements(text) {
  const out = [], seen = new Map();
  let more = false;
  rows(text).forEach((l, i) => {
    const s = l.replace(/(^|\s)#.*$/, '').trim(), goes = more;
    more = /\\$/.test(s);
    if (!s || goes || /^(-|https?:|git\+|\.{0,2}\/|file:)/.test(s) || /^[\w./\\-]+\.(whl|zip|tar\.gz)$/.test(s) || /\$\{/.test(s)) return;
    const m = /^([A-Za-z\d](?:[\w.-]*[A-Za-z\d])?)\s*(\[[\w\s,.-]*\])?\s*(@\s*\S+|\(?[^;]*\)?)?\s*(;.*)?$/.exec(s.replace(/\s*\\$/, '').replace(/\s+--hash=.*$/, ''));
    if (!m) { out.push(at(i + 1, /^(pip3?|python)\s/.test(s) ? 'Only the names of packages stand here, not commands.' : `“${s.slice(0, 40)}” is no package.`)); return; }
    const v = (m[3] || '').trim();
    if (/^install\s/.test(v)) out.push(at(i + 1, 'Only the names of packages stand here, not commands.'));
    else if (/^=[^=]/.test(v)) out.push(at(i + 1, `Write two equal signs: ${m[1]}=${v}`));
    else if (v && v[0] !== '@' && !/^\(?\s*(===?|~=|!=|<=?|>=?)\s*[\w.*+!-]+(\s*,\s*(===?|~=|!=|<=?|>=?)\s*[\w.*+!-]+)*\s*,?\s*\)?$/.test(v)) out.push(at(i + 1, /^\d/.test(v) ? `Write ${m[1]}==${v}` : `“${v.slice(0, 30)}” is no version. Write ${m[1]}>=1.0.`));
    if (/^(os|sys|json|re|math|random|datetime|time|csv|sqlite3|tkinter|subprocess|pathlib|collections|itertools|unittest|hashlib|shutil|urllib)$/.test(m[1])) out.push(at(i + 1, `${m[1]} comes with Python and is not installed. Take it out.`));
    const key = m[1].toLowerCase().replace(/[._]/g, '-');
    if (seen.has(key) && !m[4] && !seen.get(key)[1]) out.push(at(i + 1, `${m[1]} is there twice (first in line ${seen.get(key)[0]}).`));
    seen.set(key, [i + 1, m[4]]);
  });
  return out;
}

function gitignore(text) {
  const out = [];
  rows(text).forEach((l, i) => {
    if (!l.trim() || l[0] === '#') return;
    if (/\S\s+#/.test(l)) out.push(at(i + 1, 'A note needs a line of its own; here it is taken as part of the name.'));
    else if (/^\.\//.test(l)) out.push(at(i + 1, `Git does not know ./ here, so nothing is left out. Write /${l.slice(2).trim()}.`));
    else if (/^[A-Za-z]:\\|\\(?=\w)/.test(l)) out.push(at(i + 1, `Write / and not \\: ${l.trim().replace(/^[A-Za-z]:/, '').replace(/\\/g, '/')}`));
  });
  return out;
}

/** A heading, or the address of one, by its letters only: each site makes the rest in another way. */
const slug = (h) => h.trim().toLowerCase().replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N}]/gu, '');
function markdown(text, { name = 'README.md', files = null } = {}) {
  const all = filesOf(files), out = [], heads = new Map(), links = [];
  let fence = null;
  rows(text).forEach((l, i, every) => {
    const f = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(l);
    if (fence) { if (f && f[1][0] === fence.sign[0] && f[1].length >= fence.sign.length && !f[2].trim()) fence = null; return; }
    if (f && !(f[1][0] === '`' && f[2].includes('`'))) { fence = { sign: f[1], line: i + 1 }; return; }
    const h = /^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/.exec(l) || (/^(=+|-+)\s*$/.test(every[i + 1] || '') && l.trim() ? [0, l] : null);
    if (h) { const s = slug(h[1]), n = heads.get(s) || 0; heads.set(s, n + 1); }
    for (const m of l.matchAll(/(?:id|name)=["']([^"']+)["']/g)) heads.set(slug(m[1]), 1);
    const plain = l.replace(/(`+)[^`].*?\1/g, (x) => ' '.repeat(x.length));
    for (const m of plain.matchAll(/\]\(\s*(?:<([^>]*)>|([^\s()]*(?:\([^\s()]*\)[^\s()]*)*))(?:\s+["'(][^)]*)?\s*\)/g)) links.push({ ref: m[1] ?? m[2], line: i + 1 });
    const d = /^ {0,3}\[[^\]^]+\]:\s*<?([^\s>]+)/.exec(plain);
    if (d) links.push({ ref: d[1], line: i + 1 });
  });
  if (fence) out.push(at(fence.line, `The block that begins here is never closed. Write ${fence.sign} below it.`));
  for (const l of links) {
    if (l.ref === '') { out.push(at(l.line, 'This link leads nowhere: ( ) is empty.')); continue; }
    if (l.ref[0] === '#') { let id = l.ref.slice(1).toLowerCase(); try { id = decodeURIComponent(id); } catch {} if (slug(id) && !heads.has(slug(id)) && !heads.has(slug(id).replace(/\d+$/, '')) && !/^(user-content|top$|l\d)/.test(id)) out.push(at(l.line, `No heading is called ${l.ref}.`)); continue; }
    const t = all && target(name, l.ref);
    if (t && !t.startsWith('..') && tidy(t) && !there(all, t)) out.push(at(l.line, `The file ${l.ref} is not there.`));
  }
  return out;
}

module.exports = { packageJson, env, ini, toml, requirements, gitignore, markdown };
