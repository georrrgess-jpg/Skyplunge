// Start can offer a tool or fill a sentence without making an IPC call. Only
// Enter on a message (or an explicit Run button) hands work to the assistant.
import { canRecall } from '../bar.js';

const LIMIT = 4000;
const TIMES = new Map([
  ['Set a timer for ', [
    ['5 min', 'Set a timer for 5 minutes'], ['10 min', 'Set a timer for 10 minutes'],
    ['25 min', 'Set a timer for 25 minutes'], ['1 hour', 'Set a timer for 1 hour'],
  ]],
  ['Remind me to ', [
    ['In 15 min', 'Remind me in 15 minutes to '], ['In 1 hour', 'Remind me in 1 hour to '],
    ['Tomorrow at 9 AM', 'Remind me tomorrow at 9 AM to '],
  ]],
]);
export function composer({ ui, index, mark, go, act, reply, state, typed, recent: said = [], first: steps = false }) {
  const { h, toast } = ui;
  const list = h('div', { id: 'start-options', role: 'listbox', 'aria-label': 'Tools and drafts' });
  const note = h('small', { class: 'start-note' });
  const menu = h('div', { class: 'start-suggest', popover: 'manual', onmousedown: (e) => e.preventDefault() }, note, list);
  const controls = { 'aria-controls': list.id, 'aria-expanded': 'false', 'aria-haspopup': 'listbox' };
  const box = h('input', {
    class: 'input', type: 'text', role: 'combobox', ...controls, 'aria-autocomplete': 'list',
    'aria-label': 'Tell me what to do', 'aria-description': 'Type / for tools. Down arrow selects a result. Up arrow recalls a draft.',
    placeholder: 'Ask me or type /', autocomplete: 'off', maxlength: String(LIMIT),
  });
  const toggle = h('button', { class: 'start-tools', type: 'button', ...controls, 'aria-label': 'Show tools and drafts', title: 'Tools and drafts (/)',
    onmousedown: (e) => e.preventDefault(), onclick: () => {
      box.focus();
      if (open()) close();
      else suggest(true);
    } }, mark('spark'), h('span', {}, 'Tools'));
  // With the tick he shows the steps and waits for a yes, as if "show me first" had been said. It stays until it is taken out.
  const tick = h('input', { type: 'checkbox', checked: !!state.first, onchange: () => (state.first = tick.checked) });
  const first = steps && h('label', { class: 'start-first', title: 'I show you the steps, and nothing happens until you say yes.' }, tick, 'Show me first');
  const label = h('span', {}, 'Send');
  const send = h('button', { class: 'btn flow', type: 'submit', 'aria-label': 'Send', onmousedown: (e) => e.preventDefault() }, mark('up'), label);
  const form = h('form', { class: 'ask', onsubmit: submit }, toggle, box, send, menu);
  const times = h('div', { class: 'start-shortcuts start-times ideas', role: 'group', 'aria-label': 'Add a time to this draft' });
  const unfinished = new Set(index.all.filter((c) => c.fill).map((c) => c.fill));
  for (const [, text] of TIMES.get('Remind me to ')) unfinished.add(text);
  // The onboarding handoff may carry an earlier request from before a key
  // was available. Apply the same privacy check as Back and Up-arrow recall.
  const restored = state.draft || typed || '';
  box.value = canRecall(restored) ? restored : '';
  function offerTimes() {
    const choices = TIMES.get(box.value);
    times.hidden = !choices;
    if (choices) times.replaceChildren(...choices.map(([label, text]) => h('button', {
      'aria-label': label + ', add to draft', onclick: () => draft(text, true),
    }, label)));
  }
  offerTimes();

  let options = [], active = -1, generation = 0, sending = null;
  let left = false, typedHere = '', prior = '', preset = '', back = -1;
  const slash = () => box.value.trimStart().startsWith('/');
  const open = () => menu.matches(':popover-open');
  const expanded = (value) => {
    for (const el of [box, toggle]) el.setAttribute('aria-expanded', String(value));
  };
  function action(option) {
    const words = option ? (option.target ? 'Open tool' : 'Insert draft') : slash() ? 'Find a tool' : 'Send';
    send.setAttribute('aria-label', words);
    label.textContent = words.split(' ')[0];
  }
  function close() {
    if (open()) {
      menu.hidePopover();
      list.replaceChildren();
    }
    options = [];
    active = -1;
    expanded(false);
    box.removeAttribute('aria-activedescendant');
    action();
  }
  function select(to) {
    list.children[active]?.setAttribute('aria-selected', 'false');
    active = to;
    const option = list.children[to];
    if (option) {
      option.setAttribute('aria-selected', 'true');
      box.setAttribute('aria-activedescendant', option.id);
      option.scrollIntoView({ block: 'nearest' });
    } else box.removeAttribute('aria-activedescendant');
    action(option && options[to]);
  }
  function choose(c) {
    close();
    if (!c.target) return draft(c.draft, true);
    if (slash()) replace('');
    go(c.target, c.part);
  }
  function suggest(explicit = false) {
    const query = box.value.trim();
    if (document.activeElement !== box || (!explicit && !slash() && query.length < 2)) return close();
    const matches = index.find(query);
    if (!matches.length && !slash() && !explicit) return close();
    const commands = explicit && !slash() && !matches.length ? index.all : matches;
    options = slash() || explicit ? commands : commands.slice(0, 6);
    note.textContent = !options.length ? 'No match. Remove / to send your own words.' : '↓ to choose  ·  Esc to close';
    list.replaceChildren(...options.map((c, i) => h('div', {
      id: 'start-option-' + i, class: 'start-result', role: 'option', 'aria-selected': 'false',
      'data-area': c.target || 'start', onclick: () => choose(c),
    }, mark(c.icon), h('span', {}, c.text), h('small', {}, c.target ? 'Open' : 'Draft'))));
    if (!open()) menu.showPopover();
    menu.scrollTop = 0;
    expanded(true);
    select(slash() && query.length > 1 && options.length ? 0 : -1);
  }

  // Keep a replaced draft here, separate from the history of sent messages.
  // Neither picking a template nor restoring an entry grants direct intent.
  function replace(value) {
    generation++;
    typedHere = '';
    box.value = value;
    offerTimes();
    close();
  }
  function setup() {
    // The first key can continue a normal draft. Private material cannot
    // be brought forward by the setup handoff, Back or the Up arrow.
    if (canRecall(box.value)) return;
    back = -1;
    preset = prior = state.draft = '';
    replace('');
  }
  function draft(text, completion = false) {
    if (left || typeof text !== 'string' || !text.trim()) return;
    if (text.length > LIMIT || /[\r\n]/.test(text)) return toast('This draft needs more room. Please enter one line at a time.');
    box.focus();
    box.scrollIntoView({ block: 'nearest' });
    if (box.value.trim() && text !== box.value && !slash()) {
      if (!canRecall(box.value)) return toast('Finish or clear this private draft before choosing another.');
      if (box.value !== preset) prior = box.value;
      if (prior && !completion) toast('Press ↑ in the box to get your previous draft back.');
    }
    back = -1;
    replace(preset = text);
    box.setSelectionRange(text.length, text.length);
    if (!times.hidden && times.getBoundingClientRect().bottom > innerHeight - 12) {
      form.scrollIntoView({ block: 'start' });
    }
  }
  function recall(e) {
    const history = prior ? [prior, ...said] : said;
    const to = back + (e.key === 'ArrowUp' ? 1 : -1);
    if (to >= history.length || to < -1 || (back < 0 && box.value && box.value !== preset)) return;
    e.preventDefault();
    replace(history[(back = to)] || preset);
  }

  // A fast local result may arrive before the IPC acknowledgement. A slow
  // acknowledgement can also arrive after the user has started a new draft.
  const receive = (answer) => {
    if (left) return;
    if (sending && (!answer.asked || answer.asked.endsWith(sending.words))) sending.answered = true;
    reply(answer);
  };
  async function run(text, direct = false, fromBox = false) {
    const words = text.trim(), revision = generation;
    if (!words || sending || left) return;
    const request = sending = { words, answered: false };
    let got;
    try {
      const ahead = fromBox && first && tick.checked;
      got = await ui.busy(send, () => act('run', direct || ahead ? { text: words, ...(direct && { direct: 'typed' }), ...(ahead && { first: true }) } : words));
    } finally {
      sending = null;
    }
    if (!got?.taken || left) return;
    if (fromBox && direct && said[0] !== words && canRecall(words)) said.unshift(words), said.splice(20);
    if (fromBox && revision === generation && box.value === text) {
      replace('');
      back = -1;
      preset = prior = state.draft = '';
    }
    if (got.stays && !request.answered) reply({ asked: words });
  }
  function submit(e) {
    e.preventDefault();
    if (open() && active >= 0) return choose(options[active]);
    if (slash()) {
      box.focus();
      return suggest();
    }
    close();
    if (unfinished.has(box.value)) {
      box.focus();
      return toast('Finish this draft before sending it.');
    }
    run(box.value, e.isTrusted && typedHere === box.value, true);
  }
  box.addEventListener('input', (e) => {
    generation++;
    preset = prior = '';
    back = -1;
    typedHere = e.isTrusted ? box.value : '';
    offerTimes();
    if (e.isComposing || !times.hidden) close();
    else suggest();
  });
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter' && e.repeat) return e.preventDefault();
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (open() && e.key === 'Escape') return e.preventDefault(), close();
    if (options.length && (slash() || active >= 0) && (e.key === 'Home' || e.key === 'End')) {
      e.preventDefault();
      return select(e.key === 'Home' ? 0 : options.length - 1);
    }
    if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
    if (options.length) {
      e.preventDefault();
      const n = options.length;
      return select(e.key === 'ArrowDown' ? (active + 1) % n : active < 1 ? n - 1 : active - 1);
    }
    if (e.key === 'ArrowDown' && back < 0 && !box.value) return e.preventDefault(), suggest(true), select(0);
    recall(e);
  });
  box.addEventListener('blur', close);
  const insert = (e) => form.isConnected && draft(e.detail?.text);
  document.addEventListener('start-draft', insert);
  document.addEventListener('visibilitychange', close);
  return { form, box, first, draft, times, run, receive, setup, destroy(forget = false) {
    left = true;
    close();
    state.draft = !forget && canRecall(box.value) ? box.value : '';
    typedHere = prior = preset = box.value = '';
    document.removeEventListener('start-draft', insert);
    document.removeEventListener('visibilitychange', close);
  } };
}
