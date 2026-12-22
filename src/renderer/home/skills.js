// The page about what Bob was taught: what each skill does, step by step, with
// what changes from time to time, and the questions about a new one.
import { ICONS } from '../icons.js';

const PATHS = {
  star: ['M12 4l2.300 4.900 5.200.700-3.800 3.700.900 5.300L12 16l-4.600 2.600.900-5.300L4.500 9.600l5.200-.700z'],
  eye: ['M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z', 'M12 9.500a2.500 2.500 0 1 0 .01 0'],
  file: ['M7 4h7l4 4v12H7z', 'M14 4v4h4'],
};
const SIGNS = { 'email draft': 'mail', 'calendar entry': 'calendar', 'way there': 'globe', 'shop around': 'search', 'meeting notes': 'page', 'expense sheet': 'chart' };
const when = (ms) => new Date(ms).toLocaleDateString([], { day: 'numeric', month: 'short' });
const lower = (s) => (/^.\p{Lu}/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)), upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const times = (n) => (n === 1 ? 'done once' : `done ${n} times`);

export async function mount(el, { call, on, ui }) {
  const { h, icon, head, group, row, button, empty, toast } = ui;
  const open = new Set(), editing = new Set(), filled = new Map(); // what the user has unfolded and typed stays as it is when the list changes
  let state = await call('list');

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
  const field = (value, label, props = {}) => h('input', { class: 'input', 'aria-label': label, value, maxlength: '600', spellcheck: false, ...props });
  const setOnEnter = (input, fn) => {
    const was = input.getAttribute('value') || '';
    let sent = was;
    const go = () => input.value !== sent && ((sent = input.value), fn(input.value));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
      if (e.key === 'Escape') ((input.value = sent), input.blur());
    });
    input.addEventListener('blur', go);
    return input;
  };

  const TAG = { yours: ['You do this', 'good'], eye: ['Needs a look', ''], wait: ['', ''], do: ['', ''] };
  const tags = (s) => [...(s.risky ? [h('span', { class: 'tag bad' }, 'Asks first')] : []), ...(TAG[s.kind][0] ? [h('span', { class: `tag ${TAG[s.kind][1]}`.trim(), title: s.kind === 'eye' ? 'This has no name on the screen, so I ask the AI to find it.' : '' }, TAG[s.kind][0])] : [])];
  const stepRow = (s, i, acts = []) => row({ title: `${i + 1}. ${s.text}`, acts: [...tags(s), ...acts] });
  // The waiting between the steps is of no interest to read, but it counts for what is edited.
  const stepList = (steps) => ui.steps(steps.filter((s) => s.kind !== 'wait').map((s) => [s.text, tags(s)].flat()));
  /** Only what is not the same in both. */
  const change = (from, to) => {
    const texts = (list) => list.filter((x) => x.kind !== 'wait').map((x) => x.text), a = texts(from), b = texts(to);
    const [less, more] = [a.filter((x) => !b.includes(x)), b.filter((x) => !a.includes(x))];
    return [less.length && `Until now: ${less.join(', then ')}.`, more.length && `New: ${more.join(', then ')}.`].filter(Boolean).join(' ') || b.join(', then ');
  };

  // --- one that was just shown, and one from a file --------------------------------------
  function draftCard(d) {
    const name = setOnEnter(field(d.name, 'Name of the skill', { placeholder: 'For example: weekly invoice' }), (v) => attempt(() => call('call', v)));
    const ask = (x) => h('div', { class: 'row', role: 'group', 'aria-label': x.text }, h('div', { class: 'grow' }, h('div', { class: 'title' }, x.text)), h('div', { class: 'acts' }, x.choices.map((c) => button(c.text, () => attempt(() => call('answer', { key: x.key, choice: c.id })), x.answer === c.id ? 'main' : ''))));
    return group('What I just learned',
      ui.labelled('What shall I call it?', name, 'You say this name when you want it done.'),
      d.questions.map(ask),
      stepList(d.steps),
      h('div', { class: 'row' }, h('div', { class: 'grow' }), h('div', { class: 'acts' },
        button('Throw away', () => attempt(() => call('cancel'), 'Forgotten. Nothing was kept.'), 'quiet'),
        button('Save the skill', async () => {
          if (name.value !== d.name && !(await attempt(() => call('call', name.value)))) return;
          await attempt(() => call('save'), (n) => `Saved. Say “do my ${lower(n)}”.`);
        }, 'main'))));
  }

  const incomingCard = (s) => group(`“${s.name}” from a file`,
    row({ mark: icon(...PATHS.file), title: 'Look at what it does before you add it', sub: s.about || 'Only add it if you trust where it came from. It does nothing until you add it and ask for it.' }),
    stepList(s.steps),
    h('div', { class: 'row' }, h('div', { class: 'grow' }), h('div', { class: 'acts' }, button('No, thanks', () => attempt(() => call('decline')), 'quiet'), button('Add it', () => attempt(() => call('approve'), 'Added to your skills.'), 'main'))));

  // --- a skill ------------------------------------------------------------------------------
  const valueOf = (s, p) => filled.get(`${s.id} ${p.key}`) ?? (p.ask ? '' : p.value);
  function paramRow(s, p, edit) {
    const id = `${s.id} ${p.key}`;
    if (!edit) {
      const input = field(valueOf(s, p), p.label, { placeholder: p.value ? `Last time: ${p.value}` : '' });
      input.addEventListener('input', () => filled.set(id, input.value));
      input.addEventListener('keydown', (e) => e.key === 'Enter' && run(s));
      return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, p.ask ? 'Different each time' : p.today && p.today !== p.value ? `Today that is ${p.today}` : 'Filled in by itself')), h('div', { class: 'grow' }, input));
    }
    const input = setOnEnter(field(p.value, `${p.label}, usual value`), (value) => attempt(() => call('param', { id: s.id, key: p.key, value })));
    return h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, p.label), h('div', { class: 'sub' }, 'Ask me each time')), ui.toggle(p.ask, `Ask for ${p.label} each time`, async (ask) => { if (!(await attempt(() => call('param', { id: s.id, key: p.key, ask })))) throw new Error('no'); }), h('div', { class: 'grow' }, input));
  }
  const run = (s) => attempt(async () => {
    await call('run', { id: s.id, values: Object.fromEntries(s.params.map((p) => [p.key, valueOf(s, p)])) });
    for (const p of s.params) filled.delete(`${s.id} ${p.key}`);
  }, `Doing “${s.name}”.`);

  function editRows(s) {
    const name = setOnEnter(field(s.name, 'Name'), (v) => attempt(() => call('update', { id: s.id, name: v })));
    const other = setOnEnter(field(s.wordings.join(', '), 'Other names for it', { placeholder: 'Other names, with commas between them' }), (v) => attempt(() => call('update', { id: s.id, wordings: v.split(',').map((w) => w.trim()).filter(Boolean) })));
    return [
      h('div', { class: 'row' }, ui.labelled('Name', name), ui.labelled('You can also call it', other)),
      ...s.params.map((p) => paramRow(s, p, true)),
      ...s.steps.map((x, at) => {
        const drop = button('Remove', () => attempt(() => call('step', { id: s.id, at, remove: true })), 'quiet');
        if (x.value === null) return stepRow(x, at, [drop]);
        return h('div', { class: 'row' }, ui.labelled(`${at + 1}. ${x.text}`, setOnEnter(field(x.value, x.text, { maxlength: '2000' }), (value) => attempt(() => call('step', { id: s.id, at, value })))), h('div', { class: 'acts low' }, drop));
      }),
    ];
  }

  function skillCard(s) {
    const isOpen = open.has(s.id), edit = editing.has(s.id), n = s.steps.filter((x) => x.kind !== 'wait').length;
    const flip = (set) => () => (set.has(s.id) ? set.delete(s.id) : set.add(s.id), set === editing && open.add(s.id), draw());
    const must = s.params.filter((p) => p.ask);
    const sub = [`Say “do my ${lower(s.name)}${must.length ? ' for …' : ''}”`, n === 1 ? '1 step' : `${n} steps`, s.runs ? `${times(s.runs)}, last on ${when(s.last)}` : s.from === 'file' ? 'from a file' : 'not used yet'].join(' · ');
    const card = h('section', { class: 'group' }, h('div', { class: 'card' },
      row({ mark: icon(...PATHS.star), title: upper(s.name), sub, acts: [button(isOpen ? 'Close' : 'Look', flip(open), 'quiet'), button('Do it', () => (must.length && !isOpen && must.some((p) => !valueOf(s, p)) ? (open.add(s.id), draw(), toast(`Fill in “${must[0].label}” first.`)) : run(s)), 'main')] }),
      s.better && h('div', { class: 'row' }, h('div', { class: 'grow' }, h('div', { class: 'title' }, 'Part of it went another way last time. Do it like that from now on?'), h('div', { class: 'sub' }, change(s.steps, s.better))), h('div', { class: 'acts' }, button('Leave it', () => attempt(() => call('better', { id: s.id, yes: false })), 'quiet'), button('Yes, like that', () => attempt(() => call('better', { id: s.id, yes: true }), 'It will go like that from now on.'), 'main'))),
      isOpen && !edit && [s.about && h('p', { class: 'note about' }, s.about), ...s.params.map((p) => paramRow(s, p, false)), stepList(s.steps)].filter(Boolean),
      isOpen && edit && editRows(s),
      isOpen && h('div', { class: 'row' }, h('div', { class: 'grow' }), h('div', { class: 'acts' },
        button('Delete', async () => {
          if (!(await attempt(() => call('remove', s.id)))) return;
          undone = s.name;
          draw();
        }, 'danger'),
        button('Save as a file', () => attempt(() => call('export', s.id), 'Saved. What you filled in last time is not in it.')),
        button(edit ? 'Done' : 'Edit', flip(editing))))));
    return card;
  }

  let undone = '';
  function draw() {
    const at = document.activeElement?.getAttribute?.('aria-label'); // typing goes on where it was
    const parts = [head('Skills', 'Show me something once and I can do it from then on, by myself and without the AI.')];
    parts.push(h('div', { class: 'bar' },
      button(state.watching ? 'Stop watching' : 'Teach me something', () => attempt(() => call(state.watching ? 'stop' : 'teach', ''))  , 'main'),
      button('Add from a file', () => attempt(() => call('import')))));
    if (undone) parts.push(group('', row({ title: `Deleted “${undone}”`, acts: [button('Undo', () => attempt(async () => { await call('undo'); undone = ''; }))] })));
    if (state.watching) parts.push(group('', row({ mark: icon(...PATHS.eye), title: 'I’m watching', sub: 'Do it once as you always do. Then press Stop in the small window, or say “that’s it”.' })));
    if (state.missed) parts.push(group('', row({ mark: icon(...PATHS.eye), title: 'I didn’t see anything there that I could do again', sub: 'Press Teach me something and do it once more. I need to see clicks or typing.' })));
    if (state.incoming) parts.push(incomingCard(state.incoming));
    if (state.draft) parts.push(draftCard(state.draft));
    if (state.skills.length) parts.push(h('h2', { class: 'h2' }, 'What I can do for you'), ...state.skills.map(skillCard));
    else if (!state.draft && !state.watching) parts.push(group('', empty('You haven’t taught me anything yet', 'Say “let me teach you my weekly invoice”, do it once, and say “that’s it”. I ask what changes from time to time, and that is all.', { mark: icon(...ICONS.teach) })));
    if (state.ready.length) parts.push(group('Ready to use', state.ready.map((r) => row({ mark: icon(...ICONS[SIGNS[r.name.toLowerCase()] || 'spark']), title: r.name, sub: r.about, acts: [button('Add', () => attempt(() => call('add', r.name), `Added. Say “${lower(r.name)}”.`))] }))));
    parts.push(group('Good to know',
      row({ mark: icon(...ICONS.lock), title: 'Kept on this PC', sub: `In one file and nowhere else: ${state.file}. Passwords are never in it.` }),
      row({ mark: icon(...ICONS.cloud), title: 'What goes to OpenAI', sub: 'Most steps run here, for free. Only where a screen differs from what you showed does a picture of it go there, with the steps, as with any other request.' }),
      row({ mark: icon(...ICONS.shield), title: 'I still ask first', sub: 'Before sending, buying and deleting, unless you switched that off in the settings.' })));
    el.replaceChildren(...parts);
    if (at) [...el.querySelectorAll('[aria-label]')].find((x) => x.getAttribute('aria-label') === at)?.focus();
  }
  on((s) => {
    state = s;
    draw();
  });
  draw();
}
