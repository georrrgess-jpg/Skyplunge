// The surface receives only the activity type and step numbers, never a document name or a command.
import { calm, onEase } from './ease.js';

const names = {
  look: 'Looking', search: 'Searching', read: 'Reading', open: 'Opening', write: 'Writing', draw: 'Drawing',
  files: 'Finding files', teach: 'Explaining', maths: 'Calculating', build: 'Building', chart: 'Diagramming',
  wait: 'Waiting', windows: 'Arranging', calendar: 'Planning', code: 'Coding', list: 'Organizing',
  thinking: 'Thinking', acting: 'Working', looking: 'Looking', drawing: 'Drawing', yielding: 'Waiting for you',
};

export function workFrame(el) {
  const pill = el.querySelector('.frame-action'), light = el.querySelector('.frame-comet');
  let task, state, last = '', sweep, options = {}, visible = false;
  const stop = () => { sweep?.cancel(); sweep = null; };
  function travel(x) {
    stop();
    if (el.hidden || !el.classList.contains('on') || options.frame !== 'aurora' || calm() || document.body.classList.contains('still')) return;
    if (!Number.isFinite(x)) {
      // Let the light trace the edge once, then leave the compositor idle.
      const w = innerWidth - 2, h = innerHeight - 2, mid = Math.round(w / 2);
      light.style.offsetPath = 'path("M '+mid+' 2 H '+(w-9)+' Q '+w+' 2 '+w+' 11 V '+(h-9)+' Q '+w+' '+h+' '+(w-9)+' '+h+
        ' H 11 Q 2 '+h+' 2 '+(h-9)+' V 11 Q 2 2 11 2 Z")';
      sweep = light.animate([{ offsetDistance:'0%', opacity:0 }, { opacity:.98, offset:.09 }, {opacity:.88, offset:.86}, { offsetDistance:'100%', opacity:0 }],
        { duration:2050, easing:'cubic-bezier(.32,.25,.46,.91)' });
      return;
    }
    light.style.offsetPath = 'none';
    const dest = Math.min(innerWidth - 8, Math.max(8, x));
    const from = innerWidth * .5;
    const pos = (v) => 'translate3d(' + (v - 75) + 'px,0,0)';
    sweep = light.animate([{ transform: pos(from), opacity: 0 }, { opacity: 1, offset: .18 }, { transform: pos(dest), opacity: 0 }],
      { duration: 540, easing: 'cubic-bezier(.24,.75,.39,1)' });
  }
  function refresh() {
    const key = state === 'yielding' ? state : task?.name;
    const label = Object.hasOwn(names, key) ? names[key] : names[state] || 'Working';
    const count = task?.of, step = task?.at;
    const plan = Number.isInteger(count) && count > 1 && Number.isInteger(step) && step > 0 && step <= count;
    const status = plan ? step + ' / ' + count : '';
    pill.hidden = !options.activity;
    pill.querySelector('span').textContent = label;
    pill.querySelector('b').textContent = status;
    pill.querySelector('i').hidden = !plan;
    pill.style.setProperty('--completed', plan ? step / count : 0);
    el.dataset.phase = state === 'yielding' ? 'waiting' : /Reading|Looking|Searching|Finding/.test(label) ? 'read' :
      /Drawing|Writing|Building|Explaining|Diagramming/.test(label) ? 'make' : 'work';
    if (last !== label + status) travel();
    last = label + status;
  }
  onEase(() => { if (calm()) stop(); });
  bobApi.on('state', (s) => { state = s?.state; refresh(); });
  bobApi.on('doing', (next) => { task = next; refresh(); });
  return {
    settings(s) { stop(); options = s; el.dataset.frame = s.frame; refresh(); },
    show(on) {
      if (!on) { stop(); task = null; last = ''; pill.classList.remove('far'); }
      else { if (!visible) last = ''; refresh(); }
      visible = on;
    },
    aim(x, y) {
      pill.classList.toggle('far', y < 85 && x < innerWidth / 2);
      travel(x);
    },
  };
}
