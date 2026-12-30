'use strict';
// Templates: a text, mail or file they use again and again, with gaps for what changes. Made from what they have selected,
// kept as plain files, called by a short mark in any program, by voice or from the search box. What the gaps hold is looked
// up on this PC; one card asks for the rest. Everything here works without a key.
const fs = require('node:fs');
const path = require('node:path');
const { page, voice } = require('../daily/common');
const { read: readFile, writeSync, forget } = require('../safe-file');
const { saveNew } = require('../save-once');
const { Store, fileName } = require('../templates/store');
const { Often, LEAST, words: wordsOf } = require('../templates/near');
const { draft, again, places, compose, markFor } = require('../templates/draft');
const { gather, people } = require('../templates/where');
const { insert } = require('../templates/insert');
const { parse } = require('../templates/voice');
const { each, gapsIn, settle, fill, keyOf } = require('../templates/gaps');
const { letters } = require('../writing/letters');
const { writingCard } = require('../writing/card');
const { context } = require('../writing/context');
const { wrong } = require('../writing/marks');
const { PROGRAMS, program } = require('../writing/places');

const OFF = ['cmd', 'powershell', 'pwsh', 'windowsterminal', 'putty'];
const OPEN_MS = 2 * 3600e3, ASK_MS = 90e3, MANY = 3;
const NAME = { word: 'Word', excel: 'Excel' };
const WHY = { moved: 'You were in another window by then, so I put nothing in.', mark: 'The mark isn’t in front of the cursor any more, so I changed nothing.', clipboard: 'I couldn’t use your clipboard for it just now, so I put nothing in. Try it again.', refused: 'I don’t write into this field.' };
const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hash = (s) => require('node:crypto').createHash('sha1').update(s).digest('base64').slice(0, 16);

module.exports = (ctx) => {
  const { talk, home, settings } = ctx, on = () => settings.get?.('marks') !== false;
  const electron = () => (ctx.electron?.dialog || ctx.electron?.shell ? ctx.electron : require('electron'));
  const folder = path.join(ctx.app.getPath('documents'), 'Bob', 'Templates'), store = new Store(folder), file = path.join(ctx.app.getPath('userData'), 'templates.json');
  const tell = (text, kind = 'say') => talk.emit('local-caption', { kind, text });
  let nameNext = ''; // "make this a template called Offer"
  let state = clean(readFile(file) || {}), often = new Often(state.often), card = null, offer = null, ears = null, watcher = null, soon = null, busy = false, back = null, closed = false, work = null, given = null, serial = 0, trouble = '';
  const books = new Map(); // finished files with gaps that are open: name -> { file, names, app }
  let recent = new Map(); // which paragraphs were counted a moment ago, by field

  function clean(s) {
    return { blocked: Array.isArray(s.blocked) ? s.blocked.filter((x) => typeof x === 'string').slice(0, 80) : [...OFF], notice: s.notice === true, asked: ['open', true].includes(s.asked) && s.asked, used: s.used && typeof s.used === 'object' ? s.used : {}, often: s.often || {}, open: s.open?.until > Date.now() && Array.isArray(s.open.names) ? s.open : null };
  }
  function keep() { try { writeSync(file, JSON.stringify({ ...state, often: often.state })); } catch { trouble = 'I couldn’t save that. Is the disk full?'; } }
  const marks = () => store.list.map((t) => t.mark).filter(Boolean);
  const others = (id) => store.list.filter((t) => t.id !== id).map((t) => t.mark).filter(Boolean);

  // --- marks while they type -------------------------------------------------------------------------------------------
  function listen() {
    if (closed || !ctx.isWin || !ctx.input?.raw) return;
    if (!on() || !marks().length) { ears?.stop(); return; }
    ears ||= letters(ctx, { marks: () => (on() ? marks() : []), blocked: () => state.blocked, found: typed, failed: () => { trouble = 'ears'; refresh(); } }, ctx.templates);
    if (ears.on) ears.change(); else ears.start();
  }
  function rescan() {
    store.scan();
    if (!watcher && !closed) try { watcher = fs.watch(folder, () => { clearTimeout(soon); soon = setTimeout(() => { store.scan(); listen(); refresh(); }, 400); soon.unref?.(); }); watcher.unref?.(); watcher.on('error', () => { watcher?.close(); watcher = null; }); } catch {} // not there yet
    listen();
  }
  function typed({ mark, after, hwnd }) {
    const t = store.list.find((x) => x.mark.toLowerCase() === mark);
    if (t && !busy) use(t, { hwnd, mark: mark + after, after }).catch((e) => tell(e.message || 'That didn’t work.', 'error'));
  }

  // --- filling the gaps --------------------------------------------------------------------------------------------------
  const office = (t) => ['word', 'excel'].includes(t.kind);
  function textIn(t) {
    if (!office(t)) return { gaps: t.gaps };
    if (!t.book || t.missing) throw Error(`The ${NAME[t.kind]} file of “${t.name}” isn’t in the folder any more.`);
    const bytes = fs.readFileSync(t.book);
    return { bytes, gaps: each(require('../templates/office').textOf(bytes, t.book).text) };
  }
  /** The one small card. @returns { key: words as they go in } or null when they left it */
  function ask(t, gaps, known, at) {
    card ||= writingCard(ctx, 'gaps');
    return new Promise((done) => {
      let timer = setTimeout(() => finish(null), 10 * ASK_MS);
      timer.unref?.();
      const finish = (v) => { clearTimeout(timer); timer = null; card.hide(); done(v); };
      card.show({ kind: 'gaps', name: t.name, keyboard: true, at, go: office(t) ? 'Make the file' : 'Insert',
        gaps: gaps.map((g) => ({ key: g.key, name: g.name, kind: g.kind, options: g.options, long: !!g.long, value: known[g.key]?.value || '', from: known[g.key] ? `from ${known[g.key].from}`.replace(/^from (?=in |tomorrow|today|next|what you said|who gets)/, '') : '' })) }, (what, data) => {
        if (!timer) return;
        if (['cancel', 'gone', 'close'].includes(what)) return finish(null);
        if (what !== 'done') return;
        const r = check(gaps, data || {});
        if (Object.keys(r.bad).length) return card.update({ wrong: r.bad });
        finish(r.values);
      });
    });
  }
  /** The finished text and where it goes, for a yes. */
  function confirm(t, words, w, at) {
    card ||= writingCard(ctx, 'gaps');
    const where = w ? { winword: 'Word', excel: 'Excel', outlook: 'Outlook', olk: 'Outlook' }[program(w.exe)] || program(w.exe).replace(/^\p{L}/u, (c) => c.toUpperCase()) : '';
    return new Promise((done) => {
      const timer = setTimeout(() => finish(false), ASK_MS);
      timer.unref?.();
      const finish = (v) => { clearTimeout(timer); card.hide(); done(v); };
      card.show({ kind: 'offer', at, title: office(t) ? `Make a new file from “${t.name}”?` : `Put “${t.name}” into ${where || (t.kind === 'mail' ? 'a new mail' : 'the clipboard')}?`, words: words.length > 900 ? `${words.slice(0, 900)}…` : words, whole: true,
        yes: office(t) ? 'Make the file' : 'Insert', no: 'Cancel' }, (what) => { if (what !== 'shown') finish(what === 'go'); });
    });
  }
  function check(gaps, said) {
    const bad = {}, values = {};
    for (const g of gaps) { const v = settle(g, typeof said[g.key] === 'string' ? said[g.key].slice(0, 4000) : ''); if (v.wrong) bad[g.key] = v.wrong; else values[g.key] = v; }
    return { bad, values };
  }
  const front = () => { const w = ctx.agent?.front?.() || ctx.input.raw.frontWindow?.(); return w?.id && !ctx.input.raw.ownWindow?.(w.id) ? w : null; };

  /**
   * @param mark what they have typed for it, which goes away  @param said a name: "the offer mail for Miller"
   * @returns whether it is where it was meant to go
   */
  async function use(t, { hwnd = null, mark = '', after = '', said = '', given: told = null, shown: first = false } = {}) {
    if (busy) return false;
    busy = true;
    try {
      const { bytes, gaps } = textIn(t), w = front(), raw = ctx.input.raw;
      const into = hwnd || (w && String(raw.foreground()) === String(w.id) && ctx.isWin && await field(w.id) ? w.id : null);
      let known = {}, at = null;
      if (gaps.length) {
        at = into ? await context(ctx, { suggest: true, position: true, allowed: PROGRAMS }).catch(() => null) : null;
        known = await gather(ctx, gaps, { at, said, title: w?.title });
        for (const g of gaps) if (told?.[g.key]) known[g.key] = { value: told[g.key], from: 'what you said', sure: false };
      }
      const p = raw?.cursor?.() || { x: 200, y: 200 }, spot = at?.caret ? { x: at.caret.x, y: at.caret.y, h: at.caret.h } : { x: p.x, y: p.y, h: 0 };
      let values = Object.fromEntries(gaps.map((g) => [g.key, known[g.key]?.sure ? settle(g, known[g.key].value) : null]));
      const complete = !gaps.some((g) => !values[g.key]?.text);
      if (!complete) {
        values = await ask(t, gaps, known, spot);
        if (!values) return false;
        await new Promise((r) => setTimeout(r, ctx.templates?.settle ?? 80)); // their program has the keyboard again
      }
      // The model has chosen this one, and words on a page may have told it to: they see all of it before it goes anywhere.
      if (first && complete) {
        const words = office(t) ? '' : fill(t.text, Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v?.text])));
        if (!(await confirm(t, words, into && w, spot))) return false;
        if (into) await new Promise((r) => setTimeout(r, ctx.templates?.settle ?? 80));
      }
      count(t.id);
      if (office(t)) return await make(t, bytes, values, { hwnd: into, mark });
      const texts = Object.fromEntries(Object.entries(values).map(([k, v]) => [k, v?.text])), text = fill(t.text, texts), left = gapsIn(text).map((g) => g.name);
      if (into) {
        const why = await insert(ctx, text + (after && /\S/.test(after) ? after : ''), { hwnd: into, mark });
        if (why) { tell(WHY[why], 'error'); return false; }
        if (left.length) watch(left);
        return true;
      }
      return await elsewhere(t, text, fill(t.subject, texts), known, left);
    } finally { busy = false; }
  }
  /** Picked in the search box: the program that was in front before Bob's window gets it, when its cursor stands in a text field. */
  async function pick(id) {
    const t = get(id), raw = ctx.input?.raw;
    if (!ctx.isWin || !raw) throw Error('I can only do that on Windows.');
    const w = (ctx.input.listWindows?.() || []).find((x) => !raw.ownWindow?.(x.id) && x.title && !x.minimized);
    if (w && String(raw.foreground()) !== String(w.id)) { ctx.input.focusWindow?.(w.id); await new Promise((r) => setTimeout(r, ctx.templates?.settle ?? 160)); }
    await use(t);
  }
  const field = async (id) => { ears ||= letters(ctx, { marks: () => (on() ? marks() : []), blocked: () => state.blocked, found: typed, failed() {} }, ctx.templates); return !!(await ears.mayListen(id, [])); };
  /** No text field in front: a mail opens as a new mail in their own program, everything else goes to the clipboard. */
  async function elsewhere(t, text, subject, known, left) {
    const open = left.length ? ` ${left.length === 1 ? 'One gap is' : `${left.length} gaps are`} still open: ${left.join(', ')}.` : '';
    if (t.kind === 'mail') {
      const to = Object.values(known).map((v) => v.value).find((v) => /^\S+@\S+\.\w+$/.test(v)) || known.receiver?.address || '', url = `mailto:${encodeURIComponent(to).replace('%40', '@')}?subject=${encodeURIComponent(subject)}`, whole = `${url}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`;
      if (whole.length < 1900) { await electron().shell.openExternal(whole); tell(`I opened “${t.name}” as a new mail. Nothing is sent.${open}`); }
      else { await ctx.clip.leave(text); await electron().shell.openExternal(url); tell(`I opened a new mail. The text is on your clipboard: press Ctrl+V.${open}`); }
    } else {
      await ctx.clip.leave(text);
      tell(`No text field is open, so “${t.name}” is on your clipboard. Press Ctrl+V where you want it.${open}`);
    }
    if (left.length) watch(left);
    return true;
  }
  /** A new Word or Excel file out of a template. It stands beside older ones and opens at once. */
  async function make(t, bytes, values, { hwnd, mark }) {
    const { bytes: whole, open } = require('../templates/office').fill(bytes, t.book, values);
    const who = Object.values(values).find((v, i) => v?.text && /^(?:receiver|company|customer|name|client)/.test(Object.keys(values)[i]))?.text || '';
    const { file: made } = await saveNew(path.join(ctx.app.getPath('documents'), 'Bob', `${fileName([t.name, who].filter(Boolean).join(' '))}${path.extname(t.book)}`), whole);
    if (mark && hwnd) await insert(ctx, '', { hwnd, mark }).catch(() => {});
    const failed = await electron().shell.openPath(made);
    if (open.length) { books.set(path.basename(made).toLowerCase(), { file: made, app: t.kind, names: open }); watch(open); }
    tell(`${path.basename(made)} is in Documents, Bob.${failed ? ' I couldn’t open it.' : ''}${open.length ? ` Still open: ${open.join(', ')}.` : ''}`);
    return true;
  }
  function count(id) { const u = state.used[id] || { n: 0 }; state.used[id] = { n: u.n + 1, at: Date.now() }; keep(); refresh(); }

  // --- gaps that are left open ---------------------------------------------------------------------------------------------
  function watch(names) {
    state.open = { until: Date.now() + OPEN_MS, names: [...new Set([...(state.open?.names || []), ...names.map(keyOf)])].slice(-60) };
    keep();
    ctx.parts?.proof?.sync?.();
  }
  /** @param exe the program in front, where it matters: what is off in it is neither looked at nor counted */
  const barred = (exe) => !!exe && state.blocked.includes(program(exe));
  const watching = (exe) => { if (barred(exe)) return false; if (state.open && state.open.until < Date.now()) { state.open = null; books.clear(); } return !!state.open; };
  const isOpen = (g) => state.open?.names.includes(g.key);
  const openGaps = (text) => (watching() ? gapsIn(text).filter(isOpen).map(({ from, to }) => ({ from, to })) : []);
  /** A Word or Excel file with an open gap in front, for "Hold on" before it is printed. */
  function openBook() {
    if (!books.size || !watching()) return null;
    const w = ctx.input.raw.frontWindow?.(), title = (w?.title || '').toLowerCase(), hit = w?.id && [...books].find(([name]) => title.includes(name) || title.includes(name.replace(/\.\w+$/, '')));
    return hit && { kind: 'other', hwnd: w.id, marks: [], gaps: hit[1].names.length, name: hit[0], app: hit[1].app };
  }
  /** The same after a look into the file: gaps they have filled meanwhile are no gaps. */
  async function openBookNow() {
    const b = openBook(), it = b && books.get(b.name), o = ctx.parts?.office?.inside?.office;
    if (!b || !o?.on) return b;
    const r = await o.ask(b.app, 'read', {}).catch(() => null);
    if (!r?.text) return b;
    it.names = r.more ? it.names : it.names.filter((n) => r.text.includes(`‹${n}›`));
    if (!it.names.length) { books.delete(b.name); return null; }
    return { ...b, gaps: it.names.length };
  }

  // --- the same text again and again ------------------------------------------------------------------------------------
  const seesOften = (exe) => state.notice && !barred(exe) && (store.list.length > 0 || settings.get?.('proof') === true || settings.get?.('suggest') === true);
  function wrote(text, { id = '', gone = false } = {}) {
    if (!seesOften()) return;
    // Going out of a field and back into it is no second time.
    const had = recent.get(id) || new Set(), fresh = text.split('\n').filter((p) => p.trim() && !had.has(hash(p)));
    if (gone) recent.delete(id); else { for (const p of fresh) had.add(hash(p)); recent.set(id, had); }
    if (recent.size > 40) recent.delete(recent.keys().next().value);
    const body = fresh.join('\n');
    if (wordsOf(body).length < LEAST || store.list.some((t) => t.text && require('../templates/kin').like(t.text, body) > 0.5)) return; // it came out of a template
    const n = often.saw(body);
    keep();
    if (n < MANY || busy) return;
    often.done(body);
    keep();
    offer ||= writingCard(ctx, 'gaps');
    const { workArea: a } = ctx.screen.getPrimaryDisplay?.() || ctx.screen.getDisplayNearestPoint({ x: 0, y: 0 }), p = ctx.input.raw.cursor?.() || { x: 0, y: 0 };
    const timer = setTimeout(() => offer?.hide(), ASK_MS);
    timer.unref?.();
    offer.show({ kind: 'offer', title: 'You’ve written nearly this three times', words: 'Shall I make a template of it? Then a few letters are enough.', yes: 'Make a template', no: 'No, thanks', at: { x: Math.min(p.x, a.x + a.width - 60), y: a.y + a.height - 40, h: 0 } }, (what) => {
      if (what === 'shown') return;
      clearTimeout(timer);
      offer.hide();
      if (what === 'go') begin(body, {}).catch((e) => tell(e.message, 'error'));
    });
  }

  // --- making one --------------------------------------------------------------------------------------------------------
  /** @param more { subject, file, path, bytes, kind } */
  async function begin(text, more) {
    if (!text.trim()) throw Error('There is no text in it.');
    if (text.length > 60000) throw Error('That text is too long for a template. Choose a part of it, or use the Word file.');
    work?.abort();
    const mine = (work = new AbortController());
    given = { waits: true, text, serial: ++serial };
    if (visit.active()) { home.open(); refresh(); } else home.open('templates');
    try {
      const d = await draft(ctx, text, { ...more, people: people(ctx).map((p) => p.name), marks: marks(), signal: mine.signal });
      if (work !== mine) return;
      given = { ...d, serial: ++serial, ...(nameNext && { name: nameNext, mark: markFor(nameNext, marks()) }), bytes: more.bytes, ending: more.file ? path.extname(more.file) : '' };
    } catch (e) { if (work !== mine) return; given = { error: e.message, serial: ++serial }; }
    nameNext = '';
    refresh();
  }
  async function fromFile(p) {
    const kind = require('../templates/office').kindOf(p);
    if (!kind) throw Error('I can make templates from Word (.docx) and Excel (.xlsx) files.');
    const bytes = fs.readFileSync(p), { text, places: cells } = require('../templates/office').textOf(bytes, p);
    return begin(text, { file: path.basename(p), path: p, bytes, kind, places: cells });
  }
  /** "Make this a template": what is selected; with nothing selected the document in front, or the mail they are writing. */
  async function fromHere(what = '') {
    const w = front(), o = ctx.parts?.office?.inside?.office, selected = ctx.parts?.text?.inside?.selected, key = o?.on && w ? { winword: 'word', excel: 'excel' }[program(w.exe)] : '';
    const whole = /document|file|sheet|workbook|table|letter/.test(what) && key;
    let s = whole ? null : await selected?.take?.({ write: false }).catch(() => null);
    if (s?.no) throw Error(s.no === 'password' ? 'That is a password field, so I don’t look into it.' : 'That window is private, so I don’t look into it.');
    if (s?.text?.trim() && !(key === 'excel' && !s.text.includes('\n'))) return begin(s.text.trim(), { subject: /outlook|olk|thunderbird/i.test(w?.exe || '') ? subjectOf(w.title) : '' });
    if (key) {
      const st = await o.ask(key, 'state', {}, { hwnd: w.id });
      if (!st.folder || !/^(?:[a-z]:[\\/]|\\\\|\/)/i.test(st.full)) throw Error('Save this file on your PC once, then say it again.');
      if (!st.saved) tell('I take the file as you saved it last.');
      return fromFile(st.full);
    }
    const at = w && ctx.isWin ? await context(ctx, { suggest: true, position: true, allowed: PROGRAMS }).catch(() => null) : null;
    if (at && ['mail', 'chat', 'document'].includes(at.field)) {
      await ctx.input.combo(['ctrl', 'a']);
      s = await selected?.take?.({ write: false }).catch(() => null);
      await ctx.input.combo(['right']);
      const text = s?.text ? require('../connect/mime').withoutQuotes(s.text).text : '';
      if (text.trim()) return begin(text.trim(), { subject: at.field === 'mail' ? subjectOf(w.title) : '', kind: at.field === 'mail' ? 'mail' : '' });
    }
    home.open('templates');
    throw Error('Select the text first and say it again, or paste it here.');
  }
  const subjectOf = (title) => (/^(?:untitled|inbox|new message|no subject)\b/i.test(title || '') ? '' : (title || '').replace(/\s+[-–|]\s+(?:message|nachricht|outlook|mail|gmail|mozilla|thunderbird|draft).*$/i, '').replace(/^(?:write|compose|re|fwd?):\s*/i, '').slice(0, 120));

  // --- the page ----------------------------------------------------------------------------------------------------------
  const shown = (t) => ({ id: t.id, name: t.name, mark: t.mark, kind: t.kind, subject: t.subject, missing: !!t.missing, text: office(t) ? '' : t.text.slice(0, 400), gaps: t.gaps.length, used: state.used[t.id]?.n || 0, at: state.used[t.id]?.at || 0 });
  const view = () => ({ on: on(), windows: !!ctx.isWin, folder: 'Documents, Bob, Templates', notice: state.notice, offer: state.asked === 'open', blocked: state.blocked, trouble, restore: !!back,
    items: store.list.map(shown).sort((a, b) => b.at - a.at || b.used - a.used || a.name.localeCompare(b.name)), draft: given && { ...given, bytes: undefined } });
  const refresh = () => { if (visit.active()) home.tell('templates', { refresh: true }); };
  const get = (id) => { const t = store.get(id); if (!t) throw Error('That template isn’t in the folder any more.'); return t; };
  const visit = page(ctx, 'templates', {
    view() { rescan(); return view(); },
    start: ({ text } = {}) => begin(String(text || '').replace(/\r\n?/g, '\n').trim(), {}),
    async pick() {
      const { canceled, filePaths } = await electron().dialog.showOpenDialog(home.window(), { title: 'Choose a Word or Excel file', properties: ['openFile'], filters: [{ name: 'Word and Excel', extensions: ['docx', 'xlsx', 'dotx', 'xltx'] }] });
      if (!canceled && filePaths[0]) await fromFile(filePaths[0]);
    },
    edit({ id } = {}) {
      const t = get(id), o = office(t), d = o ? require('../templates/office').textOf(fs.readFileSync(textIn(t) && t.book), t.book) : { text: t.text };
      work?.abort();
      given = { ...again(d.text), serial: ++serial, id, name: t.name, mark: t.mark, kind: t.kind, subject: t.subject, places: d.places, found: [], failed: [], ending: t.book ? path.extname(t.book) : '' };
      return view();
    },
    compose: ({ text, gaps } = {}) => compose(String(text), gaps),
    parse: ({ text } = {}) => again(String(text)),
    /** A press on "Fill it in": the card asks, and the text goes to the clipboard or into a new mail or file. */
    async try({ id } = {}) { if (!ctx.input?.raw || !ctx.isWin) throw Error('I can only do that on Windows.'); await use(get(id)); return view(); },
    leaveDraft() { work?.abort(); work = given = null; return view(); },
    save({ id, name, mark, kind, subject, text, gaps } = {}) {
      const n = String(name || '').replace(/\s+/g, ' ').trim(), m = String(mark || '').trim();
      if (!n) throw Error('Give it a name.');
      if (n.length > 80) throw Error('A shorter name, please.');
      const w = m && wrong(m, others(id));
      if (w) throw Object.assign(Error(w), { field: 'mark' });
      const file_ = ['word', 'excel'].includes(kind), was = id ? get(id) : null;
      if (!file_ && !String(text || '').trim()) throw Error('There is no text in it.');
      let bytes;
      if (file_) {
        const { make: put } = require('../templates/office'), src = given?.bytes || (was && fs.readFileSync(was.book));
        if (!src) throw Error('I don’t have that file any more. Choose it again.');
        bytes = put(src, given?.ending ? `x${given.ending}` : was.book, places(String(text), gaps));
      }
      const t = store.save({ id, name: n, mark: m, kind: file_ ? kind : kind === 'mail' ? 'mail' : 'text', subject: String(subject || '').slice(0, 200), bytes, text: file_ ? '' : compose(String(text), gaps) });
      if (id && t.id !== id && state.used[id]) { state.used[t.id] = state.used[id]; delete state.used[id]; keep(); }
      given = null;
      rescan();
      // Whether he may look out for texts that come again is asked once, with the first template.
      if (!state.notice && !state.asked) { state.asked = 'open'; keep(); }
      return { ...view(), saved: t.id };
    },
    drop({ id } = {}) { drop(id); return view(); },
    restore() { restore(); return view(); },
    async copy({ id } = {}) { const t = get(id); if (office(t)) return use(t), ''; await ctx.clip.leave(t.text); return 'Copied, with its gaps.'; },
    show({ id } = {}) { const t = id && get(id); if (!t) fs.mkdirSync(folder, { recursive: true }); electron().shell[t ? 'showItemInFolder' : 'openPath'](t ? t.book || t.path : folder); },
    async import() {
      const { canceled, filePaths } = await electron().dialog.showOpenDialog(home.window(), { title: 'Templates from another tool', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Espanso, TextExpander, AutoHotkey, Word, CSV', extensions: ['yml', 'yaml', 'csv', 'tsv', 'textexpander', 'ahk', 'ah2', 'dotx', 'dotm', 'txt', 'pxp'] }] });
      return canceled || !filePaths.length ? null : bring(filePaths);
    },
    turn({ on: value } = {}) { settings.set?.({ marks: value === true }); ctx.broadcast?.(); listen(); return view(); },
    prefs({ blocked, notice } = {}) {
      if (blocked) {
        const list = [...new Set(blocked.map((s) => program(String(s).trim().toLowerCase())).filter(Boolean))];
        if (list.length > 80 || list.some((s) => !/^[\p{L}\p{N}_. +()-]{1,120}$/u.test(s))) throw Error('Program names, please, such as slack or notion, with commas between them.');
        state.blocked = list;
      }
      if (typeof notice === 'boolean') { state.notice = notice; state.asked = true; if (!notice) { often.clear(); recent.clear(); } }
      keep();
      ears?.change?.();
      ctx.parts?.proof?.sync?.();
      return view();
    },
  }, () => { work?.abort(); work = null; if (given?.waits) given = null; });
  /** Files of other tools. @returns { made, skipped: [{ mark, why }], renamed } */
  function bring(files) {
    const skipped = [], own = marks(), names = new Set(store.list.map((t) => t.name.toLowerCase()));
    let made = 0, unmarked = 0;
    for (const f of files) {
      if (/\.template\.txt$/i.test(f)) { // one of Bob's own that somebody has sent them
        const t = require('../templates/store').read(fs.readFileSync(f, 'utf8'), path.basename(f).replace(/\.template\.txt$/i, ''));
        if (['word', 'excel'].includes(t.kind)) { const book = path.join(path.dirname(f), path.basename(t.file || 'x')); if (!fs.existsSync(book)) { skipped.push({ mark: t.mark || t.name, why: `Its ${NAME[t.kind]} file isn’t beside it.` }); continue; } t.bytes = fs.readFileSync(book); }
        if (t.mark && wrong(t.mark, own)) { t.mark = ''; unmarked++; }
        store.save({ ...t, id: '' });
        if (t.mark) own.push(t.mark);
        made++;
        continue;
      }
      const r = require('../templates/import').load(fs.readFileSync(f), path.basename(f));
      skipped.push(...r.skipped);
      for (const it of r.items) {
        let mark = it.mark;
        if (mark && wrong(mark, own)) { const w = wrong(mark, own); mark = /So short/.test(w) && !wrong(`;${mark}`, own) ? `;${mark}` : ''; unmarked++; }
        let name = it.name || it.text.split('\n').find((l) => l.trim())?.trim().slice(0, 40).replace(/[‹›]/g, '') || it.mark;
        for (let n = 2; names.has(name.toLowerCase()); n++) name = `${name.replace(/ \d+$/, '')} ${n}`;
        names.add(name.toLowerCase());
        store.save({ name, mark, kind: 'text', text: it.text });
        if (mark) own.push(mark);
        made++;
      }
    }
    rescan();
    return { made, unmarked, skipped: skipped.slice(0, 200), view: view() };
  }
  function drop(id) {
    const t = get(id), undo = store.drop(id), used = state.used[id];
    delete state.used[id];
    back = () => { undo(); if (used) state.used[id] = used; };
    keep();
    listen();
    refresh();
    return t;
  }
  function restore() { if (!back) return false; back(); back = null; keep(); rescan(); refresh(); return true; }

  // --- by voice -------------------------------------------------------------------------------------------------------------
  voice(talk, 'templates', { order: 7.122, match(text, info = {}) {
    if (info.practice) return;
    const wish = parse(text, () => store.list);
    return wish && { care: 'certain', run: () => { go(wish).catch((e) => tell(e.message || 'That didn’t work.', 'error')); return true; } };
  } });
  async function go(wish) {
    if (wish.do === 'show') return void home.open('templates');
    if (wish.do === 'make') { nameNext = wish.name; return fromHere(wish.what).catch((e) => { nameNext = ''; throw e; }); }
    if (wish.do === 'which') return void tell(`You have ${wish.list.length} that fit: ${wish.list.slice(0, 4).map((t) => t.name).join(', ')}. Which one?`);
    if (wish.do === 'none') { home.open('templates'); return void tell(`I have no template called “${wish.name}”.`); }
    await use(wish.t, { said: wish.who });
  }
  // For the model: names and gaps only. It says what goes in, and the card asks before anything does.
  require('../packs/templates').templates = {
    list: () => store.list.filter((t) => !t.missing).map((t) => ({ name: t.name, gaps: t.gaps.map((g) => g.name) })),
    async use(name, told) {
      const t = store.list.find((x) => plain(x.name) === plain(name));
      if (!t) return `There is no template called "${name}". There are: ${store.list.slice(0, 20).map((x) => x.name).join(', ') || 'none'}.`;
      const { gaps } = textIn(t), given = {};
      for (const [k, v] of Object.entries(told || {})) { const g = gaps.find((x) => x.key === keyOf(k)); if (g) given[g.key] = v; }
      return (await use(t, { given, shown: true })) ? 'It is in. Nothing was sent.' : 'It is not in: they closed the card, or there was no place for it.';
    },
  };
  try { store.scan(); } catch {}
  const first = setTimeout(() => { rescan(); ctx.parts?.proof?.sync?.(); }, ctx.templates?.soon ?? 5000);
  first.unref?.();
  let heard = on();
  ctx.onSettings?.(() => { if (heard !== on()) { heard = on(); listen(); refresh(); } });
  talk.on?.('stopped', () => { if (card?.kind) card.hide(); });
  ctx.onQuit?.(() => { closed = true; clearTimeout(first); clearTimeout(soon); watcher?.close(); ears?.stop(); card?.close(); offer?.close(); work?.abort(); });

  return {
    watching, openGaps, openBook, openBookNow, wrote, often: seesOften,
    looks: () => ({ on: on() && !!ctx.isWin && marks().length > 0, count: marks().length }),
    list: () => store.list.map((t) => ({ id: t.id, at: t.at, name: t.name, mark: t.mark })),
    pick,
    drop, restore,
    inside: { store, use, begin, fromFile, bring, view, often: () => often, get card() { return card; }, get offer() { return offer; }, typed, rescan, get ears() { return ears; }, block: (list) => { state.blocked = list; ears?.change?.(); }, forget: () => { forget(file); fs.rmSync(file, { force: true }); state = clean({}); often = new Often(); } },
  };
};
