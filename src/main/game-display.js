'use strict';
// A browser can own the keyboard on one display while a game is still
// visible on another. Use only window metadata. Never photograph a display
// to decide whether it can be photographed.
const { pauseFor } = require('./play/context');

function gameDisplay(raw, isGame, now = Date.now) {
  let areas = [], expires = 0;
  return function covered(bounds, refresh = false) {
    try {
      if (refresh || now() >= expires) {
        const next = [];
        for (const w of raw.listWindows(true)) {
          if (w.minimized || (pauseFor(w) !== 'game' && !isGame(w))) continue;
          const r = raw.frame(w.id);
          if (!r || ![r.x, r.y, r.w, r.h].every(Number.isFinite) || r.w <= 0 || r.h <= 0) return true;
          next.push(r);
        }
        areas = next;
        expires = now() + 180;
      }
      // Electron's still-image fallback requests thumbnails of all displays.
      if (!bounds) return areas.length > 0;
      return areas.some((r) => r.x < bounds.x + bounds.width && r.x + r.w > bounds.x &&
        r.y < bounds.y + bounds.height && r.y + r.h > bounds.y);
    } catch {
      return true;
    }
  };
}
module.exports = { gameDisplay };
