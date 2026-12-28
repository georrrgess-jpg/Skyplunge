// The quiet proofreader: a text to try it on, its two switches with what each of them sends, and below that where it may look,
// its languages, and the words it never marks. Every change counts at once.
import { ICONS } from '../icons.js';

const PLACES = [
  ['word', 'Word', 'Your documents.'],
  ['outlook', 'Outlook', 'Mail you write, in the program and in the browser.'],
  ['gmail', 'Gmail', 'Mail you write, in your browser.'],
  ['notepad', 'Notepad', 'Your notes.'],
  ['other', 'Everywhere else', 'Chats, notes and the large boxes on web pages. Not where you write code, tables or commands.'],
];
const TRY = 'Hi Peter,\nI will recieve the the offer on Monday, October 13, 2026. Is your team still their?';
const NAMES = { spelling: 'Spelling', double: 'Twice in a row', pair: 'Another word is meant', date: 'Another weekday', name: 'Another receiver', bracket: 'A bracket is missing' };
const KINDS = { grammar: 'grammar', missing: 'missing words', tone: 'tone', promise: 'promises', spelling: 'spelling', double: 'doubled words', pair: 'word pairs', date: 'weekdays', name: 'names', bracket: 'brackets' };
const list = (s) => [...new Set(s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean))];
const mb = (n) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1e6).toFixed(1)} MB`);
const cents = (usd) => (usd * 100 < 0.1 ? 'less than 0.1 cents' : `${(usd * 100).toFixed(1)} cents`);

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, section, card, switchRow, note, link, field, area, input, button, letter, notice, sure, row, busy } = ui, id = await call('enter');
  const ask = (name, data) => call(name, { id, data });
  let state = await ask('view'), closed = false;
  el.classList.add('proof-page');
  const keep = async (patch) => { state = await ask('save', { patch }); draw(); };

  // --- a text to try it on ----------------------------------------------------------------------------------------
  const box = h('textarea', { class: 'pf-text', rows: 3, maxLength: 1200, spellcheck: false, 'aria-label': 'Try it: write something with a mistake in it' }), under = h('div', { class: 'pf-under', 'aria-hidden': 'true' }), found = h('div', { class: 'pf-found', role: 'group', 'aria-label': 'What I found' });
  box.value = TRY;
  let turn = 0, timer = null;
  async function look() {
    const mine = ++turn, text = box.value;
    let marks;
    try { marks = await ask('tryOut', { text }); } catch (e) { if (mine === turn && !closed) found.replaceChildren(note(e.message, 'bad', link('Try again', look))); return; }
    if (mine !== turn || closed || text !== box.value) return;
    let at = 0;
    const out = [];
    for (const m of marks) if (m.from >= at) { out.push(text.slice(at, m.from), h('u', { class: m.serious ? 'serious' : '' }, text.slice(m.from, m.to))); at = m.to; }
    under.replaceChildren(...out, text.slice(at), '\n');
    found.replaceChildren(...marks.map((m) => {
      const old = text.slice(m.a, m.b);
      const words = [h('small', {}, NAMES[m.kind]), h('span', {}, h('s', {}, old.trim()), m.fix.length ? ` → ${m.fix[0] || 'only once'}` : '')];
      if (!m.fix.length) return h('span', { class: 'pf-fix' }, ...words);
      return h('button', { type: 'button', class: 'pf-fix', 'aria-label': `${NAMES[m.kind]}: ${m.fix[0] ? `write “${m.fix[0]}” instead of “${old.trim()}”` : `take away one “${old.trim()}”`}`, onclick: () => { box.value = text.slice(0, m.a) + m.fix[0] + text.slice(m.b); under.textContent = box.value; look(); box.focus(); } }, ...words);
    }), ...(marks.length ? [] : [note(text.trim() ? 'I find nothing wrong here.' : 'Write a sentence.', text.trim() ? 'good' : '')]));
  }
  box.addEventListener('input', () => { turn++; under.textContent = `${box.value}\n`; clearTimeout(timer); timer = setTimeout(look, 600); });
  box.addEventListener('scroll', () => { under.scrollTop = box.scrollTop; });

  // --- the two levels, each with what it sends ----------------------------------------------------------------------
  const level = (name, title, sub, sends) => {
    const it = switchRow({ title, sub, on: false, change: async (value) => { state = await ask('turn', { on: value, name }); draw(); } });
    it.append(h('div', { class: 'pf-sends' }, h('b', {}, 'What leaves this PC'), h('p', {}, sends)));
    return it;
  };
  const here = level('proof', 'Check what I write', 'Spelling, doubled words, missing brackets, mix-ups such as “their” and “there”, wrong weekdays, and a greeting for somebody who doesn’t get the mail.',
    'Nothing. When you pause for a second I read the paragraph you are in through Windows, check it with a dictionary on this PC, and forget it when you leave the field.');
  const cloud = level('proofCloud', 'A second look by OpenAI', 'Grammar, missing words, words that could hurt, and “see attachment” without one.',
    'Each finished paragraph, once, and nothing else: no receiver, no title, no file. Paragraphs about passwords, cards or bank details stay here.');
  const standing = h('div', { class: 'pf-standing' });
  const keys = h('p', { class: 'wr-keys' }, h('span', {}, h('kbd', {}, 'Ctrl'), ' ', h('kbd', {}, '.'), ' takes the correction'), h('span', {}, h('kbd', {}, 'Ctrl'), ' ', h('kbd', {}, ','), ' hides it'), h('span', {}, 'Or rest the pointer on the line'));

  // --- where --------------------------------------------------------------------------------------------------------
  const places = PLACES.map(([name, title, sub]) => {
    const it = switchRow({ mark: name === 'other' ? icon(...ICONS.globe) : letter(title), title, sub, on: false, change: (value) => keep({ places: PLACES.map(([n]) => n).filter((n) => (n === name ? value : state.prefs.places.includes(n))) }) });
    it.show = () => it.knob.setAttribute('aria-checked', String(state.prefs.places.includes(name)));
    return it;
  });
  const plain = (name, title, sub) => {
    const it = switchRow({ title, sub, on: false, change: (value) => keep({ [name]: value }) });
    it.show = () => it.knob.setAttribute('aria-checked', String(state.prefs[name]));
    return it;
  };
  const names = (key, title, holder, help) => {
    const b = input({ placeholder: holder, maxLength: 4000, spellcheck: false, autocomplete: 'off' }), f = field(title, b, help);
    b.addEventListener('change', () => keep({ [key]: list(b.value) }).then(() => f.wrong(''), (e) => !closed && f.wrong(e.message)));
    f.show = () => { if (b !== document.activeElement) b.value = state.prefs[key].join(', '); };
    return f;
  };
  const only = names('programs', 'Also in these programs', 'notion, obsidian', 'With commas between them. These count even with “Everywhere else” off.'), never = names('blocked', 'Never in these programs', 'slack, teams', 'With commas between them. This counts above everything else.');
  const hold = plain('hold', 'Hold on for a second before sending', 'In mail and chat, and only when a name, a weekday, the tone or a missing attachment looks wrong.'), quick = plain('keys', 'Take and hide with keys', 'Ctrl + . and Ctrl + , are mine only while a line is on the screen.');

  // --- languages and words --------------------------------------------------------------------------------------------
  const tongues = h('div', {}), mine = h('div', { class: 'pf-words' }), nots = h('div', { class: 'pf-words' }), word = input({ placeholder: 'A name or a word of your trade', maxLength: 40, 'aria-label': 'A word of yours', spellcheck: false });
  const add = async () => { const w = word.value.trim(); if (!w) return word.focus(); try { state = await ask('addWord', { word: w }); word.value = ''; adding.wrong(''); draw(); } catch (e) { adding.wrong(e.message); } };
  word.addEventListener('keydown', (e) => e.key === 'Enter' && add());
  const adding = field('Your own words', h('div', { class: 'pf-add' }, word, button('Add', add)), 'I never mark these. “Add to my words” on a card puts them here too.');
  const chip = (text, label, fn) => h('button', { type: 'button', class: 'pf-chip', title: label, 'aria-label': `${label}: ${text}`, onclick: fn }, text, icon('M7 7l10 10M17 7L7 17'));
  function language(l) {
    const act = l.loading != null ? button('Stop', async () => { state = await ask('stopLoading'); draw(); }) :
      l.on ? (state.prefs.languages.length > 1 ? button('Turn off', async () => { state = await ask('dropLanguage', { id: l.id }); draw(); }, 'quiet') : h('span', { class: 'tag good' }, 'On')) :
        button(l.here ? 'Turn on' : `Download ${mb(l.bytes)}`, (e) => busy(e.currentTarget, async () => { state = await ask('language', { id: l.id }); draw(); }));
    act.setAttribute?.('aria-label', `${act.textContent}: ${l.name}`);
    return row({ mark: letter(l.name), title: l.name, sub: l.loading != null ? `Downloading, ${Math.round(l.loading * 100)}%` : l.shipped ? 'Came with me.' : l.here ? 'On this PC.' : 'A free dictionary. I check that it is the one I know before I use it.', acts: [act] });
  }

  const sides = {
    where: h('div', {}, section('Where', {}, card(...places), h('div', { class: 'pf-two' }, only, never), note('Never in password or payment boxes, on sign-in pages, with your bank or in private windows. In Google Docs I can’t help: its pages are painted, so I can’t read along.', 'safe')), section('How', {}, card(hold, quick))),
    words: h('div', {}, section('Languages', {}, h('div', { class: 'card' }, tongues)), section('Never marked', {}, adding, mine, nots), section('Start over', {}, card(row({ title: 'Forget everything about the proofreader', sub: 'Your words, your choices and downloaded dictionaries. Both switches go off.', acts: [sure('Forget', 'All of it is gone from this PC.', 'Forget', async () => { state = await ask('clear'); draw(); })] })))),
  };
  const show = (name) => { for (const [k, side] of Object.entries(sides)) side.hidden = k !== name; };
  const more = h('div', {}, ui.tabs('Proofreader', [['where', 'Where and how'], ['words', 'Languages and words']], 'where', show), sides.where, sides.words);

  function standingNow() {
    const { broken, windows, on: isOn, cloud: second, key, cheap, trouble, prefs, stats: s, active } = state;
    if (broken) return notice({ what: 'I can’t open what I kept for the proofreader', means: 'It is locked with your Windows account, and the lock no longer fits.', acts: [sure('Start afresh', 'Your words and choices will be gone.', 'Start afresh', async () => { state = await ask('clear'); draw(); })] });
    if (!windows) return note('In other programs this works on Windows only. The box above works here too.', 'wait');
    if (!isOn) return null;
    if (trouble === 'window' || !active) return note('It’s on, but I can’t draw in other programs just now. I try again when you turn it off and on.', 'wait');
    if (trouble === 'check') return note('My dictionary doesn’t answer just now. Turn the switch off and on again.', 'bad');
    if (!prefs.places.length && !prefs.programs.length) return note('Every place below is off, so I look nowhere.', 'wait');
    if (second && !key) return note('Without an OpenAI key there is only the check on this PC.', 'wait', link('Add your key', () => go('settings', 's-key')));
    if (second && cheap) return note('I go the cheapest way now, so there is only the check on this PC.', 'wait', link('Change that', () => go('coach')));
    if (!s.checked) return note('It’s on. Write something anywhere, and pause for a second.', 'good');
    return note(`Today I looked at ${s.checked === 1 ? 'one paragraph' : `${s.checked} paragraphs`}, and you took ${s.taken === 1 ? 'one correction' : `${s.taken || 'no'} corrections`}.${s.sent ? ` ${s.sent === 1 ? 'One went' : `${s.sent} went`} to OpenAI for ${cents(s.usd)}.` : ''}`, 'good');
  }
  function draw() {
    if (closed) return;
    here.knob.setAttribute('aria-checked', String(state.on));
    cloud.knob.setAttribute('aria-checked', String(state.cloud));
    here.knob.disabled = cloud.knob.disabled = more.hidden = state.broken;
    const now = standingNow();
    standing.replaceChildren(...(now ? [now] : []));
    for (const x of [...places, only, never, hold, quick]) x.show();
    tongues.replaceChildren(...state.languages.map(language));
    mine.replaceChildren(...state.mine.map((w) => chip(w, 'Take away', async () => { state = await ask('dropWord', { word: w }); draw(); })));
    nots.replaceChildren(...state.never.map((k) => { const i = k.indexOf(':'); return chip(`${k.slice(i + 1)} (${KINDS[k.slice(0, i)] || ''})`, 'Mark it again', async () => { state = await ask('dropNever', { mark: k }); draw(); }); }));
  }

  el.append(ui.head('Proofreader', 'I underline what looks wrong while you write, and keep quiet otherwise.'),
    h('div', { class: 'card pf-hero' }, h('div', { class: 'pf-paper' }, under, box), found), h('div', { class: 'card pf-levels' }, here, cloud), standing, keys, more);
  show('where');
  under.textContent = `${box.value}\n`;
  draw();
  look();
  on(async (event) => {
    if (!event.refresh || closed) return;
    try { const next = await ask('view'); if (!closed) { state = next; draw(); } } catch {} // what stands there stays
  });
  return () => { closed = true; clearTimeout(timer); el.replaceChildren(); call('leave', id).catch(() => {}); };
}
