// Only a direct click in this page can request an optional browser host permission.
'use strict';
const api = globalThis.browser || globalThis.chrome;
const get = (id) => document.getElementById(id);
const ticket = location.hash.slice(1);
const send = (type, extra = {}) => api.runtime.sendMessage({ type, ticket, ...extra });
const result = get('result');
const expired = 'This request has closed. Ask Bob again.';
get('dismiss').onclick = () => window.close();

function finish(text) {
  get('request').hidden = true;
  result.textContent = text;
  get('dismiss').hidden = false;
}

async function promptForSite() {
  const answer = await send('inspect');
  if (!answer?.ok) return finish(expired);
  const { origin } = answer.result;
  get('site').textContent = origin;
  get('request').hidden = false;
  const choices = document.querySelectorAll('[data-choice]');
  for (const button of choices) button.onclick = async (event) => {
    if (!event.isTrusted) return;
    choices.forEach((el) => { el.disabled = true; });
    const { choice } = button.dataset;
    try {
      if (choice === 'once' || choice === 'always') {
        if (!await api.permissions.request({ origins: [origin + '/*'] })) {
          await send('choose', { choice: 'cancel' });
          return finish('No access granted.');
        }
      }
      const answer = await send('choose', { choice });
      if (!answer?.ok) return finish(answer?.error || expired);
      if (choice === 'cancel') return window.close();
      finish(choice === 'never' ? 'Bob will skip this site. Change this choice from the extension icon.' :
        'Access granted. Close this tab and repeat the request to Bob.');
    } catch { finish('Could not confirm access. Check the browser’s site settings.'); }
  };
}

async function sites() {
  const answer = await send('list');
  if (!answer?.ok) throw new Error();
  const list = get('sites');
  list.replaceChildren();
  if (!answer.result.length) list.textContent = 'No site choices yet.';
  for (const { origin, permission, retry } of answer.result) {
    const row = document.createElement('div');
    row.className = 'row';
    const label = document.createElement('span');
    label.textContent = origin;
    const kind = document.createElement('small');
    kind.textContent = retry ? 'Blocked. Removal pending.' : { once: 'Only this time', always: 'Always here', never: 'Never' }[permission];
    label.append(kind);
    const button = document.createElement('button');
    button.textContent = retry ? 'Retry removal' : permission === 'never' ? 'Forget' : 'Revoke';
    button.setAttribute('aria-label', button.textContent + ' ' + origin);
    button.onclick = async () => {
      button.disabled = true;
      try {
        const answer = await send('revoke', { origin });
        if (!answer?.ok) throw new Error();
        await sites();
        result.textContent = 'Site choice removed.';
      } catch {
        button.disabled = false;
        result.textContent = 'Could not remove that choice. Retry or check site permissions in your browser.';
        await sites().catch(() => {});
      }
    };
    row.append(label, button);
    list.append(row);
  }
}

async function status(type = 'status') {
  const answer = await send(type);
  get('connection').textContent = answer?.connected ? 'Connected to Bob' :
    answer?.waiting ? 'Connecting…' : 'Disconnected';
  get('connect').hidden = !!(answer?.connected || answer?.waiting);
  if (answer?.waiting) setTimeout(() => status().catch(() => finish(expired)), 400);
}

if (ticket) promptForSite().catch(() => finish(expired));
else {
  get('manage').hidden = false;
  get('connect').onclick = () => status('connect').catch(() => finish(expired));
  Promise.all([status(), sites()]).catch(() => { result.textContent = 'Reopen this panel to try again.'; });
}
