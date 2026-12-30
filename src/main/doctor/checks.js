'use strict';
// The eleven things that go wrong most often in a spreadsheet. Each check gives findings: which cells, what is the matter,
// and what could be put there instead. How much hangs on each is measured in ./weigh.js.
const { spot, spans, name, letters } = require('./refs');
const { map, relative, shape, moved, write, walk } = require('./formula');
const { moneyIn, day, show } = require('./styles');
const { Calc, UNKNOWN, isErr } = require('./calc');
const { Labels, TOTAL } = require('./labels');

const KINDS = {
  typed: 'A number typed over a formula', odd: 'A formula that differs from its neighbors', short: 'A sum that stops too early', text: 'Text that looks like a number',
  units: 'Mixed units', dates: 'Mixed dates', hidden: 'Hidden cells that take part', links: 'A link to a file that is gone', ring: 'Formulas that go in a circle',
  rounding: 'Rounding that adds up', nearest: 'A lookup that takes the nearest value', error: 'An error in a cell',
};
const SUMS = new Set(['SUM', 'AVERAGE', 'COUNT', 'COUNTA', 'MIN', 'MAX', 'MEDIAN', 'PRODUCT', 'SUBTOTAL', 'SUMPRODUCT', 'STDEV', 'STDEV.S', 'AGGREGATE']);
const WISHES = new Set(['SUMIF', 'SUMIFS', 'COUNTIF', 'COUNTIFS', 'AVERAGEIF', 'AVERAGEIFS', 'MAXIFS', 'MINIFS']), LOOKS = new Set(['VLOOKUP', 'HLOOKUP', 'LOOKUP', 'MATCH', 'INDEX', 'XLOOKUP', 'XMATCH']);
const isNum = (cell) => typeof cell?.v === 'number', isSum = (cell) => cell?.tree?.k === 'fn' && (SUMS.has(cell.tree.name) && cell.tree.name !== 'SUMPRODUCT');
const at = (cell) => name(cell.r, cell.c), places = (cells) => spans(cells.map((c) => [c.r, c.c]));
const many = (n, one, more = `${one}s`) => (n === 1 ? `1 ${one}` : `${n.toLocaleString('en-US')} ${more}`);
const swap = (tree, from, to) => map(tree, (n) => (n === from ? to : null));
const IDS = /\b(?:id|no|nr|nos|num|code|zip|postcode|postal|phone|tel|mobile|sku|isbn|ean|number|account|iban|ref|reference|serial|key|version|order|invoice|customer)\b|#/i;

/** A sheet read by columns or by rows, so that every rule is written once. */
const ways = (sheet) => [
  { down: true, lines: sheet.w, get: (line, i) => sheet.cells.get(spot(i, line)), step: [1, 0] },
  { down: false, lines: sheet.h, get: (line, i) => sheet.cells.get(spot(line, i)), step: [0, 1] },
];

class Checks {
  constructor(model, { links = [] } = {}) {
    Object.assign(this, { model, links, labels: new Labels(model), found: [], taken: new Map(), notes: [] });
    this.calc = new Calc(model, { open: new Set() }); // the results of the file as they are
    this.keys = new Map();
  }
  shows(cell) { return show(cell.v, cell.look, { late: this.model.late }); }
  key(cell) { if (!cell) return ''; let k = this.keys.get(cell); if (k === undefined) this.keys.set(cell, (k = cell.tree ? relative(cell.tree, cell.r, cell.c) : `?${cell.r}:${cell.c}`)); return k; }
  add(kind, cells, more) {
    const f = { kind, n: cells[0].n, cells, title: KINDS[kind], options: [], ...more };
    this.found.push(f);
    for (const c of cells) this.taken.set(c, f);
    return f;
  }
  run() {
    for (const s of ['rings', 'shorts', 'neighbors', 'texts', 'money', 'days', 'unseen', 'outside', 'rounds', 'nearest', 'errors']) this[s]();
    return this.found;
  }

  // 1 and 2: runs of the same formula with something else in between
  neighbors() {
    const hits = new Map(); // cell -> { formula from a neighbor, how sure }
    for (const [n, sheet] of this.model.sheets.entries()) for (const way of ways(sheet)) {
      const lines = new Map();
      for (const c of sheet.cells.values()) if (c.f !== undefined) { const k = way.down ? c.c : c.r, i = way.down ? c.r : c.c, l = lines.get(k); l ? l.push(i) : lines.set(k, [i]); }
      for (const [line, own] of lines) {
        if (own.length < 3) continue;
        own.sort((a, b) => a - b);
        // Pieces without an empty cell: formulas and numbers side by side.
        let from = own[0];
        while (isNum(way.get(line, from - 1))) from--;
        for (let next = 0; from !== undefined;) {
          const piece = [];
          let i = from;
          for (let c; (c = way.get(line, i)) && (c.f !== undefined || isNum(c)); i++) piece.push(c);
          this.piece(piece, way, sheet, hits, n);
          while (next < own.length && own[next] < i) next++;
          from = own[next];
          if (from !== undefined) while (from > i && isNum(way.get(line, from - 1))) from--;
        }
      }
    }
    // The same other formula again and again in one line is a pattern of its own, such as a quarter between months.
    const often = new Map(), id = (cell, h) => `${cell.n}:${h.way.down ? cell.c : cell.r}:${h.way.down}:${this.key(cell)}`;
    for (const [cell, h] of hits) if (cell.f !== undefined) often.set(id(cell, h), (often.get(id(cell, h)) || 0) + 1);
    const groups = new Map();
    for (const [cell, h] of hits) {
      if (this.taken.has(cell) || often.get(id(cell, h)) > 2) continue;
      const k = `${cell.n}:${cell.f === undefined}:${h.way.down ? cell.c : cell.r}:${h.way.down}:${h.block}`, l = groups.get(k);
      l ? l.push([cell, h]) : groups.set(k, [[cell, h]]);
    }
    for (const list of groups.values()) {
      const cells = list.map(([c]) => c), hand = cells[0].f === undefined, [first, h] = list[0], where = h.way.down ? 'above and below' : 'left and right', label = this.labels.of(first);
      const edits = list.map(([cell, x]) => ({ cell, tree: moved(x.from.tree, cell.r - x.from.r, cell.c - x.from.c) }));
      const gone = write(edits[0].tree);
      this.add(hand ? 'typed' : 'odd', cells, {
        near: [h.from], label,
        what: hand ? `${places(cells)} ${cells.length > 1 ? 'hold typed numbers' : 'holds a typed number'}, while the cells ${where} calculate.` : `${places(cells)} ${cells.length > 1 ? 'calculate' : 'calculates'} in another way than the cells ${where}.`,
        shows: { has: hand ? this.shows(first) : `=${first.f}`, neighbor: `=${gone}` },
        options: [{ id: 'same', label: 'Calculate like its neighbors', edits }],
      });
    }
  }
  piece(piece, way, sheet, hits, n) {
    if (piece.length < 4) return;
    const sums = new Map();
    for (const c of piece) if (c.f !== undefined && c.tree) { const k = this.key(c); sums.set(k, (sums.get(k) || 0) + 1); }
    const [best, much] = [...sums].sort((a, b) => b[1] - a[1])[0] || [];
    if (!much || much < 3) return;
    const same = (c) => c?.f !== undefined && c.tree && this.key(c) === best, first = piece.findIndex(same), last = piece.findLastIndex(same), lead = piece[first];
    const others = piece.slice(first, last + 1).filter((c) => !same(c)).length;
    if (others > Math.max(1, much * 0.34)) return;
    const own = shape(lead.tree), back = this.looksAt(lead, way, -1), on = this.looksAt(lead, way, 1);
    for (let i = 0; i < piece.length; i++) {
      const cell = piece[i];
      if (same(cell) || (cell.f !== undefined && !cell.tree)) continue;
      // With another formula behind it, a cell at the end of a run is in the middle after all.
      const inside = (i > first && i < last) || (i < first && piece.slice(0, i).some((c) => c.f !== undefined)) || (i > last && piece.slice(i + 1).some((c) => c.f !== undefined && !isSum(c))), edge = i === first - 1 || i === last + 1, feeds = i < first ? back : i > last ? on : false;
      if (!edge && !(i > first && i < last)) continue;
      // The first value of a series is typed on purpose, and what stands at the end is mostly a total.
      if (cell.f === undefined) {
        if (!inside && (feeds || i < first || much < 4 || !this.alike(cell, piece[last], way))) continue;
      } else {
        if (isSum(cell) && !isSum(lead)) continue;
        if (!inside && (feeds || shape(cell.tree) !== own || isSum(cell))) continue;
        if (this.across(cell, way, sheet)) continue;
      }
      if (cell.f === undefined && this.typedRow(cell, way, sheet)) continue;
      const from = [piece[i - 1], piece[i + 1], ...piece.slice(first, i).reverse(), ...piece.slice(i)].find(same), was = hits.get(cell);
      if (!was || was.much < much) hits.set(cell, { from, way, much, block: first + (piece[0].r + piece[0].c) * 1e4 });
    }
  }
  /** Whether the formula builds on the line before it or after it, as a running balance does. Such a series begins in its own way. */
  looksAt(cell, way, side) {
    return this.model.reads(cell).some((p) => p.n === cell.n && p.node?.k === 'ref' && (way.down ? !p.node.a.ar && (side < 0 ? p.r1 < cell.r : p.r2 > cell.r) && p.r2 - p.r1 < 3 : !p.node.a.ac && (side < 0 ? p.c1 === cell.c - 1 && this.key(this.model.cell(cell.n, cell.r, cell.c - 1) || cell) === this.key(cell) : p.c2 > cell.c) && p.c2 - p.c1 < 3));
  }
  /** The formula fits its other neighbors: then this row or column simply means something else. */
  across(cell, way, sheet) {
    const [dr, dc] = way.down ? [0, 1] : [1, 0], key = this.key(cell);
    let n = 0;
    for (const s of [1, -1]) for (let i = 1; i < 4; i++) { const c = sheet.cells.get(spot(cell.r + s * dr * i, cell.c + s * dc * i)); if (c?.f !== undefined && c.tree && this.key(c) === key) n++; else break; }
    return n >= 2;
  }
  /** A typed row in which nothing else is calculated either, though the rows around do: inputs, not slips. */
  typedRow(cell, way, sheet) {
    const [dr, dc] = way.down ? [0, 1] : [1, 0];
    let typed = 0, own = 0;
    for (const s of [1, -1]) for (let i = 1; i < 200; i++) {
      const c = sheet.cells.get(spot(cell.r + s * dr * i, cell.c + s * dc * i));
      if (!c || (c.f === undefined && !isNum(c))) break;
      if (c.f !== undefined) own++;
      else {
        const near = sheet.cells.get(spot(c.r - (way.down ? 1 : 0), c.c - (way.down ? 0 : 1)));
        if (near?.f !== undefined) typed++;
      }
    }
    return typed >= 2 && !own;
  }
  /** Two cells whose rows look alike: names and numbers in the same places. */
  alike(a, b, way) {
    const { cells } = this.model.sheets[a.n];
    if (this.labels.total(a) !== this.labels.total(b)) return false;
    let same = 0, other = 0;
    for (let i = -8; i <= 8; i++) {
      if (!i) continue;
      const x = way.down ? cells.get(spot(a.r, a.c + i)) : cells.get(spot(a.r + i, a.c)), y = way.down ? cells.get(spot(b.r, b.c + i)) : cells.get(spot(b.r + i, b.c));
      if (!x && !y) continue;
      typeof x?.v === typeof y?.v ? same++ : other++;
    }
    return same > 0 && same > other * 2;
  }

  // 3: ranges that end before the data does
  shorts() {
    const groups = new Map(), ends = new Map(); // where other ranges begin and end, for parts that lie side by side
    const put = (k) => ends.set(k, (ends.get(k) || 0) + 1);
    for (const cell of this.model.formulaCells) for (const p of this.model.reads(cell)) if (p.n !== undefined) {
      if (p.r2 > p.r1) put(`${p.n}:c${p.c1}:from${p.r1}`), put(`${p.n}:c${p.c1}:to${p.r2}`);
      if (p.c2 > p.c1) put(`${p.n}:r${p.r1}:from${p.c1}`), put(`${p.n}:r${p.r1}:to${p.c2}`);
    }
    for (const cell of this.model.formulaCells) {
      if (this.taken.get(cell)?.kind === 'ring') continue;
      for (const p of this.model.reads(cell)) {
        if (p.n === undefined || p.whole || p.by || p.node.k !== 'ref' || !p.node.b || p.up?.k !== 'fn') continue;
        const fn = p.up.name, kind = SUMS.has(fn) ? 'sum' : WISHES.has(fn) ? 'wish' : LOOKS.has(fn) ? 'look' : '';
        if (!kind || (kind === 'look' && p.up.args[0] === p.node && fn !== 'INDEX')) continue;
        for (const down of [true, false]) {
          const miss = this.beyond(cell, p, down, kind, ends);
          if (!miss) continue;
          const k = `${cell.n}:${kind}:${p.n}:${down}:${miss.to ?? ''}:${miss.from ?? ''}:${kind === 'sum' ? (down ? cell.r : cell.c) : ''}`, l = groups.get(k), hit = { cell, p, miss, down };
          l ? l.push(hit) : groups.set(k, [hit]);
          break;
        }
      }
    }
    for (const list of groups.values()) {
      const kind = list[0].p.up.name, { miss, p, down } = list[0], cells = [...new Set(list.map((x) => x.cell))], left = [...new Set(list.flatMap((x) => x.miss.cells))], byCell = new Map();
      for (const x of list) {
        const node = x.p.node, b = { a: node.a, b: node.b }, lo = down ? 'r' : 'c', [small, big] = b.a[lo] <= b.b[lo] ? ['a', 'b'] : ['b', 'a'];
        const wide = { ...node, ...(x.miss.to && { [big]: { ...node[big], [lo]: x.miss.to } }), ...(x.miss.from && { [small]: { ...node[small], [lo]: x.miss.from } }) };
        byCell.set(x.cell, swapAll(byCell.get(x.cell) || x.cell.tree, node, wide));
      }
      const lines = new Set(left.map((c) => (down ? c.r : c.c))).size, word = down ? 'row' : 'column', isLook = LOOKS.has(kind) || (WISHES.has(kind) && cells.length > 2);
      this.add('short', cells, {
        near: left, label: this.labels.of(cells[0]), ...(LOOKS.has(kind) && { title: 'A lookup that leaves rows out' }), ...(['AVERAGE', 'COUNT', 'COUNTA', 'MIN', 'MAX'].includes(kind) && { title: 'A range that stops too early' }),
        what: `${places(cells)} ${cells.length > 1 ? 'read' : 'reads'} ${name(p.r1, p.c1)}:${name(p.r2, p.c2)} and ${miss.from ? 'begins after' : 'leaves out'} ${miss.from ? 'the first' : 'the last'} ${lines > 1 ? `${lines} ${word}s` : word} of the ${isLook ? 'list' : 'numbers'} (${places(left)}).`,
        shows: { has: `=${cells[0].f}`, neighbor: `=${write(byCell.get(cells[0]))}` },
        options: [{ id: 'all', label: `Include ${lines > 1 ? `all ${word}s` : `that ${word}`}`, edits: [...byCell].map(([cell, tree]) => ({ cell, tree })) }],
      });
    }
  }
  /** What lies right behind a range and seems to belong to it. */
  beyond(cell, p, down, kind, ends) {
    const from = down ? p.r1 : p.c1, to = down ? p.r2 : p.c2, a = down ? p.c1 : p.r1, b = down ? p.c2 : p.r2;
    if (to - from < 1 || (kind === 'sum' && b > a && to - from < b - a)) return null;
    const get = (i, j) => (down ? this.model.cell(p.n, i, j) : this.model.cell(p.n, j, i)), same = cell.n === p.n, across = (down ? cell.c : cell.r) >= a && (down ? cell.c : cell.r) <= b, own = down ? cell.r : cell.c;
    const id = `${p.n}:${down ? 'c' : 'r'}${a}:`;
    const others = (i, side) => (ends.get(`${id}${side}${i}`) || 0) > 0;
    // A range that moves along with its formula is a running total or a moving average.
    const node = p.node, lo = down ? 'r' : 'c', abs = down ? 'ar' : 'ac';
    for (const s of [1, -1]) {
      const near = down ? this.model.cell(cell.n, cell.r + s, cell.c) : this.model.cell(cell.n, cell.r, cell.c + s);
      if (near?.tree && shape(near.tree) === shape(cell.tree) && !(node.a[abs] && node.b[abs])) {
        const q = this.model.reads(near).find((x) => x.node?.k === 'ref' && x.node.b && x.n === p.n && (down ? x.c1 === p.c1 : x.r1 === p.r1));
        if (q && (down ? q.r2 : q.c2) !== to) return null;
      }
    }
    const good = (i) => { let hit = 0; for (let j = a; j <= b; j++) { const c = get(i, j); if (kind === 'look' ? c && c.v !== null && c.v !== '' : isNum(c) || (c && c.f !== undefined && typeof c.v !== 'string')) hit++; } return kind === 'look' ? hit >= Math.max(1, (b - a + 1) * 0.6) && get(i, a) : hit === b - a + 1; };
    const total = (i) => { for (let j = a; j <= b; j++) { const c = get(i, j); if (isSum(c)) return true; } const c = get(i, a); return this.named(c, down); };
    const rising = (i) => { const c = get(i, a), before = get(from, a); return c && before && c.look.kind === before.look.kind; };
    // A lookup only wants more columns when it asks for one that its list does not have. The next table on the sheet is none of its business.
    const sideways = kind === 'look' && down === (p.up.name === 'HLOOKUP');
    if (sideways && !(answer(p.up) > to - from + 1)) return null;
    const inner = this.aggregates(p, down);
    if (inner) return null;
    if (kind !== 'look' && !good(to)) return null;
    const cells = [];
    // Below the range, up to the formula itself or to the end of the data.
    const stop = same && across && own > to ? own : Infinity;
    let i = to + 1, last = null, gap = 0;
    // Neither the word that is looked for nor the formula itself is part of the list.
    const asks = kind === 'look' && p.up.args[0]?.k === 'ref' && p.up.name !== 'INDEX' && same ? p.up.args[0].a : null, busy = (j) => sideways && (j === own || j === (down ? asks?.r : asks?.c));
    for (; i < stop && !busy(i) && gap < (stop < Infinity && !sideways ? 3 : 1); i++) {
      if (!good(i)) { gap++; if (stop === Infinity) break; continue; }
      if (total(i) || others(i, 'from') || !rising(i)) { if (total(i)) break; return null; }
      last = i;
      for (let j = a; j <= b; j++) { const c = get(i, j); if (c) cells.push(c); }
    }
    // A line that is worked out from those in the range, such as what is left of sales less costs, is a result and no part.
    const inside = (c) => c.f !== undefined && this.key(c) !== this.key(down ? get(to, c.c) : get(to, c.r)) && this.model.reads(c).some((q) => q.n === p.n && q.r1 <= p.r2 && q.r2 >= p.r1 && q.c1 <= p.c2 && q.c2 >= p.c1);
    if (cells.some(inside)) return null;
    if (last !== null && this.read(cell, cells)) return null;
    if (last !== null && last - to <= Math.max(3, (to - from + 1) * 0.6)) return { to: last, cells: cells.slice(0, 500) };
    if (last !== null) return null;
    if (kind === 'look' || others(from - 1, 'to')) return null;
    // Above it: only a row that is no heading and looks like those below.
    const top = from - 1, c = top > 0 && get(top, a);
    if (c && good(top) && !total(top) && rising(top) && !this.heading(p.n, top, a, down) && (!good(top - 1) || this.heading(p.n, top - 1, a, down)) && !(same && across && own === top) && to - from >= 2 && this.alike(c, get(from, a), { down })) {
      const l = [];
      for (let j = a; j <= b; j++) l.push(get(top, j));
      return this.read(cell, l) ? null : { from: top, cells: l };
    }
    return null;
  }
  read(cell, cells) { return this.model.reads(cell).some((p) => p.n === cells[0].n && cells[0].r >= p.r1 && cells[0].r <= p.r2 && cells[0].c >= p.c1 && cells[0].c <= p.c2); }
  named(c, down) { return !!c && TOTAL.test(down ? this.labels.row(c.n, c.r, c.c) : this.labels.head(c.n, c.r, c.c)); }
  /** A sum over some subtotals and nothing else has its reasons. */
  aggregates(p, down) { let n = 0; for (let i = down ? p.r1 : p.c1; i <= (down ? p.r2 : p.c2) && i < (down ? p.r1 : p.c1) + 60; i++) if (isSum(down ? this.model.cell(p.n, i, p.c1) : this.model.cell(p.n, p.r1, i)) && down === this.sumsDown(down ? this.model.cell(p.n, i, p.c1) : this.model.cell(p.n, p.r1, i))) n++; return n > 1; }
  sumsDown(cell) { const p = this.model.reads(cell).find((x) => x.r1 !== undefined); return !!p && p.r2 > p.r1; }
  heading(n, line, other, down) {
    const c = down ? this.model.cell(n, line, other) : this.model.cell(n, other, line);
    if (!c) return false;
    if (typeof c.v === 'string') return true;
    if (c.look.kind === 'date') return true;
    // Years in a row, or numbers that only count.
    return c.f === undefined && Number.isInteger(c.v) && ((c.v >= 1950 && c.v <= 2100) || c.v <= 12) && c.look.kind === 'general';
  }

  // 4: what a sum passes over, because it is text
  texts() {
    const groups = new Map(), marks = new Map();
    for (const [n, sheet] of this.model.sheets.entries()) for (const cell of sheet.cells.values()) {
      if (cell.f !== undefined || typeof cell.v !== 'string' || cell.v.length > 24 || !/\d/.test(cell.v)) continue;
      const got = asNumber(cell.v);
      if (!got) continue;
      const k = `${n}:${cell.c}`, own = marks.get(k);
      own ? own.push(cell.v) : marks.set(k, [cell.v]);
      const head = this.labels.head(n, cell.r, cell.c), around = this.around(cell);
      if (IDS.test(head) && around.numbers < around.texts * 4) continue;
      const read = this.summed(cell);
      if (!read && (around.numbers < 2 || around.numbers < around.texts)) continue;
      const l = groups.get(k);
      l ? l.push([cell, got]) : groups.set(k, [[cell, got]]);
    }
    for (const [k, list] of groups) {
      // 12,50 in the same column settles how 1,234 is meant.
      const mark = markOf(marks.get(k) || []);
      if (mark) for (const [cell, g] of list) if (g.other !== undefined) {
        const [whole, part] = cell.v.includes(',') ? [g.v, g.other] : [g.other, g.v];
        g.v = cell.v.includes(mark) ? part : whole;
        delete g.other;
      }
      const cells = list.map(([c]) => c), two = list.some(([, g]) => g.other !== undefined);
      const option = (pick, id, label) => ({ id, label, edits: list.map(([cell, g]) => ({ cell, v: pick(g) })) }), first = list.find(([, g]) => g.other !== undefined)?.[1];
      this.add('text', cells, {
        label: this.labels.head(cells[0].n, cells[0].r, cells[0].c),
        what: `${places(cells)} ${cells.length > 1 ? 'look like numbers but are' : 'looks like a number but is'} text, so sums pass over ${cells.length > 1 ? 'them' : 'it'}.`,
        shows: { has: `“${cells[0].v}”`, neighbor: String(list[0][1].v) },
        options: two ? [option((g) => g.v, 'one', `Read ${first.text} as ${first.v}`), option((g) => g.other ?? g.v, 'two', `Read ${first.text} as ${first.other}`)] : [option((g) => g.v, 'number', cells.length > 1 ? 'Turn them into numbers' : 'Turn it into a number')],
      });
    }
  }
  /** What kind of entries stand near a cell in its column. */
  around(cell, far = 12) {
    let numbers = 0, texts = 0;
    for (const s of [1, -1]) for (let i = 1; i <= far; i++) {
      const c = this.model.cell(cell.n, cell.r + s * i, cell.c);
      if (!c || c.v === null) break;
      if (typeof c.v === 'number') numbers++;
      else if (typeof c.v === 'string') asNumber(c.v) || /\d/.test(c.v) ? texts++ : (i = far);
    }
    return { numbers, texts };
  }
  /** The formulas that add up a range with this cell in it. */
  summed(cell) { return [...this.model.users(cell)].find((u) => this.model.reads(u).some((p) => p.n === cell.n && p.r2 > p.r1 && cell.r >= p.r1 && cell.r <= p.r2 && cell.c >= p.c1 && cell.c <= p.c2 && p.up?.k === 'fn' && ((SUMS.has(p.up.name) && p.up.name !== 'COUNTA') || (WISHES.has(p.up.name) && !p.up.name.startsWith('COUNT') && (p.up.args.indexOf(p.node) === (p.up.name.endsWith('S') ? 0 : 2)))))); }

  // 5: dollars between euros, grams between kilos, a day that is no day
  columns() {
    if (this.cols) return this.cols;
    this.cols = [];
    for (const [n, sheet] of this.model.sheets.entries()) {
      const by = new Map();
      for (const c of sheet.cells.values()) { const l = by.get(c.c); l ? l.push(c) : by.set(c.c, [c]); }
      for (const [c, all] of by) {
        all.sort((a, b) => a.r - b.r);
        let part = [], last = -9;
        const close = () => { if (part.length > 2) this.cols.push({ n, c, cells: part }); part = []; };
        for (const x of all) { if (x.r > last + 1 || (typeof x.v === 'string' && /\p{L}/u.test(x.v) && !/\d/.test(x.v) && part.length && isNum(part.at(-1)))) close(); part.push(x); last = x.r; }
        close();
      }
    }
    return this.cols;
  }
  money() {
    for (const { n, cells } of this.columns()) {
      const line = cells.filter((c) => !this.taken.has(c) || this.taken.get(c).kind === 'text');
      this.unitOf(n, line);
    }
    this.unitColumns();
  }
  unitOf(n, cells) {
    const what = cells.filter((c) => !isSum(c)).map((c) => {
      if (isNum(c)) return { c, unit: c.look.money || (c.look.kind === 'percent' ? '%' : c.look.unit || ''), v: c.v };
      const m = typeof c.v === 'string' && c.v.length < 25 && /^\s*([^\d\s.,+-]{1,4})?\s?([+-]?\d[\d.,' ]*)\s?([^\d\s.,]{1,5})?\s*$/.exec(c.v);
      const word = m && (m[1] || m[3] || '').trim(), sign = word && (moneyIn(word) || unitWord(word));
      return sign && asNumber(m[2]) ? { c, unit: sign, v: asNumber(m[2]).v, text: true } : null;
    }).filter(Boolean);
    const count = new Map();
    for (const x of what) if (x.unit) count.set(x.unit, (count.get(x.unit) || 0) + 1);
    const head = this.labels.head(n, cells.find((c) => isNum(c))?.r ?? cells[0].r, cells[0].c), said = unitWord((/[(\[]([^)\]]{1,5})[)\]]/.exec(head) || /\bin (\p{L}{1,3})\b/iu.exec(head) || [])[1] || '') || moneyIn(head);
    const numbers = what.filter((x) => !x.text).length, [main, much] = [...count].sort((a, b) => b[1] - a[1])[0] || [];
    // Percentages: a 7 between 0.05 and 0.08 is seven hundred percent.
    const share = what.filter((x) => x.unit === '%' && !x.text && x.c.f === undefined);
    if (main === '%' && share.length > 3) {
      const mid = share.map((x) => Math.abs(x.v)).sort((a, b) => a - b)[share.length >> 1], big = share.filter((x) => mid > 0 && mid <= 1 && Math.abs(x.v) >= 1 && Math.abs(x.v) >= mid * 20);
      if (big.length && big.length < share.length * 0.3) this.unitFinding(big.map((x) => x.c), `${places(big.map((x) => x.c))} ${big.length > 1 ? 'are' : 'is'} ${show(big[0].v, big[0].c.look)}, while the others lie around ${show(mid, big[0].c.look)}.`, [{ id: 'percent', label: `Read it as ${show(big[0].v / 100, big[0].c.look)}`, edits: big.map((x) => ({ cell: x.c, v: x.v / 100 })) }]);
    }
    let odd = [], base = main;
    if (count.size > 1 && much >= 2) odd = what.filter((x) => x.unit && x.unit !== main && !(x.unit === '%' || main === '%' ? !this.together(x.c, what.find((y) => y.unit === main).c) : false));
    else if (count.size === 1 && what.some((x) => x.text) && (numbers >= 2)) {
      base = said || '';
      odd = what.filter((x) => x.text && x.unit !== (said || (main !== x.unit ? main : '')));
      if (!said && odd.length) odd = what.filter((x) => x.text);
    }
    // The first and the last line of a table often carry the sign for all of them.
    else if (count.size === 1 && moneyIn(main) && what.length >= 5 && much <= what.length * 0.2) { base = ''; odd = what.filter((x, i) => x.unit && i && i < what.length - 1 && x.c.f === undefined); }
    odd = odd.filter((x) => x.unit !== '%' || x.text || main !== '%');
    if (!odd.length || odd.length > what.length * 0.5) return;
    if (odd.every((x) => !x.text) && ![...odd, ...what.filter((x) => x.unit === main)].some((x) => this.summed(x.c)) && odd.length > 3) return;
    const list = odd.map((x) => x.c), to = base && odd.map((x) => (moneyIn(x.unit) || moneyIn(base) ? null : convert(x.v, x.unit, base)));
    const options = to && to.every((v) => v !== null) ? [{ id: 'convert', label: `Convert to ${base}: ${to[0]}`, edits: odd.map((x, i) => ({ cell: x.c, v: to[i] })) }] : [];
    const names = [...new Set(odd.map((x) => x.unit))].join(' and ');
    this.unitFinding(list, `${places(list)} ${list.length > 1 ? 'are' : 'is'} in ${names}, ${base ? `while the others are in ${base}` : 'while the others are plain numbers'}.`, options, options.length ? '' : moneyIn(odd[0].unit) || moneyIn(base || '') ? 'I don’t know the rate you want, so you have to decide this one.' : 'I can’t tell which one is meant, so you have to decide this one.');
  }
  together(a, b) { return !!this.summed(a) && this.summed(a) === this.summed(b); }
  unitFinding(cells, what, options, why = '') {
    for (const c of cells) { const f = this.taken.get(c); if (f?.kind === 'text') { f.cells = f.cells.filter((x) => x !== c); f.options.forEach((o) => { o.edits = o.edits.filter((e) => e.cell !== c); }); if (!f.cells.length) this.found = this.found.filter((x) => x !== f); } }
    this.add('units', cells, { label: this.labels.head(cells[0].n, cells[0].r, cells[0].c), what, options, why, shows: { has: this.shows(cells[0]) } });
  }
  /** A column that names the unit of each row, and a sum that pays no attention to it. */
  unitColumns() {
    for (const { n, c, cells } of this.columns()) {
      const head = this.model.cell(n, cells[0].r, c), title = typeof cells[0].v === 'string' && !unitWord(cells[0].v) && !moneyIn(cells[0].v) ? cells[0].v : this.labels.words(n, cells[0].r - 1, c);
      if (!head || !/^(?:unit|units|uom|currency|curr\.?|ccy|einheit|w.hrung)$/i.test(title.trim())) continue;
      const rows = cells.filter((x) => typeof x.v === 'string' && x.v !== title), kinds = new Map();
      for (const x of rows) { const u = moneyIn(x.v) || unitWord(x.v); if (u) kinds.set(u, [...(kinds.get(u) || []), x]); }
      if (kinds.size < 2) continue;
      const list = [...kinds].sort((a, b) => b[1].length - a[1].length), currency = !!moneyIn(list[0][0]);
      const r1 = rows[0].r, r2 = rows.at(-1).r;
      const sums = this.model.formulaCells.filter((f) => f.n === n && isSum(f) && ['SUM', 'AVERAGE', 'SUBTOTAL'].includes(f.tree.name) && this.model.reads(f).some((p) => p.n === n && p.r1 <= r1 && p.r2 >= r2 && p.c1 === p.c2 && Math.abs(p.c1 - c) <= 3 && (currency ? !/qty|quantity|pieces/i.test(this.labels.head(n, r1, p.c1)) : /qty|quantity|amount|weight|length|volume|size|stock|used|menge/i.test(this.labels.head(n, r1, p.c1)))));
      // A column that is shown in one currency all the way down, or that is calculated, has been converted already.
      const plain = sums.filter((f) => { const p = this.model.reads(f).find((q) => q.r2 > q.r1), all = [...this.model.filled(p)].filter(isNum); return all.some((x) => x.f === undefined) && !(currency && all.length && all[0].look.money && all.every((x) => x.look.money === all[0].look.money)); });
      if (!plain.length) continue;
      const odd = list.slice(1).flatMap(([, l]) => l);
      this.add('units', plain, { near: odd, label: this.labels.of(plain[0]), title: currency ? 'Different currencies added up' : 'Different units added up', what: `${places(plain)} ${plain.length > 1 ? 'add' : 'adds'} up ${list.map(([u]) => u).slice(0, 4).join(' and ')} as if they were the same. ${places(odd)} ${odd.length > 1 ? 'differ' : 'differs'} from the rest.`, shows: { has: `=${plain[0].f}` }, why: currency ? 'I don’t know the rate you want, so you have to decide this one.' : 'It needs one unit for all rows first.' });
    }
  }
  days() {
    const { late } = this.model;
    for (const { cells: all } of this.columns()) {
      const cells = all.filter((c) => c.f === undefined && !this.taken.has(c)), real = cells.filter((c) => isNum(c) && c.look.kind === 'date' && !c.look.time);
      const texts = cells.filter((c) => typeof c.v === 'string').map((c) => ({ c, d: asDay(c.v, late) })).filter((x) => x.d);
      if (texts.length && (real.length >= 2 || texts.length >= 3 && new Set(texts.map((x) => x.d.form)).size > 1 && texts.length > all.length * 0.6)) {
        const list = texts.map((x) => x.c), two = texts.find((x) => x.d.other !== undefined), one = (pick) => texts.map((x) => ({ cell: x.c, v: pick(x.d), day: true }));
        // A column in which the days follow each other can settle which way round it is.
        const fits = two && this.follows(two.c, two.d, real);
        this.add('dates', list, { near: real.slice(0, 1), label: this.labels.head(list[0].n, list[0].r, list[0].c), title: 'A date that is only text', what: `${places(list)} ${list.length > 1 ? 'are dates written as text' : 'is a date written as text'}, so sorting and calculating with ${list.length > 1 ? 'them' : 'it'} goes wrong.`, shows: { has: `“${list[0].v}”`, neighbor: day(texts[0].d.v, late) },
          options: two && !fits ? [{ id: 'one', label: `“${two.c.v}” is ${day(two.d.v, late)}`, edits: one((d) => d.v) }, { id: 'two', label: `“${two.c.v}” is ${day(two.d.other, late)}`, edits: one((d) => d.other ?? d.v) }] : [{ id: 'date', label: list.length > 1 ? 'Turn them into dates' : 'Turn it into a date', edits: one((d) => (fits === 'other' ? d.other ?? d.v : d.v)) }] });
      }
      if (real.length >= 5) {
        const order = real.map((c) => c.v), up = order.filter((v, i) => i && v >= order[i - 1]).length, mid = [...order].sort((a, b) => a - b)[order.length >> 1], near = [...order].map((v) => Math.abs(v - mid)).sort((a, b) => a - b)[Math.floor(order.length * 0.75)];
        for (const [i, c] of real.entries()) {
          const a = order[i - 1], b = order[i + 1], turned = turn(c.v, late);
          if (up >= (order.length - 1) * 0.75 && turned !== null && ((a !== undefined && c.v < a) || (b !== undefined && c.v > b)) && (a === undefined || turned >= a) && (b === undefined || turned <= b) && !(a !== undefined && b !== undefined && a > b)) this.add('dates', [c], { label: this.labels.head(c.n, c.r, c.c), title: 'Day and month look swapped', what: `${at(c)} says ${this.shows(c)}, which is out of order. ${day(turned, late)} would fit between its neighbors.`, shows: { has: day(c.v, late), neighbor: day(turned, late) }, options: [{ id: 'turn', label: `Make it ${day(turned, late)}`, edits: [{ cell: c, v: turned }] }] });
          else if (Math.abs(c.v - mid) > 3650 && near < 1100) this.add('dates', [c], { label: this.labels.head(c.n, c.r, c.c), title: 'A year that doesn’t fit', what: `${at(c)} says ${day(c.v, late)}, while the other dates lie around ${day(mid, late).split(', ')[1]}.`, shows: { has: day(c.v, late) }, why: 'I can’t know the right year, so you have to type this one.' });
        }
      }
      const plain = cells.filter((c) => isNum(c) && c.look.kind !== 'date');
      if (real.length >= 4 && plain.length && plain.length <= real.length * 0.3) {
        const inside = plain.filter((c) => c.r > real[0].r && c.r < real.at(-1).r);
        for (const c of inside) { const m = /^(\d{4})(\d{2})(\d{2})$/.exec(String(c.v)), v = m && +m[2] < 13 && +m[3] < 32 ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 + 25569 - (late ? 1462 : 0) : null; this.add('dates', [c], { near: [real[0]], label: this.labels.head(c.n, c.r, c.c), title: 'A plain number between dates', what: `${at(c)} holds the number ${c.v}, while the cells around are dates.`, shows: { has: String(c.v), ...(v && { neighbor: day(v, late) }) }, options: v ? [{ id: 'date', label: `Make it ${day(v, late)}`, edits: [{ cell: c, v, day: true }] }] : [], why: v ? '' : 'I can’t tell which day is meant.' }); }
      }
    }
  }
  follows(cell, d, real) {
    const a = real.filter((c) => c.r < cell.r).at(-1)?.v, b = real.find((c) => c.r > cell.r)?.v, ok = (v) => (a === undefined || v >= a) && (b === undefined || v <= b);
    if (a === undefined || b === undefined || a > b) return '';
    return ok(d.v) === ok(d.other) ? '' : ok(d.v) ? 'this' : 'other';
  }

  // 6: what one does not see but what counts
  unseen() {
    const { model } = this, blocks = new Map(), sheetsIn = new Map();
    for (const cell of model.formulaCells) {
      const home = model.sheets[cell.n];
      if (home.hidden) continue;
      for (const p of model.reads(cell)) {
        if (p.n === undefined) continue;
        const s = model.sheets[p.n];
        if (s.hidden) { const l = sheetsIn.get(p.n) || sheetsIn.set(p.n, new Set()).get(p.n); l.add(cell); continue; }
        if ((!s.rows.size && !s.cols.size) || p.up?.k !== 'fn' || !(SUMS.has(p.up.name) || WISHES.has(p.up.name)) || home.rows.has(cell.r) || home.cols.has(cell.c)) continue;
        // SUBTOTAL says with its first number that hidden rows stay out, AGGREGATE with its second. Neither ever leaves out a column.
        const own = ['SUBTOTAL', 'AGGREGATE'].includes(p.up.name), out = p.up.name === 'SUBTOTAL' ? typed(p.up.args[0]) > 100 : own && [1, 3, 5, 7].includes(typed(p.up.args[1]));
        if (p.r2 > p.r1 && !out && !(own && s.filtered)) for (const r of s.rows) if (r >= p.r1 && r <= p.r2) this.unseenIn(blocks, p, cell, 'r', r);
        if (p.c2 > p.c1) for (const c of s.cols) if (c >= p.c1 && c <= p.c2) this.unseenIn(blocks, p, cell, 'c', c);
      }
    }
    // Rows that lie together and count in the same formulas are one matter.
    const done = [];
    for (const [k, b] of [...blocks].sort((x, y) => x[1].i - y[1].i)) {
      void k;
      const key = `${b.n}${b.dir}${[...b.users].map((c) => `${c.n}.${c.r}.${c.c}`).join()}`, was = done.find((d) => d.key === key);
      if (was) was.lines.push(b.i), was.cells.push(...b.cells);
      else done.push({ key, n: b.n, dir: b.dir, lines: [b.i], cells: [...b.cells], users: [...b.users], ps: b.ps });
    }
    for (const d of done) {
      if (!d.cells.length) continue;
      const word = d.dir === 'r' ? 'row' : 'column', which = runs(d.lines).map(([a, b]) => (d.dir === 'r' ? (a === b ? a : `${a} to ${b}`) : a === b ? letters(a) : `${letters(a)} to ${letters(b)}`)).join(', '), s = model.sheets[d.n];
      const sums = d.dir === 'r' && d.ps.length && d.ps.every(({ p }) => p.up.name === 'SUM' && p.up.args.length === 1);
      const options = [{ id: 'show', label: `Show the ${word}${d.lines.length > 1 ? 's' : ''}`, edits: [], show: { n: d.n, dir: d.dir, lines: d.lines } }];
      if (sums) options.push({ id: 'leave', label: 'Leave them out of the sum', edits: d.ps.map(({ cell, p }) => ({ cell, tree: swap(cell.tree, p.up, { k: 'fn', name: 'SUBTOTAL', args: [{ k: 'num', v: 109, as: '109' }, ...p.up.args] }) })) });
      this.add('hidden', d.users, { near: d.cells.slice(0, 400), hiddenOn: d.n, label: this.labels.of(d.users[0]), title: d.lines.length > 1 ? `Hidden ${word}s that take part` : `A hidden ${word} that takes part`, what: `${places(d.users)} ${d.users.length > 1 ? 'count' : 'counts'} ${word}${d.lines.length > 1 ? 's' : ''} ${which} in${s === model.sheets[d.users[0].n] ? '' : ` on “${s.name}”`}, which ${d.lines.length > 1 ? 'are' : 'is'} hidden.`, shows: { has: `=${d.users[0].f}` }, options, parts: d.cells });
    }
    for (const [n, users] of sheetsIn) {
      const list = [...users], s = model.sheets[n], near = [...s.cells.values()].filter(isNum).slice(0, 200);
      this.add('hidden', list.slice(0, 2000), { near, hiddenOn: n, label: '', title: 'A hidden sheet that takes part', what: `${many(list.length, 'formula')} ${list.length > 1 ? 'use' : 'uses'} the hidden sheet “${s.name}”.`, shows: { has: `=${list[0].f}` }, options: [{ id: 'show', label: 'Show the sheet', edits: [], show: { n } }] });
    }
  }
  unseenIn(blocks, p, cell, dir, i) {
    const cells = [...this.model.filled(dir === 'r' ? { ...p, r1: i, r2: i } : { ...p, c1: i, c2: i })].filter((c) => isNum(c) && !isSum(c));
    if (!cells.length) return;
    const k = `${p.n}:${dir}:${i}`, b = blocks.get(k) || blocks.set(k, { n: p.n, dir, i, cells: new Set(), users: new Set(), ps: [] }).get(k);
    cells.forEach((c) => b.cells.add(c));
    b.users.add(cell);
    b.ps.push({ cell, p });
  }

  // 7: numbers from files that nobody can open any more
  outside() {
    const by = new Map();
    for (const cell of this.model.formulaCells) for (const p of this.model.reads(cell)) if (p.link !== undefined) { const l = by.get(p.link) || by.set(p.link, new Set()).get(p.link); l.add(cell); }
    for (const [i, users] of by) {
      const link = typeof i === 'number' ? this.links[i - 1] : null, cells = [...users];
      if (!link || link.state !== 'gone') continue;
      this.add('links', cells.slice(0, 2000), { label: this.labels.of(cells[0]), what: `${places(cells)} ${cells.length > 1 ? 'take their numbers' : 'takes its number'} from “${link.name}”, which ${link.locked ? 'is not there any more, or can’t be opened' : 'is not there any more'}. What you see is the last value that Excel kept.`, shows: { has: `=${cells[0].f}` }, file: link.name,
        options: cells.every((c) => c.v !== null && !isErr(c.v)) ? [{ id: 'keep', label: 'Keep the last known values', edits: cells.map((cell) => ({ cell, v: cell.v })) }] : [], why: cells.some((c) => c.v === null || isErr(c.v)) ? 'There is no last value to keep. The file has to come back, or somebody has to type the numbers.' : '' });
    }
  }

  // 8
  rings() {
    const { rings, whole } = this.model.rings();
    if (!whole) this.notes.push('I could not follow every chain of formulas to its end, so a circle may be missed.');
    for (const ring of rings) {
      const first = ring.find((c) => isSum(c)) || ring[0], options = [];
      // The usual case: a sum that reaches down to its own cell.
      if (ring.length === 1) for (const p of this.model.reads(first)) if (p.n === first.n && p.node?.k === 'ref' && p.node.b && first.c >= p.c1 && first.c <= p.c2 && first.r === p.r2 && p.r2 - p.r1 > 1) { const big = p.node.a.r > p.node.b.r ? 'a' : 'b'; options.push({ id: 'out', label: 'Leave its own cell out', edits: [{ cell: first, tree: swap(first.tree, p.node, { ...p.node, [big]: { ...p.node[big], r: first.r - 1 } }) }] }); }
      const all = [first, ...ring.filter((c) => c !== first)];
      this.add('ring', all, { label: this.labels.of(first), what: ring.length === 1 ? `${at(first)} counts itself in, so its result can’t be right.` : `${all.slice(0, 4).map((c) => this.labels.at(c, first.n)).join(' needs ')}${all.length > 4 ? ' and so on' : ''} needs ${at(first)} again. None of them can be worked out${this.model.iterate ? ', and the file is set to go round until it settles' : ''}.`, shows: { has: `=${first.f}` }, options, why: options.length ? '' : 'Which of them has to go is for you to say.' });
    }
  }
  errors() {
    const by = new Map();
    for (const [n, sheet] of this.model.sheets.entries()) for (const cell of sheet.cells.values()) {
      if (!isErr(cell.v) || this.taken.has(cell)) continue;
      const reads = cell.tree ? this.model.reads(cell) : [];
      // An error that comes from another cell is told there, and so is one that a finding explains.
      if (reads.some((p) => p.n !== undefined && p.r1 === p.r2 && p.c1 === p.c2 && ['text', 'units', 'dates'].includes(this.taken.get(this.model.cell(p.n, p.r1, p.c1))?.kind))) continue;
      if (reads.some((p) => p.n !== undefined && [...this.model.filled(p)].some((c) => c !== cell && isErr(c.v)))) continue;
      const k = `${n}:${cell.v.e}:${cell.c}:${cell.tree ? shape(cell.tree) : ''}`, l = by.get(k);
      l ? l.push(cell) : by.set(k, [cell]);
    }
    for (const cells of by.values()) {
      const e = cells[0].v.e, ref = cells.some((c) => c.tree && this.model.reads(c).some((p) => p.bad));
      this.add('error', cells, { label: this.labels.of(cells[0]), what: `${places(cells)} ${cells.length > 1 ? 'show' : 'shows'} ${e}: ${ref ? 'the formula points to cells that were deleted' : ERRORS[e] || 'the formula can’t be worked out'}.`, shows: { has: cells[0].f === undefined ? e : `=${cells[0].f}` }, why: 'Which value belongs there is for you to say.' });
    }
  }

  // 9: many small roundings that become a large one
  rounds() {
    const groups = new Map();
    for (const cell of this.model.formulaCells) {
      const t = cell.tree;
      if (t?.k !== 'fn' || !['ROUND', 'ROUNDUP', 'ROUNDDOWN', 'INT', 'TRUNC'].includes(t.name) || !t.args[0] || !isNum(cell)) continue;
      const k = `${cell.n}:${this.key(cell)}`, l = groups.get(k);
      l ? l.push(cell) : groups.set(k, [cell]);
    }
    for (const cells of [...groups.values()].sort((a, b) => b.length - a.length).slice(0, 40)) {
      if (cells.length < 3) continue;
      const digits = cells[0].tree.args[1] ? typed(cells[0].tree.args[1]) : 0;
      if (digits === null) continue;
      const users = new Map();
      for (const c of cells) for (const u of this.model.users(c)) if (isSum(u) || u.tree?.name === 'SUMPRODUCT') users.set(u, (users.get(u) || 0) + 1);
      const sum = [...users].sort((a, b) => b[1] - a[1])[0];
      if (!sum || sum[1] < 3) continue;
      const edits = cells.map((cell) => ({ cell, tree: cell.tree.args[0] })), next = new Calc(this.model, { edits: new Map(edits.map((e) => [e.cell, e])), open: new Set([...cells, sum[0]]) }), v = next.value(sum[0]), same = new Calc(this.model, { open: new Set([sum[0]]) }).value(sum[0]);
      if (v === UNKNOWN || typeof v !== 'number' || typeof sum[0].v !== 'number' || same === UNKNOWN || Math.abs(same - sum[0].v) > 1e-6 * Math.max(1, Math.abs(same))) continue;
      const off = sum[0].v - v;
      if (Math.abs(off) < 10 ** -digits * 0.999) continue;
      const total = { cell: sum[0], tree: { k: 'fn', name: 'ROUND', args: [sum[0].tree, { k: 'num', v: digits, as: String(digits) }] } };
      this.add('rounding', cells, { near: [sum[0]], label: this.labels.head(cells[0].n, cells[0].r, cells[0].c), what: `${places(cells)} ${cells.length > 1 ? 'are' : 'is'} rounded one by one before ${at(sum[0])} adds them up. Together that makes ${show(Math.abs(off), sum[0].look)} too ${off > 0 ? 'much' : 'little'}.`, shows: { has: `=${cells[0].f}`, neighbor: `=${write(cells[0].tree.args[0])}` }, options: [{ id: 'end', label: 'Round only the total', edits: [...edits, total] }], off });
    }
    this.shown();
  }
  /** Numbers that look rounded: what one adds up by eye is not what the total says. */
  shown() {
    const per = new Map();
    for (const cell of this.model.formulaCells) {
      if (cell.tree?.k !== 'fn' || cell.tree.name !== 'SUM' || cell.tree.args.length !== 1 || !isNum(cell) || this.taken.has(cell)) continue;
      const p = this.model.reads(cell)[0];
      if (p?.n !== cell.n || (p.r1 !== p.r2 && p.c1 !== p.c2)) continue;
      const cells = [...this.model.filled(p)].filter(isNum), f = cell.look, places1 = f.places ?? null;
      if (cells.length < 2 || cells.length > 40 || places1 === null || f.kind === 'date' || f.scale || cells.some((c) => c.look.kind !== f.kind || c.look.places !== places1)) continue;
      const e = 10 ** (places1 + (f.kind === 'percent' ? 2 : 0)), round = (v) => Math.sign(v) * Math.round(Number((Math.abs(v) * e).toPrecision(14))), off = cells.reduce((s, c) => s + round(c.v), 0) - round(cell.v), hides = cells.some((c) => Math.abs(c.v * e - round(c.v)) > 0.01);
      if (!hides || Math.abs(off) < 1 || Math.abs(cells.reduce((s, c) => s + c.v, 0) - cell.v) * e > 0.5) continue;
      const l = per.get(cell.n) || per.set(cell.n, []).get(cell.n);
      l.push({ cell, cells, off: off / e });
    }
    for (const list of per.values()) {
      list.sort((a, b) => Math.abs(b.off) - Math.abs(a.off));
      const { cell, cells, off } = list[0];
      this.add('rounding', list.map((x) => x.cell), { near: cells, label: this.labels.of(cell), title: 'A total that doesn’t add up by eye', what: `${places(list.map((x) => x.cell))} ${list.length > 1 ? 'add' : 'adds'} up numbers with more digits than one sees. Whoever adds up what is shown gets ${show(Math.abs(off), cell.look)} ${off > 0 ? 'more' : 'less'} than ${at(cell)} says.`, shows: { has: `=${cell.f}` }, why: 'The total is exact; only what is shown is rounded. More decimal places, or a note under the table, would make it clear.', off, eye: true });
    }
  }

  // 10
  nearest() {
    const groups = new Map();
    for (const cell of this.model.formulaCells) if (cell.tree) walk(cell.tree, (node, up) => {
      const l = near(node);
      if (l) { const k = `${cell.n}:${node.name}:${write(l.list)}:${write(l.list) === write(l.what) ? '' : cell.c}`, g = groups.get(k); g ? g.push({ cell, node, up, ...l }) : groups.set(k, [{ cell, node, up, ...l }]); }
    });
    const calc = this.calc, value = (t, home) => { try { return calc.single(calc.run(t, home), home); } catch { return UNKNOWN; } };
    for (const list of groups.values()) {
      const { cell, node } = list[0];
      let keys;
      try { const m = calc.array(calc.run(list[0].list, cell)); keys = list[0].across || (m.length === 1 && node.name !== 'VLOOKUP') ? m[0] : m.map((r) => r[0]); } catch { continue; }
      calc.looked = 0;
      keys = keys.filter((k) => k !== null && k !== '' && !isErr(k));
      if (keys.length < 2) continue;
      const text = keys.filter((k) => typeof k === 'string').length > keys.length / 2, body = keys.filter((k) => typeof k === (text ? 'string' : 'number')), rising = body.every((k, i) => !i || calc.compare(body[i - 1], k) <= 0), falling = body.every((k, i) => !i || calc.compare(body[i - 1], k) >= 0);
      const asked = list.map((x) => value(x.what, x.cell)).filter((v) => v !== UNKNOWN && v !== null && v !== '' && !isErr(v)), hit = asked.filter((v) => keys.some((k) => typeof k === typeof v && calc.compare(k, v) === 0)).length, share = asked.length ? hit / asked.length : 0;
      const order = node.name === 'MATCH' && typed(node.args[2]) === -1 ? falling : rising;
      const newer = ['XLOOKUP', 'XMATCH'].includes(node.name);
      // Prices by quantity and taxes by income want the nearest value: numbers in order that are seldom hit exactly.
      const wrong = newer ? text || (asked.length >= 3 && share >= 0.6 && share < 1) : !order || text || (asked.length >= 3 && share >= 0.6 && share < 1 && !dates(this, list[0])) || (list[0].open && share === 1 && asked.length >= 3 && !dates(this, list[0]));
      if (!wrong) continue;
      const cells = [...new Set(list.map((x) => x.cell))], misses = list.filter((x) => { const v = value(x.what, x.cell); return v !== UNKNOWN && !keys.some((k) => typeof k === typeof v && calc.compare(k, v) === 0); }).map((x) => x.cell);
      const edits = new Map();
      for (const x of list) edits.set(x.cell, swapAll(edits.get(x.cell) || x.cell.tree, x.node, exact(x.node)));
      if ([...edits.values()].some((t) => !t)) continue;
      this.add('nearest', cells, { near: misses.slice(0, 50), label: this.labels.of(cells[0]), what: `${places(cells)} ${cells.length > 1 ? 'look' : 'looks'} up ${newer || !list[0].open ? 'the nearest value' : 'without asking for an exact match'}${order ? '' : ', though the list is not in order'}. ${misses.length ? `${places(misses)} ${misses.length > 1 ? 'have' : 'has'} no exact match and ${misses.length > 1 ? 'show' : 'shows'} another entry’s value.` : order ? 'Whatever is missing in the list would get another entry’s value.' : 'Even entries that are there can get another one’s value.'}`, shows: { has: `=${cells[0].f}`, neighbor: `=${write(edits.get(cells[0]))}` },
        options: [{ id: 'exact', label: 'Look for the exact match', edits: [...edits].map(([c, tree]) => ({ cell: c, tree })) }] });
    }
  }
}

/** The number or the yes or no that is written into a formula, also as TRUE() and -1. */
const typed = (t) => (!t ? null : t.k === 'num' ? t.v : t.k === 'un' && t.op === '-' && t.a.k === 'num' ? -t.a.v : t.k === 'bool' ? Number(t.v) : t.k === 'fn' && (t.name === 'TRUE' || t.name === 'FALSE') ? Number(t.name === 'TRUE') : null);
/** Which column of its list a lookup asks for, when that is written as a number. */
const answer = (fn) => { const t = fn.args[2]; return t?.k === 'num' ? t.v : NaN; };
const dates = (self, x) => { const p = self.model.reads(x.cell).find((q) => q.node === x.list); return p?.n !== undefined && self.model.cell(p.n, p.r2, p.c1)?.look.kind === 'date'; };
const swapAll = (tree, from, to) => map(tree, (n) => (n === from || (n.k === from.k && write(n) === write(from)) ? to : null));
/** Whether a lookup takes what is nearest, and where it looks. */
function near(node) {
  if (node.k !== 'fn') return null;
  const [what, list] = node.args, last = (i) => node.args[i], sign = typed;
  if (!what || !list) return null;
  if (node.name === 'VLOOKUP' || node.name === 'HLOOKUP') return !last(3) || !!sign(last(3)) ? { what, list, open: !last(3), across: node.name === 'HLOOKUP' } : null;
  if (node.name === 'MATCH') return !last(2) || Math.abs(sign(last(2))) === 1 ? { what, list, open: !last(2) } : null;
  if (node.name === 'LOOKUP') return { what, list, open: true };
  if (node.name === 'XLOOKUP') return Math.abs(sign(last(4))) === 1 ? { what, list } : null;
  if (node.name === 'XMATCH') return Math.abs(sign(last(2))) === 1 ? { what, list } : null;
  return null;
}
function exact(node) {
  const a = [...node.args], no = { k: 'bool', v: false }, nought = { k: 'num', v: 0, as: '0' };
  if (node.name === 'VLOOKUP' || node.name === 'HLOOKUP') return { ...node, args: [a[0], a[1], a[2], no] };
  if (node.name === 'MATCH' || node.name === 'XMATCH') return { ...node, args: [a[0], a[1], nought, ...a.slice(3)] };
  if (node.name === 'XLOOKUP') return { ...node, args: [a[0], a[1], a[2], a[3] || { k: 'none' }, nought, ...a.slice(5)] };
  if (node.name === 'LOOKUP' && a[2]) return { k: 'fn', name: 'INDEX', args: [a[2], { k: 'fn', name: 'MATCH', args: [a[0], a[1], nought] }] };
  if (node.name === 'LOOKUP' && a[1].k === 'ref' && a[1].b && !a[1].whole) { const w = Math.abs(a[1].b.c - a[1].a.c) + 1; return { k: 'fn', name: 'VLOOKUP', args: [a[0], a[1], { k: 'num', v: w, as: String(w) }, no] }; }
  return null;
}
const ERRORS = { '#DIV/0!': 'it divides by nothing', '#N/A': 'what it looks for is not in the list', '#VALUE!': 'it calculates with something that is no number', '#NAME?': 'it uses a name that doesn’t exist', '#NUM!': 'the result is no possible number', '#REF!': 'it points to cells that were deleted', '#NULL!': 'two ranges in it don’t meet' };
function runs(list) { const out = []; for (const i of [...new Set(list)].sort((a, b) => a - b)) { if (out.length && out.at(-1)[1] === i - 1) out.at(-1)[1] = i; else out.push([i, i]); } return out; }

/** "1,234.50 " as { v }, or with .other when the point or the comma could be either. Codes such as 007 and dates stay text. */
function asNumber(s) {
  let t = s.replace(/[\s\u00a0\u202f']/g, '').replace(/^[$€£¥]|[$€£¥]$/g, '');
  const minus = /^-|-$|^\(.*\)$/.test(t), part = t.endsWith('%');
  t = t.replace(/^[-+(]|[-)%]$/g, '').replace(/%$/, '');
  if (!/^\d[\d.,]*$/.test(t) || /^0\d/.test(t) || /[.,]$/.test(t)) return null;
  const sign = (n) => Number(((minus ? -n : n) / (part ? 100 : 1)).toPrecision(15)), dot = t.lastIndexOf('.'), comma = t.lastIndexOf(',');
  if (dot < 0 && comma < 0) return t.length > 15 ? null : { v: sign(Number(t)), text: `“${s.trim()}”` };
  const mark = dot > comma ? '.' : ',', other = mark === '.' ? ',' : '.', groups = t.split(mark);
  if (t.includes(other)) return groups.length === 2 && new RegExp(`^\\d{1,3}(?:\\${other}\\d{3})+$`).test(groups[0]) ? { v: sign(Number(groups[0].split(other).join('') + '.' + groups[1])), text: `“${s.trim()}”` } : null;
  if (groups.length > 2) return groups.slice(1).every((g) => g.length === 3) && groups[0].length < 4 ? { v: sign(Number(groups.join(''))), text: `“${s.trim()}”` } : null;
  const point = sign(Number(groups.join('.'))), whole = sign(Number(groups.join('')));
  if (groups[1].length !== 3 || groups[0].length > 3 || groups[0] === '0') return { v: point, text: `“${s.trim()}”` };
  // Dollars and pounds have a comma before the thousands and no tenth of a cent.
  if (mark === ',' && /[$£]/.test(s)) return { v: whole, text: `“${s.trim()}”` };
  return mark === ',' ? { v: whole, other: point, text: `“${s.trim()}”` } : { v: point, other: whole, text: `“${s.trim()}”` };
}
/** Which sign the other entries of a column have before their decimals: '.' or ',', or '' when they don't tell or don't agree. */
function markOf(texts) {
  const seen = new Set();
  for (const s of texts) {
    const t = s.replace(/[^\d.,]/g, ''), signs = t.replace(/\d/g, ''), last = signs.at(-1);
    if (!last || !asNumber(s)) continue;
    const tail = t.length - 1 - t.lastIndexOf(last);
    if (signs.length > 1 && new Set(signs).size === 1) seen.add(last === '.' ? ',' : '.'); // 1.234.567
    else if (signs.length > 1 || tail !== 3 || /^0?[.,]/.test(t)) seen.add(last);
  }
  return seen.size === 1 ? [...seen][0] : '';
}
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
/** "13/04/2026", "Apr 13, 2026" as the number of a day; .other when day and month could be swapped. */
function asDay(s, late) {
  if (s.length > 30) return null;
  const t = s.trim(), of = (y, m, d) => { y = String(y).length < 3 ? +y + (+y < 30 ? 2000 : 1900) : +y; const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === +d && y >= (late ? 1904 : 1901) && y < 2200 ? x.getTime() / 864e5 + 25569 - (late ? 1462 : 0) : null; };
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) { const v = of(m[1], +m[2], +m[3]); return v && { v, form: 'year' }; }
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t))) { const us = of(m[3], +m[1], +m[2]), eu = of(m[3], +m[2], +m[1]), dot = t.includes('.'); const [v, other] = dot ? [eu, us] : [us, eu]; return v === null && other === null ? null : v !== null && other !== null && v !== other && !dot ? { v, other, form: 'slash' } : { v: v ?? other, form: dot ? 'dot' : 'slash' }; }
  if ((m = /^(\d{1,2})(?:st|nd|rd|th)?[\s.-]+([a-z]{3})[a-z]*\.?[\s,-]+(\d{4}|\d{2})$/i.exec(t)) && MONTHS[m[2].toLowerCase()]) { const v = of(m[3], MONTHS[m[2].toLowerCase()], +m[1]); return v && { v, form: 'word' }; }
  if ((m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(t)) && MONTHS[m[1].toLowerCase()]) { const v = of(m[3], MONTHS[m[1].toLowerCase()], +m[2]); return v && { v, form: 'word' }; }
  return null;
}
/** The same date with day and month the other way round, when that is another date. */
function turn(v, late) { const from = 25569 - (late ? 1462 : 0), d = new Date(Math.round((v - from) * 864e5)), day1 = d.getUTCDate(), m = d.getUTCMonth() + 1; return day1 > 12 || day1 === m ? null : Date.UTC(d.getUTCFullYear(), day1 - 1, m) / 864e5 + from; }

const UNITS = { kg: ['m', 1], g: ['m', 0.001], mg: ['m', 1e-6], t: ['m', 1000], lb: ['m', 0.45359237], lbs: ['m', 0.45359237], oz: ['m', 0.028349523125], km: ['l', 1000], m: ['l', 1], cm: ['l', 0.01], mm: ['l', 0.001], mi: ['l', 1609.344], ft: ['l', 0.3048], in: ['l', 0.0254], yd: ['l', 0.9144], l: ['v', 1], ml: ['v', 0.001], cl: ['v', 0.01], gal: ['v', 3.785411784], h: ['t', 60], hr: ['t', 60], hrs: ['t', 60], hours: ['t', 60], min: ['t', 1], days: ['t', 1440], day: ['t', 1440], pcs: ['p', 1], pc: ['p', 1], units: ['p', 1], boxes: ['b', 1], box: ['b', 1], dozen: ['p', 12] };
const unitWord = (s) => { const w = s.trim().replace(/\.$/, '').toLowerCase(); return Object.hasOwn(UNITS, w) ? w : w === '%' ? '%' : ''; };
function convert(v, from, to) { const a = UNITS[from], b = UNITS[to]; return a && b && a[0] === b[0] ? Number((v * a[1] / b[1]).toPrecision(12)) : null; }

module.exports = { Checks, KINDS, SUMS, isSum, asNumber, asDay, convert, many };
