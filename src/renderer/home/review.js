// Only checked indices leave the page. Names from files and requests are always plain text.
export async function mount(el, { call, on, ui, back }) {
  const { h, head, button, toast } = ui;
  const panel = h('section', { class: 'review-panel' });
  const waiting = h('span', { role: 'status' });
  let active, beside = false, busy = false;
  const perform = async (action) => {
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (error) {
      toast(error.message);
    } finally {
      busy = false;
    }
  };
  const field = h('textarea', { class: 'input', rows: 3, maxlength: 4000, 'aria-label': 'Request to preview', placeholder: 'Open Calendar and set a timer for 20 minutes' });
  const preview = button('Preview changes', () => perform(async () => {
    if (!field.value.trim()) return field.focus();
    const view = await ui.busy(preview, () => call('preview', field.value));
    field.value = '';
    draw(view);
  }), 'flow');
  const compose = h('div', { class: 'review-compose' }, h('h2', {}, 'What would you like to do?'), field,
    ui.acts({ main: preview }), h('p', {}, 'You can also say “Show me first” before your request. I’ll open this page automatically for large file changes.'));

  function draw({ current, waiting: count, planning }) {
    waiting.textContent = count ? `${count} more waiting` : '';
    if (!current) {
      const over = active && beside;
      active = null;
      beside = false;
      if (over) back?.(); // a job beside them asked, so they go on where they were
      if (planning) return panel.replaceChildren(h('h2', { role: 'status' }, 'Working out the steps…'), button('Cancel', () => perform(() => call('stop'))));
      return panel.replaceChildren(compose);
    }
    if (active === current.id) return;
    const { id, items, kind } = current;
    active = id;
    beside = !!current.beside;
    const boxes = [], summary = h('strong', { role: 'status' });
    const checked = () => boxes.flatMap((box, i) => box.checked ? [i] : []);
    const decide = (selected) => perform(() => call('decide', { id, selected }));
    const go = button(kind === 'files' ? 'Apply selected' : 'Continue', () => decide(checked()), 'main');
    const sync = () => {
      const n = checked().length;
      summary.textContent = `${n} of ${items.length} selected`;
      go.disabled = !n;
    };
    const all = (value) => {
      for (const box of boxes) box.checked = value;
      sync();
    };
    const tools = h('div', { class: 'review-tools' }, summary, button('Select all', () => all(true), 'quiet'), button('Clear', () => all(false), 'quiet'));
    const rows = items.map(({ title, detail }) => {
      const box = h('input', { type: 'checkbox', checked: true, onchange: sync });
      boxes.push(box);
      return h('label', { class: 'review-row' }, box, h('span', {}, h('bdi', {}, title), detail && h('small', {}, detail)));
    });
    const heading = { files: 'Review file changes', rounds: 'Review repeated steps', windows: 'Choose windows to close', tabs: 'Choose tabs to close', cleanup: 'Review workspace cleanup' };
    panel.replaceChildren(h('h2', {}, heading[kind] || 'Review your request'), tools,
      h('div', { class: 'review-rows' }, rows),
      h('footer', {}, h('p', {}, 'Uncheck anything to leave it out. Your usual approval settings still apply.'),
        ui.acts({ other: button('Cancel', () => decide(null)), main: go })));
    sync();
  }
  el.append(head('Show me first', 'Choose what I work on before I begin.'), waiting, panel);
  on(draw);
  draw(await call('view'));
}
