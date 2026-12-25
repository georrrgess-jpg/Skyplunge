// Captions: his words appear as he says them, yours as they are heard. The sound comes in pieces and only the last piece says
// how long all of it is, so until then a word's time is reckoned from the length of the sentence, and put right as it goes on.
import { ease, lasts, onEase } from './ease.js';
import { TIME, arrive, leave, recall } from './motion.js';
import { applyTheme } from './themes.js';
import { when } from './caption-times.js';

const $ = (id) => document.getElementById(id);
const strip = $('strip'), now = $('now'), list = $('list');
const lines = new Map(); // id -> { el, words, from, ms, done, pace }
const KEPT = 6, REST_MS = 5000; // how many sentences stand in the strip, and how long it stays after the last word
let frame = 0, goes = 0, shown = false, open = false, over = false;

function show() {
  clearTimeout(goes);
  if (shown) return;
  shown = true;
  bobApi.send('captions:show', true);
  recall(strip);
  strip.hidden = false;
  arrive(strip, { y: 6 });
}
function rest() {
  clearTimeout(goes);
  const ms = lasts(REST_MS);
  if (open || over || !Number.isFinite(ms)) return;
  goes = setTimeout(() => {
    shown = false;
    leave(strip, () => ((strip.hidden = true), now.replaceChildren(), lines.clear(), bobApi.send('captions:show', false)));
  }, ms);
}

function sentence({ id, who, text }) {
  const el = document.createElement('p'), name = document.createElement('b');
  el.className = `say ${who}`;
  name.className = 'who';
  name.textContent = who === 'you' ? 'You' : 'Bob';
  el.append(name);
  const line = { id, el, words: [], text: '' };
  fill(line, text);
  now.append(el);
  while (now.children.length > KEPT) { const old = now.firstChild; for (const [k, l] of lines) if (l.el === old) lines.delete(k); old.remove(); }
  lines.set(id, line);
  return line;
}
/** The words that are there stay as they are; what comes later is put behind them. */
function fill(line, text) {
  if (line.text === text) return;
  const words = text.split(/\s+/).filter(Boolean), same = words.findIndex((w, i) => line.words[i]?.textContent.trim() !== w), keep = same < 0 ? words.length : same;
  line.words.splice(keep).forEach((w) => w.remove());
  for (const w of words.slice(keep)) {
    const el = document.createElement('w');
    el.textContent = `${w} `;
    line.words.push(el);
    line.el.append(el);
  }
  line.text = text;
}

bobApi.on('captions:line', (l) => {
  const line = lines.get(l.id) || sentence(l);
  fill(line, l.text);
  if (l.whole) line.words.forEach((w) => w.classList.add('there'));
  else {
    line.from ??= performance.now() + l.wait - l.late;
    Object.assign(line, { ms: l.ms, done: l.done, pace: l.pace });
  }
  show();
  l.whole ? rest() : (cancelAnimationFrame(frame), step());
});
function step() {
  const t = performance.now();
  let going = false;
  for (const line of lines.values()) {
    if (line.from === undefined || line.cut) continue;
    const at = when(line.words.map((w) => w.textContent.trim()), line);
    line.words.forEach((w, i) => w.classList.toggle('there', w.classList.contains('there') || t >= line.from + at[i]));
    if (!line.words.at(-1)?.classList.contains('there')) going = true;
  }
  if (going) frame = requestAnimationFrame(step);
  else rest();
}
/** He was cut off: what he had not said yet is taken out again. */
bobApi.on('captions:cut', () => {
  for (const line of lines.values()) {
    if (line.from === undefined || line.cut || line.words.at(-1)?.classList.contains('there')) continue;
    line.cut = true;
    line.words = line.words.filter((w) => w.classList.contains('there') || w.remove());
    line.words.length ? line.el.classList.add('cut') : (line.el.remove(), lines.delete(line.id));
  }
  cancelAnimationFrame(frame);
  rest();
});
bobApi.on('captions:hello', (text) => {
  const line = sentence({ id: 'hello', who: 'bob', text });
  line.words.forEach((w) => w.classList.add('there'));
  show();
  rest();
});

bobApi.on('captions:look', (s) => {
  applyTheme(s.accent, s.look);
  strip.dataset.wears = s.wears;
  strip.style.setProperty('--size', `${s.size}px`);
  strip.style.setProperty('--lines', s.lines);
});
bobApi.on('captions:list', (all) => {
  const clock = new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' });
  list.replaceChildren(...all.map((s, i) => {
    const li = document.createElement('li'), time = document.createElement('time'), said = document.createElement('span'), who = document.createElement('b');
    li.className = s.who;
    li.tabIndex = -1;
    li.dataset.at = i;
    time.textContent = clock.format(s.at);
    who.className = 'who';
    who.textContent = s.who === 'you' ? 'You' : 'Bob';
    said.append(who, s.text);
    li.append(time, said);
    return li;
  }));
  if (!all.length) list.innerHTML = '<li class="none">Nothing was said in the last hour.</li>';
  $('copyAll').hidden = !open || !all.length;
  list.scrollTop = list.scrollHeight;
});

$('past').onclick = () => {
  open = !open;
  $('past').setAttribute('aria-expanded', open);
  $('pastSaid').textContent = open ? 'Only now' : 'Earlier';
  bobApi.send('captions:past', open);
  list.hidden = !open;
  if (!open) $('copyAll').hidden = true;
  if (open) arrive(list, { y: 10, time: TIME.move }), clearTimeout(goes);
  else rest();
};
/** Copies one sentence, or all of the hour, and says so on the button. */
function copy(at) {
  bobApi.send('captions:copy', at);
  $('copyAll').textContent = 'Copied';
  setTimeout(() => ($('copyAll').textContent = 'Copy all'), 1600);
}
$('copyAll').onclick = () => copy(null);
list.onkeydown = (e) => {
  const all = [...list.children].filter((li) => li.dataset.at), at = all.indexOf(document.activeElement);
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && at >= 0 && getSelection().isCollapsed) return e.preventDefault(), copy(Number(all[at].dataset.at));
  const to = { ArrowUp: at < 0 ? all.length - 1 : at - 1, ArrowDown: at + 1, Home: 0, End: all.length - 1 }[e.key];
  if (to === undefined || e.altKey || !all.length) return;
  e.preventDefault();
  all[Math.max(0, Math.min(all.length - 1, to))].focus();
};
$('close').onclick = () => bobApi.send('captions:close');
// While the keyboard is in it the strip stays, as it does under the mouse.
strip.addEventListener('focusin', () => ((over = true), clearTimeout(goes)));
strip.addEventListener('focusout', (e) => strip.contains(e.relatedTarget) || ((over = false), rest()));
addEventListener('focus', () => document.activeElement === document.body && $('past').focus());
strip.onmouseenter = () => ((over = true), clearTimeout(goes));
strip.onmouseleave = () => ((over = false), cancelAnimationFrame(frame), step());
let drag = 0;
addEventListener('mouseup', () => (clearTimeout(drag), (drag = setTimeout(() => bobApi.send('captions:moved'), 60))));
strip.hidden = true;
bobApi.send('captions:ready');
