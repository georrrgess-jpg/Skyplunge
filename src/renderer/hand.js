// The mouse on a panel of Bob's: held by its head it is moved, held by an edge or a corner it is made larger or smaller.
// Over the edge of a monitor it goes on to the next one, which the main process sees to, see hop().
const EDGES = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0], nw: [-1, -1], ne: [1, -1], sw: [-1, 1], se: [1, 1] };

/**
 * @param o { panel, heads: what it is moved by, edges: which of EDGES, seat, rect() where it is, put(rect) draws it, hold(how) says that it is held: 'move', 'size' or false, done() }
 * @returns { hop({ x, y }) the window is on another monitor now, and the pointer there on it }
 */
export function hand({ panel, heads, edges = Object.keys(EDGES), seat, rect, put, hold, done }) {
  let held = null;
  const drag = (el, how, side) => el.addEventListener('pointerdown', (e) => {
    if (e.button || (how === 'move' && e.target.closest('button'))) return;
    el.setPointerCapture(e.pointerId);
    const from = rect();
    held = { how, x: e.screenX, y: e.screenY, from, grab: { x: e.clientX - from.x, y: e.clientY - from.y } };
    let moved = false;
    hold(how);
    const move = (m) => {
      if (held.fresh) Object.assign(held, { x: m.screenX, y: m.screenY, fresh: false }); // it has just come to another monitor
      const dx = m.screenX - held.x, dy = m.screenY - held.y, { from: f } = held;
      if (!moved && Math.hypot(dx, dy) < 3) return; // a click is no move
      moved = true;
      panel.classList.add('moving');
      put(how === 'move' ? seat.take(seat.inside(f.x + dx, f.y + dy, f.w, f.h)) : seat.pull(f, side, dx, dy));
    };
    const end = () => {
      el.removeEventListener('pointermove', move);
      panel.classList.remove('moving');
      held = null;
      hold(false);
      if (moved) done();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', end, { once: true });
  });
  heads.forEach((el) => drag(el, 'move'));
  for (const name of edges) {
    const el = Object.assign(document.createElement('i'), { className: `edge ${name}` });
    panel.append(el);
    drag(el, 'size', EDGES[name]);
  }
  return {
    get held() {
      return held?.how || '';
    },
    hop(p) {
      if (held?.how !== 'move') return;
      const r = rect(), from = seat.inside(p.x - Math.min(held.grab.x, r.w - 20), p.y - held.grab.y, r.w, r.h);
      Object.assign(held, { from, fresh: true });
      put(seat.take(from));
    },
  };
}
