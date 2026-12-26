'use strict';
// Looks through folders: which files are there twice, and what takes up the room. It only reads.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SKIP = /^(?:\$.*|system volume information|windows|windows\.old|program files(?: \(x86\))?|programdata|appdata|recovery|node_modules|\.git|\.svn|\.cache|\.npm|\.nuget|\.gradle|\.cargo|\.rustup|\.vscode.*|venv|__pycache__)$/i;
const JUNK = /^(?:desktop\.ini|thumbs\.db|\.ds_store|~\$.*|ntuser.*)$/i;
const MOST = 1500000; // files
const TOGETHER = 32;

/** Everything in these folders. @param each (file, stat) @returns whether all of it was seen */
async function walk(roots, each, { stopped = () => false, report = () => {}, all = false, within = 90e3 } = {}) {
  const end = Date.now() + within, seen = new Set(), next = roots.map((r) => [r, r]);
  let n = 0;
  const one = async ([dir, root]) => {
    if (seen.has(dir.toLowerCase())) return;
    seen.add(dir.toLowerCase());
    const list = await fs.promises.readdir(dir, { withFileTypes: true }).catch(() => []), files = [];
    for (const e of list) {
      if (e.isSymbolicLink()) continue; // and the folders of OneDrive that only point somewhere
      if (e.isDirectory()) (all ? !/^(?:\$recycle\.bin|system volume information)$/i.test(e.name) : !SKIP.test(e.name)) && next.push([path.join(dir, e.name), root]);
      else if (e.isFile() && !JUNK.test(e.name)) files.push(path.join(dir, e.name));
    }
    for (let i = 0; i < files.length; i += 64) await Promise.all(files.slice(i, i + 64).map(async (file) => {
      const s = await fs.promises.stat(file).catch(() => null);
      if (!s) return;
      // The number of a file on NTFS is often too long for a plain number, and neighbours would then seem to be one file.
      if (s.nlink > 1 && !Number.isSafeInteger(s.ino)) s.ino = await fs.promises.stat(file, { bigint: true }).then((b) => b.ino, () => 0);
      n++;
      each(file, s, root);
    }));
  };
  while (next.length && n < MOST && Date.now() < end && !stopped()) {
    await Promise.all(next.splice(0, TOGETHER).map(one));
    report(n);
  }
  return !next.length;
}

/** A file that is only in the cloud takes no room here, and reading it would fetch it. */
const away = (s) => process.platform === 'win32' && s.size > 4096 && s.blocks === 0;

async function hash(file, bytes = 0) {
  const h = crypto.createHash('sha1');
  if (bytes) {
    const f = await fs.promises.open(file, 'r');
    try {
      const b = Buffer.alloc(bytes), { bytesRead } = await f.read(b, 0, bytes, 0);
      h.update(b.subarray(0, bytesRead));
    } finally {
      await f.close();
    }
  } else for await (const b of fs.createReadStream(file, { highWaterMark: 1 << 20 })) h.update(b);
  return h.digest('hex');
}

const COPY = /(?:[ _-](?:copy|kopie|copie|copia)(?: ?\(?\d+\)?)?|\s?\(\d+\)|[ _-]\d)$/i;
/** The one of several same files that was there first, by its name and then by its age. */
const first = (a, b) => COPY.test(path.parse(a.file).name) - COPY.test(path.parse(b.file).name) || a.time - b.time || a.file.length - b.file.length || (a.file < b.file ? -1 : 1);

/**
 * Files that are the same to the last byte, whatever they are called.
 * @returns { groups: [{ size, keep, more: [file] }] the most room first, files, room, whole }
 */
async function twins(roots, { stopped = () => false, report = () => {}, least = 1024, only = null } = {}) {
  const sizes = new Map(), same = new Set();
  let files = 0, unread = 0;
  const whole = await walk(roots, (file, s) => {
    if (only && !only.test(file)) return;
    files++;
    if (s.size < least) return;
    if (away(s)) return void unread++;
    const id = s.nlink > 1 && s.ino ? `${s.dev}:${s.ino}` : file;
    if (same.has(id)) return; // two names of one file take the room once
    same.add(id);
    if (!sizes.has(s.size)) sizes.set(s.size, []);
    sizes.get(s.size).push({ file, size: s.size, time: s.birthtimeMs || s.mtimeMs }); // thousands can be of one size
  }, { stopped, report: (n) => report('looking', n) });
  let maybe = [...sizes.values()].filter((g) => g.length > 1);
  const split = async (list, bytes, what) => {
    const out = [];
    let n = 0;
    for (const g of list) {
      if (stopped()) return [];
      const by = new Map();
      for (const f of g) {
        const h = f.size <= 65536 && !bytes && f.h ? f.h : await hash(f.file, bytes).catch(() => null);
        if (h && !by.has(h)) by.set(h, []);
        if (h) by.get(h).push({ ...f, h });
      }
      out.push(...[...by.values()].filter((x) => x.length > 1));
      report(what, ++n / list.length);
    }
    return out;
  };
  maybe = await split(maybe, 65536, 'comparing');
  const groups = (await split(maybe, 0, 'making sure')).map((g) => {
    const [keep, ...more] = g.sort(first);
    return { size: keep.size, keep: keep.file, more: more.map((f) => f.file) };
  }).sort((a, b) => b.size * b.more.length - a.size * a.more.length);
  return { groups, files, room: groups.reduce((n, g) => n + g.size * g.more.length, 0), whole, unread };
}

const KINDS = [
  ['Videos', /\.(?:mp4|mov|mkv|avi|wmv|m4v|webm|mpg|mpeg|ts|mts)$/i], ['Pictures', /\.(?:jpe?g|png|heic|gif|webp|bmp|tiff?|raw|cr2|cr3|nef|arw|dng|psd)$/i], ['Music', /\.(?:mp3|wav|flac|m4a|aac|ogg|wma|aiff?)$/i],
  ['Zips and installers', /\.(?:zip|rar|7z|iso|exe|msi|msix|cab|tar|gz|dmg|img)$/i], ['Documents', /\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|rtf|odt|epub|md)$/i], ['Backups and disks', /\.(?:vhdx?|vmdk|vdi|bak|pst|ost|dmp|gho|qcow2)$/i],
];

/**
 * What takes up the room: { total, files, biggest: [{ file, size, time }], folders: [{ dir, size, files }], kinds: [{ name, size }], disk }
 * @param own of these folders, those whose files the user may want to throw away; the others only count as folders. Without it, it is about `roots` alone
 */
async function room(roots, { stopped = () => false, report = () => {}, most = 40, own = null } = {}) {
  const folders = new Map(), kinds = new Map();
  let biggest = [], least = 0, total = 0, files = 0;
  const whole = await walk(roots, (file, s, root) => {
    const size = away(s) ? 0 : s.size;
    files++;
    total += size;
    if (size > least && (!own || (own.includes(root) && !/[\\/]appdata[\\/]/i.test(file)))) {
      biggest.push({ file, size, time: s.mtimeMs });
      if (biggest.length > most * 4) (biggest.sort((a, b) => b.size - a.size), (biggest.length = most), (least = biggest.at(-1).size));
    }
    const kind = KINDS.find(([, re]) => re.test(file))?.[0] || 'Other files';
    kinds.set(kind, (kinds.get(kind) || 0) + size);
    // Counts for every folder on the way up, so that the tree can be judged as a whole.
    for (let dir = path.dirname(file); ; dir = path.dirname(dir)) {
      const f = folders.get(dir) || { dir, size: 0, files: 0 };
      f.size += size;
      f.files++;
      folders.set(dir, f);
      if (dir === root || dir === path.dirname(dir)) break;
    }
  }, { stopped, all: !!own, report: (n) => report('looking', n) });
  const tops = new Set(roots.map((r) => path.resolve(r)));
  const large = [...folders.values()].filter((f) => !tops.has(f.dir) && f.size > total * 0.02).sort((a, b) => b.size - a.size);
  // A folder that only holds the next one says nothing.
  const telling = large.filter((f) => !large.some((g) => g !== f && g.dir.startsWith(f.dir + path.sep) && g.size > f.size * 0.92)).slice(0, 12);
  const disk = await fs.promises.statfs(roots[0]).then((s) => ({ free: s.bavail * s.bsize, all: s.blocks * s.bsize })).catch(() => null);
  return { total, files, whole, disk, biggest: biggest.sort((a, b) => b.size - a.size).slice(0, most), folders: telling, kinds: [...kinds].map(([name, size]) => ({ name, size })).filter((k) => k.size).sort((a, b) => b.size - a.size) };
}

module.exports = { twins, room, walk, first };
