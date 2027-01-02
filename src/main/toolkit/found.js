'use strict';
// Which files are meant: "these" are the ones selected in File Explorer, "this PDF" is the one that is open, "the
// newest download" is the newest download, and a name is looked for in the user's own folders.
const fs = require('fs');
const path = require('path');
const { KINDS, ANY, ALSO, kindOf } = require('./kinds');
const { figures } = require('./pages');
const { natural, inside } = require('../undo/pick');
const { DOCUMENT } = require('../files');

const MOST = 500;
const EARLY_MS = 2000;
const MAKES = /^(?:winword|excel|powerpnt|outlook|olk|onenote|mspub|mspaint|photoshop|illustrator|figma|soffice(?:\.bin)?)$/i;
const FOLDER = '(?:desktop|documents|downloads?|pictures|photos|music|videos|onedrive)';
const no = (message) => Object.assign(new Error(message), { said: true });
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);

const POINTED = new RegExp(`^(?:(?:all (?:of )?|both (?:of )?)?(?:it|that|this|them|these|those)|(?:all (?:of )?|both (?:of )?)?(?:this|that|these|those|the(?=.*\\b(?:selected|marked|highlighted|open|picked)\\b)) (?:\\d+ )?(?:(?:selected|marked|highlighted|open|picked) )?(${ANY})(?: (?:(?:that |which )?(?:i|i've|i have)(?: just)? (?:selected|marked|highlighted|picked|chose|opened)|(?:that (?:is|are) )?(?:selected|open|here|in front)))?|(?:the )?(?:selected|marked|highlighted|open) (${ANY})|what i(?:'ve| have)?(?: just)? selected|the selection)$`, 'i');
const LATEST = new RegExp(`^(?:the |my )?(?:(\\d+) )?(?:very )?(?:latest|newest|last|most recent)(?: (\\d+))?(?: downloaded)? (downloads?|${ANY})(?: (?:in|from|on|of) (?:the |my )?(${FOLDER})(?: folder)?| (?:that )?(?:i|i've)(?: just)? (?:downloaded|got|took|made|saved))?$`, 'i');
const LOADED = new RegExp(`^(?:the |my |both )?(?:(\\d+) )?(${ANY}) (?:that )?(?:i|i've|i have)(?: just)? (?:downloaded|got|took)$`, 'i');
const ALL = new RegExp(`^(?:all (?:of )?|every |each )?(?:the |my )?(${ANY}|everything) (?:in|on|from|inside) (?:(?:the |my )?(${FOLDER})(?: folder)?|(this folder|here)|(?:the |my )?(.{2,60}?) folder)$`, 'i');

/**
 * What the words mean, before anything is looked up.
 * @param kind the kind that the wish is about, when the words do not say it
 * @returns { pointed } | { latest, n } | { all } | { names }, each with kind and ext, or null when these are no files
 */
function meant(said, kind = '') {
  const bare = said.trim().replace(/^["'“](.*)["'”]$/, '$1'), s = figures(bare).replace(/\s+/g, ' ').trim();
  const as = (k) => k || (kind ? { kind, ext: KINDS[kind].ext, plural: false } : { kind: '', ext: /./, plural: false });
  let m = POINTED.exec(s);
  if (m) {
    const k = as((m[1] || m[2]) && kindOf(m[1] || m[2])), general = k.kind === 'file' && kind;
    return { pointed: true, many: k.plural || /^(?:all|both|them|these|those)/.test(s), open: /\bopen(?:ed)?\b/.test(s), it: /^(?:it|that|this|them)$/.test(s), ...k, ...(general ? { kind, ext: KINDS[kind].ext } : {}) };
  }
  m = LATEST.exec(s);
  if (m) {
    const k = /^downloads?$/i.test(m[3]) ? { ...as(), plural: /s$/i.test(m[3]) } : kindOf(m[3]), n = Number(m[1] || m[2] || 0);
    return { latest: true, ...(/screen ?shot/.test(s) ? { shot: true } : {}), n: Math.min(MOST, n || (k.plural ? 0 : 1)) || 1, folder: (m[4] || (/download/i.test(s) ? 'downloads' : '')).toLowerCase().replace(/^download$/, 'downloads'), ...k, kind: k.kind === 'file' && kind ? kind : k.kind, ext: k.kind === 'file' && kind ? KINDS[kind].ext : k.ext };
  }
  m = LOADED.exec(s);
  if (m) return { latest: true, n: Number(m[1]) || 1, folder: / (?:downloaded|got)$/.test(s) ? 'downloads' : '', ...kindOf(m[2]) };
  m = ALL.exec(s);
  if (m) {
    const k = m[1] === 'everything' ? as() : kindOf(m[1]);
    if (k.plural || /^(?:all|every|each)\b/.test(s) || m[1] === 'everything') return { all: true, folder: (m[2] || (m[3] ? 'here' : m[4]) || '').toLowerCase().replace(/^(?:photos)$/, 'pictures').replace(/^download$/, 'downloads'), ...(k.kind === 'file' && kind ? { ...k, kind, ext: KINDS[kind].ext } : k) };
  }
  if (!bare || bare.length > 200 || /^(?:the |my |an? |some |all |any )?(?:(?:selected )?paragraphs?|text|words?|sentences?|cells?|rows?|columns?|window|screen|tabs?|email|mail|list|table|line|everything|one|video|song)$/i.test(bare)) return null;
  // "Merge the PDFs", "split the PDF": those that are selected or open
  m = new RegExp(`^((?:the|my|both|all|all the|all my) )?(?:\\d+ )?(${ANY})$`, 'i').exec(s);
  const plain = m && kindOf(m[2]);
  if (plain) return (m[1] || plain.kind !== 'file') && (plain.plural || plain.kind !== 'picture') ? { pointed: true, many: plain.plural, open: false, it: false, ...plain, loose: true } : null; // "the picture" is one in a letter, or on his board
  // "the lease pdf", "budget.xlsx and costs.xlsx", "the files A, B and C"
  const lead = new RegExp(`^(?:the |my |an? |both )?(?:${ANY} )?(?:(?:called|named) )?`, 'i');
  const one = (x) => x.trim().replace(/^["'“]|["'”]$/g, '').replace(/^(?:the|my|both|an?) /i, '').replace(/^(?:files?|pdfs?|pictures?|photos?) (?:called |named )?(?=\S)/i, '').trim();
  const names = bare.replace(lead, (x) => (/called|named/i.test(x) ? '' : x)).split(/\s*,\s*(?:and )?|\s+and (?:the |my )?|\s*\+\s*|\s+with (?:the |my )?/i).map(one).filter(Boolean);
  if (!names.length) return null;
  const sure = names.every((n) => /\.\w{2,5}$/.test(n)), named = new RegExp(`\\b${ANY}\\b|[\\\\/]|\\.\\w{2,5}\\b`, 'i').test(bare);
  return { names, whole: one(bare), sure, named, many: names.length > 1, ...as() };
}

class Found {
  /**
   * @param deps files (files.js), where (undo/where.js), windows() those that are open, explorer() see explorer.js, shown(window) the
   *   file that a program shows, or '', last() { files } what was made just now, or null
   */
  constructor(deps) {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(deps)); // some are only there once all parts are
  }

  /** Explorer takes half a second to say what is selected, so it is asked while they are still speaking. */
  ahead() {
    if (!this.early || Date.now() - this.early.at > EARLY_MS) this.early = { at: Date.now(), rows: Promise.resolve(this.explorer()).catch(() => []) };
  }

  selected() {
    const { early } = this;
    this.early = null; // it is good for one wish, as they select something else for the next
    return early && Date.now() - early.at < EARLY_MS ? early.rows : this.explorer();
  }

  /** They may have selected it since Explorer was asked: before he says that he cannot tell, he asks once more. */
  async sure(look) {
    const { early } = this;
    try {
      return await look();
    } catch (e) {
      if (!e.said || e.pass || !early || this.early === early) throw e; // it was not used
      return look();
    }
  }

  front() {
    const all = this.windows();
    return all.find((w) => w.front) || all.find((w) => !w.minimized) || null;
  }

  /**
   * @param most how many the wish can deal with, 1 for "rotate this"
   * @returns { files: [path], how, folder }
   */
  async find(want, { most = MOST, part = false } = {}) {
    if (want.both) {
      const all = [];
      for (const w of want.both) all.push(...(await this.find(w)).files);
      return { files: [...new Set(all)], how: 'both' };
    }
    if (want.dir) return this.sure(() => this.dirs(want));
    const got = want.pointed ? await this.sure(() => this.pointed(want, part)) : want.latest ? await this.latest(want) : want.all ? await this.all(want) : await this.named(want);
    const files = [...new Set(got.files)];
    if (files.length > most) throw no(most === 1 ? `That is one file at a time, and ${files.length} are selected.` : `Those are ${files.length} files, and I take ${most} at a time.`);
    return { ...got, files };
  }

  fits = (want) => (f) => want.ext.test(f);
  kinds(want, n = 2) {
    const k = KINDS[want.kind || 'file'];
    return n === 1 ? k.one : k.many;
  }

  /** "These": what was made a moment ago, what is selected, or what is open in front. */
  async pointed(want, part) {
    const last = this.last(), fit = this.fits(want), w = this.front(), ex = /^explorer$/i.test(w?.exe || '');
    // In a program where pictures are part of something, "make this picture smaller" is about one of those and no file.
    if (part && want.kind === 'picture' && MAKES.test(w?.exe || '') && !last?.given) throw Object.assign(no('That picture is part of a document.'), { pass: true });
    if ((want.it || last?.given) && last?.files.some(fit)) return { files: last.files.filter(fit), how: 'last' };
    const doc = async () => {
      const file = w && !ex ? await Promise.resolve(this.shown(w)).catch(() => '') : '';
      return file && path.isAbsolute(file) && fit(file) ? { files: [file], how: 'open' } : null;
    };
    if (!want.many) {
      const file = await doc();
      if (file) return file;
    }
    const all = await this.selected(), mine = all.filter((r) => ex && r.id === String(w.id));
    // One window can hold several tabs, and only its title tells which one is showing.
    const tab = mine.length > 1 ? mine.filter((r) => r.name && w.title.toLowerCase().startsWith(r.name.toLowerCase())) : mine, order = this.windows().map((x) => String(x.id));
    const rest = all.filter((r) => !mine.includes(r)).sort((a, b) => ((order.indexOf(a.id) + 1) || 1e9) - ((order.indexOf(b.id) + 1) || 1e9));
    for (const r of [...tab, ...rest]) {
      if (!r.files.length) continue;
      const right = r.files.filter(fit).sort(natural);
      if (right.length) return { files: right, how: 'selected', folder: r.folder, left: r.files.length - right.length };
      if (tab.includes(r)) {
        const folders = want.kind && want.kind !== 'file' ? await this.within(r.files, want) : [];
        if (folders.length) return { files: folders, how: 'selected', folder: r.folder };
        throw no(`What you have selected is no ${this.kinds(want, 1)}.`);
      }
    }
    // "These PDFs" in a folder where nothing is selected: all that are in it.
    if (want.many && tab[0]?.folder && path.isAbsolute(tab[0].folder) && want.kind && want.kind !== 'file') {
      const files = (await inside(tab[0].folder).catch(() => [])).filter((f) => !f.dir && fit(f.name)).map((f) => f.file).sort(natural);
      if (files.length) return { files, how: 'folder', folder: tab[0].folder };
    }
    if (last?.files.some(fit)) return { files: last.files.filter(fit), how: 'last' };
    if (want.many && !(await doc())) throw no(`I see no ${this.kinds(want)} that are selected. Select them in File Explorer and ask me again.`);
    const open = await doc();
    if (open) return open;
    throw no(`I can’t tell which ${this.kinds(want, 1)} you mean. Select it in File Explorer, open it, or tell me its name.`);
  }

  /** "This folder" is the one that is selected, or else the one that is open. */
  async dirs({ name, many }) {
    if (name) return { files: [await this.folderFor(name)], how: 'named' };
    const w = this.front(), all = await this.selected(), mine = all.filter((r) => /^explorer$/i.test(w?.exe || '') && r.id === String(w.id));
    for (const r of [...mine, ...all.filter((x) => !mine.includes(x))]) {
      const files = [];
      for (const f of r.files) if ((await fs.promises.stat(f).catch(() => null))?.isDirectory()) files.push(f);
      if (files.length) return { files, how: 'selected', folder: r.folder };
    }
    if (!many && mine[0]?.folder && path.isAbsolute(mine[0].folder)) return { files: [mine[0].folder], how: 'open' };
    throw no(`I can’t tell which ${many ? 'folders' : 'folder'} you mean. Select ${many ? 'them' : 'it'} in File Explorer and ask me again.`);
  }

  /** The files of folders that are selected. */
  async within(dirs, want) {
    const out = [];
    for (const d of dirs) {
      const s = await fs.promises.stat(d).catch(() => null);
      if (s?.isDirectory()) out.push(...(await inside(d).catch(() => [])).filter((f) => !f.dir && want.ext.test(f.name)).map((f) => f.file).sort(natural));
    }
    return out;
  }

  async folderFor(name) {
    if (name === 'here') {
      const w = this.front(), row = (await this.selected()).find((r) => r.id === String(w?.id)) || null;
      if (!row?.folder || !path.isAbsolute(row.folder)) throw no('No folder is in front. Open it, or tell me its name.');
      const one = row.files.length === 1 && row.files[0]; // a folder that is selected in it is nearer than the one that is open
      return one && (await fs.promises.stat(one).catch(() => null))?.isDirectory() ? one : row.folder;
    }
    const known = this.where.known();
    if (/onedrive/i.test(name) && this.where.cloud[0]) return this.where.cloud[0];
    if (known[name]) return known[name];
    if (path.isAbsolute(name) || /[\\/]/.test(name)) return this.where.check(this.where.path(name));
    // Any folder of that name, the one nearest to the top.
    let level = Object.entries(known).filter(([k]) => k !== 'home').map(([, d]) => d);
    const plain = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), wanted = plain(name);
    for (let deep = 0; deep < 4 && level.length; deep++) {
      const next = [];
      for (const d of level.slice(0, 400)) for (const e of await fs.promises.readdir(d, { withFileTypes: true }).catch(() => [])) if (e.isDirectory() && !e.name.startsWith('.') && !/^(?:node_modules|appdata)$/i.test(e.name)) next.push(path.join(d, e.name));
      const hit = next.find((d) => plain(path.basename(d)) === wanted) || next.find((d) => plain(path.basename(d)).startsWith(`${wanted} `));
      if (hit) return hit;
      level = next;
    }
    throw Object.assign(no(`I can’t find a folder called “${name}”.`), { missing: true });
  }

  async all(want) {
    const dir = await this.folderFor(want.folder), files = (await inside(dir).catch(() => [])).filter((f) => !f.dir && this.fits(want)(f.name)).map((f) => f.file).sort(natural);
    if (!files.length) throw no(`There is no ${this.kinds(want, 1)} in ${this.where.name(dir)}.`);
    return { files, how: 'folder', folder: dir };
  }

  /** The newest of their kind; a download that is still coming in does not count. */
  async latest(want) {
    const dirs = want.folder ? [await this.folderFor(want.folder)] : [this.where.known().downloads, this.where.known().desktop, this.where.known().documents, this.where.known().pictures, path.join(this.where.known().pictures || '', 'Screenshots')].filter(Boolean);
    const all = (await Promise.all(dirs.map((d) => inside(d).catch(() => [])))).flat().filter((f) => !f.dir && this.fits(want)(f.name) && (!want.shot || /screen ?shot|snip|capture/i.test(f.file)) && !/\.(?:crdownload|part|tmp|partial|opdownload)$/i.test(f.name));
    if (!all.length) throw no(`I see no ${want.shot ? 'screenshot' : this.kinds(want, 1)}${want.folder ? ` in ${this.where.name(dirs[0])}` : ' in your folders'}.`);
    return { files: all.sort((a, b) => b.time - a.time).slice(0, want.n).map((f) => f.file), how: 'latest', folder: path.dirname(all[0].file) };
  }

  async named(want) {
    const one = async (name) => {
      if (/^(?:[a-z]:[\\/]|\/|~[\\/])/i.test(name) || /^[\w ]+[\\/]/.test(name)) {
        const file = await this.where.check(this.where.path(name)).catch(() => null);
        if (file && (await fs.promises.stat(file).catch(() => null))?.isFile()) return { file, score: 3 };
      }
      const also = want.kind === 'file' || !want.kind ? ALSO : new RegExp(`${want.ext.source}|${ALSO.source}`, 'i');
      const hits = (await this.files.find(name, { also })).filter((h) => want.ext.test(h.file));
      if (hits.length || /\.\w{2,5}$/.test(name) || !want.kind || want.kind === 'file') return hits[0];
      return (await this.files.find(`${name} ${KINDS[want.kind].one}`, { also })).find((h) => want.ext.test(h.file));
    };
    if (want.names.length > 1) {
      const whole = await one(want.whole); // "Terms and conditions.pdf"
      if (whole?.score >= 2) return { files: [whole.file], how: 'named' };
    }
    const hits = await Promise.all(want.names.map(one)), missing = want.names.filter((_, i) => !hits[i]);
    if (missing.length) throw Object.assign(no(`I can’t find ${want.kind && want.kind !== 'file' ? `a ${this.kinds(want, 1)} called ` : ''}${list(missing.map((n) => `“${n}”`))} in your folders.`), { missing: true });
    return { files: hits.map((h) => h.file), how: 'named' };
  }
}

module.exports = { Found, meant, DOCUMENT };
