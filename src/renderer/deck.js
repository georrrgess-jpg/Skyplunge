// What hangs from the bar while he does several things: each question that is asked meanwhile, and each job beside the
// large one, is a small Bob of its own colour on a fine thread. He is seen thinking, looking or searching, and when he is
// done his glass opens into a card with the answer. A job that is over opens none: it goes up into the bar and lies in the Workshop. Cards lie on one another like cards in a hand, the newest in front;
// a pointer on them, or the keyboard in them, lays them side by side. Once read, a card folds itself into a small counter,
// from which it can be fetched back. All of it moves on real springs, which take on a new goal with the speed they have,
// and all of it is drawn by one loop that ends as soon as everything stands still. Nothing at all runs without threads.
import { calm, ease, lasts, onEase } from './ease.js';
import { say } from './live.js';
import { SIZE, Spring, hueOf, isOver, layStrip, lineOf, mainOf, needsYou, priceOf, readMs, took, wordsOf } from './deck-logic.js';
import { el, inkOf, key, keys, little, put, sign, unread } from './deck-kit.js';
import { renew, swapText, vanish } from './motion.js';

const COUNTER_MS = 60e3; // so long the counter stays under a bar that rests
const LONG_AGO = 20e3; // what was over before this window heard of it does not come up as news
const HAPPY_MS = 420; // he is seen smiling before his glass opens
const LEAVE_MS = 380, REACH_MS = 90; // a pointer that only slips past opens and closes nothing
const K = () => ease().text * (ease().typeface === 'easy' ? 1.06 : 1);

/** @param host { words() what the drawer of the bar shows, hide() takes it away } */
export function strip(host) {
  const all = new Map(), led = new Set(); // id -> what hangs or lies there; and those that were the large job on the bar
  let root = null, lines, chip, chipSum, list = [], asks = {}, main = null;
  let seat = { w: 320, y: 60, busy: false, tucked: false, near: false, job: '' }, held = null; // where the bar ends, and where it ended when the pointer came to the cards
  let over = false, spread = false, looked = '', loop = 0, last = 0, laid = '', told = '', foldedAt = 0, count = 0;
  let clock = null, spreadLater = null, calmly = false, covered = false;
  const top = new Spring(60, { stiff: 210, damp: 0.92 });

  // --- the page -------------------------------------------------------------------------------------
  function begin() {
    if (root) return;
    root = el('section', { id: 'deck', class: 'deck', 'aria-label': 'What I’m doing meanwhile' });
    lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    lines.setAttribute('class', 'dk-lines');
    lines.setAttribute('aria-hidden', 'true');
    chipSum = el('b', {}, '0');
    chip = el('button', { class: 'dk-chip', type: 'button', onclick: fetchBack }, el('i', { class: 'dk-pile', 'aria-hidden': 'true' }), chipSum);
    chip.motion = { x: new Spring(0), y: new Spring(-20), o: new Spring(0, { stiff: 320, damp: 1, near: 0.01 }) };
    root.append(lines, chip);
    root.addEventListener('pointerover', (e) => onOver(e));
    root.addEventListener('pointerleave', () => pointer(false));
    root.addEventListener('focusin', (e) => {
      const id = e.target.closest?.('.dk')?.dataset.id;
      if (id) looked = id;
      if (all.get(id)?.as === 'card' || e.target === chip) spreadOut(true);
      lay();
    });
    root.addEventListener('focusout', () => setTimeout(() => !root.contains(document.activeElement) && !over && spreadOut(false), 0));
    root.addEventListener('keydown', onKey);
    document.getElementById('island').after(root);
  }

  function make(t) {
    begin();
    const id = t.id, k = K();
    const one = {
      id, t, as: 'bead', bornAt: performance.now(), read: 0, front: 0, pinned: false, whole: false, height: 120 * k, doneAt: 0,
      x: new Spring(0), y: new Spring(0), w: new Spring(30, { stiff: 300, damp: 0.8 }), h: new Spring(30, { stiff: 300, damp: 0.82 }),
      s: new Spring(0.3, { stiff: 300, damp: 0.7, near: 0.003 }), o: new Spring(0, { stiff: 300, damp: 1, near: 0.01 }), r: new Spring(0, { stiff: 220, damp: 0.7, near: 0.02 }),
      lag: new Spring(0, { stiff: 70, damp: 0.42 }), line: new Spring(0, { stiff: 190, damp: 1, near: 0.005 }), pulses: [],
    };
    one.bob = little(id, SIZE.bead * k);
    one.title = el('b', { class: 'dk-title', id: `dk-${id}` });
    one.note = el('span', { class: 'dk-note' });
    one.text = el('p', { class: 'dk-text', tabindex: '-1' });
    one.from = el('div', { class: 'dk-from', hidden: true });
    one.foot = el('div', { class: 'dk-foot', 'data-leaving': '' });
    one.close = key('close', 'Close', () => close(one), { bare: true, kind: 'dk-close' });
    one.bar = el('i', { class: 'dk-bar', 'aria-hidden': 'true' });
    one.head = el('button', { class: 'dk-head', type: 'button', onclick: () => press(one) }, el('span', { class: 'dk-says' }, one.title, one.note));
    one.inner = el('div', { class: 'dk-in', 'data-leaving': '' }, one.bob.el, one.head, one.close, one.text, one.from, one.foot);
    one.plate = el('div', { class: 'dk-plate rim' }, one.inner, one.bar);
    one.el = el('article', { class: 'dk', 'data-id': id, 'data-as': 'bead', 'aria-labelledby': `dk-${id}`, style: `--hue: ${hueOf(id)}` }, one.plate);
    one.path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    one.dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    one.dot.setAttribute('r', '2.4');
    one.dot.style.opacity = '0';
    lines.append(one.path, one.dot);
    root.append(one.el);
    all.set(id, one);
    paintLine(one);
    return one;
  }
  const paintLine = (one) => {
    const ink = inkOf(one.id);
    one.path.style.stroke = one.dot.style.fill = ink;
    one.el.style.setProperty('--ink-of', ink);
  };

  function remove(one) {
    one.bob.stop();
    one.el.remove();
    one.path.remove();
    one.dot.remove();
    all.delete(one.id);
  }

  // --- what is in it ----------------------------------------------------------------------------------
  function fill(one) {
    const { t } = one, card = one.as === 'card', ask = card && needsYou(t);
    one.el.dataset.as = card ? 'card' : 'bead';
    if (card) one.el.classList.remove('slim');
    one.el.dataset.state = t.state;
    swapText(one.title, t.title);
    const before = one.asked, asked = (one.asked = ask && asks[t.id]?.question); // without a question he waits for something they do themselves, such as signing in
    if (asked && asked !== before) one.since = performance.now();
    const about = ask ? (asked ? 'Needs your yes' : 'Needs you') : !card ? lineOf(t) : [t.state === 'failed' ? 'Didn’t work' : t.state === 'stopped' ? 'Stopped' : '', priceOf(t), t.sources?.length ? `${t.sources.length} page${t.sources.length === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || `${t.kind === 'job' ? 'Done' : 'Answered'} in ${took(t)}`;
    swapText(one.note, about);
    one.el.classList.toggle('free', card && !!t.free);
    one.head.setAttribute('aria-label', card ? `${t.title}. ${about}` : `${t.title}. ${lineOf(t)}. ${needsYou(t) ? 'Answer it' : 'Show everything I’m doing'}`);
    one.head.setAttribute('aria-expanded', String(card && one.whole));
    one.bar.hidden = card || !Number.isFinite(t.progress);
    if (!one.bar.hidden) one.bar.style.setProperty('--part', t.progress.toFixed(3));
    one.close.hidden = false;
    one.close.setAttribute('aria-label', card ? `Close “${t.title}”` : `Stop “${t.title}”`);
    one.close.title = card ? 'Close' : 'Stop';
    one.close.classList.toggle('none', !card && !t.actions?.includes('stop'));
    if (!card) {
      for (const part of [one.foot, one.from, one.text]) if (!part.hidden) vanish(part, () => (part.hidden = true), { y: 0 });
      return one.bob.show(t);
    }
    const words = ask ? asked || t.text || t.note || 'I need you for this one.' : wordsOf(t);
    const of = JSON.stringify([ask, !!asked, t.actions, one.pinned, one.whole, t.sources?.length, one.copied, one.cut]);
    if (one.of !== of) {
      one.of = of;
      const has = (a) => t.actions?.includes(a), keep = root.contains(document.activeElement) && one.foot.contains(document.activeElement) && document.activeElement.dataset.what;
      if (one.foot.hidden) one.foot.replaceChildren();
      one.foot.classList.toggle('asks', ask);
      const named = (node, what) => (node.dataset.what = what, node);
      keys(one.foot, (ask && !asked ? [
        has('open') && named(key('open', 'Show me', () => act(one, 'open')), 'open'), named(key('next', 'Carry on', () => answer(one, true), { kind: 'main' }), 'yes'),
      ].filter(Boolean) : ask ? [
        named(key('', 'No', (e) => unread(e, one.since) || answer(one, false)), 'no'), named(key('check', 'Yes', (e) => unread(e, one.since) || answer(one, true), { kind: 'main' }), 'yes'),
      ] : [
        has('retry') && named(key('rewind', 'Try again', () => act(one, 'retry'), { kind: 'main' }), 'retry'),
        has('open') && t.kind === 'job' && named(key('open', 'Open', () => act(one, 'open')), 'open'),
        has('copy') && named(key(one.copied ? 'check' : 'copy', one.copied ? 'Copied' : 'Copy', () => copy(one), { label: one.copied ? 'Copied' : `Copy the answer to “${t.title}”` }), 'copy'),
        (one.cut || one.whole || has('more')) && named(key(one.whole ? 'up' : 'chevron', one.whole ? 'Less' : 'More', () => more(one), { label: one.whole ? 'Show less' : one.cut || t.sources?.length ? 'Show all of it' : 'Tell me more about this' }), 'more'),
        named(key('pin', one.pinned ? 'Unpin' : 'Pin', () => pin(one), { kind: one.pinned ? 'on' : '', label: one.pinned ? 'Let it fold away again' : 'Keep this card open' }), 'pin'),
      ].filter(Boolean)), one.el);
      renew(one.from, (t.sources || []).slice(0, 5).map((s) => el('button', { type: 'button', class: 'dk-source', 'data-url': s.url, onclick: () => act(one, 'open', s.url) }, sign('globe'), el('span', {}, s.title || s.url))));
      if (keep && !one.foot.contains(document.activeElement)) one.foot.querySelector(`[data-what="${keep}"]`)?.focus();
    }
    // The words after the keys, which are still where they were. What comes up as a card has its own way in, in the css.
    if (one.text.hidden) put(one.text, words), (one.text.hidden = false);
    else swapText(one.text, words);
    one.text.classList.toggle('short', words.length <= 56);
    one.text.classList.toggle('whole', one.whole);
    one.foot.hidden = false;
    one.from.hidden = !one.whole || !t.sources?.length;
    one.bob.show(t);
  }

  /** An open card gets other words or shows more of them: its words and its pages take their room step by step as the card gets its own, so that its keys are at its lower edge all the time. */
  function resize(one, change) {
    const tall = (part) => (part.hidden ? 0 : part.offsetHeight), was = [tall(one.text), tall(one.from)], from = one.h.at;
    ungrow(one);
    change();
    const now = [tall(one.text), tall(one.from)];
    if (now[1] === 0) (was[0] += was[1]), (was[1] = 0); // the pages have gone, and the words take their room along
    one.grows = calm() || Math.abs(from - one.height) < 1 ? null : { from, to: one.height, was, now };
  }
  function ungrow(one) {
    if (!one.grows) return;
    one.grows = null;
    for (const part of [one.text, one.from]) part.style.maxHeight = part.style.overflow = '';
  }

  /** How high the card is that its words make. Only asked after they have changed. */
  function size(one) {
    const k = K(), w = Math.min(SIZE.card * k, innerWidth - SIZE.pad * 2);
    one.inner.style.width = `${w}px`;
    one.height = one.inner.offsetHeight;
    const cut = one.whole ? !!one.cut : one.text.scrollHeight - one.text.clientHeight > 4; // with all of them there it can't be seen, and is as it was
    if (cut !== !!one.cut) (one.cut = cut), (one.of = ''), fill(one), (one.height = one.inner.offsetHeight);
    one.text.classList.toggle('cut', cut && !one.whole);
  }

  // --- what is told -------------------------------------------------------------------------------------
  const away = () => seat.tucked || covered || calmly;
  function show(next = list) {
    list = next;
    if (!list.length && !all.size) return;
    main = mainOf(list, { busy: seat.busy, id: seat.job });
    if (main) led.add(main.id);
    const now = Date.now(), there = new Set(list.map((t) => t.id));
    for (const t of [...list].reverse()) {
      let one = all.get(t.id), came = false;
      const mine = t === main || t.state === 'waiting'; // the bar shows the large one, and what only waits is seen in the full view
      if (one ? one.as === 'gone' : isOver(t) && t.kind === 'job') continue;
      if (!one) {
        if (mine) continue;
        if (isOver(t) && (led.has(t.id) || now - t.ended > LONG_AGO)) { // the bar itself says how the large one went
          all.set(t.id, { id: t.id, t, as: 'folded', old: true });
          continue;
        }
        one = make(t);
        came = true;
        // He leaves the bar where Bob himself sits.
        const k = K(), x = innerWidth / 2 - seat.w / 2 + 30;
        one.x.jump(x - 15), one.y.jump(-SIZE.drop * k - 40), one.lag.jump(x);
        one.line.to = 1;
        one.pulses.push({ u: 0, way: 1 });
        if (isOver(t)) one.doneAt = performance.now();
      }
      const was = one.t, news = was !== t && (was.state !== t.state || was.note !== t.note);
      one.t = t;
      if (one.as === 'card' && isOver(t) && t.kind === 'job' && !one.pinned) {
        go(one);
        continue;
      }
      if (one.as === 'folded') {
        if (needsYou(t)) unfold(one);
        else if (!isOver(t) && isOver(was)) all.delete(one.id), one.el && (all.set(one.id, one), go(one)); // tried again: it hangs there anew
        continue;
      }
      if (one.as === 'bead') {
        if (isOver(t) && !one.doneAt) (one.doneAt = performance.now()), one.pulses.push({ u: 1, way: -1 });
        else if (news && one.pulses.length < 2) one.pulses.push({ u: 1, way: -1 });
        if (needsYou(t) && (came || !needsYou(was)) && !calmly) become(one, 'card');
      } else if (one.as === 'card' && !isOver(t) && !needsYou(t)) become(one, 'bead');
      if (one.as === 'card' && was !== t) resize(one, () => (fill(one), size(one)));
      else fill(one), one.as === 'card' && size(one);
    }
    for (const one of [...all.values()]) if ((!there.has(one.id) && !(one.pinned && one.as === 'card')) || one.t === main || one.t.state === 'waiting') one.el ? go(one) : all.delete(one.id);
    lay();
    tick();
  }

  function become(one, as) {
    ungrow(one);
    one.as = as;
    one.openedAt = performance.now();
    one.read = one.front = 0;
    if (as !== 'card') return;
    one.line.to = 0;
    fill(one);
    size(one);
    const { t } = one;
    say(`${t.title}. ${one.text.textContent}`, needsYou(t), needsYou(t) ? 'question' : 'answer');
    if (!needsYou(t) && host.words?.() && host.words() === wordsOf(t)) host.hide?.(); // once is enough
  }

  /** It goes for good: up into the bar. */
  function go(one) {
    if (one.as === 'folded' && !one.el) return void all.delete(one.id);
    one.as = 'gone';
    one.line.to = 0;
    one.el.inert = true;
  }

  function fold(one) {
    if (root.contains(document.activeElement) && one.el.contains(document.activeElement)) chip.focus({ preventScroll: true });
    one.as = 'folded';
    one.pinned = one.whole = false;
    one.el.inert = true;
    foldedAt = performance.now();
  }
  function unfold(one) {
    if (!one.el) {
      const { x, y } = chip?.motion || {};
      one = make(one.t);
      one.x.jump(x?.at ?? innerWidth / 2), one.y.jump(y?.at ?? 0), one.w.jump(40), one.h.jump(28), one.s.jump(0.8);
    }
    one.el.inert = false;
    one.doneAt ||= performance.now();
    one.back = true; // fetched back, so it stays as long as if it were new
    become(one, 'card');
    one.openedAt = one.t.ended || 0;
  }

  // --- what can be done with it ------------------------------------------------------------------------
  const send = (id, action, value) => window.bobApi?.send('island:thread', { id, action, ...(value === undefined ? {} : { value }) });
  const act = (one, action, value) => send(one.id, action, value);
  function press(one) {
    if (one.as === 'card') return one.cut || one.whole ? more(one) : undefined;
    if (needsYou(one.t)) return become(one, 'card'), lay();
    window.bobApi?.send('deck:open', { id: one.id });
  }
  function close(one) {
    if (one.as !== 'card') return act(one, 'stop');
    if (needsYou(one.t)) become(one, 'bead'), fill(one);
    else act(one, 'seen'), fold(one);
    lay();
  }
  function copy(one) {
    act(one, 'copy');
    one.copied = true;
    fill(one);
    setTimeout(() => {
      one.copied = false;
      if (one.as === 'card') fill(one);
    }, 1400);
  }
  function more(one) {
    if (!one.cut && !one.whole && !one.t.sources?.length) return act(one, 'more');
    one.whole = !one.whole;
    resize(one, () => ((one.of = ''), fill(one), size(one)));
    if (one.whole) one.text.focus({ preventScroll: true });
    lay();
  }
  /** It stays open here, whatever becomes of the list. A note on the screen, which 'pin' in the list means, is something else. */
  function pin(one) {
    one.pinned = !one.pinned;
    fill(one);
    lay();
  }
  function answer(one, yes) {
    window.bobApi?.send('deck:answer', { id: one.id, yes, ask: one.asked || '' }); // what they have read, should he ask something else by now
    become(one, 'bead');
    fill(one);
    lay();
  }
  function fetchBack() {
    const folded = [...all.values()].filter((o) => o.as === 'folded').sort((a, b) => b.t.ended - a.t.ended).slice(0, 6);
    for (const one of folded) unfold(one);
    spreadOut(true);
    cards()[0]?.head.focus({ preventScroll: true });
  }

  // --- the pointer and the keyboard ------------------------------------------------------------------------
  function onOver(e) {
    const id = e.target.closest?.('.dk')?.dataset.id;
    if (id && id !== looked) (looked = id), lay();
    pointer(true);
    if (e.target.closest?.('.dk[data-as="card"]')) {
      if (!spread && !spreadLater) spreadLater = setTimeout(() => ((spreadLater = null), over && spreadOut(true)), REACH_MS);
    }
  }
  /** It is on the strip, or has left it. What lies under it holds still for as long as it is there. */
  function pointer(on) {
    if (on === over) return;
    over = on;
    clearTimeout(spreadLater);
    spreadLater = null;
    if (on) held = seat.y;
    else {
      spreadLater = setTimeout(() => {
        spreadLater = null;
        if (over) return;
        held = null;
        if (!root.contains(document.activeElement)) looked = '', spreadOut(false);
        lay();
      }, LEAVE_MS);
    }
    tick();
  }
  function spreadOut(on) {
    if (spread === on) return;
    spread = on;
    lay();
  }
  function onKey(e) {
    if (e.key === 'Escape' && (spread || cards().some((o) => o.whole))) {
      e.stopPropagation();
      e.preventDefault();
      for (const o of cards()) if (o.whole) (o.whole = false), (o.of = ''), fill(o), size(o);
      document.getElementById('text')?.focus();
      spreadOut(false);
    } else if (['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key) && e.target.classList?.contains('dk-head')) {
      const heads = [...beads(), ...cards()].map((o) => o.head), at = heads.indexOf(e.target), to = heads[at + (/Right|Down/.test(e.key) ? 1 : -1)];
      if (to) e.preventDefault(), to.focus();
    } else if (e.key === 'Delete' && e.target.classList?.contains('dk-head')) {
      const one = all.get(e.target.closest('.dk').dataset.id);
      if (one) e.preventDefault(), close(one);
    }
  }

  // --- where it all stands ----------------------------------------------------------------------------------
  const beads = () => [...all.values()].filter((o) => o.as === 'bead').sort((a, b) => a.t.started - b.t.started);
  const cards = () => [...all.values()].filter((o) => o.as === 'card').sort((a, b) => needsYou(b.t) - needsYou(a.t) || (b.openedAt || 0) - (a.openedAt || 0));
  const counting = () => count > 0 && (spread || seat.near || beads().length > 0 || cards().length > 0 || performance.now() - foldedAt < COUNTER_MS);

  function lay() {
    if (!root) return;
    const k = K(), hang = beads(), lie = cards();
    count = [...all.values()].filter((o) => o.as === 'folded').length;
    const y = (held ?? seat.y) + SIZE.drop * k, room = { w: innerWidth, h: innerHeight - y - 26 }, tucked = away() || room.h < SIZE.bead * k;
    const open = Math.max(0, hang.findIndex((o) => o.id === looked)), chosen = hang.some((o) => o.id === looked) ? open : hang.length - 1;
    const at = layStrip({ beads: hang.length, open: chosen, cards: lie.map((o) => ({ h: o.height, pinned: o.pinned })), count: counting() ? count : 0, spread: spread && lie.length > 1, room, k });
    top.to = y;
    if (![...all.values()].some((o) => o.el && o.o.at > 0)) top.jump(y); // nothing is there yet that could be seen moving
    root.classList.toggle('tucked', tucked);
    root.classList.toggle('spread', spread && lie.length > 1);
    const goal = (one, { x, y: down, w, h, r = 0, s = 1, z = 1, seen = true, behind = false }) => {
      one.x.to = x, one.y.to = tucked ? -SIZE.drop * k - h : down, one.w.to = w, one.h.to = h, one.r.to = calm() ? 0 : r, one.s.to = tucked ? 0.7 : s, one.o.to = tucked || !seen ? 0 : 1;
      one.el.style.zIndex = String(z);
      one.el.inert = tucked || !seen || behind;
      one.el.classList.toggle('behind', behind);
      one.lag.to = x + (SIZE.bead * k) / 2;
    };
    hang.forEach((one, i) => {
      one.inner.style.width = `${at.beads[i].w}px`;
      one.el.classList.toggle('slim', at.beads[i].w < 100 * k);
      const { seen = true } = at.beads[i];
      goal(one, { ...at.beads[i], z: 40 + i });
      one.line.to = tucked || !seen ? 0 : 1;
    });
    lie.forEach((one, i) => goal(one, at.cards[i]));
    const place = at.chip || { x: innerWidth / 2 - (SIZE.chip * k) / 2, y: -SIZE.drop * k - 10 };
    chip.motion.x.to = place.x, chip.motion.y.to = tucked ? -60 : place.y, chip.motion.o.to = at.chip && !tucked ? 1 : 0;
    if (chip.motion.o.at < 0.02 && at.chip) chip.motion.x.jump(place.x);
    chip.inert = !at.chip || tucked;
    put(chipSum, String(count));
    chip.setAttribute('aria-label', `${count} folded answer${count === 1 ? '' : 's'}. Bring ${count === 1 ? 'it' : 'them'} back`);
    chip.title = 'Bring them back';
    for (const one of all.values()) if (one.el && (one.as === 'folded' || one.as === 'gone')) {
      const folds = one.as === 'folded';
      one.x.to = folds ? place.x : one.x.to, one.y.to = folds ? (tucked ? -60 : place.y) : -SIZE.drop * k - 50, one.w.to = SIZE.chip * k, one.h.to = 30 * k, one.s.to = folds ? 0.9 : 0.4, one.o.to = 0, one.r.to = 0;
      one.el.style.zIndex = '0';
    }
    // Which parts of the window take the mouse: only what is seen, and only where it is going to stand.
    const rects = tucked ? [] : [...hang.map((_, i) => at.beads[i].seen !== false && at.beads[i]).filter(Boolean), ...lie.map((o, i) => at.cards[i].seen && at.cards[i]).filter(Boolean), ...(at.chip ? [{ ...at.chip, w: SIZE.chip * k, h: 30 * k }] : [])].map((r) => ({ x: Math.round(r.x), y: Math.round(r.y + y), w: Math.round(r.w), h: Math.round(r.h) }));
    // Between cards that lie side by side the pointer is still among them.
    if (spread && lie.length > 1 && rects.length > 1) {
      const x0 = Math.min(...rects.map((r) => r.x)), y0 = Math.min(...rects.map((r) => r.y));
      rects.push({ x: x0, y: y0, w: Math.max(...rects.map((r) => r.x + r.w)) - x0, h: Math.max(...rects.map((r) => r.y + r.h)) - y0 });
    }
    const now = JSON.stringify(rects);
    if (now !== told) (told = now), window.bobApi?.send('deck:rects', rects);
    laid = now;
    run();
  }

  // --- one loop ------------------------------------------------------------------------------------------------
  function run() {
    if (calm()) return settle();
    if (loop || !root) return;
    last = 0;
    loop = requestAnimationFrame(frame);
  }
  function settle() {
    cancelAnimationFrame(loop);
    loop = 0;
    if (!root) return;
    top.jump(top.to);
    for (const one of all.values()) if (one.el) {
      for (const s of [one.x, one.y, one.w, one.h, one.s, one.o, one.r, one.lag, one.line]) s.jump(s.to);
      one.pulses.length = 0;
    }
    for (const s of Object.values(chip.motion)) s.jump(s.to);
    draw();
    tidy();
  }
  function frame(t) {
    loop = 0;
    const dt = last ? (t - last) / 1000 : 1 / 60;
    last = t;
    let moving = top.step(dt);
    for (const s of Object.values(chip.motion)) moving = s.step(dt) || moving;
    for (const one of all.values()) {
      if (!one.el) continue;
      for (const s of [one.x, one.y, one.w, one.h, one.s, one.o, one.r, one.lag, one.line]) moving = s.step(dt) || moving;
      for (const p of one.pulses) p.u += p.way * dt * 2.6;
      one.pulses = one.pulses.filter((p) => p.u >= 0 && p.u <= 1);
      moving ||= one.pulses.length > 0;
    }
    draw();
    if (tidy()) moving = true;
    if (moving) loop = requestAnimationFrame(frame);
    else last = 0;
  }

  const mix = (a, b, u) => a + (b - a) * u;
  function draw() {
    const k = K(), y0 = top.at, bead = SIZE.bead * k, left = innerWidth / 2 - seat.w / 2 + 26, right = innerWidth / 2 + seat.w / 2 - 26, from = y0 - SIZE.drop * k - 6;
    for (const one of all.values()) {
      if (!one.el) continue;
      const x = one.x.at, y = y0 + one.y.at, seen = one.o.at;
      one.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)${one.r.at ? ` rotate(${one.r.at.toFixed(3)}deg)` : ''}${one.s.at === 1 ? '' : ` scale(${one.s.at.toFixed(4)})`}`;
      if (one.drawnO !== seen) one.el.style.opacity = String((one.drawnO = seen));
      const w = Math.round(one.w.at * 2) / 2, h = Math.round(one.h.at * 2) / 2;
      if (w !== one.drawnW || h !== one.drawnH) {
        one.plate.style.width = `${(one.drawnW = w)}px`;
        one.plate.style.height = `${(one.drawnH = h)}px`;
      }
      if (one.grows) {
        const { from: a, to: b, was, now } = one.grows, done = one.h.at === one.h.to || one.h.to !== b ? 1 : (one.h.at - a) / (b - a);
        if (done === 1) ungrow(one);
        else [one.text, one.from].forEach((part, i) => Object.assign(part.style, { maxHeight: `${Math.max(0, mix(was[i], now[i], done)).toFixed(1)}px`, overflow: 'hidden' }));
      }
      const u = one.line.at;
      if (u <= 0.005) {
        if (one.lined) one.path.style.opacity = one.dot.style.opacity = '0';
        one.lined = false;
        continue;
      }
      // From the lower edge of the bar to the top of his head. When he moves, it comes after him.
      const bx = x + (bead / 2) * one.s.at, by = y + bead * 0.17, ax = Math.max(left, Math.min(right, bx)), sway = (one.lag.at - bx) * 0.5, m = (from + by) / 2;
      const P = [[ax, from], [ax + sway * 0.4, m], [bx + sway, m], [bx, by]];
      const a = P.slice(0, 3).map((p, i) => [mix(p[0], P[i + 1][0], u), mix(p[1], P[i + 1][1], u)]), b = [0, 1].map((i) => [mix(a[i][0], a[i + 1][0], u), mix(a[i][1], a[i + 1][1], u)]), c = [mix(b[0][0], b[1][0], u), mix(b[0][1], b[1][1], u)];
      one.path.setAttribute('d', `M${P[0].map((n) => n.toFixed(1)).join()}C${a[0].map((n) => n.toFixed(1)).join()} ${b[0].map((n) => n.toFixed(1)).join()} ${c.map((n) => n.toFixed(1)).join()}`);
      if (!one.lined) one.path.style.opacity = '';
      one.lined = true;
      const p = one.pulses[0], v = p ? p.u : -1;
      if (p) {
        const q = 1 - v, xy = [0, 1].map((i) => q ** 3 * P[0][i] + 3 * q * q * v * P[1][i] + 3 * q * v * v * P[2][i] + v ** 3 * P[3][i]);
        one.dot.setAttribute('cx', xy[0].toFixed(1));
        one.dot.setAttribute('cy', xy[1].toFixed(1));
      }
      if (one.dotted !== !!p) one.dot.style.opacity = (one.dotted = !!p) ? '1' : '0';
    }
    const c = chip.motion;
    chip.style.transform = `translate3d(${c.x.at.toFixed(1)}px, ${(y0 + c.y.at).toFixed(1)}px, 0) scale(${(0.8 + 0.2 * c.o.at).toFixed(3)})`;
    chip.style.opacity = String(c.o.at);
  }
  /** What has folded or gone and is no longer seen leaves the page as well. @returns whether something new began by that */
  function tidy() {
    for (const one of [...all.values()]) if (one.el && one.o.at === 0 && one.o.to === 0) {
      if (one.as === 'gone') remove(one);
      else if (one.as === 'folded') {
        one.bob.stop();
        one.el.remove();
        one.path.remove();
        one.dot.remove();
        one.el = null;
      }
    }
    if (![...all.values()].length && root) {
      root.remove();
      root = null;
      told = '';
      window.bobApi?.send('deck:rects', []);
    }
    return false;
  }

  // --- one clock, and only while it has something to wait for ---------------------------------------------------
  /** Opens what is done, folds away what has been read, and sets itself for the next of these. */
  function tick() {
    clearTimeout(clock);
    clock = null;
    if (!root) return;
    const now = performance.now(), wait = [], still = over || (root.contains(document.activeElement) && spread) || document.hidden;
    let changed = false;
    for (const one of beads()) if (one.doneAt) {
      const left = (calm() ? 60 : HAPPY_MS) - (now - one.doneAt);
      if (left > 0) wait.push(left);
      else {
        if (one.t.kind === 'job') go(one);
        else become(one, 'card');
        if (calmly && one.as === 'card') fold(one);
        changed = true;
      }
    }
    const lie = cards(), front = lie.filter((o) => !o.pinned)[0];
    for (const one of lie) {
      const reads = (one === front || spread) && !still && !away() && !one.pinned && !one.whole && !needsYou(one.t);
      if (!reads) {
        if (one.front) one.read += now - one.front;
        one.front = 0;
        continue;
      }
      one.front ||= now;
      const most = lasts(readMs(one.t) * (one.t.said && !one.back ? 0.6 : 1)), left = most - one.read - (now - one.front);
      if (left === Infinity) continue;
      if (left > 0) wait.push(left);
      else {
        send(one.id, 'seen');
        fold(one);
        changed = true;
      }
    }
    if (count && !beads().length && !lie.length && !seat.near && !spread) {
      const left = COUNTER_MS - (now - foldedAt);
      if (left > 0) wait.push(left + 20);
    }
    if (changed) {
      lay();
      return tick();
    }
    if (wait.length) clock = setTimeout(() => (lay(), tick()), Math.max(16, Math.min(...wait)));
  }

  onEase(() => {
    for (const one of all.values()) if (one.el && one.as === 'card') size(one);
    if (root) lay();
  });
  window.bobApi?.on('threads', (d) => show(d?.list || []));
  window.bobApi?.on('deck:asks', (d) => {
    asks = d || {};
    if (root) show();
  });
  window.bobApi?.on('deck:over', (on) => root && pointer(!!on));
  window.bobApi?.on('deck:shown', (on) => ((covered = !!on), root && (lay(), tick()))); // all of it is in the full view just now
  window.bobApi?.on('deck:quiet', (on) => ((calmly = !!on), root && (lay(), tick())));

  return {
    show,
    /** The bar has another size or does something else. @param o { w, y: where it ends, busy, tucked, near, job: the id of what it shows } */
    sit(o) {
      const was = seat;
      seat = { ...seat, ...o };
      if (!list.length && !root) return;
      if (was.busy !== seat.busy || was.job !== seat.job) return show();
      if (['w', 'y', 'tucked', 'near'].some((n) => was[n] !== seat[n])) lay(), tick();
    },
    /** Whether something hangs or lies there, so that the bar need not list it as well. */
    has: () => [...all.values()].some((o) => o.as === 'bead' || o.as === 'card') && !seat.tucked,
    /** Words that a card says already, or is about to. */
    takes: (c) => !seat.tucked && !!c && ((c.thread && all.has(c.thread) && all.get(c.thread).as !== 'gone') || (c.acts?.[0]?.send === 'island:helper' && [...all.values()].some((o) => needsYou(o.t))) || (!!c.text && c.kind === 'done' && [...all.values()].some((o) => o.el && isOver(o.t) && o.t.text === c.text))),
    /** For the bench and the tests: what stands where, and whether anything runs. */
    look: () => ({ running: !!loop, waits: !!clock, laid, spread, over, count, things: [...all.values()].map((o) => ({ id: o.id, as: o.as, x: o.x?.at, y: o.y?.at, w: o.w?.at, h: o.h?.at })) }),
  };
}
