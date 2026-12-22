'use strict';
// Network simplex: finds positions with y[b] - y[a] >= min for every edge that
// keep the weighted sum of all lengths as small as can be. Layered diagrams use
// it twice, for the layer of each box and for its place in the layer.
// (Gansner, Koutsofios, North, Vo: A Technique for Drawing Directed Graphs, 1993)

/**
 * @param n number of nodes  @param edges [{ a, b, min, w }], without a circle
 * @returns positions, the smallest being 0
 */
function solve(n, edges, { most = 4000 } = {}) {
  if (!n) return [];
  // One extra node holds separate pieces together.
  const E = edges.map((e) => ({ a: e.a, b: e.b, min: e.min || 0, w: e.w || 0, tree: false }));
  const root = n;
  const part = Array.from({ length: n }, (_, i) => i);
  const find = (i) => (part[i] === i ? i : (part[i] = find(part[i])));
  E.forEach((e) => (part[find(e.a)] = find(e.b)));
  for (let i = 0; i < n; i++) if (find(i) === i) E.push({ a: root, b: i, min: 0, w: 0, tree: false });
  const N = n + 1;
  const out = Array.from({ length: N }, () => []), inn = Array.from({ length: N }, () => []);
  E.forEach((e) => (out[e.a].push(e), inn[e.b].push(e)));

  // Start with everything as early as it can be.
  const y = new Float64Array(N), waits = inn.map((l) => l.length), queue = [];
  for (let i = 0; i < N; i++) if (!waits[i]) queue.push(i);
  let seen = 0;
  for (let q = 0; q < queue.length; q++) {
    seen++;
    for (const e of out[queue[q]]) {
      y[e.b] = Math.max(y[e.b], y[e.a] + e.min);
      if (!--waits[e.b]) queue.push(e.b);
    }
  }
  if (seen < N) throw new Error('these positions depend on each other in a circle');
  const slack = (e) => y[e.b] - y[e.a] - e.min;

  // Grow a tree of edges that are exactly as short as allowed.
  const inTree = new Uint8Array(N), members = [0], near = out.map((l, i) => l.concat(inn[i]));
  inTree[0] = 1;
  while (members.length < N) {
    for (let i = 0; i < members.length; i++) for (const e of near[members[i]]) {
      const o = e.a === members[i] ? e.b : e.a;
      if (inTree[o] || slack(e) > 1e-9) continue;
      e.tree = true;
      inTree[o] = 1;
      members.push(o);
    }
    if (members.length === N) break;
    let best = null, least = Infinity;
    for (const e of E) if (inTree[e.a] !== inTree[e.b] && slack(e) < least) (best = e), (least = slack(e));
    const move = inTree[best.a] ? least : -least;
    for (const i of members) y[i] += move;
  }

  const net = new Float64Array(N);
  E.forEach((e) => ((net[e.a] += e.w), (net[e.b] -= e.w)));
  const parent = new Array(N), low = new Int32Array(N), lim = new Int32Array(N), sum = new Float64Array(N);
  const order = [], tree = Array.from({ length: N }, () => []), stack = new Int32Array(N), next = new Int32Array(N);
  E.forEach((e) => e.tree && (tree[e.a].push(e), tree[e.b].push(e)));
  // Runs after every step, so it makes nothing new.
  const walk = () => {
    order.length = 0;
    let count = 0, top = 0;
    parent.fill(null);
    next.fill(0);
    low[0] = stack[0] = 0;
    while (top >= 0) {
      const v = stack[top];
      if (next[v] < tree[v].length) {
        const e = tree[v][next[v]++];
        if (e === parent[v]) continue;
        const c = e.a === v ? e.b : e.a;
        parent[c] = e;
        low[c] = count;
        stack[++top] = c;
      } else {
        lim[v] = count++;
        order.push(v);
        top--;
      }
    }
    sum.set(net);
    for (const v of order) if (parent[v]) sum[parent[v].a === v ? parent[v].b : parent[v].a] += sum[v];
  };
  const under = (v, top) => lim[v] >= low[top] && lim[v] <= lim[top];

  let last = 0;
  for (let round = 0; round < most; round++) {
    walk();
    // An edge whose shortening does harm gives way.
    let leave = null, child = -1;
    for (let k = 0; k < order.length; k++) {
      const v = order[(last + k) % order.length], e = parent[v];
      if (!e) continue;
      const cut = e.a === v ? sum[v] : -sum[v];
      if (cut < -1e-9) {
        leave = e;
        child = v;
        last = (last + k + 1) % order.length;
        break;
      }
    }
    if (!leave) break;
    const tailBelow = leave.a === child;
    let enter = null, least = Infinity;
    for (const e of E) {
      if (e.tree) continue;
      const from = under(e.a, child) === tailBelow, to = under(e.b, child) === tailBelow; // true: on the side of the tail
      if (!from && to && slack(e) < least) (enter = e), (least = slack(e));
    }
    if (!enter) break;
    if (least > 0) for (let i = 0; i < N; i++) if (under(i, child) !== tailBelow) y[i] += least;
    leave.tree = false;
    enter.tree = true;
    for (const v of [leave.a, leave.b]) tree[v].splice(tree[v].indexOf(leave), 1);
    for (const v of [enter.a, enter.b]) tree[v].push(enter);
  }
  const min = Math.min(...y.subarray(0, n));
  return Array.from(y.subarray(0, n), (v) => v - min);
}

module.exports = { solve };
