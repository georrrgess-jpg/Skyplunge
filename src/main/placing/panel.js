'use strict';
// Bob's own menu is an Electron window. A dropdown in somebody else's app is
// a different thing and must never turn into a request to close that app.
const { tidy, understand } = require('./phrases');

const OWN = /^(?:(?:your|bob['’]?s|the bob) (?:own |actual )?(?:(?:main|home|start|settings) )?(?:menu|window|panel|dashboard|interface)|(?:the |this |that )?(?:main|home) (?:menu|panel|dashboard))$/i;
const HERE = /^(?:this|that|the) (?:menu|panel|window)$/i;

function panelName(name, win) {
  return OWN.test(name) || (HERE.test(name) && win?.isFocused?.());
}

/** Recognise these before the start page steps aside for an external job. */
function panelAction(text, win) {
  if (text.length > 200 || !/\b(?:menu|window|panel|dashboard|interface)\b/i.test(text)) return null;
  const s = tidy(text);
  const action = /^(minimi[sz]e|maximi[sz]e|restore|unminimi[sz]e|hide|put away|tuck away|close|dismiss|shut|x out of|close out of|bring back) (.+)$/i.exec(s)
    || /^(put|tuck|move|get|send) (.+?) (?:away|out of (?:my|the) way|(?:down )?to (?:the |my )?task ?bar)$/i.exec(s)
    || /^(bring) (.+?) back(?: up)?$/i.exec(s);
  if (action && panelName(action[2], win)) {
    if (/^max/i.test(action[1])) return 'maximize';
    if (/^(?:restore|unmin|bring)/i.test(action[1])) return 'restore';
    if (/^(?:close|dismiss|shut|x )/i.test(action[1])) return 'close';
    return 'minimize';
  }
  const wish = understand(s);
  return wish && panelName(wish.name, win) ? 'arrange' : null;
}

async function changePanel(win, action) {
  if (!win || win.isDestroyed?.()) return { answer: 'My window isn’t open.' };
  const states = {
    close: [() => win.isDestroyed?.() || (!win.isVisible() && !win.isMinimized()), 'Closed my window.'],
    minimize: [() => win.isMinimized(), 'Minimized my window.'],
    maximize: [() => win.isMaximized() && !win.isMinimized(), 'Maximized my window.'],
    restore: [() => win.isVisible() && !win.isMinimized() && !win.isMaximized(), 'My window is back.'],
  };
  const [done, answer] = states[action];
  if (action === 'restore' || action === 'maximize') {
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
    if (action === 'restore' && win.isMaximized()) win.unmaximize();
    win.moveTop?.();
  }
  if (action === 'close' || (!done() && action !== 'restore')) win[action]();
  // Window-state changes arrive asynchronously on Windows.
  for (let i = 0; i < 12 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 40));
  return done() ? { answer, voice: 'Okay.' } : { answer: 'My window didn’t change.' };
}

module.exports = { panelName, panelAction, changePanel };
