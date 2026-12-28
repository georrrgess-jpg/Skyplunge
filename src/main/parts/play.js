'use strict';
// Bob comes out of his bar. What they say about it is understood in ../play/wishes.js, whether something real speaks against
// it is seen in ../play/context.js, and ../play/visit.js is the visit itself. Here he answers: he is out only when he has been
// seen, and when he stays in he says why and how to go on.
const { windows } = require('../play/windows');
const { Visit } = require('../play/visit');
const { wish } = require('../play/wishes');

const WHY = {
  sharing: 'others can see your screen right now', game: 'a game is in full screen', film: 'a film is playing in full screen', full: 'a program has the whole screen',
  display: 'the monitors have changed', unknown: 'I couldn’t check the desktop', lost: 'my window on the desktop stopped responding', unseen: 'Windows didn’t show my window',
};
const REFUSED_MS = 60e3, OFFER_MS = 30e3; // how long "anyway" and "yes" are about that
const YES = /^\W*(?:(?:yes|yeah|yep|yup|sure|ok(?:ay)?|please|do(?: it| that| so)?|go(?: ahead| there| for it)?|sounds good|(?:on |to )?(?:the |that )?other (?:one|monitor|screen)|there|come(?: out)?(?: there)?)\W*)+$/i;
const NO = /^\W*(?:no|nope|nah|never ?mind|not now|stay(?: there| in| put)?)(?:,? (?:thanks|thank you|bob))?\W*$/i;
const HERE = /^(?:(?:hey|ok(?:ay)?|bob|please)[ ,]+)*come (?:back )?(?:over )?here(?:[ ,]+(?:please|bob|again))*[.!]*$/i;

module.exports = (ctx, { system = windows, clock } = {}) => {
  const { talk, home, listen, onSettings, onQuit } = ctx;
  const { now = Date.now, later = setTimeout, cancel = clearTimeout } = clock || {};
  let visit = null, leaving = null, away = false, sent = '', quitting = false, notice = '', refused = 0, offer = null, spoken = false, rect = null;
  const bar = () => ctx.windows().island;
  /** @param aloud they have asked by voice, and there is nothing of him to be seen */
  const caption = (text, aloud = false) => talk.emit('caption', { kind: 'say', text, ...(!aloud && { voice: '' }) });
  const view = () => ({
    active: !!visit, visible: !!visit?.visible && visit.proved, reason: WHY[visit?.reason] || '', notice,
    less: !!visit?.less || ctx.settings.get('motion') === 'less', accent: ctx.settings.get('accent'),
  });
  function tell() {
    const out = !!leaving || (!!visit?.visible && visit.proved); // until he has been seen out there, his face stays in the bar
    if (out !== away) ctx.send(bar(), 'play:away', (away = out));
    const state = view(), key = JSON.stringify(state);
    if (key !== sent) home?.tell('play', state), (sent = key);
  }
  /** Where his feet are when he sits in the bar, in pixels of the desktop */
  function place() {
    const b = bar()?.getBounds?.();
    if (!b) return null;
    return rect ? { x: b.x + rect.x + 30, y: b.y + rect.y + Math.min(59, rect.height + 22) } : { x: b.x + b.width / 2, y: b.y + 64 };
  }

  /** What he says when he stays in, or has to go in again. */
  function because(reason, { who = '', free = null, says = '' } = {}, was = null) {
    if (says) return says;
    if (reason === 'sharing') return `I’ll stay in my bar because ${who ? `${who} is showing your screen to others` : WHY.sharing}. Once that has ended, say “come out” again.`;
    if (['game', 'film', 'full'].includes(reason)) {
      const { monitors } = ctx.parts.desk;
      return `I’d be in the way here because ${WHY[reason]}. ${free ? `Shall I come out on ${monitors.call(free)} instead? Say “yes”, or “come out anyway”.` : 'Say “come out anyway” and I’ll come all the same.'}`;
    }
    if (['lost', 'unseen'].includes(reason) && !was?.proved) return `I tried to come out twice, but ${WHY[reason]}. Ask me once more. If it happens again, close me and start me again.`;
    return `I’m back in my bar because ${WHY[reason] || WHY.unknown}. Say “come out” when you want me again.`;
  }

  function end(reason, who) {
    if (!visit) return;
    const was = visit;
    notice = reason ? because(reason, { who }, was) : '';
    visit = null;
    try {
      was.dispose();
    } finally {
      if (!quitting) {
        tell();
        if (notice) caption(notice, spoken);
      }
    }
  }
  /** The way back, with a wave. What he looked at and listened to ends at once. */
  function goHome() {
    if (!visit) return;
    const was = visit, ms = was.farewell();
    notice = '';
    if (!ms) return end();
    visit = null;
    const timer = later(gone, ms);
    leaving = { was, timer };
    timer?.unref?.();
    tell();
  }
  function gone() {
    if (!leaving) return;
    const { was, timer } = leaving;
    leaving = null;
    cancel(timer);
    was.dispose();
    if (!quitting) tell();
  }

  /** @param moves what he is to do out there, see wishes.js */
  function invite({ moves = [], where = '', anyway = false } = {}) {
    if (quitting || visit) return;
    if (!ctx.isWin) return caption('I can only come out onto the desktop of Windows.', spoken);
    gone();
    notice = '';
    offer = null;
    try {
      visit = new Visit(ctx, system(), clock, { tell, end, bar: place, say: (what, still) => what === 'arrived' && arrived(still) });
      visit.queue = moves.filter((m) => !['here', 'roam'].includes(m.what)); // that is what he comes out for
      visit.parked = moves[0]?.what === 'park' ? 'floor' : false;
      const no = visit.open({ where, anyway });
      if (!no) return tell();
      const was = visit;
      visit = null;
      was.dispose();
      refused = now();
      if (no.free) offer = { to: no.free, moves, until: now() + OFFER_MS };
      notice = because(no.reason, no);
      tell();
      caption(notice, spoken);
    } catch (e) {
      if (process.env.BOB_DEBUG) console.error('play:', e);
      if (visit) end('unknown');
      else caption('I couldn’t open my window on the desktop, so I’ll stay in my bar. Close me and start me again if it stays like that.', spoken);
    }
  }
  /** Only now, when he has been seen. */
  const arrived = (still) => talk.emit('caption', { kind: 'say', aside: true, voice: '', text: still ? 'Here I am. You chose less motion in my settings, so I’ll stay still. Say “go home” to send me back.' : 'Here I come! Say “go home” to send me back.' });

  function follow({ come, moves, anyway, where }) {
    if (visit.reason) {
      if (visit.reason === 'sharing' || !anyway) return caption(`I’m hidden while ${WHY[visit.reason] || WHY.unknown}. ${visit.reason === 'sharing' ? 'I’ll be back when that has ended.' : 'Say “come out anyway” to see me all the same.'}`);
      visit.anyway = true;
      visit.clearAfter = 0;
      visit.tick(true);
      return visit?.visible ? undefined : caption('I’ll be there in a moment.');
    }
    if (anyway) visit.anyway = true;
    let next = where ? [{ what: 'monitor', where }, ...moves] : moves;
    if (!visit.proved || visit.trick?.name === 'entrance') {
      next = next.filter((m) => !['here', 'roam'].includes(m.what)); // he is on his way already
      if (!next.length) return;
      if (!visit.proved) return void visit.queue.push(...next);
    } else if (come && !next.length) next = [{ what: 'here' }];
    const line = next.length && visit.perform(next);
    if (line) caption(line);
  }

  // The Session sets source only at a direct voice or text entry point, and tells whether the microphone heard it just now.
  // skillFor can recognize an invitation, but cannot grant it.
  function match(text) {
    if (typeof text !== 'string') return null;
    const time = now(), asking = !!ctx.agent.approval; // a yes, a no or a wait belongs to that question then
    if (offer && (asking || time > offer.until)) offer = null;
    if (offer && !visit && text.length < 60) {
      const { to, moves } = offer;
      if (YES.test(text)) return request(() => invite({ moves, where: to }));
      if (NO.test(text)) return request(() => ((offer = null), caption('Okay, I’ll stay in my bar.')));
    }
    const other = asking || !!ctx.parts['live-typing']?.pen?.now; // “faster” and “go on” are about what he types then
    const w = wish(text, { out: !!visit, near: !!visit?.near && !other, sent: !!visit?.sent && !other, napping: !!visit?.napping, refused: time - refused < REFUSED_MS });
    if (!w) return null;
    // Sent to a monitor to stay there, his whole bar comes back with these words: see barOn in ../self/words.js.
    if (!visit && ctx.settings.get('barOn') && HERE.test(text)) return null;
    const goes = w.moves.some((m) => m.what === 'home');
    if (asking && !w.come && !goes) return null;
    return request(() => {
      if (goes) goHome(), caption('Off I go, back to my bar.');
      else if (visit) follow(w);
      else invite(w);
    });
  }
  const request = (act) => ({ care: 'certain', run(source, { heard = false } = {}) {
    if (source !== 'spoken' && source !== 'typed' && heard !== true) {
      if (!visit) caption('Ask me directly by saying or typing “come out and play”.');
      return true;
    }
    spoken = source !== 'typed';
    if (talk.signed && !ctx.agent.running && !ctx.agent.approval) talk.setState('ready');
    act();
    return true;
  } });

  talk.play = { match };
  talk.use({ order: 3, own: true, brief: true, match(text) {
    const wanted = match(text);
    return wanted && { care: wanted.care, run: () => wanted.run(null) };
  } });
  talk.on?.('asked', () => { offer = null; });
  home?.page('play', {
    view, home: () => { goHome(); return view(); },
    // A press on the button in his own window is as direct as it gets.
    out: () => { spoken = false; if (!visit) invite(); return view(); },
    // The examples there are sentences like any other, and only those that are about this.
    say: (text) => { match(text)?.run('typed'); return view(); },
  });
  listen(bar, 'island:rect', (r) => { rect = [r?.x, r?.y, r?.height].every(Number.isFinite) ? r : null; });
  listen(bar, 'island:ready', () => away && ctx.send(bar(), 'play:away', true));
  listen(() => visit?.win, 'play:ready', (less) => visit?.loaded(less));
  listen(() => visit?.win, 'play:motion', (less) => visit?.motion(less));
  listen(() => visit?.win, 'play:shown', (there) => visit?.painted(there === true));
  listen(() => visit?.win, 'play:touch', (t) => visit?.touch(t));
  onSettings?.((s) => visit?.settings(s));
  onQuit?.(() => { quitting = true; gone(); end(); });
  return { view, home: goHome };
};
