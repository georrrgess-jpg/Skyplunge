// His bar from the keyboard, and the line that shows how much quiet is left before he takes somebody to be done. The bar
// never takes the keyboard by itself; with the keys for it, it does, and Escape gives it back. See main/parts/easier.js.
import { say } from './live.js';

const island = document.getElementById('island');
const CAN = 'button, textarea, input, select, a[href], [tabindex="0"]';
const seen = (el) => el.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false && !el.disabled && !el.closest('[inert], [hidden], .gone');
export const stops = (root = island) => [...root.querySelectorAll(CAN)].filter(seen);

/** Which comes first: his question, then what can be done with the answer, then the tools. */
export function first(all) {
  const at = (sel) => all.find((el) => el.closest(sel));
  return at('#approval') || at('#acts') || at('#composer') || at('#fresh') || at('#controls') || all[0];
}
/** Left and right go along what is there; nothing is skipped and the end leads to the beginning. */
export const step = (all, on, by) => all[(all.indexOf(on) + by + all.length) % all.length];

let inside = false;
const inWriting = (el) => /^(?:TEXTAREA|INPUT|SELECT)$/.test(el?.tagName);
if (island?.addEventListener) {
  bobApi.on('easier:reach', (on) => {
    inside = on;
    island.classList.toggle('reached', on);
    if (!on) return document.activeElement?.blur?.();
    requestAnimationFrame(() => {
      const el = first(stops());
      el?.focus({ focusVisible: true });
      say('Bob’s bar. Arrow keys move, Escape goes back.', false, 'help');
    });
  });
  island.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && inside && !inWriting(e.target)) return e.preventDefault(), bobApi.send('island:leave');
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by || inWriting(e.target) || e.target.closest('[role="listbox"], [role="menu"], [role="radiogroup"]')) return;
    const all = stops();
    if (all.length) e.preventDefault(), step(all, document.activeElement, by).focus({ focusVisible: true });
  });

  // The line under what he hears: full when they pause, gone when he begins. It is there to be glanced at, not to hurry anybody.
  const line = Object.assign(document.createElement('i'), { className: 'patience', hidden: true });
  line.setAttribute('aria-hidden', 'true');
  document.getElementById('bar').append(line);
  let run = null;
  bobApi.on('easier:pause', (ms) => {
    run?.cancel();
    line.hidden = !ms;
    if (ms) run = line.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, easing: 'linear', fill: 'forwards' });
  });
}
