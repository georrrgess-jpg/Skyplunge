import { Bob } from './bob.js';
import { calm, onEase } from './ease.js';
import { flight, seated } from './play-flight.js';

const api = window.bobApi, seat = document.getElementById('seat');
const canvas = document.getElementById('bob'), shadow = document.getElementById('shadow');
// Exactly the face, glass, expressions and tools in the bar. Only its position
// and contact shadow are animated by this page.
const bob = new Bob(canvas, { size: 100, body: 0.6 });
bob.stop();

let scene = null, pose = null, frame = 0, feeling = '', finish = 0, nap = 0, still = false;
function rest() {
  // Never stop on a half blink, a squashed landing or the last spark of a smile.
  if (bob.moving() || bob.lively()) nap = setTimeout(rest, 180);
  else bob.stop();
}
function paint(p) {
  pose = p;
  seat.style.transform = 'translate3d(' + p.x + 'px,' + p.y + 'px,0)';
  canvas.style.transform = 'rotate(' + p.tilt + 'rad) scale(' + (1 + p.squash * 0.66) + ',' + (1 - p.squash) + ')';
  shadow.style.opacity = p.shadow;
  shadow.style.transform = 'scaleX(' + (0.65 + p.shadow * 0.35) + ')';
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
  cancelAnimationFrame(frame);
  clearTimeout(finish);
  clearTimeout(nap);
  feeling = '';
  frame = 0;
}
function go(to) {
  cancel();
  if (!pose || to.move === 'place') return paint(seated(to));
  const path = flight(pose, to, to.move), start = performance.now();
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
    if (was?.x !== next.x || was?.y !== next.y || !pose || still) go(next);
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
