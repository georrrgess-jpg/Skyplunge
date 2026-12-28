// Read a window in another language: the open windows stand here as small pictures, and a press on one translates it where it
// is. The pictures are made on this PC and are gone with the page. The board beside them is an example of what one gets.
import { ICONS } from '../icons.js';

/** A departure board in Spanish that turns into English line by line. Pointing at a line shows the original, as in a real window. */
function board({ h, icon, button }) {
  const pairs = [];
  const say = (es, en, kind = '') => {
    const el = h('span', { class: `tr-pair ${kind}`.trim() }, h('span', { lang: 'es' }, es), h('span', { lang: 'en' }, en));
    pairs.push(el);
    return el;
  };
  const line = (at, to, es, en, kind) => h('div', { class: 'tr-line' }, h('time', {}, at), h('b', {}, to), say(es, en, kind));
  const face = h('div', { class: 'tr-board', role: 'img', 'aria-label': 'An example: a departure board in Spanish turns into English' },
    h('div', { class: 'tr-over' }, icon(...ICONS.globe), say('Próximas salidas', 'Next departures')),
    line('10:24', 'Sevilla', 'En hora', 'On time', 'good'), line('10:40', 'Córdoba', 'Con retraso', 'Delayed', 'late'), line('11:05', 'Granada', 'Andén 3', 'Platform 3'),
    h('p', {}, say('Compre su billete antes de subir', 'Buy your ticket before you board')));
  let timers = [];
  const stop = () => (timers.forEach(clearTimeout), (timers = []));
  function run() {
    stop();
    for (const p of pairs) p.classList.remove('done');
    pairs.forEach((p, i) => timers.push(setTimeout(() => p.classList.add('done'), 1300 + i * 380)));
  }
  run();
  return { stop, el: h('figure', { class: 'tr-example tr-sample' }, face, h('figcaption', {}, h('span', {}, 'An example. Point at a line to see the original.'), button('Again', run, 'quiet'))) };
}

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, button, letter, select, section, notes, row, note, fold } = ui;
  let state = await call('enter'), gone = false, asked = 0, chosen = '';
  const { session } = state, ask = (action, data) => call(action, { session, ...data });
  const example = board(ui);
  const trouble = note('', 'bad'), said = trouble.querySelector('span');
  const wrong = (text = '') => ((said.textContent = text), (trouble.hidden = !text));
  trouble.setAttribute('role', 'status');

  // --- the windows that are open -----------------------------------------------------------------------------------
  const grid = h('div', { class: 'tr-windows' });
  function card(w) {
    const face = h('span', { class: 'tr-face', 'aria-hidden': 'true' }, letter(w.app));
    const b = h('button', { class: 'tr-window', title: w.name, 'aria-label': `Translate ${w.name}`, disabled: state.active, onclick: () => start(w, b) }, face, h('b', {}, w.name), h('small', {}, w.app));
    ask('picture', { id: w.id }).then((src) => src && !gone && face.replaceChildren(h('img', { src, alt: '' }))).catch(() => {});
    return b;
  }
  async function windows() {
    if (gone || !state.windows || !state.key || state.active) return;
    const mine = ++asked, list = await ask('choices').catch(() => null);
    if (gone || !list || mine !== asked) return; // the page was not in front: it looks again when it is
    grid.replaceChildren(...(list.length ? list.map(card) : [ui.empty('No window to translate yet', 'Open the page, letter or program that you want to read, then come back here.', { mark: icon(...ICONS.window) })]));
  }
  async function start(w, b) {
    wrong();
    chosen = w.name;
    try {
      const next = await ui.busy(b, () => ask('start', { language: state.language, id: w.id }));
      show(next);
      if (!next.active) wrong(next.answer);
    } catch (e) {
      if (gone) return;
      wrong(e.message);
      windows();
    }
  }

  // --- the language, and what is going on --------------------------------------------------------------------------
  const into = select('Translate into', state.languages.map((x) => [x, x]), state.language, async (language) => {
    wrong();
    try { show(await ask('language', { language })); } catch (e) { wrong(e.message); show(state); }
  });
  const status = h('span', { role: 'status' }), title = h('b', {});
  const running = h('section', { class: 'card tr-running', hidden: true }, h('span', { class: 'mark' }, icon(...ICONS.translation)), h('div', { class: 'grow' }, title, status),
    button('Stop', async () => { try { show(await ask('stop')); windows(); } catch (e) { wrong(e.message); } }, 'main'));

  // --- everything else ----------------------------------------------------------------------------------------------
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  const readable = (tag) => { try { return (tag && names.of(tag)) || 'What Windows uses'; } catch { return tag; } };
  const packs = h('span', { class: 'tr-packs' }), letters = row({ mark: icon(...ICONS.text), title: 'If letters come out wrong', sub: 'Tell me the language of the original. Windows reads with the languages that you have installed.', acts: [packs] });
  const how = fold('How it works',
    notes('', [
      [icon(...ICONS.shield), 'What goes out', 'Windows reads the picture on this PC. Only the words go to OpenAI, once, and that costs a little. The picture itself stays here and is not kept.'],
      [icon(...ICONS.lock), 'What I leave alone', 'Private windows, password boxes and games. Anything else that can be read is translated, so look at the window before you start.'],
      [icon(...ICONS.hand), 'While you read', 'The window works as always. Say “keep going” and I translate what comes when you scroll, until you switch windows or say stop.'],
    ]), h('div', { class: 'card' }, letters));
  how.addEventListener('toggle', async () => {
    if (!how.open || packs.firstChild) return;
    try {
      const all = await ask('packs');
      if (!gone) packs.replaceChildren(select('Language of the original', ['', ...all].map((tag) => [tag, readable(tag)]), state.source || '', async (source) => { try { show(await ask('source', { source })); } catch (e) { wrong(e.message); } }));
    } catch (e) { if (!gone) letters.querySelector('.sub').textContent = e.message; }
  });

  const which = section('Press a window to read it', { act: h('div', { class: 'acts tr-into' }, h('span', { 'aria-hidden': 'true' }, 'Into'), into) }, grid);
  which.classList.add('tr-setup'); // the guide points at it
  const missing = !state.windows ? ui.empty('Only on Windows', 'I read the words with the text recognition of Windows, which is not there on this computer.', { mark: icon(...ICONS.window) })
    : !state.key && ui.empty('I need your OpenAI key first', 'It is a minute’s work in Settings. After that you only pay for the words that I translate.', { mark: icon(...ICONS.key), act: button('Open Settings', () => go('settings', 's-key'), 'main') });
  const body = h('div', { class: 'tr-split' }, missing || which, example.el);
  el.append(h('div', { class: 'translation-home' },
    head('Translate a window', 'Read it in your language, right where it is. Or say “Translate this window”.'),
    trouble, running, body, how));

  function show(data) {
    if (gone) return;
    state = { ...state, ...data };
    running.hidden = !state.active;
    body.hidden = state.active;
    title.textContent = chosen ? `I’m translating “${chosen}”` : 'I’m translating a window';
    status.textContent = state.stage || state.status || `Into ${state.language}`;
    into.value = state.language;
    into.disabled = state.active;
    for (const b of grid.querySelectorAll('.tr-window')) b.disabled = state.active;
    if (!state.active && data.status) wrong(data.status);
  }
  on((data) => {
    const was = state.active;
    show(data);
    if (was && !state.active) windows();
  });
  wrong();
  show(state);
  await windows();
  // Windows come and go while this page is behind them.
  addEventListener('focus', windows);
  function leave() {
    if (gone) return;
    gone = true;
    example.stop();
    grid.replaceChildren();
    removeEventListener('focus', windows);
    removeEventListener('pagehide', leave);
    ask('leave').catch(() => {});
  }
  addEventListener('pagehide', leave);
  return leave;
}
