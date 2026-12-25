// Small signs that say what a button does, in the look of all the rest instead of the yellowed box of Windows. The words
// are the `title` of the element, which it gets back once the pointer has gone. "Mute (Ctrl+M)" shows the keys as keys.
const WAIT_MS = 420, NEXT_MS = 60; // the second one comes at once, as one is looking for something

/** Where it goes: under the button, or over it where there is no room, and never outside the window. */
export function placeTip(at, size, room) {
  const x = Math.max(6, Math.min(room.w - size.w - 6, at.x + at.w / 2 - size.w / 2));
  const below = at.y + at.h + 8, over = below + size.h > room.h - 4;
  return { x: Math.round(x), y: Math.round(over ? at.y - size.h - 8 : below), over };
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
    const r = on.getBoundingClientRect(), { x, y, over } = placeTip({ x: r.x, y: r.y, w: r.width, h: r.height }, { w: tip.offsetWidth, h: tip.offsetHeight }, { w: innerWidth, h: innerHeight });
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
}
