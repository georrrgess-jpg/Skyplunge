// The drawings of the Study page: the days of the last weeks, how well things sit over time, and the way to an exam.
import { h, tell } from './kit.js';

const DAY = 864e5, NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const date = (day, how) => new Date(day * DAY).toLocaleDateString('en-US', { timeZone: 'UTC', ...how });
const long = (day) => date(day, { weekday: 'long', month: 'long', day: 'numeric' });
const weekday = (day) => (((day + 3) % 7) + 7) % 7; // the first day of all was a Thursday
const cards = (n) => `${n} ${n === 1 ? 'card' : 'cards'}`;

/** The last weeks, a small square for each day and darker where there was more. @param days cards of each day, the last one is today */
export function heat(days, today, label) {
  const first = today - days.length + 1, box = h('div', { class: 'st-heat', role: 'img', 'aria-label': label }), months = h('div', { class: 'st-months', 'aria-hidden': 'true' });
  const weeks = Math.ceil((weekday(first) + days.length) / 7);
  let last = '', free = 0;
  for (let w = 0; w < weeks; w++) {
    const name = date(Math.max(first, first - weekday(first) + w * 7), { month: 'short' }), fresh = name !== last && w >= free && w < weeks - 1;
    if (fresh) (last = name), (free = w + 3); // so that no name lies on the next
    months.append(h('span', {}, fresh ? name : ''));
  }
  box.append(...days.map((n, i) => {
    const day = first + i, el = h('i', { class: `l${n ? (n < 5 ? 1 : n < 12 ? 2 : n < 25 ? 3 : 4) : 0}${day === today ? ' now' : ''}`, title: `${long(day)}: ${n ? cards(n) : 'nothing'}` });
    if (!i) el.style.gridRowStart = String(weekday(day) + 1);
    return el;
  }));
  return h('div', { class: 'st-heat-in' }, months, box);
}

/** How far the cards of a deck have come, as one bar. @param n [new, being learned, nearly there, sitting] */
export const STAGE = [['sits', 'Sits', 3], ['near', 'Nearly', 2], ['learn', 'Learning', 1], ['fresh', 'New', 0]];
export const stageWords = (n) => STAGE.filter(([, , i]) => n[i]).map(([, name, i]) => `${n[i]} ${i === 3 && n[i] > 1 ? 'sit' : name.toLowerCase()}`).join(', ');
export const stageBar = (n) => h('div', { class: 'st-stages', role: 'img', 'aria-label': stageWords(n) || 'No cards' }, ...STAGE.filter(([, , i]) => n[i]).map(([name, , i]) => {
  const el = h('i', { class: name });
  el.style.flexGrow = String(n[i]);
  return el;
}));
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/** What sits, what nearly does and what is being learned, day by day, one upon the other. Under the mouse or the arrow keys the legend tells the numbers of that day. */
export function curve(history, today) {
  const legend = h('div', { class: 'st-legend' }), when = h('p', {}), now = history.at(-1)?.n || [0, 0, 0, 0], days = [...history];
  const read = (x) => ((when.textContent = x.day === today ? `Today, of ${cards(x.n.reduce((a, b) => a + b, 0))}` : long(x.day)), legend.replaceChildren(...STAGE.map(([cls, name, i]) => h('span', {}, h('i', { class: cls, 'aria-hidden': 'true' }), name, h('b', {}, String(x.n[i]))))));
  read({ day: today, n: now });
  if (days.length < 3) return h('div', { class: 'st-curve' }, when, stageBar(now), legend, h('p', {}, 'From here on I keep how it grows, day by day.'));
  const most = Math.max(1, ...days.map(({ n }) => n[1] + n[2] + n[3])), svg = s('svg', { viewBox: '0 0 300 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }), x = (i) => (i / (days.length - 1)) * 300, y = (v) => 100 - (v / most) * 96;
  const under = days.map(() => 0);
  for (const [cls, , i] of STAGE.slice(0, 3)) {
    const low = [...under];
    days.forEach(({ n }, d) => (under[d] += n[i]));
    svg.append(s('path', { class: cls, d: `M${under.map((v, d) => `${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}L${low.map((v, d) => `${x(d).toFixed(1)} ${y(v).toFixed(1)}`).reverse().join('L')}Z` }));
  }
  const line = h('i', { class: 'st-at', hidden: true }), plot = h('div', { class: 'st-plot', tabindex: '0', role: 'img', 'aria-label': `How well your cards sit over ${days.length} days. Today: ${stageWords(now)}. The arrow keys go from day to day.` }, svg, line);
  let at = days.length - 1;
  const show = (i, aloud) => {
    at = Math.max(0, Math.min(days.length - 1, i));
    line.hidden = false;
    line.style.left = `${(at / (days.length - 1)) * 100}%`;
    read(days[at]);
    if (aloud) tell(`${long(days[at].day)}: ${stageWords(days[at].n)}`);
  };
  const rest = () => ((line.hidden = true), (at = days.length - 1), read({ day: today, n: now }));
  plot.addEventListener('pointermove', (e) => { const r = plot.getBoundingClientRect(); show(Math.round(((e.clientX - r.left) / r.width) * (days.length - 1))); });
  plot.addEventListener('pointerleave', rest);
  plot.addEventListener('blur', rest);
  plot.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) e.preventDefault(), show(at + step, true);
  });
  return h('div', { class: 'st-curve' }, when, plot, h('div', { class: 'st-ends', 'aria-hidden': 'true' }, h('span', {}, date(days[0].day, { month: 'short', day: 'numeric' })), h('span', {}, 'Today')), legend);
}

const KIND = { test: ['Trial exam', 'try a whole exam'], light: ['Last look', 'a last look at all of it'], free: ['Free', 'nothing to do'], exam: ['Exam', 'the exam'] };
/** One day of the way to an exam. */
function dayCell(d, today, weeks) {
  const min = d.minutes ? `${d.minutes} min` : '', [word] = KIND[d.kind] || [], done = d.day === today && d.done > 0;
  const said = [`${d.day === today ? 'Today' : long(d.day)}`, d.kind === 'exam' ? 'the exam' : [d.all ? cards(d.all) : '', d.fresh ? `${d.fresh} of them new` : '', min && `about ${d.minutes} minutes`, KIND[d.kind]?.[1]].filter(Boolean).join(', ')].join(': ');
  return h('div', { class: `st-day ${d.kind}${d.day === today ? ' now' : ''}`, role: 'listitem', 'aria-label': `${said}${done ? `. ${d.done} done already` : ''}`, title: said },
    h('small', {}, d.day === today ? 'Today' : date(d.day, !weeks ? { weekday: 'short', day: 'numeric' } : date(d.day, { day: 'numeric' }) === '1' ? { month: 'short', day: 'numeric' } : { day: 'numeric' })),
    h('b', {}, d.kind === 'exam' ? 'Exam' : d.all ? String(d.all) : done ? 'Done' : 'Free'),
    h('em', {}, d.kind === 'exam' ? '' : word && word !== 'Free' ? word : d.all ? min : ''));
}
/** @param weeks false for the next days in one row, true for a calendar from Monday to Sunday */
export function planned(days, today, { weeks = false } = {}) {
  const box = h('div', { class: `st-plan${weeks ? ' weeks' : ''}`, role: 'list', 'aria-label': 'The plan, day by day' }, ...days.map((d) => dayCell(d, today, weeks)));
  if (!weeks || !days.length) return box;
  if (box.firstElementChild) box.firstElementChild.style.gridColumnStart = String(weekday(days[0].day) + 1);
  return h('div', {}, h('div', { class: 'st-names', 'aria-hidden': 'true' }, ...NAMES.map((n) => h('span', {}, n))), box);
}
