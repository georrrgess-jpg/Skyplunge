'use strict';
// One way to a video for everything that needs one, wherever it plays: in the tab in front through the browser link, in
// Bob's own browser, or as a file in a player on this PC. Captions and chapters with their times, one still at a second,
// and playing from there. Nothing of the film is saved, and the captions live only as long as its tab.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { rowsOf, cuesOf, passagesOf } = require('./captions');
const { inVideo } = require('./in-page');
const { Film } = require('./answer');
const { newBoxes } = require('./moments');
const { tame, legible } = require('../outside');

const REST_MS = 20e3; // so long the browser shows that he is at work in a tab, after the last thing he did there
/** The words that run it in a page of Bob's own browser, which may ask once more for a caption file that the page has loaded. */
const call = (req) => `(${inVideo})(${JSON.stringify(req)}, (url) => fetch(url, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : ''), () => ''))`;
const PAGES = 40, MOST_CUES = 40000;
const plain = (s, most = 200) => legible(tame(String(s || ''))).replace(/\s+/g, ' ').trim().slice(0, most);
const problem = (code, text) => Object.assign(new Error(text), { video: code, pushedBack: true });
/** What went wrong, for the user. Nothing here is guessed: each has one cause. */
const SAYS = {
  novideo: 'I can’t find a video on this page.',
  boxed: ({ host }) => `This video sits in a box of ${host || 'another site'} that I can’t reach from this page. Open it on its own page, then ask me again.`,
  locked: 'This video is copy-protected, so I can’t take a picture of it.',
  ad: 'An ad is running. Ask me again when the video goes on.',
  nopicture: 'The video has no picture yet. Let it play for a moment first.', tainted: 'This site doesn’t let me take a picture of its video.',
  noseek: 'The video doesn’t let me jump to that place.', noplay: 'The page doesn’t let me start the video. Press play yourself once.',
  nosound: 'I can’t hear this video.', failed: 'The page didn’t give me what I needed. It may have changed since I learned it.', unknown: 'I can’t do that with this video.',
};
const trouble = (r) => problem(r.error, typeof SAYS[r.error] === 'function' ? SAYS[r.error](r) : SAYS[r.error] || SAYS.failed);

/** What all three have in common. `ask(film, signal)` is the only thing that each does in its own way. */
class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.film = null; // what it says, see answer.js
  }

  async told(film, signal) {
    signal?.throwIfAborted();
    const r = await this.ask(film, signal);
    signal?.throwIfAborted();
    if (!r || typeof r !== 'object') throw problem('failed', SAYS.failed);
    if (r.error) throw trouble(r);
    return r;
  }

  state(signal) { return this.told({ do: 'state' }, signal); }

  /** Captions, chapters and what it is called. @returns the Film, with `cues` empty when the page offers none */
  async load(signal) {
    const s = await this.state(signal);
    if (this.film?.key === s.key) return Object.assign(this.film, { at: s.at });
    let rows = [], text = '', about = { from: '', lang: '', auto: false };
    try {
      for (let skip = 0, n = 0; n < PAGES; n++) {
        const r = await this.told({ do: 'captions', skip }, signal);
        about = { from: r.from, lang: plain(r.lang, 12), auto: r.auto === true };
        if (r.rows) { rows.push(...r.rows); skip = rows.length; } else { text += r.text || ''; skip = text.length; }
        if (skip >= r.total || !(r.rows?.length || r.text?.length) || rows.length > MOST_CUES) break;
      }
    } catch (e) {
      if (e.video !== 'nocaptions') throw e;
    }
    if (text) rows = rowsOf(text);
    const { list = [] } = await this.told({ do: 'chapters' }, signal).catch((e) => { if (signal?.aborted) throw e; return {}; });
    const chapters = list.filter((c) => Number.isFinite(c.at)).map((c) => ({ at: c.at, title: plain(c.title, 160) })).filter((c) => c.title);
    return (this.film = this.filmOf({ ...s, ...about, chapters }, cuesOf(rows, { length: s.length })));
  }

  filmOf({ key, link, site, name, title, by, length, at, live, locked, auto, lang, chapters }, cues) {
    const film = new Film({ key, site, name: plain(name, 80), title: plain(title), by: plain(by, 80), length: length || cues.at(-1)?.to || 0, cues, passages: passagesOf(cues, chapters), chapters, auto });
    return Object.assign(film, { at, live, locked, lang, link: typeof link === 'string' && /^https?:/.test(link) ? link.slice(0, 500) : '' });
  }

  /** Puts words in that Bob has listened to himself. */
  heard(cues) {
    const f = this.film;
    this.film = this.filmOf({ ...f, chapters: f.chapters, auto: true }, cues);
    this.film.listened = true;
    return this.film;
  }

  async seek(at, play = true, signal) {
    const r = await this.told({ do: 'seek', at: Math.max(0, at), ...(play ? { play: true } : {}) }, signal);
    if (r.held) throw problem('noplay', SAYS.noplay);
    return r;
  }
  play(signal) { return this.told({ do: 'play' }, signal); }
  pause(signal) { return this.told({ do: 'pause' }, signal); }
  still(at, width = 960, signal) { return this.told({ do: 'still', at: Math.max(0, at), width }, signal); }

  /** Where a menu or a box comes up in the picture. @returns { boxes, scenes } */
  async changes(times, signal) {
    const shots = [];
    for (let left = [...times]; left.length; ) {
      const r = await this.told({ do: 'probe', times: left.slice(0, 40) }, signal);
      if (!r.shots?.length) break;
      shots.push(...r.shots.filter((s) => typeof s.grey === 'string' && s.grey.length === s.w * s.h));
      left = left.filter((t) => t > r.shots.at(-1).at);
    }
    return newBoxes(shots);
  }

  rest() {}
  close() { this.film = null; }
}

/** The tab in front, through the extension. The person has allowed the site, and the browser shows that he is there. */
class LinkPlayer extends Player {
  constructor(ctx, reach, tab) {
    super(ctx);
    Object.assign(this, { kind: 'link', reach, ch: reach.ch, tab, page: null });
  }

  async ask(film, signal, again = false) {
    clearTimeout(this.timer);
    try {
      this.page ||= await this.ch.read(this.tab);
      signal?.throwIfAborted();
      return await this.ch.video(this.page, film);
    } catch (e) {
      const stale = e.code === 'STALE' && !again;
      if (!stale) throw e.code === 'PERMISSION' ? problem('permission', 'Allow me on this site in the box that just opened in your browser. Then ask me again.') : e.code || !e.message ? problem('link', LINKS[e.code] || 'The browser didn’t answer. Ask me once more.') : e;
      this.page = null; // the page has changed a little, as pages do. Read it again, once
    } finally {
      this.rest();
    }
    return this.ask(film, signal, true);
  }

  /** The frame on the page goes a little after the last question. The yes for a single visit stays until then. */
  rest() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.tab.permission === 'always' && this.page) { this.page = null; void this.ch.end(this.tab).catch(() => {}); } }, REST_MS);
    this.timer.unref?.();
  }

  /** Whether the tab is still there, on that site. Looking on the page itself would make the browser say each time that he is at work. */
  async open() {
    try { return (await this.ch.tabs(this.tab.browser)).some((t) => t.tabId === this.tab.tabId && t.origin === this.tab.origin); } catch { return false; }
  }

  close() { super.close(); clearTimeout(this.timer); void this.ch.close(); }
}
const LINKS = { BLOCKED: 'I stay out of this page, so I can’t see its video.', BUSY: 'I’m still at work in that tab. Try again in a moment.', timeout: 'The browser didn’t answer in time. Ask me once more.', offline: 'Your browser isn’t connected any more. Say “connect to my browser” to link it again.', TOO_LARGE: 'The captions of this page are too long for me.' };

/** A page in Bob's own browser, for a link that somebody gives him, or for listening. Only there he hears a film. */
class OwnPlayer extends Player {
  constructor(ctx, tab, url) {
    super(ctx);
    Object.assign(this, { kind: 'own', tab, url });
    tab.onClosed = () => this.pause().catch(() => {});
  }

  static async visit(ctx, url, signal) {
    const web = ctx.agent.web || ctx.parts?.web;
    if (!web?.engine) throw problem('own', 'My own browser isn’t there just now.');
    const tab = web.engine().open();
    try {
      await tab.go(url, signal);
      await tab.refuseCookies?.('video').catch(() => {});
      const it = new OwnPlayer(ctx, tab, url);
      for (let i = 0; ; i++) {
        const s = await it.ask({ do: 'state' }, signal);
        if (!s?.error && (s.length || s.live)) return it;
        if (i >= 12) { if (s?.error) throw trouble(s); return it; }
        await new Promise((r) => setTimeout(r, 400)); // players come a little after their page
        signal?.throwIfAborted();
      }
    } catch (e) {
      tab.close();
      throw signal?.aborted || e.video ? e : problem('own', `I couldn’t open that link: ${String(e.message || 'it did not load').replace(/\.$/, '')}.`);
    }
  }

  async ask(film, signal) {
    if (!this.tab.alive) return { error: 'novideo' };
    const limit = film.do === 'listen' ? 20000 : 30000;
    let timer;
    const late = new Promise((r) => (timer = setTimeout(() => r({ error: 'failed' }), limit)));
    const stop = signal && new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason || new Error('Stopped.')), { once: true }));
    stop?.catch(() => {});
    return Promise.race([this.tab.inside([{ code: call(film) }]), late, ...(stop ? [stop] : [])]).finally(() => clearTimeout(timer));
  }

  /** The user wants to see it: only then the window comes up, with sound. */
  async seek(at, play = true, signal) {
    if (play) this.tab.show();
    return super.seek(at, play, signal);
  }

  async open() { return this.tab.alive; }
  close() { super.close(); this.tab.close(); }
}

const PLAYS = /\.(?:mp4|m4v|mov|webm|mkv|avi|ogv|mpe?g|wmv)$/i, BESIDE = ['.vtt', '.srt', '.sbv', '.ttml'];
/** A film on this PC, in the program that shows it. Its captions lie beside it, as players find them too. */
class FilePlayer extends Player {
  constructor(ctx, file, media) {
    super(ctx);
    Object.assign(this, { kind: 'file', file, media, key: `file:${file}` });
  }

  /** The one that is open in the player in front, or null. */
  static async inFront(ctx, front) {
    const media = ctx.parts?.music?.music?.player || ctx.player, name = String(front?.title || '').split(/\s[-–—|]\s/).find((s) => PLAYS.test(s.trim()))?.trim();
    const s = await media?.now?.().catch(() => undefined);
    const wanted = name || (s?.title && !s.artist ? s.title : '');
    if (!wanted) return null;
    const hits = await ctx.files.find(wanted, { also: PLAYS }).catch(() => []);
    const hit = hits.find((h) => PLAYS.test(h.file) && h.score >= 3);
    return hit ? new FilePlayer(ctx, hit.file, media) : null;
  }

  async session() {
    const all = await this.media?.sessions?.().catch(() => undefined), base = path.parse(this.file);
    return all?.find((s) => [base.name, base.base].some((n) => s.title?.toLowerCase() === n.toLowerCase())) || all?.find((s) => s.current && !/^(?:Spotify|Edge|Chrome|Firefox)$/.test(s.app)) || null;
  }

  async captionsFile() {
    const { dir, name } = path.parse(this.file), list = await fs.promises.readdir(dir).catch(() => []);
    const mine = list.filter((f) => BESIDE.includes(path.extname(f).toLowerCase()) && f.toLowerCase().startsWith(name.toLowerCase()) && /^(?:\.[\w-]{2,12}){0,2}$/.test(f.slice(name.length, -path.extname(f).length)));
    return mine.sort((a, b) => (/\.en\b/i.test(b) ? 1 : 0) - (/\.en\b/i.test(a) ? 1 : 0) || a.length - b.length)[0] || '';
  }

  /** The film once more, unseen, for a picture at a second. It is this file and nothing else, and it goes with the window. */
  async picture(film, signal) {
    if (!this.view) {
      const { BrowserWindow } = this.ctx.electron || require('electron');
      this.view = new BrowserWindow({ show: false, width: 640, height: 400, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: false, backgroundThrottling: false, partition: 'video-still' } });
      this.view.webContents.setAudioMuted(true);
      this.view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      await this.view.loadURL(pathToFileURL(this.file).href).catch(() => {});
    }
    signal?.throwIfAborted();
    return this.view.webContents.executeJavaScriptInIsolatedWorld(1021, [{ code: call(film) }], true).catch(() => ({ error: 'nopicture' }));
  }

  async ask(film, signal) {
    const s = await this.session();
    switch (film.do) {
      case 'state': return { key: this.key, site: 'file', name: 'your PC', title: path.parse(this.file).name, by: '', at: (s?.at || 0) / 1000, length: (s?.length || 0) / 1000, paused: !s?.playing, locked: false, live: false };
      case 'captions': {
        const f = await this.captionsFile();
        if (!f) return { error: 'nocaptions' };
        const text = await fs.promises.readFile(path.join(path.dirname(this.file), f), 'utf8');
        return { from: 'file', lang: '', auto: false, total: text.length, text: text.slice(film.skip || 0, (film.skip || 0) + 300000) };
      }
      case 'chapters': return { from: '', list: [] };
      case 'seek': {
        if (!s || s.can?.position === false || !(await this.media.act(s, 'seek', Math.round(film.at * 1000)))) return { error: 'noseek' };
        if (film.play && !s.playing) await this.media.act(s, 'play');
        return { ok: true, at: film.at, playing: !!film.play || s.playing };
      }
      case 'play': case 'pause': return s && await this.media.act(s, film.do) ? { ok: true } : { error: 'noplay' };
      case 'still': case 'probe': case 'listen': case 'hush': return this.picture(film, signal);
      default: return { error: 'unknown' };
    }
  }

  async open() { return !!(await this.session()); }
  close() { super.close(); if (this.view && !this.view.isDestroyed()) this.view.destroy(); this.view = null; }
}

/** An address of a page that may have a video, as it was typed or read out, or ''. */
function linkIn(text) {
  const m = /\b(?:https?:\/\/|www\.)[^\s<>"“”]+|\b(?:youtu\.be|(?:m\.)?youtube\.com|vimeo\.com)\/[^\s<>"“”]+/i.exec(text || '');
  if (!m) return '';
  try {
    const u = new URL(/^https?:/i.test(m[0]) ? m[0] : `https://${m[0]}`.replace(/[).,;!?]+$/, ''));
    return u.hostname.includes('.') && !u.username ? u.href.replace(/[).,;!?]+$/, '') : '';
  } catch { return ''; }
}

module.exports = { Player, LinkPlayer, OwnPlayer, FilePlayer, linkIn, trouble, problem, PLAYS };
