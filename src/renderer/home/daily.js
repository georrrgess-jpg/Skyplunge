// Common controls and session boundary for the three private Home pages.
export async function panel(el, { ui, call, on }, name) {
  const { h } = ui, id = await call('enter');
  let left = false, busy = false;
  const ask = (key, data) => call(key, { id, data });
  el.classList.add('daily-page', name + '-page');
  const note = h('div', { class: 'daily-note', role: 'status', hidden: true });
  const main = h('div', {});
  const say = (text) => {
    if (left) return;
    note.hidden = !text;
    note.textContent = text || '';
  };
  el.append(note, main);
  async function run(fn, b) {
    if (busy || left) return;
    busy = true;
    if (b) b.disabled = true;
    main.setAttribute('aria-busy', 'true');
    say('');
    try { await fn(); }
    catch (e) { say(e.message || 'Try that again.'); note.scrollIntoView({ block: 'nearest' }); }
    finally {
      if (b) b.disabled = false;
      busy = false;
      main.removeAttribute('aria-busy');
    }
  }
  const action = (label, fn, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick: (e) => run(fn, e.currentTarget) }, label);
  const row = (...args) => h('div', { class: 'daily-actions' }, ...args);
  const field = (label, node) => h('label', { class: 'daily-field' }, h('span', {}, label), node);
  const input = (value, opts = {}) => h('input', { class: 'input', autocomplete: 'off', value, ...opts });
  const select = (values, value) => {
    const node = h('select', {}, values.map(([key,label]) => h('option', { value: String(key) }, label)));
    node.value = String(value);
    return node;
  };
  const tick = (label, checked, onchange) => h('label', { class: 'daily-tick' }, h('input', { type: 'checkbox', checked, ...(onchange && { onchange }) }), label);
  let popup;
  function confirm(title, text, body, yes, fn) {
    popup?.();
    ui.dialog({ title, text, body: h('div',{class:'daily-dialog'},body), immediate: true, acts: (close) => {
      popup = close;
      return ui.acts({ other: ui.button('Cancel', () => close()), main: ui.button(yes, () => { close(); run(fn); }, 'flow') });
    }, onclose: () => { popup = null; } });
  }
  const leave = () => { left = true; popup?.(); call('leave', id).catch(() => {}); };
  return { ask, h, main, run, action, row, say, field, input, select, tick, confirm, leave, on, alive: () => !left };
}
