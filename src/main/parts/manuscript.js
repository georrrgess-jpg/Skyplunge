'use strict';
// One private review per account. Renderer actions refer to a version, group
// or paragraph. Only native pickers can supply filenames. Never expose source
// text to ordinary messages, job history or a general-purpose agent.
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { page, voice, record } = require('../daily/common');
const { forget } = require('../safe-file');
const { command } = require('../manuscript/voice');
const { browse, overview, loc } = require('../manuscript/map');
const { settings, split, projected } = require('../manuscript/plan');
const documents = require('../manuscript/documents');
const crew = require('../crew/manuscript');

const expired = () => Error('This review changed. Open the current version and try again.');
const pending = () => Error('Finish or pause the current step first.');
const done = (items) => items.filter(Boolean).length;
const shown = (e) => e?.code === 'budget' ? 'Paused at the session spending limit.' :
  e?.code || e?.name === 'ApiError' ? 'The step didn’t finish. Check the document and your connection, then try again.' :
    e?.message || 'The step didn’t finish.';
const fresh = (source, spec) => ({
  id: randomUUID(), at: Date.now(), file: source.file, hash: source.hash, spec,
  parts: [], seams: [], usd: 0, excluded: [], accepted: [], stage: 'chapters',
});

module.exports = (ctx) => {
  const { home, talk, agent } = ctx;
  const dialog = () => ctx.electron?.dialog || require('electron').dialog;
  const account = () => createHash('sha256').update(ctx.settings.key?.() || '').digest('hex');
  const file = path.join(ctx.app.getPath('userData'),'manuscript-private.json');
  const vault = record(ctx, 'manuscript');
  let owner = account(), source, preview, state, tasks, ticket, operation, stored, saveTimer, intent, watch;
  let revision = 0, focus, message = '', transient = false, checking = false, stale = false;
  const active = () => source && (preview || source.map);
  const inform = () => { if (visit.active()) home.tell('manuscript', { refresh: true }); };
  const revise = () => { revision++; ticket = null; };
  const update = () => { revise(); inform(); };
  const current = (data) => {
    if (owner !== account() || !source || data?.revision !== revision || stale) throw expired();
  };
  const group = (kind) => state.accepted.includes(kind) ? 'accept' : 'track';
  const selected = () => {
    const excluded = new Set(state.excluded);
    return state.result.edits.filter((_,i) => !excluded.has(i));
  };

  function load() {
    stored = undefined;
    transient = false;
    try {
      const saved = vault.read()[owner];
      if (saved?.id && saved.file && saved.hash && saved.spec && saved.parts && saved.seams) stored = saved;
    } catch { transient = true; }
  }
  function store(value) {
    clearTimeout(saveTimer);
    saveTimer = null;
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
    message = reason || 'Paused. You can continue from the last completed section.';
    update();
  }
  function clear() {
    stop();
    source = preview = state = tasks = ticket = focus = undefined;
    stale = false;
    message = '';
    revise();
  }
  const issues = () => state.stage !== 'done' ? [] :
    [...state.parts.flatMap((part) => part.issues), ...state.result.issues, ...state.seams.flat()];
  function review() {
    if (!state) return null;
    const finished = state.stage === 'done';
    const groups = new Map(), excluded = new Set(state.excluded);
    if (finished) state.result.edits.forEach((edit,i) => {
      const kind = edit.kind;
      if (!groups.has(kind)) groups.set(kind, { kind, total: 0, included: 0, mode: group(kind) });
      const entry = groups.get(kind);
      entry.total++;
      if (!excluded.has(i)) entry.included++;
    });
    return {
      job: state.spec.job, target: state.spec.target, stage: state.stage, usd: state.usd,
      parts: tasks.length, completed: done(state.parts), seams: crew.batches(tasks), checked: done(state.seams),
      summary: finished ? state.result.summary : '', groups: [...groups.values()], issues: issues().length,
      skipped: state.parts.reduce((n,p) => n + (p?.skipped || 0),0),
      included: finished ? selected().length : 0, total: finished ? state.result.edits.length : 0,
    };
  }
  function view() {
    if (owner !== account()) throw expired();
    const map = active();
    const result = {
      revision, message, transient, stale, intent, focus, busy: operation?.type || '', review: review(),
      saved: !state && stored ? { name: path.basename(stored.file), at: stored.at, done: stored.stage === 'done' } : null,
      doc: source ? { name: source.name, map: overview(map), original: overview(source.map), proposed: !!preview,
        chapters: source.map.chapters.map((c) => c.label) } : null,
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
    const map = edits.length ? await documents.index(projected(source.map,edits),signal) : null;
    valid();
    preview = map;
    focus = undefined;
  }
  async function open(file, check, resume) {
    await exclusive('reading',check,async (signal,valid) => {
      const next = await documents.open(file,signal);
      valid();
      const same = next.hash === source?.hash && next.file === source.file;
      if (same && !resume) { source = next; stale = false; message = ''; revise(); return; }
      const changed = !!source && source.file === file && !same;
      const checkpoint = resume && stored?.hash === next.hash ? stored : null;
      const parts = checkpoint ? split(next.map,checkpoint.spec) : null;
      source = next;
      tasks = parts;
      state = checkpoint;
      preview = ticket = focus = undefined;
      stale = false;
      message = changed || (resume && !state) ? 'The original changed. I rebuilt the map. Earlier suggestions no longer apply.' : '';
      if (stored?.file === file && stored.hash !== next.hash) store(null);
      if (state?.stage === 'done') await project(signal,valid);
      revise();
    });
    return view();
  }

  // Detect replacements as well as in-place saves. Recheck the hash regardless
  // of timestamps before any upload, resume or export.
  async function refresh() {
    if (checking || !visit.active() || !source || (operation && operation.type !== 'running')) return;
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
      if (source === was && visit.active() && message !== 'I can’t verify the original. Check the file and refresh the map.') {
        stop();
        stale = true;
        message = 'I can’t verify the original. Check the file and refresh the map.';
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
  function leave() {
    clearInterval(watch);
    watch = null;
    stop();
    ticket = null;
  }

  async function estimate(data, check) {
    current(data);
    if (data.resume && (!state || state.stage === 'done')) throw expired();
    const spec = data.resume ? state.spec : settings(source.map,data);
    const parts = data.resume ? tasks : split(source.map,spec);
    await exclusive('checking',check,async (signal,valid) => {
      await documents.verify(source,signal);
      valid();
      current(data);
    });
    const price = crew.estimate(ctx,parts,spec,data.resume ? state : undefined);
    const token = randomUUID();
    ticket = { token, parts, spec, price, resume: !!data.resume, until: Date.now() + 180000 };
    return { ...price, token, replaces: !!stored && !data.resume, allowProtected: spec.allowProtected, job: spec.job, target: spec.target };
  }

  async function start(data, check) {
    current(data);
    const grant = ticket;
    if (!grant || grant.token !== data.token || Date.now() > grant.until) throw Error('Review time and cost before starting.');
    if (operation) throw pending();
    ticket = null;
    const { price, spec, parts } = grant;
    if (!ctx.settings.key()) throw Error('Add a key in Settings for this pass.');
    if (!(agent.spent < agent.limit)) throw Error('The session spending limit has been reached.');
    if (JSON.stringify(price.choice) !== JSON.stringify(crew.choose(ctx))) throw Error('The pace changed. Check time and cost again.');
    await exclusive('checking',check,async (signal,valid) => {
      await documents.verify(source,signal);
      valid();
      current(data);
      check(true);
    });
    check(true);
    if (!grant.resume) {
      state = fresh(source,spec);
      tasks = parts;
      preview = focus = undefined;
      store(state);
    }
    message = '';
    const job = state;
    const running = exclusive('running',check,async (signal,valid) => {
      await crew.run({ ctx, map: source.map, spec, tasks, state: job, choice: price.choice, workers: price.workers, signal, valid,
        async beforeRequest() {
          const currentSource = source;
          if (await documents.stamp(currentSource.file,signal) !== currentSource.stamp)
            throw Error('The original changed. Check the updated map before continuing.');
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
    const start = Math.max(0,Math.trunc(offset) || 0), map = source.map;
    return { total: list.length, rows: list.slice(start,start+12).map((r) => ({
      k: r.k, reason: r.reason, text: r.text, excluded: state.excluded.includes(r.k),
      at: r.i >= 0 ? loc(map,r.i) : null, other: r.j >= 0 ? loc(map,r.j) : null,
      before: r.id ? map.ps[r.i].text : r.order ? map.chapters.map((c) => c.label).join('\n') : '',
    })) };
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
      const map = edits.length ? await documents.index(projected(source.map,edits),signal) : null;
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
    if (state?.stage !== 'done' || !selected().length) throw expired();
    return exclusive('saving',check,async (signal,valid) => {
      const { canceled, filePath } = await dialog().showSaveDialog(home.window(), {
        title: 'Save a reviewed Word copy', defaultPath: path.parse(source.name).name + ' – reviewed.docx',
        properties: ['dontAddToRecent'], filters: [{ name: 'Word document', extensions: ['docx'] }],
      });
      valid();
      if (canceled || !filePath) return null;
      current(data);
      const target = /\.docx$/i.test(filePath) ? filePath : filePath + '.docx';
      return documents.exportCopy(source,target,{ ...state.spec, acceptKinds: state.accepted },selected(),signal,() => {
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
        title: 'Choose a manuscript', properties: ['openFile','dontAddToRecent'],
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
      if (!source) throw expired();
      return open(source.file,check,false);
    },
    browse(data) { current(data); return browse(active(),data); },
    passage(data) {
      current(data);
      const map = active();
      const p = data.original && preview ? map.ps.find((row) => row.id === source.map.ps[data.i]?.id) : map.ps[data.i];
      if (!Number.isInteger(data.i) || !p) throw expired();
      focus = p.i;
      return { ...loc(map,p.i), text: p.text, previous: map.ps[p.i-1]?.text.slice(-360), next: map.ps[p.i+1]?.text.slice(0,360) };
    },
    group(data) { current(data); return groupRows(data); },
    decide, estimate, start, save,
    pause() { stop(); return view(); },
    close() { clear(); return view(); },
    forget() { drop(stored?.id); return view(); },
  },leave);

  function drop(id) {
    if (!id || stored?.id !== id || owner !== account()) return;
    if (state?.id === id) clear();
    store(null);
    if (transient) throw Error('I couldn’t remove the saved review. Try again.');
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
    list: () => stored && owner === account() ? [{ id: stored.id, at: stored.at, name: 'Manuscript review' }] : [],
    drop,
  };
};
