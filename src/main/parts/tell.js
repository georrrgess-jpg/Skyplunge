'use strict';
// "Where am I?", "what's on my screen?", "what is this?" for somebody who can't see it, told from what the windows say about
// themselves; see ../easier/tell.js. The first is always answered here. The others only when they have said that they can't
// see the screen: anybody else means the picture, and that is for the model.
const { where, screen, presses, thing, pieces, asks } = require('../easier/tell');
const { stateOf } = require('../outline');

const GOING_MS = 90e3; // so long "next" belongs to this

module.exports = (ctx) => {
  const { talk, agent, input, uia, settings } = ctx;
  let told = null; // { pieces, at, when }
  const plainly = () => settings.get('describe') === true;
  const front = () => {
    const w = input.listWindows().find((x) => x.front) || input.front?.();
    return w ? { ...w, name: ctx.apps?.nameOf?.(w.exe) || w.app || NICE[String(w.exe || '').toLowerCase().replace(/\.exe$/, '')] || '' } : null;
  };
  const NICE = { winword: 'Word', excel: 'Excel', powerpnt: 'PowerPoint', outlook: 'Outlook', olk: 'Outlook', chrome: 'Google Chrome', msedge: 'Microsoft Edge', firefox: 'Firefox', explorer: 'File Explorer', notepad: 'Notepad', applicationframehost: '', code: 'Visual Studio Code', teams: 'Teams', 'ms-teams': 'Teams', spotify: 'Spotify', systemsettings: 'Windows Settings', acrobat: 'Acrobat', brave: 'Brave' };

  function tell(sentences) {
    told = { pieces: pieces(sentences), at: 0, when: Date.now() };
    return piece();
  }
  function piece() {
    told.when = Date.now();
    const more = told.pieces.length - told.at - 1, text = told.pieces[told.at];
    return { answer: more > 0 ? `${text} Say “next” for more.` : text };
  }
  const look = (id) => uia.outline(id, { max: 300, patience: 2500, words: true });
  async function focus(id) {
    const f = await Promise.resolve(uia.focused?.({ value: true })).catch(() => null);
    if (f?.name || f?.type) return { ...f, ...stateOf(f) };
    return (await look(id))?.items?.find((i) => i.focused) || null;
  }

  const DOES = {
    async where() {
      const w = front();
      return { answer: where(w, w && (await focus(w.id))) };
    },
    async screen() {
      const w = front(), o = w && (await look(w.id));
      if (!o?.items?.length) return null; // the model looks at the picture
      return tell(screen(w, o));
    },
    async presses() {
      const w = front(), o = w && (await look(w.id));
      return o ? tell(presses(o)) : null;
    },
    async this() {
      const p = input.cursor?.();
      if (!p) return null;
      const w = front(), o = w && (await look(w.id));
      const under = o?.items?.filter((i) => Math.abs(i.x - p.x) <= i.w / 2 && Math.abs(i.y - p.y) <= i.h / 2).sort((a, b) => a.w * a.h - b.w * b.h)[0];
      const name = under?.name || (await Promise.resolve(uia.nameAt?.(p.x, p.y)).catch(() => ''));
      return under ? { answer: `The mouse is on ${thing(under)}` } : name ? { answer: `The mouse is on “${name}”.` } : null; // a picture: the model describes it
    },
    async top() {
      const w = front(), text = w && (await Promise.resolve(uia.text?.(w.id, { page: true })).catch(() => ''));
      const words = typeof text === 'string' ? text : text?.text;
      return words?.trim() ? tell(words.trim().split(/(?<=[.!?…])\s+|\n+/).filter(Boolean)) : null;
    },
    next: async () => (told.at + 1 < told.pieces.length ? (told.at++, piece()) : ((told = null), { answer: 'That was all of it.' })),
    back: async () => ((told.at = Math.max(0, told.at - 1)), piece()),
    again: async () => piece(),
    start: async () => ((told.at = 0), piece()),
    enough: async () => ((told = null), { answer: 'Okay.', voice: '' }),
  };

  talk.use({
    order: 11.01,
    match(text, { running, wasAsked } = {}) {
      if (wasAsked || running) return null;
      if (told && Date.now() - told.when > GOING_MS) told = null;
      const what = asks(text, !!told && told.pieces.length > 1);
      if (!what || (['screen', 'this'].includes(what) && !plainly())) return null;
      return { care: 'soon', run: DOES[what] };
    },
  });
  // Something else has been said since: "next" is about that now.
  talk.on?.('asked', (t) => told && !asks(t, true) && (told = null));
  // And what the model says is for the ear alone, too.
  agent.lore?.push(() => (plainly() ? 'They can’t see the screen: say what is there in words, in order from top to bottom, read out the text that matters, name buttons by their words, never by colour, look or place alone, and never say “as you can see”.' : ''));

  return { where: DOES.where, screen: DOES.screen, thing: (t) => thing(t) };
};
