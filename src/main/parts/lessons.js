'use strict';
// Visual lessons play on this PC. A visit owns its keyboard, spoken follow-ups
// and deck preview only while its own Home page is in front.
const { topics, start, opening, find, command, narration } = require('../lessons/lesson');
const turnOf = require('../learn/turn');
const { protect } = require('../private-view');

module.exports = ({ home, speaker, agent, talk, parts = {}, onQuit }) => {
  const turn = turnOf(agent), catalog = topics.map(({ id, title, goal, subject }) => ({ id, title, goal, subject }));
  let visit, serial = 0, pending, reading = false, account = 0;
  const front = () => !!visit && visit.win === home.window?.() && !visit.win.isDestroyed?.() && visit.win.isVisible() && visit.win.isFocused();
  const available = () => front() && !parts.study?.exam?.going && !parts.study?.quiz?.going && !parts.study?.pairs?.going &&
    !parts.explain?.now?.()?.playing && !agent.approval && !agent.running;
  const forgotten = () => { reading = false; };
  for (const event of ['windows', 'audio', 'silence']) speaker?.on?.(event, forgotten);
  function quiet() {
    if (reading && !speaker.current) speaker.stop?.();
    forgotten();
  }
  function say(text, requested = false) {
    if (!speaker?.say || speaker.muted?.() || (!requested && speaker.mode?.() === 'off') || agent.approval || agent.running || talk.jobs?.starting) return false;
    speaker.say(text, { as: 'windows' });
    reading = true;
    return true;
  }
  const view = () => ({ session: visit.id, revision: visit.revision, topics: catalog, lesson: visit.lesson?.view() || null,
    decks: visit.decks?.decks.filter((d) => d.cards.length).map(({ id, name, cards }) => ({ id, name, count: cards.length })) || [] });
  const tell = () => home.tell('lessons', view());
  function select(lesson) {
    quiet();
    visit.revision++;
    visit.lesson = lesson;
    visit.at = Date.now();
    return view();
  }
  function leave(id) {
    if (!visit || id !== visit.id) return;
    const { win, end, release, decks, updated } = visit;
    quiet();
    visit = null;
    decks?.off?.('change', updated);
    win.off?.('closed', end);
    win.off?.('blur', quiet);
    if (!win.isDestroyed?.()) win.webContents?.off?.('render-process-gone', end);
    release();
  }
  function check(session) {
    if (!visit || session !== visit.id) throw new Error('Reopen Visual lessons.');
  }
  function act(action) {
    if (action === 'topics') return select(null);
    if (!visit.lesson) throw new Error('Choose a lesson first.');
    if (visit.lesson.view().deck && (!front() || parts.study?.exam?.going)) throw new Error('Bring Visual lessons to the front and finish any exam first.');
    quiet();
    visit.revision++;
    visit.lesson.act(action);
    visit.at = Date.now();
    return view();
  }
  home.page('lessons', {
    here() {
      const win = home.window();
      if (!win) throw new Error('Open Visual lessons again.');
      if (visit) leave(visit.id);
      const id = ++serial, end = () => leave(id), decks = parts.study?.decks;
      const updated = () => {
        if (visit?.id !== id) return;
        if (visit.lesson?.view().deck) select(null);
        tell();
      };
      visit = { win, id, end, decks, updated, release: decks ? protect(win) : () => {}, at: 0, revision: 0 };
      decks?.on?.('change', updated);
      win.once?.('closed', end);
      win.on?.('blur', quiet);
      win.webContents?.once?.('render-process-gone', end);
      const request = pending;
      pending = null;
      if (request && Date.now() - request.at < 10000) select(start(request.id));
      return view();
    },
    leave,
    select({ session, id, deck } = {}) {
      check(session);
      if (deck) {
        if (!front() || parts.study?.exam?.going) throw new Error('Bring Visual lessons to the front and finish any exam first.');
        const source = visit.decks?.get(deck);
        if (!source?.cards.length) throw new Error('Choose a deck with cards.');
        return select(start('deck', source));
      }
      return select(start(id));
    },
    act({ session, action } = {}) {
      check(session);
      if (typeof action !== 'string') throw new Error('Choose a lesson action.');
      return act(action);
    },
    read(session) {
      check(session);
      if (!available() || !visit.lesson) throw new Error('Bring the lesson to the front and finish any active quiz or explanation first.');
      quiet();
      return say(narration(visit.lesson.view()), true);
    },
    quiet(session) { check(session); quiet(); },
  });
  function open(id) {
    if (id && !topics.some((t) => t.id === id)) return false;
    if (front()) { select(id ? start(id) : null); tell(); }
    else {
      pending = id ? { id, at: Date.now() } : null;
      home.open('lessons');
    }
    return true;
  }

  const current = () => !!visit?.lesson && available() && Date.now() - visit.at < 10 * 60e3;
  // A non-direct match still owns the phrase, so a queued or rewritten
  // command cannot fall through to another reader or to the cloud.
  const direct = (info) => ['spoken', 'typed'].includes(info.direct) && !talk.jobs?.starting && !talk.jobs?.submitting?.();
  const denied = () => ({ answer: 'Say or type this directly to me to control a visual lesson.', voice: '' });
  turn.add('lessons', { at: () => current() ? visit.at : 0, takes: (text) => current() && !!command(text, visit.lesson.view()) });
  const skill = {
    order: 8.25,
    match(text, info = {}) {
      if (info.wasAsked || info.running || info.practice || agent.approval || parts.study?.exam?.going) return null;
      const request = opening(text), owner = account;
      if (request) return { care: 'soon', run() {
        if (account !== owner || !direct(info) || agent.approval || agent.running || parts.study?.exam?.going) return denied();
        open(request.id);
        const answer = request.id ? request.title + '. ' + narration(start(request.id).view()) : 'Choose a visual lesson or a study deck.';
        if (!parts.explain?.now?.()?.playing) say(answer);
        return { answer, voice: '' };
      } };
      // Use the visible deck order. Recheck the exact deck and the page
      // revision before showing any private card. Never speak it on entry.
      if (available() && !visit.lesson && typeof text === 'string') {
        const number = /^(?:please )?(?:practice|review|start) (?:my |the )?deck (?:number )?(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)[.!?]?$/i.exec(text.trim())?.[1]?.toLowerCase();
        if (number) {
          const at = (Number(number) || 'zero one two three four five six seven eight nine ten'.split(' ').indexOf(number)) - 1;
          const { id, revision } = visit;
          const deckAt = () => visit.decks?.decks.filter((d) => d.cards.length)[at];
          const deck = deckAt();
          return { care: 'soon', run() {
            if (!direct(info) || !available() || visit.id !== id || visit.revision !== revision) return denied();
            if (!deck || deck !== deckAt()) return { answer: 'Choose a deck number shown in Visual lessons.', voice: '' };
            select(start('deck', deck));
            tell();
            return true;
          } };
        }
      }
      if (!current()) return null;
      const session = visit.id, revision = visit.revision, lesson = visit.lesson, action = command(text, lesson.view());
      if (!action || turn.later('lessons', text, info)) return null;
      return { care: 'soon', run() {
        if (!direct(info)) return denied();
        if (!current() || session !== visit.id || revision !== visit.revision || lesson !== visit.lesson || turn.later('lessons', text, info)) return true;
        const v = act(action).lesson;
        tell();
        const words = v ? narration(v) : 'Choose a lesson.';
        if (!v?.deck || action === 'read') say(words, action === 'read');
        // A card's words must never enter the conversation or a cloud voice.
        return v?.deck ? true : { answer: words, voice: '' };
      } };
    },
  };
  talk.use(skill);
  talk.on?.('stopped', () => { pending = null; quiet(); });
  talk.on?.('account-changed', () => {
    account++;
    pending = null;
    quiet();
    if (!visit) return;
    const session = visit.id;
    home.tell('lessons', { session, expired: true });
    leave(session);
  });
  onQuit?.(() => leave(visit?.id));
  return { find, open, skill };
};
