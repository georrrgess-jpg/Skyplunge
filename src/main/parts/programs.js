'use strict';
// The programs that Bob knows from the inside: where their buttons are and which keys press them. He looks around a new
// program by himself once they have said yes to that a single time, and only in one that he has just worked in. What he
// knows stands as rows under Memory. Looking opens nothing; opening the menus takes a yes of its own each time.
const path = require('node:path');
const { createHash } = require('node:crypto');
const { record, voice } = require('../daily/common');
const { forget } = require('../safe-file');
const { target, same, cancelled, scan } = require('../programs/discover');
const { build, revise, detail, route, signature, passive } = require('../programs/guide');
const { programName } = require('../window-picture');
const { key: keyOf, others } = require('../menus/names');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const titleOf = (g) => programName(g.exe);
const many = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const MOST = 30;
const ANSWER_MS = 3 * 60e3; // as long as an offer stays open, see ../packs/offer.js
const AGAIN_MS = 7 * 86400e3; // a question that nobody answered comes one more time, a week later
const BLOCKED = 'I can’t look into this one. I leave browsers, sign-in windows and programs that run as administrator alone.';
const GONE = 'This program is no longer in the list.';
const BUSY = 'I’m busy just now. Ask me again when I’m done.';
/** Whether he may look around by himself is not known until they have been asked: then `automatic` is there. */
const spare = () => ({ guides: [] });

module.exports = (ctx, { probe, wait = sleep, rest } = {}) => {
  const { settings, agent, talk, home, input, app } = ctx;
  const electron = ctx.electron?.safeStorage ? ctx.electron : require('electron');
  const db = record({ ...ctx, electron }, 'programs');
  const file = path.join(app.getPath('userData'), 'programs-private.json');
  const account = () => createHash('sha256').update(settings.key?.() || '').digest('hex');
  let owner = account(), generation = settings.keyGeneration, data, broken = false, revision = 0;
  let locked = false, quit = false, task, job, message = '';
  let wanted = null, open = null; // the program he would like to look at, and the question about it that waits for an answer
  let gone = null; // the one forgotten last, for "Undo"

  const own = () => !quit && (generation == null ? account() === owner : generation === settings.keyGeneration);
  const safe = () => !!electron.safeStorage?.isEncryptionAvailable?.();
  const allowed = () => own() && !locked && !broken && ctx.isWin && safe() && settings.get('learning') !== false &&
    settings.get('memory') !== false && !ctx.parts?.rewind?.watcher?.paused && !agent.approval && !talk.asked;
  const available = () => allowed() && !agent.running && !talk.by && !talk.jobs?.starting &&
    !talk.jobs?.submitting?.() && !talk.localTask?.();
  /** Why he cannot look around just now, in words for the user, or ''. */
  function why() {
    if (!ctx.isWin) return 'I can only look around programs on Windows.';
    if (settings.get('memory') === false) return 'Remembering is switched off, so I learn no programs either.';
    if (settings.get('learning') === false) return 'Learning is switched off in Settings.';
    if (broken) return 'I can’t read what I knew about your programs. It may belong to another Windows account.';
    return safe() ? '' : 'Windows can’t keep this safe on your PC, so I don’t keep it.';
  }
  const caption = (text) => talk.emit('local-caption', { kind: 'say', text });
  const refresh = () => home.tell('programs', {});
  const known = (g) => g.rows.filter((r) => !r.stale && !r.hidden && !r.risk);
  const count = (g) => ({ buttons: known(g).length, keys: known(g).filter((r) => r.keys).length });
  const sum = (g) => { const { buttons, keys } = count(g); return many(buttons, 'button') + (keys ? ` and ${many(keys, 'shortcut')}` : ''); };

  // --- what is kept ---------------------------------------------------------------------------------------------
  function load() {
    try {
      data = db.read()[owner] || spare();
      if (!Array.isArray(data.guides)) throw Error();
      broken = false;
    } catch { data = spare(); broken = true; }
  }
  function save(value, erase = false) {
    if (!own() || broken) throw Error(GONE);
    const records = db.read();
    if (!value.guides.length && value.automatic === undefined && !value.asked) delete records[owner];
    else records[owner] = value;
    if (Object.keys(records).length) db.put(records);
    else for (const v of db.list()) db.drop(v.id);
    data = value;
    revision++;
    if (erase) forget(file);
  }
  function store(g) {
    const others = data.guides.filter((x) => x.id !== g.id);
    if (others.length >= MOST) throw Error(`I know ${MOST} programs, and that is as many as I can keep. Let me forget one first.`);
    save({ ...data, guides: [g, ...others] }, true);
  }
  /** The ways to something in a program he knows, for ../video/follow.js. @param exe such as "gimp" */
  function way(exe, name) {
    const g = allowed() && data.guides.find((x) => x.exe?.toLowerCase().replace(/\.exe$/, '') === String(exe || '').toLowerCase().replace(/\.exe$/, ''));
    if (!g || !name) return [];
    const mine = [name, ...others(name)].map(keyOf);
    return known(g).filter((r) => mine.includes(keyOf(r.name))).slice(0, 3).map((r) => [...r.via, r.name]);
  }
  const find = (id) => {
    const g = own() && data.guides.find((x) => x.id === id);
    if (!g) throw Error(GONE);
    return g;
  };
  function drop(id) {
    if (!own() || !id || !data.guides.some((g) => g.id === id)) return;
    stop();
    job?.stop();
    gone = { owner, at: Date.now(), guide: data.guides.find((g) => g.id === id) };
    save({ ...data, guides: data.guides.filter((g) => g.id !== id) }, true);
    refresh();
  }
  /** Three jobs could be written down for a program once. They are skills now, on the page where the others stand. */
  function moveJobs() {
    const skills = ctx.parts?.skills?.store;
    if (!skills || !own() || broken || !data.guides.some((g) => g.jobs?.length)) return;
    const guides = data.guides.map((g) => {
      const left = (g.jobs || []).filter((j) => {
        const rows = j.steps.map((id) => g.rows.find((r) => r.id === id));
        if (!rows.length || !rows.every(Boolean)) return true;
        const lines = [`focus ${titleOf(g)}`, ...rows.flatMap((r) => (r.keys ? [`key ${r.keys.toLowerCase()}`] : [...r.via, r.name].map((n) => `press ${n}`)))];
        try { skills.add({ name: j.name, about: `A job in ${titleOf(g)}, from what I know about the program.`, lines, wordings: [], params: [] }); } catch { return true; }
        return false;
      });
      return left.length === (g.jobs || []).length ? g : { ...g, jobs: left };
    });
    if (guides.some((g, i) => g !== data.guides[i])) save({ ...data, guides });
  }

  // --- looking around -------------------------------------------------------------------------------------------
  function stop(text = '') {
    const was = task;
    task = null;
    was?.stop();
    message = text;
    if (was) refresh();
  }
  function begin(kind) {
    const no = why();
    if (no) throw Error(no);
    if (task || !available()) throw Error(BUSY);
    const op = { ...cancelled(), kind, revision };
    op.active = () => task === op && !op.stopped() && available() && revision === op.revision;
    return (task = op);
  }
  const status = (s) => { message = s; refresh(); };
  /** The program that comes to the front next. Bob's own windows are waited out, and Alt+Tab may settle first. */
  async function pick(op) {
    const { raw } = input;
    for (let i = 0; i < 120 && op.active(); i++) {
      await wait(100);
      if (!op.active()) break;
      const id = raw.foreground();
      if (!id || raw.ownWindow(id)) continue;
      await wait(480);
      if (!op.active()) break;
      if (Number(raw.foreground()) !== Number(id)) continue;
      const t = target(ctx, false, probe);
      if (!t) throw Error(BLOCKED);
      return t;
    }
    throw Error('No program came to the front, so I stopped. Try again, and switch to it right after.');
  }
  async function signOf(t) {
    try {
      const from = input.raw.programOf?.(t.hwnd)?.path;
      const icon = from && (await app.getFileIcon?.(from, { size: 'normal' }));
      const url = icon && !icon.isEmpty() ? icon.toDataURL() : '';
      return url.length < 40000 ? url : '';
    } catch { return ''; } // then its first letter stands there
  }
  /** @returns { ok, text } what came of it, in words for the user */
  async function look(op, { id } = {}) {
    let done = null;
    try {
      // Asked for by voice, it is the program in front. From his own window or bar they have to go there first.
      const at = op.said && input.raw.foreground?.();
      let t = at && !input.raw.ownWindow(at) ? target(ctx, false, probe) : null;
      if (!t && at && !input.raw.ownWindow(at)) throw Error(BLOCKED);
      if (!t) {
        status('I only look. Switch to the program now.');
        if (op.said) caption(message);
        t = await pick(op);
      }
      if (!op.active()) throw Error('I stopped looking around.');
      const previous = data.guides.find((g) => g.key === t.key), menus = op.kind === 'menus';
      if (menus && previous?.id !== id) throw Error('That was another program. Try again, and switch to the right one.');
      status(menus ? 'I’m looking into the menus. Please leave the mouse and the keys alone for a moment.' : 'I’m looking around.');
      const pages = await scan(ctx, t, op, { explore: menus, manual: true, active: op.active, rest, progress: (name) => status(`I’m looking into “${name}”.`) });
      if (!op.active() || !same(ctx, t)) throw Error('The window changed, so I stopped. Nothing was kept.');
      const guide = build(t, pages, previous);
      if (!guide || !known(guide).length) throw Error('This window shows me no buttons. Try the program’s main window.');
      const icon = await signOf(t);
      if (!op.active()) return { ok: false, text: '' };
      store(icon ? { ...guide, icon } : guide);
      done = { ok: true, id: guide.id, text: menus && pages.length === 1 ? 'There was no menu that I could open safely. I know what the window shows.' : `I know ${sum(guide)} in ${titleOf(guide)} now.` };
    } catch (e) {
      if (task !== op) return { ok: false, text: '' };
      done = { ok: false, text: /^(?:I |I’m |This |That |No |The |There |Remembering|Learning|Windows)/.test(e.message) ? e.message : 'I couldn’t look around this program. Try again with its main window in front.' };
    } finally {
      if (task === op) {
        task = null;
        op.stop();
        message = done?.text || '';
        refresh();
      }
    }
    return done;
  }

  // --- the rows under Memory --------------------------------------------------------------------------------
  const shown = (g) => ({ id: g.id, title: titleOf(g), version: /^\d/.test(g.version) ? g.version : '', at: g.at, icon: g.icon || '', use: g.use, ...count(g) });
  home.page('programs', {
    list: () => (moveJobs(), {
      on: data.automatic === true, asked: data.automatic !== undefined, why: why(), busy: task?.kind || '', message,
      programs: own() ? data.guides.map(shown) : [],
    }),
    show(id) {
      const g = find(id);
      return { ...shown(g), names: !!g.details, rows: g.rows.filter((r) => !r.stale && !r.risk).map((r) => ({ id: r.id, name: r.name, kind: r.kind, keys: r.keys, way: r.keys ? r.via.join(' › ') : route(r).split(' → ').slice(0, -1).join(' › '), hint: r.edit || r.hint, hidden: !!r.hidden })) };
    },
    learn() { return look(begin('page')); },
    /** Opens the menus one after the other and closes them again: only after a yes, see ../programs/discover.js. */
    menus({ id, confirm } = {}) {
      find(id);
      if (confirm !== true) throw Error('I open the menus only after your yes.');
      return look(begin('menus'), { id });
    },
    stop() { stop(); return true; },
    auto(on) {
      job?.stop();
      save({ ...data, automatic: on === true });
      return data.automatic;
    },
    use({ id, on } = {}) { const g = find(id); store(revise(g, { kind: 'overview', note: g.note, use: on === true, details: g.details })); return true; },
    names({ id, on } = {}) { const g = find(id); store(revise(g, { kind: 'overview', note: g.note, use: g.use, details: on === true })); return true; },
    hide({ id, row, on } = {}) {
      const g = find(id), r = g.rows.find((x) => x.id === row);
      if (!r) throw Error(GONE);
      store(revise(g, { kind: 'row', id: row, text: r.edit || '', hidden: on === true }));
      return true;
    },
    forget(id) { find(id); drop(id); return true; },
    back() {
      if (!gone || gone.owner !== owner || !own() || data.guides.some((g) => g.id === gone.guide.id)) throw Error('There is nothing to bring back.');
      store(gone.guide);
      gone = null;
      refresh();
      return true;
    },
  });

  // --- what is said -------------------------------------------------------------------------------------------------
  const nameKey = (s) => s.toLowerCase().replace(/[^\p{L}\d]+/gu, '');
  voice(talk, 'programs', { order: 7.132, match(text, info = {}) {
    const phrase = text.trim().toLowerCase().replace(/[‘’]/g, "'").replace(/^(?:(?:hey )?bob[,! ]+)?(?:please )?/, '').replace(/(?:,? please)?[.?!]*$/, '');
    const answered = open && Date.now() - open.at < ANSWER_MS && phrase === open.request.toLowerCase();
    const read = answered || /^(?:learn|get to know|(?:have|take) a look (?:around|round)|look (?:around|round)(?: in)?) (?:this|the current) (?:program|application|app)$/.test(phrase);
    const show = /^(?:open|show(?: me)?|bring up) (?:my |the |your )?program guides?$|^(?:show me |which |what )?(?:the )?programs (?:that )?(?:do )?you know(?: about| from the inside)?$/.test(phrase);
    const cancel = /^stop (?:learning (?:this|the) (?:program|app)|program learning|looking around(?: (?:in )?(?:this|the) (?:program|app))?)$/.test(phrase);
    const about = /^forget (?:what you(?:'ve learned| know| learned) about |the program )(.+?)$/.exec(phrase)?.[1];
    const lost = about && own() && data.guides.filter((g) => nameKey(titleOf(g)) === nameKey(about));
    if (info.practice || !(read || show || cancel || lost?.length)) return;
    const who = owner;
    return { care: 'certain', async run() {
      if (answered) {
        open = null;
        save({ ...data, automatic: true });
      } else if (!['typed', 'spoken'].includes(info.direct) || info.wasAsked || !own() || owner !== who || talk.by || agent.approval || talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) {
        caption('Ask me directly when you’re ready.');
        return true;
      }
      if (cancel) {
        stop();
        caption('Okay, I stopped looking around.');
      } else if (show) home.open('programs');
      else if (lost?.length) {
        for (const g of lost) drop(g.id);
        caption(`Forgotten. I know nothing about ${titleOf(lost[0])} any more.`);
      } else {
        let op;
        try { op = begin('look'); } catch (e) { caption(e.message); return true; }
        op.said = true;
        const { ok, text: line } = await look(op);
        if (line) caption(answered && ok ? `${line} From now on I do this by myself in programs that are new to me. You find them under Memory.` : line);
      }
      return true;
    } };
  } });

  // --- by himself, in a program that he works in ----------------------------------------------------------------------
  // Nothing watches which window is in front. Only a job of theirs that reached a control of a program can lead here,
  // once for each program and each of its versions.
  function active(mine) {
    return mine && job === mine && !mine.stopped() && !task && agent.running && !agent.by && !talk.by &&
      (!input.share || Number(input.foreground?.()) === Number(input.raw?.foreground?.())) &&
      !agent.halted && !agent.refused && allowed() && !agent.trail?.noReplay;
  }
  /** Asked once, when the first job in a program that is new to him is over. No answer: one more time, a week later. */
  const mayAsk = () => {
    const asked = data.asked || [];
    return data.automatic === undefined && !open && asked.length < 2 && Date.now() - (asked.at(-1) || 0) > AGAIN_MS && settings.get('forward') !== 'quiet';
  };
  function observe(missed = '') {
    const mine = job;
    if (!active(mine) || mine.reading || mine.seen.size >= 4) return;
    if (!data.automatic) {
      if (missed || wanted || !mayAsk()) return;
      const t = target(ctx, true, probe);
      if (t && !data.guides.some((g) => g.key === t.key)) wanted = t;
      return;
    }
    const t = target(ctx, !missed, probe);
    if (!t || !same(ctx, t)) return;
    const old = data.guides.find((g) => g.key === t.key);
    if (!missed && (old || mine.seen.has(t.key) || data.guides.length >= MOST)) return;
    if (missed && (!old || !old.use || !old.rows.some((r) => [r.name, r.keys, r.access].some((x) => x && x.toLowerCase() === missed.toLowerCase())))) return;
    if (missed) {
      const stale = build(t, [], old, missed);
      if (stale) store(stale);
    }
    mine.seen.add(t.key);
    const rev = revision;
    const still = () => active(mine) && data.automatic && revision === rev;
    mine.reading = scan(ctx, t, mine, { active: still }).then(async (pages) => {
      if (!still() || !same(ctx, t)) return;
      // Names that could come from a document or a person are left out as long as nobody has looked at the list.
      for (const p of pages) p.items = passive(p.items);
      const g = build(t, pages, old, missed);
      if (!g || (!old && (g.rows.length < 3 || !g.rows.some((r) => r.toolbar || r.kind === 'Menu item' || r.kind === 'Tab')))) return;
      const icon = g.icon ? '' : await signOf(t);
      if (!still()) return;
      store(icon ? { ...g, icon } : g);
      refresh();
    }).catch(() => {}).finally(() => { mine.reading = null; });
  }
  function askAbout(t) {
    const name = titleOf(t), question = `Shall I have a look around ${name}, and around other programs that are new to me? It takes a few seconds, and I only look.`;
    ctx.parts?.forward?.mention?.('', { still: () => own() && allowed() && !task && mayAsk(), wait: 90e3, offer: {
      question, request: `Have a look around ${name}`, learn: false,
      said() { open = { request: this.request, at: Date.now() }; save({ ...data, asked: [...(data.asked || []), Date.now()] }); },
      no() { open = null; if (own()) save({ ...data, automatic: false }), refresh(); },
    } });
  }
  agent.on('begin', ({ by } = {}) => {
    if (task) stop();
    job?.stop();
    wanted = null;
    job = !by && !talk.by && (!talk.jobs?.starting || talk.jobs.starting.said) ? { ...cancelled(), seen: new Set() } : null;
  });
  agent.on('op', (cmd) => {
    if (!['press', 'click', 'menu', 'set', 'list', 'focus', 'double', 'choose'].includes(cmd?.op)) return;
    try { observe(); } catch {}
  });
  agent.on('program-miss', ({ cmd } = {}) => {
    try {
      const label = cmd?.names?.[0] || cmd?.label || cmd?.combos?.[0]?.join('+');
      if (typeof label === 'string' && label.trim()) observe(label.trim());
    } catch {}
  });
  agent.on('finished', () => {
    const t = job && !job.stopped() && !agent.halted && !agent.refused && wanted;
    job?.stop();
    job = wanted = null;
    if (t && mayAsk()) askAbout(t);
  });
  agent.programGuide = (front, wish, has = new Set(), more = false) => {
    try {
      if (!active(job) || !front?.id || Number(front.id) !== Number(input.raw?.foreground?.())) return [];
      if (/\b(?:this|the current) (?:program|app|application|toolbar|menu|window)\b/i.test(wish)) observe();
      if (!data.guides.some((g) => g.use && g.exe === front.exe)) return [];
      const t = target(ctx, false, probe);
      if (!t || Number(front.id) !== t.hwnd || !same(ctx, t)) return [];
      const guide = data.guides.find((g) => g.key === t.key);
      if (!guide) return [];
      const text = detail(guide, wish, more), key = 'program ' + signature(t.key + text);
      if (!text || has.has(key)) return [];
      agent.outside?.hear(text);
      return [{ key, text }];
    } catch { return []; }
  };

  // --- when it has to end -------------------------------------------------------------------------------------------
  function halt() { stop(); job?.stop(); job = wanted = null; }
  function reset() {
    halt();
    open = gone = null;
    revision++;
    owner = account();
    generation = settings.keyGeneration;
    load();
    refresh();
  }
  load();
  talk.on('account-changed', reset);
  talk.on('stopped', halt);
  talk.on('state', ({ state }) => { if (state === 'off') halt(); });
  ctx.onSettings?.(() => { if (!own() || owner !== account()) reset(); else { if (!allowed()) halt(); refresh(); } });
  const lock = () => { locked = true; halt(); }, unlock = () => { locked = false; refresh(); };
  const events = { 'lock-screen': lock, 'unlock-screen': unlock, suspend: lock, resume: unlock };
  for (const [name, fn] of Object.entries(events)) electron.powerMonitor?.on?.(name, fn);
  ctx.onQuit?.(() => {
    quit = true;
    halt();
    for (const [name, fn] of Object.entries(events)) electron.powerMonitor?.removeListener?.(name, fn);
  });
  return { way, list: () => (own() ? data.guides.map((g) => ({ id: g.id, at: g.at, name: titleOf(g) })) : []), drop };
};
