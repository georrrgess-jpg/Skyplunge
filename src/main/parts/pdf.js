'use strict';
// "Work on a PDF": sign, black out, fill in, change words, put pages in order and more, on a copy that is kept in memory until
// they save it. The work itself is in ../pdf and runs beside Bob (../toolkit/worker.js). The page only gets pictures of the
// pages and what it has to show; the file, its password and the places that go stay here.
const path = require('node:path');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { record, page, voice } = require('../daily/common');
const { assertLocalPath, safeStat, safeParent, UnsafeFile } = require('../evidence/local');
const { forget: clean } = require('../safe-file');
const { saveNew } = require('../save-once');
const { command } = require('../pdf/voice');
const { wanted, KINDS } = require('../pdf/seek');
const { DAY } = require('../pdf/pen');
const { NEUTRAL, UNREAD, placeAndDate } = require('../pdf/fake');
const { meant } = require('../toolkit/found');

const LARGEST = 250e6, DEEP = 20, HEAVY = 600e6; // steps back, and what they may weigh together
const LETTERS = ['docx', 'doc', 'docm', 'rtf', 'odt'];
const OPENS = new RegExp(`\\.(?:pdf|${LETTERS.join('|')})$`, 'i');
const no = (message, code) => Object.assign(Error(message), { code });

module.exports = (ctx) => {
  const { home, talk, agent, app } = ctx, dialog = () => (ctx.electron || require('electron')).dialog;
  const tools = () => ctx.parts.toolkit.inside, vault = record(ctx, 'signature'), kept = path.join(app.getPath('userData'), 'signature-private.json');
  let open = null, work = null, given = null, count = 0;

  const run = (job, args, { signal, bytes, password = open?.password } = {}) => tools().bench('pdf', { job, name: open?.name || 'that PDF', bytes: bytes || now().bytes, password, ...args }, { signal, report: (at, of) => of > 3 && home.tell('pdf', { progress: `${Math.round((at / of) * 100)} percent` }) });
  const now = () => { if (!open) throw no('Open a PDF first.'); return open.steps.at(-1); };

  // --- what they know: a signature and "About me" -----------------------------------------------------------------
  const safe = () => { try { return (ctx.electron || require('electron')).safeStorage.isEncryptionAvailable(); } catch { return false; } };
  function mine() { try { const s = vault.read(); return s?.png ? s : null; } catch { return null; } }
  function forget() {
    vault.list().forEach((x) => vault.drop(x.id));
    clean(kept);
    fs.rmSync(kept, { force: true });
  }
  const seen = () => { const s = mine(); return { has: !!s, available: safe(), ...(s && { src: 'data:image/png;base64,' + s.png, ratio: s.w / s.h, at: s.at }) }; };
  const known = () => { try { return ctx.parts.paperwork?.known() || {}; } catch { return {}; } };
  const called = (k = known()) => k.fullName || [k.firstName, k.lastName].filter(Boolean).join(' ');

  // --- the pictures of its pages ------------------------------------------------------------------------------------
  const lying = new Map(); // step -> the key under which the hidden page has it
  async function lay(step) {
    const { darkroom, bench } = tools(), key = `work-${open.id}-${step.id}`;
    if (!lying.has(step.id)) {
      const bytes = open.password ? (await bench('pdf', { job: 'bare', name: open.name, bytes: step.bytes, password: open.password })).bytes : step.bytes;
      lying.set(step.id, darkroom.pdfopen({ key, bytes }));
      // Two at a time are enough: how it was and how it is.
      for (const old of [...lying.keys()].filter((k) => k !== step.id && k !== open?.steps[0]?.id).slice(0, -1)) shut(old);
    }
    try { await lying.get(step.id); } catch (e) { lying.delete(step.id); throw e; }
    return key;
  }
  function shut(id) { lying.delete(id); tools().darkroom.pdfclose({ key: `work-${open?.id}-${id}` }).catch(() => {}); }
  async function picture({ step, page: n, width = 900 }, s = open?.steps.find((x) => x.id === step)) {
    const size = s?.pages[n - 1];
    if (!size) throw no('That page is gone.');
    const wide = Math.max(60, Math.min(2200, Number(width) || 900)), draw = async () => tools().darkroom.pdfpage({ key: await lay(s), page: n, dpi: (wide / size.w) * 72, most: 3200, to: 'jpg', quality: wide < 300 ? 0.75 : 0.88 });
    let got;
    // The hidden page goes home after a while, and what was open there is gone with it.
    try { got = await draw(); } catch { lying.delete(s.id); got = await draw(); }
    return { src: 'data:image/jpeg;base64,' + Buffer.from(got.bytes).toString('base64'), w: got.w, h: got.h };
  }

  // --- one PDF and what was done to it --------------------------------------------------------------------------------
  function stop() { work?.abort(); work = null; }
  function put() {
    if (open) for (const id of [...lying.keys()]) shut(id);
    open = null;
  }
  function view(more = {}) {
    if (!open) return { open: false, given: !!given, signature: seen(), ...more };
    const s = open.steps.at(-1), first = open.steps[0];
    return { open: true, name: open.name, example: !open.file, step: s.id, first: first.id, done: open.steps.slice(1).map((x) => x.label), pages: s.pages, map: s.map, before: first.pages, size: s.bytes.length, was: first.bytes.length,
      hidden: s.about.hidden, sealed: first.about.sealed, proof: open.no || first.about.proof, scans: s.about.scans, fields: s.about.fields, secured: s.about.locked, forbidden: first.about.forbidden,
      signature: seen(), me: { name: called(), place: known().city || '', date: DAY(new Date()) }, kinds: Object.entries(KINDS).map(([id, k]) => [id, k.many]), ...more };
  }
  /** What a job has made is the copy from now on. @param map where each page came from, when they were moved */
  async function step(bytes, label, { signal, map } = {}) {
    bytes = new Uint8Array(bytes);
    const about = await run('about', {}, { signal, bytes }), before = now(), old = before.map;
    signal?.throwIfAborted();
    open.steps.push({ id: ++count, bytes, label, about, pages: about.pages, map: map ? map.map((n) => old[n - 1]) : old.length === about.pages.length ? old : about.pages.map((_, i) => i + 1) });
    // The oldest steps go first when it gets too much. How it was at the beginning always stays.
    while (open.steps.length > 3 && (open.steps.length > DEEP || open.steps.reduce((n, x) => n + x.bytes.length, 0) > HEAVY)) open.steps.splice(1, 1);
    Object.assign(open, { places: null, spots: null, sizes: null, picks: null });
  }
  async function load(file, bytes, name, password, signal) {
    const about = await run('about', { name }, { signal, bytes, password });
    signal?.throwIfAborted();
    put();
    open = { id: randomUUID(), file, name, password: password || '', saved: null, steps: [{ id: ++count, bytes, label: '', about, pages: about.pages, map: about.pages.map((_, i) => i + 1) }] };
    if (file) ctx.parts.documents?.used?.({ tool: 'pdf', name, files: [file] });
    return view({ fresh: true });
  }
  /** Reads a file; one with a password stays outside until they have typed it. */
  async function take(file, signal) {
    assertLocalPath(file);
    let name = path.basename(file), bytes, kind = path.extname(file).slice(1).toLowerCase();
    if (kind !== 'pdf' && !LETTERS.includes(kind)) throw no('I work on PDFs here, and on Word documents, which I turn into a PDF first.');
    const at = await safeStat(file, signal);
    if (at.size > LARGEST) throw no('That file is too large for me. Up to 250 MB work.');
    if (kind === 'pdf') bytes = new Uint8Array(await fs.promises.readFile(file, { signal }));
    else {
      const [got] = await (ctx.toolkit?.letters || require('../toolkit/letters').asPdf)([file]);
      if (got instanceof Error) throw no(`I can’t turn “${name}” into a PDF: ${got.message}.`);
      (bytes = new Uint8Array(got)), (name = `${path.parse(file).name}.pdf`);
    }
    return enter(file, bytes, name, '', signal);
  }
  let waiting = null; // { file, bytes, name } until its password is typed
  async function enter(file, bytes, name, password, signal) {
    try {
      waiting = null;
      return await load(file, bytes, name, password, signal);
    } catch (e) {
      if (e.code !== 'locked') throw e;
      waiting = { file, bytes, name };
      return { locked: true, name, wrong: !!password };
    }
  }

  // --- what the page can ask for ----------------------------------------------------------------------------------------
  const plain = (e) => (e instanceof TypeError || e instanceof RangeError || e instanceof ReferenceError ? 'That didn’t work. Your file is as it was.' : e?.said || e instanceof UnsafeFile ? e.message : e?.code && /^E[A-Z]+$/.test(e.code) ? 'I can’t open that file. Close it in other programs, or choose a copy on this PC.' : e?.message || 'That didn’t work.');
  const tidy = (s) => (/[.!?…”]$/.test(s) ? s : s + '.');
  /** One thing at a time, and Stop ends it. */
  const one = (fn) => async (data, check) => {
    if (work) throw no('Let me finish this first, or stop it.');
    const task = (work = new AbortController());
    try {
      check();
      const got = await fn(data || {}, task.signal, check);
      check();
      return got;
    } catch (e) {
      if (task.signal.aborted) throw no('Stopped. Your file is as it was.');
      throw Object.assign(no(tidy(plain(e))), { code: e.code });
    } finally { if (work === task) work = null; }
  };
  /** Something that ends in a new step. @param fn returns { bytes, label, map, more } */
  const change = (fn) => one(async (data, signal, check) => {
    now();
    const got = await fn(data, signal, check);
    if (!got) return view();
    await step(got.bytes, got.label, { signal, map: got.map });
    return view(got.more);
  });
  /** Why nothing of their own may be written on it, or ''. It is found out once, from the file as it came, and counts for every copy of it. */
  const first = () => open.no || open.steps[0].about.proof || '';
  const standing = async (signal) => (open.no ??= (await run('standing', { ...(open.steps[0].about.proof && { no: open.steps[0].about.proof }) }, { signal, bytes: open.steps[0].bytes })).no);
  const number = (v, least, most) => Math.max(least, Math.min(most, Number(v) || 0));
  const place = (r, pages) => { const p = Math.trunc(Number(r.page)), s = pages[p - 1]; if (!s) throw no('That page is gone.'); return { page: p, x: number(r.x, 0, s.w), y: number(r.y, 0, s.h), w: number(r.w, 1, s.w), h: number(r.h, 1, s.h) }; };
  const words = (v, most = 300) => String(v ?? '').slice(0, most);

  const visit = page(ctx, 'pdf', {
    view: () => view(),
    stop,
    given: one(async (_, signal) => {
      const g = given;
      given = null;
      if (!g) return view();
      const got = g.file ? await take(g.file, signal) : view();
      if (got.locked) waiting.wish = g.wish;
      return { ...got, wish: g.wish };
    }),
    choose: one(async (_, signal, check) => {
      const { canceled, filePaths } = await dialog().showOpenDialog(home.window(), { title: 'Choose a PDF', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'PDF and Word documents', extensions: ['pdf', ...LETTERS] }] });
      check();
      if (canceled || !filePaths?.length) return null;
      return take(filePaths[0], signal);
    }),
    unlock: one(async ({ password }, signal) => {
      if (!waiting) throw no('Open the PDF again.');
      const w = waiting, got = await enter(w.file, w.bytes, w.name, words(password, 200), signal);
      if (got.locked) waiting.wish = w.wish;
      return { ...got, wish: w.wish };
    }),
    sample: one(async (_, signal) => load(null, new Uint8Array(await require('../pdf/example').example()), 'Garden lease (example).pdf', '', signal)),
    close() { stop(); put(); waiting = null; return view(); },
    picture: (d) => picture(d || {}),
    undo: one(() => { if (open?.steps.length > 1) { const s = open.steps.pop(); if (lying.has(s.id)) shut(s.id); Object.assign(open, { places: null, spots: null, sizes: null, picks: null }); } return view(); }),

    // the signature
    keep: one(({ strokes }) => {
      if (!Array.isArray(strokes) || strokes.length > 300) throw no('Draw your signature first.');
      return store(require('../pdf/ink').drawn(strokes.map((s) => (Array.isArray(s) ? s.filter(Array.isArray) : []))));
    }),
    photo: one(async (_, signal, check) => {
      const { canceled, filePaths } = await dialog().showOpenDialog(home.window(), { title: 'Choose a photo of your signature', properties: ['openFile', 'dontAddToRecent'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'heic'] }] });
      check();
      if (canceled || !filePaths?.length) return null;
      assertLocalPath(filePaths[0]);
      const at = await safeStat(filePaths[0], signal);
      if (at.size > 60e6) throw no('That picture is too large for me.');
      const { bytes } = await tools().darkroom.picture({ bytes: new Uint8Array(await fs.promises.readFile(filePaths[0], { signal })), to: 'png', most: 1600 }), pic = require('../ocr/pixels').decode(bytes);
      if (!pic) throw no('I can’t read that picture. Try a PNG or a JPG.');
      const got = require('../pdf/ink').lift(pic);
      photo = got;
      return { src: 'data:image/png;base64,' + got.bytes.toString('base64'), w: got.w, h: got.h };
    }),
    keepphoto: one(() => { if (!photo) throw no('Choose the photo again.'); return store(photo); }),
    forget: one(() => { forget(); return seen(); }),
    where: one(async (_, signal) => {
      const s = mine();
      return run('where', { signer: called(), ratio: s ? s.w / s.h : 3 }, { signal });
    }),
    sign: one(async ({ items }, signal, check) => {
      const s = mine(), { pages } = now();
      if (!s) throw no('Draw your signature first.');
      const list = (Array.isArray(items) ? items : []).slice(0, 40).map((it) => (it.kind === 'text' ? { kind: 'text', ...place(it, pages), text: words(it.text, 120), size: number(it.size, 5, 40) } : { kind: 'signature', ...place(it, pages) })), where = [...new Set(list.filter((i) => i.kind === 'signature').map((i) => i.page))];
      if (!where.length) throw no('Put your signature somewhere first.');
      if (list.some((i) => i.kind === 'text' && !placeAndDate(i.text)) && (await standing(signal))) throw no('It looks like a paper that proves something, or I can’t read it, so I only put a place and a date beside your signature.');
      if (agent.running || agent.approval) throw no('Let me finish the other question first, then sign.');
      // Theirs, and only for this one document. Whatever else may be allowed without asking, this is not.
      agent.halted = false;
      const { yes } = await agent.askApproval(`Put your signature on “${open.name}”, page ${where.join(' and ')}?${open.steps[0].about.sealed ? ' It has a digital signature, which will not count in this copy any more.' : ''}`, { local: true });
      signal.throwIfAborted();
      check();
      if (!yes) return view({ refused: true });
      const got = await run('sign', { image: new Uint8Array(Buffer.from(s.png, 'base64')), items: list, no: '' }, { signal });
      await step(got.bytes, 'signed', { signal });
      return view();
    }),

    // black out
    find: one(async ({ said }, signal) => {
      const about = known(), text = words(said);
      if (!wanted(text).length) throw no('Tell me what should go, for example “my address and all account numbers”.');
      const got = await run('find', { said: text, known: about }, { signal });
      open.places = new Map(got.places.map((p) => [p.id, p]));
      return { places: got.places.map(({ id, page: n, kind, text: t, where, seen: at }) => ({ id, page: n, kind, text: t, where, seen: at })), missing: got.missing, unread: got.unread, nothing: !!got.nothing };
    }),
    erase: change(async ({ ids = [], drawn = [] }, signal) => {
      const { pages } = now(), places = ids.map((id) => open.places?.get(id)).filter(Boolean), own = drawn.slice(0, 200).map((r) => place(r, pages));
      if (places.length !== ids.length) throw no('Look for the places again first.');
      // What they left without a tick may stay, so the same words are allowed to be found there afterwards.
      const flat = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), stay = [...(open.places?.values() || [])].filter((p) => !places.includes(p)).flatMap((p) => p.texts).map(flat);
      const got = await run('erase', { places: places.map((p) => ({ page: p.page, rects: p.rects, texts: p.texts })), drawn: own, told: [...new Set(places.flatMap((p) => p.texts))].filter((s) => !stay.some((x) => x.includes(flat(s)))) }, { signal });
      return { bytes: got.bytes, label: 'blacked out', more: { erased: { places: places.length + own.length, letters: got.letters, pictures: got.pictures, others: got.others, words: got.words, same: got.same, blind: got.blind } } };
    }),
    clean: change(async (_, signal) => ({ ...(await run('clean', {}, { signal })), label: 'hidden details out' })),

    // fill in
    blanks: one(async (_, signal) => {
      const got = await run('blanks', {}, { signal }), about = known(), { labels } = require('../paperwork/labels'), full = called(about);
      open.blanks = new Map(got.fields.map((f) => [f.id, f]));
      const guess = (l) => { const t = l.toLowerCase().replace(/[^a-z ]+/g, ' ').trim(); if (/^(?:your |full |first and last )?name$|^name (?:and|of) /.test(t)) return full; if (/^(?:street|address|street address|home address)$/.test(t)) return [about.street, about.unit].filter(Boolean).join(', '); if (/^date$/.test(t)) return ''; const k = Object.keys(labels).find((key) => labels[key].toLowerCase() === t || key.toLowerCase() === t.replace(/ /g, '')); return (k && about[k]) || ''; };
      return { ...got, fields: got.fields.map((f) => ({ ...f, idea: f.kind === 'text' && !f.value ? guess(f.label || '') : '' })) };
    }),
    fill: change(async ({ answers = [], free = [] }, signal) => {
      const { pages } = now(), real = [], print = [];
      for (const { id, value } of answers.slice(0, 1000)) {
        const f = open.blanks?.get(id);
        if (!f) throw no('Look at the form again first.');
        if (f.printed) { if (value) print.push({ page: f.page, x: f.x, y: f.y, w: f.w, h: f.h, how: f.how, label: f.label, side: f.side, text: value === true ? '' : words(value) }); } else real.push({ id, value: typeof value === 'boolean' ? value : words(value, 5000) });
      }
      for (const f of free.slice(0, 100)) print.push({ ...place(f, pages), how: 'free', text: words(f.text), size: number(f.size, 5, 40) });
      if (!real.length && !print.length) throw no('Type an answer first.');
      return { ...(await run('fill', { answers: real, printed: print, ...(print.some((p) => p.how === 'free') && { no: await standing(signal) }) }, { signal })), label: 'filled in' };
    }),

    // change words
    spots: one(async ({ from }, signal) => {
      const text = words(from).trim(), kind = { date: 'date', dates: 'date', amount: 'amount', price: 'amount', total: 'amount', sum: 'amount' }[text.toLowerCase().replace(/^(?:the|this|that|a) /, '')];
      if (kind) {
        const got = await run('find', { said: `all ${KINDS[kind].many}` }, { signal });
        return { choose: [...new Set(got.places.map((p) => p.text))].slice(0, 40), spots: [] };
      }
      const { spots } = await run('spots', { from: text, no: first() }, { signal });
      return { spots };
    }),
    change: change(async ({ from, to, only }, signal) => {
      const got = await run('change', { from: words(from), to: words(to), only: Array.isArray(only) ? only.map(Number) : null, no: first() }, { signal });
      return { bytes: got.bytes, label: 'changed', more: { changed: got.places } };
    }),

    // pages, numbers and a stamp
    arrange: change(async ({ list }, signal) => {
      const { pages } = now(), order = (Array.isArray(list) ? list : []).slice(0, 5000).map((l) => ({ page: Math.trunc(Number(l.page)), turn: (((Number(l.turn) || 0) % 360) + 360) % 360 }));
      if (!order.length || order.some((l) => !pages[l.page - 1])) throw no('At least one page has to stay.');
      return { ...(await run('arrange', { list: order }, { signal })), label: 'pages in order', map: order.map((l) => l.page) };
    }),
    numbers: change(async ({ form, at, skip, from }, signal) => ({ ...(await run('numbers', { form: ['n', 'page n', 'n of m', 'page n of m'].includes(form) ? form : 'n', at: words(at, 20) || 'bottom center', skip: !!skip, from: Math.trunc(number(from ?? 1, 0, 99999)) }, { signal })), label: 'numbered' })),
    stamp: change(async ({ text, at, color, date, first }, signal) => {
      const t = words(text, 40).trim();
      if (!t) throw no('Tell me what the stamp should say.');
      const own = NEUTRAL.test(t) ? '' : await standing(signal);
      if (own) throw no(own === UNREAD ? own : 'It looks like a paper that proves something. On those I only stamp words like Copy, Draft or Confidential, so that nobody takes it for something else.');
      return { ...(await run('stamp', { text: t, at: words(at, 20) || 'top right', color: ['red', 'blue', 'green', 'gray', 'black'].includes(color) ? color : 'red', date: date ? DAY(new Date()) : '', first: !!first, no: own }, { signal })), label: 'stamped' };
    }),

    // scans, Word and the size
    straighten: change(async (_, signal) => {
      const got = await run('straighten', {}, { signal }), many = new Set([...got.tilts, ...got.turns].map((t) => t.page)).size;
      if (!got.bytes) throw no('The scanned pages are straight already.');
      return { bytes: got.bytes, label: 'straight', more: { straight: many, touched: [...got.tilts, ...got.turns].map((t) => t.page) } };
    }),
    searchable: change(async (_, signal) => {
      const got = await run('searchable', {}, { signal });
      if (!got.bytes) throw no('I found no words on the scanned pages.');
      return { bytes: got.bytes, label: 'searchable', more: { words: got.words } };
    }),
    word: one(async (_, signal, check) => {
      const got = await run('word', {}, { signal });
      const file = await ask('Save the Word document', `${path.parse(open.name).name}.docx`, 'Word document', 'docx', check);
      if (!file) return null;
      const saved = await write(file, got.bytes, signal, check);
      return { name: path.basename(saved.file), tables: got.tables, scans: got.scans.length };
    }),
    sizes: one(async (_, signal) => {
      const got = await run('sizes', {}, { signal });
      open.sizes = got.levels.map((b) => new Uint8Array(b));
      return { was: got.was, sizes: got.levels.map((b) => b.length), pictures: got.pictures };
    }),
    /** How a page looks in one of the sizes, before they choose it. */
    looks: async ({ i, page: n, width } = {}) => {
      const bytes = open?.sizes?.[i];
      if (!bytes) throw no('Compare the sizes again.');
      return picture({ page: n, width }, { id: `size${now().id}-${i}`, bytes, pages: now().pages });
    },
    size: change(({ i }) => {
      const bytes = open.sizes?.[i];
      if (!bytes) throw no('Compare the sizes again.');
      return { bytes, label: 'smaller' };
    }),

    save: one(async (_, signal, check) => {
      const s = now(), labels = [...new Set(open.steps.slice(1).map((x) => x.label))];
      if (!labels.length) throw no('Nothing was changed yet, so there is nothing to save.');
      const file = await ask('Save the new PDF', `${path.parse(open.name).name} - ${labels.length === 1 ? labels[0] : 'new copy'}.pdf`, 'PDF document', 'pdf', check);
      if (!file) return null;
      const saved = await write(file, s.bytes, signal, check);
      open.saved = s.id;
      return { name: path.basename(saved.file), reused: saved.reused, folder: path.basename(path.dirname(saved.file)) };
    }),
  }, () => { stop(); put(); photo = waiting = null; });
  let photo = null;

  function store(got) {
    if (!safe()) throw no('Windows doesn’t offer encrypted storage here, so I can’t keep your signature.');
    vault.put({ png: got.bytes.toString('base64'), w: got.w, h: got.h, at: Date.now() });
    clean(kept);
    photo = null;
    return seen();
  }
  async function ask(title, name, kind, ext, check) {
    const dir = open.file ? path.dirname(open.file) : '';
    const { canceled, filePath } = await dialog().showSaveDialog(home.window(), { title, defaultPath: path.join(dir, name.replace(/[<>:"/\\|?*]/g, '_')), filters: [{ name: kind, extensions: [ext] }], properties: ['dontAddToRecent'] });
    check();
    return canceled || !filePath ? null : filePath.toLowerCase().endsWith('.' + ext) ? filePath : `${filePath}.${ext}`;
  }
  /** Beside what is there, never over it. */
  async function write(file, bytes, signal, check) {
    assertLocalPath(file);
    const checkDestination = async (at, existing) => { if (existing) await safeStat(at, signal); else await safeParent(at, signal); check(); };
    await checkDestination(file);
    return saveNew(file, Buffer.from(bytes), { check, checkDestination });
  }

  // --- by voice, from the model and from other pages ------------------------------------------------------------------------
  function give(files, wish) { given = { file: files?.[0] || null, wish: wish || null }; }
  /** Opens the page with a file and with what shall be done to it. */
  function bring(file, wish) {
    give(file ? [file] : [], wish);
    if (visit.active()) { home.open(); home.tell('pdf', { given: true }); } else home.open('pdf');
  }
  const SAYS = { sign: 'I’m looking for the line to sign on. Nothing is signed until you say yes.', black: 'I’m looking for every place, and show them to you first.', change: 'I show you the place before anything changes.', fill: 'I’m looking for the fields and lines in it.', hand: 'Here you can draw your signature, or take it from a photo.', pages: 'Drag the pages into the order you want.', sizes: 'I make it smaller in three ways, so that you can compare.', stamp: 'Choose what the stamp should say.', '': 'Here it is. The file itself stays as it is.' };
  /** A PDF that is in front of them, so that "take out my address" is about it. */
  const near = () => { try { return visit.active() && !!open || /\.pdf\b/i.test(tools().found.front?.()?.title || ''); } catch { return false; } };
  voice(talk, 'pdf', { order: 13.4, brief: true, match(text, info = {}) {
    if (info.wasAsked) return null;
    const wish = command(text, { near: !info.practice && near() });
    if (!wish || (info.brief && !wish.file)) return null;
    if (wish.tool === 'forget') {
      if (!vault.list().length) return null;
      return { care: 'certain', run() { forget(); if (visit.active()) home.open(); return { answer: 'Your signature is deleted. You can draw a new one whenever you like.' }; } };
    }
    return { care: wish.tool === 'sign' ? 'certain' : 'soon', files: true, run: async () => {
      let file = null, problem = '';
      const { file: said, other, ...rest } = wish, what = said && meant(/^(?:(?:this|that|it)\b(?!.*\.pdf$)|the pdf$)/i.test(said) ? 'this pdf' : said.replace(/^(?:my|the|this|that) (?=.*\.pdf$)/i, ''), 'pdf');
      if (what) what.ext = OPENS;
      if (what && !(visit.active() && open && what.pointed)) {
        try {
          const { files = [] } = await tools().found.find(what), pdfs = files.filter((f) => OPENS.test(f));
          if (pdfs.length === 1) [file] = pdfs;
          else problem = pdfs.length ? 'There is more than one. Choose the one you mean.' : 'That is no PDF. Choose the one you mean.';
        } catch (e) { problem = e.said ? `${e.message.replace(/[.\s]+$/, '')}. Choose the PDF in my window.` : 'Choose the PDF in my window.'; }
      }
      bring(file, rest);
      const only = other ? 'I only put the signature on it that you’ve drawn yourself. ' : '';
      return { answer: only + (problem || (file || (visit.active() && open) || rest.tool === 'hand' ? (rest.hidden ? 'I show you what is hidden in it. One press takes it out.' : SAYS[rest.tool]) : 'Drop the PDF in my window, and I do the rest there.')) };
    } };
  } });
  talk.on?.('stopped', stop);

  return { give, bring,
    /** From the right-click menu: the page opens at the line to sign, and there they are asked before anything is signed. */
    sign(file) { bring(file, { tool: 'sign' }); return SAYS.sign; },
    /** For the model: opens a file with what shall be done, in words. @returns what to say about it */
    workshop(file, how = '') {
      const wish = (how && (command(`${how} in this pdf`) || command(`${how} this pdf`))) || { tool: '' };
      bring(file, { tool: wish.tool, ...(wish.said && { said: wish.said }), ...(wish.hidden && { hidden: true }), ...(wish.from && { from: wish.from, to: wish.to }) });
      return `“${path.basename(file)}” is open in my window. ${SAYS[wish.tool] || SAYS['']}`;
    },
    list: () => vault.list().map((x) => ({ ...x, name: 'Your signature' })), drop: forget };
};
