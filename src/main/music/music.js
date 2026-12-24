'use strict';
// Bob at the record player: the buttons, what is on, and playlists by their names.
// A playlist's link opens it in an instant, but a program that shows a playlist does
// not play it yet, and its play button pauses when it is pressed at the wrong moment.
// So the button is only pressed when it says "Play", and whether music really comes is
// read from Windows afterwards. What he can't see, he says.
const { readLink, choose, plain } = require('./links');
const { BROWSERS } = require('./player');
const { isBrowser } = require('../apps');

const TIMES = {
  look: 60, // between two looks at the player
  took: 400, // for a button to show in what Windows says
  begins: 4500, // for the music to come once its page is open
  launch: 14000, // the same when the program has to start first
  find: 1500, // for a player that is open to list its playlists
  opens: 9000, // for one that isn't
  page: 1200, // until the page that was there before has made way, where nothing on it tells
};
const TITLES = { Spotify: /spotify/i, YouTube: /youtube/i, 'YouTube Music': /youtube music/i, 'Apple Music': /apple music/i };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const song = (s) => (s?.title ? `${s.title}${s.artist ? ` by ${s.artist}` : ''}` : '');
const tidy = (s) => String(s).replace(/\s+/g, ' ').trim().toLowerCase();

class Music {
  /**
   * @param o { player, playlists, open(url), uia, input, apps, agent, times }
   */
  constructor(o) {
    Object.assign(this, o);
    this.times = { ...TIMES, ...o.times };
    this.listeners = new Set();
  }

  // --- what is on -------------------------------------------------------------------
  /** { title, artist, album, app, playing, shuffle, ... }, null for nothing, undefined when this PC can't say. */
  now(app = '') {
    return this.player.now(app);
  }

  /** Tells `fn` whenever another song comes or the player is paused. Windows is only asked while somebody listens. @returns how to stop */
  onTrack(fn, every = 1000) {
    this.listeners.add(fn);
    const look = async () => {
      const s = await this.now().catch(() => undefined);
      if (!this.listeners.size) return (this.watching = null);
      const seen = s && JSON.stringify([s.app, s.title, s.artist, s.playing, s.shuffle, s.repeat]);
      if (s !== undefined && seen !== this.seen) {
        this.seen = seen;
        for (const f of [...this.listeners]) f(s);
      }
      this.watching = setTimeout(look, every);
      this.watching.unref?.();
    };
    if (this.listeners.size === 1) {
      this.seen = undefined;
      clearTimeout(this.watching);
      look();
    } else if (this.seen !== undefined) this.now().then((s) => s !== undefined && this.listeners.has(fn) && fn(s), () => {});
    return () => {
      this.listeners.delete(fn);
      if (!this.listeners.size) clearTimeout(this.watching);
    };
  }

  // --- the buttons --------------------------------------------------------------------
  /**
   * Presses one button of what is playing.
   * @returns what is on, true when a key was pressed blindly, or false when neither goes
   */
  async act(deed, value) {
    const s = await this.now();
    if (deed === 'shuffle' && value === undefined) value = !s?.shuffle;
    if (s && (await this.press(s, deed, value))) return { ...s, ...(deed === 'play' || deed === 'pause' ? { playing: deed === 'play' } : deed === 'shuffle' ? { shuffle: value } : {}) };
    const key = { play: 'playpause', pause: 'playpause', next: 'nexttrack', previous: 'prevtrack' }[deed];
    if (!key || (s && deed === 'play' && s.playing) || (s && deed === 'pause' && !s.playing)) return false;
    await this.input.combo([key]);
    return true;
  }

  async press(s, deed, value) {
    if ((deed === 'pause' && !s.playing) || (deed === 'play' && s.playing)) return true;
    if ((deed === 'shuffle' && s.shuffle === value) || (deed === 'repeat' && s.repeat === value)) return true;
    if (deed === 'restart') return s.can?.position !== false && !!(await this.player.act(s, 'seek', 0));
    if (s.can && deed in s.can && !s.can[deed]) return false;
    if (!(await this.player.act(s, deed, value))) return false;
    // A player begins its song anew when it is told to go back in the middle of it.
    if (deed === 'previous' && s.at > 3000 && s.app && !BROWSERS.has(s.app)) {
      const after = await this.until((x) => x && (x.title !== s.title || x.at < 2500), { app: s.app, most: this.times.took });
      if (after && after.title === s.title) await this.player.act(after, 'previous');
    }
    if (deed !== 'shuffle' && deed !== 'repeat') return true;
    return !!(await this.until((x) => x?.[deed] === value, { app: s.app, most: this.times.took * 2 }));
  }

  /** Waits until the player is as it should be. @returns it, or null when it never was */
  async until(good, { app = '', most, going = () => true }) {
    for (const end = Date.now() + most; ; await sleep(this.times.look)) {
      const s = await this.now(app);
      if (s === undefined || !going()) return null;
      if (good(s)) return s;
      if (Date.now() > end) return null;
    }
  }

  /**
   * One step of an instant command, see phrases.js.
   * @returns false when it has to be done with a media key
   */
  async perform(step) {
    const s = await this.now();
    if (!s) {
      if (step.kind === 'key' && !(s === null && step.media === 'play')) return false; // an old player may listen to keys alone
      throw new Error(s === null ? 'nothing is playing or paused on this PC' : 'Windows does not say what is playing');
    }
    if (step.media === 'pause' && !s.playing) step.note = 'It is paused already';
    else if (step.media === 'play' && s.playing) step.note = 'It’s already playing';
    for (let i = 0; i < (step.repeat || 1); i++) {
      if (await this.press(s, step.media, step.value)) continue;
      if (step.kind === 'key' && !i) return false;
      throw new Error(`${s.app || 'the player'} does not take that from Windows`);
    }
    return true;
  }

  // --- playlists ------------------------------------------------------------------------
  windows(service) {
    const all = this.input.listWindows();
    if (service === 'Spotify') {
      const own = all.filter((w) => w.exe === 'spotify');
      if (own.length) return own;
    }
    return all.filter((w) => isBrowser(w) && TITLES[service].test(w.title)).sort((a, b) => (b.front ? 1 : 0) - (a.front ? 1 : 0));
  }

  /** Whether a page of videos or of another player is what they look at. */
  onVideos() {
    const w = this.input.listWindows().find((x) => x.front);
    return !!w && isBrowser(w) && /\b(?:youtube|netflix|twitch|disney|iplayer|prime video|soundcloud|apple music|tiktok|vimeo)\b/i.test(w.title);
  }

  get hasSpotify() {
    return this.windows('Spotify').some((w) => w.exe === 'spotify') || !!this.apps.find('spotify');
  }

  /** The playlists that a player's window lists right now, or null when none is open. */
  async listed(service) {
    const [w] = this.windows(service);
    if (!w || !this.uia?.links) return null;
    const found = await this.uia.links(w.id, service === 'Apple Music' ? ['playlist/'] : service === 'Spotify' ? ['playlist', ':collection'] : ['list=']);
    const out = new Map();
    for (const { name, id, url } of found) {
      const link = readLink(id) || readLink(id.split(' ')[0].replace(/^listrow-(?:title|subtitle)-/, '')) || readLink(url);
      if (link && link.service === service && ['playlist', 'liked'].includes(link.kind) && name && !out.has(link.link)) out.set(link.link, { ...link, name: name.split('\n')[0].trim() });
    }
    return [...out.values()];
  }

  /**
   * Looks for a playlist by its name: what he knows, then what the open player lists, then the player that he starts for it.
   * @returns { hit, how } or { many } or {}
   */
  async find(name, { service = '', start = false, going = () => true } = {}) {
    const known = this.playlists.find(name, service);
    if (known.hit) return { hit: known.hit, how: 'known' };
    if (known.many) return known;
    const about = service ? [service] : Object.keys(TITLES);
    let seen = {};
    const look = async (most) => {
      for (const end = Date.now() + most; going(); await sleep(250)) {
        let open = false;
        for (const one of about) {
          const list = await this.listed(one);
          if (!list) continue;
          open = true;
          seen = choose(list, name);
          if (seen.hit) {
            const kept = this.playlists.keep({ name, title: seen.hit.name, link: seen.hit.link });
            return { hit: kept, how: 'found' };
          }
          if (seen.many) return seen;
        }
        if (Date.now() > end || (!open && !start)) return {};
      }
      return {};
    };
    const first = await look(this.times.find);
    if (first.hit || first.many || !start || (service && service !== 'Spotify') || !this.hasSpotify || this.windows('Spotify').length) return first;
    await this.open('spotify:');
    return look(this.times.opens);
  }

  /** Where a playlist opens on this PC. */
  address(item) {
    if (item.service !== 'Spotify') return item.link;
    if (this.hasSpotify) return item.kind === 'liked' ? item.link : `${item.link}:play`; // some versions begin by themselves with this, the others just open it
    return item.kind === 'liked' ? 'https://open.spotify.com/collection/tracks' : `https://open.spotify.com/${item.link.split(':').slice(1).join('/')}`;
  }

  /**
   * The big button of the page itself. The one in the player's bar below looks the same, but goes on with the last song.
   * @param item whose page it has to be. "Play" alone may still be on the page before it
   * @param since when it was opened
   */
  async button(item, plays, since) {
    const [w] = this.windows(item.service);
    if (!w || !this.uia?.called) return null;
    const titles = [item.title, item.name].filter(Boolean), own = titles.flatMap((n) => [`Play ${n}`, `Pause ${n}`]), any = [...plays, 'Play all', 'Play', 'Pause'];
    const box = this.input.windowInfo(w.id), foot = box.y + (box.height || Infinity) - 110 * (box.scale || 1);
    const all = (await this.uia.called(w.id, [...own, ...any, ...titles])).filter((b) => b.y < foot && !b.away);
    const buttons = all.filter((b) => [50000, 50005, 50011].includes(b.type)).sort((x, y) => x.y - y.y);
    const there = Date.now() - since > this.times.page * (item.title ? 2 : 1) || (item.title && all.some((b) => b.heading === 1 && tidy(b.name) === tidy(item.title)));
    const hit = [...own, ...(there ? any : [])].map((n) => buttons.find((b) => tidy(b.name) === tidy(n))).find(Boolean);
    return hit ? { ...hit, window: w.id } : null;
  }

  /**
   * Opens a playlist, gets it to play and makes sure that it does.
   * @returns { playing: what is on, shuffled, resumed } or { opened: true } when it is open and he can't tell or get it to play
   */
  async start(item, { shuffle = false, going = () => true } = {}) {
    const spotify = item.service === 'Spotify', running = !spotify || this.windows('Spotify').length > 0;
    const app = spotify && this.hasSpotify ? 'Spotify' : '';
    const before = await this.now(app);
    const all = JSON.stringify([before?.app, before?.title, before?.artist]);
    // Before it begins, or the first song would always be the same.
    let mixed = false;
    if (shuffle && app && before) mixed = await this.press(before, 'shuffle', true);
    if (!going()) return {};
    await this.open(this.address(item));
    if (before === undefined && !this.uia?.called) return { opened: true };
    const anew = (s) => !!s?.playing && (!before?.playing || JSON.stringify([s.app, s.title, s.artist]) !== all);
    const plays = shuffle && !app ? ['Shuffle', 'Shuffle play', 'Shuffle playlist'] : [];
    const since = Date.now();
    let s = null, pressed = 0, same = 0;
    for (const end = Date.now() + (running ? this.times.begins : this.times.launch); going() && Date.now() < end && pressed < 3; await sleep(this.times.look)) {
      s = await this.now(app);
      if (anew(s)) break;
      const there = await this.button(item, plays, since);
      if (!going()) return {};
      if (there && /^pause/i.test(there.name)) {
        // It says "Pause" while it plays: they have asked for what is on already.
        s = await this.now(app);
        if (s?.playing && ++same > 2) return this.mix(s, { shuffle, mixed, resumed: true, app, going });
        continue;
      }
      same = 0;
      if (!there) continue;
      s = await this.now(app);
      if (anew(s)) break; // it has begun since, and the button is about to say so
      pressed++;
      if (!(await this.uia.act(there.window, there, 'press'))) continue;
      if (/^shuffle/i.test(there.name)) mixed = true;
      if (s === undefined) return { opened: true, pressed: true };
      s = await this.until(anew, { app, most: 1500, going });
      if (s) break;
    }
    if (!anew(s)) return { opened: true };
    return this.mix(s, { shuffle, mixed, app, going });
  }

  /** Shuffles what has just begun, when that is wanted and did not go before. */
  async mix(s, { shuffle, mixed, resumed = false, app, going }) {
    if (!shuffle || !going()) return { playing: s, shuffled: false, resumed };
    if (s.shuffle || (mixed && s.shuffle === null)) return { playing: s, shuffled: true, resumed };
    const done = await this.press(s, 'shuffle', true);
    if (!done) return { playing: s, shuffled: mixed, resumed };
    if (!mixed && (await this.player.act(s, 'next'))) s = (await this.until((x) => x?.title && x.title !== s.title, { app, most: 1200, going })) || s; // the first one was not picked by chance
    return { playing: s, shuffled: true, resumed };
  }

  // --- a song by its singer ----------------------------------------------------------------
  /**
   * "Play Taylor Swift": Spotify's page of results has a button that is called just that for a singer, an album or
   * a playlist. Songs are called "Play X by Y" there: which one is meant, the model can see.
   * @returns what is on, or null with the results open
   */
  async named(name, { going = () => true } = {}) {
    const running = this.windows('Spotify').length > 0, before = await this.now('Spotify');
    await this.open(`spotify:search:${encodeURIComponent(name)}`);
    const mark = JSON.stringify([before?.title, before?.artist]), wanted = `play ${tidy(name)}`;
    const anew = (s) => !!s?.playing && (!before?.playing || JSON.stringify([s.title, s.artist]) !== mark);
    for (const end = Date.now() + (running ? this.times.begins : this.times.launch); going() && Date.now() < end; await sleep(200)) {
      const [win] = this.windows('Spotify');
      const hit = win && this.uia?.called ? (await this.uia.called(win.id, [`Play ${name}`])).filter((b) => b.type === 50000 && !b.away && tidy(b.name) === wanted).sort((a, b) => a.y - b.y)[0] : null;
      if (!hit || !going()) continue;
      if (!(await this.uia.act(win.id, hit, 'press'))) return null;
      return this.until(anew, { app: 'Spotify', most: 2500, going });
    }
    return null;
  }

  /** Has Spotify look for it, and plays the one that has just this name. @returns what is on, or null with the results open */
  async song({ title, artist }, { going = () => true } = {}) {
    const running = this.windows('Spotify').length > 0, before = await this.now('Spotify');
    await this.open(`spotify:search:${encodeURIComponent(`${title} ${artist}`)}`);
    const w = tidy(title), fits = (s) => !!s?.playing && plain(s.title).includes(plain(title));
    if (fits(before)) return before;
    for (const end = Date.now() + (running ? this.times.begins : this.times.launch); going() && Date.now() < end; await sleep(150)) {
      const [win] = this.windows('Spotify');
      const all = win && this.uia?.called ? await this.uia.called(win.id, [`Play ${title} by ${artist}`]) : [];
      const hit = all.find((b) => b.type === 50000 && tidy(b.name) === `play ${w} by ${tidy(artist)}`);
      if (!hit || !going()) continue;
      if (!(await this.uia.act(win.id, hit, 'press'))) return null;
      return this.until(fits, { app: 'Spotify', most: 2500, going });
    }
    return null;
  }
}

module.exports = { Music, song };
