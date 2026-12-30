'use strict';
// The quiet proofreader: two switches in Settings (the checks on this PC, and a second look by the model), and what belongs to
// them, kept locked away: where he may look, their own words, what is never marked. proof/controller.js looks and draws,
// proof/send.js holds on before sending. The same look at the field finds the gaps a template has left open.
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { page, voice, record } = require('../daily/common');
const { dayKey } = require('../tasks/when');
const { proofreader, KEYS } = require('../proof/controller');
const { checker } = require('../proof/checker');
const { sending } = require('../proof/send');
const { Dictionaries, BOOKS } = require('../proof/dictionaries');
const { lines } = require('../writing/lines');
const { writingCard } = require('../writing/card');
const { PROGRAMS, program } = require('../writing/places');

const SOON_MS = 6000, MOST_WORDS = 3000;
const list = (v, most, long = 60) => (Array.isArray(v) ? [...new Set(v.filter((s) => typeof s === 'string').map((s) => s.trim().toLowerCase()).filter((s) => s && s.length <= long))].slice(0, most) : []);
const exe = (s) => program(s);
function preferences(raw = {}) {
  const programs = list(raw.programs, 80, 120).map(exe), blocked = list(raw.blocked, 80, 120).map(exe);
  if ([...programs, ...blocked].some((s) => !/^[\p{L}\p{N}_. +()-]{1,120}$/u.test(s))) throw Error('Program names, please, such as slack or notion, with commas between them.');
  const languages = list(raw.languages, 6, 8).map((id) => Object.keys(BOOKS).find((b) => b.toLowerCase() === id)).filter(Boolean);
  return { places: PROGRAMS.filter((p) => (Array.isArray(raw.places) ? raw.places : PROGRAMS).includes(p)), programs, blocked, languages: languages.length ? languages : ['en-US'], keys: raw.keys !== false, hold: raw.hold !== false };
}
const today = () => dayKey(new Date());
const totals = () => ({ day: today(), checked: 0, shown: 0, taken: 0, hidden: 0, sent: 0, usd: 0, held: 0, heldBack: 0, sentAnyway: 0 });

module.exports = (ctx) => {
  const { talk, home, settings } = ctx, get = (k) => settings.get?.(k) === true;
  const db = record({ ...ctx, electron: ctx.electron?.safeStorage ? ctx.electron : require('electron') }, 'proof');
  const books = new Dictionaries({ dir: path.join(ctx.app.getPath('userData'), 'dictionaries'), assets: path.join(ctx.ROOT || path.join(__dirname, '..', '..', '..'), 'assets', 'dictionaries'), fetch: ctx.fetch || ((url, options) => require('electron').net.fetch(url, options)) });
  let data, broken = false, reader = null, view = null, card = null, send = null, words = null, timer, closing = false, saving = null, trouble = '', loading = null, heard = '';
  const away = new Set();
  const tell = (text, kind = 'say') => talk.emit('local-caption', { kind, text });
  const fresh = () => ({ prefs: preferences(), mine: [], never: [], stats: totals() });
  function load() {
    broken = false;
    try {
      const v = db.read();
      data = v?.prefs ? { ...v, prefs: preferences(v.prefs), mine: list(v.mine, MOST_WORDS), never: list(v.never, 500, 200), stats: { ...totals(), ...v.stats } } : fresh();
    } catch { broken = true; data = fresh(); }
  }
  const stats = () => (data.stats.day === today() ? data.stats : (data.stats = totals()));
  function persist(patch = {}) {
    clearTimeout(saving);
    saving = null;
    Object.assign(data, patch);
    data.id ||= randomUUID();
    data.at ||= Date.now();
    db.put(data);
  }
  const later = () => { saving ||= setTimeout(() => { saving = null; try { if (data.id && !broken) persist(); } catch {} refresh(); }, 1800); saving.unref?.(); };
  const names = () => { try { return new Set((ctx.parts?.names?.names?.() || []).flatMap((n) => String(n).toLowerCase().split(/\s+/))); } catch { return new Set(); } };
  const have = () => data.prefs.languages.filter((id) => books.has(id));
  // The page can try a paragraph before live checking is turned on. Both must
  // share one checker so that stop() still owns the worker and its dictionaries.
  const dictionary = () => (words ||= checker({ sources: () => books.sources(have()), ...(ctx.proof?.make && { make: ctx.proof.make }) }));
  /** Gaps of a template that are open somewhere, without the proofreader being on. */
  const gaps = () => !!ctx.parts?.templates?.watching?.();
  const often = () => !!ctx.parts?.templates?.often?.();
  const prefs = () => ({ ...data.prefs, never: data.never, cloud: get('proofCloud'), gapsOnly: !get('proof') });

  function stop() {
    const old = reader;
    reader = null;
    clearInterval(timer);
    old?.close();
    send?.close();
    view?.close();
    card?.close();
    words?.stop();
    send = view = card = words = null;
    if (saving) { clearTimeout(saving); saving = null; try { if (data.id && !broken) persist(); } catch {} }
  }
  function begin() {
    if (!ctx.isWin || !ctx.electron?.globalShortcut || !ctx.input.raw?.inputStamp) return;
    view = lines(ctx);
    card = writingCard(ctx);
    dictionary();
    const mine = () => [...data.mine, ...names()];
    reader = proofreader(ctx, prefs(), {
      active: () => !closing && !away.size && (get('proof') || gaps() || often()),
      check: (text, how) => words.check(text, { ...how, mine: mine(), never: data.never }),
      mine(word) { if (!data.mine.includes(word)) persist({ mine: [word, ...data.mine].slice(0, MOST_WORDS) }); refresh(); },
      never(kind, w) { const k = `${kind}:${w}`; if (!data.never.includes(k)) persist({ never: [k, ...data.never].slice(0, 500) }); reader.change(prefs()); refresh(); },
      count(what, n) { const s = stats(); if (what in s && n > 0) s[what] += n; later(); },
      trouble(why) { if (why === 'check') { trouble = why; refresh(); } },
    }, { view, card, deps: ctx.proof?.deps });
    send = sending(ctx, { open: () => ctx.parts?.templates?.openBook?.() || (data.prefs.hold || gaps() ? held(reader?.open()) : null),
      again: async () => (ctx.parts?.templates?.openBook?.() ? ctx.parts.templates.openBookNow() : held(await reader?.again())), card, count: (what) => { stats()[what]++; later(); }, deps: ctx.proof?.sending });
    if (!ctx.proof?.deps?.manual) { timer = setInterval(() => { try { send?.sync(); } catch {} }, 120); timer.unref?.(); }
  }
  /** With "Hold on" switched off only the open gaps of a template are left. */
  const held = (o) => o && { ...o, marks: data.prefs.hold && get('proof') ? o.marks : [] };
  function sync() {
    heard = `${get('proof')}${get('proofCloud')}`;
    const wanted = !closing && !broken && !away.size && (get('proof') || gaps() || often());
    if (!wanted) { if (reader) stop(); return; }
    if (!reader) { try { begin(); trouble = ''; } catch { trouble = 'window'; stop(); } }
    else reader.change(prefs());
  }
  const refresh = () => { if (visit.active()) home.tell('proof', { refresh: true }); };
  function turn(on, name = 'proof') {
    settings.set?.({ [name]: on, ...(name === 'proofCloud' && on ? { proof: true } : {}) });
    ctx.broadcast?.();
    if (on && !data.id && !broken) try { persist(); } catch { trouble = 'store'; }
    sync();
    refresh();
  }
  const languages = () => books.list().map((b) => ({ id: b.id, name: b.name, bytes: b.bytes, here: b.here, shipped: b.own, licence: b.licence, on: data.prefs.languages.includes(b.id), loading: loading?.id === b.id ? loading.part : null }));
  const state = () => ({ on: get('proof'), cloud: get('proofCloud'), windows: !!ctx.isWin, key: !!settings.key?.(), cheap: !!(settings.sparing || settings.sessionSaver), broken, trouble, active: !!reader,
    prefs: data.prefs, mine: data.mine, never: data.never, stats: stats(), languages: languages(), keys: KEYS });
  function save(patch) {
    if (broken) throw Error('I can’t open what I kept for the proofreader. Start afresh first.');
    persist({ prefs: preferences({ ...data.prefs, ...patch }) });
    reader?.change(prefs());
    if (patch.languages) words?.reload();
    return state();
  }

  const visit = page(ctx, 'proof', {
    view: state,
    turn({ on, name } = {}) { turn(on === true, name === 'proofCloud' ? name : 'proof'); return state(); },
    save: ({ patch } = {}) => save(patch || {}),
    /** The press on "Download German (1.4 MB)" is the yes. */
    async language({ id } = {}) {
      const book = books.list().find((b) => b.id === id);
      if (!book) throw Error('I have no dictionary for that language.');
      if (!book.here) {
        if (loading) throw Error('One is on its way already.');
        const ctl = new AbortController();
        loading = { id, part: 0, stop: () => ctl.abort() };
        refresh();
        try { await books.get(id, { signal: ctl.signal, progress: (p) => { if (loading) { const was = loading.part; loading.part = p; if (p - was > 0.08) refresh(); } } }); } finally { loading = null; }
      }
      return save({ languages: [...new Set([...data.prefs.languages, id])] });
    },
    stopLoading() { loading?.stop(); return state(); },
    dropLanguage({ id } = {}) {
      const left = data.prefs.languages.filter((x) => x !== id);
      if (!left.length) throw Error('One language has to stay. To check nothing, turn the switch off.');
      const next = save({ languages: left });
      if (!books.list().find((b) => b.id === id)?.own) books.drop(id);
      return { ...next, languages: languages() };
    },
    addWord({ word } = {}) {
      const w = list([word], 1)[0];
      if (!w || /\s/.test(w)) throw Error('One word at a time, please.');
      persist({ mine: [w, ...data.mine.filter((x) => x !== w)].slice(0, MOST_WORDS) });
      reader?.change(prefs());
      return state();
    },
    dropWord({ word } = {}) { persist({ mine: data.mine.filter((x) => x !== word) }); reader?.change(prefs()); return state(); },
    dropNever({ mark } = {}) { persist({ never: data.never.filter((x) => x !== mark) }); reader?.change(prefs()); return state(); },
    /** For the box on the page to try it: the same checks, and nothing leaves the PC. */
    async tryOut({ text } = {}) {
      const found = await dictionary().check(String(text || '').slice(0, 1200), { caret: -1, people: [{ name: 'Paula Winter', address: '' }], mine: data.mine, never: data.never });
      if (!found) throw Error('My dictionary didn’t open. Try it again.');
      return found.map((m) => ({ from: (m.mark || [m.from])[0], to: (m.mark || [0, m.to])[1], kind: m.kind, fix: m.fix, a: m.from, b: m.to, serious: !!m.serious, who: m.who }));
    },
    clear() { drop(); return state(); },
  }, () => { if (!reader && words) { words.stop(); words = null; } });
  function drop() {
    stop();
    if (get('proof') || get('proofCloud')) { settings.set?.({ proof: false, proofCloud: false }); ctx.broadcast?.(); }
    db.list().forEach((r) => db.drop(r.id));
    for (const b of books.list()) if (b.here && !b.own) books.drop(b.id);
    load();
    sync();
    refresh();
  }

  const ADD = /^(?:add|put|save|keep) (?:the word )?[“"']?([\p{L}][\p{L}'’-]{1,40})[”"']? (?:to|in|into) (?:my (?:own )?words|(?:my|the|your) (?:dictionary|spell(?:ing)? ?check(?:er)?|proofreader))$/iu;
  const NEVER = /^(?:never|don['’]?t|do not|stop) mark(?:ing)? (?:the word [“"']?|[“"'])([\p{L}][\p{L}'’-]{1,40})[”"']?(?: again| any ?more)?$/iu;
  const ON = /^(?:check|proofread|correct) my (?:spelling|typing|writing|mistakes|texts?)(?: (?:while|when|as) i (?:write|type))$|^(?:mark|underline|show(?: me)?) my (?:spelling )?(?:mistakes|typos|errors) (?:while|when|as) i (?:write|type)$/i;
  const OFF = /^(?:stop|don['’]?t) (?:check(?:ing)?|proofread(?:ing)?|correct(?:ing)?|mark(?:ing)?|underlin(?:e|ing)) my (?:spelling|typing|writing|mistakes|typos|texts?)(?: (?:while|when|as) i (?:write|type))?$/i;
  const SHOW = /^(?:(?:bring up|open|show(?: me)?) (?:my |the |your )?)(?:proofreader|proofreading)(?: (?:page|settings|words))?$/i;
  voice(talk, 'proof', { order: 7.114, match(text, info = {}) {
    const said = text.trim().replace(/^(?:(?:hey )?bob[,! ]+)?(?:(?:can|could) you )?(?:please )?/i, '').replace(/(?:,? please)?[.?!]*$/i, '');
    const word = ADD.exec(said)?.[1] || NEVER.exec(said)?.[1], on = ON.test(said), off = OFF.test(said), show = SHOW.test(said);
    if (info.practice || !(word || on || off || show)) return;
    return { care: 'certain', run() {
      if (show) return home.open('proof'), true;
      if (off) { turn(false); tell('I don’t check your writing any more.'); return true; }
      if (broken) { home.open('proof'); tell('I can’t open what I kept for the proofreader. You can start afresh here.'); return true; }
      if (on) {
        if (!ctx.isWin) return tell('I can only do that on Windows.'), true;
        turn(true);
        tell(get('proofCloud') ? 'On. When you pause, I underline what looks wrong. A finished paragraph also goes to OpenAI.' : 'On. When you pause, I underline what looks wrong. Nothing leaves this PC.');
        return true;
      }
      const w = word.toLowerCase().replace(/[‘’]/g, "'");
      try { persist({ mine: [w, ...data.mine.filter((x) => x !== w)].slice(0, MOST_WORDS) }); } catch { tell('I couldn’t save that word.', 'error'); return true; }
      reader?.change(prefs());
      refresh();
      tell(`“${word}” is one of your words now. I won’t mark it.`);
      return true;
    } };
  } });

  load();
  const first = setTimeout(sync, ctx.proof?.soon ?? SOON_MS);
  first.unref?.();
  talk.on('stopped', () => { reader?.forget(); send?.off(); });
  ctx.onSettings?.(() => { if (heard !== `${get('proof')}${get('proofCloud')}`) { sync(); refresh(); } });
  const power = ctx.electron?.powerMonitor;
  const events = { 'lock-screen': () => { away.add('locked'); sync(); }, 'unlock-screen': () => { away.delete('locked'); sync(); }, suspend: () => { away.add('asleep'); sync(); }, resume: () => { away.delete('asleep'); sync(); } };
  for (const [name, fn] of Object.entries(events)) power?.on?.(name, fn);
  ctx.onQuit?.(() => {
    closing = true;
    clearTimeout(first);
    loading?.stop();
    stop();
    for (const [name, fn] of Object.entries(events)) power?.removeListener?.(name, fn);
  });
  return {
    /** A template has left a gap open, or the last one is filled. */
    sync,
    inside: { get reader() { return reader; }, get send() { return send; }, get card() { return card; }, state, turn },
    list: () => (data.id ? [{ id: data.id, at: data.at, name: 'Proofreader: your words and choices' }] : []),
    drop: (id) => { if (id && id === data.id) drop(); },
  };
};
