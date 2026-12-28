// The shortcuts on Start and the slash menu use the same commands. Browsing them here
// can open a page or prepare an editable request, but never starts work on the PC.
import { ICONS } from '../icons.js';
import { BEST, TOOLS } from '../appearance.js';
import { commandIndex } from './start-commands.js';

const COLOURS = { Do: 'spaces', Ask: 'connections', Learn: 'lab', Show: 'skills', 'On screen': 'widgets', Remember: 'memory', Bob: 'files' };

export function capabilities({ pages, index = commandIndex(pages), ui, go, draft, state = {} }) {
  const { h, icon } = ui;
  const { all, find } = index;
  const available = new Map(all.filter((c) => TOOLS[c.target] && !c.part).map((c) => [c.target, c]));
  const featured = (ids) => ids.map((id) => available.get(id)).filter(Boolean);
  let picks = featured(BEST);
  if (!picks.length) picks = featured(Object.keys(TOOLS)).slice(0, 4);
  const groups = ['', 'Tools', 'Drafts', ...new Set(all.map((c) => c.group))];
  const search = h('input', { type: 'search', class: 'input', 'aria-label': 'Search capabilities', 'aria-keyshortcuts': 'Control+f', placeholder: 'Find a tool or action', autocomplete: 'off' });
  const controls = h('div', { class: 'cap-filters', role: 'group', 'aria-label': 'Categories' });
  const grid = h('div', { id: 'cap-results', class: 'cap-results', role: 'group', 'aria-label': 'Tools and draft messages' });
  const count = h('span', { class: 'cap-count', role: 'status', 'aria-atomic': 'true' });
  let category = groups.includes(state.category) ? state.category : '', expanded = !!state.expanded || !picks.length;
  const reset = (open) => {
    expanded = open || !picks.length;
    search.value = category = '';
    show();
    if (expanded) search.focus();
  };
  const toggle = h('button', { class: 'btn browse', 'aria-controls': grid.id, 'aria-keyshortcuts': 'Control+f', onclick: () => reset(!expanded) });
  const filters = groups.map((group) => h('button', { onclick: () => {
    category = group;
    show();
  } }, group || 'All'));
  controls.append(...filters);

  const fits = (c) => !category || (category === 'Tools' ? !!c.target : category === 'Drafts' ? !c.target : c.group === category);
  function choice(c, featured) {
    const page = c.target;
    const [title, hint] = featured ? TOOLS[page] : [c.text, page === 'play' ? 'View instructions' : page ? 'Open tool' : 'Draft a message'];
    return h('button', { class: 'cap-choice', 'data-area': page || COLOURS[c.group], onclick: () => page ? go(page, c.part) : draft(c.draft) },
      h('span', { class: 'cap-sign' }, icon(...ICONS[c.icon])),
      h('span', { class: 'cap-label' }, h('b', {}, title), h('small', {}, hint)),
      icon(...(page ? ICONS.forward : ['M18 18 6 6M6 16V6h10'])));
  }

  function show() {
    const list = expanded ? find(search.value).filter(fits) : picks;
    Object.assign(state, { category, expanded });
    toggle.hidden = !picks.length;
    toggle.replaceChildren(expanded ? 'Show mine' : 'Everything I can do', icon(...ICONS.chevron));
    search.hidden = !expanded;
    toggle.setAttribute('aria-expanded', String(expanded));
    controls.hidden = !expanded;
    filters.forEach((b, i) => b.setAttribute('aria-pressed', String(category === groups[i])));
    count.hidden = !expanded;
    count.textContent = `${list.length} ${list.length === 1 ? 'choice' : 'choices'}`;
    grid.setAttribute('data-layout', expanded ? 'list' : 'featured');
    grid.replaceChildren(...list.map((c) => choice(c, !expanded)));
    if (!list.length) grid.append(h('div', { class: 'cap-empty' },
      h('b', {}, category ? `No matches in ${category}` : 'No matching tools or actions'),
      h('button', { class: 'btn', onclick: () => reset(true) }, 'Clear filters')));
  }

  search.addEventListener('input', () => {
    expanded = true; // also with nothing in it: the box must not go away from under the hand
    show();
  });
  search.addEventListener('keydown', (e) => {
    if (e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (e.key === 'Escape' && expanded) return e.preventDefault(), reset(false);
    if (!['Enter', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    grid.querySelector('button')?.focus();
  });
  // Measure the actual number of columns only on a key press. Text size and
  // the available width can both change while browsing.
  grid.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const above = expanded ? search : toggle;
    if (e.key === 'Escape') return e.preventDefault(), above.focus();
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const buttons = [...grid.querySelectorAll('.cap-choice')], at = buttons.indexOf(e.target);
    if (at < 0) return;
    e.preventDefault();
    const across = buttons.findIndex((b) => b.offsetTop !== buttons[0].offsetTop);
    const columns = across < 0 ? buttons.length : across;
    const to = { ArrowUp: at - columns, ArrowDown: at + columns, ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: buttons.length - 1 }[e.key];
    if (to < 0) above.focus();
    else buttons[Math.min(to, buttons.length - 1)].focus();
  });
  show();
  const edit = h('button', { class: 'edit-tools', title: 'Choose your tools', 'aria-label': 'Choose your tools',
    onclick: () => document.dispatchEvent(new CustomEvent('personalize', { detail: 'Start' })) }, icon(...ICONS.layout));
  const section = h('section', { class: 'capabilities group', 'aria-label': 'Capabilities' },
    h('header', {}, h('h2', {}, 'Your tools', edit), search, toggle), controls, count, grid);
  /** @param ids the pages to show, in order */
  section.arrange = (ids) => {
    const next = featured(ids);
    if (!next.length) return;
    if (next.length === picks.length && next.every((p, i) => p === picks[i])) return;
    picks = next;
    if (!expanded) show();
  };
  return section;
}
