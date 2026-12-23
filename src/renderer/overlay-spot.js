// "Show me how": the screen goes dim but for one thing, with the number of the step and
// what to do beside it, and a pointer glides there and taps. The next step moves the
// light over instead of beginning anew. The screen underneath stays usable.
const style = document.createElement('style');
style.textContent = `
#spot { position: fixed; z-index: 3; border-radius: 13px; box-shadow: 0 0 0 200vmax rgba(9, 9, 16, 0.6); transition: left 0.6s var(--glide), top 0.6s var(--glide), width 0.6s var(--glide), height 0.6s var(--glide), opacity 0.25s; opacity: 0; }
#spot.on { opacity: 1; }
/* A hair of white and a ring of his colour, with its light falling outwards */
#spot::before { content: ''; position: absolute; inset: -1px; border-radius: 14px; box-shadow: 0 0 0 1.5px rgba(255, 255, 255, 0.95), 0 0 0 4px var(--bob), 0 0 26px 5px color-mix(in srgb, var(--bob-2) 55%, transparent); }
#spot::after { content: ''; position: absolute; inset: -4px; border-radius: 17px; border: 2px solid var(--bob); animation: call 1.8s ease-out 3; opacity: 0; }
@keyframes call { 0% { opacity: 0.9; transform: scale(1); } 100% { opacity: 0; transform: scale(calc(1 + 26 / var(--w)), calc(1 + 26 / var(--h))); } }
#note { --ground: linear-gradient(180deg, #23252f, #14151b 70%); position: fixed; z-index: 4; display: flex; align-items: center; gap: 13px; max-width: 420px; padding: 11px 20px 11px 11px; border-radius: 22px; background: radial-gradient(150px 90px at 0 0, color-mix(in srgb, var(--bob-2) 20%, transparent), transparent), var(--ground); color: var(--cream); font-family: 'Onest', 'Segoe UI', sans-serif; font-weight: 600; line-height: 1.32; letter-spacing: -0.012em; box-shadow: var(--lift); transition: left 0.6s var(--glide), top 0.6s var(--glide), opacity 0.25s; opacity: 0; overflow-wrap: anywhere; text-wrap: pretty; }
:root[data-look='light'] #note { --ground: linear-gradient(180deg, #ffffff, #f8f7f5); }
#note.on { opacity: 1; }
#note b { flex: none; display: grid; place-items: center; min-width: 34px; height: 34px; padding: 0 6px; border-radius: 12px; background: var(--flow); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4), var(--glow); color: var(--on-bob); font-size: 16px; font-weight: 700; letter-spacing: 0; font-variant-numeric: tabular-nums; }
#hand { position: fixed; left: 0; top: 0; z-index: 5; width: 40px; height: 40px; opacity: 0; filter: drop-shadow(0 4px 7px rgba(6, 7, 12, 0.5)); }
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
    note.className = 'rim';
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
