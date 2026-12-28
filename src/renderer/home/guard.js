// Scam guard: one box for a link, an address or a message, and one sentence as the answer. Everything pasted stays
// text here, never a link, markup or saved page state, and this window cannot be captured while the page is open.
import { ICONS } from '../icons.js';

const time = (at) => new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const age = (days) => days < 1 ? 'less than a day' : days === 1 ? '1 day' : days < 60 ? days + ' days' : days < 730 ? Math.round(days / 30.4) + ' months' : Math.round(days / 365) + ' years';
const HEAD = ['Nothing stands out', 'Have a second look', 'Stop'];
const SAMPLE = 'USPS: Your package is on hold because the address is incomplete. Confirm it within 24 hours: https://usps-redelivery-help.top/track';
const SIGN = { 0: ['M5 12.5l4.6 4.6L19 7.5'], 1: ['M12 7v6.5', 'M12 17v.2'], 2: ['m7 7 10 10', 'M17 7 7 17'] };

const NAMES = { site: 'Address', kind: 'Kind', senderDomain: 'Sender', replyDomains: 'Answers go to', linkDomains: 'Links to', checkedDomain: 'Looked up', domainAgeDays: 'Days old', asksFor: 'Asks for', heading: 'Title', excerpt: 'Text' };

/** What to do now, in one line. It never says that something is safe. */
function next(item) {
  if (item.level === 2) return item.kind === 'message' ? 'Don’t open the link, don’t pay and don’t answer.' : 'Don’t type or pay anything there. Close it.';
  if (item.level === 1) return item.kind === 'message' ? 'Ask the sender in another way before you do anything.' : 'Go to the company’s own site yourself instead of using this link.';
  if (item.known) return `The address belongs to ${item.known}. Still, never give a code or a password to someone who asks for it.`;
  return item.kind === 'message' ? 'If it asks for money, a code or a password, call the sender on a number you already have.' : 'I can’t tell who runs it. Type a password there only if you know the site.';
}
function verdict(item) {
  // The address stands right below, once is enough.
  if (item.level) return item.reason.replace(/: ([\w.-]+)\.$/, (all, name) => item.address.endsWith(name) ? '.' : all);
  if (item.known) return `This is a real ${item.known} address.`;
  return item.kind === 'message' ? 'I found no known trick in this message.' : 'I found nothing wrong with this address.';
}

export async function mount(el, { call, on, ui, go }) {
  const { h, icon, head, button, dialog, busy, toast, section, card, row, note, switchRow, acts } = ui;
  let state = await call('enter');
  const { session } = state;
  const ask = (name, fields) => call(name, { session, ...fields });
  const shell = h('div', { class: 'guard-home' }), status = h('p', { class: 'sg-status', role: 'status' });
  const input = h('textarea', {
    class: 'input sg-box', rows: '3', placeholder: 'Paste a link, an address or a message', 'aria-label': 'A link, an address or a message',
    autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 14000,
  });
  let selected, gone = false, dismiss, expiry, revision = 0, preparing = false;
  const address = (text) => h('bdi', { dir: 'ltr', class: 'sg-address' }, text);
  // The part of an address that says whose it is stands out: people read the beginning, thieves write it.
  function destination({ address: text, domain }) {
    const at = domain ? text.lastIndexOf(domain) : -1;
    return at < 0 ? address(text) : h('bdi', { dir: 'ltr', class: 'sg-address' }, text.slice(0, at), h('b', {}, text.slice(at)));
  }
  const act = (title, work, style) => button(title, async (e) => {
    const b = e.currentTarget;
    if (b.hasAttribute('aria-busy') || gone) return;
    try { await busy(b, work); }
    catch (error) { if (!gone) toast(error.message); }
  }, style);
  const mark = (level) => h('span', { class: 'sg-mark', 'data-level': String(level), 'aria-hidden': 'true' }, icon(...SIGN[level]));

  /** Everything in the packet, with names people know. Whatever has none is shown with its own. */
  const lines = (payload) => Object.entries(JSON.parse(payload)).flatMap(([k, v]) => [h('dt', {}, NAMES[k] || k), h('dd', {}, h('bdi', {}, Array.isArray(v) ? v.join(', ') || 'nothing' : String(v)))]);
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
    const text = h('dl', { class: 'sg-packet', tabindex: '0', 'aria-label': 'What I would send' }, model ? lines(grant.payload) : [h('dt', {}, 'Address'), h('dd', {}, address(grant.payload))]);
    const send = act(model ? 'Send to OpenAI' : 'Ask', async () => {
      clearTimeout(timeout);
      send.disabled = true;
      pending.textContent = model ? 'OpenAI is looking at it…' : 'Looking up the date…';
      cancel.textContent = 'Stop';
      try {
        const got = await ask('send', { token: grant.token });
        if (gone || dismiss !== close) return;
        close(true);
        paint(got, { id: item.id }, true);
      } catch (e) {
        if (gone || dismiss !== close) return;
        cancel.textContent = 'Close';
        pending.textContent = e.message;
      }
    }, 'main');
    const timeout = setTimeout(() => {
      send.disabled = true;
      pending.textContent = 'This has been open for a while. Close it and try again.';
    }, 90000);
    const close = dismiss = dialog({
      title: model ? 'Also ask OpenAI' : 'How old is this address?',
      text: model
        ? 'This is all I would send. Names, numbers and the rest of each link are left out. It usually costs less than a cent.'
        : 'Fake sites are mostly a few days old. I ask the office that keeps the list of addresses. Free.',
      wide: model, immediate: true, first: cancel,
      body: [text, h('p', { class: 'sg-recipient' }, 'Goes to ', address(grant.recipient)), pending],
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
    const fields = [], field = (label, ...content) => fields.push(h('dt', {}, label), h('dd', {}, ...content));
    if (item.words) field('Message', '“' + item.words + (item.words.length >= 90 ? '…' : '') + '”');
    if (item.sender) field('From', address(item.sender));
    if (item.replies.length) field('Answers go to', item.replies.map(address));
    const others = item.domains.filter((d) => d !== item.address);
    if (others.length) field('Links to', others.map(address));
    if (item.requests.length) field('Asks for', item.requests.join(', ').toLowerCase());
    if (item.ageDays !== null) field('Address is', age(item.ageDays) + ' old');
    const more = (title, small, work) => h('button', { class: 'sg-more', type: 'button', onclick: async (e) => {
      const b = e.currentTarget;
      if (b.hasAttribute('aria-busy') || gone) return;
      try { await busy(b, work); } catch (error) { if (!gone) toast(error.message); }
    } }, h('b', {}, title), h('small', {}, small));
    const extra = [
      state.canAsk ? more(item.model ? 'Ask OpenAI again' : 'Also ask OpenAI', item.kind === 'page' && !item.requests.length ? 'Sends only the address. Less than a cent.' : 'Sends the text without names and numbers. Less than a cent.', () => preview(item, 'model'))
        : more('Also ask OpenAI', 'I need your key for that. Add it in Settings.', async () => go('settings', 's-key')),
      item.canDate && item.ageDays === null && more('How old is the address?', `Sends only “${item.domain}”. Free.`, () => preview(item, 'registry')),
    ].filter(Boolean);
    return h('section', { class: 'card sg-result', 'data-level': String(item.level), tabindex: '-1', 'aria-label': 'What I think' },
      h('div', { class: 'sg-top' }, mark(item.level),
        h('div', {},
          h('p', { class: 'sg-word' }, HEAD[item.level]),
          h('h2', {}, verdict(item)),
          item.address && h('p', { class: 'sg-where' }, destination(item)))),
      h('p', { class: 'sg-next' }, next(item)),
      fields.length ? h('dl', {}, fields) : null,
      item.model && note(item.model.level ? `OpenAI thinks so too: ${item.model.reason}` : 'OpenAI found nothing more.', item.model.level ? 'bad' : 'wait'),
      h('div', { class: 'sg-extra' }, extra));
  }

  const check = act('Check', async () => {
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    const got = await ask('check', { text });
    input.value = '';
    fit();
    paint(got, got.select, true);
  }, 'flow');
  const fit = () => { input.style.height = ''; input.style.height = Math.min(260, input.scrollHeight + 2) + 'px'; };
  input.addEventListener('input', fit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); check.click(); } });

  function box(empty) {
    return h('div', { class: 'card sg-paste' }, input,
      h('div', { class: 'sg-foot' }, note('It stays on this PC. Nothing is opened.', 'safe'), check),
      empty && h('button', { class: 'sg-sample', type: 'button', onclick: () => { input.value = SAMPLE; fit(); check.click(); } },
        h('span', { class: 'sg-sample-word' }, 'Try this one'), h('span', {}, SAMPLE)));
  }
  function itself() {
    return section('While you browse', {}, card(switchRow({
      mark: icon(...ICONS.guard), title: 'Check pages and mail on my own', on: state.enabled,
      sub: state.enabled && !state.awake ? 'On. I start as soon as I’m awake.'
        : 'When a page asks for a password, a card or a download, and in mail I read for you. I warn you, and stop my own work there.',
      change: async (want) => paint(await ask('toggle', { on: want })),
    })), note('I look at the address and the text of the page, never in private windows. Free, and nothing leaves this PC.', 'safe'));
  }
  function history() {
    const rows = state.items.filter((item) => item.id !== selected).map((item) => row({
      mark: mark(item.level), title: item.words ? '“' + item.words.slice(0, 60) + '…”' : item.address, sub: HEAD[item.level] + ' · ' + time(item.at),
      acts: [button('Show', () => paint(state, { id: item.id }, true), 'quiet')],
    }));
    return section('Checked before', { text: 'I forget these after 15 minutes.', act: act('Forget them now', async () => {
      input.value = '';
      paint(await ask('clear'));
      input.focus();
    }, 'quiet') }, card(...rows));
  }
  function paint(got, select, focus = false) {
    if (gone) return;
    revision++;
    state = got;
    const item = state.items.find((r) => r.id === (select?.id || selected)) || state.items[0];
    if (selected !== item?.id) {
      dismiss?.();
      if (item) ask('select', { id: item.id }).catch(() => {});
    }
    selected = item?.id;
    clearTimeout(expiry);
    if (state.items.length) {
      const at = Math.min(...state.items.map((r) => r.at));
      expiry = setTimeout(() => refresh(), Math.max(1000, at + 900100 - Date.now()));
    }
    const typing = document.activeElement === input;
    shell.replaceChildren(...[
      head('Check a link', 'Not sure about something you got? Paste it, and I tell you what I think of it.'),
      box(!item), item && result(item), itself(), state.items.length > 1 && history(),
      note('I miss things. In my last test I missed one in five fake pages that ask for a password, and half of the bare links. “Nothing stands out” does not mean it is safe.', 'tip'),
    ].filter(Boolean));
    status.textContent = item ? HEAD[item.level] + '. ' + verdict(item) : '';
    if (focus) shell.querySelector('.sg-result')?.focus();
    else if (typing) input.focus({ preventScroll: true });
  }
  async function refresh(select) {
    const seq = ++revision;
    try {
      const got = await ask('state');
      if (gone || seq !== revision) return;
      paint(got, select, !!select);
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
    call('leave', session).catch(() => {});
  }
  window.addEventListener('pagehide', leave);
  window.addEventListener('blur', blur);
  return leave;
}
