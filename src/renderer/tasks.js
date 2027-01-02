import { calm, lasts } from './ease.js';
import { say } from './live.js';
import { applyTheme } from './themes.js';
import { TIME, play, remember, scene, swapText } from './motion.js';
import { sheet } from './sheet.js';

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const send = (channel, data) => bobApi.send(`tasks:${channel}`, data);

let items = [], h12 = true, shown = false;
let byKeys = false; // the user came by keyboard, so the keyboard stays here
let fresh = new Set(); // cards to point out as soon as they are there
let editing = null, dragging = null, late = false; // a list that came while a card was in the user's hand
const cards = new Map(); // id -> { el, set(task) }
const gone = new Map(); // id -> { el, group, after } what was just deleted, with its undo
const rests = new Map(); // id -> { group, rank } of what was ticked off just now: it stays where it is for a moment
const REST_MS = 420; // whoever ticks off several has them all stay put until the last one; then they go together
const began = new Map(); // id -> when Bob started on it, or 0 when that was before this page was there

/** The window gets the keyboard only for a text field. Until it has it, pages hear nothing of a focus, so this asks for it. */
function typeInto(field) {
  field.focus();
  send('type', { on: true });
}

// ---------------------------------------------------------------- building ---
function make(tag, props = {}, ...children) {
  const { aria = {}, ...rest } = props;
  const el = Object.assign(document.createElement(tag), rest);
  for (const [k, v] of Object.entries(aria)) el.setAttribute(k === 'role' ? k : `aria-${k}`, v);
  el.append(...children);
  return el;
}
const icon = (name) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
};
const iconButton = (name, label, onclick, className = '') => make('button', { type: 'button', className: `icon-btn ${className}`, title: label, onclick, aria: { label } }, icon(name));
function ring() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('class', 'ring');
  svg.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 2; i++) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    for (const [k, v] of Object.entries({ cx: 16, cy: 16, r: 13 })) c.setAttribute(k, v);
    svg.append(c);
  }
  return svg;
}
const put = (el, text) => el.textContent !== text && (el.textContent = text);

// ------------------------------------------------------------------- words ---
const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'}`;
function span(ms) {
  const min = Math.round(ms / 60000);
  if (min < 1) return 'under a minute';
  if (min < 60) return `${min} min`;
  if (min < 120 && min % 60) return `${Math.floor(min / 60)} h ${min % 60} min`;
  if (min < 36 * 60) return `${Math.round(min / 60)} h`;
  return plural(Math.round(min / 1440), 'day');
}
const ago = (at) => (Date.now() - at < 50000 ? 'just now' : `${span(Date.now() - at)} ago`);
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
};
const clockOf = (ms) => {
  const d = new Date(ms), h = d.getHours(), m = d.getMinutes(), two = String(m).padStart(2, '0');
  if (!h12) return `${h}:${two}`;
  return !m && !(h % 12) ? (h ? 'noon' : 'midnight') : `${h % 12 || 12}${m ? `:${two}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};
/** Midnight, so many days from today. Not 24 hours a day, because of summer time. */
const dawn = (days = 0) => new Date(new Date().setHours(0, 0, 0, 0)).setDate(new Date().getDate() + days);
const day = (ms, options) => new Date(ms).toLocaleDateString('en-US', options);
/** A step of a goal is good until a day, and has no time at which anything would ring. @returns the midnight at which that day begins, or 0 */
const lastDay = (t) => (t.by ? +new Date(...t.by.split('-').map((n, i) => Number(n) - (i === 1))) : 0);
function goodUntil(t) {
  const at = lastDay(t);
  if (at < dawn()) return `was for ${at >= dawn(-1) ? 'yesterday' : day(at, at >= dawn(-6) ? { weekday: 'long' } : { month: 'short', day: 'numeric' })}`;
  return at < dawn(1) ? 'Today' : `by ${at < dawn(2) ? 'tomorrow' : day(at, at < dawn(7) ? { weekday: 'long' } : { month: 'short', day: 'numeric' })}`;
}
/** The chip at the end of a row: "3 PM", "Tomorrow, 9 AM", "Sun, 8 PM", "Jan 4, noon" */
function chipFor(t) {
  if (t.by && !t.done && !t.live && !t.next) return goodUntil(t);
  if (!t.next || t.done || t.live) return '';
  const at = clockOf(t.next);
  if (t.next < dawn(1)) return at.charAt(0).toUpperCase() + at.slice(1);
  if (t.next < dawn(2)) return `Tomorrow, ${at}`;
  return `${day(t.next, t.next < dawn(7) ? { weekday: 'short' } : { month: 'short', day: 'numeric', ...(t.next - Date.now() > 200 * 86400e3 && { year: 'numeric' }) })}, ${at}`;
}
const RESULT = { done: ['Done', ''], failed: ['Didn’t work', 'bad'], asked: ['Has a question', 'ask'], unanswered: ['Nobody answered', 'ask'], stopped: ['Stopped', 'none'], skipped: ['Skipped', 'none'], missed: ['Missed', 'ask'], limit: ['Not run', 'ask'] };

/** @returns [what stands over the title of something that is going on, the line under it] */
function lineFor(t) {
  const v = t.live, now = Date.now();
  if (v?.state === 'soon') return [`Starts in ${Math.max(1, Math.ceil((v.until - now) / 1000))} s`, ''];
  if (v?.state === 'waiting' || v?.state === 'locked') return ['', v.text];
  if (v?.state === 'asking') return ['Needs your OK', v.text];
  if (v?.state === 'running') return [v.of ? `Step ${Math.min(v.at, v.of)} of ${v.of}` : 'Working on it', v.text || ''];
  if (v?.state === 'ringing') return [v.text || (t.kind === 'timer' ? 'Time’s up' : 'It’s time'), ''];
  if (t.last?.how === 'missed') return ['', `Missed ${ago(t.last.at)}`];
  if (t.kind === 'timer') return ['', t.timer.ends ? t.when : `${t.when} · paused`];
  if (t.goalTitle && !t.when) return ['', t.goalTitle];
  if (!t.when) return ['', t.prompt ? 'Bob does it when you press play' : ''];
  if (!t.on || !t.next) return ['', t.when];
  // The chip says when; here stands what it leaves out.
  const at = ` at ${clockOf(t.next)}`, often = !t.repeats ? '' : t.when.endsWith(at) ? t.when.slice(0, -at.length) : t.when;
  const left = t.again ? `again in ${span(t.again - now)}` : t.next - now < 86400e3 && t.next < dawn(1) ? `in ${span(t.next - now)}` : '';
  const text = [often, left.replaceAll(' ', '\u00a0')].filter(Boolean).join(' · '); // the time left stays together when the line is full
  return ['', text.charAt(0).toUpperCase() + text.slice(1)];
}

// ------------------------------------------------------------------ groups ---
/** What is going on with it, or went wrong a while ago: that needs the user. */
function stateOf(t) {
  if (t.live) return t.live.state;
  const odd = t.done ? '' : t.last?.how;
  if (odd === 'missed') return 'missed';
  return ['failed', 'unanswered'].includes(odd) && (!t.repeats || Date.now() - t.last.at < 12 * 3600e3) ? 'failed' : '';
}
const GROUPS = { now: 'Now', today: 'Today', later: 'Later', whenever: 'Whenever', off: 'Switched off' };
function groupOf(t) {
  if (t.done) return 'done';
  if (stateOf(t) || t.kind === 'timer') return 'now';
  if (!t.on) return 'off';
  const at = t.next || lastDay(t);
  return at ? (at < dawn(1) ? 'today' : 'later') : t.when ? 'later' : 'whenever';
}
/** In "Now" the most urgent comes first. Within one rank the order is the user's own. */
const URGENT = { asking: 0, ringing: 0, soon: 1, running: 1, waiting: 2, locked: 2, '': 3, missed: 4, failed: 4 };
const rankOf = (t) => (groupOf(t) === 'now' ? URGENT[stateOf(t)] : 9);
/** Where a card stands in the list, which for a moment after the tick is still where it was. */
const seatOf = (t) => (t.done && rests.get(t.id)) || { group: groupOf(t), rank: rankOf(t) };
const alike = (a, b) => groupOf(a) === groupOf(b) && rankOf(a) === rankOf(b);

// ------------------------------------------------------------------- a card ---
/** Something for once has a tick; what repeats or is Bob's to do has a switch. */
const ticks = (t) => t.kind === 'todo' || (t.kind === 'reminder' && !t.repeats) || t.done;
const shape = (t) => `${t.kind}|${ticks(t)}|${t.repeats}`;
// A one-off job leaves the schedule even if the user stopped or skipped it.
const setAside = (t) => t.kind === 'job' && t.done && ['stopped', 'skipped'].includes(t.last?.how);

function card(t) {
  const { id } = t;
  let task = t;
  const el = make('li', { className: 'card ground' });
  el.dataset.id = id;
  const over = make('span', { className: 'over' }), title = make('span', { className: 'title' });
  const rest = make('span'), line = make('span', { className: 'line' }, ...(t.repeats ? [icon('again')] : []), rest);
  const when = make('span', { className: 'when' }), spent = make('span');
  const how = make('i'), what = make('span'), result = make('span', { className: 'result' }, how, what);
  const words = make('button', { type: 'button', className: 'words', onclick: () => (task.done ? null : edit(id)) }, title, line, result);

  const round = ticks(t);
  const mark = round
    ? make('button', { type: 'button', className: 'mark round', onclick: () => tick(task), aria: { role: 'checkbox' } }, icon('tick'), icon('bell'))
    : make(t.kind === 'timer' ? 'button' : 'span', { className: 'mark' }, ...(t.kind === 'timer' ? [ring(), icon('pause')] : [icon(t.kind === 'job' ? 'spark' : 'bell')]));
  if (round) mark.lastChild.classList.add('bell');
  if (t.kind === 'timer') mark.onclick = () => send('turn', { id, on: !task.on });

  const flip = make('button', { type: 'button', className: 'switch', onclick: () => {
    flip.setAttribute('aria-checked', String(!task.on)); // at once, the list follows
    send('turn', { id, on: !task.on });
  }, aria: { role: 'switch' } });
  const halt = make('span'), act = iconButton('stop', 'Stop', () => send(['running', 'asking'].includes(task.live?.state) ? 'stop' : 'skip', { id }), 'act');
  const run = iconButton('play', 'Do it now', () => send('run', { id }), 'run');
  const bin = iconButton('bin', 'Delete', () => remove(task), 'bin');
  const grip = iconButton('grip', 'Move with the arrow keys, or drag', null, 'grip');
  grip.onpointerdown = (e) => lift(e, el, grip);
  grip.onkeydown = (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    shift(id, step);
    grip.focus();
  };
  const extras = make('div', { className: 'extras' }, run, bin, grip);
  act.append(halt);
  const fill = make('i'), bar = make('div', { className: 'bar' }, fill), track = make('div', { className: 'track', aria: { hidden: 'true' } });
  const acts = make('div', { className: 'acts' });
  over.append(make('b'), spent);
  let drawnAs = ''; // a card of another make has its words elsewhere: then the old ones fade and the new ones come
  const row = make('div', { className: 'row' }, mark, over, words, when, act, ...(round || t.kind === 'timer' ? [] : [flip]), extras);
  el.append(row, bar, track, make('div', { className: 'live' }, acts));

  let buttons = '', shownAs = '';
  const button = (text, channel, more = {}, main = false) => make('button', { type: 'button', className: main ? 'main' : '', textContent: text, onclick: () => send(channel, { id, ...more }) });
  function set(next) {
    task = next;
    const v = stateOf(next), hero = ['running', 'asking', 'ringing', 'soon'].includes(v);
    const keep = ['fresh', 'still', 'fading', 'editing', 'lifted', 'travels'].filter((c) => el.classList.contains(c)), ticked = next.done && rests.has(id), before = drawnAs;
    drawnAs = `${hero ? 'hero' : next.kind === 'timer' ? 'timer' : 'row'}${el.classList.contains('editing') ? ' editing' : ''}`;
    const other = before && before !== drawnAs, word = other || !before ? put : swapText;
    if (other || (v !== shownAs && buttons)) for (const part of el.children) remember(part);
    shownAs = v;
    if (el.classList.contains('ticked') && next.done && !ticked && !other) play(title, [{ transformOrigin: '0 50%', transform: 'scale(1.15)' }, { transformOrigin: '0 50%', transform: 'none' }], { time: TIME.move }); // it becomes smaller on its way
    row.dataset.as = drawnAs;
    el.className = ['card ground', next.kind, v, hero ? 'hero' : '', next.done ? (ticked ? 'ticked' : 'done') : '', next.on || next.done ? '' : 'off', el.contains(flip) ? 'has-switch' : '', ...keep].filter(Boolean).join(' ');
    word(title, next.title);
    const stopped = !!setAside(next);
    el.classList.toggle('set-aside', stopped);
    const r = next.kind === 'job' && !next.live && (!next.done || stopped) && next.last && RESULT[next.last.how];
    result.hidden = !next.offer && (!r || next.last.how === 'missed');
    if (next.offer) {
      result.className = 'result';
      put(how, '');
      word(what, 'Is this one for me? Say “you do it”');
      result.title = '';
    } else if (r) {
      result.className = `result ${r[1]}`;
      word(how, `${r[0]} ${ago(next.last.at)}`);
      word(what, !stopped && next.last.text ? `  ${next.last.text}` : '');
      result.title = next.last.text;
    }
    time(word);
    mark.setAttribute('aria-label', stopped ? `Reopen ${next.title}, ${RESULT[next.last.how][0]}` : round ? next.title : next.kind === 'timer' ? `${next.on ? 'Pause' : 'Go on with'} ${next.title}` : '');
    if (round) {
      mark.firstChild.firstChild.setAttribute('href', stopped ? '#i-again' : '#i-tick');
      mark.removeAttribute('aria-busy');
      if (stopped) {
        mark.removeAttribute('role');
        mark.removeAttribute('aria-checked');
      } else {
        mark.setAttribute('role', 'checkbox');
        mark.setAttribute('aria-checked', String(!!next.done));
      }
      if (!next.done) delete row.dataset.completed;
    }
    if (next.kind === 'timer') mark.lastChild.firstChild.setAttribute('href', next.live ? '#i-bell' : next.on ? '#i-pause' : '#i-play');
    flip.setAttribute('aria-checked', String(next.on));
    flip.setAttribute('aria-label', next.title);
    const busy = ['running', 'asking', 'waiting', 'locked'].includes(v);
    act.hidden = !busy;
    act.title = ['running', 'asking'].includes(v) ? 'Stop' : 'Not now';
    act.firstChild.firstChild.setAttribute('href', act.title === 'Stop' ? '#i-stop' : '#i-close');
    put(halt, act.title === 'Stop' ? 'Stop' : '');
    act.setAttribute('aria-label', `${act.title}: ${next.title}`);
    run.hidden = !next.prompt || !!next.done || !!next.live;
    grip.hidden = !!next.done;
    extras.hidden = busy;
    for (const [b, what] of [[run, 'Do it now'], [bin, 'Delete'], [grip, 'Move, with the arrow keys or by dragging']]) b.setAttribute('aria-label', `${what}: ${next.title}`);

    const want = v === 'ringing' ? `ring ${next.repeats}` : ['soon', 'missed', 'failed'].includes(v) ? `${v} ${next.kind}` : '';
    if (want !== buttons) {
      buttons = want;
      acts.replaceChildren(
        ...(v === 'ringing' ? [button(next.kind === 'timer' ? 'Stop' : 'Done', 'done', {}, true), button(next.kind === 'timer' ? '1 more minute' : '10 min', 'snooze', { ms: next.kind === 'timer' ? 60e3 : 600e3 }), button(next.kind === 'timer' ? '5 more' : '1 hour', 'snooze', { ms: next.kind === 'timer' ? 300e3 : 3600e3 })] : []),
        ...(v === 'soon' ? [button('Start now', 'now', {}, true), button('Not this time', 'skip')] : []),
        ...(v === 'failed' ? [button('Try again', 'run')] : []),
        ...(v === 'missed' ? (next.kind === 'job' ? [button('Do it now', 'run', {}, true), button('Leave it', 'skip')] : [button('Done', 'done', {}, true), button('In an hour', 'snooze', { ms: 3600e3 })]) : []),
      );
    }
    if (v === 'soon') {
      const left = Math.max(0, next.live.until - Date.now());
      if (fill.dataset.until !== String(next.live.until)) {
        fill.dataset.until = next.live.until;
        fill.style.cssText = `--from: ${left / next.live.of}; --left: ${left}ms; animation-duration: ${left}ms`;
      }
    } else if (v === 'running') {
      fill.dataset.until = '';
      const { at, of } = next.live, parts = of > 1 && of <= 12 ? of : 0; // more would be crumbs
      bar.classList.toggle('unsure', !of);
      bar.hidden = !!parts;
      fill.style.cssText = of ? `--part: ${Math.max(0.04, (at - 0.5) / of)}` : '';
      while (track.children.length > parts) track.lastChild.remove();
      while (track.children.length < parts) track.append(make('i'));
      [...track.children].forEach((x, i) => {
        x.className = i + 1 < at ? 'past' : i + 1 === at ? 'now' : '';
        x.style.setProperty('--k', `${Math.round((100 * i) / parts)}%`);
      });
    } else bar.hidden = false;
    track.hidden = v !== 'running' || !track.children.length;
  }
  /** What changes while nothing happens. */
  function time(word = put) {
    const [a, b] = lineFor(task), busy = began.get(id);
    const end = task.kind === 'timer' && !task.live ? clock(task.timer.ends ? task.timer.ends - Date.now() : task.timer.left) : chipFor(task);
    over.hidden = !a;
    when.hidden = !end;
    line.hidden = !b || !!task.done;
    word(over.firstChild, a);
    put(spent, busy ? clock(Date.now() - busy) : '');
    word(rest, b);
    (task.kind === 'timer' ? put : word)(when, end); // its seconds are read, not watched
    line.classList.toggle('late', task.last?.how === 'missed' && !task.live);
    words.setAttribute('aria-label', [task.title, a, end, b, task.on || task.done ? '' : 'Off', result.hidden ? '' : result.textContent, task.done ? '' : 'Edit'].filter(Boolean).join('. '));
    if (task.kind === 'timer') {
      const left = task.timer.ends ? task.timer.ends - Date.now() : task.timer.left;
      mark.firstChild.lastChild.style.strokeDashoffset = String(81.7 * (1 - Math.max(0, Math.min(1, left / task.timer.ms))));
    } else if (!result.hidden && !task.offer && task.last) put(how, `${RESULT[task.last.how][0]} ${ago(task.last.at)}`);
  }
  set(t);
  return { el, set, time, shape: shape(t), words, mark, row };
}

// ---------------------------------------------------------------- the list ---
/** Everything that can move by itself, each before what is in it. */
const parts = () => [$('empty'), ...document.querySelectorAll('.group, .label, .group > ul, .card, .gone, .card > *'), $('footer'), $('hint'), $('add'), $('told')];
const panel = sheet($('panel'), {
  scroll: $('scroll'), rows: parts, frame: (el) => el.matches('.group, ul, footer'), row: (el) => el.matches('.card, .gone'),
  key: (el) => (el.matches('.card') ? `card ${el.dataset.id}` : el.matches('.row') ? `row ${el.parentElement.dataset.id} ${el.dataset.as}` : el),
});
/** Does something to the layout and lets everything glide to its new place. */
function glide(change) {
  panel.soft(change);
  edges();
}

const lists = {}; // the name of a group -> its list
for (const [name, text] of Object.entries(GROUPS)) {
  const id = `g-${name}`;
  lists[name] = make('ul', { className: 'ground', aria: { labelledby: id } });
  const box = make('section', { className: 'group', hidden: true }, make('header', { className: 'label' }, make('h2', { id, textContent: text }), make('i', { aria: { hidden: 'true' } })), lists[name]);
  box.dataset.group = name;
  $('list').append(box);
}
lists.done = $('finished');
lists.done.classList.add('ground');

function render() {
  if (dragging) return void (late = true);
  late = false;
  const focus = document.activeElement, active = focus?.closest?.('.card')?.dataset.id;
  // Moving a card between lists removes focus. A keyboard user ticking off
  // a list can keep going at the next checkbox without visiting Done.
  const wasTick = focus?.matches('.mark.round');
  const checks = wasTick && byKeys ? [...$('list').querySelectorAll('.mark.round')] : [];
  const at = checks.indexOf(focus);
  const moving = [];
  glide(() => {
    const seen = new Set(items.map((t) => t.id));
    for (const [id, c] of cards) {
      if (seen.has(id)) continue;
      c.el.remove();
      cards.delete(id);
      if (editing?.id === id) editing = null;
    }
    const groups = Object.fromEntries(Object.keys(lists).map((name) => [name, []]));
    for (const id of rests.keys()) if (!items.find((t) => t.id === id)?.done) rests.delete(id);
    for (const t of [...items].sort((a, b) => seatOf(a).rank - seatOf(b).rank)) {
      const { group } = seatOf(t);
      let c = cards.get(t.id);
      const from = c?.el.parentElement;
      if (c && c.shape !== shape(t) && editing?.id !== t.id) {
        for (const part of c.el.children) remember(part); // another card takes its place: this one's words fade as it looked
        c.el.remove();
        c = null;
      }
      if (c) c.set(t);
      else cards.set(t.id, (c = card(t)));
      if (shown && from && from !== lists[group]) moving.push(c.el);
      groups[group].push(c.el);
    }
    const past = groups.done.length, mixed = items.some(setAside);
    put($('pastTitle'), mixed ? 'Past tasks' : 'Done');
    groups.done.splice(30);
    // The undo of a deleted card stands where the card was.
    for (const g of gone.values()) groups[g.group].splice(groups[g.group].findIndex((el) => el.dataset.id === g.after) + 1, 0, g.el);
    for (const [name, els] of Object.entries(groups)) {
      arrange(lists[name], els);
      const box = lists[name].closest('.group'), n = els.filter((el) => el.dataset.id).length;
      box.hidden = !els.length;
      if (els.length) swapText(box.querySelector('.label i'), n > 1 ? String(name === 'done' ? past : n) : '');
    }
    $('clear').hidden = !past && groups.done.length > 0; // without any the whole part goes, and its button as it was
    // The next thing today is the one to look out for.
    const next = items.filter((t) => groupOf(t) === 'today').sort((a, b) => a.next - b.next)[0]?.id;
    for (const [id, c] of cards) c.el.classList.toggle('next', id === next);
    const open = Object.entries(groups).some(([name, els]) => name !== 'done' && els.length);
    $('empty').hidden = open;
    $('empty').classList.toggle('done-all', !!past);
    put($('emptyTitle'), past && !mixed ? 'All done' : 'All clear');
    put($('emptyText'), past ? 'Nothing else is on your list.' : 'Tell me what to remember, or what to do for you and when.');
    for (const el of moving) {
      el.classList.add('travels');
      clearTimeout(el.lands);
      el.lands = setTimeout(() => el.classList.remove('travels'), calm() ? 0 : TIME.move);
    }
  });
  today();
  if (at >= 0 && $('finished').contains(focus)) {
    const open = $('list').querySelectorAll('.mark.round');
    (open[at] || open[at - 1] || $('text')).focus();
  } else if (active && !document.activeElement?.closest?.('.card')) {
    const card = cards.get(active);
    (card ? (wasTick && card.mark.matches('button') ? card.mark : card.words) : $('text')).focus();
  }
  point();
}
/** The head: which day it is, and how far this day has come. Timers do not count, they are gone once they have rung. */
function today() {
  const now = Date.now(), from = dawn();
  const left = items.filter((t) => t.kind !== 'timer' && ['now', 'today'].includes(groupOf(t))).length;
  const did = items.filter((t) => (t.done ? t.done >= from && !setAside(t) : t.last?.how === 'done' && t.last.at >= from && !['now', 'today'].includes(groupOf(t)))).length;
  const all = left + did, ring = $('ring');
  put($('day'), day(now, { weekday: 'long' }));
  swapText($('date'), [day(now, { month: 'long', day: 'numeric' }), left ? `${left} to go` : did ? `${did} done today` : items.length ? 'nothing due today' : ''].filter(Boolean).join(' · '));
  ring.className = `today ${all ? (left ? '' : 'full') : 'none'}`;
  ring.style.setProperty('--part', all ? did / all : 0);
  swapText($('share'), all ? `${did}/${all}` : '');
  ring.setAttribute('aria-label', all ? `${did} of ${all} done today` : 'Nothing due today');
}
function arrange(ul, els) {
  els.forEach((el, i) => ul.children[i] !== el && ul.insertBefore(el, ul.children[i] || null));
  while (ul.children.length > els.length) ul.lastChild.remove();
}

/** Points out new and changed cards. Those that come in with the panel only light up, and once it is there: all at a time is twice the drawing, and it stutters. */
function point(still = false) {
  if (!shown) return;
  let first = null;
  for (const id of fresh) {
    const c = cards.get(id);
    if (!c) continue;
    first ||= c.el;
    if (coming) continue;
    fresh.delete(id);
    clearTimeout(c.glow);
    c.el.classList.remove('fresh', 'fading');
    c.el.classList.toggle('still', still);
    void c.el.offsetWidth;
    c.el.classList.add('fresh');
    c.glow = setTimeout(() => c.el.classList.add('fading'), 1260);
    c.el.onanimationend = (e) => e.animationName === 'glow' && c.el.classList.remove('fresh', 'still', 'fading');
  }
  first?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
}

function tick(t) {
  const { mark } = cards.get(t.id);
  if (mark.hasAttribute('aria-busy')) return;
  mark.setAttribute('aria-busy', 'true');
  send('tick', { id: t.id, done: !t.done });
}

/** A stopped or skipped one-off job can also move to Done. Only its result
 * tells us whether it succeeded. An ordinary check needs a new tick. */
function finished(before, t) {
  if (!before || before.done || t.kind === 'timer') return false;
  if (t.kind === 'job') return t.last?.how === 'done' && t.last.at !== before.last?.at;
  return !!t.done;
}
function celebrate(el) {
  if (!el?.isConnected || calm()) return;
  el.dataset.completed = el.closest('.ticked') ? 'here' : ''; // where it was ticked its tick has been drawn already
  clearTimeout(el.settles);
  el.settles = setTimeout(() => delete el.dataset.completed, 900);
}

/** Where the undo of a card belongs. */
const whereIs = (id) => {
  const el = cards.get(id)?.el;
  return { group: el?.closest('.group')?.dataset.group || 'whenever', after: el?.previousElementSibling?.dataset.id || '' };
};
/** The line that runs down beside an undo stands still where it is, for as long as it is still seen going. */
const stop = (line) => (line.style.transform = getComputedStyle(line).transform);
function remove(t) {
  const el = cards.get(t.id)?.el;
  const undo = make('button', { type: 'button', className: 'link', textContent: 'Undo', aria: { label: `Undo, bring back ${t.title}` }, onclick: () => {
    stop(line);
    gone.delete(t.id);
    fresh.add(t.id);
    send('undo', { id: t.id });
  } });
  const line = make('i');
  const row = make('li', { className: 'gone' }, make('span', { textContent: `Deleted “${t.title}”` }), undo, line);
  line.onanimationend = () => {
    gone.delete(t.id);
    render();
  };
  gone.set(t.id, { el: row, ...whereIs(t.id) });
  const keys = el?.contains(document.activeElement) && document.activeElement.matches(':focus-visible');
  items = items.filter((x) => x.id !== t.id);
  send('remove', { id: t.id });
  render();
  if (keys) undo.focus();
  say(`Deleted ${t.title}. You can undo that.`);
}

// ---------------------------------------------------------- another order ---
function shift(id, step) {
  const own = items.find((t) => t.id === id), open = items.filter((t) => alike(t, own));
  const from = open.findIndex((t) => t.id === id), to = from + step;
  if (to < 0 || to >= open.length) return say(step < 0 ? 'Already at the top' : 'Already at the bottom');
  place(id, step < 0 ? open[to].id : after(open[to].id, id));
  say(`${open[from].title}, ${to + 1} of ${open.length}`);
}
/** The one that follows this one in the whole list, without the one that is being moved. */
const after = (id, moved) => {
  const rest = items.filter((t) => t.id !== moved);
  return rest[rest.findIndex((t) => t.id === id) + 1]?.id || null;
};
function place(id, before) {
  const t = items.find((x) => x.id === id);
  items = items.filter((x) => x !== t);
  const at = before ? items.findIndex((x) => x.id === before) : -1;
  items.splice(at < 0 ? items.length : at, 0, t);
  send('move', { id, before });
  render();
}

/** Picks a card up by its grip; the others make room under it. It stays in its group, as that comes from its time. */
function lift(e, el, grip) {
  if (e.button) return;
  e.preventDefault();
  const box = $('scroll');
  const ul = el.parentNode, own = items.find((t) => t.id === el.dataset.id);
  const all = [...ul.querySelectorAll('.card')].filter((x) => alike(items.find((t) => t.id === x.dataset.id), own));
  const from = all.indexOf(el), tops = all.map((x) => x.offsetTop), talls = all.map((x) => x.offsetHeight);
  const step = el.offsetHeight + (parseFloat(getComputedStyle(ul).rowGap) || 0), y0 = e.clientY, s0 = box.scrollTop;
  let to = from, y = y0, frame;
  grip.setPointerCapture(e.pointerId);
  dragging = { el };
  el.classList.add('lifted');
  all.forEach((x) => x !== el && (x.style.transition = calm() ? '' : 'transform var(--d-move) var(--glide)'));
  const draw = () => {
    const r = box.getBoundingClientRect();
    if (y > r.bottom - 34) box.scrollTop += 6;
    else if (y < r.top + 34) box.scrollTop -= 6;
    const by = Math.max(-tops[from] - 4, y - y0 + box.scrollTop - s0);
    el.style.transform = `translateY(${by}px) scale(1.015)`;
    const mid = tops[from] + by + talls[from] / 2;
    to = from;
    while (to < all.length - 1 && mid > tops[to + 1] + talls[to + 1] / 2) to++;
    while (to > 0 && mid < tops[to - 1] + talls[to - 1] / 2) to--;
    all.forEach((x, i) => i !== from && (x.style.transform = i > from && i <= to ? `translateY(${-step}px)` : i < from && i >= to ? `translateY(${step}px)` : ''));
    frame = requestAnimationFrame(draw);
  };
  draw();
  grip.onpointermove = (m) => (y = m.clientY);
  const end = (cancelled) => {
    cancelAnimationFrame(frame);
    grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
    panel.begin(); // from where they are seen now they go on
    all.forEach((x) => (x.style.transform = x.style.transition = ''));
    el.classList.remove('lifted');
    dragging = null;
    if (!cancelled && to !== from) {
      const rest = all.filter((x) => x !== el);
      rest.splice(to, 0, el);
      place(el.dataset.id, rest[to + 1]?.dataset.id || after(rest[to - 1].dataset.id, el.dataset.id));
      say(`${items.find((t) => t.id === el.dataset.id)?.title}, ${to + 1} of ${all.length}`);
    } else render();
  };
  grip.onpointerup = () => end(false);
  grip.onpointercancel = () => end(true);
}

// ----------------------------------------------------------------- editing ---
// Add and Edit can both have a preview in flight. Each listens only for its own latest answer.
let asks = 0, adding = 0;

function edit(id) {
  if (editing?.id === id) return;
  const t = items.find((x) => x.id === id);
  if (!t || t.live || t.done) return;
  if (editing) return editing.close(true, { next: id });
  const c = cards.get(id);
  let pending = 0, requested = null, ok = true;
  const title = make('input', { value: t.title, maxLength: 140, spellcheck: false, aria: { label: 'Title' } });
  const timer = t.kind === 'timer', label = timer ? 'How long' : 'When';
  const when = make('input', { value: t.when, maxLength: 200, placeholder: timer ? 'Try “10 minutes”' : 'No time. Try “tomorrow at 3”', spellcheck: false, aria: { label, describedby: 'time-preview' } });
  const does = make('textarea', { value: t.prompt, rows: 2, maxLength: 2000, spellcheck: false, placeholder: 'Empty: I only remind you' });
  const means = make('b', { id: 'time-preview', className: 'means', aria: { live: 'polite' } });
  const doesBox = make('label', { hidden: !t.prompt }, 'What Bob does', does);
  const let_ = make('button', { type: 'button', className: 'link', textContent: 'Let Bob do it', hidden: !!t.prompt || t.kind === 'timer', onclick: () => {
    requested = null;
    doesBox.hidden = false;
    let_.hidden = true;
    does.value ||= title.value;
    typeInto(does);
  } });
  const form = make('form', { className: 'edit', onsubmit: (e) => {
    e.preventDefault();
    close(true);
  } },
    title,
    make('label', {}, make('span', {}, label, means), when),
    doesBox,
    make('div', { className: 'foot' }, let_, make('span', { className: 'gap' }), make('button', { type: 'button', className: 'link', textContent: 'Cancel', onclick: () => close(false) }), make('button', { className: 'save', textContent: 'Save' })));
  form.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close(false);
    } else if (e.key === 'Enter' && e.target === does && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      close(true);
    }
  };
  // A keystroke after Save cancels that request. Never commit a different draft.
  form.addEventListener('input', () => { requested = null; }, true);
  function explain(valid, text) {
    ok = valid;
    means.textContent = text;
    means.classList.toggle('bad', !ok);
    when.setAttribute('aria-invalid', String(!ok));
  }
  when.oninput = () => {
    pending = 0;
    explain(true, '');
    if (when.value.trim() === t.when) return;
    pending = ++asks;
    send('preview', { n: pending, text: when.value, field: timer ? 'span' : 'when' });
  };
  function preview(p) {
    if (!pending || p.n !== pending) return;
    pending = 0;
    explain(p.ok, p.text);
    if (requested) close(true, requested);
  }
  function close(keep, { next, away } = {}) {
    if (editing?.form !== form) return;
    if (keep && pending) {
      requested = { next, away };
      means.textContent = 'Checking…';
      if (next) when.focus(); // Escape can still cancel while the other card waits.
      return;
    }
    requested = null;
    if (keep && !ok) {
      // Keep the draft through a blur or hide, without taking the keyboard back.
      if (!away) {
        typeInto(when);
        when.closest('label').scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    editing = null;
    const inside = form.contains(document.activeElement);
    glide(() => {
      form.remove();
      c.el.classList.remove('editing');
    });
    if (keep) send('edit', { id, title: title.value, when: when.value, prompt: doesBox.hidden ? '' : does.value });
    if (inside && !next && !away) {
      if (byKeys) c.words.focus();
      else send('type', { on: false });
    }
    render();
    if (next) edit(next);
  }
  editing = { id, form, close, preview };
  glide(() => {
    c.el.append(form);
    c.el.classList.add('editing');
  });
  typeInto(title);
  title.setSelectionRange(title.value.length, title.value.length);
  form.scrollIntoView({ block: 'nearest' });
}

// --------------------------------------------------------------- adding one ---
const KIND = { todo: 'To-do', reminder: 'Reminder', job: 'Bob does it', timer: 'Timer' };
let toldTimer, readTimer;
function tell(text, className = '', bold = '') {
  clearTimeout(toldTimer);
  if (!text && !bold) remember($('told'));
  const change = () => {
    $('told').className = `told ${className}`;
    swapText($('told'), [...(bold ? [make('b', { textContent: bold })] : []), ...(text ? [text] : [])]);
  };
  $('told').textContent === `${bold}${text}` ? change() : glide(change);
  clearTimeout(readTimer);
  if (text || bold) readTimer = setTimeout(() => say(`${bold} ${text}`), 700); // once they pause, and not at every letter
}
$('text').oninput = () => {
  const text = $('text').value;
  $('add').classList.toggle('typed', !!text.trim());
  adding = 0;
  if (!text.trim()) return tell('');
  adding = ++asks;
  send('preview', { n: adding, text });
};
$('add').onsubmit = (e) => {
  e.preventDefault();
  const text = $('text').value.trim();
  if (!text) return;
  send('add', { text });
  adding = 0;
  $('text').value = '';
  $('add').classList.remove('typed');
  tell('');
};
const IDEAS = [['bell', 'Remind me to call Sam at 3'], ['spark', 'Every weekday at 9, check my email'], ['clock', 'Set a timer for 10 minutes']];
$('ideas').replaceChildren(...IDEAS.map(([sign, text]) => make('button', { type: 'button', onclick: () => {
  $('text').value = text;
  typeInto($('text'));
  $('text').oninput();
} }, icon(sign), make('span', { textContent: text }))));

// ------------------------------------------------------------------- sound ---
let audio;
const TUNES = { reminder: [[659, 0], [988, 0.13], [1319, 0.26]], timer: [[880, 0], [1175, 0.12], [880, 0.42], [1175, 0.54], [880, 0.84], [1175, 0.96]], job: [[784, 0], [1047, 0.1]] };
/** Two or three soft bells, so that a reminder is heard before it is spoken. */
function chime(kind) {
  audio ||= new AudioContext();
  const start = audio.currentTime + 0.03;
  for (const [hz, at] of TUNES[kind] || TUNES.reminder) {
    for (const [times, loud] of [[1, 0.13], [2.76, 0.028]]) {
      const tone = audio.createOscillator(), gain = audio.createGain();
      tone.frequency.value = hz * times;
      gain.gain.setValueAtTime(0, start + at);
      gain.gain.linearRampToValueAtTime(loud, start + at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + at + 0.9 / times);
      tone.connect(gain).connect(audio.destination);
      tone.start(start + at);
      tone.stop(start + at + 1);
    }
  }
}

// ------------------------------------------------------- the panel as a whole ---
/** Tells the main process which part of the window is real. */
let sent = '';
function report() {
  const el = $('panel');
  const rect = { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
  if (JSON.stringify(rect) === sent) return;
  sent = JSON.stringify(rect);
  send('rect', rect);
}
new ResizeObserver(() => {
  report();
  edges();
}).observe($('panel'));
/** The list fades out where there is more of it. */
function edges() {
  const box = $('scroll');
  box.classList.toggle('above', box.scrollTop > 4);
  box.classList.toggle('more', box.scrollHeight - box.clientHeight - box.scrollTop > 4);
}
$('scroll').onscroll = edges;

const head = $('head');
head.onpointerdown = (e) => {
  if (e.button || e.target.closest('.icon-btn')) return;
  e.preventDefault(); // no text field loses the keyboard over it
  head.setPointerCapture(e.pointerId);
  head.classList.add('dragging');
  send('grab');
};
head.onpointerup = head.onpointercancel = () => {
  if (!head.classList.contains('dragging')) return;
  head.classList.remove('dragging');
  send('drop');
};
$('handle').onkeydown = (e) => {
  const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!by) return;
  e.preventDefault();
  e.stopPropagation();
  const far = e.shiftKey ? 80 : 20;
  send('nudge', { x: by[0] * far, y: by[1] * far });
};
$('close').onclick = () => send('close');
$('pin').onclick = () => send('pin', { on: $('pin').getAttribute('aria-pressed') !== 'true' });
$('clear').onclick = () => send('clear');
$('autostart').onclick = () => send('autostart');

const isField = (el) => !!el?.matches?.('input, textarea');
document.addEventListener('pointerdown', () => (byKeys = false), true);
document.addEventListener('click', (e) => {
  const field = isField(e.target) ? e.target : e.target.closest('label')?.control;
  if (isField(field)) typeInto(field);
  else if (!editing && !byKeys) send('type', { on: false }); // pointer users are done typing, keyboard users keep their place
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') byKeys = true;
  if (e.key === 'Escape') {
    if ($('text').value && document.activeElement === $('text')) {
      $('text').value = '';
      $('text').oninput();
    } else if (byKeys) send('close');
    else {
      document.activeElement?.blur();
      send('type', { on: false });
    }
    return;
  }
  const at = document.activeElement?.closest('.card, .gone');
  const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
  if (step && (!isField(document.activeElement) || document.activeElement === $('text'))) {
    const all = [...document.querySelectorAll('#list .words, #finished .words')];
    const i = at ? all.indexOf(at.querySelector('.words')) + step : step < 0 ? all.length - 1 : 0;
    e.preventDefault();
    byKeys = true;
    (all[i] || (step > 0 ? $('text') : all[0]))?.focus();
  } else if (e.key === 'Delete' && at?.matches('.card') && !isField(document.activeElement)) remove(items.find((t) => t.id === at.dataset.id));
});

// ------------------------------------------------------ from the main process ---
const on = (channel, fn) => bobApi.on(`tasks:${channel}`, fn);
const pinned = (yes) => {
  $('pin').setAttribute('aria-pressed', String(yes));
  $('pin').title = yes ? 'Let it close by itself' : 'Keep it open';
  $('pin').setAttribute('aria-label', 'Keep it open');
};
let resting;
let heard = false; // the list has come at least once
on('list', (l) => {
  const first = !heard;
  const before = shown && heard ? new Map(items.map((t) => [t.id, t])) : null;
  const completed = [];
  heard = true;
  ({ items, h12 } = l);
  for (const t of items) {
    const was = before?.get(t.id);
    if (finished(was, t)) completed.push(t.id);
    if (was && !!was.done !== !!t.done && cards.get(t.id)?.mark.hasAttribute('aria-busy')) say(`${t.title}, ${t.done ? 'done' : 'open again'}`);
    if (!['running', 'asking'].includes(t.live?.state)) began.delete(t.id);
    else if (!began.has(t.id)) began.set(t.id, first ? 0 : Date.now());
  }
  // What comes back needs no undo any more.
  for (const t of items) gone.delete(t.id);
  pinned(l.pinned);
  if (shown && !byKeys && !calm()) for (const id of completed) { // with the keyboard one goes on to the next at once
    const was = before.get(id), box = cards.get(id)?.el.closest('.group')?.dataset.group;
    if (ticks(was) && box && box !== 'done') rests.set(id, { group: box, rank: rankOf(was) });
  }
  if (rests.size && completed.length) {
    clearTimeout(resting);
    resting = setTimeout(() => (rests.clear(), render()), REST_MS);
  }
  glide(() => {
    $('hint').hidden = !l.autostart;
    render();
  });
  if (completed.length && !dragging) {
    for (const id of completed) celebrate(cards.get(id)?.row);
    celebrate($('ring'));
  }
});
let beat, coming = 0; // the timer of the panel's way in
const resume = () => (editing?.form.querySelector('[aria-invalid="true"]') || $('text')).focus();
on('show', ({ ids, pinned: yes, keyboard }) => {
  const opening = !shown;
  shown = true;
  ids.forEach((id) => fresh.add(id));
  pinned(yes);
  clearInterval(beat);
  const pulse = () => cards.forEach((c) => c.time());
  beat = setInterval(pulse, 1000);
  pulse();
  today();
  report();
  if (opening) {
    $('scroll').scrollTop = 0;
    coming = setTimeout(() => {
      coming = 0;
      point(true);
    }, 480);
    // The first frame draws the cards, which takes longest. The way in starts after it, so that it does not stutter.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!shown) return;
      root.classList.add('shown');
      panel.show();
      scene(null, [...document.querySelectorAll('#empty, .group')].filter((el) => el.offsetParent));
      // Stop trying as soon as the user moves focus, or once the opening transition is over.
      const until = performance.now() + 300;
      function focusTask() {
        if (!shown || !byKeys || document.activeElement !== document.body) return;
        resume();
        if (document.activeElement === document.body && performance.now() < until) requestAnimationFrame(focusTask);
      }
      focusTask();
    }));
  } else if (keyboard) resume();
  if (keyboard) byKeys = true;
  point();
});
on('hide', () => {
  shown = byKeys = false;
  clearInterval(beat);
  clearTimeout(coming);
  coming = 0;
  root.classList.remove('shown', 'near');
  panel.hide();
  editing?.close(true, { away: true });
  document.activeElement?.blur();
  sent = '';
});
on('hover', (yes) => root.classList.toggle('near', yes));
on('typed', () => {
  // The keyboard has gone elsewhere; what was being edited is kept.
  editing?.close(true, { away: true });
  byKeys = false;
  if (isField(document.activeElement)) document.activeElement.blur();
});
on('place', ({ max }) => root.style.setProperty('--max', `${max}px`));
on('pinned', pinned);
on('preview', (p) => {
  if (p.n !== adding) return editing?.preview(p);
  adding = 0;
  if (!$('text').value.trim()) return;
  if (!p.kind) return tell('');
  if (p.kind === 'other') return tell(p.text);
  tell(p.text ? `  ${p.text}` : '', p.kind, p.count > 1 ? `${p.count} things` : KIND[p.kind]);
});
on('told', ({ text, ids = [], bad }) => {
  ids.forEach((id) => fresh.add(id));
  point();
  if (!text) return;
  tell(text, bad ? 'bad' : '');
  if (lasts(5000) < Infinity) toldTimer = setTimeout(() => $('text').value.trim() || tell(''), lasts(5000));
});
/** Cards that went without a click on them: all the finished ones, or what the user told Bob to delete. */
on('gone', ({ ids, text }) => {
  const [key] = ids;
  const undo = make('button', { type: 'button', className: 'link', textContent: 'Undo', onclick: () => {
    stop(line);
    gone.delete(key);
    ids.forEach((id) => fresh.add(id));
    send('undo', { id: key, all: true });
  } });
  const line = make('i', { onanimationend: () => {
    gone.delete(key);
    render();
  } });
  const el = make('li', { className: 'gone' }, make('span', { textContent: text }), undo, line);
  gone.set(key, { el, ...whereIs(key) });
  items = items.filter((t) => !ids.includes(t.id));
  render();
  say(`${text}. You can undo that.`);
});
on('chime', chime);
on('settings', (s) => applyTheme(s.accent, s.look));

// Windows tells its pages about a new time zone, not the rest of Bob.
let zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
setInterval(() => {
  const now = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (now !== zone) send('zone', { zone: (zone = now) });
}, 60000);

report();
send('ready');
