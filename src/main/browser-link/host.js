'use strict';
// A separate native relay per explicitly configured browser. Losing either
// end drops all pending work. A new connection never inherits a request.
const path = require('node:path');
const { spawn } = require('node:child_process');
const { choices, createSetup } = require('./host-setup');
const { session, offline } = require('./host-wire');
const { older } = require('./folder');

const unavailable = 'Browser links need Bob for Windows.';
const SILENT = '6.3.0'; // up to this one the extension did not say its version
const failed = (message) => ({ ok: false, message });
function launch(exe, browser) {
  // A child process does not need any of Bob's API or account settings.
  const env = {};
  for (const name of ['SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'ProgramFiles', 'ProgramFiles(x86)']) {
    if (process.env[name]) env[name] = process.env[name];
  }
  return spawn(exe, ['--listen', browser], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'], cwd: path.dirname(exe), env,
  });
}

function createHost(ctx, callbacks = {}) {
  let setup = null;
  // A test profile can't isolate the Windows registry or installed browsers.
  if (process.platform === 'win32' && process.type === 'browser' && ctx.isWin &&
      !process.env.BOB_TEST && !process.env.BOB_TEST_HOME && ctx.app === require('electron').app) {
    try {
      setup = createSetup(ctx, ctx.app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '../../../dist'));
    } catch { /* the rest of Bob remains available */ }
  }
  const host = controller(setup, callbacks);
  ctx.onQuit?.(host.close);
  return host;
}

function controller(setup, callbacks = {}, open = launch) {
  const configured = new Set(), connected = new Set(), warnings = new Map();
  const links = new Map(), waiting = new Map();
  // What a check-up asks for, beside the state above. `trouble` is a reason from setup.repair(), or 'start'.
  const trouble = new Map(), running = new Map(), stale = new Set();
  let closed = false;
  const changed = () => { if (!closed) callbacks.onChange?.(); };
  const status = () => ({
    supported: !!setup && !closed, configured: [...configured], connected: [...connected],
    warning: [...warnings.values()].join(' '),
  });

  /** More about one browser: the version that runs in it, whether that is an old one, and what is wrong. */
  function detail(browser) {
    const version = running.get(browser) || '';
    let at = {}, wrong = trouble.get(browser) || '';
    try { if (setup && !closed) at = setup.inspect(browser); } catch { wrong ||= 'check'; }
    return { ...at, running: version, trouble: wrong,
      reload: connected.has(browser) && version ? older(version, at.latest) : stale.has(browser) };
  }

  function drop(browser) {
    clearTimeout(waiting.get(browser));
    waiting.delete(browser);
    const link = links.get(browser);
    if (!link) return;
    links.delete(browser);
    link.ready(false);
    link.session?.close();
    if (connected.delete(browser)) callbacks.onDisconnect?.(browser);
  }

  function start(browser, failures = 0) {
    if (closed || !configured.has(browser)) return false;
    if (links.has(browser)) return links.get(browser).started;
    clearTimeout(waiting.get(browser));
    waiting.delete(browser);
    const link = { listening: false };
    link.started = new Promise((resolve) => { link.ready = resolve; });
    links.set(browser, link);
    const fail = () => {
      if (links.get(browser) !== link) return;
      drop(browser);
      if (link.listening && failures < 3 && !closed && configured.has(browser)) {
        // Only replace the listener. The extension has to connect afresh.
        waiting.set(browser, setTimeout(() => start(browser, failures + 1), 250));
      } else {
        warnings.set(browser, 'The ' + browser + ' link could not start. Run setup again.');
        trouble.set(browser, 'start');
      }
      changed();
    };
    try {
      if (!setup.check(browser).ready) throw offline();
      link.session = session(browser, open(setup.exe, browser), {
        fail,
        waiting() {
          link.listening = true;
          warnings.delete(browser);
          trouble.delete(browser);
          link.ready(true);
        },
        connected(version) {
          failures = 0;
          connected.add(browser);
          running.set(browser, version || SILENT);
          stale.delete(browser); // an extension connects when it has just been loaded, or when its button is pressed
          changed();
        },
        stop(tabId) { callbacks.onStop?.(browser, tabId); },
        ...(callbacks.gives && { gives: callbacks.gives, give: (what) => callbacks.onGive?.(browser, what) }),
      });
    } catch { fail(); }
    return link.started;
  }

  async function request(browser, command, options) {
    if (closed || !connected.has(browser)) throw offline();
    return links.get(browser).session.request(command, options);
  }

  // Called only from confirmed actions in Bob. No registry writes at startup:
  // what an update of Bob has moved is put right in his own two files.
  async function change(browser, removing) {
    if (!setup || closed) return failed(unavailable);
    if (!choices.includes(browser)) return failed('Choose Chrome, Edge or Firefox.');
    const previous = configured.has(browser);
    try {
      if (removing) drop(browser);
      const error = removing ? setup.uninstall(browser) : setup.install(browser);
      if (error) return failed(error);
      warnings.delete(browser);
      trouble.delete(browser);
      if (removing) {
        configured.delete(browser);
        stale.delete(browser);
        running.delete(browser);
      } else {
        configured.add(browser);
        if (!await start(browser) || closed || !configured.has(browser)) {
          // A first attempt that could not start must not leave an opt-in
          // which silently comes to life on a later launch.
          if (!previous && configured.has(browser) && !links.has(browser)) {
            if (!setup.uninstall(browser)) configured.delete(browser);
          }
          return failed('The link did not start. Check that Bob is still running and try setup again.');
        }
      }
      return { ok: true, ...setup.place(browser) };
    } catch {
      return failed(removing ? 'I could not verify removal. Please try again.' :
        'I could not verify the Windows browser link. Please try setup again.');
    } finally { changed(); }
  }

  function close() {
    if (closed) return;
    closed = true;
    for (const browser of choices) drop(browser);
  }

  if (setup) for (const browser of choices) {
    try {
      let mended = null;
      // What could not be put right after an update takes nothing away from a link that still works.
      try { mended = setup.repair(browser); } catch { trouble.set(browser, 'check'); }
      if (mended && mended.files !== 'same') stale.add(browser); // the browser goes on with the old one until it loads it again
      if (mended && !['same', 'moved'].includes(mended.link)) trouble.set(browser, mended.link);
      const state = setup.check(browser);
      if (!state.configured) continue;
      configured.add(browser);
      if (state.ready) start(browser);
      else warnings.set(browser, 'Run setup again for ' + browser + '.');
    } catch {
      warnings.set(browser, 'I could not check the ' + browser + ' link.');
      trouble.set(browser, 'check');
    }
  }
  return {
    request, status, detail, close,
    /** Puts "Send to Bob" into the menu of every browser that is connected, or takes it out. */
    gives: (on) => { for (const browser of connected) links.get(browser)?.session.gives(on); },
    place: (browser) => setup?.place(browser) || null,
    first(browser) { try { return !!setup?.first(browser); } catch { return false; } }, // rather not at all than at every start
    renewed(browser) { try { return !!setup?.renewed(browser); } catch { return false; } },
    setup: (browser) => change(browser, false),
    remove: (browser) => change(browser, true),
  };
}

module.exports = { createHost, controller };
