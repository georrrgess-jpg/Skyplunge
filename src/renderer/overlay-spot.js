// "Show me how": the screen goes dim but for one thing, with the number of the step and
// what to do beside it, and a pointer glides there and taps. The next step moves the
// light over instead of beginning anew. The screen underneath stays usable.
const style = document.createElement('style');
style.textContent = `
#spot { position: fixed; z-index: 3; border-radius: 12px; box-shadow: 0 0 0 200vmax rgba(9, 8, 20, 0.56); transition: left 0.6s var(--glide), top 0.6s var(--glide), width 0.6s var(--glide), height 0.6s var(--glide), opacity 0.25s; opacity: 0; }
#spot.on { opacity: 1; }
#spot::before { content: ''; position: absolute; inset: -3px; border-radius: 15px; border: 3px solid var(--bob); box-shadow: 0 0 22px 2px color-mix(in srgb, var(--bob-2) 60%, transparent), inset 0 0 0 1px rgba(255, 255, 255, 0.6); }
#spot::after { content: ''; position: absolute; inset: -3px; border-radius: 15px; border: 3px solid var(--bob-2); animation: call 1.8s ease-out 3; opacity: 0; }
@keyframes call { 0% { opacity: 0.9; transform: scale(1); } 100% { opacity: 0; transform: scale(calc(1 + 26 / var(--w)), calc(1 + 26 / var(--h))); } }
#note { position: fixed; z-index: 4; display: flex; align-items: center; gap: 12px; max-width: 420px; padding: 11px 18px 11px 11px; border-radius: 20px; background: #fff; color: #1c1d26; font-weight: 750; line-height: 1.3; box-shadow: 0 2px 4px rgba(9, 8, 20, 0.2), 0 18px 40px -10px rgba(9, 8, 20, 0.6); transition: left 0.6s var(--glide), top 0.6s var(--glide), opacity 0.25s; opacity: 0; overflow-wrap: anywhere; }
#note.on { opacity: 1; }
#note b { flex: none; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: linear-gradient(150deg, var(--bob-2), var(--bob)); color: var(--on-bob, #241138); font-size: 17px; font-weight: 900; font-variant-numeric: tabular-nums; }
#hand { position: fixed; left: 0; top: 0; z-index: 5; width: 40px; height: 40px; opacity: 0; filter: drop-shadow(0 3px 6px rgba(6, 7, 12, 0.55)); }
.still #spot::after { animation: none; }
@media (prefers-reduced-motion: reduce) { #spot, #note { transition: opacity 0.2s; } #spot::after { animation: none; } }`;
document.head.append(style);

const make = (tag, id) => document.body.appendChild(Object.assign(document.createElement(tag), { id }));
let spot = null, note = null, hand = null, last = null;

function off() {
  for (const e of [spot, note]) e?.classList.remove('on');
  hand?.getAnimations().forEach((a) => a.cancel());
  last = null;
}

/** Beside the lit place, on the side where there is room. */
function beside(r, w, h) {
  const fit = (v, size, room) => Math.max(14, Math.min(room - size - 14, v)), mid = fit(r.x + r.w / 2 - w / 2, w, innerWidth);
  if (r.y + r.h + 22 + h < innerHeight - 10) return { x: mid, y: r.y + r.h + 22 };
  if (r.y - 22 - h > 96) return { x: mid, y: r.y - 22 - h }; // his own bar hangs from the top
  const y = fit(r.y + r.h / 2 - h / 2, h, innerHeight);
  return r.x + r.w + 22 + w < innerWidth ? { x: r.x + r.w + 22, y } : r.x - 22 - w > 0 ? { x: r.x - 22 - w, y } : { x: mid, y };
}

export function clearSpot() {
  if (last) off();
}

export function showSpot(s, size = 21) {
  if (s.off) return off();
  if (![s.x, s.y, s.w, s.h].every(Number.isFinite)) return;
  if (!spot) {
    spot = make('div', 'spot');
    note = make('div', 'note');
    note.append(document.createElement('b'), document.createElement('span'));
    hand = make('div', 'hand');
    hand.append(document.querySelector('#cursor svg').cloneNode(true));
  }
  const pad = 7, r = { x: s.x - pad, y: s.y - pad, w: s.w + pad * 2, h: s.h + pad * 2 }, fresh = !last;
  const [number, words] = note.children;
  number.textContent = s.n;
  words.textContent = s.label || 'Click here';
  note.style.fontSize = `${Math.max(15, Math.min(28, size * 0.86))}px`;
  if (fresh) for (const e of [spot, note]) e.style.transition = 'none';
  Object.assign(spot.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
  spot.style.setProperty('--w', Math.max(30, r.w));
  spot.style.setProperty('--h', Math.max(24, r.h));
  const at = beside(r, note.offsetWidth, note.offsetHeight);
  Object.assign(note.style, { left: `${at.x}px`, top: `${at.y}px` });
  if (fresh) {
    void spot.offsetWidth;
    for (const e of [spot, note]) e.style.transition = '';
  }
  spot.classList.add('on');
  note.classList.add('on');
  // The pointer comes from the last place, or from the middle of the screen, and shows the click.
  const to = { x: r.x + r.w * 0.6, y: r.y + r.h * 0.62 }, from = last || { x: innerWidth / 2, y: innerHeight * 0.66 };
  last = to;
  hand.getAnimations().forEach((a) => a.cancel());
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const p = (q, k = 1) => `translate(${q.x}px, ${q.y}px) scale(${k})`;
  hand.animate([
    { transform: p(from), opacity: 0 }, { transform: p(from), opacity: 1, offset: 0.08, easing: 'cubic-bezier(0.45, 0, 0.2, 1)' }, { transform: p(to), opacity: 1, offset: 0.5 },
    { transform: p(to, 0.8), opacity: 1, offset: 0.56 }, { transform: p(to), opacity: 1, offset: 0.63 }, { transform: p(to), opacity: 1, offset: 0.88 }, { transform: p(to), opacity: 0 },
  ], { duration: 2400, iterations: 2, fill: 'none' });
}
