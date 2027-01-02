'use strict';
// Does what was wished with files: finds out which ones are meant, has the work done, and lays the result beside the
// original under a name of its own. Nothing is ever written over. ./wishes.js and ../packs/toolkit.js say what is wished.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const hands = require('../undo/hands');
const { saveNew } = require('../save-once');
const pages = require('./pages');
const { offSaid } = require('../library/spoken-name');
const { orientation, carry } = require('./exif');
const { KINDS, kindOfFile } = require('./kinds');
const { LETTER, inUse } = require('./letters');
const { inside } = require('../undo/pick');
const { key } = require('../undo/where');

const no = (message) => Object.assign(new Error(message), { said: true });
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const blanks = (n) => (n ? ` ${count(n, 'cell is', 'cells are')} blank there, since the workbook has formulas without their results. Save it once in Excel and ask me again.` : '');
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`);
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const cut = (s, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const base = (f) => path.basename(f);
const stem = (f) => path.parse(f).name;
const ext = (f) => path.extname(f).toLowerCase();
/** "2.4 MB", as Windows counts */
function size(n) {
  if (n < 1000) return `${n} ${n === 1 ? 'byte' : 'bytes'}`;
  let u = -1;
  do (n /= 1024), u++; while (n >= 1000 && u < 3);
  return `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} ${['KB', 'MB', 'GB', 'TB'][u]}`;
}
const part = (was, now) => `−${Math.max(1, Math.round((1 - now / was) * 100))}%`;
const less = (was, now) => `${Math.max(1, Math.round((1 - now / was) * 100))}% smaller`;
const THROUGH = /\.(?:hei[cf]|tiff?)$/i; // which no browser opens
const FEW = 8; // as many new files are fine beside the others; more get a folder
const MANY = 300;
// These jobs resolve changes after opening their inputs. Review their actual
// outputs together, never once for the source and again for the result.
const OWN_PLAN = new Set(['rename', 'zip', 'unzip', 'about', 'split', 'topics', 'sheet', 'tables']);
const AT_ONCE = { toword: 20, straighten: 20, searchable: 20, keep: 50, drop: 50, order: 50, stamp: 50, sheet: 50, text: 30, unzip: 30, turn: MANY, convert: MANY, resize: MANY, smaller: MANY }; // and he says how many are left
const ROWS = 5; // on the card
const TYPE = { '.jpg': 'jpg', '.jpeg': 'jpg', '.jfif': 'jpg', '.png': 'png', '.webp': 'webp' };
const LARGEST = 1 << 30;
const PAPER = new RegExp(`${KINDS.pdf.ext.source}|${KINDS.picture.ext.source}`, 'i'), PAGED = new RegExp(`${PAPER.source}|${LETTER.source}`, 'i');
/** Which files each wish can do something with. */
const FITS = { merge: PAGED, topdf: PAGED, split: KINDS.pdf.ext, edit: KINDS.pdf.ext, toword: KINDS.pdf.ext, straighten: KINDS.pdf.ext, searchable: KINDS.pdf.ext, keep: KINDS.pdf.ext, drop: KINDS.pdf.ext, order: KINDS.pdf.ext, topics: KINDS.pdf.ext, tables: KINDS.pdf.ext, turn: PAPER, stamp: KINDS.pdf.ext, gather: KINDS.sheet.ext, convert: KINDS.picture.ext, resize: KINDS.picture.ext, sheet: KINDS.sheet.ext, unzip: KINDS.zip.ext };

class Toolkit {
  /**
   * @param deps found, bench (run of ./bench.js), darkroom, where, disk({ note, mark }) => undo/disk.js, words(file) => { text, more } the
   *   text of any document, throughWindows see ./wic.js, roots() the user's own folders
   */
  constructor(deps) {
    Object.defineProperties(this, Object.getOwnPropertyDescriptors(deps)); // some are only there once all parts are
  }

  /**
   * @param wish what ./wishes.js made of it: { do, what, … }
   * @param log { note(step) => step, mark(step, more) } the journal
   * @param ask (question) => whether they said yes, or nothing when it need not be asked
   * @param check (names) => the same, before anything is made, for those who want to be asked every time
   * @returns { said, voice, files, card, known }, or null after a no
   */
  async do(wish, { signal, say = () => {}, log, ask = async () => true, check = null }) {
    const job = { signal, say, log, ask, left: 0, reused: new Set() };
    const report = (n, all) => typeof n === 'number' && all > 1 && say(`${Math.min(all, n + 1)} of ${all}`);
    job.run = (act, args, choose) => this.bench(act, args, { signal, choose, report: act === 'twins' || act === 'room' ? (what, n) => say(what === 'looking' ? `${n.toLocaleString('en-US')} files so far` : `${what}, ${Math.round(n * 100)}%`) : report });
    const fits = FITS[wish.do] || /./;
    if (wish.files || wish.what) {
      const { files, left = 0, how } = wish.files ? wish : await this.found.find(wish.what, { part: ['turn', 'resize', 'smaller'].includes(wish.do) && !wish.under }), right = files.filter((f) => fits.test(f));
      if (!right.length) throw Object.assign(no(`“${cut(base(files[0]))}” is no ${fits === PAPER ? 'PDF or picture' : fits === PAGED ? 'PDF, picture or document' : KINDS[Object.keys(KINDS).find((k) => KINDS[k].ext === fits)].one}.`), { unfit: true });
      const most = wish.whole ? right.length : AT_ONCE[wish.do] || right.length; // whoever has marked them one by one means all of them
      Object.assign(job, { files: right.slice(0, most), how, left: left + files.length - right.length, over: Math.max(0, right.length - most) });
    }
    this.stopped(job);
    if (job.files && !OWN_PLAN.has(wish.do)) {
      job.files = await this.choose(job, job.files, (f) => ({ title: this.where.short(f), detail: wish.do }));
    }
    if (check && job.files && !['rename', 'about'].includes(wish.do) && !(await check(list(job.files.length > 4 ? [...job.files.slice(0, 3).map((f) => cut(base(f), 40)), `${job.files.length - 3} more`] : job.files.map((f) => cut(base(f), 40)))))) return null;
    const got = await this[wish.do](job, wish);
    if (got && job.reused.size) {
      const same = got.files.filter((f) => job.reused.has(f));
      if (same.length) {
        got.reused = same;
        const already = same.length === 1 ? `“${cut(base(same[0]))}” is already there.` : `${same.length} files are already there.`;
        if (same.length === got.files.length) got.voice = `${already} I didn’t make another copy.`;
        got.said += ` ${already} I didn’t make another copy.`;
        got.known = `${got.said} (${got.files.slice(0, 8).join(' | ')})`;
      }
    }
    if (job.left && got?.files.length) got.said += ` I left out ${count(job.left, 'other file')}.`;
    if (job.omitted && got) {
      got.said += ` I left out ${count(job.omitted, 'unchecked item')}.`;
      got.known += ` The user left out ${job.omitted} in the preview. Do not repeat those changes.`;
    }
    if (job.over && got) Object.assign(got, { said: `${got.said} Those were the first ${job.files.length}, and ${job.over} are left.`, voice: `The first ${job.files.length} are done, ${job.over} are left.` });
    return got;
  }

  stopped({ signal }) {
    if (signal?.aborted) throw Object.assign(new Error('stopped'), { code: 'aborted' });
  }

  /** Keep the original entries and their numbering, even for a noncontiguous selection. */
  async choose(job, entries, describe) {
    this.stopped(job);
    if (!this.review || !entries.length) return entries;
    const chosen = await this.review.files(entries.map(describe), job.signal);
    this.stopped(job);
    if (!chosen) return entries;
    const kept = entries.filter((_, i) => chosen.has(i));
    if (!kept.length) throw no('No changes selected.');
    job.omitted = entries.length - kept.length;
    return kept;
  }

  outputs(job, entries) {
    return this.choose(job, entries, ({ to, from, detail }) => ({
      title: this.where.short(to), detail: [this.where.short(from), detail].filter(Boolean).join(' · '),
    }));
  }
  one({ files }, what = 'PDF') {
    if (files.length > 1) throw no(`I can do that with one ${what} at a time, and ${files.length} are selected.`);
    return files[0];
  }

  // --- putting it down ------------------------------------------------------------------------------
  /** Where a new file may go: beside the old one, or into Downloads when that folder is out of bounds. */
  async dir(file) {
    const dir = path.dirname(file);
    return (await this.where.check(dir).then(() => fs.promises.access(dir, fs.constants.W_OK)).then(() => true, () => false)) ? dir : this.where.known().downloads;
  }
  /** "Lease.pdf" and "page 3" to "Lease page 3.pdf" beside it. Save checks for earlier versions. */
  async beside(file, more, as = path.extname(file)) {
    const clean = `${stem(file)}${more ? ` ${more}` : ''}`.replace(/[<>:"/\\|?*\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150);
    return path.join(await this.dir(file), `${clean}${as}`);
  }

  async save(job, bytes, to, from) {
    const { log } = job;
    this.stopped(job);
    let step;
    const before = (file) => {
      step = log.note({ op: 'made', how: 'new', ...(from ? { from } : {}), to: file, time: Date.now() });
      return () => log.mark(step, { failed: true });
    };
    try {
      const { file, reused } = await saveNew(to, bytes, { before, check: () => this.stopped(job) });
      if (reused) job.reused?.add(file);
      else log.mark(step, { stamp: await hands.stamp(file) });
      return { file, size: bytes.length };
    } catch (e) {
      if (e.code === 'aborted') throw e;
      throw no(hands.plain(e, base(to)));
    }
  }
  /** A new folder of that name for many files. */
  async folder(job, dir, planned = false) {
    const to = planned ? dir : await hands.free(dir);
    this.stopped(job);
    await fs.promises.mkdir(to);
    job.log.note({ op: 'folder', to });
    return to;
  }

  /** @param rows what the card shows */
  told(said, voice, files, rows, more = {}) {
    return { said, voice, files, card: { type: 'files', rows: rows.slice(0, ROWS), ...(rows.length > ROWS ? { more: rows.length - ROWS } : {}), ...(more.way ? { way: more.way } : {}) }, known: more.known || (files.length ? `${said} (${files.slice(0, 8).join(' | ')})` : said), ...(more.acts ? { acts: more.acts } : {}), ...(more.show ? { show: more.show } : {}) };
  }
  row = (file, about, more = {}) => ({ kind: kindOfFile(file) || 'file', ext: ext(file).slice(1, 5), name: base(file), about, ...more });

  // --- PDFs -----------------------------------------------------------------------------------------
  /** The bytes that go on a page: JPG and PNG as they are, anything else is turned into one. */
  async paper(file) {
    const kind = TYPE[ext(file)], name = base(file);
    if (ext(file) === '.pdf') return { file, name, kind: 'pdf' };
    const raw = await this.read(file), isPng = raw[0] === 0x89 && raw[1] === 0x50, isJpg = raw[0] === 0xff && raw[1] === 0xd8;
    if (kind !== 'webp' && isJpg && orientation(raw) === 1 && raw.length < 6e6) return { bytes: raw, name, kind: 'jpg' };
    if (isPng && !THROUGH.test(file) && raw.length < 4e6) return { bytes: raw, name, kind: 'png' };
    const { bytes, to } = await this.picture(file, { bytes: raw, to: 'small', most: 3200, quality: 0.88 });
    return to === 'webp' ? { bytes: (await this.darkroom.picture({ bytes, to: 'png' })).bytes, name, kind: 'png' } : { bytes, name, kind: 'jpg' };
  }

  /** Letters, sheets and slides as PDFs, by the Office of this PC. @returns file => its bytes; what did not work is in `bad` */
  async printed(job, files) {
    const all = files.filter((f) => LETTER.test(f)), out = new Map();
    // What is open there may be further than the file, and Office itself saves that one.
    if (job.how === 'open' && all.length) throw Object.assign(no('It is open in Office.'), { pass: true });
    for (let i = 0; i < all.length; i += 20) {
      this.stopped(job);
      job.say(all.length === 1 ? 'With Office' : `With Office, ${Math.min(all.length, i + 20)} of ${all.length}`);
      const some = all.slice(i, i + 20), got = await this.letters(some);
      some.forEach((f, k) => out.set(f, got[k]));
    }
    const bad = [...out].filter(([, b]) => b instanceof Error);
    if (bad.length && bad.every(([, e]) => e.office)) throw Object.assign(no(`${bad[0][1].message}.`), { pass: true });
    bad.forEach(([, e]) => e.detail && console.error('Office:', e.detail));
    out.open = (await Promise.all(all.map(inUse))).some(Boolean);
    return out;
  }

  async merge(job, { name = '' }) {
    const { files } = job, printed = await this.printed(job, files), only = files.every((f) => ext(f) === '.pdf');
    if (files.length < 2 && only) throw no(`That is only one PDF, “${cut(base(files[0]))}”. Select the others as well, or tell me their names.`);
    const parts = [];
    for (const [i, f] of files.entries()) {
      this.stopped(job);
      if (files.length > 3 && !only) job.say(`${i + 1} of ${files.length}`);
      const letter = printed.get(f);
      if (letter instanceof Error) throw no(`“${cut(base(f))}”: ${letter.message}.`);
      parts.push(letter ? { bytes: letter, name: base(f), kind: 'pdf' } : await this.paper(f));
    }
    const { bytes, pages: n } = await job.run('merge', { list: parts });
    const wanted = path.join(await this.dir(files[0]), `${(name || (files.length > 1 ? `${stem(files[0])} combined` : stem(files[0]))).replace(/[<>:"/\\|?*]/g, ' ').trim().slice(0, 150)}.pdf`);
    const made = await this.save(job, bytes, wanted, files[0]), to = made.file;
    const what = files.length === 1 ? `“${cut(base(files[0]))}”` : only ? `the ${files.length} PDFs` : files.every((f) => KINDS.picture.ext.test(f)) ? `the ${files.length} pictures` : `the ${files.length} files`;
    return this.told(`I put ${what} into “${base(to)}”, ${count(n, 'page')}${files.length > 1 ? `, in this order: ${list(files.length > 6 ? [...files.slice(0, 5).map((f) => cut(stem(f), 30)), `${files.length - 5} more`] : files.map((f) => cut(stem(f), 30)))}` : ''}.`, files.length === 1 ? 'Done, it is a PDF now.' : `Done. They are one PDF with ${count(n, 'page')} now.`, [to], [this.row(to, `${count(n, 'page')}, ${size(made.size)}`)]);
  }

  /** Each of them as a PDF of its own; `together` is for pictures, which people want on pages one after the other. */
  async topdf(job, { together = false } = {}) {
    const { files } = job, letters = files.some((f) => LETTER.test(f));
    if (!letters && (files.length === 1 || together)) return this.merge(job, {});
    const printed = await this.printed(job, files), made = [], bad = [];
    for (const f of files.filter((x) => ext(x) !== '.pdf')) {
      this.stopped(job);
      const letter = printed.get(f);
      if (letter instanceof Error) bad.push(`“${cut(base(f))}”: ${letter.message}`);
      else made.push({ ...(await this.save(job, letter || (await job.run('merge', { list: [await this.paper(f)] })).bytes, await this.beside(f, '', '.pdf'), f)), of: f });
    }
    if (!made.length) throw no(`${bad[0]}.`);
    const note = `${printed.open ? ' It is as it was saved last; what has not been saved is not in it.' : ''}${bad.length ? ` This did not work: ${bad.slice(0, 3).join('; ')}.` : ''}`;
    if (made.length === 1) return this.told(`“${cut(base(made[0].of))}” is there as “${base(made[0].file)}”, beside the original.${note}`, 'Done, it is a PDF now.', [made[0].file], [this.row(made[0].file, size(made[0].size))]);
    return this.told(`I made ${count(made.length, 'PDF')}, one for each ${letters ? 'file' : 'picture'}.${note}`, 'Done.', made.map((m) => m.file), made.map((m) => this.row(m.file, size(m.size))));
  }

  /** What comes of changing pages, for one PDF or several. @param fn (file) => { bytes, name, about } */
  async each(job, fn) {
    const made = [], bad = [];
    for (const file of job.files) {
      this.stopped(job);
      try {
        const { bytes, name, about, said } = await fn(file, base(file));
        const m = await this.save(job, bytes, await this.beside(file, name, '.pdf'), file);
        made.push({ ...m, about: `${about}, ${size(m.size)}`, said });
      } catch (e) {
        if (job.files.length === 1 || !e.said) throw e;
        bad.push(`“${cut(base(file))}”: ${e.message}`);
      }
    }
    if (!made.length) throw no(bad[0]);
    return { made, bad: bad.length ? ` This did not work: ${bad.slice(0, 3).join('; ')}.` : '' };
  }

  /** @param said (what came of the first, what to call it or them, whether there are several) */
  async change(job, act, args, name, said) {
    let first;
    const { made, bad } = await this.each(job, async (file, called) => {
      const got = await job.run(act, { file, name: called, ...args });
      first ||= { got, called };
      return { bytes: got.bytes, name: name(got), about: count(got.left ?? got.count, 'page') };
    });
    return this.told(`${made.length === 1 ? said(first.got, `“${cut(first.called)}”`, false) : said(first.got, `${made.length} PDFs`, true)} ${made.length === 1 ? `It is “${base(made[0].file)}”, and the original is as it was.` : 'The originals are as they were.'}${bad}`, 'Done. The original is as it was.', made.map((m) => m.file), made.map((m) => this.row(m.file, m.about)));
  }

  async keep(job, { spec }) {
    const { made, bad } = await this.each(job, async (file, called) => {
      const { out: [{ list: l, bytes }] } = await job.run('pick', { file, name: called, parts: [spec] }), said = pages.told(l);
      return { bytes, name: said.replace(/ to /g, '-'), about: count(l.length, 'page'), said: `${upper(said)} of “${cut(called)}” ${l.length === 1 ? 'is a PDF of its own' : 'are a PDF of their own'} now` };
    });
    return this.told(made.length === 1 ? `${made[0].said}, “${base(made[0].file)}”.${bad}` : `I took those pages out of ${made.length} PDFs, each into a new one.${bad}`, 'Done, it is a PDF of its own.', made.map((m) => m.file), made.map((m) => this.row(m.file, m.about)));
  }
  async drop(job, { spec }) {
    return this.change(job, 'drop', { spec }, (g) => `without ${pages.told(g.gone)}`, (g, n) => `I took ${pages.told(g.gone)} out of ${n}.`);
  }
  async order(job, { spec, move, swap }) {
    return this.change(job, 'order', { spec, move, swap }, () => 'reordered', (g, n) => `The pages of ${n} are in a new order${g.list.length <= 12 ? `: ${g.list.join(', ')}` : ''}.`);
  }

  async turn(job, { by = 90, spec }) {
    const pics = job.files.filter((f) => ext(f) !== '.pdf'), way = by === 180 ? 'upside down' : by === 270 ? 'to the left' : 'to the right';
    if (!pics.length) return this.change(job, 'turn', { spec, by }, () => 'turned', (g, n, many) => `I turned ${g.list.length === g.count ? (g.count === 1 && !many ? 'the page' : 'all the pages') : pages.told(g.list)} of ${n} ${way}.`);
    if (pics.length < job.files.length) {
      const a = await this.turn({ ...job, files: job.files.filter((f) => ext(f) === '.pdf') }, { by, spec }), b = await this.turn({ ...job, files: pics }, { by });
      return this.told(`${a.said} ${b.said}`, b.voice, [...a.files, ...b.files], [...a.card.rows, ...b.card.rows], { show: b.show });
    }
    return this.pictures({ ...job, files: pics }, { name: 'turned', make: async (f) => ({ to: TYPE[ext(f)] || 'jpg', turn: by, quality: 0.93 }), said: (n, one) => `I turned ${one || `${n} pictures`} ${way}.` });
  }

  /** How large it is, and how many pages it has. */
  async about(job) {
    const { files } = job, rows = [];
    let all = 0, sheets = 0;
    for (const file of files) {
      this.stopped(job);
      const s = await fs.promises.stat(file).catch((e) => { throw no(hands.plain(e, base(file))); });
      const n = ext(file) === '.pdf' && files.length <= 200 ? (await job.run('count', { file, name: base(file) }).catch((e) => { if (files.length === 1 && !/password/.test(e.message)) throw e; return { pages: 0 }; })).pages : 0;
      all += s.size;
      sheets += n;
      rows.push({ ...this.row(file, [n ? count(n, 'page') : '', size(s.size)].filter(Boolean).join(', ')) });
    }
    const one = files.length === 1, sheet_ = sheets ? `${one ? 'has' : 'have'} ${count(sheets, 'page')} and ` : '';
    return this.told(`${one ? `“${cut(base(files[0]))}”` : `Those ${files.length} files`} ${sheet_}${one ? 'is' : 'take up'} ${size(all)}.`, `${one ? 'It' : 'They'} ${sheet_}${one ? 'is' : 'take up'} ${size(all)}.`, files, rows);
  }

  async stamp(job, { spec, across = '' }) {
    return this.change(job, 'stamp', { spec, across }, () => (across ? across.toLowerCase().slice(0, 40) : 'numbered'), (g, n, many) => (across ? `“${cut(across)}” is across ${g.list.length === g.count ? (g.count === 1 && !many ? 'the page' : 'every page') : pages.told(g.list)} of ${n}.` : `The pages of ${n} have numbers now.`));
  }

  /** Several tables in one Excel file. */
  async gather(job, { name = '' }) {
    const { files } = job;
    if (files.length < 2) throw no(`That is only one file, “${cut(base(files[0]))}”. Select the others as well.`);
    const got = await job.run('gather', { files });
    if (!got.bytes) throw no('They are all empty.');
    const wanted = path.join(await this.dir(files[0]), `${(name || `${stem(files[0])} combined`).replace(/[<>:"/\\|?*]/g, ' ').trim().slice(0, 150)}.xlsx`);
    const made = await this.save(job, got.bytes, wanted, files[0]), to = made.file;
    return this.told(`${count(files.length, 'file')} are in “${base(to)}” now, ${got.alike ? `one under the other, ${count(got.rows, 'row')} in all` : `each on a sheet of its own, as their columns differ`}.${blanks(got.unsaved)}`, 'Done, they are in one file.', [to], [this.row(to, `${got.alike ? count(got.rows, 'row') : count(got.tables, 'sheet')}, ${size(made.size)}`)]);
  }

  async split(job, { every, into, at }) {
    const file = this.one(job), made = [];
    let dir = null, selected;
    const choose = async ({ count: n, parts }) => {
      if (parts.length < 2) throw no(n === 1 ? `“${cut(base(file))}” has only one page.` : 'That would leave it in one piece.');
      if (parts.length > MANY) throw no(`That would be ${parts.length} files. Tell me how many pages each one should have.`);
      if (parts.length > FEW) dir = await hands.free(path.join(await this.dir(file), `${stem(file)} pages`));
      const pad = (i) => String(i).padStart(String(n).length, '0');
      const outputs = await Promise.all(parts.map(async ([a, b]) => {
        const detail = a === b ? `page ${a}` : `pages ${a}-${b}`;
        const to = dir ? path.join(dir, `${stem(file)} ${pad(a)}${a === b ? '' : '-' + pad(b)}.pdf`) : await this.beside(file, detail);
        return { from: file, to, detail, range: [a, b] };
      }));
      selected = await this.outputs(job, outputs);
      return selected.map((p) => p.range);
    };
    const { count: n, out } = await job.run('split', { file, name: base(file), every, into, at, preview: true }, choose);
    // A one-page document returns early. An alternate bench may also return all parts at once.
    if (!selected) {
      await choose({ count: n, parts: out.map(({ list }) => [list[0], list.at(-1)]) });
    }
    if (dir) await this.folder(job, dir, true);
    for (const { to, range: [a, b] } of selected) {
      const p = out.find(({ list }) => list[0] === a && list.at(-1) === b);
      made.push({ ...(await this.save(job, p.bytes, to, file)), n: p.list.length });
    }
    const said = made.length === 1 ? `I saved “${base(made[0].file)}”` : `I split “${cut(base(file))}” into ${made.length} PDFs`;
    return this.told(`${said}${dir ? `, in the folder “${base(dir)}”` : ''}. The original is as it was.`, `Done. ${count(made.length, 'PDF')} saved.`, made.map((m) => m.file), made.map((m) => this.row(m.file, `${count(m.n, 'page')}, ${size(m.size)}`)), { show: dir });
  }

  /** A PDF that the hidden page has open. @param fn (page, n) => for each page */
  async leaf(job, file, fn, { most = 1000, spec = 'all', choose } = {}) {
    const key = `${process.pid}-${Date.now()}-${Math.random()}`, bytes = await this.read(file), { pages: n } = await this.darkroom.pdfopen({ key, bytes }).catch((e) => { throw e.said ? no(`“${cut(base(file))}”: ${e.message}.`) : e; });
    try {
      const numbers = pages.numbers(spec, n);
      if (numbers.length > most) throw no(`“${cut(base(file))}” has ${n} pages, which is too many for this. Tell me which ones.`);
      const these = choose ? await choose(numbers, n) : numbers;
      const out = [];
      for (const [i, p] of these.entries()) {
        this.stopped(job);
        if (n > 3) job.say(`Page ${i + 1} of ${these.length}`);
        out.push(await fn({ key, page: p }, p, n, these.length));
      }
      return out;
    } finally {
      this.darkroom.pdfclose({ key }).catch(() => {});
    }
  }

  async topics(job, { to = 'png', spec }) {
    const file = this.one(job);
    let dir = null, created = false;
    const targets = new Map();
    const choose = async (numbers, n) => {
      const root = await this.dir(file), unique = [...new Set(numbers)];
      if (unique.length > 1) dir = await hands.free(path.join(root, `${stem(file)} pictures`));
      const outputs = unique.map((p) => {
        const name = `${stem(file)}${n > 1 ? ` ${String(p).padStart(String(n).length, '0')}` : ''}.${to}`;
        targets.set(p, path.join(dir || root, name));
        return { from: file, to: targets.get(p), detail: `page ${p}`, p };
      });
      return (await this.outputs(job, outputs)).map((item) => item.p);
    };
    const made = await this.leaf(job, file, async (at, p) => {
      const pic = await this.darkroom.pdfpage({ ...at, to, dpi: 200 });
      if (dir && !created) {
        await this.folder(job, dir, true);
        created = true;
      }
      return { ...(await this.save(job, pic.bytes, targets.get(p), file)), about: `${pic.w} × ${pic.h}` };
    }, { most: MANY, spec, choose });
    return this.told(made.length === 1 ? `“${base(made[0].file)}” is the page as a picture.` : `I made a picture of each of the ${made.length} pages, in the folder “${base(dir)}”.`, made.length === 1 ? 'Done, it is a picture now.' : `Done, ${made.length} pictures.`, made.map((m) => m.file), made.map((m) => this.row(m.file, `${m.about}, ${size(m.size)}`)), { show: dir });
  }

  // --- words and tables -----------------------------------------------------------------------------
  async text(job) {
    const made = [], bad = [];
    let more = 0;
    for (const file of job.files) {
      this.stopped(job);
      job.say(`Reading “${cut(base(file), 40)}”`);
      const got = await this.words(file, job).catch((e) => ({ why: e.message }));
      if (got.why || !got.text?.trim()) {
        bad.push(`“${cut(base(file))}”: ${got.why || 'I found no text in it'}`);
        continue;
      }
      more ||= got.more;
      const text = got.text.replace(/\r?\n/g, '\r\n').trim() + '\r\n', m = await this.save(job, Buffer.from(text), await this.beside(file, '', '.txt'), file);
      made.push({ ...m, words: (text.match(/\S+/g) || []).length });
    }
    if (!made.length) throw no(`${bad[0].replace(/\.$/, '')}.`);
    return this.told(`The text is in ${made.length === 1 ? `“${base(made[0].file)}”` : `${made.length} text files`}, ${count(made.reduce((n, m) => n + m.words, 0), 'word')}.${more ? ` Of the scanned pages I read the first ${more}.` : ''}${bad.length ? ` This did not work: ${bad.slice(0, 3).join('; ')}.` : ''}`, 'Done, the text is in a file.', made.map((m) => m.file), made.map((m) => this.row(m.file, count(m.words, 'word'))));
  }

  /** As Word documents, which one can go on writing in. */
  async toword(job) {
    const made = [], bad = [];
    for (const file of job.files) {
      this.stopped(job);
      job.say(`Reading “${cut(base(file), 40)}”`);
      try {
        const got = await job.run('pdf', { job: 'word', file, name: base(file) });
        if (!got.letters && !got.pictures && !got.scans.length) throw no('there is nothing on its pages');
        made.push({ ...(await this.save(job, got.bytes, await this.beside(file, '', '.docx'), file)), of: file, got });
      } catch (e) {
        if (job.files.length === 1 || !e.said) throw e;
        bad.push(`“${cut(base(file))}”: ${e.message}`);
      }
    }
    if (!made.length) throw no(`${bad[0]}.`);
    const flat = made.reduce((n, m) => n + m.got.scans.length, 0), note = `${flat ? ` ${count(flat, 'page')} of it ${flat === 1 ? 'is a scan whose words' : 'are scans whose words'} I could not read, so ${flat === 1 ? 'it is a picture' : 'they are pictures'} there.` : ''}${bad.length ? ` This did not work: ${bad.slice(0, 3).join('; ')}.` : ''}`;
    return this.told(`${made.length === 1 ? `“${cut(base(made[0].of))}” is a Word document now: “${base(made[0].file)}”` : `I made ${count(made.length, 'Word document')}`}. Line breaks and columns can differ a little from the PDF, so look it over.${note}`, 'Done, it is a Word document now.', made.map((m) => m.file), made.map((m) => this.row(m.file, count(m.got.pages, 'page'))));
  }
  async straighten(job) {
    return this.inside(job, 'straighten', 'straight', (g) => (g.bytes ? `${count(new Set([...g.tilts, ...g.turns].map((t) => t.page)).size, 'page')} laid straight` : ''), 'Its pages are straight already.', (n) => `The pages of ${n} lie straight now.`);
  }
  async searchable(job) {
    return this.inside(job, 'searchable', 'searchable', (g) => (g.bytes ? count(g.words, 'word') : ''), 'I found no words on its pages.', (n, a) => `You can search and copy the words in ${n} now, ${a} in all. A word that is hard to read may be wrong.`);
  }
  /** Something that needs the pages of the PDF as a whole. @param about (result) what came of it, or '' for nothing */
  async inside(job, act, name, about, none, said) {
    const { made, bad } = await this.each(job, async (file, called) => {
      const got = await job.run('pdf', { job: act, file, name: called }), a = about(got);
      if (!a) throw no(none);
      return { bytes: got.bytes, name, about: a, said: said(`“${cut(called)}”`, a) };
    });
    return this.told(`${made.length === 1 ? `${made[0].said} It is “${base(made[0].file)}”, and the original is as it was.` : `I did that with ${made.length} PDFs. The originals are as they were.`}${bad}`, 'Done. The original is as it was.', made.map((m) => m.file), made.map((m) => this.row(m.file, m.about)));
  }
  /** Signing, blacking out and changing words is looked at first, so it goes on in Bob's window. @param how what stood behind the arrow */
  async edit(job, { how = '' }) {
    const file = this.one(job), said = await this.workshop(file, how);
    return this.told(said, said, [], []);
  }

  async tables(job, { to = 'xlsx' }) {
    const file = this.one(job), { tables, heading, NUMBER } = require('./tables');
    let words = 0;
    const found = tables(await this.leaf(job, file, async (at) => {
      const w = await this.darkroom.pdfwords(at);
      words += w.length;
      return w;
    }));
    if (!found.length) throw no(words ? `I found no table in “${cut(base(file))}”. Its text I can put into a file, if that helps.` : `“${cut(base(file))}” is a scan: its pages are pictures, and I can’t take tables out of those yet.`);
    const comma = found.flatMap((t) => t.rows.flat()).filter((s) => NUMBER.test(s) && /\d[.,]\d{2}$/.test(s)), sheets = found.map((t, i) => ({ name: found.length === 1 ? 'Table' : `Page ${t.page}${found.filter((x, k) => x.page === t.page && k < i).length ? ` (${found.filter((x, k) => x.page === t.page && k < i).length + 1})` : ''}`, rows: t.rows, comma: comma.filter((s) => /,\d\d$/.test(s)).length > comma.length / 2 }));
    const separate = to === 'csv' && sheets.length > 1;
    const outputs = await Promise.all((separate ? sheets : [null]).map(async (sheet, i) => ({
      from: file, to: await this.beside(file, `${found.length > 1 ? 'tables' : 'table'}${sheet ? ` ${sheet.name.toLowerCase()}` : ''}`, `.${to}`),
      detail: sheet?.name || count(found.length, 'table'), i,
    })));
    const selected = await this.outputs(job, outputs);
    const included = separate ? selected.map(({ i }) => found[i]) : found;
    const { files } = await job.run('sheet', { sheets: separate ? selected.map(({ i }) => sheets[i]) : sheets, to }), made = [];
    for (const [i, f] of files.entries()) made.push(await this.save(job, f.bytes, selected[i].to, file));
    const real = (t) => t.rows.length - (heading(t.rows) ? 1 : 0), rows = included.reduce((n, t) => n + real(t), 0), about = (t) => `${count(real(t), 'row')}, ${count(t.rows[0].length, 'column')}`;
    return this.told(`I found ${count(included.length, 'table')} with ${count(rows, 'row')} in “${cut(base(file))}”. ${made.length === 1 ? `${included.length === 1 ? 'It is' : 'They are'} in “${base(made[0].file)}”${included.length > 1 ? ', each on a sheet of its own' : ''}.` : `They are in ${made.length} files.`} Please check the figures against the original.`, `Done. I found ${count(included.length, 'table')}.`, made.map((m) => m.file), made.map((m, i) => this.row(m.file, made.length === 1 ? `${count(included.length, 'sheet')}, ${count(rows, 'row')}` : about(included[i]))));
  }

  async sheet(job, { to }) {
    const made = [], fits = to === 'xlsx' ? /\.(?:csv|tsv)$/i : /\.xls[xm]$/i, files = job.files.filter((f) => fits.test(f));
    if (!files.length) throw no(to === 'xlsx' ? 'That is no CSV file.' : 'That is no Excel file. Old ones that end in .xls have to be saved as .xlsx first.');
    // Only retain sheet identities across the preview, never the bytes of an
    // entire batch of workbooks. Check the source again before exporting.
    const outputs = [];
    let empty = 0;
    for (const file of files) {
      this.stopped(job);
      const stamp = await hands.stamp(file);
      const out = to === 'xlsx' ? [{ name: '' }] : (await job.run('sheet', { file, to, listOnly: true })).files;
      if (!out.length) throw no(`“${cut(base(file))}” is empty.`);
      for (const [i, f] of out.entries()) outputs.push({ from: file, stamp, i, detail: f.name, to: await this.beside(file, f.name, `.${to}`) });
    }
    const selected = await this.outputs(job, outputs);
    for (const file of files) {
      this.stopped(job);
      const items = selected.filter((item) => item.from === file);
      if (!items.length) continue;
      const now = await hands.stamp(file), then = items[0].stamp;
      if (!hands.unchanged(now, then) || now.id !== then.id) throw no(`“${cut(base(file))}” changed during review. Please try again.`);
      const { rows, files: out, unsaved = 0 } = await job.run('sheet', { file, to, only: items.map((item) => item.i) });
      if (out.length !== items.length || out.some((f, i) => f.name !== items[i].detail)) throw no('The sheets changed during review. Please try again.');
      empty += unsaved;
      for (const [i, f] of out.entries()) made.push({ ...(await this.save(job, f.bytes, items[i].to, file)), rows: rows[i] });
    }
    return this.told((made.length === 1 ? `“${base(made[0].file)}” has ${count(made[0].rows, 'row')}.` : `I made ${made.length} files${files.length === 1 ? ', one for each sheet' : ''}.`) + blanks(empty), 'Done.', made.map((m) => m.file), made.map((m) => this.row(m.file, `${count(m.rows, 'row')}, ${size(m.size)}`)));
  }

  // --- pictures -------------------------------------------------------------------------------------
  async read(file) {
    const s = await fs.promises.stat(file).catch((e) => { throw no(hands.plain(e, base(file))); });
    if (s.size > LARGEST) throw no(`“${cut(base(file))}” is too large for me.`);
    return new Uint8Array(await fs.promises.readFile(file).catch((e) => { throw no(hands.plain(e, base(file))); }));
  }
  async picture(file, { bytes = null, ...want }) {
    const raw = bytes || (await this.read(file)), heif = raw.length > 12 && /^ftyp(?:hei|hev|mif|msf)/.test(Buffer.from(raw.subarray(4, 12)).toString('latin1'));
    const got = await this.darkroom.picture({ bytes: THROUGH.test(file) || heif ? await this.throughWindows(file) : raw, ...want }).catch((e) => { throw e.said ? no(`“${cut(base(file))}”: ${e.message}`) : e; });
    return { ...got, bytes: got.to === 'jpg' ? carry(raw, got.bytes) : got.bytes, was: raw.length };
  }

  /**
   * Many pictures the same way.
   * @param make (file) => what the hidden page is asked for, or null to leave it out; worth(got) => whether it is worth keeping
   */
  async pictures(job, { name = '', make, said, about, worth = () => true, folder = '', none }) {
    const { files } = job, made = [], bad = [];
    let dir = null, spared = 0;
    for (const [i, file] of files.entries()) {
      this.stopped(job);
      if (files.length > 1) job.say(`${i + 1} of ${files.length}`);
      try {
        const want = await make(file);
        const got = want && (await this.picture(file, want));
        if (!got || !worth(got)) {
          spared++;
          continue;
        }
        if (files.length > FEW && folder && !dir) dir = await this.folder(job, path.join(await this.dir(file), folder));
        const m = await this.save(job, got.bytes, dir ? path.join(dir, `${stem(file)}.${got.to}`) : await this.beside(file, name, `.${got.to}`), file);
        made.push({ ...m, ...got, bytes: null, from: got.from });
      } catch (e) {
        if (e.code === 'aborted' || !e.said) throw e;
        bad.push(e.message.replace(/\.$/, ''));
      }
    }
    const wrong = bad.length ? ` ${bad.length === 1 ? 'One' : bad.length} did not work. ${[...new Set(bad)].slice(0, 2).join('; ')}.` : '';
    if (!made.length) throw no(bad.length ? `${bad[0]}.` : none || 'There was nothing to do.');
    const was = made.reduce((n, m) => n + m.was, 0), now = made.reduce((n, m) => n + m.size, 0);
    return this.told(`${said(made.length, made.length === 1 ? `“${cut(base(files.length === 1 ? files[0] : made[0].file))}”` : '', { was, now, made })}${dir ? ` They are in the folder “${base(dir)}”.` : ''}${spared ? ` ${spared === 1 ? 'One was' : `${spared} were`} fine already.` : ''}${wrong}`, 'Done.', made.map((m) => m.file), made.map((m) => this.row(m.file, about ? about(m) : `${m.w} × ${m.h}, ${size(m.size)}`, about ? { share: m.size / m.was, value: part(m.was, m.size) } : {})), { show: dir });
  }

  convert(job, { to }) {
    return this.pictures(job, { make: async (f) => (TYPE[ext(f)] === to ? null : { to, quality: 0.92 }), folder: `${to.toUpperCase()} pictures`, none: `${job.files.length === 1 ? 'That is' : 'Those are'} ${to.toUpperCase()} already.`, said: (n, one) => `${one || `${n} pictures`} ${n === 1 ? 'is' : 'are'} ${to.toUpperCase()} now, beside the original${n === 1 ? '' : 's'}.`.replace(/^“(.+?)” is/, '“$1” is there as').replace(/ now, beside/, ', beside').replace(/^(\d+ pictures) are (\w+),/, '$1 are there as $2,') });
  }

  resize(job, { most, width, height, scale }) {
    const how = scale ? `${Math.round(scale * 100)}%` : width && height ? `${width}x${height}` : `${most || width || height}px`;
    return this.pictures(job, { name: how, folder: `Pictures ${how}`, make: async (f) => ({ to: TYPE[ext(f)] || 'jpg', most, width, height, scale, quality: 0.9 }), said: (n, one, { made: [m] }) => (n === 1 ? `${one} is ${m.w} × ${m.h} pixels now, in “${base(m.file)}”.` : `${n} pictures are ${how.replace(/px$/, ' pixels').replace('x', ' × ')} now.`), none: 'There was nothing to do.' });
  }

  async smaller(job, { under = 0 }) {
    const pdfs = job.files.filter((f) => ext(f) === '.pdf'), pics = job.files.filter((f) => KINDS.picture.ext.test(f) && !/\.svg$/i.test(f)), rest = job.files.length - pdfs.length - pics.length;
    if (!pdfs.length && !pics.length) throw no('I can make PDFs and pictures smaller. For other files, say “zip these files”.');
    const fine = [];
    const some = async (files, fn) => {
      const small = [];
      for (const f of files) {
        const s = await fs.promises.stat(f).catch(() => null);
        if (under && s && s.size <= under) fine.push(f);
        else small.push(f);
      }
      return small.length ? fn(small) : null;
    };
    const saved = (was, now) => `${size(now)} instead of ${size(was)}`, all = `${under ? `is under ${size(under)} already` : 'is about as small as it gets without looking worse'}`;
    const a = await some(pdfs, async (files) => {
      const made = [];
      let short = false;
      for (const file of files) {
        this.stopped(job);
        const got = await job.run('smaller', { file, name: base(file), under });
        if (got.bytes.length > got.was * 0.9 && !(under && got.reached)) {
          if (under) throw no(`“${cut(base(file))}” can’t be made smaller than ${size(Math.min(got.was, got.bytes.length))}: ${got.pictures ? 'its pictures are as small as they can be' : 'there are no large pictures in it'}. Splitting it would help.`);
          fine.push(file);
          continue;
        }
        const m = await this.save(job, got.bytes, await this.beside(file, 'smaller', '.pdf'), file);
        short ||= !got.reached;
        made.push({ ...m, was: got.was });
      }
      return { made, short };
    });
    const b = await some(pics, (files) => this.pictures({ ...job, files }, {
      name: 'smaller', folder: 'Smaller pictures', make: async (f) => ({ to: /\.(?:jpe?g|jfif)$/i.test(f) ? 'jpg' : ext(f) === '.webp' ? 'webp' : 'small', quality: 0.8, most: under ? 0 : 2560, under }), worth: (g) => g.bytes.length < g.was * (under ? 1 : 0.9),
      about: (m) => saved(m.was, m.size), said: (n, one, { was, now, made: [m] }) => `${n === 1 ? `“${cut(base(m.file))}” is` : `${n} pictures are`} ${size(now)}, down from ${size(was)}.`, none: '-',
    }).catch((e) => { if (e.message !== '-') throw e; fine.push(...files); return null; }));
    const made = a?.made || [], files = [...made.map((m) => m.file), ...(b?.files || [])];
    if (!files.length) throw Object.assign(no(fine.length === 1 ? `“${cut(base(fine[0]))}” ${all}, so I left it.` : `They ${all.replace(/^is/, 'are').replace(' it ', ' they ')}, so I left them.`), { fine: true });
    const was = made.reduce((n, m) => n + m.was, 0), now = made.reduce((n, m) => n + m.size, 0);
    const said = [made.length ? `${made.length === 1 ? `“${cut(base(made[0].file))}” is` : `${made.length} PDFs are`} ${size(now)}, down from ${size(was)}.` : '', a?.short ? `Under ${size(under)} would make it unreadable, so I stopped there.` : '', b?.said || '', fine.length ? `${fine.length === 1 ? `“${cut(base(fine[0]))}” ${all}` : `${fine.length} were small enough already`}.` : '', rest ? `I left ${count(rest, 'other file')} alone.` : ''].filter(Boolean).join(' ');
    return this.told(said, `Done, ${less(was || 1, now || 0) && made.length ? less(was, now) : 'smaller now'}.`, files, [...made.map((m) => this.row(m.file, saved(m.was, m.size), { share: m.size / m.was, value: part(m.was, m.size) })), ...(b?.card.rows || [])], { show: b?.show, way: 'less' });
  }

  // --- zips, names, the disk ------------------------------------------------------------------------
  async zip(job, { name = '' }) {
    const { files } = job, kinds = new Set(files.map(kindOfFile)), as = name || (files.length === 1 ? stem(files[0]) : kinds.size === 1 && !kinds.has('file') ? `${upper(KINDS[[...kinds][0]].many)}` : 'Files');
    let to = '';
    const disk = this.disk({ note: (s) => ((to = s.op === 'made' ? s.to : to), job.log.note(s)), mark: job.log.mark });
    const plan = await disk.plan({ act: 'zip', files: files.join(' | '), to: path.join(await this.dir(files[0]), `${as.replace(/[<>:"/\\|?*]/g, ' ')}.zip`) });
    await this.review?.disk(plan, job.signal);
    if (plan.question && !(await job.ask(plan.question))) return null;
    await plan.run(job.signal, (existing) => {
      job.reused?.add(existing);
      to = existing;
    });
    const now = (await fs.promises.stat(to)).size;
    return this.told(`${files.length === 1 ? `“${cut(base(files[0]))}” is` : `${count(plan.count, 'file')} are`} in “${base(to)}”, ${size(now)}.`, 'Done, they are in a zip.', [to], [this.row(to, `${count(plan.count, 'file')}, ${size(now)}`)]);
  }

  async unzip(job) {
    const made = [], left = [], bad = [], used = new Set(), outputs = [], archives = [];
    const problem = (file, e) => {
      if (e.code === 'aborted') throw e;
      bad.push(`I couldn’t unpack “${cut(base(file))}”: ${e.said ? e.message : hands.plain(e, base(file))}.`);
    };
    for (const file of job.files) {
      this.stopped(job);
      try {
        const dir = await hands.free(path.join(await this.dir(file), stem(file).replace(/\.tar$/i, '')), used);
        const stamp = await hands.stamp(file), zip = ext(file) === '.zip';
        const names = zip ? await job.run('entries', { file }) : await this.tarNames(file, job);
        if (!names.length) throw no('there is nothing safe to unpack');
        const archive = { file, dir, stamp, zip, names, only: new Set() };
        used.add(key(dir));
        archives.push(archive);
        for (const name of names) outputs.push({ from: file, to: path.join(dir, name), archive, name });
      } catch (e) { problem(file, e); }
    }
    for (const { archive, name } of await this.outputs(job, outputs)) archive.only.add(name);
    for (const { file, dir, stamp, zip, names, only } of archives) {
      if (!only.size) continue;
      const now = await hands.stamp(file);
      if (!hands.unchanged(now, stamp) || now.id !== stamp.id) throw no(`“${cut(base(file))}” changed during review. Please try again.`);
      this.stopped(job);
      await fs.promises.mkdir(dir);
      const step = job.log.note({ op: 'made', how: 'new', from: file, to: dir, time: Date.now() });
      try {
        const got = zip ? await job.run('unzip', { file, dir, only }) : await this.tar(file, dir, job, only.size === names.length ? [] : [...only]);
        left.push(...(got.left || []));
        made.push({ dir, ...got });
        job.log.mark(step, { stamp: await hands.stamp(dir) });
      } catch (e) {
        job.log.mark(step, { failed: true });
        await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {}); // what is in it came out of the zip just now
        problem(file, e);
      }
    }
    if (!made.length) throw no(bad[0]);
    const [m] = made, files = made.reduce((n, x) => n + x.files, 0);
    return this.told(`${count(files, 'file')} ${files === 1 ? 'is' : 'are'} in the folder${made.length === 1 ? ` “${base(m.dir)}”` : `s ${list(made.map((x) => `“${base(x.dir)}”`))}`}.${left.length ? ` ${count(left.length, 'file')} could not be unpacked safely: ${list(left.slice(0, 3).map((n) => cut(base(n), 40)))}.` : ''}${bad.length ? ` ${bad.slice(0, 3).join(' ')}` : ''}`, bad.length ? `Done, but ${bad.length === 1 ? 'one' : bad.length} could not be unpacked.` : 'Done, it is unpacked.', made.map((x) => x.dir), made.map((x) => ({ kind: 'folder', ext: '', name: base(x.dir), about: `${count(x.files, 'file')}, ${size(x.bytes)}` })));
  }

  /** Other archives than zip: the tar of Windows opens them all since Windows 11, and leaves out what would land elsewhere. */
  async runTar(file, args, { signal }) {
    return new Promise((resolve, reject) => execFile(process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar', args, { signal, windowsHide: true, maxBuffer: 1 << 22 }, (e, stdout, err) => {
      if (!e) return resolve(stdout);
      reject(signal?.aborted ? Object.assign(new Error('stopped'), { code: 'aborted' }) : /passphrase|encrypted|password/i.test(err) ? no('it has a password, so it takes a program such as 7-Zip') : no(`Windows can’t open ${ext(file).slice(1).toUpperCase()} files like this one here. 7-Zip, which is free, can`));
    }));
  }

  async tarNames(file, job, only = []) {
    const list = await this.runTar(file, ['-tf', file, ...(only.length ? ['--', ...only] : [])], job);
    const names = list.split(/\r?\n/).filter((s) => s && !s.endsWith('/'));
    // tar accepts patterns, and a single name can match multiple members.
    // Never let a partial selection widen silently or name a different path.
    if (names.some((s) => /^(?:[/-]|[a-z]:)|[?*[\]\\\x00-\x1f]|(?:^|\/)\.\.(?:\/|$)/i.test(s)) ||
        new Set(names.map((s) => key(path.normalize(s)))).size !== names.length) throw no('its entries cannot be previewed safely');
    return names;
  }

  async tar(file, dir, job, only) {
    const mark = await fs.promises.readFile(`${file}:Zone.Identifier`).catch(() => null), out = { files: 0, bytes: 0 };
    if (only.length) {
      const matched = await this.tarNames(file, job, only);
      if (matched.length !== only.length || matched.some((s, i) => s !== only[i])) throw no('the archive would unpack different files');
    }
    await this.runTar(file, ['-xf', file, '-C', dir, ...(only.length ? ['--', ...only] : [])], job);
    await require('./folders').walk([dir], (f, s) => {
      out.files++;
      out.bytes += s.size;
      if (mark && process.platform === 'win32') fs.promises.writeFile(`${f}:Zone.Identifier`, mark).catch(() => {});
    }, { all: true });
    if (!out.files) throw no('there is nothing in it');
    return out;
  }

  async rename(job, { to, off }) {
    if (job.how === 'open') throw Object.assign(no('It is open in a program.'), { pass: true });
    const moved = [], disk = this.disk({ note: (s) => (s.op === 'move' && moved.push(s), job.log.note(s)), mark: job.log.mark });
    const plan = await disk.plan({ act: 'rename', files: job.files.join(' | '), to }).catch((e) => { throw no(`${upper(e.message)}.`); });
    if (!plan.count) throw no(plan.say);
    await this.review?.disk(plan, job.signal);
    const like = plan.say.replace(/^It would rename /, '').replace(/\.$/, '').replace(/^(\d+ files?): /, '$1 like this: ');
    if (plan.count > 1 && !(await job.ask(`Rename ${like}?`))) return null;
    const said = await plan.run(job.signal), done = moved.filter((s) => !s.failed);
    if (done.length === 1 && plan.count === 1) return this.told(`It is called “${base(done[0].to)}” now.${offSaid(off)}`, off?.length ? `Done.${offSaid(off)}` : 'Done.', [done[0].to], [this.row(done[0].to, '', { from: base(done[0].from) })]);
    return this.told(done.length === plan.count ? `Renamed ${count(done.length, 'file')}. The first is “${base(done[0].to)}”${done.length > 1 ? `, the last “${base(done.at(-1).to)}”` : ''}.` : said, `Done, ${count(done.length, 'file')} renamed.`, done.map((s) => s.to), done.map((s) => this.row(s.to, '', { from: base(s.from) })));
  }

  /** A messy folder into folders, by kind or by month, after a yes. Those that are there already are used. */
  async tidy(job, { in: at, by = '' }) {
    const { sort, CALLED } = require('./tidy');
    const dir = await this.found.folderFor(at), { groups, left, by: how } = sort(await inside(dir), by), all = groups.reduce((n, g) => n + g.files.length, 0), here = this.where.name(dir);
    if (!all) throw no(`There is nothing to tidy in ${here}${left ? `. ${left === 1 ? 'The file there is a shortcut' : `The ${left} files there are shortcuts`} or of a kind that I don’t sort` : ''}.`);
    const moved = [], disk = this.disk({ note: (s) => (s.op === 'move' && moved.push(s), job.log.note(s)), mark: job.log.mark }), rows = [], bad = [];
    // Plan every group before the first move. The selection is for exact targets, including any collision suffix.
    const plans = [], items = [];
    for (const g of groups) {
      this.stopped(job);
      const to = path.join(dir, g.name);
      const plan = await disk.plan({ act: 'move', files: g.files.join(' | '), to }).catch((e) => bad.push(e.message));
      if (!plan?.count) continue;
      plans.push({ name: g.name, plan, to, offset: items.length });
      items.push(...plan.items);
    }
    const picked = await this.review?.files(items, job.signal);
    let chosen = plans.flatMap(({ name, plan, to, offset }) => {
      const ids = plan.items.map((_, i) => i).filter((i) => !picked || picked.has(i + offset));
      return ids.length ? [{ name, plan: picked ? plan.choose(ids) : plan, to }] : [];
    });
    const some = chosen.slice(0, 5).map((g) => `${g.name} (${g.plan.count})`), whole = chosen.reduce((n, g) => n + g.plan.count, 0);
    if (!whole) throw no(bad[0] || 'There is nothing to move.');
    const yes = await job.ask(`Move ${count(whole, 'file')} in ${here} into ${count(chosen.length, 'folder')}: ${list(chosen.length > 5 ? [...some.slice(0, 4), `${chosen.length - 4} more`] : some)}?`, {
      options: chosen.map((g) => ({ label: g.name, words: how === 'month' ? [] : CALLED[g.name] || [], group: g })),
      where: () => `${chosen.slice(0, 4).map((g) => `${g.name}: ${list(g.plan.items.slice(0, 2).map((x) => base(x.from)))}${g.plan.count > 2 ? ` and ${g.plan.count - 2} more` : ''}`).join('. ')}.`,
    });
    if (!yes) return null;
    const part = Array.isArray(yes) && yes.length < chosen.length;
    if (part) chosen = yes.map((o) => o.group);
    const total = chosen.reduce((n, g) => n + g.plan.count, 0);
    for (const { name, plan, to } of chosen) {
      if (job.signal.aborted) break;
      job.say(name);
      const before = moved.length;
      await plan.run(job.signal).catch((e) => bad.push(e.message));
      const n = moved.slice(before).filter((s) => !s.failed).length;
      if (n) rows.push({ kind: 'folder', ext: '', name, about: count(n, 'file'), file: to, n });
    }
    const done = rows.reduce((n, r) => n + r.n, 0);
    if (!done) throw no(`${upper(bad[0] || 'nothing was moved')}.`);
    const stay = total - done;
    return { ...this.told(`${count(done, 'file')} in ${here} ${done === 1 ? 'is' : 'are'} in ${count(rows.length, 'folder')} now${how === 'month' ? ', one for each month' : ''}.${stay ? ` ${count(stay, 'file')} stayed, as ${stay === 1 ? 'it is' : 'they are'} open or could not be moved.` : ''}${part ? ' The rest is where it was.' : left ? ` I left ${count(left, 'other file')} where ${left === 1 ? 'it was' : 'they were'}.` : ''}`, part ? 'Done with those.' : `Done, ${here} is tidy.`, [], rows.map(({ file, n, ...r }) => ({ ...r, share: n / done }))), files: rows.map((r) => r.file), show: dir };
  }

  async in(said) {
    return said ? [await this.found.folderFor(said)] : this.roots();
  }

  async twins(job, { in: at = '', only = '' }) {
    const dirs = await this.in(at), of = /photo|picture|image/.test(only) ? KINDS.picture.ext : /pdf/.test(only) ? KINDS.pdf.ext : /song|music/.test(only) ? /\.(?:mp3|wav|flac|m4a|aac|ogg|wma)$/i : /video/.test(only) ? /\.(?:mp4|mov|mkv|avi|wmv|m4v|webm)$/i : /document/.test(only) ? /\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|rtf|odt)$/i : null;
    const { groups, files, room, whole, unread } = await job.run('twins', { dirs, only: of }), place = at ? `in ${this.where.name(dirs[0])}` : 'in your own folders', note = `${whole ? '' : ' I ran out of time before I had seen everything.'}${unread ? ` ${count(unread, 'file')} ${unread === 1 ? 'is' : 'are'} only in the cloud, so I did not compare ${unread === 1 ? 'it' : 'them'}.` : ''}`;
    if (!groups.length) return this.told(`I compared ${count(files, 'file')} ${place}, and none is there twice.${note}`, 'You have no duplicates there.', [], []);
    const more = groups.flatMap((g) => g.more);
    return { ...this.told(`${count(groups.length, 'file')} ${groups.length === 1 ? 'is' : 'are'} there more than once ${place}. ${more.length === 1 ? 'The extra copy takes' : `The ${more.length.toLocaleString('en-US')} extra copies take`} up ${size(room)}.${note}`, `I found ${count(more.length, 'extra copy', 'extra copies')}, ${more.length === 1 ? '' : 'together '}${size(room)}.`, [], groups.map((g) => this.row(g.keep, list([...new Set([g.keep, ...g.more].map((f) => this.where.name(path.dirname(f))))].slice(0, 3)), { value: `${g.more.length + 1} × ${size(g.size)}` })), { known: `Same files (kept one first, then its copies): ${groups.slice(0, 12).map((g) => [g.keep, ...g.more].join(' = ')).join(' ; ')}`.slice(0, 2500) }), twins: groups.flatMap((g) => g.more.map((file) => ({ file, keep: g.keep, size: g.size }))), room };
  }

  async room(job, { in: at = '' }) {
    const own = await this.in(at), all = at ? null : await this.everywhere(), dirs = at ? own : [...new Set([this.where.home, ...all])];
    const { total, files, whole, disk, biggest, folders } = await job.run('room', { dirs, own: at ? null : [this.where.home] });
    if (!files) return this.told('That folder is empty.', 'It is empty.', [], []);
    const top = [...folders.map((f) => ({ file: f.dir, size: f.size, files: f.files })), ...biggest.map((b) => ({ ...b, one: true }))].sort((a, b) => b.size - a.size);
    // A file in a folder that is there already would be counted twice for the eye.
    const rows = top.filter((t, i) => !t.one || !top.slice(0, i).some((f) => !f.one && t.file.startsWith(f.file + path.sep) && t.size < f.size * 0.5)).slice(0, ROWS), most = rows[0].size;
    const said = at ? `${upper(this.where.name(own[0]))} has ${count(files, 'file')} and takes up ${size(total)}.` : disk ? `${size(disk.all - disk.free)} of ${size(disk.all)} are used, and ${size(disk.free)} ${disk.free / disk.all < 0.1 ? 'is all that is left' : 'are free'}.` : `I counted ${size(total)}.`;
    const big = biggest[0], lead = folders[0] && folders[0].size > (big?.size || 0) ? `The most is in “${cut(base(folders[0].dir))}”, ${size(folders[0].size)}.` : big ? `The largest file is “${cut(base(big.file))}”, ${size(big.size)}.` : '';
    return { ...this.told(`${said} ${lead}${whole ? '' : ' I did not get through all of it in the time I take for this.'}`, `${said.replace(/ and takes/, ', and takes')} ${lead}`, [], rows.map((r) => ({ ...(r.one ? this.row(r.file, `in ${this.where.name(path.dirname(r.file))}`) : { kind: 'folder', ext: '', name: base(r.file), about: `${count(r.files, 'file')}, in ${this.where.name(path.dirname(r.file))}` }), value: size(r.size), share: r.size / most })), { known: `Largest files: ${biggest.slice(0, 15).map((b) => `${b.file} ${size(b.size)}`).join(' | ')}. Largest folders: ${folders.slice(0, 8).map((f) => `${f.dir} ${size(f.size)}`).join(' | ')}` }), show: rows[0].file };
  }

  /** The other places on the disk of Windows where much can lie; its own folder is not for anybody to tidy. */
  async everywhere() {
    if (process.platform !== 'win32') return [];
    const list = await fs.promises.readdir(this.where.system, { withFileTypes: true }).catch(() => []);
    return list.filter((e) => e.isDirectory() && !/^(?:windows|\$.*|system volume information|recovery|users|perflogs)$/i.test(e.name)).map((e) => path.join(this.where.system, e.name));
  }
}

module.exports = { Toolkit, size, count };
