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
const CHOICE = { pace:'model pace', voice:'spoken replies', conversation:'conversation', listening:'listening' };
const money = (usd) => usd > 0 && usd < 0.0005 ? '< $0.001' : '$' + Number(usd || 0).toFixed(usd > 0 && usd < 0.1 ? 3 : 2);
const name = (v) => v[0].toUpperCase() + v.slice(1);
const spans = [['today', 'Today'], ['week', '7 days'], ['month', 'This month']];
const date = new Intl.DateTimeFormat('en', { month:'short', day:'numeric' });
const weekday = new Intl.DateTimeFormat('en', { weekday:'short' });
const noon = (day) => new Date(day + 'T12:00:00');
function compare(total, prior, span) {
  if (!prior) return '';
  const start = date.format(noon(prior.from)), end = date.format(noon(prior.through));
  const when = span === 'today' ? 'yesterday' : start === end ? start : start + ' – ' + end;
  if (!prior.usd) return total ? 'No charges recorded for ' + when + '.' : '';
  const delta = total - prior.usd;
  const text = !total ? 'Recorded for ' + when + ' · ' + money(prior.usd) :
    Math.abs(delta) < 1e-9 ? 'Same as ' + when :
      money(Math.abs(delta)) + (delta > 0 ? ' more than ' : ' less than ') + when + ' (' + money(prior.usd) + ')';
  const change = prior.driver;
  return text + (change ? '. ' + LABEL[change.kind] + (change.delta > 0 ? ' rose by ' : ' fell by ') + money(Math.abs(change.delta)) + '.' : '.');
}

export async function mount(el, { ui, call, go, on }) {
  const { h, head, button, seg } = ui;
  let view = await call('view', { opening:true }), span = 'week', day, signature;
  if (view.report?.span === 'yesterday') {
    if (view.days.some((d) => d.usd > 0)) day = view.days.at(-2)?.day;
  } else if (view.report?.span) span = view.report.span;
  let busy = false, reading = false, left = false, refresh = false, revision = 0;
  const summary = h('div', { class: 'coach-summary card' }), bars = h('div', { class: 'coach-bars' });
  const amount = h('b', { class: 'coach-amount' }), caption = h('small', {}), tip = h('p', { class: 'coach-tip' });
  const facts = h('div', { class: 'coach-facts' }), controls = h('div', { class: 'coach-list card' });
  const message = h('p', { class: 'coach-message', role: 'status', 'aria-live': 'polite', tabindex: '-1' });
  const heading = h('h2', {}, 'Keep costs down across sessions');
  const report = h('p', { class:'coach-report', role:'status' }, view.report?.text);
  const retry = button('Refresh spending', () => update());
  const stale = h('div', { class:'coach-stale', hidden:true }, h('p', { role:'status' }, 'Spending might be out of date.'), retry);
  const selected = new Map();
  const review = button('', () => {
    const box = [...controls.querySelectorAll('input')].find((b) => b.dataset.cost === review.dataset.choice);
    box?.closest('label')?.scrollIntoView({ block:'nearest' });
    box?.focus({ preventScroll:true });
  }, 'quiet');
  const temporary = button('', () => change('session', { id:view.id, on:!view.sessionSaver }), 'main');
  const status = h('span', { class:'coach-badge', role:'status' });
  const reply = h('p', { class:'coach-feedback', role:'status' });
  const paused = h('p', { class:'coach-pending', role:'status', hidden:true }, 'Answer the open permission question to change Session Saver.');
  const saver = h('section', { class:'coach-saver card', 'aria-label':'Session Saver' },
    h('div', {}, h('h2', {}, 'Session Saver', status),
      h('p', { id:'coach-effect' }, 'Try Saver, Thrifty listening and Windows speech until Bob rests. Muted speech stays off. Natural conversation pauses. API charges may still apply.'),
      paused, reply), temporary);
  temporary.setAttribute('aria-describedby', 'coach-effect');
  const comparison = h('small', { class:'coach-comparison' });
  const allDays = button('All 7 days', () => {
    const previous = day;
    report.textContent = '';
    day = null;
    spending();
    dayButtons.find((b) => b.dataset.day === previous)?.focus({ preventScroll:true });
  }, 'quiet');
  const dayButtons = Array.from({ length:7 }, () => {
    const b = h('button', { class:'coach-day', onclick:() => {
      report.textContent = '';
      day = b.dataset.day === day ? null : b.dataset.day;
      spending();
    } }, h('i', { 'aria-hidden':'true' }, h('span')), h('span', { 'aria-hidden':'true' }), h('span', { 'aria-hidden':'true' }));
    return b;
  });
  const history = h('div', { class:'coach-history' },
    h('div', { class:'coach-scale' }, h('small', {}, 'Choose a day to see its costs'), allDays),
    h('div', { class:'coach-days', role:'group', 'aria-label':'Daily spending' }, dayButtons));
  const undo = button('Undo last change', () => change('undo', view.undo), 'quiet');
  const apply = button('Apply choices', () => change('apply', { id: view.id, keys: [...selected.keys()] }), 'main');
  const note = h('p', {}, 'Choose which settings to change.');
  const period = seg('Spending period', spans, span, (s) => { span = s; day = null; report.textContent = ''; spending(); });
  summary.append(h('div', { class: 'coach-top' }, h('div', { 'aria-live': 'polite', 'aria-atomic':'true' }, caption, amount), period),
    stale, comparison, history, bars, h('div', { class:'coach-guide' }, tip, review), facts);
  el.classList.add('cost-coach');
  el.append(head('Cost coach', 'See where your API credit goes and choose what to change.', button('Pace and cost', () => go('settings', 's-cost'))),
    h('section', { class: 'group', 'aria-label': 'Estimated spending in US dollars' }, report, saver, summary),
    h('section', { class: 'group' }, heading, controls, h('div', { class: 'coach-actions' }, note, undo, apply), message),
    h('p', {}, 'Estimates use activity recorded on this PC. Your OpenAI account has the exact charges. You can undo the last saved change here until Bob quits.'),
    h('p', { class:'coach-examples' }, 'For a local answer, type “How much did Bob spend on web searches today?” or “Compare Bob’s costs this week.”'));

  function historyOfWeek() {
    const peak = Math.max(...view.days.map((d) => d.usd));
    history.hidden = span !== 'week' || !peak || view.days.length !== 7 || !view.days.every((d) => d.day && d.rows);
    if (history.hidden) return;
    allDays.hidden = !day;
    for (const [i, entry] of view.days.entries()) {
      const b = dayButtons[i], local = noon(entry.day), title = weekday.format(local) + ', ' + date.format(local) + ' · ' + money(entry.usd);
      b.dataset.day = entry.day;
      b.title = title;
      b.setAttribute('aria-label', title);
      b.setAttribute('aria-pressed', String(day === entry.day));
      b.firstChild.firstChild.style.height = (entry.usd > 0 ? Math.max(6, entry.usd * 100 / peak) : 0) + '%';
      b.children[1].textContent = weekday.format(local);
      b.children[2].textContent = local.getDate();
    }
  }

  function spending() {
    const chosen = day && view.days.find((d) => d.day === day);
    if (!chosen) day = null;
    const total = chosen ? chosen.usd : span === 'week' ? view.days.reduce((n, x) => n + x.usd, 0) : view[span];
    const rows = [...(chosen ? chosen.rows : view.categories[span])];
    const rest = total - rows.reduce((n, r) => n + r.usd, 0);
    if (rest > 0.000001) rows.push({ kind: 'other', usd: rest });
    const label = chosen ? 'Estimated on ' + date.format(noon(day)) : { today: 'Estimated today', week: 'Estimated over seven days', month: 'Estimated this month' }[span];
    // Keep the live region quiet when a different day's receipt arrives.
    if (caption.textContent !== label) caption.textContent = label;
    const formatted = money(total);
    if (amount.textContent !== formatted) amount.textContent = formatted;
    comparison.textContent = chosen ? '' : compare(total, view.prior?.[span], span);
    historyOfWeek();
    bars.replaceChildren(...rows.map(({ kind, usd }) => {
      const bar = h('span', {});
      bar.style.width = Math.min(100, Math.max(1, 100 * usd / (total || usd))) + '%';
      return h('div', { class: 'coach-bar' }, h('span', {}, LABEL[kind] || LABEL.other), h('i', { 'aria-hidden': 'true' }, bar), h('b', {}, money(usd)));
    }));
    tip.textContent = HINT[rows[0]?.kind] || (rows.length ? 'Detailed costs are available for more recent requests.' : 'No charges recorded for this period. Try “What’s under my cursor?” for a local control lookup.');
    const choice = rows.length && view.options.find((o) => o.kind === rows[0].kind);
    review.hidden = !choice;
    if (choice) {
      review.dataset.choice = choice.key;
      review.textContent = 'Review ' + CHOICE[choice.key];
    }
    const session = view.awake === false && !view.session ? h('small', {}, 'No session charges recorded') :
      h('small', {}, view.awake === false ? 'Last session  ' : 'This session  ', h('b', {}, money(view.session)), view.limit > 0 && view.awake !== false && ' of ' + money(view.limit));
    if (view.awake && Number.isFinite(view.left)) session.append(' · ', h('b', {}, view.left > 0 ? money(view.left) + ' left' : 'At the session limit'));
    const daily = view.easy ? 'Daily Saver is active' : !view.after ? 'Daily Saver is off' :
      view.fullToday ? 'Daily Saver is paused for today' : 'Daily Saver starts at ' + money(view.after);
    facts.replaceChildren(session, h('small', {}, daily));
  }
  function sync() {
    const together = selected.has('voice') && view.options.some((o) => o.key === 'conversation') && !selected.has('conversation');
    note.textContent = together ? 'Choose Quick conversation as well to use the Windows voice.' :
      selected.size ? selected.size + (selected.size === 1 ? ' change selected' : ' changes selected') : view.options.length ? 'Choose settings to change.' : '';
    apply.disabled = busy || !selected.size || together;
    apply.hidden = !view.options.length;
    undo.hidden = !view.undo;
    undo.disabled = busy;
    review.disabled = busy;
    temporary.disabled = busy || !!view.awaitingApproval;
    paused.hidden = !view.awaitingApproval;
    for (const box of controls.querySelectorAll('input')) box.disabled = busy;
  }
  function show() {
    saver.hidden = typeof view.sessionSaver !== 'boolean';
    saver.classList.toggle('active', !!view.sessionSaver);
    const label = view.sessionSaver ? view.awake ? 'On until rest' : 'On for next session' : 'Off';
    if (status.textContent !== label) status.textContent = label;
    temporary.textContent = view.sessionSaver ? 'End Session Saver' : view.awake ? 'Use Session Saver' : 'Use next session';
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
          'aria-describedby':'coach-' + key + '-detail',
          onchange: () => { if (box.checked) selected.set(key, was); else selected.delete(key); sync(); } });
        const detail = h('small', { id:'coach-' + key + '-detail' }, text, h('span', { class:'coach-basis' }));
        return h('label', { class: 'coach-choice' }, box, h('span', {}, h('b', {}, title), detail), h('em', {}, name(was) + ' → ' + name(to)));
      }));
      if (had) [...controls.querySelectorAll('input')].find((x) => x.dataset.cost === had)?.focus({ preventScroll: true });
      if (!view.options.length) controls.append(h('div', { class: 'coach-choice' }, 'Your current settings already use the lower-cost options.'));
    }
    for (const box of controls.querySelectorAll('input')) {
      const o = view.options.find((item) => item.key === box.dataset.cost);
      const basis = box.closest('label').querySelector('.coach-basis');
      const text = o.usd > 0 ? ' ' + LABEL[o.kind] + ' · ' + money(o.usd) + ' in the last 7 days.' : '';
      if (basis.textContent !== text) basis.textContent = text;
    }
    sync();
  }
  async function change(action, data) {
    if (busy || left) return;
    const session = action === 'session', focus = session && document.activeElement === temporary;
    const feedback = session ? reply : message;
    report.textContent = '';
    revision++;
    busy = true;
    sync();
    try {
      view = await call(action, data);
      if (left) return;
      stale.hidden = true;
      if (session) {
        reply.textContent = view.sessionSaver ? 'Ends when Bob rests. Your saved settings and limits stay the same.' :
          view.easy ? 'Daily Saver still applies.' : 'Using your saved settings.';
        return;
      }
      selected.clear();
      signature = null;
      message.textContent = action === 'apply' ? 'Choices applied. Your spending limits are unchanged.' :
        view.skipped ? 'I kept the settings you changed separately and restored the rest.' : 'Previous settings restored.';
      message.focus({ preventScroll: true });
    } catch (e) {
      if (left) return;
      feedback.textContent = /^(?:Answer the open question|Bring Cost coach|Select Quick conversation|Check Session Saver|Review these choices|Settings changed)/.test(e.message) ?
        e.message : session ? 'I couldn’t switch Session Saver. Check its status and try again.' : 'I couldn’t save that change. Check your settings and try again.';
      refresh = true;
    } finally {
      busy = false;
      if (!left) {
        show();
        if (focus && document.activeElement === document.body) temporary.focus({ preventScroll:true });
        if (refresh) update();
      }
    }
  }
  async function update() {
    if (left) return;
    if (busy || reading) { refresh = true; return; }
    const started = revision;
    reading = true;
    retry.setAttribute('aria-busy', 'true');
    refresh = false;
    try {
      // A meter refresh cannot swallow a click or overwrite a more recent edit.
      const next = await call('view');
      if (left || revision !== started) return;
      if (document.activeElement === retry) period.querySelector('[aria-checked="true"]').focus({ preventScroll:true });
      stale.hidden = true;
      if (next.sessionSaver !== view.sessionSaver || next.awake !== view.awake || next.awaitingApproval !== view.awaitingApproval) reply.textContent = '';
      if (next.session !== view.session || next.sessionSaver !== view.sessionSaver || next.awake !== view.awake || next.left !== view.left ||
        next.limit !== view.limit || next.days.at(-1)?.day !== view.days.at(-1)?.day) report.textContent = '';
      view = next;
      show();
    } catch {
      if (!left && revision === started) stale.hidden = false;
    } finally {
      reading = false;
      retry.removeAttribute('aria-busy');
      if (refresh && !busy && !left) update();
    }
  }
  on(update);
  // Receipts and settings already push updates. An idle, visible dashboard
  // only needs another read when the local date changes.
  let stamp = new Date().toDateString();
  const rollover = () => {
    const today = new Date().toDateString();
    if (!document.hidden && stamp !== today) { stamp = today; update(); }
  };
  const midnight = setInterval(rollover, 60000);
  document.addEventListener('visibilitychange', rollover);
  show();
  return () => { left = true; clearInterval(midnight); document.removeEventListener('visibilitychange', rollover); };
}
