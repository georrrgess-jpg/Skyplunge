// The picture side of the board, beyond one finished picture: the wait for it, two to four versions side by side that
// can be looked at large, chosen and mixed, two over each other with a line to pull, and all versions there have been.
// It lies over the board's own paper, listens beside canvas.js and changes nothing there. What is pressed goes to the
// studio as an action of the board: "take:2", "mix:0:1:colours", "past:3".
import { paintStrokes } from './canvas-strokes.js';
import { calm } from './ease.js';
import { play, CURVE } from './motion.js';

const $ = (id) => document.getElementById(id), stage = $('stage');
const LANE = 60, SKETCH_MS = 6500, OPEN_MS = 300, REVEAL_MS = 1100, FOLD_MS = 4200, GAP = 10;
const TRAITS = [['colours', 'Colours'], ['light', 'Light'], ['arrangement', 'Arrangement'], ['style', 'Style']];
const GRAPHITE = '#4b4654';
const el = (tag, props = {}, ...kids) => { const { cls, aria = {}, ...rest } = props, e = Object.assign(document.createElement(tag), rest); if (cls) e.className = cls; for (const [k, v] of Object.entries(aria)) e.setAttribute(`aria-${k}`, v); e.append(...kids); return e; };
const safe = (src) => (/^data:image\/(?:png|webp|jpeg|gif);base64,/.test(src || '') ? src : '');
const picture = (src, alt = '') => el('img', { src: safe(src), alt, draggable: false });

const box = el('div', { id: 'studio' });
stage.insertBefore(box, $('tip'));
// What happens on these is not for the paper beneath: no zoom, no pull.
for (const name of ['wheel', 'dblclick', 'pointerdown', 'click']) box.addEventListener(name, (e) => name === 'wheel' ? e.stopPropagation() : e.target !== box && name !== 'click' && e.stopPropagation(), { passive: true });

let id = null, extra = {}, board = null; // of which picture, what goes with it, and what the board shows
const act = (action) => id && bobApi.send('canvas:act', { name: 'action', id: action });

// ------------------------------------------------------------------- the wait ---
let making = null; // { el, spec, drawing, clock }
const seconds = (ms) => `${Math.max(0, Math.round(ms / 1000))} s`;
/** @param m { words, sketch, wash, since, took, change } @param title what is going on, in his words @param look the unfinished picture */
function wait(m, title, look) {
  if (making?.for !== `${id} ${m.since}`) {
    end(true);
    const state = el('span'), time = el('time', { aria: { hidden: 'true' } });
    const it = el('div', { id: 'making', role: 'status', cls: m.change ? 'over' : '' }, el('div', { cls: 'leaf' }), el('div', { cls: 'sheen' }), el('p', { cls: 'state studio-glass' }, el('i'), state, time));
    making = { el: it, for: `${id} ${m.since}`, state, time, leaf: it.firstChild };
    const mine = making;
    making.tick = () => { const { since, took } = mine.m, gone = Date.now() - since; time.textContent = `${seconds(gone)}${took && gone < took * 1.2 ? ` of about ${seconds(took)}` : ''}`; };
    making.clock = setInterval(making.tick, 1000);
    if (!m.change) words(m.words);
    box.append(it);
  }
  making.m = m;
  making.tick();
  making.state.textContent = title;
  if (m.sketch && !making.drawing) sketch(m);
  if (safe(look) && making.look !== look) {
    making.look = look;
    const img = Object.assign(picture(look), { className: 'look' });
    img.decode().then(() => {
      if (!making || making.look !== look) return;
      making.leaf.querySelectorAll('.look').forEach((old) => setTimeout(() => old.remove(), 700));
      const lines = making.leaf.querySelector('canvas');
      lines ? making.leaf.insertBefore(img, lines) : making.leaf.append(img);
    }, () => {});
  }
}
/** What they asked for, large on the empty paper, until there is something to see. The lines are those a painter begins with. */
function words(text) {
  const line = el('span'), p = el('p', { cls: 'words' }, line), all = String(text || '').split(/\s+/).filter(Boolean).slice(0, 22);
  line.append(...all.flatMap((w, i) => { const s = el('span', { textContent: w }); s.style.animationDelay = `${140 + i * 70}ms`; s.style.display = 'inline-block'; return i ? [' ', s] : [s]; }));
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'guides');
  svg.setAttribute('viewBox', '0 0 300 200');
  svg.setAttribute('preserveAspectRatio', 'none');
  ['M0 66.7H300', 'M300 133.3H0', 'M100 0V200', 'M200 200V0', 'M0 200 300 0', 'M0 0 300 200'].forEach((d, i) => {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute('pathLength', 1);
    path.style.cssText = `animation-delay:${i * 260}ms;opacity:${i < 4 ? 0.55 : 0.28}`;
    svg.append(path);
  });
  making.leaf.append(svg, ...(all.length ? [p] : []));
}
function sketch(m) {
  const dry = el('canvas'), wet = el('canvas'), { leaf } = making, was = [...leaf.children];
  const wash = safe(m.wash) && Object.assign(picture(m.wash), { className: 'tint' });
  leaf.append(...(wash ? [wash] : []), dry, wet);
  was.forEach((e) => (play(e, [{}, { opacity: 0 }], { time: 420 }), setTimeout(() => e.remove(), calm() ? 0 : 400)));
  const mine = making;
  making.drawing = paintStrokes({ dry, wet }, { w: stage.clientWidth, h: stage.clientHeight }, { ...m.sketch, ms: SKETCH_MS, strokes: m.sketch.strokes.map(({ d, width }) => ({ d, color: GRAPHITE, width: Math.max(0.8, Math.min(1.7, width || 1)) })) }, () => making === mine && wash && wash.classList.add('on'));
}
/** The picture comes up through the sketch, from one corner to the other. */
function end(now = false) {
  if (!making) return;
  const { el: it, clock, drawing } = making;
  clearInterval(clock);
  making = null;
  drawing?.finish();
  if (now || calm()) return void it.remove();
  it.querySelector('.state').remove();
  it.querySelector('.sheen').remove();
  it.classList.add('gone');
  it.animate([{ '--wipe': '0%' }, { '--wipe': '122%' }], { duration: it.classList.contains('over') ? 350 : REVEAL_MS, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'forwards' }).finished.then(() => it.remove(), () => it.remove());
}

// ------------------------------------------------------------- several side by side ---
let takes = null; // { el, n, cols, tiles, open, large }
/** Where each of them lies. The last place of a grid that is not full is for a word of advice; earlier versions get a lane below. */
function places({ n, cols, lane }) {
  const W = stage.clientWidth, H = stage.clientHeight - (lane ? LANE : 0), rows = Math.ceil(n / cols), w = (W - GAP * (cols + 1)) / cols, h = (H - GAP * (rows + 1)) / rows;
  return Array.from({ length: cols * rows }, (_, i) => ({ x: GAP + (i % cols) * (w + GAP), y: GAP + Math.floor(i / cols) * (h + GAP), w, h }));
}
const lay = (e, r) => Object.assign(e.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px` });
function showTakes(t, m, title) {
  if (takes?.for !== `${id} ${t.key}`) {
    dropTakes();
    const it = el('div', { id: 'takes', role: 'group', aria: { label: 'Versions side by side' } });
    takes = { el: it, for: `${id} ${t.key}`, n: t.n, cols: t.cols, tiles: [], open: null };
    takes.tiles = Array.from({ length: t.n }, (_, i) => {
      const tile = el('div', { cls: 'take empty' }, el('button', { cls: 'face', disabled: true, aria: { label: `Number ${i + 1}, on its way` } }), el('b', { cls: 'num studio-glass', textContent: String(i + 1) }));
      tile.style.setProperty('--i', i);
      tile.firstChild.onclick = () => enlarge(i);
      it.append(tile);
      return tile;
    });
    if (t.n < t.cols * Math.ceil(t.n / t.cols)) takes.note = it.appendChild(el('div', { cls: 'note' }));
    box.append(it);
    arrange();
  }
  const got = t.list.filter(Boolean).length;
  t.list.forEach((src, i) => src && fillTake(i, src));
  if (takes.note) takes.note.replaceChildren(el('b', { textContent: got < t.n ? (got ? `${got} of ${t.n} ${got === 1 ? 'is' : 'are'} there` : title || 'On their way') : 'Which one do you like?' }), el('span', { textContent: got < t.n ? `They come as they are done.` : 'Press one to see it large. Or say “the light of the first with the colours of the second”.' }));
  if (m && !takes.note) wait({ ...m, sketch: null, change: true }, got ? `${got} of ${t.n} ${got === 1 ? 'is' : 'are'} there` : title);
  if (m?.sketch) takes.tiles.forEach((tile) => tile.classList.contains('empty') && !tile.querySelector('canvas') && sketchIn(tile, m.sketch));
}
/** The same first idea, faint on each paper that is still empty. */
function sketchIn(tile, s) {
  const dry = el('canvas'), wet = el('canvas');
  tile.insertBefore(dry, tile.firstChild);
  tile.insertBefore(wet, tile.firstChild);
  paintStrokes({ dry, wet }, { w: tile.clientWidth, h: tile.clientHeight }, { ...s, ms: SKETCH_MS, strokes: s.strokes.map(({ d }) => ({ d, color: GRAPHITE, width: 1.6 })) });
}
function fillTake(i, src) {
  const tile = takes.tiles[i], face = tile.querySelector('.face');
  if (!tile.classList.contains('empty')) return;
  const img = picture(src);
  tile.src = src;
  img.decode().then(() => {
    tile.classList.remove('empty');
    face.append(img);
    play(img, [{ opacity: 0, filter: 'blur(12px)' }, { opacity: 1, filter: 'blur(0)' }], { time: 600 });
    setTimeout(() => tile.querySelectorAll('canvas').forEach((c) => c.remove()), calm() ? 0 : 600);
    face.disabled = false;
    face.setAttribute('aria-label', `Number ${i + 1}, see it large`);
    tile.append(Object.assign(el('button', { cls: 'use', textContent: 'Take it', aria: { label: `Take number ${i + 1}` } }), { onclick: () => act(`take:${i}`) }));
  }, () => {});
}
const arrange = () => takes && places(takes).forEach((r, i) => lay(takes.tiles[i] || takes.note, r));
function dropTakes() {
  takes?.el.remove();
  takes = null;
}
/** One of them large. The numbers change what is seen at the same place: so one sees best what is different. */
function enlarge(i, { mix = false } = {}) {
  if (!takes?.tiles[i]?.src) return;
  const from = takes.open === null && takes.tiles[i].getBoundingClientRect(), old = takes.large;
  if (old && takes.open !== i) {
    const img = picture(takes.tiles[i].src), was = old.querySelector('img');
    was.after(img);
    play(img, [{ opacity: 0 }, { opacity: 1 }], { time: 160 });
    setTimeout(() => was.remove(), calm() ? 0 : 170);
  }
  if (!old) {
    takes.large = el('div', { id: 'large', role: 'dialog', aria: { label: 'One version, large' } }, picture(takes.tiles[i].src));
    takes.el.append(takes.large);
  }
  takes.open = i;
  for (const tile of takes.tiles) tile.inert = true; // out of sight, so out of the keyboard's way
  bar(i, mix);
  takes.el.classList.add('large');
  if (from) {
    const to = box.getBoundingClientRect(), k = from.width / to.width;
    play(takes.large, [{ transform: `translate(${from.x - to.x}px, ${from.y - to.y}px) scale(${k}, ${from.height / to.height})`, borderRadius: `${12 / k}px` }, { transform: 'none', borderRadius: '0px' }], { time: OPEN_MS, curve: CURVE.out });
  }
}
function bar(i, mix) {
  const old = takes.large.querySelector('.studio-bar'), had = old?.contains(document.activeElement), nums = (pick, now) => takes.tiles.map((t, k) => (t.src && !(mix && k === i) ? Object.assign(el('button', { cls: 'num', textContent: String(k + 1), aria: { label: mix ? `of number ${k + 1}: mix them` : `Number ${k + 1}`, ...(k === now ? { current: 'true' } : {}) } }), { onclick: () => pick(k) }) : '')).filter(Boolean);
  const b = el('div', { cls: 'studio-bar studio-glass', role: 'toolbar', aria: { label: mix ? 'Mix two versions' : 'This version' } });
  if (mix) {
    let trait = takes.trait || 'colours';
    const chips = TRAITS.map(([key, name]) => Object.assign(el('button', { textContent: name, aria: { pressed: String(key === trait) } }), { onclick: (e) => { trait = takes.trait = key; chips.forEach((c) => c.setAttribute('aria-pressed', String(c === e.currentTarget))); } }));
    b.append(el('span', { textContent: `Number ${i + 1} with the` }), ...chips, el('span', { textContent: 'of' }), ...nums((k) => act(`mix:${i}:${k}:${trait}`)), el('i'), Object.assign(el('button', { textContent: 'Back' }), { onclick: () => bar(i, false) }));
  } else {
    b.append(Object.assign(el('button', { textContent: 'All' , aria: { label: 'All of them side by side' } }), { onclick: small }), el('i'), ...nums((k) => enlarge(k), i), el('i'),
      ...(takes.n === 2 ? [Object.assign(el('button', { textContent: 'Compare', aria: { label: 'Lay the two over each other' } }), { onclick: () => act('versus:0:1') })] : []),
      Object.assign(el('button', { textContent: 'Mix…', aria: { label: 'Mix it with another' } }), { onclick: () => bar(i, true) }), Object.assign(el('button', { cls: 'main', textContent: 'Take this one' }), { onclick: () => act(`take:${i}`) }));
  }
  old ? old.replaceWith(b) : takes.large.append(b);
  if (had || !old) (b.querySelector('[aria-current], [aria-pressed="true"]') || b.querySelector('button')).focus({ preventScroll: true });
}
function small() {
  if (takes?.open === null || !takes) return;
  const { large, open } = takes, r = takes.tiles[open].getBoundingClientRect(), to = box.getBoundingClientRect();
  takes.large = null;
  takes.open = null;
  for (const tile of takes.tiles) tile.inert = false;
  takes.el.classList.remove('large');
  large.querySelector('.studio-bar').remove();
  play(large, [{ transform: 'none' }, { transform: `translate(${r.x - to.x}px, ${r.y - to.y}px) scale(${r.width / to.width}, ${r.height / to.height})`, borderRadius: `${(12 * to.width) / r.width}px` }], { time: 240 });
  setTimeout(() => large.remove(), calm() ? 0 : 230);
  takes.tiles[open].firstChild.isConnected && takes.tiles[open].querySelector('.face').focus({ preventScroll: true });
}

// ------------------------------------------------------------- two over each other ---
let versus = null;
function showVersus(v) {
  if (versus?.for === `${id} ${v.key}`) return;
  dropVersus();
  const line = el('button', { cls: 'line', role: 'slider', aria: { label: `Between ${v.words[0]} and ${v.words[1]}`, valuemin: '0', valuemax: '100', valuenow: '50', orientation: 'horizontal' } });
  const it = el('div', { id: 'versus' }, picture(v.right, v.words[1]), Object.assign(picture(v.left, v.words[0]), { className: 'front' }), line, el('span', { cls: 'tag a studio-glass', textContent: v.words[0] }), el('span', { cls: 'tag b studio-glass', textContent: v.words[1] }));
  let at = 50;
  const put = (x) => { at = Math.max(0, Math.min(100, x)); it.style.setProperty('--at', `${at}%`); line.setAttribute('aria-valuenow', String(Math.round(at))); };
  const by = (e) => { const r = it.getBoundingClientRect(); put(((e.clientX - r.x) / r.width) * 100); };
  it.addEventListener('pointerdown', (e) => { stop?.(); by(e); it.setPointerCapture(e.pointerId); it.onpointermove = by; line.focus({ preventScroll: true }); });
  it.addEventListener('pointerup', () => (it.onpointermove = null));
  it.addEventListener('pointercancel', () => (it.onpointermove = null));
  line.addEventListener('keydown', (e) => { const d = { ArrowLeft: -4, ArrowRight: 4, Home: -100, End: 100 }[e.key]; if (d) e.preventDefault(), e.stopPropagation(), stop?.(), put(at + d); });
  versus = { el: it, for: `${id} ${v.key}` };
  box.append(it);
  // It goes across once by itself, which says what the line is for.
  let frame = 0, stop = null;
  put(calm() ? 50 : 88);
  if (!calm()) {
    const from = performance.now() + 250, step = (now) => { const t = Math.max(0, Math.min(1, (now - from) / 900)), s = 1 - (1 - t) ** 3; put(88 - 38 * s); t < 1 ? (frame = requestAnimationFrame(step)) : (stop = null); };
    stop = () => (cancelAnimationFrame(frame), (stop = null));
    frame = requestAnimationFrame(step);
  }
}
const dropVersus = () => (versus?.el.remove(), (versus = null));

// ----------------------------------------------------------------- what there was ---
let past = null, fold = 0;
function showPast(p) {
  if (!p || p.list.length < 2) return void (past?.remove(), (past = null));
  const fresh = !past, was = past?.dataset.now;
  past ||= box.appendChild(el('div', { id: 'past', cls: 'studio-glass', role: 'group', aria: { label: 'Versions so far' } }));
  const had = past.contains(document.activeElement);
  past.replaceChildren(...p.list.map((v, i) => Object.assign(el('button', { title: v.label, aria: { label: `Version ${i + 1}: ${v.label}`, ...(i === p.at ? { current: 'true' } : {}) } }, ...(safe(v.thumb) ? [picture(v.thumb)] : [])), { onclick: () => i !== p.at && act(`past:${i}`) })));
  past.dataset.now = `${id} ${p.list.length} ${p.at}`;
  if (had) past.children[p.at]?.focus({ preventScroll: true });
  past.children[p.at]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  if (fresh || was !== past.dataset.now) {
    past.classList.remove('folded');
    clearTimeout(fold);
    fold = setTimeout(() => past?.classList.add('folded'), FOLD_MS);
  }
}

// ------------------------------------------------------------------- all of it ---
function render() {
  const pictured = !!board && board.kind === 'picture' && board.id === id, waiting = pictured ? board.waiting : null, { takes: t, making: m, versus: v, past: p } = pictured ? extra : {};
  if (t) showTakes(t, waiting && m, waiting?.title), !takes.lane !== !p && ((takes.lane = !!p), arrange());
  else dropTakes();
  if (v && !waiting) showVersus(v);
  else dropVersus();
  if (waiting && m && !t) wait(m, waiting.title, m.sketch || !m.change ? (/^data:image/.test(waiting.preview || '') ? waiting.preview : '') : '');
  else if (!waiting || !m || (t && takes?.note)) end(!pictured);
  showPast(waiting || v ? null : p);
  stage.classList.toggle('studied', !!(waiting && m));
}
bobApi.on('canvas:with', ({ id: of, ...more }) => {
  const same = board?.id === of && id === of;
  id = of;
  extra = more;
  if (same && more.late) render(); // something more for what is there; otherwise the picture itself comes next
});
bobApi.on('canvas:show', (spec) => {
  board = spec;
  if (spec.kind !== 'picture') id = null;
  render();
});
// He begins to paint over it: the first colours come up through the sketch.
bobApi.on('canvas:strokes', (m) => board?.id === m.id && end());
bobApi.on('canvas:close', () => {
  board = null;
  setTimeout(() => board || render(), 260);
});
/** Asked for by voice: { open: 1 }, { open: 1, mix: true } or { all: true } */
bobApi.on('canvas:take', ({ open, mix, all }) => (all ? small() : enlarge(open, { mix: !!mix })));
new ResizeObserver(arrange).observe(stage);
addEventListener('keydown', (e) => {
  if (!takes || takes.open === null || e.altKey || e.ctrlKey || e.metaKey) return;
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key], nth = Number(e.key) - 1, there = takes.tiles.map((t, i) => (t.src ? i : -1)).filter((i) => i >= 0);
  if (e.key === 'Escape') small();
  else if (step) enlarge(there[(there.indexOf(takes.open) + step + there.length) % there.length]);
  else if (there.includes(nth) && /^[1-4]$/.test(e.key)) enlarge(nth);
  else return;
  e.preventDefault();
  e.stopPropagation();
}, true);
