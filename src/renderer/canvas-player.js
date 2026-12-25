// What stands under the picture of an explanation: the sentence that is spoken, word by word, the new words with their
// meanings, where one is, and the buttons to stop, go back, go on and want more. It shows what it is told; when the next
// scene comes is decided elsewhere. What comes at the end is in canvas-finale.js.
import { Finale } from './canvas-finale.js';

const SIGNS = {
  back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', play: 'M8.5 5.8v12.4l10-6.2z', pause: 'M9 6v12M15 6v12', again: 'M5 12a7 7 0 1 0 2.4-5.3M5 4.5v4h4',
  down: 'M7 14.5l5-5 5 5', check: 'M5.5 12.5l4.3 4.3L18.5 8', close: 'M7 7l10 10M17 7L7 17',
  deeper: 'M12 4.5v13M6.5 12l5.500 5.500 5.500-5.500M6 20.500h12', simpler: 'M5 7.500h14M7.500 12h9M10 16.500h4', example: 'M7 4.500h10v15l-5-3.500-5 3.500z', ask: 'M9.300 9.300a2.800 2.800 0 1 1 4.200 2.500c-.9.6-1.500 1.200-1.500 2.300M12 17.500v.1M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17z',
  cards: 'M8.500 8h9A1.500 1.500 0 0 1 19 9.500v8a1.500 1.500 0 0 1-1.500 1.500h-9A1.500 1.500 0 0 1 7 17.500v-8A1.500 1.500 0 0 1 8.500 8zM5 15V6.500A1.500 1.500 0 0 1 6.500 5H15', guide: 'M12 7.200C10.200 5.900 7.800 5.400 4.500 5.500v12.200c3.300-.1 5.700.4 7.500 1.700 1.800-1.300 4.200-1.800 7.500-1.700V5.500c-3.300-.1-5.700.4-7.500 1.700zM12 7.200v12.200', practise: 'M15.500 5.500l3 3L9 18l-4 1 1-4zM13 8l3 3',
};
const LEAD = 8; // letters, about half a second: so long an entrance takes
const NS = 'http://www.w3.org/2000/svg';
function sign(name) {
  const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.append(p);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', SIGNS[name]);
  return svg;
}
const make = (tag, set = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...kids);
  return n;
};
/** A button with a sign, with words, or with both. */
function button(className, fn, { name = '', words = '', label = '' } = {}) {
  const b = make('button', { type: 'button', className, ...(label ? { title: label } : {}) }, ...(name ? [sign(name)] : []), ...(words ? [make('span', { textContent: words })] : []));
  if (label) b.setAttribute('aria-label', label);
  b.addEventListener('click', fn);
  return b;
}
const key = (name, label, fn) => button(`key ${name}`, fn, { name, label });

const MORE = [['deeper', 'Go deeper', 'D'], ['simpler', 'Simpler', 'S'], ['example', 'Example', 'E'], ['ask', 'Ask about this', 'Q']];
const REST = [['another', 'Another way'], ['analogy', 'Compare it with something'], ['why', 'Why is it so?'], ['steps', 'Step by step']];

export class Player {
  /** @param root an empty element  @param act(name, i) a button was pressed  @param light(ids) shows what is spoken of  @param reach(letter) the words have come so far  @param calm() no motion wanted */
  constructor({ root, act, light, reach = () => {}, calm = () => false }) {
    Object.assign(this, { root, act, light, reach, calm });
    this.now = null;
    this.said = make('p', { className: 'said' });
    this.said.setAttribute('aria-live', 'off'); // it is spoken already
    this.terms = make('dl', { className: 'terms', hidden: true });
    this.told = make('div', { className: 'told' }, this.said, this.terms);
    this.path = make('nav', { className: 'path', hidden: true });
    this.path.setAttribute('aria-label', 'Where you are');
    this.beads = make('div', { className: 'beads' });
    this.toggle = key('pause', 'Pause', () => this.press());
    this.next = key('next', 'Next', () => act('next'));
    this.where = button('where', () => this.open(this.chapters), { words: ' ', name: 'down' });
    this.where.setAttribute('aria-haspopup', 'true');
    this.pace = button('pace', () => act('speed'), { words: '1×' });
    this.chips = make('div', { className: 'chips' }, ...MORE.map(([name, words, k]) => {
      const b = button(`chip ${name}`, () => this.want(name), { name, words });
      b.title = `${words} (${k})`;
      return b;
    }));
    this.others = button('chip others', () => this.open(this.rest), { words: 'More', name: 'down' });
    this.others.setAttribute('aria-haspopup', 'true');
    this.chips.append(this.others);
    this.chapters = make('div', { className: 'sheet chapters rim', hidden: true });
    this.rest = make('div', { className: 'sheet rest rim', hidden: true }, ...[...MORE, ...REST].map(([name, words]) => button(name, () => this.want(name), { words })));
    this.end = make('div', { className: 'finale', hidden: true });
    this.reel = make('div', { className: 'reel' }, key('back', 'Back', () => act('back')), this.toggle, this.next, this.beads, this.where, this.pace, this.chips);
    root.replaceChildren(this.path, this.told, this.end, this.reel, this.chapters, this.rest);
    if (globalThis.ResizeObserver) new ResizeObserver(() => this.settle()).observe(root);
    root.addEventListener('focusout', (e) => e.relatedTarget && !e.relatedTarget.closest('.sheet') && this.open(null));
  }

  press() {
    if (!this.now) return;
    this.act(this.now.over ? 'again' : this.now.playing ? 'pause' : 'play');
  }
  /** At the end it is about all of it, else about the scene that is on. */
  want(name) {
    this.open(null);
    if (this.now) this.act(name, this.now.over ? undefined : this.now.i);
  }

  /** One of the lists over the buttons, or none. */
  open(sheet) {
    for (const s of [this.chapters, this.rest]) {
      const on = s === sheet && s.hidden;
      s.hidden = !on;
      const from = s === this.chapters ? this.where : this.others;
      from.setAttribute('aria-expanded', String(on));
      if (on && this.reel.clientWidth) s.style.right = `${Math.max(14, Math.min(this.reel.clientWidth - s.offsetWidth, this.reel.offsetLeft + this.reel.clientWidth - from.offsetLeft - from.offsetWidth))}px`;
      if (on) (s.querySelector('[aria-current]') || [...s.children].find((b) => b.offsetHeight))?.focus({ preventScroll: true });
    }
  }

  /** What has no room goes into the list, one after the other. Measured, as words can be of any size. */
  settle() {
    const { reel } = this;
    if (!reel.isConnected || !reel.clientWidth) return;
    for (const cls of ['reel', 'reel some', 'reel some few', 'reel some few least']) {
      reel.className = cls;
      if (reel.scrollWidth <= reel.clientWidth + 1) break;
    }
    this.terms.style.maxHeight = '';
  }

  /**
   * @param s { i, n, titles, text, marks: [{ from, to, ids }], ms how long the sentence takes, at how much of it is over, playing, hold: it is about to begin, over,
   *   terms: [{ of, text }], path: [titles above this one], speed, end: see canvas-finale.js, live: false for a page of its own }
   */
  show(s) {
    const was = this.now;
    this.now = s;
    this.from = performance.now() - (s.at || 0);
    if (!was || was.text !== s.text || was.i !== s.i) {
      let at = 0;
      this.words = s.text.split(/(\s+)/).map((w) => {
        const span = make('span', { textContent: w });
        span.at = at;
        at += w.length;
        return span;
      });
      this.said.replaceChildren(...this.words);
      this.said.scrollTop = 0;
    }
    if (String(was?.terms?.map((t) => t.of)) !== String(s.terms?.map((t) => t.of)) || !was) {
      this.terms.hidden = !s.terms?.length;
      this.terms.replaceChildren(...(s.terms || []).map((t) => make('div', {}, make('dt', { textContent: t.of }), make('dd', { textContent: t.text }))));
    }
    if (!was || was.n !== s.n || String(was.titles) !== String(s.titles)) this.list(s);
    [...this.beads.children].forEach((b, i) => {
      b.className = i < s.i || s.over ? 'been' : i === s.i ? 'now' : '';
      if (i !== s.i) b.firstChild.style.scale = '';
    });
    [...this.chapters.children].forEach((b, i) => {
      b.className = i < s.i || s.over ? 'been' : i === s.i ? 'now' : '';
      if (i === s.i && !s.over) b.setAttribute('aria-current', 'step');
      else b.removeAttribute?.('aria-current');
    });
    const title = s.titles?.[s.i] || '';
    this.where.children[1].textContent = s.over ? 'All steps' : `${s.i + 1} of ${s.n}${s.more ? '…' : ''}`;
    this.where.title = s.over ? 'All steps' : `Step ${s.i + 1} of ${s.n}${title ? `: ${title}` : ''}`;
    this.where.setAttribute('aria-label', `${this.where.title}. Show all steps`);
    const name = s.over ? 'again' : s.playing ? 'pause' : 'play', label = { again: 'Once more', pause: 'Pause', play: 'Go on' }[name];
    if (this.toggle.name !== name) {
      this.toggle.name = name;
      this.toggle.replaceChildren(sign(name));
      this.toggle.className = `key ${name} main`;
      this.toggle.title = label;
      this.toggle.setAttribute('aria-label', label);
    }
    this.next.disabled = s.i >= s.n - 1 && !s.more && (s.live === false || !!s.end); // after the last one comes the end
    this.trail(s.path || [], s.title);
    this.pace.children[0].textContent = `${String(s.speed || 1)}×`;
    this.pace.className = `pace${(s.speed || 1) === 1 ? '' : ' on'}`;
    this.pace.title = 'How fast it is told (+ and -)';
    this.pace.setAttribute('aria-label', `Speed: ${s.speed || 1}. Change it`);
    this.chips.hidden = this.pace.hidden = s.live === false;
    // The ending, over the place of the words.
    const over = !!s.end;
    if (over) (this.finale ||= new Finale({ root: this.end, make, sign, button, act: this.act })).show(s.end);
    if (this.end.hidden === over) {
      this.end.hidden = !over;
      this.told.hidden = over;
      this.open(null);
    }
    this.settle();
    cancelAnimationFrame(this.frame);
    this.here = null;
    this.tick();
  }

  /** The scenes, as beads to press and as chapters to read. */
  list(s) {
    this.beads.replaceChildren(...Array.from({ length: s.n }, (_, i) => {
      const b = make('button', { type: 'button', title: `${i + 1}. ${s.titles?.[i] || ''}`, tabIndex: -1 }, make('i'));
      b.setAttribute('aria-label', `Step ${i + 1}`);
      b.addEventListener('click', () => this.act('go', i));
      return b;
    }));
    this.chapters.replaceChildren(...Array.from({ length: s.n }, (_, i) => {
      const b = make('button', { type: 'button' }, make('b', { textContent: String(i + 1) }), make('span', { textContent: s.titles?.[i] || `Step ${i + 1}` }));
      b.addEventListener('click', () => (this.open(null), this.act('go', i)));
      return b;
    }));
  }

  /** "Heart › Valves": each one above is a way back. */
  trail(path, title = '') {
    const said = [...path, title].join('\n');
    if (this.path.said === said) return;
    this.path.said = said;
    this.path.hidden = !path.length;
    this.path.replaceChildren(...path.flatMap((t, i) => {
      const b = button('crumb', () => this.act('home', i), { words: t, label: `Back to ${t}`, ...(i ? {} : { name: 'back' }) });
      return i ? [make('i', { textContent: '›' }), b] : [b];
    }), ...(path.length ? [make('i', { textContent: '›' }), make('em', { textContent: title })] : []));
  }

  /** @returns whether the key was one of these */
  keys(e) {
    const s = this.now;
    if (!s || e.ctrlKey || e.metaKey || e.altKey || e.target?.matches?.('input, textarea')) return false;
    const on = e.target?.closest?.('button'), k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (on && (k === ' ' || k === 'Enter')) return false;
    const sheet = [this.chapters, this.rest].find((x) => !x.hidden);
    if (sheet && ['ArrowDown', 'ArrowUp', 'Escape'].includes(k)) {
      const all = [...sheet.children].filter((b) => b.offsetHeight);
      if (k === 'Escape') this.open(null), (sheet === this.chapters ? this.where : this.others).focus();
      else all[(all.indexOf(document.activeElement) + (k === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
      return true;
    }
    if (s.end && this.finale?.keys(k)) return true;
    const does = { ' ': () => this.press(), ArrowRight: () => this.act('next'), ArrowLeft: () => this.act('back'), Home: () => this.act('start') };
    if (s.live !== false) Object.assign(does, { '+': () => this.act('faster'), '=': () => this.act('faster'), '-': () => this.act('slower') }, Object.fromEntries(MORE.map(([name, , letter]) => [letter.toLowerCase(), () => this.want(name)])));
    does[k]?.();
    return !!does[k];
  }

  hide() {
    cancelAnimationFrame(this.frame);
    this.now = null;
    this.open(null);
    this.end.hidden = true;
    this.told.hidden = false;
    this.light([]);
  }

  tick() {
    const s = this.now;
    if (!s) return;
    const at = s.playing && !s.hold ? performance.now() - this.from : s.at || 0, k = s.over ? 1 : Math.max(0, Math.min(1, at / Math.max(1, s.ms))), letter = k * s.text.length;
    const here = this.words.findLast((w) => letter > w.at);
    // The line that is spoken stays in sight. It is looked at once for each word, not in every frame.
    const next = here !== this.here;
    if (next) for (const w of this.words) w.className = letter > w.at ? 'heard' : '';
    this.here = here;
    if (next && here && this.said.scrollHeight > this.said.clientHeight + 4) {
      const line = parseFloat(getComputedStyle(this.said).lineHeight) || 26; // whole lines, the spoken one in the middle
      this.said.scrollTop = Math.max(0, (Math.round(here.offsetTop / line) - 1) * line);
    }
    const bead = this.beads.children[s.i]?.firstChild;
    if (bead) bead.style.scale = `${s.over ? 1 : k} 1`;
    // What is still to come has its entrance as its name is spoken. Who stops or goes on by hand sees all of it.
    this.reach(s.playing && k < 1 ? (s.hold ? 0 : letter + LEAD) : Infinity);
    // A part lights up a little before its name is heard, and stays so until the next one. While it
    // is stopped they look for themselves, or pull a handle: then nothing is faint.
    const about = !s.playing || k <= 0 || k >= 1 ? null : s.marks?.findLast((m) => letter + 5 >= m.from);
    this.light(about && letter < about.to + 46 ? about.ids : []);
    if (s.playing && !s.hold && k < 1) this.frame = requestAnimationFrame(() => this.tick());
  }
}
