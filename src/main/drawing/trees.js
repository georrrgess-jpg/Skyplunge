'use strict';
// Family trees of things: organisation charts and mind maps.
const { body, item, arrows, list, pair, keyOf, strip } = require('./parse');
const { guessPic: guessIcon } = require('./pics');
const { small } = require('./plates');
const { icon, rect, path, text, words, wrap, route } = require('./page');

const MOST = 90;

/** Reads a tree from indentation, dashes, "Parent: child, child", "A > B" or "A -> B". */
function readTree(lines, title, problems) {
  const { about, rows } = body(lines);
  const top = { kids: [], depth: -1 }, all = new Map();
  let count = 0;
  const add = (label, parent) => {
    const it = item(label);
    if (!it.label) return null;
    if (count >= MOST) {
      if (count++ === MOST) problems.push(`only the first ${MOST} entries are shown`);
      return null;
    }
    count++;
    const n = { ...it, kids: [], parent, key: keyOf(it.label) };
    parent.kids.push(n);
    if (!all.has(n.key)) all.set(n.key, n);
    return n;
  };
  const known = (label) => {
    const key = keyOf(item(label).label), cut = /^([^,]{1,40}),\s*(\S[^,]*)$/.exec(item(label).label);
    // "CTO, Raj Patel" is the CTO who was named before.
    const same = all.get(key) || (cut && all.get(keyOf(cut[1])));
    if (same && cut && !all.has(key)) same.sub ||= cut[2];
    return same;
  };
  const reach = (label, parent) => {
    const old = known(label), it = item(label);
    if (!old) return add(label, parent);
    for (const k of ['sub', 'icon', 'color']) if (it[k]) old[k] = it[k];
    return old;
  };
  const within = (n, p) => {
    for (let q = p; q; q = q.parent) if (q === n) return true;
    return false;
  };
  const depths = [...new Set(rows.map((r) => (r.dashes ? r.dashes * 100 : 0) + r.indent))].sort((a, b) => a - b);
  const path = [];
  for (const r of rows) {
    const cut = arrows(r.text);
    if (cut.arrows.length) {
      let from = null;
      for (const p of cut.parts) {
        const some = list(p).map((s) => ({ s, n: known(s) }));
        const next = some.map(({ s, n }) => {
          if (!n) return add(s, from || top);
          if (from && n.parent === top && !within(n, from)) {
            top.kids.splice(top.kids.indexOf(n), 1);
            n.parent = from;
            from.kids.push(n);
          }
          return n;
        });
        from = next[0] || from;
      }
      continue;
    }
    const level = depths.indexOf((r.dashes ? r.dashes * 100 : 0) + r.indent);
    let parent = top;
    if (depths.length > 1) {
      path.length = Math.min(path.length, level);
      parent = path.findLast(Boolean) || top;
    }
    let [name, rest] = pair(r.text);
    // "CEO, Dana Whitfield: CTO, CFO" is a post and who holds it, on two lines.
    const post = rest && list(rest).length > 1 && /^([^,(]{1,40}),\s*([^,()]+?)((?:\s+[@+][\w#-]+)*)$/.exec(name);
    if (post && !known(name)) name = `${post[1]} (${post[2]})${post[3]}`;
    const steps = name.split(/\s+>\s+|\s*»\s*/);
    let n = parent;
    for (const s of steps) {
      const before = depths.length === 1 || steps.length > 1 ? known(s) : null;
      n = before ? reach(s, n) : add(s, n) || n;
    }
    if (rest) {
      const kids = list(rest);
      // "CEO: Anna Lee" under depths is a name and what goes with it; a list has several.
      if (kids.length === 1 && depths.length > 1) n.sub ||= kids[0];
      else kids.forEach((k) => (known(k) && known(k).parent === top && known(k) !== n && !within(known(k), n) ? (top.kids.splice(top.kids.indexOf(known(k)), 1), (known(k).parent = n), n.kids.push(known(k))) : add(k, n)));
    }
    path[level] = n;
  }
  let root = top.kids.length === 1 ? top.kids[0] : null;
  const own = !!root && (!title || keyOf(root.label) === keyOf(title));
  if (!root || !root.kids.length) {
    root = { label: title || (root ? root.label : ''), sub: '', kids: root && title && !root.kids.length ? [root] : root ? [] : top.kids, key: '' };
  }
  return { root, about, named: own || !top.kids.length || top.kids.length > 1, count };
}

/** Sets subtrees side by side, as close as their boxes allow. Works across; for a tree that runs to the right the plane is turned. */
function tidy(n, size, { gap, far, stack, level = 0, rows }) {
  const s = size(n);
  n.box = s;
  n.level = level;
  rows[level] = Math.max(rows[level] || 0, s.h);
  const leaves = n.kids.every((k) => !k.kids.length);
  // Many leaves of one parent hang below each other instead of making the whole very wide.
  n.stacked = stack && leaves && n.kids.length >= stack;
  n.kids.forEach((k) => tidy(k, size, { gap, far, stack, level: level + 1, rows }));
}

function placeTree(root, { gap, far, rows, stackGap = 10 }) {
  const y = [];
  rows.reduce((at, h, i) => ((y[i] = at), at + h + far), 0);
  const put = (n) => {
    if (n.stacked) {
      const w = Math.max(...n.kids.map((k) => k.box.w)), boxes = [];
      let at = y[n.level + 1];
      for (const k of n.kids) {
        k.box.w = w;
        Object.assign(k, { x: 0, y: at });
        boxes.push(k);
        at += k.box.h + stackGap;
      }
      const all = [...boxes, n];
      n.y = y[n.level];
      n.spine = { x: -w / 2 - 14 };
      n.x = -14;
      return all;
    }
    let all = [];
    for (const k of n.kids) {
      const mine = put(k);
      let d = 0;
      if (all.length) {
        d = -Infinity;
        for (const a of all) {
          for (const b of mine) if (a.y < b.y + b.box.h + 6 && b.y < a.y + a.box.h + 6) d = Math.max(d, a.x + a.box.w / 2 + gap - (b.x - b.box.w / 2 - (b.parentStack ? 26 : 0)));
        }
        if (d === -Infinity) d = Math.max(...all.map((a) => a.x)) - Math.min(...mine.map((b) => b.x)) + 40;
      }
      mine.forEach((b) => ((b.x += d), b.spine && (b.spine.x += d)));
      all = all.concat(mine);
    }
    n.x = n.kids.length ? (n.kids[0].x + n.kids.at(-1).x) / 2 : 0;
    n.y = y[n.level];
    return [...all, n];
  };
  return put(root);
}

/** An organisation chart: from the top down, or to the right when that fits better. */
function tree(scene, lines, head, problems, { way } = {}) {
  const t = scene.theme;
  const { root, about } = readTree(lines, head.title, problems);
  if (!root.kids.length) throw new Error('a tree needs lines such as "| Anna Lee: Ben, Cleo, Dana" (a name, then who or what is below it)');
  root.kids.forEach((k, i) => {
    const paint = (n) => ((n.hue = n.color ?? k.color ?? i), n.kids.forEach(paint));
    paint(k);
  });
  const measure = (n) => {
    const main = !n.parent || n === root, max = n === root ? 210 : 150;
    n.m = { label: wrap(n.label, { max, grow: 230, size: main ? 16 : 14.5, weight: n.kids.length || main ? 680 : 600, lines: 4 }), sub: n.sub ? wrap(n.sub, { max, grow: 200, size: 12.5, weight: 520, lines: 3 }) : null };
    const lead = n.icon ? 30 : 0;
    return { w: Math.max(n === root ? 120 : 84, Math.max(n.m.label.w, n.m.sub?.w || 0) + lead + 30), h: Math.max(38, n.m.label.h + (n.m.sub ? n.m.sub.h + 2 : 0) + 20) };
  };
  const make = (right, stack) => {
    const rows = [];
    const clone = (n, parent) => {
      const c = { ...n, parent };
      c.kids = n.kids.map((k) => clone(k, c));
      return c;
    };
    const r = clone(root, null);
    const size = (n) => {
      const s = measure({ __proto__: n, set m(v) { n.m = v; }, get m() { return n.m; }, parent: n.parent, kids: n.kids });
      return right ? { w: s.h, h: s.w } : s;
    };
    tidy(r, size, { stack: right ? 0 : stack, rows });
    r.kids.forEach(function mark(k) { k.parentStack = k.parent.stacked; k.kids.forEach(mark); });
    const all = placeTree(r, { gap: right ? 14 : 26, far: right ? 52 : 42, rows });
    const l = Math.min(...all.map((n) => Math.min(n.x - n.box.w / 2, n.spine ? n.spine.x - 1 : Infinity))), rr = Math.max(...all.map((n) => n.x + n.box.w / 2)), b = Math.max(...all.map((n) => n.y + n.box.h));
    return { all, r, right, w: right ? b : rr - l, h: right ? rr - l : b, l, rows };
  };
  const options = head.right === true ? [make(true)] : [make(false, 99), make(false, 4), make(false, 3), ...(head.right === false ? [] : [make(true)])];
  const cost = (o, i) => Math.abs(Math.log(o.w / o.h / 1.6)) + Math.max(0, Math.log(Math.max(o.w / 1150, o.h / 720))) * 1.5 + [0, 0.1, 0.2, 0.35][i] + (way !== undefined && o.right !== way ? 0.4 : 0); // on the board it keeps its direction
  const best = options.map((o, i) => [cost(o, i), o]).sort((a, b) => a[0] - b[0])[0][1];
  const { right, l } = best;
  const at = (n) => (right ? { x: n.y + n.box.h / 2, y: n.x - l, w: n.box.h, h: n.box.w } : { x: n.x - l, y: n.y + n.box.h / 2, w: n.box.w, h: n.box.h });
  const lineTo = (n) => {
    const p = at(n);
    n.kids.forEach((k) => {
      const c = at(k);
      let pts;
      if (n.stacked) {
        const sx = n.spine.x - l;
        pts = [[p.x, p.y + p.h / 2], [p.x, p.y + p.h / 2 + 16], [sx, p.y + p.h / 2 + 16], [sx, c.y], [c.x - c.w / 2, c.y]];
      } else if (right) {
        const mx = n.y + best.rows[n.level] + 24;
        pts = [[p.x + p.w / 2, p.y], [mx, p.y], [mx, c.y], [c.x - c.w / 2, c.y]];
      } else {
        const my = n.y + best.rows[n.level] + 21;
        pts = [[p.x, p.y + p.h / 2], [p.x, my], [c.x, my], [c.x, c.y - c.h / 2]];
      }
      if (Math.abs(pts[0][right ? 1 : 0] - pts.at(-1)[right ? 1 : 0]) < 0.6 && !n.stacked) pts = [pts[0], pts.at(-1)];
      scene.item(`e:${n.key}>${k.key}`, { enter: 'draw' }, [path(route(pts, 9), { stroke: n === best.r ? t.axis : t.rim(k.hue), sw: 1.9 })]);
    });
    n.kids.forEach(lineTo);
  };
  const seen = [];
  for (let level = [best.r]; level.length; level = level.flatMap((n) => n.kids)) seen.push(...level);
  lineTo(best.r);
  for (const n of seen) {
    const p = at(n), main = n === best.r, solid = main || (n.kids.length && n.level === 1);
    const ink = main ? t.onSolid : solid ? '#ffffff' : t.ink, lead = n.icon ? 30 : 0, { label, sub } = n.m, h = label.h + (sub ? sub.h + 2 : 0);
    scene.item(`n:${n.key || 'root'}`, { x: p.x, y: p.y, enter: 'pop' }, [
      rect(-p.w / 2, -p.h / 2, p.w, p.h, 12, main ? { fill: t.solid } : solid ? { fill: t.deep(n.hue) } : { fill: t.tint(n.hue), stroke: t.rim(n.hue), sw: 1.4 }),
      n.icon && small(scene, n.icon, -p.w / 2 + 23, 0, 27, n.hue),
      ...words(label, lead / 2, -h / 2 + label.h / 2, { fill: ink }),
      ...(sub ? words(sub, lead / 2, -h / 2 + label.h + 2 + sub.h / 2, { fill: solid ? ink : t.soft, ...(solid ? { o: 0.85 } : {}) }) : []),
    ]);
  }
  return { title: keyOf(root.label) === keyOf(head.title) && root.key === '' ? '' : head.title, source: about.source, sub: about.subtitle, w: best.w, h: best.h, right };
}

/** A mind map: the subject in the middle, branches in their own colours to both sides. */
function mind(scene, lines, head, problems) {
  const t = scene.theme;
  const { root, about } = readTree(lines, head.title, problems);
  if (!root.kids.length) throw new Error('a mind map needs lines such as "| Food: pizza, salad, cake" (a branch, then its ideas)');
  const middle = { label: wrap(root.label || 'Ideas', { max: 190, grow: 330, size: 20, weight: 720, lines: 5 }) };
  const cw = middle.label.w + 56, ch = Math.max(64, middle.label.h + 38);
  root.kids.forEach((k, i) => {
    const paint = (n, d) => ((n.hue = n.color ?? k.color ?? i), (n.d = d), n.kids.forEach((c) => paint(c, d + 1)));
    paint(k, 1);
  });
  // The height that each branch takes decides which side it goes to.
  const signs = root.kids.map((k) => k.icon || guessIcon(k.label)), alike = signs.length > 2 && new Set(signs).size === 1; // the same picture on each says nothing
  const size = (n) => {
    const one = n.d === 1;
    n.icon ||= one && !alike ? guessIcon(n.label) : null;
    n.m = wrap(n.label, { max: one ? 160 : 170, grow: 240, size: one ? 15.5 : 14, weight: one ? 680 : 560, lines: 4 });
    n.s = n.sub ? wrap(n.sub, { max: 170, grow: 220, size: 12, weight: 520, lines: 3 }) : null;
    n.bw = Math.max(n.m.w, n.s?.w || 0) + (one ? 30 + (n.icon ? 27 : 0) : 8);
    n.bh = n.m.h + (n.s ? n.s.h : 0) + (one ? 18 : 8);
    n.kids.forEach(size);
    const inner = n.kids.reduce((s, k) => s + k.th, 0) + Math.max(0, n.kids.length - 1) * (n.d === 1 ? 5 : 3);
    n.th = Math.max(n.bh, inner);
  };
  root.kids.forEach(size);
  const total = root.kids.reduce((s, k) => s + k.th + 22, 0);
  const sides = [[], []];
  let run = 0, cut = root.kids.length;
  if (root.kids.length > 2 || total > 300) {
    let least = Infinity;
    root.kids.forEach((k, i) => {
      run += k.th + 22;
      const off = Math.abs(run - total / 2);
      if (off < least) (least = off), (cut = i + 1);
    });
  }
  sides[0] = root.kids.slice(0, cut);
  sides[1] = root.kids.slice(cut).reverse(); // clockwise
  const boxes = [];
  const lay = (n, x, y, dir) => {
    n.dir = dir;
    n.x = x;
    n.y = y;
    boxes.push(n);
    let at = y - (n.kids.reduce((s, k) => s + k.th, 0) + Math.max(0, n.kids.length - 1) * (n.d === 1 ? 5 : 3)) / 2;
    for (const k of n.kids) {
      lay(k, x + dir * (n.bw + (n.d === 1 ? 40 : 30)), at + k.th / 2, dir);
      at += k.th + (n.d === 1 ? 5 : 3);
    }
  };
  sides.forEach((side, s) => {
    const dir = s ? -1 : 1, h = side.reduce((a, k) => a + k.th, 0) + (side.length - 1) * 22;
    let at = -h / 2;
    for (const k of side) {
      // Branches near the middle keep a little more distance, which makes a round shape.
      const off = Math.abs(at + k.th / 2) / Math.max(h / 2, 1);
      lay(k, dir * (cw / 2 + 74 - off * 26), at + k.th / 2, dir);
      at += k.th + 22;
    }
  });
  const left = Math.min(-cw / 2, ...boxes.map((n) => (n.dir > 0 ? n.x : n.x - n.bw))), right = Math.max(cw / 2, ...boxes.map((n) => (n.dir > 0 ? n.x + n.bw : n.x)));
  const topY = Math.min(-ch / 2, ...boxes.map((n) => n.y - n.bh / 2)), bottom = Math.max(ch / 2, ...boxes.map((n) => n.y + n.bh / 2));
  const X = (v) => v - left, Y = (v) => v - topY, f = (v) => v.toFixed(1);
  for (const n of boxes) {
    const p = n.d === 1 ? { x: 0, y: 0 } : n.parent, end = n.x;
    if (n.d === 1) {
      // Thick where it starts, thin where it ends.
      const sx = n.dir * (cw / 2 - 16), sy = Math.max(-ch / 2 + 16, Math.min(ch / 2 - 16, n.y * 0.24)), mx = (sx + end) / 2 + n.dir * 6;
      scene.item(`e:${n.key}`, { enter: 'fade' }, [path(`M${f(X(sx))} ${f(Y(sy - 5))}C${f(X(mx))} ${f(Y(sy - 4))} ${f(X(mx))} ${f(Y(n.y - 1.6))} ${f(X(end))} ${f(Y(n.y - 1.4))}L${f(X(end))} ${f(Y(n.y + 1.4))}C${f(X(mx))} ${f(Y(n.y + 1.6))} ${f(X(mx))} ${f(Y(sy + 4))} ${f(X(sx))} ${f(Y(sy + 5))}Z`, { fill: t.colour(n.hue) })]);
    } else {
      const sx = p.x + n.dir * p.bw, gap = end - sx;
      scene.item(`e:${p.key}>${n.key}`, { enter: 'draw' }, [path(`M${f(X(sx))} ${f(Y(p.y))}C${f(X(sx + gap * 0.55))} ${f(Y(p.y))} ${f(X(end - gap * 0.55))} ${f(Y(n.y))} ${f(X(end))} ${f(Y(n.y))}`, { stroke: t.rim(n.hue), sw: n.d === 2 ? 2 : 1.6 })]);
    }
  }
  scene.item('n:middle', { x: X(0), y: Y(0), enter: 'pop' }, [rect(-cw / 2, -ch / 2, cw, ch, Math.min(ch / 2, 34), { fill: t.solid }), ...words(middle.label, 0, 0, { fill: t.onSolid })]);
  for (const n of boxes) {
    const cx = n.x + (n.dir * n.bw) / 2, h = n.m.h + (n.s?.h || 0), one = n.d === 1;
    const lead = one && n.icon ? 27 : 0, tx = one ? lead / 2 : 0;
    const solid = one ? t.deep(n.hue) : null;
    const pos = one ? { a: 'middle' } : { a: n.dir > 0 ? 'start' : 'end' };
    const wx = one ? tx : (-n.dir * n.bw) / 2 + n.dir * 6;
    scene.item(`n:${n.parent?.key || ''}/${n.key}`, { x: X(cx), y: Y(n.y), enter: one ? 'pop' : 'fade' }, [
      one && rect(-n.bw / 2, -n.bh / 2, n.bw, n.bh, 13, { fill: solid }),
      lead ? small(scene, n.icon, -n.bw / 2 + 24, 0, 26, n.hue) : null,
      ...words(n.m, wx, -h / 2 + n.m.h / 2, { ...pos, fill: one ? '#ffffff' : t.ink }),
      ...(n.s ? words(n.s, wx, -h / 2 + n.m.h + n.s.h / 2, { ...pos, fill: one ? '#ffffff' : t.soft }) : []),
    ]);
  }
  const same = !head.title || keyOf(root.label) === keyOf(head.title);
  return { title: same ? '' : head.title, source: about.source, sub: same ? '' : about.subtitle, w: right - left, h: bottom - topY };
}

module.exports = { tree, mind, readTree, strip, text };
