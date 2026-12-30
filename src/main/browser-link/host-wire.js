'use strict';
// The only requests that can cross the Windows pipe. Replies are data and
// need a matching pending request in this browser's current connection.
const { randomUUID } = require('node:crypto');
const MAX_FRAME = 512 * 1024;
const trouble = (code, text) => Object.assign(new Error(text), { code });
const invalid = () => trouble('invalid', 'The browser message was invalid.');
const stopped = () => trouble('stopped', 'The browser request was stopped.');
const offline = () => trouble('offline', 'Connect Bob for Browser and try again.');
const record = (item) => !!item && typeof item === 'object' && !Array.isArray(item);
const tab = (n) => Number.isSafeInteger(n) && n >= 0 && n <= 2147483647;

function frame(value) {
  const text = JSON.stringify(value), size = Buffer.byteLength(text);
  if (!size || size > MAX_FRAME) throw invalid();
  const bytes = Buffer.allocUnsafe(size + 4);
  bytes.writeUInt32LE(size);
  bytes.write(text, 4);
  return bytes;
}

// Read fragmented headers and bodies without accumulating an unbounded
// buffer or copying a growing string for each incoming piece.
function decoder(accept) {
  const head = Buffer.alloc(4), utf8 = new TextDecoder('utf-8', { fatal: true });
  let target = head, at = 0;
  return (chunk) => {
    for (let offset = 0; offset < chunk.length;) {
      const bytes = chunk.copy(target, at, offset, offset + target.length - at);
      at += bytes;
      offset += bytes;
      if (at !== target.length) continue;
      at = 0;
      if (target === head) {
        const size = head.readUInt32LE();
        if (!size || size > MAX_FRAME) throw invalid();
        target = Buffer.allocUnsafe(size);
      } else {
        const message = JSON.parse(utf8.decode(target));
        target = head;
        if (!record(message)) throw invalid();
        accept(message);
      }
    }
  };
}

const VIEWS = ['less', 'normal', 'more', 'main', 'number', 'answer', 'against'];
const fields = {
  tabs: [], grants: [], revoke: ['origin'], read: ['tabId', 'origin'], end: ['tabId', 'origin'],
  scroll: ['tabId', 'origin', 'doc', 'direction'],
  click: ['tabId', 'origin', 'doc', 'ref', 'approved'],
  fill: ['tabId', 'origin', 'doc', 'ref', 'approved', 'value'],
  enter: ['tabId', 'origin', 'doc', 'ref', 'approved'],
  // Into a box that holds something already, with a person's yes for just that. And waiting until a page has done its part.
  refill: ['tabId', 'origin', 'doc', 'ref', 'approved', 'value'], settle: ['tabId', 'origin', 'doc', 'wait'],
  // The words of a page that was just read, marks on them, and later "less", "next" and so on to those marks.
  text: ['tabId', 'origin', 'doc'], mark: ['tabId', 'origin', 'doc', 'marks', 'view'], marks: ['tabId', 'origin', 'act'],
  // Tabs by their number, each time with the site and the page that were meant.
  find: ['words'], open: ['url'], show: ['tabId', 'origin', 'doc'], shut: ['tabId', 'origin', 'doc', 'approved'],
  peers: [], dismiss: ['tabId', 'origin', 'doc', 'windowId', 'keep', 'keepDoc', 'approved'],
  // The video on a page that was read: { do, at, play, skip, width, times }, see ../video/in-page.js
  video: ['tabId', 'origin', 'doc', 'film'],
};
const FILM = { at: (n) => second(n), skip: (n) => Number.isSafeInteger(n) && n >= 0 && n < 1e8, width: (n) => Number.isInteger(n) && n >= 96 && n <= 1280,
  play: (v) => v === true, times: (list) => Array.isArray(list) && list.length > 0 && list.length <= 40 && list.every(second) };
const second = (n) => Number.isFinite(n) && n >= 0 && n < 864000;
function validOrigin(s) {
  try {
    return typeof s === 'string' && s.length <= 261 && /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,63}$/.test(s) &&
      !/(?:\/|\.)xn--|\.(?:local|internal|home|lan|localhost)$/.test(s) && new URL(s).origin === s;
  }
  catch { return false; }
}
const valid = {
  tabId: tab, origin: validOrigin, windowId: tab, keep: tab, keepDoc: (s) => valid.doc(s),
  doc: (s) => typeof s === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(s),
  ref: (n) => Number.isInteger(n) && n >= 1 && n <= 250,
  // A person's yes, or 'rule': no question, and the browser refuses it wherever one is needed.
  approved: (v) => v === true || v === 'rule',
  value: (s) => typeof s === 'string' && s.length > 0 && s.length <= 4000 && !/[^\P{Cc}\n]/u.test(s),
  wait: (s) => ['short', 'normal', 'long'].includes(s),
  direction: (s) => s === 'up' || s === 'down',
  film: (f) => record(f) && ['state', 'captions', 'chapters', 'seek', 'play', 'pause', 'still', 'probe'].includes(f.do) &&
    Object.keys(f).every((k) => k === 'do' || (Object.hasOwn(FILM, k) && FILM[k](f[k]))),
  // [block, first letter, behind the last one, kind, views it belongs to, number of the sentence]
  marks: (all) => Array.isArray(all) && all.length > 0 && all.length <= 1200 && all.every((m) => Array.isArray(m) && m.length === 6 && m.every((n) => Number.isInteger(n) && n >= 0 && n <= 1e6) && m[1] < m[2] && m[3] < 4 && m[4] < 128),
  view: (s) => VIEWS.includes(s), act: (s) => [...VIEWS, 'next', 'back', 'clear', 'state'].includes(s),
  words: (s) => typeof s === 'string' && s.length <= 200 && !/\p{Cc}/u.test(s),
  url: (s) => {
    try { return typeof s === 'string' && s.length <= 2048 && !/[\s\p{Cc}]/u.test(s) && validOrigin(new URL(s).origin); } catch { return false; }
  },
};
function command(data) {
  if (!record(data) || !Object.hasOwn(data, 'op') || typeof data.op !== 'string' || !Object.hasOwn(fields, data.op)) throw invalid();
  const keys = fields[data.op], packet = { id: randomUUID(), op: data.op };
  if (Object.keys(data).length !== 1 + keys.length) throw invalid();
  for (const key of keys) {
    if (!Object.hasOwn(data, key) || !valid[key](data[key])) throw invalid();
    packet[key] = data[key];
  }
  return packet;
}

// The greeting names the browser and the version of this protocol. A newer
// extension also says which version of itself is running, so that Bob notices
// when the browser still has an older one loaded. Nothing else is accepted.
const VERSION = /^\d{1,5}(?:\.\d{1,5}){0,3}$/;
function greets(m, keys, browser) {
  if (m.event !== 'hello' || m.browser !== browser || m.version !== 1) return false;
  if (keys === 3) return true;
  // `wake`: the host has started Bob, because somebody chose "Send to Bob". See Relay.cs.
  return (keys === 4 || (keys === 5 && m.wake === true)) && typeof m.extension === 'string' && VERSION.test(m.extension);
}
/** Words or a link that somebody sent with the right-click menu. Content from a page, for them to ask about. */
const given = (m) => typeof m.text === 'string' && m.text.length <= 50000 && typeof m.link === 'string' && m.link.length <= 2048 &&
  !!m.text !== !!m.link && (!m.link || (/^https?:\/\/[^\s\p{Cc}]+$/iu.test(m.link) && URL.canParse(m.link)));

function session(browser, child, hooks, timeout = 12000) {
  let stage = 'starting', timer = setTimeout(hooks.fail, 7500);
  const requests = new Map();
  const send = (value) => child.stdin.write(frame(value));
  const receive = decoder((m) => {
    const keys = Object.keys(m).length;
    if (stage === 'starting' && keys === 1 && m.event === 'waiting') {
      clearTimeout(timer);
      stage = 'waiting';
      return hooks.waiting();
    }
    if (stage === 'waiting' && keys === 1 && m.event === 'attached') {
      stage = 'attached';
      timer = setTimeout(hooks.fail, 5000);
      return;
    }
    if (stage === 'attached' && greets(m, keys, browser)) {
      clearTimeout(timer);
      stage = 'connected';
      send({ event: 'ready', version: 1, ...(hooks.gives && { gives: !!hooks.gives() }) });
      return hooks.connected(m.extension || '');
    }
    if (stage !== 'connected') throw invalid();
    if (keys === 2 && m.event === 'stop' && tab(m.tabId)) {
      for (const item of requests.values()) if (item.tabId === m.tabId) item.finish(stopped());
      return hooks.stop(m.tabId);
    }
    if (keys === 3 && m.event === 'give' && given(m)) return hooks.give?.({ text: m.text, link: m.link });
    if (typeof m.id !== 'string' || m.id.length !== 36) throw invalid();
    const item = requests.get(m.id);
    if (!item) return; // A cancelled or timed-out request cannot complete later.
    if (keys === 3 && m.ok === true && Object.hasOwn(m, 'result')) return item.finish(null, m.result);
    if (keys === 4 && m.ok === false && typeof m.error === 'string' &&
        typeof m.code === 'string' && /^[A-Z][A-Z0-9_]{0,47}$/.test(m.code)) {
      return item.finish(trouble(m.code, 'The browser could not complete that request.'));
    }
    throw invalid();
  });
  child.on('error', hooks.fail);
  child.stdin.on('error', hooks.fail);
  child.stdout.on('error', hooks.fail);
  child.stdout.on('end', hooks.fail);
  child.once('exit', hooks.fail);
  child.stdout.on('data', (bytes) => {
    if (stage === 'closed') return;
    try { receive(bytes); } catch { hooks.fail(); }
  });

  async function request(data, { signal } = {}) {
    if (signal?.aborted) throw stopped();
    if (stage !== 'connected') throw offline();
    if (requests.size >= 32) throw trouble('busy', 'Too many browser requests are waiting.');
    const packet = command(data);
    return new Promise((resolve, reject) => {
      const finish = (error, result) => {
        if (!requests.delete(packet.id)) return;
        clearTimeout(limit);
        signal?.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(result);
      };
      const abort = () => finish(stopped());
      const limit = setTimeout(() => finish(trouble('timeout', 'The browser did not reply in time.')), timeout);
      requests.set(packet.id, { finish, tabId: packet.tabId });
      signal?.addEventListener('abort', abort, { once: true });
      try { send(packet); } catch { hooks.fail(); }
    });
  }

  /** Whether "Send to Bob" stands in the menu of the browser. */
  function gives(on) {
    if (stage === 'connected') try { send({ event: 'gives', on }); } catch { hooks.fail(); }
  }

  function close() {
    stage = 'closed';
    clearTimeout(timer);
    for (const item of requests.values()) item.finish(offline());
    child.stdin.destroy();
    child.stdout.destroy();
    child.kill();
  }
  return { request, gives, close };
}

module.exports = { decoder, frame, session, offline, command };
