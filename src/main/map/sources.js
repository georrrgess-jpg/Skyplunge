'use strict';
// The worker takes a read-only snapshot. Never open a document, start a scan,
// download a cloud placeholder or visit a web page just to make a map.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Library } = require('../library/library');
const { under, key, PRIVATE } = require('../library/scope');
const { blot, isSecret } = require('../memory/secrets');
const { graph } = require('./graph');
const { reads, outside } = require('./imports');

const LIMIT = 2000;
const sourceCode = /\.(?:[cm]?[jt]sx?|py|rb|rs|go|java|kt|swift|cs|cpp|cc|c|hpp|h|vue|svelte|css|scss|php|lua|sql|dart|scala)$/i;
const skip = /^(?:[.$~].*|node_modules|vendor|site-packages|__pycache__|v?env|dist|build|out|target|obj|bin|coverage|appdata|windows|program files.*|system volume information)$/i;
const note = (file) => /\.(?:txt|md|markdown|rtf)$/i.test(file) || /(?:^|[\\/\s_.-])notes?(?:[\\/\s_.-]|$)/i.test(file);
const kindOf = (file) => note(file) ? 'Note' : /\.(?:xlsx?|csv|tsv|xlsm)$/i.test(file) ? 'Table' :
  /\.pdf$/i.test(file) ? 'PDF' : /\.eml$/i.test(file) ? 'Mail' : /\.(?:png|jpg|jpeg|tiff?|webp|bmp)$/i.test(file) ? 'Scan' : 'Document';
const fingerprint = (s) => s.trim() && createHash('sha256').update(s).digest('hex');
const clean = (s) => {
  const lines = s.split('\n');
  return lines.filter((line, i) => !isSecret(line) && (!i || !isSecret(lines[i - 1] + ' ' + line))).map(blot).join('\n').trim();
};
const allowed = (spec, file) => Library.prototype.includes.call(null, file, spec.roots);
const codeAllowed = (spec, file) => under(file, spec.root) && !PRIVATE.test(file) &&
  !spec.roots.some((r) => !r.on && under(file, r.dir)) && ![path.basename(spec.root), ...path.relative(spec.root, file).split(path.sep)].some((p) => skip.test(p));

function chapters(file, parts, time) {
  const out = [];
  let last = '', current;
  const begin = (title) => {
    current = { title, key: file + '#' + out.length, file, time, kind: 'Chapter', place: path.basename(file), text: '' };
    out.push(current);
  };
  for (const { head, body } of parts) {
    if (head && head !== last) begin(head);
    last = head;
    for (const line of body.split('\n')) {
      const heading = /^(?:chapter|part|book|section|appendix)\s+[\p{L}\d]+(?:[ .:–—-]|$)|^#{1,3}\s/iu.test(line.trim()) && line.length < 140;
      if (heading) begin(line.trim());
      else if (line.trim()) {
        if (!current) begin('Opening');
        current.text += line + '\n';
      }
    }
  }
  if (out.length < 2) throw Error('I couldn’t find separate chapters in the index. Try a text with chapter headings.');
  return out;
}

function indexed(spec, rows) {
  if (!spec.db || !fs.existsSync(spec.db)) return;
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(spec.db, { readOnly: true });
  try {
    db.exec('BEGIN');
    const files = db.prepare("SELECT id, path, name, size, mtime, last FROM files WHERE state = 'ok' ORDER BY mtime DESC, path");
    const read = db.prepare('SELECT head, body FROM passages WHERE rowid BETWEEN ? AND ? ORDER BY rowid');
    for (const row of files.iterate()) {
      if (rows.length > LIMIT) break;
      const { path: file, name: title, mtime: time, size } = row;
      if (!allowed(spec, file)) continue;
      if (spec.mode === 'chapters' ? key(file) !== key(spec.root) : spec.mode === 'notes' ? !note(file) : !under(file, spec.root)) continue;
      const parts = read.all(row.id, row.last);
      if (spec.mode === 'chapters') {
        rows.push(...chapters(file, parts, time).slice(0, LIMIT + 1));
        break;
      }
      const text = parts.map((p, i) => (p.head && p.head !== parts[i - 1]?.head ? p.head + '\n' : '') + p.body).join('\n');
      rows.push({ file, key: file, title, time, size, amount: text.length || size, fingerprint: fingerprint(text),
        relative: spec.root ? path.relative(spec.root, file) : file, text: text.slice(0, 16384), kind: kindOf(file) });
    }
  } finally { db.close(); }
}

// Source extensions aren't in Your files. Only an explicitly chosen project
// gets this second, bounded pass. No symlinks, generated trees, or config files. Pages of the web, package.json and
// go.mod are looked at for the files that they name, and are not on the map.
function project(spec, rows) {
  const dirs = [spec.root], about = { others: [], seen: new Set(), modules: [] };
  let skipped = 0;
  for (let d = 0; d < dirs.length && d < 4000 && rows.length <= LIMIT; d++) {
    const dir = dirs[d];
    let entries;
    try {
      if (key(fs.realpathSync(dir)) !== key(dir)) continue;
      entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name, 'en'));
    } catch { skipped++; continue; }
    for (const e of entries) {
      const file = path.join(dir, e.name);
      if (skip.test(e.name) || !codeAllowed(spec, file)) continue;
      const at = path.relative(spec.root, file).replaceAll('\\', '/');
      about.seen.add(at.toLowerCase() + (e.isDirectory() ? '/' : ''));
      if (e.isDirectory()) { dirs.push(file); continue; }
      if (e.isFile() && NAMING.test(e.name) && about.others.length < 500) naming(file, at, about);
      if (!e.isFile() || !sourceCode.test(file) || /\.min\./i.test(file)) continue;
      try {
        const stat = fs.lstatSync(file);
        if (!stat.isFile() || stat.size > 512 * 1024 || (process.platform === 'win32' && stat.blocks === 0 && stat.size > 4096)) { skipped++; continue; }
        const text = fs.readFileSync(file, 'utf8');
        if (text.includes('\0')) { skipped++; continue; }
        rows.push({ file, key: file, title: e.name, time: stat.mtimeMs, size: stat.size, amount: text.length,
          relative: path.relative(spec.root, file), reads: reads(text, at), kind: 'Code', fingerprint: fingerprint(text), text: text.slice(0, 16384) });
        if (rows.length > LIMIT) break;
      } catch { skipped++; }
    }
  }
  about.partial = rows.length > LIMIT || dirs.length > 4000;
  return { skipped: skipped + Math.max(0, dirs.length - 4000), about };
}
const NAMING = /\.html?$|^package\.json$|^go\.mod$/i;
function naming(file, at, about) {
  try {
    if (fs.lstatSync(file).size > 512 * 1024) return;
    const text = fs.readFileSync(file, 'utf8'), module = /go\.mod$/i.test(at) && /^module\s+(\S+)/m.exec(text);
    if (module) about.modules.push({ dir: path.posix.dirname(at.toLowerCase()), name: module[1].toLowerCase() });
    else if (!/go\.mod$/i.test(at)) about.others.push({ at, reads: outside(text, at) });
  } catch {} // then it names nothing
}

function research(parts) {
  const list = [];
  function add(origin, job, saved, time) {
    if (!saved?.sources?.length) return;
    const seen = new Map();
    for (const page of saved.sources) {
      if (!/^https?:\/\//i.test(page.url) || seen.has(page.url)) continue;
      let url;
      try { url = new URL(page.url); } catch { continue; }
      const lines = (saved.text || saved.result || '').split('\n').filter((line) => line.includes(page.url));
      const cells = (saved.table?.rows || []).filter((r) => r.href === page.url).map((r) => r.cells?.join(' '));
      const text = [page.text, page.snippet, ...cells, ...lines.map((s) => s.replaceAll(page.url, '')), url.pathname.replace(/[/_-]/g, ' ')].filter(Boolean).join('\n');
      seen.set(page.url, { key: page.url, url: page.url, title: page.title || url.hostname, text: text.slice(0, 16000),
        time: Date.parse(page.date) || time, place: url.hostname, kind: 'Page' });
    }
    if (seen.size) list.push({ origin, id: job.id, title: job.title || job.ask, time, rows: [...seen.values()] });
  }
  for (const job of parts.web?.results?.() || []) add('web', job, job, job.at);
  for (const job of parts.crew?.past || []) if (!job.web) add('crew', job, job.show, job.over);
  return list.sort((a, b) => b.time - a.time);
}

function build(spec) {
  const rows = spec.extra || [];
  let skipped = 0, about;
  if (spec.mode === 'code') ({ skipped, about } = project(spec, rows));
  if (spec.mode !== 'research') indexed(spec, rows);
  const limited = rows.length > LIMIT;
  rows.length = Math.min(LIMIT, rows.length);
  for (const r of rows) {
    r.fingerprint ??= r.kind !== 'Page' && fingerprint(r.text);
    r.text = clean(r.text.slice(0, 16384));
    r.title = blot(r.title);
  }
  return { ...graph(rows, about), skipped, limited };
}

module.exports = { build, research, codeAllowed, chapters };
