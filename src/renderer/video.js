// The card of a step that waits for the user: what is the matter, how the video looked there, and what can be done. Only
// the answers of this card go back; what they mean is decided in main/parts/video.js.
import { applyTheme } from './themes.js';
import { startTips } from './tooltips.js';
import { say } from './live.js';

const api = window.bobApi, $ = (id) => document.getElementById(id), send = (what, data) => api.send(`video:${what}`, data);
const HEADS = { missing: 'I can’t find it', check: 'Is this right?', taste: 'Your choice', hand: 'Your turn', declined: 'Go on without it?', open: 'Your turn' };
const two = (n) => String(n).padStart(2, '0'), clock = (s) => `${Math.floor(s / 60)}:${two(Math.floor(s % 60))}`;
const isPicture = (src) => typeof src === 'string' && /^data:image\/(?:jpeg|png|webp);base64,/.test(src);
let now = null;

api.on('video:show', (d) => {
  if (!d?.words) return;
  now = d;
  document.querySelector('#head h1').textContent = HEADS[d.kind] || HEADS.hand;
  $('matter').textContent = d.words[0] || '';
  $('ways').textContent = d.words[1] || '';
  $('figure').hidden = !isPicture(d.still);
  if (isPicture(d.still)) { $('still').src = d.still; $('still').alt = `The video at this step: ${d.title}`; $('when').textContent = d.at === null ? '' : `${clock(d.at)} in the video`; } else $('still').removeAttribute('src');
  const asks = ['missing', 'taste'].includes(d.kind);
  $('tell').hidden = !asks;
  $('text').value = '';
  $('text').placeholder = d.kind === 'taste' ? d.value || 'Your value' : 'Its name here';
  $('text').setAttribute('aria-label', d.kind === 'taste' ? `Your value for ${d.label || d.title}` : `What “${d.label || d.title}” is called here`);
  $('send').textContent = d.kind === 'taste' ? 'Set it' : 'Look for it';
  $('main').textContent = d.kind === 'taste' ? 'I’ve set it' : d.kind === 'check' ? 'It’s fine' : d.kind === 'declined' ? 'Skip it' : 'I’ve done it';
  $('skip').hidden = ['declined', 'open', 'check'].includes(d.kind);
  $('count').hidden = !(d.kind === 'taste' && d.value);
  $('count').textContent = d.value ? `${d.value} in the video` : '';
  document.body.classList.add('shown');
  $('scroll').scrollTop = 0;
  say(d.words.join(' '));
  tell();
});
api.on('video:hide', () => { document.body.classList.remove('shown'); $('still').removeAttribute('src'); now = null; }); // the picture goes with the question
api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));

const panel = $('panel'), answer = (a) => now && send('answer', a);
const tell = () => send('rect', { x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
new ResizeObserver(tell).observe(panel);
$('stop').addEventListener('click', () => answer({ kind: 'stop' }));
$('skip').addEventListener('click', () => answer({ kind: 'skip' }));
$('main').addEventListener('click', () => answer({ kind: now?.kind === 'check' ? 'fine' : now?.kind === 'declined' ? 'skip' : 'done' }));
$('tell').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (now?.kind === 'taste') answer({ kind: 'value', text: text || now.value });
  else if (text) answer({ kind: 'name', text });
  else $('text').focus();
});
$('head').addEventListener('pointerdown', (e) => { $('head').setPointerCapture(e.pointerId); send('grab'); });
for (const over of ['pointerup', 'pointercancel']) $('head').addEventListener(over, () => send('drop'));
startTips();
send('ready');
