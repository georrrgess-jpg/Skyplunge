// The list of what Bob has seen while he is being taught. It only shows; what is
// kept of it is decided in main/teach.
import { applyTheme } from './themes.js';
import { startTips } from './tooltips.js';
import { say } from './live.js';
import { swapText } from './motion.js';
import { sheet } from './sheet.js';

const api = window.bobApi, $ = (id) => document.getElementById(id);
const send = (channel, data) => api.send(`teach:${channel}`, data);
const ICONS = {
  screen: ['M4 6.500a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 9.500h16'],
  press: ['M6 4.500l12 6.500-5.300 1.700L10.500 18z'],
  type: ['M4 7h16v10H4z', 'M8 14h8', 'M7.500 10.500h.01M12 10.500h.01M16.500 10.500h.01'],
  said: ['M5 5.500h14v10h-7l-4 3.500v-3.500H5z'],
  checkpoint: ['M12 3l7 3v5c0 5-3.5 8-7 10-3.5-2-7-5-7-10V6z', 'M9 12l2 2 4-5'],
  yours: ['M7 11V8.500a5 5 0 0 1 10 0V11', 'M5.500 11h13v8.500h-13z'],
  eye: ['M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z', 'M12 9.500a2.500 2.500 0 1 0 .01 0'],
};
const list = $('list'), scroll = $('scroll');
let shown = [];
const panel = $('panel'), moves = sheet(panel, { scroll, rows: () => [$('head'), $('count'), $('steps'), ...list.children, $('start'), $('footer')], frame: (el) => el === $('steps') });

function drawn(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  for (const d of ICONS[name] || ICONS.press) svg.appendChild(document.createElementNS(svg.namespaceURI, 'path')).setAttribute('d', d);
  return svg;
}

/** Only what is new comes in; a step that was taken back goes, and the panel grows and shrinks with them. */
const draw = (steps) => moves.soft(() => put(steps));
function put(steps) {
  const same = steps.findIndex((s, i) => s.text !== shown[i]?.text || s.kind !== shown[i]?.kind);
  const keep = same < 0 ? steps.length : same;
  while (list.children.length > keep) list.lastChild.remove();
  for (const s of steps.slice(keep)) {
    const li = document.createElement('li'), mark = document.createElement('span'), text = document.createElement('span');
    li.className = s.kind === 'eye' ? 'eye-less' : s.kind;
    mark.className = 'mark';
    mark.append(drawn(s.kind));
    text.textContent = text.title = s.text;
    li.append(mark, text);
    list.append(li);
  }
  if (same >= 0) say(steps[steps.length - 1].text);
  shown = steps;
  const n = steps.filter((s) => !['screen', 'said'].includes(s.kind)).length;
  $('start').hidden = steps.length > 0;
  $('count').hidden = !n;
  if (n) swapText($('count'), n === 1 ? '1 step' : `${n} steps`); // at none it goes as it was
  scroll.scrollTop = scroll.scrollHeight;
  scroll.classList.toggle('above', scroll.scrollTop > 4);
}

const HEAD = document.querySelector('#head h1'), OWN = [HEAD.textContent, $('start').textContent]; // what it says while he is taught
api.on('teach:show', ({ steps, words }) => {
  [HEAD.textContent, $('start').textContent] = words ? [words.heading, words.start] : OWN;
  draw(steps);
  document.body.classList.add('shown');
  moves.show();
  tell();
});
api.on('teach:steps', ({ steps }) => draw(steps));
api.on('teach:hide', () => (document.body.classList.remove('shown'), moves.hide()));
api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));

const tell = () => send('rect', { x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
new ResizeObserver(tell).observe(panel);
$('stop').addEventListener('click', () => send('stop'));
$('cancel').addEventListener('click', () => send('cancel'));
$('head').addEventListener('pointerdown', (e) => {
  $('head').setPointerCapture(e.pointerId);
  send('grab');
});
for (const over of ['pointerup', 'pointercancel']) $('head').addEventListener(over, () => send('drop'));
startTips();
send('ready');
