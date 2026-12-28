// The card with the keys for what they have just done the long way, and the nod when they use them. See main/quicker/card.js.
import { applyTheme } from './themes.js';
import { ICONS } from './icons.js';

const card = document.getElementById('card'), keys = document.getElementById('keys'), words = document.getElementById('words');
const NAMES = { Left: '←', Right: '→', Up: '↑', Down: '↓' };

/** "Ctrl+Shift+T" as three keys; the plus of "Ctrl++" is a key too. */
export function split(combo) {
  return combo.replace(/\+\+$/, '+plus').split('+').map((k) => (k === 'plus' ? '+' : NAMES[k] || k));
}
/** 1.5 to "1.5 seconds", 1 to "1 second" */
export const seconds = (s) => `${s} ${s === 1 ? 'second' : 'seconds'}`;

window.bobApi.on('settings', (s) => applyTheme(s.accent, s.look));
window.bobApi.on('signs:card', (c) => {
  document.documentElement.classList.toggle('shown', !!c);
  if (!c) return;
  card.className = c.kind;
  keys.setAttribute('aria-label', c.keys);
  keys.replaceChildren(...split(c.keys).map((k) => Object.assign(document.createElement('kbd'), { textContent: k })));
  if (c.kind === 'nod') {
    const tick = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    tick.setAttribute('viewBox', '0 0 24 24');
    tick.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', ICONS.check?.[0] || 'M5 12.5l4.5 4.5L19 7.5');
    tick.append(path);
    keys.prepend(tick);
    words.textContent = '';
    return;
  }
  words.replaceChildren(Object.assign(document.createElement('b'), { textContent: `${c.does.charAt(0).toUpperCase()}${c.does.slice(1)}` }), `Saves about ${seconds(c.saves)} each time`);
});
window.bobApi.send('signs:carded');
