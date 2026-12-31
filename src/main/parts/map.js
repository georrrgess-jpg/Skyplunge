'use strict';
// Maps live only for the private Home visit. Outside it we remember a few
// hashes in RAM to mark additions, never excerpts, folder choices or positions.
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { page, voice, ask } = require('../daily/common');
const { present } = require('../library/scope');
const { safeParent } = require('../evidence/local');
const { research, codeAllowed } = require('../map/sources');
const { snapshot } = require('../map/worker');
const { move, folder } = require('../map/moves');

const hash = (s) => createHash('sha256').update(s).digest('hex');
const names = { folder: 'Folder', code: 'Code project', notes: 'All notes', research: 'Research pages', chapters: 'Chapters' };
function command(text, active) {
  const s = text.trim().toLowerCase().replace(/^(?:bob[ ,]+)?(?:please )?/, '').replace(/[.?!]*$/, '');
  // Bare “maps” are those of the streets: a program or a site.
  if (/^(?:open|show(?: me)?) (?:(?:my|the|your|bob's) )?(?:local |file )?maps?(?: page)?$/.test(s) && !/^\w+(?: me)? maps$/.test(s)) return { open: true };
  const match = /^(?:map |(?:show me |make )?a map of )(?:(?:all|my|a|this|the) )*(folder|notes|code project|research(?: job| pages)?|manuscript|chapters|long text)$/.exec(s);
  if (match) return { open: true, mode: match[1].startsWith('research') ? 'research' :
    match[1] === 'code project' ? 'code' : /manuscript|chapters|long text/.test(match[1]) ? 'chapters' : match[1] };
  if (!active) return;
  if (/^(?:show )?only (?:from )?this year$/.test(s)) return { year: true };
  if (/^(?:show )?all years$/.test(s)) return { year: false };
  if (/^colou?r by (?:age|kind|type)$/.test(s)) return { age: s.endsWith('age') };
  if (/^what(?: is|’s|'s) missing next to (?:this|it)$/.test(s)) return { missing: true };
  if (s === 'do it for real') return { review: true };
  const query = /^where(?: is|’s|'s) (?:the |my )?(.{1,80})$/.exec(s);
  if (query) return { query: query[1] };
}

module.exports = (ctx) => {
  const { home, talk, parts, settings, agent } = ctx;
  const library = parts.library?.library;
  const enabled = () => !!library && settings.get('fileSearch') !== false && library.wanted();
  const seen = new Map();
  let board, task, moving, pending, generation = settings.keyGeneration;
  const tell = (text) => talk.emit('local-caption', { kind: 'say', text });
  const clear = () => { task?.abort(); board = null; };
  const exclusive = (fn) => async (data, check) => {
    if (task || moving) throw Error('Finish or stop the current map first.');
    const own = task = new AbortController();
    const valid = (focus) => { own.signal.throwIfAborted(); check(focus); };
    try { return await fn(data, valid, own.signal); }
    finally { if (task === own) task = null; }
  };
  const current = (id) => {
    if (!board || id !== board.id) throw Error('Open the map again first.');
    return board;
  };
  const access = (mode, root, roots) => (file) => {
    if (mode === 'code' && codeAllowed({ root, roots }, file)) return true;
    return enabled() && library.includes(file, roots);
  };
  function view() {
    const jobs = research(parts).map(({ origin, id, title, rows }) => ({ origin, id, title, count: rows.length }));
    const intent = pending && pending.until > Date.now() ? pending.intent : null;
    pending = null;
    return { jobs, intent, enabled: enabled(), key: !!settings.key?.() };
  }
  async function assemble({ mode, again, job }, check, signal) {
    if (again) ({ mode, job } = current(again));
    if (!Object.hasOwn(names, mode)) throw Error('Choose something to map.');
    if (['folder', 'chapters'].includes(mode) && !enabled()) throw Error('Turn on search in Your files first.');
    let root = again && board.root, title = names[mode], extra = [];
    const roots = library?.roots() || [];
    if (['folder', 'chapters', 'code'].includes(mode)) {
      if (!again) {
        const dialog = ctx.electron?.dialog || require('electron').dialog;
        const options = mode === 'chapters' ? { properties: ['openFile'], filters: [{ name: 'Indexed texts', extensions: ['md', 'markdown', 'txt', 'docx', 'rtf', 'pdf'] }] } : { properties: ['openDirectory'] };
        const chosen = await dialog.showOpenDialog(home.window(), { ...options, title: 'Map ' + names[mode].toLowerCase() });
        check();
        if (chosen.canceled || !chosen.filePaths?.length) return null;
        root = path.resolve(chosen.filePaths[0]);
      }
      if (mode === 'code') {
        await safeParent(path.join(root, 'source.js'), signal);
        if (!codeAllowed({ root, roots }, path.join(root, 'source.js'))) throw Error('Choose a local source folder outside excluded folders.');
      }
      title = path.basename(root) || root;
    } else if (mode === 'notes') {
      extra = (parts.widgets?.inside?.store?.items || []).filter((w) => w.kind === 'note' && w.data?.text).map((w) => ({
        key: 'widget:' + w.id, title: w.title || 'Sticky note', text: w.data.text.slice(0, 16384), amount: w.data.text.length,
        kind: 'Note', time: w.used || w.at || 0, place: 'Desktop note',
      }));
    } else {
      const saved = research(parts).find((j) => job?.id === j.id && job.origin === j.origin);
      if (!saved) throw Error('Choose a saved job that has sources.');
      extra = saved.rows;
      title = saved.title;
    }
    check();
    const data = await snapshot({ mode, root, extra, roots, db: enabled() ? library.file : null }, signal);
    check();
    const allows = access(mode, root, roots);
    if (data.refs.some((r) => r.file && !allows(r.file))) throw Error('Your search folders changed. Try again.');
    if (!data.dots.length) throw Error(mode === 'code' ? 'No readable source files here. Try a smaller local project.' :
      'No indexed text here yet. Check the folder in Your files, then try again.');
    const key = hash(mode + (root || job?.id || '')), before = seen.get(key);
    const ids = data.refs.map((r) => hash(r.key));
    data.dots.forEach((dot, i) => {
      dot.fresh = before ? !before.has(ids[i]) : dot.time > Date.now() - 86400000 && dot.time <= Date.now();
      dot.reveal = !!data.refs[i].file;
    });
    if (seen.size >= 12) seen.delete(seen.keys().next().value);
    seen.set(key, new Set(ids));
    const movable = mode === 'folder'; // source files find each other by their place
    const groups = data.groups.map((g) => ({ ...g, destination: movable ? folder(g) : '' }));
    const id = randomUUID();
    board = { id, root, mode, job, movable, groups, refs: data.refs, allows, named: false };
    return { id, mode, movable, title, groups, dots: data.dots, limited: data.limited, skipped: data.skipped };
  }

  const visit = page(ctx, 'map', {
    view, build: exclusive(assemble),
    stop,
    reset() { clear(); },
    async reveal({ map, id }, check) {
      const b = current(map), ref = b.refs[id];
      if (Number.isInteger(id) && ref?.file && b.allows(ref.file) && await present(ref.file, ref.time)) {
        check(true);
        current(map);
        return void ctx.shell.showItemInFolder(ref.file);
      }
      if (Number.isInteger(id) && b.job && ref?.url) return parts[b.job.origin].handlers.open({ id: b.job.id, url: ref.url });
      throw Error('That item changed. Refresh the map.');
    },
    preview({ map }) {
      const b = current(map);
      if (b.named) throw Error('Names have already been requested for this map.');
      b.ticket = randomUUID();
      b.words = b.groups.filter((g) => g.keywords.length).slice(0, 40);
      return { ticket: b.ticket, keywords: b.words.map((g) => g.keywords) };
    },
    name: exclusive(async ({ map, ticket }, check, signal) => {
      const b = current(map);
      if (b.named || !ticket || ticket !== b.ticket || !b.words.length) throw Error('Check the keywords first.');
      b.named = true;
      const result = await ask(ctx, 'Give each group a short plain title of up to four words in the language of its keywords. Return {"names":["..."]} in input order.',
        b.words.map((g) => g.keywords), signal, 1500);
      check();
      current(map);
      if (!Array.isArray(result.names) || result.names.length !== b.words.length ||
          result.names.some((s) => typeof s !== 'string' || !/^[\p{L}\p{M}\p{N} &’'-]{1,45}$/u.test(s) || !s.trim())) throw Error('The names didn’t fit. I kept the local labels.');
      return b.words.map((g, i) => ({ id: g.id, label: result.names[i].trim() }));
    }),
    async review({ map, changes, phrase }, check) {
      if (moving || task || phrase !== 'do it for real') throw Error('Say or type “do it for real” to review file moves.');
      const b = current(map), ctl = moving = new AbortController();
      try {
        const result = await move(ctx, b, changes, ctl.signal, check);
        tell(result);
        return result;
      } catch (e) {
        if (!visit.active() && !e.cancelled) tell('The file moves stopped. Check History for any changes.');
        throw e;
      } finally { moving = null; }
    },
  }, clear);

  voice(talk, 'map', { order: 7.14, match(text, info = {}) {
    if (info.practice) return;
    const intent = command(text, !!board && visit.active() && home.window().isVisible() && home.window().isFocused());
    if (!intent) return;
    const shown = board;
    return { care: 'certain', run() {
      if (!['typed', 'spoken'].includes(info.direct) || info.wasAsked || agent.approval || talk.jobs?.starting ||
          talk.jobs?.submitting?.() || talk.localTask?.()) return true;
      if (intent.open && !visit.active()) {
        pending = { intent, until: Date.now() + 8000 };
        home.open('map');
      } else if (shown === board && visit.active()) {
        if (intent.open) home.open();
        home.tell('map', { intent, map: board?.id });
      }
      return true;
    } };
  } });
  function stop() { task?.abort(); moving?.abort(); }
  const expire = () => {
    if (visit.active()) home.tell('map', { expired: true });
    stop();
    seen.clear();
    pending = null;
    visit.close();
    generation = settings.keyGeneration;
  };
  library?.on('invalidate', expire);
  talk.on('stopped', stop);
  talk.on('account-changed', expire);
  ctx.onSettings?.(() => { if (generation !== settings.keyGeneration) expire(); });
  ctx.onQuit?.(expire);
  return { active: visit.active };
};
