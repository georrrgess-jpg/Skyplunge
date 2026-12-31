'use strict';
// A Word document with blanks: ‹receiver›, {{receiver}}, [Receiver], «Receiver» or "Receiver: ______". They are filled in
// a copy beside it, and the document itself stays as it is, also when it is open.
const fs = require('node:fs');
const path = require('node:path');
const { gapsIn } = require('../../templates/gaps');
const Office = require('../../templates/office');
const hands = require('../../undo/hands');
const { infoOf, typeOf } = require('../match');
const { formOf } = require('../shape');
const { fold } = require('../labels');
const { LIMITS, Trouble } = require('../types');
const { away, bare, clear, hashOf, noted, pick, struck, told, undoOf, wordsOf } = require('./common');
const { whose } = require('./form');

const DOC = /\.(?:docx|dotx)$/i, APP = / +[-–] +(?:Microsoft )?Word(?: .*)?$/i;
const OTHER = /\{\{\s*([^{}\n]{1,60}?)\s*\}\}|<<\s*([^<>\n]{1,60}?)\s*>>|«\s*([^«»\n]{1,60}?)\s*»|\[(?!\s*[xX✓✗]?\s*\])\s*(\p{L}[^[\]\n]{1,50}?)\s*\]|(_{3,}|\.{6,}|…{3,})/gu;
const NOTE = /^(?:\d+|sic|\.{3}|see .*|fig(?:ure)?\b.*|source:?.*)$/i; // what else stands in square brackets

/** Every blank of a text: [{ from, to, label, kind, as }] */
function blanksIn(text) {
  const out = gapsIn(text).map((g) => ({ from: g.from, to: g.to, label: g.name, kind: g.kind, as: g.as, choices: g.options })), taken = (i) => out.some((g) => i >= g.from && i < g.to);
  for (const m of text.matchAll(OTHER)) {
    if (taken(m.index)) continue;
    let label = clear(m[1] || m[2] || m[3] || m[4] || '');
    if (m[5]) {
      // What a line is for stands before it, or under it where people sign.
      const start = text.lastIndexOf('\n', m.index - 1) + 1, before = text.slice(start, m.index).split(/[_…]{3,}|\t|\v|\.{6,}| {3,}/).pop();
      label = clear(before).replace(/\s*[:：]?\s*(?:[€$£]|EUR|USD)?\s*$/, '');
      if (!label) label = clear(text.slice(text.indexOf('\n', m.index) + 1).split('\n')[0]).slice(0, 40).replace(/^(?!.*(?:sign|unterschrift|date|datum)).*$/i, '');
      label = label.split(/[.;,] /).pop();
    } else if (NOTE.test(label)) continue;
    label = label.replace(/^(?:insert|enter|your|the) /i, '').replace(/[_]+/g, ' ');
    if (label && label.length <= 60) out.push({ from: m.index, to: m.index + m[0].length, label, kind: '', as: '', choices: [] });
  }
  return out.sort((a, b) => a.from - b.from);
}

module.exports = (ctx) => {
  const office = () => ctx.parts.office?.inside.office || null, files = () => ctx.files || ctx.agent?.files, open = new Map();
  const nameOf = (title) => clear(title.replace(APP, '').replace(/^\*/, '').replace(/(?: *\[[^\]]*\]| +-+ +(?:Read-Only|Protected View|Compatibility Mode|Saved.*|AutoRecovered.*|Last Modified.*|Repaired))+$/i, ''));
  const refOf = (file) => ({ id: `document:${file.toLowerCase()}`, kind: 'document', name: bare(file), file });

  async function find(wish, { signal } = {}) {
    const said = wish.to?.name || '', o = office();
    if (path.isAbsolute(said) && DOC.test(said)) return fs.existsSync(said) ? [refOf(said)] : [];
    if (o?.can('word')) {
      const all = o.windows('word').map((w) => ({ w, name: nameOf(w.title) })), mine = said ? pick(all, said, (x) => x.name) : all.slice(0, 1), out = [];
      for (const x of mine.slice(0, 5)) {
        const now = await o.ask('word', 'state', {}, { doc: x.name, signal }).catch((e) => { throw told(e, x.name, 'Word'); });
        if (!now.folder || /^https?:/i.test(now.full)) throw new Trouble(`Save “${now.name}” on this PC first, then I fill in a copy of it.`);
        if (now.saved === false) throw new Trouble(`“${now.name}” has changes that aren’t saved yet. Save it first, then I fill in a copy of it.`);
        out.push(refOf(now.full));
      }
      if (out.length) return out;
    }
    const words = wordsOf(said).join(' ');
    if (!words) return [];
    const got = ((await files().find(words)) || []).map((x) => x.file).filter((f) => DOC.test(f) && !path.basename(f).startsWith('~') && !/ \(filled\)(?: \(\d+\))?\.\w+$/i.test(f));
    return pick(got, said, bare).slice(0, 5).map(refOf);
  }

  async function read(ref) {
    const s = await fs.promises.stat(ref.file).catch(() => null);
    if (!s?.isFile()) throw new Trouble(`I don’t find “${ref.name}” there any more.`, 'no-target');
    if (away(s)) throw new Trouble(`“${ref.name}” is only in OneDrive. Open it once, then I can fill it in.`);
    if (!DOC.test(ref.file)) throw new Trouble('I can fill in Word files that end with .docx.');
    try {
      const bytes = await fs.promises.readFile(ref.file);
      return { bytes, text: Office.textOf(bytes, path.basename(ref.file).replace(/\.dotx$/i, '.docx')).text, stamp: hashOf(bytes.toString('latin1')) };
    } catch (e) {
      if (hands.HELD?.has?.(e.code)) throw new Trouble(`“${ref.name}” is open in another program. Close it there first.`, 'open-elsewhere');
      throw new Trouble(/[.!?]$/.test(e.message) ? e.message : `I can’t read “${ref.name}”.`);
    }
  }
  const key = (label) => `b${hashOf(fold(label)).slice(0, 8)}`;
  async function target(ref) {
    const { text, stamp } = await read(ref), blanks = blanksIn(text), fields = [];
    for (const b of blanks) {
      if (fields.some((f) => f.key === key(b.label))) continue;
      const { yours, doubt } = whose(b.label), type = b.kind === 'date' ? 'date' : b.kind === 'amount' ? 'amount' : b.kind === 'person' ? 'name' : infoOf(b.label).type;
      const f = typeOf({ key: key(b.label), label: b.label.charAt(0).toUpperCase() + b.label.slice(1), type: type || '', yours, choices: b.choices || [] }, []);
      fields.push({ ...f, choices: b.choices || [], form: { ...f.form, ...formOf([b.as].filter(Boolean), f.type) }, ...(doubt && { doubt }) });
    }
    if (!fields.length) throw new Trouble(`I see no blanks in “${ref.name}”. They look like [Name] or Name: ____.`, 'no-target');
    open.set(ref.id, { ref, made: [] });
    return { id: ref.id, kind: 'document', name: ref.name, place: '', key: `document|${ref.name.toLowerCase()}|${hashOf(fields.map((f) => f.key)).slice(0, 10)}`, many: false, fields: fields.slice(0, LIMITS.fields), known: [], stamp, note: 'I fill in a copy. The original stays as it is.' };
  }

  async function write(t, rows, { signal } = {}) {
    const it = open.get(t.id), ref = it?.ref || { id: t.id, name: t.name, file: '' }, { bytes, text, stamp } = await read(ref), out = [];
    if (stamp !== t.stamp) throw new Trouble(`“${t.name}” has changed in the meantime.`, 'changed');
    const blanks = blanksIn(text), name = `${bare(ref.file)}.docx`;
    for (const r of rows) {
      signal?.throwIfAborted();
      // Each blank gets a name of its own first, and those without a value get their old words back.
      const put = new Map(r.cells.map((c) => [c.key, c.put])), settled = {};
      const spans = blanks.map((b, i) => { settled[`x${i}`] = { text: put.get(key(b.label)) || text.slice(b.from, b.to) }; return { from: b.from, to: b.to, words: `‹x${i}›` }; });
      const made = Office.fill(Office.make(bytes, name, spans), name, settled).bytes;
      const place = async (dir) => { const to = await hands.free(path.join(dir, `${bare(ref.file)} (filled).docx`)); await fs.promises.writeFile(to, made, { flag: 'wx' }); return to; };
      const to = await place(path.dirname(ref.file)).catch((e) => { if (!['EACCES', 'EPERM', 'EROFS'].includes(e.code) || !ctx.app) throw e; return place(ctx.app.getPath('documents')); });
      const step = { op: 'made', how: 'new', to, time: Date.now(), stamp: await hands.stamp(to) };
      noted(ctx, step);
      it?.made.push({ row: r.id, to, step });
      let want = text;
      for (const [i, b] of [...blanks.entries()].reverse()) want = want.slice(0, b.from) + settled[`x${i}`].text + want.slice(b.to);
      const now = Office.textOf(await fs.promises.readFile(to), name).text, wrong = now === want ? [] : r.cells.filter((c) => !now.includes(c.put)).map((c) => ({ key: c.key, wanted: c.put, found: '' }));
      out.push({ id: r.id, at: path.basename(to), ok: !wrong.length, wrong });
    }
    return { rows: out, by: 'file', said: out.length === 1 ? `It is called “${bare(out[0].at)}”.` : '' };
  }
  async function takeOut(t, rows) {
    const it = open.get(t.id);
    for (const m of (it?.made || []).filter((x) => rows.some((r) => r.id === x.row))) {
      if (hands.unchanged(await hands.stamp(m.to).catch(() => null), m.step.stamp)) await fs.promises.unlink(m.to);
      if (undoOf(ctx)) struck(ctx, (s) => s === m.step);
      it.made = it.made.filter((x) => x !== m);
    }
  }
  const has = async () => new Set();
  const show = async (t, at) => { const it = open.get(t.id), file = it?.made.find((m) => path.basename(m.to) === at)?.to || it?.made.at(-1)?.to || it?.ref.file; if (file) await files().open(file); };
  return { find, open: target, write, has, takeOut, show };
};
module.exports.blanksIn = blanksIn;
