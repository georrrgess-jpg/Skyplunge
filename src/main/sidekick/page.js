'use strict';
// The games on the page Play. There is no renderer command to take a picture, run a model or play a line.
// The list says which games there are. What one wrote or was told about a game is shown in a private visit only.
const { randomUUID } = require('node:crypto');
const { protect } = require('../private-view');
const { field, LIMITS } = require('./memory');

module.exports = function page(ctx, { journal, gate, status, busy, cancel, drop, pause }) {
  const { home, settings } = ctx;
  let visit;
  function leave(session) {
    if (!visit || visit.session !== session) return;
    const { win, release, closed } = visit;
    visit = null;
    win?.removeListener?.('closed', closed);
    if (win && !win.isDestroyed()) win.webContents?.removeListener?.('render-process-gone', closed);
    release();
  }
  function current(session, front = false) {
    if (!visit || visit.session !== session || visit.win !== home.window?.() ||
        (front && !(visit.win?.isVisible() && visit.win.isFocused()))) throw new Error('Bring my window to the front and try again.');
    return visit;
  }
  const view = () => ({
    games: journal.list(), paused: journal.paused, status: status(), key: !!settings.key(),
    memory: settings.get('memory') !== false, windows: !!ctx.isWin,
  });
  home.page('sidekick', {
    list: () => ({ ...view(), games: journal.list().map(({ id, name, mode, at, tips }) => ({ id, name, mode, at, clues: tips.length })), busy: busy() }),
    stop() { cancel(); },
    enter() {
      if (visit) leave(visit.session);
      const win = home.window?.(), session = randomUUID(), closed = () => leave(session);
      visit = { win, session, closed, tokens: new Map(), release: protect(win) };
      win?.once?.('closed', closed);
      win?.webContents?.once?.('render-process-gone', closed);
      return { session, limits: LIMITS, ...view() };
    },
    leave,
    view({ session }) { current(session); return view(); },
    windows({ session }) {
      const p = current(session, true);
      return gate.choices(p.tokens);
    },
    register(data) {
      const p = current(data.session, true);
      cancel();
      const game = gate.attach(p.tokens, data);
      return { ...view(), selected: game.id };
    },
    save({ session, id, build, progress, quiet, at }) {
      current(session, true);
      const game = journal.games.get(id);
      if (!game || game.at !== at) throw new Error('These notes have changed meanwhile. Open them again.');
      const patch = { build: field('build', build, true), progress: field('progress', progress, true) };
      // Removing a competitive flag requires picking the game again, with a fresh confirmation.
      if (quiet === true) patch.mode = 'competitive';
      cancel();
      journal.save(game, patch);
      if (quiet) gate.confirmed.delete(id);
      return view();
    },
    forget({ session, id }) {
      current(session, true);
      drop(id);
      return view();
    },
    pause({ session, paused }) {
      current(session, true);
      if (typeof paused !== 'boolean') throw new Error('Choose pause or resume.');
      pause(paused);
      return view();
    },
  });
  ctx.onQuit?.(() => leave(visit?.session));
};
