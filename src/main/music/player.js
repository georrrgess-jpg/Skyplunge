'use strict';
// The player that is on right now, whichever program it is in. Windows answers in
// some ten milliseconds; where it can't (another system, a hung service) every call
// gives undefined, and whoever asked presses the media keys instead.
const path = require('path');
const { Worker } = require('worker_threads');
const { sign, leave, known } = require('../leave');

const ASK_MS = 1500;
const START_MS = 4000; // the first answer, while its thread is still starting
const IDLE_MS = 5 * 60e3; // then its thread ends; starting it again takes a tenth of a second

const NAMES = [
  [/spotify/i, 'Spotify'], [/youtube.?music/i, 'YouTube Music'], [/apple.?music/i, 'Apple Music'], [/itunes/i, 'iTunes'], [/zune|media.?player/i, 'Media Player'], [/tidal/i, 'Tidal'], [/deezer/i, 'Deezer'],
  [/amazon.?music/i, 'Amazon Music'], [/vlc/i, 'VLC'], [/foobar/i, 'foobar2000'], [/msedge|microsoftedge/i, 'Edge'], [/chrome/i, 'Chrome'], [/firefox|308046B0AF4A39CB/i, 'Firefox'], [/brave/i, 'Brave'], [/opera/i, 'Opera'], [/vivaldi/i, 'Vivaldi'],
];
const BROWSERS = new Set(['Edge', 'Chrome', 'Firefox', 'Brave', 'Opera', 'Vivaldi']);
/** "SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify" to "Spotify" */
function nameOf(id = '') {
  const known = NAMES.find(([re]) => re.test(id));
  if (known) return known[1];
  return id.split(/[!\\/]/).at(-1).replace(/\.exe$/i, '').replace(/^[\w]+\.(?=\w)/, '').replace(/_.*$/, '');
}

class Player {
  /** @param make the thread that talks to Windows; tests bring their own, or null for a PC that knows of no player */
  constructor({ make } = {}) {
    this.make = make !== undefined ? make : (process.platform === 'win32' ? (stop) => { const w = new Worker(path.join(__dirname, 'media-worker.js'), { workerData: { stop } }); return known(w, () => leave(w, stop)); } : null);
    this.pending = new Map();
    this.next = 1;
  }

  /** Gets the thread going, so that the first question is as quick as the second. */
  warm() {
    if (!this.make || this.broken) return;
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.rest(), IDLE_MS);
    this.idle.unref?.();
    if (this.worker) return;
    this.told = false;
    const stop = sign(), worker = (this.worker = this.make(stop));
    worker.stop = stop;
    worker.on('message', (m) => {
      this.told = true;
      if (m.id !== undefined) return this.pending.get(m.id)?.(m);
      if (m.ready) return;
      console.error('The media controls are unavailable:', m.error);
      this.broken = true; // it would be no different next time
      this.rest();
    });
    worker.on('error', (e) => {
      console.error('The media controls are unavailable:', e.message);
      if (this.worker === worker) this.rest();
    });
    worker.unref?.();
  }

  rest() {
    clearTimeout(this.idle);
    const { worker } = this;
    this.worker = null;
    if (worker) leave(worker, worker.stop);
    for (const done of [...this.pending.values()]) done({});
  }

  ask(message) {
    const starting = !this.worker || !this.told;
    this.warm();
    if (!this.worker) return Promise.resolve(undefined);
    return new Promise((resolve) => {
      const id = this.next++;
      const finish = (m) => {
        clearTimeout(timer);
        this.pending.delete(id);
        if (m.error) console.error('Media controls:', m.error);
        resolve(m.error ? undefined : m.result);
      };
      const timer = setTimeout(() => {
        finish({ error: 'no answer' });
        this.rest(); // whatever it hangs on, a new one starts free of it
      }, starting ? START_MS : ASK_MS);
      this.pending.set(id, finish);
      this.worker.postMessage({ id, ...message });
    });
  }

  /** Everything that plays or is paused; undefined when Windows can't be asked. */
  async sessions() {
    const list = await this.ask({ kind: 'sessions' });
    return Array.isArray(list) ? list.map((s) => ({ ...s, app: nameOf(s.id) })) : undefined;
  }

  /**
   * The one that is meant: of the program they named, or else what can be heard, or else what Windows would give a media key to.
   * @returns { id, app, title, artist, album, playing, shuffle, repeat, at, length, can }, null when there is none, undefined when Windows can't be asked
   */
  async now(app = '') {
    const list = await this.sessions();
    if (!list) return undefined;
    const mine = app ? list.filter((s) => s.app.toLowerCase() === app.toLowerCase()) : list;
    return mine.find((s) => s.playing && s.current) || mine.find((s) => s.playing) || mine.find((s) => s.current) || mine[0] || null;
  }

  /** @returns whether the program took it, or undefined when Windows can't be asked */
  act(session, deed, value) {
    return this.ask({ kind: 'act', app: session.id, deed, value });
  }
}

module.exports = { Player, nameOf, BROWSERS };
