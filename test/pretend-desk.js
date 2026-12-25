'use strict';
// A pretend desktop with windows that can be moved, and programs that take a moment to show theirs.
const EventEmitter = require('node:events');

const SCREEN = (x, w = 1920, h = 1080, main = x === 0) => ({ x, y: 0, w, h, main, work: { x, y: 0, w, h: h - 40 } });

function desk({ screens = [SCREEN(0)] } = {}) {
  const d = { screens, windows: [], next: 100, log: [], started: [], slow: 5, never: new Set(), elsewhere: 0, tabs: new Map(), hidden: new Set(), history: new Map(), folders: new Map(), office: new Map(), programs: new Map() };
  d.add = (title, exe, more = {}) => {
    const w = { id: d.next++, title, exe, at: { x: 100, y: 100, w: 800, h: 600 }, state: 'normal', ...more };
    d.windows.forEach((o) => (o.front = false));
    d.windows.unshift(Object.assign(w, { front: true }));
    return w;
  };
  const by = (id) => d.windows.find((w) => w.id === id);
  d.by = by;
  d.input = Object.assign(new EventEmitter(), {
    listWindows: () => d.windows.map(({ id, title, exe, front, state }) => ({ id, title, exe, front: !!front, minimized: state === 'min' })),
    windowInfo: (id) => ({ x: by(id).at.x, y: by(id).at.y, width: by(id).at.w, height: by(id).at.h, scale: 1 }),
    placement: (id) => (by(id) ? { state: by(id).state, ...by(id).at } : null),
    programOf: (id) => ({ pid: id, path: by(id)?.path || '' }),
    putWindow: async (id, { state = 'normal', x, y, w, h }) => {
      d.log.push(`put ${by(id).title}`);
      if (by(id).stuck) return false;
      Object.assign(by(id), { state, at: { x, y, w, h } });
      return true;
    },
    raise: (id) => {
      const w = by(id);
      d.windows = [w, ...d.windows.filter((o) => o !== w)];
    },
    closeWindow: (id) => {
      d.log.push(`close ${by(id).title}`);
      if (!by(id).asks) d.windows = d.windows.filter((w) => w.id !== id);
    },
  });
  d.front = async (id) => {
    d.input.raise(id);
    d.windows.forEach((w) => (w.front = w.id === id));
    d.log.push(`front ${by(id).title}`);
  };
  const comes = (name, title, exe, more = {}) => {
    d.started.push(name);
    if (!d.never.has(name)) setTimeout(() => d.add(title, exe, { at: { x: 7, y: 7, w: 500, h: 400 }, ...more }), d.slow).unref();
  };
  d.start = {
    app: async (name) => {
      if (name === 'Gone') throw new Error('it is not on this PC any more');
      comes(name, name, name.toLowerCase());
    },
    file: async (file, item) => comes(file, `${file.split(/[\\/]/).pop()} - ${item.name || 'Word'}`, item.exe),
    folder: async (dir) => comes(dir, dir.split(/[\\/]/).pop(), 'explorer'),
    pages: async (key, urls, { fresh } = {}) => {
      d.started.push(`${key}${fresh ? '' : ' more'}: ${urls.join(' ')}`);
      if (!fresh) return;
      const title = [...d.history].find(([, u]) => u === urls[0])?.[0] || 'New Tab';
      if (d.never.has(key)) return;
      setTimeout(() => d.tabs.set(d.add(`${title} - Google Chrome`, 'chrome', { at: { x: 7, y: 7, w: 500, h: 400 } }).id, urls.map((u) => [...d.history].find(([, x]) => x === u)?.[0] || u)), d.slow).unref();
    },
  };
  d.uia = {
    tabs: async (id) => (d.tabs.get(id) || []).map((name, i) => ({ name, x: i, y: 1 })),
    address: async (id) => {
      const w = by(id), url = d.history.get(w.title.replace(/ - (?:Google Chrome|Microsoft\W*Edge)$/, ''));
      return { hidden: d.hidden.has(id), address: (w.address || url || '').replace(/^https:\/\/(?:www\.)?/, '') };
    },
  };
  /** As ../src/main/spaces/history.js would answer. */
  d.lookUp = async ({ titles, urls }) => ({
    found: new Map(titles.filter((t) => d.history.has(t)).map((t) => [t, d.history.get(t)])),
    seen: new Map(urls.map((u) => [u, [...d.history.values()].find((h) => h.replace(/^https:\/\/(?:www\.)?/, '') === u)]).filter(([, h]) => h)),
    profile: 'Default', read: 1,
  });
  d.facts = async () => ({ folders: d.folders, office: d.office, programs: d.programs });
  d.look = { facts: d.facts, lookUp: d.lookUp, filesOf: () => [{}], exists: () => true, recent: '' };
  return d;
}

module.exports = { desk, SCREEN };
