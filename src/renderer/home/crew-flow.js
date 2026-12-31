// The upper part of the Workshop: the large job as the living line of the full view (deck-river.js), and above it what was
// asked meanwhile, each answer tied to the moment on the line at which the question came. It is the same as on the screen-wide
// sheet, only smaller, and a key leads there.
import { river } from '../deck-river.js';
import { thing } from '../deck-things.js';
import { el, inkOf, key, put } from '../deck-kit.js';
import { ease } from '../ease.js';
import { cents, isOver, joined, needsYou, placeOnLine, spreadRow, took } from '../deck-logic.js';

const NS = 'http://www.w3.org/2000/svg', MOST = 4, LEAST = 196, GAP = 12;

/**
 * Nothing of it is made before there is something to show.
 * @param call asks the main process  @param tried tells a failure in words
 */
export function flow(can) {
  const root = el('section', { class: 'cw-flow', 'aria-labelledby': 'cw-flow', hidden: true });
  let made = null;
  return {
    el: root,
    draw(now) {
      if (made || now.main || now.threads?.length) (made ||= make(root, can)).draw(now);
    },
    stop: () => made?.stop(),
  };
}

function make(root, { call, tried }) {
  const name = el('h2', { id: 'cw-flow' }), sum = el('p'), asked = el('div', { class: 'cw-asked', role: 'group', 'aria-label': 'Questions meanwhile' }), ties = document.createElementNS(NS, 'svg');
  ties.setAttribute('class', 'cw-ties');
  ties.setAttribute('aria-hidden', 'true');
  const more = el('p', { class: 'cw-older' }), line = river({ size: 72 }), whole = key('window', 'Full view', tried(() => call('whole')), { label: 'Show everything I’m doing across the screen' });
  root.append(el('header', {}, el('div', {}, name, sum), whole), el('div', { class: 'cw-river' }, asked, ties, line.el), more);
  // So many answers have room side by side; the older ones are in the full view.
  const fits = () => { const W = asked.parentNode.clientWidth; return W > 620 ? Math.max(2, Math.min(MOST, Math.floor((W + GAP) / (least() + GAP)))) : MOST; }, least = () => LEAST * Math.min(1.5, ease().text);
  const tiles = new Map(), size = new ResizeObserver(() => state && (fits() === shown ? lay() : draw(state)));
  let all = null, clock = null, state = null, shown = 0;
  const since = Date.now();
  size.observe(root);
  const does = {
    act: tried((id, action, value) => call('thread', { id, action, value })), job: tried((what, data) => call(what, data)), answer() {}, pick() {},
    changed: () => lay(),
  };

  function draw(now) {
    state = now;
    const byJob = Object.fromEntries((now.jobs || []).filter((j) => j.question).map((j) => [j.id, { question: j.step }]));
    all = joined({ ...now, asks: byJob, now: Date.now(), since });
    const { questions } = all, main = now.main && all.main?.id === now.main ? all.main : null;
    all.main = main;
    root.hidden = !main && !questions.length;
    clearInterval(clock);
    clock = null;
    if (root.hidden) return stop();
    const few = questions.slice(-(shown = fits()));
    put(name, main ? main.title : 'Asked meanwhile');
    ties.style.display = '';
    line.el.hidden = !main;
    if (main) line.show(main, all.stages, { open: all.open });
    else line.stop(), (ties.style.display = 'none');
    sums();
    if (main && !main.paused && !needsYou(main)) clock = setInterval(sums, 1000);
    for (const [id, one] of tiles) if (!few.some((t) => t.id === id)) one.stop(), one.el.remove(), tiles.delete(id);
    few.forEach((t, i) => {
      let one = tiles.get(t.id);
      if (!one) tiles.set(t.id, (one = thing(t, does)));
      else one.show(t);
      if (asked.children[i] !== one.el) asked.insertBefore(one.el, asked.children[i] || null);
    });
    asked.hidden = !few.length;
    const older = questions.length - few.length;
    more.hidden = !older;
    put(more, older ? `${older} more in the full view` : '');
    lay();
  }
  function sums() {
    const { main, questions } = all, price = cents(questions.reduce((n, t) => n + (t.cost || 0), 0) + (main?.cost || 0)), n = questions.length;
    put(sum, [main && (main.paused ? 'Paused' : needsYou(main) ? 'Needs your answer' : `${took(main, Date.now())} so far`), n && `${n} question${n === 1 ? '' : 's'} meanwhile`, price].filter(Boolean).join(' · '));
  }

  /** Each answer stands as near to its moment as the others let it. In a narrow window they stand in a grid, without lines. */
  function lay() {
    const { main, stages } = all, here = all.questions.map((t) => tiles.get(t.id)).filter(Boolean), W = asked.parentNode.clientWidth, n = here.length;
    line.measure();
    const { spots } = line.spot(), wide = Math.min(250, (W - GAP * (n - 1)) / Math.max(1, n)), tied = !!main && n > 0 && spots.length > 0 && wide >= least() - 1 && W > 620;
    asked.classList.toggle('tied', tied);
    ties.replaceChildren();
    if (!tied) return here.forEach((o) => (o.el.style.transform = o.el.style.width = ''));
    const at = (x) => { // stages stand where the page has put them
      const i = Math.max(0, stages.findLastIndex((s) => s.x <= x)), a = stages[i], b = stages[i + 1];
      return b && spots[i + 1] ? spots[i].x + (spots[i + 1].x - spots[i].x) * ((x - a.x) / (b.x - a.x)) : spots[i]?.x ?? 0;
    };
    const to = here.map((o) => at(placeOnLine(stages, all.questions.find((t) => t.id === o.id).started, state.now || Date.now()))), xs = spreadRow(to.map((want) => ({ want, w: wide })), 0, W, GAP);
    here.forEach((o, i) => Object.assign(o.el.style, { width: `${wide}px`, transform: `translateX(${xs[i].toFixed(1)}px)` }));
    const y1 = line.el.offsetTop + spots[0].y;
    here.forEach((o, i) => {
      const y0 = o.el.offsetTop + o.el.offsetHeight, cx = xs[i] + wide / 2, bob = Math.abs(to[i] - line.spot().x) < 12, end = y1 - (bob ? 23 : 4), m = (y0 + end) / 2, ink = inkOf(o.id), over = isOver(all.questions.find((t) => t.id === o.id));
      for (const [d, kind] of [[`M${cx},${y0}C${cx},${m} ${to[i]},${m} ${to[i]},${end}`, over ? 'over' : ''], ...(bob ? [] : [[`M${to[i]},${y1}h0.01`, 'knot']])]) { // Bob himself is in no need of a knot
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('class', kind);
        p.style.color = ink;
        ties.append(p);
      }
    });
  }
  function stop() {
    clearInterval(clock);
    clock = null;
    line.stop();
    for (const one of tiles.values()) one.stop(), one.el.remove();
    tiles.clear();
  }
  return { draw, stop: () => (stop(), size.disconnect()) };
}
