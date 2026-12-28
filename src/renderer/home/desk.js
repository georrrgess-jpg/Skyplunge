// What Documents and its tools share, so that all of them have the same head, the same steps, the same line that says
// what is going on, and the same sheet of paper to read on. Built from the parts of kit.js; the styles are in desk.css.
import { ICONS } from '../icons.js';

const styled = (href) => (document.querySelector(`link[href="${href}"]`) ? null : new Promise((done) => {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
  link.setAttribute('href', href);
  document.head.append(link);
}));
await styled('home/desk.css');

/** The tools behind Documents, as they are called everywhere. */
export const TOOLS = {
  changes: { sign: ICONS.changes, title: 'Compare two versions', text: 'Every change between two files, with one sentence on what matters.' },
  manuscript: { sign: ICONS.manuscript, title: 'Review a long text', text: 'Mistakes, repetitions and places that disagree, in anything from ten pages up.' },
  comments: { sign: ICONS.comments, title: 'Work through comments', text: 'Every comment in a document with its sentence, before and after. You say yes, or not.' },
  doctor: { sign: ICONS.doctor, title: 'Check a spreadsheet', text: 'Slips in formulas, sums and entries, largest first. I repair a copy, never your file.' },
  evidence: { sign: ICONS.evidence, title: 'Table from files', text: 'Dates, names and totals out of many files in one table.' },
  pdf: { sign: ICONS.pdf, title: 'Work on a PDF', text: 'Sign it, black something out, fill it in, change a word or put its pages in order.' },
  paperwork: { sign: ICONS.paperwork, title: 'Fill in a form', text: 'What I know about you goes into the boxes. You look at every answer.' },
};
export const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const short = (s, n = 60) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
/** "about 40 seconds", "about 3 minutes" */
export const lasting = (s) => (s < 50 ? `about ${Math.max(10, Math.round(s / 10) * 10)} seconds` : `about ${plural(Math.max(1, Math.round(s / 60)), 'minute')}`);
export const price = (usd) => (usd < 0.01 ? 'less than 1 cent' : usd < 1 ? `about ${plural(Math.max(1, Math.round(usd * 100)), 'cent')}` : `about $${usd.toFixed(2)}`);

/**
 * The frame of a page: head, steps, a line for what is going on, and what the page shows.
 * @param steps the names of its three steps
 * @returns { show, work, say, busy }
 */
export function desk(el, ui, { title, text, steps, stop }) {
  const { h, icon, button } = ui, body = h('div', { class: 'dk-body' }), words = h('span', {});
  const halt = button('Stop', () => stop?.(), 'quiet'), line = h('div', { class: 'dk-line', role: 'status', hidden: true }), top = h('div', {});
  let going = false;
  el.classList.add('dk');
  el.append(top, line, body);
  const at = { get busy() { return going; }, body };
  /** One line under the head. @param tone 'good', 'bad' or nothing while something is going on */
  at.say = (said = '', tone = '') => {
    line.hidden = !said;
    line.className = `dk-line ${tone}`.trim();
    words.textContent = said;
    halt.hidden = !!tone || !stop;
    line.replaceChildren(tone ? icon(...ICONS[tone === 'good' ? 'check' : 'warn']) : h('i', { class: 'dk-turn', 'aria-hidden': 'true' }), words, halt);
    if (tone === 'bad') line.scrollIntoView({ block: 'nearest' });
  };
  /** Something that takes a while. The page waits, and Stop is beside it. @returns what came of it, or undefined when it went wrong, which is said */
  at.work = async (label, fn) => {
    if (going) return undefined;
    going = true;
    body.inert = true;
    const shown = setTimeout(() => going && words.textContent !== label && at.say(label), 160); // what is there at once needs no line
    at.say('');
    try {
      const got = await fn();
      clearTimeout(shown);
      if (line.className === 'dk-line') at.say('');
      return got;
    } catch (e) {
      clearTimeout(shown);
      at.say(e.message || 'That didn’t work. Try it again.', /^Stopped/.test(e.message) ? 'good' : 'bad');
      return undefined;
    } finally {
      going = false;
      body.inert = false;
    }
  };
  /** How far something has come, in the same line. */
  at.tell = (said) => going && at.say(said);
  /** Draws the page. @param now { at: which step, title, text, act } */
  at.show = (now = {}, ...parts) => {
    top.replaceChildren(ui.head(now.title || title, now.text ?? text, now.act), steps && now.at ? ui.steps(steps, { at: now.at, across: true }) : '');
    at.say('');
    body.replaceChildren(...parts.flat(2).filter(Boolean));
    if (!el.isConnected) return;
    el.querySelector('h1')?.focus({ preventScroll: true });
    el.closest('#page')?.scrollTo({ top: 0 });
  };
  return at;
}

/** Files dropped on the page of one tool go through the door of Documents, which looks at their paths. @returns a drop area of the kit */
export function door(ui, tool, { ask, done, ...more }) {
  return ui.drop({ ...more, async take(files) {
    const paths = globalThis.bobApi?.paths?.(files) || [];
    if (!paths.length) throw Error('I can’t see where that file is. Save it on this PC first, then drop it here.');
    await ask('documents', 'take', { tool, files: paths });
    done();
  } });
}

/** A sheet of paper to read on, as kit's reader() has it, for pages that draw the lines themselves.
 *  @returns the reader, with .room (what scrolls), .head(title, text, acts) and .put(…lines) */
export function paper(ui, { title, text, acts = [], label = title, wide = false }) {
  const { h } = ui, bar = h('header', {}), leaf = h('div', { class: wide ? 'k-leaf dk-pages' : 'k-leaf' }), room = h('div', { class: 'k-desk', tabindex: '0', role: 'region', 'aria-label': label }, leaf);
  const el = h('section', { class: 'k-reader dk-reader' }, bar, room);
  el.room = room;
  el.leaf = leaf;
  el.head = (name, more, keys = []) => bar.replaceChildren(h('div', { class: 'grow' }, h('b', {}, name), more && h('small', {}, more)), keys.length ? h('div', { class: 'acts' }, ...keys) : '');
  el.put = (...lines) => leaf.replaceChildren(...lines.flat().filter(Boolean));
  /** Brings a line into the upper third, and the paper itself into the window. @param all false leaves the page where it is */
  el.see = (at, all = true) => {
    const a = at.getBoundingClientRect(), b = room.getBoundingClientRect();
    if (a.top < b.top + 8 || a.bottom > b.bottom - 8) room.scrollTop += a.top - b.top - room.clientHeight * 0.3;
    if (all && (b.bottom > innerHeight || b.top < 0)) el.scrollIntoView({ block: 'nearest' });
  };
  el.head(title, text, acts);
  /** Two pages side by side, or one. */
  el.wide = (on) => leaf.classList.toggle('dk-pages', on);
  return el;
}

/** Words in a text that can be pressed. They are no buttons, since a button does not break at the end of a line. */
export function mark(ui, kind, text, label, press) {
  const el = ui.h('span', { class: `dk-mark ${kind}`, role: 'button', tabindex: '-1', 'aria-label': label, title: label }, text);
  el.addEventListener('click', (e) => (e.stopPropagation(), press(el)));
  el.addEventListener('keydown', (e) => ['Enter', ' '].includes(e.key) && (e.preventDefault(), press(el)));
  return el;
}
/** One stop of the Tab key for all marks of a text; the arrow keys go from one to the next. */
export function roam(room, sel = '.dk-mark') {
  const all = () => [...room.querySelectorAll(sel)];
  const put = (el) => { for (const m of all()) m.tabIndex = m === el ? 0 : -1; };
  const list = all();
  if (list.length && !list.some((m) => m.tabIndex === 0)) list[0].tabIndex = 0;
  if (room.dataset.roams) return;
  room.dataset.roams = 'yes';
  room.addEventListener('focusin', (e) => e.target.matches(sel) && put(e.target));
  room.addEventListener('keydown', (e) => {
    const have = all(), i = have.indexOf(e.target), to = have[i + ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key] || NaN)];
    if (i < 0 || !to) return;
    e.preventDefault();
    to.focus();
  });
}

let open = null;
/** A small card at a place in the text, with what there is to decide about it. A press elsewhere or Escape puts it away.
 *  @returns close() */
export function bubble(ui, at, label, ...inside) {
  open?.();
  const { h } = ui, box = h('div', { class: 'dk-bubble', popover: 'auto', role: 'dialog', 'aria-label': label }, ...inside.flat().filter(Boolean));
  let done = false;
  const close = (back = true) => {
    if (done) return;
    done = true;
    if (open === close) open = null;
    at.classList.remove('dk-here');
    const held = box.contains(document.activeElement);
    box.hidePopover?.();
    box.remove();
    if (back && held && at.isConnected) at.focus({ preventScroll: true });
  };
  open = close;
  at.classList.add('dk-here');
  document.body.append(box);
  box.showPopover?.();
  const place = () => {
    // A mark over several lines has several boxes; the card stands under the last one that can be seen.
    const rects = [...at.getClientRects()], r = rects.findLast((x) => x.bottom > 0 && x.bottom < innerHeight) || at.getBoundingClientRect(), s = box.getBoundingClientRect();
    const under = r.bottom + 8 + s.height < innerHeight - 8;
    Object.assign(box.style, { left: `${Math.max(8, Math.min(innerWidth - s.width - 8, r.left))}px`, top: `${Math.max(8, under ? r.bottom + 8 : r.top - s.height - 8)}px` });
  };
  place();
  box.addEventListener('toggle', (e) => e.newState === 'closed' && close());
  box.addEventListener('keydown', (e) => e.key === 'Escape' && (e.preventDefault(), e.stopPropagation(), close()));
  (box.querySelector('[autofocus]') || box.querySelector('button, input'))?.focus({ preventScroll: true });
  return close;
}
export const shut = () => open?.(false);

const words = (s) => s.match(/\s+|[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*|[^\s]/gu) || [];
/** What was changed in a passage, word by word. @returns [{ text, was: 'old' | 'new' | '' }] */
export function differ(a, b) {
  const x = words(a), y = words(b), out = [];
  const put = (text, was) => { const last = out.at(-1); last && last.was === was ? (last.text += text) : text && out.push({ text, was }); };
  let from = 0, endA = x.length, endB = y.length;
  while (from < endA && from < endB && x[from] === y[from]) from++;
  while (endA > from && endB > from && x[endA - 1] === y[endB - 1]) endA--, endB--;
  put(x.slice(0, from).join(''), '');
  const m = x.slice(from, endA), n = y.slice(from, endB);
  if (m.length * n.length > 400000) put(m.join(''), 'old'), put(n.join(''), 'new'); // two different texts, not one that was changed
  else {
    const w = n.length + 1, len = new Uint16Array((m.length + 1) * w);
    for (let i = m.length - 1; i >= 0; i--) for (let j = n.length - 1; j >= 0; j--) len[i * w + j] = m[i] === n[j] ? len[(i + 1) * w + j + 1] + 1 : Math.max(len[(i + 1) * w + j], len[i * w + j + 1]);
    let i = 0, j = 0, old = '', fresh = '';
    const flush = () => { put(old, 'old'); put(fresh, 'new'); old = fresh = ''; };
    while (i < m.length || j < n.length) {
      if (i < m.length && j < n.length && m[i] === n[j]) {
        // A lone space between two changed words belongs to both: "the red car" for "the blue bike" is one change and not three.
        if (!m[i].trim() && (old || fresh) && i + 1 < m.length && j + 1 < n.length && m[i + 1] !== n[j + 1]) (old += m[i]), (fresh += n[j]);
        else flush(), put(m[i], '');
        i++, j++;
      } else if (j >= n.length || (i < m.length && len[(i + 1) * w + j] >= len[i * w + j + 1])) old += m[i++];
      else fresh += n[j++];
    }
    flush();
  }
  put(x.slice(endA).join(''), '');
  return out.filter((p) => p.text);
}
