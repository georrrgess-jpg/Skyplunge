'use strict';
// A file as a source: PDF, Word, text, mail and slides through the reader of the library, Excel and CSV cell by cell, and
// pictures through scan.js. One that is only in the cloud is not fetched, and nothing is ever written here.
const fs = require('node:fs');
const path = require('node:path');
const { away, hashOf } = require('../to/common');
const { sheetsOf } = require('../../rules/sheet');
const { LIMITS, Trouble } = require('../types');
const { tablesIn } = require('../../office/lines');
const { sheetParts } = require('./tables');
const { head } = require('./mail');

const SHEET = /\.(?:xlsx|xlsm|csv|tsv)$/i, PICTURE = /\.(?:png|jpe?g|webp|bmp|tiff?|heic)$/i, OLD = /\.(?:doc|xls|ppt|xlsb|odt|ods|pages|numbers|msg)$/i;
const READS = /\.(?:pdf|docx|docm|xlsx|xlsm|csv|tsv|txt|md|markdown|html?|rtf|eml|pptx|pptm|png|jpe?g|webp|bmp|tiff?|heic)$/i;
const reads = (file) => READS.test(file) && !/^(?:~\$|\.)/.test(path.basename(file));
const nameOf = (file) => path.basename(file);
const refOf = (file) => ({ id: `file:${file}`, kind: 'file', name: nameOf(file), file });

module.exports = (ctx, scan) => {
  const gone = (file) => new Trouble(`“${nameOf(file)}” is not there any more.`, 'no-source');
  /** By its size and time: programs that write into a file change at least one of them. */
  async function stampOf(file, stat = null) {
    const s = stat || (await fs.promises.stat(file).catch(() => null));
    return s?.isFile() ? hashOf([s.size, Math.round(s.mtimeMs)]) : '';
  }

  async function cells(file) {
    const all = await sheetsOf(file).catch((e) => {
      if (e.held) throw new Trouble(`“${nameOf(file)}” is held by another program. Close it there first.`, 'open-elsewhere');
      if (/not a|zip|cannot read|workbook|damaged/i.test(e.message)) throw new Trouble(`“${nameOf(file)}” has a password or is damaged, so I can’t read it.`);
      throw e.code ? e : new Trouble(`${e.message.charAt(0).toUpperCase()}${e.message.slice(1)}.`);
    });
    const out = { tables: [], passages: [], cut: all.left ? 'only the first five sheets' : '' };
    for (const s of all) { const p = sheetParts(s); out.tables.push(...p.tables); out.passages.push(...p.passages); }
    return out;
  }

  async function words(file) {
    const library = ctx.parts.library?.library;
    if (!library?.words) throw new Trouble('I can’t read files at the moment.');
    try { return await library.words(file, { lines: true }); } catch (e) {
      if (/took too long/i.test(e.message)) throw new Trouble(`Reading “${nameOf(file)}” took too long.`);
      if (/ENOENT/.test(e.message)) throw gone(file);
      throw new Trouble(/EBUSY|EPERM|EACCES/.test(e.message) ? `Windows does not let me read “${nameOf(file)}”.` : `I couldn’t read “${nameOf(file)}”. It may be damaged or have a password.`);
    }
  }

  async function read(ref, { signal, deep = false, step } = {}) {
    const { file } = ref, stat = await fs.promises.stat(file).catch(() => null);
    if (!stat?.isFile()) throw gone(file);
    if (away(stat)) throw new Trouble('It is only in OneDrive. Open it once, then I can read it.');
    if (OLD.test(file)) throw new Trouble(`“${nameOf(file)}” is in an old or foreign format. Save it as PDF, Word or Excel, then I can read it.`);
    if (!reads(file)) throw new Trouble(`I can’t read “${nameOf(file)}”: it is no document or picture.`);
    if (!stat.size) throw new Trouble(`“${nameOf(file)}” is empty.`);
    const out = { id: hashOf([ref.id, stat.mtimeMs]), kind: 'file', name: nameOf(file), what: '', file, stamp: await stampOf(file, stat), passages: [], tables: [], fields: [], unsure: [], scanned: false, cut: '', held: 0 };
    let pages = PICTURE.test(file) ? [1] : [];
    if (SHEET.test(file)) Object.assign(out, await cells(file));
    else if (!pages.length) {
      const got = await words(file);
      signal?.throwIfAborted();
      if (got.large) throw new Trouble(`“${nameOf(file)}” is too large for me.`);
      if (got.privateForm) throw new Trouble('That one is a private form, so I leave it alone.');
      out.passages = got.passages || [];
      if (/\.eml$/i.test(file) && out.passages.length) {
        // Its head comes as lines, and the day on which it was sent would pass for the day of the invoice in it.
        const lines = out.passages[0].text.split('\n'), about = {};
        for (let m; (m = /^(From|To|Date|Subject|Cc):\s*(.*)$/.exec(lines[0] || '')); lines.shift()) about[m[1].toLowerCase()] = m[2];
        out.passages[0] = { ...out.passages[0], text: lines.join('\n') };
        Object.assign(out, { what: 'mail', fields: head({ from: about.from, to: about.to ? about.to.split(/,(?=[^,]*@)/) : [], subject: about.subject, date: about.date }) });
      }
      for (const table of got.tables || []) {
        const p = sheetParts({ sheet: '', values: table.rows, at: table.rows.map((_, i) => i + 1), tables: tablesIn(table.rows) }), where = (r) => ({ ...r, where: [table.where, r.where.replace('line', 'row')].filter(Boolean).join(', ') });
        out.tables.push(...p.tables.map((x) => ({ ...x, where: table.where, rows: x.rows.map(where) })));
        out.passages.push(...p.passages.map(where));
      }
      pages = got.scans || [];
    }
    // A page without words is a picture. Next to pages with words it may as well be an empty one or a photo.
    if (pages.length) {
      const alone = !out.passages.length && !out.tables.length;
      const got = await scan.read(file, { pages, signal, deep, step }).catch((e) => { if (alone || e.name === 'AbortError' || signal?.aborted) throw e; return null; });
      if (got) {
        const at = (p) => Number(/page (\d+)/.exec(p.where)?.[1]) || p.page || 1;
        Object.assign(out, { kind: 'scan', scanned: true, unsure: got.unsure, cut: got.cut, passages: [...out.passages, ...got.passages].map((p, i) => [p, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(([p]) => ({ where: p.where, text: p.text })) });
      }
    }
    signal?.throwIfAborted();
    if (!out.passages.length && !out.tables.length) throw new Trouble(`I found no words in “${nameOf(file)}”.`);
    if (!out.cut && out.passages.reduce((n, p) => n + p.text.length, 0) > LIMITS.letters) out.cut = 'only the beginning, as it is very long';
    // It may have been saved while it was read.
    if ((await stampOf(file)) !== out.stamp) throw new Trouble(`“${nameOf(file)}” has just been changed. Try it once more.`, 'changed');
    return out;
  }
  const fresh = async (source) => !!source.stamp && (await stampOf(source.file)) === source.stamp;
  return { read, fresh };
};
Object.assign(module.exports, { refOf, reads, nameOf, SHEET, PICTURE });
