'use strict';
// The search in the user's own documents: when it reads them, what is asked of it,
// and its page in Bob's window.
const path = require('path');
const { Library } = require('../library/library');
const { filesSkill } = require('../library/ask');
const pack = require('../packs/library');

const START_MS = 20e3; // Bob's own start comes first, and that of Windows
const SOON_MS = 5e3; // after Bob is woken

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
  const open = (file) => files.open(file), reveal = (file) => shell.showItemInFolder(file);
  let query = '';
  const page = (text = '') => {
    query = text; // for the page when it is only just being made; one that is there is told
    setTimeout(() => (query = ''), 8000).unref?.();
    home.open('files');
    home.tell('files', { query: text });
  };
  const skill = filesSkill({ library, on, own, open, reveal, page, request: () => talk.request || 0 });
  talk.use(skill);
  talk.on('caption', (c) => c.text && !['clear', 'stream'].includes(c.kind) && skill.heard(c.text));
  pack.library = { library, on, open, reveal, about: skill.about };

  // --- when it reads -------------------------------------------------------------------------------
  let timer = setTimeout(() => library.update(), START_MS);
  timer.unref?.();
  agent.on('begin', () => library.setBusy(true));
  agent.on('finished', () => library.setBusy(false));
  const pace = () => library.child && library.status.state !== 'idle' && library.pace();
  powerMonitor?.on?.('on-battery', pace);
  powerMonitor?.on?.('on-ac', pace);
  let was = on();
  onSettings?.(() => {
    if (was === on()) return;
    was = on();
    // Switched off, the words of the documents go from the disk as well.
    was ? library.update() : library.clear();
    home.tell('files', view());
  });
  onQuit?.(() => {
    clearTimeout(timer);
    library.close();
  });

  // --- the page --------------------------------------------------------------------------------------
  const view = () => ({ on: on(), reader: !!parts?.ocr?.reader.able, status: library.status, folders: library.roots().map((r) => ({ ...r, name: path.basename(r.dir) || r.dir, count: library.status.roots[r.dir] || 0 })) });
  library.on('status', () => home.tell('files', view()));
  /** Only what is in the index can be opened, whatever the page asks for. */
  const known = async (id) => {
    const file = await library.path(id);
    if (!file) throw new Error('That file is no longer there.');
    return file;
  };
  /** The text around the words that were found, in pieces, so that the page can light them up. */
  const { stem, split, plain } = require('../memory/words');
  const show = (p) => {
    const hits = new Set(p.hits), marked = [];
    const parts = p.text.split(/([\p{L}\p{N}]+)/u);
    const lit = parts.map((w, i) => i % 2 === 1 && (hits.has(stem(plain(w))) || split(w).some((x) => hits.has(stem(x)))));
    const first = Math.max(0, lit.indexOf(true));
    let from = 0, letters = 0;
    for (let i = first; i > 0 && letters < 90; i--) letters += parts[i].length, (from = i - 1);
    letters = 0;
    for (let i = from; i < parts.length && letters < 330; i++) {
      letters += parts[i].length;
      const last = marked.at(-1);
      last && last.hit === lit[i] ? (last.text += parts[i]) : marked.push({ text: parts[i], hit: lit[i] });
    }
    if (from > 0) marked.unshift({ text: '…', hit: false });
    if (letters >= 330) marked.push({ text: '…', hit: false });
    return { id: p.id, name: p.name, place: p.place, folder: path.basename(path.dirname(p.path)), mtime: p.mtime, parts: marked };
  };
  home.page('files', {
    /** The sign Windows has for files that end like this. It goes by the ending alone, so no file is touched. */
    kind: async (end) => {
      if (process.platform !== 'win32' || !/^[a-z\d]{1,8}$/.test(end) || /^(?:exe|lnk|ico|url|scr)$/.test(end) || !ctx.app.getFileIcon) return '';
      const sign = await ctx.app.getFileIcon(`x.${end}`, { size: 'normal' }).catch(() => null);
      return !sign || sign.isEmpty() ? '' : sign.toDataURL();
    },
    view: () => {
      const q = query;
      query = '';
      if (on() && Date.now() - library.lookedAt > 60e3) library.update();
      return { ...view(), query: q };
    },
    search: async (text) => (await library.search(String(text || ''), { most: 12, each: 2, typing: true })).map(show),
    open: async (id) => open(await known(id)),
    reveal: async (id) => reveal(await known(id)),
    include: ({ dir, on: next } = {}) => library.roots().some((r) => r.dir === dir) && void library.include(dir, next === true),
    drop: (dir) => void library.removeFolder(String(dir)),
    add: async () => {
      const { filePaths } = await dialog.showOpenDialog(home.window(), { title: 'Add a folder', properties: ['openDirectory'] });
      if (filePaths?.[0]) library.add(filePaths[0]);
    },
    rebuild: () => void library.rebuild(),
    hurry: () => void library.pace(true),
    switch: (next) => void talk.emit('prefer', { fileSearch: next === true }),
  });
  return { library, skill };
};
