// The living line: the large job as one line with its stages, on which Bob himself stands where he is just now. Behind him
// it is done, before him it is still faint. The full view has it across the screen, the Workshop across its page, and on a
// narrow one it stands upright. He goes on by a spring, and nothing is drawn once he has arrived.
import { Bob } from './bob.js';
import { calm } from './ease.js';
import { Spring, faceOf, isOver, needsYou } from './deck-logic.js';
import { el, put, set } from './deck-kit.js';
import { arrive, vanish } from './motion.js';

/** One loop for some springs, which ends when all of them stand still. @param draw puts them on the page */
export function mover(draw) {
  const all = new Set();
  let raf = 0, last = 0;
  const frame = (t) => {
    raf = 0;
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    let moving = false;
    for (const s of all) moving = s.step(dt) || moving;
    draw();
    if (moving) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  return {
    add: (...list) => (list.forEach((s) => all.add(s)), list[0]),
    drop: (...list) => list.forEach((s) => all.delete(s)),
    go() {
      if (calm()) return this.settle();
      if (!raf) raf = requestAnimationFrame(frame);
    },
    settle() {
      cancelAnimationFrame(raf);
      raf = last = 0;
      for (const s of all) s.jump(s.to);
      draw();
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    running: () => !!raf,
  };
}

/** @param o { size: of Bob, accent: his colour as chosen in the settings } */
export function river({ size = 92, accent = '#FFB020' } = {}) {
  const face = el('canvas', { 'aria-hidden': 'true' }), bob = new Bob(face, { accent, size, body: 0.62 });
  const him = el('div', { class: 'rv-him', 'aria-hidden': 'true' }, el('i', { class: 'rv-halo' }), face), list = el('ol', { class: 'rv-stages' });
  const rest = el('i', { class: 'rv-rest' }), done = el('i', { class: 'rv-done' }), spark = el('i', { class: 'rv-spark' }), now = el('i', { class: 'rv-now' }, spark);
  const root = el('div', { class: 'rv', role: 'group', 'data-leaving': '', 'aria-label': 'How far the large job is' }, el('div', { class: 'rv-track', 'aria-hidden': 'true' }, rest, done, now), list, him);
  root.style.setProperty('--him', `${size}px`);
  let laid = '', noted = '', run = 0, spots = [], at = -1, came = false, state = null, resting = null;
  const x = new Spring(0, { stiff: 120, damp: 0.72 }), y = new Spring(0, { stiff: 120, damp: 0.72 });
  const move = mover(() => {
    him.style.translate = `${(x.at - size / 2).toFixed(1)}px ${(y.at - size / 2).toFixed(1)}px`; // upright he is smaller, which must not shrink the way there
  });
  move.add(x, y);

  /** Reads once where the stages stand, after they or the room have changed. */
  function measure() {
    const nodes = [...list.children].map((li) => li.firstElementChild);
    if (!nodes.length || !root.offsetWidth) return;
    spots = nodes.map((n) => ({ x: n.offsetLeft + n.offsetWidth / 2, y: n.offsetTop + n.offsetHeight / 2 })); // whatever the sheet round it is scaled by
    const up = spots.length > 1 ? Math.abs(spots.at(-1).y - spots[0].y) > Math.abs(spots.at(-1).x - spots[0].x) : root.classList.contains('tall'), first = spots[0], last = spots.at(-1), here = spots[Math.max(0, at)] || last;
    const from = up ? first.y : first.x, here1 = up ? here.y : here.x, next = spots[at + 1] || null, end = up ? (state?.open ? last.y + 40 : last.y) : state?.open ? root.offsetWidth - size * 0.4 : last.x, till = next ? (up ? next.y : next.x) : end;
    const bar = (node, a, b) => Object.assign(node.style, up ? { left: `${first.x}px`, top: `${a}px`, width: '', height: `${Math.max(0, b - a)}px` } : { top: `${first.y}px`, left: `${a}px`, height: '', width: `${Math.max(0, b - a)}px` });
    root.classList.toggle('up', up);
    bar(rest, from, end);
    bar(done, from, state?.over ? last && (up ? last.y : last.x) : here1);
    bar(now, here1, state?.over ? here1 : till);
    run = up ? 0 : Math.max(0, till - here1);
    x.to = here.x, y.to = here.y;
    if (!came) (came = true), x.jump(x.to), y.jump(y.to);
    move.go();
  }

  /** A light runs on before him once whenever he has got to something new. One that never ended would have the whole sheet drawn anew all the time. */
  function glint(news) {
    if (news === noted) return;
    noted = news;
    if (news && run > 40 && !calm()) spark.animate([{ transform: 'translateX(-90px)', opacity: 1 }, { transform: `translateX(${run}px)`, opacity: 1 }], { duration: 1100, delay: 180, easing: 'cubic-bezier(0.4, 0, 0.5, 1)' });
  }

  return {
    el: root,
    bob,
    /** @param main the large job, or null  @param stages see deck-logic.js */
    show(main, stages, { open = false } = {}) {
      const over = !main || isOver(main), key = JSON.stringify([stages.map((s) => [s.name, s.state]), open, over, main?.state]);
      at = over ? stages.length - 1 : stages.findIndex((s) => s.state === 'now' || s.state === 'ask');
      if (at < 0) at = stages.length - 1;
      state = { open: open && !over, over };
      set(root, 'data-state', main ? (needsYou(main) ? 'asking' : over ? main.state : main.paused ? 'paused' : 'working') : 'none');
      if (main) {
        const { mood, doing } = faceOf(main);
        clearTimeout(resting);
        bob.start();
        bob.setState(main.paused ? 'muted' : mood === 'thinking' ? 'thinking' : mood);
        bob.setDoing(main.paused ? null : doing);
        if (over || main.paused) resting = setTimeout(() => bob.stop(), 2400);
      }
      const news = main && !over && !main.paused ? `${key}${main.note}` : '';
      if (key === laid) return void glint(news);
      const old = [...list.children];
      laid = key;
      list.replaceChildren(...stages.map((s, i) => {
        const li = old[i]?.dataset.name === s.name ? old[i] : el('li', { 'data-name': s.name }, el('i', { class: 'rv-node', 'aria-hidden': 'true' }), el('span', {}, el('b', {}, s.name)), el('span', { class: 'only-read' }));
        // The name of the present stage is larger than the others: it becomes so softly.
        const name = li.children[1], here = (state) => state === 'now' || state === 'ask';
        if (li.isConnected && here(li.dataset.state) !== here(s.state)) vanish(name, () => (li.dataset.state = s.state), { y: 0 }), name.animate && arrive(name, { y: 0 });
        li.dataset.state = s.state;
        li.style.setProperty('--x', s.x);
        put(li.lastElementChild, { done: 'Done', now: 'At this now', ask: 'Waits for your answer', later: 'Still to come', left: 'Left out' }[s.state]);
        if (s.state === 'now' || s.state === 'ask') li.setAttribute('aria-current', 'step');
        else li.removeAttribute('aria-current');
        return li;
      }));
      list.style.setProperty('--n', stages.length + (state.open ? 1 : 0)); // the place that is still free
      measure();
      glint(news);
    },
    measure,
    /** Where Bob stands and where the line runs, in its own pixels. */
    spot: () => ({ x: x.to, y: y.to, spots }),
    running: move.running,
    stop() {
      clearTimeout(resting);
      bob.stop();
      move.stop();
    },
  };
}
