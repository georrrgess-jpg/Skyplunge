// The card with a text of Bob's. Everything in it is built from words alone, never from HTML.
import { applyTheme } from './themes.js';
import { startTips } from './tooltips.js';
import { clearAnnouncements, say } from './live.js';

const api = window.bobApi, $ = (id) => document.getElementById(id);
const send = (channel, data) => api.send(`text:${channel}`, data);
const body = $('body'), scroll = $('scroll'), panel = $('panel');
const make = (tag, ...inside) => {
  const el = document.createElement(tag);
  el.append(...inside);
  return el;
};

/** **bold**, *slanted*, `code` and [links](…). A link shows where it goes, but opens nothing. */
function inline(text) {
  const out = [], rule = /\*\*(?=\S)(.+?)\*\*|(?<![\w*])\*(?=[^\s*])([^*]*[^\s*])\*(?![\w*])|`([^`]+)`|\[([^\]]+)\]\(((?:https?:|mailto:)[^\s)]+)\)/g;
  let at = 0;
  for (const m of text.matchAll(rule)) {
    out.push(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[1] !== undefined) out.push(make('b', ...inline(m[1])));
    else if (m[2] !== undefined) out.push(make('i', ...inline(m[2])));
    else if (m[3] !== undefined) out.push(make('code', m[3]));
    else out.push(Object.assign(make('a', m[4]), { title: m[5] }));
  }
  out.push(text.slice(at));
  return out.filter((x) => x !== '');
}

const ITEM = /^\s*(?:([-*•])|\d{1,3}[.)])\s+(.*)$/, ROW = /^\s*\|(.*)\|\s*$/, RULE = /^\s*\|?[\s:|-]*-{2,}[\s:|-]*$/;
function blocks(text) {
  const out = [];
  let open = null; // the list or table that goes on
  for (const line of text.split('\n')) {
    const item = ITEM.exec(line), row = ROW.exec(line), head = /^#{1,6}\s+(.*)$/.exec(line);
    if (item) {
      const tag = item[1] ? 'UL' : 'OL';
      if (open?.tagName !== tag) out.push((open = make(tag)));
      open.append(make('li', ...inline(item[2])));
    } else if (row) {
      if (RULE.test(line)) continue;
      const first = open?.tagName !== 'TABLE';
      if (first) out.push((open = make('table')));
      open.append(make('tr', ...row[1].split('|').map((c) => make(first ? 'th' : 'td', ...inline(c.trim())))));
    } else if (!line.trim()) open = null;
    else if (head) out.push((open = make('h3', ...inline(head[1]))));
    else if (open?.tagName === 'P') open.append(make('br'), ...inline(line));
    else out.push((open = make('p', ...inline(line))));
  }
  return out;
}

const fade = () => scroll.classList.toggle('below', scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight > 6);
let copied, told = '';
/** Read out once it is finished: a short text whole, of a long one how it begins. */
function readOut(title, text) {
  const words = body.textContent.replace(/\s+/g, ' ').trim();
  if (!words || told === text) return;
  told = text;
  const some = words.length <= 420 ? words : `${words.slice(0, 400).replace(/\s+\S*$/, '')}… There is more in the card.`;
  say(`${title}. ${some}`, false, 'answer');
}
function rest() {
  clearTimeout(copied);
  $('copy').classList.remove('copied');
  $('copying').textContent = 'Copy';
}

api.on('text:show', ({ title, text, busy, replace, plain, previewLines, up }) => {
  const list = document.body.classList;
  // Room is kept at the top while it is written, so that nothing jumps under the eyes.
  body.classList.toggle('lines', !!previewLines);
  if (previewLines) body.textContent = text;
  else body.replaceChildren(...(plain ? text.split(/\n{2,}/).map((p) => make('p', ...p.split('\n').flatMap((l, i) => (i ? [make('br'), l] : [l])))) : blocks(text)));
  $('title').textContent = previewLines ? `Preview · ${title}` : title;
  $('replace').hidden = !replace;
  $('copy').classList.toggle('main', !replace); // the one that is most likely wanted
  $('bones').hidden = !busy || text.length > 240;
  const n = previewLines || (body.textContent.trim() ? text.trim().split(/\s+/).length : 0);
  $('count').textContent = previewLines ? `${n} line${n === 1 ? '' : 's'}` : busy ? 'Writing…' : n > 1 ? `${n} words` : '';
  list.toggle('busy', !!busy);
  list.toggle('up', !!up);
  if (previewLines || !list.contains('shown')) scroll.scrollTop = 0;
  list.add('shown');
  rest();
  fade();
  tell();
  // Announce the preview and the choice, without queueing selected text for speech.
  if (previewLines) say(`Preview. ${title}. ${$('count').textContent}. ${replace ? 'Choose Replace or Copy.' : 'Choose Copy to use it.'}`, false, 'answer');
  else if (!busy) readOut(title, text);
});
api.on('text:copied', () => {
  rest();
  $('copy').classList.add('copied');
  $('copying').textContent = 'Copied';
  say('Copied');
  copied = setTimeout(rest, 1800);
});
api.on('text:hide', () => {
  document.body.classList.remove('shown');
  clearAnnouncements();
  told = '';
  if (body.classList.contains('lines')) {
    body.replaceChildren();
    $('title').textContent = $('count').textContent = '';
  }
});
api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));

const tell = () => send('rect', { x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
new ResizeObserver(() => (tell(), fade())).observe(panel);
scroll.addEventListener('scroll', fade, { passive: true });
for (const what of ['copy', 'replace', 'read', 'close']) $(what).addEventListener('click', () => send(what));
$('head').addEventListener('pointerdown', (e) => {
  if (e.target.closest('button')) return;
  $('head').setPointerCapture(e.pointerId);
  send('grab');
});
for (const over of ['pointerup', 'pointercancel']) $('head').addEventListener(over, () => send('drop'));
startTips();
send('ready');
