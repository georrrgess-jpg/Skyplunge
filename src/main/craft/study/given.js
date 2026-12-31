'use strict';
// The files of the user that a study tool works from: "analyse survey.csv", "Anki cards from my lecture 3 notes", "this PDF".
// Only the one that was named or pointed at is taken, never one that merely might fit: a wrong table would give a wrong answer.
const fs = require('fs');
const path = require('path');
const { bare } = require('../../aides/private');

const DEEP = 4, MOST = 30000;
const SKIP = /^(?:node_modules|\.|\$|appdata$|library$|venv$|__pycache__$)/i;
const plain = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const no = (text) => Object.assign(new Error(text), { said: true });

/** The user's own folders, those in OneDrive included. */
function rootsOf(ctx) {
  const of = (name) => { try { return ctx.app.getPath(name); } catch { return ''; } }, home = of('home'), names = ['Desktop', 'Documents', 'Downloads'];
  let cloud = [];
  try { cloud = fs.readdirSync(home).filter((d) => /^OneDrive/i.test(d)).flatMap((d) => names.map((n) => path.join(home, d, n))); } catch {}
  return [...new Set([of('downloads'), of('documents'), of('desktop'), ...cloud].filter((d) => d && fs.existsSync(d)))];
}

/** All files with one of the endings, the newest first. */
async function all(roots, ext) {
  const out = [], line = roots.map((dir) => ({ dir, deep: 0 }));
  let seen = 0;
  while (line.length && seen < MOST) {
    const { dir, deep } = line.shift();
    const rows = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []);
    seen += rows.length;
    for (const r of rows) {
      if (r.isDirectory()) { if (deep < DEEP && !SKIP.test(r.name)) line.push({ dir: path.join(dir, r.name), deep: deep + 1 }); }
      else if (ext.test(r.name) && !r.name.startsWith('~$')) out.push(path.join(dir, r.name));
    }
  }
  const at = new Map(await Promise.all([...new Set(out)].map(async (f) => [f, (await fs.promises.stat(f).catch(() => null))?.mtimeMs || 0])));
  return [...at].sort((a, b) => b[1] - a[1]).map(([f]) => f);
}

const WITH_END = /(?:"([^"\n]+\.\w{1,5})"|“([^”\n]+\.\w{1,5})”|((?:[A-Za-z]:|~)?(?:[\\/][^\\/:*?"<>|\n]+)+\.\w{1,5})|([^\s\\/:*?"<>|,;()]+\.[A-Za-z]\w{0,4}))(?![\w])/g;
/** The names with an ending that are in a sentence. */
const named = (text, ext) => [...String(text).matchAll(WITH_END)].map((m) => (m[1] || m[2] || m[3] || m[4]).trim()).filter((n) => ext.test(n));

const KIND = '(?:notes?|slides?|lectures?|files?|pdfs?|documents?|tables?|spreadsheets?|csv|excel(?: file| sheet)?|data(?: ?set| file)?|papers?|chapters?|handouts?|word (?:file|document))';
const THIS = new RegExp(`\\b(?:from|of|in|on|with|for|analy[sz]e|plot|load|use|using|into|explore|clean) (?:this|that|these|the open|the selected|my open)(?: ${KIND})?\\b|\\bwhat(?:’s|'s| is) (?:open|selected)\\b`, 'i');
const LATEST = new RegExp(`\\bthe (?:last|latest|newest)(?: ${KIND})?(?: (?:i|that i))?(?: downloaded| download)?\\b`, 'i');
const CALLED = new RegExp(`\\b(?:my|the|our)\\s+((?:[\\p{L}\\p{N}_&'’.-]+\\s+){0,5}?${KIND}(?:\\s+(?:\\d{1,3}|${KIND}))*(?:\\s+(?:on|about|called|named|for|from)\\s+(?:[\\p{L}\\p{N}_&'’.-]+\\s*){1,5})?)`, 'giu');
const EMPTY = new Set('the my our a an of on in about called named for from with and to file files data dataset set document documents table'.split(' '));

/**
 * @param o { ctx, request, ext: which endings will do, project: gone on with, after: files of the jobs before, most }
 * @returns { files: [path], how: 'named' | 'this' | 'before' | 'project' | '' }. Throws when a file is named that is not there
 */
async function find({ ctx, request, ext, project = null, after = [], most = 4 }) {
  const before = after.filter((f) => ext.test(f) && fs.existsSync(f)), names = [...new Set(named(request, ext))].slice(0, most);
  if (names.length) {
    const files = [];
    let list = null;
    for (const n of names) {
      const known = [...before, ...(project?.files || []).map((f) => f.path)].find((f) => path.basename(f).toLowerCase() === path.basename(n).toLowerCase() && fs.existsSync(f));
      const direct = path.isAbsolute(n) && fs.existsSync(n) ? n : known;
      list = direct ? list : list || await all(rootsOf(ctx), ext);
      const base = path.basename(n.replace(/\\/g, '/')), hit = direct || list.find((f) => path.basename(f).toLowerCase() === base.toLowerCase()) || list.find((f) => plain(path.basename(f)) === plain(base))
        // "my survey results.csv" is read as "results.csv" only
        || list.find((f) => plain(request).includes(plain(path.basename(f))));
      if (!hit) throw no(`I couldn’t find “${base}” on your desktop or in Documents or Downloads. Open it, or tell me where it is.`);
      files.push(hit);
    }
    return { files: [...new Set(files)], how: 'named' };
  }
  if (before.length) return { files: before.slice(0, most), how: 'before' };
  const found = ctx.parts?.toolkit?.inside?.found;
  if (THIS.test(request) && found) {
    const got = await found.find({ pointed: true, many: false, open: false, it: true, kind: 'file', ext, plural: false }, {}).catch(() => null), files = (got?.files || []).filter((f) => ext.test(f)).slice(0, most);
    if (files.length) return { files, how: 'this' };
  }
  if (project) {
    const files = project.files.map((f) => f.path).filter((f) => ext.test(f) && fs.existsSync(f));
    if (files.length) return { files: files.slice(0, most), how: 'project' };
  }
  if (LATEST.test(request)) {
    const [f] = await all(rootsOf(ctx), ext);
    if (f) return { files: [f], how: 'named' };
  }
  // "my lecture 3 notes": every word of the name has to be in the name of the file.
  for (const [, said] of String(request).matchAll(CALLED)) {
    const words = plain(said).split(' ').filter((w) => !EMPTY.has(w));
    if (!words.some((w) => !new RegExp(`^${KIND}$`, 'i').test(w))) continue;
    const list = await all(rootsOf(ctx), ext), fits = (f, ws) => { const own = plain(path.basename(f, path.extname(f))).split(' '); return ws.every((w) => own.some((o) => o === w || o.replace(/s$/, '') === w.replace(/s$/, ''))); };
    // "Lecture 3 respiration.pdf" are "my lecture 3 notes" too: only what says the form of a file may be missing in its name.
    const own = words.filter((w) => /^(?:lecture|chapter)s?$/.test(w) || !new RegExp(`^${KIND}$`, 'i').test(w)), hits = list.filter((f) => fits(f, words)), loose = hits.length ? hits : own.length > 1 || own.join('').length > 5 ? list.filter((f) => fits(f, own)) : [];
    if (loose.length) return { files: loose.slice(0, 1), how: 'named' };
  }
  return { files: [], how: '' };
}

/** What a document says, with where it stands. @returns { text, cut } */
async function words(file, most = 60000) {
  const { extract, canRead } = require('../../library/extract');
  if (!canRead(file)) throw no(`I can’t read ${path.basename(file)}.`);
  const { passages, large, privateForm } = await extract(file);
  if (large) throw no(`${path.basename(file)} is too large for me.`);
  if (privateForm) throw no(`${path.basename(file)} is a form with personal details, so I leave it alone.`);
  const text = bare(passages.map((p) => `[${p.where || ''}${p.head ? ` ${p.head}` : ''}]\n${p.text}`).join('\n\n')); // a key in their notes goes nowhere
  if (!text.trim()) throw no(`There are no words in ${path.basename(file)} that I can read. It may be a scan.`);
  return { text: text.slice(0, most), cut: text.length > most };
}

module.exports = { find, all, named, words, rootsOf, plain };
