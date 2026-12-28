// Bob on the desktop. The main process says where he is and what he is to do (src/main/play), and this page moves him there:
// with weight, at the full rate of the screen, and with nothing running once he is still. What is done to him with the mouse
// happens here as well, at once, and is told afterwards.
import { Bob } from './bob.js';
import { applyTheme } from './themes.js';
import { ease, onEase, lasts } from './ease.js';
import { flight, seated, performancePath, route, Toss } from './play-flight.js';

const api = window.bobApi, $ = (id) => document.getElementById(id);
const world = $('world'), seat = $('seat'), canvas = $('bob'), shadow = $('shadow'), bubble = $('bubble');
// Exactly the face, glass, expressions and tools in the bar. Only its position and short, self-clearing landing effects are
// animated by this page.
const bob = new Bob(canvas, { size: 100, body: 0.6 });
bob.stop();

// "Less motion" chosen in Bob keeps him perfectly still. Windows without animations only makes him calmer: the main process
// sends smaller moves then (scene.calm).
const still = () => ease().motion === 'less' || !!scene?.less;
let scene = null, pose = null, frame = 0, feeling = '', finish = 0, nap = 0, frozen = false, playing = null, eyes = null;
let goal = null; // where he sits, or will when he has got there
let drag = null, toss = null, strokes = [], petted = 0, said = 0, hushing = 0, box = { w: 0, h: 0 };

function rest() {
  // Never stop on a half blink, a squashed landing or the last spark of a smile.
  if (bob.moving() || bob.lively()) nap = setTimeout(rest, 180);
  else bob.stop();
}

// --- what a landing throws up -------------------------------------------------------------------------------------------
/** Three pairs of short, tapered rays at the contact point, only after a deliberate trick. */
function landing() {
  if (still() || scene?.calm || !scene || scene.floating) return;
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const ray = document.createElement('i');
    ray.className = 'play-ray';
    ray.style.background = i === 1 ? '#fff' : scene.accent;
    const transform = (k) => 'translate(' + (side * (24 + (18 + i * 8) * k)) + 'px,' +
      (-3 - (31 - i * 13) * k) + 'px) rotate(' + (side * (32 + i * 21)) + 'deg) scaleY(' + (1 - .75 * k) + ')';
    seat.append(ray);
    const spark = ray.animate([{ transform:transform(0), opacity:0 },{ opacity:1, offset:.16 },{ transform:transform(1), opacity:0 }],
      { duration:370 + i * 35, easing:'cubic-bezier(.18,.6,.35,1)' });
    spark.onfinish = spark.oncancel = () => ray.remove();
  }
}
/** Dust stays where he came down, while he is on his way again. @param hard 0 to 1 */
function dust(x, y, hard, way = 0) {
  if (still() || world.querySelectorAll('.play-dust').length > 24) return;
  const n = hard > 0.7 ? 7 : hard > 0.35 ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const side = way || (i % 2 ? 1 : -1), size = (9 + Math.random() * 9) * (0.7 + hard * 0.6), far = (22 + Math.random() * 34) * (0.5 + hard), puff = document.createElement('i');
    puff.className = 'play-dust';
    puff.style.width = puff.style.height = size + 'px';
    const at = (dx, dy, k) => `translate(${x - size / 2 + side * dx}px,${y - size / 2 - dy}px) scale(${k})`;
    world.append(puff);
    const cloud = puff.animate([{ transform: at(12, 1, 0.4), opacity: 0 }, { opacity: 0.5 + hard * 0.3, offset: 0.14 }, { transform: at(12 + far, 5 + Math.random() * 15 * (0.4 + hard), 1.5), opacity: 0 }], { duration: 380 + Math.random() * 260 + hard * 140, easing: 'cubic-bezier(.15,.65,.35,1)' });
    cloud.onfinish = cloud.oncancel = () => puff.remove();
  }
}

// --- where he is ----------------------------------------------------------------------------------------------------------
function paint(p) {
  pose = p;
  const scale = p.scale ?? 1;
  seat.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0)';
  canvas.style.transformOrigin = p.middle ? '50% 50%' : '';
  canvas.style.transform = 'rotate(' + p.tilt + 'rad) scale(' + scale * (1 + p.squash * 0.66) + ',' + scale * (1 - p.squash) + ')';
  shadow.style.opacity = p.shadow;
  shadow.style.transform = 'scaleX(' + (0.65 + p.shadow * 0.35) + ')';
  // Behind the edge of a window or the taskbar: what is past the line is not there.
  const c = p.clip, clip = !c ? '' : c.hide === 'left' ? `inset(0 0 0 ${c.at}px)` : c.hide === 'right' ? `inset(0 ${innerWidth - c.at}px 0 0)` : `inset(0 0 ${innerHeight - c.at}px 0)`;
  if (world.style.clipPath !== clip) world.style.clipPath = clip;
  if (!bubble.hidden) placeBubble();
}

function face() {
  if (!scene || frozen) return;
  const free = ['ready', 'muted', 'happy', 'off'].includes(scene.state) && !scene.speaking, react = feeling && free;
  bob.setState(react ? (feeling === 'wave' ? 'wave' : feeling === 'happy' ? 'happy' : 'ready') : scene.state, scene.parallel);
  bob.setDoing(react ? (['wave', 'happy'].includes(feeling) ? null : { name: feeling }) : scene.doing);
  bob.speaking = scene.speaking;
  const look = eyes || scene.look;
  if (look) bob.lookAt(look.x, look.y);
  clearTimeout(nap);
  // After he settles there is no reason to wake a desktop-sized compositor.
  // A new look or activity calls start() again, exactly where he left off.
  if (!playing && !drag && !toss && !react && !scene.doing && !scene.speaking && ['ready', 'muted', 'off'].includes(scene.state)) nap = setTimeout(rest, 2100);
}
function feel(name, ms) {
  feeling = name;
  clearTimeout(finish);
  face();
  if (!bob.running && !frozen) bob.start();
  if (ms) finish = setTimeout(() => { feeling = ''; face(); }, ms);
}
function cancel() {
  for (const bit of world.querySelectorAll('.play-ray')) bit.remove();
  cancelAnimationFrame(frame);
  clearTimeout(finish);
  clearTimeout(nap);
  feeling = '';
  eyes = playing = toss = null;
  frame = 0;
}

/** Plays a path to its end. @param marks what happens on the way: { at, kind, … }, see route() */
function run(path, { marks = [], done } = {}) {
  const start = performance.now(), mine = (playing = {});
  let next = 0;
  paint(path.at(0));
  // The first frame may come from the moment before this one.
  function step(now) {
    if (frozen || !scene || playing !== mine) return;
    const elapsed = Math.max(0, now - start);
    paint(path.at(elapsed));
    for (; next < marks.length && marks[next].at <= elapsed; next++) mark(marks[next], elapsed);
    if (eyes?.list) look(elapsed);
    if (elapsed < path.duration) return void (frame = requestAnimationFrame(step));
    frame = 0;
    playing = eyes = null;
    done?.();
    face();
  }
  frame = requestAnimationFrame(step);
}
function look(elapsed) {
  const { list, from, ms } = eyes, i = Math.min(list.length - 1, Math.floor(((elapsed - from) / ms) * list.length));
  bob.lookAt(list[i], -0.05);
}
function mark(m) {
  if (m.kind === 'touch') {
    dust(pose.x, m.flat ? pose.y : pose.y + 1, m.hard, 0);
    api.send('play:touch', { kind: 'at', x: Math.round(pose.x), y: Math.round(pose.y) });
    return;
  }
  const { step } = m;
  eyes = step.eyes ? { x: step.eyes[0], y: 0, list: step.eyes, from: m.at, ms: step.ms + (step.hold || 0) } : null;
  feeling = step.feel || '';
  if (step.say) tell({ id: `${scene.trick?.id}-${m.at}`, text: step.say });
  face();
}

function go(to) {
  cancel();
  goal = { x: to.x, y: to.y };
  if (to.launch) paint(seated(to.launch));
  const { trick } = to;
  if (trick?.steps) {
    if (!pose) paint(seated(to));
    const path = route(pose, trick.steps), last = trick.steps.at(-1);
    // Rays once at the end of a trick that they asked for
    return run(path, { marks: path.marks, done() { if (['flip', 'high', 'bounce', 'race', 'entrance'].includes(trick.name)) landing(); if (!last.clip) paint(seated(to)); feeling = ''; } });
  }
  if (!pose || (to.move === 'place' && !to.launch && !trick)) return paint({ ...seated(to), ...(to.clip && { clip: to.clip }) });
  if (to.enter || (to.launch && !trick)) {
    // Onto another monitor, or down from the hand that carried him there
    const path = route(pose, [{ x: to.x, y: to.y, how: to.enter === 'fall' ? 'fall' : 'hop', high: 90, ms: to.enter === 'fall' ? 760 : 700, heavy: true }]);
    return run(path, { marks: path.marks });
  }
  const path = trick ? performancePath(pose, to, trick) : flight(pose, to, to.move);
  if (trick) feeling = 'laugh';
  if (path.fall) feeling = 'surprise';
  const marks = path.lands && path.lands < path.duration ? [{ at: path.lands, kind: 'touch', hard: path.fall ? 1 : 0.3 }] : [];
  run(path, { marks, done() {
    if (trick) landing(), feeling = '';
    else if (path.fall) feel('laugh', 1450);
  } });
}

function freeze() {
  cancel();
  bob.stop();
  frozen = true;
  // Leave the last frame exactly as it was, even halfway through a jump.
  // When he first appears, draw a single settled pose without scheduling RAF.
  if (pose || !scene) return;
  document.documentElement.dataset.motion = 'less';
  paint(seated(scene));
  bob.accent = scene.accent;
  bob.resize();
  bob.setState(scene.state, scene.parallel);
  bob.setDoing(scene.doing);
  bob.step(0, 0);
  bob.draw(0);
}

// --- what he says ---------------------------------------------------------------------------------------------------------
function placeBubble() {
  const gap = 16, free = 10, above = pose.y - 82 - box.h, over = above >= free, left = Math.min(innerWidth - box.w - free, Math.max(free, pose.x - box.w / 2));
  // No room above him: beside him, on the side that has more
  const beside = pose.x < innerWidth / 2, x = over ? left : beside ? pose.x + 40 + gap : pose.x - 40 - gap - box.w;
  bubble.dataset.at = over ? 'above' : beside ? 'right' : 'left';
  bubble.style.setProperty('--tail', `${Math.min(box.w - 22, Math.max(22, pose.x - x))}px`);
  bubble.style.transform = `translate(${Math.round(x)}px,${Math.round(over ? above : Math.min(innerHeight - box.h - free, Math.max(free, pose.y - 34 - box.h / 2)))}px)`;
}
function tell(say) {
  if (!say) return hush();
  if (say.id === said) return;
  said = say.id;
  clearTimeout(hushing);
  bubble.querySelector('p').textContent = say.text;
  bubble.dataset.kind = say.kind || '';
  bubble.hidden = false;
  box = { w: bubble.offsetWidth, h: bubble.offsetHeight };
  if (pose) placeBubble();
  bubble.classList.remove('in');
  void bubble.offsetWidth;
  bubble.classList.add('in');
  const ms = lasts(Math.min(12000, 1900 + say.text.length * 58));
  if (ms !== Infinity) hushing = setTimeout(hush, ms);
}
function hush() {
  clearTimeout(hushing);
  if (bubble.hidden || !bubble.classList.contains('in')) return void (bubble.hidden = true);
  bubble.classList.remove('in');
  hushing = setTimeout(() => (bubble.hidden = true), still() ? 0 : 160);
}

// --- the scene --------------------------------------------------------------------------------------------------------------
let shown = false, room = '';
/** Is he really there? A page can be told to paint and paint nothing. */
function prove() {
  if (shown) return;
  shown = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    let there = false;
    try { there = canvas.getContext('2d').getImageData(canvas.width >> 1, canvas.height >> 1, 1, 1).data[3] > 0; } catch {}
    api.send('play:shown', there && !seat.hidden && innerWidth > 0);
  }));
}

function show(next) {
  const was = scene;
  scene = next;
  if (!next) {
    cancel();
    hush();
    bob.stop();
    seat.hidden = true;
    pose = goal = drag = null;
    return;
  }
  // Another monitor may have finer pixels.
  if (room !== (room = next.room) && was) bob.resize();
  if (still()) freeze();
  else {
    delete document.documentElement.dataset.motion;
    if (!was || was.accent !== next.accent || was.skin !== next.skin || frozen) bob.accent = next.accent, applyTheme(next.accent, next.skin);
    const elsewhere = !was || was.room !== next.room; // on another monitor
    if (elsewhere || next.move === 'place') pose = null;
    const begins = next.trick && was?.trick?.id !== next.trick.id, thawed = frozen, broken = was?.trick && !next.trick && playing;
    const moved = !goal || Math.abs(goal.x - next.x) + Math.abs(goal.y - next.y) > 1;
    frozen = false;
    // In your hand or flying out of it he goes by that alone, until he has landed.
    if (next.held && (drag || toss) && !elsewhere) {
      if (toss) toss.rails = next.rails || toss.rails;
    } else if (begins || !pose || thawed || broken || (!next.trick && moved)) {
      drag = null;
      go(next);
    }
    shadow.hidden = next.floating;
    face();
    if (!was) bob.draw(0);
    if (!bob.running) bob.start();
  }
  seat.hidden = false;
  if (pose && next.say?.id !== was?.say?.id) tell(next.say);
  prove();
}

// --- the mouse ------------------------------------------------------------------------------------------------------------
// The window only takes the mouse while the pointer is on him, see visit.js. What is done here needs no way round.
const tellTouch = (kind, more) => api.send('play:touch', { kind, ...more });
const over = (e) => pose && !seat.hidden && Math.hypot(e.clientX - pose.x, e.clientY - (pose.y - 30)) < 40;
addEventListener('pointerdown', (e) => {
  if (e.button || !scene || still() || !over(e)) return;
  e.preventDefault();
  const air = !!playing || !!toss;
  cancel();
  hush();
  drag = { air, home: { x: pose.x, y: pose.y }, dx: pose.x - e.clientX, dy: pose.y - e.clientY, x: e.clientX, y: e.clientY, from: performance.now(), path: [], moved: false, id: e.pointerId };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
  tellTouch('grab');
});
addEventListener('pointermove', (e) => {
  if (!drag) return stroke(e);
  const now = performance.now(), last = drag.path.at(-1);
  drag.path = [...drag.path.filter((p) => now - p.t < 90), { x: e.clientX, y: e.clientY, t: now }];
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
  if (!drag.moved) drag.moved = true, world.classList.add('holding'), feel('surprise', 700);
  // He hangs from the hand, and swings behind it.
  const speed = last ? (e.clientX - last.x) / Math.max(4, now - last.t) : 0;
  drag.swing = (drag.swing || 0) * 0.8 + Math.max(-0.5, Math.min(0.5, -speed * 0.24)) * 0.2;
  drag.at = { x: Math.max(30, Math.min(innerWidth - 30, e.clientX + drag.dx)), y: Math.max(60, Math.min(innerHeight, e.clientY + drag.dy)) };
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(hang);
});
function hang() {
  if (!drag?.at) return;
  drag.swing = (drag.swing || 0) * 0.93;
  paint({ ...seated(drag.at), tilt: drag.swing, squash: -0.05, shadow: 0 });
  if (!bob.running) bob.start();
  frame = Math.abs(drag.swing) > 0.004 ? requestAnimationFrame(hang) : 0;
}
function letGo(e, thrown = true) {
  if (!drag) return;
  const { moved, path, air, home } = drag, now = performance.now(), first = path.find((p) => now - p.t < 90), last = path.at(-1);
  drag = null;
  world.classList.remove('holding');
  cancelAnimationFrame(frame);
  if (!moved) {
    bob.poke();
    if (!bob.running) bob.start();
    tellTouch('poke');
    if (air) return tellTouch('drop', home), fly({ x: 0, y: 0 }); // caught in the middle of a jump
    const hop = route(home, [{ ...home, how: 'hop', high: scene.calm ? 10 : 30, ms: 430 }]);
    return run(hop, { marks: hop.marks });
  }
  const dt = first && last && last.t - first.t > 8 ? (last.t - first.t) / 1000 : 0, v = thrown && dt ? { x: (last.x - first.x) / dt, y: (last.y - first.y) / dt } : { x: 0, y: 0 };
  tellTouch('drop', { x: Math.round(pose.x), y: Math.round(pose.y) });
  fly(v);
}
addEventListener('pointerup', (e) => letGo(e));
addEventListener('pointercancel', (e) => letGo(e, false));
canvas.addEventListener('pointerleave', () => drag || tellTouch('left')); // what lies beside him gets the mouse back at once
/** Through the air as he was thrown, and off whatever is in the way */
function fly(v) {
  const box = scene.box || { left: 0, right: innerWidth, top: 0, bottom: innerHeight };
  const mine = (toss = new Toss(pose, scene.calm ? { x: 0, y: 0 } : v, box, scene.rails));
  if (Math.hypot(v.x, v.y) > 900) feel('surprise');
  let last = performance.now();
  function step(now) {
    if (toss !== mine || frozen || !scene) return;
    // Small steps, or he would pass through a title bar
    let left = Math.min(0.05, Math.max(0, (now - last) / 1000)), hit = 0;
    for (last = now; left > 0; left -= 1 / 240) hit = Math.max(hit, mine.step(Math.min(left, 1 / 240)));
    if (hit > 0.12 && mine.on) dust(mine.x, mine.y, hit);
    paint({ x: mine.x, y: mine.y, tilt: mine.tilt, squash: mine.squash, shadow: mine.on ? 1 : 0, middle: true });
    if (!mine.over) return void (frame = requestAnimationFrame(step));
    // Back on his feet by the shorter way
    const TAU = 2 * Math.PI, lean = ((mine.tilt % TAU) + TAU + Math.PI) % TAU - Math.PI, at = { x: Math.round(mine.x), y: Math.round(mine.y) };
    toss = null;
    goal = at;
    run({ duration: 260, at: (ms) => { const k = Math.min(1, ms / 260); return { ...seated(at), tilt: lean * (1 - k * k * (3 - 2 * k)), middle: true }; } }, { done: () => { paint(seated(at)); if (Math.abs(lean) > 1) dust(at.x, at.y, 0.3); feel('laugh', 1200); } });
    tellTouch('landed', at);
  }
  frame = requestAnimationFrame(step);
}
/** Stroked: the pointer goes to and fro on him, without a button. */
function stroke(e) {
  if (!scene || still() || e.buttons || !over(e)) return;
  const now = performance.now(), last = strokes.at(-1);
  if (last && Math.abs(e.clientX - last.x) < 7) return;
  strokes = [...strokes.filter((s) => now - s.t < 1300), { x: e.clientX, way: last ? Math.sign(e.clientX - last.x) : 0, t: now }];
  const turns = strokes.filter((s, i) => i && s.way && strokes[i - 1].way && s.way !== strokes[i - 1].way).length;
  if (turns < 2 || now - petted < 1500 || playing) return;
  petted = now;
  strokes = [];
  feel('happy', 1700);
  const purr = route(pose, [{ x: pose.x, y: pose.y, how: 'sway', ms: 1100 }]);
  run(purr, { done: () => feel('happy', 600) });
  tellTouch('pet');
}

api.on('play:scene', show);
onEase(() => {
  if (still()) freeze();
  api.send('play:motion', ease().motion === 'less');
});
addEventListener('pagehide', () => show(null));
api.send('play:ready', ease().motion === 'less');
