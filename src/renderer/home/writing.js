// Writing: one switch that stays on, and under it where words are suggested, by whom, and how they sound. Every
// change counts at once. The picture at the top is one to try: it needs no key, costs nothing and reads nothing.
import { ICONS } from '../icons.js';
import { mannerPart } from './writing-manner.js';

const PLACES = [
  ['word', 'Word', 'Your documents.'],
  ['outlook', 'Outlook', 'Mail you write, in the program and in the browser.'],
  ['gmail', 'Gmail', 'Mail you write, in your browser.'],
  ['notepad', 'Notepad', 'Your notes.'],
  ['other', 'Everywhere else', 'Chats, notes and the large boxes on web pages. Not where you write code, tables or commands.'],
];
const TRY = [
  ['Thanks for sending this over. I’ll', ' read it today and write back tomorrow.'],
  ['The room is booked for Thursday, so we', ' can start at nine and be done by noon.'],
  ['It was good to meet you. If you have any', ' questions, just call me.'],
];
const TONES = ['Casual, no final period', 'Professional, full sentences', 'Warm and short'];
const lines = (s) => [...new Set(s.split(/\r?\n/).map((x) => x.trim()).filter(Boolean))];
/** @param usd  @returns "0.3 cents", as one says it */
function cents(usd) {
  const c = usd * 100;
  if (c >= 100) return `${(c / 100).toFixed(2)} dollars`;
  return c < 0.1 ? 'less than 0.1 cents' : `${Number(c < 10 ? c.toFixed(1) : c.toFixed(0))} cents`;
}
const WAIT_MS = 900; // after the last letter in a box

export async function mount(el, { call, on, ui, go, open: opened }) {
  const { h, icon, section, card, switchRow, note, link, field, area, input, button, letter, notice, sure, row } = ui, id = await call('enter');
  const ask = (name, data) => call(name, { id, data });
  let state = await ask('view'), closed = false, chain = Promise.resolve();
  el.classList.add('writing-page');

  // --- keeping: one after the other, each with the newest number, so that no change is lost ---------------------
  function keep(patch) {
    chain = chain.catch(() => {}).then(async () => {
      const got = await ask('save', { revision: state.revision, prefs: { ...state.prefs, ...patch() } });
      state = got;
      draw();
    });
    return chain;
  }
  const open = new Set(); // boxes with words in them that are not kept yet
  /** A box that keeps itself: a moment after the last letter, or when they go on. */
  function writes(box, name, read, { atOnce = true } = {}) {
    let timer = null, frame;
    const done = () => {
      clearTimeout(timer);
      if (!open.delete(done)) return Promise.resolve();
      return keep(() => ({ [name]: read(box.value) })).then(() => frame.wrong(''), (e) => { if (!closed) frame.wrong(e.message); });
    };
    box.addEventListener('input', () => {
      open.add(done);
      clearTimeout(timer);
      if (atOnce) timer = setTimeout(done, WAIT_MS);
    });
    box.addEventListener('change', done);
    return { in: (f) => (frame = f), done };
  }

  // --- the switch, and a sentence to try it on --------------------------------------------------------------------
  let at = 0;
  const said = h('span', {}), rest = h('span', { class: 'wr-ghost' }), told = h('span', { class: 'wr-told', role: 'status' });
  const take = h('button', { class: 'wr-tab', type: 'button', 'aria-label': 'Try it: take the words', onclick: () => {
    if (!rest.textContent) at = (at + 1) % TRY.length, sample();
    else {
      told.textContent = `Taken: ${rest.textContent.trim()}`;
      said.append(h('span', { class: 'wr-new' }, rest.textContent));
      rest.textContent = '';
      take.replaceChildren('Another one');
    }
  } });
  function sample() {
    [said.textContent, rest.textContent] = TRY[at];
    take.replaceChildren(h('kbd', {}, 'Tab'));
  }
  sample();
  const main = switchRow({ title: 'Suggest words while you write', sub: ' ', on: state.on, change: async (value) => { state = await ask('turn', { on: value }); draw(); } });
  const how = main.querySelector('.sub'), standing = h('div', { class: 'wr-standing' });
  const hero = h('div', { class: 'card wr-hero' },
    h('div', { class: 'wr-paper' }, h('p', {}, said, h('i', { class: 'wr-caret', 'aria-hidden': 'true' }), rest), take, told), main);
  const keys = h('p', { class: 'wr-keys' }, h('span', {}, h('kbd', {}, 'Tab'), ' takes all of it'), h('span', {}, h('kbd', {}, 'Ctrl'), ' ', h('kbd', {}, '→'), ' takes one word'), h('span', {}, h('kbd', {}, 'Esc'), ' hides it'));

  // --- where and by whom ------------------------------------------------------------------------------------------
  const places = PLACES.map(([name, title, sub]) => {
    const it = switchRow({ mark: name === 'other' ? icon(...ICONS.globe) : letter(title), title, sub, on: false, change: (value) =>
      keep(() => ({ allowed: PLACES.map(([n]) => n).filter((n) => (n === name ? value : state.prefs.allowed.includes(n))) })) });
    it.show = () => it.knob.setAttribute('aria-checked', String(state.prefs.allowed.includes(name)));
    return it;
  });
  const plain = (name, title, sub) => {
    const it = switchRow({ title, sub, on: false, change: (value) => keep(() => ({ [name]: value })) });
    it.show = () => it.knob.setAttribute('aria-checked', String(state.prefs[name]));
    return it;
  };
  const never = input({ placeholder: 'slack, teams', maxLength: 9600, spellcheck: false, autocomplete: 'off' });
  const neverKept = writes(never, 'blocked', (s) => lines(s.replace(/[,;]/g, '\n')), { atOnce: false });
  const neverField = field('Never in these programs', never, 'With commas between them. This counts above every switch here.');
  neverKept.in(neverField);
  const cloud = plain('cloud', 'Better suggestions with OpenAI', ' '), files = plain('files', 'Use my documents for them', 'With the paragraph I send up to three passages from your files that fit. Only from folders that I may search.');
  const cost = cloud.querySelector('.sub');
  const where = [
    section('Where', {}, card(...places), neverField, note('Never in password or payment boxes, on sign-in pages, with your bank or in private windows. In Google Docs I can’t help yet: its pages are painted, so I can’t read along.', 'safe')),
    section('Who suggests', {}, card(cloud, files)),
  ];

  // --- how it sounds ----------------------------------------------------------------------------------------------
  const tone = area({ rows: 2, maxLength: 500, placeholder: 'Short, direct sentences. Warm in a chat.', autocomplete: 'off' });
  const toneKept = writes(tone, 'style', (s) => s.trim());
  const toneField = field('How it should sound', tone, 'It goes for suggestions, and for what you say to me to write down.');
  toneKept.in(toneField);
  const tones = h('div', { class: 'wr-tones', role: 'group', 'aria-label': 'Ready ones' }, ...TONES.map((t) => button(t, () => {
    tone.value = t;
    tone.dispatchEvent(new Event('input'));
    toneKept.done();
  })));
  const mine = area({ rows: 4, maxLength: 60100, placeholder: 'Thanks for taking the time to look into this.', spellcheck: false, autocomplete: 'off' });
  const mineKept = writes(mine, 'snippets', lines);
  const mineField = field('Phrases you use', mine, 'One on each line, up to 100. Type how one begins, and I offer the rest. They are kept on this PC and cost nothing.');
  mineKept.in(mineField);
  const learn = plain('learn', 'Learn sentences you write often', 'Short ones that you finish more than once. I keep up to 40, on this PC.');
  const learned = h('div', {}), picked = row({ title: ' ', sub: learned, acts: [sure('Forget them', 'They are gone from this PC, and I start to learn anew.', 'Forget', async () => { state = await ask('clear', { revision: state.revision }); draw(); })] });
  const hold = plain('hold', 'Hold Ctrl + Shift + F8 and speak', ' ');
  const reads = mannerPart({ ui, ask });
  const sound = [
    ...reads.els,
    section('Your words', {}, h('div', { class: 'wr-boxes' }, h('div', {}, toneField, tones), mineField)),
    section('What I pick up', {}, card(learn, picked)),
    section('Speak instead of typing', {}, card(hold), note('For a correction, a list or more than two sentences I send your cleaned words to OpenAI once. For 90 seconds you can still say “make that a list” or “more friendly”.', 'cost')),
  ];

  const sides = { where: h('div', {}, ...where), sound: h('div', {}, ...sound) };
  const show = (name) => { for (const [k, side] of Object.entries(sides)) side.hidden = k !== name; };
  const tabs = ui.tabs('Writing', [['where', 'Suggestions'], ['sound', 'Style and phrases']], opened === 'manner' ? 'sound' : 'where', show);

  const all = h('div', {}, tabs, sides.where, sides.sound);

  /** What stands in the way of it, or what it did today: one thing, the first that counts. */
  function standingNow() {
    const { on: isOn, refused, broken, windows, key, cheap, prefs, stats } = state, again = button('Try again', async () => { state = await ask('again'); draw(); });
    if (broken) return notice({ what: 'I can’t open what I kept for your writing', means: 'Your phrases and your style are locked with your Windows account, and the lock no longer fits.',
      acts: [sure('Start afresh', 'Your phrases and your style will be gone.', 'Start afresh', async () => { state = await ask('afresh'); fill(); })] });
    if (!windows) return note('This works on Windows only.', 'wait');
    if (!isOn) return null;
    if (refused === 'keys') return notice({ what: 'Another program holds Tab, Ctrl + Right or Esc', means: 'So I can’t offer you words now. Close it, then try again.', acts: [again] });
    if (refused) return notice({ what: 'I can’t show you words just now', means: 'The switch stays on, and I try again when I start the next time.', acts: [again] });
    if (!prefs.allowed.length) return note('Every place below is off, so I suggest nothing.', 'wait');
    if (prefs.cloud && !key) return note('Without an OpenAI key I only suggest your own phrases and names.', 'wait', link('Add your key', () => go('settings', 's-key')));
    if (prefs.cloud && cheap) return note('I go the cheapest way now, so only your own phrases and names come.', 'wait', link('Change that', () => go('coach')));
    if (!stats.shown) return note('It’s on. Open a document or a mail and start to write.', 'good');
    return note(`Today I suggested something ${stats.shown === 1 ? 'once' : `${stats.shown} times`}, and you took ${stats.taken === 0 ? 'none of it' : stats.taken === stats.shown ? 'all of it' : stats.taken}${stats.usd ? `. That cost ${cents(stats.usd)}` : ''}.`, 'good');
  }
  function draw() {
    if (closed) return;
    reads.set(state.manner);
    const { prefs, page } = state;
    main.knob.setAttribute('aria-checked', String(state.on));
    main.knob.disabled = all.hidden = state.broken;
    hero.classList.toggle('on', state.on);
    how.textContent = prefs.cloud ? 'When you pause, I send this paragraph to OpenAI and suggest a few words. It stays on until you turn it off.' : 'I offer your own phrases and names, and nothing leaves this PC. It stays on until you turn it off.';
    const now = standingNow();
    standing.replaceChildren(...(now ? [now] : []));
    for (const it of [...places, cloud, files, learn, hold]) it.show();
    files.hidden = !prefs.cloud;
    cost.textContent = `They fit what you are writing about. Without it I only offer your own phrases and names. ${page.pages ? `So far a page that you write costs ${cents(page.usd)}, counted over ${page.pages === 1 ? 'one page' : `${page.pages} pages`}.` : `A page that you write costs about ${cents(page.usd)}.`}`;
    hold.querySelector('.sub').textContent = prefs.hold && !state.shortcut && state.windows ? 'Another program holds these keys. Say “write this” instead, and then what you want to write.' : 'Let go, and your words stand at the cursor, without “um” and false starts. Or say “write this”.';
    picked.hidden = !state.frequent.length;
    picked.querySelector('.title').textContent = state.frequent.length === 1 ? 'One sentence learned' : `${state.frequent.length} sentences learned`;
    learned.replaceChildren(...state.frequent.map((s) => h('span', { class: 'wr-sentence' }, s)));
  }
  /** The boxes too, when somebody else has changed what is in them. Never one that they write in. */
  function fill() {
    for (const [box, words] of [[never, state.prefs.blocked.join(', ')], [tone, state.prefs.style], [mine, state.prefs.snippets.join('\n')]])
      if (box !== document.activeElement && box.value !== words) box.value = words;
    draw();
  }

  el.append(ui.head('Writing help', 'I suggest how your sentence goes on, in the programs you choose.'), hero, standing, keys, all);
  show(opened === 'manner' ? 'sound' : 'where');
  fill();
  function leave() {
    if (closed) return;
    const last = [...open].map((done) => done());
    closed = true;
    el.replaceChildren();
    Promise.all(last).then(() => chain).catch(() => {}).then(() => call('leave', id)).catch(() => {});
  }
  on(async (event) => {
    if (event.expired) { leave(); el.append(note('Your key has changed. Open Writing again to see what belongs to it.', 'wait')); return; }
    if (!event.refresh || closed) return;
    try {
      const next = await ask('view');
      if (closed || next.revision < state.revision) return;
      state = next;
      open.size ? draw() : fill();
    } catch {} // what stands there stays, and the next change tries again
  });
  return leave;
}
