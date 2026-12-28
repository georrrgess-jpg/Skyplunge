// Help in a game, a part of the page Play: the games so far, and a new one. Nothing here takes a picture, that is only done by
// what one says in the game itself. What one wrote down about a game is shown in a private visit, which ends with the dialog.
import { ICONS } from '../icons.js';

export async function games({ ask: other, ui, go }) {
  const { h, icon, button, acts, row, rows, group, section, notes, note, field, input, area, dialog, sure, toast, ago, letter } = ui;
  const ask = (name, data) => other('sidekick', name, data);
  let state = await ask('list'), gone = false, closeBox = null, session = null;
  const el = h('div', { id: 'games' });

  /** One visit for one dialog: his window cannot be read or recorded meanwhile. */
  async function visit(open) {
    if (gone || closeBox) return;
    closeBox = () => {}; // a second press meanwhile opens nothing
    try {
      const seen = await ask('enter');
      session = seen.session;
      const own = (name, data) => ask(name, { session, ...data });
      closeBox = open(await own('view'), own, seen.limits, end) || (() => {});
    } catch (e) { end(); toast(e.message); }
  }
  function end() {
    closeBox = null;
    if (session) ask('leave', session).catch(() => {});
    session = null;
    refresh();
  }
  /** Something that can go wrong at a field is said there, and the dialog stays open. */
  function wrong() {
    const p = note('', 'bad');
    p.setAttribute('role', 'alert');
    p.hidden = true;
    return Object.assign(p, { say: (words = '') => { p.querySelector('span').textContent = words; p.hidden = !words; } });
  }
  const saves = (words, run, error) => {
    const b = button(words, () => ui.busy(b, run).catch((e) => gone || error.say(e.message)), 'main');
    return b;
  };

  const add = () => visit((_, own, limits, onclose) => {
    let list = [], token = '', mode = '', save;
    const error = wrong(), found = h('div', { class: 'pl-found' }), selected = () => list.find((g) => g.token === token);
    const name = input({ maxlength: limits.name, placeholder: 'What is it called?', autocomplete: 'off', oninput: () => check() }), named = field('Name of the game', name);
    const how = h('div', {});
    const small = note('', 'safe'), words = small.querySelector('span');
    function check(again) {
      const game = selected();
      named.hidden = !game || !!game.name;
      how.hidden = !game || game.locked;
      how.replaceChildren(ui.seg('How you play', [['solo', 'I play alone'], ['competitive', 'With or against others']], mode, (v) => ((mode = v), check(true))));
      if (!mode) how.querySelector('button').tabIndex = 0;
      if (again === true) how.querySelector('[aria-checked=true]').focus();
      small.hidden = !game;
      words.textContent = game?.locked || mode === 'competitive' ? 'I stay quiet in this game and take no pictures, so that it’s fair for everybody.'
        : 'I only look when you ask me, one picture each time. Before you join others online, say “pause game help”.';
      if (save) save.disabled = !game || !mode || !(game.name || name.value.trim());
    }
    function draw() {
      found.replaceChildren(...(list.length ? list.map((g) => h('button', { class: 'pl-game', 'aria-pressed': String(g.token === token), onclick: () => {
        token = g.token;
        mode = g.locked ? 'competitive' : ''; // whether they play alone now, only they can say
        name.value = g.name;
        error.say();
        draw();
        check();
      } }, letter(g.name || g.title), h('span', {}, h('b', {}, g.name || g.title), g.name && g.name !== g.title && h('small', {}, g.title)), g.token === token && icon(...ICONS.check)))
        : [ui.empty('I see no game', 'Start it in a borderless window, then look again. I leave out browsers, launchers and private windows.', { mark: icon(...ICONS.sidekick) })]));
    }
    const look = () => own('windows').then((all) => { list = all; token = ''; draw(); check(); }, (e) => gone || error.say(e.message));
    const close = dialog({
      title: 'Which game are you playing?', text: 'Start it first, then press it here. I look at the names of your windows and take no picture.', immediate: true, onclose,
      body: h('div', { class: 'pl-form' }, found, named, how, small, error),
      acts: (shut) => {
        save = saves('Add', async () => {
          const next = await own('register', { token, name: name.value || selected()?.name, mode, confirmed: mode === 'solo' });
          shut();
          toast(next.games.find((g) => g.id === next.selected)?.mode === 'competitive' ? 'Added. I’ll stay quiet there.' : 'Added. Go back to your game and say “I’m stuck”.');
        }, error);
        return acts({ away: button('Look again', look), quiet: button('Cancel', () => shut()), main: save });
      },
    });
    draw();
    check();
    look();
    return close;
  });

  const open = (id) => visit((seen, own, limits, onclose) => {
    const game = seen.games.find((g) => g.id === id);
    if (!game) return void onclose();
    const error = wrong(), locked = game.mode === 'competitive';
    const progress = area({ value: game.progress, maxlength: limits.progress, rows: 2, placeholder: 'Looking for the tower key' });
    const build = area({ value: game.build, maxlength: limits.build, rows: 2, placeholder: 'Archer, light armor, frost damage' });
    let quiet = locked;
    const old = [...game.tips].reverse();
    return dialog({
      title: game.name, text: [game.place, game.quest].filter(Boolean).join(' · ') || 'What you write here makes my clues fit better.', immediate: true, onclose,
      body: h('div', { class: 'pl-form' }, field('Where you are', progress), field('Your character', build),
        locked ? note('I stay quiet in this game. If you play it alone now, add it once more.', 'safe') : group('', ui.switchRow({ title: 'Stay quiet in this game', sub: 'For matches with others', on: false, change: (on) => { quiet = on; } })),
        old.length > 0 && ui.fold(`Earlier clues (${old.length})`, h('ol', { class: 'pl-clues' }, ...old.map((t) => h('li', {}, h('b', {}, [t.level[0].toUpperCase() + t.level.slice(1), t.topic].filter(Boolean).join(' · ')), h('p', {}, t.text), t.source && h('small', {}, `From ${t.source}`))))), error),
      acts: (shut) => acts({ quiet: button('Cancel', () => shut()), main: saves('Save', async () => {
        await own('save', { id: game.id, at: game.at, build: build.value, progress: progress.value, quiet });
        shut();
        toast('Saved on this PC.');
      }, error) }),
    });
  });
  /** Anything that changes what is kept needs his window in front, and so a visit. */
  async function change(name, data) {
    try {
      session = (await ask('enter')).session;
      await ask(name, { session, ...data });
    } catch (e) { toast(e.message); }
    end();
  }

  /** One stop of the Tab key for all of them. */
  const listOf = (box) => (rows(box, ':scope > .row, :scope > .card > .row'), box);
  function draw() {
    const paused = state.paused && row({ mark: icon(...ICONS.pause), title: 'Help in games is paused', sub: 'You asked me to stop. I take no pictures until you want me back.', acts: [button('Go on', () => change('pause', { paused: false }))] });
    const running = state.busy && !state.paused && row({ mark: icon(...ICONS.eye), title: 'I’m helping you right now', sub: 'A clue is on its way, or on your screen.', acts: [button('Stop', () => ask('stop').then(refresh))] });
    const list = state.games.map((g) => row({ mark: letter(g.name), title: g.name, sub: g.mode === 'competitive' ? 'I stay quiet here' : [g.clues ? `${g.clues} clue${g.clues === 1 ? '' : 's'} so far` : 'No clue yet', ago(g.at)].join(' · '),
      acts: [ui.keyed('Enter', button('Notes', () => open(g.id))), sure('Forget', 'Your notes and the clues go too.', 'Forget it', () => change('forget', { id: g.id }), { kind: 'quiet' })] }));
    el.replaceChildren(...[section('Stuck in a game?', { text: 'Say it while you play. I look at the game once, find a guide, and tell you as little as you need.', act: button('Add a game', add) },
      !state.windows && note('I can only see games on Windows.', 'wait'),
      !state.key && note('I need your OpenAI key for this.', 'wait', ui.link('Open Settings', () => go('settings', 's-key'))),
      !state.memory && note('Memory is off, so I keep no notes about games.', 'wait'),
      (paused || running) && group('', paused, running),
      h('div', { class: 'pl-levels' }, ...[['“I’m stuck”', 'One thing to look at'], ['“Hint”', 'What to do next'], ['“Answer”', 'The whole solution']].map(([say, what], i) => h('div', {}, h('span', { 'aria-hidden': 'true' }, String(i + 1)), h('b', {}, say), h('p', {}, what))))),
    list.length > 0 && listOf(group('Your games', ...list))].filter(Boolean));
  }
  async function refresh() {
    if (gone) return;
    try { state = await ask('list'); } catch { return; }
    if (!gone && !closeBox) draw();
  }
  draw();
  const leave = () => {
    if (gone) return;
    gone = true;
    closeBox?.();
    removeEventListener('pagehide', leave);
    if (session) ask('leave', session).catch(() => {});
  };
  addEventListener('pagehide', leave);
  return { el, refresh, leave, about: notes('In a game', [
    [icon(...ICONS.shield), 'What goes out', 'One picture of the game, when you ask, and what you noted about it. It goes to OpenAI, costs a little and is not kept. “Hint” and “Answer” need no new picture.'],
    [icon(...ICONS.lock), 'Fair to others', 'I stay quiet in online matches. I never read the memory of a game, change it, or press a key.'],
  ]) };
}
