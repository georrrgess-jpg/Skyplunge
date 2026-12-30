// What one reaches for all day: the things copied lately, a converter, how the PC is doing, and a month.
// Made as those in ./kinds.js are.
import { h } from '../home/kit.js';
import { icon, key, put, rows, field } from './kinds.js';

const ago = (at) => {
  const min = Math.floor((Date.now() - at) / 60e3);
  return min < 1 ? 'now' : min < 60 ? `${min} min` : `${Math.floor(min / 60)} h`;
};

// ------------------------------------------------------------------ copied lately ---
export function clips(ctx) {
  const box = h('ul', { class: 'w-items w-clips' }), none = h('p', { class: 'w-note w-none' });
  const clear = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('clips', { how: 'clear' }) }, 'Clear');
  const kept = h('span', { class: 'w-note' });
  const foot = h('div', { class: 'w-foot' }, kept, clear), el = h('div', {}, box, none, foot);
  const show = rows(box, (first) => {
    let one = first, back = 0;
    const words = h('span', { class: 'w-words' }), pic = h('img', { alt: 'Picture' }), sort = h('i', { class: 'w-sort', 'aria-hidden': 'true' }), at = h('span', { class: 'w-at' });
    const pin = key('pin', 'Keep it', () => ctx.act('clips', { how: 'pin', item: one.id }));
    const again = () => {
      ctx.act('clips', { how: 'copy', item: one.id });
      row.classList.add('taken');
      clearTimeout(back);
      back = setTimeout(() => row.classList.remove('taken'), 1100);
    };
    const row = h('li', { class: 'w-item w-clip' }, h('button', { class: 'w-take', type: 'button', title: 'Copy it again', onclick: again }, sort, pic, words, at, h('span', { class: 'w-taken' }, icon('check'), 'Copied')), h('span', { class: 'w-end' }, pin, key('close', 'Take it off the shelf', () => ctx.act('clips', { how: 'drop', item: one.id }))));
    return { el: row, set(next) {
      one = next;
      row.classList.toggle('pinned', !!one.pin);
      pin.setAttribute('aria-pressed', String(!!one.pin));
      pin.title = one.pin ? 'Let it go' : 'Keep it';
      pic.hidden = one.sort !== 'picture';
      words.hidden = !pic.hidden;
      if (one.thumb && pic.getAttribute('src') !== one.thumb) pic.src = one.thumb;
      put(words, one.text ? `${one.text.replace(/\s+/g, ' ').trim()}${one.more ? '…' : ''}` : '');
      sort.style.background = one.sort === 'colour' ? one.text.trim() : '';
      sort.replaceChildren(icon(one.pin ? 'pin' : { link: 'link', mail: 'mail', picture: 'camera', colour: '' }[one.sort] ?? 'text'));
      put(at, one.pin || !one.at ? '' : ago(one.at));
    } };
  });
  let d = {};
  const tick = () => (show(d.items || []), 60e3);
  return { el, tick, set(w) {
    d = w.data;
    const n = (d.items || []).length;
    // Otherwise it would look as if the shelf had missed it.
    const held = d.held ? 'The last thing you copied looks like a password or a private number, so I left it off.' : '';
    put(none, held || 'What you copy next shows up here. Click it to copy it again.');
    put(kept, held || 'Kept only while Bob runs');
    none.hidden = !!n;
    foot.hidden = !(d.items || []).some((i) => !i.pin);
    ctx.badge(n ? `${n}` : '');
    tick();
  } };
}

// -------------------------------------------------------------------- a converter ---
/** One unit into another of its group; money by its rates for one euro. @returns null when a rate is missing */
export function converted(n, group, from, to, units, rates) {
  if (group === 'heat') {
    const c = from === '°F' ? ((n - 32) * 5) / 9 : from === 'K' ? n - 273.15 : n;
    return to === '°F' ? (c * 9) / 5 + 32 : to === 'K' ? c + 273.15 : c;
  }
  const worth = (sign) => (group === 'money' ? (rates?.[sign] ? 1 / rates[sign] : 0) : units.find((u) => u[0] === sign)?.[2] || 0);
  return worth(from) && worth(to) ? (n * worth(from)) / worth(to) : null;
}
/** As many places as mean something: 1,234.5  0.0625  3.28 */
export function tidy(n, money = false) {
  if (n === null || !Number.isFinite(n)) return '';
  const big = Math.abs(n), places = money ? 2 : big >= 1000 ? 1 : big >= 1 ? 2 : big === 0 ? 0 : Math.min(8, 2 - Math.floor(Math.log10(big)));
  return n.toLocaleString('en-US', { maximumFractionDigits: places, minimumFractionDigits: money && big < 1e6 ? 2 : 0 });
}
/** "1,234.5", "1234,5" and "12*3" are all numbers people type. */
export function typed(text) {
  let t = String(text).replace(/\s|_/g, '');
  if (/^-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else t = t.replace(/^(-?\d+),(\d+)$/, '$1.$2');
  const m = /^(-?\d*\.?\d+)(?:([-+*/x×÷])(\d*\.?\d+))?$/.exec(t);
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[3]);
  const v = !m[2] ? a : { '+': a + b, '-': a - b, '*': a * b, x: a * b, '×': a * b, '/': a / b, '÷': a / b }[m[2]];
  return Number.isFinite(v) ? v : null;
}
export function convert(ctx) {
  const tabs = h('div', { class: 'w-choices', role: 'radiogroup', 'aria-label': 'What to convert' });
  const side = (label) => {
    const box = h('input', { class: 'w-field w-amount', type: 'text', inputmode: 'decimal', maxlength: '24', 'aria-label': `${label} amount`, autocomplete: 'off', spellcheck: 'false' }), unit = h('select', { class: 'w-unit', 'aria-label': `${label} unit` });
    box.addEventListener('pointerdown', () => ctx.type(box));
    box.addEventListener('focus', () => box.select());
    box.addEventListener('keydown', (e) => (['Enter', 'Escape'].includes(e.key) && box.blur(), e.stopPropagation()));
    unit.addEventListener('pointerdown', () => ctx.type(unit));
    unit.addEventListener('change', () => unit.blur());
    return { el: h('div', { class: 'w-measure' }, box, unit), box, unit };
  };
  const a = side('From'), b = side('To'), swap = key('swap', 'The other way round', () => {
    const d = now.data;
    ctx.act('convert', { from: d.to, to: d.from, value: d.value });
  }), line = h('p', { class: 'w-note w-rate' });
  const el = h('div', { class: 'w-convert' }, tabs, h('div', { class: 'w-pair' }, a.el, swap, b.el), line);
  let now = null, shape = '', wait = 0;
  const units = () => now.data.table?.[now.data.group]?.units || [];
  const got = (n, back = false) => converted(n, now.data.group, back ? now.data.to : now.data.from, back ? now.data.from : now.data.to, units(), now.data.rates);
  const money = () => now.data.group === 'money';
  const later = (value) => (clearTimeout(wait), (wait = setTimeout(() => ((wait = 0), ctx.act('convert', { value })), 500)));
  const fill = () => {
    const { value } = now.data;
    if (document.activeElement !== a.box) a.box.value = tidy(value).length < 14 ? tidy(value) : String(value);
    if (document.activeElement !== b.box) b.box.value = tidy(got(value), money());
  };
  a.box.addEventListener('input', () => {
    const v = typed(a.box.value);
    b.box.value = v === null ? '' : tidy(got(v), money());
    if (v !== null) later(v);
  });
  b.box.addEventListener('input', () => {
    const v = typed(b.box.value), n = v === null ? null : got(v, true);
    a.box.value = tidy(n, money());
    if (n !== null) later(n);
  });
  a.unit.addEventListener('change', () => ctx.act('convert', { from: a.unit.value, ...(a.unit.value === now.data.to ? { to: now.data.from } : {}) }));
  b.unit.addEventListener('change', () => ctx.act('convert', { to: b.unit.value, ...(b.unit.value === now.data.from ? { from: now.data.to } : {}) }));
  return { el, write: () => ctx.type(a.box), set(w) {
    now = w;
    const { table = {}, group, from, to, day } = w.data, next = `${group}|${Object.keys(table).length}`;
    if (next !== shape) {
      shape = next;
      tabs.replaceChildren(...Object.entries(table).map(([id, g]) => h('button', { class: 'w-choice', type: 'button', role: 'radio', 'aria-checked': String(id === group), onclick: () => ctx.act('convert', { group: id }) }, g.name)));
      for (const s of [a, b]) s.unit.replaceChildren(...units().map(([sign, name]) => h('option', { value: sign }, `${name} (${sign})`)));
    }
    if (wait) return; // they are typing
    a.unit.value = from;
    b.unit.value = to;
    fill();
    const one = got(1);
    put(line, one === null ? 'I need the internet once for today’s rates.' : `1 ${from} is ${tidy(one, money() && one >= 0.1)} ${to}${money() && day ? `, European Central Bank, ${new Date(`${day}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}` : ''}`);
  } };
}

// --------------------------------------------------------------- how the PC is doing ---
export function pc(ctx) {
  const bar = (name, act, hint) => {
    const value = h('b', {}), more = h('span', { class: 'w-sub' }), fill = h('i', {}), el = h('button', { class: 'w-meter', type: 'button', title: hint, onclick: () => ctx.act('pc', { how: act }) }, h('span', { class: 'w-who' }, name, more), value, h('span', { class: 'w-bar' }, fill));
    return { el, set(part, text, sub, bad) {
      el.hidden = part === null;
      put(value, text);
      put(more, sub || '');
      fill.style.scale = `${Math.max(0, Math.min(1, part || 0))} 1`;
      el.classList.toggle('bad', !!bad);
    } };
  };
  const all = { busy: bar('Processor', 'busy', 'What is using it'), memory: bar('Memory', 'busy', 'What is using it'), disk: bar('Disk', 'disk', 'Open the storage settings'), battery: bar('Battery', 'battery', 'Open the battery settings') };
  const net = h('span', {}), up = h('span', {}), el = h('div', { class: 'w-pc' }, ...Object.values(all).map((b) => b.el), h('p', { class: 'w-note w-under-pc' }, net, up));
  const gb = (n) => (n >= 995 ? `${(n / 1024).toFixed(1)} TB` : `${n >= 100 ? Math.round(n) : Math.round(n * 10) / 10} GB`);
  return { el, set({ data: d }) {
    all.busy.set(d.busy ?? null, `${Math.round((d.busy || 0) * 100)}%`, d.top || '', d.busy > 0.9);
    all.memory.set(d.memory ? d.memory.used / d.memory.all : null, `${Math.round(((d.memory?.used || 0) / (d.memory?.all || 1)) * 100)}%`, d.memory ? `${gb(d.memory.all - d.memory.used)} free` : '', d.memory && d.memory.used / d.memory.all > 0.92);
    all.disk.set(d.disk ? 1 - d.disk.free / d.disk.all : null, d.disk ? gb(d.disk.free) : '', d.disk ? `free of ${gb(d.disk.all)}` : '', d.disk && d.disk.free / d.disk.all < 0.07);
    all.battery.set(d.battery ? d.battery.level : null, `${Math.round((d.battery?.level || 0) * 100)}%`, d.battery ? (d.battery.charging ? 'charging' : d.battery.left || 'on battery') : '', d.battery && !d.battery.charging && d.battery.level < 0.2);
    all.battery.el.classList.toggle('good', !!d.battery?.charging);
    put(net, d.net || '');
    put(up, d.up || '');
  } };
}

// ------------------------------------------------------------------------- a month ---
const pad = (n) => String(n).padStart(2, '0');
/** The number of the week as calendars in Europe print it. */
export function weekOf(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
/** Six rows at most, from the first day of the week. */
export function monthOf(year, month, monday = false) {
  const first = new Date(year, month, 1), lead = (first.getDay() - (monday ? 1 : 0) + 7) % 7, days = new Date(year, month + 1, 0).getDate(), n = Math.ceil((lead + days) / 7) * 7;
  return Array.from({ length: n }, (_, i) => new Date(year, month, 1 - lead + i));
}
export function month(ctx) {
  const name = h('b', {}), grid = h('div', { class: 'w-days' }), said = h('p', { class: 'w-note' });
  const go = (by) => () => {
    const d = new Date(at.y, at.m + by, 1), now = new Date();
    ctx.act('month', { at: d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() ? '' : `${d.getFullYear()}-${pad(d.getMonth() + 1)}` });
  };
  const today = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('month', { at: '' }) }, 'Today');
  const el = h('div', { class: 'w-month' }, h('div', { class: 'w-monthhead' }, name, today, key('left', 'Month before', go(-1)), key('right', 'Month after', go(1))), grid, said);
  let at = { y: 0, m: 0 }, first = null, w = null, shown = '';
  const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  /** Two days pressed one after the other tell how far they are apart. */
  const press = (d) => {
    const from = first, days = from && Math.round((new Date(d).setHours(12) - new Date(from).setHours(12)) / 864e5), now = Math.round((new Date(d).setHours(12) - new Date().setHours(12, 0, 0, 0)) / 864e5);
    first = from && +from === +d ? null : d;
    const apart = (n) => `${Math.abs(n)} day${Math.abs(n) === 1 ? '' : 's'}`;
    put(said, !first ? '' : days ? `${apart(days)} between the two` : now ? `${apart(now)} ${now > 0 ? 'from today' : 'ago'}, week ${weekOf(d)}` : `Today, week ${weekOf(d)}`);
    said.hidden = !said.textContent;
    grid.querySelectorAll('button').forEach((b) => b.classList.toggle('held', !!first && b.dataset.day === day(first)));
  };
  const tick = () => {
    if (!w) return 0;
    const now = new Date(), [y, m] = w.data.at ? w.data.at.split('-').map(Number) : [now.getFullYear(), now.getMonth() + 1], key = `${y}-${m}|${day(now)}|${JSON.stringify(w.data.busy || [])}`;
    if (key !== shown) {
      shown = key;
      at = { y, m: m - 1 };
      put(name, new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }));
      today.hidden = !w.data.at;
      const monday = !!w.data.monday, all = monthOf(y, m - 1, monday), busy = new Set(w.data.busy || []);
      grid.replaceChildren(...(monday ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S']).map((n) => h('i', {}, n)), ...all.map((d) => {
        const b = h('button', { type: 'button', class: [d.getMonth() !== m - 1 && 'out', day(d) === day(now) && 'today', busy.has(day(d)) && 'busy', [0, 6].includes(d.getDay()) && 'end'].filter(Boolean).join(' '), 'aria-label': d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), onclick: () => press(d) }, String(d.getDate()));
        b.dataset.day = day(d);
        return b;
      }));
    }
    return 60e3;
  };
  said.hidden = true;
  return { el, tick, set(next) {
    w = next;
    tick();
  } };
}
