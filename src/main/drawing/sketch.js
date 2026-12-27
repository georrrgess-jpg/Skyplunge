'use strict';
// The diagram that Bob is drawing: takes its lines as the model writes them, shows
// it growing on the board, and changes one that is already there.
const { header, item, pair, arrows, keyOf } = require('./parse');

const PACE = 130; // between two looks at a growing diagram
const CHARTS = ['bar', 'stacked', 'line', 'area', 'pie', 'donut', 'table', 'progress', 'waterfall'], CHAINS = ['steps', 'cycle', 'timeline', 'pyramid', 'funnel'], WEBS = ['flow', 'net'], TREES = ['tree', 'mind'];
const FAMILIES = [CHARTS, CHAINS, WEBS, TREES];

/** What a line is about: the name before its colon, or the two ends of its arrow. */
function topic(line) {
  const cut = arrows(line);
  if (cut.arrows.length === 1) return `${keyOf(item(cut.parts[0]).label)} > ${keyOf(item(pair(cut.parts[1])[0]).label)}`;
  return cut.arrows.length ? null : keyOf(item(pair(line.replace(/\|/, ':'))[0]).label);
}

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
/** The lines of a diagram in one line, as far as they fit. */
function inBrief(lines, room = 220) {
  const all = lines.map((l) => short(l.trim(), 48));
  let n = 0;
  for (let used = 0; n < all.length && used + all[n].length + 3 <= room; n++) used += all[n].length + 3;
  return `${all.slice(0, n).join(' · ')}${n < all.length ? ` and ${all.length - n} more` : ''}`;
}

class Sketch {
  constructor(board) {
    this.board = board;
    this.count = 0;
    this.took = 0; // milliseconds for the last look
    this.last = null; // { id, head, lines, title } what was drawn last, also after it was put away
    this.draft = null; // what is being written
    this.begun = null; // the id under which it is already on the board
    this.told = new Set(); // what the model has heard about its diagrams during this job, as once is enough
    this.values = {}; // where they have pulled the handles of the last diagram
    board.onLook?.(() => this.redraw());
    board.onValue?.(({ id, name, value, done }) => this.pull(id, name, value, done));
  }

  /** @param head "flow Coffee order", or "edit" with changes to follow */
  begin(head) {
    if (this.draft) this.drop();
    this.begun = this.pending = null;
    this.took = 0;
    this.board.warm?.(); // the window opens while the first lines are being written
    // All in one line: "bar Sales | Q1: 12 | Q2: 15"
    const [first, ...rest] = head.replace(/\\n/g, '\n').split(/\n|\s\|\s/).map((s) => s.trim());
    const change = /^(?:edit|change|update)\b\s*([^]*)$/i.exec(first);
    if (!change) this.values = {};
    this.draft = { head: change ? change[1] : first, edit: !!change, lines: [], id: null };
    rest.filter(Boolean).forEach((l) => this.add(l));
  }

  add(line) {
    const { draft } = this;
    if (!draft) throw new Error('a line starting with | belongs under a diagram command');
    draft.lines.push(line);
    if (draft.edit || draft.timer) return;
    draft.timer = setTimeout(() => {
      draft.timer = null;
      if (this.draft === draft) this.peek();
    }, draft.id || draft.lines.length > 1 ? PACE + Math.min(400, this.took * 3) : 0); // the first thing that can be seen is shown at once
  }

  drop() {
    clearTimeout(this.draft?.timer);
    if (!this.draft?.id) this.begun = null;
    this.draft = null;
  }

  /** The job is over or was interrupted: what the model had written so far stays. */
  settle() {
    this.told.clear();
    if (!this.draft) return;
    try {
      this.finish();
    } catch {}
  }

  /** What is there so far. A half-written diagram may make no sense yet, which is no reason to complain. */
  peek() {
    const from = Date.now();
    try {
      this.put({ head: this.draft.head, lines: this.draft.lines }, true);
    } catch {}
    this.took = Date.now() - from; // a large one is drawn less often, so that Bob has time for everything else
  }

  /** @returns what is wrong with it that the model has not heard yet, as short sentences; throws when nothing can be drawn */
  finish() {
    const { draft } = this;
    if (!draft) return [];
    this.drop();
    const next = draft.edit ? this.changed(draft) : { head: draft.head, lines: draft.lines };
    if (!next.lines.length) throw new Error('the lines of the diagram are missing; write each on a line of its own starting with "| "');
    const known = (draft.edit && this.last.problems) || [];
    return this.put(next, false).filter((p) => !known.includes(p) && !this.told.has(p) && this.told.add(p));
  }

  /** The same diagram moves into its new shape; another one replaces it. */
  idFor({ head, lines }) {
    const now = this.board.current?.(), { last } = this;
    if (!last || now?.id !== last.id) return `diagram${++this.count}`;
    const same = lines.filter((l) => last.lines.includes(l)).length;
    return keyOf(header(head).title) === keyOf(last.title) || same >= Math.min(lines.length, last.lines.length) * 0.4 ? last.id : `diagram${++this.count}`;
  }

  picture() {
    const now = this.board.current?.();
    if (now?.kind !== 'picture' || !now.image) return this.last?.picture;
    // The size is in the first bytes of a PNG.
    const png = now.image.startsWith('data:image/png;base64,') && Buffer.from(now.image.slice(22, 62), 'base64');
    return { href: now.image, w: png ? png.readUInt32BE(16) : 1024, h: png ? png.readUInt32BE(20) : 1024 };
  }

  put({ head, lines }, growing, live = false) {
    // Installing the board and parsing the command don't need the rendering engines.
    const { render } = require('./index');
    const picture = this.screenshot && /^(?:shot|screen)/i.test(head) ? this.screenshot : this.picture();
    const id = (growing && this.draft?.id) || this.pending || this.idFor({ head, lines });
    if (id !== this.last?.id) this.values = {};
    const { values } = this, way = this.way?.id === id ? this.way.right : undefined;
    const paint = (more) => render(head, lines, { dark: this.board.isDark?.(), accent: this.board.accent?.(), picture, growing, way, values, ...more });
    const made = paint();
    this.way = { id, right: made.way };
    this.pending = growing ? id : null;
    // Closed while it was being drawn, it stays away. "Show the diagram again" brings it back.
    const closed = this.begun === id && this.board.current?.()?.id !== id;
    this.begun = growing ? id : null;
    if (growing) this.draft.id = id;
    if (!closed) this.board.show({ id, kind: 'diagram', title: made.title || lines[0]?.slice(0, 40) || 'Diagram', source: `diagram ${head}\n${lines.map((l) => `| ${l}`).join('\n')}`, svg: made.svg, scene: made.scene, live, pages: (look) => [paint(look)], growing });
    const problems = [...new Set(made.problems)].slice(0, 4);
    if (!growing) this.last = { id, head, lines, title: made.title, kind: made.kind, picture: made.kind === 'parts' || made.kind === 'shot' ? picture : null, problems };
    return problems;
  }

  /** They drag a handle of a diagram, or say where it should be. */
  pull(id, name, value, done) {
    if (this.draft || !this.last || id !== this.last.id || this.board.current?.()?.id !== id || done) return;
    this.values = { ...this.values, [name]: value };
    this.pending = id;
    this.put(this.last, false, true);
  }

  /** Paper or colour have changed. */
  redraw() {
    if (this.draft || !this.last || this.board.current?.()?.id !== this.last.id) return;
    this.pending = this.last.id;
    this.put(this.last, false);
  }

  /** Takes the last diagram and changes it: "+ line", "- words", "old => new", and another kind or title in the head. */
  changed({ head, lines: changes }) {
    if (!this.last) throw new Error('there is no diagram to change yet; draw it with "diagram KIND TITLE" first');
    let lines = [...this.last.lines], title = this.last.head;
    const lost = [];
    for (const c of changes) {
      const m = /^\s*([+-])\s+([^]*)$/.exec(c), swap = !m && /^\s*(.+?)\s*=>\s*(.*)$/.exec(c);
      if (m?.[1] === '-') {
        const word = m[2].toLowerCase().trim(), exact = lines.filter((l) => topic(l) === keyOf(m[2]));
        const gone = exact.length ? exact : lines.filter((l) => l.toLowerCase().includes(word));
        if (!gone.length) lost.push(m[2]);
        lines = lines.filter((l) => !gone.includes(l));
      } else if (swap) {
        const was = swap[1].toLowerCase(), put = (s) => {
          let out = '', from = 0;
          for (let i; (i = s.toLowerCase().indexOf(was, from)) >= 0; from = i + was.length) out += s.slice(from, i) + swap[2];
          return out + s.slice(from);
        };
        const next = lines.map(put), newer = put(title);
        if (newer === title && next.every((l, i) => l === lines[i])) lost.push(swap[1]);
        (lines = next), (title = newer);
      } else {
        // A line about something that is there already replaces it.
        const text = m ? m[2] : c, about = topic(text), at = about ? lines.findIndex((l) => topic(l) === about) : -1;
        if (at >= 0) lines[at] = text;
        else lines.push(text);
      }
    }
    if (head.trim()) {
      const now = header(title), want = header(head);
      title = `${want.kind ? want.given : now.given || now.kind || ''}${want.color || now.color ? ` +${want.color || now.color}` : ''}${(want.right ?? now.right) === undefined ? '' : (want.right ?? now.right) ? ' +right' : ' +down'} ${want.title || now.title}`.trim();
    }
    if (lost.length) throw new Error(`"${short(lost[0], 40)}" is not in the diagram; its lines are: ${inBrief(this.last.lines)}`);
    this.pending = this.board.current?.()?.id === this.last.id ? this.last.id : null;
    return { head: title, lines };
  }

  /** The same facts as another kind, when they fit. @returns whether it was done, or what the user should know about it */
  turnInto(kind) {
    const { last } = this;
    const plain = { hbar: 'bar', column: 'bar' }[kind] || kind;
    if (!last || (last.kind === kind && plain === kind) || !FAMILIES.some((f) => f.includes(plain) && f.includes(last.kind))) return false;
    this.begin(`edit ${kind}`);
    this.finish();
    const [, only] = /^a pie shows only [^“]*“(.+)”$/.exec(this.last.problems?.find((p) => /^a pie shows only/.test(p))) || [];
    return only ? `A pie shows one set of numbers, so this is ${only}.` : this.last.problems?.some((p) => /^a pie shows only/.test(p)) ? 'A pie shows one set of numbers, so this is the first one.' : true;
  }

  /** Brings back what was put away. */
  again() {
    if (!this.last) return false;
    this.pending = this.last.id;
    this.put(this.last, false);
    return true;
  }

  /** Down or across. */
  turn() {
    const { last } = this;
    if (!last || !['flow', 'net', 'tree', 'bar'].includes(last.kind)) return false;
    this.begin(`edit +${(header(last.head).right ?? this.way?.right) ? 'down' : 'right'}`);
    this.finish();
    return true;
  }
}

module.exports = { Sketch, FAMILIES };
