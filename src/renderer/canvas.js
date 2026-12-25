import { calm } from './ease.js';
import { applyTheme } from './themes.js';
import { paintStrokes } from './canvas-strokes.js';
import { SceneView, endOf, headOf, paperFor, scaleFor } from './canvas-scene.js';
import { Motion } from './canvas-motion.js';
import { Player } from './canvas-player.js';
import { openShelf } from './canvas-shelf.js';

const $ = (id) => document.getElementById(id);
const board = $('board'), stage = $('stage'), view = $('view'), layers = $('layers'), wait = $('wait');
const HEAD = 48, EDGE = 8, BAR = 92, FOOT = 46, TALK = 70; // the panel's own parts, and the room for Bob's bar
const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));

let shown = null; // the latest message
let geo = null; // { x, y, w, h } of the panel
let size = { w: 960, h: 600 }; // natural size of what it shows
let owned = false; // the user has moved or resized the panel
let grown = 1; // "make it bigger"
let room = {}; // { top, left, right }: what else is on the screen and must not be covered
let home = null; // where the user had put the panel, while it makes room for a question
let floor = { w: 0, h: 0 }; // the largest it has been while this diagram was being drawn

// -------------------------------------------------------------- the panel ---
let going = null;
/** It has its new size at once, and only its picture grows there from where it was. */
function put(next, { still = false } = {}) {
  const held = still || calm(), was = geo && !held && board.getBoundingClientRect();
  going?.cancel();
  going = null;
  geo = next;
  board.classList.toggle('held', held);
  Object.assign(board.style, { left: `${geo.x}px`, top: `${geo.y}px`, width: `${geo.w}px`, height: `${geo.h}px` });
  if (was?.width && Math.abs(was.x - geo.x) + Math.abs(was.y - geo.y) + Math.abs(was.width - geo.w) + Math.abs(was.height - geo.h) > 2) {
    const at = { transformOrigin: '0 0', transform: `translate(${was.x - geo.x}px, ${was.y - geo.y}px) scale(${was.width / geo.w}, ${was.height / geo.h})` };
    going = board.animate?.([at, { transformOrigin: '0 0', transform: 'none' }], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
  }
  board.classList.toggle('narrow', geo.w < 520);
  bobApi.send('canvas:rect', geo);
  layers.querySelectorAll('img').forEach(sit);
}

const headHeight = () => Math.max(HEAD, $('head').offsetHeight || 0); // with larger words it is higher
let talk = 150; // how high the words and buttons under an explanation are; its ending takes its room from the picture
const talkHeight = () => ($('talk').hidden ? 0 : player.now?.end ? talk : (talk = $('talk').offsetHeight || talk));
const footHeight = () => ($('actions').hidden ? 0 : $('actions').offsetHeight || FOOT) + talkHeight();
const alike = (a, b) => Math.abs((a.w / a.h) / (b.w / b.h) - 1) < 0.02;

/** Sizes the panel to what it shows. */
function fit({ still = false } = {}) {
  const { innerWidth: all, innerHeight: H } = window;
  // Beside the task list when that leaves enough of the screen.
  const beside = !owned && (room.right || all) - (room.left || 0) >= 560, L = beside ? room.left || 0 : 0, W = (beside ? room.right || all : all) - L;
  const TOP = Math.max(BAR, room.top || 0);
  const sides = EDGE * 2, foot = footHeight(), more = clamp(foot - FOOT, 0, TALK), chrome = headHeight() + EDGE + foot - more; // a second row of buttons takes nothing from the picture
  const k = scaleFor(size, { w: all, h: H, free: W, top: TOP }, { w: sides, h: shown?.talks ? chrome + more : chrome }, { diagram: shown?.kind === 'diagram', stage: !!shown?.talks, grown, most: clamp(W / 1500, 1, 1.7) * grown });
  let w = Math.max(400, Math.round(size.w * k) + sides), h = Math.max(260, Math.round(size.h * k) + chrome);
  // While it is being drawn, only ever larger.
  if (shown?.growing && !owned) (floor = { w: Math.max(w, floor.w), h: Math.max(h, floor.h) }), ({ w, h } = floor);
  if (room.top) h = Math.min(h, H - TOP - more - 14);
  let x, y;
  if (owned && geo) {
    // Where the user put it: keep its middle.
    x = clamp(geo.x + (geo.w - w) / 2, 10, W - w - 10);
    y = clamp(geo.y, room.top || 10, H - h - 10);
  } else {
    const at = String(shown?.place || ''); // 'left', 'bottom right'
    x = L + (/left/.test(at) ? 28 : /right/.test(at) ? W - w - 28 : (W - w) / 2);
    y = clamp(/top/.test(at) ? TOP : /bottom/.test(at) ? H : TOP + (H - TOP - h) * 0.42, TOP, H - h - more - 14);
  }
  h = Math.min(h + more, H - y - 12); // on a small screen the picture gives way, not the buttons
  put({ x: Math.round(x), y: Math.round(y), w, h }, { still });
}

// Moving by the head and resizing by the corner.
function drag(el, start, move) {
  el.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button')) return;
    el.setPointerCapture(e.pointerId);
    bobApi.send('canvas:hold', true);
    const from = { x: e.screenX, y: e.screenY, ...start() };
    const onMove = (m) => move(from, m.screenX - from.x, m.screenY - from.y);
    const end = () => {
      el.removeEventListener('pointermove', onMove);
      bobApi.send('canvas:hold', false);
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('lostpointercapture', end, { once: true });
  });
}
drag($('head'), () => ({ geo: { ...geo } }), (from, dx, dy) => {
  owned = true;
  home = null; // it stays where they put it now, also after a question
  put({ ...geo, x: clamp(from.geo.x + dx, 80 - geo.w, innerWidth - 80), y: clamp(from.geo.y + dy, 0, innerHeight - 44) }, { still: true });
});
drag($('corner'), () => ({ geo: { ...geo } }), (from, dx, dy) => {
  owned = true;
  home = null; // it stays where they put it now, also after a question
  put({ ...from.geo, w: clamp(from.geo.w + dx, 400, innerWidth - from.geo.x), h: clamp(from.geo.h + dy, 240, innerHeight - from.geo.y) }, { still: true });
});

// Tell at once when the pointer leaves, so that a click beside the panel is never lost.
addEventListener('mousemove', (e) => {
  if (geo && (e.clientX < geo.x || e.clientY < geo.y || e.clientX > geo.x + geo.w || e.clientY > geo.y + geo.h)) bobApi.send('canvas:out');
});

// What a mark stands for, beside the pointer.
const tip = $('tip');
stage.addEventListener('pointermove', (e) => {
  const words = e.buttons ? '' : e.target.closest?.('[data-tip]')?.dataset.tip || '';
  tip.hidden = !words;
  if (!words) return;
  tip.textContent = words;
  const r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  tip.style.left = `${x + 16 + tip.offsetWidth > r.width ? Math.max(4, x - tip.offsetWidth - 12) : x + 16}px`;
  tip.style.top = `${clamp(y - tip.offsetHeight - 10, 4, r.height - tip.offsetHeight - 4)}px`;
});
stage.addEventListener('pointerleave', () => (tip.hidden = true));

// ------------------------------------------------------------------- zoom ---
let zoom = { k: 1, x: 0, y: 0 };
function setZoom(k, at = { x: stage.clientWidth / 2, y: stage.clientHeight / 2 }, smooth = false) {
  k = clamp(k, 1, 8);
  const { clientWidth: w, clientHeight: h } = stage;
  const x = at.x - ((at.x - zoom.x) / zoom.k) * k, y = at.y - ((at.y - zoom.y) / zoom.k) * k;
  zoom = { k, x: clamp(x, w - w * k, 0), y: clamp(y, h - h * k, 0) };
  view.style.transition = smooth && !calm() ? 'transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
  view.style.transform = k === 1 ? '' : `translate(${zoom.x}px, ${zoom.y}px) scale(${k})`;
  stage.classList.toggle('zoomed', k > 1);
  $('percent').textContent = `${Math.round(k * 100)}%`;
}
stage.addEventListener('wheel', (e) => {
  const r = stage.getBoundingClientRect();
  setZoom(zoom.k * Math.exp(-e.deltaY / 500), { x: e.clientX - r.left, y: e.clientY - r.top });
});
stage.addEventListener('dblclick', (e) => {
  const r = stage.getBoundingClientRect();
  setZoom(zoom.k > 1 ? 1 : 2, { x: e.clientX - r.left, y: e.clientY - r.top }, true);
});
drag(stage, () => ({ zoom: { ...zoom } }), (from, dx, dy) => {
  if (zoom.k === 1) return;
  zoom.x = from.zoom.x + dx;
  zoom.y = from.zoom.y + dy;
  setZoom(zoom.k, { x: 0, y: 0 });
});
stage.addEventListener('click', () => painting?.finish());

// ---------------------------------------------------------------- handles ---
/** Where on a handle's line the pointer is, as a value. */
function valueAt(it, e) {
  const { knob, x, k = 1 } = it.spec, m = drawn.view.svg.getScreenCTM(), at = ((e.clientX - m.e) / m.a - x) / k;
  const v = knob.min + clamp(at / knob.w, 0, 1) * (knob.max - knob.min);
  return clamp(Number((Math.round((v - knob.min) / knob.step) * knob.step + knob.min).toFixed(6)), knob.min, knob.max);
}
stage.addEventListener('pointerdown', (e) => {
  const g = e.target.closest?.('[data-knob]'), id = g?.dataset.id;
  if (e.button || !id || !drawn) return;
  e.stopImmediatePropagation(); // the picture itself stays where it is
  stage.setPointerCapture(e.pointerId);
  stage.classList.add('pulling');
  bobApi.send('canvas:hold', true);
  let next = null, last = null;
  const tell = () => {
    const v = next;
    next = null;
    const it = drawn?.view.items.get(id);
    if (it && v !== last) bobApi.send('canvas:value', { id: shown?.id, name: it.spec.knob.name, value: (last = v) });
  };
  const move = (m) => {
    const it = drawn?.view.items.get(id);
    if (!it) return;
    if (next === null) requestAnimationFrame(tell);
    next = valueAt(it, m);
  };
  move(e);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('lostpointercapture', () => {
    stage.removeEventListener('pointermove', move);
    stage.classList.remove('pulling');
    bobApi.send('canvas:hold', false);
    bobApi.send('canvas:value', { id: shown?.id, done: true });
  }, { once: true });
}, true);

// ------------------------------------------------------- what is that part? ---
const part = $('part');
let names = new Map(); // by the id of an item
const hidePart = () => (part.hidden = true);
function nameParts(list) {
  names = new Map((list || []).flatMap((p) => p.ids.map((id) => [id, p.name])));
  drawn?.view.items.forEach((it, id) => it.g.classList.toggle('ask', names.has(id)));
}
let downAt = null;
stage.addEventListener('pointerdown', (e) => (downAt = { x: e.clientX, y: e.clientY }));
stage.addEventListener('click', (e) => {
  if (e.target.closest('#part')) return;
  // The paper holds the pointer while a button is down, so the click is said to be on the paper.
  const id = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-id]')?.dataset.id, name = names.get(id);
  if (!name || (downAt && Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5)) return hidePart();
  const [what, deeper] = part.querySelectorAll('button'), r = stage.getBoundingClientRect();
  part.querySelector('b').textContent = name;
  part.dataset.name = name;
  what.textContent = 'What is this?';
  deeper.textContent = 'Go deeper on this';
  part.hidden = false;
  part.style.left = `${clamp(e.clientX - r.left + 10, 6, r.width - part.offsetWidth - 6)}px`;
  part.style.top = `${clamp(e.clientY - r.top + 10, 6, r.height - part.offsetHeight - 6)}px`;
  drawn?.view.light([id], calm());
});
part.addEventListener('click', (e) => {
  const how = e.target.closest('button')?.dataset.ask;
  if (!how) return;
  bobApi.send('canvas:ask', { id: shown?.id, how, name: part.dataset.name });
  hidePart();
});

// ------------------------------------------------------------ explanations ---
const motion = new Motion();
const player = new Player({
  root: $('talk'), calm: () => calm(),
  act: (name, i) => bobApi.send('canvas:play', { id: shown?.id, name, i }),
  light: (ids) => part.hidden && drawn?.view.light(ids, calm()),
  reach: (letter) => drawn?.view.reach(letter),
});
bobApi.on('canvas:talk', (s) => {
  if (!s || s.id !== shown?.id) return;
  const was = $('talk').hidden ? 0 : talk, ended = !!player.now?.end;
  $('talk').hidden = false;
  player.show(s);
  if (!s.end) board.classList.remove('worded');
  if (geo && Math.abs(talkHeight() - was) > 3 && !owned) fit();
  if (geo && !owned && !!s.end !== ended) s.end ? ending() : fit();
});
function ending() {
  const talkEl = $('talk'), el = talkEl.querySelector('.finale'), top = Math.max(BAR, room.top || 0);
  const words = headHeight() + talkEl.offsetHeight - el.clientHeight + el.firstElementChild.offsetHeight + 40;
  const { h, alone } = endOf({ h: geo.h, lack: el.scrollHeight - el.clientHeight, picture: stage.clientHeight, most: innerHeight - top - 12, words });
  board.classList.toggle('worded', alone);
  if (Math.abs(h - geo.h) > 4) put({ ...geo, h, y: clamp(geo.y, top, innerHeight - h - 12) });
}
addEventListener('keydown', (e) => shown && !$('talk').hidden && $('shelf').hidden && player.keys(e) && e.preventDefault());
/** Lights travel along the lines once the drawing stands there. */
function run(scene, { again = false } = {}) {
  motion.stop();
  if (!scene?.motion?.length || calm() || !drawn) return;
  motion.play(drawn.view, scene.motion, { loop: !!scene.loop, after: again ? 0 : scene.loop ? 900 : 1300 });
}

// ----------------------------------------------------------------- buttons ---
const DO = { move: () => run(shown?.scene, { again: true }), ways: () => ($('ways').hidden = !$('ways').hidden), in: () => setZoom(zoom.k * 1.35, undefined, true), out: () => setZoom(zoom.k / 1.35, undefined, true), fit: () => setZoom(1, undefined, true) };
board.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!e.target.closest('#ways, #save')) $('ways').hidden = true;
  if (!b || b.closest('#shelf, #talk, #part')) return;
  if (b.dataset.act && b.closest('#ways')) $('ways').hidden = true;
  if (b.dataset.act === 'shelf' && !$('shelf').hidden) return void ($('shelf').hidden = true);
  if (b.dataset.do) DO[b.dataset.do]();
  else if (b.dataset.act) bobApi.send('canvas:act', { name: b.dataset.act });
  else if (b.dataset.id) bobApi.send('canvas:act', { name: 'action', id: b.dataset.id });
});
bobApi.on('canvas:done', ({ name, ok }) => {
  const b = /^save|svg$/.test(name) ? $('save') : board.querySelector(`[data-act="${name}"]`), words = b.querySelector('span');
  clearTimeout(b.timer);
  b.classList.add(ok ? 'ok' : 'bad');
  if (words) words.textContent = ok ? 'Copied' : 'Sorry';
  b.timer = setTimeout(() => {
    b.classList.remove('ok', 'bad');
    if (words) words.textContent = 'Copy';
  }, 1500);
});

// ---------------------------------------------------------------- pictures ---
const urls = new WeakMap();
function picture({ svg, image }) {
  const img = new Image();
  img.draggable = false;
  const url = svg ? URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })) : /^data:image\/(?:png|webp|jpeg|gif)[;,]/.test(image) ? image : '';
  if (svg) urls.set(img, url);
  img.src = url;
  return img.decode().then(() => img);
}
const forget = (el) => {
  if (urls.has(el)) URL.revokeObjectURL(urls.get(el));
  el.remove();
};

/** Whole and undistorted, but without a hairline of paper where the sizes differ by a pixel. */
function sit(img) {
  const ratio = ((geo.w - EDGE * 2 - 2) / (geo.h - headHeight() - EDGE - 2 - footHeight()) || 1) / (size.w / size.h);
  img.style.objectFit = Math.abs(ratio - 1) < 0.02 ? 'cover' : 'contain';
}

/** Fades the new layer in over the old one. Under a painting that covers everything it is simply there: two half clear ones would let the board shine through. */
function cross(el, covered = false) {
  const old = [...layers.children];
  if (!covered) el.classList.add('in');
  layers.append(el);
  el.offsetWidth;
  el.classList.remove('in');
  setTimeout(() => old.forEach(forget), 460);
  old.forEach((o) => (o.style.opacity = 0));
}

/** A drawing brings its own paper, which goes on to the edge of the board. */
const paperOf = (colour) => stage.style.setProperty('--paper', /^#[0-9a-f]{6}$/i.test(colour || '') ? colour : '');

let turn = 0;
let drawn = null; // { id, view } the diagram that is there, so that it can move into its next shape
async function draw(spec) {
  const mine = ++turn;
  if (spec.scene) {
    size = paperFor(spec.scene, spec.growing, drawn?.id === spec.id ? size : null);
    paperOf(spec.scene.paper);
    if (drawn?.id !== spec.id || !drawn.view.svg.isConnected) {
      drawn = { id: spec.id, view: new SceneView() };
      if (layers.children.length) cross(drawn.view.svg);
      else layers.append(drawn.view.svg);
    }
    if (!painting) $('dry').style.opacity = 0;
    if (!spec.live) fit();
    drawn.view.show(spec.scene, { calm: calm(), live: spec.live, room: size, cues: spec.cues });
    nameParts(spec.parts);
    if (!spec.growing && !spec.live) run(spec.scene);
    return;
  }
  if (!spec.svg && !spec.image) return;
  drawn = null;
  paperOf('');
  const img = await picture(spec).catch(() => null);
  if (mine !== turn || !img) return;
  size = { w: img.naturalWidth || 960, h: img.naturalHeight || 600 };
  cross(img, covers);
  if (!painting) ($('dry').style.opacity = 0), (covers = false);
  fit();
}

function waitFor(w) {
  wait.hidden = !w;
  wait.classList.remove('over');
  stage.classList.toggle('waits', !!w);
  if (!w) return void wait.querySelector('img')?.remove();
  $('waiting').textContent = String(w.title || 'Working on it');
  wait.classList.toggle('sketch', !!w.preview);
  if (!w.preview) return void wait.querySelector('img')?.remove();
  picture(/^\s*<svg/.test(w.preview) ? { svg: w.preview } : { image: w.preview }).then((img) => {
    if (shown?.waiting !== w) return;
    const old = wait.querySelector('img');
    wait.insertBefore(img, $('waiting'));
    setTimeout(() => old?.remove(), 600);
  }, () => {});
}

bobApi.on('canvas:show', async (spec) => {
  const fresh = !shown || shown.id !== spec.id;
  const first = board.hidden || board.classList.contains('away');
  shown = spec;
  room = spec.room || {};
  if (!spec.live) hidePart(), motion.stop(), (tip.hidden = true);
  $('shelf').hidden = $('ways').hidden = true;
  $('talk').hidden = !spec.talks;
  if (!spec.talks) player.hide(), board.classList.remove('worded');
  board.querySelector('[data-do="move"]').hidden = !spec.scene?.motion?.length || !!spec.scene.loop || !!spec.growing;
  const { words, kind } = headOf(spec);
  $('name').textContent = words;
  $('name').classList.toggle('kind', kind);
  $('actions').replaceChildren(...(spec.actions || []).map((a) => Object.assign(document.createElement('button'), { textContent: a.label })));
  [...$('actions').children].forEach((b, i) => (b.dataset.id = spec.actions[i].id));
  $('actions').hidden = !spec.actions?.length && !spec.waiting?.size; // room for the buttons to come, so that nothing moves when they do
  for (const b of $('ways').children) b.hidden = !spec.hasSvg && b.dataset.act !== 'save';
  board.querySelector('[data-act="look"]').hidden = spec.kind !== 'diagram';
  if (fresh) {
    painting?.finish();
    layers.classList.remove('hush');
    setZoom(1);
    floor = { w: 0, h: 0 };
    // The one before must not stand under the new title, nor shine through while the new one is painted.
    if (spec.waiting) {
      [...layers.children].forEach(forget);
      drawn = null;
      $('dry').width = $('wet').width = 0;
      wait.querySelector('img')?.remove();
    }
    if (first) (owned = false), (grown = 1);
  }
  // A new picture has its shape from the first moment on.
  const sized = spec.waiting?.size && { w: spec.waiting.size[0], h: spec.waiting.size[1] };
  if (first) {
    layers.replaceChildren();
    drawn = null;
    if (spec.waiting) size = sized || { w: 960, h: 640 };
    else if (spec.scene) size = paperFor(spec.scene, spec.growing);
    board.classList.add('away', 'first');
    board.hidden = false;
    geo = null;
    fit({ still: true });
  }
  else if (fresh && sized) (size = sized), fit();
  if (spec.waiting) waitFor(spec.waiting);
  await draw(spec);
  if (shown !== spec) return;
  if (!spec.waiting) waitFor(null);
  if (first) {
    fit({ still: true });
    board.offsetWidth;
    board.classList.remove('away', 'held');
    setTimeout(() => board.classList.remove('first'), 450);
  }
});

// A question of Bob's has come up or has been answered, or the task list has opened, moved or closed.
bobApi.on('canvas:room', (r) => {
  const was = room;
  room = r;
  if (!shown || !geo || (was.top === r.top && was.left === r.left && was.right === r.right)) return;
  if (!owned) return fit();
  if (was.top === r.top) return; // where the user has put it, only a question moves it
  if (r.top) {
    home ||= geo;
    put({ ...geo, y: Math.max(home.y, r.top), h: Math.min(home.h, Math.max(240, innerHeight - r.top - 14)) });
  } else if (home) put(home);
  if (!r.top) home = null;
});

bobApi.on('canvas:close', () => {
  shown = null;
  turn++;
  painting?.finish();
  motion.stop();
  player.hide();
  board.classList.add('away', 'first');
  setTimeout(() => {
    if (shown) return;
    board.hidden = true;
    waitFor(null);
    $('shelf').hidden = $('ways').hidden = $('talk').hidden = part.hidden = true;
    [...layers.children].forEach(forget);
    drawn = null;
    tip.hidden = true;
    geo = null;
    bobApi.send('canvas:gone');
  }, 260);
});

bobApi.on('canvas:view', ({ how }) => {
  if (how === 'in' || how === 'out' || how === 'fit') return DO[how]();
  if (how === 'bigger' || how === 'smaller') {
    grown = clamp(grown * (how === 'bigger' ? 1.28 : 1 / 1.28), 0.45, 1.7);
    return fit();
  }
  if (how === 'usual') return (grown = 1), fit();
  owned = false;
  shown = { ...shown, place: how };
  fit();
});

// --------------------------------------------------------- stroke by stroke ---
let painting = null, covers = false; // covers: the strokes lie on a base, so nothing shines through them

/** Paints strokes on top of the hidden picture, then lets the picture appear. */
function paint(m) {
  painting?.finish();
  const dry = $('dry'), wet = $('wet');
  dry.style.opacity = wet.style.opacity = 1;
  layers.style.transition = '';
  layers.classList.add('hush');
  covers = !!m.base;
  painting = paintStrokes({ dry, wet }, { w: stage.clientWidth, h: stage.clientHeight }, m, () => {
    painting = null;
    layers.style.transition = covers ? 'none' : '';
    layers.classList.remove('hush');
    if (layers.children.length) (dry.style.opacity = 0), (covers = false); // the picture takes over
    bobApi.send('canvas:made', { job: m.job });
  });
}
bobApi.on('canvas:strokes', (m) => {
  if (shown?.id !== m.id) return bobApi.send('canvas:made', { job: m.job });
  // A smaller copy of the same picture is no reason for the panel to shrink.
  if (!layers.children.length && geo && !alike(size, { w: m.width, h: m.height })) {
    size = { w: m.width, h: m.height };
    fit({ still: true });
  }
  // The first soft colours come up through the waiting, never through white.
  if (m.base && !wait.hidden) wait.classList.add('over');
  else waitFor(null);
  paint({ ...m, ms: clamp(Number(m.ms) || 2500, 200, 20000) });
});

// ----------------------------------------------------------------- exports ---
bobApi.on('canvas:export', async ({ job, svg, image, scale }) => {
  try {
    const img = await picture({ svg, image });
    const k = svg ? scale : 1;
    const c = new OffscreenCanvas(Math.max(1, Math.round(img.naturalWidth * k)), Math.max(1, Math.round(img.naturalHeight * k)));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    forget(img);
    const blob = await c.convertToBlob({ type: 'image/png' });
    bobApi.send('canvas:made', { job, data: new Uint8Array(await blob.arrayBuffer()) });
  } catch (e) {
    bobApi.send('canvas:made', { job, error: `the picture could not be made: ${e.message}` });
  }
});

bobApi.on('canvas:shelf', (all) => openShelf($('shelf'), all, (name, id) => bobApi.send('canvas:shelf', { name, id })));
bobApi.on('canvas:look', ({ dark }) => document.body.classList.toggle('dark', dark));
bobApi.on('settings', (s) => applyTheme(s.accent, s.look));
addEventListener('resize', () => shown && !board.hidden && fit({ still: true }));
bobApi.send('canvas:ready');
