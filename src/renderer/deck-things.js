// One thing that he has going, as a tile: a question with its answer, or a job with the window it works in, its step and
// what can be done with it. The full view lays these round the line, the Workshop has them on its page. Everything from
// windows and pages goes in as text or as a picture.
import { el, hide, inkOf, key, keys as row, little, put, set, sign, unread, words as tellIn } from './deck-kit.js';
import { arrive, renew, swapText, vanish } from './motion.js';
import { hueOf, isOver, lineOf, needsYou, priceOf, took, wordsOf } from './deck-logic.js';

const isPicture = (src) => typeof src === 'string' && /^data:image\/(?:jpeg|png);base64,/.test(src);
const PLACE = { web: 'globe', pc: 'window', think: 'text', hands: 'hand', craft: 'studio' };
const LONG = 96; // letters that an answer may have before it is folded

/**
 * @param t   as in deck-logic.js `joined`
 * @param on  { act(id, action, value), job(what, data), answer(id, yes, the question), pick(id), changed(id) after its height may be another }
 * @param o   { hero: the large job itself, bob: whether its Bob stands on it, not so when he stands on the line }
 */
export function thing(t, on, { hero = false, bob: own = true, size = 42 } = {}) {
  const { id } = t, bob = own ? little(id, size) : null;
  const title = el('b', { class: 'tg-title' }), note = el('span', { class: 'tg-note' }), text = el('p', { class: 'tg-text' }), bar = el('i', { class: 'tg-bar', 'aria-hidden': 'true' });
  const picture = el('img', { alt: '', draggable: 'false' }), place = el('span', { class: 'tg-place' }), spot = el('i', { class: 'tg-spot', 'aria-hidden': 'true' }), view = el('div', { class: 'tg-view', hidden: true }, el('div', { class: 'tg-blank', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')), picture, spot, place);
  const from = el('div', { class: 'tg-from', hidden: true }), foot = el('div', { class: 'tg-foot', 'data-leaving': '' });
  const head = el('button', { type: 'button', class: 'tg-head', onclick: () => press() }, el('span', { class: 'tg-says' }, title, note));
  const box = el('input', { class: 'input', type: 'text', maxlength: '1000', autocomplete: 'off', 'aria-label': 'What should be different?', placeholder: 'What should be different?' });
  const tell = el('form', { class: 'tg-tell', hidden: true, onsubmit: (e) => {
    e.preventDefault();
    const words = box.value.trim();
    if (!words) return box.focus();
    box.value = '';
    on.job('tell', { id, text: words });
    say('Told. I’ll read it before the next step.');
    telling(false);
  } }, box, key('up', 'Send', () => tell.requestSubmit(), { bare: true, kind: 'main', label: 'Tell it' }));
  const root = el('article', { class: `tg${hero ? ' hero' : ''}${own ? '' : ' plain'}`, 'data-id': id, 'data-leaving': '', style: `--hue: ${hueOf(id)}` }, bob?.el, head, view, text, from, tell, foot, bar);
  let now = t, of = '', whole = false, told = '', until = null, sized = '', asked, since = 0;
  const paint = () => root.style.setProperty('--ink-of', inkOf(id));
  paint();

  /** A word about what was done, in place of the line that says what goes on. */
  function say(words) {
    told = words;
    swapText(note, words);
    clearTimeout(until);
    until = setTimeout(() => ((told = ''), show(now)), 2600);
  }
  function telling(open) {
    tell.hidden = !open;
    if (open) box.focus();
    else if (root.contains(document.activeElement)) head.focus();
    root.classList.toggle('telling', open);
    on.changed?.(id);
  }
  function press() {
    if (root.classList.contains('slim')) return on.pick?.(id);
    if (isOver(now) && (now.text?.length > LONG || now.sources?.length)) unfold(!whole);
    else on.pick?.(id);
  }
  function unfold(open) {
    whole = open;
    of = '';
    show(now);
    on.changed?.(id);
  }

  function keys() {
    const { job: j, actions = [] } = now, can = j?.can || {}, over = isOver(now), ask = needsYou(now) && now.ask;
    const put_ = [];
    const add = (what, ...a) => { const k = key(...a); k.dataset.what = what; put_.push(k); };
    if (ask) {
      add('no', '', 'No', (e) => unread(e, since) || on.answer(id, false, ask.question)); // what they have read, should he ask something else by now
      add('yes', 'check', 'Yes', (e) => unread(e, since) || on.answer(id, true, ask.question), { kind: 'main' });
      return put_;
    }
    if (over) {
      if (actions.includes('retry')) add('retry', 'rewind', 'Try again', () => on.act(id, 'retry'), { kind: 'main' });
      if (actions.includes('open') && now.kind === 'job') add('open', 'open', 'Open', () => on.act(id, 'open'));
      if (actions.includes('copy')) add('copy', 'copy', 'Copy', () => (on.act(id, 'copy'), say('Copied')), { label: `Copy “${now.title}”` });
      if (now.text?.length > LONG || now.sources?.length) add('more', whole ? 'up' : 'chevron', whole ? 'Less' : 'More', () => unfold(!whole), { label: whole ? 'Show less' : 'Show all of it' });
      else if (actions.includes('more')) add('more', 'chevron', 'More', () => on.act(id, 'more'), { label: 'Tell me more about this' });
      return put_;
    }
    if (can.on) add('on', 'next', 'Carry on', () => on.job('on', id), { kind: 'main' });
    if (can.pause) add('pause', now.paused ? 'next' : 'pause', now.paused ? 'Go on' : 'Pause', () => on.job(now.paused ? 'resume' : 'pause', id));
    if (can.tell) add('tell', 'keys', 'Tell it', () => telling(tell.hidden), { label: `Change something about “${now.title}”` });
    if (can.move) add('move', 'window', 'Behind', () => on.job('move', id), { label: 'Finish it behind my windows' });
    if (can.show) add('show', 'open', 'Window', () => on.job('show', id), { label: 'Show the window' });
    if (actions.includes('stop') || j) add('stop', 'close', 'Stop', () => (actions.includes('stop') ? on.act(id, 'stop') : on.job('drop', id)), { label: `Stop “${now.title}”`, kind: 'stops' });
    return put_;
  }

  function show(next, shot = '') {
    now = next;
    const over = isOver(now), j = now.job, ask = needsYou(now) && now.ask;
    set(root, 'data-state', now.paused ? 'paused' : now.state);
    swapText(title, now.title);
    const price = priceOf(now), pages = now.sources?.length;
    if (!told) swapText(note, over ? [now.state === 'failed' ? 'Didn’t work' : now.state === 'stopped' ? 'Stopped' : '', price, pages ? `${pages} page${pages === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ') || `${now.kind === 'answer' ? 'Answered' : 'Done'} in ${took(now)}` : now.paused ? 'Paused' : ask ? 'Needs your yes' : lineOf(now));
    root.classList.toggle('free', over && !!now.free);
    set(head, 'aria-label', `${now.title}. ${note.textContent}`);
    if (over && now.text) set(head, 'aria-expanded', String(whole));
    // The keys first: they are where they were, and the card has not grown yet.
    if (ask?.question !== asked) (asked = ask?.question), (since = performance.now());
    const key_ = JSON.stringify([now.state, now.paused, ask?.question, now.actions, j?.can, whole, now.sources?.length, now.text?.length > LONG]);
    if (key_ !== of) {
      of = key_;
      const at = foot.contains(document.activeElement) && document.activeElement.dataset.what, list = keys();
      if (list.length || foot.hidden) row(foot, list, root);
      else vanish(foot, () => foot.replaceChildren(), { y: 0 });
      foot.hidden = !list.length;
      foot.classList.toggle('asks', needsYou(now));
      if (at && !foot.contains(document.activeElement)) (foot.querySelector(`[data-what="${at}"]`) || head).focus();
      from.hidden = !whole || !pages;
      renew(from, (whole ? now.sources || [] : []).slice(0, 6).map((s) => el('button', { type: 'button', class: 'dk-source', 'data-url': s.url, onclick: () => on.act(id, 'open', s.url) }, sign('globe'), el('span', {}, s.title || s.url))));
      if (!j?.can?.tell && !tell.hidden) telling(false);
    }
    const words = ask ? ask.question : over ? wordsOf(now) : now.kind === 'answer' ? now.text : '';
    const size = `${!!ask}|${whole}`, resized = size !== sized;
    sized = size;
    if (resized && words && !text.hidden) vanish(text, () => (put(text, words), text.classList.toggle('large', !!ask), text.classList.toggle('whole', whole)), { y: 0 }), arrive(text, { y: 0 });
    else tellIn(text, words);
    text.classList.toggle('large', !!ask);
    text.classList.toggle('whole', whole);
    hide(bar, over || !Number.isFinite(now.progress));
    if (!bar.hidden) bar.style.setProperty('--part', now.progress.toFixed(3));
    // The window it works in, for as long as it works there.
    const seen = !over && !!j && (isPicture(shot) || !!j.place) && !now.paused;
    if (seen || view.hidden) hide(view, !seen);
    else vanish(view, () => hide(view, true), { y: 0 });
    if (seen) {
      const pictured = isPicture(shot);
      hide(picture, !pictured);
      if (pictured && picture.src !== shot) picture.src = shot;
      if (place.told !== j.place + j.kind) (place.told = j.place + j.kind), place.replaceChildren(sign(PLACE[j.kind] || 'window'), el('span', {}, j.place || ''));
      hide(place, !j.place);
      hide(spot, !pictured || !j.spot);
      if (!spot.hidden) spot.style.translate = `${(j.spot.x * 100).toFixed(1)}cqw ${(j.spot.y * 100).toFixed(1)}cqh`;
    } else picture.removeAttribute('src'); // its copy still has it, for as long as that is seen
    bob?.show(now.paused ? { ...now, state: 'stopped' } : now);
  }
  show(t);
  return {
    el: root, id, show, unfold, paint,
    whole: () => whole,
    busy: () => !tell.hidden,
    stop() {
      clearTimeout(until);
      bob?.stop();
    },
  };
}
