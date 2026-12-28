'use strict';
// One private review per account. Renderer actions refer to a version, group
// or paragraph. Filenames come from Windows' own chooser or from the door of
// Documents, never from the page. Never expose source text to ordinary
// messages, job history or a general-purpose agent.
// One pass builds on the other: what was kept of the last one is the text that
// the next one starts from (`layers`), and the copy holds all of them.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { page, voice, record } = require('../daily/common');
const { forget } = require('../safe-file');
const { command } = require('../manuscript/voice');
const { browse, overview, loc } = require('../manuscript/map');
const { settings, split, projected, TASKS } = require('../manuscript/plan');
const { mend, tally } = require('../manuscript/notice');
const { example } = require('../manuscript/example');
const documents = require('../manuscript/documents');
const crew = require('../crew/manuscript');

const expired = () => Error('Something changed in the meantime. Look at it once more.');
const pending = () => Error('Let me finish this first, or stop it.');
const some = (items) => items.filter(Boolean).length;
const shown = (e) => e?.code === 'budget' ? 'I stopped at your spending limit. You can raise it under Cost.' :
  e?.code || e?.name === 'ApiError' ? 'That didn’t work. Check that you are online and the file is still there, then try again.' :
    e?.message || 'That didn’t work. Try it again.';
const fresh = (source, spec, layers = []) => ({
  id: randomUUID(), at: Date.now(), file: source.file, hash: source.hash, spec,
  parts: [], seams: [], usd: 0, excluded: [], accepted: [], stage: 'chapters', layers,
});
const PAGE = 240; // paragraphs of one chapter that the reader gets at a time

module.exports = (ctx) => {
  const { home, talk, agent } = ctx;
  const dialog = () => ctx.electron?.dialog || require('electron').dialog;
  const account = () => createHash('sha256').update(ctx.settings.key?.() || '').digest('hex');
  const file = path.join(ctx.app.getPath('userData'),'manuscript-private.json');
  const vault = record(ctx, 'manuscript');
  let owner = account(), source, preview, state, tasks, ticket, operation, stored, saveTimer, intent, watch, given = null;
  let grounds = []; // the text that each pass started from: the original first
  let revision = 0, focus, message = '', transient = false, checking = false, stale = false;
  const ground = () => grounds.at(-1);
  const active = () => source && (preview || ground());
  const inform = () => { if (visit.active()) home.tell('manuscript', { refresh: true }); };
  const revise = () => { revision++; ticket = null; };
  const update = () => { revise(); inform(); };
  const current = (data) => {
    if (owner !== account() || !source || data?.revision !== revision || stale) throw expired();
  };
  const group = (kind) => state.accepted.includes(kind) ? 'accept' : 'track';
  const included = ({ result, excluded }) => {
    const out = new Set(excluded);
    return result.edits.filter((_,i) => !out.has(i));
  };
  const selected = () => included(state);
  const finished = () => state?.stage === 'done';
  /** The passes so far, each with the text that it started from. */
  const steps = () => [...state.layers, state].map((s,i) => ({ map: grounds[i], edits: included(s), accepted: s.accepted }));
  async function climb(map, layers, signal) {
    const all = [map];
    for (const [i,layer] of layers.entries()) all.push(await documents.index(projected(all[i],included(layer),i),signal));
    return all;
  }

  function load() {
    stored = undefined;
    transient = false;
    try {
      const saved = vault.read()[owner];
      if (saved?.id && saved.file && saved.hash && saved.spec && saved.parts && saved.seams) stored = { layers: [], ...saved };
    } catch { transient = true; }
  }
  function store(value) {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (value && !value.file) return; // the ready example
    stored = value;
    try {
      const records = vault.read();
      if (value) records[owner] = value;
      else delete records[owner];
      if (Object.keys(records).length) vault.put(records);
      else vault.list().forEach((item) => vault.drop(item.id));
      // Do not let the automatic backup resurrect a discarded review.
      if (!value) forget(file);
      transient = false;
    } catch { transient = true; }
  }
  function checkpoint() {
    if (!state) return;
    if (state.stage === 'done' || !operation) store(state);
    else if (!saveTimer) {
      saveTimer = setTimeout(() => store(state), 1100);
      saveTimer.unref?.();
    }
  }
  function stop(reason = '') {
    ticket = null;
    const old = operation;
    if (!old) return;
    operation = null;
    old.controller.abort();
    if (old.type === 'running') checkpoint();
    message = reason || 'Stopped. Go on whenever you like: what is done stays done.';
    update();
  }
  function clear() {
    stop();
    source = preview = state = tasks = ticket = focus = undefined;
    grounds = [];
    stale = false;
    message = '';
    revise();
  }
  const issues = () => !finished() ? [] :
    [...state.parts.flatMap((part) => part.issues), ...state.result.issues, ...state.seams.flat()];
  function review() {
    if (!state) return null;
    const done = finished();
    const groups = new Map(), excluded = new Set(state.excluded);
    if (done) state.result.edits.forEach((edit,i) => {
      const kind = edit.kind;
      if (!groups.has(kind)) groups.set(kind, { kind, total: 0, included: 0, mode: group(kind) });
      const entry = groups.get(kind);
      entry.total++;
      if (!excluded.has(i)) entry.included++;
    });
    return {
      job: state.spec.job, target: state.spec.target, stage: state.stage, usd: state.usd,
      parts: tasks.length, completed: some(state.parts), seams: crew.batches(tasks), checked: some(state.seams),
      earlier: state.layers.map((l) => ({ job: l.spec.job, included: included(l).length })),
      summary: done ? state.result.summary : '', groups: [...groups.values()], issues: issues().length,
      skipped: state.parts.reduce((n,p) => n + (p?.skipped || 0),0),
      included: done ? selected().length : 0, total: done ? state.result.edits.length : 0,
      all: done ? selected().length + state.layers.reduce((n,l) => n + included(l).length,0) : 0,
    };
  }
  function view() {
    if (owner !== account()) throw expired();
    const map = active(), pages = finished() ? ground() : map, tally1 = new Map(); // in a review one reads what it started from
    if (finished()) for (const e of state.result.edits) if (!e.order) tally1.set(pages.ps[Math.max(0,e.i)].chapter,(tally1.get(pages.ps[Math.max(0,e.i)].chapter) || 0) + 1);
    const result = {
      revision, message, transient, stale, intent, focus, busy: operation?.type || '', review: review(),
      saved: !state && stored ? { name: path.basename(stored.file), at: stored.at, done: stored.stage === 'done' } : null,
      given: !!given,
      doc: source ? { name: source.name, map: overview(map), original: overview(source.map), proposed: !!preview, example: !source.file,
        chapters: pages.chapters.map((c,k) => ({ label: c.label, words: c.words, i: c.i, n: tally1.get(k) || 0 })), noticed: tally(map.noticed || []),
        plain: mend(map,map.noticed || []).length } : null,
    };
    intent = null;
    return result;
  }

  async function exclusive(type, check, work) {
    if (operation) throw pending();
    const task = operation = { type, controller: new AbortController() };
    const { signal } = task.controller;
    const valid = () => {
      signal.throwIfAborted();
      if (task !== operation || owner !== account()) throw expired();
      check();
    };
    try {
      valid();
      return await work(signal,valid);
    } catch (e) {
      if (task === operation) throw Error(shown(e));
      throw expired();
    } finally { if (operation === task) operation = null; }
  }

  async function project(signal, valid) {
    const edits = selected();
    const map = edits.length ? await documents.index(projected(ground(),edits,state.layers.length),signal) : null;
    valid();
    preview = map;
    focus = undefined;
  }
  async function open(file, check, resume) {
    await exclusive('reading',check,async (signal,valid) => {
      const next = await documents.open(file,signal);
      valid();
      const same = next.hash === source?.hash && next.file === source.file;
      if (same && !resume) { source = { ...next, map: source.map }; stale = false; message = ''; revise(); return; }
      const changed = !!source && source.file === file && !same;
      const checkpoint = resume && stored?.hash === next.hash ? stored : null;
      const rise = checkpoint ? await climb(next.map,checkpoint.layers,signal) : [next.map];
      const parts = checkpoint ? tasksOf(rise.at(-1),checkpoint.spec) : null;
      valid();
      source = next;
      grounds = rise;
      tasks = parts;
      state = checkpoint;
      preview = ticket = focus = undefined;
      stale = false;
      message = changed || (resume && !state) ? 'The file was changed, so I read it again. My suggestions for the older one no longer fit.' : '';
      if (stored?.file === file && stored.hash !== next.hash) store(null);
      if (state?.stage === 'done') await project(signal,valid);
      revise();
      ctx.parts?.documents?.used?.({ tool: 'manuscript', name: source.name, files: [source.file] });
    });
    return view();
  }

  const tasksOf = (map, spec) => spec.job === 'plain' ? [{}] : split(map,spec);

  // Detect replacements as well as in-place saves. Recheck the hash regardless
  // of timestamps before any upload, resume or export.
  async function refresh() {
    if (checking || !visit.active() || !source?.file || (operation && operation.type !== 'running')) return;
    checking = true;
    const was = source;
    try {
      const diff = await documents.stamp(was.file) !== was.stamp;
      if ((!diff && !stale) || source !== was || !visit.active() || (operation && operation.type !== 'running')) return;
      stop();
      stale = true;
      await open(was.file, () => { if (!visit.active()) throw expired(); }, false);
      inform();
    } catch {
      if (source === was && visit.active() && message !== 'I can’t find the file any more, or it is open somewhere else. Close it there and read it again.') {
        stop();
        stale = true;
        message = 'I can’t find the file any more, or it is open somewhere else. Close it there and read it again.';
        update();
      }
    } finally { checking = false; }
  }

  function watchSource() {
    if (watch) return;
    watch = setInterval(refresh, 1800);
    watch.unref?.();
    refresh();
  }
  /** The ready example: a short handbook with a few things to find in it. It is never kept. */
  function showExample(map) {
    source = { file: '', name: example().name, hash: '', stamp: '', map };
    preview = state = tasks = ticket = focus = undefined;
    grounds = [map];
    stale = false;
    message = '';
    revise();
  }
  function leave() {
    clearInterval(watch);
    watch = null;
    stop();
    ticket = null;
  }

  /** Whether something of the last pass was kept, so that the next one goes on from there. */
  const built = () => finished() && (selected().length > 0 || state.layers.length > 0);
  /** The text that a new pass starts from. An unfinished one counts for nothing, the ones before it do. */
  const base = ({ original }) => original ? grounds[0] : finished() ? active() : ground();
  function begin(spec, original) {
    const keeps = !original && state ? [...state.layers, ...(finished() && selected().length ? [slim(state)] : [])] : [];
    grounds = original ? [grounds[0]] : finished() && selected().length ? [...grounds,preview] : grounds;
    state = fresh(source,spec,keeps);
    preview = focus = undefined;
  }
  /** What stays of a pass once the next one has begun: its decisions, without what only it needed. */
  const slim = ({ spec, result, excluded, accepted, usd, parts, seams }) => ({ spec, result, excluded, accepted, usd, stage: 'done',
    parts: parts.map((p) => ({ summary: '', edits: [], issues: p.issues, skipped: p.skipped })), seams });

  /** Time and price of every job, worked out here before anybody asks. */
  function prices(data) {
    current(data);
    const from = base({}), out = {};
    for (const job of Object.keys(TASKS)) {
      try {
        const spec = settings(from,{ job, request: ['fact','chapter'].includes(job) ? 'x' : '', target: job === 'shorten' ? Math.max(1,Math.floor(from.summary.words * 0.75)) : undefined, anchor: from.chapters.length - 1 });
        const { usd, seconds } = crew.estimate(ctx,split(from,spec),spec);
        out[job] = { usd, seconds };
      } catch (e) { out[job] = { no: e.message }; }
    }
    return { prices: out, hasKey: !!ctx.settings.key(), words: from.summary.words };
  }

  async function estimate(data, check) {
    current(data);
    if (data.resume && (!state || state.stage === 'done')) throw expired();
    if (!source.file) throw Error('This is only an example. Open a text of your own for that.');
    const from = data.resume ? ground() : base(data);
    const spec = data.resume ? state.spec : settings(from,data);
    const parts = data.resume ? tasks : split(from,spec);
    await exclusive('checking',check,async (signal,valid) => {
      await documents.verify(source,signal);
      valid();
      current(data);
    });
    const price = crew.estimate(ctx,parts,spec,data.resume ? state : undefined);
    const token = randomUUID();
    ticket = { token, parts, spec, price, resume: !!data.resume, original: !!data.original, until: Date.now() + 180000 };
    return { ...price, token, builds: !data.resume && !data.original && built(), replaces: !!stored && !data.resume && !(!data.original && built()), allowProtected: spec.allowProtected, job: spec.job, target: spec.target };
  }

  async function start(data, check) {
    current(data);
    const grant = ticket;
    if (!grant || grant.token !== data.token || Date.now() > grant.until) throw Error('Look at the time and the price once more before you start.');
    if (operation) throw pending();
    ticket = null;
    const { price, spec, parts } = grant;
    if (!ctx.settings.key()) throw Error('This needs your OpenAI key. You can add it in Settings.');
    if (!(agent.spent < agent.limit)) throw Error('Your spending limit is reached. You can raise it under Cost.');
    if (JSON.stringify(price.choice) !== JSON.stringify(crew.choose(ctx))) throw Error('The pace was changed. Look at the time and the price once more.');
    await exclusive('checking',check,async (signal,valid) => {
      await documents.verify(source,signal);
      valid();
      current(data);
      check(true);
    });
    check(true);
    if (!grant.resume) {
      begin(spec,grant.original);
      tasks = parts;
      store(state);
    }
    message = '';
    const job = state;
    const running = exclusive('running',check,async (signal,valid) => {
      await crew.run({ ctx, map: ground(), spec, tasks, state: job, choice: price.choice, workers: price.workers, signal, valid,
        async beforeRequest() {
          const currentSource = source;
          if (await documents.stamp(currentSource.file,signal) !== currentSource.stamp)
            throw Error('The file was changed while I was at it. Look at the new text before you go on.');
        },
        update(stage) {
          if (stage !== 'done') {
            job.stage = stage;
            checkpoint();
            update();
          }
        },
      });
      await documents.verify(source,signal);
      valid();
      await project(signal,valid);
      job.stage = 'done';
    });
    revise();
    running.catch((e) => {
      if (state === job && !operation && !message) message = shown(e);
    }).finally(() => {
      if (state !== job || operation) return;
      checkpoint();
      update();
    });
    return view();
  }

  function groupRows({ kind, offset = 0 }) {
    if (state?.stage !== 'done') throw expired();
    const list = kind === 'issues' ? issues() : state.result.edits.map((e,k) => ({ ...e,k })).filter((e) => e.kind === kind);
    const start = Math.max(0,Math.trunc(offset) || 0), map = ground();
    return { total: list.length, rows: list.slice(start,start+12).map((r) => ({
      k: r.k, reason: r.reason, text: r.text, excluded: state.excluded.includes(r.k),
      at: r.i >= 0 ? loc(map,r.i) : null, other: r.j >= 0 ? loc(map,r.j) : null,
      before: r.id ? map.ps[r.i].text : r.order ? map.chapters.map((c) => c.label).join('\n') : '',
    })) };
  }

  /** A piece of the text as it is read: with the changes of this round in it, or with what I noticed. @param at `i` a paragraph, or `from` where the piece begins */
  function read({ from = 0, i }) {
    const reviewing = finished(), map = reviewing ? ground() : active(), end = map.ps.length - 1;
    const at = Number.isInteger(i) && map.ps[i] ? Math.floor(i / PAGE) * PAGE : Math.max(0,Math.min(end,Math.trunc(from) || 0)), last = Math.min(end,at + PAGE - 1);
    const edits = new Map(), added = new Map(), out = new Set(state?.excluded);
    if (reviewing) state.result.edits.forEach((e,k) => {
      const told = { k, kind: e.kind, text: e.text, reason: e.reason, mode: out.has(k) ? 'omit' : group(e.kind) };
      if (e.id) edits.set(e.i,told);
      else if (!e.order) added.set(e.i,[...(added.get(e.i) || []),told]);
    });
    const noticed = reviewing ? [] : (map.noticed || []).map((x,n) => ({ ...x, n }));
    return { from: at, next: last < end ? last + 1 : null, total: end + 1,
      before: at === 0 ? added.get(-1) || [] : [],
      rows: map.ps.slice(at,last + 1).filter((p) => p.text.trim() || added.has(p.i)).map((p) => ({ i: p.i, text: p.lock === 'Private value' ? '' : p.text, level: p.level, lock: p.lock,
        page: p.page, edit: edits.get(p.i), added: added.get(p.i) || [], marks: noticed.filter((x) => x.i === p.i) })) };
  }
  /** One kind of what I noticed, as a list to go through. */
  function noticed({ kind, offset = 0 }) {
    const map = active(), all = (map.noticed || []).map((x,n) => ({ ...x,n })).filter((x) => x.kind === kind), start = Math.max(0,Math.trunc(offset) || 0);
    return { total: all.length, rows: all.slice(start,start + 40).map(({ n,i,j,word,fix,say,other }) => ({ n,i,j,word,fix,say,other,at: loc(map,i) })) };
  }
  /** The next change after one, or the one before it, in the order of the text. */
  function step({ k, by = 1 }) {
    if (state?.stage !== 'done') throw expired();
    const all = state.result.edits.map((e,n) => ({ k: n,i: e.i ?? -1,order: e.order })).filter((e) => !e.order).sort((a,b) => a.i - b.i || a.k - b.k);
    const at = all.findIndex((e) => e.k === k);
    return all.length ? { ...all[at < 0 ? 0 : (at + (by < 0 ? -1 : 1) + all.length) % all.length], n: all.length } : null;
  }
  /** The plain mistakes put right on this PC, as a pass that costs nothing. */
  async function plain(data, check) {
    current(data);
    const from = base({}), edits = mend(from,from.noticed || []);
    if (!edits.length) throw Error('There are no plain mistakes left to put right.');
    await exclusive('mapping',check,async (signal,valid) => {
      if (source.file) await documents.verify(source,signal);
      valid();
      current(data);
      begin({ job: 'plain', request: '', allowProtected: false },false);
      tasks = [{}];
      Object.assign(state,{ stage: 'done', parts: [{ summary: '', edits: [], issues: [], skipped: 0 }], seams: [[]],
        result: { edits, issues: [], summary: edits.length === 1 ? 'One plain mistake put right.' : 'Plain mistakes put right in ' + edits.length + ' passages.' } });
      await project(signal,valid);
      checkpoint();
      revise();
    });
    return view();
  }
  /** Takes the last pass back, with everything in it. The one before it is there again, with its decisions. */
  async function undo(data, check) {
    current(data);
    if (!finished()) throw expired();
    await exclusive('mapping',check,async (signal,valid) => {
      const last = state.layers.at(-1);
      if (!last) {
        if (source.file) store(null);
        state = preview = tasks = undefined;
        grounds = [source.map];
      } else {
        state = { ...fresh(source,last.spec,state.layers.slice(0,-1)), ...last };
        grounds = grounds.slice(0,-1);
        tasks = tasksOf(ground(),state.spec);
        await project(signal,valid);
        checkpoint();
      }
      revise();
    });
    return view();
  }

  async function decide(data,check) {
    current(data);
    const { kind, mode, k } = data;
    if (state?.stage !== 'done' || !['track','accept','omit','include'].includes(mode)) throw expired();
    const ids = state.result.edits.flatMap((r,i) => r.kind === kind && (k == null || i === k) ? [i] : []);
    if (!ids.length || (k != null && ['track','accept'].includes(mode))) throw expired();
    const old = state;
    const omitted = new Set(old.excluded), accepted = new Set(old.accepted);
    if (mode === 'accept') accepted.add(kind);
    if (mode === 'track') accepted.delete(kind);
    for (const id of ids) mode === 'omit' ? omitted.add(id) : omitted.delete(id);
    await exclusive('mapping',check,async (signal,valid) => {
      const next = { ...old, excluded: [...omitted], accepted: [...accepted] };
      const edits = next.result.edits.filter((_,i) => !omitted.has(i));
      const map = edits.length ? await documents.index(projected(ground(),edits,next.layers.length),signal) : null;
      valid();
      current(data);
      state = next;
      preview = map;
      focus = undefined;
      checkpoint();
      revise();
    });
    return view();
  }

  async function save(data, check) {
    current(data);
    if (!built()) throw expired();
    if (!source.file) throw Error('This is only an example. Open a text of your own for that.');
    // Tracked, or worked in: for all rounds alike. What was refused stays refused.
    if (['track','accept'].includes(data.way)) {
      const all = ({ result }) => data.way === 'accept' ? [...new Set(result.edits.map((e) => e.kind))] : [];
      state = { ...state, accepted: all(state), layers: state.layers.map((l) => ({ ...l, accepted: all(l) })) };
      checkpoint();
    }
    return exclusive('saving',check,async (signal,valid) => {
      const { canceled, filePath } = await dialog().showSaveDialog(home.window(), {
        title: 'Save a reviewed Word copy', defaultPath: path.parse(source.name).name + ' – reviewed.docx',
        properties: ['dontAddToRecent'], filters: [{ name: 'Word document', extensions: ['docx'] }],
      });
      valid();
      if (canceled || !filePath) return null;
      current(data);
      const target = /\.docx$/i.test(filePath) ? filePath : filePath + '.docx';
      return documents.exportCopy(source,target,{ allowProtected: [...state.layers,state].some((s) => s.spec.allowProtected) },steps(),signal,() => {
        valid();
        current(data);
      });
    });
  }

  const visit = page(ctx,'manuscript',{
    view() { watchSource(); return view(); },
    async choose(_,check) {
      if (operation) throw pending();
      const { canceled, filePaths } = await dialog().showOpenDialog(home.window(), {
        title: 'Choose a long text', properties: ['openFile','dontAddToRecent'],
        filters: [{ name: 'Word or plain text', extensions: ['docx','txt'] }],
      });
      check();
      if (canceled || !filePaths?.length) return null;
      return open(filePaths[0],check,false);
    },
    restore(_,check) {
      if (!stored) throw expired();
      return open(stored.file,check,true);
    },
    refresh(_,check) {
      if (!source?.file) throw expired();
      return open(source.file,check,false);
    },
    browse(data) { current(data); return browse(active(),data); },
    passage(data) {
      current(data);
      const map = active();
      const p = data.original && preview ? map.ps.find((row) => row.id === ground().ps[data.i]?.id) : map.ps[data.i];
      if (!Number.isInteger(data.i) || !p) throw expired();
      focus = p.i;
      return { ...loc(map,p.i), text: p.text, previous: map.ps[p.i-1]?.text.slice(-360), next: map.ps[p.i+1]?.text.slice(0,360) };
    },
    group(data) { current(data); return groupRows(data); },
    read(data) { current(data); return read(data); },
    noticed(data) { current(data); return noticed(data); },
    step(data) { current(data); return step(data); },
    prices, decide, estimate, start, save, plain, undo,
    given(_,check) {
      const file = given;
      given = null;
      return file ? open(file,check,!!stored && stored.file === file) : view();
    },
    async sample(_,check) {
      await exclusive('reading',check,async (signal,valid) => {
        const map = await documents.index(example().paragraphs,signal);
        valid();
        showExample(map);
      });
      return view();
    },
    pause() { stop(); return view(); },
    close() { clear(); return view(); },
    forget() { drop(stored?.id); return view(); },
  },leave);

  function drop(id) {
    if (!id || stored?.id !== id || owner !== account()) return;
    if (state?.id === id) clear();
    store(null);
    if (transient) throw Error('I couldn’t delete that. Try again.');
    update();
  }
  function reset() {
    if (visit.active()) home.tell('manuscript',{ expired: true });
    visit.close();
    clear();
    intent = null;
    owner = account();
    load();
  }
  voice(talk,'manuscript',{ order: 7.13, match(text, info = {}) {
    const request = !info.practice && command(text);
    if (!request) return;
    const who = owner;
    return { care: 'certain', run() {
      if (!['spoken','typed'].includes(info.direct) || who !== owner || who !== account() || info.wasAsked || agent.approval ||
          talk.jobs?.starting || talk.jobs?.submitting?.() || talk.localTask?.()) return true;
      if (request.pause) {
        stop();
        return true;
      }
      intent = request;
      home.open('manuscript');
      inform();
      return true;
    } };
  } });
  load();
  talk.on('stopped', () => stop());
  talk.on('account-changed',reset);
  ctx.onSettings?.(() => { if (account() !== owner) reset(); });
  const power = ctx.electron?.powerMonitor;
  const halt = () => stop();
  power?.on?.('lock-screen',halt);
  power?.on?.('suspend',halt);
  ctx.onQuit?.(() => {
    leave();
    power?.removeListener?.('lock-screen',halt);
    power?.removeListener?.('suspend',halt);
  });
  return {
    list: () => stored && owner === account() ? [{ id: stored.id, at: stored.at, name: 'Review of a long text' }] : [],
    drop,
    give(files) { given = files[0]; },
  };
};
