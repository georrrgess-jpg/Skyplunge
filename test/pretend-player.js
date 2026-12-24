'use strict';
// A pretend Spotify: what Windows says about it, its window with a list of playlists and
// a page with a play button, and the links that open it. Behaves like the real one in
// what matters: a link only opens the page, and the button turns playing over.
const { Player } = require('../src/main/music/player');

const ID = (n) => String(n).padStart(22, '0');
const LISTS = [
  { name: 'Gym 💪', id: ID(1), songs: ['Eye of the Tiger', 'Stronger', 'Lose Yourself'] },
  { name: 'Chill Evening', id: ID(2), songs: ['Clair de Lune', 'Weightless'] },
  { name: 'Road Trip 2024', id: ID(3), songs: ['Africa'] },
  { name: 'Road Trip 2025', id: ID(4), songs: ['Hold the Line'] },
  { name: 'Liked Songs', id: 'liked', songs: ['My Favourite'] },
];

function pretend({ open = true, on = null, autoplay = false, slow = 5, deaf = false, shuffles = true, title = 'Spotify Premium', installed = true } = {}) {
  const w = { log: [], page: null, list: on ? LISTS.find((l) => l.name === on) : null, n: 0, playing: !!on, shuffle: false, repeat: 'off', at: 60000, open, session: !!on || open, deaf, shuffles, installed };
  const s = () => (w.session && w.list ? { id: 'Spotify.exe', title: w.list.songs[w.n % w.list.songs.length], artist: 'Somebody', album: 'Hits', playing: w.playing, shuffle: w.shuffle, repeat: w.repeat, at: w.at, length: 2e5, current: true, can: { play: true, pause: true, next: true, previous: true, shuffle: w.shuffles, repeat: true, position: true } } : null);
  const act = (deed, value) => {
    w.log.push(value === undefined ? deed : `${deed} ${value}`);
    if (deed === 'play' || deed === 'pause') w.playing = deed === 'play';
    if (deed === 'next') w.n++, (w.at = 0);
    if (deed === 'previous') w.at > 3000 ? (w.at = 0) : w.n--;
    if (deed === 'seek') w.at = value;
    if (deed === 'shuffle') w.shuffle = value;
    if (deed === 'repeat') w.repeat = value;
    return true;
  };
  // The thread of the real one, answering a moment later.
  const make = () => {
    const heard = [];
    setTimeout(() => heard.forEach((f) => f({ ready: !w.deaf, error: 'no such thing' })));
    return {
      on: (e, f) => e === 'message' && heard.push(f), unref() {}, terminate() {},
      postMessage: (m) => setTimeout(() => heard.forEach((f) => f({ id: m.id, result: m.kind === 'sessions' ? [s(), ...(w.others || [])].filter(Boolean) : m.app === 'Spotify.exe' ? act(m.deed, m.value) : (w.log.push(`${m.app} ${m.deed}`), true) })), slow),
    };
  };
  const begin = (list) => Object.assign(w, { list, n: w.shuffle ? 1 : 0, playing: true, at: 0, session: true });
  const openLink = async (url) => {
    w.log.push(`open ${url}`);
    const id = /playlist:(\w{22})/.exec(url)?.[1] || (/collection/.test(url) && 'liked');
    setTimeout(() => {
      w.open = true;
      w.page = LISTS.find((l) => l.id === id) || (/search:/.test(url) ? { search: decodeURIComponent(url.split('search:')[1]) } : null);
      if (autoplay && w.page?.songs) begin(w.page);
    }, 20);
  };
  const windows = () => (w.open ? [{ id: 9, title, exe: 'spotify', front: false }] : []);
  const BUTTON = { type: 50000, x: 300, w: 50, h: 50 };
  const uia = {
    links: async (id) => {
      if (id !== 9) return [];
      return LISTS.map((l) => ({ name: l.name, id: `listrow-title-spotify:${l.id === 'liked' ? 'collection:tracks' : `playlist:${l.id}`}`, url: '' }));
    },
    called: async (id, names) => {
      if (id !== 9 || !w.open) return [];
      const here = w.playing && w.list === w.page, all = [{ ...BUTTON, name: w.playing ? 'Pause' : 'Play', y: 980, bar: true }];
      if (w.page?.songs) all.push({ ...BUTTON, name: here ? 'Pause' : 'Play', y: 400 }, { ...BUTTON, type: 50020, heading: 1, name: w.page.name, y: 200 });
      if (w.page?.search) all.push({ ...BUTTON, name: 'Play Bohemian Rhapsody by Queen', y: 300 }, { ...BUTTON, name: 'Play Taylor Swift', y: 250 });
      return all.filter((b) => names.some((n) => n.toLowerCase() === b.name.toLowerCase()));
    },
    act: async (_id, b, how) => {
      w.log.push(`${how} ${b.name}${b.bar ? ' in the bar' : ''}`);
      if (/ by /.test(b.name)) begin({ songs: ['Bohemian Rhapsody'] });
      else if (b.name === 'Play Taylor Swift') begin({ songs: ['Cruel Summer'] });
      else if (b.name === 'Pause') w.playing = false;
      else begin(w.page);
      return 'invoke';
    },
  };
  return { ...w, w, make, player: new Player({ make }), openLink, windows, uia, LISTS };
}

module.exports = { pretend, ID, LISTS };
