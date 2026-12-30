// All Windows strings are text nodes. A visit owns the report until this page closes.
export async function mount(el, { call, on, ui }) {
  const { h, button, select, note } = ui;
  const id = await call('enter'), ask = (name, data) => call(name, { id, data });
  let state = await ask('view'), left = false, busy = false, auto, step = 0;
  const status = h('div', { class: 'pc-status', role: 'status', 'aria-live': 'polite' });
  const body = h('div', { class: 'pc-stack' });
  const date = (at, full = true) => new Date(at).toLocaleString(undefined, { ...(full && { month: 'short', day: 'numeric' }), hour: 'numeric', minute: '2-digit', second: '2-digit' });
  const elapsed = ms => {
    const [size, name] = ms >= 86400000 ? [86400000, 'day'] : ms >= 3600000 ? [3600000, 'hour'] : ms >= 60000 ? [60000, 'minute'] : [1000, 'second'];
    const n = Math.max(1, Math.round(ms / size));
    return n + ' ' + name + (n === 1 ? '' : 's');
  };
  const card = (...kids) => h('section', { class: 'card pc-stack' }, kids);
  const row = (...kids) => h('div', { class: 'pc-row' }, kids);
  const small = text => h('small', {}, text);
  const heading = text => h('h2', {}, text);
  const title = text => h('span', { class: 'pc-caption' }, text);
  function act(words, op, data = {}, style = '') {
    const item = button(words, () => work(op, data), style);
    item.dataset.pcAction = op + (data.id || '');
    return item;
  }
  const guide = (kind, label = 'Show me how') => act(label, 'guide', { id: kind });
  function focus(selector) {
    const next = body.querySelector(selector);
    if (next) { next.focus({ preventScroll: true }); next.scrollIntoView({ block: 'nearest' }); }
  }
  async function work(op, data) {
    if (left || busy) return;
    busy = true;
    const was = document.activeElement?.dataset?.pcAction;
    body.setAttribute('aria-busy', 'true');
    status.textContent = op === 'scan' ? 'Reading local Windows records…' : op === 'explain' ? 'Checking the code…' : '';
    try {
      const next = await ask(op, data);
      if (left) return;
      state = next;
      step = 0;
      status.textContent = '';
      draw();
      if (op === 'scan' && state.report?.choices.length) focus('.pc-finding h2');
      else if (op === 'guide') focus('.pc-guide');
      else if (op === 'select') focus('select');
      else if (op === 'explain' && state.report?.meaning) focus('.pc-meaning');
      else if (['try', 'observe', 'finish', 'undo'].includes(op) && state.actions.length) focus('.pc-last');
      else if (was) focus('[data-pc-action="' + was + '"]');
    } catch (e) { if (!left) status.textContent = e.message || 'I couldn’t finish that check.'; }
    finally { busy = false; body.removeAttribute('aria-busy'); }
  }
  function readout() {
    const r = state.report, label = r.choices[r.index];
    const strength = h('span', { class: 'pc-strength', 'data-level': r.confidence },
      h('i', { 'aria-hidden': 'true' }), r.confidence + ' evidence');
    const finding = h('section', { class: 'card pc-stack pc-finding' },
      row(strength, small(label.title + ' · ' + date(r.at)), r.code && h('code', {}, r.code)),
      h('h2', { tabIndex: -1 }, r.reason),
      r.module && small('Reported module · ' + [r.module, r.version].filter(Boolean).join(' · ')),
      small('Confidence describes the failure Windows recorded. The underlying cause may still be unknown.'),
      h('div', { class: 'pc-next' }, title('Try this first'), h('strong', {}, r.action),
        row(guide(r.guide), !state.trial && act('I tried this · watch for repeats', 'observe', { at: r.at }, 'quiet'))),
      row(act('Microsoft · ' + r.citation, 'source', { at: r.at }, 'quiet')));
    const optional = r.offer && !state.trial && card(heading('Optional power plan trial'),
      h('p', {}, 'If the driver check didn’t help, try Balanced. It can lower peak speed and may have no effect on the crash.'),
      small('I’ll ask first and try to create a restore point. If this stop code returns, I’ll restore High Performance unless you change plans or a heat or hardware warning appears.'),
      row(act('Review trial', 'try', { at: r.at }), guide('restore', 'About restore points')));
    const extra = r.rare && card(heading('Unfamiliar code'),
      small('Optional AI explanation. Only the code, a valid module filename and its version can leave this PC. No reports, dumps or event text.'),
      r.meaning ? h('div', { class: 'pc-meaning', tabIndex: -1 }, title('AI interpretation · unverified'), h('p', {}, r.meaning)) :
        row(h('code', {}, r.code), small([r.module, r.version].filter(Boolean).join(' · '))),
      !r.meaning && (state.cloud ? row(act('Ask about this code', 'explain', { at: r.at })) : small('A key is required for this option.')));
    const timeline = card(row(heading('Ten minutes before'), small(date(r.at - 600000, false) + ' – ' + date(r.at, false))),
      r.at !== r.logged && small('Windows recorded the restart at ' + date(r.logged) + '.'),
      r.at === r.logged && label.kind === 'pc' && small('The exact shutdown time was unavailable. Times use the first matching restart record.'),
      entries(r.before, 'No matching events in this interval.'),
      details('Related reports and dump names', r.related, 'No matching reports found.'),
      details('Changes in the preceding week', r.changes, 'No installations or device changes located in this interval.'));
    const repeated = card(title('Recent history'), heading(r.repeated === 1 ? 'First matching record in 30 days' : r.repeated + ' matching records in 30 days'),
      small(r.usual ? 'Typical time between these failures was about ' + elapsed(r.usual) + '.' : 'At least three matching failures are needed to estimate how often this happens.'));
    return [finding, h('div', { class: 'pc-columns' }, timeline, repeated), optional, extra];
  }
  function entries(list, empty) {
    return list.length ? h('ol', { class: 'pc-events' }, list.map(v => h('li', {}, h('time', { datetime: new Date(v.at).toISOString() }, date(v.at)),
      h('div', {}, h('strong', {}, v.title || v.note), v.detail && small(v.detail))))) : small(empty);
  }
  function details(label, list, empty) {
    return h('details', {}, h('summary', {}, label), entries(list, empty));
  }
  function instructions() {
    const { title: name, steps } = state.guide;
    function go(n) {
      if (n >= steps.length) { state.guide = null; draw(); focus('[data-pc-action="scan"]'); return; }
      step = n;
      draw();
      focus('.pc-guide');
    }
    return h('section', { class: 'pc-guide card pc-stack', tabIndex: -1, 'aria-label': name },
      title('Show me · ' + (step + 1) + ' of ' + steps.length), heading(name),
      h('progress', { max: steps.length, value: step + 1, 'aria-label': 'Steps completed' }),
      h('p', { 'aria-live': 'polite' }, steps[step]),
      row(step > 0 && button('Back', () => go(step - 1)), button(step === steps.length - 1 ? 'Done' : 'Next', () => go(step + 1), 'flow'),
        button('Close guide', () => go(steps.length), 'quiet')));
  }
  function history() {
    const t = state.trial;
    const labels = { watching: 'Watching for a repeat', returned: 'It happened again', likely: 'That was probably it', review: 'Check the result', pending: 'The change was interrupted' };
    return card(t && heading(labels[t.mode]), t && small('Started ' + date(t.start) + (t.due ? ' · Typical interval ends ' + date(t.due) : ' · No reliable interval yet')),
      state.actions[0] && h('p', { class: 'pc-last', tabIndex: -1 }, state.actions[0].note),
      t && t.mode === 'returned' && guide(t.guide === 'restart' ? 'access' : t.guide === 'driver' ? 'driver' : 'restart', 'Show the next check'),
      t && t.mode === 'watching' && small('I check for repeats while Bob runs. Changes in usage can also affect the result.'),
      t && t.plan && row(act('Undo power plan change', 'undo'), guide('restore', 'Restore point guide')),
      t && row(act('End check and keep settings', 'finish', {}, 'quiet')),
      details('What was done', state.actions, 'No actions yet.'),
      !t && row(act('Forget my notes', 'forget', {}, 'quiet')));
  }
  function draw() {
    const { report: r } = state;
    const intro = h('section', { class: 'card pc-toolbar pc-row' + (state.checked ? '' : ' pc-welcome') },
      r?.choices.length ? h('div', { class: 'pc-row' }, title('Last 30 days · Newest first'),
        select('Choose a failure', r.choices.map((v, i) => [i, v.title + ' · ' + date(v.at)]), r.index, index => work('select', { index }))) :
      h('div', { class: 'pc-stack' }, title('On this PC · Last 30 days'),
        heading('Find out what happened'),
        small('I’ll check failures, changes, memory and heat. Dump files stay closed.')),
      state.supported ? act(state.checked ? 'Check again' : 'Check Windows', 'scan', {}, 'flow') : small('This check requires Windows.'));
    const missing = !!r?.missing.length && card(heading('Some records were unavailable'), h('p', {}, r.missing.join(' · ')),
      small('Logs may be empty, disabled or restricted. An administrator may be needed to check protected logs or create a restore point. I won’t ask Windows to elevate access.'),
      row(guide('access', 'Check restricted logs'), guide('restore', 'Restore point guide')));
    const settings = card(row(heading('Quiet notices'), act(state.notices ? 'Turn notices off' : 'Turn notices on', 'notices', { on: !state.notices })),
      small(state.notices ? 'A silent line after a crash or unexpected restart. No program names or codes on screen.' : 'Ask “Why did it crash?” at any time. A check you asked me to watch continues separately.'),
      state.notices && !state.listening && small('Live app monitoring is starting or unavailable. You can still check manually.'),
      small('Closing this page clears the report. Your preferences and notes about checks you choose to track are encrypted under your Windows account.'));
    const results = r?.choices.length ? readout() : r ? [note('I found no matching failure in the Windows records I could read.')] : [];
    body.replaceChildren(...[intro, state.guide && instructions(), state.trial && history(), ...results, missing, !state.trial && state.actions.length > 0 && history(), settings].filter(Boolean));
    // One wait at a time, and one try: a page that is drawn again must not ask Windows twice, nor again after a failure.
    clearTimeout(auto);
    if (state.auto) {
      const until = Date.now() + 5000;
      const check = () => {
        if (left || !state.auto) return;
        if (document.hasFocus()) { state.auto = false; void work('scan', { only: state.only }); }
        else if (Date.now() < until) auto = setTimeout(check, 100);
      };
      auto = setTimeout(check, 100);
    }
  }
  on(event => {
    if (event?.expired) { left = true; clearTimeout(auto); body.replaceChildren(note('Open PC Doctor again to continue.')); status.textContent = ''; }
    if (event?.refresh) void work('view');
  });
  el.classList.add('pc-doctor');
  el.append(ui.head('PC Doctor', 'A clear account of a Windows restart or an app that closed unexpectedly.'), status, body);
  draw();
  return () => { left = true; clearTimeout(auto); call('leave', id).catch(() => {}); };
}
