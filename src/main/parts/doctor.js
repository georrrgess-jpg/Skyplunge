'use strict';
// "Check a spreadsheet": one workbook at a time, read in a thread of its own, never written to. What was found lives as
// long as the page and is kept nowhere.
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { voice, page, ask } = require('../daily/common');
const { legible } = require('../outside');
const { Room, links } = require('../doctor/room');
const { local, bytes, current, save, plainly, kindOf } = require('../doctor/source');
const { example } = require('../doctor/example');
const { checked } = require('../doctor/plain');
const { command } = require('../doctor/voice');

const KINDS = ['xlsx', 'xlsm', 'csv', 'tsv'];
const RULES = { kinds: KINDS, most: 60, wrong: (kind) => (/^xls[bt]?$|^ods$/.test(kind) ? `I can’t read .${kind} files. Save it as .xlsx in Excel first.` : 'Choose an Excel workbook, or a CSV list.') };

module.exports = (ctx) => {
  const { home, talk, settings, agent, parts } = ctx;
  const dialog = () => (ctx.electron || require('electron')).dialog, office = () => parts.office?.inside?.office;
  let source = null, room = null, report = null, work = null, given = null, wish = null, told = new Set(), saved = '', generation = settings.keyGeneration;
  const tell = (text) => talk.emit('local-caption', { kind: 'say', text });
  const progress = (text) => home.tell('doctor', { progress: text });
  function clear() { room?.close(); source = room = report = null; told = new Set(); saved = ''; }
  function stop() { work?.abort(); work = null; }
  function dispose() { stop(); clear(); wish = null; }
  const view = () => ({ file: source && { name: source.name, example: !!source.example, live: !!source.live }, report, cloud: !!settings.key?.(), excel: !!office()?.can('excel'), given: !!given, wish });

  const exclusive = (fn) => async (data, check) => {
    if (work) throw Error('Let me finish this first, or stop it.');
    const task = work = new AbortController();
    const valid = (focus = false) => {
      task.signal.throwIfAborted();
      check(focus);
      if (settings.keyGeneration !== generation) throw Error('Open this page again for the current account.');
    };
    try {
      valid(true);
      const value = await fn(data || {}, valid, task.signal);
      valid();
      return value;
    } catch (err) { throw plainly(err, task.signal.aborted); } finally { if (work === task) work = null; }
  };
  /** Reads a workbook and looks through it. */
  async function open(next, valid, signal) {
    clear();
    progress('Reading the workbook…');
    const data = await bytes(next, signal), own = new Room({ data, kind: next.kind, file: next.name });
    try {
      const targets = await own.ask('open', {}, { signal });
      progress('Looking through the formulas…');
      const states = await links(targets, next.folder, signal), got = await own.ask('examine', { links: states }, { signal });
      valid();
      source = next;
      room = own;
      report = { ...got, file: next.name };
      if (next.file) parts.documents?.used?.({ tool: 'doctor', name: next.name, files: [next.file] });
      return view();
    } catch (e) { own.close(); throw e; }
  }
  const inside = (name) => exclusive((data, valid, signal) => { if (!room || room.over) throw Error('Open the workbook again.'); return room.ask(name, data, { signal }); });

  /** The workbook that is open in Excel, with what is not saved yet. Excel writes a copy into the temp folder; it is gone at once. */
  async function live(valid, signal) {
    const o = office();
    if (!o?.can('excel')) throw Error('I see no open workbook in Excel. Choose the file instead.');
    const now = await o.ask('excel', 'state', {}, { signal }), kind = kindOf(now.name) || 'xlsx';
    if (!KINDS.includes(kind)) throw Error(RULES.wrong(kind));
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bob-sheet-')), file = path.join(dir, `copy.${kind}`);
    try {
      const got = await o.ask('excel', 'copy', { file }, { signal, doc: now.full }), stat = await fs.stat(file);
      if (stat.size > 60 << 20) throw Error('This workbook is larger than 60 MB. That is too much for me at once.');
      const data = await fs.readFile(file);
      valid();
      return { name: /\.\w+$/.test(now.name) ? now.name : `${now.name}.xlsx`, kind, data, live: true, folder: path.isAbsolute(now.folder || '') ? now.folder : '', at: got.at, sheet: got.sheet, stamp: 'live' };
    } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
  }

  /** What was asked for by voice is also answered aloud, in a sentence or two. */
  const aloud = (s) => talk.emit('local-caption', { kind: 'say', text: legible(s), read: true });
  function summary() {
    const n = report.findings.length + report.rest, first = report.findings[0];
    if (!n) return `I looked for ${report.checked.length} kinds of mistakes and found none of them. Whether the typed numbers are right, only you can tell.`;
    return `I found ${n === 1 ? 'one thing' : `${n} things`} to look at. ${n === 1 ? 'It is' : 'First'}: ${first.what}${first.effect ? ` ${first.effect}` : ''}`;
  }

  const visit = page(ctx, 'doctor', {
    view: () => view(),
    stop,
    reset() { dispose(); return view(); },
    given: exclusive(async (_, valid, signal) => { const file = given; given = null; return file ? open(await local(file, RULES, signal), valid, signal) : view(); }),
    sample: exclusive((_, valid, signal) => open(example(), valid, signal)),
    live: exclusive(async (_, valid, signal) => { progress('Taking the sheet from Excel…'); return open(await live(valid, signal), valid, signal); }),
    map: inside('map'), step: inside('step'), accept: inside('accept'), undo: inside('undo'), progress: inside('progress'),
    explain: exclusive(async ({ n, aloud: say }, valid, signal) => { const got = await room.ask('explain', { n }, { signal }); if (say) aloud(got.spoken); return got; }),
    why: exclusive(async ({ n, at, words, aloud: say }, valid, signal) => {
      let place = at ? { n, at } : null;
      if (!place && /^(?:this|that|the) (?:number|value|figure|amount|sum|total|result|cell)$/.test(words || '') && source?.at) place = { n: report.sheets.find((s) => s.name === source.sheet)?.n ?? 0, at: source.at };
      place ||= await room.ask('find', { words }, { signal });
      if (!place) throw Error('I don’t see which number you mean. Click it in the sheet, or tell me the cell, such as B12.');
      const got = await room.ask('why', place, { signal });
      if (say) aloud(got.words);
      return got;
    }),
    wish({ done }) { const w = wish; wish = null; if (done && w && report) aloud(summary()); return w; },
    preview: exclusive(async ({ ids }, valid, signal) => {
      if (!settings.key?.()) throw Error('Add your OpenAI key in Settings to get these sentences.');
      const { items, held } = await room.ask('packet', { ids }, { signal });
      return { items, held };
    }),
    plain: exclusive(async ({ ids }, valid, signal) => {
      const { items, instructions } = await room.ask('packet', { ids }, { signal });
      if (!items.length) throw Error('There is nothing to explain.');
      let cost = 0, answer;
      try { answer = await ask(ctx, instructions, { items }, signal, 1800, (usd) => { cost += usd; }); } catch (e) { signal.throwIfAborted(); if (e instanceof SyntaxError) answer = null; else throw e; }
      const lines = checked(answer, items);
      if (!lines?.length) throw Error('No explanation came back that fits the sheet. What I found myself is still here.');
      return { lines, cost };
    }),
    save: exclusive(async (_, valid, signal) => {
      if (source.file) await current(source, signal);
      const got = await room.ask('save', {}, { signal }), about = path.parse(source.name);
      const { canceled, filePath } = await dialog().showSaveDialog(home.window(), { title: 'Save the changed copy', defaultPath: path.join(source.folder || '', `${about.name} - checked${about.ext}`), filters: [{ name: 'Excel workbook', extensions: [source.kind] }] });
      valid();
      if (canceled || !filePath) return null;
      const target = kindOf(filePath) === source.kind ? filePath : `${filePath}.${source.kind}`, done = await save(source, target, Buffer.from(got.bytes), { signal, check: valid });
      saved = done.file;
      return { name: path.basename(done.file), cells: got.cells, findings: got.findings, left: got.left, title: got.title };
    }),
    show: () => { if (!saved) throw Error('Save the copy first.'); (ctx.electron || require('electron')).shell.showItemInFolder(saved); return true; },
  }, dispose);

  voice(talk, 'doctor', { order: 7.141, brief: 'check, explain or repair a spreadsheet', match(text, info = {}) {
    if (info.practice) return;
    const near = { page: visit.active() && !!report, front: !!office()?.front && office().front() === 'excel' }, intent = command(text, near);
    if (!intent) return;
    return { care: 'certain', run() {
      if (!['typed', 'spoken'].includes(info.direct) || info.wasAsked || agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        tell('Ask me directly when you’re ready to look at the spreadsheet.');
        return true;
      }
      if (visit.active() && report && !near.front) { home.open(); home.tell('doctor', { intent }); return true; }
      if (work) { tell('I’m still busy with the last workbook.'); return true; }
      wish = { ...intent, live: !!office()?.can('excel'), aloud: true };
      if (!wish.live && intent.action !== 'check') tell('Choose the workbook first, then I’ll do that.');
      if (visit.active()) { home.open(); home.tell('doctor', { wish: true }); } else home.open('doctor');
      return true;
    } };
  } });
  function expire() {
    if (visit.active()) home.tell('doctor', { expired: true });
    visit.close();
    generation = settings.keyGeneration;
  }
  talk.on('stopped', stop);
  talk.on('account-changed', expire);
  ctx.onSettings?.(() => { if (generation !== settings.keyGeneration) expire(); });
  return { give(files) { given = files[0]; } };
};
