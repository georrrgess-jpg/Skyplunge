'use strict';
// Everything of Bob's that can stand on the screen, each with the same handles, whatever window it is in:
//
//   key, name, title, kind     what it is and what they call it; `kind` only for his cards
//   big, least                 it can be of any size, and how narrow at the least
//   where()                    its middle on its monitor, 0 to 1 each way, and which one that is
//   box()                      it on the desktop, or null
//   seat(wish, monitor)        moves and sizes it, see ../../renderer/seat.js @returns its box after that
//   back(), front()            where it was before; before all the others
const clamp = (v, a, b) => Math.max(a, Math.min(Math.max(a, b), v));
const EDGE = 12, SETTLES_MS = 160; // so long a card takes to stand where it was put

module.exports = (ctx) => {
  const { screen, home, eyes } = ctx, parts = () => ctx.parts, wid = () => parts().widgets?.inside;
  const past = new Map(); // key -> boxes it had before, for what does not remember them itself
  const on = (b) => screen.getDisplayNearestPoint({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
  const middleOf = (b, d = on(b)) => ({ x: clamp((b.x + b.width / 2 - d.workArea.x) / d.workArea.width, 0, 1), y: clamp((b.y + b.height / 2 - d.workArea.y) / d.workArea.height, 0, 1), on: d.id });

  /** Where a box goes when a wish is said to it. */
  function wanted(b, { place, by, px, corner, box, hug = '' }, d = on(b)) {
    const a = d.workArea, x1 = a.x + a.width - EDGE - b.width, y1 = a.y + a.height - EDGE - b.height;
    let { x, y } = b;
    if (box) (x = /left/.test(hug) ? box.x : /right/.test(hug) ? box.x + box.width - b.width : box.x + (box.width - b.width) / 2), (y = box.y + (box.height > b.height * 2 ? 0 : (box.height - b.height) / 2));
    if (place) (x = /left/.test(place) ? a.x + EDGE : /right/.test(place) ? x1 : a.x + (a.width - b.width) / 2), (y = /top/.test(place) ? a.y + EDGE : /bottom/.test(place) ? y1 : a.y + (a.height - b.height) / 2);
    if (by) (x += by[0] * a.width * 0.08), (y += by[1] * a.height * 0.1);
    if (px) (x += px[0]), (y += px[1]);
    if (corner) ({ x = x, y = y } = corner);
    return { x: Math.round(clamp(x, a.x + EDGE, x1)), y: Math.round(clamp(y, a.y + EDGE, y1)) };
  }
  /** What was put somewhere else before is put back there. */
  const remembers = (key, box, put) => ({
    note: () => box() && past.set(key, [...(past.get(key) || []), box()].slice(-12)),
    back: async () => {
      const was = past.get(key)?.pop();
      return was ? (put(was), box() || was) : null;
    },
  });

  function card(w) {
    const { widgets } = parts(), touch = () => wid().skill.touch(w.id), box = () => widgets.seen?.().find((r) => r.id === w.id) || null;
    const { store } = wid(), stand = () => { const { place, look, fit, away } = store.get(w.id) || w; return { place, look, fit, away }; };
    return {
      key: w.id, kind: w.kind, name: w.kind === 'timer' ? w.title : `“${w.title}”`, title: w.title, where: () => widgets.where(w.id), box,
      back: async () => {
        const was = past.get(w.id)?.pop();
        return was ? (store.edit(w.id, was), touch(), box() || true) : null;
      },
      async seat(wish, d) {
        const { place, by, k, share, usual, full, size } = wish, b = box(), at = widgets.where(w.id);
        past.set(w.id, [...(past.get(w.id) || []), stand()].slice(-12));
        const centred = !d && !place && !by && at && Math.abs(at.x - 0.5) < 0.04 && Math.abs(at.y - 0.5) < 0.06;
        const grow = size ?? (usual ? 'm' : full ? 'xl' : k ? Math.log(k) / Math.log(1.26) : share && b ? Math.log((share * on(b).workArea.width) / b.width) / Math.log(1.26) : null);
        if (grow !== null) widgets.grow(w.id, grow);
        if (centred && grow !== null) widgets.to(w.id, { v: 'middle', h: 'middle' }); // it grows round its middle, and not off to one side
        if (place !== undefined || d) {
          const [v = '', h = ''] = (place || '').split(' ');
          widgets.to(w.id, { v, h, ...(d ? { d } : {}) });
        }
        if (by) widgets.nudge(w.id, by);
        if (b && (wish.box || wish.corner || wish.px)) widgets.at(w.id, wanted(b, wish, d || undefined));
        touch();
        if (b) await new Promise((r) => setTimeout(r, SETTLES_MS));
        return box();
      },
    };
  }

  function board() {
    const b = parts().canvas, it = b?.current?.();
    if (!it || !b.seat) return null;
    return {
      key: 'board', big: true, least: it.talks ? 380 : 300, title: it.title || '', name: it.kind === 'picture' ? 'the picture' : 'the explanation',
      where: () => b.where(), box: () => b.box?.() || null, seat: (wish, d) => b.seat(wish, d), back: () => b.back(), front: () => b.front(), part: (name) => b.lift(name), parts: () => (it.parts || []).map((p) => p.name),
    };
  }
  function holo() {
    const g = parts().holo, it = g?.current?.();
    if (!it || !g.seat) return null;
    return {
      key: 'holo', big: true, least: 380, name: 'the hologram', title: it.title || '',
      where: () => g.where(), box: () => g.box?.() || null, seat: (wish, d) => g.seat(wish, d), back: () => g.back(), front: () => g.front(), part: (name) => g.bring(name), parts: () => (it.parts || []).filter((p) => !p.quiet).map((p) => p.name),
    };
  }
  function refs() {
    const r = parts().refs, it = r?.current?.();
    if (!it) return null;
    return {
      key: 'refs', big: true, least: 420, name: 'the reference board', title: it.title || '',
      where: () => r.where(), box: () => r.box?.() || null, seat: (wish, d) => r.seat(wish, d), back: () => r.back(), front: () => r.front(),
    };
  }
  function tasks() {
    const p = parts().tasks?.inside?.panel;
    if (!p?.isOpen?.() || !p.at) return null;
    const box = () => p.seen?.() || { ...p.at, width: p.wide || 300, height: 200 }, set = ({ x, y }) => ((p.at = { x, y }), p.keep()), mind = remembers('tasks', box, set);
    return {
      key: 'tasks', name: 'the task list', title: 'Tasks', fixed: true, where: () => middleOf(box()), box, back: mind.back,
      async seat(wish, d) {
        mind.note();
        const { place, by } = wish, [v = '', h = ''] = (place || '').split(' ');
        if (place !== undefined || d) p.put({ v, h, ...(d ? { d } : {}) });
        else if (by) p.nudge({ x: by[0] * 120, y: by[1] * 100 });
        else if (wish.box || wish.corner || wish.px) set(wanted(box(), wish, d || undefined));
        return box();
      },
    };
  }
  function typing() {
    const p = parts()['live-typing']?.panel, box = () => p.box();
    if (!p?.box?.()) return null;
    const mind = remembers('typing', box, (b) => p.to(b));
    return {
      key: 'typing', name: 'the typing controls', title: 'Typing controls', where: () => middleOf(box()), box, back: mind.back, aside: () => (mind.note(), p.corner()),
      get least() {
        return box().width; // out of the way it goes as it is
      },
      async seat(wish, d) {
        mind.note();
        const { k, share, usual, full, place, by, px, corner } = wish, a = (d || on(box())).workArea;
        if (usual || full || k || share) p.size(usual ? 0 : full ? 9 : k || (share * a.width) / box().width);
        await new Promise((r) => setTimeout(r, SETTLES_MS)); // until its page has said how high it is now
        if (place !== undefined || by || px || corner || wish.box || d) p.to(wanted(box(), wish, d || undefined));
        return box();
      },
    };
  }
  function own() {
    const w = home.window?.();
    if (!w || w.isMinimized?.() || w.isVisible?.() === false) return null;
    const box = () => w.getBounds(), here = () => screen.getDisplayMatching?.(box()) || eyes.current(), mind = remembers('home', box, (b) => w.setBounds(b));
    return {
      key: 'home', name: 'my window', title: 'Bob', least: 640, where: () => middleOf(box(), here()), box, back: mind.back, front: () => (w.show?.(), w.moveTop?.()),
      async seat(wish, d = here()) {
        mind.note();
        const { place, by, k = 1, share, full, usual } = wish, a = (d || here()).workArea, sized = k !== 1 || share || wish.box;
        if (w.isMaximized?.() && (place !== undefined || by || sized || usual)) w.unmaximize();
        const b = box(), width = Math.round(clamp(wish.box ? Math.min(wish.box.width, b.width) : share ? share * a.width : b.width * k, Math.min(640, a.width), a.width)), height = Math.round(clamp(wish.box ? Math.min(wish.box.height, b.height) : share ? share * a.height : b.height * k, Math.min(480, a.height), a.height));
        const about = { ...b, x: b.x - (width - b.width) / 2, y: b.y - (height - b.height) / 2, width, height };
        const at = (n, lo, room, was) => (n ? lo + Math.round(room * ({ left: 0, top: 0, right: 1, bottom: 1 }[n] ?? 0.5)) : was);
        const [v = '', h = ''] = (place || '').split(' '), moved = place !== undefined || d !== here(), free = by ? { x: b.x + by[0] * 140, y: b.y + by[1] * 110 } : wish.px || wish.corner || wish.box ? wanted(about, wish, d) : about;
        w.setBounds({
          x: Math.round(clamp(moved ? at(h || 'middle', a.x, a.width - width) : free.x, a.x, a.x + a.width - width)), y: Math.round(clamp(moved ? at(v || 'middle', a.y, a.height - height) : free.y, a.y, a.y + a.height - height)), width, height,
        });
        if (full) w.maximize(); // last, or the move takes it back
        return box();
      },
    };
  }
  const cards = () => (wid()?.store.shown() || []).map(card);
  return { cards, board, holo, refs, tasks, typing, own, all: () => [...cards(), board(), holo(), refs(), tasks(), typing(), own()].filter(Boolean), on };
};
