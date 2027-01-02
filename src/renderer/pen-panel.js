// The controls of the live typing: what is typed now with the words ahead, play and stop, the rhythm, the text
// itself and a place for a new one. What stands here is his state and nothing else; the main process does the rest.
import { applyTheme } from './themes.js';
import { startTips, setTip } from './tooltips.js';
import { clearAnnouncements, say } from './live.js';
import { calm } from './ease.js';
import { mannerPills } from './manner-pick.js';

const api = window.bobApi, $ = (id) => document.getElementById(id), body = document.body, panel = $('panel');
const send = (channel, data) => api.send(`pen:${channel}`, data);
const act = (what, value) => send('do', { what, value });
const make = (tag, props = {}, ...inside) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...inside);
  return el;
};
const SHOWN = 600; // letters of what is typed that stay in sight over the text
const TEXT_MS = 240; // between two looks of the long text, which is laid out anew each time
const WORDS_IN_A_MINUTE = 5; // letters to a word, as everybody counts it who measures typing

let state = { style: {}, places: [], styles: [], limits: {}, kinds: [], left: null }, source = '', version = 0, now = null, view = 'new', lastPos = -1;
let pulling = '', editing = false, from = 0, target = '', picked = false, textAt = 0, told = '', keys = false, seen = '';

// --- the tape -------------------------------------------------------------------------------------------
const MARKS = [/\*\*|~~|<\/?u>|`/g, /(?<![\w*])\*(?=\S)|(?<=\S)\*(?![\w*])/g, /(?<=^|\n)#{1,6} +/g];
/** The words around a place without the signs for bold and headings. @returns [before, after] */
function clean(text, at, before = 90, after = 120) {
  const start = Math.max(0, at - before), piece = text.slice(start, at + after), gone = new Uint8Array(piece.length);
  for (const rule of MARKS) for (const m of piece.matchAll(rule)) gone.fill(1, m.index, m.index + m[0].length);
  const part = (a, b) => [...Array(Math.max(0, b - a)).keys()].map((i) => (gone[a + i] ? '' : piece[a + i])).join('').replace(/\n+/g, ' ↵ ').replace(/\t/g, ' ');
  return [part(0, at - start), part(at - start, piece.length)];
}
function tape() {
  const pos = source.length - now.left, [was, next] = clean(source, pos), k = Number(getComputedStyle(panel).zoom) || 1;
  $('was').textContent = was;
  $('slip').textContent = now.stray || '';
  $('next').textContent = next;
  // It glides on by what was typed, instead of jumping a letter at a time.
  const step = lastPos >= 0 ? pos - lastPos : 0, words = $('was').firstChild;
  if (step > 0 && step < 24 && words && !calm() && !$('stage').hidden) {
    const range = document.createRange();
    range.setStart(words, Math.max(0, words.length - step));
    range.setEnd(words, words.length);
    const x = range.getBoundingClientRect().width / k;
    if (x) $('run').animate([{ transform: `translateX(${x}px)` }, { transform: 'none' }], { duration: 110, easing: 'linear' });
  }
  lastPos = pos;
}

const minutes = (ms) => (ms < 50e3 ? `${Math.max(5, Math.ceil(ms / 5e3) * 5)} seconds left` : ms < 90e3 ? 'about a minute left' : `about ${Math.round(ms / 60e3)} minutes left`);
const STATES = {
  types: ['Typing', ''], rest: ['Typing', 'Putting the rest in'], checks: ['Typing', 'Comparing it with the document'], waits: ['Paused', ''], holds: ['Waiting', ''],
  yours: ['Waiting', 'You are writing. I go on when you are done'], unsure: ['Waiting', 'Click where I stopped, then press play'], away: ['Waiting', 'Your document is not in front'],
};
function look() {
  const on = !!now && state.typing, runs = on && ['types', 'rest', 'checks'].includes(now.state), [name, why] = on ? STATES[now.state] || STATES.types : ['Live typing', ''];
  body.classList.toggle('types', runs);
  body.classList.toggle('waits', on && !runs);
  body.classList.toggle('still', on && !['types'].includes(now.state));
  body.classList.toggle('idle', !on);
  body.classList.toggle('fine-end', !on && state.note?.tone === 'yes');
  $('stage').hidden = !on;
  $('name').textContent = name;
  $('where').textContent = on ? now.why.replace(/^Waiting (.)/, (_, c) => c.toUpperCase()) || why || (state.title && `in ${state.title}`) || '' : state.aiming ? 'Click where the text should go' : state.left ? 'Something is not finished yet' : 'Nothing is being typed';
  if (!on) return;
  tape();
  const part = source.length ? 1 - now.left / source.length : 0;
  $('bar').style.setProperty('--part', part.toFixed(4));
  $('track').setAttribute('aria-valuenow', String(Math.round(part * 100)));
  $('speedSaid').textContent = `${now.speed} words a minute`;
  $('leftSaid').textContent = minutes(now.ms);
  $('play').setAttribute('aria-label', runs ? 'Pause' : 'Go on typing');
  setTip($('play'), runs ? 'Pause' : 'Go on');
  for (const id of ['back', 'rest']) $(id).disabled = ['rest', 'checks'].includes(now.state);
  if (`${name}${why}` !== told) say(why ? `${name}. ${why}` : name), (told = `${name}${why}`);
  if (view === 'text' && !editing && performance.now() - textAt > TEXT_MS) text();
}

// --- the text -------------------------------------------------------------------------------------------------
function text() {
  textAt = performance.now();
  const on = state.typing && now, rest = on ? source.slice(source.length - now.left) : state.left?.rest || '', done = on ? source.slice(0, source.length - now.left) : state.left?.ends || '';
  from = rest.length;
  $('flow').hidden = !on && !rest;
  const some = done.length > SHOWN ? `… ${done.slice(-SHOWN).replace(/^\S*\s/, '')}` : done;
  if ($('done').textContent !== some) $('done').textContent = some;
  if ($('text').textContent !== rest) $('text').textContent = rest;
  $('text').contentEditable = rest || editing ? 'plaintext-only' : 'false';
  $('textHelp').textContent = !rest ? (on ? 'All of it is typed.' : 'Nothing is left to type. Give me a new text.') : /\*\*|^#/m.test(rest) ? 'Change what is still to come, and I type it like that. ** makes bold, # makes a heading.' : 'Change what is still to come, and I type it like that.';
  $('ask').hidden = $('ask').nextElementSibling.hidden = !rest;
  // Once they look at what he types, it is where he is that they want to see.
  if (on && !editing && !hovered) $('page').scrollTop = Math.max(0, $('text').offsetTop - $('page').offsetTop - 60);
  fade($('page'));
}
const fade = (el) => (el.classList.toggle('above', el.scrollTop > 4), el.classList.toggle('below', el.scrollHeight - el.scrollTop - el.clientHeight > 4));
let hovered = false;
for (const [how, on] of [['pointerenter', true], ['pointerleave', false]]) $('page').addEventListener(how, () => (hovered = on));
for (const id of ['page', 'fresh', 'views']) {
  $(id).classList.add('over');
  $(id).addEventListener('scroll', () => fade($(id)), { passive: true });
  new ResizeObserver(() => fade($(id))).observe($(id));
}
$('text').addEventListener('focus', () => {
  editing = true;
  text();
});
$('text').addEventListener('input', () => {
  const words = $('text').textContent.replace(/\n$/, ''); // Chromium adds a last break of its own, so that the cursor can stand on a new line
  act('text', { text: words, from });
  from = words.length;
});
$('text').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  e.preventDefault();
  if (e.ctrlKey) return done();
  document.execCommand('insertText', false, '\n');
});
$('text').addEventListener('blur', () => {
  editing = false;
  textAt = 0;
});
$('ask').addEventListener('submit', (e) => {
  e.preventDefault();
  const words = $('wish').value.trim();
  if (!words || state.asking) return;
  act('reword', words);
  $('wish').value = '';
  done();
});

// --- how it reads ------------------------------------------------------------------------------------------------
let wished = {}; // for the new text, or for what is selected: sent along with it
const without = (all) => Object.fromEntries(Object.entries(all).filter(([, v]) => v));
/** The same choices in two places: above the wish for what is still to come, and below a new text. */
function reads(box, styles, pick) {
  const pills = mannerPills({ styles, pick, opened: () => fade($('views')) }), help = make('p', { className: 'help' });
  $(box).append(pills.row, pills.sheet, help);
  return { set(choice, said) {
    const { manner } = state;
    $(box).hidden = !manner?.offers;
    if (!manner?.offers) return;
    pills.set({ offers: manner.offers, choice, tongue: manner.tongue, measured: box === 'textReads' && state.typing ? manner.measured : null });
    help.textContent = said;
  } };
}
const costs = (c) => (c.level || c.tone || c.length ? 'A level, tone or length asks OpenAI once.' : c.dialect ? 'Spelling and words of a dialect I change here, for nothing.' : '');
const ahead = reads('textReads', ['length', 'tone'], (patch) => {
  if (state.typing) return act('choose', patch);
  wished = without({ ...wished, ...patch });
  manner();
});
const fresh = reads('newReads', ['tone'], (patch) => {
  wished = without({ ...wished, ...patch });
  manner();
});
function manner() {
  const on = !!state.typing, choice = on ? state.manner?.choice || {} : wished;
  ahead.set(choice, on ? (state.manner?.held === 'rest' ? 'I’m writing the rest anew…' : 'For what is still to come. What stands there already stays.') : '');
  fresh.set(wished, costs(wished));
  $('held').hidden = state.manner?.held !== 'over'; // he has asked that, and a press is a yes
  $('overIt').hidden = on || !!state.left || !state.manner?.offers;
  $('over').disabled = !!state.starting;
}
$('held').addEventListener('click', () => act('held', true));
$('over').addEventListener('click', () => act('over', { choice: wished }));

// --- the rhythm ----------------------------------------------------------------------------------------------------
const some = (v, words) => words.find(([most]) => v <= most)[1];
const SLIDERS = [
  { key: 'speed', name: 'Speed', box: 'sliders', says: (v) => `${v} words a minute` },
  { key: 'slips', name: 'Slips', box: 'sliders', says: (v) => (v ? `about ${v} in 100 words` : 'none') },
  { key: 'thinks', name: 'Thinking pauses', box: 'sliders', says: (v) => some(v, [[0, 'none'], [20, 'hardly any'], [45, 'now and then'], [70, 'often'], [100, 'very often']]) },
  { key: 'steady', name: 'Steadiness', box: 'sliders2', says: (v) => some(v, [[25, 'in bursts'], [55, 'like most people'], [80, 'even'], [100, 'like a metronome']]) },
  { key: 'rephrase', name: 'Goes back for a better word', box: 'sliders2', says: (v) => some(v, [[0, 'never'], [25, 'now and then'], [60, 'often'], [100, 'very often']]) },
];
const KIND = { near: 'Key beside it', swap: 'Two swapped', twice: 'Typed twice', missed: 'Left out', word: 'Wrong word' };
let queued = null;
/** While it is being pulled, one step for each picture is enough. */
function tune(patch) {
  if (!queued) requestAnimationFrame(() => (act('tune', queued), (queued = null)));
  queued = { ...queued, ...patch };
}
const rows = SLIDERS.map((s) => {
  const id = `s-${s.key}`, says = make('output', { htmlFor: id }), input = make('input', { type: 'range', id, step: s.key === 'thinks' || s.key === 'steady' || s.key === 'rephrase' ? 5 : 1 });
  const show = (v) => {
    says.textContent = s.says(v);
    input.setAttribute('aria-valuetext', s.says(v));
    input.style.setProperty('--p', String((v - input.min) / (input.max - input.min || 1)));
  };
  input.addEventListener('input', () => {
    pulling = s.key;
    show(Number(input.value));
    tune({ [s.key]: Number(input.value) });
  });
  input.addEventListener('change', () => setTimeout(() => (pulling = ''), 200));
  $(s.box).append(make('div', { className: 'slider' }, make('label', { htmlFor: id }, make('b', { textContent: s.name })), says, input));
  return { ...s, set(v, [min, max]) {
    if (pulling === s.key || v === undefined) return;
    Object.assign(input, { min, max, value: v });
    show(v);
  } };
});
/** The same elements stay, so that the keyboard does not lose its place. */
function list(box, items, build) {
  const want = items.map((x) => x.key);
  for (const el of [...box.children]) if (!want.includes(el.dataset.v)) el.remove();
  items.forEach((x, i) => {
    let el = [...box.children].find((c) => c.dataset.v === x.key);
    if (!el) (el = build(x)).dataset.v = x.key;
    if (box.children[i] !== el) box.insertBefore(el, box.children[i] || null);
    x.fill?.(el);
  });
}
const mark = (box, value, what = 'aria-checked') => {
  const all = [...box.children].filter((b) => !b.disabled), chosen = all.find((b) => b.dataset.v === value);
  for (const b of box.children) b.setAttribute(what, String(b === chosen)), (b.tabIndex = b === (chosen || all[0]) ? 0 : -1);
};
function rhythm() {
  const { style } = state;
  list($('styles'), [...state.styles, ...(state.own ? [{ key: 'own', name: 'Yours' }] : [])], (s) => make('button', { className: 'chip', role: 'radio', textContent: s.name }));
  $('styles').classList.toggle('six', $('styles').children.length > 5);
  mark($('styles'), style.key);
  $('about').textContent = state.styles.find((s) => s.key === style.key)?.about || 'As you have set it. The named ones stay as they are.';
  for (const r of rows) r.set(style[r.key], state.limits[r.key] || [0, 100]);
  list($('kinds'), state.kinds.map((key) => ({ key })), ({ key }) => make('button', { className: 'chip', textContent: KIND[key] || key }));
  for (const b of $('kinds').children) b.setAttribute('aria-pressed', String(style.kinds?.[b.dataset.v] !== false));
  mark($('format'), style.format || 'along');
}
$('styles').addEventListener('click', (e) => e.target.dataset.v && act('style', e.target.dataset.v));
$('kinds').addEventListener('click', (e) => {
  const { v } = e.target.dataset;
  if (v) tune({ kinds: { ...state.style.kinds, [v]: state.style.kinds?.[v] === false } });
});
$('format').addEventListener('click', (e) => e.target.dataset.v && tune({ format: e.target.dataset.v }));
$('more').addEventListener('click', () => {
  const on = $('fine').hidden;
  $('fine').hidden = !on;
  $('more').setAttribute('aria-expanded', String(on));
  fade($('views'));
  if (on) $('fine').scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
});

// --- a new text --------------------------------------------------------------------------------------------------------
function size() {
  const words = $('fresh').value.split(/\s+/).filter(Boolean).length, ms = ($('fresh').value.trim().length / WORDS_IN_A_MINUTE / (state.style.speed || 60)) * 60e3;
  $('size').textContent = words ? `${words.toLocaleString('en')} ${words === 1 ? 'word' : 'words'}, ${minutes(ms).replace(' left', '')}` : '';
  $('start').disabled = !words || !!state.starting || !!state.typing;
  $('start').textContent = state.starting ? (state.aiming ? 'Click where it should go' : 'One moment') : state.typing ? 'One text is being typed already' : 'Start typing';
}
function places() {
  const all = [...state.places.map((p, i) => ({ key: p.id, name: p.title, note: p.no ? 'not for typing' : i ? '' : 'last used', no: p.no })), { key: 'click', name: 'Where I click next', note: '' }];
  // What they have chosen stays chosen; else it is the window they were in last.
  if (!picked || !all.some((p) => p.key === target && !p.no)) (target = all.find((p) => !p.no).key), (picked = false);
  list($('places'), all.map((p) => ({ ...p, fill: (el) => {
    el.disabled = !!p.no;
    el.title = p.no ? `This is ${p.no}` : '';
    el.children[0].textContent = p.name;
    el.children[1].textContent = p.note;
  } })), () => make('button', { className: 'place', role: 'radio' }, make('span'), make('small')));
  mark($('places'), target);
}
$('places').addEventListener('click', (e) => {
  const el = e.target.closest('.place');
  if (!el || el.disabled) return;
  target = el.dataset.v;
  picked = true;
  mark($('places'), target);
});
$('fresh').addEventListener('input', () => (size(), fade($('fresh'))));
$('start').addEventListener('click', () => {
  act('start', { text: $('fresh').value, window: target, ...(Object.keys(wished).length && { choice: wished }) });
});
$('goOn').addEventListener('click', () => act('left'));
$('forget').addEventListener('click', () => act('forget'));

// --- the three sides of it -----------------------------------------------------------------------------------------------
function turn(to, { focus = false } = {}) {
  view = to;
  for (const b of $('tabs').children) {
    const on = b.dataset.v === to;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
    $(`v-${b.dataset.v}`).hidden = !on;
    if (on && focus) b.focus();
  }
  $('honest').hidden = to !== 'new'; // it stands below what scrolls, so that it is always read
  if (to === 'text') text();
  if (to === 'new') act('places');
}
$('tabs').addEventListener('click', (e) => e.target.dataset.v && turn(e.target.dataset.v));
/** In a group of choices the arrow keys move along. */
for (const box of [$('tabs'), $('styles'), $('format'), $('places')]) box.addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...box.children].filter((b) => !b.disabled), at = all.indexOf(document.activeElement);
  if (!step || at < 0) return;
  e.preventDefault();
  const to = all[(at + step + all.length) % all.length];
  to.focus();
  to.click();
});

// --- the keyboard ------------------------------------------------------------------------------------------------------------
/** It comes here only for writing. */
document.addEventListener('pointerdown', (e) => {
  const box = e.target.closest('.input, .box');
  if (box && (box.id !== 'flow' || $('text').isContentEditable)) {
    keys = true;
    send('keys', true);
    // Beside the words is meant as well.
    if (box.id !== 'flow') return;
    if (!$('text').contains(e.target)) setTimeout(() => {
      $('text').focus();
      if (e.target.id !== 'done') getSelection().selectAllChildren($('text')), getSelection().collapseToEnd();
    });
  } else if (keys && !e.target.closest('input[type=range]')) done();
}, true);
/** Back to the document, where the typing goes on. */
function done() {
  keys = false;
  document.activeElement?.blur?.();
  send('keys', false);
}
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.isComposing) return;
  e.preventDefault();
  if (keys || document.hasFocus()) done();
});
api.on('pen:left', () => {
  keys = false;
  if (document.activeElement?.matches('.input, #fresh, #text')) document.activeElement.blur();
});
window.addEventListener('focus', () => (keys = true));

// --- what comes from the main process ----------------------------------------------------------------------------------------------
api.on('pen:source', (s) => ({ version, text: source } = s));
api.on('pen:now', (n) => {
  now = n;
  if (n.version === version) look();
});
api.on('pen:state', (s) => {
  const began = s.typing && !state.typing;
  state = s;
  if (!s.typing) (now = null), (lastPos = -1);
  document.documentElement.style.setProperty('--k', String(s.scale || 1));
  requestAnimationFrame(tell); // a size of its own does not tell the observer
  body.classList.toggle('is-small', !!s.small);
  body.classList.toggle('asking', !!s.asking);
  $('small').setAttribute('aria-label', s.small ? 'Show all controls' : 'Show less');
  setTip($('small'), s.small ? 'Show all' : 'Show less');
  if (began) {
    if (s.given) $('fresh').value = '';
    if (view === 'new') turn('rhythm');
  }
  if (s.note?.text && s.note.at !== seen) say(s.note.text, s.note.tone === 'no', 'answer'), (seen = s.note.at);
  $('note').hidden = !s.note?.text;
  $('note').textContent = s.note?.text || '';
  $('note').className = `note ${s.note?.tone || ''}`;
  $('left').hidden = !s.left || !!s.typing;
  if (s.left) $('leftWords').textContent = `${s.left.words.toLocaleString('en')} ${s.left.words === 1 ? 'word is' : 'words are'} left after “…${s.left.ends.trim().split(/\s+/).slice(-6).join(' ')}”${s.left.title ? ` in ${s.left.title}` : ''}.`;
  rhythm();
  manner();
  places();
  size();
  if (view === 'text' && !editing) text();
  look();
});
api.on('pen:view', (v) => ['rhythm', 'text', 'new'].includes(v) && turn(v));
api.on('pen:open', (o) => {
  turn(['rhythm', 'text', 'new'].includes(o.view) ? o.view : o.typing ? 'rhythm' : 'new');
  body.classList.add('shown');
  told = '';
  tell();
  say('Live typing controls');
});
api.on('pen:hide', () => {
  body.classList.remove('shown');
  clearAnnouncements();
});
api.on('settings', (s) => s?.accent && applyTheme(s.accent, s.look));
api.on('pen:size', ({ wide, high }) => {
  document.documentElement.style.setProperty('--wide', `${wide}px`);
  document.documentElement.style.setProperty('--high', `${high}px`);
});

// --- the window ----------------------------------------------------------------------------------------------------------------------
for (const id of ['play', 'back', 'stop', 'rest']) $(id).addEventListener('click', () => act(id));
$('close').addEventListener('click', () => send('close'));
$('small').addEventListener('click', () => send('small', !body.classList.contains('is-small')));
$('handle').addEventListener('keydown', (e) => {
  const [x, y] = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key] || [];
  if (x === undefined) return;
  e.preventDefault();
  send('nudge', { x, y });
});
const head = $('head');
head.addEventListener('pointerdown', (e) => {
  if (e.button || e.target.closest('.icon-btn')) return;
  head.setPointerCapture(e.pointerId);
  body.classList.add('dragging');
  send('grab');
});
for (const over of ['pointerup', 'pointercancel']) head.addEventListener(over, () => (body.classList.remove('dragging'), send('drop')));
const tell = () => {
  const r = panel.getBoundingClientRect();
  send('rect', { x: panel.offsetLeft, y: panel.offsetTop, width: Math.ceil(r.width), height: Math.ceil(r.height) });
};
new ResizeObserver(tell).observe(panel);
turn('new');
startTips();
send('ready');
