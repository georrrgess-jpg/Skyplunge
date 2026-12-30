'use strict';
// The files of a project: which there are, whether one may be read or changed, and how its text is written on the disk
// (line ends, the mark at its beginning), so that a change leaves everything else as it was.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { secretFile } = require('./hidden');

const MOST = 20000, DEEP = 12, LARGE = 1 << 20;
const SKIP = /^(?:\.git|node_modules|bower_components|dist|build|out|target|bin|obj|\.next|\.nuxt|\.venv|venv|env|__pycache__|\.tox|\.mypy_cache|\.pytest_cache|\.gradle|\.idea|\.vs|vendor|coverage|\.cache|Pods|\.terraform)$/i;
const BINARY = /\.(?:png|jpe?g|gif|webp|bmp|ico|icns|psd|ai|pdf|docx?|xlsx?|pptx?|zip|7z|rar|gz|tgz|tar|exe|dll|so|dylib|lib|a|o|obj|class|jar|war|pyc|pyd|wasm|woff2?|ttf|otf|eot|mp[34]|m4a|wav|ogg|flac|avi|mov|mkv|webm|db|sqlite3?|pdb|bin|dat|blend|glb|fbx|stl|onnx|pt|parquet)$/i;
const MADE = /(?:^|\/)(?:package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json|poetry\.lock|Pipfile\.lock|uv\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock|go\.sum|packages\.lock\.json)$|\.min\.(?:js|css)$|\.map$|\.snap$/i;
const said = (text) => Object.assign(new Error(text), { said: true });
const key = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const slashes = (p) => p.replace(/\\/g, '/');

/** All files, as paths with "/" from the project's folder. Git knows best which belong to it. */
async function list(dir, git = null) {
  if (git && fs.existsSync(path.join(dir, '.git'))) {
    const out = [];
    const ok = await git.read(dir, ['ls-files', '--cached', '--others', '--exclude-standard'], { onLine: (l, of) => of === 'out' && out.length < MOST && !l.startsWith('"') && out.push(l) }).then(() => true, () => false);
    if (ok) return [...new Set(out)].filter((f) => !/(?:^|\/)(?:node_modules|\.git)\//.test(f));
  }
  const out = [], go = async (at, rel, deep) => {
    const all = await fs.promises.readdir(at, { withFileTypes: true }).catch(() => []);
    for (const d of all.sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (out.length >= MOST) return;
      if (d.isDirectory() && !SKIP.test(d.name) && deep < DEEP) await go(path.join(at, d.name), `${rel}${d.name}/`, deep + 1);
      else if (d.isFile()) out.push(rel + d.name);
    }
  };
  await go(dir, '', 0);
  return out;
}

const inside = (dir, file) => { const r = path.relative(dir, file); return r && !r.startsWith('..') && !path.isAbsolute(r); };

/**
 * The real place of a file that was named, or a refusal in plain words: outside the project, also by way of a link, git's own
 * files, and files of keys. @param rel as it was named  @param how { files: to find "auth.js" that lies deeper, fresh: it may be a new one }
 */
async function place(dir, rel, { files = null, fresh = false } = {}) {
  let name = slashes(String(rel).trim().replace(/^["'`“]|["'`”]$/g, '')).replace(/^\.\//, '');
  const root = await fs.promises.realpath(dir);
  if (path.isAbsolute(name) || /^[a-z]:/i.test(name)) {
    const full = path.resolve(name), at = [dir, root].find((d) => inside(d, full));
    if (!at) throw said(`“${name}” is outside the project, so I leave it alone`);
    name = slashes(path.relative(at, full));
  }
  if (!name || name.includes('\0') || /:/.test(name)) throw said(`“${name}” is no name of a file`);
  let full = path.resolve(root, name);
  if (!inside(root, full)) throw said(`“${name}” is outside the project, so I leave it alone`);
  const there = async (f) => fs.promises.lstat(f).catch(() => null);
  if (!(await there(full)) && files) {
    const low = name.toLowerCase(), ends = files.filter((f) => f.toLowerCase() === low || f.toLowerCase().endsWith(`/${low}`));
    if (ends.length > 1 && !fresh) throw said(`there is more than one ${name}: ${ends.slice(0, 5).join(', ')}`);
    if (ends.length === 1 && (!fresh || !name.includes('/'))) full = path.resolve(root, (name = ends[0]));
  }
  const parts = slashes(path.relative(root, full)).split('/');
  if (parts.some((p) => /^\.git$/i.test(p.replace(/[. ]+$/, '')))) throw said('those are git’s own files, which I don’t touch');
  if (secretFile(full)) throw said(`${path.basename(full)} holds keys or passwords, so I don’t open it`);
  // A link on the way leads somewhere else, whatever its name says.
  let up = full;
  while (!(await there(up))) up = path.dirname(up);
  const real = path.join(await fs.promises.realpath(up), path.relative(up, full));
  if (real !== root && !inside(root, real)) throw said(`“${name}” is a link to somewhere outside the project, so I leave it alone`);
  if (secretFile(real)) throw said(`${name} leads to a file with keys, so I don’t open it`);
  if (slashes(path.relative(root, real)).split('/').some((p) => /^\.git$/i.test(p))) throw said('those are git’s own files, which I don’t touch'); // by a short name such as GIT~1
  const s = await there(real);
  if (s && !s.isFile()) throw said(`“${name}” is a folder`);
  if (!s && !fresh) throw said(`there is no ${name} in the project`);
  return { file: real, name: slashes(path.relative(root, real)), there: !!s };
}

const hash = (data) => crypto.createHash('sha1').update(data).digest('hex');

/** The text of a file with what it takes to write it back just like that: { text with \n only, bom, ends of each line, main end, hash, mode } */
async function open(file) {
  const s = await fs.promises.stat(file), name = path.basename(file);
  if (s.size > LARGE) throw said(`${name} is too large to work on`);
  const data = await fs.promises.readFile(file);
  if (BINARY.test(name) || data.includes(0)) throw said(`${name} is no text`);
  const bom = data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf;
  let raw;
  try {
    raw = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bom ? data.subarray(3) : data);
  } catch {
    throw said(`${name} is written in an old way (not UTF-8), and I might spoil its letters`);
  }
  const ends = raw.match(/\r\n|\n/g) || [], crlf = ends.filter((e) => e.length === 2).length;
  return { text: raw.replace(/\r\n/g, '\n'), bom, ends, end: crlf * 2 > ends.length ? '\r\n' : '\n', hash: hash(data), mode: s.mode };
}

/** The bytes for a new text of a file that was opened as `was`. @param kept for each new line the old line that it is, or -1 */
function bytes(text, was, kept = []) {
  const lines = text.split('\n'), mixed = new Set(was.ends).size > 1;
  const body = lines.map((l, i) => (i === lines.length - 1 ? l : l + ((mixed && was.ends[kept[i]]) || was.end))).join('');
  return Buffer.from((was.bom ? '\ufeff' : '') + body, 'utf8');
}

module.exports = { list, place, open, bytes, hash, inside, key, slashes, said, BINARY, MADE, SKIP, LARGE };
