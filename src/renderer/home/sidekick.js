// Manage local notes and confirm a running game. Only a direct question in
// the game can ask for a picture, never a button on this page.
import { ICONS } from '../icons.js';

export async function mount(el, { call, on, ui, go }) {
  const { h, head, icon, button, acts, labelled, dialog, toast } = ui;
  let state = await call('enter'), closeBox, gone = false, version = 0;
  const { session, limits } = state, ask = (name, data) => call(name, { session, ...data });
  const shell = h('div', { class: 'sidekick-home' });
  const status = h('p', { role: 'status', class: 'sk-status' });
  const note = (text) => h('p', { class: 'sk-note' }, text);
  const label = (id, text) => h('span', { class: 'sk-label' }, icon(...ICONS[id]), text);
  const option = (value, text) => h('option', { value }, text);
  const act = (name, run, kind) => button(name, async (e) => {
    const b = e.currentTarget;
    if (b.disabled || b.hasAttribute('aria-busy') || gone) return;
    try { await ui.busy(b, () => run(e)); }
    catch (err) { if (!gone) toast(err.message); }
  }, kind);
  const show = (next) => {
    if (gone) return;
    version++;
    state = next;
    draw();
  };
  async function refresh() {
    const check = ++version;
    try {
      const next = await ask('view');
      if (!gone && check === version && !closeBox) show(next);
    } catch (e) { if (!gone) toast(e.message); }
  }
  const box = (options) => {
    if (gone || closeBox) return;
    closeBox = dialog({ ...options, immediate: true, onclose: () => { closeBox = null; } });
  };
  const cancel = (close) => button('Cancel', () => close(), 'quiet');
  function choose(list) {
    const choice = h('select', { class: 'input' }, option('', 'Choose a window'), list.map((g) => option(g.token, g.title)));
    const name = h('input', { class: 'input', maxlength: limits.name, placeholder: 'Full game title', autocomplete: 'off' });
    const mode = h('select', { class: 'input' }, option('', 'Choose a mode'), option('solo', 'Single-player'), option('competitive', 'Competitive or online'));
    const check = h('input', { type: 'checkbox' });
    const confirm = h('label', { class: 'sk-check' }, check, 'I’m playing solo in a borderless window. I’ll pause Game sidekick before joining online play.');
    const reason = note(''), error = h('p', { role: 'alert', class: 'sk-error' });
    let save;
    const selected = () => list.find((g) => g.token === choice.value);
    function valid() {
      const solo = mode.value === 'solo';
      confirm.hidden = !solo;
      save.disabled = !selected() || !name.value.trim() || !mode.value || (solo && !check.checked);
      reason.textContent = selected()?.locked ? 'This looks like online play. I’ll stay quiet and take no pictures.' :
        solo ? 'Select this window again after restarting a game that supports multiplayer or one you added yourself.' :
          mode.value ? 'I’ll stay quiet and take no pictures in this game.' : 'I skip browser tabs, launchers and private windows.';
    }
    function changed() {
      const game = selected();
      error.textContent = '';
      name.value = game?.name || '';
      name.disabled = !game || !!game.name;
      mode.value = game?.locked || game?.mode === 'competitive' ? 'competitive' : '';
      mode.disabled = !game || !!game.locked;
      check.checked = false;
      valid();
    }
    choice.addEventListener('change', changed);
    name.addEventListener('input', valid);
    mode.addEventListener('change', () => { check.checked = false; valid(); });
    check.addEventListener('change', valid);
    const reload = act('Refresh list', async () => {
      list = await ask('windows');
      choice.replaceChildren(option('', list.length ? 'Choose a window' : 'No eligible windows'), ...list.map((g) => option(g.token, g.title)));
      changed();
      choice.focus();
    });
    box({
      title: 'Choose an open game',
      text: 'Start the game first, then select its window. Checking this list stays on your PC and takes no pictures.',
      first: choice,
      body: h('div', { class: 'sk-form' }, h('div', { class: 'sk-choice' }, labelled('Game window', choice), reload),
        labelled('Game name', name), labelled('Play mode', mode), reason, confirm, error),
      acts: (close) => {
        save = act('Save game', async () => {
          try {
            const next = await ask('register', { token: choice.value, name: name.value, mode: mode.value, confirmed: check.checked });
            close();
            show(next);
            toast(mode.value === 'solo' ? 'Saved. Return to the game to ask for help.' : 'Saved. Game sidekick will stay quiet.');
          } catch (e) { error.textContent = e.message + ' Refresh the list to try again.'; }
        }, 'main');
        if (!list.length) choice.firstChild.textContent = 'No eligible windows';
        changed();
        return acts({ quiet: cancel(close), main: save });
      },
    });
  }
  function edit(game) {
    const build = h('textarea', { class: 'input', maxlength: limits.build, rows: 2, placeholder: 'Archer, light armor, frost damage', autocomplete: 'off' }, game.build);
    const progress = h('textarea', { class: 'input', maxlength: limits.progress, rows: 2, placeholder: 'Find the tower key before crossing the bridge', autocomplete: 'off' }, game.progress);
    const locked = game.mode === 'competitive';
    const quiet = h('input', { type: 'checkbox', checked: locked, disabled: locked });
    const old = [...game.tips].reverse().map((tip) => h('li', {}, h('b', {}, tip.level, tip.topic && ' · ' + tip.topic),
      h('p', {}, tip.text), tip.source && h('small', {}, 'Guide from ' + tip.source)));
    const error = h('p', { role: 'alert', class: 'sk-error' });
    box({
      title: game.name, first: build,
      text: [game.place, game.quest].filter(Boolean).join(' · ') || 'These notes belong to this game only.',
      body: h('div', { class: 'sk-form' }, labelled('My build', build), labelled('My progress', progress),
        h('label', { class: 'sk-check' }, quiet, 'Stay quiet for competitive or online play'),
        note(locked ? 'To play solo again, choose the running game window and confirm its mode.' : 'Say “remind me what I was doing” to hear a recap without a new picture.'),
        old.length > 0 && h('details', {}, h('summary', {}, 'Previous guidance (' + old.length + ')'), h('ol', { class: 'sk-tips' }, old)), error),
      acts: (close) => acts({ quiet: cancel(close), main: act('Save notes', async () => {
        try {
          const next = await ask('save', { id: game.id, at: game.at, build: build.value, progress: progress.value, quiet: quiet.checked });
          close();
          show(next);
          toast('Game notes saved on this PC.');
        } catch (e) { error.textContent = e.message; }
      }, 'main') }),
    });
  }
  function forget(game) {
    box({
      title: 'Forget ' + game.name + '?',
      text: 'Remove this registration, build, progress and previous guidance from this PC. You can’t undo this.',
      acts: (close) => acts({ quiet: cancel(close), main: act('Forget game', async () => {
        const next = await ask('forget', { id: game.id });
        close();
        show(next);
        toast('Game forgotten.');
      }, 'danger') }),
    });
  }
  function draw() {
    const pause = act(state.paused ? 'Resume sidekick' : 'Pause sidekick', async () => {
      show(await ask('pause', { paused: !state.paused }));
      shell.querySelector('.page-head button')?.focus();
    });
    status.textContent = state.status || (state.paused ? 'Paused. No pictures or guidance until you resume.' : '');
    const add = act('Choose game', async () => choose(await ask('windows')), 'flow');
    const level = (number, name, text) => h('li', {}, h('span', {}, number), h('div', {}, h('b', {}, name), note(text)));
    const intro = h('section', { class: 'card sk-intro' },
      h('div', { class: 'sk-first' }, label('sidekick', 'Single-player · Borderless'),
        h('h2', {}, 'Say “I’m stuck”'),
        note('With your game in front, I’ll check one picture and search for your quest. I’ll start with the smallest clue.'),
        h('div', { class: 'sk-buttons' }, add, !state.key && button('Add OpenAI key', () => go('settings'), 'quiet'))),
      h('ol', { class: 'sk-levels' }, level(1, 'Nudge', 'One thing to notice'), level(2, 'Say “hint”', 'A clearer next step'), level(3, 'Say “answer”', 'The solution, when you want it')));
    const rows = state.games.map((game) => ui.row({
      title: game.name, mark: icon(...ICONS[game.mode === 'competitive' ? 'lock' : 'sidekick']),
      sub: game.mode === 'competitive' ? 'Quiet for online play' : [game.place, game.quest || game.progress || game.build].filter(Boolean).join(' · ') || 'Single-player',
      acts: [button('Notes', () => edit(game)), button('Forget', () => forget(game), 'quiet')],
    }));
    const library = rows.length ? ui.group('Your games', ...rows) : note('Supported solo games appear here after your first clue. For a new game or one with multiplayer, choose its window first.');
    const privacy = h('section', { class: 'sk-privacy' }, label('shield', 'Only when you ask'),
      note('“Weak spot?” and “Is this sword better?” each use one picture too. Hints, answers and recaps use no new pictures.'),
      note('OpenAI gets the requested picture, then game details and relevant notes for guidance. Searches and model calls use your API credit. Pictures aren’t saved.'),
      note('I stay quiet in competitive matches. I never read game memory, inject into a game or press keys.'));
    shell.replaceChildren(head('Game sidekick', 'Get a short spoken clue while you play.', pause), status, intro,
      ...(!state.memory ? [note('Memory is off. Automatic game notes and recaps are paused.')] : []),
      ...(!state.windows ? [note('Game pictures require Windows.')] : []), library, privacy);
  }
  on((event) => {
    if (gone) return;
    status.textContent = event?.status || '';
    if (!closeBox) refresh();
  });
  draw();
  el.append(shell);
  function leave() {
    if (gone) return;
    gone = true;
    closeBox?.();
    shell.replaceChildren();
    window.removeEventListener('pagehide', leave);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  return leave;
}
