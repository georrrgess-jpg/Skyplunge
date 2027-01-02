// The one guide: a small card that goes from part to part of the page that is open and says what each is for. F1, "Show me
// around" at the top right and "guide me" all start it, and "where is …" points at one control with the same card.
// It never presses anything, never reads what stands in a field and never gives labels back to the caller. The words come from
// main/daily/guide.js, so that only known sentences are ever read aloud.
import { ICONS } from '../icons.js';
import { arrive, held, part, shared, vanish } from '../motion.js';

/** Where the parts of a page are that carry no data-guide of their own. */
const PLACES = {
  calendar: { open: '.cal-toolbar', review: '.cal-board' },
  writing: { open: '.wr-hero', review: '.wr-keys' },
  proof: { open: '.pf-hero', review: '.pf-levels' },
  templates: { open: '.tp-new', review: '.tp-list' },
  movies: { open: '.mn-seats, .mn-again', review: '.mn-front, .mn-fan' },
  camera: { open: '.camera-source', review: '.camera-picture, .camera-start' },
  guard: { open: '.sg-box', review: '.sg-result, .sg-packet, .sg-sample' },
  translation: { open: '.tr-into', review: '.tr-windows, .tr-sample' },
  review: { open: '.review-panel', review: '.review-rows, .review-tools' },
  play: { open: '.play-preview', review: '.play-hint, .play-copy' },
  sheets: { open: '.sh-what', review: '.sh-shelf' },
};
/** The parts of the window itself. */
const WINDOW = { page: '#page h1', leaves: '#page .leaves', find: '#seek, #names', style: '#strip .customize', side: '#strip .side-mode', screen: '#strip .screen-mode' };
const synonyms = {
  search: ['find anything'], 'search bar': ['find anything'], shortcuts: ['keyboard shortcuts'], guide: ['show me around'], 'guide me': ['show me around'], help: ['show me around'],
  fullscreen: ['full screen', 'enter full screen', 'exit full screen'], 'full screen': ['fullscreen', 'enter full screen', 'exit full screen'],
  'new deck': ['new', 'new deck of cards'], 'new cards': ['new'], 'next step': ['next'],
  'previous step': ['previous', 'back'], 'show answer': ['reveal', 'reveal answer'], 'reveal answer': ['reveal', 'show answer'],
  example: ['give me an example', 'worked example'], hint: ['show hint', 'give me a hint'],
};

/** @param above (page) => what it lies in: a page of the list, or ''  @param read (key) => reads that step aloud, null stops */
export function wayfinder({ ui, pageOf, above, go, editStyle, current, announce, read }) {
  const { h } = ui;
  let card, ring, timer, observer, watcher, frame, dim, aloud = false;
  let steps = [], index = 0, target, touring = false, words = {}, wordsOf = '';
  const visible = (el) => el?.isConnected && !el.closest('[hidden], [inert], [aria-hidden=true]') && el.checkVisibility({ visibilityProperty: true }) && el.getClientRects().length;
  const first = (selector) => [...document.querySelectorAll(selector)].find(visible);
  const clean = (s) => (s || '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/…$/, '');
  /** What main knows to say about the page that has just opened. */
  function know(name, guide) {
    words = guide || {};
    wordsOf = guide ? name : '';
  }
  /** The parts of this page that can be seen now, in the order they are explained. */
  function parts() {
    const name = current(), here = wordsOf === name ? words : { page: [pageOf(name)?.title || 'Bob', 'Press Ctrl K to find a page or a setting.'] };
    return Object.entries(here).flatMap(([key, [title, text]]) => {
      const node = WINDOW[key] ? first(WINDOW[key]) : first(`#view [data-guide~="${CSS.escape(key)}"]`) || (PLACES[name]?.[key] && [...document.querySelectorAll(PLACES[name][key])].find((el) => visible(el) && el.closest('#view')));
      return node ? [{ key, title, text, node }] : [];
    });
  }
  function close() {
    if (!card) return;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    observer.disconnect();
    watcher.disconnect();
    removeEventListener('scroll', reposition, true);
    removeEventListener('resize', reposition);
    document.removeEventListener('keydown', key, true);
    const held = card.contains(document.activeElement);
    vanish(ring, () => ring.remove(), { y: 0 });
    vanish(card, () => card.remove());
    if (aloud) read(null);
    if (held && visible(target)) focusAt(target);
    card = target = null;
    steps = [];
    announce(false);
  }
  function key(e) {
    if (document.querySelector('dialog[open]')) return;
    const act = e.key === 'Escape' ? 'end' : e.altKey && !e.ctrlKey && !e.metaKey && { ArrowUp: 'back', ArrowDown: 'next', KeyR: 'read', KeyG: 'end', KeyJ: 'go' }[e.code];
    if (!act) return;
    e.stopPropagation();
    e.preventDefault();
    show({ tip: act });
  }
  /** Where it is to be seen. A title is as wide as the page, and what is meant are its words. */
  function around(el) {
    if (!el.matches('h1, h2, h3, header')) return el.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(el);
    const all = [...words.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
    if (!all.length) return el.getBoundingClientRect();
    const left = Math.min(...all.map((r) => r.left)) - 6, top = Math.min(...all.map((r) => r.top)) - 2, right = Math.max(...all.map((r) => r.right)) + 6, bottom = Math.max(...all.map((r) => r.bottom)) + 2;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  function place() {
    if (!card) return;
    if (!visible(target) || document.querySelector('dialog[open]')) return close();
    const b = around(target), cw = card.offsetWidth, ch = card.offsetHeight;
    const clamp = (x, max) => Math.max(10, Math.min(max - 10, x));
    const x = (b.left + b.right - cw) / 2, y = (b.top + b.bottom - ch) / 2;
    const [left, top] = [[x, b.bottom + 16], [x, b.top - ch - 16], [b.right + 16, y], [b.left - cw - 16, y]]
      .map(([x, y]) => [clamp(x, innerWidth - cw), clamp(y, innerHeight - ch)])
      .find(([x, y]) => y >= b.bottom + 10 || y + ch <= b.top - 10 || x >= b.right + 10 || x + cw <= b.left - 10) || [innerWidth - cw - 10, innerHeight - ch - 10];
    Object.assign(card.style, { left: `${left}px`, top: `${Math.max(10, top)}px` });
    Object.assign(ring.style, { left: `${b.left - 4}px`, top: `${b.top - 4}px`, width: `${b.width + 8}px`, height: `${b.height + 8}px` });
    ring.hidden = b.bottom < 0 || b.top > innerHeight;
  }
  function reposition() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  }
  function draw({ still = false } = {}) {
    const { key: at, title, text, node, link } = steps[index];
    if (!visible(node)) return close();
    const had = card.contains(document.activeElement) && document.activeElement.dataset.act, was = card.firstChild && { card: held(card), ring: held(ring) };
    target = node;
    node.scrollIntoView({ block: node.offsetHeight > innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest', behavior: 'instant' });
    const last = index === steps.length - 1, many = steps.length > 1;
    const press = (act, label, tip, kind = '') => {
      const b = ui.button(label, () => (tip === 'link' ? (close(), link()) : show({ tip })), kind);
      b.dataset.act = act;
      return b;
    };
    const sign = (act, label, icon, tip, keys) => h('button', { class: 'icon-btn', type: 'button', 'data-act': act, 'aria-label': label, title: `${label} (${keys.replace('Arrow', '')})`, 'aria-keyshortcuts': keys, onclick: () => show({ tip }) }, ui.icon(...ICONS[icon]));
    card.replaceChildren(
      h('div', { class: 'way-top' }, h('small', {}, many ? `${index + 1} of ${steps.length}` : 'Right here'),
        at && sign('read', 'Read aloud', 'sound', 'read', 'Alt+R'), sign('go', 'Go to it', 'open', 'go', 'Alt+J'),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close the guide', title: 'Close (Esc)', onclick: close }, ui.icon(...ICONS.close))),
      h('div', { role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' }, h('strong', {}, title), h('p', {}, text)),
      many && h('div', { class: 'way-dots', 'aria-hidden': 'true' }, ...steps.map((s, i) => h('i', { class: i === index ? 'on' : i < index ? 'past' : '' }))),
      ui.acts({ quiet: index > 0 && press('back', 'Back', 'back', 'quiet'), other: link && press('open', 'Open it', 'link'), main: press('next', last ? 'Done' : 'Next', 'next', 'main') }));
    ring.classList.toggle('way-focus', dim);
    observer.disconnect();
    observer.observe(card);
    observer.observe(node);
    place();
    if (had) (card.querySelector(`[data-act="${had}"]`) || card.querySelector('[data-act=next]'))?.focus({ preventScroll: true });
    // It comes up once; after that the card goes along from part to part, and the ring is put round the next one.
    if (!was) arrive(card, { y: 8 }), arrive(ring, { y: 0, scale: 1.03 });
    else if (!still) shared(was.card, card), part(was.ring), arrive(ring, { y: 0, scale: 1.03 });
    if (aloud && at && !still) read(at);
    clearTimeout(timer);
    if (!many) timer = setTimeout(() => { if (!card?.contains(document.activeElement)) close(); }, 60000);
  }
  /** The page has changed under it, such as when a plan is ready: the part that is gone gives way to the nearest that is there. */
  function again() {
    if (!card || !touring || document.querySelector('dialog[open]')) return;
    const now = parts(), was = steps[index]?.key, at = now.findIndex((s) => s.key === was);
    if (!now.length) return close();
    const same = at >= 0 && now[at].node === target && now.length === steps.length;
    steps = now;
    index = at >= 0 ? at : Math.min(index, now.length - 1);
    if (!same) draw({ still: at >= 0 });
  }
  /** The keyboard goes to what is being explained. */
  function focusAt(node) {
    const controls = 'button:enabled, input:enabled, select:enabled, textarea:enabled, a[href], summary, [tabindex="0"]';
    const to = node.matches(controls) ? node : [...node.querySelectorAll(controls)].find(visible) || node;
    if (!to.matches(controls) && !to.hasAttribute('tabindex')) to.tabIndex = -1;
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest' });
  }
  function find(label) {
    const names = [label, ...(synonyms[label] || [])].map(clean);
    const nodes = [...document.querySelectorAll('#page button, #strip button, #side button, #page [role=tab], #page label')].filter(visible);
    for (const name of names) {
      const results = nodes.filter((n) => [n.getAttribute('aria-label'), n.textContent, n.getAttribute('title') || n.dataset.tip].some((s) => clean(s) === name));
      if (results.length === 1) return results[0];
    }
  }
  /** Where a page is: its own entry or tab, or else the one that it lies in. */
  function pointAt(name) {
    const item = pageOf(name), own = find(item.title) || (item.leaf && find(item.leaf)), parent = !own && above(name) && pageOf(above(name)), door = parent && find(parent.title);
    return { node: own || door || first(WINDOW.find), title: item.title, link: () => go(name),
      text: own ? `Here it is. Say “Open ${item.title}” to go there.` : door ? `It’s in ${parent.title}.` : `Press Ctrl K and type “${item.title}”.` };
  }
  /** @param tip 'tour', 'locate', 'next', 'back', 'read', 'go', 'focus' (dims what is around it) or 'end'  @param aloud reads each step */
  function show({ tip, control, page, style, aloud: loud }) {
    if (tip === 'end') return close();
    if (document.querySelector('dialog[open]') || current() === 'welcome') return;
    if (card && tip === 'go') return focusAt(target);
    if (card && tip === 'read') {
      aloud = true;
      return steps[index].key && read(steps[index].key);
    }
    if (card && ['focus', 'next', 'back'].includes(tip)) {
      dim = tip === 'focus';
      if (tip === 'next' && index === steps.length - 1) return close();
      if (!dim) index = Math.max(0, index + (tip === 'next' ? 1 : -1));
      return draw();
    }
    if (tip === 'focus' || tip === 'back') return;
    close();
    touring = tip !== 'locate';
    if (touring) steps = parts();
    else if (page && pageOf(page)) steps = [pointAt(page)];
    else if (style) steps = [{ node: first(WINDOW.style) || first(WINDOW.find), title: 'Personalize', text: `Choose ${style} there. You see each change before you keep it.`, link: () => editStyle(style) }];
    else {
      const node = find(control);
      if (!node) return ui.toast(`I can’t see one “${control}” here. Press F1 and I show you around.`);
      steps = [{ node, title: control[0].toUpperCase() + control.slice(1), text: 'I’ve put a ring around it. Say “Help more” to dim the rest.' }];
    }
    steps = steps.filter((s) => visible(s.node));
    if (!steps.length) return ui.toast('Press Ctrl K to find a page or a setting.');
    index = 0;
    dim = false;
    aloud = !!loud;
    card = h('section', { class: 'way-card', 'aria-label': 'Guide' });
    ring = h('div', { class: 'way-ring', 'aria-hidden': 'true' });
    document.body.append(ring, card);
    observer = new ResizeObserver(reposition);
    let soon;
    watcher = new MutationObserver(() => (clearTimeout(soon), (soon = setTimeout(again, 60))));
    watcher.observe(document.getElementById('view'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-guide', 'data-cooking'] });
    addEventListener('scroll', reposition, true);
    addEventListener('resize', reposition);
    document.addEventListener('keydown', key, true);
    announce(true);
    draw();
  }
  return { show, close, know, get open() { return !!card; } };
}
