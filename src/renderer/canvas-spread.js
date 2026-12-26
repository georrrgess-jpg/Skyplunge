// All scenes of an explanation side by side, in as many columns as suit the board, so that one sees them at once and goes
// to any of them. They are pictures of their own, drawn sharp at whatever size they get here.
let urls = [];
/** How many beside each other and how wide, so that all are seen at once and as large as that allows. @returns { cols, wide }, wide 0 when they are to share the width and be scrolled */
export function columns(n, w, h, gap = 14) {
  let best = { cols: 1, wide: 0 };
  for (let cols = 1; cols <= Math.min(n, 5); cols++) {
    const rows = Math.ceil(n / cols), wide = Math.min((w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows - 28) * (16 / 9));
    if (wide > best.wide * 0.97) best = { cols, wide };
  }
  return best.wide < 170 ? { cols: Math.max(1, Math.min(n, Math.floor((w + gap) / (190 + gap)))), wide: 0 } : { cols: best.cols, wide: Math.floor(best.wide) }; // too small to tell apart: it is scrolled then
}

/** @param all { scenes: [{ svg, title }], i } or null to put them on each other again  @param act (name, i) to the player */
export function openSpread(root, all, { act }) {
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  root.hidden = !all?.scenes?.length;
  root.replaceChildren();
  if (root.hidden) return;
  const lay = () => {
    const { cols, wide } = columns(all.scenes.length, root.clientWidth - 28, root.clientHeight - 26);
    root.style.gridTemplateColumns = `repeat(${cols}, ${wide ? `${wide}px` : 'minmax(0, 1fr)'})`;
  };
  root.append(...all.scenes.map(({ svg, title }, i) => {
    const b = document.createElement('button'), img = new Image(), span = document.createElement('span'), nth = document.createElement('b'), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    urls.push(url);
    Object.assign(img, { src: url, alt: '', draggable: false });
    nth.textContent = String(i + 1);
    span.append(nth, title || `Step ${i + 1}`);
    b.type = 'button';
    b.append(img, span);
    if (i === all.i) b.setAttribute('aria-current', 'step');
    b.addEventListener('click', () => act('go', i));
    return b;
  }));
  lay();
  root.watch?.disconnect();
  if (globalThis.ResizeObserver) (root.watch = new ResizeObserver(lay)).observe(root);
}
