// Small signs that say what a button does, in the look of all the rest instead of the yellowed box of Windows. The words
// are the `title` of the element, which it gets back once the pointer has gone. "Mute (Ctrl+M)" shows the keys as keys.
const WAIT_MS = 500, NEXT_MS = 60; // the second one comes at once, as one is looking for something

/**
 * Where it goes: under the button, or over it where there is no room, and never outside the window.
 * @param taken what else can be pressed: of the places it could have, the one that hides least of that
 */
export function placeTip(at, size, room, taken = []) {
  const x = Math.max(6, Math.min(room.w - size.w - 6, at.x + at.w / 2 - size.w / 2)), y = Math.max(6, Math.min(room.h - size.h - 6, at.y + at.h / 2 - size.h / 2));
  const below = at.y + at.h + 8, above = at.y - size.h - 8, full = below + size.h > room.h - 4;
  const under = { x, y: below, over: false }, over = { x, y: above, over: true };
  const all = [full ? over : under, full ? under : over, { x: at.x - size.w - 8, y, over: false }, { x: at.x + at.w + 8, y, over: false }]
    .filter((p, i) => !i || (p.x >= 6 && p.y >= 4 && p.x + size.w <= room.w - 6 && p.y + size.h <= room.h - 4));
  const hides = (p) => taken.reduce((n, r) => n + Math.max(0, Math.min(p.x + size.w, r.x + r.w) - Math.max(p.x, r.x)) * Math.max(0, Math.min(p.y + size.h, r.y + r.h) - Math.max(p.y, r.y)), 0);
  const best = all.reduce((a, b) => (hides(b) < hides(a) - 1 ? b : a));
  return { x: Math.round(best.x), y: Math.round(best.y), over: best.over };
}

/** "Type (Ctrl+D)" => { words: 'Type', keys: ['Ctrl', 'D'] } */
export function tipParts(title) {
  const m = /^(.*?)\s*\(((?:Ctrl|Alt|Shift|Win|Esc|Enter|Space|F\d{1,2})(?:[+ ][\w↑↓]+)*)\)$/.exec(title);
  return m ? { words: m[1], keys: m[2].split(/[+ ]/) } : { words: title, keys: [] };
}

/** Changes what a sign says, also while it is up. */
export function setTip(el, words) {
  if (el.dataset.tip !== undefined) el.dataset.tip = words;
  else if (el.title !== words) el.title = words;
}

export function startTips(doc = document) {
  if (!doc.addEventListener || !doc.body?.append) return;
  const tip = Object.assign(doc.createElement('div'), { className: 'tooltip' });
  tip.setAttribute('aria-hidden', 'true'); // the button has its name already
  let on = null, timer, lastAt = 0;
  const away = () => {
    clearTimeout(timer);
    if (!on) return;
    if (tip.classList.contains('shown')) lastAt = performance.now();
    if (!on.title) on.title = on.dataset.tip || '';
    delete on.dataset.tip;
    tip.classList.remove('shown');
    on = null;
  };
  const show = () => {
    if (!on?.isConnected || !on.checkVisibility()) return away();
    const { words, keys } = tipParts(on.dataset.tip || '');
    if (!keys.length && [...(on.querySelectorAll?.('span') || [])].some((x) => x.textContent === words && x.offsetWidth > 2 && x.scrollWidth <= x.offsetWidth)) return; // it stands there already
    tip.replaceChildren(words, ...keys.map((k) => Object.assign(doc.createElement('kbd'), { textContent: k })));
    if (!tip.isConnected) doc.body.append(tip);
    const rect = (el) => (({ x, y, width: w, height: h }) => ({ x, y, w, h }))(el.getBoundingClientRect());
    const others = [...(doc.querySelectorAll?.('button, a[href], input, textarea, select, [role=button]') || [])].filter((el) => el !== on && !el.contains(on) && el.checkVisibility()).map(rect);
    const { x, y, over } = placeTip(rect(on), { w: tip.offsetWidth, h: tip.offsetHeight }, { w: innerWidth, h: innerHeight }, others);
    Object.assign(tip.style, { left: `${x}px`, top: `${y}px` });
    tip.classList.toggle('over', over);
    tip.classList.add('shown');
  };
  const at = (el) => {
    if (el === on) return;
    away();
    if (!el?.title) return;
    if (!el.textContent?.trim() && !el.getAttribute?.('aria-label')) el.setAttribute?.('aria-label', tipParts(el.title).words); // its name must not go with the title
    on = el;
    el.dataset.tip = el.title;
    el.removeAttribute('title'); // or Windows shows its own as well
    timer = setTimeout(show, performance.now() - lastAt < 500 ? NEXT_MS : WAIT_MS);
  };
  doc.addEventListener('pointerover', (e) => at(e.target.closest?.('[title], [data-tip]')));
  // Whoever comes with the keyboard sees them as well.
  doc.addEventListener('focusin', (e) => e.target.matches?.(':focus-visible') && at(e.target.closest('[title], [data-tip]')));
  doc.addEventListener('focusout', away);
  doc.addEventListener('pointerdown', away, true);
  doc.documentElement.addEventListener('pointerleave', away);
  doc.addEventListener('keydown', away, true);
  return () => {
    away();
    tip.replaceChildren();
  };
}
