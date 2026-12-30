'use strict';
// Which source file uses which. Every language says it in its own way: by a path, by the name of a module, by a folder,
// or only by the name of a type. Whatever cannot be told is left open, since "No import found" makes people delete files.
const path = require('node:path');

const JS = /\.(?:[cm]?[jt]sx?|vue|svelte)$/i, STYLE = /\.s?css$/i, C = /\.(?:c|cc|cpp|h|hpp)$/i;
const TYPED = { java: 'jvm', kt: 'jvm', scala: 'jvm', cs: 'cs', swift: 'swift', php: 'php', rb: 'rb' }; // files that find each other by the names in them
const SOURCE = '(?:[cm]?[jt]sx?|vue|svelte|s?css|py|rb|php|lua|dart|sql|go|rs)';
const ENDS = ['.ts', '.tsx', '.d.ts', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.vue', '.svelte', '.json', '.css', '.scss'];
const STARTS = /^(?:index|main|app|server|cli|start|setup|manage|conftest|wsgi|asgi|__main__|__init__|program|startup|lib|mod|build|gulpfile|gruntfile|rakefile|package-info|module-info)\.|\.(?:config|conf|setup|test|spec|stories|story|bench|e2e|cy|d)\.\w+$|^test_|_test\.\w+$|(?:Tests?|Spec|IT)\.(?:java|kt|cs|swift|scala|php)$/;
const APART = /(?:^|\/)(?:tests?|__tests__|__mocks__|specs?|e2e|cypress|scripts?|bin|cmd|tools|examples?|samples?|demos?|bench(?:marks?)?|migrations?|seeds?|fixtures|pages|routes|benches)(?:\/|$)/i;
const NEXT = /^(?:page|layout|route|loading|error|not-found|template|default|middleware|instrumentation|\+(?:page|layout|server|error).*)\.(?:[cm]?[jt]sx?|svelte)$/i;
const RUNS = /^#!|\bif\s+__name__\s*==|^\s*package\s+main\b|\bfunc\s+main\s*\(|\bfn\s+main\s*\(|\bfun\s+main\s*\(|\b(?:int|void|auto)\s+(?:w)?[mM]ain\s*\(|\bstatic\s+(?:async\s+)?(?:void|int|Task(?:<int>)?)\s+[mM]ain\s*\(|^@main\b|\bobject\s+\w+\s+extends\s+App\b/m;
const all = (text, re) => [...text.matchAll(re)];

/**
 * What one file says about others, from its whole text. @param name its path from the root of the project
 * @returns { uses: [{ to, how }], names, types, entry: whether it is started by itself or nobody can tell }
 */
function reads(text, name) {
  const ext = path.posix.extname(name).slice(1).toLowerCase(), base = path.posix.basename(name), uses = [], add = (to, how) => { if (to && uses.length < 3000) uses.push({ to, how }); };
  const out = { uses, names: null, types: null, entry: ext === 'sql' || STARTS.test(base) || NEXT.test(base) || APART.test(path.posix.dirname(name)) || RUNS.test(text) };
  if (JS.test(name)) {
    for (const m of all(text, /\b(?:from|import|require|require\.resolve|importScripts|mock)\s*\(?\s*(['"`])([^'"`\r\n$]{1,200})\1/g)) add(m[2], 'js');
    for (const m of all(text, /\b(?:join|resolve)\(\s*(?:__dirname|import\.meta\.dirname)((?:\s*,\s*['"`][^'"`\r\n]{1,120}['"`])+)/g)) add('./' + all(m[1], /['"`]([^'"`]+)['"`]/g).map((x) => x[1]).join('/'), 'maybe');
    // import(`./pages/${name}.js`) can mean anything in that folder.
    for (const m of all(text, /\b(?:require|import)\(\s*['"`](\.{1,2}\/(?:[\w.@/-]*\/)?)[\w.-]*(?:['"`]\s*\+|\$\{)/g)) add(m[1], 'folder');
    for (const m of all(text, /(['"`])(\.{1,2}\/[^'"`\s$]{1,200})\1/g)) add(m[2], 'maybe');
  }
  if (/\.(?:html?|vue|svelte)$/i.test(name)) for (const m of all(text, /\b(?:src|href)\s*=\s*["']([^"'\s]{1,200})["']/gi)) add(m[1], 'web');
  if (STYLE.test(name) || /\.(?:vue|svelte|html?)$/i.test(name)) for (const m of all(text, /@(?:import|use|forward)\s+(?:url\(\s*)?["']?([^"'\s;)]{1,200})/g)) add(m[1], 'style');
  if (C.test(name)) for (const m of all(text, /^[ \t]*#[ \t]*(?:include|import)[ \t]*["<]([^">\r\n]{1,200})[">]/gm)) add(m[1], 'c');
  if (ext === 'py') {
    for (const m of all(text, /^[ \t]*from[ \t]+(\.*)([\w.]*)[ \t]+import[ \t]+(?:\(([^)]*)\)|([^\r\n#]*))/gm)) add([m[1].length, m[2], (m[3] ?? m[4]).replace(/#.*$/gm, '').split(',').map((s) => s.trim().split(/\s/)[0]).filter((s) => /^\w+$/.test(s))], 'py');
    for (const m of all(text, /^[ \t]*import[ \t]+([^\r\n#(]+)/gm)) for (const s of m[1].split(',')) add([0, s.trim().split(/\s/)[0], []], 'py');
  }
  if (ext === 'go') for (const m of all(text, /^[ \t]*import[ \t]+(?:\(([^)]*)\)|([^\r\n]*))/gm)) for (const [, s] of all(m[1] ?? m[2], /"([^"\r\n]{1,200})"/g)) add(s, 'go');
  if (ext === 'rs') {
    for (const m of all(text, /(?:#\[path\s*=\s*"([^"]+)"\]\s*)?^[ \t]*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm)) add(m[1] ? [m[1], true] : [m[2], false], 'rs');
    for (const m of all(text, /\bcrate::([\w:]+)/g)) add(m[1], 'crate');
  }
  if (['java', 'kt', 'scala'].includes(ext)) for (const m of all(text, /^[ \t]*import[ \t]+(?:static[ \t]+)?([\w.]+(?:\.[*_])?)/gm)) add(m[1], 'jvm');
  if (ext === 'php') for (const m of all(text, /\b(?:require|include)(?:_once)?\b[^'"\r\n;]{0,60}['"]([^'"\r\n]{1,200})['"]/g)) add(m[1].replace(/^\//, './'), 'here');
  if (ext === 'rb') for (const m of all(text, /\brequire(_relative)?[ (]+['"]([^'"\r\n]{1,200})['"]/g)) add(m[1] ? './' + m[2] : m[2], m[1] ? 'here' : 'tail');
  if (ext === 'lua') for (const m of all(text, /\brequire\b[ (]*['"]([\w./-]{1,200})['"]/g)) add(m[1].replaceAll('.', '/'), 'tail');
  if (ext === 'dart') for (const m of all(text, /^[ \t]*(?:import|export|part)[ \t]+['"]([^'"\r\n]{1,200})['"]/gm)) add(m[1].replace(/^package:[^/]+\//, 'lib/'), m[1].startsWith('package:') ? 'tail' : 'here');
  // A worker, a window or a script is started by the name of its file.
  for (const m of all(text, new RegExp(`['"\`/}]([\\w@./-]{1,160}\\.${SOURCE})(?=['"\`?#])`, 'gi'))) add(m[1], 'maybe');
  // Whoever goes through a folder uses all that is in it.
  if (/readdir|import\.meta\.glob|require\.context|\bglob\w*\(|listdir|iterdir|require_all|Dir\[/.test(text)) for (const m of all(text, /['"`]([\w./-]{1,120}?)(?:\/\*[^'"`]*)?['"`]/g)) add(m[1], 'folder');
  if (TYPED[ext]) {
    out.names = new Set((text.match(/\b[A-Z]\w{2,}\b/g) || []).slice(0, 60000));
    out.types = new Set(all(text, /\b(?:class|struct|interface|enum|record|protocol|object|trait|extension|typealias|actor|module)\s+(?:\w+::)*([A-Z]\w{2,})/g).map((m) => m[1]));
    if (!out.types.size) out.entry = true; // loose functions can be called from anywhere
  }
  return out;
}

/**
 * Follows what the files say. A name that two files share makes neither of them look used.
 * @param files [{ at: path from the root with /, reads }], about { others: files that are not on the map but name some, seen: all paths there are, modules, partial: whether there are more files than were looked at }
 * @returns { used: Set, links: [[i, j]], missing: [[...] per file] }
 */
function connect(files, { others = [], seen = new Set(), modules = [], partial = false } = {}) {
  const at = files.map((f) => f.at.toLowerCase()), exact = new Map(at.map((s, i) => [s, i])), tails = new Map(), dirs = new Map(), types = new Map();
  const put = (map, k, v) => { const l = map.get(k); l ? l.push(v) : map.set(k, [v]); };
  at.forEach((s, i) => { put(tails, path.posix.basename(s), i); put(dirs, path.posix.dirname(s), i); });
  files.forEach((f, i) => {
    const kind = TYPED[path.posix.extname(at[i]).slice(1)];
    if (kind) for (const t of new Set([...(f.reads.types || []), path.posix.basename(f.at).split('.')[0]])) put(types, kind + ' ' + t, i);
  });
  const used = new Set(), links = [], lost = files.map(() => new Set()), pairs = new Set();
  const forms = (s, how) => {
    const m = /^(.*)\.([cm]?)js(x?)$/.exec(s), own = m ? [s, `${m[1]}.${m[2]}ts${m[3]}`, `${m[1]}.${m[2]}tsx`] : [s];
    if (how === 'style') { const { dir, base } = path.posix.parse(s), under = path.posix.join(dir, '_' + base); return [s, s + '.scss', s + '.css', under, under + '.scss', s + '/_index.scss']; }
    if (how === 'c') return [s];
    if (how === 'here' || how === 'tail') return [s, s + '.rb', s + '.php', s + '.lua', s + '/init.lua', s + '.dart'];
    return [...own, ...ENDS.map((e) => s + e), ...ENDS.map((e) => s + '/index' + e)];
  };
  const first = (list) => { for (const s of list) if (exact.has(s)) return exact.get(s); return undefined; };
  /** The one file whose path ends like that. */
  const tail = (list) => {
    for (const s of list) {
      const hits = (tails.get(path.posix.basename(s)) || []).filter((i) => at[i] === s || at[i].endsWith('/' + s));
      if (hits.length) return hits.length === 1 ? hits[0] : null;
    }
    return undefined;
  };
  const folderOf = (s) => dirs.get(s.replace(/\/$/, '') || '.');

  function follow(i, from, { uses, names }) {
    const dir = path.posix.dirname(from), own = path.posix.extname(from).slice(1);
    const hit = (j) => {
      if (j == null || j === i) return;
      used.add(j);
      const k = i * files.length + j;
      if (i >= 0 && !pairs.has(k)) pairs.add(k), links.push([i, j]);
    };
    for (const { to, how } of uses) {
      if (how === 'py') { python(hit, dir, to, i); continue; }
      if (how === 'rs') { const base = path.posix.basename(from, '.rs'), home = to[1] || ['main', 'lib', 'mod'].includes(base) ? dir : path.posix.join(dir, base); const s = path.posix.join(home, to[0].toLowerCase()); hit(first([s, s + '.rs', s + '/mod.rs'])); continue; }
      if (how === 'crate') {
        const src = dir.split('/').includes('src') ? dir.slice(0, (dir + '/').lastIndexOf('src/') + 3) : dir;
        for (let p = to.toLowerCase().split('::').filter(Boolean); p.length; p.pop()) { const s = path.posix.join(src, ...p), j = first([s + '.rs', s + '/mod.rs']); if (j !== undefined) { hit(j); break; } }
        continue;
      }
      if (how === 'go') { (go(to.toLowerCase()) || []).filter((j) => at[j].endsWith('.go')).forEach(hit); continue; }
      if (how === 'jvm') {
        const p = to.replace(/\.[*_]$/, '').split('.').join('/').toLowerCase(), wide = /\.[*_]$/.test(to), endings = ['.java', '.kt', '.scala'];
        if (wide) for (const [d, l] of dirs) { if (d === p || d.endsWith('/' + p)) l.forEach(hit); }
        hit(tail([...endings.map((e) => p + e), ...endings.map((e) => path.posix.dirname(p) + e)]));
        continue;
      }
      const s = to.toLowerCase().replaceAll('\\', '/').replace(/[?#].*$/, '');
      if (how === 'folder') { for (const d of [path.posix.join(dir, s), s.replace(/^(?:\.{0,2}\/)+/, '')]) if ((d !== dir && d !== '.') || /^\.\/$/.test(s)) (folderOf(d) || []).forEach(hit); continue; }
      if (/^[a-z][\w+.-]*:/.test(s) || s.startsWith('//')) continue;
      const near = /^\.{1,2}(?:\/|$)/.test(s), beside = path.posix.join(dir, s), bare = !near && how === 'js' && !s.includes('/');
      let j = bare ? undefined : first(forms(beside, how));
      if (j === undefined && !near && !bare) j = tail(forms(s.replace(/^(?:[@~#]|\$\w+)?\//, ''), how));
      if (j === undefined && how === 'maybe') j = tail(forms(s.replace(/^(?:\.{1,2}\/)+/, ''), how).slice(0, 3));
      hit(j);
      // Only what is certainly meant to be a file here is missed, and not a picture or a built one that the map leaves out.
      const theirs = near && ['js', 'here', 'style'].includes(how) && !beside.startsWith('..') && !/(?:^|\/)(?:dist|build|out|target|node_modules|vendor|generated)(?:\/|$)/.test(beside);
      if (i >= 0 && j === undefined && theirs && !forms(beside, how).some((x) => seen.has(x)) && !folderOf(beside) && !seen.has(beside + '/')) lost[i].add(to);
    }
    const kind = TYPED[own];
    if (names && kind) for (const n of names) { const l = types.get(kind + ' ' + n); if (l && !l.includes(i)) l.length === 1 ? hit(l[0]) : l.forEach((j) => used.add(j)); }
  }
  function python(hit, dir, [dots, mod, wanted], i) {
    const p = mod.toLowerCase().replaceAll('.', '/'), start = dots ? path.posix.join(dir, ...Array(dots - 1).fill('..')) : '';
    const one = (s) => {
      const list = [s + '.py', s + '/__init__.py'];
      if (dots) return first(list.map((x) => path.posix.join(start, x)));
      return first([...list.map((x) => path.posix.join(dir, x)), ...list, ...list.map((x) => 'src/' + x)]) ?? (s.includes('/') ? tail(list) : undefined);
    };
    let any = false;
    for (const s of [p, ...wanted.map((w) => (p ? p + '/' : '') + w.toLowerCase())]) { if (!s) continue; const j = one(s); if (j != null) any = true; hit(j); }
    if (dots && !any && p && !path.posix.join(start, p).startsWith('..') && !dirs.has(path.posix.join(start, p)) && i >= 0) lost[i].add('.'.repeat(dots) + mod);
  }
  function go(s) {
    for (const { dir, name } of modules) if (s === name || s.startsWith(name + '/')) return dirs.get(path.posix.join(dir, s.slice(name.length + 1)) || '.');
    if (modules.length) return null;
    for (let p = s.split('/'); p.length > 1; p = p.slice(1)) if (dirs.has(p.join('/'))) return dirs.get(p.join('/'));
    return null;
  }
  files.forEach((f, i) => follow(i, at[i], f.reads));
  for (const o of others) follow(-1, o.at.toLowerCase(), o.reads);

  // Files of one package see each other without a word, and nobody ever includes a .cpp: it goes with its header.
  for (const [, l] of dirs) { const pack = l.filter((i) => at[i].endsWith('.go')); if (pack.some((i) => used.has(i) || files[i].reads.entry)) pack.forEach((i) => used.add(i)); }
  at.forEach((s, i) => {
    if (!/\.(?:c|cc|cpp)$/.test(s) || used.has(i)) return;
    const base = path.posix.basename(s).replace(/\.\w+$/, ''), heads = ['.h', '.hpp'].flatMap((e) => tails.get(base + e) || []);
    if (!heads.length || heads.some((h) => used.has(h))) used.add(i);
  });
  files.forEach((f, i) => { if (f.reads.entry) used.add(i); });
  return { used, links, missing: lost.map((s) => (partial ? [] : [...s].slice(0, 4))) };
}

/** What a page of the web or package.json names, though neither is on the map. */
function outside(text, name) {
  if (!/package\.json$/i.test(name)) return reads(text, name);
  const uses = [], about = JSON.parse(text);
  (function go(v) {
    if (typeof v === 'string') for (const m of v.matchAll(new RegExp(`[\\w@./-]+\\.${SOURCE}\\b|\\.{1,2}/[\\w./-]+`, 'gi'))) uses.push({ to: m[0].startsWith('.') ? m[0] : './' + m[0], how: 'maybe' });
    else if (v && typeof v === 'object') Object.values(v).forEach(go);
  })([about.module, about.browser, about.bin, about.exports, about.scripts, about.files]);
  if (typeof about.main === 'string') uses.push({ to: './' + about.main.replace(/^\.\//, ''), how: 'maybe' });
  return { uses };
}

module.exports = { reads, connect, outside };
