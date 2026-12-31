// What each kind of widget looks like. Every maker gets ctx and returns { el, set(widget), tick() }:
//   ctx.act(name, data)   what the user did, for ../../main/parts/widgets.js
//   ctx.type(field)       asks for the keyboard
//   ctx.h12()             how they read a clock
// set() is called with every change. tick() draws what moves by itself and returns the ms until it wants to again, or 0.
// Everything shown goes in as text, never as HTML.
import { h, icon as draw } from '../home/kit.js';
import { ICONS } from '../icons.js';
import { TIME, play, vanish } from '../motion.js';
import { cards, chooser, progress, table, weather } from './makers.js';
import { clips, convert, month, pc } from './shelf.js';
import { whole } from './places.js';

const MORE = {
  pin: ['M9 4.500h6l-.8 5.500 2.800 3H7l2.800-3z', 'M12 13v6.500'], swap: ['M8.500 5v13.500M5.500 15.500l3 3 3-3', 'M15.500 19V5.500M12.500 8.500l3-3 3 3'], chip: ['M7.500 7.500h9v9h-9z', 'M10 4.500v3M14 4.500v3M10 16.500v3M14 16.500v3M4.500 10h3M4.500 14h3M16.500 10h3M16.500 14h3'], left: ['M14 7l-5 5 5 5'], right: ['M10 7l5 5-5 5'],
  table: ['M4.500 6.500h15v11h-15z', 'M4.500 10.500h15M10 10.500v7'], stack: ['M7.500 9.500h11v9h-11z', 'M5.500 15.500v-10h10.500'], gauge: ['M4.500 12h15', 'M4.500 8.500v7M19.500 8.500v7', 'M10.500 9.500v5'],
  pause: ['M9.2 6.5v11M14.8 6.5v11'], minus: ['M6 12h12'], lap: ['M6.5 4.5v15', 'M6.5 5.5h9l-1.6 3.2 1.6 3.3h-9'], restart: ['M5.5 12a6.5 6.5 0 1 0 2-4.7', 'M5 4.8v3.4h3.4'],
  forward: ['M7 6.500v11l7.500-5.500z', 'M17 6.500v11'], back: ['M17 6.500v11L9.500 12z', 'M7 6.500v11'], shuffle: ['M4.500 7.500h2.800c4.500 0 4.900 9 9.400 9h2.300', 'M4.500 16.500h2.800c1.500 0 2.500-1 3.300-2.300', 'M13.400 9.800c.8-1.300 1.800-2.300 3.300-2.300h2.300', 'M17 5.300l2.300 2.200L17 9.700', 'M17 14.300l2.300 2.200-2.300 2.200'],
  grip: ['M9.500 7v.01M9.500 12v.01M9.500 17v.01M14.500 7v.01M14.500 12v.01M14.500 17v.01'], flame: ['M12 4c.5 3 4.500 4.500 4.500 9a4.500 4.500 0 0 1-9 0c0-1.800.8-2.900 1.700-3.800.3 1.200.9 1.800 1.600 2C10.400 8.600 10.700 6 12 4z'],
  palette: ['M12 4.500a7.500 7.500 0 1 0 0 15c1.300 0 1.700-.8 1.500-1.700-.3-1.300.3-2.300 1.700-2.300h1.800c1.500 0 2.500-1.100 2.500-2.700 0-4.600-3.300-8.300-7.500-8.300z', 'M8 11.500v.01M10.500 8.300v.01M14.500 8.500v.01'], fold: ['M7 14l5-4.500 5 4.500'],
};
export const icon = (name) => draw(...(MORE[name] || ICONS[name] || []));
export const key = (name, label, onclick, cls = '') => h('button', { class: `w-key ${cls}`.trim(), type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
export const put = (el, text) => el.textContent !== text && (el.textContent = text);
/** A count with its thousands apart, and how long it is, so that the page can set it to fit beside its buttons. */
export const count = (n) => Number(n).toLocaleString('en-US');
export const large = (el, text) => (put(el, text), el.style.setProperty('--w-long', text.length));
const NS = 'http://www.w3.org/2000/svg';
export const svg = (tag, props, ...children) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  el.append(...children);
  return el;
};
const pad = (n) => String(n).padStart(2, '0');
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), hours = Math.floor(s / 3600);
  return `${hours ? `${hours}:${pad(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${pad(s % 60)}`;
};
const time = (at, h12) => {
  const d = new Date(at), hour = d.getHours();
  return h12 ? `${hour % 12 || 12}:${pad(d.getMinutes())}` : `${pad(hour)}:${pad(d.getMinutes())}`;
};
const untilNext = (ms) => ms - (Date.now() % ms) + 4;

/** Keeps the elements of a row of things, so that what did not change does not flicker. */
export function rows(box, make) {
  const have = new Map();
  return (items) => {
    const wanted = new Set(items.map((i) => i.id));
    for (const [id, r] of have) if (!wanted.has(id)) (r.el.remove(), have.delete(id));
    items.forEach((item, at) => {
      let r = have.get(item.id);
      if (!r) have.set(item.id, (r = make(item)));
      r.set(item, at);
      if (box.children[at] !== r.el) box.insertBefore(r.el, box.children[at] || null);
    });
  };
}
/** A line to type into. Enter hands it over. */
export function field(ctx, placeholder, onenter, { label = placeholder, cls = '' } = {}) {
  const box = h('input', { class: `w-field ${cls}`.trim(), type: 'text', placeholder, 'aria-label': label, maxlength: '200', autocomplete: 'off', spellcheck: 'false' });
  box.addEventListener('pointerdown', () => ctx.type(box));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && box.value.trim()) onenter(box.value.trim()), (box.value = '');
    if (e.key === 'Escape') box.blur();
    e.stopPropagation();
  });
  return box;
}

// ------------------------------------------------------------------------ checklist ---
function list(ctx) {
  const ul = h('ul', { class: 'w-items' }), bar = h('i', {}), track = h('div', { class: 'w-bar', role: 'progressbar', 'aria-label': 'Done' }, bar);
  const add = field(ctx, 'Add something', (text) => ctx.act('add', { text }), { label: 'Add to the list' });
  add.addEventListener('paste', (e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    e.preventDefault();
    ctx.act('add', { text }); // a whole list at once
  });
  const el = h('div', {}, track, ul, h('label', { class: 'w-add' }, icon('plus'), add));
  let now = null;
  const line = (first) => {
    let item = first;
    const words = h('span', { class: 'w-words', title: 'Click to change it' }), box = h('button', { class: 'w-tick', type: 'button', role: 'checkbox', onclick: () => {
      row.classList.toggle('done', !item.done); // at once, the rest follows
      row.classList.toggle('just', !item.done);
      ctx.act('tick', { item: item.id, done: !item.done });
    } }, icon('check'));
    const grip = h('span', { class: 'w-grip', 'aria-hidden': 'true' }, icon('grip'));
    const row = h('li', { class: 'w-item' }, box, words, h('span', { class: 'w-end' }, grip, key('close', 'Take it off the list', () => ctx.act('drop', { item: item.id }))));
    words.addEventListener('click', () => {
      const was = item.text, edit = h('input', { class: 'w-field', type: 'text', maxlength: '200', 'aria-label': 'Change it' });
      edit.value = was;
      words.replaceWith(edit);
      ctx.type(edit);
      edit.select();
      const over = () => {
        if (!edit.isConnected) return;
        edit.replaceWith(words);
        if (edit.value.trim() && edit.value !== was) ctx.act('word', { item: item.id, text: edit.value });
      };
      edit.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') edit.value = was;
        if (e.key === 'Enter' || e.key === 'Escape') edit.blur();
        e.stopPropagation();
      });
      edit.addEventListener('blur', over);
    });
    // Up and down by its grip.
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      grip.setPointerCapture(e.pointerId);
      row.classList.add('lifted');
      const move = (m) => {
        const others = [...ul.children].filter((x) => x !== row), before = others.find((x) => m.clientY < x.getBoundingClientRect().y + x.getBoundingClientRect().height / 2);
        if ((before || null) !== row.nextElementSibling) ul.insertBefore(row, before || null);
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('lostpointercapture', () => {
        grip.removeEventListener('pointermove', move);
        row.classList.remove('lifted');
        ctx.act('move', { item: item.id, before: row.nextElementSibling?.dataset.id || '' });
      }, { once: true });
    });
    return { el: row, set(next) {
      item = next;
      row.dataset.id = item.id;
      put(words, item.text);
      row.classList.toggle('done', !!item.done);
      box.setAttribute('aria-checked', String(!!item.done));
      box.setAttribute('aria-label', item.text);
    } };
  };
  const show = rows(ul, line);
  return { el, write: () => ctx.type(add), set(w) {
    const { items } = w.data, done = items.filter((i) => i.done).length, before = now?.id === w.id ? now.done : done;
    if (!ul.querySelector('.lifted')) show(items);
    track.hidden = !items.length;
    bar.style.scale = `${items.length ? done / items.length : 0} 1`;
    track.setAttribute('aria-valuenow', String(items.length ? Math.round((done / items.length) * 100) : 0));
    const all = items.length > 0 && done === items.length;
    el.classList.toggle('all', all);
    if (all && before < done) ctx.cheer?.();
    now = { id: w.id, done };
    ctx.badge(items.length ? (all ? 'All done' : `${done} of ${items.length}`) : '');
  } };
}

// ------------------------------------------------------------------------ the ring ---
let rings = 0;
function ring(size = 176) {
  const id = `ring${rings++}`, r = 80, round = 2 * Math.PI * r;
  const arc = (name) => svg('circle', { cx: 92, cy: 92, r, class: name, stroke: `url(#${id})`, 'stroke-dasharray': round, 'stroke-dashoffset': 0 });
  const lit = arc('lit'), halo = arc('halo'), tip = svg('g', { class: 'tip' }, svg('circle', { cx: 92 + r, cy: 92, r: 1.9 })), sixth = (2 * Math.PI * 89.5) / 60;
  const el = svg('svg', { viewBox: '0 0 184 184', width: size, height: size, class: 'w-ring', 'aria-hidden': 'true' },
    svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, svg('stop', { offset: 0, class: 'c1' }), svg('stop', { offset: 0.55, class: 'c2' }), svg('stop', { offset: 1, class: 'c3' }))),
    svg('circle', { cx: 92, cy: 92, r: 89.5, class: 'ticks', 'stroke-dasharray': `1 ${sixth - 1}`, 'stroke-dashoffset': 0.5 }), svg('circle', { cx: 92, cy: 92, r, class: 'dim' }), halo, lit, tip);
  let was = -1;
  return { el, set(part) {
    const p = Math.max(0, Math.min(1, part)) || 0;
    // A second of a long timer moves it by a hair: nobody sees that glide, and each glide is 17 pictures.
    el.classList.toggle('glide', was >= 0 && Math.abs(p - was) * round > 2.5);
    was = p;
    for (const c of [lit, halo]) c.setAttribute('stroke-dashoffset', String(round * (1 - p)));
    tip.style.transform = `rotate(${p * 360}deg)`;
    el.classList.toggle('none', !p);
  } };
}

const pill = (text, onclick, cls = '') => h('button', { class: `w-pill ${cls}`.trim(), type: 'button', onclick }, text);
/** The digits of a clock that runs down. Long ones are set smaller, so that they stay inside the ring. */
const show = (digits, text) => (digit(digits, text), digits.classList.toggle('long', text.length > 5), digits.classList.toggle('w-five', text.length === 5));
/** Only the seconds stand in columns, for they change all the time. The rest is set as a number should be, without holes. */
function digit(el, text) {
  if (el.dataset.now === text) return;
  el.dataset.now = text;
  const m = /^(.*:)(\d\d)$/.exec(text);
  m ? el.replaceChildren(m[1], h('i', { class: 'w-tn' }, m[2])) : (el.textContent = text);
}

function timer(ctx) {
  const r = ring(204), digits = h('b', { class: 'w-digits' }), sub = h('span', { class: 'w-sub' }), act = (how) => () => ctx.act('timer', { how });
  const hold = key('pause', 'Pause', act('pause'), 'big'), more = pill('+1 min', act('more')), from = key('restart', 'From the start', act('restart'));
  const done = pill('Done', act('done'), 'main'), again = pill('Again', act('again'));
  const dial = h('div', { class: 'w-dial' }, r.el, h('div', { class: 'w-in' }, digits, sub)), keys = h('div', { class: 'w-keys' }, from, hold, done, more, again), ask = chooser(ctx);
  const el = h('div', { class: 'w-round' }, dial, keys, ask.el);
  let d = null, shape = '';
  const tick = () => {
    if (!d || d.choose) return 0;
    const left = d.ends ? d.ends - Date.now() : d.left || 0, over = left <= 0;
    show(digits, over && d.quiet ? `+${clock(-left)}` : clock(left));
    r.set(over ? (d.quiet ? 1 : 0) : left / d.ms);
    el.classList.toggle('over', over || !!d.ringing);
    el.classList.toggle('soon', !over && !!d.ends && left < Math.min(60e3, d.ms * 0.15));
    put(sub, d.ringing || (over && !d.quiet) ? 'Time’s up' : over ? 'over time' : !d.ends ? (d.left >= d.ms ? 'Ready' : 'Paused') : `until ${time(d.ends, ctx.h12())}`);
    return d.ends ? (left > 0 ? (left % 1000) + 4 : 1000 - (-left % 1000) + 4) : 0;
  };
  return { el, tick, write: ask.write, set(w) {
    d = w.data;
    const rings = !!d.ringing, now = `${rings}${!d.ends}${d.quiet}${!!d.choose}${d.left >= d.ms}`;
    if (now !== shape) {
      shape = now;
      dial.hidden = keys.hidden = !!d.choose;
      ask.el.hidden = !d.choose;
      el.classList.toggle('held', !d.ends && !rings);
      hold.replaceChildren(icon(d.ends ? 'pause' : 'play'));
      hold.title = d.ends ? 'Pause' : d.left >= d.ms ? 'Start' : 'Go on';
      hold.setAttribute('aria-label', hold.title);
      hold.hidden = from.hidden = rings;
      done.hidden = again.hidden = !rings;
      from.disabled = !d.ends && d.left >= d.ms;
    }
    tick();
  } };
}

/** Work and breaks in turn, at the desk or on the mat, and a timer that comes round again and again. */
function focus(ctx) {
  const r = ring(204), digits = h('b', { class: 'w-digits' }), sub = h('span', { class: 'w-sub' }), dots = h('span', { class: 'w-dots', 'aria-hidden': 'true' }), goal = h('p', { class: 'w-goal' }), today = h('span', { class: 'w-note' });
  const hold = key('pause', 'Pause', () => ctx.act('focus', { how: d.phase === 'done' ? 'again' : d.ends ? 'pause' : 'resume' }), 'big'), skip = key('forward', 'Next part', () => ctx.act('focus', { how: 'skip' })), from = key('restart', 'From the start', () => ctx.act('focus', { how: 'again' }));
  const el = h('div', { class: 'w-round' }, goal, h('div', { class: 'w-dial' }, r.el, h('div', { class: 'w-in' }, sub, digits, dots)), h('div', { class: 'w-keys' }, from, hold, skip), today);
  let d = null;
  const tick = () => {
    if (!d) return 0;
    const rest = d.long && d.round % 4 === 0 ? d.long : d.rest, whole = (d.phase === 'rest' ? rest : d.work) * 60e3, left = d.phase === 'done' ? 0 : d.ends ? d.ends - Date.now() : d.left;
    d.phase === 'done' ? digit(digits, '✓') : show(digits, clock(left));
    r.set(d.phase === 'done' ? 1 : left / whole);
    return d.ends && left > 0 ? (left % 1000) + 4 : 0;
  };
  return { el, tick, set(w) {
    d = w.data;
    const sport = d.mode === 'interval', endless = d.rounds >= 99;
    el.classList.toggle('rest', d.phase === 'rest');
    el.classList.toggle('fin', d.phase === 'done');
    put(goal, d.goal);
    goal.hidden = !d.goal;
    const ready = d.phase === 'work' && d.round === 1 && !d.ends && d.left >= d.work * 60e3;
    put(sub, d.phase === 'done' ? 'Done' : ready ? 'Ready' : !d.ends ? 'Paused' : d.phase === 'rest' ? (sport ? 'Rest' : d.long && d.round % 4 === 0 ? 'Long break' : 'Break') : endless ? 'Repeating' : sport ? 'Go' : 'Focus');
    const n = d.phase === 'done' ? d.rounds : d.phase === 'rest' ? d.round : d.round - 1;
    dots.hidden = d.rounds < 2;
    // More than eight dots are a row of pearls, not a count.
    dots.classList.toggle('said', d.rounds > 8);
    if (d.rounds > 8) dots.replaceChildren(endless ? `Round ${d.round}` : `Round ${d.round} of ${d.rounds}`);
    else dots.replaceChildren(...Array.from({ length: d.rounds }, (_, i) => h('i', { class: i < n ? 'on' : i === n && d.phase === 'work' ? 'now' : '' })));
    const goes = d.ends && d.phase !== 'done';
    hold.replaceChildren(icon(goes ? 'pause' : 'play'));
    hold.title = d.phase === 'done' ? 'Once more' : goes ? 'Pause' : ready ? 'Start' : 'Go on';
    hold.setAttribute('aria-label', hold.title);
    skip.hidden = from.hidden = d.phase === 'done';
    const day = new Date(), min = Math.round(d.minutes?.[`${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`] || 0);
    put(today, min && !sport ? `${min} min today` : '');
    today.hidden = !today.textContent;
    tick();
  } };
}

function stopwatch(ctx) {
  const digits = h('b', { class: 'w-digits wide' }), small = h('small', {}), laps = h('ol', { class: 'w-laps' });
  const go = key('play', 'Start', () => ctx.act('watch', { how: d.from ? 'stop' : 'start' }), 'big'), lap = key('lap', 'Lap', () => ctx.act('watch', { how: 'lap' })), zero = key('restart', 'Back to zero', () => ctx.act('watch', { how: 'zero' }));
  const el = h('div', { class: 'w-round' }, h('div', { class: 'w-time' }, digits, small), h('div', { class: 'w-keys' }, zero, go, lap), laps);
  let d = null, shape = '';
  const tick = () => {
    if (!d) return 0;
    const ms = d.sum + (d.from ? Math.max(0, Date.now() - d.from) : 0), s = Math.floor(ms / 1000), hours = Math.floor(s / 3600);
    digit(digits, `${hours ? `${hours}:${pad(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${pad(s % 60)}`);
    digits.classList.toggle('hours', !!hours);
    put(small, `.${pad(Math.floor(ms / 10) % 100)}`);
    return d.from ? 40 : 0;
  };
  const text = (ms) => `${Math.floor(ms / 60e3)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(Math.floor(ms / 10) % 100)}`;
  return { el, tick, set(w) {
    d = w.data;
    const now = `${!!d.from}${d.laps.length}${!!d.sum}`;
    if (now !== shape) {
      shape = now;
      el.classList.toggle('going', !!d.from);
      go.replaceChildren(icon(d.from ? 'pause' : 'play'));
      go.title = d.from ? 'Stop' : d.sum ? 'Go on' : 'Start';
      go.setAttribute('aria-label', go.title);
      lap.disabled = !d.from;
      zero.disabled = !d.sum && !d.from;
      const each = d.laps.map((t, i) => t - (d.laps[i - 1] || 0)), best = Math.min(...each), worst = Math.max(...each);
      laps.hidden = !each.length;
      laps.replaceChildren(...each.map((ms, i) => h('li', { class: each.length > 2 ? (ms === best ? 'best' : ms === worst ? 'worst' : '') : '' }, h('span', {}, `Lap ${i + 1}`), h('b', {}, text(ms)), h('i', {}, text(d.laps[i])))).reverse());
    }
    tick();
  } };
}

function countdown() {
  const big = h('b', { class: 'w-huge' }), unit = h('span', { class: 'w-sub' }), when = h('span', { class: 'w-note' }), bar = h('i', {}), track = h('div', { class: 'w-bar', role: 'progressbar', 'aria-label': 'How much of the time is over' }, bar);
  const el = h('div', { class: 'w-round w-count' }, big, unit, track, when);
  let d = null;
  const tick = () => {
    if (!d) return 0;
    const left = d.at - Date.now(), part = d.from && d.at > d.from ? Math.max(0, Math.min(1, 1 - left / (d.at - d.from))) : 0;
    track.hidden = !d.from;
    bar.style.scale = `${Math.max(0.02, part)} 1`;
    track.setAttribute('aria-valuenow', String(Math.round(part * 100)));
    const midnight = new Date().setHours(0, 0, 0, 0), days = Math.round((new Date(d.at).setHours(0, 0, 0, 0) - midnight) / 864e5);
    if (left <= 0) return digit(big, days === 0 ? 'Today' : 'Done'), put(unit, ''), big.classList.add('word'), 60e3;
    if (d.whole || days > 1) return digit(big, String(days)), put(unit, days === 1 ? 'day to go' : 'days to go'), big.classList.remove('word'), 60e3;
    digit(big, clock(left));
    big.classList.add('word');
    put(unit, 'to go');
    return (left % 1000) + 4;
  };
  return { el, tick, set(w) {
    d = w.data;
    put(when, new Date(d.at).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }));
    tick();
  } };
}

function note(ctx) {
  const box = h('textarea', { class: 'w-paper', 'aria-label': 'Note', placeholder: 'Write something', maxlength: '4000', rows: '1', spellcheck: 'false' });
  const el = h('div', {}, box);
  let wait = 0, id = '';
  const grow = () => {
    box.style.height = '0';
    box.style.height = `${Math.min(380, Math.max(72, box.scrollHeight))}px`;
  };
  const save = () => (clearTimeout(wait), (wait = 0), ctx.act('write', { text: box.value }));
  box.addEventListener('pointerdown', () => ctx.type(box));
  box.addEventListener('input', () => (grow(), clearTimeout(wait), (wait = setTimeout(save, 500))));
  box.addEventListener('blur', () => wait && save());
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') box.blur();
    e.stopPropagation();
  });
  return { el, write: () => ctx.type(box), set(w) {
    if (!wait && box.value !== w.data.text) {
      if (id === w.id) play(box, [{ opacity: 0.2 }, { opacity: 1 }], { time: TIME.move }); // other words: they come up, and do not just stand there
      box.value = w.data.text;
    }
    if (id !== w.id) (id = w.id), requestAnimationFrame(grow);
    grow();
  } };
}

function counter(ctx) {
  const el = h('div', { class: 'w-round' });
  let shape = '', parts = [];
  function build({ rows: all, goal }) {
    if (all.length === 1) {
      const n = h('b', { class: 'w-huge' }), sub = h('span', { class: 'w-sub' }), drops = h('div', { class: 'w-drops', 'aria-hidden': 'true' });
      el.replaceChildren(h('div', { class: 'w-tally' }, key('minus', 'One less', () => ctx.act('count', { row: 0, by: -1 })), h('div', { class: 'w-in' }, n, sub), key('plus', 'One more', () => ctx.act('count', { row: 0, by: 1 }), 'main')), drops);
      parts = [(d) => {
        const v = d.rows[0].n;
        large(n, count(v));
        n.classList.toggle('word', String(v).length > 3);
        put(sub, d.goal ? `of ${count(d.goal)}${d.unit ? ` ${d.unit}` : ''}` : d.unit);
        sub.hidden = !sub.textContent;
        drops.hidden = !d.goal || d.goal > 16;
        if (!drops.hidden) drops.replaceChildren(...Array.from({ length: d.goal }, (_, i) => h('i', { class: i < v ? 'on' : '' })));
        el.classList.toggle('full', !!d.goal && v >= d.goal);
      }];
      return;
    }
    parts = [];
    el.replaceChildren(h('div', { class: 'w-teams' }, ...all.map((_, row) => {
      const name = h('input', { class: 'w-team', type: 'text', maxlength: '40', 'aria-label': 'Name', spellcheck: 'false' }), n = h('b', { class: 'w-huge' });
      let was = '';
      name.addEventListener('pointerdown', () => ctx.type(name));
      name.addEventListener('keydown', (e) => (['Enter', 'Escape'].includes(e.key) && name.blur(), e.stopPropagation()));
      name.addEventListener('blur', () => name.value !== was && ctx.act('row', { row, name: name.value }));
      const box = h('div', { class: 'w-side' }, name, h('button', { class: 'w-point', type: 'button', title: 'One more', 'aria-label': 'One more', onclick: () => ctx.act('count', { row, by: 1 }) }, n), key('minus', 'One less', () => ctx.act('count', { row, by: -1 })));
      parts.push((d) => {
        const r = d.rows[row], top = Math.max(...d.rows.map((x) => x.n));
        if (document.activeElement !== name) name.value = was = r.name;
        const longest = Math.max(...d.rows.map((x) => count(x.n).length)); // all in one size, that of the longest
        put(n, count(r.n));
        n.style.setProperty('--w-long', longest);
        n.classList.toggle('word', longest > 2);
        box.classList.toggle('w-leads', r.n === top && d.rows.some((x) => x.n < top));
      });
      return box;
    })));
  }
  return { el, set(w) {
    const now = `${w.data.rows.length}`;
    if (now !== shape) (shape = now), build(w.data);
    parts.forEach((fn) => fn(w.data));
  } };
}

const DAY = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
function habits(ctx) {
  const head = h('div', { class: 'w-week' }), box = h('div', { class: 'w-habits' }), add = field(ctx, 'Add a habit', (name) => ctx.act('row', { name }));
  const el = h('div', {}, head, box, h('label', { class: 'w-add' }, icon('plus'), add));
  const week = () => Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return { key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, name: DAY[d.getDay()], long: d.toLocaleDateString('en-US', { weekday: 'long' }) };
  });
  const show = rows(box, (first) => {
    let row = first;
    const name = h('span', { class: 'w-words' }), flame = h('span', { class: 'w-flame' }, icon('flame'), h('b', {})), best = h('span', { class: 'w-sub' }), dots = h('span', { class: 'w-boxes' });
    const line = h('div', { class: 'w-habit' }, h('span', { class: 'w-who' }, name, best, flame, key('close', 'Remove this habit', () => ctx.act('unrow', { row: row.id }))), dots);
    return { el: line, set(next) {
      row = next;
      put(name, row.name);
      name.title = row.name.length > 22 ? row.name : '';
      name.classList.toggle('long', row.name.length > 22);
      flame.hidden = !(row.streak > 1);
      put(flame.lastChild, String(row.streak || 0));
      flame.title = `${row.streak} days in a row`;
      put(best, row.best > Math.max(2, row.streak || 0) ? `best ${row.best}` : '');
      dots.replaceChildren(...week().map((d, i) => h('button', { type: 'button', class: `w-tick${i === 6 ? ' today' : ''}`, role: 'checkbox', 'aria-checked': String(row.days.includes(d.key)), 'aria-label': `${row.name}, ${d.long}`, title: d.long, onclick: () => ctx.act('habit', { row: row.id, day: d.key }) }, icon('check'))));
    } };
  });
  return { el, write: () => ctx.type(add), set(w) {
    head.hidden = !w.data.rows.length;
    head.replaceChildren(...week().map((d, i) => h('i', { class: i === 6 ? 'today' : '' }, d.name)));
    show(w.data.rows);
    const now = week()[6].key, n = w.data.rows.filter((r) => r.days.includes(now)).length;
    ctx.badge(w.data.rows.length ? `${n} of ${w.data.rows.length} today` : '');
  } };
}

function clocks(ctx) {
  const el = h('div', { class: 'w-clock' });
  let zones = [], parts = [];
  const there = (zone) => new Intl.DateTimeFormat('en-US', { timeZone: zone || undefined, hour: 'numeric', minute: '2-digit', hour12: ctx.h12() });
  const tick = () => {
    parts.forEach((fn) => fn(new Date()));
    return untilNext(60e3);
  };
  const face = () => {
    const hand = (y2) => svg('line', { x1: 20, y1: 20, x2: 20, y2 }), hour = hand(12.5), minute = hand(7.5);
    const el = svg('svg', { viewBox: '0 0 40 40', class: 'w-dialet', 'aria-hidden': 'true' }, svg('circle', { cx: 20, cy: 20, r: 18.5 }), hour, minute, svg('circle', { cx: 20, cy: 20, r: 2, class: 'pin' }));
    return { el, set(at) {
      const min = at.getUTCHours() * 60 + at.getUTCMinutes();
      hour.setAttribute('transform', `rotate(${min / 2} 20 20)`);
      minute.setAttribute('transform', `rotate(${(min % 60) * 6} 20 20)`);
      el.classList.toggle('day', min >= 360 && min < 1080);
    } };
  };
  const wall = (z, now) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z || undefined, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(now).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  };
  /** How far a zone is from here, in days and hours. */
  const away = (zone, now) => {
    const at = (z) => wall(z, now), hours = (at(zone) - at('')) / 36e5, day = new Date(at(zone)).getUTCDate() !== new Date(at('')).getUTCDate() ? (hours > 0 ? 'Tomorrow, ' : 'Yesterday, ') : '';
    return hours ? `${day}${Math.abs(hours)} h ${hours > 0 ? 'ahead' : 'behind'}` : 'Same time as here';
  };
  return { el, tick, set(w) {
    zones = w.data.zones;
    const one = zones.length === 1;
    parts = [];
    el.replaceChildren(...zones.map((z) => {
      const big = h('b', { class: one ? 'w-huge' : 'w-digits' }), half = h('small', {}), sub = h('span', { class: 'w-sub' }), form = there(z.zone), dial = !one && face();
      parts.push((now) => {
        const p = form.formatToParts(now), get = (type) => p.find((x) => x.type === type)?.value || '';
        put(big, `${get('hour')}:${get('minute')}`);
        put(half, get('dayPeriod'));
        if (dial) dial.set(new Date(wall(z.zone, now)));
        put(sub, z.zone ? away(z.zone, now) : now.toLocaleDateString('en-US', { weekday: one ? 'long' : 'short', month: one ? 'long' : 'short', day: 'numeric' }));
      });
      return h('div', { class: one ? 'w-round one' : 'w-zone' }, dial && dial.el, !one && h('span', { class: 'w-who' }, h('span', { class: 'w-words' }, z.name || 'Here'), sub), h('div', { class: 'w-time' }, big, half), one && sub);
    }));
    tick();
  } };
}

const PIPS = { 1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[27, 27], [50, 50], [73, 73]], 4: [[27, 27], [73, 27], [27, 73], [73, 73]], 5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]], 6: [[27, 25], [73, 25], [27, 50], [73, 50], [27, 75], [73, 75]] };
/** One more name for a picker that stays. */
const names = (ctx, d) => field(ctx, d.options.length ? 'Add a name' : 'Add names, with commas', (text) => ctx.act('options', { text }), { cls: 'w-newname' });
function pick(ctx) {
  const el = h('div', { class: 'w-round w-pick' });
  let at = '';
  return { el, write: () => el.querySelector('input') && ctx.type(el.querySelector('input')), set({ data: d }) {
    const now = `${d.at}|${d.options.join('|')}`;
    if (at === now) return;
    at = now;
    const again = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('again') }, !d.stay ? 'Again' : { coin: 'Flip', dice: 'Roll' }[d.mode] || 'Pick one');
    again.classList.toggle('main', !!d.stay);
    let shown;
    if (d.mode === 'coin') shown = h('div', { class: 'w-coin' }, h('b', {}, String(d.result[0])[0]));
    else if (d.mode === 'dice') {
      shown = h('div', { class: 'w-dice' }, ...d.result.map((n, i) => {
        const die = d.sides === 6 && PIPS[n] ? svg('svg', { viewBox: '0 0 100 100', class: 'w-die' }, svg('rect', { x: 3, y: 3, width: 94, height: 94, rx: 22 }), ...PIPS[n].map(([cx, cy]) => svg('circle', { cx, cy, r: 9 }))) : h('b', { class: 'w-die num' }, String(n));
        die.style.animationDelay = `${i * 60}ms`;
        return die;
      }));
    } else shown = h('div', { class: 'w-options' }, ...d.options.map((o) => h('span', { class: o === d.result[0] ? 'won' : '' }, o)), ...(d.stay ? [names(ctx, d)] : []));
    const said = !d.result.length ? '' : d.mode === 'dice' ? (d.result.length > 1 ? String(d.result.reduce((a, b) => a + b, 0)) : '') : d.result[0];
    el.replaceChildren(...[shown, said && h('b', { class: 'w-said' }, String(said)), again].filter(Boolean));
  } };
}

function day(ctx) {
  const sky = h('div', { class: 'w-sky' }), events = h('ul', { class: 'w-events' }), tasks = h('ul', { class: 'w-items' }), none = h('p', { class: 'w-note' }), link = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('connect') }, 'Connect a calendar');
  const el = h('div', {}, sky, events, none, link, tasks);
  let d = {};
  const tick = () => {
    const now = Date.now();
    for (const li of events.children) {
      li.classList.toggle('past', Number(li.dataset.end) <= now);
      li.classList.toggle('now', Number(li.dataset.start) <= now && Number(li.dataset.end) > now && !li.dataset.all);
    }
    return untilNext(60e3);
  };
  return { el, tick, set(w) {
    d = w.data;
    const date = new Date(), c = d.weather;
    sky.replaceChildren(h('div', {}, h('b', {}, date.toLocaleDateString('en-US', { weekday: 'long' })), h('span', {}, date.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }))), ...(c ? [h('div', { class: 'w-air' }, h('b', {}, `${c.temp}°`), h('span', {}, `${c.hi}° / ${c.lo}°`))] : []));
    const all = d.events || [], shown = all.slice(0, 7);
    events.replaceChildren(...shown.map((e) => {
      const li = h('li', {}, h('span', { class: 'w-at' }, e.allDay ? 'All day' : time(e.start, ctx.h12())), h('span', { class: 'w-who' }, h('span', { class: 'w-words' }, e.title), e.place && h('span', { class: 'w-sub' }, e.place)));
      Object.assign(li.dataset, { start: e.start, end: e.end, ...(e.allDay ? { all: '1' } : {}) });
      return li;
    }), ...(all.length > shown.length ? [h('li', { class: 'w-note' }, `and ${all.length - shown.length} more`)] : []));
    put(none, !d.events ? 'Looking at your day…' : d.calendar ? 'Nothing on your calendar' : '');
    none.hidden = !!all.length || !none.textContent;
    link.hidden = d.calendar !== false;
    tasks.replaceChildren(...(d.tasks || []).slice(0, 6).map((t) => h('li', { class: 'w-item' }, h('button', { class: 'w-tick', type: 'button', role: 'checkbox', 'aria-checked': 'false', 'aria-label': t.title, onclick: (e) => (e.currentTarget.parentNode.classList.add('done', 'just'), ctx.act('task', { task: t.id })) }, icon('check')), h('span', { class: 'w-words' }, t.title), t.at ? h('span', { class: 'w-at' }, time(t.at, ctx.h12())) : '')));
    tick();
  } };
}

function score() {
  const side = () => {
    const tag = h('i', {}), name = h('span', { class: 'w-words' }), rec = h('span', { class: 'w-sub' }), n = h('b', {});
    return { el: h('div', { class: 'w-club' }, tag, h('span', { class: 'w-who' }, name, rec), n), set(t, lead, on) {
      put(tag, (t.short || t.name || '?').slice(0, 3).toUpperCase());
      if (/^#?[0-9a-f]{6}$/i.test(t.colour || '')) tag.style.setProperty('--club', `#${t.colour.replace('#', '')}`);
      put(name, t.name || t.short || '');
      put(rec, t.record || '');
      put(n, on ? String(t.score ?? '') : '');
      this.el.classList.toggle('w-leads', lead);
    } };
  };
  const away = side(), at = side(), line = h('p', { class: 'w-live' }, h('i', {}), h('span', {}));
  const el = h('div', {}, line, away.el, at.el);
  return { el, set({ data: d }) {
    const on = d.state !== 'pre', a = Number(d.away?.score), b = Number(d.home?.score);
    el.classList.toggle('on', d.state === 'live');
    put(line.lastChild, d.detail || '');
    line.hidden = !d.detail;
    away.set(d.away || {}, on && a > b, on);
    at.set(d.home || {}, on && b > a, on);
  } };
}

function music(ctx) {
  const title = h('b', { class: 'w-words' }), who = h('span', { class: 'w-sub' }), waves = h('span', { class: 'w-waves', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {}), h('i', {}));
  const mix = key('shuffle', 'Shuffle', () => ctx.act('music', { how: 'shuffle' })), hold = key('pause', 'Pause', () => ctx.act('music', { how: hold.dataset.how }), 'big');
  const el = h('div', {}, h('div', { class: 'w-song' }, waves, h('span', { class: 'w-who' }, title, who)), h('div', { class: 'w-keys' }, mix, key('back', 'Previous', () => ctx.act('music', { how: 'previous' })), hold, key('forward', 'Next', () => ctx.act('music', { how: 'next' }))));
  return { el, set({ data: d }) {
    put(title, d.title || 'Nothing is playing');
    put(who, [d.artist, d.app].filter(Boolean).join(' · '));
    // No cover comes with it, so every song gets colours of its own.
    waves.style.setProperty('--turn', String(d.title ? ([...`${d.title}${d.artist || ''}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 130) - 65 : 0));
    el.classList.toggle('on', !!d.playing);
    hold.dataset.how = d.playing ? 'pause' : 'play';
    hold.replaceChildren(icon(hold.dataset.how));
    hold.title = d.playing ? 'Pause' : 'Play';
    hold.setAttribute('aria-label', hold.title);
    mix.setAttribute('aria-pressed', String(!!d.shuffle));
  } };
}

function quick(ctx) {
  const launch = (tool) => ctx.act('launch', { tool });
  const grid = h('div', { class: 'w-shortcuts', role: 'group', 'aria-label': 'Pinned tools' });
  const edit = h('button', { type: 'button', class: 'w-customize', 'aria-label': 'Customize desktop tools', onclick: () => launch('quick') }, icon('settings'), 'Customize');
  const el = h('div', { class: 'w-quick' }, grid, edit);
  let previous;
  return { el, set({ data }) {
    // Preserve keyboard focus when a timer ticks or an unrelated card changes.
    const key = data.shortcuts.map(([id]) => id).join(',');
    if (previous === key) return;
    previous = key;
    const focus = grid.contains(document.activeElement) && document.activeElement.dataset.tool;
    const buttons = data.shortcuts.map(([id, title, phrase]) => h('button', {
      type: 'button', class: 'w-shortcut', 'data-tool': id,
      title: phrase ? 'Say “' + phrase + '”' : title, onclick: () => launch(id),
    }, icon(id === 'play' ? 'desktopPlay' : id), h('span', {}, title)));
    grid.replaceChildren(...buttons);
    if (focus) (buttons.find((b) => b.dataset.tool === focus) || edit).focus({ preventScroll: true });
  } };
}

export const KINDS = { list, timer, stopwatch, focus, countdown, note, counter, habits, clock: clocks, pick, day, score, music, progress, table, cards, weather, clips, convert, pc, month, quick };
export const SIGN = { list: 'tasks', timer: 'clock', stopwatch: 'clock', focus: 'eye', countdown: 'calendar', note: 'page', counter: 'chart', habits: 'check', clock: 'globe', pick: 'spark', day: 'sun', score: 'chart', music: 'sound', progress: 'gauge', table: 'table', cards: 'stack', weather: 'sun', clips: 'copy', convert: 'swap', pc: 'chip', month: 'calendar', quick: 'quick' };

/** The frame of every widget: on the screen, and as its picture in Bob's window. Both come from here, so that a picture never
    shows something else than what one gets. @param how { tools: buttons on its head, more: what else hangs on it } */
export function frame(kind, { tools = [], more = [], ...ctx } = {}) {
  const title = h('span', { class: 'w-title' }), badge = h('span', { class: 'w-badge' }), mark = h('span', { class: 'w-mark' }, icon(SIGN[kind]));
  const made = KINDS[kind]({ badge: (text) => (text || !badge.textContent ? put(badge, text) : vanish(badge, () => put(badge, ''), { y: 0 })), ...ctx });
  const top = h('header', { class: 'w-head' }, mark, title, badge, tools.length > 0 && h('span', { class: 'w-tools' }, ...tools));
  const el = h('section', { class: 'w panel' }, top, h('div', { class: 'w-body' }, made.el), ...more);
  el.dataset.kind = kind;
  return { el, head: top, title, badge, kind: made };
}
const MEDIUM = 1, FACTOR = { s: 0.84, l: 1.24, xl: 1.55 };
/** How large a card stands: pulled to a size, or by its look. */
export const zoomOf = (el) => Number(el.style.zoom) || FACTOR[el.dataset.size] || MEDIUM;
/** Its width and height as they were pulled: { scale } or { width, height }. With larger words the whole card is larger. */
export function fit(el, to, text = 1) {
  const own = to?.scale && to.scale !== 1 ? to.scale : null;
  el.style.zoom = own || text > 1 ? String((own || FACTOR[el.dataset.size] || MEDIUM) * text) : '';
  el.style.setProperty('--wide', to?.width ? `${to.width}px` : '');
  el.style.setProperty('--high', to?.height ? `${to.height}px` : '');
  el.classList.toggle('tall', !!to?.height);
  if (el.dataset.kind !== 'table' || to?.width) return;
  el.style.width = ''; // as wide as its words, and then up to the next whole column
  if (el.offsetWidth) el.style.width = `min(${whole(el.offsetWidth)}px, calc(92vw / var(--text)))`;
}

/** Dresses a card in a look: { colour, font, size, paper }. */
export function dress(el, look, night = true) {
  const s = el.style, paper = look.paper || (night ? 'dark' : 'light');
  if (look.colour) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(look.colour.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    // White on white and black on black would leave nothing to see.
    const worn = paper === 'light' && light > 0.8 ? '#3c3f49' : paper !== 'light' && paper !== 'colour' && light < 0.05 ? '#9094a0' : look.colour, dark = worn === look.colour ? light > 0.18 : light < 0.05;
    s.setProperty('--bob', worn);
    s.setProperty('--bob-2', 'oklch(from var(--bob) calc(l - 0.04) c calc(h - 18))');
    s.setProperty('--bob-3', 'oklch(from var(--bob) calc(l - 0.07) c calc(h - 38))');
    s.setProperty('--on-bob', dark ? '#17090f' : '#ffffff');
    s.setProperty('--ground', dark ? 'var(--bob)' : 'color-mix(in oklab, var(--bob) 86%, black)'); // under white words when it is filled
  } else ['--bob', '--bob-2', '--bob-3', '--on-bob', '--ground'].forEach((k) => s.removeProperty(k));
  el.dataset.font = look.font.startsWith('own:') ? 'own' : look.font;
  if (look.font.startsWith('own:')) s.setProperty('--hand', `"${look.font.slice(4).replace(/[^\w ]/g, '')}"`);
  else s.removeProperty('--hand');
  el.dataset.size = look.size;
  el.dataset.paper = paper;
  el.dataset.own = String(!look.paper);
}
