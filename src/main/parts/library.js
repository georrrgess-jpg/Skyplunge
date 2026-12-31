'use strict';
// The search in the user's own documents: when it reads them, what is asked of it,
// and its page in Bob's window.
const path = require('path');
const { Library } = require('../library/library');
const { filesSkill } = require('../library/ask');
const { worked, title } = require('../library/find');
const { namedSkills } = require('../library/named');
const pack = require('../packs/library');

const START_MS = 20e3; // Bob's own start comes first, and that of Windows

module.exports = ({ app, agent, talk, settings, home, files, shell, parts, onSettings, onQuit }) => {
  const { utilityProcess, powerMonitor, dialog } = require('electron');
  const on = () => settings.get('fileSearch') !== false;
  const library = new Library({
    dir: path.join(app.getPath('userData'), 'library'),
    spawn: () => utilityProcess.fork(path.join(__dirname, '..', 'library', 'worker.js'), [], { serviceName: 'Bob’s file search', stdio: 'ignore', execArgv: ['--disable-warning=ExperimentalWarning'] }),
    roots: () => files.roots(),
    wanted: on,
    onBattery: () => !!powerMonitor?.isOnBatteryPower?.(),
    pictures: () => !!parts?.ocr?.reader.able,
  });
  const own = () => !talk.jobs?.starting || talk.jobs.starting.said;
  const allowed = (file) => {
    if (!file || !on() || !library.includes(file)) throw new Error('That file has moved or is no longer available. Check for new files and try again.');
    return file;
  };
  const open = (file) => files.open(allowed(file)), reveal = (file) => shell.showItemInFolder(allowed(file));
  let query = '', expires;
  const page = (text = '') => {
    if (!on()) return;
    query = text; // for the page when it is only just being made; one that is there is told
    clearTimeout(expires);
    (expires = setTimeout(() => (query = ''), 8000)).unref?.();
    home.open('files');
    home.tell('files', { query: text });
  };
  const skill = filesSkill({ library, on, own, open, reveal, page, request: () => talk.request || 0, noted: (found, act) => parts.hand?.told(found, act) });
  talk.use(skill);
  namedSkills({ library: { search: (q, o) => (on() ? library.search(q, o) : []) }, source: () => (on() ? skill.source() : null), tools: () => parts.toolkit?.inside, journal: () => parts.undo?.inside.journal, talk, open: (file) => files.open(file), reveal: (file) => shell.showItemInFolder(file) }).forEach((s) => talk.use(s));
  talk.on('caption', (c) => c.text && !['clear', 'stream'].includes(c.kind) && skill.heard(c.text));
  const service = (pack.library = { library, on, open, reveal, about: skill.about });
  library.on('invalidate', () => {
    query = '';
    clearTimeout(expires);
    skill.about([]);
    if (pack.library === service) pack.forget();
  });

  // --- when it reads -------------------------------------------------------------------------------
  const timer = setTimeout(() => !library.lookedAt && library.update(), START_MS);
  timer.unref?.();
  const job = (busy) => {
    pack.forget(agent);
    library.setBusy(busy);
  };
  agent.on('begin', () => job(true));
  agent.on('finished', () => job(false));
  const pace = () => library.child && library.status.state !== 'idle' && library.pace();
  powerMonitor?.on?.('on-battery', pace);
  powerMonitor?.on?.('on-ac', pace);
  let was = on();
  onSettings?.(() => {
    if (was === on()) return;
    was = on();
    // Switched off, the words of the documents go from the disk as well.
    if (was) library.update();
    else library.clear();
    home.tell('files', view());
  });
  onQuit?.(() => {
    clearTimeout(timer);
    library.close();
    if (pack.library === service) pack.library = null;
  });

  // --- the page --------------------------------------------------------------------------------------
  const view = () => ({ on: on(), reader: !!parts?.ocr?.reader.able, status: library.status, folders: library.roots().map((r) => ({ ...r, name: path.basename(r.dir) || r.dir, count: library.status.roots[r.dir] || 0 })) });
  library.on('status', () => home.tell('files', view()));
  // Finish an interrupted switch-off even if Bob closed before Windows released the index.
  if (!on()) library.clear();
  const check = async (rebuild) => {
    if (!on()) throw new Error('Turn on search in “Your files” to check your folders.');
    const started = await (rebuild ? library.rebuild() : library.update({ hurry: true }));
    if (!started) throw new Error(library.status.issue || 'I couldn’t start checking your folders. Please try again.');
  };
  /** Use the shortest folder suffix that tells same-name copies apart. */
  const folderOf = (p, all) => {
    let dir = path.dirname(p.path);
    const names = [path.basename(dir) || dir];
    let other = all.filter((q) => q.id !== p.id && q.name === p.name).map((q) => path.dirname(q.path));
    while (other.length && dir !== path.dirname(dir)) {
      other = other.filter((d) => path.basename(d) === names[0]).map((d) => path.dirname(d));
      if (!other.length) break;
      dir = path.dirname(dir);
      names.unshift(path.basename(dir) || dir);
    }
    return names.join(' › ');
  };
  /** The text around the words that were found, in pieces, so that the page can light them up. */
  const { stem, split, plain } = require('../memory/words');
  const show = (p, _, all) => {
    const hits = new Set(p.hits), marked = [];
    const parts = hits.size ? p.text.split(/([\p{L}\p{N}]+)/u) : [p.text];
    const lit = parts.map((w, i) => i % 2 === 1 && (hits.has(stem(plain(w))) || split(w).some((x) => hits.has(stem(x)))));
    // A long URL or code before the hit can consume the whole preview on its own.
    const first = parts.slice(0, Math.max(0, lit.indexOf(true))).join('').length;
    const from = Math.max(0, first - 90), to = from + 330;
    if (from) marked.push({ text: '…', hit: false });
    for (let i = 0, offset = 0; i < parts.length && offset < to; i++) {
      const text = parts[i].slice(Math.max(0, from - offset), to - offset);
      offset += parts[i].length;
      if (!text) continue;
      const last = marked.at(-1);
      last && last.hit === lit[i] ? (last.text += text) : marked.push({ text, hit: lit[i] });
    }
    if (p.text.length > to) marked.push({ text: '…', hit: false });
    return { id: p.id, name: p.name, place: p.away ? 'Cloud only' : p.place, folder: folderOf(p, all), mtime: p.mtime, parts: marked };
  };
  home.page('files', {
    /** The sign Windows has for files that end like this. It goes by the ending alone, so no file is touched. */
    kind: async (end) => {
      if (process.platform !== 'win32' || !/^[a-z\d]{1,8}$/.test(end) || /^(?:exe|lnk|ico|url|scr)$/.test(end) || !app.getFileIcon) return '';
      const sign = await app.getFileIcon(`x.${end}`, { size: 'normal' }).catch(() => null);
      return !sign || sign.isEmpty() ? '' : sign.toDataURL();
    },
    view: () => {
      const q = query;
      query = '';
      if (on() && Date.now() - library.lookedAt > 60e3) library.update();
      return { ...view(), query: q };
    },
    drive: (text) => parts.drive?.show(String(text || '').trim(), 'search'),
    search: async (text) => {
      const words = String(text || '').trim();
      return words.length < 2 ? [] : (await library.search(words, { most: 12, each: 2, typing: true })).map(show);
    },
    open: async (id) => open(await library.path(id)),
    reveal: async (id) => reveal(await library.path(id)),
    include: async ({ dir, on: next } = {}) => {
      if (!library.roots().some((r) => r.dir === dir)) return;
      await library.include(dir, next === true);
    },
    drop: (dir) => library.removeFolder(dir),
    add: async () => {
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Add a folder', properties: ['openDirectory'] });
      if (filePaths?.[0]) await library.add(filePaths[0]);
    },
    refresh: () => check(false),
    rebuild: () => check(true),
    clear: async () => {
      if (on()) return;
      await library.clear();
      if (library.status.issue) throw new Error(library.status.issue);
    },
    hurry: async () => {
      if (!(await library.pace(true))) throw new Error('I couldn’t speed up the check. Please try again.');
    },
    switch: (next) => void talk.emit('prefer', { fileSearch: next === true }),
  });
  /** What the dates of their files say about a time, for whoever has nothing better to go by. */
  const past = async (w) => {
    if (!on()) return null;
    const got = await worked(w, (q, o) => library.search(q, o), { fresh: () => library.fresh() });
    if (!got) return null;
    skill.about(got.found);
    if (!got.open) return { answer: got.answer, voice: got.voice };
    await open(got.open.path);
    return { answer: `Here is “${title(got.open)}”.`, voice: 'Here you go.' };
  };
  return { library, skill, past };
};
