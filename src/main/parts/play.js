'use strict';
const { windows } = require('../play/windows');
const { Visit } = require('../play/visit');

// One complete invitation. A mention, quote, song title, scheduled job or
// continuation of a longer command is never permission to open the window.
const WISH = /^(?:(?:(?:hey|hi|ok|okay) )?bob[,.!]? )?(?:(?:can|could|would|will) you )?(?:please,? )?(come out and play|jump out of (?:your|the) (?:bar|task ?bar)|(?:come out and )?sit on (?:the |my )?task ?bar|go home|go back (?:to|in) (?:your|the) bar|jump around(?: the screen)?|(?:do (?:a |another )?)?(?:back ?flip|(?:little )?dance)|bounce(?: across the screen)?|roam around|hop (?:to|onto) (?:the |my )?(?:window|title bar))(?:,? (?:please|bob))?[.!?]*$/i;
const WHY = {
  game: 'a game is open', full: 'a window is in full screen', call: 'a call or meeting app is open',
  sharing: 'the screen may be shared or recorded', capture: 'another app may be using the camera or microphone',
  away: 'Windows is busy', display: 'the display changed', unknown: 'I couldn’t check the desktop',
  lost: 'the desktop window stopped responding', protection: 'Windows couldn’t hide me from screen capture',
};

module.exports = (ctx, { system = windows, clock } = {}) => {
  const { talk, home, listen, onSettings, onQuit } = ctx;
  let visit = null, away = false, sent = '', quitting = false, notice = '';
  const bar = () => ctx.windows().island;
  const caption = (text) => talk.emit('caption', { kind: 'say', text, voice: '' });
  const view = () => ({
    active: !!visit, visible: !!visit?.visible, reason: WHY[visit?.reason] || '', notice,
    less: !!visit?.less || ctx.settings.get('motion') === 'less', accent: ctx.settings.get('accent'),
  });
  function tell() {
    const now = !!visit?.visible;
    if (now !== away) ctx.send(bar(), 'play:away', (away = now));
    const state = view(), key = JSON.stringify(state);
    if (key !== sent) home?.tell('play', state), (sent = key);
  }

  function end(reason) {
    if (!visit) return;
    const was = visit;
    notice = reason ? 'I’ll stay in my bar because ' + (WHY[reason] || WHY.unknown) + '. Ask again when you’re ready.' : '';
    visit = null;
    try {
      was.dispose();
    } finally {
      if (!quitting) {
        tell();
        if (notice) caption(notice);
      }
    }
  }
  function invite(park) {
    if (quitting) return;
    if (visit) return caption(visit.reason ? 'I’m hidden while ' + WHY[visit.reason] + '.' : 'I’m already out. Say “go home” to send me back.');
    if (!ctx.isWin) return caption('Desktop play needs Windows.');
    notice = '';
    try {
      visit = new Visit(ctx, system(), clock, tell, end);
      visit.parked = park;
      const reason = visit.open();
      if (reason) return end(reason);
      tell();
      caption('Here I come! Say “go home” to send me back.');
    } catch {
      if (visit) end('unknown');
      else caption('I couldn’t check the desktop, so I’ll stay in my bar.');
    }
  }

  // The Session sets source only at a direct voice or text entry point.
  // skillFor can recognize an invitation, but cannot grant it.
  function match(text) {
    if (typeof text !== 'string' || text.length > 120) return null;
    const hit = WISH.exec(text.trim().replace(/\s+/g, ' '));
    if (!hit) return null;
    const say = hit[1].toLowerCase();
    const park = /sit on/.test(say), out = park || /^(?:come out|jump out)/.test(say);
    if (!out && !visit) return null; // leave ordinary navigation alone
    return { care: 'certain', run(source) {
      if (source !== 'spoken' && source !== 'typed') {
        if (out) caption('Ask me directly by saying or typing “come out and play”.');
        return true;
      }
      if (talk.signed && !ctx.agent.running && !ctx.agent.approval) talk.setState('ready');
      if (out && !visit) invite(park);
      else if (say.startsWith('go ')) { end(); caption('Back in my bar.'); }
      else if (park || !out) {
        const action = park ? 'park' : /flip/.test(say) ? 'flip' : /dance/.test(say) ? 'dance' :
          /jump|bounce/.test(say) ? 'bounce' : 'roam';
        caption(visit.perform(action));
      } else invite(false);
      return true;
    } };
  }
  talk.play = { match };
  talk.use({ order: 3, own: true, brief: true, match(text) {
    const request = match(text);
    return request && { care: request.care, run: () => request.run(null) };
  } });
  home?.page('play', { view, home: () => { end(); return view(); } });
  listen(bar, 'island:ready', () => away && ctx.send(bar(), 'play:away', true));
  listen(() => visit?.win, 'play:ready', (less) => visit?.loaded(less));
  listen(() => visit?.win, 'play:motion', (less) => visit?.motion(less));
  onSettings?.((s) => visit?.settings(s));
  onQuit?.(() => { quitting = true; end(); });
  return { view, home: () => end() };
};
