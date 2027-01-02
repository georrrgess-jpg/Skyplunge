// The card with a text of Bob's. Everything in it is built from words alone, never from HTML. It has four ways to stand
// there: a text; a narrow strip of choices beside a text that he has just changed; versions to choose from; and old and new
// compared sentence by sentence. What is chosen goes to the main process (text/card.js), which has it done.
import { applyTheme } from './themes.js';
import { startTips } from './tooltips.js';
import { clearAnnouncements, say } from './live.js';
import { arrive, marker, morph } from './motion.js';
import { mannerPills } from './manner-pick.js';
import { differs } from './differs.js';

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

// --- the choices ------------------------------------------------------------------------------------------
let now = {}, chosen = {}, mode = 'text';
const act = (what, value) => send('do', { what, value });
const resize = (change) => (document.body.classList.contains('shown') ? morph(panel, change) : change());
const pills = mannerPills({
  pick(patch) {
    chosen = { ...chosen, ...patch };
    for (const k of Object.keys(chosen)) if (!chosen[k]) delete chosen[k];
    pills.set({ ...now, choice: chosen });
    act('choose', patch);
  },
  opened: (which) => send('open', !!which),
  change: (fn) => resize(() => (fn(), tell())),
});
$('pills').append(pills.row);
$('picks').append(pills.sheet);

const which = $('which'), mark = marker(which, () => which.querySelector('[aria-checked="true"]'));
/** Their own text and those of his. */
function versions() {
  const all = now.versions || [], on = all.findIndex((v) => v.now) + 1;
  which.hidden = !all.length || mode === 'versions';
  const names = ['Mine', ...(all.length === 1 ? ['New'] : all.map((_, i) => String(i + 1)))], had = [...which.querySelectorAll('button')];
  names.forEach((name, i) => {
    const b = had[i] || which.appendChild(Object.assign(make('button'), { type: 'button' }));
    b.textContent = name;
    b.dataset.v = String(i);
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', i ? (all.length === 1 ? 'The new text' : `Version ${i}`) : 'My own text');
    b.setAttribute('aria-checked', String(i === on));
    b.tabIndex = i === on ? 0 : -1;
  });
  had.slice(names.length).forEach((b) => b.remove());
}
which.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.getAttribute('aria-checked') === 'true') return;
  for (const x of which.querySelectorAll('button')) x.setAttribute('aria-checked', String(x === b)), (x.tabIndex = x === b ? 0 : -1);
  mark();
  act('version', Number(b.dataset.v));
});
which.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...which.querySelectorAll('button')], at = all.indexOf(document.activeElement);
  if (!step || at < 0) return;
  e.preventDefault();
  all.forEach((b) => (b.tabIndex = -1));
  const to = all[(at + step + all.length) % all.length];
  to.tabIndex = 0;
  to.focus();
});

// --- versions to choose from ----------------------------------------------------------------------------------
function choices({ versions: all, replace }) {
  return all.map((v, i) => {
    const words = make('div', ...blocks(v.text)), use = make('button', v.now ? 'In your text' : replace === false ? 'Copy this one' : 'Use this one'), el = make('section', make('b', String(i + 1)), make('div', words, use));
    Object.assign(use, { type: 'button', className: 'link', disabled: !!v.now });
    use.setAttribute('aria-label', `${use.textContent}: version ${i + 1}`);
    use.addEventListener('click', () => act(replace === false ? 'copy' : 'version', i + 1));
    words.className = 'words';
    el.className = `choice${v.now ? ' now' : ''}`;
    return el;
  });
}

// --- old and new --------------------------------------------------------------------------------------------------
const KINDS = { number: 'A number', name: 'A name', date: 'A date', money: 'An amount', quote: 'A quote', link: 'A link', code: 'Code', citation: 'A citation', negation: 'A “not”' };
const fact = ({ kind, was, is }) => {
  const what = KINDS[kind] || 'Something';
  return was && is ? `${what} is different: “${was}” is now “${is}”.` : was ? `${what} is missing: “${was}”.` : is ? `${what} is new: “${is}”.` : `${what} is different.`;
};
const marked = (tag, pieces) => pieces.map(([text, on]) => (on && text.trim() ? make(tag, text) : text));
function compared({ old = '', text = '', pairs = [], ways, replace }) {
  const wrong = pairs.flatMap((p) => p.facts || []), out = [];
  if (wrong.length) {
    const el = make('div', ...wrong.slice(0, 6).map((f) => make('p', fact(f))));
    el.className = 'facts';
    out.push(el);
  }
  pairs.forEach((p, i) => {
    const was = p.was ? old.slice(...p.was).trim() : '', is = p.is ? text.slice(...p.is).trim() : '', same = was === is;
    if (!was && !is) return;
    const el = make('section'), d = same ? null : differs(was, is);
    el.className = `pair${same ? ' same' : ''}${p.facts?.length ? ' odd' : ''}`;
    if (same) el.append(make('p', was));
    else {
      const a = make('p', ...marked('del', d.was)), b = make('p', ...marked('ins', d.is));
      a.className = 'was';
      b.className = 'is';
      if (was) el.append(a);
      else el.append(Object.assign(make('p', 'Added'), { className: 'is none' }));
      if (is) el.append(b);
      else el.append(Object.assign(make('p', 'Left out'), { className: 'is none' }));
    }
    if (replace !== false) {
      const row = make('div'), open = ways?.at === i;
      row.className = 'does';
      const press = (name, fn, label) => {
        const b = Object.assign(make('button', name), { type: 'button', className: 'link' });
        b.setAttribute('aria-label', label);
        b.addEventListener('click', fn);
        row.append(b);
        return b;
      };
      if (!same && was) press('Keep mine', () => act('mine', i), `Keep mine: ${was.slice(0, 60)}`);
      if (is) press('Other ways', () => act('ways', i), `Other ways to say: ${is.slice(0, 60)}`).setAttribute('aria-expanded', String(open));
      el.append(row);
      if (open) {
        const list = make('div', ...(ways.list || []).map((w, n) => {
          const b = Object.assign(make('button', String(w.text ?? w)), { type: 'button' });
          b.addEventListener('click', () => act('way', { i, n }));
          return b;
        }));
        list.className = 'ways';
        if (!ways.list?.length) list.append(Object.assign(make('p', 'Writing three…'), { className: 'help' }));
        el.append(list);
      }
    }
    out.push(el);
  });
  return out.length ? out : [make('p', 'Nothing is different.')];
}

function changedSaid({ pairs = [], old = '', text = '' }) {
  const all = pairs.filter((p) => p.was || p.is), n = all.filter((p) => !p.was || !p.is || old.slice(...p.was).trim() !== text.slice(...p.is).trim()).length;
  return n ? `${n} of ${all.length} sentence${all.length === 1 ? '' : 's'} changed` : '';
}

const TITLES = { versions: 'Choose one', compare: 'Before and after' };
function draw(about) {
  const { title, text = '', busy, replace, plain, previewLines } = about, list = document.body.classList, was = mode;
  now = about;
  mode = about.mode || 'text';
  for (const m of ['text', 'strip', 'versions', 'compare']) list.toggle(`as-${m}`, m === mode);
  const strip = mode === 'strip', rich = !!about.offers && mode !== 'text' || strip;
  // Room is kept at the top while it is written, so that nothing jumps under the eyes.
  body.classList.toggle('lines', !!previewLines);
  const at = scroll.scrollTop;
  if (previewLines) body.textContent = text;
  else if (strip) body.replaceChildren();
  else body.replaceChildren(...(mode === 'versions' ? choices(about) : mode === 'compare' ? compared(about) : plain ? text.split(/\n{2,}/).map((p) => make('p', ...p.split('\n').flatMap((l, i) => (i ? [make('br'), l] : [l])))) : blocks(text)));
  if (mode === was) scroll.scrollTop = at;
  else scroll.scrollTop = 0;
  const head = previewLines ? `Preview · ${title}` : title || TITLES[mode] || '';
  $('title').textContent = head;
  panel.setAttribute('aria-label', strip ? 'How the new text reads' : 'Text from Bob');
  $('head').hidden = $('scroll').hidden = strip;
  $('foot').hidden = strip;
  $('strip').hidden = !rich;
  $('strip').querySelector('.ends').hidden = !strip;
  $('compare').hidden = !about.pairs?.length && !about.old;
  $('live').hidden = replace === false || !about.versions?.some((v) => v.now);
  chosen = { ...about.choice };
  if (rich) versions(), pills.set({ ...about, choice: chosen });
  if (!rich || mode !== was) pills.which && pills.close();
  $('always').hidden = !rich || !about.always;
  if (about.always) $('alwaysSaid').textContent = about.always.said, $('alwaysYes').setAttribute('aria-label', `Yes: ${about.always.said}`), $('alwaysNo').setAttribute('aria-label', `No: ${about.always.said}`);
  $('back').hidden = mode !== 'compare' || !about.versions?.length;
  $('replace').hidden = !replace || mode !== 'text';
  $('copy').hidden = mode === 'versions';
  $('copy').classList.toggle('main', $('replace').hidden && mode === 'text'); // the one that is most likely wanted
  $('read').hidden = mode === 'versions' || mode === 'compare';
  $('bones').hidden = !busy || text.length > 240 || strip;
  const n = previewLines || (text.trim() ? text.trim().split(/\s+/).length : 0);
  $('count').textContent = previewLines ? `${n} line${n === 1 ? '' : 's'}` : busy ? 'Writing…' : mode === 'versions' ? 'Nothing is changed before you choose' : mode === 'compare' ? changedSaid(about) : n > 1 ? `${n} words` : '';
  list.toggle('busy', !!busy);
  list.toggle('up', !!about.up);
}
api.on('text:show', (about) => {
  const list = document.body.classList, fresh = !list.contains('shown'), other = !fresh && (about.mode || 'text') !== mode, { title, text, busy, replace, previewLines } = about;
  if (fresh || (about.mode || 'text') !== 'strip') draw(about); // a card that grows while he writes does so at once
  else resize(() => draw(about));
  if (other) arrive(panel, { y: 4 });
  if (previewLines || fresh) scroll.scrollTop = 0;
  list.add('shown');
  mark(fresh || other ? { time: 0 } : undefined);
  rest();
  fade();
  tell();
  // Announce the preview and the choice, without queueing selected text for speech.
  if (previewLines) say(`Preview. ${title}. ${$('count').textContent}. ${replace ? 'Choose Replace or Copy.' : 'Choose Copy to use it.'}`, false, 'answer');
  else if (mode === 'strip') {
    if (fresh) say('Level, dialect, style and both versions are on a small bar beside the text.', false, 'news');
  } else if (mode === 'versions') {
    if (!busy && (fresh || other)) say(`${about.versions.length} versions to choose from. Nothing is changed yet.`, false, 'answer');
  } else if (mode === 'compare') {
    if (fresh || other) say(`Old and new, ${about.pairs?.length || 0} sentences.`, false, 'answer');
  } else if (!busy) readOut(title, text);
});
api.on('text:wait', (on) => document.body.classList.toggle('wait', !!on));
api.on('text:copied', () => {
  rest();
  $('copy').classList.add('copied');
  $('copying').textContent = 'Copied';
  if (mode === 'versions') $('count').textContent = 'Copied';
  say('Copied');
  copied = setTimeout(rest, 1800);
});
api.on('text:hide', () => {
  document.body.classList.remove('shown', 'wait');
  if (pills.which) pills.close();
  now = {};
  clearAnnouncements();
  told = '';
  // Nothing of a list, of versions or of a comparison stays in a page that nobody sees.
  if (body.classList.contains('lines') || mode !== 'text') {
    body.replaceChildren();
    $('title').textContent = $('count').textContent = '';
  }
});
api.on('settings', (s) => s.accent && applyTheme(s.accent, s.look));

function tell() {
  send('rect', { x: panel.offsetLeft, y: panel.offsetTop, width: panel.offsetWidth, height: panel.offsetHeight });
}
new ResizeObserver(() => (tell(), fade())).observe(panel);
scroll.addEventListener('scroll', fade, { passive: true });
for (const what of ['copy', 'replace', 'read', 'close']) $(what).addEventListener('click', () => send(what));
$('shut').addEventListener('click', () => send('close'));
$('compare').addEventListener('click', () => act('compare'));
$('back').addEventListener('click', () => act('back'));
$('live').addEventListener('click', () => act('live'));
$('alwaysYes').addEventListener('click', () => act('hold', true));
$('alwaysNo').addEventListener('click', () => act('hold', false));
for (const head of [$('head'), $('strip')]) {
  head.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    head.setPointerCapture(e.pointerId);
    send('grab');
  });
  for (const over of ['pointerup', 'pointercancel']) head.addEventListener(over, () => send('drop'));
}
startTips();
send('ready');
