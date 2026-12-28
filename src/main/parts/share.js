'use strict';
// Lets the user go on with menus and windows on one monitor while Bob works on another. See ../desk/share.js.
const { Share } = require('../desk/share');

module.exports = (ctx) => {
  const { input, uia, screen, eyes, agent, settings, toDip } = ctx;
  if (!input?.raw || !eyes?.current) return {};
  const share = new Share({
    input, raw: input.raw,
    displayAt: (p) => screen.getDisplayNearestPoint(toDip(p)).id,
    bobs: () => eyes.current().id,
    on: () => settings.get('share') !== false && screen.getAllDisplays().length > 1,
    busy: () => agent.running && !agent.watching,
    said: (waiting) => agent.running && agent.emit('state', waiting ? 'yielding' : 'acting', waiting ? 'Waiting for a free moment' : ''),
    behind: async (n) => uia?.behind?.(n),
  });
  input.share = share;
  agent.on('begin', () => share.start());
  agent.on('finished', () => share.stop());
  // A question may stay open for long, and nobody needs the mouse for that but them.
  agent.on('approval', () => share.held && share.release());
  // A program that he opens belongs on his monitor, not where they are.
  const desk = ctx.parts?.desk?.desk, monitors = ctx.parts?.desk?.monitors;
  if (desk) desk.where = () => share.active && monitors.list().find((m) => String(m.id) === String(eyes.current().id));
  ctx.onQuit?.(() => share.stop());
  return { share };
};
