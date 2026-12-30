'use strict';
// Does the heavy part of one job beside Bob, so that his bar goes on moving: ./bench.js starts one for each job and
// ends it afterwards, which is also how a job is stopped. It reads files; what it makes goes back as bytes, except
// for the many files of a zip, which it writes into a new folder.
const fs = require('fs');
const { parentPort } = require('worker_threads');
const pdf = require('./pdf');
const pages = require('./pages');

const asked = new Map();
let asks = 0, told = 0;
/** Something only the page with the canvas can do. */
const ask = (name, args) => new Promise((resolve, reject) => {
  asked.set(++asks, { resolve, reject });
  parentPort.postMessage({ ask: asks, name, args });
});
const report = (...at) => {
  if (Date.now() - told < 150) return;
  told = Date.now();
  parentPort.postMessage({ report: at });
};
const read = async (file) => new Uint8Array(await fs.promises.readFile(file));
const doc = async (file, name) => pdf.open(await read(file), name);

const DO = {
  count: async ({ file, name }) => ({ pages: (await doc(file, name)).getPageCount() }),
  /** @param list [{ file | bytes, name, kind }] */
  merge: async ({ list, paper }) => {
    for (const f of list) f.bytes ||= await read(f.file);
    return pdf.merge(list, { paper, report });
  },
  /** One new PDF for each group of pages. @param parts ['1-3', '4-last'] */
  async pick({ file, name, parts }) {
    const from = await doc(file, name), count = from.getPageCount(), out = [];
    for (const [i, spec] of parts.entries()) {
      const list = pages.numbers(spec, count);
      out.push({ list, bytes: await pdf.pick(from, list) });
      report(i, parts.length);
    }
    return { count, out };
  },
  /** @param every pages in each part, or into so many parts, or at these pages a new one begins */
  async split({ file, name, every = 0, into = 0, at = '', preview = false }) {
    const from = await doc(file, name), count = from.getPageCount(), parts = [];
    if (count === 1) return { count, out: [] };
    if (at) {
      const cuts = [...new Set(pages.numbers(at, count))].sort((a, b) => a - b).filter((n) => n > 1);
      [1, ...cuts].forEach((n, i, all) => parts.push([n, (all[i + 1] || count + 1) - 1]));
    } else {
      const many = Math.min(into, count), upTo = (i) => Math.ceil((i * count) / many);
      if (into) for (let i = 0; i < many; i++) parts.push([upTo(i) + 1, upTo(i + 1)]);
      else for (let n = 1; n <= count; n += every || 1) parts.push([n, Math.min(count, n + (every || 1) - 1)]);
    }
    const out = [], selected = preview ? await ask('choose', { count, parts }) : parts;
    for (const [i, [a, b]] of selected.entries()) {
      const list = Array.from({ length: b - a + 1 }, (_, k) => a + k);
      out.push({ list, bytes: await pdf.pick(from, list) });
      report(i, selected.length);
    }
    return { count, out };
  },
  async drop({ file, name, spec }) {
    const from = await doc(file, name), count = from.getPageCount(), gone = new Set(pages.numbers(spec, count)), list = pages.numbers('all', count).filter((n) => !gone.has(n));
    if (!list.length) throw Object.assign(new Error('that would leave no page at all'), { said: true });
    return { count, left: list.length, gone: [...gone].sort((a, b) => a - b), bytes: await pdf.pick(from, list) };
  },
  /** The pages in this order; those that are not named follow behind. @param move [page, to] puts one somewhere else */
  async order({ file, name, spec, move, swap }) {
    const from = await doc(file, name), count = from.getPageCount();
    let list = pages.numbers(spec || 'all', count);
    if (swap) {
      const [a, b] = swap.map((s) => pages.numbers(s, count)[0]);
      [list[a - 1], list[b - 1]] = [b, a];
    } else if (move) {
      const what = pages.numbers(move[0], count), rest = list.filter((n) => !what.includes(n)), [how, near] = move[1].split(' ');
      const next = near ? rest.indexOf(pages.numbers(near, count)[0]) : -1;
      if (near && next < 0) throw Object.assign(new Error('a page cannot go next to itself'), { said: true });
      rest.splice(how === 'start' ? 0 : how === 'end' ? rest.length : how === 'before' ? next : how === 'after' ? next + 1 : Math.min(rest.length, Number(how) - 1), 0, ...what);
      list = rest;
    }
    const all = [...list, ...pages.numbers('all', count).filter((n) => !list.includes(n))];
    return { count, list: all, bytes: await pdf.pick(from, all) };
  },
  async turn({ file, name, spec, by }) {
    const from = await doc(file, name), count = from.getPageCount(), list = pages.numbers(spec || 'all', count);
    return { count, list, bytes: await pdf.turn(from, list, by) };
  },
  async stamp({ file, name, spec, across }) {
    const from = await doc(file, name), count = from.getPageCount(), list = pages.numbers(spec || 'all', count);
    return { count, list, bytes: await pdf.stamp(from, list, across) };
  },
  /** Several tables to one file: one under the other when they have the same columns, or else each on a sheet of its own. */
  async gather({ files }) {
    const s = require('./sheets'), all = [];
    let unsaved = 0;
    for (const [i, f] of files.entries()) {
      report(i, files.length);
      const bytes = await read(f), { name } = require('path').parse(f);
      if (/\.xls[xm]$/i.test(f)) {
        const own = s.readXlsx(bytes).filter((x) => x.rows.length && !x.hidden);
        unsaved += own.reduce((n, x) => n + x.unsaved.length, 0);
        all.push(...own.map((x) => ({ name: own.length > 1 ? `${name} ${x.name}` : name, rows: x.rows, comma: false })));
      } else {
        const got = s.readCsv(Buffer.from(bytes));
        if (got.rows.length) all.push({ name, rows: got.rows, comma: got.by === ';' });
      }
    }
    const head = (x) => x.rows[0].map((c) => String(c).trim().toLowerCase()).join('\t'), alike = all.length > 1 && all.every((x) => x.rows.length > 1 && x.rows[0].length > 1 && head(x) === head(all[0]) && x.comma === all[0].comma);
    const sheets = alike ? [{ name: 'All', comma: all[0].comma, rows: [all[0].rows[0], ...all.flatMap((x) => x.rows.slice(1))] }] : all;
    return { alike, unsaved, tables: all.length, rows: all.reduce((n, x) => n + x.rows.length, 0) - (alike ? all.length : 0), bytes: sheets.length ? s.writeXlsx(sheets) : null };
  },
  async smaller({ file, name, under }) {
    const bytes = await read(file);
    return { was: bytes.length, ...(await pdf.smaller(bytes, name, { under, report, shrink: (p) => ask('shrink', p) })) };
  },
  /** @returns { sheets: [{ name, rows }], by } of a CSV or an Excel file */
  async sheet({ file, to, sheets, listOnly, only }) {
    const s = require('./sheets'), bytes = sheets ? null : await read(file);
    if (to === 'xlsx') {
      const got = sheets ? null : s.readCsv(Buffer.from(bytes));
      const all = sheets || [{ name: require('path').parse(file).name, rows: got.rows, comma: got.by === ';' }];
      return { rows: all.map((x) => x.rows.length), files: [{ name: '', bytes: s.writeXlsx(all) }] };
    }
    const all = (sheets || s.readXlsx(bytes)).filter((x) => x.rows.length && !x.hidden);
    const selected = only ? only.map((i) => all[i]).filter(Boolean) : all;
    return { unsaved: selected.reduce((n, x) => n + (x.unsaved?.length || 0), 0), rows: selected.map((x) => x.rows.length), files: selected.map((x) => ({ name: all.length > 1 ? x.name : '', bytes: listOnly ? undefined : s.writeCsv(x.rows) })) };
  },
  /** What "Work on a PDF" does inside the pages. @param job a name in ../pdf/jobs.js */
  pdf: async ({ job, ...o }) => require('../pdf/jobs').JOBS[job]({ ...o, bytes: o.bytes || (await read(o.file)) }, { ask, report }),
  entries: ({ file }) => require('./unzip').names(file),
  unzip: ({ file, dir, only }) => require('./unzip').unzip(file, dir, { report, only }),
  twins: ({ dirs, only }) => require('./folders').twins(dirs, { report, only }),
  room: ({ dirs, own }) => require('./folders').room(dirs, { report, own }),
};

const buffers = (v, out = []) => {
  if (v instanceof Uint8Array) v.byteOffset === 0 && v.byteLength === v.buffer.byteLength && out.push(v.buffer);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) buffers(x, out);
  return out;
};
parentPort.on('message', async ({ act, args, answer, value, error }) => {
  if (answer) {
    const a = asked.get(answer);
    asked.delete(answer);
    return void (error ? a?.reject(new Error(error)) : a?.resolve(value));
  }
  try {
    const got = await DO[act](args);
    parentPort.postMessage({ value: got }, [...new Set(buffers(got))]);
  } catch (e) {
    parentPort.postMessage({ error: e.message, code: e.code, said: !!e.said });
  }
});
