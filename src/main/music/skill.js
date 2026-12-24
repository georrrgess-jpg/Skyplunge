'use strict';
// Music without the model: which song this is, a playlist by its name, a song by its
// singer. Whatever he can't do for sure goes on to the model, with what he knows.
const { clean } = require('../local');
const { wish } = require('./phrases');
const { readLink, isShort } = require('./links');
const { song } = require('./music');

const FRESH_MS = 1500; // what is playing was looked up while they were still asking
const LEARN_MS = 5 * 60e3; // for so long, what the model finds is the playlist they asked for
const list = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** @param o { music, playlists, talk, agent, readClip(), widget(data), now } */
function musicSkill({ music, playlists, talk, agent, readClip, widget = () => false, now = Date.now }) {
  let ahead = null, wanted = null;
  const lookAhead = () => {
    if (!ahead || now() - ahead.at > FRESH_MS) ahead = { at: now(), what: music.now().catch(() => undefined) };
    return ahead.what;
  };
  const says = (answer, more = {}) => ({ answer, ...more });
  const known = (name, whole) => !!(playlists.find(whole).hit || playlists.find(name).hit);

  /** Whether nothing else has come up since they asked. */
  const still = () => {
    const { epoch, request } = talk;
    return () => talk.active && talk.epoch === epoch && talk.request === request;
  };

  const about = {
    title: (s) => `${s.title}${s.artist ? ` by ${s.artist}` : ''}`,
    artist: (s) => (s.artist ? `${s.artist}. The song is ${s.title}` : `I only know its title: ${s.title}`),
    album: (s) => (s.album ? `It’s on ${s.album}${s.artist ? ` by ${s.artist}` : ''}` : `I can’t see the album. The song is ${song(s)}`),
  };

  async function tell(act) {
    const s = await lookAhead();
    ahead = null;
    if (s === undefined) return null; // the model can look at the screen
    if (!s) return says('I can’t see anything playing on this PC.');
    if (!s.title) return says(`${s.app || 'Something'} is ${s.playing ? 'playing' : 'paused'}, but it doesn’t say what.`);
    if (act === 'show') {
      const shown = widget(s);
      return says(`${s.playing ? '' : 'Paused: '}${song(s)}${s.app ? `, in ${s.app}` : ''}.`, shown ? { voice: 'Here you go.' } : {});
    }
    return says(`${about[act](s)}${act === 'title' && s.app ? `, in ${s.app}` : ''}.${s.playing ? '' : ' It’s paused.'}`);
  }

  async function playlist(w) {
    const going = still(), name = w.name, title = w.liked ? 'your liked songs' : `“${name}”`;
    await agent.vet(`Playing ${w.liked ? 'your liked songs' : `the playlist “${name}”`}`);
    if (!going()) return true;
    talk.setState('acting', `${w.shuffle ? 'Shuffling' : 'Playing'} ${title}`);
    let hit = null, how = 'known', many = null;
    if (w.liked && (!w.service || w.service === 'Spotify') && music.hasSpotify) hit = { name: 'Liked Songs', title: 'Liked Songs', service: 'Spotify', kind: 'liked', link: 'spotify:collection' };
    else ({ hit, how, many } = await music.find(name, { service: w.service, start: true, going }));
    if (!going()) return true;
    if (!hit) {
      wanted = w.liked ? null : { name, at: now(), request: talk.request, service: w.service };
      agent.note(many
        ? `Several playlists could be “${name}”: ${many.slice(0, 5).map((x) => x.title || x.name).join(', ')}. Ask which one, unless one is plainly meant`
        : `Bob does not know the link of the playlist “${name}” yet and did not find it in a player that is open. Find it on the page or in the program and play it${w.shuffle ? ' on shuffle' : ''}`);
      return null;
    }
    const r = await music.start(hit, { shuffle: w.shuffle, going });
    if (!going()) return true;
    const first = how === 'found' ? ' I’ve kept its link, so it’s quicker next time.' : '';
    if (r.playing) {
      const on = song(r.playing), what = w.liked ? 'your liked songs' : hit.title || hit.name;
      const mixed = w.shuffle && !r.shuffled ? ` ${r.playing.app || 'The player'} wouldn’t let me switch shuffle on, though.` : '';
      const start = r.resumed ? `${what} is on already${w.shuffle && r.shuffled ? ', and shuffled now' : ''}` : `${w.shuffle && r.shuffled ? 'Shuffling' : 'Playing'} ${what}`;
      return says(`${start}${on ? `: ${on}` : ''}.${mixed}${first}`, { voice: `${start}.${mixed}` });
    }
    if (r.pressed) return says(`I opened ${hit.title || hit.name} and pressed play. I can’t check from here whether it’s playing.`);
    agent.note(`Bob has opened the playlist “${hit.title || hit.name}” in ${hit.service} (${hit.link}), but it is not playing yet. Press the big play button on its page${w.shuffle ? ' and switch shuffle on' : ''}; do not search for it again`);
    return null;
  }

  async function learn(w) {
    const text = await readClip(), link = readLink(text);
    if (!link) {
      if (isShort(text)) return says('That’s a short link that only Spotify’s site can read. In Spotify, choose Share, then “Copy link to playlist”, and tell me again.');
      if (agent.running) return null; // it may be about the job
      return says(`I need its link for that. In your player, choose Share and copy the playlist’s link. Then say “this is my ${w.name} playlist” again.`);
    }
    if (!playlists.keep({ name: w.name, link: link.link, how: 'copied' })) return null;
    return says(`Got it. That’s your ${w.name} playlist on ${link.service}. Say “shuffle my ${w.name} playlist” whenever you like.`);
  }

  async function find(w) {
    const going = still();
    if (!music.hasSpotify || (w.service && w.service !== 'Spotify')) return null;
    await agent.vet(`Playing ${w.title} by ${w.artist}`);
    if (!going()) return true;
    talk.setState('acting', `Looking for ${w.title}`);
    const s = await music.song(w, { going });
    if (!going()) return true;
    if (s) return says(`Playing ${song(s)}.`);
    agent.note(`Bob has opened Spotify’s search results for “${w.title}” by ${w.artist}. Press the play button of the right one`);
    return null;
  }

  /** Only a name: a singer, an album. In Spotify, unless a video page is before them, where it may mean what is on it. */
  async function anyone(w) {
    const going = still();
    if (!music.hasSpotify) return null;
    await agent.vet(`Playing ${w.name}`);
    if (!going()) return true;
    talk.setState('acting', `Looking for ${w.name}`);
    const s = await music.named(w.name, { going });
    if (!going()) return true;
    if (s) return says(`Playing ${song(s)}.`);
    agent.note(`Bob has opened Spotify’s search results for “${w.name}”. Press the play button of the right one`);
    return null;
  }

  /** "Put some music on": what is paused goes on, else the songs they have liked. */
  async function some() {
    const s = await music.now().catch(() => undefined);
    if (s?.playing) return says(`It’s already playing: ${song(s)}.`);
    if (s && /spotify|music|itunes|deezer|tidal/i.test(s.app || '')) {
      await agent.vet('Playing music');
      if (await music.act('play')) return says(`Playing ${song(s)}.`);
    }
    return music.hasSpotify ? playlist({ name: 'liked songs', liked: true, shuffle: true, service: '' }) : null;
  }

  const DOES = {
    anyone, some,
    title: () => tell('title'), artist: () => tell('artist'), album: () => tell('album'), show: () => tell('show'),
    playlist, learn, song: find,
    list: async () => (playlists.items.length ? says(`${playlists.items.length === 1 ? 'One' : `${playlists.items.length}`}: ${list(playlists.items.slice(-12).map((x) => x.name))}. They’re on the Memory page, where you can remove them.`) : says('None yet. Copy a playlist’s link and say “this is my gym playlist”, or just ask me to play one.')),
    forget: async (w) => {
      const { hit } = playlists.find(w.name);
      return hit && playlists.remove(hit.id) ? says(`Forgotten. I no longer know the link of your ${hit.name} playlist. The playlist itself is still there.`) : null;
    },
  };
  /** They were asked first and said no. The model must not try it another way. */
  const refused = (e) => {
    if (!e.refused) throw e;
    if (!agent.running) talk.setState('ready');
    return e.why ? true : says('Okay, I won’t.');
  };
  const READS = new Set(['title', 'artist', 'album', 'show', 'list']);

  agent.on('finished', async () => {
    const w = wanted;
    if (!w || w.request !== talk.request) return void (wanted = null);
    if (talk.jobs?.queue?.length) return;
    wanted = null;
    if (agent.ended?.op !== 'done' || now() - w.at > LEARN_MS) return;
    // The model has found it: it is on a page or in a list that is open now.
    await music.find(w.name, { service: w.service }).catch((e) => console.error('Playlist:', e.message));
  });

  return {
    order: 47,
    brief: true,
    match(text, { running, wasAsked } = {}) {
      const said = clean(text);
      const w = wish(said, known);
      if (!w) return null;
      if (w.act === 'song' && w.service && w.service !== 'Spotify') return null; // their pages are searched as before
      const reads = READS.has(w.act);
      // "Play Minecraft" is a program, "play next" a button, and with a page of videos before them it may be one of those.
      if (w.act === 'anyone' && (!music.hasSpotify || music.apps?.find?.(w.name) || music.onVideos() || talk.understand?.(text).steps.length)) return null;
      if (running && !reads && !['learn', 'forget'].includes(w.act)) return null; // his hands are busy, and it may be about the job
      if (wasAsked && !reads) return null;
      if (reads && w.act !== 'list') lookAhead();
      else if (w.act === 'playlist' || ['song', 'anyone', 'some'].includes(w.act)) music.player.warm?.();
      return { care: reads ? 'now' : 'soon', reads, run: () => DOES[w.act]({ ...w, said }).catch(refused) };
    },
  };
}

module.exports = { musicSkill };
