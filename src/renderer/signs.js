// How something stands, as a sign that needs no colour: a ring waits, a ring with a dot is at work, a tick is done, a
// mark in a ring did not work. Lines only, so that they are still there in the high contrast of Windows.
const RING = '<circle cx="12" cy="12" r="7.5"/>';
const DRAWN = {
  next: RING,
  now: `${RING}<circle cx="12" cy="12" r="3.6"/>`,
  done: '<path d="M5.500 12.500l4.300 4.300L18.500 8"/>',
  failed: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.800v4.700M12 16v.010"/>',
};
/** @param label for whoever cannot see it; without one, the words beside it say it already */
export function sign(state, label = '') {
  const el = document.createElement('i');
  el.className = `sign ${state in DRAWN ? state : 'next'}`;
  el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${DRAWN[state] || RING}</svg>`;
  if (label) {
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', label);
  } else el.setAttribute('aria-hidden', 'true');
  return el;
}
