// More things that stand on the screen: how far something is, a table or a week, cards to learn
// from, the weather, and the question "how long?" of a timer. Made as those in ./kinds.js are.
import { h } from '../home/kit.js';
import { icon, key, put, svg, count, large, field, rows } from './kinds.js';

/** Hands a field over when it is left or Enter is pressed. Escape puts back what was there. */
function hands(ctx, box, give, { enter } = {}) {
  let was = box.value;
  box.addEventListener('pointerdown', () => ctx.type(box));
  box.addEventListener('focus', () => (was = box.value));
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') (box.value = was), box.blur();
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      enter ? enter() : box.blur();
    }
    e.stopPropagation();
  });
  box.addEventListener('blur', () => box.value !== was && give((was = box.value)));
}

// ------------------------------------------------------------------------- how long? ---
const LENGTHS = [1, 5, 10, 15, 25, 45];
export function chooser(ctx) {
  const other = field(ctx, 'or 1 hour 20', (text) => ctx.act('timer', { how: 'length', text }), { label: 'How long?', cls: 'w-other' });
  const el = h('div', { class: 'w-round w-choose' }, h('p', { class: 'w-ask' }, 'How long?'),
    h('div', { class: 'w-lengths' }, ...LENGTHS.map((n) => h('button', { class: 'w-length', type: 'button', 'aria-label': `${n} ${n === 1 ? 'minute' : 'minutes'}`, onclick: () => ctx.act('timer', { how: 'length', text: `${n} minutes` }) }, h('b', {}, String(n)), h('span', {}, 'min')))), other);
  return { el, write: () => ctx.type(other) };
}

// --------------------------------------------------------------------- how far it is ---
export function progress(ctx) {
  const big = h('b', { class: 'w-huge' }), sub = h('span', { class: 'w-sub' }), fill = h('i', {}), knob = h('span', { class: 'w-knob' });
  const track = h('div', { class: 'w-track', role: 'slider', tabindex: '-1', 'aria-label': 'How far', 'aria-valuemin': '0' }, fill, knob);
  const less = key('minus', 'A little less', () => step(-1)), more = key('plus', 'A little more', () => step(1), 'main');
  const el = h('div', { class: 'w-progress' }, h('div', { class: 'w-tally' }, less, h('div', { class: 'w-in' }, big, sub), more), track);
  let d = null, held = false, full = null;
  const by = () => (d.goal === 100 ? 5 : d.goal <= 40 ? 1 : Math.max(1, Math.round(d.goal / 20)));
  const step = (n) => ctx.act('progress', { value: Math.max(0, Math.min(d.goal, d.value + n * by())) });
  function show(value) {
    const part = Math.min(1, value / d.goal), percent = !d.unit || d.unit === '%';
    // Money has its sign in front of it.
    const money = /^[$€£¥]$/.test(d.unit || ''), said = (n) => (money ? d.unit : '') + count(Math.round(n));
    large(big, percent && d.goal === 100 ? `${Math.round(value)}%` : said(value));
    big.classList.toggle('word', big.textContent.length > 4);
    put(sub, percent && d.goal === 100 ? (value >= d.goal ? 'Done' : value ? `${Math.round(d.goal - value)}% to go` : 'Not started') : `of ${said(d.goal)}${percent || money ? '' : ` ${d.unit}`}`);
    fill.style.width = `${part * 100}%`;
    knob.style.left = `${part * 100}%`;
    track.setAttribute('aria-valuemax', String(d.goal));
    track.setAttribute('aria-valuenow', String(Math.round(value)));
    el.classList.toggle('full', value >= d.goal);
  }
  const at = (e) => {
    const r = track.getBoundingClientRect(), part = Math.max(0, Math.min(1, (e.clientX - r.x) / r.width));
    return Math.round(part * d.goal);
  };
  track.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    track.setPointerCapture(e.pointerId);
    held = true;
    show(at(e));
  });
  track.addEventListener('pointermove', (e) => held && show(at(e)));
  track.addEventListener('pointerup', (e) => held && ((held = false), ctx.act('progress', { value: at(e) })));
  track.addEventListener('pointercancel', () => ((held = false), show(d.value)));
  return { el, set(w) {
    d = w.data;
    if (!held) show(d.value);
    const done = d.value >= d.goal;
    if (done && full === false) ctx.cheer?.();
    full = done;
  } };
}

// ------------------------------------------------------------------- rows and columns ---
export function table(ctx) {
  const grid = h('div', { class: 'w-grid', role: 'table' }), el = h('div', { class: 'w-table' }, grid);
  const addRow = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('tablerow', { add: true }) }, 'Add a row'), addCol = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('tablecol', { add: true }) }, 'Add a column');
  el.append(h('div', { class: 'w-foot' }, addRow, addCol));
  let shape = '', cells = [], d = null;
  const today = () => new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
  function cell(row, col) {
    const head = row < 0, box = h('textarea', { class: `w-cell${head ? ' head' : ''}${d.week && !col ? ' at' : ''}`, rows: '1', maxlength: head ? '40' : '80', spellcheck: 'false', 'aria-label': head ? `Heading ${col + 1}` : `Row ${row + 1}, ${d.cols[col] || `column ${col + 1}`}` });
    hands(ctx, box, (text) => ctx.act('cell', { row, col, text }), { enter: () => {
      const below = cells.find((c) => c.row === row + 1 && c.col === col);
      below ? ctx.type(below.box) : box.blur();
    } });
    return { row, col, box };
  }
  return { el, write: () => cells[d?.cols.some(Boolean) ? d.cols.length : 0] && ctx.type(cells[d.cols.some(Boolean) ? d.cols.length + (d.week ? 1 : 0) : 0].box), set(w) {
    d = w.data;
    const now = `${d.cols.length}x${d.rows.length}${d.week}`;
    if (now !== shape) {
      shape = now;
      cells = [-1, ...d.rows.keys()].flatMap((row) => d.cols.map((_, col) => cell(row, col)));
      grid.style.setProperty('--cols', d.week ? `52px repeat(${d.cols.length - 1}, minmax(0, 1fr))` : `repeat(${d.cols.length}, minmax(0, 1fr))`);
      el.style.setProperty('--n', String(d.cols.length));
      grid.replaceChildren(...[-1, ...d.rows.keys()].map((row) => h('div', { class: `w-row${row < 0 ? ' head' : ''}`, role: 'row' }, ...cells.filter((c) => c.row === row).map((c) => c.box),
        row >= 0 && key('close', 'Remove this row', () => ctx.act('tablerow', { drop: row })))));
      addCol.hidden = d.week || d.cols.length > 7;
      addRow.hidden = d.rows.length > 39;
    }
    const day = today();
    for (const { row, col, box } of cells) {
      const text = row < 0 ? d.cols[col] : d.rows[row][col];
      if (document.activeElement !== box && box.value !== text) box.value = text;
      if (row < 0) box.placeholder = d.week && !col ? '' : 'Heading';
      box.classList.toggle('today', d.week && !!col && !!d.cols[col] && day.startsWith(d.cols[col].toLowerCase().slice(0, 3)));
      box.classList.toggle('some', d.week && row >= 0 && col > 0 && !!text);
    }
  } };
}

// ----------------------------------------------------------------- cards to learn from ---
export function cards(ctx) {
  const front = h('span', { class: 'w-words' }), backs = h('span', { class: 'w-words' });
  const face = h('button', { class: 'w-face', type: 'button', onclick: () => ctx.act('card', { how: 'turn' }) }, h('span', { class: 'w-front' }, h('small', {}, 'Question'), front), h('span', { class: 'w-back' }, h('small', {}, 'Answer'), backs));
  const again = h('button', { class: 'w-pill', type: 'button', onclick: () => ctx.act('card', { how: 'again' }) }, 'Not yet'), knew = h('button', { class: 'w-pill main', type: 'button', onclick: () => ctx.act('card', { how: 'knew' }) }, 'I knew it'), turn = h('button', { class: 'w-pill main', type: 'button', onclick: () => ctx.act('card', { how: 'turn' }) }, 'Show the answer');
  const plus = key('plus', 'Add a card', () => (adding = !adding, arrange(), adding && ctx.type(ask))), prev = key('back', 'The one before', () => ctx.act('card', { how: 'back' }));
  const boxes = h('div', { class: 'w-boxbar', 'aria-hidden': 'true' });
  const ask = h('input', { class: 'w-field', type: 'text', maxlength: '240', placeholder: 'Question', 'aria-label': 'Question', spellcheck: 'false' }), answer = h('input', { class: 'w-field', type: 'text', maxlength: '240', placeholder: 'Answer', 'aria-label': 'Answer', spellcheck: 'false' });
  const save = () => {
    if (!ask.value.trim()) return ctx.type(ask);
    if (!answer.value.trim()) return ctx.type(answer);
    ctx.act('newcard', { front: ask.value.trim(), back: answer.value.trim() });
    ask.value = answer.value = '';
    ctx.type(ask); // the next one
  };
  [ask, answer].forEach((box) => {
    box.addEventListener('pointerdown', () => ctx.type(box));
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
      if (e.key === 'Escape') box.blur(), (adding = !d.cards.length), arrange();
      e.stopPropagation();
    });
  });
  const form = h('div', { class: 'w-newcard' }, h('label', {}, ask), h('label', {}, answer), h('button', { class: 'w-pill main', type: 'button', onclick: save }, 'Add card'));
  const keys = h('div', { class: 'w-keys' }, prev, turn, again, knew, plus);
  const el = h('div', { class: 'w-cards' }, face, boxes, keys, form);
  let d = { cards: [] }, adding = false, was = '';
  function arrange() {
    const none = !d.cards.length;
    form.hidden = !(none || adding);
    face.hidden = boxes.hidden = keys.hidden = none;
    turn.hidden = d.turned;
    again.hidden = knew.hidden = !d.turned;
    prev.hidden = d.turned || d.cards.length < 2;
    plus.hidden = d.turned;
    plus.setAttribute('aria-pressed', String(adding));
  }
  return { el, write: () => ctx.type(ask), set(w) {
    d = w.data;
    const c = d.cards[d.at];
    if (c) {
      if (c.id !== was) face.classList.add('still'), requestAnimationFrame(() => requestAnimationFrame(() => face.classList.remove('still'))); // the next question must not turn over with its answer showing
      was = c.id;
      put(front, c.front);
      put(backs, c.back);
      face.classList.toggle('long', Math.max(c.front.length, c.back.length) > 60);
      face.classList.toggle('turned', d.turned);
      face.setAttribute('aria-label', d.turned ? `Answer: ${c.back}` : `Question: ${c.front}`);
      const known = d.cards.filter((x) => x.box >= 2).length, met = d.cards.filter((x) => x.box === 1).length, all = d.cards.length;
      boxes.replaceChildren(h('i', { class: 'known', style: `width:${(known / all) * 100}%` }), h('i', { class: 'met', style: `width:${(met / all) * 100}%` }));
      ctx.badge(known === all ? 'All known' : `${known} of ${all} known`);
    } else ctx.badge('');
    arrange();
  } };
}

// ------------------------------------------------------------------------- the weather ---
const CLOUD = 'M20 45a10 10 0 0 1 .8-19.900 14 14 0 0 1 27-1.300A11 11 0 0 1 47 45z';
let skies = 0;
/** A small picture of the sky, by the names of ../../main/weather.js. */
export function skyPicture(name) {
  const [kind, night] = String(name).split('-'), all = [], id = `sky${skies++}`, own = (part) => `url(#${id}${part})`;
  const shade = (part, tag, set, ...stops) => svg(tag, { id: `${id}${part}`, ...set }, ...stops.map(([offset, colour]) => svg('stop', { offset, 'stop-color': colour })));
  const defs = svg('defs', {}, shade('s', 'radialGradient', { cx: 0.36, cy: 0.3, r: 0.8 }, [0, '#fff6cf'], [0.5, '#ffd052'], [1, '#ff9d2b']), shade('m', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [0, '#fffdf2'], [1, '#bdb2f0']),
    shade('p', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [0.1, '#ffffff'], [1, '#c9d8f0']), shade('b', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [0, '#dfe8f7'], [1, '#93a9cd']));
  if (kind === 'clear' || kind === 'partly') {
    const [cx, cy, r] = kind === 'clear' ? [32, 32, 14] : [41, 21, 11];
    if (night) all.push(svg('path', { class: 'moon', fill: own('m'), d: `M${cx + r * 0.9} ${cy + r * 0.5}A${r} ${r} 0 1 1 ${cx - r * 0.2} ${cy - r}a${r * 0.82} ${r * 0.82} 0 0 0 ${r * 1.1} ${r * 1.5}z` }));
    else {
      all.push(svg('circle', { class: 'halo', cx, cy, r: r + 5 }), svg('circle', { class: 'sun', fill: own('s'), cx, cy, r }));
      if (kind === 'clear') for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6, from = r + 7.5, to = r + (i % 2 ? 9.5 : 12);
        all.push(svg('line', { class: 'ray', x1: cx + Math.cos(a) * from, y1: cy + Math.sin(a) * from, x2: cx + Math.cos(a) * to, y2: cy + Math.sin(a) * to }));
      }
    }
  }
  if (!['clear', 'partly'].includes(kind)) all.push(svg('path', { class: 'behind', fill: own('b'), d: CLOUD, transform: 'translate(20 -1) scale(0.74)' })); // a second one gives it depth
  if (kind !== 'clear') all.push(svg('path', { class: 'puff', fill: own('p'), d: CLOUD }));
  if (kind === 'fog') all.push(svg('line', { class: 'mist', x1: 16, y1: 51, x2: 48, y2: 51 }), svg('line', { class: 'mist', x1: 22, y1: 57, x2: 42, y2: 57 }));
  if (['rain', 'storm'].includes(kind)) for (const x of kind === 'storm' ? [20, 46] : [22, 33, 44]) all.push(svg('line', { class: 'drop', x1: x + 1.5, y1: 49, x2: x - 1.5, y2: 57 }));
  if (kind === 'snow') for (const [x, y] of [[22, 51], [33, 55], [44, 51]]) all.push(svg('circle', { class: 'flake', cx: x, cy: y, r: 2.2 }));
  if (kind === 'storm') all.push(svg('path', { class: 'bolt', d: 'M35 40l-7 11h5l-2 9 8-12h-5l3-8z' }));
  return svg('svg', { viewBox: '0 0 64 64', class: 'w-skypic', 'aria-hidden': 'true' }, defs, ...all);
}
export function weather() {
  const pic = h('div', { class: 'w-pic' }), temp = h('b', { class: 'w-huge' }), hilo = h('span', { class: 'w-sub' }), place = h('span', { class: 'w-words' }), wet = h('span', { class: 'w-sub' }), none = h('p', { class: 'w-note' }, 'Looking at the sky…');
  const all = h('div', { class: 'w-weather' }, pic, h('div', { class: 'w-in' }, temp, hilo), h('div', { class: 'w-under' }, place, wet));
  const el = h('div', {}, none, all);
  return { el, set({ title, data: { card: c, failed } }) {
    none.hidden = !!c;
    all.hidden = !c;
    put(none, failed ? 'The forecast did not come through. I’ll try again.' : 'Looking at the sky…');
    if (!c) return;
    all.dataset.sky = c.icon;
    pic.replaceChildren(skyPicture(c.icon));
    put(temp, `${c.temp}°`);
    put(hilo, `${c.hi}° / ${c.lo}°`);
    put(place, c.place && c.place !== title ? c.place : ''); // the title has it already
    put(wet, `${c.wet}% ${/^snow/.test(c.icon) ? 'snow' : 'rain'}`);
  } };
}
