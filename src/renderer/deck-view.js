// Everything he is doing, on one sheet of glass: the large job in the middle as a living line of stages, the questions
// above it and the other jobs below, each tied to the moment on the line at which it began; what waits, in an order that
// can be dragged; and in front whatever needs a yes. main/parts/deck.js opens it and tells it how things stand. Where there
// is too little room for all this, on a small screen or with very large words, the same things stand below one another.
import { applyTheme } from './themes.js';
import { calm, ease, onEase } from './ease.js';
import { el, hide, inkOf, key, keys, put, set, sign } from './deck-kit.js';
import { Spring, cents, handovers, isOver, joined, laySheet, needsYou, placeOnLine, sheetEdge, took } from './deck-logic.js';
import { mover, river } from './deck-river.js';
import { MOVE, POP, TIME, flow as glides, swapText, vanish } from './motion.js';
import { thing } from './deck-things.js';
import { startTips } from './tooltips.js';

const api = window.bobApi, $ = (id) => document.getElementById(id), body = document.body, send = (name, data) => api.send(`deck:${name}`, data);
const NS = 'http://www.w3.org/2000/svg', FEW = 10; // so many things besides the large job are shown
const K = () => ease().text * (ease().typeface === 'easy' ? 1.06 : 1);
let state = null, all = null, shown = false, flow = false, focus = '', shots = new Map(), clock = null, accent = '#FFB020', dragging = null, saidAt = null, since = 0;
const tiles = new Map(), ties = new Map(), rows = new Map(); // by id: { thing, x, y, s, o }, lines, and those that wait

// --- the large one -----------------------------------------------------------------------------------------
let line = river({ size: 92 });
$('main').append(line.el);
line.stop(); // until it opens
const view = el('img', { alt: '', draggable: 'false' }), place = el('span', { class: 'tg-place' }), blank = el('div', { class: 'tg-blank', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), spot = el('i', { class: 'tg-spot', 'aria-hidden': 'true' });
$('hero').append(el('div', { class: 'tg-view' }, blank, view, spot, place));
const isPicture = (src) => typeof src === 'string' && /^data:image\/(?:jpeg|png);base64,/.test(src);

const does = {
  act: (id, action, value) => send('thread', { id, action, value }),
  job: (what, data) => send('do', { what, data }),
  answer: (id, yes, ask) => send('answer', { id, yes, ask }),
  pick: (id) => {
    focus = id;
    send('look', id);
    lay();
    tiles.get(id)?.thing.el.querySelector('.tg-head')?.focus({ preventScroll: true });
  },
  changed: (id) => (tiles.get(id) && (tiles.get(id).of = ''), lay()),
};

let mainKeys = '';
function drawMain() {
  const { main: t, stages, open } = all;
  hide($('main'), !t);
  hide($('none'), !!t || all.questions.length + all.beside.length + all.waits.length > 0);
  if (!$('none').hidden && !$('none').children.length) $('none').append(el('h2', {}, 'Nothing is going on'), el('p', {}, 'Ask me for something below. Several things at once are fine: I do them side by side.'));
  swapText($('name'), t ? t.title : 'Everything I’m doing');
  if (!t) {
    $('hero').hidden = true;
    $('keys').replaceChildren();
    mainKeys = '';
    return;
  }
  line.show(t, stages, { open });
  const { job: j } = t, can = j?.can || {}, of = JSON.stringify([t.id, t.state, t.paused, can, t.actions]);
  if (of !== mainKeys) {
    mainKeys = of;
    const at = $('keys').contains(document.activeElement);
    keys($('keys'), [
      can.pause && key(t.paused ? 'next' : 'pause', t.paused ? 'Go on' : 'Pause', () => does.job(t.paused ? 'resume' : 'pause', t.id)),
      can.move && key('window', 'Finish it behind my windows', () => does.job('move', t.id)),
      can.show && key('open', 'Show the window', () => does.job('show', t.id)),
      isOver(t) && t.actions?.includes('open') && key('open', 'Open the result', () => does.act(t.id, 'open')),
      !isOver(t) && key('close', 'Stop', () => (t.actions?.includes('stop') ? does.act(t.id, 'stop') : does.job('drop', t.id)), { kind: 'stops', label: `Stop “${t.title}”` }),
    ].filter(Boolean).map((b, i) => (b.dataset.what ||= `${b.className}${i}`, b)), document.querySelector('.top'));
    if (at && !$('keys').contains(document.activeElement)) $('keys').firstElementChild?.focus();
  }
  const shot = shots.get(t.id), seen = !!j && !isOver(t) && (isPicture(shot) || !!j.place);
  hide($('hero'), !seen);
  if (!seen) return view.removeAttribute('src');
  hide(view, !isPicture(shot));
  if (!view.hidden && view.src !== shot) view.src = shot;
  hide(spot, view.hidden || !j.spot);
  if (!spot.hidden) spot.style.translate = `${(j.spot.x * 100).toFixed(1)}cqw ${(j.spot.y * 100).toFixed(1)}cqh`;
  if (place.told !== j.place) (place.told = j.place), place.replaceChildren(sign('window'), el('span', {}, j.place || 'On your screen'));
}
/** One line that says how it stands with all of it. */
function sums(still = true) {
  const { main: t, beside, questions, waits } = all, n = (list) => list.filter((x) => !isOver(x)).length;
  const head = !t ? '' : isOver(t) ? `${{ failed: 'Didn’t work, after', stopped: 'Stopped after' }[t.state] || 'Done in'} ${took(t)}` : t.paused ? 'Paused' : needsYou(t) ? 'Needs your answer' : `${took(t, Date.now())} so far`;
  const spent = cents([t, ...questions, ...beside].reduce((sum, x) => sum + (x?.cost || 0), 0));
  swapText($('sum'), [head, count(n(beside), t ? 'more job' : 'job'), count(n(questions), 'question'), waits.length && `${waits.length} waiting`, spent && `${spent.charAt(0).toLowerCase()}${spent.slice(1)} spent`].filter(Boolean).join(' · ') || 'Nothing is going on', { still }); // the clock only counts on
}

// --- the others -----------------------------------------------------------------------------------------------
/** In front stands the first that needs a yes. The large one has its question there as well. */
function draw() {
  if (!state) return;
  all = joined({ ...state, since });
  const { main, questions, beside, waits, needs } = all, first = needs[0] || null;
  drawMain();
  // Those that are long over make room for the rest.
  const some = [...questions, ...beside], few = some.length > FEW ? some.filter((t) => !isOver(t)).concat(some.filter(isOver).sort((a, b) => b.ended - a.ended)).slice(0, FEW) : some;
  const list = [...(first && first === main ? [main] : []), ...some.filter((t) => few.includes(t))], here = new Set(list.map((t) => t.id));
  for (const [id, one] of tiles) if (!here.has(id)) leave(id, one);
  for (const t of list) {
    let one = tiles.get(t.id);
    if (!one || one.gone) {
      one?.thing.el.remove();
      const soft = tiles.size % 6; // each a little later than the one before, by a softer spring and not by a clock
      one = { thing: thing(t, does), x: new Spring(0, { stiff: 190 - soft * 14, damp: 0.8 }), y: new Spring(0, { stiff: 190 - soft * 14, damp: 0.8 }), s: new Spring(0.7, { stiff: 220, damp: 0.76, near: 0.003 }), o: new Spring(0, { stiff: 200 - soft * 14, damp: 1, near: 0.01 }), hs: new Spring(0, { stiff: 210, damp: 1 }), tx: new Spring(0, { stiff: 170, damp: 1 }), of: '', fresh: true };
      tiles.set(t.id, one);
      $('things').append(one.thing.el);
      moves.add(one.x, one.y, one.s, one.o, one.hs, one.tx);
    }
    one.t = t;
    one.thing.show(t, shots.get(t.id));
    one.thing.el.classList.toggle('front', t === first);
  }
  // Read in the order in which it all came, however it lies.
  let after = null;
  for (const t of [...(first ? [first] : []), ...list.filter((x) => x !== first)]) {
    const node = tiles.get(t.id).thing.el;
    if (node !== (after ? after.nextElementSibling : $('things').firstElementChild) && !node.contains(document.activeElement)) after ? after.after(node) : $('things').prepend(node);
    after = node;
  }
  drawWaits(waits);
  sums(false);
  drawTools();
  lay();
  tick();
}
const count = (n, one, many = `${one}s`) => n > 0 && `${n} ${n === 1 ? one : many}`;
function leave(id, one) {
  if (one.gone) return;
  one.gone = true;
  one.thing.stop();
  one.thing.el.inert = true;
  one.o.to = 0;
  one.s.to = 0.85;
  if (flow || !shown) drop(id, one);
}
function drop(id, one) {
  one.thing.el.remove();
  moves.drop(one.x, one.y, one.s, one.o, one.hs, one.tx);
  if (tiles.get(id) === one) tiles.delete(id);
}

let toolsOf = '';
function drawTools() {
  const can = [...(all.beside || []), ...all.waits].filter((t) => t.job?.can?.pause && !isOver(t)), held = can.length > 0 && can.every((t) => t.paused), of = `${can.length > 1}|${held}`;
  if (of === toolsOf) return;
  toolsOf = of;
  $('tools').replaceChildren(...[can.length > 1 && key(held ? 'next' : 'pause', held ? 'Go on with all' : 'Pause the others', () => does.job('pauseAll', !held)), key('close', 'Close', () => send('close'), { bare: true, label: 'Close. All of it goes on' })].filter(Boolean));
}

// --- what waits, in the order in which it will be done --------------------------------------------------------------
function drawWaits(waits) {
  if (waits.length || $('next').hidden) hide($('next'), !waits.length);
  else vanish($('next'), () => hide($('next'), true), { y: 0 });
  if (dragging) return; // it stays under the hand; what is new comes in when it is let go
  if (waits.map((t) => t.id).join() === order().join()) return fillWaits(waits);
  glides($('waits'), () => fillWaits(waits), { within: $('field') });
}
function fillWaits(waits) {
  const ids = new Set(waits.map((t) => t.id)), titles = new Map([...(state.threads || []), ...(state.jobs || [])].map((t) => [t.id, t.title]));
  for (const [id, r] of rows) if (!ids.has(id)) r.el.remove(), rows.delete(id);
  waits.forEach((t, i) => {
    let r = rows.get(t.id);
    if (!r) {
      const name = el('b'), note = el('span'), grip = el('i', { class: 'grip', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'));
      const row = el('button', { type: 'button', class: 'row' }, el('i', { class: 'dot' }), el('span', { class: 'tg-says' }, name, note), grip);
      const stop = key('close', 'Stop', () => (t.actions?.includes('stop') ? does.act(t.id, 'stop') : does.job('drop', t.id)), { bare: true, label: `Drop “${t.title}”` });
      r = { el: el('li', { 'data-id': t.id, style: `--hue: ${inkOf(t.id)}` }, row, stop), name, note, row };
      row.addEventListener('pointerdown', (e) => grab(e, t.id));
      row.addEventListener('keydown', (e) => {
        if (!e.altKey || !['ArrowUp', 'ArrowDown'].includes(e.key)) return;
        e.preventDefault();
        shift(t.id, e.key === 'ArrowUp' ? -1 : 1);
      });
      rows.set(t.id, r);
    }
    const before = (t.job?.after || []).map((id) => titles.get(id)).filter(Boolean);
    r.free = !!t.job?.can?.first;
    swapText(r.name, t.title);
    swapText(r.note, before.length ? `After “${before[0]}”` : t.note || 'Waits for a turn');
    r.row.classList.toggle('free', r.free);
    set(r.row, 'aria-label', `${t.title}. ${r.note.textContent}. ${i + 1} of ${waits.length}${r.free ? '. Alt and the arrow keys move it' : ''}`);
    if ($('waits').children[i] !== r.el) $('waits').insertBefore(r.el, $('waits').children[i] || null);
  });
}
const order = () => [...$('waits').children].map((li) => li.dataset.id);
function shift(id, by) {
  const list = [...$('waits').children], i = list.findIndex((li) => li.dataset.id === id), to = i + by;
  if (!list[to] || !rows.get(id)?.free) return;
  slide(() => (by < 0 ? list[to].before(list[i]) : list[to].after(list[i])));
  rows.get(id).row.focus();
  put($('said'), `${rows.get(id).name.textContent}: place ${to + 1} of ${list.length}`);
  send('order', order());
}
/** Whatever changes places slides there. */
function slide(change, but = null) {
  const was = new Map([...$('waits').children].map((li) => [li, li.offsetTop]));
  change();
  if (calm()) return;
  for (const [li, y] of was) if (li !== but && li.offsetTop !== y) li.animate([{ transform: `translateY(${y - li.offsetTop}px)` }, { transform: 'none' }], { duration: MOVE.time, easing: MOVE.curve });
}
function grab(e, id) {
  const r = rows.get(id);
  if (!r?.free || e.button) return;
  const from = e.clientY, home = r.el.offsetTop, was = order().join();
  let base = home;
  const move = (m) => {
    const by = m.clientY - from;
    if (!dragging && Math.abs(by) < 5) return;
    if (!dragging) (dragging = id), r.el.classList.add('held'), r.row.setPointerCapture?.(e.pointerId);
    const list = [...$('waits').children], i = list.indexOf(r.el), at = home + by, next = list[i + 1], last = list[i - 1];
    // The others go past it: moved about the page itself, it would slip out of the hand.
    if (next && at > next.offsetTop - next.offsetHeight / 2) slide(() => r.el.before(next), r.el);
    else if (last && at < last.offsetTop + last.offsetHeight / 2) slide(() => r.el.after(last), r.el);
    base = r.el.offsetTop;
    r.el.style.transform = `translateY(${at - base}px) scale(1.02)`;
  };
  const done = () => {
    r.row.removeEventListener('pointermove', move);
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) r.row.removeEventListener(n, done);
    if (!dragging) return;
    dragging = null;
    const left = r.el.style.transform;
    r.el.style.transform = '';
    r.el.classList.remove('held');
    if (!calm()) r.el.animate([{ transform: left }, { transform: 'none' }], { duration: POP.time, easing: POP.curve });
    if (order().join() !== was) send('order', order());
    draw();
  };
  r.row.addEventListener('pointermove', move);
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) r.row.addEventListener(n, done);
}

// --- where it stands ---------------------------------------------------------------------------------------------------
const moves = mover(paint);
const fieldAt = { y: 0, x: 0, down: 0, next: null, hero: null }, heroAt = { x: moves.add(new Spring(0, { stiff: 150, damp: 0.86 })), y: moves.add(new Spring(0, { stiff: 150, damp: 0.86 })), w: 0 };
const lineAt = { x: moves.add(new Spring(0, { stiff: 170, damp: 1 })), y: moves.add(new Spring(0, { stiff: 170, damp: 1 })), w: 0 }, nextAt = { x: moves.add(new Spring(0, { stiff: 170, damp: 1 })), y: moves.add(new Spring(0, { stiff: 170, damp: 1 })), seen: false };
function lay() {
  if (!all || !shown) return;
  const k = K(), w = $('field').clientWidth, wide = 256 * k;
  const main = all.main, first = all.needs[0], list = [...tiles.values()].filter((o) => !o.gone);
  const nextW = 262 * k;
  body.classList.remove('flow');
  $('next').style.width = `${nextW}px`;
  $('main').style.width = `${w - sheetEdge(w) * 2}px`; // its words need their width before anybody asks how high they are
  const tall = (one, width) => {
    const node = one.thing.el, of = `${width}|${body.classList.contains('tight')}|${one.t.state}|${one.t.text}|${one.t.note ? 1 : 0}|${one.thing.whole()}|${one.thing.busy()}|${node.querySelector('.tg-view').hidden}|${one.t.paused}|${k}`;
    if (one.of !== of) {
      const slim = node.classList.contains('slim');
      node.style.transition = 'none';
      node.style.height = one.high = '';
      node.classList.remove('slim');
      node.style.width = `${width}px`;
      one.h = node.offsetHeight;
      one.of = of;
      // Unfolded, or with its box open, it lies over what is below it: nothing else moves for that.
      one.more = one.thing.whole() || one.thing.busy();
      if (!one.more || !one.rest) one.rest = one.more ? Math.min(one.h, 170 * k) : one.h;
      if (slim) node.classList.add('slim'), (node.style.width = `${54 * k}px`), void node.offsetWidth;
      node.style.transition = '';
    }
    return one.rest;
  };
  const need = first && tiles.get(first.id), early = (a, b) => (a.t === main) - (b.t === main) || a.t.started - b.t.started, upper = list.filter((o) => o === need || o.t.kind === 'answer').sort(early), jobs = list.filter((o) => o !== need && o.t.kind === 'job' && o.t !== main).sort(early);
  const bobAt = all.stages.find((s) => s.state === 'now' || s.state === 'ask')?.x ?? all.stages.at(-1)?.x ?? 0.5, x = (o) => o.t === main ? bobAt : placeOnLine(all.stages, o.t.started, state.now || Date.now()), hero = !$('hero').hidden, heroW = 330 * k;
  const picked = (o) => o.t.id === focus || o.thing.whole() || o.thing.busy() || o.thing.el.contains(document.activeElement);
  // With little height the pictures of the smaller jobs go first; without room for that either, all of it stands one below the other.
  let at = null;
  for (const tight of [false, true]) {
    body.classList.toggle('tight', tight);
    const hw = heroW * (tight ? 0.76 : 1);
    at = laySheet({
      w, h: $('field').clientHeight, k, line: main ? $('main').offsetHeight : 0, n: Math.max(1, all.stages.length + (all.open ? 1 : 0)),
      upper: upper.map((o) => (o === need ? { x: x(o), w: 380 * k, h: tall(o, 380 * k), keep: true } : { x: x(o), h: tall(o, wide), over: isOver(o.t), keep: picked(o) })),
      lower: [...jobs.map((o) => ({ x: x(o), h: tall(o, wide), over: isOver(o.t), keep: picked(o) })), ...(hero ? [{ x: bobAt, w: hw, h: (hw * 9.4) / 16, keep: true }] : [])],
      waits: $('next').hidden ? null : { w: nextW, h: $('next').offsetHeight },
    });
    if (at) break;
  }
  if (!at) return stand();
  if (flow) for (const o of list) o.fresh = true;
  flow = false;
  const put_ = (o, p, s = 1) => {
    const node = o.thing.el;
    node.classList.toggle('slim', !!p.slim);
    node.style.width = `${p.w}px`;
    if (o.fresh) {
      // It leaves the bar, which stands above in the middle, for its place.
      o.fresh = false;
      const b = opened ? { x: Math.max(0, Math.min(w, p.to ?? w / 2)) - p.w / 2, y: fieldAt.y - 40 } : { x: w / 2 - p.w / 2, y: -90 };
      o.x.jump(b.x), o.y.jump(b.y), o.hs.jump(p.slim ? 54 * k : o.h), o.tx.jump(p.to ?? 0);
    }
    node.classList.toggle('over', !!o.more);
    o.x.to = p.x, o.y.to = o.more ? Math.max(0, Math.min(p.y, $('field').clientHeight - o.h - 4)) : p.y, o.s.to = s, o.o.to = 1, (o.tie ?? null) === null && o.tx.jump(p.to ?? 0), o.tie = p.to, o.tx.to = p.to ?? 0, o.w = p.w, o.tall = p.slim ? 54 * k : o.h, o.hs.to = o.tall;
  };
  upper.forEach((o, i) => (put_(o, at.upper[i]), (o.up = true)));
  jobs.forEach((o, i) => (put_(o, at.lower[i]), (o.up = false)));
  // The line and what waits go to their new place like the rest. What belongs to the line, the threads too, goes with it.
  const to = (one, p, jump) => ((one.x.to = p.x), (one.y.to = p.y), jump && (one.x.jump(p.x), one.y.jump(p.y)));
  if (main) $('main').style.width = `${at.line.w}px`, to(lineAt, at.line, !opened || !lineAt.seen), line.measure();
  lineAt.seen = !!main;
  if (at.waits) (at.waits.w && ($('next').style.width = `${at.waits.w}px`)), to(nextAt, at.waits, !opened || !nextAt.seen);
  nextAt.seen = !!at.waits;
  Object.assign(fieldAt, { down: line.el.offsetTop + 46, next: at.waits, hero });
  if (hero) {
    const p = at.lower.at(-1);
    $('hero').style.width = `${(heroAt.w = p.w)}px`;
    if (!opened || !heroAt.seen) heroAt.x.jump(p.x), heroAt.y.jump(p.y + 26);
    heroAt.x.to = p.x, heroAt.y.to = p.y;
  }
  heroAt.seen = hero;
  opened = true;
  body.classList.add('laid');
  moves.go();
}
let opened = false;
/** One below the other, for a small screen or very large words. */
function stand() {
  flow = true;
  body.classList.remove('tight');
  body.classList.add('flow', 'laid');
  for (const node of [$('main'), $('hero'), $('next')]) node.style.transform = node.style.width = '';
  for (const [id, o] of [...tiles]) {
    if (o.gone) { drop(id, o); continue; }
    o.thing.el.classList.remove('slim');
    o.of = '';
    for (const p of ['transform', 'width', 'height', 'opacity']) o.thing.el.style[p] = '';
  }
  for (const t of ties.values()) t.remove();
  ties.clear();
  line.measure();
  opened = true;
}

/** The lines and all that moves, once for every picture for as long as something does. */
function paint() {
  if (flow) return;
  const used = new Set(), k = K(), Y = (fieldAt.y = lineAt.y.at + fieldAt.down);
  fieldAt.x = lineAt.x.at;
  if (lineAt.seen) $('main').style.transform = `translate3d(${lineAt.x.at.toFixed(2)}px, ${lineAt.y.at.toFixed(2)}px, 0)`;
  if (nextAt.seen) $('next').style.transform = `translate3d(${nextAt.x.at.toFixed(2)}px, ${nextAt.y.at.toFixed(2)}px, 0)`;
  const tie = (name, d, ink, kind = '', seen = 1) => {
    used.add(name);
    let p = ties.get(name);
    if (!p) {
      p = document.createElementNS(NS, 'path');
      ties.set(name, p);
      $('ties').append(p);
    }
    if (p.d !== d) p.setAttribute('d', (p.d = d));
    set(p, 'class', kind);
    if (p.ink !== ink) p.style.color = p.ink = ink;
    if (p.seen !== seen) (p.seen = seen), p.style.opacity = seen === 1 ? '' : (seen * 0.7).toFixed(2); // it goes with what hangs on it
  };
  for (const [id, o] of [...tiles]) {
    const { x, y, s, o: seen } = o;
    if (o.gone && seen.at === 0) { drop(id, o); continue; }
    o.thing.el.style.transform = `translate3d(${x.at.toFixed(2)}px, ${y.at.toFixed(2)}px, 0)${s.at === 1 ? '' : ` scale(${s.at.toFixed(4)})`}`;
    // Its foot stays at its lower edge while it grows, and at rest it is as high as what is in it.
    const high = o.hs.at === o.hs.to ? '' : `${o.hs.at.toFixed(1)}px`;
    if (o.high !== high) o.thing.el.style.height = o.high = high;
    if (o.drawn !== seen.at) o.thing.el.style.opacity = String((o.drawn = seen.at));
    if (o.tie === null || o.tie === undefined || !all?.main) continue;
    const cx = x.at + o.w / 2, cy = o.up ? y.at + o.hs.at : y.at, over = isOver(o.t), kind = over ? 'over' : '', m = (cy + Y) / 2;
    tie(id, `M${cx.toFixed(1)},${cy.toFixed(1)}C${cx.toFixed(1)},${m.toFixed(1)} ${o.tx.at.toFixed(1)},${m.toFixed(1)} ${o.tx.at.toFixed(1)},${(o.up ? Y - 4 : Y + 4).toFixed(1)}`, inkOf(id), kind, o.gone ? seen.at : 1);
    tie(`${id}.`, `M${o.tx.at.toFixed(1)},${Y}h0.01`, inkOf(id), 'knot', o.gone ? seen.at : 1);
  }
  if (fieldAt.hero && all?.main) {
    const hx = heroAt.x.at + heroAt.w / 2, hy = heroAt.y.at, bx = fieldAt.x + line.spot().x, m = (Y + 46 * k + hy) / 2 + 10;
    $('hero').style.transform = `translate3d(${heroAt.x.at.toFixed(2)}px, ${hy.toFixed(2)}px, 0)`;
    tie('hero', `M${bx.toFixed(1)},${(Y + 34).toFixed(1)}C${bx.toFixed(1)},${m.toFixed(1)} ${hx.toFixed(1)},${m.toFixed(1)} ${hx.toFixed(1)},${hy.toFixed(1)}`, 'var(--tint)', 'lead');
  }
  // Where one hands something to another. The way there goes below whatever lies between the two.
  const low = [...tiles.values()].filter((o) => !o.gone && !o.up);
  for (const { from, to } of handovers(state?.jobs || [])) {
    const a = tiles.get(from), r = rows.get(to), b = tiles.get(to);
    if (!a || a.gone) continue;
    const end = r && fieldAt.next ? { x: nextAt.x.at + 3, y: nextAt.y.at + r.el.offsetTop + $('waits').offsetTop + r.el.offsetHeight / 2 } : b && !b.gone && b.up === a.up ? { x: b.x.at - 3, y: b.y.at + 28 * k } : null;
    if (!end) continue;
    const x0 = a.x.at + a.w, y0 = a.y.at + Math.min(28 * k, a.tall / 2), gap = end.x - x0, n = (v) => v.toFixed(1), tip = 'm-6,-4l6,4l-6,4';
    const between = [...low.filter((o) => o !== a && o !== b && o.x.at > a.x.at && o.x.at < end.x).map((o) => o.y.at + o.tall), ...(fieldAt.hero && heroAt.x.at > a.x.at ? [heroAt.y.at + (heroAt.w * 9.4) / 16] : [])];
    if (!between.length || gap < 60) {
      const d = Math.max(10, gap / 2);
      tie(`${from}>${to}`, `M${n(x0)},${n(y0)}C${n(x0 + d)},${n(y0)} ${n(end.x - d)},${n(end.y)} ${n(end.x)},${n(end.y)}${tip}`, inkOf(from), 'hands');
    } else {
      const sx = a.x.at + a.w / 2, sy = a.y.at + a.tall, base = Math.min(Math.max(sy, ...between) + 15, $('field').clientHeight + 4), up = end.x - 18, q = 11;
      tie(`${from}>${to}`, `M${n(sx)},${n(sy)}V${n(base - q)}Q${n(sx)},${n(base)} ${n(sx + q)},${n(base)}H${n(up - q)}Q${n(up)},${n(base)} ${n(up)},${n(base - q)}V${n(end.y + q)}Q${n(up)},${n(end.y)} ${n(up + q)},${n(end.y)}H${n(end.x)}${tip}`, inkOf(from), 'hands');
    }
  }
  for (const [name, p] of ties) if (!used.has(name)) p.remove(), ties.delete(name);
}

// --- the clock, only while there is something to count ------------------------------------------------------------------
function tick() {
  const on = shown && !!all?.main && !isOver(all.main) && !all.main.paused;
  if (on && !clock) clock = setInterval(sums, 1000);
  else if (!on && clock) clock = clearInterval(clock) || null;
}

// --- what is told, and what is pressed ---------------------------------------------------------------------------------------
const say = (text) => {
  clearTimeout(saidAt);
  body.classList.add('says');
  put($('said'), text);
  saidAt = setTimeout(() => body.classList.remove('says'), 5000);
};
api.on('settings', (s) => {
  if (!s) return;
  accent = s.accent || accent;
  applyTheme(accent, s.look);
  line.bob.accent = accent;
  for (const o of tiles.values()) o.thing.paint();
});
api.on('deck:show', ({ focus: id, state: now }) => {
  focus = id || '';
  state = now;
  since = Date.now();
  clearTimeout(clearing);
  clear(); // what the last time has left
  shown = true;
  opened = false;
  body.classList.add('shown');
  draw();
  const to = id && tiles.get(id)?.thing.el.querySelector('.tg-head');
  (to || $('name')).focus({ preventScroll: true });
});
api.on('deck:state', (now) => {
  state = now;
  if (shown) draw();
});
api.on('deck:shot', ({ id, src } = {}) => {
  if (src) shots.set(id, src);
  else shots.delete(id);
  if (!shown || !all) return;
  if (id === all.main?.id) drawMain();
  const one = tiles.get(id);
  if (one) one.thing.show(one.t, src), lay();
});
api.on('deck:focus', (id) => id && does.pick(id));
api.on('deck:said', (d) => d?.text && say(d.text));
api.on('deck:hide', () => {
  shown = false;
  body.classList.remove('shown', 'says');
  tick();
  moves.stop();
  line.stop();
  shots.clear();
  all = state = null;
  for (const o of tiles.values()) o.thing.stop();
  // All of it fades as one piece, and is taken away once nobody sees it.
  clearTimeout(clearing);
  if (calm()) clear();
  else clearing = setTimeout(clear, TIME.quick + 20);
});
let clearing = 0;
function clear() {
  if (shown) return;
  for (const [id, o] of [...tiles]) drop(id, o);
  for (const p of ties.values()) p.remove();
  ties.clear();
}
$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const words = $('wish').value.trim();
  if (!words) return;
  $('wish').value = '';
  does.job('start', { text: words });
  say('On it.');
});
$('ask').append(key('up', 'Send', () => $('ask').requestSubmit(), { bare: true, kind: 'main', label: 'Get it done' }));
addEventListener('pointerdown', (e) => {
  send('keys', { box: !!e.target.closest?.('input') });
  if (e.target === body) send('close'); // beside the sheet
});
addEventListener('keydown', (e) => {
  // One press closes all of it, whatever is unfolded: two in a row mean "stop everything" to him.
  if (e.key === 'Escape') return void (e.preventDefault(), send('close'));
  const head = e.target.closest?.('.tg-head'), way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!head || !way || e.altKey) return;
  const heads = [...document.querySelectorAll('.tg:not([inert]) .tg-head')], to = heads[heads.indexOf(head) + way];
  if (to) e.preventDefault(), to.focus();
});
$('things').addEventListener('focusin', (e) => {
  const one = tiles.get(e.target.closest('.tg')?.dataset.id);
  if (one?.thing.el.classList.contains('slim')) lay();
});
let sizing = 0;
addEventListener('resize', () => {
  cancelAnimationFrame(sizing);
  sizing = requestAnimationFrame(() => (tiles.forEach((o) => (o.of = '')), lay()));
});
onEase(() => (tiles.forEach((o) => (o.of = '')), lay()));
startTips();
window.deckLook = () => ({ running: moves.running() || line.running(), clock: !!clock, flow, tiles: [...tiles.values()].map((o) => ({ id: o.t.id, x: o.x.at, y: o.y.at })) });
document.fonts.ready.then(() => send('ready'));
