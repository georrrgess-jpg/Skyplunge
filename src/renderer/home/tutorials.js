// The page "Tutorials": do something once, then look over the steps, and make a page or a video of them.
// Titles, words and pictures come from the screen: they go in as text or as a picture, never as HTML.
import { ICONS } from '../icons.js';

const dressed = new Promise((done) => {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', onload: done, onerror: done });
  link.setAttribute('href', 'home/tutorials.css');
  document.head.append(link);
});
const SVG = 'http://www.w3.org/2000/svg';
const HAND = 'M0 0l18 14.5-8.4 1.1 4.8 8.7-3.9 2-4.7-8.8L0 23z';
const isPicture = (src) => typeof src === 'string' && src.startsWith('data:image/jpeg;base64,');
const KEPT = 120; // pictures that are held for this page
const when = (ms) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'long' });
const many = (n, one) => (n === 1 ? `1 ${one}` : `${n} ${one}s`);
const price = (usd) => (usd <= 0 ? 'It costs nothing more this time.' : usd < 0.01 ? 'It costs less than a cent.' : `It costs about ${Math.ceil(usd * 100)} ${Math.ceil(usd * 100) === 1 ? 'cent' : 'cents'}.`);

export async function mount(el, { call, on, ui }) {
  await dressed;
  const { h, icon, head, group, notes, row, button, empty, labelled, toast, toggle } = ui;
  let state = await call('view'), open = state.show || '', covering = '';
  const pictures = new Map(), cards = new Map(), costs = new Map();

  const attempt = async (fn, done) => {
    try {
      const r = await fn();
      if (done && r !== false) toast(typeof done === 'function' ? done(r) : done);
      return true;
    } catch (e) {
      toast(e.message);
      return false;
    }
  };
  const sign = (name, label, fn, off = false) => h('button', { class: 'icon-btn', title: label, 'aria-label': label, disabled: off, onclick: fn }, icon(...ICONS[name]));

  // --- pictures -----------------------------------------------------------------------------------
  function drawn(tag, props) {
    const x = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(props)) x.setAttribute(k, v);
    return x;
  }
  /** Fetched when it comes into sight, and once only. */
  const eyes = new IntersectionObserver((all) => all.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    eyes.unobserve(target);
    target.fetch();
  }), { rootMargin: '400px' });
  function shot(t, s, marks = true) {
    const key = `${t.id} ${s.pic} ${s.seen}`, img = h('img', { alt: `The screen for: ${s.title}`, draggable: false, width: String(s.w), height: String(s.h) }), box = h('span', { class: 'tut-shot' }, img);
    const show = (src) => isPicture(src) && (img.src = src);
    if (pictures.has(key)) show(pictures.get(key));
    else {
      img.fetch = () => call('picture', { id: t.id, step: s.id }).then((src) => {
        pictures.set(key, src);
        if (pictures.size > KEPT) pictures.delete(pictures.keys().next().value);
        show(src);
      }, () => {});
      eyes.observe(img);
    }
    const over = drawn('svg', { viewBox: `0 0 ${s.w} ${s.h}`, 'aria-hidden': 'true' });
    if (marks && s.box) over.append(drawn('rect', { x: s.box.x * s.w - 6, y: s.box.y * s.h - 6, width: s.box.w * s.w + 12, height: s.box.h * s.h + 12, rx: 10 }));
    if (marks && s.spot) over.append(drawn('path', { class: 'hand', d: HAND, transform: `translate(${s.spot.x * s.w} ${s.spot.y * s.h}) scale(${s.w / 640})` }));
    box.append(over);
    return Object.assign(box, { over });
  }

  // --- one step --------------------------------------------------------------------------------------
  /** What was typed is sent when they leave the box. */
  function words(tag, value, label, most, send) {
    const box = h(tag, { class: 'input', 'aria-label': label, maxlength: String(most), rows: tag === 'textarea' ? '1' : null });
    box.value = box.was = value;
    box.addEventListener('blur', () => box.value !== box.was && ((box.was = box.value), attempt(() => send(box.value))));
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) (e.preventDefault(), box.blur());
      if (e.key === 'Escape') ((box.value = box.was), box.blur());
    });
    return box;
  }
  const refill = (box, value) => document.activeElement !== box && box.was !== value && (box.value = box.was = value);

  /** What he says at a step, or nothing when it only repeats its heading. */
  const spoken = (s) => (s.say.replace(/[.!?…]$/, '') === s.title.replace(/[.!?…]$/, '') ? '' : s.say);

  function stepCard(t, s, i, n) {
    const number = t.steps.slice(0, i + 1).filter((x) => !x.end).length, name = s.end ? 'The end' : `Step ${number}`;
    const key = `${t.id} ${s.id}`, now = covering === key, looks = JSON.stringify([number, i, n, s.pic, s.seen, s.spot, s.box, s.end, now]), was = cards.get(key);
    if (was?.looks === looks) {
      refill(was.what, s.title);
      refill(was.tale, spoken(s));
      return was.card;
    }
    const send = (data) => call('edit', { id: t.id, step: s.id, ...data });
    const what = words('textarea', s.title, `${name}: what to do`, 200, (title) => send({ title })), tale = words('textarea', spoken(s), `${name}: what I say`, 600, (say) => send({ say }));
    tale.placeholder = 'I say the same. Write here what I should say instead.';
    what.classList.add('what');
    tale.classList.add('tale');
    const act = (fn) => () => attempt(fn), at = { id: t.id, step: s.id };
    const picture = s.pic ? shot(t, s, !now) : h('span', { class: 'tut-shot no-shot' }, 'No picture here: I was not sure that nothing private was on it.');
    const card = h('section', { class: `tut-step${now ? ' covering' : ''}`, 'aria-label': name },
      picture,
      h('div', { class: 'tut-words' },
        h('div', { class: 'tut-tools' }, h('span', { class: 'tag' }, name),
          sign('up', `${name}: move up`, act(() => call('move', { ...at, by: -1 })), i === 0), down(`${name}: move down`, act(() => call('move', { ...at, by: 1 })), i === n - 1),
          s.pic && sign('brush', `${name}: cover something in the picture`, () => ((covering = key), draw())), sign('bin', `${name}: remove`, act(() => call('drop', at)))),
        what, tale, now && coverer(t, s, picture)));
    cards.set(key, { looks, card, what, tale });
    return card;
  }
  const down = (label, fn, off) => {
    const b = sign('up', label, fn, off);
    b.querySelectorAll('path').forEach((p) => p.setAttribute('transform', 'rotate(180 12 12)'));
    return b;
  };

  /** Draw a box over what nobody is to see. */
  function coverer(t, s, picture) {
    let from = null, rect = null;
    const mark = drawn('rect', { class: 'blind', width: 0, height: 0 }), over = () => ((covering = ''), draw());
    picture.over.append(mark);
    const at = (e) => {
      const r = picture.getBoundingClientRect(), k = (v) => Math.min(1, Math.max(0, v));
      return { x: k((e.clientX - r.left) / r.width), y: k((e.clientY - r.top) / r.height) };
    };
    const go = (everywhere) => attempt(async () => {
      await call('cover', { id: t.id, step: s.id, rect, everywhere });
      covering = '';
    }, 'Covered for good.').then((ok) => ok && draw());
    const one = button('Cover it', () => go(false), 'main'), all = button('Cover it in all pictures', () => go(true));
    const able = () => (one.disabled = all.disabled = !rect);
    picture.addEventListener('pointerdown', (e) => ((from = at(e)), (rect = null), picture.setPointerCapture(e.pointerId), able()));
    picture.addEventListener('pointermove', (e) => {
      if (!from) return;
      const to = at(e), x = Math.min(from.x, to.x), y = Math.min(from.y, to.y), w = Math.abs(from.x - to.x), hi = Math.abs(from.y - to.y);
      rect = w * s.w > 5 && hi * s.h > 5 ? { x, y, w, h: hi } : null;
      for (const [k, v] of [['x', x * s.w], ['y', y * s.h], ['width', w * s.w], ['height', hi * s.h]]) mark.setAttribute(k, v);
      able();
    });
    for (const end of ['pointerup', 'pointercancel']) picture.addEventListener(end, () => (from = null));
    able();
    return h('div', { class: 'tut-ask' }, h('p', { class: 'note' }, 'Draw a box over what nobody is to see. It is painted over in the picture itself and cannot be brought back.'), ui.acts({ quiet: button('Cancel', over, 'quiet'), other: all, main: one }));
  }

  // --- one tutorial -----------------------------------------------------------------------------------
  function result(t, what, title) {
    return t[what] && row({ mark: icon(...ICONS[what === 'film' ? 'play' : 'page']), title, sub: t[`${what}Old`] && 'You have changed something since. Make it again to have that in it.', acts: [button('Show in folder', () => attempt(() => call('open', { id: t.id, what, folder: true })), 'quiet'), button('Open', () => attempt(() => call('open', { id: t.id, what })))] });
  }
  function cost(t) {
    const key = `${t.id} ${t.title} ${t.intro} ${t.steps.map((s) => s.say).join()}`, line = h('span', {}, costs.get(key) || '');
    if (!costs.has(key)) call('price', { id: t.id }).then((usd) => ((line.textContent = price(usd)), costs.set(key, line.textContent)), () => {});
    return line;
  }
  let nicer = false;
  function details(t) {
    const making = state.making?.id === t.id && state.making, busy = !!state.making;
    const title = words('input', t.title, 'Title', 90, (v) => call('edit', { id: t.id, title: v })), intro = words('input', t.intro, 'What it is good for', 300, (v) => call('edit', { id: t.id, intro: v }));
    intro.placeholder = 'One sentence below the title, if you like';
    const far = making && Math.round(making.part * 100), all = button('All tutorials', () => ((open = covering = ''), draw()), 'quiet');
    all.prepend(icon(...ICONS.back));
    return [
      h('div', { class: 'bar' }, all, h('span', { class: 'tut-gap' }),
        button('Save as page', () => attempt(() => call('page', { id: t.id }), 'Saved. Everything is in that one file.')),
        Object.assign(button('Make the video', () => attempt(() => call('film', { id: t.id })), 'flow'), { disabled: busy })),
      group('',
        making && h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, making.stage === 'voice' ? 'Reading it out' : 'Drawing the video'), h('div', { class: 'sub' }, making.stage === 'voice' ? 'You won’t hear it: it goes straight into the video.' : `${far} percent. You can go on with something else.`),
          Object.assign(h('progress', { class: 'tut-far', max: '100', 'aria-label': 'How far it is' }), { value: far })), h('div', { class: 'acts' }, button('Stop', () => attempt(() => call('stopFilm'))))),
        !making && result(t, 'film', 'The video is ready'), result(t, 'page', 'The page is saved'),
        labelled('Title', title), labelled('What it is good for', intro),
        h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Narrate with my voice'), h('div', { class: 'sub' }, state.able ? ['The words go to OpenAI to be read out. ', cost(t)] : 'My voice is off, or there is no key yet, so the video has captions only.')),
          h('div', { class: 'acts' }, Object.assign(toggle(t.voice, 'Narrate with my voice', (v) => attempt(() => call('voice', { id: t.id, on: v }))), { disabled: !state.able || busy }))),
        row({ title: 'Better words', sub: 'I rewrite the steps so that anybody can follow them. Only the words go to OpenAI, never a picture. It costs less than a cent.', acts: [Object.assign(button(nicer ? 'Writing' : 'Improve the words', async () => {
          nicer = true;
          draw();
          await attempt(() => call('polish', { id: t.id }), 'Done. Read them over.');
          nicer = false;
          draw();
        }), { disabled: nicer || busy })] })),
    ];
  }

  const GONE = { step: 'Step removed', words: 'The words are new', tutorial: 'Tutorial deleted' };
  const undo = (kinds) => kinds.includes(state.gone) && group('', row({ title: GONE[state.gone], acts: [button('Undo', () => attempt(() => call('undo')))] }));

  function oneOf(t) {
    return [head(t.title, `${many(t.steps.filter((s) => !s.end).length, 'step')}, filmed on ${when(t.made)}`), ...details(t),
      undo(['step', 'words']),
      t.left > 0 && h('p', { class: 'note' }, 'What you did in private windows or a password manager is not in here.'),
      h('h2', { class: 'h2' }, 'The steps'), h('div', { class: 'group' }, t.steps.map((s, i) => stepCard(t, s, i, t.steps.length))),
      h('div', { class: 'bar' }, h('span', { class: 'tut-gap' }), button('Delete this tutorial', () => attempt(() => call('remove', { id: t.id })).then((ok) => ok && ((open = ''), draw())), 'quiet danger'))];
  }

  // --- all of them ----------------------------------------------------------------------------------------
  function tile(t) {
    const s = t.steps.find((x) => x.pic && x.spot) || t.steps.find((x) => x.pic), has = [t.film && 'video', t.page && 'page'].filter(Boolean);
    return h('button', { class: 'tut', onclick: () => ((open = t.id), draw(), scroll()) }, s ? shot(t, s, false) : h('span', { class: 'tut-shot' }), h('b', {}, t.title), h('small', {}, [many(t.steps.filter((x) => !x.end).length, 'step'), when(t.made), ...has].join(' · ')));
  }
  const scroll = () => el.closest('main, #room')?.scrollTo?.(0, 0);
  const about = h('input', { class: 'input', 'aria-label': 'What is it about?', placeholder: 'What is it about? For example: how to export a PDF', maxlength: '120', spellcheck: false });
  const begin = () => attempt(async () => {
    await call('start', about.value);
    about.value = '';
  });
  about.addEventListener('keydown', (e) => e.key === 'Enter' && begin());

  function everything() {
    return [head('Tutorials', 'Do something once, and I turn it into a page with pictures or a video that I narrate.'),
      state.filming ? group('', row({ mark: icon(...ICONS.clapper), title: 'I’m filming the steps', sub: 'Do it once, slowly. What you say out loud is told at that step. Say “that’s it” at the end.', acts: [button('Discard', () => attempt(() => call('cancel')), 'quiet'), button('That’s it', () => attempt(() => call('stop')), 'main')] }))
        : state.busy ? group('', row({ mark: icon(...ICONS.clapper), title: state.busy, sub: 'It is there in a moment.' }))
          : state.canWatch && h('div', { class: 'bar' }, about, button('Start filming', begin, 'flow')),
      undo(['tutorial']),
      state.list.length ? [h('h2', { class: 'h2' }, 'Your tutorials'), h('div', { class: 'tut-list' }, state.list.map(tile))]
        : !state.filming && !state.busy && group('', empty('No tutorial yet', 'Do something once, and you get its steps with a picture for each.', { ghost: [[icon(...ICONS.clapper), 'How to export a PDF'], [icon(...ICONS.clapper), 'How to book a room']] })),
      notes('Good to know', [
        [icon(...ICONS.mic), 'Just say it', '“Make a tutorial of this.” Afterwards: “take the last step out”, “call it …”, “make a video of it”.'],
        [icon(...ICONS.lock), 'Passwords stay out', 'Boxes for passwords are painted over before a picture is saved. Private windows and password managers are not filmed.'],
        [icon(...ICONS.page), 'Yours to give away', 'The page is one file that opens anywhere and prints well, and it is free. Only my voice in a video costs something, and you see how much beforehand.']])].flat();
  }

  function draw() {
    const t = open && state.list.find((x) => x.id === open), at = document.activeElement?.getAttribute?.('aria-label'), caret = document.activeElement?.selectionStart, typed = document.activeElement?.value;
    if (open && !t) open = '';
    el.replaceChildren(...(t ? oneOf(t) : everything()).filter(Boolean));
    if (!at || !el.contains || document.activeElement?.getAttribute?.('aria-label') === at) return;
    const same = [...el.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === at);
    if (!same) return;
    // Typing goes on where it was.
    if (typeof typed === 'string' && 'value' in same && same.matches('input, textarea')) same.value = typed;
    same.focus({ preventScroll: true });
    if (typeof caret === 'number') same.setSelectionRange?.(caret, caret);
  }

  on((data) => {
    if (data.trouble) toast(data.trouble);
    if (data.filmed) toast('Your video is ready.');
    if (data.show) (open = data.show), (covering = ''), scroll();
    // Only how far the video is: the rest of the page stays as it is, and so does what is being typed.
    if (data.list) {
      const { making } = data, bar = el.querySelector('.tut-far'), far = making && Math.round(making.part * 100);
      const same = bar && making && state.making?.id === making.id && state.making.stage === making.stage && JSON.stringify({ ...data, making: 0 }) === JSON.stringify({ ...state, making: 0, show: undefined });
      state = data;
      if (same) return void ((bar.value = far), making.stage === 'film' && (bar.previousSibling.textContent = `${far} percent. You can go on with something else.`));
      draw();
    }
  });
  draw();
  return () => eyes.disconnect();
}
