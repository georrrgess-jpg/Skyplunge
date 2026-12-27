// A local estimate and a review of the choices that affect it. The main
// process owns the allowed changes. No amount shown here is a savings claim.
const LABEL = {
  think: 'Model & screen', speak: 'Spoken replies', listen: 'Transcription', call: 'Natural conversation',
  search: 'Web search', picture: 'Image generation', other: 'Other usage',
};
const HINT = {
  think: 'For a nearby action, try “Show nearby controls”. Bob can check and press a numbered control without asking a model.',
  speak: 'The Windows voice reads replies on this PC. You can also turn speech off under Voice.',
  listen: 'Type short requests into Bob’s bar to avoid transcription. Thrifty listening sends speech at pauses.',
  call: 'Quick conversation closes the paid live line. You can still talk to Bob.',
  search: 'If you already have the answer in a document, ask Bob to check that file first.',
  picture: 'For a simple illustration, try “Draw an apple in Paint”. Bob can draw familiar subjects on this PC.',
};
const DETAILS = {
  pace: ['Use Saver for simple requests', 'A smaller model handles short tasks. It may need more steps. Bob skips paid preparation while you speak.'],
  voice: ['Read replies with Windows', 'Use the built-in voice on this PC. It may sound different from Bob’s natural voice.'],
  conversation: ['Use Quick conversation', 'Talk in turns and avoid paying for an open live line during pauses.'],
  listening: ['Use Thrifty listening', 'Transcribe at pauses. Live words may still be needed during a task or if transcription falls behind.'],
};
const money = (usd) => usd > 0 && usd < 0.0005 ? '< $0.001' : '$' + Number(usd || 0).toFixed(usd > 0 && usd < 0.1 ? 3 : 2);
const name = (v) => v[0].toUpperCase() + v.slice(1);
const spans = [['today', 'Today'], ['week', '7 days'], ['month', 'This month']];

export async function mount(el, { ui, call, go, on }) {
  const { h, head, button, seg } = ui;
  let view = await call('view'), span = 'week', busy = false, left = false, refresh = false, signature;
  const summary = h('div', { class: 'coach-summary card' }), bars = h('div', { class: 'coach-bars' });
  const amount = h('b', { class: 'coach-amount' }), caption = h('small', {}), tip = h('p', { class: 'coach-tip' });
  const facts = h('div', { class: 'coach-facts' }), controls = h('div', { class: 'coach-list card' });
  const message = h('p', { class: 'coach-message', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  const heading = h('h2', {}, 'Ways to spend less');
  const selected = new Map();
  const undo = button('Undo last change', () => change('undo', view.undo), 'quiet');
  const apply = button('Apply choices', () => change('apply', { id: view.id, keys: [...selected.keys()] }), 'main');
  const note = h('p', {}, 'Choose which settings to change.');
  const period = seg('Spending period', spans, span, (s) => { span = s; spending(); });
  summary.append(h('div', { class: 'coach-top' }, h('div', { 'aria-live': 'polite' }, caption, amount), period), bars, tip, facts);
  el.classList.add('cost-coach');
  el.append(head('Cost coach', 'See where your API credit goes and choose what to change.', button('Pace and cost', () => go('settings', 's-cost'))),
    h('section', { class: 'group', 'aria-label': 'Estimated spending in US dollars' }, summary),
    h('section', { class: 'group' }, heading, controls, h('div', { class: 'coach-actions' }, note, undo, apply), message),
    h('p', {}, 'Estimates use activity recorded on this PC. Your OpenAI account has the exact charges. Changes persist in Settings. You can undo the last change here until Bob quits.'));

  function spending() {
    const total = span === 'week' ? view.days.reduce((n, x) => n + x.usd, 0) : view[span];
    const rows = [...view.categories[span]];
    const rest = total - rows.reduce((n, r) => n + r.usd, 0);
    if (rest > 0.000001) rows.push({ kind: 'other', usd: rest });
    caption.textContent = { today: 'Estimated today', week: 'Estimated over seven days', month: 'Estimated this month' }[span];
    amount.textContent = money(total);
    bars.replaceChildren(...rows.map(({ kind, usd }) => {
      const bar = h('span', {});
      bar.style.width = Math.min(100, Math.max(1, 100 * usd / (total || usd))) + '%';
      return h('div', { class: 'coach-bar' }, h('span', {}, LABEL[kind] || LABEL.other), h('i', { 'aria-hidden': 'true' }, bar), h('b', {}, money(usd)));
    }));
    tip.textContent = HINT[rows[0]?.kind] || (rows.length ? 'Detailed costs are available for more recent requests.' : 'No charges recorded for this period. Try “What’s under my cursor?” for a local control lookup.');
    facts.replaceChildren(h('small', {}, 'This session  ', h('b', {}, money(view.session)), view.limit > 0 && ' of ' + money(view.limit)),
      h('small', {}, view.easy ? 'Daily Saver is active' : view.after > 0 ? 'Daily Saver starts at ' + money(view.after) : 'Daily Saver is off'));
  }
  function sync() {
    const together = selected.has('voice') && view.options.some((o) => o.key === 'conversation') && !selected.has('conversation');
    note.textContent = together ? 'Choose Quick conversation as well to use the Windows voice.' :
      selected.size ? selected.size + (selected.size === 1 ? ' change selected' : ' changes selected') : view.options.length ? 'Choose settings to change.' : '';
    apply.disabled = busy || !selected.size || together;
    apply.hidden = !view.options.length;
    undo.hidden = !view.undo;
    undo.disabled = busy;
  }
  function show() {
    spending();
    // A meter change cannot steal focus or reset a review in progress.
    const next = JSON.stringify(view.options.map(({ key, was }) => [key, was]).sort());
    if (next !== signature) {
      signature = next;
      const had = document.activeElement?.dataset?.cost;
      for (const [key, was] of selected) if (!view.options.some((o) => key === o.key && was === o.was)) selected.delete(key);
      controls.replaceChildren(...view.options.map(({ key, was, to }) => {
        const [title, text] = DETAILS[key];
        const box = h('input', { type: 'checkbox', 'data-cost': key, checked: selected.has(key), 'aria-label': title,
          onchange: () => { if (box.checked) selected.set(key, was); else selected.delete(key); sync(); } });
        return h('label', { class: 'coach-choice' }, box, h('span', {}, h('b', {}, title), h('small', {}, text)), h('em', {}, name(was) + ' → ' + name(to)));
      }));
      if (had) [...controls.querySelectorAll('input')].find((x) => x.dataset.cost === had)?.focus({ preventScroll: true });
      if (!view.options.length) controls.append(h('div', { class: 'coach-choice' }, 'Your current settings already use the lower-cost options.'));
    }
    sync();
  }
  async function change(action, data) {
    if (busy || left) return;
    busy = true;
    sync();
    try {
      view = await call(action, data);
      if (left) return;
      selected.clear();
      signature = null;
      message.textContent = action === 'apply' ? 'Choices applied. Your spending limits are unchanged.' :
        view.skipped ? 'I kept the settings you changed separately and restored the rest.' : 'Previous settings restored.';
      message.focus({ preventScroll: true });
    } catch (e) {
      message.textContent = e.message;
      refresh = true;
    } finally {
      busy = false;
      if (!left) { show(); if (refresh) update(); }
    }
  }
  async function update() {
    if (busy) { refresh = true; return; }
    busy = true;
    try {
      do {
        refresh = false;
        view = await call('view');
        if (left) return;
        show();
      } while (refresh);
    } catch { message.textContent = 'I couldn’t refresh spending. Reopen Cost coach to try again.'; }
    finally { busy = false; if (!left) sync(); }
  }
  on(update);
  const midnight = setInterval(() => { if (!document.hidden) update(); }, 60000);
  show();
  return () => { left = true; clearInterval(midnight); };
}
