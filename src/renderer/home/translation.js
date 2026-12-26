// The little timetable is an offline example. No sample text, title or window
// choice crosses a service boundary, and opening the page starts no capture.
import { ICONS } from '../icons.js';

function sample({ h, icon }) {
  const pair = (a, b) => h('span', { class: 'tr-pair' }, h('span', { lang: 'en' }, a), h('span', { lang: 'es' }, b));
  const board = h('button', { class: 'tr-ticket', 'aria-label': 'Show the original Spanish example', 'aria-pressed': 'false' },
    h('span', { class: 'tr-cap' }, icon('M4 16V7c0-4 2-4 8-4s8 0 8 4v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3ZM4 11h16M12 4v7M8 15h.1m7.9 0h.1M8 19l-3 3m11-3 3 3'),
      pair('Next departure', 'Próxima salida'), h('time', {}, '10:24')),
    h('span', { class: 'tr-route' }, pair('Central Station', 'Estación Central')),
    h('span', { class: 'tr-platform' }, pair('Platform 3', 'Andén 3'), pair('On time', 'En hora')));
  board.onclick = () => {
    const show = board.getAttribute('aria-pressed') !== 'true';
    board.setAttribute('aria-pressed', String(show));
    board.setAttribute('aria-label', show ? 'Show the English translation' : 'Show the original Spanish example');
  };
  return h('div', { class: 'tr-sample' }, board,
    h('small', {}, icon('M5 3l15 10-7 1-3 7z'), 'Example · Point for Spanish'));
}

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, button, labelled, row, group } = ui;
  let state = await call('enter'), gone = false;
  const { session } = state, ask = (action, data) => call(action, { session, ...data });
  const status = h('p', { class: 'tr-status', role: 'status' });
  const note = (words) => h('p', { class: 'tr-note' }, words);
  const perform = (name, run, kind) => button(name, async ({ currentTarget: b }) => {
    if (b.hasAttribute('aria-busy')) return;
    status.textContent = '';
    try { await ui.busy(b, run); }
    catch (e) { if (!gone) status.textContent = e.message; }
  }, kind);
  const language = h('select', { class: 'input', autocomplete: 'off' },
    state.languages.map((name) => h('option', { value: name }, name)));
  language.onchange = async () => {
    language.disabled = true;
    try { show(await ask('language', { language: language.value })); }
    catch (e) { show(state); status.textContent = e.message; }
  };
  // Only ask Windows for its installed recognition packs if someone needs
  // to switch reader. Opening the page never starts an OCR worker.
  const names = new Intl.DisplayNames(['en'], { type: 'language' });
  const readable = (tag) => {
    if (!tag) return 'Windows default';
    try { return names.of(tag) || tag; } catch { return tag; }
  };
  const source = h('select', { class: 'input' });
  const more = h('summary'), reading = h('details', { class: 'tr-language' }, more,
    labelled('Reading language', source, 'If the letters look wrong, choose the language of the original. Windows lists installed text recognition packs.'));
  reading.ontoggle = async () => {
    if (!reading.open || source.options.length) return;
    source.disabled = true;
    try {
      const packs = await ask('packs');
      if (gone) return;
      source.replaceChildren(...['', ...packs].map((tag) => h('option', { value: tag }, readable(tag))));
      show(state);
    } catch (e) {
      reading.open = false;
      status.textContent = e.message;
    }
  };
  source.onchange = async () => {
    source.disabled = true;
    try { show(await ask('source', { source: source.value })); }
    catch (e) { show(state); status.textContent = e.message; }
  };
  const list = h('select', { class: 'input', autocomplete: 'off' });
  const translate = perform('Translate window', async () => {
    const id = list.value;
    if (!id) return;
    closeChoices();
    const result = await ask('start', { language: language.value, id });
    show(result);
    if (!result.active) status.textContent = result.answer;
  }, 'main');
  const choices = h('div', { class: 'tr-pick', hidden: true }, labelled('Window to bring forward', list),
    h('div', { class: 'tr-actions' }, translate, button('Cancel', () => { closeChoices(); pick.focus(); }, 'quiet')));
  function closeChoices() {
    choices.hidden = true;
    list.replaceChildren();
    pick.hidden = false;
  }
  const pick = perform('Choose a window', async () => {
    const available = await ask('choices');
    if (gone) return;
    if (!available.length) {
      status.textContent = 'Open the window you want to translate. Leave it visible, then choose again.';
      return;
    }
    list.replaceChildren(...available.map(({ name, id, app }) => h('option', { value: id }, name + ' · ' + app)));
    pick.hidden = true;
    choices.hidden = false;
    list.focus();
  }, 'main');
  const stop = perform('Stop translating', async () => show(await ask('stop')));
  const clear = perform('Clear cache', async () => {
    show(await ask('clear'));
    status.textContent = 'Cleared. Repeated lines can cost credit again.';
  }, 'quiet');
  const count = h('span');
  const setup = !state.windows ? note('Window translation currently needs Windows.') : !state.key ?
    button('Set up OpenAI in Settings', () => go('settings'), 'main') : [pick, choices, stop];
  const actions = h('div', { class: 'tr-setup' },
    h('h2', {}, 'Read it in place'),
    note('Choose a window or say “Translate this window”. Point to a line for the original. Click through to use the app.'),
    labelled('Translate into', language), state.windows && reading,
    note('Windows reads the picture locally. Bob sends recognized text to OpenAI for translation, which uses credit.'),
    ...[setup].flat(), status);
  const hero = h('section', { class: 'card tr-hero' }, actions, sample(ui));
  const details = group('While you read',
    row({ mark: icon('M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2'), title: '“Keep going”',
      sub: 'Translate new text as the view changes. The controls show what the last minute cost. Switch windows or choose Stop to finish.' }),
    row({ mark: icon(...ICONS.shield), title: 'One window at a time',
      sub: 'Private windows and password boxes are excluded. Other visible text can include personal details. Check the window before you start.' }),
    row({ mark: icon('M4 5a8 2 0 1 0 16 0 8 2 0 1 0-16 0v14c0 3 16 3 16 0V5M4 12c0 3 16 3 16 0'), title: count,
      sub: 'Bob reuses lines in the same language without another charge. The cache stays in memory until Bob rests or you clear it.', acts: [clear] }));
  el.append(h('div', { class: 'translation-home' }, head('Translate window', 'Keep your place in another language.'), hero, details));
  function show(data) {
    if (gone) return;
    state = { ...state, ...data };
    language.value = state.language;
    language.disabled = state.active;
    source.value = state.source || '';
    source.disabled = state.active || !source.options.length;
    more.textContent = 'Reading language · ' + readable(state.source);
    pick.disabled = state.active;
    stop.hidden = !state.active;
    if (state.active || data.cleared) closeChoices();
    clear.disabled = state.active || !state.cached;
    count.textContent = state.cached === 1 ? '1 line in memory' : state.cached + ' lines in memory';
    status.textContent = state.stage || state.status;
  }
  on(show);
  show(state);
  function leave() {
    if (gone) return;
    gone = true;
    list.replaceChildren();
    window.removeEventListener('pagehide', leave);
    ask('leave').catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  return leave;
}
