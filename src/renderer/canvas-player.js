// What stands under the picture of an explanation: the sentence that is spoken, word
// by word, and the buttons to stop, go back and go on. It shows what it is told;
// when the next scene comes is decided elsewhere.
const SIGNS = {
  back: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', play: 'M8.5 5.8v12.4l10-6.2z', pause: 'M9 6v12M15 6v12', again: 'M5 12a7 7 0 1 0 2.4-5.3M5 4.5v4h4',
};
const LEAD = 8; // letters, about half a second: so long an entrance takes
const NS = 'http://www.w3.org/2000/svg';
function sign(name) {
  const svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  svg.append(p);
  svg.setAttribute('viewBox', '0 0 24 24');
  p.setAttribute('d', SIGNS[name]);
  return svg;
}
const make = (tag, set = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), set);
  n.append(...kids);
  return n;
};
function key(name, label, fn, set = {}) {
  const b = make('button', { type: 'button', title: label, className: `key ${name}`, ...set }, sign(name));
  b.setAttribute('aria-label', label);
  b.addEventListener('click', fn);
  return b;
}

export class Player {
  /** @param root an empty element  @param act(name, i) a button was pressed  @param light(ids) shows what is spoken of  @param reach(letter) the words have come so far  @param calm() no motion wanted */
  constructor({ root, act, light, reach = () => {}, calm = () => false }) {
    Object.assign(this, { act, light, reach, calm });
    this.now = null;
    this.said = make('p', { className: 'said' });
    this.said.setAttribute('aria-live', 'off'); // it is spoken already
    this.beads = make('div', { className: 'beads' });
    this.toggle = key('pause', 'Pause', () => this.press());
    this.next = key('next', 'Next', () => act('next'));
    this.deeper = make('button', { type: 'button', className: 'deeper', textContent: 'Go deeper' });
    this.deeper.addEventListener('click', () => act('deeper', this.now?.i));
    this.home = make('button', { type: 'button', className: 'crumb', hidden: true });
    this.home.addEventListener('click', () => act('home'));
    this.count = make('span', { className: 'count' });
    root.replaceChildren(this.said, make('div', { className: 'reel' }, key('back', 'Back', () => act('back')), this.toggle, this.next, this.beads, this.count, this.home, this.deeper));
  }

  press() {
    if (!this.now) return;
    this.act(this.now.over ? 'again' : this.now.playing ? 'pause' : 'play');
  }

  /**
   * @param s { i, n, titles, text, marks: [{ from, to, ids }], ms how long the sentence takes, at how much of it is over, playing, hold: it is about to begin, over, home, live: false for a page of its own }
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
    if (!was || was.n !== s.n || String(was.titles) !== String(s.titles)) {
      this.beads.replaceChildren(...Array.from({ length: s.n }, (_, i) => {
        const b = make('button', { type: 'button', title: `${i + 1}. ${s.titles?.[i] || ''}` }, make('i'));
        b.setAttribute('aria-label', `Step ${i + 1}`);
        b.addEventListener('click', () => this.act('go', i));
        return b;
      }));
    }
    [...this.beads.children].forEach((b, i) => {
      b.className = i < s.i || s.over ? 'been' : i === s.i ? 'now' : '';
      if (i !== s.i) b.firstChild.style.scale = '';
    });
    this.count.textContent = `${s.i + 1} of ${s.n}${s.more ? '…' : ''}`;
    const name = s.over ? 'again' : s.playing ? 'pause' : 'play', label = { again: 'Once more', pause: 'Pause', play: 'Go on' }[name];
    this.toggle.replaceChildren(sign(name));
    this.toggle.className = `key ${name} main`;
    this.toggle.title = label;
    this.toggle.setAttribute('aria-label', label);
    this.next.disabled = s.i >= s.n - 1 && !s.more; // nothing comes after the last one
    this.home.hidden = !s.home;
    if (s.home) this.home.textContent = `Back to ${s.home}`;
    this.deeper.hidden = s.live === false;
    cancelAnimationFrame(this.frame);
    this.tick();
  }

  hide() {
    cancelAnimationFrame(this.frame);
    this.now = null;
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
    if (next && here && this.said.scrollHeight > this.said.clientHeight + 4) this.said.scrollTop = Math.max(0, here.offsetTop - this.said.clientHeight / 2);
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
