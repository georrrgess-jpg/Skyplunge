'use strict';
// A direct request or an explicit pick in Home starts a read. No standing
// permission, background starts, clipboard or “whichever window is next”.
const { randomUUID } = require('node:crypto');
const { tidy } = require('../language');
const { protect } = require('../private-view');
const { LANGUAGES } = require('../translation/request');
const { allowed } = require('../translation/target');
const { Translation, reason } = require('../translation/session');

const START = /^translate (?:the text (?:on|in) )?(?:this|the|my|current|this current|the current) (?:window|screen)(?: (?:to|into|in) (.*))?$/i;
const OPEN = /^(?:open|show|bring up) (?:me )?(?:the )?(?:screen|window) translat(?:ion|or)(?: settings)?$/i;
const AGAIN = /^(?:keep translating|continue translating|resume translation|keep translating this window)$/i;
const STOP = /^(?:stop|end|close|hide|remove) (?:the )?(?:(?:screen|window) )?(?:translation[s]?|translating)(?: this window)?$/i;
const PAUSE = /^pause (?:the )?(?:translation|translating)$/i;
const choose = (name) => {
  const lower = (s) => s.toLowerCase().replace(/[()]/g, '');
  const alias = { chinese: 'chinese simplified', mandarin: 'chinese simplified', 'simplified chinese': 'chinese simplified', 'traditional chinese': 'chinese traditional' };
  return LANGUAGES.find((s) => lower(s) === (alias[lower(name)] || lower(name)));
};
const DIRECT = 'To translate what’s visible, say or type “Translate this window” directly to me.';

module.exports = (ctx) => {
  const { home, talk, input } = ctx;
  const translation = new Translation(ctx);
  let page, turn = 0;
  const stop = () => { turn++; translation.stop(); };
  const clear = () => { turn++; page?.picks.clear(); translation.clear(); };
  const leave = ({ session }) => {
    if (!page || page.session !== session) return;
    const { win, closed, release } = page;
    page = null;
    turn++;
    win.removeListener('closed', closed);
    if (!win.isDestroyed()) win.webContents.removeListener('render-process-gone', closed);
    release();
  };
  function front(session) {
    const win = home.window?.();
    if (!page || page.session !== session || page.win !== win || !win?.isFocused() || !win?.isVisible()) {
      throw new Error('Bring Translate window to the front and try again.');
    }
    return page;
  }
  function select(language) {
    if (translation.live) throw new Error('Stop this translation before changing languages.');
    if (!LANGUAGES.includes(language)) throw new Error('Choose a language from the list.');
    translation.language = language;
    return translation.state();
  }
  home.page('translation', {
    enter() {
      if (page) leave(page);
      const win = home.window?.(), session = randomUUID(), closed = () => leave({ session });
      if (!win) throw new Error('Open Translate window again.');
      page = { win, session, closed, release: protect(win), picks: new Map(), packs: [] };
      win.once('closed', closed);
      win.webContents.once('render-process-gone', closed);
      return { ...translation.state(), session, languages: LANGUAGES, windows: ctx.isWin, key: !!ctx.settings.key() };
    },
    leave,
    language({ session, language }) { front(session); return select(language); },
    async packs({ session }) {
      const p = front(session);
      if (translation.live) throw new Error('Stop translating before changing the reading language.');
      let tags;
      try { tags = await ctx.agent.reader.ready(); } catch {}
      front(session);
      if (!Array.isArray(tags?.all) || !tags.all.length) throw new Error('Add a text recognition language in Windows settings.');
      p.packs = tags.all.filter((s) => typeof s === 'string' && /^[a-z0-9-]{2,32}$/i.test(s));
      return p.packs;
    },
    source({ session, source }) {
      const p = front(session);
      if (translation.live || (source !== '' && !p.packs.includes(source))) throw new Error('Select an installed reading language.');
      translation.source = source;
      return translation.state();
    },
    clear({ session }) { front(session); clear(); return translation.state(); },
    stop({ session }) { front(session); stop(); return translation.state(); },
    choices({ session }) {
      const p = front(session);
      p.picks.clear();
      if (!ctx.isWin) return [];
      const names = [];
      for (const w of input.listWindows()) {
        if (!allowed({ ...w, front: true }) || ctx.parts?.sidekick?.isGame?.(w)) continue;
        const pid = input.raw.pidOf(w.id);
        if (!pid) continue;
        const id = randomUUID();
        p.picks.set(id, { id: w.id, pid, title: w.title, at: Date.now() });
        names.push({ id, name: w.title.slice(0, 100), app: w.exe.slice(0, 60) });
        if (names.length === 40) break;
      }
      return names;
    },
    async start({ session, id, language }) {
      const p = front(session), pick = p.picks.get(id);
      if (!pick || Date.now() - pick.at > 90000) throw new Error('Select the window again.');
      p.picks.clear();
      select(language);
      const now = ++turn;
      if (!talk.active) await ctx.wake({ quiet: true });
      if (!talk.active) throw new Error('Wake Bob and add your OpenAI key in Settings first.');
      front(session);
      if (now !== turn || input.raw.pidOf(pick.id) !== pick.pid || input.titleOf(pick.id) !== pick.title) {
        throw new Error('The window changed. Please select it again.');
      }
      input.focusWindow(pick.id, { keys: false });
      let answer;
      try { answer = await translation.start(language, pick); }
      catch (e) { answer = reason(e); }
      if (!translation.live && now === turn) talk.emit('caption', { kind: 'error', text: answer, voice: '' });
      return { ...translation.state(), answer };
    },
  });

  const skill = {
    order: 4, own: true,
    match(text, about = {}) {
      const t = tidy(text);
      if (STOP.test(t)) return { care: 'now', run: () => { stop(); return { answer: 'Translation is off.' }; } };
      if (PAUSE.test(t)) return { care: 'now', run: () => ({ answer: translation.follow(false) }) };
      if (OPEN.test(t)) return { care: 'soon', run: () => { home.open('translation'); return true; } };
      const start = START.exec(t);
      // A plain “keep going” belongs to the last request, never to a new
      // window and never to an interrupted job or an answer to a question.
      const fromBar = about.direct === 'typed' && (translation.held || translation.interrupted);
      const again = /^keep going$/i.test(t) && translation.ownsFollowUp() &&
        (fromBar || (!about.running && !about.wasAsked && !talk.jobs?.carriesOn?.(t)));
      if (!start && !again && !AGAIN.test(t)) return null;
      return { care: 'certain', run: async () => {
        if (about.practice || !['typed', 'spoken'].includes(about.direct) || talk.jobs?.starting || about.wasAsked) {
          return { answer: DIRECT };
        }
        if (!start) {
          try { return { answer: await translation.resume() }; }
          catch (e) { return { answer: reason(e) }; }
        }
        const language = start[1] ? choose(start[1]) : translation.language;
        if (!language) return { answer: 'Choose a language in Translate window, then ask me again.' };
        turn++;
        try { return { answer: await translation.start(language) }; }
        catch (e) { return { answer: reason(e) }; }
      } };
    },
  };
  talk.translation = skill;
  talk.use(skill);
  talk.on('stopped', stop);
  talk.on('state', ({ state }) => { if (state === 'off') clear(); });
  const power = ctx.electron?.powerMonitor;
  power?.on?.('lock-screen', clear);
  power?.on?.('suspend', clear);
  ctx.onQuit?.(() => {
    if (page) leave(page);
    clear();
    power?.removeListener?.('lock-screen', clear);
    power?.removeListener?.('suspend', clear);
  });
  return {
    active: () => !!(translation.live || translation.held), stop,
    composer(on, island) {
      if (on) turn++;
      translation.composer(on, island);
    },
  };
};
