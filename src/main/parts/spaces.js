'use strict';
// Setups: the programs, files and pages for one kind of work, saved with the places of
// their windows, and brought back at a word. The pieces are in ../spaces; here they get
// what they need of Windows, and the page in Bob's window its answers.
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('../spaces/store');
const { monitorIn } = require('../desk/places');
const { Look, NAMES } = require('../spaces/look');
const { Opener } = require('../spaces/open');
const { SpacesSkill } = require('../spaces/skill');
const { siteFor } = require('../phrases');
const { toUrl } = require('../apps');
const { DOCUMENT } = require('../files');
const { forbidden } = require('../spaces/safe');

const PLAYLIST_MS = 6 * 3600e3; // so long the playlist that Bob started may still be the one that is on

/** Starts a program and lets go of it. */
const launch = (file, args) => new Promise((resolve, reject) => {
  const child = spawn(file, args, { detached: true, stdio: 'ignore' });
  child.once('error', reject);
  child.once('spawn', () => (child.unref(), resolve()));
});

module.exports = (ctx) => {
  const { app, screen, input, uia, apps, files, agent, talk, home, shell, isWin } = ctx, browsers = agent.browsers;
  const store = new Store(path.join(app.getPath('userData'), 'setups.json'));

  /** The screens in real pixels, as windows are counted. */
  const screens = () => {
    const main = screen.getPrimaryDisplay?.().id;
    const real = (r, s) => {
      const p = isWin && screen.dipToScreenRect ? screen.dipToScreenRect(null, r) : { x: r.x * s, y: r.y * s, width: r.width * s, height: r.height * s };
      return { x: Math.round(p.x), y: Math.round(p.y), w: Math.round(p.width), h: Math.round(p.height) };
    };
    return screen.getAllDisplays().map((d, i) => ({ ...real(d.bounds, d.scaleFactor || 1), work: real(d.workArea, d.scaleFactor || 1), main: main === undefined ? i === 0 : d.id === main }));
  };

  // --- starting things ------------------------------------------------------------------------------
  // Files go to the program that has them by default. What is no plain document, such as a script,
  // would run there, so it is only handed to the program that showed it.
  const ownProgram = (file) => file && !/\\WindowsApps\\/i.test(file) && path.isAbsolute(file);
  const start = {
    async app(name, exe) {
      const found = apps.find(name, 80);
      if (found) return apps.launch(found);
      if (ownProgram(exe)) return launch(exe, []);
      const near = apps.find(name);
      if (!near) throw new Error('it is not on this PC any more');
      return apps.launch(near);
    },
    async file(file, item) {
      if (!require('fs').existsSync(file)) throw new Error('the file is not there any more');
      if (DOCUMENT.test(file)) return files.open ? files.open(file) : shell.openPath(file);
      if (!ownProgram(item.path)) throw new Error('its program is not known');
      return launch(item.path, [file]);
    },
    folder: (dir) => launch('explorer.exe', [dir]),
    async pages(key, urls, { fresh = false, profile = '', item } = {}) {
      // Bob does not look for Opera and Arc, but the window that was saved said where its program is.
      if (/^(?:opera|arc)$/.test(key) && ownProgram(item?.path)) return launch(item.path, [...(fresh ? ['--new-window'] : []), ...urls]);
      const b = browsers?.find?.(key) || browsers?.find?.();
      if (!b) { // of a browser that Bob does not know: one page after the other, where Windows opens them
        for (const u of urls) await shell.openExternal(u);
        return;
      }
      const args = b.args().map((a) => (profile && b.key === key && /^--profile-directory=/.test(a) ? `--profile-directory=${profile}` : a));
      await launch(b.file, [...args, ...(fresh ? ['--new-window'] : []), ...urls]);
    },
  };

  const recent = isWin && process.env.APPDATA ? path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Recent') : '';
  const look = new Look({ input, uia, files, screens, recent, readShortcut: (f) => shell.readShortcutLink(f).target, ...ctx.spaces?.look });
  const opener = new Opener({ input, look, screens, start: { ...start, ...ctx.spaces?.start }, front: (id) => agent.bring(id).catch(() => {}), times: ctx.spaces?.times });

  // --- the playlist ------------------------------------------------------------------------------------
  // Windows tells the song but not its playlist, so only one that Bob has started is known.
  const { music, playlists } = ctx.parts.music || {};
  let on = null;
  if (music?.start) {
    const begin = music.start.bind(music);
    music.start = async (item, ...rest) => {
      const r = await begin(item, ...rest);
      if (item?.id && (r?.playing || r?.opened)) on = { id: item.id, name: item.name || item.title, at: Date.now() };
      return r;
    };
  }
  const playing = async () => {
    if (!on || Date.now() - on.at > PLAYLIST_MS || !playlists?.items.some((p) => p.id === on.id)) return null;
    const now = await music.now();
    return now && now.playing ? { id: on.id, name: on.name } : null;
  };
  const play = async ({ id }, going) => {
    const item = playlists?.items.find((p) => p.id === id);
    return !!item && !!(await music.start(item, { going })).playing;
  };

  const tell = ({ answer, voice = answer }) => (ctx.parts.tasks?.tell ? ctx.parts.tasks.tell(answer, voice) : talk.emit('caption', { kind: 'done', text: answer, voice }));
  const skill = new SpacesSkill({
    monitorIn: (words) => monitorIn(words, ctx.parts?.desk?.monitors?.kept.names.map((n) => n.name) || []),
    /** The screen that a word like "left" stands for: { at: its number in screens() } or { problem }. */
    screenAt: (to) => {
      const monitors = ctx.parts?.desk?.monitors, m = monitors?.resolve(to), all = screens();
      if (!m || m.problem) return { problem: m?.problem || 'I don’t see that monitor.' };
      const at = all.findIndex((s) => Math.abs(s.x - m.x) < 3 && Math.abs(s.y - m.y) < 3);
      return at < 0 ? { problem: 'I don’t see that monitor.' } : { at };
    },
    store, look, opener, talk, agent, home, files, apps, input, tell, music: music && playing, play: music && play, ...ctx.spaces?.skill,
    own: () => !talk.jobs?.starting || talk.jobs.starting.said,
    exeFor: (name) => Object.keys(NAMES).find((k) => NAMES[k].toLowerCase() === name.toLowerCase().replace(/^(?:google|microsoft) /, '')) || '',
    sites: (name) => {
      const site = siteFor(name) || name.toLowerCase();
      return /\s/.test(site) ? '' : toUrl(site) || '';
    },
    browser: () => {
      const b = browsers?.find?.(), key = b?.exe || { edge: 'msedge' }[browsers?.preferred] || browsers?.preferred || 'chrome';
      return { exe: key, name: NAMES[key] || 'Browser' };
    },
  });
  talk.use(skill);

  // --- the page ----------------------------------------------------------------------------------------------
  const icons = new Map(); // by the path of a program, as pictures
  async function iconOf(file) {
    if (!isWin || !file || !app.getFileIcon) return '';
    if (!icons.has(file)) icons.set(file, app.getFileIcon(file, { size: 'normal' }).then((i) => (i.isEmpty() ? '' : i.toDataURL()), () => ''));
    return icons.get(file);
  }
  async function view() {
    const setups = await Promise.all(store.items.map(async (s) => ({
      id: s.id, name: s.name, changed: s.changed, used: s.used, music: s.music?.name || '', screens: s.screens,
      items: await Promise.all(s.items.map(async ({ id, kind, name, title, file, tabs, unseen, screen: on, at, state, exe, path: exePath, front }) => ({
        id, kind, name, title, exe, file: file ? path.win32.basename(file) || file : '', screen: on, at, state, front: !!front, unseen: unseen || 0, icon: await iconOf(exePath),
        tabs: (tabs || []).map((t) => ({ title: t.title, host: new URL(t.url).hostname.replace(/^www\./, '') })),
      }))),
    })));
    return { setups, open: look.windows().filter((w) => !forbidden(w)).length };
  }
  const changed = () => home.tell('spaces', { changed: true });
  store.on('change', changed);
  store.on('removed', (gone) => ctx.parts?.undo?.inside?.done?.({ op: 'own', what: 'setup', name: gone.name, gone }, { text: `Delete the setup ${gone.name}`, said: `Deleted the setup “${gone.name}”.` }));
  const known = (id) => {
    const s = store.get(String(id));
    if (!s) throw new Error('That setup is no longer there.');
    return s;
  };
  const words = async (told) => (typeof told === 'string' ? told : (await told)?.answer || '');
  home.page('spaces', {
    list: view,
    async open(id) {
      const s = known(id);
      home.window()?.minimize();
      const told = await skill.do_open({ setup: s });
      if (told?.answer) tell(told);
    },
    async save(name) {
      const now = await skill.take();
      if (!now.items.length) throw new Error('There is nothing open that I could save. Open what you need first.');
      if (store.find(String(name), false)) throw new Error('You have a setup with that name already. Use “Update” on it.');
      const s = store.put(String(name), now);
      return { id: s.id, text: (await words(skill.saved(s, now, 'Saved'))) };
    },
    async update(id) {
      const s = known(id), now = await skill.take();
      if (!now.items.length) throw new Error('There is nothing open that I could save. Open what you need first.');
      return { id: s.id, text: (await words(skill.saved(store.put(s.name, now), now, 'Updated'))) };
    },
    rename: ({ id, name } = {}) => void store.rename(known(id).id, String(name || '')),
    remove: (id) => void store.remove(known(id).id),
    restore: (id) => void store.restore(String(id)),
    /** Takes one window out, or one page of it. */
    drop({ id, item, tab } = {}) {
      const s = known(id), items = structuredClone(s.items), at = items.find((i) => i.id === item);
      if (!at) return;
      if (Number.isInteger(tab)) at.tabs.splice(tab, 1);
      store.edit(s.id, { items: items.filter((i) => i !== at || (Number.isInteger(tab) && (at.tabs.length || at.unseen))) });
    },
    quiet: (id) => void store.edit(known(id).id, { music: null }),
  });

  return { list: () => store.items.map((s) => ({ id: s.id, name: s.name })), open: (name) => (store.find(name) ? skill.do_open({ setup: store.find(name) }) : null), store, skill, look, opener };
};
