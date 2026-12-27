import { Bob } from './bob.js';
import { calm, onEase } from './ease.js';
import { flight, seated, performancePath } from './play-flight.js';

const api = window.bobApi, seat = document.getElementById('seat');
const canvas = document.getElementById('bob'), shadow = document.getElementById('shadow');
// Exactly the face, glass, expressions and tools in the bar. Only its position
// and short, self-clearing landing effects are animated by this page.
const bob = new Bob(canvas, { size: 100, body: 0.6 });
bob.stop();

let scene = null, pose = null, frame = 0, feeling = '', finish = 0, nap = 0, still = false;
function rest() {
  // Never stop on a half blink, a squashed landing or the last spark of a smile.
  if (bob.moving() || bob.lively()) nap = setTimeout(rest, 180);
  else bob.stop();
}
// Three pairs of short, tapered rays at the contact point, only after a
// deliberate trick or launch. No frame loop remains after the landing.
function landing() {
  if (still || calm() || !scene || scene.floating) return;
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
function paint(p) {
  pose = p;
  seat.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0)';
  canvas.style.transform = 'rotate(' + p.tilt + 'rad) scale(' + (1 + p.squash * 0.66) + ',' + (1 - p.squash) + ')';
  shadow.style.opacity = p.shadow;
  const ground = scene?.trick && scene.trick.name !== 'bounce' ? scene.y - p.y : 0;
  shadow.style.transform = 'translateY(' + ground + 'px) scaleX(' + (0.65 + p.shadow * 0.35) + ')';
}

function face() {
  if (!scene || still) return;
  const react = feeling && ['ready', 'muted', 'happy'].includes(scene.state) && !scene.speaking;
  bob.setState(react ? 'ready' : scene.state, scene.parallel);
  bob.setDoing(react ? { name: feeling } : scene.doing);
  bob.speaking = scene.speaking;
  if (scene.look) bob.lookAt(scene.look.x, scene.look.y);
  clearTimeout(nap);
  // After he settles there is no reason to wake a desktop-sized compositor.
  // A new look or activity calls start() again, exactly where he left off.
  if (!react && !scene.doing && !scene.speaking && ['ready', 'muted'].includes(scene.state)) {
    nap = setTimeout(rest, 2100);
  }
}
function cancel() {
  for (const ray of seat.querySelectorAll('.play-ray')) ray.remove();
  cancelAnimationFrame(frame);
  clearTimeout(finish);
  clearTimeout(nap);
  feeling = '';
  frame = 0;
}
function go(to) {
  cancel();
  canvas.style.transformOrigin = to.trick?.name === 'flip' ? '50% 50%' : '';
  if (to.launch) paint(seated(to.launch));
  if (!pose || (to.move === 'place' && !to.launch && !to.trick)) return paint(seated(to));
  const path = to.trick ? performancePath(pose, to, to.trick) : flight(pose, to, to.launch ? 'hop' : to.move);
  const start = performance.now();
  if (to.trick) feeling = 'laugh';
  if (path.fall) feeling = 'surprise';
  function step(now) {
    if (still || !scene || calm()) return;
    const elapsed = now - start;
    paint(path.at(elapsed));
    if (elapsed >= path.lands && feeling === 'surprise') {
      feeling = 'laugh';
      face();
      finish = setTimeout(() => { feeling = ''; face(); }, 1450);
    }
    frame = elapsed < path.duration ? requestAnimationFrame(step) : 0;
    if (!frame && (to.trick || to.launch)) landing();
    if (!frame && to.trick) { feeling = ''; face(); }
  }
  frame = requestAnimationFrame(step);
}

function freeze() {
  cancel();
  bob.stop();
  still = true;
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

function show(next) {
  const was = scene;
  scene = next;
  if (!next) {
    cancel();
    bob.stop();
    seat.hidden = true;
    pose = null;
    return;
  }
  if (calm() || next.less) freeze();
  else {
    delete document.documentElement.dataset.motion;
    if (!was || was.accent !== next.accent || still) bob.accent = next.accent;
    if (!was || was.room !== next.room || next.move === 'place') pose = null;
    if (was?.x !== next.x || was?.y !== next.y || was?.trick?.id !== next.trick?.id || !pose || still) go(next);
    shadow.hidden = next.floating;
    still = false;
    face();
    if (!was) bob.draw(0);
    if (!bob.running) bob.start();
  }
  seat.hidden = false;
}

api.on('play:scene', show);
onEase(() => {
  if (calm()) freeze();
  api.send('play:motion', calm());
});
addEventListener('pagehide', () => show(null));
api.send('play:ready', calm());
