// The path of a goal: a line that rises from the first day to the due day, with one dot for each step where its day lies. For
// readers it is one drawing with a text; the steps below it on the page are the way with the keyboard. It is as wide as its
// place without being measured, since the line is stretched and the dots stand in percent.
import { TIME, play, pop } from '../motion.js';

/** From one place to another, by how much it was away: for the dots on the path. Not by transform, which a diamond would turn with itself. */
const from = (el, x, y) => (Math.abs(x) + Math.abs(y) > 0.5 ? play(el, [{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { time: TIME.move }) : null);

const START = 0.015, END = 0.945; // where the first and the last dot may stand; behind that is the flag
const WHO = { bob: 'mine', you: 'yours', decide: 'a decision' };
const STATE = { going: 'under way', done: 'done', part: 'not all there', failed: 'did not work', stale: 'out of date', held: 'waits for you', skipped: 'left out' };

/** How high it is there, in percent from the top. It rises in one calm wave. @param t 0..1 */
export const rise = (t) => 86 - 64 * (t * t * (3 - 2 * t)) + 1.5 * Math.sin(t * Math.PI * 4);
const place = (x) => START + (END - START) * x;
const curve = (a, b, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return `${(t * 1000).toFixed(1)} ${rise(t).toFixed(2)}`; }).join('L');

/** What a reader hears of it. */
export function told({ path, span, done, all, due, next }) {
  const at = path.filter((s) => s.state === 'going').map((s) => s.title);
  const then = typeof next === 'string' ? next : next?.yours?.title;
  return [`The way from ${span?.from || 'now'} to ${span?.to || due?.text || 'the end'}: ${done} of ${all} steps done.`, at.length && `Under way: ${at.join(', ')}.`, then && `Next: ${then}.`].filter(Boolean).join(' ');
}

/**
 * @param small for a card: no days, nothing to press
 * @param pick (id) => leads to its step
 * @returns the drawing, with .set(goal, { ticked }) for when something has changed; ticked: the step that they have just ticked
 */
export function drawPath({ h }, goal, { small = false, pick } = {}) {
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  const line = (cls) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('class', cls); svg.append(p); return p; };
  svg.setAttribute('viewBox', '0 0 1000 100');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const under = line('gl-under'), all = line('gl-line'), walked = line('gl-walked');
  all.setAttribute('d', `M${curve(0, 0.985)}`);
  const dots = new Map(), row = h('div', { class: 'gl-dots', 'aria-hidden': 'true' }), flag = h('i', { class: 'gl-flag', 'aria-hidden': 'true' }), today = h('i', { class: 'gl-today', 'aria-hidden': 'true' });
  const days = small ? null : h('div', { class: 'gl-days', 'aria-hidden': 'true' }, h('span', {}), h('span', { class: 'gl-now' }, 'Today'), h('span', {}));
  const el = h('div', { class: `gl-path${small ? ' gl-small' : ''}`, role: small ? null : 'img', 'aria-hidden': small ? 'true' : null }, h('div', { class: 'gl-sky' }, svg, today, row, flag), days);
  if (pick) row.addEventListener('click', (e) => e.target.dataset?.step && pick(e.target.dataset.step));

  el.set = (next, { ticked = '' } = {}) => {
    const { path = [], span = null, state } = next, over = state === 'done', width = row.clientWidth, high = row.clientHeight;
    if (!small) el.setAttribute('aria-label', told(next));
    el.classList.toggle('gl-over', over);
    el.classList.toggle('gl-many', path.length > 15);
    // The line is lit as far as time has come, and all of it once the goal is reached.
    const now = over ? 0.985 : span?.today === null || span?.today === undefined ? 0 : place(span.today), lit = state === 'draft' ? 0 : now;
    walked.setAttribute('d', lit > 0.002 ? `M${curve(0, lit)}` : '');
    under.setAttribute('d', lit > 0.002 ? `M${curve(0, lit)}L${(lit * 1000).toFixed(1)} 100L0 100Z` : '');
    today.hidden = over || !now || small;
    if (!today.hidden) today.style.cssText = `left: ${(now * 100).toFixed(2)}%; top: ${rise(now).toFixed(2)}%`;
    const seen = new Set();
    for (const s of path) {
      seen.add(s.id);
      const x = place(s.x), was = dots.get(s.id), dot = was?.el || h('i', { 'data-step': s.id });
      const names = `gl-dot gl-${s.who}`, title = `${s.title}${STATE[s.state] ? ` · ${STATE[s.state]}` : ''}${s.who === 'bob' ? '' : ` · ${WHO[s.who]}`}`;
      if (dot.className !== names) dot.className = names;
      const other = dot.dataset.is !== s.state;
      dot.dataset.is = s.state;
      if (pick && dot.title !== title && dot.dataset.tip === undefined) dot.title = title;
      dot.style.left = `${(x * 100).toFixed(2)}%`;
      dot.style.top = `${rise(x).toFixed(2)}%`;
      if (!was) row.append(dot);
      else if (was.x !== x && width) from(dot, (was.x - x) * width, ((rise(was.x) - rise(x)) / 100) * high);
      else if (other && ticked === s.id) pop(dot);
      dots.set(s.id, { el: dot, x });
    }
    for (const [id, d] of dots) if (!seen.has(id)) d.el.remove(), dots.delete(id);
    if (days) {
      const [first, mid, last] = days.children;
      first.textContent = span?.from || '';
      last.textContent = span?.to || '';
      mid.hidden = today.hidden;
      mid.style.cssText = `left: ${(now * 100).toFixed(2)}%; translate: ${now < 0.05 ? '-8px' : now > 0.95 ? '-100%' : '-50%'} 0`; // never over the edge
      first.hidden = !mid.hidden && now < 0.16; // the two would lie over one another
      last.hidden = !mid.hidden && now > 0.82;
    }
    return el;
  };
  return el.set(goal);
}
