// The overviews: Learn, Everyday and Automate, one calm page each with the tools that lie in it. Each tool says in one line what it
// does, when it was used last, and can be kept in the list at the left. Documents has a page of its own (home/documents.js); this
// one stands in for it as long as that is missing.
import { ICONS } from '../icons.js';
import { TOOLS } from '../appearance.js';

/** The line at the head, the parts with their tools in order, and what one can say instead of looking. */
const HOUSES = {
  learn: { text: 'For school, for a test, or because you’re curious.', parts: [['', ['lab', 'study', 'sheets', 'guides', 'video', 'tutorials']]],
    say: 'Or say what you want to know: “Teach me fractions”, “Quiz me on my biology cards”.' },
  everyday: { text: 'Small helpers for the day.', parts: [
    ['Your day', ['goals', 'calendar', 'trips', 'paper', 'dinner', 'movies', 'widgets']],
    ['Find it again', ['files', 'drive', 'map', 'photos', 'rewind']],
    ['While you’re on the PC', ['marks', 'translation', 'guard', 'pc-doctor', 'writing', 'proof', 'templates', 'camera', 'play']]],
    say: 'All of them also start with a sentence: “What’s for dinner tonight?”, “Is this link real?”.' },
  automate: { text: 'Work I do for you again and again. Sending, buying and deleting still ask you first.', parts: [
    ['Do it for me', ['rules', 'skills', 'finish', 'webtable', 'compare-tabs', 'aides', 'spaces']],
    ['What I may use', ['connections', 'browserlink']]],
    say: 'Say it once and it stays: “When I plug in my drive, copy my photos”.' },
  documents: { text: 'What I can do with your files. They stay on this PC until you say otherwise.', parts: [['', ['changes', 'manuscript', 'comments', 'doctor', 'detective', 'evidence', 'pdf', 'paperwork', 'carry-over']]],
    say: 'Or drop a file on me and tell me what you need.' },
};

export async function mount(el, { call, ui, go, overview }) {
  const { h } = ui, { name, tools, pin } = overview, house = HOUSES[name], there = new Map(tools().map((t) => [t.name, t]));
  el.classList.add('overview');
  const cards = new Map(), terms = new Map();
  const card = (id) => {
    const t = there.get(id);
    if (!t) return null;
    there.delete(id);
    const el = ui.tool({ area: id, sign: ICONS[t.icon], title: TOOLS[id]?.[0] || t.title, text: TOOLS[id]?.[1] || '', used: t.used, open: () => go(id),
      pin: { on: t.pinned, set: (on) => pin(id, on).catch((e) => (ui.toast(e.message), go(name))) } });
    terms.set(id, [t.title, t.words, ...TOOLS[id] || []].join(' ').toLowerCase());
    cards.set(id, el);
    return el;
  };
  const parts = house.parts.map(([title, ids]) => [title, ids.map(card).filter(Boolean)]);
  // One that nobody has put anywhere yet, such as the game help before it was part of Play, is still to be found.
  const rest = [...there.keys()].filter((id) => TOOLS[id] && id !== 'sidekick').map(card);
  if (rest.length) parts.at(-1)[1].push(...rest);
  const title = { learn: 'Learn', everyday: 'Everyday', automate: 'Automate', documents: 'Documents' }[name];
  const sections = parts.filter(([, all]) => all.length).map(([label, all]) => ({
    all, group: label ? ui.section(label, {}, ui.tools(all)) : ui.tools(all),
  }));
  const search = h('input', { class: 'input', type: 'search', placeholder: 'Filter tools', autocomplete: 'off',
    'aria-label': 'Filter ' + title + ' tools', 'aria-keyshortcuts': 'Control+f' });
  const count = h('span', { class: 'tool-count', role: 'status' });
  const clear = ui.button('Show all tools', () => { search.value = ''; filter(); search.focus(); }, 'quiet');
  const none = h('div', { class: 'tool-empty', hidden: true }, h('p', {}, 'No matching tools here.'), clear);
  const filter = () => {
    const words = search.value.toLowerCase().trim().split(/\s+/);
    let left = 0;
    for (const [id, node] of cards) {
      node.hidden = !words.every(word => terms.get(id).includes(word));
      if (!node.hidden) left++;
    }
    for (const { group, all } of sections) group.hidden = all.every(node => node.hidden);
    count.textContent = left + (left === 1 ? ' tool' : ' tools');
    none.hidden = !!left;
  };
  search.addEventListener('input', filter);
  search.addEventListener('keydown', e => {
    if (e.isComposing) return;
    if (e.key === 'Escape' && search.value) {
      e.preventDefault();
      e.stopPropagation();
      search.value = '';
      filter();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      el.querySelector('.k-tool:not([hidden]) > button')?.focus();
    }
  });
  const modes = h('div', { class: 'tool-layout', role: 'group', 'aria-label': 'Tool layout' });
  for (const [label, path] of [['Grid', 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'], ['List', 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11']]) {
    const node = h('button', { 'aria-label': label, title: label, 'aria-pressed': String(label === 'Grid'), onclick() {
      el.classList.toggle('tool-list', label === 'List');
      for (const other of modes.children) other.setAttribute('aria-pressed', String(other === node));
    } }, ui.icon(path));
    modes.append(node);
  }
  const toolsBar = h('div', { class: 'tools-bar' }, h('label', {}, ui.icon(...ICONS.search), search), count, modes);
  el.append(ui.head(title, house.text), toolsBar, none, ...sections.map(s => s.group), ui.note(house.say, 'tip'));
  filter();
  // How things are comes a moment later, so that the page itself is there at once.
  if (name !== 'documents') call('view').then((facts) => {
    for (const [id, words] of Object.entries(facts || {})) {
      const button = words && cards.get(id)?.querySelector('button');
      if (button) (button.querySelector('small') || button.appendChild(h('small', {}))).textContent = words;
    }
  }, () => {});
}
