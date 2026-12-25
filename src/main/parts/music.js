'use strict';
// Music at a word: the buttons of whatever is playing, what it is, and playlists by
// their names. The others can use it too: now(), act(deed), onTrack(fn).
const path = require('path');
const { Player } = require('../music/player');
const { Music } = require('../music/music');
const { Playlists } = require('../music/links');
const { musicSkill } = require('../music/skill');
const { laterSkill } = require('../music/later');

const PRESSES = new Set(['play', 'pause', 'next', 'previous', 'shuffle', 'repeat', 'restart']);

module.exports = (ctx) => {
  const { app, agent, talk, input, uia, apps, shell, clipboard, clip, home } = ctx;
  const player = ctx.player || new Player();
  const playlists = new Playlists(path.join(app.getPath('userData'), 'playlists.json'));
  const music = new Music({ player, playlists, uia, input, apps, agent, times: ctx.musicTimes, open: (url) => (ctx.openLink || ((u) => shell.openExternal(u)))(url) });
  talk.music = music; // the player's buttons among the instant commands, see session.js

  // --- the card on the screen ---------------------------------------------------------
  const KEY = 'music';
  let quiet = null, id = null;
  const card = ({ title, artist, app: from, playing, shuffle }) => ({ title, artist, app: from, playing, shuffle: !!shuffle });
  const widget = (s) => {
    const { widgets } = ctx.parts;
    if (!widgets?.put) return false;
    id = widgets.put('music', card(s), { key: KEY });
    // It follows the music for as long as it is there.
    quiet ||= music.onTrack((next) => {
      if (widgets.has && !widgets.has(KEY)) return void (quiet?.(), (quiet = null));
      if (next) widgets.put('music', card(next), { key: KEY });
    });
    return id !== false;
  };

  const skill = musicSkill({ music, playlists, talk, agent, widget, readClip: async () => ((await clip.isSecret()) ? '' : String((await clipboard.readText().catch(() => '')) || '')) });
  talk.use(skill);
  talk.on('hearing', (on) => on && player.warm()); // its thread is up by the time they have said what they want
  let loud = null; // while it fades: how to have it as loud as it was
  const later = laterSkill({ music, async fade(going) {
    const pc = ctx.parts.pc?.inside, who = pc?.who?.('music'), was = who && pc.mixer.programs(pc.exeOf)?.find((p) => who.exes.includes(p.exe) && !p.muted);
    if (!was) return () => {};
    const to = (level) => pc.mixer.setProgram(who.exes, pc.exeOf, { level });
    loud = () => ((loud = null), to(was.level));
    for (let i = 11; i > 0 && going(); i--) {
      to(Math.round((was.level * i) / 12));
      await new Promise((r) => setTimeout(r, ctx.musicTimes?.fade ?? 1200));
    }
    return () => loud?.();
  } });
  talk.use(later);
  ctx.onQuit?.(() => {
    later.close();
    loud?.(); // Windows remembers how loud a program was
    quiet?.();
    player.rest();
  });

  const items = () => playlists.items.map(({ id: n, name, title, service, how, at }) => ({ id: n, name, title, service, how, at })).reverse();
  return {
    now: () => music.now(),
    act: (deed, value) => (PRESSES.has(deed) ? music.act(deed, value) : Promise.resolve(false)),
    onTrack: (fn) => music.onTrack(fn),
    show: async () => {
      const s = await music.now();
      return s ? widget(s) : false;
    },
    list: items,
    forget: (n) => {
      const gone = playlists.remove(Number(n));
      if (gone) home?.ask?.('memory', 'told');
      return !!gone;
    },
    music, playlists, skill,
  };
};
