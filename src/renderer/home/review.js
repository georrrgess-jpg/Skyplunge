// Show me first: what he is about to do, as a list to check. It comes up by itself when there is something to look at, so it
// is in no list of pages. Only the numbers of what is checked leave it, and names from files and requests are always plain text.
import { ICONS } from '../icons.js';

/** What each kind of list is about, and what the button says while all of it is checked. */
const KINDS = {
  task: ['This is what I would do', 'Go ahead'], files: ['These would change', 'Go ahead'], rounds: ['I would do this again and again', 'Go ahead'],
  windows: ['These windows would close', 'Close them'], tabs: ['These tabs would close', 'Close them'], cleanup: ['This is what I would tidy up', 'Tidy up'],
};
const SHOWN = [['Open the quote from Meyer Roofing', 'In Word'], ['Add up the three offers', 'In a new table'], ['Write a short answer to Meyer Roofing', 'A draft. I don’t send it']];

export async function mount(el, { call, on, ui, back }) {
  const { h, icon, head, button, acts, toast, note, empty, example, group } = ui;
  const panel = h('section', { class: 'review-panel' }), more = note('', 'wait');
  let active, beside = false, busy = false;
  const perform = async (action) => {
    if (busy) return;
    busy = true;
    try { await action(); } catch (error) { toast(error.message); } finally { busy = false; }
  };

  /** @param decide (which) => with the numbers of what is checked, or null for nothing at all */
  function list({ items, kind }, decide, tag) {
    const [title, yes] = KINDS[kind] || KINDS.task, boxes = [], summary = h('span', { role: 'status' });
    const checked = () => boxes.flatMap((box, i) => (box.checked ? [i] : []));
    const go = button(yes, () => decide(checked()), 'main'), all = button('', () => { const on = checked().length < items.length; boxes.forEach((b) => (b.checked = on)); sync(); }, 'quiet');
    function sync() {
      const n = checked().length, whole = n === items.length;
      summary.textContent = whole ? '' : `${items.length - n} left out`;
      all.textContent = whole ? 'Clear all' : 'Select all';
      go.textContent = whole || !n ? yes : `Only ${n === 1 ? 'this one' : `these ${n}`}`;
      go.disabled = !n;
    }
    const rows = items.map(({ title: what, detail }) => {
      const box = h('input', { type: 'checkbox', checked: true, onchange: sync });
      boxes.push(box);
      return h('label', { class: 'review-row' }, box, h('span', {}, h('bdi', {}, what), detail && h('small', {}, detail)));
    });
    panel.replaceChildren(h('header', {}, h('h2', {}, title), tag && h('span', { class: 'review-tag' }, tag), items.length > 1 && h('div', { class: 'review-tools' }, summary, all)),
      h('div', { class: 'card review-rows' }, ...rows),
      note('Uncheck what you don’t want. I still ask before I send, buy or delete anything.', 'safe'),
      acts({ quiet: button('Leave it all', () => decide(null)), main: go }));
    sync();
  }
  function nothing() {
    panel.replaceChildren(empty('Nothing to look at right now', 'Set “Show me before you do it” in the bar, or say “show me first” with what you want. You see the steps here, and nothing happens until you say yes.', {
      mark: icon(...ICONS.review),
      example: example({ art: h('span', { class: 'review-art' }, ...[1, 1, 0].map((on) => h('i', { class: on ? 'on' : null }))), title: 'Three steps, one of them taken out', text: 'Press it and try it out. Nothing is done.',
        open: () => list({ kind: 'task', items: SHOWN.map(([title, detail]) => ({ title, detail })) }, (which) => { nothing(); toast(which ? `I would do ${which.length === 1 ? 'one step' : `${which.length} steps`} now.` : 'I would leave it all.'); }, 'Example') }),
    }));
  }

  function draw({ current, waiting: count, planning }) {
    more.querySelector('span').textContent = `${count} more after this`;
    more.hidden = !count;
    if (!current) {
      const over = active && beside;
      active = null;
      beside = false;
      if (over) back?.(); // a job beside them asked, so they go on where they were
      if (!planning) return nothing();
      return panel.replaceChildren(h('header', {}, h('h2', { role: 'status' }, 'I’m working out the steps…')), group('', ui.bones(3)), acts({ quiet: button('Stop', () => perform(() => call('stop'))) }));
    }
    if (active === current.id) return;
    active = current.id;
    beside = !!current.beside;
    list(current, (selected) => perform(() => call('decide', { id: current.id, selected })));
  }
  el.append(head('Show me first', 'You decide before I begin.'), panel, more);
  on(draw);
  draw(await call('view'));
}
