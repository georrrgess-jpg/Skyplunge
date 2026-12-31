// What the deck goes by, without a page: which colour a thing has, what becomes of it when it is over, how it moves and
// where it stands. The strip under the bar (deck.js), the full view (deck-view.js) and the Workshop (home/crew.js) share
// it, so that one job looks the same wherever it is seen. The list comes from main/talk/threads.js.

/** One colour for each thing he has going. Neighbours in the list lie far apart on the wheel. */
export const HUES = ['#62BDFF', '#FF8FB1', '#5FD9A0', '#B79CFF', '#FFCE69', '#77E1F3', '#FF978C', '#D6E76B'];
/** The same on paper-white glass, dark enough to be seen as a line. */
export const DEEP = { '#62BDFF': '#1F7FD6', '#FF8FB1': '#D63C79', '#5FD9A0': '#12945C', '#B79CFF': '#7350DB', '#FFCE69': '#B87400', '#77E1F3': '#0E8FA8', '#FF978C': '#D84B3D', '#D6E76B': '#748A00' };

const kept = new Map(); // id -> colour, for as long as the window lives
/** The colour of a job or a question, the same everywhere: it goes by the number in its id, and letters set the two kinds apart. */
export function hueOf(id) {
  const key = String(id);
  if (!kept.has(key)) {
    const n = Number(/\d+/.exec(key)?.[0] || 0), kind = /^a/i.test(key) ? 0 : 4;
    kept.set(key, HUES[(n * 3 + kind) % HUES.length]);
    if (kept.size > 200) kept.delete(kept.keys().next().value);
  }
  return kept.get(key);
}

const OVER = new Set(['done', 'failed', 'stopped']);
export const isOver = (t) => OVER.has(t.state);
export const needsYou = (t) => t.state === 'asking';
/** Those who work or wait, in the order in which they began. */
export const going = (list) => list.filter((t) => !isOver(t)).sort((a, b) => a.started - b.started);

/**
 * The large job that the bar itself shows, which then does not hang from it as well.
 * @param busy whether the bar shows work at all  @param id what the bar calls it, if it said so
 */
export function mainOf(list, { busy = true, id = '' } = {}) {
  if (!busy) return null;
  const jobs = going(list).filter((t) => t.kind === 'job' && t.state !== 'waiting');
  return jobs.find((t) => t.id === id) || jobs.find((t) => /^job/.test(t.id)) || jobs.find((t) => !t.parent && !needsYou(t)) || null;
}

/** What he is seen doing: a mood of bob.js and one of its activities. */
export function faceOf(t) {
  const { state } = t;
  if (state === 'searching') return { mood: 'acting', doing: { name: 'search' } };
  if (state === 'looking') return { mood: 'acting', doing: { name: /calendar/i.test(t.note) ? 'calendar' : /mail|inbox/i.test(t.note) ? 'mail' : /file|folder/i.test(t.note) ? 'files' : 'look' } };
  if (state === 'thinking') return t.text ? { mood: 'acting', doing: { name: 'write' } } : { mood: 'thinking', doing: null };
  if (state === 'working') return { mood: 'acting', doing: { name: /sheet|number|sum|price/i.test(t.note) ? 'maths' : /search|page|review|web|book/i.test(t.note) ? 'search' : /sort|file|folder|scan/i.test(t.note) ? 'files' : /writ|letter|summary/i.test(t.note) ? 'write' : 'windows' } };
  if (state === 'waiting') return { mood: 'ready', doing: { name: 'wait' } };
  if (state === 'asking') return { mood: 'asking', doing: null };
  if (state === 'done') return { mood: 'done', doing: null };
  return { mood: state === 'failed' ? 'error' : 'muted', doing: null };
}

const SAYS = { thinking: 'Thinking', looking: 'Looking', searching: 'Searching', working: 'Working', waiting: 'Waiting', asking: 'Needs you', done: 'Done', failed: 'Didn’t work', stopped: 'Stopped' };
export const sayState = (t) => SAYS[t.state] || 'Working';
/** The one line that says what goes on. While he writes, the end of the words themselves would jump about, so it stays with the note. */
export const lineOf = (t) => (t.note && !isOver(t) ? t.note : sayState(t));

/** What a finished thing says for itself, for when there are no words. */
export const wordsOf = (t) => (t.text || '').trim() || (t.state === 'failed' ? 'That didn’t work.' : t.state === 'stopped' ? 'Stopped.' : t.kind === 'job' ? 'Done.' : '');

export const cents = (usd) => (usd < 0.0005 ? '' : usd < 0.01 ? 'Under 1¢' : usd < 1 ? `${Math.round(usd * 100)}¢` : `$${usd.toFixed(2)}`);
/** What it cost, in a word: something answered on the PC says so. */
export const priceOf = (t) => (t.free ? 'Free' : cents(t.cost || 0));

export const took = (t, now = Date.now()) => {
  const s = Math.max(1, Math.round(((t.ended || now) - t.started) / 1000));
  return s < 90 ? `${s} s` : `${Math.round(s / 60)} min`;
};

/** How long it is up before it folds itself away. The clock starts once it was spoken, or stands in front to be read. */
export const readMs = (t) => Math.max(t.state === 'failed' ? 14000 : 6500, wordsOf(t).length * 70);

// --- how it moves ----------------------------------------------------------------------------------
const STEP = 1 / 240;
/** A real spring: it takes on a new goal with the speed it has. @param stiff how hard it pulls  @param damp below 1 it goes past a little */
export class Spring {
  constructor(at = 0, { stiff = 260, damp = 0.86, near = 0.3 } = {}) {
    Object.assign(this, { at, to: at, v: 0, stiff, damp, near });
  }
  /** @returns whether it is still on its way */
  step(dt) {
    if (this.at === this.to && !this.v) return false;
    const c = 2 * this.damp * Math.sqrt(this.stiff);
    for (let left = Math.min(dt, 0.2); left > 1e-6; left -= STEP) { // a slow computer shows fewer pictures of it, and not a slower one
      const h = Math.min(left, STEP);
      this.v += (this.stiff * (this.to - this.at) - c * this.v) * h;
      this.at += this.v * h;
    }
    if (Math.abs(this.to - this.at) < this.near && Math.abs(this.v) < this.near * 12) return this.jump(this.to), false;
    return true;
  }
  jump(to) {
    this.at = this.to = to;
    this.v = 0;
  }
}

// --- where it stands -----------------------------------------------------------------------------------
export const SIZE = { bead: 46, gap: 10, card: 290, peek: 9, pad: 14, chip: 52, drop: 20 };

/** How wide each hanging Bob is: all with their words while there is room, else only the one that is looked at, or the newest. */
export function beadWidths(n, room, { open = n - 1, k = 1 } = {}) {
  if (!n) return [];
  const { gap } = SIZE, bead = SIZE.bead * k, even = (room - gap * (n - 1)) / n, least = 196 * k, most = 300 * k;
  if (even >= least) return Array(n).fill(Math.min(even, most));
  const wide = Math.min(most, room - (n - 1) * (bead + gap));
  if (wide < bead * 1.6) return Array(n).fill(Math.min(bead, even));
  return Array.from({ length: n }, (_, i) => (i === open ? wide : bead));
}

/**
 * Where everything stands under the bar.
 * @param o { beads: how many hang there, open: which of them shows its words, cards: [{ h, pinned }] newest first, count: how many are
 *            folded away, spread: whether the cards lie side by side, room: { w, h }, k: how large words are }
 * @returns { beads: [{ x, y, w, h, seen: false when a card needs its place }], cards: [{ x, y, w, h, r: turned by, s: scale, z, seen, behind }], chip: { x, y } or null, left: cards that do not fit, h: how far down it all goes }
 */
export function layStrip({ beads = 0, open, cards = [], count = 0, spread = false, room, k = 1 }) {
  const { gap, pad, peek } = SIZE, bead = SIZE.bead * k, w = room.w - pad * 2, chipW = SIZE.chip * k, out = { beads: [], cards: [], chip: null, left: 0, h: 0 };
  const chip = count > 0, widths = beadWidths(beads, w - (chip && beads ? chipW + gap : 0), { open, k });
  let sum = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, beads - 1);
  if (chip && beads) sum += gap + chipW;
  let x = pad + (w - sum) / 2;
  for (const width of widths) {
    out.beads.push({ x, y: 0, w: width, h: bead });
    x += width + gap;
  }
  if (chip && beads) out.chip = { x, y: (bead - 30 * k) / 2 };
  // With the list of his steps open there may be too little room for both: then a card comes before those that are still at it.
  const card = Math.min(SIZE.card * k, w), two = w >= card * 2 + gap, high = cards.length ? cards[0].h : 0, short = beads > 0 && high > 0 && bead + 12 + high > room.h, over = short && high <= room.h;
  if (over) out.beads.forEach((b) => (b.seen = false)), (out.chip = null);
  const top = beads && !over ? bead + 12 : 0;
  let low = beads ? bead : 0;
  if (!cards.length) {
    if (chip && !beads) (out.chip = { x: room.w / 2 - chipW / 2, y: -6 }), (low = 26 * k);
    return { ...out, h: low };
  }
  if (high > room.h || (short && !over)) return { ...out, cards: cards.map((c, i) => ({ x: (room.w - card) / 2, y: top, w: card, h: c.h, r: 0, s: 0.94, z: cards.length - i, seen: false })), left: cards.length, h: low };
  if (spread) {
    // Side by side, the newest first; each goes where there is most room left.
    const cols = Array(Math.min(two ? Math.floor((w + gap) / (card + gap)) : 1, cards.length)).fill(top), from = pad + (w - cols.length * card - gap * (cols.length - 1)) / 2;
    for (const [i, c] of cards.entries()) {
      const n = cols.indexOf(Math.min(...cols)), y = cols[n], fits = y + c.h <= room.h || i === 0;
      if (!fits) {
        out.left++;
        out.cards.push({ x: from + n * (card + gap), y: Math.max(top, room.h - 60), w: card, h: c.h, r: 0, s: 0.94, z: cards.length - i, seen: false });
        continue;
      }
      out.cards.push({ x: from + n * (card + gap), y, w: card, h: c.h, r: 0, s: 1, z: cards.length - i, seen: true });
      cols[n] = y + c.h + gap;
      low = Math.max(low, y + c.h);
    }
    if (chip && !beads) (out.chip = { x: room.w / 2 - chipW / 2, y: Math.min(low + 12, room.h - 30 * k) }), (low += 12 + 30 * k);
    return { ...out, h: low };
  }
  // Held like cards in a hand: what is pinned stands beside the rest, the newest of which is in front.
  const pinned = cards.map((c, i) => i).filter((i) => cards[i].pinned), loose = cards.map((c, i) => i).filter((i) => !cards[i].pinned), piles = pinned.length && loose.length && two ? [loose, pinned] : [[...loose, ...pinned]];
  const start = pad + (w - piles.length * card - gap * (piles.length - 1)) / 2;
  const places = [];
  piles.forEach((pile, p) => {
    const front = cards[pile[0]].h, px = start + p * (card + gap);
    pile.forEach((i, d) => {
      // Those behind are as high as the one in front, a little smaller, and look out below it.
      const deep = Math.min(d, 2), size = 1 - deep * 0.045;
      places[i] = { x: px + (card * (1 - size)) / 2, y: top + front + peek * k * deep - front * size, w: card, h: front, r: d ? (d % 2 ? -1 : 1) * 0.7 : 0, s: size, z: cards.length - d, seen: d < 3, behind: d > 0 };
    });
    low = Math.max(low, top + front + peek * k * Math.min(2, pile.length - 1));
  });
  out.cards = places;
  if (chip && !beads) (out.chip = { x: room.w / 2 - chipW / 2, y: low + 10 }), (low += 10 + 30 * k);
  return { ...out, h: low };
}

// --- the living line -------------------------------------------------------------------------------------
/**
 * The stages of the large job along one line, 0 to 1, and where on it something fell that began at a time.
 * @param plan { steps, at, left: the numbers of those he had to leave out } from the plan he works by, or null  @param t the job in the list  @param began when each stage began, as far as it was seen
 */
export function stagesOf({ plan, t, began = [] }) {
  const steps = plan?.steps?.length > 1 ? plan.steps : [], n = steps.length, at = Math.min(n, Math.max(1, plan?.at || 1)), over = t && isOver(t);
  return steps.map((name, i) => ({ name, state: plan.left?.includes(i + 1) ? 'left' : over || i < at - 1 ? 'done' : i === at - 1 ? (t?.state === 'asking' ? 'ask' : 'now') : 'later', at: began[i] || 0, x: n > 1 ? i / (n - 1) : 0 }));
}
/** Where on the line a moment lies: between the two stages during which it fell. */
export function placeOnLine(stages, when, now) {
  if (!stages.length) return 0.5;
  // Of a line without a plan only its beginning is known: there the time itself is the measure.
  if (stages.filter((s) => s.at).length < 2 && stages.length > 1) {
    const from = stages[0], to = stages.findLast((s) => s.state !== 'later') || from;
    return from.at ? from.x + (to.x - from.x) * Math.max(0, Math.min(1, (when - from.at) / Math.max(1, now - from.at))) : to.x;
  }
  // What came during the stage that he is at hangs from himself, and is left behind on the line when he goes on.
  const i = stages.findLastIndex((s) => s.at && s.at <= when);
  if (i < 0) return stages[0].x;
  const from = stages[i], next = stages[i + 1];
  return next?.at ? from.x + (next.x - from.x) * Math.max(0, Math.min(1, (when - from.at) / Math.max(1, next.at - from.at))) : from.x;
}

/** What waits for what, and what will be handed over: pairs of ids, from the one that is waited for. */
export function handovers(jobs) {
  const there = new Set(jobs.map((j) => j.id));
  return jobs.flatMap((j) => (j.after || []).filter((id) => there.has(id)).map((id) => ({ from: id, to: j.id })));
}

// --- everything at once ------------------------------------------------------------------------------------
const ANSWER_MS = 5 * 60e3; // so long an answer stays in the full view
const AS = { working: 'working', waiting: 'waiting', after: 'waiting', polite: 'waiting', resume: 'waiting', paused: 'waiting', asking: 'asking', yours: 'asking', answer: 'asking' };
/**
 * What the full view and the Workshop show, out of the two lists there are: what he has going (threads) and what the jobs
 * know of themselves (jobs, see main/parts/crew.js). A job that stands only in the second is shown all the same.
 * Jobs that were over before anybody looked are left out, they lie in the Workshop; and so are answers after a few minutes.
 * @param since when the view was opened
 * @returns { main, stages, questions, beside, waits, needs }, each thing with `job`, what the job knows of itself, and `ask`, what it wants to know
 */
export function joined({ threads = [], jobs = [], main: lead = '', plan = null, began = [], asks = {}, ask = null, now = Date.now(), since = now } = {}) {
  const card = new Map(jobs.map((j) => [j.id, j])), known = new Set(threads.map((t) => t.id));
  const wants = (id) => (ask?.job === id ? { question: ask.question } : asks[id] ? { question: asks[id].question } : null);
  const all = [...threads, ...jobs.filter((j) => !known.has(j.id)).map((j) => ({ id: j.id, kind: 'job', title: j.title, state: AS[j.state] || 'working', text: '', note: j.step, progress: null, started: j.at || 0, ended: 0, cost: j.usd || 0, free: false, sources: [], parent: null, said: false, actions: ['stop'] }))]
    .map((t) => ({ ...t, job: card.get(t.id) || null, ask: wants(t.id), paused: card.get(t.id)?.state === 'paused' }))
    .map((t) => (t.ask && !isOver(t) ? { ...t, state: 'asking' } : t))
    .filter((t) => !isOver(t) || !t.ended || t.ended >= since || (t.kind === 'answer' && now - t.ended < ANSWER_MS));
  const work = all.filter((t) => t.kind === 'job'), first = mainOf(all, { id: lead }) || work.filter(isOver).find((t) => /^job/.test(t.id)) || null;
  const byTime = (a, b) => a.started - b.started || (a.id < b.id ? -1 : 1), place = new Map(jobs.map((j, i) => [j.id, i]));
  const waits = work.filter((t) => t !== first && t.state === 'waiting' && !t.paused).sort((a, b) => (place.get(a.id) ?? 99) - (place.get(b.id) ?? 99));
  let stages = first && (plan || !first.job) ? stagesOf({ plan, t: first, began }) : [];
  // Without a plan the line is made of what has been done so far, and its end is open.
  const open = !stages.length && !!first;
  if (open) {
    const steps = [...(first.job?.steps || [])], last = isOver(first) ? sayState(first) : first.note || first.job?.step || sayState(first);
    if (steps.at(-1) !== last) steps.push(last);
    if (isOver(first) && steps.length < 2) steps.unshift('Begun');
    const few = steps.slice(-5), n = few.length - (isOver(first) ? 1 : 0); // while he is at it, a place stays free for what comes
    stages = few.map((name, i) => ({ name, state: isOver(first) || i < few.length - 1 ? 'done' : 'now', at: i ? 0 : first.started, x: i / n }));
  }
  return { main: first, stages, open: open && !isOver(first), questions: all.filter((t) => t.kind === 'answer').sort(byTime), beside: work.filter((t) => t !== first && !waits.includes(t)).sort(byTime), waits, needs: all.filter((t) => t.ask || (needsYou(t) && !isOver(t))), now };
}

/** Room for a row of things that each want to stand somewhere: none covers another and none leaves the row. */
export function spreadRow(items, from, to, gap) {
  const x = [];
  items.forEach((it, i) => (x[i] = Math.max(from, it.want - it.w / 2, i ? x[i - 1] + items[i - 1].w + gap : from)));
  for (let i = items.length - 1; i >= 0; i--) x[i] = Math.min(x[i], (i === items.length - 1 ? to : x[i + 1] - gap) - items[i].w);
  if (x[0] < from) items.forEach((it, i) => (x[i] = i ? x[i - 1] + items[i - 1].w + gap : from));
  return x;
}

/** How wide each is when not all fit: all a little narrower first, then those that are over give way, the oldest before the others. */
export function shareRow(items, room, { wide, least = wide, small, gap }) {
  const w = items.map((it) => it.w || wide), fix = items.map((it) => !!it.w), sum = () => w.reduce((a, b) => a + b, 0) + gap * Math.max(0, w.length - 1);
  const soft = () => {
    const n = w.filter((x, i) => !fix[i] && x !== small).length, over = sum() - room;
    if (n && over > 0) w.forEach((x, i) => { if (!fix[i] && x !== small) w[i] = Math.max(least, wide - over / n); });
  };
  const give = items.map((it, i) => ({ i, late: (it.keep || it.w ? 2 : it.over ? 0 : 1) * 1e3 + i })).sort((a, b) => a.late - b.late);
  for (const { i } of [{ i: -1 }, ...give]) {
    if (i >= 0 && !fix[i]) w[i] = small;
    w.forEach((x, n) => { if (!fix[n] && x !== small) w[n] = wide; });
    soft();
    if (sum() <= room + 0.5) break;
  }
  return w;
}

/** What stays free at either side of the sheet. */
export const sheetEdge = (w) => Math.max(22, Math.min(56, w * 0.035));

/**
 * Where everything stands on the sheet: the questions and what needs an answer above the line, the line, the jobs below it.
 * Each stands as near as it can to its own moment on the line.
 * @param o { w, h, line: height, n: how many places the line has, upper: [{ x: 0..1 on the line, h, w: when it has a width of its own, over, keep }], lower: the same, waits: { w, h } or null, k }
 * @returns null when there is too little room for it, else { line, upper, lower, waits }, each { x, y, w, slim, to: where on the line it belongs }
 */
export function laySheet({ w, h, line, n = 7, upper = [], lower = [], waits = null, k = 1 }) {
  const M = sheetEdge(w), gap = 14, thread = 32 * k, W = w - M * 2, small = 54 * k;
  if (w < 880 * k) return null;
  const room = W - (waits ? waits.w + gap * 2 : 0), l0 = M + W / (2 * n), l1 = w - l0, on = (x) => l0 + (l1 - l0) * x;
  const row = (list, width) => {
    const ws = shareRow(list, width, { wide: 256 * k, least: 214 * k, small, gap });
    if (ws.reduce((a, b) => a + b, 0) + gap * Math.max(0, list.length - 1) > width + 1) return null;
    const xs = spreadRow(list.map((o, i) => ({ want: on(o.x), w: ws[i] })), M, M + width, gap), high = Math.max(0, ...list.map((o, i) => (ws[i] === small ? small : o.h)));
    return { high, at: list.map((o, i) => ({ x: xs[i], w: ws[i], h: ws[i] === small ? small : o.h, slim: ws[i] === small, to: on(o.x) })) };
  };
  const up = row(upper, W), low = row(lower, room);
  if (!up || !low) return null;
  const deep = Math.max(low.high, waits?.h || 0), rows = [up.high && up.high + thread, line, deep && deep + thread].filter(Boolean), free = h - rows.reduce((a, b) => a + b, 0);
  if (free < 0) return null;
  const air = Math.min(34 * k, free / (rows.length + 1));
  let y = Math.min((free - air * (rows.length - 1)) * 0.42, 90 * k);
  for (const o of up.at) o.y = y + up.high - o.h;
  if (up.high) y += up.high + thread + air;
  const middle = { x: M, y, w: W, l0, l1 };
  y += line + air + (deep ? thread : 0);
  for (const o of low.at) o.y = y;
  return { line: middle, upper: up.at, lower: low.at, waits: waits && { x: w - M - waits.w, y } };
}
