// Chrome and Edge run a service worker. Firefox loads the same scripts in an event page.
'use strict';
if (typeof importScripts === 'function') importScripts('session.js', 'page.js');

const api = globalThis.browser || globalThis.chrome;
const host = 'com.skyplunge.bob';
const client = /Firefox\//.test(navigator.userAgent) ? 'firefox' :
  /\bEdg\//.test(navigator.userAgent) || navigator.userAgentData?.brands.some((b) => b.brand === 'Microsoft Edge') ? 'edge' : 'chrome';
const session = browserSession(api, inPage, (event) => {
  if (connected) port.postMessage(event);
});
const unavailable = { ok: false, code: 'UNAVAILABLE', error: 'Bob could not complete that browser request.' };
let port, connected = false;

// A website never gets a command channel. Only a local, explicitly identified
// native host may send one of the operations in session.js, after its handshake.
function connect() {
  if (port) return;
  const opened = api.runtime.connectNative(host);
  port = opened;
  const deadline = setTimeout(() => {
    if (port === opened && !connected) {
      opened.disconnect();
      disconnected();
    }
  }, 8000);
  function disconnected() {
    void api.runtime.lastError;
    clearTimeout(deadline);
    if (port !== opened) return;
    connected = false;
    port = null;
    session.close().catch(() => {});
  }
  opened.onDisconnect.addListener(disconnected);
  opened.onMessage.addListener(async (packet) => {
    if (port !== opened) return;
    if (!connected) {
      if (packet?.event === 'ready' && packet.version === 1) {
        clearTimeout(deadline);
        connected = true;
      }
      return;
    }
    if (typeof packet?.id !== 'string' || !/^[\da-f-]{36}$/i.test(packet.id)) return;
    const result = await session.request(packet).catch(() => unavailable);
    if (port !== opened) return;
    const reply = { id: packet.id, ...result };
    const bytes = new TextEncoder().encode(JSON.stringify(reply)).length;
    opened.postMessage(bytes < 450 * 1024 ? reply : {
      id: packet.id, ok: false, code: 'TOO_LARGE', error: 'There is too much to read at once.',
    });
  });
  opened.postMessage({ event: 'hello', browser: client, version: 1 });
}

api.runtime.onStartup.addListener(connect);
api.runtime.onInstalled.addListener(connect);
api.tabs.onRemoved.addListener((id) => session.removed(id).catch(() => {}));
api.tabs.onUpdated.addListener((id, change, tab) => session.changed(id, change, tab)?.catch(() => {}));
api.permissions.onRemoved.addListener(() => session.permissionsRemoved().catch(() => {}));
api.permissions.onAdded.addListener(() => session.reconcile().catch(() => {}));
api.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== api.runtime.id) return false;
  if (sender.url === api.runtime.getURL('access.html') && ['status', 'connect'].includes(message?.type)) {
    if (message.type === 'connect') connect();
    reply({ ok: true, connected, waiting: !!port && !connected });
    return false;
  }
  session.ui(message, sender).then(reply, () => reply(unavailable));
  return true;
});
