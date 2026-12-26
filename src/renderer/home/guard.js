// This page runs under content protection. Addresses, excerpts and mail names
// stay as text, never links, markup, navigation history or saved page state.
import { ICONS } from '../icons.js';

const levels = ['Nothing found', 'Have a second look', 'Stop'];
const time = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const age = (days) => days === 0 ? 'Less than a day' : days === 1 ? '1 day' : days.toLocaleString() + ' days';

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, button, acts, dialog, busy, toast } = ui;
  let state = await call('enter');
  const { session } = state;
  const ask = (name, fields) => call(name, { session, ...fields });
  const shell = h('div', { class: 'guard-home' });
  const status = h('p', { class: 'sg-status', role: 'status' });
  const input = h('input', {
    class: 'input', type: 'text', dir: 'ltr', placeholder: 'Paste a web address', 'aria-label': 'Web address',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 4096,
  });
  let selected, gone = false, dismiss, expiry, revision = 0, nextPreview, preparing = false;
  const symbol = (name) => icon(...ICONS[name]);
  const note = (text) => h('p', { class: 'sg-note' }, text);
  const row = (...body) => h('div', { class: 'sg-line' }, ...body);
  const address = (text) => h('bdi', { dir: 'ltr', class: 'sg-address' }, text);
  function destination({ address: text, domain }) {
    const at = text.lastIndexOf(domain);
    if (at <= 0) return address(text);
    const host = address(text.slice(0, at));
    host.append(h('span', { class: 'sg-domain' }, text.slice(at)));
    return host;
  }
  const badge = (n) => h('span', { class: 'sg-badge', 'data-level': String(n) },
    n === 2 ? icon('m8 3 8 0 5 5v8l-5 5H8l-5-5V8z', 'M12 7v6m0 3v.2') : symbol(n ? 'eye' : 'search'), levels[n]);
  const act = (title, work, style) => button(title, async (e) => {
    const b = e.currentTarget;
    if (b.hasAttribute('aria-busy') || gone) return;
    try { await busy(b, work); }
    catch (error) { if (!gone) toast(error.message); }
  }, style);

  async function preview(item, kind) {
    if (dismiss || preparing || gone) return;
    preparing = true;
    let grant;
    try { grant = await ask('prepare', { id: item.id, kind }); }
    finally { preparing = false; }
    if (gone || selected !== item.id) { await ask('cancel').catch(() => {}); return; }
    const model = kind === 'model';
    const pending = h('p', { class: 'sg-progress', role: 'status' });
    const cancel = button('Cancel', () => dismiss?.());
    const text = h('pre', { class: 'sg-packet', tabindex: '0', dir: 'ltr', 'aria-label': 'Data to send' }, grant.payload);
    const send = act(model ? 'Send preview' : 'Send domain', async () => {
      clearTimeout(timeout);
      send.disabled = true;
      pending.textContent = model ? 'Checking with OpenAI…' : 'Reading the registration date…';
      cancel.textContent = 'Stop checking';
      try {
        const next = await ask('send', { token: grant.token });
        if (gone || dismiss !== close) return;
        close(true);
        paint(next, { id: item.id }, true);
      } catch (e) {
        if (gone || dismiss !== close) return;
        cancel.textContent = 'Close';
        pending.textContent = e.message;
      }
    }, 'main');
    const timeout = setTimeout(() => {
      send.disabled = true;
      pending.textContent = 'Preview expired. Open a new preview to send.';
    }, 90000);
    const close = dismiss = dialog({
      title: model ? 'Review with OpenAI' : 'Check domain age',
      text: model
        ? 'Read the exact details below. Cancel if you see personal information. This uses your API key and may cost money.'
        : 'The registry can tell Bob when a domain was registered. A page on it could be much newer.',
      wide: model, immediate: true, first: cancel,
      body: [
        h('div', { class: 'sg-recipient' }, symbol('globe'), 'Goes to ', address(grant.recipient)),
        text, pending,
      ],
      acts: () => acts({ other: cancel, main: send }),
      onclose(done) {
        clearTimeout(timeout);
        text.textContent = '';
        dismiss = null;
        if (!done) ask('cancel').catch(() => {});
      },
    });
  }

  function result(item) {
    const fields = [];
    function field(label, content) {
      if (content) fields.push(h('dt', {}, label), h('dd', {}, content));
    }
    if (item.sender) field('From', address(item.sender));
    if (item.replies.length) field('Reply to', item.replies.map(address));
    if (item.domains.length) field('Links to', item.domains.map(address));
    field('Asks for', item.requests.join(' · '));
    field('Domain age', [
      address(item.domain),
      item.ageDays !== null ? age(item.ageDays) : item.canDate ? 'Unknown' : 'No registry available',
    ]);
    const actions = [
      state.canAsk ? act(item.model ? 'Review again' : 'Review with OpenAI', () => preview(item, 'model'), item.model ? '' : 'flow') : button('Set up OpenAI', () => go('settings')),
      item.canDate && item.ageDays === null && act('Check domain age', () => preview(item, 'registry')),
    ];
    const model = item.model && h('div', { class: 'sg-model' }, symbol('search'),
      item.level && !item.model.level ? 'OpenAI found no additional signs.' : 'Reviewed with OpenAI');
    return h('section', { class: 'card sg-result', 'data-level': String(item.level), tabindex: '-1', 'aria-label': 'Check result' },
      h('div', { class: 'sg-between' }, badge(item.level), note(item.origin + ' · ' + time(item.at))),
      h('h2', {}, destination(item)),
      item.level !== 0 && h('p', { class: 'sg-reason' }, item.reason),
      model, h('dl', {}, fields), row(...actions),
      note('You’ll see exactly what would leave this PC and choose whether to send it.'));
  }

  function history() {
    const recent = state.items.map((item) => h('button', {
      class: 'sg-past', 'aria-pressed': String(item.id === selected),
      onclick: () => paint(state, { id: item.id }, true),
    }, symbol(item.sender ? 'mail' : 'globe'),
    h('span', {}, address(item.address), h('small', {}, item.origin + ' · ' + time(item.at))), badge(item.level)));
    return h('section', { class: 'sg-list' },
      h('div', { class: 'sg-between' }, h('h2', {}, 'Recent checks'), act('Clear checks', async () => {
        input.value = '';
        paint(await ask('clear'));
        input.focus();
      }, 'quiet')),
      h('div', { class: 'card' }, recent),
      note('Up to eight checks stay in memory for 15 minutes. Clearing them also forgets domain ages.'));
  }

  const check = act('Check address', async () => {
    const url = input.value.trim();
    if (!url) { input.focus(); return; }
    const next = await ask('check', { url });
    input.value = '';
    paint(next, next.select, true);
  }, 'main');
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) check.click(); });
  function local() {
    return h('div', { class: 'card sg-paste' },
      h('div', { class: 'sg-line' }, symbol('link'), input, check),
      note('Checks the address without opening it. To check a page or email, ask Bob “Is this real?”'));
  }
  function intro() {
    const off = !state.enabled;
    const toggle = act(off ? 'Turn on Scam guard' : 'Turn off', async () => {
      const next = await ask('toggle', { on: off });
      input.value = '';
      paint(next);
      (next.enabled ? input : shell.querySelector('.sg-intro button'))?.focus();
    }, off ? 'main' : 'quiet');
    return h('section', { class: 'card sg-intro', 'data-on': String(!off) },
      h('div', { class: 'sg-between' },
        h('div', { class: 'sg-state' }, symbol('guard'), h('h2', {}, off ? 'Scam guard is off' : state.awake ? 'Local checks are on' : 'On · Waiting for Bob to wake')),
        toggle),
      off && h('p', {}, 'While Bob is awake, he can check a page that asks for a password, card or download. He also checks the sender, reply address and links in mail he reads for you.'),
      off && h('div', { class: 'sg-examples' },
        h('div', {}, badge(1), note('A quiet note on the bar when something looks unusual.')),
        h('div', {}, badge(2), note('Bob pauses his action and shows you the reason and the actual address.'))));
  }
  function paint(next, select, focus = false) {
    if (gone) return;
    revision++;
    state = next;
    const item = state.items.find((r) => r.id === (select?.id || selected)) || state.items[0];
    if (!state.enabled || selected !== item?.id) {
      dismiss?.();
      nextPreview = null;
      if (item) ask('select', { id: item.id }).catch(() => {});
    }
    selected = item?.id;
    clearTimeout(expiry);
    if (state.items.length) {
      const at = Math.min(...state.items.map((r) => r.at));
      expiry = setTimeout(() => refresh(), Math.max(1000, at + 900100 - Date.now()));
    }
    const typing = document.activeElement === input;
    const sections = [
      head('Scam guard', 'Spot misleading addresses and unusual requests. A check can miss a scam.'),
      intro(), state.enabled && item && result(item), state.enabled && local(), state.enabled && item && history(),
      h('div', { class: 'sg-privacy' }, symbol('lock'),
        note('Automatic checks run on this PC. Bob uses readable browser labels and addresses and skips recognized private windows. Domain age and OpenAI checks are optional.')),
    ];
    shell.replaceChildren(...sections.filter(Boolean));
    status.textContent = item ? levels[item.level] + '. ' + item.address + (item.level ? '. ' + item.reason : '') : '';
    if (focus) shell.querySelector('.sg-result')?.focus();
    else if (typing && state.enabled) input.focus({ preventScroll: true });
    // A newly created Home window is initially invisible until its first page
    // has mounted. Wait for physical focus before requesting the preview.
    if (select?.closer && item && state.canAsk && select.id === item.id) {
      nextPreview = item;
      requestAnimationFrame(onFocus);
    }
  }
  function onFocus() {
    if (gone || !nextPreview || !document.hasFocus() || !shell.isConnected) return;
    const item = nextPreview;
    nextPreview = null;
    preview(item, 'model').catch((e) => !gone && toast(e.message));
  }
  async function refresh(select) {
    const seq = ++revision;
    try {
      const next = await ask('state');
      if (gone || seq !== revision) return;
      paint(next, select, !!select);
    } catch (e) { if (!gone) toast(e.message); }
  }
  on((event) => { if (event.changed) refresh(event.select); });
  el.append(shell, status);
  paint(state, state.select);
  const blur = () => dismiss?.();
  function leave() {
    if (gone) return;
    gone = true;
    clearTimeout(expiry);
    dismiss?.();
    input.value = status.textContent = '';
    shell.replaceChildren();
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('blur', blur);
    window.removeEventListener('focus', onFocus);
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  window.addEventListener('blur', blur);
  window.addEventListener('focus', onFocus);
  return leave;
}
