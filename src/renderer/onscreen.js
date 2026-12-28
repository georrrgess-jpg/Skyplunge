// Numbers on what can be pressed, the grid, and light and sound for what happens; see main/parts/numbers.js and signals.js.
import { readingLight } from './reading-light.js';
import { marksLight } from './marks-light.js';
import { calm, lasts } from './ease.js';
import { TIME, arrive, leave, play, recall } from './motion.js';
import { signal } from './signal-sounds.js';
import { applyTheme } from './themes.js';

const $ = (id) => document.getElementById(id);
const labels = $('labels'), grid = $('grid'), flash = $('flash'), word = $('word'), mark = $('mark');
let last = null, going = null, wordGoes = 0;

bobApi.on('signs:reading', readingLight);
bobApi.on('signs:marks', marksLight);
bobApi.on('signs:look', (s) => applyTheme(s.accent, s.look));

bobApi.on('signs:numbers', ({ labels: list, size, outlines = [] }) => {
  labels.style.setProperty('--size', `${size}px`);
  labels.replaceChildren(...outlines.map(({ x, y, w, h }) => {
    const ring = document.createElement('i');
    Object.assign(ring.style, { left: (x - w / 2) + 'px', top: (y - h / 2) + 'px', width: w + 'px', height: h + 'px' });
    return ring;
  }), ...list.map(({ n, x, y, w, h }) => {
    const b = document.createElement('b');
    b.textContent = n;
    b.dataset.n = n;
    Object.assign(b.style, { transform: `translate(${x}px, ${y}px)`, width: `${w}px`, height: `${h}px` });
    return b;
  }));
  recall(labels);
  if (!labels.hidden) return;
  labels.hidden = false;
  arrive(labels, { y: 0, time: TIME.quick });
});

/** The one that was said lights up before all of them go. */
bobApi.on('signs:ring', (n) => {
  const b = labels.querySelector(`[data-n="${Number(n)}"]`);
  if (b) play(b, [{ transform: b.style.transform }, { transform: `${b.style.transform} scale(1.7)` }], { time: TIME.quick });
});

bobApi.on('signs:grid', ({ box, size, mark: from }) => {
  if (!grid.children.length) for (let n = 1; n <= 9; n++) {
    const cell = document.createElement('span'), b = document.createElement('b');
    b.textContent = n;
    cell.append(b);
    grid.append(cell);
  }
  const cell = Math.min(box.w, box.h) / 3;
  grid.style.setProperty('--size', `${Math.round(Math.max(size, Math.min(size * 2.2, cell * 0.3)))}px`);
  grid.classList.toggle('whole', box.x < 1 && box.y < 1 && box.w > innerWidth - 2);
  grid.classList.toggle('fine', cell < size * 4.5);
  grid.classList.toggle('tiny', cell < size * 1.9);
  Object.assign(grid.style, { width: `${box.w}px`, height: `${box.h}px`, transform: `translate(${box.x}px, ${box.y}px)` });
  recall(grid);
  const fresh = grid.hidden;
  grid.hidden = false;
  if (fresh) arriveGrid();
  // It closes in on the part that was said, so that the eye keeps the place.
  else if (last) play(grid, [{ transform: `translate(${last.x}px, ${last.y}px) scale(${last.w / box.w}, ${last.h / box.h})` }, { transform: grid.style.transform }], { time: TIME.move });
  last = box;
  mark.hidden = !from;
  if (from) mark.style.transform = `translate(${from.x}px, ${from.y}px)`;
});
const arriveGrid = () => play(grid, [{ opacity: 0 }, { opacity: 1 }], { time: TIME.quick });

const gone = (el) => el.hidden || leave(el, () => (el.hidden = true), { y: 0 });
bobApi.on('signs:clear', (what) => {
  if (what === 'reading') readingLight(null);
  if (what === 'marks') marksLight(null);
  if (what === 'numbers') gone(labels);
  if (what === 'grid') last = null, mark.hidden = true, grid.hidden || play(grid, [{ opacity: 1 }, { opacity: 0 }], { time: 90 }).then(() => last || (grid.hidden = true));
  if (what === 'word') endWord();
});

function endWord() {
  clearTimeout(wordGoes);
  gone(word);
}
/** Two slow waves of light, 0.8 a second: far from the three that are the most anybody should be shown. */
bobApi.on('signs:flash', ({ kind, text, ms = 6000, light = true, sound = 0 }) => {
  if (sound) signal(kind, sound);
  if (light) {
    flash.dataset.kind = kind;
    flash.hidden = false;
    going?.cancel();
    going = flash.animate(calm() ? [{ opacity: 0.9 }, { opacity: 0.9 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.16 }, { opacity: 0.18, offset: 0.48 }, { opacity: 1, offset: 0.64 }, { opacity: 0 }], { duration: 2600, easing: 'ease-in-out' });
    going.onfinish = () => (flash.hidden = true);
  }
  if (!text) return;
  word.dataset.kind = kind;
  $('said').textContent = text;
  recall(word);
  if (word.hidden) (word.hidden = false), arrive(word, { y: 10 });
  clearTimeout(wordGoes);
  const stays = lasts(ms);
  if (Number.isFinite(stays)) wordGoes = setTimeout(endWord, stays);
});
bobApi.send('signs:ready');
