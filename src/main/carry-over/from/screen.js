'use strict';
// What is on the screen as a source: the words that are selected, a page in the browser or a window with its boxes, a workbook
// that is open in Excel and a document that is open in Word, both with what is not saved yet. It is read from the inside:
// no picture is taken, nothing is pressed or scrolled, and private windows and those with passwords are left alone.
const fs = require('node:fs');
const path = require('node:path');
const { pageTitle } = require('../../guides');
const { offLimits } = require('../../text/selected');
const { isProtected } = require('../../private-view');
const { bare, clear, hashOf, told } = require('../to/common');
const { LIMITS, Trouble } = require('../types');
const { cellText, sheetParts } = require('./tables');
const { tablesIn } = require('../../office/lines');

const BROWSER = /^(?:chrome|msedge|firefox|brave|opera|vivaldi|arc|chromium|iexplore)$/i;
/** Windows that show no paper: what runs commands, holds code, plays music or belongs to Windows and Bob. */
const NOT = /^(?:cmd|powershell|pwsh|windowsterminal|wt|conhost|putty|kitty|code|cursor|devenv|sublime_text|idea64|pycharm64|webstorm64|bob|electron|explorer|searchhost|searchapp|startmenuexperiencehost|shellexperiencehost|taskmgr|spotify|vlc|mstsc|calculatorapp|systemsettings|snippingtool)$/i;
const TALKS = /^(?:signal|telegram|whatsapp(?:\.root)?|discord|slack|teams|ms-teams|threema|viber|messenger|element|skype|wechat|line)$/i, TALKS_PAGE = /\b(?:whatsapp|telegram|messenger|signal|discord|slack)\b/i; // read when they are in front or named, never because they lie behind
const EDIT = 50004, COMBO = 50003, SPIN = 50016, BOXES = new Set([EDIT, COMBO, SPIN]);
const LONGEST = 60, PRIVATE = 'That window is private, so I leave it alone.';
const id = (w) => String(w.id);

module.exports = (ctx) => {
  const { uia, input } = ctx, taken = new Map(); // what was selected, by the id of its Ref: the last few, only in memory
  const office = () => ctx.parts.office?.inside?.office || null;
  const windows = () => (input.listWindows?.() || []).filter((w) => w.title && !w.min && !w.minimized && !w.own && !input.ownWindow?.(w.id));
  const closed = (w) => offLimits(w) || isProtected(w.id);
  const talks = (w) => TALKS.test(w.exe || '') || (/^applicationframehost$/i.test(w.exe || '') || BROWSER.test(w.exe || '') ? TALKS_PAGE.test(pageTitle(w.title)) : false);
  const nameOf = (w) => clear(pageTitle(w.title)).replace(/^\*/, '').slice(0, LONGEST) || w.exe || 'the window';
  const windowOf = (ref) => windows().find((w) => id(w) === String(ref.window)) || null;

  /** Which kind of source a window is: 'book' 'document' 'page' 'window', or '' for none */
  function kindOf(w) {
    if (!w || NOT.test(w.exe || '')) return '';
    if (/^excel$/i.test(w.exe)) return 'book';
    if (/^winword$/i.test(w.exe)) return 'document';
    return BROWSER.test(w.exe || '') ? 'page' : 'window';
  }
  const refOf = (w) => { const kind = kindOf(w); return kind && { id: `${kind}:${id(w)}`, kind, name: ['book', 'document'].includes(kind) ? bare(nameOf(w).replace(/ - (?:Excel|Word)$/i, '')) : nameOf(w), window: w.id }; };

  /** @returns Ref, or null when nothing is selected; throws when it is private and `asked` for */
  async function selection({ signal, asked = false } = {}) {
    const from = ctx.parts.text?.inside?.selected;
    const s = from ? await from.take({ signal }).catch((e) => { if (signal?.aborted) throw e; return null; }) : null;
    signal?.throwIfAborted();
    if (s?.no) { if (!asked) return null; throw new Trouble(s.no === 'password' ? 'That is a box for a password, so I leave it alone.' : PRIVATE, 'no-source'); }
    if (s?.text?.trim()) return hold('selection', 'what you selected', s.text);
    // Excel does not say what is selected to those who ask Windows: it says it itself.
    const w = windows().find((x) => x.front);
    if (!asked || !w || kindOf(w) !== 'book' || !office()?.can?.('excel')) return null;
    const got = await office().ask('excel', 'read', { at: 'selection' }, { hwnd: w.id, signal }).catch((e) => { throw told(e, nameOf(w)); });
    const rows = got.empty ? [] : got.text.split('\n').slice(1).map((l) => l.split('\t').slice(1));
    if (!rows.length) return null;
    return hold('selection', `the selected cells in ${bare(got.name)}`, rows.map((r) => r.join('\t')).join('\n'), { cut: got.more ? 'only the first rows of them' : '' });
  }
  function hold(kind, name, text, more = {}) {
    const ref = { id: `${kind}:${hashOf(text)}`, kind, name, letters: text.trim().length };
    taken.set(ref.id, { text, ...more });
    while (taken.size > 5) taken.delete(taken.keys().next().value);
    return ref;
  }
  async function clipboard({ signal } = {}) {
    const from = ctx.parts.text?.inside?.selected, s = from?.copiedLines ? await from.copiedLines(signal || new AbortController().signal) : null;
    signal?.throwIfAborted();
    if (s?.no) throw new Trouble('What is in the clipboard is marked as private, so I leave it alone.', 'no-source');
    return s?.text?.trim() ? hold('clipboard', 'the clipboard', s.text) : null;
  }

  /** Words with columns as rows: what somebody copies out of a sheet has tabs. */
  function fromText(ref) {
    const got = taken.get(ref.id);
    if (!got) throw new Trouble('That selection is gone. Select it again.', 'no-source');
    const values = got.text.replace(/\r\n?/g, '\n').split('\n').map((l) => l.split('\t').map((c) => c.trim())), tabs = values.filter((r) => r.length > 1).length;
    const parts = tabs > 1 ? sheetParts({ sheet: '', values: values.map((r) => (r.length === 1 && !r[0] ? [] : r)), at: values.map((_, i) => i + 1), tables: tablesIn(values) }) : { tables: [], passages: [{ where: '', text: got.text }] };
    return { kind: 'text', name: ref.name, ...parts, stamp: ref.id, cut: got.cut || '' };
  }

  async function book(ref, { signal }) {
    const w = windowOf(ref), o = office();
    if (!w) throw new Trouble(`“${ref.name}” is not open any more.`, 'closed');
    if (!o?.can?.('excel')) throw new Trouble('I can’t reach Excel on this PC.');
    try {
      const pins = o.pins, had = pins?.get('excel');
      let state, all;
      try {
        // Not the cell that happens to be selected: everything on the sheet that is in front.
        state = await o.ask('excel', 'state', {}, { hwnd: w.id, signal });
        const ask = (what, args) => o.ask('excel', what, args, { doc: state.full, signal });
        const got = await ask('lines', {}), text = await ask('read', {});
        all = { got, text };
      } finally { if (pins) had === undefined ? pins.delete('excel') : pins.set('excel', had); }
      const { got, text } = all, heads = got.heads.map(cellText), named = heads.some(Boolean) && got.rows.length > 0;
      const span = named ? got.at.match(/\d+/g).map(Number) : [], lines = [];
      for (const l of text.empty ? [] : text.text.split('\n').slice(1)) {
        const [n, ...cells] = l.split('\t');
        if (named && +n >= span[0] && +n <= span[1]) continue; // it is in the table already, and would seem to prove itself
        const words = cells.filter((c) => c.trim()).join('\t');
        if (words) lines.push({ where: `${got.sheet}, row ${n}`, text: words });
      }
      const local = state.full && /^(?:[a-z]:[\\/]|\/)/i.test(state.full) ? { file: state.full } : {};
      if (!named && !lines.length) throw new Trouble(`The sheet “${got.sheet}” is empty.`);
      return { kind: 'book', name: ref.name, ...local, passages: lines, tables: named ? [{ where: got.sheet, heads, rows: got.rows.map((r) => ({ where: `${got.sheet}, row ${r.n}`, cells: r.cells.map(cellText) })) }] : [], stamp: hashOf([got.stamp, got.rows, lines]), cut: got.more ? 'only the last 5,000 rows' : !named && text.more ? 'only the first rows of the sheet' : '' };
    } catch (e) {
      throw signal?.aborted ? e : told(e, ref.name);
    }
  }

  /** A document in Word: the file when it is saved, else the words that Word shows. @returns { file } or a Source */
  async function document(ref, { signal }) {
    const w = windowOf(ref), o = office();
    if (!w) throw new Trouble(`“${ref.name}” is not open any more.`, 'closed');
    if (!o?.can?.('word')) return page(ref, { signal });
    const pins = o.pins, had = pins?.get('word');
    try {
      const now = await o.ask('word', 'state', {}, { hwnd: w.id, signal });
      if (now.saved && path.isAbsolute(now.full || '') && fs.existsSync(now.full)) return { file: now.full };
      const got = await o.ask('word', 'read', {}, { doc: now.full || now.name, signal }), text = got.text.replace(/^#{1,9} /gm, '');
      if (!text.trim()) throw new Trouble(`“${ref.name}” is empty.`);
      return { kind: 'document', name: ref.name, passages: [{ where: '', text }], tables: [], stamp: hashOf(text), cut: got.more ? 'only the beginning, as it is very long' : '' };
    } catch (e) {
      throw signal?.aborted ? e : told(e, ref.name, 'Word');
    } finally { if (pins) had === undefined ? pins.delete('word') : pins.set('word', had); }
  }

  /** The words of a page or a window, and its boxes that have something in them. */
  async function page(ref, { signal }) {
    const w = windowOf(ref);
    if (!w) throw new Trouble(`“${ref.name}” is not open any more.`, 'closed');
    if (closed(w)) throw new Trouble(PRIVATE, 'no-source');
    const browser = BROWSER.test(w.exe || '');
    if (browser && (await Promise.resolve(uia.address?.(w.id, input.windowInfo?.(w.id))).catch(() => null))?.hidden === true) throw new Trouble(PRIVATE, 'no-source');
    const [words, outline] = await Promise.all([Promise.resolve(uia.text?.(w.id, { page: browser })).catch(() => ''), Promise.resolve(uia.outline?.(w.id, { max: 300, patience: 4000, words: true })).catch(() => null)]);
    signal?.throwIfAborted();
    // Another tab came to the front while it was read, or it was closed.
    const now = windowOf(ref);
    if (!now || clear(pageTitle(now.title)).replace(/^\*/, '') !== clear(pageTitle(w.title)).replace(/^\*/, '')) throw new Trouble(`“${ref.name}” has changed while I read it. Try it once more.`, 'changed');
    if (closed(now)) throw new Trouble(PRIVATE, 'no-source');
    const fields = [], seen = new Set();
    for (const i of outline?.items || []) {
      if (!BOXES.has(i.type) || i.frame || i.password || !clear(i.value) || !clear(i.name || i.rowLabel)) continue;
      const label = clear(i.name || i.rowLabel).replace(/\s*[*:]+$/, '').slice(0, 80), value = clear(i.value).slice(0, 400), key = `${label}|${value}`;
      if (label === value || seen.has(key) || /^(?:search|find|suchen?|address and search bar|adress- und suchleiste)/i.test(label)) continue;
      seen.add(key);
      fields.push({ label, value, where: `the box “${label.slice(0, 40)}”` });
    }
    // What a program does not tell as a text, it may still tell piece by piece.
    const text = String(words || '').trim() || [...(outline?.headings || []), ...(outline?.notes || [])].sort((a, b) => a.y - b.y || a.x - b.x).map((n) => clear(n.name)).filter(Boolean).join('\n');
    if (!text && !fields.length) throw new Trouble(`“${ref.name}” doesn’t tell me what is in it. Select the text there, or save it as a file, then I can read it.`);
    return { kind: ref.kind === 'page' ? 'page' : 'window', name: ref.name, passages: text ? [{ where: '', text: text.slice(0, LIMITS.letters) }] : [], tables: [], fields: fields.slice(0, LIMITS.fields * 2), stamp: hashOf([text, fields]), cut: text.length > LIMITS.letters ? 'only the beginning, as it is very long' : '' };
  }

  async function read(ref, { signal } = {}) {
    const got = ['selection', 'clipboard'].includes(ref.kind) ? fromText(ref) : ref.kind === 'book' ? await book(ref, { signal }) : ref.kind === 'document' ? await document(ref, { signal }) : await page(ref, { signal });
    signal?.throwIfAborted();
    if (got.file && !got.passages) return got;
    return { id: hashOf([ref.id, got.stamp]), what: '', tables: [], passages: [], fields: [], unsure: [], scanned: false, held: 0, cut: '', ...got, ref: ref.id };
  }
  /** Still the same as it was read. What was selected or copied cannot change any more. */
  async function fresh(source, ref) {
    if (source.kind === 'text') return true;
    const now = await read(ref).catch(() => null);
    return !!now && now.stamp === source.stamp;
  }
  return { windows, kindOf, refOf, closed, talks, nameOf, selection, clipboard, read, fresh };
};
