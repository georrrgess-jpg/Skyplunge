// Only known activity names and step numbers reach the screen. The editor
// renders the same surface with a sample plan, without listening to live work.
import { calm, onEase } from './ease.js';

const names = {
  look: 'Looking', search: 'Searching', read: 'Reading', open: 'Opening', write: 'Writing', draw: 'Drawing',
  files: 'Finding files', teach: 'Explaining', maths: 'Calculating', build: 'Building', chart: 'Diagramming',
  wait: 'Waiting', windows: 'Arranging', calendar: 'Planning', code: 'Coding', list: 'Organizing',
  translate: 'Translating', mail: 'Checking mail', weather: 'Checking weather', remind: 'Setting a reminder',
  timer: 'Setting a timer', photo: 'Taking a screenshot', stuck: 'Checking again',
  thinking: 'Thinking', acting: 'Working', looking: 'Looking', drawing: 'Drawing', yielding: 'Waiting for you',
};
const phase = (key) => {
  if (['yielding', 'wait'].includes(key)) return 'waiting';
  if (['look', 'looking', 'search', 'read', 'files', 'photo', 'weather', 'mail'].includes(key)) return 'read';
  if (['draw', 'drawing', 'write', 'build', 'teach', 'chart', 'code', 'translate'].includes(key)) return 'make';
  return 'work';
};

export function frameView(el) {
  const pill = el.querySelector('.frame-action'), light = el.querySelector('.frame-comet');
  const label = pill.querySelector('span'), count = pill.querySelector('b'), bar = pill.querySelector('i');
  const rail = document.createElement('i');
  rail.className = 'frame-rail';
  rail.hidden = true;
  el.append(rail);
  let last = '', sweep;
  const stop = () => { sweep?.cancel(); sweep = null; };
  const unlisten = onEase(() => { if (calm()) stop(); });
  function visibility({ visible, seen }) {
    // "seen" lets Magnifier and recordings see Bob even on protected displays.
    const still = !!(visible || seen);
    el.classList.toggle('frame-static', still);
    if (still) stop();
  }

  function travel(x, y) {
    stop();
    if (el.hidden || el.classList.contains('frame-static') || el.dataset.frame !== 'aurora' || el.dataset.phase === 'waiting' ||
        calm() || document.body.classList.contains('still')) return;
    const w = el.clientWidth, h = el.clientHeight;
    if (w < 24 || h < 24) return;
    const mid = w / 2, right = w - 2, bottom = h - 2;
    light.style.offsetPath = `path("M ${mid} 2 H ${right - 9} Q ${right} 2 ${right} 11 V ${bottom - 9} ` +
      `Q ${right} ${bottom} ${right - 9} ${bottom} H 11 Q 2 ${bottom} 2 ${bottom - 9} V 11 Q 2 2 11 2 Z")`;
    // On a glide take the short way round to the edge closest to the target.
    // Otherwise trace one lap, with no timer or compositor work between updates.
    let to = 100;
    const aiming = Number.isFinite(x) && Number.isFinite(y);
    if (aiming) {
      x = Math.max(0, Math.min(x, w));
      y = Math.max(0, Math.min(y, h));
      const nearest = Math.min(y, w - x, h - y, x);
      const distance = nearest === y ? x - mid : nearest === w - x ? mid + y :
        nearest === h - y ? mid + w + h - x : -mid - y;
      to = (distance > w + h ? distance - 2 * (w + h) : distance) * 50 / (w + h);
    }
    sweep = light.animate([
      { offsetDistance: '0%', opacity: 0 }, { opacity: 1, offset: .09 },
      { opacity: .92, offset: .85 }, { offsetDistance: to + '%', opacity: 0 },
    ], { duration: aiming ? 540 : Math.min(2050, 800 + (w + h) * .8), easing: 'cubic-bezier(.32,.25,.46,.91)' });
  }

  function update(style, state, task, animate = true) {
    const key = state !== 'yielding' && typeof task?.name === 'string' && Object.hasOwn(names, task.name) ? task.name :
      typeof state === 'string' && Object.hasOwn(names, state) ? state : 'acting';
    const { at, of } = task || {};
    const plan = Number.isSafeInteger(of) && of > 1 && Number.isSafeInteger(at) && at > 0 && at <= of;
    const status = plan ? at + ' / ' + of : '';
    const next = [style.frame, style.edges, key, status].join('|');
    if (!animate) stop();
    pill.hidden = !style.activity;
    if (last === next) return;
    el.hidden = !style.edges;
    el.dataset.frame = style.frame;
    el.dataset.phase = phase(key);
    label.textContent = names[key];
    count.textContent = status;
    bar.hidden = !plan;
    rail.hidden = !plan || style.frame !== 'progress';
    // "At" is the current step. Keep it distinct from the finished steps,
    // even on the last one. Large plans use a continuous line, never N nodes.
    el.style.setProperty('--steps', plan ? of : 1);
    el.style.setProperty('--done', plan ? (at - 1) / of : 0);
    el.style.setProperty('--current', plan ? at / of : 0);
    el.classList.toggle('many-steps', plan && of > 12);
    if (animate) travel();
    last = next;
  }

  function clear() {
    stop();
    last = '';
    pill.classList.remove('far');
    pill.hidden = rail.hidden = true;
    label.textContent = count.textContent = '';
  }
  function aim(x, y) {
    if (el.hidden) return;
    pill.classList.toggle('far', y < 85 && x < innerWidth / 2);
    travel(x, y);
  }
  return { update, clear, aim, visibility, dispose() { clear(); unlisten(); } };
}

export function workFrame(el) {
  const view = frameView(el);
  let task, state, options = {}, visible = false;
  const refresh = () => { if (visible) view.update(options, state, task); };
  bobApi.on('settings', view.visibility);
  bobApi.on('state', (s) => { state = s?.state; refresh(); });
  bobApi.on('doing', (next) => { task = next; refresh(); });
  return {
    settings(s) {
      options = s;
      // The overlay updates camera visibility just after this callback.
      // Never start or leave a sweep running during that change.
      view.update(options, state, task, false);
      if (!visible) view.clear();
    },
    show(on) {
      visible = on;
      if (on) refresh();
      else { task = null; view.clear(); }
    },
    aim(x, y) { if (visible) view.aim(x, y); },
  };
}
