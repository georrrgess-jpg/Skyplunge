// Chrome and Edge run a service worker. Firefox loads the same scripts in an event page.
'use strict';
if (typeof importScripts === 'function') importScripts('sites.js', 'session.js', 'page.js', 'video.js', 'marks.js');

const api = globalThis.browser || globalThis.chrome;
const host = 'com.skyplunge.bob';
const client = /Firefox\//.test(navigator.userAgent) ? 'firefox' :
  /\bEdg\//.test(navigator.userAgent) || navigator.userAgentData?.brands.some((b) => b.brand === 'Microsoft Edge') ? 'edge' : 'chrome';
let port, connected = false, giving = null, takes = false, trouble = '';
const session = browserSession(api, inPage, (event) => {
  if (connected) port.postMessage(event);
}, show, inVideo, { func: marksOnPage, css: MARK_STYLES });
const unavailable = { ok: false, code: 'UNAVAILABLE', error: 'Bob could not complete that browser request.' };

// ------------------------------------------------------------------ the icon ---
/** The icon says at any time whether Bob is there, whether "All sites" is on, and whether he is at work or waits for an answer. */
let shown = '';
function show() {
  const { all, asking, working } = session.status();
  const text = trouble ? '!' : asking ? '?' : all ? 'ALL' : working ? '●' : '';
  const color = trouble || asking ? '#c2410c' : working ? '#176cda' : '#5a6172';
  const title = trouble || ['Bob for Browser', !connected && 'not connected', all && 'All sites is on', working && 'at work in a tab', asking && 'waits for your answer'].filter(Boolean).join(' · ');
  const now = [connected, text, color, title].join();
  if (now !== shown && api.action) {
    shown = now;
    const name = connected ? 'icon-' : 'resting-';
    for (const [what, value] of [['setIcon', { path: { 16: name + '16.png', 32: name + '32.png' } }], ['setBadgeText', { text }],
      ['setBadgeBackgroundColor', { color }], ['setBadgeTextColor', { color: '#ffffff' }], ['setTitle', { title }]]) {
      api.action[what]?.(value)?.catch?.(() => {});
    }
  }
  api.runtime.sendMessage({ type: 'changed' })?.catch?.(() => {}); // for the popup, if it is open
}

// ------------------------------------------------------------ the line to Bob ---
// A website never gets a command channel. Only a local, explicitly identified
// native host may send one of the operations in session.js, after its handshake.
/** @param wake whether the host may start Bob: only for a press on "Send to Bob" */
function connect(wake = false) {
  if (port) return;
  const opened = api.runtime.connectNative(host);
  port = opened;
  const deadline = setTimeout(() => {
    if (port === opened && !connected) {
      opened.disconnect();
      disconnected();
    }
  }, wake ? 60000 : 8000);
  function disconnected() {
    void api.runtime.lastError;
    clearTimeout(deadline);
    if (port !== opened) return;
    connected = false;
    port = null;
    takes = false;
    session.close().catch(() => {});
    if (giving) giving = null, warn('Bob isn’t there. Start him, then send it again.');
    show();
  }
  opened.onDisconnect.addListener(disconnected);
  opened.onMessage.addListener(async (packet) => {
    if (port !== opened) return;
    if (!connected) {
      if (packet?.event === 'ready' && packet.version === 1) {
        clearTimeout(deadline);
        connected = true;
        tries({ count: 0, at: 0 });
        takes = packet.gives === true;
        if (typeof packet.gives === 'boolean') menu(takes);
        show();
        hand();
      }
      return;
    }
    if (packet?.event === 'gives' && typeof packet.on === 'boolean') return void menu(takes = packet.on);
    if (typeof packet?.id !== 'string' || !/^[\da-f-]{36}$/i.test(packet.id)) return;
    const result = await session.request(packet).catch(() => unavailable);
    if (port !== opened) return;
    const reply = { id: packet.id, ...result };
    const bytes = new TextEncoder().encode(JSON.stringify(reply)).length;
    opened.postMessage(bytes < 450 * 1024 ? reply : {
      id: packet.id, ok: false, code: 'TOO_LARGE', error: 'There is too much to read at once.',
    });
  });
  // With the version of this extension, so that Bob notices when the browser still runs an older one.
  opened.postMessage({ event: 'hello', browser: client, version: 1, extension: api.runtime.getManifest().version, ...(wake && { wake: true }) });
}

// ------------------------------------------------------------- "Send to Bob" ---
// In the right-click menu of selected words and of links. The browser itself hands over what was clicked: no page is
// opened, read or changed for it, and nothing goes to Bob unless somebody chooses the line.
function menu(on) {
  if (!api.contextMenus) return;
  api.contextMenus.removeAll(() => {
    void api.runtime.lastError;
    if (!on) return;
    api.contextMenus.create({ id: 'text', title: 'Send to Bob', contexts: ['selection'] }, () => void api.runtime.lastError);
    api.contextMenus.create({ id: 'link', title: 'Send link to Bob', contexts: ['link'], targetUrlPatterns: ['https://*/*', 'http://*/*'] }, () => void api.runtime.lastError);
  });
}
let cleared;
function warn(text) {
  clearTimeout(cleared);
  trouble = text;
  show();
  cleared = setTimeout(() => { trouble = ''; show(); }, 12000);
}
function hand() {
  const what = giving;
  if (!what) return;
  giving = null;
  if (!takes) return warn('This Bob can’t take that yet. Bring him up to date, or turn “Ask Bob” on in his settings.');
  port.postMessage({ event: 'give', ...what });
}
api.contextMenus?.onClicked.addListener((info) => {
  const link = info.menuItemId === 'link' ? String(info.linkUrl || '') : '';
  const text = link ? '' : String(info.selectionText || '').trim().slice(0, 50000);
  if (!text && !(link && link.length <= 2048)) return;
  giving = { text, link };
  if (connected) return hand();
  // Whoever just tries again in vain has not asked for Bob to be started.
  if (port) { const waiting = port; port = null; waiting.disconnect(); }
  connect(true);
});

// Bob may be started long after the browser. So he is looked for again when the person moves to another tab: after one
// minute, then two, four, eight, and never more than four times an hour. Nothing runs in between.
const kept = api.storage.session;
const tries = (now) => kept?.set({ tries: now }).catch(() => {});
async function again() {
  if (port || !kept) return;
  const { tries: last = { count: 0, at: 0 } } = await kept.get('tries').catch(() => ({}));
  if (port || Date.now() - last.at < Math.min(15, 2 ** last.count) * 60000) return;
  await tries({ count: Math.min(4, last.count + 1), at: Date.now() });
  connect();
}

api.runtime.onStartup.addListener(() => connect());
api.runtime.onInstalled.addListener(() => { menu(true); connect(); });
api.tabs.onActivated?.addListener(() => again().catch(() => {}));
api.tabs.onRemoved.addListener((id) => session.removed(id).catch(() => {}));
api.tabs.onUpdated.addListener((id, change, tab) => session.changed(id, change, tab)?.catch(() => {}));
api.permissions.onRemoved.addListener(() => session.permissionsRemoved().catch(() => {}));
api.permissions.onAdded.addListener(() => session.reconcile().catch(() => {}));
api.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== api.runtime.id) return false;
  const page = api.runtime.getURL('access.html');
  if ([page, page + '#sites'].includes(sender.url) && ['status', 'connect'].includes(message?.type)) {
    if (message.type === 'connect') connect();
    reply({ ok: true, connected, waiting: !!port && !connected });
    return false;
  }
  session.ui(message, sender).then(reply, () => reply(unavailable));
  return true;
});
show();
