// The page about what can stand on the screen: five things to start with a word, every kind of
// widget as it looks, the ones that are kept, and the look that new ones get.
import { ICONS } from '../icons.js';
import { SIGN, dress, fit, frame, icon as sign } from '../widgets/kinds.js';
import { lookSheet } from '../widgets/look.js';
import { isLight } from '../themes.js';

const FIVE = [
  ['morning', 'sun', 'Start your day', '“Start my day”', 'The weather, your calendar, what is to do, and a morning list that is new every day.'],
  ['meeting', 'text', 'Run a meeting', '“Start a meeting for 30 minutes”', 'A quiet clock, agenda, notes and action items. “Wrap up the meeting” copies a summary and files what is to do.'],
  ['focus', 'eye', 'Get one thing done', '“Help me focus on my report”', 'Work and breaks in turn, 25 minutes and 5. It counts how long you really worked today.'],
  ['cook', 'flow', 'Cook with free hands', '“Let’s cook”', 'Tell me the dish. You get ingredients, steps to tick by voice, and a timer for each pot.'],
  ['evening', 'check', 'Close the day', '“Wrap up my day”', 'What you got done, and what is left over moves to tomorrow’s list.'],
];
const at = Date.now();
const day = (back) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// What is on the likenesses, and what one says to get the real one. A test holds each beside the real widget.
export const GALLERY = [
  ['quick', 'quick', 'Desktop tools', '“Pin my desktop tools”', { title: 'Desktop tools', data: { shortcuts: [['paper', 'Morning paper'], ['dinner', 'Dinner planner'], ['shopping', 'Groceries'], ['finish', 'Fill in the rest']] } }],
  ['list', 'list', 'Checklist', '“Make a packing list with socks and a charger”', { title: 'Packing', data: { items: [['Passport', 1], ['Charger', 1], ['Sunscreen'], ['Something to read']].map(([text, done], i) => ({ id: String(i), text, done: done ? at : 0 })) } }],
  ['timer', 'timer', 'Timer', '“Set a timer for 5 minutes”', { title: 'Pasta', data: { ms: 480e3, ends: null, left: 312e3 } }],
  ['focus', 'focus', 'Pomodoro', '“Pomodoro, 50 minutes and 10 minutes break”', { title: 'Focus', data: { goal: '', work: 25, rest: 5, long: 0, rounds: 4, round: 2, mode: '', phase: 'work', ends: 0, left: 1122e3, minutes: {} } }],
  ['stopwatch', 'stopwatch', 'Stopwatch', '“Start a stopwatch”, then “lap”', { title: 'Stopwatch', data: { from: 0, sum: 83420, laps: [41200] } }],
  ['note', 'note', 'Sticky note', '“Make a yellow sticky note that says call Ana”', { title: 'Note', look: { colour: '#ffd84d', paper: 'colour', font: 'hand' }, data: { text: 'Call Ana about Friday' } }],
  ['water', 'counter', 'Water', '“I drank a glass of water”', { title: 'Water', look: { colour: '#3fd3f2' }, data: { rows: [{ name: '', n: 5 }], goal: 8, unit: 'glasses' } }],
  ['score', 'counter', 'Scorekeeper', '“Keep score for Ana and Ben”', { title: 'Score', data: { rows: [{ name: 'Ana', n: 7 }, { name: 'Ben', n: 5 }], goal: 0, unit: '' } }],
  ['habits', 'habits', 'Habits', '“Track my habits: reading and stretching”', { title: 'Habits', data: { rows: [{ id: 'a', name: 'Reading', streak: 4, days: [0, 1, 2, 3, 5].map(day) }, { id: 'b', name: 'Stretching', streak: 1, days: [0, 2, 4, 5].map(day) }] } }],
  ['clock', 'clock', 'World clock', '“Show me the time in Tokyo and London”', { title: 'Clock', data: { zones: [{ name: 'Tokyo', zone: 'Asia/Tokyo' }, { name: 'London', zone: 'Europe/London' }] } }],
  ['progress', 'progress', 'Progress', '“Put a progress bar for my essay at 40 percent”', { title: 'Essay', data: { value: 40, goal: 100, unit: '' } }],
  ['cards', 'cards', 'Flashcards', '“Make flashcards for Spanish verbs”', { title: 'Spanish', data: { cards: [{ id: 'a', front: 'to run', back: 'correr', box: 1 }, { id: 'b', front: 'to eat', back: 'comer', box: 0 }], at: 0, turned: false } }],
  ['week', 'table', 'Weekly timetable', '“Make a weekly schedule”, then “math on Monday at 9”', { title: 'My week', data: { week: true, cols: ['', 'Mon', 'Tue'], rows: [['9:00', 'Math', ''], ['10:00', '', 'Biology'], ['11:00', 'English', 'Gym']] } }],
  ['weather', 'weather', 'Weather', '“Put the weather on my screen”', { title: 'Weather', data: { place: '', card: { type: 'weather', icon: 'partly', temp: 71, hi: 75, lo: 60, wet: 10, place: 'Austin' } } }],
  ['clips', 'clips', 'Clipboard shelf', '“Open my clipboard shelf”', { title: 'Copied', data: { items: [{ id: 'a', pin: true, sort: 'text', text: '221 Harbor Street, Boston' }, { id: 'b', at: at - 9e4, sort: 'link', text: 'metmuseum.org/art/collection' }, { id: 'c', at: at - 6e5, sort: 'text', text: 'Thanks, Friday works for me' }] } }],
  ['convert', 'convert', 'Converter', '“Open a currency converter”', { title: 'Converter', data: { group: 'length', from: 'mi', to: 'km', value: 26.2, table: { money: { name: 'Money' }, length: { name: 'Length', units: [['mi', 'Miles', 1609.344], ['km', 'Kilometers', 1000]] }, weight: { name: 'Weight' }, heat: { name: 'Heat' } } } }],
  ['pc', 'pc', 'This PC', '“Put my PC status on my screen”', { title: 'This PC', data: { busy: 0.18, top: '', memory: { used: 10.4, all: 16 }, disk: { free: 212, all: 512 }, net: 'Home network', up: 'On for 3 days' } }],
  ['month', 'month', 'Calendar', '“Put a calendar on my screen”', { title: 'Calendar', data: { at: '', busy: [] } }],
  ['countdown', 'countdown', 'Countdown', '“Countdown to June 5”', { title: 'Holiday', data: { at: at + 12 * 864e5, whole: true, from: at - 18 * 864e5 } }],
  ['pick', 'pick', 'Coin, dice, choices', '“Pick one: pizza, sushi or tacos”', { title: 'Dice', data: { at: 1, mode: 'dice', sides: 6, n: 2, stay: true, result: [6, 3], options: [] } }],
];

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, row, button, empty, toast, keyed, dialog, acts } = ui;
  let v = await call('list');
  const stop = [];
  const act = async (name, data) => {
    try {
      return await call(name, data);
    } catch (e) {
      toast(e.message);
    }
  };

  /** A widget that is only looked at, in the frame that the real one has. */
  function likeness(kind, { title, data, look = {} }) {
    const { el: card, title: name, kind: made } = frame(kind, { act() {}, type() {}, h12: () => v.h12 });
    name.textContent = title;
    card.inert = true;
    card.setAttribute('aria-hidden', 'true');
    const wear = () => dress(card, { ...v.base, ...look, size: 'm' }, !isLight());
    wear();
    made.set({ id: title, kind, title, look: v.base, data });
    /** As large as fits its place with some air around it, so that nothing of it is cut off. */
    const stand = () => {
      const { clientWidth, clientHeight } = card.parentElement;
      if (!clientWidth) return;
      fit(card, null);
      card.style.zoom = String(Math.min(0.8, (clientWidth - 24) / card.offsetWidth, (clientHeight - 28) / card.offsetHeight));
    };
    return { card, wear, stand };
  }

  // --- one more on the screen ---
  /** Puts it there, says so, and takes it back at a word. */
  async function add(what, title, data) {
    const id = await call('add', { what, ...data }), there = v.items.some((w) => w.id === id);
    toast(`${title} is on your screen`, id && ['Undo', () => act(there ? 'close' : 'remove', { id })]);
  }
  /** What two of them have to know first. The question stays open until it can be done. */
  function ask(title, text, yes, parts, first, read) {
    const said = h('div', { hidden: true }), fail = (e) => (said.replaceChildren(ui.note(e.message, 'bad')), said.hidden = false);
    dialog({ title, text, first, body: [...parts, said], acts: (close) => acts({
      quiet: button('Not now', () => close(), 'quiet'),
      main: button(yes, async () => {
        said.hidden = true;
        try {
          const [what, name, data] = read() || [];
          if (what) await add(what, name, data), close();
        } catch (e) { fail(e); }
      }, 'main'),
    }) });
  }
  function askDay() {
    const today = new Date(), pad = (n) => String(n).padStart(2, '0'), iso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const name = ui.input({ maxlength: '60', placeholder: 'Holiday' }), when = ui.input({ type: 'date', min: iso }), hour = ui.input({ type: 'time' });
    const day = ui.field('Day', when);
    ask('What shall I count down to?', '', 'Add it', [ui.field('Name (if you like)', name), ui.fields(day, ui.field('Time (if you like)', hour))], name, () => {
      if (!when.value) return void day.wrong('Pick the day first.');
      return ['countdown', name.value.trim() || 'Countdown', { title: name.value.trim(), day: when.value, time: hour.value }];
    });
  }
  function askPick() {
    let mode = 'dice', n = 2;
    const names = ui.area({ placeholder: 'Pizza\nSushi\nTacos', maxlength: '600' }), options = ui.field('What is there to choose from?', names, 'One on each line.');
    const many = ui.field('How many dice', ui.seg('How many dice', [1, 2, 3, 4, 5, 6].map((x) => [x, String(x)]), n, (x) => (n = x)));
    const show = () => ((many.hidden = mode !== 'dice'), (options.hidden = mode !== 'choice'), mode === 'choice' && names.focus());
    show();
    ask('What shall decide?', 'It stays on your screen, for as often as you like.', 'Add it', [ui.field('Kind', ui.seg('Kind', [['coin', 'A coin'], ['dice', 'Dice'], ['choice', 'Your own choices']], mode, (m) => ((mode = m), show()))), many, options], 'heading', () => {
      const all = names.value.split(/\s*[\n,;]\s*/).map((x) => x.trim()).filter(Boolean);
      if (mode === 'choice' && all.length < 2) return void options.wrong('Give me at least two.');
      return ['pick', { coin: 'The coin', dice: n > 1 ? 'Your dice' : 'The die', choice: 'Your choice' }[mode], { mode, n, options: all }];
    });
  }
  const NEEDS = { countdown: askDay, pick: askPick };
  const put = (what, title) => (NEEDS[what] ? NEEDS[what]() : add(what, what === 'timer' ? 'A timer for 5 minutes' : title).catch((e) => toast(e.message)));

  const five = h('div', { class: 'five' }, ...FIVE.map(([which, name, title, said, text]) => h('button', { class: 'tile start', onclick: () => act('start', { which }) },
    h('span', { class: 'mark' }, icon(...ICONS[name])), h('span', { class: 'title' }, title), h('p', {}, text), h('span', { class: 'said' }, said))));

  const shown = [];
  const gallery = h('div', { class: 'gallery' }, ...GALLERY.map(([what, kind, title, said, w]) => {
    const l = likeness(kind, w);
    shown.push(l);
    return h('div', { class: 'show' }, h('div', { class: 'likeness', onclick: () => put(what, title) }, l.card),
      h('div', { class: 'under' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, title), h('div', { class: 'sub' }, said)),
        h('button', { class: 'btn', 'aria-label': `Add ${title}`, onclick: () => put(what, title) }, 'Add')));
  }));

  const yours = h('h2', {}), box = h('div', { class: 'card' }), kept = h('section', { class: 'group' }, yours, box);
  function line(w) {
    const r = row({ mark: sign(SIGN[w.kind]), title: w.title, sub: w.sub, acts: [
      keyed('Delete', h('button', { class: 'icon-btn', title: 'Delete', 'aria-label': `Delete ${w.title}`, onclick: () => {
        ui.undone(r, `${w.title} is deleted`, () => act('restore', { id: w.id })); // gone at once, and back at a word
        act('remove', { id: w.id });
      } }, icon(...ICONS.bin))),
      keyed('Enter', button(w.open ? 'Hide' : 'Show', () => act(w.open ? 'close' : 'show', { id: w.id }))),
    ] });
    return r;
  }
  function keep() {
    const open = v.items.some((w) => w.open);
    yours.replaceChildren('Yours', v.items.length > 0 && (open || v.hidden) ? button(v.hidden ? 'Show them again' : 'Hide all', () => act('hide', { on: !v.hidden }), 'quiet') : '');
    ui.list(box, v.items, (w) => w.id, line, () => empty('Nothing here yet', 'Say “make a shopping list with milk and eggs”, or add one above.', { ghost: [[sign('list'), 'Shopping'], [sign('timer'), 'Pasta, 8 minutes']] }));
  }

  // --- the look of new ones ---
  const sample = likeness('list', { title: 'New ones look like this', data: { items: [{ id: '1', text: 'Pick a color', done: at }, { id: '2', text: 'Pick a font', done: at }, { id: '3', text: 'Say “make it blue” any time', done: 0 }] } });
  const change = async (name, data) => {
    if (name !== 'look') return;
    v.base = (await act('base', data)) || v.base;
    sheet.set({ look: v.base, data: {} });
    [sample, ...shown].forEach((x) => x.wear());
    if (data.all) toast('All of yours look like this now');
  };
  const sheet = lookSheet({ kind: '', look: v.base, data: {} }, { themes: v.env }, change);
  const looks = h('section', { class: 'group' }, h('h2', {}, 'How new ones look'), h('div', { class: 'card dress' }, h('div', { class: 'likeness' }, sample.card), h('div', { class: 'w sheet' }, sheet)));

  el.append(head('Widgets', 'Keep shortcuts, lists and clocks on your screen. Drag a title or use the arrow keys to move it. Press F2 on a title to rename it.'),
    group('Five to start with', five), group('All kinds', gallery), kept, looks);
  el.querySelectorAll('.group > .card:has(> .five, > .gallery)').forEach((c) => c.replaceWith(...c.children)); // these are cards themselves
  keep();
  on(async () => {
    const fresh = await call('list').catch(() => null);
    if (fresh) (v = fresh), keep();
  });
  // Their size depends on the room they have and on typefaces that come a little later.
  const stand = () => shown.forEach((x) => x.stand()), wide = new ResizeObserver(stand);
  wide.observe(gallery);
  document.fonts.ready.then(() => gallery.isConnected && stand());
  stop.push(() => wide.disconnect());
  const theme = new MutationObserver(() => [sample, ...shown].forEach((x) => x.wear()));
  theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });
  stop.push(() => theme.disconnect());
  return () => stop.forEach((fn) => fn());
}
